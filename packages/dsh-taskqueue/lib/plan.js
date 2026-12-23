// ============================================================================
// lib/plan.js — 计划与依赖编排 (段 4, 纯函数, 不触宿主)
//
// 前因: 计划书 b.1/b.4 要求计划导入时记录 planHash/判据哈希/产物基线; 下游依赖上游
//       accepted 并钉住上游产物哈希; 写面互斥、同会话在飞 1 条、全局并发槽位上限;
//       上游缺陷导致下游失效, 不就地改上游。
// 做法: 计划校验/哈希、任务生成、派发门 (依赖/哈希钉住/写面/在飞/并发)、阶段验收合并、
//       下游失效传播, 全部为纯函数; 由 lib/index.js 接线 (RPC 导入 + tick 派发门 + 验收/撤销)。
// 边界: 不读写文件/不调宿主; 旧任务 (无 planId) 不经过本模块门控。
// ============================================================================
import { createHash } from "node:crypto";

export const PLAN_VERSION = 1;
export const PLAN_RELEASES = new Set(["auto", "pre", "sign"]);
export const MAX_STAGES = 20;

/** 稳定序列化 (键排序), 保证 planHash 可复算。 */
export function canonicalize(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalize(v)).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(",")}}`;
}
export function sha256Text(text) { return createHash("sha256").update(text).digest("hex"); }
export function computePlanHash(spec) { return sha256Text(canonicalize({ ...spec, planHash: undefined })); }

// 写面路径口径（2026-12-23）：入口把 Windows 反斜杠归一为 `/`；校验与重叠比较同口径。
function normalizeScope(p) { return String(p ?? "").replace(/\\/g, "/").replace(/\/+$/, ""); }
function isPosixRel(p) {
  if (typeof p !== "string") return false;
  const s = normalizeScope(p);
  if (!s || s.startsWith("/") || /^[A-Za-z]:/.test(s)) return false;
  const segs = s.split("/");
  return !segs.includes("..") && !segs.includes(".");
}

/** 写面重叠: 前缀相同即视为重叠 (目录前缀); 空列表 = 不声明写面, 不参与互斥。 */
export function writeScopeOverlap(a, b) {
  const A = (Array.isArray(a) ? a : []).map(normalizeScope).filter(Boolean);
  const B = (Array.isArray(b) ? b : []).map(normalizeScope).filter(Boolean);
  if (A.length === 0 || B.length === 0) return false;
  for (const x of A) for (const y of B) if (x === y || x.startsWith(y + "/") || y.startsWith(x + "/")) return true;
  return false;
}

/** 校验计划规格; 返回 {ok, errors, spec(规范化)}。gateIds = 白名单判据 id 集合。 */
export function validatePlanSpec(spec, { gateIds = new Set() } = {}) {
  const errors = [];
  const s = spec && typeof spec === "object" ? spec : {};
  if (typeof s.planId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,63}$/.test(s.planId)) errors.push("planId 需为 3-64 位字母数字._-");
  const release = PLAN_RELEASES.has(s.release) ? s.release : "pre";
  const retryMax = Number.isInteger(s.retryMax) && s.retryMax >= 0 && s.retryMax <= 5 ? s.retryMax : 1;
  const maxConcurrent = Number.isInteger(s.maxConcurrent) && s.maxConcurrent >= 1 && s.maxConcurrent <= 8 ? s.maxConcurrent : 2;
  const stagesIn = Array.isArray(s.stages) ? s.stages : [];
  if (stagesIn.length < 1 || stagesIn.length > MAX_STAGES) errors.push(`stages 数量需在 1-${MAX_STAGES}`);
  const stages = [];
  const seen = new Set();
  const allNums = stagesIn.map((x, i) => (Number.isInteger(x?.stage) ? x.stage : i + 1));
  for (let i = 0; i < stagesIn.length; i++) {
    const st = stagesIn[i] ?? {};
    const n = Number.isInteger(st.stage) ? st.stage : i + 1;
    const tag = `stage-${n}`;
    if (seen.has(n)) errors.push(`${tag}: stage 编号重复`);
    seen.add(n);
    if (typeof st.content !== "string" || !st.content.trim()) errors.push(`${tag}: content 不能为空`);
    const gate = st.gate && typeof st.gate === "object" ? st.gate : null;
    if (!gate || typeof gate.id !== "string" || !gate.id) errors.push(`${tag}: 缺 gate.id`);
    else if (gateIds.size > 0 && !gateIds.has(gate.id)) errors.push(`${tag}: 判据未登记 (${gate.id})`);
    const gateArgs = Array.isArray(gate?.args) ? gate.args.filter((x) => typeof x === "string") : [];
    const manifestPaths = Array.isArray(gate?.manifestPaths) ? gate.manifestPaths.filter((x) => typeof x === "string") : [];
    const writeScopes = Array.isArray(st.writeScopes) ? st.writeScopes.filter((x) => typeof x === "string").map(normalizeScope) : [];
    for (const w of writeScopes) if (!isPosixRel(w)) errors.push(`${tag}: writeScopes 需为相对路径 (${w})`);
    const dependsOn = Array.isArray(st.dependsOn) ? st.dependsOn.filter((x) => Number.isInteger(x)) : (n > 1 ? [n - 1] : []);
    for (const d of dependsOn) {
      if (!allNums.includes(d)) errors.push(`${tag}: dependsOn 指向不存在的阶段 (${d})`);
      else if (d >= n) errors.push(`${tag}: dependsOn 只能指向前序阶段 (${d})`);
    }
    const stageRelease = PLAN_RELEASES.has(st.release) ? st.release : release;
    const baselineHashes = Array.isArray(st.artifactsBaseline) ? st.artifactsBaseline.filter((x) => x && typeof x.path === "string" && /^[0-9a-f]{64}$/.test(String(x.sha256))) : [];
    stages.push({
      stage: n,
      content: String(st.content),
      targetMode: typeof st.targetMode === "string" ? st.targetMode : "new_once",
      cwd: typeof st.cwd === "string" ? st.cwd : null,
      gate: { id: gate?.id ?? null, args: gateArgs, manifestPaths, ...(typeof gate?.cwd === "string" ? { cwd: gate.cwd } : {}), ...(Number.isInteger(gate?.timeoutMs) ? { timeoutMs: gate.timeoutMs } : {}) },
      release: stageRelease,
      writeScopes,
      dependsOn,
      artifactsBaseline: baselineHashes,
      handoffIn: typeof st.handoffIn === "string" ? st.handoffIn : null,
    });
  }
  const specOut = { version: PLAN_VERSION, planId: s.planId ?? null, release, retryMax, maxConcurrent, stages };
  if (errors.length) return { ok: false, errors, spec: specOut };
  return { ok: true, errors: [], spec: specOut, planHash: computePlanHash(specOut) };
}

/** 由计划规格生成队列任务 (status pending; 依赖由派发门控, 下游不提前释放)。 */
export function makeTasksFromPlan(spec, { now = new Date().toISOString(), nextId } = {}) {
  const tasks = [];
  let idSeq = nextId;
  for (const st of spec.stages) {
    tasks.push({
      id: idSeq++,
      content: st.content,
      createdAt: now,
      status: "pending",
      scheduledAt: now,
      targetMode: st.targetMode ?? "new_once",
      ...(st.cwd ? { cwd: st.cwd } : {}),
      planId: spec.planId,
      stage: st.stage,
      dependsOn: st.dependsOn.slice(),
      gate: { ...st.gate },
      release: st.release,
      retry: { max: spec.retryMax, count: 0 },
      writeScopes: st.writeScopes.slice(),
      planMaxConcurrent: spec.maxConcurrent,
      handoffIn: st.handoffIn,
    });
  }
  return tasks;
}

function stateMapOf(planState) {
  if (!planState) return {};
  if (planState.stageState && typeof planState.stageState === "object") return planState.stageState;
  if (planState.stages && !Array.isArray(planState.stages) && typeof planState.stages === "object") return planState.stages; // 旧记录兼容: 运行态曾直接放 stages
  return {};
}
export function stageStateOf(planState, stage) { const m = stateMapOf(planState); return m[String(stage)] ?? m[stage] ?? null; }

/** 活跃任务 (占用在飞/写面/并发槽位的状态) */
export const ACTIVE_STATUSES = new Set(["dispatched", "running", "waiting_human"]);
export function activeTasks(tasks) { return (Array.isArray(tasks) ? tasks : []).filter((t) => ACTIVE_STATUSES.has(t?.status)); }

/**
 * 派发门: 依赖已 accepted、上游产物哈希与钉住值一致、写面不冲突、同会话在飞 ≤1、全局并发槽位。
 * opts: { plan, planState, tasks, currentUpstreamHashes: {stage: hash}, maxConcurrent }
 * 返回 { ok, reason, details }
 */
export function dispatchGate(task, { plan = null, planState = null, tasks = [], currentUpstreamHashes = null } = {}) {
  if (!task || typeof task !== "object") return { ok: false, reason: "bad-task" };
  if (!task.planId) return { ok: true, reason: "no-plan" }; // 旧任务不门控
  if (!planState) return { ok: false, reason: "plan-missing" };
  if (task.planInvalidated === true) return { ok: false, reason: "invalidated", details: { staleReason: task.staleReason ?? null } };
  const stage = task.stage;
  const deps = Array.isArray(task.dependsOn) ? task.dependsOn : [];
  for (const d of deps) {
    const st = stageStateOf(planState, d);
    if (!st || !st.acceptedAt) return { ok: false, reason: "dep-not-accepted", details: { dep: d } };
  }
  if (currentUpstreamHashes && typeof currentUpstreamHashes === "object") {
    for (const d of deps) {
      const st = stageStateOf(planState, d);
      const pinned = st?.artifactHashes ?? null;
      const nowHash = currentUpstreamHashes[d] ?? null;
      if (pinned && nowHash && pinned !== nowHash) return { ok: false, reason: "upstream-hash-mismatch", details: { dep: d, pinned, now: nowHash } };
    }
  }
  const actives = activeTasks(tasks).filter((t) => t !== task && t.id !== task.id);
  if (Array.isArray(task.writeScopes) && task.writeScopes.length) {
    for (const other of actives) if (writeScopeOverlap(task.writeScopes, other.writeScopes)) return { ok: false, reason: "write-scope-busy", details: { otherId: other.id } };
  }
  if (task.sessionId) {
    for (const other of actives) if (other.sessionId === task.sessionId) return { ok: false, reason: "session-inflight", details: { otherId: other.id } };
  }
  const maxConcurrent = Number.isInteger(plan?.maxConcurrent) ? plan.maxConcurrent : (Number.isInteger(task.planMaxConcurrent) ? task.planMaxConcurrent : 2);
  if (actives.length >= maxConcurrent) return { ok: false, reason: "concurrency-limit", details: { active: actives.length, maxConcurrent } };
  return { ok: true, reason: "ok" };
}

/** 合并一次阶段验收 (返回新的 planState; 不改入参)。 */
export function mergeStageAccepted(planState, task, { at = new Date().toISOString(), artifactHashes = null, acceptedBy = "preauth" } = {}) {
  const state = { ...(planState ?? {}) };
  const stages = { ...stateMapOf(planState) };
  const prev = stages[String(task.stage)] ?? {};
  stages[String(task.stage)] = { ...prev, acceptedAt: at, acceptedBy, taskId: task.id, artifactHashes: artifactHashes ?? prev.artifactHashes ?? null };
  return { ...state, stageState: stages };
}

/** 上游被撤销/返工: 下游阶段全部失效 (accepted 的下游撤销, pending 的标 invalidated)。返回 {planState, invalidatedTasks, revokedTaskIds}。 */
export function invalidateDownstream(planState, planId, tasks, fromStage, { at = new Date().toISOString(), reason = "upstream-invalidated" } = {}) {
  const state = { ...(planState ?? {}) };
  const stages = { ...stateMapOf(planState) };
  const invalidatedTasks = [];
  const revokedTaskIds = [];
  const from = Number(fromStage);
  for (const [k, v] of Object.entries(stages)) {
    if (Number(k) > from && v?.acceptedAt) {
      stages[k] = { ...v, acceptedAt: null, invalidatedAt: at, invalidatedReason: reason };
    }
  }
  for (const t of Array.isArray(tasks) ? tasks : []) {
    if (!t || t.planId !== planId) continue;
    if (Number(t.stage) > from && t.status !== "cancelled" && t.status !== "failed") {
      t.planInvalidated = true;
      t.staleReason = reason;
      t.staleAt = at;
      invalidatedTasks.push(t.id);
      if (t.status === "accepted") revokedTaskIds.push(t.id);
    }
  }
  return { planState: { ...state, stageState: stages }, invalidatedTasks, revokedTaskIds };
}

/** 计划快照 (RPC/审计用): 只给只读摘要。 */
export function planSummary(plan, planState) {
  const stages = Array.isArray(plan?.stages) ? plan.stages : [];
  return {
    planId: plan?.planId ?? null,
    planHash: plan?.planHash ?? null,
    importedAt: plan?.importedAt ?? null,
    release: plan?.release ?? null,
    retryMax: plan?.retryMax ?? null,
    maxConcurrent: plan?.maxConcurrent ?? null,
    stageCount: stages.length,
    stages: stages.map((st) => ({ stage: st.stage, gate: st.gate?.id ?? null, release: st.release, dependsOn: st.dependsOn, writeScopes: st.writeScopes, acceptedAt: stageStateOf(planState, st.stage)?.acceptedAt ?? null })),
  };
}
