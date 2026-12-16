/**
 * 错峰步数宽限（step-budget）纯函数层。
 *
 * 不读宿主、不读文件、不碰 ctx：只做配置归一、步数状态机、turn/end 分类、
 * 「已布置错峰任务」判定、低谷续跑判定与文案构造；便于 nodes 离线静态断言。
 * 运行时状态与 IO 在 lib/index.js 的 apply() 闭包内（与 pause 闸门同域）。
 */

/** 本功能强制终止当前回合的 hook reason（turn/end aborted.hook.reason 的精确值）。 */
export const STEP_BUDGET_KILL_REASON = "dsh-taskqueue/step-budget";
/** 触发时插入会话的 notice 消息 source.kind（不是用户气泡）。 */
export const STEP_BUDGET_INSTRUCTION_KIND = "offpeak-step-budget";
/** 低谷续跑消息 source.kind（不是用户气泡、不冒充重启续跑）。 */
export const STEP_BUDGET_CONTINUATION_KIND = "offpeak-continuation";
/** 续跑消息 form/summary（客户端可按 source.kind 专用渲染；未知时回退通用通知）。 */
export const STEP_BUDGET_CONTINUATION_SUMMARY = "错峰出行 · 低谷续跑";
export const STEP_BUDGET_TRIGGER_SUMMARY = "错峰出行 · 再允许 N 步";
export const STEP_BUDGET_NOMINAL_SUMMARY = "错峰出行 · 步数用满";
/** 隐藏余量：对 agent 只告知 N 步，程序实际在 N+5 步边界强制终止。 */
export const STEP_BUDGET_GRACE_STEPS = 5;
export const STEP_BUDGET_STEPS_DEFAULT = 10;
export const STEP_BUDGET_STEPS_MIN = 1;
export const STEP_BUDGET_STEPS_MAX = 50;
export const STEP_BUDGET_RESUME_MAX_ATTEMPTS = 5;
export const STEP_BUDGET_JOURNAL_SCHEMA = 1;
/** 「已布置错峰任务」只认 agent 工具创建；用户命令/面板/RPC/拦截不算。 */
export const STEP_BUDGET_HANDOFF_KIND = "agent_tool";
/** 与自动暂停关系的统一口径（mode.get.stepBudget.note / 命令文案引用；设置卡由客户端线展示）。 */
export const STEP_BUDGET_INDEPENDENCE_NOTE = "与自动暂停独立；同时开启时宽限优先；关闭自动暂停不影响本项；只开自动暂停仍是纯暂停";

/** 步数配置归一：1..50 的整数；其余（含缺省/非法）回默认 10。 */
export function normalizeStepBudgetSteps(raw, fallback = STEP_BUDGET_STEPS_DEFAULT) {
	const n = typeof raw === "number" ? raw : Number(raw);
	if (Number.isInteger(n) && n >= STEP_BUDGET_STEPS_MIN && n <= STEP_BUDGET_STEPS_MAX) return n;
	return fallback;
}

/** 开关归一：只有显式 true 才开。 */
export function normalizeStepBudgetEnabled(raw) {
	return raw === true;
}

/** 空 journal（独立文件 plugin-data/taskqueue/step-budget.json）。 */
export function emptyJournal() {
	return { schemaVersion: STEP_BUDGET_JOURNAL_SCHEMA, entries: {}, seen: {} };
}

function normalizeJournalEntry(raw, sid) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const sessionId = typeof raw.sessionId === "string" && raw.sessionId ? raw.sessionId : String(sid ?? "");
	if (!sessionId) return null;
	const phaseRaw = typeof raw.phase === "string" ? raw.phase : "";
	const phase = ["active", "pending", "resuming", "failed"].includes(phaseRaw) ? phaseRaw : (raw.phase === "done" ? "done" : "pending");
	const triggeredAtMs = Number.isFinite(Number(raw.triggeredAtMs)) ? Number(raw.triggeredAtMs) : Date.parse(String(raw.triggeredAt ?? "")) || 0;
	return {
		sessionId,
		phase,
		windowKey: typeof raw.windowKey === "string" ? raw.windowKey : "",
		windowStartMs: Number.isFinite(Number(raw.windowStartMs)) ? Number(raw.windowStartMs) : triggeredAtMs,
		triggeredAt: typeof raw.triggeredAt === "string" ? raw.triggeredAt : (triggeredAtMs ? new Date(triggeredAtMs).toISOString() : new Date().toISOString()),
		triggeredAtMs,
		triggerTurn: Number.isInteger(raw.triggerTurn) ? raw.triggerTurn : null,
		triggerStep: Number.isInteger(raw.triggerStep) ? raw.triggerStep : null,
		allowedSteps: normalizeStepBudgetSteps(raw.allowedSteps),
		graceSteps: Number.isInteger(raw.graceSteps) && raw.graceSteps >= 0 ? raw.graceSteps : STEP_BUDGET_GRACE_STEPS,
		stepsUsed: Number.isInteger(raw.stepsUsed) && raw.stepsUsed >= 0 ? raw.stepsUsed : 0,
		nominalWarned: raw.nominalWarned === true,
		exitClass: typeof raw.exitClass === "string" ? raw.exitClass : "",
		killReason: typeof raw.killReason === "string" ? raw.killReason : "",
		exitSeq: Number.isInteger(raw.exitSeq) ? raw.exitSeq : null,
		exitAt: typeof raw.exitAt === "string" ? raw.exitAt : null,
		lastTurnEnd: raw.lastTurnEnd && typeof raw.lastTurnEnd === "object" ? raw.lastTurnEnd : null,
		resumeAttempts: Number.isInteger(raw.resumeAttempts) && raw.resumeAttempts >= 0 ? raw.resumeAttempts : 0,
		resumeMessageId: typeof raw.resumeMessageId === "string" ? raw.resumeMessageId : null,
		lastError: typeof raw.lastError === "string" ? raw.lastError : null,
		updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null
	};
}

/** journal 容错归一：缺文件/坏字段不 throw；断页的条目按 pending 保留（由低谷对账定生死）。 */
export function normalizeJournal(raw) {
	const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
	const out = emptyJournal();
	const entries = src.entries && typeof src.entries === "object" && !Array.isArray(src.entries) ? src.entries : {};
	for (const [sid, rawEntry] of Object.entries(entries)) {
		const e = normalizeJournalEntry(rawEntry, sid);
		if (e && e.phase !== "done") out.entries[e.sessionId] = e;
	}
	const seen = src.seen && typeof src.seen === "object" && !Array.isArray(src.seen) ? src.seen : {};
	const seenKeys = Object.keys(seen).slice(-200);
	for (const k of seenKeys) if (typeof seen[k] === "string" && seen[k]) out.seen[k] = seen[k];
	return out;
}

/**
 * 触发判定（甲：暂停闸门软停）。调用方先算出 pauseGate 的 wouldPause 条件，再叠加开关/会话资格/降级/同峰窗。
 * @returns {boolean}
 */
export function canTriggerStepBudget({ enabled, eligible, degraded, exempt, turnAllowed, step, messagesEmpty, peakNow, nextAtMs, nowMs, minLeadMs, alreadyTriggered } = {}) {
	if (enabled !== true) return false;
	if (eligible !== true || degraded === true) return false;
	if (exempt === true || turnAllowed === true) return false;
	if (!(Number(step) >= 2)) return false;
	if (messagesEmpty !== true) return false;
	if (peakNow !== true) return false;
	if (!Number.isFinite(nextAtMs)) return false;
	if (Number.isFinite(nowMs) && Number.isFinite(minLeadMs) && nextAtMs - nowMs < minLeadMs) return false;
	if (alreadyTriggered === true) return false;
	return true;
}

/** 新建一条 active 预算条目（触发步计入 N，stepsUsed 由调用方在放行触发步后置 1）。 */
export function createStepBudgetEntry({ sessionId, windowKey, allowedSteps, graceSteps = STEP_BUDGET_GRACE_STEPS, nowMs = Date.now(), turn = null, step = null, windowStartMs = null } = {}) {
	const steps = normalizeStepBudgetSteps(allowedSteps);
	return {
		sessionId: String(sessionId ?? ""),
		phase: "active",
		windowKey: typeof windowKey === "string" ? windowKey : "",
		windowStartMs: Number.isFinite(Number(windowStartMs)) ? Number(windowStartMs) : nowMs,
		triggeredAt: new Date(nowMs).toISOString(),
		triggeredAtMs: nowMs,
		triggerTurn: Number.isInteger(turn) ? turn : null,
		triggerStep: Number.isInteger(step) ? step : null,
		allowedSteps: steps,
		graceSteps: Number.isInteger(graceSteps) && graceSteps >= 0 ? graceSteps : STEP_BUDGET_GRACE_STEPS,
		stepsUsed: 0,
		nominalWarned: false,
		exitClass: "",
		killReason: "",
		exitSeq: null,
		exitAt: null,
		lastTurnEnd: null,
		resumeAttempts: 0,
		resumeMessageId: null,
		lastError: null,
		updatedAt: new Date(nowMs).toISOString()
	};
}

/**
 * 单步状态机（active 条目）。
 * 释放优先级高于计步/终止：feature off / pause off / 豁免 / 非高峰 ⇒ release（不杀）。
 * 达到 allowedSteps + graceSteps 时在 pre-step 返回 kill（该步不进入、不计步）。
 * stepsUsed === allowedSteps 时（名义 N 步已走完、即将进入余量）返回 nominal=true 供注入提醒。
 */
export function stepBudgetStep({ entry, nowMs = Date.now(), peakNow, exempt, featureOn } = {}) {
	if (!entry || entry.phase !== "active") return { action: "none" };
	if (featureOn !== true) return { action: "release", reason: "feature-off" };
	if (exempt === true) return { action: "release", reason: "exempt" };
	if (peakNow !== true) return { action: "release", reason: "offpeak" };
	const maxSteps = entry.allowedSteps + entry.graceSteps;
	if (entry.stepsUsed >= maxSteps) return { action: "kill", stepsUsed: entry.stepsUsed, maxSteps };
	const nominal = entry.stepsUsed === entry.allowedSteps && entry.nominalWarned !== true;
	return { action: "allow", stepsUsed: entry.stepsUsed + 1, maxSteps, nominal };
}

/**
 * turn/end reason 真实枚举 → 退出分类（见 dsh-session/src/types.ts TurnEndReasonMap）。
 * @returns {{exitClass:string, resume:boolean, native?:boolean}}
 */
export function classifyTurnEnd(reason, killReason = STEP_BUDGET_KILL_REASON) {
	if (!reason || typeof reason !== "object") return { exitClass: "open", resume: false, native: true };
	switch (reason.kind) {
		case "completed": return { exitClass: "self-ended", resume: false };
		case "blocked": return { exitClass: "blocked", resume: false };
		case "max-tokens": return { exitClass: "max-tokens", resume: true };
		case "error": return { exitClass: "error-exit", resume: true };
		case "interrupted": return { exitClass: "interrupted", resume: false, native: true };
		case "forked": return { exitClass: "forked", resume: false };
		case "aborted": {
			const cause = reason.reason;
			if (!cause || typeof cause !== "object") return { exitClass: "aborted-unknown", resume: false };
			switch (cause.kind) {
				case "hook":
					return cause.reason === killReason
						? { exitClass: "killed-by-budget", resume: true }
						: { exitClass: "other-hook", resume: false };
				case "user": return { exitClass: "user-stop", resume: false };
				case "parent": return { exitClass: "parent-stop", resume: false };
				case "disposed": return { exitClass: "native-disposed", resume: false, native: true };
				case "legacy": return { exitClass: "legacy", resume: false };
				default: return { exitClass: "aborted-unknown", resume: false };
			}
		}
		default: return { exitClass: "unknown", resume: false };
	}
}

/** 从 turn/end data 构造可持久化的精简记录（reason 原文保留 kind/reason，不存错误堆栈）。 */
export function summarizeTurnEnd(reason, killReason = STEP_BUDGET_KILL_REASON) {
	const cls = classifyTurnEnd(reason, killReason);
	const out = { kind: reason && typeof reason === "object" ? String(reason.kind ?? "") : "", exitClass: cls.exitClass };
	if (reason && typeof reason === "object" && reason.kind === "aborted" && reason.reason && typeof reason.reason === "object") {
		out.causeKind = String(reason.reason.kind ?? "");
		if (typeof reason.reason.reason === "string") out.hookReason = reason.reason.reason;
	}
	if (reason && typeof reason === "object" && reason.kind === "error" && reason.error && typeof reason.error === "object") {
		if (typeof reason.error.code === "string") out.errorCode = reason.error.code;
	}
	return out;
}

/**
 * 「已布置错峰任务」机械判定（拍板 4）：
 * 只认 createdBySessionId===sid && createdByKind==='agent_tool'、非 draft、且 createdAt 在窗口内；
 * 任务状态不限；旧任务无 provenance 不做兜底。
 */
export function isHandoffScheduledBySession(task, sessionId, windowStartMs = 0) {
	if (!task || typeof task !== "object") return false;
	if (!sessionId || task.createdBySessionId !== sessionId) return false;
	if (task.createdByKind !== STEP_BUDGET_HANDOFF_KIND) return false;
	if (task.trigger === "none" || task.draft === true) return false;
	if (Number.isInteger(task.id) && task.id < 0) return false;
	const createdMs = Date.parse(String(task.createdAt ?? ""));
	if (windowStartMs > 0) {
		if (!Number.isFinite(createdMs) || createdMs < windowStartMs) return false;
	}
	return true;
}

/**
 * 低谷续跑判定（纯函数）：按拍板 5 的互斥优先级给出 resume 与原因码。
 * 所有输入由调用方从会话日志/任务表/agent 状态现读后传入。
 */
export function evaluateResume({
	lastTurnEnd,
	killReason = STEP_BUDGET_KILL_REASON,
	handoffTask = false,
	nativeResume = false,
	restartContinuation = false,
	ownContinuation = false,
	newTurnAfterExit = false,
	agentRunning = false,
	inboxPending = false,
	sessionMissing = false,
	featureEnabled = true
} = {}) {
	const cls = classifyTurnEnd(lastTurnEnd, killReason);
	const base = { exitClass: cls.exitClass };
	if (sessionMissing) return { ...base, resume: false, reason: "session-missing" };
	if (agentRunning) return { ...base, resume: false, reason: "already-running" };
	if (inboxPending) return { ...base, resume: false, reason: "inbox-pending" };
	if (nativeResume) return { ...base, resume: false, reason: "native-resumed" };
	if (restartContinuation) return { ...base, resume: false, reason: "restart-continuation" };
	if (ownContinuation) return { ...base, resume: false, reason: "own-continuation" };
	if (newTurnAfterExit) return { ...base, resume: false, reason: "new-activity" };
	if (handoffTask) return { ...base, resume: false, reason: "handoff-task" };
	if (featureEnabled !== true) return { ...base, resume: false, reason: "feature-off" };
	if (cls.exitClass === "killed-by-budget") return { ...base, resume: true, reason: "killed-by-budget" };
	if (cls.exitClass === "error-exit") return { ...base, resume: true, reason: "error-exit" };
	if (cls.exitClass === "max-tokens") return { ...base, resume: true, reason: "max-tokens" };
	return { ...base, resume: false, reason: cls.exitClass || "not-eligible" };
}

/** 触发时对 agent 的告知：只告知 N 步，绝不提 +5 隐藏余量。 */
export function buildStepBudgetTriggerText({ steps, turn = null, step = null } = {}) {
	const n = normalizeStepBudgetSteps(steps);
	const where = (Number.isInteger(turn) && Number.isInteger(step)) ? `第 ${turn} 回合第 ${step} 步前` : "当前步骤边界";
	return `[错峰步数宽限] 当前处于高峰时段，错峰步数宽限已生效；现已再允许 ${n} 步（含当前这一步）。请在接下来的 ${n} 步内完成当前任务；若无法在 ${n} 步内完成，请先做必要落盘并写一页交接摘要，然后调用 queue_add(target="new_once", content="<给新对话的交接与续跑说明>") 布置一条错峰任务（若决定本会话继续，可改用 target="session"），随后结束本回合。若 ${n} 步内完成，请直接正常结束。`;
}

/** 名义 N 步用满时的提醒：不透露 +5，也不承诺精确剩余步数。 */
export function buildStepBudgetNominalText({ steps } = {}) {
	const n = normalizeStepBudgetSteps(steps);
	return `[错峰步数宽限] 已用满 ${n} 步；请立即结束回合，或完成交接并布置错峰任务，程序即将强制终止本回合。`;
}

/** 低谷续跑消息：按退出类别给不同事实句，不重复有副作用的操作。 */
export function buildStepBudgetContinuationText({ exitClass = "" } = {}) {
	let why = "此前在高峰因步数宽限被强制终止";
	if (exitClass === "error-exit") why = "此前因异常/网络问题退出而中断";
	else if (exitClass === "max-tokens") why = "此前因输出达到上限而中断";
	return `[错峰出行 · 低谷续跑] 现在是低谷时段；本会话${why}。请先核对会话中已完成的操作与未完成的工具调用，避免重复有副作用的步骤，然后从断点继续原任务；若已布置错峰交接任务，请以交接任务为准，不要重复执行。`;
}

/** 触发/收尾/终止/释放/续跑横幅文案（调用方统一经 appendQueueBanner 发；稳定 cardKey 由调用方加）。 */
export function buildStepBudgetBanner({ event, steps, stepsUsed, triggerStep, exitClass, reason } = {}) {
	const n = normalizeStepBudgetSteps(steps);
	if (event === "trigger") {
		return {
			title: `⏱ 高峰 · 再允许 ${n} 步${Number.isInteger(triggerStep) ? `（第 ${triggerStep} 步后）` : ""}`,
			lines: [
				`已放行（不进入暂停等待）；共再允许 ${n} 步`,
				`请在 ${n} 步内完成，或交接并调用 queue_add(target="new_once") 布置错峰任务`,
				"查看/关闭: /queue step-budget status | off"
			]
		};
	}
	if (event === "nominal") {
		return { title: `⏳ 步数宽限 · 已用满 ${n} 步`, lines: ["请立即结束回合或完成交接并布置错峰任务", "程序即将强制终止本回合"] };
	}
	if (event === "kill") {
		return { title: "⏹ 步数宽限 · 本回合已强制终止", lines: ["已到步数上限；低谷将自动续跑（未布置错峰任务/未自行结束时）"] };
	}
	if (event === "resume") {
		return { title: "▶ 低谷续跑 · 已补续跑消息", lines: [`原因: ${exitClass || "步数宽限/异常退出"}`] };
	}
	if (event === "release") {
		return { title: "▶ 步数宽限解除", lines: [`原因: ${reason || "已恢复放行"}`] };
	}
	if (event === "failed") {
		return { title: "⚠ 低谷续跑失败", lines: [`已重试 ${STEP_BUDGET_RESUME_MAX_ATTEMPTS} 次；请人工检查会话或 /queue step-budget status`] };
	}
	return { title: "错峰步数宽限", lines: [] };
}
