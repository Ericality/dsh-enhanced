// ============================================================================
// lib/mech.js — 完成判定状态机 (段 3, 纯函数, 不触宿主)
//
// 前因: 计划书 b.1/b.3/b.5 要求 claim 只置 running, accepted 只能由判据结果
//       加签收或预授权置位; 补 waiting_human 与 health=stalled; 判定流程要求
//       工作区清单哈希变化才跑判据、只在会话静默期跑、跑前后哈希一致才采纳。
// 做法: 纯函数状态机 + 决策表; 由 lib/index.js 接线 (claim 事件/回合结束/静默期/tick)。
// 边界: 不读写文件、不调宿主; 旧任务 (无 planId/gate) 保持 claim->done 旧语义 (b.8 兼容)。
// ============================================================================

export const MECH_VERSION = 1;
export const STATUS = Object.freeze({
  PENDING: "pending",
  DISPATCHED: "dispatched",
  RUNNING: "running",
  WAITING_HUMAN: "waiting_human",
  ACCEPTED: "accepted",
  FAILED: "failed",
  CANCELLED: "cancelled",
  LEGACY_DONE: "done",
});
export const TERMINAL = new Set([STATUS.ACCEPTED, STATUS.FAILED, STATUS.CANCELLED, STATUS.LEGACY_DONE]);
export const HEALTH = Object.freeze({ OK: "ok", STALLED: "stalled", WAITING: "waiting" });
export const RELEASES = new Set(["auto", "pre", "sign"]);
export const DEFAULT_RETRY_MAX = 1;
export const DEFAULT_SILENCE_MS = 5000;

/** 机械化任务 = 带计划与登记判据的任务; 旧任务无这两字段 => 旧语义。 */
export function isMechanized(task) {
  return !!(task && typeof task === "object" && typeof task.planId === "string" && task.planId && task.gate && typeof task.gate.id === "string" && task.gate.id);
}

export function retryMaxOf(task) {
  const n = task?.retry?.max;
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_RETRY_MAX;
}
export function retryCountOf(task) {
  const n = task?.retry?.count;
  return Number.isInteger(n) && n >= 0 ? n : 0;
}
export function releaseOf(task) {
  return RELEASES.has(task?.release) ? task.release : "pre";
}
export function gateArgsOf(task) {
  if (!Array.isArray(task?.gate?.args)) return [];
  return task.gate.args.filter((a) => typeof a === "string");
}

/** 终态判定 (accepted 可被漂移撤销, 故另有 revocable 标记)。 */
export function isTerminal(task) {
  return TERMINAL.has(task?.status);
}

/** 健康度: running 且超过 stallMs 无活动 => stalled; 重试用尽 => stalled; waiting_human => waiting。 */
export function healthOf(task, now = Date.now(), { stallMs = 15 * 60 * 1000 } = {}) {
  if (!isMechanized(task)) return task?.health ?? HEALTH.OK;
  if (task.status === STATUS.WAITING_HUMAN) return HEALTH.WAITING;
  if (task.status === STATUS.RUNNING) {
    if (task.needsResign === true) return HEALTH.STALLED; // 验收被漂移撤销后必须人工重新签收
    if (retryCountOf(task) >= retryMaxOf(task) && task.lastGate?.ok === false) return HEALTH.STALLED;
    const rawLast = task.lastActivityAt ?? task.runningAt ?? task.dispatchedAt ?? null;
    const last = rawLast ? Date.parse(rawLast) : NaN;
    if (Number.isFinite(last) && now - last > stallMs) return HEALTH.STALLED;
    return HEALTH.OK;
  }
  if (task.health === HEALTH.STALLED) return HEALTH.STALLED;
  return HEALTH.OK;
}

/** claim 处理: 机械化任务 dispatched -> running (不置 done); 旧任务返回 legacy done。 */
export function onClaim(task, { turn = null, at = new Date().toISOString() } = {}) {
  if (!isMechanized(task)) return { mechanized: false, status: STATUS.LEGACY_DONE, patch: { doneAt: at, doneTurn: turn ?? null } };
  if (task.status !== STATUS.DISPATCHED && task.status !== "pending") return { mechanized: true, changed: false, reason: `claim 时状态 ${task.status} 非 dispatched/pending, 忽略` };
  return {
    mechanized: true,
    changed: true,
    status: STATUS.RUNNING,
    patch: { status: STATUS.RUNNING, runningAt: at, claimTurn: turn ?? null, lastActivityAt: at, health: HEALTH.OK, claimCount: (Number.isInteger(task.claimCount) ? task.claimCount : 0) + 1 },
  };
}

/** 从会话事件里找最后一次 turn/end 的 turn 号 (无则 null)。 */
export function lastTurnEndTurn(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e && e.type === "turn/end" && e.data && Number.isInteger(e.data.turn)) return e.data.turn;
  }
  return null;
}
/** 会话最后一次事件时间 (ms); 无则 null。 */
export function lastEventTimeMs(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  for (let i = entries.length - 1; i >= 0; i--) {
    const t = Number(entries[i]?.time);
    if (Number.isFinite(t) && t > 0) return t;
  }
  return null;
}

/** 判定前置: 回合已结束、会话静默期已到。 */
export function readyToEvaluate(task, entries, { now = Date.now(), silenceMs = DEFAULT_SILENCE_MS } = {}) {
  if (!isMechanized(task)) return { ready: false, reason: "not-mechanized" };
  if (task.status !== STATUS.RUNNING && task.status !== STATUS.WAITING_HUMAN) return { ready: false, reason: `status-${task.status}` };
  const claimTurn = Number.isInteger(task.claimTurn) ? task.claimTurn : 1;
  const endedTurn = lastTurnEndTurn(entries);
  if (endedTurn === null) return { ready: false, reason: "turn-not-ended" };
  if (endedTurn < claimTurn) return { ready: false, reason: `turn-end-${endedTurn}-before-claim-${claimTurn}` };
  const lastAt = lastEventTimeMs(entries);
  if (lastAt !== null && now - lastAt < silenceMs) return { ready: false, reason: "not-silent", silenceForMs: now - lastAt };
  return { ready: true, endedTurn, lastAt };
}

/** 工作区清单哈希门: 未变 => 不跑判据 (b.3)。 */
export function manifestGate(task, currentHash) {
  const prev = task?.lastGate?.manifestHash ?? null;
  if (!prev) return { run: true, reason: "first-run" };
  if (prev === currentHash) return { run: false, reason: "manifest-unchanged" };
  return { run: true, reason: "manifest-changed" };
}

/**
 * 判据结果 + 释放方式 => 决策。
 * gateRun: { ok, reasons, result:{ok,counts,failed,artifacts}, durationMs, timedOut, gateSha256 }
 * opts: { preauthOk, manifestBefore, manifestAfter, hasSignRecord, now }
 * 返回 { action: "accept"|"sign"|"retry"|"stall"|"ignore", reasons[], patch{} }
 */
export function decideOutcome(task, gateRun, { preauthOk = false, manifestBefore = null, manifestAfter = null, hasSignRecord = false, now = new Date().toISOString() } = {}) {
  if (!isMechanized(task)) return { action: "ignore", reasons: ["not-mechanized"] };
  const reasons = [];
  if (!gateRun || typeof gateRun !== "object") return { action: "ignore", reasons: ["no-gate-run"] };
  const runOk = gateRun.ok === true && gateRun.result?.ok === true;
  const consistent = gateRun.timedOut !== true && (manifestBefore === null || manifestAfter === null || manifestBefore === manifestAfter);
  if (!consistent) reasons.push("manifest-drift-during-gate");
  if (runOk && consistent) {
    // 验收被产物漂移撤销后, 即使判据重新通过也必须重新签收 (不接受自动复用旧验收)
    if (task.needsResign === true) {
      return { action: "sign", reasons: ["needs-resign-after-drift"], patch: { status: STATUS.WAITING_HUMAN, waitingSince: now, health: HEALTH.WAITING } };
    }
    const release = releaseOf(task);
    if (release === "sign") {
      if (hasSignRecord) return { action: "accept", reasons: ["sign-record"], patch: { acceptedBy: "sign" } };
      return { action: "sign", reasons: ["awaiting-sign"], patch: { status: STATUS.WAITING_HUMAN, waitingSince: now, health: HEALTH.WAITING } };
    }
    if (release === "pre" && !preauthOk) return { action: "stall", reasons: ["preauth-missing"], patch: { health: HEALTH.STALLED } };
    return { action: "accept", reasons: [`gate-pass:${release}`], patch: { acceptedBy: release === "pre" ? "preauth" : "auto" } };
  }
  // 判据红: 按 retry.max 回喂; 用尽即停住告警 (不自动判失败)
  const count = retryCountOf(task);
  const max = retryMaxOf(task);
  if (count < max) {
    return { action: "retry", reasons: [...reasons, ...(gateRun.reasons ?? []), `retry-${count + 1}/${max}`], patch: { health: HEALTH.OK } };
  }
  return { action: "stall", reasons: [...reasons, ...(gateRun.reasons ?? []), "retry-exhausted"], patch: { health: HEALTH.STALLED } };
}

/** 把一次判据运行写入任务 (additive 字段; 审计用)。 */
export function applyGateRun(task, gateRun, { manifestHash = null, now = new Date().toISOString() } = {}) {
  const run = {
    at: now,
    ok: gateRun?.ok === true && gateRun?.result?.ok === true,
    gateId: task?.gate?.id ?? null,
    gateSha256: gateRun?.gateSha256 ?? null,
    exitCode: gateRun?.exitCode ?? null,
    timedOut: gateRun?.timedOut === true,
    durationMs: gateRun?.durationMs ?? null,
    checks: gateRun?.result?.counts?.checks ?? null,
    failed: gateRun?.result?.counts?.failed ?? null,
    failedIds: (gateRun?.result?.failed ?? []).map((f) => f?.id).filter(Boolean).slice(0, 20),
    reasons: (gateRun?.reasons ?? []).slice(0, 10),
    manifestHash,
  };
  return {
    lastGate: run,
    gateRunCount: (Number.isInteger(task?.gateRunCount) ? task.gateRunCount : 0) + 1,
    gateRuns: (Array.isArray(task?.gateRuns) ? task.gateRuns.slice(-9) : []).concat([{ at: run.at, ok: run.ok, checks: run.checks, failed: run.failed }]),
    lastActivityAt: now,
  };
}

/** 验收置位 patch (只允许从 running/waiting_human/dispatched 进入)。 */
export function acceptPatch(task, { artifactHash = null, gateSha256 = null, acceptedBy = "preauth", now = new Date().toISOString() } = {}) {
  if (!isMechanized(task)) return null;
  if (![STATUS.RUNNING, STATUS.WAITING_HUMAN, STATUS.DISPATCHED].includes(task.status)) return null;
  return {
    status: STATUS.ACCEPTED,
    acceptedAt: now,
    acceptedBy,
    acceptedGateSha256: gateSha256,
    acceptedArtifactHash: artifactHash,
    health: HEALTH.OK,
    lastActivityAt: now,
  };
}

/** 漂移撤销 patch (b.3: 接受后产物被改 => 撤销 accepted)。 */
export function revokeAcceptedPatch(task, { reason = "artifact-drift", now = new Date().toISOString() } = {}) {
  if (!isMechanized(task) || task.status !== STATUS.ACCEPTED) return null;
  return {
    status: STATUS.RUNNING,
    acceptedRevokedAt: now,
    acceptedRevokeReason: reason,
    acceptedRevokedBy: "drift-watchdog",
    health: HEALTH.STALLED,
    lastActivityAt: now,
    acceptedAt: task.acceptedAt ?? null,
  };
}

/** 状态文本 (面板/诊断用; 旧状态沿用 index.js 的 STATUS_TEXT)。 */
export const MECH_STATUS_TEXT = Object.freeze({
  running: "执行中",
  waiting_human: "待签收",
  accepted: "已验收",
});

/** 签收决策: 接受则置 sign.accepted (下轮验收复用判据记录); 拒绝则记录理由并回喂 (状态回 running, 重试计数 +1)。 */
export function decideSignOutcome(task, { decision = "accept", reason = "", by = "human", at = new Date().toISOString() } = {}) {
  if (!isMechanized(task)) return { ok: false, reasons: ["not-mechanized"] };
  if (task.status !== STATUS.WAITING_HUMAN) return { ok: false, reasons: [`status-${task.status}-not-waiting_human`] };
  if (decision === "accept") {
    return { ok: true, action: "signed", patch: { sign: { accepted: true, at, by, reason: reason || null }, lastActivityAt: at } };
  }
  const max = retryMaxOf(task);
  const count = retryCountOf(task);
  return {
    ok: true,
    action: "rejected",
    patch: {
      sign: { accepted: false, rejectedAt: at, by, reason: reason || "未填理由" },
      retry: { max, count: Math.min(count + 1, max) },
      status: STATUS.RUNNING,
      needsResign: true,
      health: HEALTH.OK,
      lastActivityAt: at,
    },
    feedback: `[签收] 任务 #${task.id} 被拒签${reason ? `：${reason}` : ""}。请按拒签理由继续修正产物后结束回合；不要提问、不要修改判据。`,
  };
}

/** away 开关语义: 开 => 零派发/零重试/零通知 (但判据评估与人工签收可继续, 不唤醒会话)。 */
export function awaySuppresses(away, action = "dispatch") {
  if (!away || away.on !== true) return false;
  if (action === "evaluate" || action === "sign") return false;
  return true; // dispatch/retry/notify 一律压住
}
