/**
 * taskqueueControl V1 纯函数层：强停原因登记校验、优先级裁决、续跑条目/journal 归一与续跑文案。
 *
 * 不读宿主、不读文件、不碰 ctx：只做纯计算；运行时状态、宿主调用与 IO 在 lib/index.js 的 apply() 闭包内。
 * 对外稳定契约见 docs/plugins/dsh-taskqueue.md 的 taskqueueControl 节。
 */

/** 服务契约版本（additive 变更不升；删字段/改语义才升）。 */
export const CONTROL_API_VERSION = 1;
/** control journal schema 版本。 */
export const CONTROL_SCHEMA_VERSION = 1;
export const CONTROL_MAX_ATTEMPTS = 5;
export const CONTROL_MAX_CAUSES = 32;
export const CONTROL_HISTORY_MAX = 300;
export const CONTROL_STOPS_MAX = 200;
export const CONTROL_ENTRIES_MAX = 200;
export const CONTROL_TEXT_MAX = 4000;
export const CONTROL_PATH_MAX = 500;
export const CONTROL_FILES_MAX = 100;
export const CONTROL_INFLIGHT_TTL_MS = 30_000;
export const CONTROL_CAUSE_CONTINUATIONS = Object.freeze(["auto", "user-only", "never"]);
export const CONTROL_CONTINUATION_WHEN = Object.freeze(["offpeak", "now"]);

/**
 * 优先级档位（数字越小越优先；0 保留给用户停止/用户指令，不归插件注册）。
 * 插件可直接用档位常量，也可在 1..999 内自定；同档按 id 字典序裁决（确定性，不按注册顺序）。
 */
export const CONTROL_PRIORITY_TIERS = Object.freeze({
	user: 0,
	hardline: 100,
	stepBudget: 200,
	peakPause: 300,
	continuation: 900,
});

/** taskqueue 内置的峰/宽限占位 id（外部不可注册同名）。 */
export const CONTROL_PEAK_PAUSE_ID = "taskqueue/peak-pause";
export const CONTROL_BUILTIN_CAUSE_ID = "taskqueue/step-budget";
export const CONTROL_BUILTIN_OWNER = "dsh-taskqueue";

/** 通用重续消息的 source.kind / summary 前缀。 */
export const CONTROL_CONTINUATION_KIND = "control-continuation";
export const CONTROL_CONTINUATION_SUMMARY_PREFIX = "任务续跑";

const ID_RE = /^[a-z0-9][a-z0-9._/-]{1,63}$/;
const REQUEST_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
const OWNER_RE = /^[A-Za-z0-9@][A-Za-z0-9@._/-]{0,79}$/;

/** 统一失败信封（不抛错；调用方按 ok 判定）。 */
export function controlError(code, message, details = null) {
	const err = { code: String(code || "error"), message: String(message || code || "error") };
	if (details && typeof details === "object" && !Array.isArray(details)) err.details = details;
	return { ok: false, error: err };
}

function cleanText(raw, max) {
	if (typeof raw !== "string") return "";
	return raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
}

function isPlainObject(v) {
	return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** 登记项校验/归一。builtin=true 仅内部调用（绕过保留名/前缀限制，允许无 owner 校验）。 */
export function validateCauseSpec(raw, { builtin = false } = {}) {
	const errors = [];
	const src = isPlainObject(raw) ? raw : {};
	const id = typeof src.id === "string" ? src.id.trim() : "";
	const owner = typeof src.owner === "string" ? src.owner.trim() : "";
	const hookReason = typeof src.hookReason === "string" ? src.hookReason.trim() : "";
	const label = typeof src.label === "string" && src.label.trim() ? cleanText(src.label, 80) : id;
	const priority = Number(src.priority);
	const continuation = src.continuation === undefined ? "user-only" : src.continuation;
	if (!ID_RE.test(id)) errors.push("id 需为 2..64 位小写字母/数字/._-/（首字符小写字母或数字）");
	if (!OWNER_RE.test(owner)) errors.push("owner 需为 1..80 位的包标识（字母/数字/@._/-）");
	if (!builtin && owner === CONTROL_BUILTIN_OWNER) errors.push(`owner "${CONTROL_BUILTIN_OWNER}" 为 taskqueue 保留`);
	if (!builtin && id.startsWith("taskqueue/")) errors.push("id 前缀 taskqueue/ 为保留");
	if (!hookReason || hookReason.length > 160 || /[\u0000-\u001f\s]/.test(hookReason)) errors.push("hookReason 需为 1..160 位不含空白的字符串");
	if (!Number.isInteger(priority) || priority < 1 || priority > 999) errors.push("priority 需为 1..999 的整数（越小越优先；0 保留给用户）");
	if (!CONTROL_CAUSE_CONTINUATIONS.includes(continuation)) errors.push(`continuation 需为 ${CONTROL_CAUSE_CONTINUATIONS.join(" / ")} 之一`);
	if (src.claim !== undefined && src.claim !== null && typeof src.claim !== "function") errors.push("claim 需为函数（同步返回 boolean）");
	if (errors.length) return { ok: false, errors };
	return {
		ok: true,
		errors: [],
		spec: {
			id, owner, hookReason, label, priority, continuation,
			claim: typeof src.claim === "function" ? src.claim : null,
			builtin: builtin === true,
		},
	};
}

/** 优先级比较：a 在 b 前返回负值（priority 小者优先；同档 id 字典序小者优先）。 */
export function compareRank(a, b) {
	const pa = Number.isFinite(Number(a?.priority)) ? Number(a.priority) : 9999;
	const pb = Number.isFinite(Number(b?.priority)) ? Number(b.priority) : 9999;
	if (pa !== pb) return pa - pb;
	return String(a?.id ?? "").localeCompare(String(b?.id ?? ""));
}

/** 在 contender 与 active claims 中按 compareRank 取赢家；赢家是 claim 则返回该 claim，否则 null。 */
export function preemptedByClaim(contender, claims) {
	if (!contender || !Array.isArray(claims) || claims.length === 0) return null;
	const winner = [contender, ...claims].sort(compareRank)[0];
	if (!winner || winner.id === contender.id) return null;
	return winner;
}

/** turn/end reason 是否是被登记的强停原因（aborted/hook + 精确 hookReason）；返回命中的 cause 或 null。 */
export function findRegisteredKillCause(reason, causes) {
	if (!reason || typeof reason !== "object" || reason.kind !== "aborted") return null;
	const cause = reason.reason;
	if (!cause || typeof cause !== "object" || cause.kind !== "hook" || typeof cause.reason !== "string") return null;
	const list = Array.isArray(causes) ? causes : [];
	return list.find((c) => c && c.hookReason === cause.reason) ?? null;
}

/** 单次强停请求校验。 */
export function validateStopRequest(raw) {
	const errors = [];
	const src = isPlainObject(raw) ? raw : {};
	const sessionId = typeof src.sessionId === "string" ? src.sessionId.trim() : "";
	if (!sessionId || sessionId.length > 128) errors.push("sessionId 必填（1..128 字符）");
	let requestId = null;
	if (src.requestId !== undefined && src.requestId !== null) {
		if (typeof src.requestId !== "string" || !REQUEST_ID_RE.test(src.requestId)) errors.push("requestId 需为 1..128 位字母/数字/._:/-");
		else requestId = src.requestId;
	}
	const turn = Number.isInteger(src.turn) && src.turn >= 0 ? src.turn : null;
	const step = Number.isInteger(src.step) && src.step >= 0 ? src.step : null;
	if (errors.length) return { ok: false, errors };
	return { ok: true, errors: [], value: { sessionId, requestId, turn, step } };
}

/** handoff 归一：{ text?, handoffPath?, editedFiles? }；未知键报错。 */
export function normalizeHandoff(raw) {
	if (raw === undefined || raw === null) return { ok: true, errors: [], handoff: null };
	if (!isPlainObject(raw)) return { ok: false, errors: ["handoff 需为对象 { text?, handoffPath?, editedFiles? }"], handoff: null };
	const errors = [];
	const allowed = new Set(["text", "handoffPath", "editedFiles"]);
	for (const k of Object.keys(raw)) if (!allowed.has(k)) errors.push(`handoff.${k} 未知（只认 text / handoffPath / editedFiles）`);
	const out = {};
	if (raw.text !== undefined && raw.text !== null) {
		if (typeof raw.text !== "string") errors.push("handoff.text 需为字符串");
		else if (raw.text.length > CONTROL_TEXT_MAX) errors.push(`handoff.text 超过 ${CONTROL_TEXT_MAX} 字`);
		else if (raw.text.trim()) out.text = cleanText(raw.text, CONTROL_TEXT_MAX);
	}
	if (raw.handoffPath !== undefined && raw.handoffPath !== null) {
		if (typeof raw.handoffPath !== "string") errors.push("handoff.handoffPath 需为字符串");
		else if (raw.handoffPath.length > CONTROL_PATH_MAX) errors.push(`handoff.handoffPath 超过 ${CONTROL_PATH_MAX} 字`);
		else if (raw.handoffPath.trim()) out.handoffPath = cleanText(raw.handoffPath, CONTROL_PATH_MAX);
	}
	if (raw.editedFiles !== undefined && raw.editedFiles !== null) {
		if (!Array.isArray(raw.editedFiles)) errors.push("handoff.editedFiles 需为字符串数组");
		else if (raw.editedFiles.length > CONTROL_FILES_MAX) errors.push(`handoff.editedFiles 最多 ${CONTROL_FILES_MAX} 项`);
		else {
			const files = [];
			for (const f of raw.editedFiles) {
				if (typeof f !== "string" || !f.trim()) { errors.push("handoff.editedFiles 每项需为非空字符串"); continue; }
				if (f.length > CONTROL_PATH_MAX) { errors.push(`handoff.editedFiles 单项超过 ${CONTROL_PATH_MAX} 字`); continue; }
				files.push(cleanText(f, CONTROL_PATH_MAX));
			}
			if (files.length) out.editedFiles = files;
		}
	}
	if (errors.length) return { ok: false, errors, handoff: null };
	return { ok: true, errors: [], handoff: Object.keys(out).length ? out : null };
}

/** 重续请求校验/归一。 */
export function validateContinuationRequest(raw) {
	const errors = [];
	const src = isPlainObject(raw) ? raw : {};
	const sessionId = typeof src.sessionId === "string" ? src.sessionId.trim() : "";
	if (!sessionId || sessionId.length > 128) errors.push("sessionId 必填（1..128 字符）");
	let requestId = null;
	if (src.requestId !== undefined && src.requestId !== null) {
		if (typeof src.requestId !== "string" || !REQUEST_ID_RE.test(src.requestId)) errors.push("requestId 需为 1..128 位字母/数字/._:/-");
		else requestId = src.requestId;
	}
	const when = src.when === undefined || src.when === null ? "offpeak" : src.when;
	if (!CONTROL_CONTINUATION_WHEN.includes(when)) errors.push(`when 需为 ${CONTROL_CONTINUATION_WHEN.join(" / ")} 之一`);
	const userApproved = src.userApproved === true;
	const h = normalizeHandoff(src.handoff);
	if (!h.ok) errors.push(...h.errors);
	if (errors.length) return { ok: false, errors };
	return { ok: true, errors: [], value: { sessionId, requestId, when, userApproved, handoff: h.handoff } };
}

/** 取消重续请求校验。 */
export function validateCancelRequest(raw) {
	const errors = [];
	const src = isPlainObject(raw) ? raw : {};
	const sessionId = typeof src.sessionId === "string" && src.sessionId.trim() ? src.sessionId.trim() : null;
	let requestId = null;
	if (src.requestId !== undefined && src.requestId !== null) {
		if (typeof src.requestId !== "string" || !REQUEST_ID_RE.test(src.requestId)) errors.push("requestId 需为 1..128 位字母/数字/._:/-");
		else requestId = src.requestId;
	}
	if (!sessionId && !requestId) errors.push("sessionId 与 requestId 至少给一个");
	if (sessionId && sessionId.length > 128) errors.push("sessionId 超过 128 字符");
	if (errors.length) return { ok: false, errors };
	return { ok: true, errors: [], value: { sessionId, requestId } };
}

/** 续跑消息正文（通用前缀 + 调用方 handoff）；不承诺特定时段（now/offpeak 都可用）。 */
export function buildControlContinuationText({ causeLabel = "", handoff = null } = {}) {
	const label = cleanText(causeLabel || "", 80) || "公共强停";
	const lines = [
		`[任务续跑] 本会话此前因「${label}」被强制终止。请先核对会话中已完成的操作与未完成的工具调用，避免重复有副作用的步骤，然后从断点继续原任务；若已布置新的交接任务，请以交接任务为准，不要重复执行。`
	];
	if (handoff && typeof handoff === "object") {
		const extra = [];
		if (handoff.handoffPath) extra.push(`交接文档：${handoff.handoffPath}`);
		if (Array.isArray(handoff.editedFiles) && handoff.editedFiles.length) extra.push(`最近编辑文件（供接续参考）：\n${handoff.editedFiles.map((p) => `- ${p}`).join("\n")}`);
		if (handoff.text) extra.push(handoff.text);
		if (extra.length) lines.push("", "【交接信息】", ...extra);
	}
	return lines.join("\n");
}

function normalizeEntry(raw, sid) {
	if (!isPlainObject(raw)) return null;
	const sessionId = typeof raw.sessionId === "string" && raw.sessionId ? raw.sessionId : String(sid ?? "");
	if (!sessionId) return null;
	const requestId = typeof raw.requestId === "string" && raw.requestId ? raw.requestId : "";
	if (!requestId) return null;
	const when = CONTROL_CONTINUATION_WHEN.includes(raw.when) ? raw.when : "offpeak";
	const phase = ["pending", "resuming"].includes(raw.phase) ? raw.phase : "pending";
	const h = normalizeHandoff(raw.handoff);
	const requestedAtMs = Number.isFinite(Number(raw.requestedAtMs)) ? Number(raw.requestedAtMs) : (Date.parse(String(raw.requestedAt ?? "")) || 0);
	const exitSeq = Number.isInteger(raw.exitSeq) ? raw.exitSeq : null;
	const killAtMs = Number.isFinite(Number(raw.killAtMs)) ? Number(raw.killAtMs) : null;
	return {
		requestId,
		sessionId,
		causeId: typeof raw.causeId === "string" ? raw.causeId : "",
		owner: typeof raw.owner === "string" ? raw.owner : "",
		when,
		handoff: h.ok ? h.handoff : null,
		userApproved: raw.userApproved === true,
		phase,
		attempts: Number.isInteger(raw.attempts) && raw.attempts >= 0 ? raw.attempts : 0,
		requestedAt: typeof raw.requestedAt === "string" ? raw.requestedAt : (requestedAtMs ? new Date(requestedAtMs).toISOString() : new Date().toISOString()),
		requestedAtMs,
		exitSeq,
		killAtMs,
		lastError: typeof raw.lastError === "string" ? raw.lastError.slice(0, 200) : null,
	};
}

function normalizeStop(raw, sid) {
	if (!isPlainObject(raw)) return null;
	const sessionId = typeof raw.sessionId === "string" && raw.sessionId ? raw.sessionId : String(sid ?? "");
	if (!sessionId) return null;
	return {
		sessionId,
		causeId: typeof raw.causeId === "string" ? raw.causeId : "",
		owner: typeof raw.owner === "string" ? raw.owner : "",
		hookReason: typeof raw.hookReason === "string" ? raw.hookReason : "",
		turn: Number.isInteger(raw.turn) ? raw.turn : null,
		at: typeof raw.at === "string" ? raw.at : new Date().toISOString(),
		seq: Number.isInteger(raw.seq) ? raw.seq : null,
		exitClass: typeof raw.exitClass === "string" ? raw.exitClass : "killed-by-hook",
	};
}

function normalizeRequest(raw, rid) {
	if (!isPlainObject(raw)) return null;
	const requestId = typeof raw.requestId === "string" && raw.requestId ? raw.requestId : String(rid ?? "");
	if (!requestId) return null;
	const kind = ["stop", "continuation", "cancel"].includes(raw.kind) ? raw.kind : "continuation";
	return {
		requestId,
		kind,
		causeId: typeof raw.causeId === "string" ? raw.causeId : "",
		sessionId: typeof raw.sessionId === "string" ? raw.sessionId : "",
		when: CONTROL_CONTINUATION_WHEN.includes(raw.when) ? raw.when : null,
		state: typeof raw.state === "string" ? raw.state : "unknown",
		reason: typeof raw.reason === "string" ? raw.reason.slice(0, 200) : null,
		attempts: Number.isInteger(raw.attempts) && raw.attempts >= 0 ? raw.attempts : 0,
		at: typeof raw.at === "string" ? raw.at : new Date().toISOString(),
		atMs: Number.isFinite(Number(raw.atMs)) ? Number(raw.atMs) : 0,
	};
}

export function emptyControlJournal() {
	return { schemaVersion: CONTROL_SCHEMA_VERSION, stops: {}, entries: {}, requests: {} };
}

function trimByTime(map, max, timeOf) {
	const keys = Object.keys(map);
	if (keys.length <= max) return;
	keys.sort((a, b) => timeOf(map[b]) - timeOf(map[a]));
	for (const k of keys.slice(max)) delete map[k];
}

/** journal 容错归一：坏字段不 throw；按上限保留最近项。 */
export function normalizeControlJournal(raw) {
	const src = isPlainObject(raw) ? raw : {};
	const out = emptyControlJournal();
	const stops = isPlainObject(src.stops) ? src.stops : {};
	for (const [sid, r] of Object.entries(stops)) {
		const v = normalizeStop(r, sid);
		if (v) out.stops[v.sessionId] = v;
	}
	trimByTime(out.stops, CONTROL_STOPS_MAX, (x) => Date.parse(x.at) || 0);
	const entries = isPlainObject(src.entries) ? src.entries : {};
	for (const [sid, r] of Object.entries(entries)) {
		const v = normalizeEntry(r, sid);
		if (v && v.causeId) out.entries[v.sessionId] = v;
	}
	trimByTime(out.entries, CONTROL_ENTRIES_MAX, (x) => x.requestedAtMs || 0);
	const requests = isPlainObject(src.requests) ? src.requests : {};
	for (const [rid, r] of Object.entries(requests)) {
		const v = normalizeRequest(r, rid);
		if (v) out.requests[v.requestId] = v;
	}
	trimByTime(out.requests, CONTROL_HISTORY_MAX, (x) => x.atMs || Date.parse(x.at) || 0);
	return out;
}

/** 公开 cause 投影（去掉函数/内部字段）。 */
export function publicCause(c) {
	if (!c) return null;
	return {
		id: c.id,
		owner: c.owner,
		hookReason: c.hookReason,
		label: c.label,
		priority: c.priority,
		continuation: c.continuation,
		builtin: c.builtin === true,
	};
}
