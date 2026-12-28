import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { readFile, mkdir, appendFile } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import { homedir } from "node:os";
import { join as joinPath } from "node:path";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { verifyRegistry, runControls, runGate, manifestSha, sha256File } from "./gates.js";
import { isMechanized, STATUS as MECH_STATUS, HEALTH as MECH_HEALTH, onClaim, readyToEvaluate, manifestGate, decideOutcome, applyGateRun, acceptPatch, revokeAcceptedPatch, healthOf, retryMaxOf, retryCountOf, releaseOf, gateArgsOf, MECH_STATUS_TEXT } from "./mech.js";
import { validatePlanSpec, makeTasksFromPlan, dispatchGate, invalidateDownstream, planSummary } from "./plan.js";
import { decideSignOutcome, awaySuppresses } from "./mech.js";
import {
	STEP_BUDGET_KILL_REASON,
	STEP_BUDGET_INSTRUCTION_KIND,
	STEP_BUDGET_CONTINUATION_KIND,
	STEP_BUDGET_CONTINUATION_SUMMARY,
	STEP_BUDGET_GRACE_STEPS,
	STEP_BUDGET_RESUME_MAX_ATTEMPTS,
	STEP_BUDGET_INDEPENDENCE_NOTE,
	normalizeStepBudgetSteps,
	normalizeStepBudgetEnabled,
	normalizeJournal as normalizeStepBudgetJournal,
	emptyJournal as emptyStepBudgetJournal,
	canTriggerStepBudget,
	createStepBudgetEntry,
	stepBudgetStep,
	classifyTurnEnd,
	summarizeTurnEnd,
	isHandoffScheduledBySession,
	evaluateResume,
	buildStepBudgetTriggerText,
	buildStepBudgetNominalText,
	buildStepBudgetContinuationText,
	buildStepBudgetBanner
} from "./step-budget.js";
import {
	CONTROL_API_VERSION,
	CONTROL_SCHEMA_VERSION,
	CONTROL_MAX_ATTEMPTS,
	CONTROL_MAX_CAUSES,
	CONTROL_HISTORY_MAX,
	CONTROL_STOPS_MAX,
	CONTROL_ENTRIES_MAX,
	CONTROL_INFLIGHT_TTL_MS,
	CONTROL_PRIORITY_TIERS,
	CONTROL_PEAK_PAUSE_ID,
	CONTROL_BUILTIN_CAUSE_ID,
	CONTROL_BUILTIN_OWNER,
	CONTROL_CONTINUATION_KIND,
	CONTROL_CONTINUATION_SUMMARY_PREFIX,
	controlError,
	validateCauseSpec,
	validateStopRequest,
	validateContinuationRequest,
	validateCancelRequest,
	compareRank,
	preemptedByClaim,
	findRegisteredKillCause,
	buildControlContinuationText,
	normalizeControlJournal,
	publicCause
} from "./control.js";
import {
	resolveWorkspaceSelection,
	workspaceById,
	workspaceMainDirectory,
	workspacesByMainDirectory,
	resolveExplicitWorkspace,
	resolveNewSessionTarget,
	applyNewSessionTargetToTask,
} from "./ws-binding.js";
import { createFiberRuntime, createTickLoop } from "./fiber-runtime.js";

/** 数据根：DSH_HOME（缺省 ~/.dsh）；本插件自有数据落 <root>/plugin-data/taskqueue/。 */
const DSH_HOME = process.env.DSH_HOME || joinPath(homedir(), ".dsh");
const PLUGIN_DATA = joinPath(DSH_HOME, "plugin-data", "taskqueue");
/** 2026-12-17 首批 SQLite 迁移：tasks/locks 落 taskqueue.db，其余配置/状态落 KV；旧 JSON 只读留档。 */
const TASKQUEUE_DB_FILE = process.env.DSH_TASKQUEUE_DB_FILE || joinPath(PLUGIN_DATA, "taskqueue.db");
/** SQLite 存储运行态：apply() 开头 initTaskqueueStorage() 设置；sqlite / degraded（库坏、helper 不可用或自动迁移失败：旧 JSON 仅只读应急，运行时唯一写面=SQLite）/ uninitialized。 */
let storage = { mode: "uninitialized", store: null, mod: null, error: "", note: "", dbFile: TASKQUEUE_DB_FILE, migration: null };
const COMPAT_DIR = process.env.DSH_COMPAT_DIR || joinPath(DSH_HOME, "plugin-data", "host-compat");
const LOG_DIR = joinPath(DSH_HOME, "logs", "taskqueue");

/**
 * @ericality/dsh-taskqueue (本地辅助插件, 非官方包)
 *
 * 客户端任务队列:
 *   - 不着急的需求先丢进队列, 到"低谷时段"(官方价半价窗口)自动派发给 agent 执行;
 *   - 也可以指定时间执行 (--at);
 *   - 也可以指定"容器重启后"执行 (--on restart / when="restart", v0.6.0): 容器每次
 *     重启后的首个 tick 自动派发, 每次重启只尝试一次 (派发失败保持排队,
 *     下次重启再试 —— "已重启未发送又重启, 则再次重启后发送");
 *     重启检测基于 /proc/1/stat 的 PID1 starttime 变化 (容器重启必然新进程),
 *     状态文件持久化 lastBootId 记录上次已处理的重启。
 *   - 派发前可随时查看/修改/取消。
 *
 * 低谷时段判定: 每次从官方定价页解析"高峰时段为北京时间..."定义
 * (当前: 周一至周五 9-12/14-18 为高峰, 其余空闲), 缓存 30 分钟;
 * 解析失败回退内置定义。官方调整时段会自动跟随。
 *
 * 会话绑定 (v0.3.1, 默认): 任务直接绑定 queue_add 时的当前会话 —— 横幅、
 * 任务、执行、回复都在同一个会话, 对应关系清晰。若入队时会话还是"新会话"
 * (blank, 无 turn/start), 立即 followup 一条极简确认消息让 agent 跑一个轻量
 * turn 完成"转正"(真实 turn/start → 侧边栏可见、离开不消失、不会被 GUI 当
 * 新会话复用); 该 turn 只回复一句确认, 不执行任何操作, 成本极低
 * (~0.01~0.05 元, 实测待部署后确认)。
 *
 * 专属会话 (v0.3.0, 保留但默认不启用, config.ownSession=true 开启): 每个任务
 * 排队时新建独立会话派发到自己的窗口; 专属会话创建失败时回退绑定创建它的会话。
 * 派发时优先投递回任务绑定会话(离线时按 /queue target 设置的兜底目标,
 * 再退到任意在线会话)。
 *
 * 即时反馈 (v0.3.0): queue_add 成功后向当前会话注入 notice/banner 横幅
 * (kind="queue", 非 surface 事件 → 不进入模型历史、不消耗 token),
 * 由 dsh-notice-banner client 插件渲染成蓝色"任务队列"弹窗 —— 入队唯一提示。
 *
 * 自动标题 (v0.3.1): 入队时即给会话设置确定性标题"任务 #N · 内容前缀"
 * (source="user" 固定, 不触发 LLM 标题生成、不覆盖已有标题), agent 第一次
 * 回复前标题必然已在; 另注册 session_rename 模型工具, agent 可顺手改得更贴切。
 * 派发末尾提示 (v0.3.2): 派发消息在用户任务内容之后追加一段固定提示, 要求
 * agent 第一次回答时根据当前对话内容用 session_rename 把本会话标题重命名为
 * 贴切的任务标题 —— 侧边栏标题由 agent 按实际任务内容定, 而非固定前缀。
 *
 * 取消 (v0.3.1): 转正会话若只绑定本任务一个 pending 任务, 取消时归档该会话
 * (workspaceRegistry.archiveSession → 从侧边栏移出, 可恢复); 专属会话则 dispose。
 * queue_edit 可修改排队中任务内容。
 *
 * 可编辑队列面板 (v0.4.0): 注册框架通用 RPC 通道 /queue (list/edit/cancel/runnow),
 * 供 dsh-notice-banner 的队列横幅内嵌面板调用 —— 浏览器里直接查看/编辑/取消/
 * 立即派发排队任务, 不走模型回合、零 token; 派发前可改, 下发后只读。
 *
 * 派发: 通过 agent.followup 把任务文本作为 user message(source.kind="user",
 * 与 /goal 插件一致)投递到目标会话, 在对话中显示为一条普通用户消息记录,
 * agent 空闲后执行。
 *
 * 斜杠命令:
 *   /queue add <内容>                   入队, 绑当前会话, 等低谷自动执行
 *   /queue add --at "HH:mm|YYYY-MM-DD HH:mm" <内容>   指定时间执行
 *   /queue add --on restart <内容>     容器重启后自动执行 (v0.6.0; v0.8.5 起同样遵循错峰: 高峰重启则等低谷)
 *   /queue add -r <内容>               同 --on restart (v0.6.1, iOS 单横线简写)
 *   /queue list                         查看队列
 *   /queue cancel <id>                  取消
 *   /queue edit <id> <新内容>           修改内容
 *   /queue run-now <id>                 立即执行
 *   /queue target [会话id]              查看/设置兜底派发目标会话
 *
 * 阶段 2（2026-09-13 · C2 线）· 通知 hub 生产者 + 共享库接入:
 *   - **G2/G3 生产者**: `queue.dispatched`(派发成功) / `queue.cancelled`(人工取消两态) /
 *     `queue.failed`(状态机终态统一出口 setTerminal) —— 经 `ctx.get("notifyHub")`,
 *     **优先 `sendNotification`、回退 `send`**; payload `{taskId,title,status,at,by?}`(title ≤60);
 *     缺服务 ⇒ 静默跳过; 全程 try/catch ⇒ **通知失败绝不影响队列主流程**（详见 docs/plugins/dsh-taskqueue.md）;
 *   - **横幅写入**改走 `@ericality/dsh-banner-kit` 的 `emit()`（payload 与 rev 语义逐字等价 ⇒ 恒 start/rev=0）;
 *   - bundle 化（v0.12.1, 2026-11-25 W6a）：补 dsh.manifestVersion / dsh.bundle.patch / engines / locale / icon；数据根改由 DSH_HOME 派生（自有文件落 <root>/plugin-data/taskqueue/）。
 *   - 客户端设置卡（v0.12.2, 2026-11-25 W7c）：注册槽迁 plugins.bundle.config（key=包名；bundle 详情页配置段）；服务端 RPC 与持久化不变。
 */
export const name = "dsh-taskqueue";

/* ------------------------------------------------------------------ 错误码出口（T2 接线）
 * 内联自 `scripts/errcode/template-helper.js`（守 §1.1「各插件自带薄 helper ≤20 行」+ D19 零跨包 import）。
 * 出口名 = `reportErr`（§1.1 冻结；`report` 在本仓另是闸门申报契约，两者不得混用）；返回 void、永不 throw。
 * 落 `<root>/logs/taskqueue/error-fallback/<PKG>.log`（D23；本批不写宿主数据根，§2.0-4）= 闸门/reporter 缺席时的兜底写入器（D2）。
 * ⚠️ 与模板的唯一差异（已在报告登记）：内层函数**匿名**（模板里叫 `reportErr`）—— 否则门禁
 *    `scripts/error-surface-lint.mjs` 的出口抽取会把**函数定义行**当成一次出口调用（默认参数不是对象属性
 *    => 误计 `joinKeyMissing`），污染既有读数。`site` 帧位与语义逐字不变。
 */
const PKG = "dsh-taskqueue";
function makeReportErr(root = DSH_HOME) {
	const dir = `${root}/logs/taskqueue/error-fallback`;
	return function ({ code, detail = "", severity = "log", site = "" } = {}) {
		try {
			if (typeof code !== "string" || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(code) || code.length > 24) return;
			const d = String(detail).replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
			const sv = ["log", "state", "user"].includes(severity) ? severity : "log";
			const s = site || (new Error().stack || "").split("\n")[2]?.trim().replace(/^at\s+/, "").replace(/^(.+?)\s+\((.+)\)$/, "$2#$1").replace("file://", "") || "(anon)";
			mkdirSync(dir, { recursive: true });
			appendFileSync(`${dir}/${PKG}.log`, `${new Date().toISOString()} | ${PKG}.${code} | ${sv} | ${s} | ${d}\n`);
		} catch (e) { process.stderr.write(`errcode: ${PKG} ${e?.message ?? e}\n`); }
	};
}
const reportErr = makeReportErr();
// 注意: 插件 ctx 只能解析 inject 声明的服务 (fiber.store 机制) —— v0.4.0 起
// 队列可编辑面板需要浏览器端 RPC 通道, 故注入 connection (dsh-client-connection,
// web profile 基础 bundle 必有); 未声明的服务 (如 workspaceRegistry) ctx.get 返回
// undefined, 属既有限制。
export const inject = ["commands", "agents", "tools", "connection"];

// ================= host-compat 能力声明 (阶段 1 契约 §3; RD-1) =================
/** 本插件声明需要的能力 (§3 key; 必须与 package.json `dshCompat.seams` 集合相等 — RD-1) */
const REQUIRES = ["sessionEvents", "sessionAppend", "eventTypeRegistry", "rpcHandle", "commands", "tools", "agents", "attachments"]; // `#A59`: 通道面优先 channelFace（fetch），rpcHandle 仍在 registerRpc 的 fail-safe 回退路径使用 ⇒ 必须与 package.json `dshCompat.seams` 集合相等（RD-1，批一 b.4）
/** 缺这些能力 ⇒ BLOCKED (§3/D1: 缺失会导致"发错指令/写错数据") */
/** 缺这些能力 ⇒ **路径级** BLOCKED (RD-20; 与 package.json `dshCompat.blocked` 同源, 此处仅为"读 package.json 失败"时的回退) */
const BLOCKED_FALLBACK = ["eventTypeRegistry", "agents"];
/** §3 key → §4 seam 函数名 (§4 v1 冻结面); `commands`/`tools`/`agents` 无 seam (RD-10) ⇒ 走宿主服务存在性 */
const SEAM_OF = { sessionEvents: "readSessionEvents", sessionAppend: "appendNotice", eventTypeRegistry: "ensureEventTypes", rpcHandle: "rpcHandle", attachments: "saveAttachments" };
/** 自身元信息: 版本 + 路径级阻断清单 (RD-20)。**禁止静态 import JSON** (避免与 package.json 双写漂移);
 *  运行时读自身 package.json; 读失败 ⇒ {version:"unknown", blocked:null} (调用方回退内置常量并告警)。 */
function ownMeta() {
	try {
		const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
		return {
			version: pkg?.version ?? "unknown",
			blocked: Array.isArray(pkg?.dshCompat?.blocked) ? pkg.dshCompat.blocked : null
		};
	} catch { return { version: "unknown", blocked: null }; }
}
/** §4.10: host-compat 不可用时插件自己写状态分片 (§5 单写者: 只写自己的分片; 0600) */
function writeShard(ctx, entry) {
	try {
		const dir = `${COMPAT_DIR}/compat-status.d`;
		mkdirSync(dir, { recursive: true });
		// 分片形状照 RD-15 裁定 (扁平 8 键, 不套 plugins[]): schema/id/version/state/missing/blocked/note/probedAt
		writeFileSync(`${dir}/${entry.id}.json`, JSON.stringify({ schema: 1, ...entry, probedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
	} catch (err) {
		ctx.logger?.warn?.(`dsh-taskqueue: 适配状态分片写入失败 (仅内存态): ${String(err?.message ?? err)}`);
	}
}

const STATE_FILE = process.env.DSH_TASKQUEUE_STATE_FILE || joinPath(PLUGIN_DATA, "taskqueue.json");
// v0.7.0: 错峰出行模式 (offpeak mode) —— 设置里开启后, 高峰期间所有用户消息
// (已有/新会话) 默认入队 (客户端把 session.prompt 转成 /queue RPC add), 平峰/关闭时正常发送。
const MODE_FILE = process.env.DSH_TASKQUEUE_MODE_FILE || joinPath(PLUGIN_DATA, "offpeak-mode.json");
/** v0.21.0: 错峰步数宽限运行时 journal（与配置/任务表分离；env 仅测试/隔离场重定向用）。 */
const STEP_BUDGET_FILE = process.env.DSH_TASKQUEUE_STEP_BUDGET_FILE || joinPath(PLUGIN_DATA, "step-budget.json");
/** v0.24.0: taskqueueControl 运行态（强停观测/待续跑/请求幂等历史）；SQLite KV key=control，旧 JSON 只读兜底。 */
const CONTROL_FILE = process.env.DSH_TASKQUEUE_CONTROL_FILE || joinPath(PLUGIN_DATA, "control.json");
/** 左栏常驻入口等界面状态（计划书 d.3）：独立 ui.json（任务队列的 mode/settings 文件均属行为配置，不放界面偏好）。 */
const UI_FILE = process.env.DSH_TASKQUEUE_UI_FILE || joinPath(PLUGIN_DATA, "ui.json");
const PLANS_FILE = joinPath(PLUGIN_DATA, "plans.json");
const AWAY_FILE = joinPath(PLUGIN_DATA, "away.json");
const UI_DEFAULTS = Object.freeze({ sidebarEntry: false });
function normalizeUi(raw) { return { sidebarEntry: raw?.sidebarEntry === true }; }
async function readUiPrefs() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.readKv(storage.store, "ui", null);
		if (!r.ok) { LOG(`ui 读取失败: ${r.error}`); return { ...UI_DEFAULTS }; }
		return normalizeUi(r.value);
	}
	try { return normalizeUi(JSON.parse(await readFile(UI_FILE, "utf8"))); } catch { return { ...UI_DEFAULTS }; }
}
async function writeUiPrefs(patch) {
	const cur = await readUiPrefs();
	const next = normalizeUi({ ...cur, ...(patch || {}) });
	if (storage.mode === "sqlite") {
		const w = storage.mod.writeKv(storage.store, "ui", next);
		return w.ok ? { ok: true, ui: next } : { ok: false, error: { code: "internal", message: `ui 写库失败: ${w.error}` } };
	}
	return { ok: false, error: { code: "internal", message: `存储降级（只读），ui 写入停用: ${storage.error || "SQLite 不可用"}` } };
}
const PRICING_PAGE_URL = "https://api-docs.deepseek.com/zh-cn/quick_start/pricing";
const WINDOW_CACHE_TTL_MS = 30 * 60 * 1000;
const CHECK_INTERVAL_MS = 60000;
// 派发后超过该时长仍未消费(消息丢失)才重派发, 避免和正常执行竞态
const REDISPATCH_GRACE_MS = 2 * 60 * 1000; // ⚠️ 已废弃(E): 旧"丢消息重发"宽限期, 由 claim 观测+熔断取代

// ---------- E 降级 / 熔断 (2026-09-10; 原则: 缺能力静默停用, 禁止重试风暴) ----------
// 单向状态机: pending(排队) → dispatched(已派发) → done | failed; cancelled 为人工终态。
// 自动路径**只处理 pending**; dispatched 若无 claim 只会被观测/熔断为 failed, **永不自动重发**。
// 2026-09-09 事故链: 无终态 + "丢消息重发"校验在 0.1.2 resume 语义下把已执行任务误判为丢失
//   → 每 ~3 分钟无限重发历史任务。本段即针对该链的 fail-safe 改造。
const SCHEMA_VERSION = 4;                 // 状态表版本(v4: 机械化完成判定字段; 落盘后可用于确认新代码已装载)
const TASK_FAIL_BREAKER = 3;              // 同任务连续 N 次无 claim/派发异常 → failed(停发该任务)
const TICK_FAIL_BREAKER = 5;              // tick 全局连续异常 ≥N 次 → 自动派发路径整体停用
const CLAIM_TIMEOUT_MS = 10 * 60 * 1000;  // 派发后多久仍无 claim 且不在 inbox → 记一次"未确认"
const TERMINAL_STATUS = new Set(["done", "failed", "cancelled", "accepted"]); // accepted: 机械化完成的终态 (可被产物漂移撤销, 撤销走显式 patch)
// 派发消息末尾的固定提示 (v0.3.2): 除用户输入的任务内容外, 追加一段指令,
// 要求 agent 在第一次回答时根据当前对话内容用 session_rename 工具把本会话
// 标题重命名为贴切的任务标题 —— 派发窗口在侧边栏的标题贴合实际任务。
const DISPATCH_TRAILING_HINT =
	"\n\n[末尾提示] 请在第一次回答时, 根据当前对话内容, 用 session_rename 工具把本会话标题重命名为贴切的任务标题。";

/* ================= 批四（2026-11-24 用户要求）: 派发消息开头/结尾可配置 =================
 * 用户原话：「对于队列派发的任务 之前写死了开头和结尾 这两个也要变成可配置项目」。
 * · 两项模板：`prefix`（开头，必填、非空、须让 {content} 出现在 prefix/suffix 之一）与 `suffix`（结尾，可空=不追加）。
 * · 占位符：`{id}` 任务编号、`{content}` 任务内容（单遍替换；内容里的花括号不会被二次展开）；未知占位符**原样保留**并在 get/set 响应里给 warnings（不静默改写）。
 * · 默认值 = 批前逐字：prefix `[任务队列] 【自动调度任务 #{id}】 {content}` + suffix = `DISPATCH_TRAILING_HINT` ⇒ 默认配置下派发消息与批前**字节一致**（判据见批四 harness）。
 * · 持久化：自有文件 `DISPATCH_SETTINGS_FILE`（0600，原子写；缺失/损坏 ⇒ 回落默认值 + diag，绝不阻断派发）。
 * · 实时读取：`dispatchTask` 每次派发前读一次 ⇒ 改动**下次派发生效**（无需重启）。 */
// 位置 = <DSH_HOME>/plugin-data/taskqueue/taskqueue-settings.json；`DSH_TASKQUEUE_SETTINGS_FILE` 仅测试/隔离场重定向用（生产不设）。
const DISPATCH_SETTINGS_FILE = process.env.DSH_TASKQUEUE_SETTINGS_FILE || joinPath(PLUGIN_DATA, "taskqueue-settings.json");
// v0.16.0: schemaVersion 2 —— 增 templates(offpeak/at/restart 三类) 与 model(全局派发默认)。
//   旧文件 (schemaVersion 1 / 无该字段) 读取时按 v2 归一并在 apply 期自动迁移写回 (migrateDispatchSettingsFile)。
const DISPATCH_SETTINGS_SCHEMA = 2;
const DISPATCH_PLACEHOLDERS = ["id", "content"];
const DISPATCH_TEMPLATE_LIMITS = { prefix: 500, suffix: 2000, total: 20000 };
const DISPATCH_TEMPLATE_DEFAULTS = Object.freeze({
	prefix: "[任务队列] 【自动调度任务 #{id}】 {content}",
	suffix: DISPATCH_TRAILING_HINT
});
/** v0.23.0：高峰期前置提示 —— 可配置文本；错峰出行开启 + 高峰期时，在用户消息进入模型前插入一条 notice。
 *  默认空串（不发送）；不改变 dispatch 模板 schema（additive 字段，schemaVersion 仍为 2）。 */
export const PEAK_NOTICE_MAX = 2000;
export const PEAK_NOTICE_DEFAULT = "";
export const PEAK_NOTICE_PLACEHOLDERS = Object.freeze(["steps"]);
const PEAK_NOTICE_SOURCE_KIND = "offpeak-peak-notice";
const PEAK_NOTICE_SUMMARY = "高峰期前置提示";
/** 高峰期提示占位符（单遍替换；仅 {steps} 取「错峰步数」；未知占位符原样保留）。 */
export function applyPeakNoticePlaceholders(template, vars) {
	const tpl = typeof template === "string" ? template : String(template ?? "");
	const v = vars && typeof vars === "object" ? vars : {};
	return tpl.replace(/\{steps\}/g, (m) => (v.steps === undefined || v.steps === null ? m : String(v.steps)));
}
/** 渲染高峰前置提示（去首尾空白；空串 = 不发送）。 */
export function renderPeakNotice(template, vars) {
	return applyPeakNoticePlaceholders(template, vars).trim();
}
/** 高峰期前置提示校验（长度/控制字符/未知占位符；未知占位符只 warning 不拒绝，按派发模板同口径）。 */
export function validatePeakNotice(input) {
	const errors = [];
	const warnings = [];
	const text = typeof input === "string" ? input : (input === null || input === undefined ? "" : String(input));
	if (text.includes("\0")) errors.push("高峰期提示不得包含 NUL 字符");
	if (text.length > PEAK_NOTICE_MAX) errors.push(`高峰期提示长度 ${text.length} 超上限 ${PEAK_NOTICE_MAX}`);
	const unknown = new Set();
	for (const m of text.matchAll(/\{([A-Za-z0-9_.\-]+)\}/g)) {
		if (!PEAK_NOTICE_PLACEHOLDERS.includes(m[1])) unknown.add(m[1]);
	}
	for (const k of unknown) warnings.push(`高峰期提示未知占位符 \{${k}\} 将原样保留（可用：{steps} = 错峰步数，默认 10）`);
	return { ok: errors.length === 0, errors, warnings, normalized: text };
}
/** 纯函数：是否在本次 pre-step 注入高峰期前置提示（由 handler 做真正插入）。
 *  口径（用户 2026-12-21）：错峰出行开启 + 高峰期 + 实际送达模型的用户消息前；错峰出行关闭不生效；
 *  本会话豁免（选择立即发送）照常触发；无文本不发送。 */
export function decidePeakNoticeInjection({ decisionKind, messages, aborted = false, enabled = false, peak = false, text = "", alreadyInjected = false } = {}) {
	if (aborted === true) return { inject: false, reason: "aborted", insertAt: -1 };
	if (decisionKind !== "enter") return { inject: false, reason: "decision-not-enter", insertAt: -1 };
	if (enabled !== true) return { inject: false, reason: "offpeak-off", insertAt: -1 };
	if (peak !== true) return { inject: false, reason: "not-peak", insertAt: -1 };
	if (alreadyInjected === true) return { inject: false, reason: "already-injected", insertAt: -1 };
	if (typeof text !== "string" || text.trim() === "") return { inject: false, reason: "no-text", insertAt: -1 };
	const list = Array.isArray(messages) ? messages : [];
	const insertAt = list.findIndex((m) => m && m.source && m.source.kind === "user");
	if (insertAt < 0) return { inject: false, reason: "no-user-message", insertAt: -1 };
	return { inject: true, reason: "ok", insertAt };
}
/** v0.16.0: 模板层级的三类触发 (任务级 > 类型模板 > 全局默认, 字段级回落)。 */
const DISPATCH_TEMPLATE_TYPES = ["offpeak", "at", "restart"];
/** v0.16.7（任务 #400）：尾部重命名提示策略 —— 控制「全局/类型级结尾文案」（默认即要求 agent 首次回答时 session_rename 的重命名提示）是否派发。
 *  · "off"（默认）：不追加（用户 2026-12-07 口径：默认不派发）；
 *  · "newSessionFirst"：仅当**本次派发新建了会话**（new_once 首次 / new_each 每次）时追加，其余（会话自建、对话中入队、复用会话）不追加。
 *  2026-12-08 用户现读口径修正：开关**管全局/类型级的结尾文案**（不再按"是否等于默认文本"做字节比较，旧文案/空白差异不再误判为自定义而绕过开关）；
 *  只有**任务级显式改写**（创建任务时手动覆写的 task.template.suffix）优先级高于开关，照常派发。 */
export const RENAME_HINT_POLICIES = Object.freeze(["off", "newSessionFirst"]);
export const RENAME_HINT_POLICY_DEFAULT = "off";
/** v0.16.7（任务 #400）：「无下发条件」任务（待办）—— 不占序列号、不自动派发，只能立即派发或待指定条件下发。 */
export const TRIGGER_NONE = "none";
/** v0.16.0: 会话目标三态 (旧 "new" 读作 new_once)。 */
const TARGET_MODE_VALUES = ["new_once", "new_each", "session"];
/** v0.16.0: 派发档位取值 (留空 = 跟随模型默认)。 */
const MODEL_EFFORTS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
/** v0.16.0: 指定时间重复 —— 间隔四档 (分钟/小时/天/周) 与次数边界。 */
const REPEAT_UNIT_MS = Object.freeze({ minute: 60 * 1000, hour: 60 * 60 * 1000, day: 24 * 60 * 60 * 1000, week: 7 * 24 * 60 * 60 * 1000 });
const REPEAT_MIN_INTERVAL_MS = 60 * 1000;
const REPEAT_MAX_INTERVAL_MS = 366 * 24 * 60 * 60 * 1000;
const REPEAT_MAX_COUNT = 10000;
/** 批四纯函数：单遍替换合法占位符（{id}/{content}）；未知/非法占位符原样保留（不吞、不改写）。 */
export function applyDispatchPlaceholders(template, vars) {
	const tpl = typeof template === "string" ? template : String(template ?? "");
	const v = vars && typeof vars === "object" ? vars : {};
	return tpl.replace(/\{(id|content)\}/g, (m, k) => (v[k] === undefined || v[k] === null ? m : String(v[k])));
}
/** 批四纯函数：渲染一条派发消息（prefix + suffix；suffix 空串 ⇒ 只返回 prefix 渲染结果）。 */
export function renderDispatchMessage(task, settings) {
	const s = settings && typeof settings === "object" ? settings : DISPATCH_TEMPLATE_DEFAULTS;
	const vars = { id: task?.id ?? "", content: task?.content ?? "" };
	return applyDispatchPlaceholders(s.prefix ?? DISPATCH_TEMPLATE_DEFAULTS.prefix, vars)
		+ applyDispatchPlaceholders(s.suffix ?? DISPATCH_TEMPLATE_DEFAULTS.suffix, vars);
}
/**
 * v0.19.x（#423 第3项 C1）纯函数：把 `agent/pre-step` 本批 claimed 消息分成「本插件确认消息」与「其余消息」。
 * 只有 `ours.length > 0 && rest.length === 0`（纯确认批次）才允许把本步改成空 turn；
 * 混合批次绝不能丢真实用户消息（调用方只剔除 ours，保留 rest 与正常注入）。
 * confirmIds 由调用方传入（Map/Set 均可；Map 键即 messageId）。
 */
export function partitionConfirmBatch(claimed, confirmIds) {
	const list = Array.isArray(claimed) ? claimed : [];
	let ids = null;
	if (confirmIds instanceof Map || confirmIds instanceof Set) ids = confirmIds;
	else if (Array.isArray(confirmIds)) ids = new Set(confirmIds);
	const ours = [];
	const rest = [];
	for (const m of list) {
		if (m && typeof m.id === "string" && ids && ids.has(m.id)) ours.push(m);
		else rest.push(m);
	}
	return { ours, rest, pure: ours.length > 0 && rest.length === 0 };
}
/**
 * 批四纯函数：模板校验。返回 { ok, errors[], warnings[], normalized }。
 * 裁决（写入响应/手册）：① 开头**不允许为空**（空开头会让派发消息失去来源标识；若只想"仅内容"可写 `{content}`）；
 *   ② `{content}` 必须出现在 prefix 或 suffix 至少一处（否则任务内容会丢，agent 拿不到任务）；
 *   ③ 未知占位符**不拒绝**、原样保留并给 warnings（用户要求"原样保留并提示"）；
 *   ④ 长度上限 prefix≤500 / suffix≤2000 / 渲染后总长≤20000（防超长注入）。
 */
export function validateDispatchTemplates(input = {}) {
	const errors = [];
	const warnings = [];
	const prefix = typeof input.prefix === "string" ? input.prefix : String(input.prefix ?? "");
	const suffix = typeof input.suffix === "string" ? input.suffix : String(input.suffix ?? "");
	if (!prefix.trim()) errors.push("开头（prefix）不允许为空（若要仅保留任务内容，用 `{content}`）");
	if (prefix.length > DISPATCH_TEMPLATE_LIMITS.prefix) errors.push(`开头长度 ${prefix.length} 超上限 ${DISPATCH_TEMPLATE_LIMITS.prefix}`);
	if (suffix.length > DISPATCH_TEMPLATE_LIMITS.suffix) errors.push(`结尾长度 ${suffix.length} 超上限 ${DISPATCH_TEMPLATE_LIMITS.suffix}`);
	if (prefix.includes("\0") || suffix.includes("\0")) errors.push("模板不得包含 NUL 字符");
	const combo = prefix + suffix;
	if (!/\{content\}/.test(combo)) errors.push("`{content}` 必须出现在开头或结尾至少一处（否则任务内容会丢失）");
	const unknown = new Set();
	for (const m of combo.matchAll(/\{([A-Za-z0-9_.\-]+)\}/g)) {
		if (!DISPATCH_PLACEHOLDERS.includes(m[1])) unknown.add(m[1]);
	}
	for (const k of unknown) warnings.push(`未知占位符 \{${k}\} 将原样保留（可用：{id} 任务编号、{content} 任务内容）`);
	const sampleTask = { id: 1, content: "{content}" };
	const rendered = applyDispatchPlaceholders(prefix, sampleTask) + applyDispatchPlaceholders(suffix, sampleTask);
	if (rendered.length > DISPATCH_TEMPLATE_LIMITS.total) errors.push(`模板渲染后长度 ${rendered.length} 超上限 ${DISPATCH_TEMPLATE_LIMITS.total}`);
	return { ok: errors.length === 0, errors, warnings, normalized: { prefix, suffix } };
}
/** 模型选择归一（provider/model/reasoningEffort 三串；全空 ⇒ null）。 */
export function normalizeModelObject(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const provider = typeof raw.provider === "string" ? raw.provider.trim() : "";
	const model = typeof raw.model === "string" ? raw.model.trim() : "";
	const effortRaw = typeof raw.reasoningEffort === "string" ? raw.reasoningEffort.trim() : "";
	if (!provider && !model && !effortRaw) return null;
	return { provider, model, ...(effortRaw ? { reasoningEffort: effortRaw } : {}) };
}

/** v0.16.0：模型覆盖载荷校验（要覆盖就必须给 provider 与 model；档位可选但必须在取值表内）。 */
export function validateModelPayload(raw) {
	if (raw === null || raw === undefined) return { model: null, error: null };
	if (typeof raw !== "object" || Array.isArray(raw)) return { model: null, error: "model 必须是对象或 null（null = 清除覆盖）" };
	const provider = typeof raw.provider === "string" ? raw.provider.trim() : "";
	const model = typeof raw.model === "string" ? raw.model.trim() : "";
	const effort = typeof raw.reasoningEffort === "string" ? raw.reasoningEffort.trim() : "";
	if (!provider || !model) return { model: null, error: "model 需要 provider 与 model 两个非空字符串" };
	if (effort && !MODEL_EFFORTS.includes(effort)) return { model: null, error: `model.reasoningEffort 必须是 ${MODEL_EFFORTS.join(" / ")} 之一（留空 = 跟随模型默认）` };
	return { model: { provider, model, ...(effort ? { reasoningEffort: effort } : {}) }, error: null };
}

/** v0.16.0：配置归一（schemaVersion 2；templates 三类逐字段归一，空串 = 未配置 ⇒ 回落全局默认）。 */
export function normalizeDispatchSettings(raw) {
	const src = raw && typeof raw === "object" ? raw : {};
	const tpl = src.templates && typeof src.templates === "object" && !Array.isArray(src.templates) ? src.templates : {};
	const normType = (v) => {
		const o = v && typeof v === "object" && !Array.isArray(v) ? v : {};
		return {
			prefix: typeof o.prefix === "string" ? o.prefix : "",
			suffix: typeof o.suffix === "string" ? o.suffix : ""
		};
	};
	return {
		schemaVersion: DISPATCH_SETTINGS_SCHEMA,
		prefix: typeof src.prefix === "string" ? src.prefix : DISPATCH_TEMPLATE_DEFAULTS.prefix,
		suffix: typeof src.suffix === "string" ? src.suffix : DISPATCH_TEMPLATE_DEFAULTS.suffix,
		templates: { offpeak: normType(tpl.offpeak), at: normType(tpl.at), restart: normType(tpl.restart) },
		model: normalizeModelObject(src.model),
		// v0.16.7（任务 #400）：尾部重命名提示策略（缺键/非法值 ⇒ off = 默认不派发，与用户口径一致）
		renameHintPolicy: RENAME_HINT_POLICIES.includes(src.renameHintPolicy) ? src.renameHintPolicy : RENAME_HINT_POLICY_DEFAULT,
		// v0.23.0：高峰期前置提示（默认空串 = 不发送）
		peakNotice: typeof src.peakNotice === "string" ? src.peakNotice : PEAK_NOTICE_DEFAULT
	};
}
/** v0.16.0：整份配置校验 —— 全局默认 + 三类模板各自的**组合后**模板都按 validateDispatchTemplates 同口径校验。 */
export function validateDispatchSettings(raw) {
	const s = normalizeDispatchSettings(raw);
	const errors = [];
	const warnings = [];
	const g = validateDispatchTemplates({ prefix: s.prefix, suffix: s.suffix });
	errors.push(...g.errors);
	warnings.push(...g.warnings);
	for (const type of DISPATCH_TEMPLATE_TYPES) {
		const t = s.templates[type];
		const composed = { prefix: t.prefix !== "" ? t.prefix : s.prefix, suffix: t.suffix !== "" ? t.suffix : s.suffix };
		const v = validateDispatchTemplates(composed);
		for (const e of v.errors) errors.push(`${type} 模板：${e}`);
		for (const w of v.warnings) warnings.push(`${type} 模板：${w}`);
	}
	if (s.model) {
		const m = validateModelPayload(s.model);
		if (m.error) errors.push(`全局派发默认模型：${m.error}`);
	}
	// v0.16.7（任务 #400）：尾部提示策略取值校验（normalize 已归一，这里给 config.set 显式报错）
	if (!RENAME_HINT_POLICIES.includes(s.renameHintPolicy)) errors.push(`renameHintPolicy 必须是 ${RENAME_HINT_POLICIES.join(" / ")} 之一`);
	// v0.23.0：高峰期前置提示校验（空串 = 不发送，合法）
	const pn = validatePeakNotice(s.peakNotice);
	errors.push(...pn.errors);
	warnings.push(...pn.warnings);
	return { ok: errors.length === 0, errors, warnings: [...new Set(warnings)], normalized: s };
}
/** 批四：读取配置（缺失=默认可继续；解析/校验失败 ⇒ 默认 + ok:false，由派发方记 diag 后继续）。 */
export async function readDispatchSettings() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.readKv(storage.store, "dispatch-settings", null);
		if (!r.ok) return { ok: false, reason: `store:${r.error}`, settings: normalizeDispatchSettings(null), source: "default", warnings: [] };
		if (!r.found) return { ok: true, settings: normalizeDispatchSettings(null), source: "default", warnings: [] };
		const raw = r.value;
		const settings = normalizeDispatchSettings(raw);
		const v = validateDispatchSettings(settings);
		if (!v.ok) return { ok: false, reason: `invalid:${v.errors.join("；")}`, settings: normalizeDispatchSettings(null), source: "default", warnings: [] };
		const legacy = !Number.isInteger(raw?.schemaVersion) || raw.schemaVersion < DISPATCH_SETTINGS_SCHEMA;
		return { ok: true, settings, source: "file", warnings: v.warnings, legacySchema: legacy ? (Number.isInteger(raw?.schemaVersion) ? raw.schemaVersion : 1) : null };
	}
	try {
		const raw = JSON.parse(await readFile(DISPATCH_SETTINGS_FILE, "utf8"));
		const settings = normalizeDispatchSettings(raw);
		const v = validateDispatchSettings(settings);
		if (!v.ok) return { ok: false, reason: `invalid:${v.errors.join("；")}`, settings: normalizeDispatchSettings(null), source: "default", warnings: [] };
		const legacy = !Number.isInteger(raw?.schemaVersion) || raw.schemaVersion < DISPATCH_SETTINGS_SCHEMA;
		return { ok: true, settings, source: "file", warnings: v.warnings, legacySchema: legacy ? (Number.isInteger(raw?.schemaVersion) ? raw.schemaVersion : 1) : null };
	} catch (err) {
		if (err && err.code === "ENOENT") return { ok: true, settings: normalizeDispatchSettings(null), source: "default", warnings: [] };
		return { ok: false, reason: `${err?.code ?? "parse"}:${String(err?.message ?? err).slice(0, 120)}`, settings: normalizeDispatchSettings(null), source: "default", warnings: [] };
	}
};
/** v0.16.0：旧 settings 文件自动迁移到 schemaVersion 2（幂等；apply 期调用一次；失败只记 diag 不阻断）。 */
export async function migrateDispatchSettingsFile() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.readKv(storage.store, "dispatch-settings", null);
		if (!r.ok) return { ok: false, migrated: false, reason: `store:${r.error}` };
		if (!r.found) return { ok: true, migrated: false, schemaVersion: DISPATCH_SETTINGS_SCHEMA };
		const raw = r.value;
		const ver = Number.isInteger(raw?.schemaVersion) ? raw.schemaVersion : 1;
		if (ver >= DISPATCH_SETTINGS_SCHEMA) return { ok: true, migrated: false, schemaVersion: ver };
		const next = normalizeDispatchSettings(raw);
		const v = validateDispatchSettings(next);
		if (!v.ok) return { ok: false, migrated: false, reason: v.errors.join("；") };
		const w = storage.mod.writeKv(storage.store, "dispatch-settings", next);
		if (!w.ok) return { ok: false, migrated: false, reason: `store:${w.error}` };
		return { ok: true, migrated: true, from: ver, schemaVersion: DISPATCH_SETTINGS_SCHEMA };
	}
	if (storage.mode === "degraded") return { ok: false, migrated: false, reason: `storage:${storage.error || "SQLite 不可用"}` };
	// 非 SQLite（降级只读）：不再写旧 settings；读取路径 readDispatchSettings 仍归一旧 JSON。
	return { ok: false, migrated: false, reason: `storage:${storage.error || "SQLite 不可用"}` };
}

// ---------- v0.16.0: 目标三态 / 头尾模板层级 / 派发模型 / 指定时间重复 (纯函数, 导出供判据) ----------
/** 触发类型（模板层级用）：容器重启 / 指定时间 / 等低谷。 */
export function taskTriggerType(task) {
	if (task?.trigger === "restart") return "restart";
	if (typeof task?.scheduledAt === "string" && task.scheduledAt) return "at";
	return "offpeak";
}
/** 目标三态归一：旧 "new" 读作 new_once；无 targetMode 按"有 sessionId = session / 无 = new_once"。 */
export function normalizeTargetMode(task) {
	const mode = task?.targetMode;
	if (mode === "new_each") return "new_each";
	if (mode === "new" || mode === "new_once") return "new_once";
	if (mode === "session") return "session";
	return task?.sessionId ? "session" : "new_once";
}
/** RPC target 载荷归一：接受 new / new_once / new_each / session（旧 "new" 等价 new_once）。 */
export function normalizeTargetPayload(raw) {
	if (raw === null || raw === undefined) return { target: null, error: null };
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { target: null, error: "target 必须是对象" };
	const mode = raw.mode === "new" ? "new_once" : raw.mode;
	if (!TARGET_MODE_VALUES.includes(mode)) return { target: null, error: `target.mode 必须是 ${TARGET_MODE_VALUES.join(" / ")}（旧值 new 等价 new_once）` };
	if (mode === "session") {
		const sid = typeof raw.sessionId === "string" ? raw.sessionId.trim() : "";
		if (!sid) return { target: null, error: "target.mode=session 需要 target.sessionId" };
		return { target: { mode: "session", sessionId: sid }, error: null };
	}
	return { target: { mode, sessionId: null }, error: null };
}
/** v0.16.0：重复载荷归一（只对 trigger=at 开放；count=null = 始终重复）。 */
export function normalizeRepeatPayload(raw) {
	if (raw === null || raw === undefined) return { repeat: null, error: null };
	if (typeof raw !== "object" || Array.isArray(raw)) return { repeat: null, error: "repeat 必须是对象或 null" };
	const intervalMs = Number(raw.intervalMs);
	if (!Number.isFinite(intervalMs) || intervalMs < REPEAT_MIN_INTERVAL_MS || intervalMs > REPEAT_MAX_INTERVAL_MS) {
		return { repeat: null, error: `repeat.intervalMs 需为 ${REPEAT_MIN_INTERVAL_MS}~${REPEAT_MAX_INTERVAL_MS} 毫秒（分钟/小时/天/周四档，最小 1 分钟）` };
	}
	const c = raw.count;
	if (c === null || c === undefined) return { repeat: { intervalMs, count: null }, error: null };
	const n = Number(c);
	if (!Number.isInteger(n) || n < 1 || n > REPEAT_MAX_COUNT) return { repeat: null, error: `repeat.count 需为 1~${REPEAT_MAX_COUNT} 的整数，或 null 表示始终重复` };
	return { repeat: { intervalMs, count: n }, error: null };
}
/** v0.16.0：重复参数的人话摘要（面板/命令/横幅共用口径）。 */
export function repeatSummary(repeat) {
	const ms = Number(repeat?.intervalMs);
	if (!Number.isFinite(ms) || ms <= 0) return "";
	const units = [["week", "周", REPEAT_UNIT_MS.week], ["day", "天", REPEAT_UNIT_MS.day], ["hour", "小时", REPEAT_UNIT_MS.hour], ["minute", "分钟", REPEAT_UNIT_MS.minute]];
	let text = `每 ${Math.round(ms / 60000)} 分钟`;
	for (const [, label, size] of units) {
		if (ms % size === 0) { text = `每 ${ms / size} ${label}`; break; }
	}
	const count = repeat?.count;
	return `${text} · ${count === null || count === undefined ? "始终重复" : count + " 次"}`;
}
/** v0.16.0：任务级模板归一（只允许 prefix/suffix 两串；空串 = 该字段不覆盖）。 */
/* ================= v0.18.0（2026-12-11 任务队列附件支持，方案 A） =================
 * 附件字节经 host-compat 新增能力键/seam（saveAttachments/attachmentLimits）存成**宿主附件引用**；
 * 任务只存可序列化引用元数据，派发时把引用转成宿主消息内容块（ImageBlock/FileBlock）。
 * 宿主接触点全在 host-compat（R7）；本插件不直接 ctx.get("attachments")。
 * ===================================================================================== */
/** 模块级 seams 引用（apply 内局部 `seams` 的镜像；供模块级附件 seam 包装使用） */
let seamsRef = null;
const ATTACHMENT_TYPES = ["image", "file"];
const ATTACHMENT_MAX_PARTS = 20; // 防御上限（宿主另有 maxImagesPerMessage）

/** 附件 seam 包装（永不 throw；缺能力/旧版 host-compat ⇒ {ok:false,reason:"attachments"}）。 */
async function saveAttachmentsSafe(parts) {
	try {
		if (typeof seamsRef?.saveAttachments !== "function") return { ok: false, reason: "attachments" };
		const r = await seamsRef.saveAttachments(parts);
		return r && typeof r === "object" ? r : { ok: false, reason: "bad-result" };
	} catch (err) {
		return { ok: false, reason: `save-error:${String(err?.message ?? err)}` };
	}
}

/** 部署附件限制（不可用返回 null；只作入队前预校验/友好报错，权威校验在宿主）。 */
function attachmentLimitsSafe() {
	try {
		if (typeof seamsRef?.attachmentLimits !== "function") return null;
		const r = seamsRef.attachmentLimits();
		return r && r.ok === true && r.limits ? r.limits : null;
	} catch { return null; }
}

/** base64 估算字节数（含补齐符号）。 */
function base64EstimateBytes(data) {
	if (typeof data !== "string" || data === "") return -1;
	const pad = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
	const n = Math.floor((data.length * 3) / 4) - pad;
	return Number.isFinite(n) && n > 0 ? n : -1;
}

/**
 * 校验 RPC add 的 attachments 载荷：数组 ≤ 上限、逐条 {type:"image"|"file", data(base64), mediaType?, name?}，
 * 并按部署限制预校验图片体积/张数/总字节。返回 {attachments, error}；error 为 null 表示通过。
 */
function normalizeAttachmentParts(raw, limits) {
	if (raw === undefined || raw === null) return { attachments: [], error: null };
	if (!Array.isArray(raw)) return { attachments: [], error: "attachments 必须是数组" };
	if (raw.length === 0) return { attachments: [], error: null };
	if (raw.length > ATTACHMENT_MAX_PARTS) return { attachments: [], error: `附件最多 ${ATTACHMENT_MAX_PARTS} 个` };
	const mediaTypes = Array.isArray(limits?.mediaTypes) && limits.mediaTypes.length ? limits.mediaTypes : ["image/png", "image/jpeg", "image/webp", "image/gif"];
	const out = [];
	let imageCount = 0, imageBytes = 0;
	for (let i = 0; i < raw.length; i++) {
		const part = raw[i];
		if (part == null || typeof part !== "object") return { attachments: [], error: `第 ${i + 1} 个附件形状无效` };
		if (!ATTACHMENT_TYPES.includes(part.type)) return { attachments: [], error: `第 ${i + 1} 个附件 type 必须是 image / file` };
		const bytes = base64EstimateBytes(part.data);
		if (bytes < 0) return { attachments: [], error: `第 ${i + 1} 个附件 data 不是有效 base64` };
		const name = typeof part.name === "string" && part.name ? part.name.slice(0, 200) : "";
		if (part.type === "image") {
			const mediaType = typeof part.mediaType === "string" ? part.mediaType : "";
			if (!mediaTypes.includes(mediaType)) return { attachments: [], error: `第 ${i + 1} 个图片类型不受支持: ${mediaType || "(空)"}` };
			if (limits && Number.isFinite(limits.maxImageBytes) && bytes > limits.maxImageBytes) return { attachments: [], error: `第 ${i + 1} 个图片超过单张上限 ${limits.maxImageBytes} 字节` };
			imageCount += 1; imageBytes += bytes;
			out.push({ type: "image", mediaType, data: part.data, ...(name ? { name } : {}) });
		} else {
			out.push({ type: "file", data: part.data, ...(name ? { name } : {}) });
		}
	}
	if (limits && Number.isFinite(limits.maxImagesPerMessage) && limits.maxImagesPerMessage > 0 && imageCount > limits.maxImagesPerMessage) {
		return { attachments: [], error: `图片最多 ${limits.maxImagesPerMessage} 张/任务` };
	}
	if (limits && Number.isFinite(limits.maxMessageImageBytes) && limits.maxMessageImageBytes > 0 && imageBytes > limits.maxMessageImageBytes) {
		return { attachments: [], error: `图片总字节超过上限 ${limits.maxMessageImageBytes}` };
	}
	return { attachments: out, error: null };
}

/** 任务附件引用 → 宿主消息内容块（image/file）。形状不符的条目丢弃并回计数（fail-safe，不阻断派发）。 */
function taskAttachmentsToBlocks(task) {
	const out = { blocks: [], dropped: 0 };
	const list = Array.isArray(task?.attachments) ? task.attachments : [];
	for (const item of list) {
		const type = item?.type;
		const ref = item?.attachment;
		const id = ref && typeof ref.attachmentId === "string" ? ref.attachmentId : "";
		if (!id || !ATTACHMENT_TYPES.includes(type)) { out.dropped += 1; continue; }
		out.blocks.push({ type, attachment: { ...ref } });
	}
	return out;
}

/** 面板只读回显：附件摘要（count/每项 type/name/bytes）；无附件时 count=0。 */
function taskAttachmentSummary(task) {
	const list = Array.isArray(task?.attachments) ? task.attachments : [];
	return {
		count: list.length,
		items: list.map((a) => ({
			type: a?.type === "file" ? "file" : "image",
			name: typeof a?.attachment?.name === "string" ? a.attachment.name : "",
			bytes: Number.isFinite(a?.attachment?.bytes) ? a.attachment.bytes : null
		}))
	};
}

/**
 * v0.19.0（#423 图片更新删除）：编辑任务时附件「全量列表」归一。
 * 载荷每项二选一：保留原附件 `{type?, keep:<原附件下标>}`；新增附件 `{type:"image",mediaType,data,name?}` / `{type:"file",data,name?}`。
 * 返回 `{plan,newParts,error}`：plan 按提交顺序记 keep/new（重建最终列表用），newParts 交给 saveAttachmentsSafe，error=null 表示通过。
 */
export function normalizeEditAttachments(raw, existing, limits) {
	const existingList = Array.isArray(existing) ? existing : [];
	if (!Array.isArray(raw)) return { plan: [], newParts: [], error: "attachments 必须是数组（清空请传 []）" };
	if (raw.length > ATTACHMENT_MAX_PARTS) return { plan: [], newParts: [], error: `附件最多 ${ATTACHMENT_MAX_PARTS} 个` };
	const mediaTypes = Array.isArray(limits?.mediaTypes) && limits.mediaTypes.length ? limits.mediaTypes : ["image/png", "image/jpeg", "image/webp", "image/gif"];
	const plan = [], newParts = [], seenKeep = new Set();
	let keptImages = 0, keptImageBytes = 0, newImages = 0, newImageBytes = 0;
	for (let i = 0; i < raw.length; i++) {
		const part = raw[i];
		const at = `第 ${i + 1} 个附件`;
		if (part == null || typeof part !== "object") return { plan: [], newParts: [], error: `${at}形状无效` };
		if (Object.prototype.hasOwnProperty.call(part, "keep")) {
			if (Object.prototype.hasOwnProperty.call(part, "data")) return { plan: [], newParts: [], error: `${at}不能同时带 keep 与 data` };
			const idx = part.keep;
			if (!Number.isInteger(idx) || idx < 0 || idx >= existingList.length) return { plan: [], newParts: [], error: `${at}保留下标无效（原附件共 ${existingList.length} 个）` };
			if (seenKeep.has(idx)) return { plan: [], newParts: [], error: `${at}重复保留原附件 #${idx}` };
			const item = existingList[idx];
			const ref = item?.attachment;
			if (!item || !ATTACHMENT_TYPES.includes(item.type) || !ref || typeof ref.attachmentId !== "string" || !ref.attachmentId) return { plan: [], newParts: [], error: `${at}对应的原附件引用无效` };
			if (part.type && part.type !== item.type) return { plan: [], newParts: [], error: `${at}类型与原附件不一致` };
			seenKeep.add(idx);
			if (item.type === "image") { keptImages += 1; if (Number.isFinite(ref.bytes)) keptImageBytes += ref.bytes; }
			plan.push({ kind: "keep", index: idx });
			continue;
		}
		if (!ATTACHMENT_TYPES.includes(part.type)) return { plan: [], newParts: [], error: `${at} type 必须是 image / file` };
		const bytes = base64EstimateBytes(part.data);
		if (bytes < 0) return { plan: [], newParts: [], error: `${at} data 不是有效 base64` };
		const name = typeof part.name === "string" && part.name ? part.name.slice(0, 200) : "";
		if (part.type === "image") {
			const mediaType = typeof part.mediaType === "string" ? part.mediaType : "";
			if (!mediaTypes.includes(mediaType)) return { plan: [], newParts: [], error: `${at}图片类型不受支持: ${mediaType || "(空)"}` };
			if (limits && Number.isFinite(limits.maxImageBytes) && bytes > limits.maxImageBytes) return { plan: [], newParts: [], error: `${at}图片超过单张上限 ${limits.maxImageBytes} 字节` };
			newImages += 1; newImageBytes += bytes;
			newParts.push({ type: "image", mediaType, data: part.data, ...(name ? { name } : {}) });
		} else {
			newParts.push({ type: "file", data: part.data, ...(name ? { name } : {}) });
		}
		plan.push({ kind: "new", pos: newParts.length - 1 });
	}
	if (limits && Number.isFinite(limits.maxImagesPerMessage) && limits.maxImagesPerMessage > 0 && keptImages + newImages > limits.maxImagesPerMessage) {
		return { plan: [], newParts: [], error: `图片最多 ${limits.maxImagesPerMessage} 张/任务` };
	}
	if (limits && Number.isFinite(limits.maxMessageImageBytes) && limits.maxMessageImageBytes > 0 && keptImageBytes + newImageBytes > limits.maxMessageImageBytes) {
		return { plan: [], newParts: [], error: `图片总字节超过上限 ${limits.maxMessageImageBytes}` };
	}
	return { plan, newParts, error: null };
}

/** v0.19.0：按 normalizeEditAttachments 的 plan 把「保留引用 + 新保存引用」重建为 task.attachments 全量列表。 */
export function composeEditAttachments(plan, existing, saved) {
	const existingList = Array.isArray(existing) ? existing : [];
	const savedList = Array.isArray(saved) ? saved : [];
	const out = [];
	for (const p of Array.isArray(plan) ? plan : []) {
		if (p.kind === "keep") {
			const item = existingList[p.index];
			if (item && item.attachment) out.push({ type: item.type, attachment: { ...item.attachment } });
		} else {
			const item = savedList[p.pos];
			if (item && item.attachment) out.push({ type: item.type === "file" ? "file" : "image", attachment: { ...item.attachment } });
		}
	}
	return out;
}

export function normalizeTaskTemplate(raw) {
	if (raw === null || raw === undefined) return { template: null, error: null };
	if (typeof raw !== "object" || Array.isArray(raw)) return { template: null, error: "template 必须是对象或 null" };
	const out = {};
	if (typeof raw.prefix === "string") out.prefix = raw.prefix;
	if (typeof raw.suffix === "string") out.suffix = raw.suffix;
	if (!Object.keys(out).length) return { template: null, error: "template 只接受 prefix / suffix 字符串（留空 = 不覆盖）" };
	return { template: out, error: null };
}
/** v0.16.0：头尾模板层级解析 —— 任务级 > 类型模板 > 全局默认；字段级回落。 */
export function resolveDispatchTemplates(task, settings) {
	const type = taskTriggerType(task);
	const s = normalizeDispatchSettings(settings);
	const typeTpl = (s.templates && s.templates[type]) || { prefix: "", suffix: "" };
	const taskTpl = task && task.template && typeof task.template === "object" && !Array.isArray(task.template) ? task.template : {};
	const pick = (field) => {
		if (typeof taskTpl[field] === "string" && taskTpl[field] !== "") return { value: taskTpl[field], source: "task" };
		if (typeof typeTpl[field] === "string" && typeTpl[field] !== "") return { value: typeTpl[field], source: "type" };
		const g = typeof s[field] === "string" ? s[field] : DISPATCH_TEMPLATE_DEFAULTS[field];
		return { value: g, source: "global" };
	};
	const p = pick("prefix");
	const sf = pick("suffix");
	return { type, prefix: p.value, suffix: sf.value, prefixSource: p.source, suffixSource: sf.source };
}
/** v0.16.7（任务 #400）+ 2026-12-08 口径修正：尾部提示策略落地（纯函数）—— 决定一条派发消息是否追加结尾文案。
 *  优先级（用户 2026-12-08 现读口径）：任务级显式 suffix（task.template.suffix 非空，= 创建任务时手动覆写）> 开关。
 *  开关管的是**全局/类型级**结尾文案（默认即重命名提示）是否派发：
 *   · "off" ⇒ 一律不追加；
 *   · "newSessionFirst" ⇒ 追加给「本次派发新建的会话」**或**「由本插件在入队时新建/转正的自动任务会话」的**首次派发**。
 *     2026-12-15 用户口径（#423 第3项 §4.4）：入队时建会话/确认转正/ownSession 的自动任务会话也应有重命名提示，
 *     不能因「不是派发时新建」被跳过（#419/#421/#422 因此被 policy-not-new-session 丢弃提示）；已有用户会话、
 *     同会话第二次派发/重复任务后续 occurrence 仍不追加（不覆盖用户已有标题）。判定输入 freshSession / autoSessionFirst。
 *   · 结尾文案为空 ⇒ 本来就不追加（dropped=false，不算策略丢弃）。
 *  注：不再与 DISPATCH_TRAILING_HINT 做字节比较 —— 旧默认文案、仅空白/换行差异的存量配置（如生产 65 字符单换行版本）
 *  都属于「全局默认结尾文案」，必须受开关控制；此前字节比较把它们误判成"手动改写"而直接放行，导致开关对自续/重启后派发失效。
 *  返回 { suffix, dropped, source }；dropped=true 表示因策略丢弃（供 diag/面板自查）。
 *  source：task / empty / policy-off / policy-new-session / policy-auto-session / policy-not-new-session。 */
export function resolveDispatchSuffix(resolved, settings, task, freshSession = false, autoSessionFirst = false) {
	const suffix = typeof resolved?.suffix === "string" ? resolved.suffix : "";
	const s = normalizeDispatchSettings(settings);
	const policy = RENAME_HINT_POLICIES.includes(s.renameHintPolicy) ? s.renameHintPolicy : RENAME_HINT_POLICY_DEFAULT;
	const taskSuffixExplicit = !!(task && task.template && typeof task.template.suffix === "string" && task.template.suffix !== "");
	if (taskSuffixExplicit) return { suffix, dropped: false, source: "task" };
	if (suffix === "") return { suffix: "", dropped: false, source: "empty" };
	if (policy === "off") return { suffix: "", dropped: true, source: "policy-off" };
	if (freshSession === true) return { suffix, dropped: false, source: "policy-new-session" };
	if (autoSessionFirst === true) return { suffix, dropped: false, source: "policy-auto-session" };
	return { suffix: "", dropped: true, source: "policy-not-new-session" };
}
/**
 * v0.19.x（#423 §4.4）纯函数：本次派发是否「本插件在入队时新建/转正的自动任务会话的首次派发」。
 * 这类会话没有「派发时新建」的 freshSession（confirm 已在入队时把 blank 翻成正式会话；ownSession/专属会话同理），
 * 但用户口径要求它们与 new_once/new_each 首次派发一样拿到重命名提示（#419/#421/#422 的缺口）。
 * 判定：① 本任务此前未派发过（dispatchCount 空/0）；② 会话带本插件创建/转正标记（ownSession / confirmMessageId /
 * createdSessionAt）；③ 同会话没有其它已派发/终态任务（避免同会话第二条任务再追加，覆盖已有标题）。
 * 已有用户会话（无 ②）⇒ false；旧数据无标记 ⇒ false（不猜）；重复任务的后续 occurrence ⇒ dispatchCount>0 ⇒ false。
 */
export function isAutoSessionFirstDispatch(state, task) {
	if (!task || typeof task !== "object") return false;
	if (Number.isInteger(task.dispatchCount) && task.dispatchCount > 0) return false;
	const autoCreated = task.ownSession === true || !!task.confirmMessageId || !!task.createdSessionAt;
	if (!autoCreated) return false;
	const sid = task.sessionId;
	if (!sid) return false;
	const dispatchedStatuses = new Set(["dispatched", "running", "done", "accepted", "failed"]);
	const prior = (Array.isArray(state?.tasks) ? state.tasks : []).some((t) => t && t !== task && t.sessionId === sid
		&& ((Number.isInteger(t.dispatchCount) && t.dispatchCount > 0) || !!t.dispatchedAt || dispatchedStatuses.has(t.status)));
	return !prior;
}
/** v0.16.0：派发模型优先级 —— task.model > settings.model(全局派发默认) > task.modelInherited(入队继承) > 宿主默认。 */
export function resolveEffectiveModel(task, settings, hostDefault) {
	const layers = [
		["task", normalizeModelObject(task?.model)],
		["global", normalizeModelObject(settings?.model)],
		["inherited", normalizeModelObject(task?.modelInherited)],
		["host", normalizeModelObject(hostDefault)]
	];
	for (const [source, m] of layers) if (m) return { ...m, source };
	return { provider: "", model: "", reasoningEffort: "", source: "none" };
}
/** v0.16.0：模型展示文案（面板/RPC 用）。 */
export function effectiveModelText(m) {
	if (!m || (!m.provider && !m.model)) return "跟随宿主默认";
	return `${m.provider}/${m.model}${m.reasoningEffort ? " · " + m.reasoningEffort : ""}`;
}
/**
 * v0.16.0：重复任务在"高峰等待"期间的发生点推进（纯函数）。
 * 语义（计划 c.2 ③）：已越过下一次发生点 ⇒ 把当前发生点推进到最近一次，中间发生点计入 skipped 并视为已触发。
 * 返回 null = 不需要推进；否则 { occurrence, skippedDelta, scheduledAt }。次数按发生点计，跳过的也消耗。
 */
export function repeatHoldAdvance(task, nowMs = Date.now()) {
	const interval = Number(task?.repeat?.intervalMs);
	const curAt = Date.parse(task?.scheduledAt ?? "");
	const cur = Number.isInteger(task?.occurrence) ? task.occurrence : 1;
	if (!Number.isFinite(interval) || interval <= 0 || !Number.isFinite(curAt)) return null;
	const passed = Math.floor((nowMs - curAt) / interval);
	if (passed < 1) return null;
	let occurrence = cur + passed;
	const count = task?.repeat?.count;
	if (count !== null && count !== undefined) occurrence = Math.min(occurrence, Math.max(1, Number(count)));
	const delta = occurrence - cur;
	if (delta < 1) return null;
	return { occurrence, skippedDelta: delta, scheduledAt: new Date(curAt + delta * interval).toISOString() };
}
/**
 * v0.16.0：派发成功后计算下一条 pending 任务（纯函数）。
 * 返回 null = 序列结束；{ end:true, skippedDelta } = 次数用尽且剩余发生点全部落在过去（计入 skipped）；
 * 否则 { index, scheduledAt, skippedDelta }，scheduledAt = **第一个严格晚于 now** 的发生点。
 */
export function repeatNextAfterDispatch(task, nowMs = Date.now()) {
	const interval = Number(task?.repeat?.intervalMs);
	if (!Number.isFinite(interval) || interval <= 0) return null;
	const base = Date.parse(task?.seriesBaseAt ?? task?.scheduledAt ?? "");
	if (!Number.isFinite(base)) return null;
	const cur = Number.isInteger(task?.occurrence) ? task.occurrence : 1;
	const count = task?.repeat?.count ?? null;
	if (count !== null && cur >= count) return null; // 次数用尽（当前就是最后保留的一次）
	let index = Math.floor((nowMs - base) / interval) + 2;
	if (index <= cur) index = cur + 1;
	if (count !== null && index > count) return { end: true, skippedDelta: Math.max(0, count - cur) };
	return { index, scheduledAt: new Date(base + (index - 1) * interval).toISOString(), skippedDelta: Math.max(0, index - cur - 1) };
}

// 内置兜底 (2026-08-23 官方: 周一至周五 9-12/14-18 高峰, 其余空闲)
const FALLBACK_WINDOWS = { weekdaysOnly: true, windows: [[9, 12], [14, 18]] };

// ---------- v0.9.0: 高峰暂停闸门 (peak pause gate) ----------
// 错峰出行开启期间, 高峰时段把**正在跑的回合**停在"当前步骤结束后"(agent/pre-step 瀑布中间件),
// 阻塞到低谷再自动继续 —— 不是 abort(不丢上下文/不加一次 LLM 请求), 等待期零 token。
// 两条冻结的安全规则 (2026-09-14 用户拍板):
//   ① 只在 step>=2 且本步 messages.length===0 时暂停: Inbox.claim() 是**持久化删除**, 用户消息
//      要等 pre-step 决策后才 append ⇒ 在第一步/本步有待处理消息时暂停, 该消息在暂停期间只存在
//      于内存, 任何重启 = 静默丢消息 (暂停可长达数小时, 风险不可接受)。
//   ② fail-open: 闸门内任何异常(读模式/解析窗口/横幅/提问卡失败)一律立即 next() 放行并记 diag。
const PAUSE_MIN_LEAD_MS = 5 * 60 * 1000;      // 距下一个低谷不足该时长 ⇒ 不暂停 (避免刚停就放行/白吃冷缓存)
const PAUSE_POLL_MS = 15000;                  // 共享轮询器周期 (只在有等待者时运行, 全部释放后停表)
const PAUSE_SKIP_DIAG_TTL_MS = 5 * 60 * 1000; // 同会话同原因的 skip 诊断节流 (防刷屏)
const PAUSE_ASK_ID = "offpeak-pause";
// 提问卡选项 (顺序冻结): ① 本回合余下步骤放行 ② 保持暂停至低谷 ③ 持久豁免本会话
const PAUSE_ASK_OPTIONS = ["继续到本回合结束", "保持暂停至低谷", "豁免本会话（持久，不再暂停/不再询问）"];
// v0.10.0: 平峰手动暂停没有"低谷"可等 ⇒ 提问卡选项换第三项 (仍是"唯一放行路径"的白名单)
const PAUSE_ASK_OPTIONS_OFFPEAK = ["继续到本回合结束", "豁免本会话（持久，不再暂停/不再询问）", "保持暂停（等你再操作）"];

// ---------- 容器重启检测 (v0.6.0) ----------
// "重启后发送"时机: 任务在容器重启后**且处于低谷时段**的首个 tick 自动派发 (v0.8.5 遵循错峰:
// 重启发生在高峰 → 任务标记 armed 持久化, 等低谷窗口到达再执行; armed 在尝试派发时消费)。
// 检测依据: 容器重启 = PID1 (dsh-entrypoint) 是全新进程 → /proc/1/stat 的
// starttime (第22字段) 必然变化; host 的 boot_id 不随容器重启变化, 不可用。
// 解析: 先按 ")" 切分 (comm 可能含空格/括号), 再取剩余字段第 20 个 (0-based 19)。
// 返回 null 表示无法读取 (此时跳过重启触发检测, 不误派发)。
function readBootId() {
	// 宿主/启动器提供的运行期代号优先：一次宿主启动一个值，跨平台唯一事实源。
	const hostBoot = process.env.DSH_RUNTIME_BOOT_ID;
	if (hostBoot) return `host:${hostBoot}`;
	try {
		const s = readFileSync("/proc/1/stat", "utf8");
		const starttime = s.split(")")[1]?.trim().split(/\s+/)[19];
		if (starttime) return `pid1:${starttime}`;
	} catch { /* 非 Linux 容器：走宿主进程身份 */ }
	// 无宿主代号时的兜底：宿主（dsh-desktop-host）每次重启都是新进程，
	// 用进程启动时刻 + pid 作为 boot id；同一宿主内稳定，宿主重启后变化。
	if (process.platform !== "linux") {
		const started = Math.round(Date.now() - process.uptime() * 1000);
		return `host:${process.pid}:${started}`;
	}
	return null;
}

// ---------- 官方页解析: 高峰窗口定义 ----------
async function fetchPeakWindows() {
	try {
		const resp = await fetch(PRICING_PAGE_URL, {
			headers: { "User-Agent": "Mozilla/5.0" },
			signal: AbortSignal.timeout(12000)
		});
		if (!resp.ok) return null;
		let text = await resp.text();
		text = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ");
		text = text.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
		const idx = text.indexOf("高峰时段为北京时间");
		if (idx < 0) return null;
		const seg = text.slice(idx, idx + 120);
		const weekdaysOnly = /周一至周五/.test(seg);
		const windows = [...seg.matchAll(/(\d{1,2}):\d{2}\s*-\s*(\d{1,2}):\d{2}/g)]
			.map((m) => [parseInt(m[1], 10), parseInt(m[2], 10)])
			.filter(([a, b]) => a >= 0 && b > a && b <= 24);
		if (windows.length === 0) return null;
		return { weekdaysOnly, windows };
	} catch {
		return null;
	}
}

/* ---------- 时段判定（v0.11.0: **唯一口径 = @ericality/dsh-cost-tier**） ----------
 * 本文件**不再自算**时段：seed 侧的 5 个自算实现（`isPeakAtMs` / `peakAtMs` / `nextOffpeakAt` /
 * `effectiveNextOffpeak` / `currentEpisode`）**未移植**；下面 5 个导出**全部是薄转发**（同名兼容形参）。
 * ★兼容形参：seed 形 `(windows, now)` 与库形 `(ms, opts)` **都由库内 `adaptArgs()` 归一** ⇒ 本层
 *   **原样透传**（既不做形状猜测，也绝不把裸对象/裸数组塞进数值位 —— `#A247`：那会得 `NaN`
 *   ⇒ 恒判平峰 ⇒ 闸门永不暂停，**不报错不降级**）。
 * ★降级口径：库未 warm／不可加载 ⇒ **保守按 peak**（宁可多停），并由 `costTierHealth()` 如实暴露原因。
 */
/** 当前(北京时区)是否处于高峰时段（薄转发；库不可用 ⇒ 保守 true） */
/** ★批5 `T27`（`#A335`；**逐字并自 seed `v0.8.6` 的 `dropCauseOf` 族**）：丢弃来源分类（纯函数、可单测）。
 *  · `task.dispatchedBootId` 有值且 ≠ 当前 boot ⇒ 消息跨了一次容器重启（重启把 inbox 冲掉）⇒ `"restart"`
 *  · 否则若**本会话**观测到的 boot ≠ 当前 boot ⇒ 同上（第二判据，覆盖"派发时未记到 boot"的边）
 *  · 其余 ⇒ 同一次启动内被丢弃（人工删除/主动移除）⇒ `"removed"` */
export function dropCauseOf(task, bootNow, sessionSeenBoot) {
	if (task?.dispatchedBootId && bootNow && task.dispatchedBootId !== bootNow) return "restart";
	if (sessionSeenBoot && bootNow && sessionSeenBoot !== bootNow) return "restart";
	return "removed";
}

/* ================= 批一 b.1/b.2 纯函数（2026-11-24 用户裁；可离线单测，不含 IO） ================= */
/** b.1 豁免匹配: session id 前缀归一 —— 生产两表存在裸 id（无 session- 前缀），带/不带前缀都要命中 */
export function sessionIdAliases(sessionId) {
	const s = String(sessionId ?? "").trim();
	if (!s) return [];
	const PREFIX = "session-";
	return s.startsWith(PREFIX) ? [s, s.slice(PREFIX.length)] : [s, PREFIX + s];
}
/** b.1 单会话豁免判定（S1=exempt / S2=pauseExempt 共用；前缀归一） */
export function isSessionExemptInMap(map, sessionId) {
	if (!map || typeof map !== "object" || Array.isArray(map)) return false;
	for (const k of sessionIdAliases(sessionId)) if (map[k] === true) return true;
	return false;
}
/**
 * b.1 派发门（用户 2026-11-24 裁）: 目标会话此刻是否被挡住（blocked）。
 *   blocked = peakEff ∧ ( (G1 ∧ ¬S1) ∨ (G2 ∧ ¬S1 ∧ ¬S2) )
 *   · `peakEff` 已含 debug 强制（effectivePeak 折叠；debug=offpeak ⇒ 视为平峰）。
 *   · S1（错峰豁免）同时跳过暂停闸门（与 pauseGate:2006-2007 同口径）。
 *   · blocked 为真 ⇒ 等低谷；为假 ⇒ 立即派发（调用方负责 --at 任务跳过本规则）。
 */
export function isDispatchBlocked({ mode, peakEff, sessionId } = {}) {
	const s1 = isSessionExemptInMap(mode?.exempt, sessionId);
	const s2 = isSessionExemptInMap(mode?.pauseExempt, sessionId);
	const queueGate = mode?.enabled === true && !s1;
	const pauseGate = mode?.pause !== false && !s1 && !s2;
	return peakEff === true && (queueGate || pauseGate);
}
/** b.1 可见诊断用: blocked 的具体成因（仅用于文案/证据，不参与判定） */
export function dispatchBlockedDetail({ mode, peakEff, sessionId } = {}) {
	const s1 = isSessionExemptInMap(mode?.exempt, sessionId);
	const s2 = isSessionExemptInMap(mode?.pauseExempt, sessionId);
	const queueGate = mode?.enabled === true && !s1;
	const pauseGate = mode?.pause !== false && !s1 && !s2;
	return { peakEff: peakEff === true, s1, s2, g1: mode?.enabled === true, g2: mode?.pause !== false, queueGate, pauseGate, blocked: peakEff === true && (queueGate || pauseGate) };
}
/** b.2 暂停/恢复卡稳定身份: 同一会话固定 `pause-<sessionId>`（跨"暂停→恢复→再暂停"同一张卡） */
export function pauseCardKey(sessionId) {
	return `pause-${String(sessionId ?? "")}`;
}
/**
 * 横幅卡身份派生（纯函数）—— 批一 b.2 起支持显式稳定 `cardKey`：
 *   · `cardKey` 非空（暂停/恢复卡族）⇒ ctxKey=cardKey，cardId 只由会话+cardKey 派生 ⇒ **稳定同卡**；
 *   · 无 cardKey + 有 taskId ⇒ 维持既有队列卡语义（uniq ⇒ 逐次唯一；否则按 taskId 稳定）；
 *   · 无 cardKey + 无 taskId ⇒ ctxKey=null，cardId 混入 rev ⇒ 逐次不同（既有语义）。
 */
export function deriveCardIdentity({ sessionId, taskId, uniq, rev, uniqSeq, cardKey } = {}) {
	const sid = String(sessionId ?? "");
	const _rev = Number.isFinite(Number(rev)) ? Number(rev) : 0;
	const explicit = typeof cardKey === "string" && cardKey.trim() ? cardKey.trim() : null;
	const key = explicit !== null ? explicit
		: (taskId == null ? null : (uniq === true ? `queue-${taskId}-${_rev}-${uniqSeq}` : `queue-${taskId}`));
	const cardId = createHash("sha256").update(`dsh-taskqueue|queue|${sid}|${key ?? ("t" + _rev)}`).digest("hex").slice(0, 32);
	return { ctxKey: key, cardId };
}
/* b.2 恢复原因文案映射（用户 2026-11-24 裁: 原因如实；只保留简洁状态消息，不加按钮/管理入口） */
export const PAUSE_RELEASE_REASONS = Object.freeze({
	offpeak: { title: "▶ 已恢复执行 · 低谷到达", detail: "低谷时段已到" },
	"debug-offpeak": { title: "▶ 已恢复执行 · 强制平峰(debug)", detail: "已手动强制平峰(debug)，按平峰放行" },
	"pause-off": { title: "▶ 已恢复执行 · 关闭自动暂停", detail: "自动暂停已被关闭" },
	"pause-off-auto": { title: "▶ 已恢复执行 · 按时段自动关闭暂停", detail: "到达平峰时段，自动暂停按策略关闭" },
	"step-budget-on": { title: "▶ 已恢复执行 · 步数宽限接管", detail: "已开启错峰步数宽限，改按宽限处理（下一步边界起不再暂停）" },
	exempt: { title: "▶ 已恢复执行 · 本会话已豁免错峰", detail: "本会话错峰豁免已生效（同时不再暂停）" },
	"pause-exempt": { title: "▶ 已恢复执行 · 本会话暂停豁免", detail: "本会话暂停豁免已生效" },
	abort: { title: "▶ 已恢复执行 · 你点了停止", detail: "回合被停止（abort）" },
	"plugin-unload": { title: "▶ 已恢复执行 · 插件卸载/重载", detail: "任务队列插件已卸载或重载，等待中的回合全部放行" },
	"ask-allow-turn": { title: "▶ 已恢复执行 · 提问卡选继续到本回合结束", detail: "提问卡选择：继续到本回合结束" },
	"ask-exempt": { title: "▶ 已恢复执行 · 提问卡选豁免本会话", detail: "提问卡选择：豁免本会话（持久）" },
	error: { title: "▶ 已恢复执行 · 模式读取异常安全放行", detail: "模式读取异常，按 fail-open 放行" },
	replaced: { title: "▶ 已恢复执行 · 被新暂停替换", detail: "同会话重新进入暂停，旧等待者放行" }
});
/** b.2 原因 → 横幅文案（未知原因如实回显，不静默） */
export function pauseReleaseText(reason) {
	const hit = PAUSE_RELEASE_REASONS[String(reason ?? "")];
	if (hit) return hit;
	return { title: "▶ 已恢复执行", detail: `释放原因: ${String(reason ?? "unknown")}` };
}
export function isBeijingPeak(windows, now = new Date()) {
	const ct = costTierNow();
	if (!ct) return true;
	return ct.isBeijingPeak(windows, now);
}
/** debug 感知的"某时刻是否高峰"（薄转发；debug=peak/offpeak 强制；库不可用 ⇒ 保守 true） */
export function peakAtMs(mode, windows, ms) {
	const ct = costTierNow();
	if (!ct) return true;
	return ct.peakAtMs(mode, windows, ms);
}
/** 某时刻是否高峰（薄转发；seed 形 `(windows, ms)` 与库形 `(ms, opts)` 皆由库 `adaptArgs()` 归一） */
export function isPeakAtMs(a, b) {
	const ct = costTierNow();
	if (!ct) return true;
	return ct.isPeakAtMs(a, b);
}
/**
 * 下一个"低谷时刻"（薄转发；库不可用 ⇒ `now + DEBUG_OFFPEAK_LEAD_MS` 的**保守边界**，
 * 与 `mode.debug==="peak"` 的合成口径同值 —— 闸门据此短暂停在 10 分钟后重判，绝不无限阻塞）。
 * @returns {Date|null} null = 14 天内找不到低谷（窗口定义异常/全时段高峰）
 */
export function nextOffpeakAt(windows, now = new Date()) {
	const ct = costTierNow();
	if (ct) return ct.nextOffpeakAt(windows, now);
	return new Date(new Date(now).getTime() + DEBUG_OFFPEAK_LEAD_MS);
}
/** "下一个低谷时刻"的统一口径（薄转发；`mode.debug==="peak"` ⇒ 合成 now+10min, synthetic=true） */
export function effectiveNextOffpeak(mode, windows, now = new Date()) {
	const ct = costTierNow();
	if (ct) return ct.effectiveNextOffpeak(mode, windows, now);
	return { at: new Date(new Date(now).getTime() + DEBUG_OFFPEAK_LEAD_MS), synthetic: true };
}
/** 时段纪元标识（薄转发；跨边界才变）—— 供"每个时段边界只自动应用一次"记账 */
export function currentEpisode(mode, windows, now = new Date()) {
	const ct = costTierNow();
	if (ct) return ct.currentEpisode(mode, windows, now);
	return `unknown:${new Date(new Date(now).getTime() + 8 * 3600 * 1000).toISOString().slice(0, 13)}`;
}
/** 北京时区 "HH:MM"（横幅/命令文案用；薄转发 ⇒ 库不可用时退化为**纯格式化**本地兜底，不含任何判定） */
export function beijingHm(d) {
	const ct = costTierNow();
	if (ct) return ct.beijingHm(d);
	const ms = d instanceof Date ? d.getTime() : (Number.isFinite(Number(d)) ? Number(d) : NaN);
	return Number.isFinite(ms) ? new Date(ms + 8 * 3600 * 1000).toISOString().slice(11, 16) : "--:--";
}
/** 当前所在高峰窗口文案（薄转发；"14:00-18:00"；不在窗口内 → "高峰"） */
export function currentPeakWindowText(windows, now = new Date()) {
	const ct = costTierNow();
	if (ct) return ct.currentPeakWindowText(windows, now);
	return "高峰";
}

function beijingNowString(now = new Date()) {
	return new Date(now.getTime() + 8 * 3600 * 1000).toISOString().replace("T", " ").slice(0, 16);
}

/** 会话 id 短显示: session-xxxxxxxx */
function shortSession(id) {
	if (!id) return "未绑定";
	const m = /^session-([0-9a-f]{8})/.exec(id);
	return m ? `session-${m[1]}` : id.slice(0, 16);
}

// ---------- 状态持久化 ----------
async function readState() {
	if (storage.mode === "sqlite") {
		let r;
		try { r = storage.mod.readStateFromStore(storage.store); }
		catch (err) { r = { ok: false, error: String(err?.message ?? err) }; }
		if (!r.ok) {
			LOG(`任务库读取失败: ${r.error}`);
			throw new Error(`读取任务库失败：${r.error}`);
		}
		return r.state;
	}
	// 降级只读应急：仅当旧 JSON 仍在（迁移失败/helper 缺失）时可读；已迁移后旧 JSON 在 legacy-json/，无此文件则明确报错。
	try {
		const s = JSON.parse(await readFile(STATE_FILE, "utf8"));
		if (!s.locks) s.locks = {}; // v0.4.3: 编辑锁字段 (兼容旧状态文件)
		return s;
	} catch (err) {
		throw new Error(`任务存储降级（只读）：${storage.error || "SQLite 不可用"}${err?.code === "ENOENT" ? "" : `；旧 JSON 读取失败: ${String(err?.message ?? err)}`}`);
	}
}

async function writeState(state) {
	if (storage.mode === "sqlite") {
		try {
			const w = storage.mod.persistStateToStore(storage.store, state);
			if (!w.ok) { LOG(`任务状态写库失败: ${w.error}`); return false; }
			return true;
		} catch (err) {
			LOG(`任务状态写库异常: ${String(err?.message ?? err)}`);
			return false;
		}
	}
	LOG(`任务状态未落盘（存储降级/只读）: ${storage.error || "SQLite 不可用"}`);
	return false;
}

// ---------- 错峰出行模式状态 (v0.7.0 / v0.8.0 / v0.8.3 / v0.9.0 / v0.10.0) ----------
// 独立状态文件 (与队列任务状态分离, 设置项不随队列滚动):
//   { enabled, exempt, debug, pause, pauseManual, pauseExempt, pauseEpoch }
//   v0.8.0 新增 exempt: 单会话豁免 map —— 豁免会话高峰时段照常发送 (客户端拦截器放行) + 不暂停。
//   v0.8.3 新增 debug: 强制时段 (调试用) —— "peak" 强制当前为高峰、"offpeak" 强制平峰,
//     "auto"(默认) = 按官方页判定。强制只影响"时段口径", 不区分客户端拦截与服务端派发:
//     强制 peak → 消息入队且队列不派发; 强制 offpeak → 消息直发且到期任务立即派发。
//   v0.9.0 新增 pause: 高峰暂停子开关 (默认 true) —— 高峰时把正在跑的回合停在步骤边界;
//     归一化: 非法值(非布尔/缺省) 一律回默认 true。
//   v0.10.0 新增 pauseManual(手动覆盖, null=自动管理) / pauseExempt(S2 本会话暂停豁免) /
//     pauseEpoch(时段纪元记账 ⇒ 每个时段边界只自动应用一次)。**G2 真并列**: `pause` 不再依赖 `enabled`。
//   ⚠️ 写侧是 `patchMode()`（收窄读改写, 只覆盖 patch 里出现的键）—— **调用方不得手列键集重建 mode**
//      （那会吞掉并发写入：本文件曾因此丢 exempt/pauseExempt 键）。
/** 模式对象归一（readMode/readModeStrict 共用；无 IO） */
export function normalizeMode(m) {
	return {
		enabled: m?.enabled === true,
		exempt: (m?.exempt && typeof m.exempt === "object" && !Array.isArray(m.exempt)) ? m.exempt : {},
		debug: normalizeDebug(m?.debug),
		pause: m?.pause !== false,
		// v0.10.0: 手动覆盖 (null = 自动管理) / 本会话暂停豁免 / 时段纪元记账
		pauseManual: (m?.pauseManual === true || m?.pauseManual === false) ? m.pauseManual : null,
		pauseExempt: (m?.pauseExempt && typeof m.pauseExempt === "object" && !Array.isArray(m.pauseExempt)) ? m.pauseExempt : {},
		pauseEpoch: typeof m?.pauseEpoch === "string" ? m.pauseEpoch : null,
		// v0.13.2（2026-11-27 插件统一优化 d.4）: 高峰自动开启暂停（默认 true = 现行行为）
		autoPeakPause: m?.autoPeakPause !== false,
		// v0.21.0: 错峰步数宽限（默认关；步数 1..50 默认 10；余量 5 为代码常量，不落配置）
		stepBudgetEnabled: m?.stepBudgetEnabled === true,
		stepBudgetSteps: ((v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 50 ? n : 10; })(m?.stepBudgetSteps)
	};
}
export function defaultMode() { return { enabled: false, exempt: {}, debug: "auto", pause: true, pauseManual: null, pauseExempt: {}, stepBudgetEnabled: false, stepBudgetSteps: 10, pauseEpoch: null, autoPeakPause: true }; }
async function readMode() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.readKv(storage.store, "offpeak-mode", null);
		if (!r.ok) { LOG(`offpeak-mode 读取失败: ${r.error}`); return defaultMode(); }
		return normalizeMode(r.value);
	}
	try {
		return normalizeMode(JSON.parse(await readFile(MODE_FILE, "utf8")));
	} catch {
		// 既有语义: 读不到/解析失败 ⇒ 回默认值（调用方若需要"失败安全"请用 readModeStrict）
		return defaultMode();
	}
}
/**
 * ★批一 b.1 失败安全: **严格**读模式 —— 文件缺失(首启)按默认值可继续；**IO/解析失败返回 ok:false**，
 * 调用方（tick 派发门）遇到 ok:false ⇒ 本轮**一律不派发**（保持 pending + 可见诊断），绝不猜测派发。
 */
export async function readModeStrict() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.readKv(storage.store, "offpeak-mode", null);
		if (!r.ok) return { ok: false, reason: `store:${r.error}`, mode: null };
		if (!r.found) return { ok: true, mode: defaultMode() };
		return { ok: true, mode: normalizeMode(r.value) };
	}
	if (storage.mode === "degraded") return { ok: false, reason: `storage:${storage.error || "SQLite 不可用"}`, mode: null };
	try {
		return { ok: true, mode: normalizeMode(JSON.parse(await readFile(MODE_FILE, "utf8"))) };
	} catch (err) {
		if (err && err.code === "ENOENT") return { ok: true, mode: defaultMode() }; // 首启/未写过 ⇒ 默认值（非故障）
		return { ok: false, reason: `${err?.code ?? "parse"}:${String(err?.message ?? err).slice(0, 120)}`, mode: null };
	}
}

async function writeMode(mode) {
	if (storage.mode === "sqlite") {
		const w = storage.mod.writeKv(storage.store, "offpeak-mode", mode);
		if (!w.ok) LOG(`offpeak-mode 写库失败: ${w.error}`);
		return w.ok;
	}
	LOG(`offpeak-mode 未落盘（存储降级/只读）: ${storage.error || "SQLite 不可用"}`);
	return false;
}

// ---------- 批四: 派发文案配置写盘（串行 + 收窄 patch + 校验 + 0600 原子写） ----------
let dispatchSettingsChain = Promise.resolve();
function serializedDispatchSettings(fn) {
	const p = dispatchSettingsChain.then(fn, fn);
	dispatchSettingsChain = p.then(() => {}, () => {});
	return p;
}
/** 串行读改写：只覆盖 patch 里出现的字段（prefix/suffix/templates/model），值不变也写（配置面允许显式保存默认值）。 */
async function writeDispatchSettings(patch) {
	return serializedDispatchSettings(async () => {
		const cur = await readDispatchSettings();
		const base = cur.ok ? cur.settings : normalizeDispatchSettings(null);
		const nextRaw = { ...base, templates: { offpeak: { ...base.templates.offpeak }, at: { ...base.templates.at }, restart: { ...base.templates.restart } } };
		if (patch && Object.prototype.hasOwnProperty.call(patch, "prefix")) nextRaw.prefix = patch.prefix;
		if (patch && Object.prototype.hasOwnProperty.call(patch, "suffix")) nextRaw.suffix = patch.suffix;
		if (patch && Object.prototype.hasOwnProperty.call(patch, "model")) nextRaw.model = patch.model;
		// v0.23.0：高峰期前置提示（空串 = 关闭；类型在 config.set 已收窄）
		if (patch && Object.prototype.hasOwnProperty.call(patch, "peakNotice")) {
			if (typeof patch.peakNotice !== "string") return { ok: false, error: { code: "bad-request", message: "peakNotice 必须是字符串（空串 = 不发送）" } };
			nextRaw.peakNotice = patch.peakNotice;
		}
		// v0.16.7（任务 #400）：尾部重命名提示策略（off / newSessionFirst）
		if (patch && Object.prototype.hasOwnProperty.call(patch, "renameHintPolicy")) {
			if (!RENAME_HINT_POLICIES.includes(patch.renameHintPolicy)) return { ok: false, error: { code: "bad-request", message: `renameHintPolicy 必须是 ${RENAME_HINT_POLICIES.join(" / ")} 之一` } };
			nextRaw.renameHintPolicy = patch.renameHintPolicy;
		}
		if (patch && Object.prototype.hasOwnProperty.call(patch, "templates") && patch.templates && typeof patch.templates === "object") {
			for (const type of DISPATCH_TEMPLATE_TYPES) {
				if (!Object.prototype.hasOwnProperty.call(patch.templates, type)) continue;
				const t = patch.templates[type];
				if (t === null) { nextRaw.templates[type] = { prefix: "", suffix: "" }; continue; }
				if (typeof t !== "object" || Array.isArray(t)) return { ok: false, error: { code: "bad-request", message: `templates.${type} 必须是对象` } };
				const merged = { ...nextRaw.templates[type] };
				if (Object.prototype.hasOwnProperty.call(t, "prefix")) {
					if (typeof t.prefix !== "string") return { ok: false, error: { code: "bad-request", message: `templates.${type}.prefix 必须是字符串` } };
					merged.prefix = t.prefix;
				}
				if (Object.prototype.hasOwnProperty.call(t, "suffix")) {
					if (typeof t.suffix !== "string") return { ok: false, error: { code: "bad-request", message: `templates.${type}.suffix 必须是字符串` } };
					merged.suffix = t.suffix;
				}
				nextRaw.templates[type] = merged;
			}
		}
		const next = normalizeDispatchSettings(nextRaw);
		const v = validateDispatchSettings(next);
		if (!v.ok) return { ok: false, error: { code: "bad-request", message: v.errors.join("；") } };
		if (storage.mode === "sqlite") {
			const w = storage.mod.writeKv(storage.store, "dispatch-settings", next);
			return w.ok ? { ok: true, settings: next, warnings: v.warnings } : { ok: false, error: { code: "internal", message: `配置写库失败: ${w.error}` } };
		}
		return { ok: false, error: { code: "internal", message: `存储降级（只读），配置写入停用: ${storage.error || "SQLite 不可用"}` } };
	});
}

// ---------- 强制时段 (debug, v0.8.3) ----------
// 目的: 官方低谷/高峰窗口只在工作日固定时段出现, 平峰(周末/夜间)无法实测错峰功能。
// 用法: /queue debug peak|offpeak|auto (或 RPC mode.debug)。
const DEBUG_VALUES = ["auto", "peak", "offpeak"];
function normalizeDebug(v) {
	return DEBUG_VALUES.includes(v) ? v : "auto";
}
/** 当前是否高峰: 强制值优先于官方页判定 (唯一口径, 客户端与服务端共用同一返回值) */
function effectivePeak(mode, windows, now = new Date()) {
	if (mode?.debug === "peak") return true;
	if (mode?.debug === "offpeak") return false;
	return isBeijingPeak(windows, now);
}
/** 时段来源文案: 强制时明确标注 debug, 便于"忘记关"时一眼可见 */
function peakSourceText(mode, windowSource) {
	if (mode?.debug === "peak") return `强制高峰(debug)`;
	if (mode?.debug === "offpeak") return `强制平峰(debug)`;
	return windowSource;
}
/**
 * mode.get / mode.set / mode.pause / mode.exempt / mode.debug 的统一返回体。
 * ⚠️ `paused` / `pauseInstalled` 由调用方**显式传入** (坑 19: 等待者表在 apply() 闭包内,
 *    模块级 helper 不得引用闭包变量)。
 */
function modeValue(mode, windows, windowSource, paused, pauseInstalled, stepBudget = null) {
	return {
		enabled: mode.enabled,
		peak: effectivePeak(mode, windows),
		windowSource,
		peakSource: peakSourceText(mode, windowSource),
		debug: mode.debug,
		exempt: mode.exempt,
		pause: mode.pause !== false,
		pauseManual: mode.pauseManual ?? null,
		pauseExempt: (mode.pauseExempt && typeof mode.pauseExempt === "object") ? mode.pauseExempt : {},
		pauseEpoch: mode.pauseEpoch ?? null,
		autoPeakPause: mode.autoPeakPause !== false,
		paused: (paused && typeof paused === "object") ? paused : { count: 0, sessions: [] },
		// v0.9.0 可见性: 暂停闸门自检结果 (false = 本版本宿主不兼容, 暂停路径已停用)
		pauseInstalled: pauseInstalled !== false,
		// v0.21.0: 步数宽限配置 + 运行时摘要（active/pending/installed/degradedReason）
		stepBudgetEnabled: mode.stepBudgetEnabled === true,
		stepBudgetSteps: normalizeStepBudgetSteps(mode.stepBudgetSteps),
		stepBudget: (stepBudget && typeof stepBudget === "object") ? stepBudget : { active: [], pending: [], installed: true, degradedReason: null, note: STEP_BUDGET_INDEPENDENCE_NOTE },
		// v0.11.0 可见性: 时段判定库 (cost-tier) 的接入/降级态 —— 未加载 ⇒ 时段按"保守高峰"并如实暴露
		costTier: costTierHealth()
	};
}

// ---------- 客户端诊断上报 (v0.8.3) ----------
// 背景: 错峰拦截器跑在浏览器里, 之前"拦截器没装上"完全静默 —— 只能靠用户现象猜。
// 客户端 apply/药丸渲染/拦截命中都上报一行, 服务端落盘 + 保留最近若干条供 mode.get 回读,
// 这样没有浏览器控制台也能远程取证 (<DSH_HOME>/logs/taskqueue/offpeak-debug.log)。
const DIAG_LOG = joinPath(LOG_DIR, "offpeak-debug.log");
const diagRecent = [];
/* ★批一 b.6（服务端诊断节流）：高频诊断在 60s 窗口内只落首条，窗口结束时补一条 `diag.throttled`
 *   汇总（of=原事件, count=窗口内被抑制条数）⇒ 日志行数量级下降，且「首条 + 计数」都可回读；
 *   `diagRecent`（mode.get/diag.get 的 20 条环形缓冲）同样只收首条与汇总 ⇒ 回读不再被刷屏淹没。
 *   语义事件（低频、诊断价值高）不节流。 */
const DIAG_THROTTLE_MS = 60 * 1000;
// 注: `pause.skip` 已有 diagSkip 自己的「同会话同原因 5min」节流（见 diagSkip），不再套通用节流（防双重节流吞掉不同会话的取证）。
const DIAG_NEVER_THROTTLE = new Set([
	"pause.enter", "pause.release", "pause.auto", "pause.ask", "pause.skip", "pause.install-failed", "pause.policy-timeout",
	"mode.exempt", "mode.debug", "pause.switch-on", "pause.switch-off", "dispatch.no-target",
	"dispatch.gate-unavailable", "dispatch.cancel-recovered", "task.cancel-complete", "diag.get",
	// v0.19.x：每任务/每确认至多一条的低频语义诊断，不得被 60s 桶吞（#422 曾被 421 同桶吞掉，取证失真）
	"dispatch.rename-hint-dropped", "enqueue.empty-turn", "enqueue.empty-turn.mixed",
	"enqueue.empty-turn.rejected", "enqueue.empty-turn.error", "enqueue.empty-turn.install-failed"
]);
const diagThrottleBuckets = new Map(); // event -> { startAt, suppressed }
async function writeDiagLine(record) {
	try {
		diagRecent.push(record);
		if (diagRecent.length > 20) diagRecent.splice(0, diagRecent.length - 20);
		const line = JSON.stringify(record);
		await mkdir(LOG_DIR, { recursive: true });
		await appendFile(DIAG_LOG, line + "\n", "utf8");
	} catch { /* 落盘失败不影响功能 (仅诊断) */ }
}
async function appendDiag(entry) {
	const ev = typeof entry?.event === "string" ? entry.event : "unknown";
	const at = entry?.at ?? new Date().toISOString();
	if (!DIAG_NEVER_THROTTLE.has(ev)) {
		const now = Date.now();
		// 节流键 = 事件 + 原因码 + 会话：**语义不同的事件不得互相合并**（否则"不同 reason/不同会话"的
		// 诊断会被压成一条，取证失真）；只有真正重复的同一种诊断才限流。
		const bucketKey = `${ev}|${String(entry?.reason ?? "")}|${String(entry?.sessionId ?? "")}`;
		const bucket = diagThrottleBuckets.get(bucketKey);
		if (bucket) {
			bucket.suppressed += 1;
			if (now - bucket.startAt < DIAG_THROTTLE_MS) return; // 窗口内：只计数，不落盘/不进环形缓冲
			// 窗口结束：先落一条汇总（保留"有多少条被抑制"的可读证据），本条按新窗口首条落盘
			diagThrottleBuckets.set(bucketKey, { startAt: now, suppressed: 0 });
			await writeDiagLine({ at: new Date(now).toISOString(), event: "diag.throttled", of: ev, reason: entry?.reason ?? null, sessionId: entry?.sessionId ?? null, count: bucket.suppressed, windowMs: now - bucket.startAt });
		} else {
			diagThrottleBuckets.set(bucketKey, { startAt: now, suppressed: 0 });
		}
	}
	await writeDiagLine({ at, ...entry });
}

const STATUS_TEXT = {
	pending: "排队中",
	dispatched: "已派发",
	done: "已完成",
	failed: "已失败",
	cancelled: "已取消"
};

// ---------- 编辑锁 (v0.4.3) ----------
// 客户端面板编辑任务时经 /queue RPC editstart 锁定, 防止 tick 自动派发把正在编辑的
// 任务发出去 (用户编辑中被打断, 内容未保存就跑了); 同会话(id 更大)的任务也暂停派发,
// 编辑期间不被派发消息打断。editend (保存/取消/组件卸载) 释放。
const LOCK_TTL_MS = 30 * 60 * 1000; // 30 分钟无操作自动释放 (防用户关页面导致永久锁)

/** 清理过期编辑锁 (只改内存, 由调用方决定是否落盘) */
function cleanupStaleLocks(state) {
	if (!state.locks) return;
	const now = Date.now();
	for (const tid of Object.keys(state.locks)) {
		const lock = state.locks[tid];
		if (!lock || now - Date.parse(lock.since) > LOCK_TTL_MS) delete state.locks[tid];
	}
}

/** 任务是否被编辑锁阻止派发: 自身被锁, 或同会话有锁且本任务在锁任务之后 (按 id) */
function isTaskLocked(state, task) {
	if (!state.locks || Object.keys(state.locks).length === 0) return false;
	if (state.locks[task.id]) return true;
	for (const [tid, lock] of Object.entries(state.locks)) {
		if (lock && lock.sessionId && lock.sessionId === task.sessionId && task.id > parseInt(tid, 10)) return true;
	}
	return false;
}

/** 列表一行显示用: 压缩连续空白为单空格并去首尾 */
function oneLine(s) {
	return String(s ?? "").replace(/\s+/g, " ").trim();
}

/** 队列任务行文本（v0.15.0 独立性修正）：命令/工具**自带列表**，不依赖横幅渲染器。
 *  背景：原 `/queue list` 与 `queue_list` 工具只回计数、详情全塞给 notice/banner 横幅
 *  ⇒ 未装 dsh-notice-banner 时用户"什么都看不到"。横幅仍保留为增强（点行可操作）。
 *  @param tasks 任务数组；@param opt.limit 最多列几条（默认 20，超出给一行提示）。 */
function queueTaskLines(tasks, opt = {}) {
	if (!Array.isArray(tasks) || tasks.length === 0) return ["(队列为空)"];
	const limit = Number.isInteger(opt.limit) && opt.limit > 0 ? opt.limit : 20;
	const out = tasks.slice(0, limit).map((t) => {
		const stateText =
			t.status === "pending"
				? t.trigger === TRIGGER_NONE
					? "待办·未设下发条件"
					: t.trigger === "restart"
					? "待发·重启后"
					: t.scheduledAt
						? `待发·定时 ${beijingNowString(new Date(t.scheduledAt)).slice(5, 16)}`
						: "待发·等低谷"
				: t.status === "dispatched"
					? "已派发未执行"
					: String(t.status ?? "未知");
		const content = oneLine(t.content);
		const sess = t.sessionId ? ` · 会话 ${shortSession(t.sessionId)}` : "";
		const idText = Number.isInteger(t.id) && t.id < 0 ? "待办" : `#${t.id}`;
		const att = Array.isArray(t.attachments) && t.attachments.length ? ` · 附件 ${t.attachments.length}` : "";
		return `- ${idText} [${stateText}] ${content.slice(0, 40)}${content.length > 40 ? "…" : ""}${att}${sess}`;
	});
	if (tasks.length > limit) out.push(`…另有 ${tasks.length - limit} 个未列出（完整列表见「任务队列」页）`);
	return out;
}

/** 解析 --at 参数: "HH:mm"(下一次) 或 "YYYY-MM-DD HH:mm" */
function parseAt(value, now = new Date()) {
	if (!value) return null;
	const m1 = /^(\d{1,2}):(\d{2})$/.exec(value);
	if (m1) {
		const h = parseInt(m1[1], 10), min = parseInt(m1[2], 10);
		if (h > 23 || min > 59) return null;
		const t = new Date(now.getTime() + 8 * 3600 * 1000);
		t.setUTCHours(h, min, 0, 0);
		const target = new Date(t.getTime() - 8 * 3600 * 1000);
		if (target <= now) target.setUTCDate(target.getUTCDate() + 1); // 今天已过 -> 明天
		return target.toISOString();
	}
	const m2 = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})$/.exec(value);
	if (m2) {
		const iso = `${m2[1]}T${String(m2[2]).padStart(2, "0")}:${m2[3]}:00+08:00`;
		const t = new Date(iso);
		if (Number.isNaN(t.getTime()) || t <= now) return null;
		return t.toISOString();
	}
	return null;
}

// ---------- 面板扩展 (2026-12-04): 运行条件与目标会话 ----------
// /queue add|edit 的可选载荷: trigger("offpeak"|"at"|"restart") + at("YYYY-MM-DD HH:mm")
// + target({mode:"new"|"session", sessionId?})。缺省时全部保持旧语义(绑 sessionId, 等低谷)。
/** 归一 target 载荷; 返回 { target: null|{mode,sessionId}, error }
 *  v0.16.0: 三态 new_once / new_each / session（旧 "new" 读作 new_once，旧调用行为不变）。 */
function normalizePanelTarget(payload) {
	if (!payload || !Object.prototype.hasOwnProperty.call(payload, "target")) return { target: null, error: null };
	return normalizeTargetPayload(payload.target);
}

/** 归一 trigger 载荷; 返回 { trigger: null|"offpeak"|"at"|"restart"|"none", at: null|ISO, error }
 *  v0.16.7（任务 #400）：新增 "none" = 不设下发条件（待办，不占序列号、不自动派发）。 */
function normalizePanelTrigger(payload) {
	if (!payload || !Object.prototype.hasOwnProperty.call(payload, "trigger")) return { trigger: null, at: null, error: null };
	const trg = payload.trigger;
	if (trg !== "offpeak" && trg !== "at" && trg !== "restart" && trg !== TRIGGER_NONE) {
		return { trigger: null, at: null, error: "trigger 必须是 offpeak / at / restart / none（none = 暂不下发待办）" };
	}
	if (trg === TRIGGER_NONE) return { trigger: TRIGGER_NONE, at: null, error: null };
	if (trg === "at") {
		const at = parseAt(typeof payload.at === "string" ? payload.at.trim() : "");
		if (!at) return { trigger: null, at: null, error: "指定时间需为未来的 YYYY-MM-DD HH:mm" };
		return { trigger: "at", at, error: null };
	}
	return { trigger: trg, at: null, error: null };
}

// ---- 动态加载 banner-kit（契约 §10.1 禁静态 import 共享包; RD-28 横幅样板收敛）----
// 队列横幅（notice/banner 注入）**一律经 banner-kit.emit**，本插件不再自己调 §4.4 appendNotice；
// 取不到 ⇒ 横幅路径停用（§10.2 禁直连 session.append 兜底；派发/取消/命令/工具全部照常）。
/** 该插件的 warn 出口（apply 时注入 ctx.logger）。 */
let compatLogger = null;
const LOG = (msg) => { try { compatLogger?.warn?.(`dsh-taskqueue: ${msg}`); } catch { /* ignore */ } };
/** 由 apply 注入的"降级上报"钩子 (§4.10 report; reason 透传) —— 未 apply 时为 null（可选链兜底）。 */
let reportDegraded = null;
let bannerKit;             // undefined = 尚未尝试
let bannerKitDead = false; // true = 已判定不可用（不重试）
export async function loadBannerKit() {
	if (bannerKit !== undefined) return bannerKit;
	if (bannerKitDead) return null;
	try {
		bannerKit = await import("@ericality/dsh-banner-kit");
		// ★段2 `B6`（2026-09-29，"不得静默" · WRAP-B6）：emit **拒收**（形状非法）⇒ **必须面板可见 ＋ 点名** ——
		//   经中间件 `wrapBannerKit` 包一层（emit 非 ok 且属拒收 ⇒ 落 store ① `rejected` ⇒ 面板 `rejectedByReason`）。
		//   中间件不可用/旧版（无该面）⇒ **原样使用模块**（不伪造、不回落直连宿主）。
		try {
			const _smB6 = await import("@ericality/dsh-host-compat/seams");
			if (typeof _smB6.wrapBannerKit === "function") bannerKit = _smB6.wrapBannerKit(bannerKit, "dsh-taskqueue");
		} catch { /* 中间件不可用 ⇒ 保持原模块（随后 emit 自身会如实返回原因） */ }
	} catch (err) {
		bannerKitDead = true; bannerKit = null;
		LOG(`banner-kit 不可用 → 横幅注入停用: ${String(err?.message ?? err)}`);
		reportDegraded?.("banner-kit");   // 有 host-compat 的插件必须上报（缺则停用，不回落旧直连路径）
	}
	return bannerKit;
}

// ---- 动态加载 dsh-cost-tier（契约 §10.1 禁静态 import 共享包；时段判定**唯一口径**收敛）----
// v0.11.0（批2b 段2）：高峰/低谷判定（含节假日表）／下一个低谷／时段纪元／窗口文案**一律**由
// `@ericality/dsh-cost-tier` 提供 —— 本插件**不再自算**（seed 侧 5 个自算 helper 已删）。
// ★访问模式（父线定，逐条照做）：
//   · **动态 import + 缓存**（幂等、**永不 throw**）；
//   · 失败 ⇒ 记**降级原因**（`costTierHealth()` 如实暴露，不静默）；
//   · **同步访问器**（`costTierNow()`）：未 warm／不可加载 ⇒ **保守按 peak**（宁可多停，绝不静默
//     "恒判平峰 ⇒ 闸门永不暂停"）；`#A247` 陷阱 = 裸对象塞进数值签名 ⇒ `NaN` ⇒ 恒判平峰、不报错不降级。
//   · 同值常量 `DEBUG_OFFPEAK_LEAD_MS` 改为**从库 re-export**（warm 后按库真值覆盖）。
let costTier;              // undefined = 尚未尝试
let costTierDead = false;  // true = 已判定不可用（不重试）
let costTierReason = "";   // 不可加载原因（如实暴露给面板/命令；空 = 未失败）
/** 从库 re-export（值同 = 10 min）；warm 成功后按**库真值**覆盖（ESM live binding）。 */
export let DEBUG_OFFPEAK_LEAD_MS = 10 * 60 * 1000;
/** 幂等加载（永不 throw）；失败 ⇒ 返回 null 并记降级原因 + 上报 */
export async function loadCostTier() {
	if (costTier !== undefined) return costTier;
	if (costTierDead) return null;
	try {
		costTier = await import("@ericality/dsh-cost-tier");
		if (Number.isFinite(costTier?.DEBUG_OFFPEAK_LEAD_MS)) DEBUG_OFFPEAK_LEAD_MS = costTier.DEBUG_OFFPEAK_LEAD_MS;
	} catch (err) {
		costTierDead = true; costTier = null;
		costTierReason = String(err?.message ?? err);
		LOG(`cost-tier 不可用 → 时段判定降级为「保守高峰」: ${costTierReason}`);
		reportDegraded?.("cost-tier", `时段判定(cost-tier) 不可用 → 降级为「保守高峰」并如实暴露 (reason:"${costTierReason}")`);
	}
	return costTier;
}
/** 同步访问器：未 warm／不可加载 ⇒ null（调用方**必须**按"保守高峰"处理，不得当平峰） */
function costTierNow() { return (costTier && typeof costTier.isPeakAtMs === "function") ? costTier : null; }
/** 时段判定降级态（面板/命令可读；`reason` 非空 = loadCostTier 失败原因） */
export function costTierHealth() {
	const ct = costTierNow();
	if (!ct) return { loaded: false, reason: costTierReason || null };
	// ★批4（2026-09-26）**纯追加键**（不改 `loaded`/`reason` 语义）：让设置卡能**常显**「时段口径正常 ·
	//   表覆盖到哪一年」，受限时**点名**受限项（用户令：常显 ＋ 点名受限项 ＋ "当前保守按高峰处理"）。
	try {
		const ti = typeof ct.tierInfo === "function" ? ct.tierInfo(Date.now()) : null;
		return {
			loaded: true,
			reason: null,
			years: ct.BUILTIN_HOLIDAYS ? Object.keys(ct.BUILTIN_HOLIDAYS) : [],
			yearCovered: ti ? ti.yearCovered !== false : null,
			degraded: ti ? ti.degraded === true : false,
			reasons: ti?.reasons ?? []
		};
	} catch { return { loaded: true, reason: null }; }
}
// ★模块级 warm（**不是静态 import** ⇒ 合契约 §10.1）：下面 5 个导出是**同步薄转发**，调用点既有
//   `apply()` 内的闸门/RPC，也有**模块级纯函数调用点**（判据脚本、将来的其它消费方）。若不 warm，
//   会出现"库未就绪"窗口 ⇒ 窗口内 `currentEpisode()` 只能给降级值 ⇒ **时段纪元不稳定**（同一时段内
//   变化 ⇒ "每边界只应用一次"的记账失效 ⇒ 反复覆盖用户手动开关）。`loadCostTier()` 幂等且**永不 throw**，
//   缺包只是立即返回 null（模块加载不失败）⇒ 顶层 await 是安全的。
await loadCostTier();

/** 初始化 SQLite 存储（apply 开头 await）：库坏/缺 helper/自动迁移失败一律如实降级；旧 JSON 只读应急、不再写回。 */
async function initTaskqueueStorage(ctx) {
	const legacy = {
		state: STATE_FILE, mode: MODE_FILE, stepBudget: STEP_BUDGET_FILE, settings: DISPATCH_SETTINGS_FILE,
		ui: UI_FILE, plans: PLANS_FILE, away: AWAY_FILE,
	};
	const dbFile = TASKQUEUE_DB_FILE;
	let mod = null;
	try {
		mod = await import("./sqlite-store.js");
	} catch (err) {
		const hasLegacy = Object.values(legacy).some((p) => existsSync(p));
		const reason = String(err?.message ?? err);
		storage = {
			mode: "degraded", store: null, mod: null, dbFile, migration: null,
			error: `SQLite helper 不可用：${reason}`,
			note: `SQLite helper 不可用${hasLegacy ? "（旧 JSON 只读应急）" : "，任务存储停用"}：${reason}`,
		};
		ctx.logger?.warn?.(`dsh-taskqueue: ${storage.note}`);
		return;
	}
	try {
		const result = await mod.ensureTaskqueueStorage({
			pluginData: PLUGIN_DATA, dbFile, legacy,
			backupDir: process.env.DSH_TASKQUEUE_MIGRATION_BACKUP_DIR || undefined,
			logger: (m) => ctx.logger?.warn?.(m),
			onError: (m) => ctx.logger?.warn?.(`dsh-taskqueue: 任务存储: ${m}`),
		});
		storage = { mode: result.mode, store: result.store || null, mod, error: result.error || "", note: "", dbFile, migration: result.migration || null };
		if (result.mode === "sqlite") {
			if (result.migration) ctx.logger?.info?.(`dsh-taskqueue: 旧 JSON 已迁移至 SQLite（tasks=${result.migration.stats?.tasks ?? "?"} locks=${result.migration.stats?.locks ?? "?"}）`);
			if (storage.store && typeof ctx.effect === "function") {
				const openedStore = storage.store;
				ctx.effect(() => () => { try { openedStore.close(); } catch { /* ignore */ } }, "dsh-taskqueue: SQLite 关闭");
			}
		} else {
			const hasOld = Object.values(legacy).some((p) => existsSync(p));
			storage.note = `SQLite 任务库不可用${hasOld ? "（旧 JSON 只读应急）" : ""}：${result.error || "未知原因"}`;
			ctx.logger?.warn?.(`dsh-taskqueue: ${storage.note}`);
		}
	} catch (err) {
		const reason = String(err?.message ?? err);
		storage = {
			mode: "degraded", store: null, mod, dbFile, migration: null,
			error: `存储初始化异常：${reason}`,
			note: `存储初始化异常：${reason}`,
		};
		ctx.logger?.warn?.(`dsh-taskqueue: ${storage.note}`);
	}
}

/* ------------------------------------------------------------------ RPC 错误信封归一
 * 宿主客户端 `@deepseek-ai/dsh-client-connection/src/client/rpc.ts:153-159` 对失败回包要求：
 *   `result.ok === false`、`error` 为 record、`code`/`message` 为 string、`details` 为 record；
 * 缺 `details` 会在客户端抛 `connection: invalid server-response failure`，把真实错误（如
 * `attachment-save-failed`）吞成一句无法排查的提示。⇒ registerRpc 入口统一包装 handler：
 *   · `{ok:true,...}` **原样返回**（成功回包结构不变，不增键不改值）；
 *   · `{ok:false,error}` 归一为 `{ok:false,error:{code,message,details}}`（details 非 record ⇒ `{}`）；
 *   · handler 与归一过程抛异常 / 返回非法形状 ⇒ 兜底成同样合法的错误信封。
 * 导出仅供离线判据/测试直接断言（与文件内其它纯函数出口同例）；业务注册点只有 registerRpc。
 */
function isRpcRecord(value) { return typeof value === "object" && value !== null && !Array.isArray(value); }
function normalizeRpcError(error) {
	const err = isRpcRecord(error) ? error : {};
	const code = typeof err.code === "string" && err.code
		? err.code
		: (err.code == null || err.code === "" ? "internal" : String(err.code));
	const message = typeof err.message === "string"
		? err.message
		: (err.message == null ? "未知错误" : String(err.message));
	return { ...err, code, message, details: isRpcRecord(err.details) ? err.details : {} };
}
function normalizeRpcResult(result) {
	if (isRpcRecord(result) && result.ok === true) return result;
	if (isRpcRecord(result) && result.ok === false) return { ...result, error: normalizeRpcError(result.error) };
	return { ok: false, error: { code: "internal", message: "RPC handler 返回非法结果（需为 {ok:true} 或 {ok:false,error}）", details: {} } };
}
export function wrapRpcHandler(handler) {
	if (typeof handler !== "function") return handler;
	return async function rpcEnvelopeWrapped(endpoint, payload, ...rest) {
		try {
			const result = await handler(endpoint, payload, ...rest);
			return normalizeRpcResult(result);
		} catch (err) {
			// 含 handler 抛错与归一自身异常：统一兜底成客户端可接受的错误信封（不再抛出到外层网关）
			try {
				const message = err && typeof err === "object" && typeof err.message === "string" && err.message
					? err.message
					: (err == null ? "未知错误" : String(err));
				const raw = isRpcRecord(err) ? { ...err, message } : { code: "internal", message };
				return { ok: false, error: normalizeRpcError({ code: "internal", ...raw }) };
			} catch {
				return { ok: false, error: { code: "internal", message: "RPC handler 与错误归一均异常", details: {} } };
			}
		}
	};
}

export async function apply(ctx, config) {
	await initTaskqueueStorage(ctx);
	// v0.25.0（0.4 Fiber 精选）：卸载/重载时 ctx.fiber.signal 中止、ctx.fiber.task 排空；无 fiber 回退旧行为。
	const fiberRuntime = createFiberRuntime(ctx);
	// ================= host-compat 适配闸门 (阶段 1; 契约 §2/§3/§4/§10) =================
	// 加载强制: 动态 import + try/catch (§2.3)。§10.1 禁静态 import host-compat/共享包 —
	// 缺包 ⇒ 模块加载失败 ⇒ 容器崩溃循环。§10.2 禁 legacy 直连兜底双路径 ⇒ 缺能力即停用 + 上报。
	const PLUGIN_ID = name;
	compatLogger = ctx.logger; // 模块级 LOG 出口（loadBannerKit 的降级告警用）
	const { version: PLUGIN_VERSION, blocked: pkgBlocked } = ownMeta();
	// 路径级阻断清单 (RD-20): 运行时取自自身 package.json 的 dshCompat.blocked; 读失败 ⇒ 内置回退 + 告警
	const BLOCKING = (Array.isArray(pkgBlocked) ? pkgBlocked : BLOCKED_FALLBACK).filter((k) => REQUIRES.includes(k));
	if (!Array.isArray(pkgBlocked)) ctx.logger?.warn?.(`${PLUGIN_ID}: dshCompat.blocked 读取失败 → 回退内置清单 [${BLOCKING.join(", ")}]`);
	let seams = null;
	let compat = null;
	// v0.24.0 taskqueueControl：事件监听注册早于控制段初始化；状态/journal 就绪前 turn 事件不观测（controlReady 置真后生效）。
	let controlReady = false;
	try { seams = await import("@ericality/dsh-host-compat/seams"); }
	catch (err) { ctx.logger?.warn?.(`dsh-taskqueue: host-compat/seams 不可用 → 会话日志读取/横幅注入/RPC 面板停用 (${String(err?.message ?? err)})`); }
	seamsRef = seams; // 2026-12-11 附件支持：模块级函数（saveAttachmentsSafe/attachmentLimitsSafe）用镜像引用
	try { compat = await import("@ericality/dsh-host-compat"); } catch { compat = null; }

	const seamFn = (key) => (typeof seams?.[SEAM_OF[key]] === "function" ? seams[SEAM_OF[key]] : null);
	/** ★ 批 4 件②（「丙」）：**就绪订阅接入状态**（如实降级用；`#A98` 补充约束②/③）。
	 *  `absent`／`subscribed`／`catch-up`／`unsupported`（旧版/桩 bus 无 `onReady` ⇒ 如实降级、不抛崩）／`failed`。
	 *  **必须在 `capNote`/`finalNote` 拼接之前声明**（该处会引用它）。 */
	let readySubState = "absent";
	let readySubReason = "";
	/** 惰性订阅 `compatBus.onReady`（**退避 0/200/500/1000/2000 ms**，照既有惯例）；`register` = 订阅方的幂等补注册函数。**永不 throw**。 */
	const subscribeCompatReady = (c, cb, register) => {
		const delays = [0, 200, 500, 1000, 2000];
		let i = 0;
		const tick = () => {
			let bus = null;
			try { bus = c?.get?.("compatBus") ?? null; } catch { bus = null; }
			if (bus && typeof bus.onReady === "function") {
				try {
					const r = bus.onReady((reason) => { let reg = { ok: false, reason: "no-register" }; try { reg = register() || reg; } catch (err) { reg = { ok: false, reason: `threw:${String(err?.message ?? err)}` }; } try { cb(reason, reg); } catch { /* 回调异常不影响他人 */ } });
					const st = r?.ready === true ? "catch-up" : (r?.ok === false ? "failed" : "subscribed");
					return { state: st, reason: r?.ok === false ? `订阅失败: ${String(r.reason ?? "unknown")}` : (st === "catch-up" ? "订阅时能力已就绪 ⇒ 已补注册" : "已订阅，等待能力就绪") };
				} catch (err) { return { state: "failed", reason: `订阅异常: ${String(err?.message ?? err)}` }; }
			}
			if (bus && typeof bus.registerEndpoint === "function") return { state: "unsupported", reason: "compatBus 无 onReady（旧版/桩 bus）⇒ 未接入就绪订阅（如实降级）" };
			if (i >= delays.length) return { state: "failed", reason: `compatBus 不可用（重试 ${i} 次耗尽）⇒ 未接入就绪订阅` };
			const d = delays[i++]; setTimeout(tick, d);
			return { state: "absent", reason: `compatBus 暂不可用，重试中（第 ${i} 次，退避 ${d}ms）` };
		};
		return tick();
	};
	// 能力探测: 优先 host-compat `probe()` (§4.9); 未提供 ⇒ 本地按 §3 语义兜底 (只查本插件声明过的 key)。
	// ⚠️ agents 的口径与下方既有 fail-safe probeCapabilities() (get/list/resume) 保持一致。
	const localMissing = () => REQUIRES.filter((k) => {
		switch (k) {
		case "commands": return typeof ctx.commands?.register !== "function";
		case "tools": return typeof ctx.tools?.register !== "function";
		case "agents": return !ctx.agents
			|| typeof ctx.agents.get !== "function"
			|| typeof ctx.agents.list !== "function"
			|| typeof ctx.agents.resume !== "function";
		default: return typeof seamFn(k) !== "function";
		}
	});
	let capMissing = localMissing();
	let capBlockedProbe = null; // RD-20 ④: 三态判定权在 probe (单一权威)
	let capStateProbe = null;
	const prober = typeof compat?.probe === "function" ? compat : (typeof seams?.probe === "function" ? seams : null);
	if (prober) {
		try {
			const r = prober.probe(REQUIRES, PLUGIN_ID, PLUGIN_VERSION, ctx, BLOCKING); // RD-20: 第 5 参 = 路径级阻断清单
			if (Array.isArray(r?.blocked)) capBlockedProbe = r.blocked.filter((k) => REQUIRES.includes(k));
			if (typeof r?.state === "string") capStateProbe = r.state;
			if (Array.isArray(r?.missing)) capMissing = [...new Set([...r.missing.filter((k) => REQUIRES.includes(k)), ...localMissing()])]; // 只认本插件声明过的 key (RD-1)
		} catch (err) { ctx.logger?.warn?.(`dsh-taskqueue: probe() 失败 → 退回本地探测 (${String(err?.message ?? err)})`); }
	}
	// RD-20 ④: probe 可用 ⇒ 逐字采信其 state/blocked; 不可用 ⇒ 本地按同一清单兜底 (口径一致)
	const capBlocked = capBlockedProbe ?? capMissing.filter((k) => BLOCKING.includes(k));
	const capState = capStateProbe ?? (capBlocked.length ? "BLOCKED" : (capMissing.length ? "DEGRADED" : "OK"));
	const capNote = capState === "OK" ? "" : "缺 agents ⇒ 自动派发/恢复/撤回停用(既有 fail-safe) · 缺 eventTypeRegistry ⇒ 队列横幅停用(写未注册类型会让会话无法加载) · 缺 sessionEvents ⇒ blank 判定退化为 seq===0 快路径+标题去重退化 · 缺 sessionAppend ⇒ 横幅不注入(派发照常) · 缺 rpcHandle ⇒ /queue 面板停用(命令/工具仍可) · 缺 commands/tools ⇒ 对应入口停用";
	// ★批一 b.4（2026-11-24）: note 如实写**已知降级**（批二未完成前，客户端 prompt 层捕获失败 = patch.no-prompt，
	//   属客户端半边的已知缺陷；服务端批一已修，不得因"服务端绿"而报 OK 掩盖它 —— ENV R6 禁止"报 OK 而功能坏"）。
	const KNOWN_DEGRADED_NOTE = "已知降级: 客户端 prompt 层捕获修复与胶囊语义重梳待批二（服务端批一已改）";
	const finalNote = ((capBlocked.length ? `${capNote}${capNote ? " ｜ " : ""}路径级阻断(仅停该能力对应路径): ${capBlocked.join(", ")}` : capNote) + (readySubState !== "absent" ? `${capNote ? " ｜ " : ""}就绪订阅: ${readySubState}${readySubReason ? `(${readySubReason})` : ""}` : "")) + (capBlocked.length || capNote || readySubState !== "absent" ? " ｜ " : "") + KNOWN_DEGRADED_NOTE; // 阻断清单＋就绪订阅＋已知降级并入面板文案
	if (capState !== "OK") ctx.logger?.warn?.(`dsh-taskqueue: 适配状态 ${capState} — 缺能力 [${capMissing.join(", ")}] 阻断 [${capBlocked.join(", ")}]; ${finalNote}`);
	const capEntry = { id: PLUGIN_ID, version: PLUGIN_VERSION, state: capState, missing: capMissing, blocked: capBlocked, note: finalNote };
	const reporter = typeof compat?.report === "function" ? compat : (typeof seams?.report === "function" ? seams : null);
	if (reporter) { try { reporter.report(capEntry); } catch { writeShard(ctx, capEntry); } } else writeShard(ctx, capEntry);
	// RD-28: banner-kit 动态加载失败时的降级上报 (§4.10 report) —— state 只降不升 (OK ⇒ DEGRADED)；
	// `reason` 是 additive 元信息 (host-compat 只持久化 §5 分片 8 键) ⇒ 同时写进 note 以便面板可读。
	// v0.11.0: 第二参 `noteText`（可选）—— 非横幅类降级（cost-tier／高峰暂停闸门）必须能写**自己的**文案，
	// 不得借用"横幅注入停用"这句错话（准入红线②：如实降级，不允许"报 OK 而功能坏"）。
	reportDegraded = (reason, noteText) => {
		const entry = {
			...capEntry,
			state: capState === "OK" ? "DEGRADED" : capState,
			reason,
			note: `${finalNote}${finalNote ? " ｜ " : ""}${noteText ?? `${reason} 不可用 → 横幅注入停用 (reason:"${reason}")`}`
		};
		try { if (reporter) reporter.report(entry); else writeShard(ctx, entry); }
		catch { try { writeShard(ctx, entry); } catch { /* 上报失败不影响主流程 */ } }
	};

	const capOk = (key) => !capMissing.includes(key) && !capBlocked.includes(key); // 阻断 key 同样按"该路径停用"处理 (RD-20)
	const seamWarned = new Set();
	/** 能力缺失/调用失败的统一告警 (每组合只报一次; §2.3 禁止静默) */
	function seamFail(what, reason) {
		const k = `${what}|${reason}`;
		if (seamWarned.has(k)) return;
		seamWarned.add(k);
		ctx.logger?.warn?.(`dsh-taskqueue: ${what} 已停用 — ${reason} (契约 §10.2: 不降级为直连宿主)`);
	}
	/** §4.6 rpcHandle: 注册 /queue 面板通道 (缺能力 ⇒ 面板不可用, 命令/工具仍可管理队列) */
	const rpcRegistered = new Set(); // ★ 批 4 件②：**幂等打标**（成功过即跳过，防宿主 `duplicate` 抛错）
	function registerRpc(channel, handler, options) {
		if (rpcRegistered.has(channel)) return { ok: true, already: true };
		// 错误信封统一归一：channelFace 与 rpcHandle 两条注册路径收到同一份包装后 handler
		// （{ok:false,error} 补 details，成功回包原样透传，异常兜底；见 wrapRpcHandler 注释）。
		const rpcHandler = wrapRpcHandler(handler);
		// ★`#A59`：0.2.2 先走官方 Fetch 面（`/api/queue/<ep>`）
		try {
			if (typeof seams?.channelFace === "function") {
				// ★批一 b.3（2026-11-24）: EPS 必须与 `queueRpcHandler` 的 case 集合逐项相等 ——
				//   旧表把**命令面**端点（target/pause/help/debug/forcepeak）错列进来、却漏了面板实际调用的
				//   runnow/editstart/editend（旧表写 "run-now" 而 handler 是 "runnow" ⇒ 面板「立即派发」与
				//   编辑锁在 0.2.2 Fetch 面下 404/未知端点）。现表 = RPC handler 全集（含 run-now 兼容别名）。
				const EPS = ["list", "edit", "cancel", "runnow", "run-now", "editstart", "editend", "mode.get", "mode.set", "mode.pause", "mode.exempt", "mode.pauseExempt", "mode.debug", "diag", "diag.get", "config.get", "config.set", "add", "ui.get", "ui.set", "plan.import", "plan.list", "plan.get", "plan.sign", "away.get", "away.set"];
				const face = seams.channelFace(ctx, channel, EPS, rpcHandler);
				if (face?.ok) { rpcRegistered.add(channel); return { ok: true, via: "fetch", routes: face.routes }; }
			}
		} catch (err) { seamFail(`RPC ${channel}`, `channelFace 异常: ${String(err?.message ?? err)}`); }
		if (!capOk("rpcHandle")) { seamFail(`RPC ${channel}`, "缺能力 rpcHandle"); return { ok: false, reason: "rpcHandle" }; }
		try {
			// options 必传 (宿主 register 直接读 options.authority, 缺参会 TypeError) — 作为 seam 第 4 参转发
			const r = seamFn("rpcHandle")(ctx, channel, rpcHandler, options);
			if (!r?.ok) { seamFail(`RPC ${channel}`, `rpcHandle 失败: ${r?.reason ?? "unknown"}`); return r ?? { ok: false, reason: "rpcHandle" }; }
			rpcRegistered.add(channel);
			return r;
		} catch (err) {
			seamFail(`RPC ${channel}`, `rpcHandle 异常: ${String(err?.message ?? err)}`);
			return { ok: false, reason: "rpcHandle" };
		}
	}

	// v0.3.1: 专属会话机制保留但默认不启用 —— 默认任务绑当前会话(入队时
	// blank 会话走极简确认 turn 转正)。想回到"每任务新建专属会话"时在
	// cordis.patch.yml 的 taskqueue config 里设 ownSession: true。
	const cfg = { ownSession: false, ...(config ?? {}) };
	let windows = FALLBACK_WINDOWS;
	let windowSource = "内置兜底";
	let lastWindowFetch = 0;

	async function refreshWindows() {
		const fresh = await fetchPeakWindows();
		if (fresh) {
			windows = fresh;
			windowSource = `官方页(${beijingNowString().slice(5)})`;
		}
		lastWindowFetch = Date.now();
	}

	async function resolveWindows() {
		if (Date.now() - lastWindowFetch > WINDOW_CACHE_TTL_MS) await refreshWindows();
		return windows;
	}

	// ---------- 无 token 横幅反馈 (v0.3.0) ----------
	// 自定义会话事件 notice/banner: 非 surface 事件, 不进入模型历史、不消耗 token,
	// 由 dsh-notice-banner client 插件渲染横幅 (kind="queue" = 蓝色"任务队列"徽章)。
	// v1 起经 seam §4.5 注册 (幂等; 持久化读取路径要求注册, 见 DSH 速查坑 A)。
	// 注册失败/能力缺失 ⇒ **停写该类型** (未注册类型会让会话日志无法加载), 不禁用派发本身。
	let noticeTypesOk = false;
	if (!capOk("eventTypeRegistry") || !seamFn("eventTypeRegistry")) seamFail("事件类型注册(notice/banner)", "缺能力 eventTypeRegistry");
	else {
		const r = seamFn("eventTypeRegistry")(["notice/banner"]);
		noticeTypesOk = r?.ok === true;
		if (!noticeTypesOk) seamFail("事件类型注册(notice/banner)", `ensureEventTypes 失败: ${r?.reason ?? "unknown"}`);
	}
	/**
	 * 向会话注入队列横幅。⚠️ 必须在 session/event 观察者派发之外执行 (坑 B:
	 * 观察者内同步 append 会被静默吞掉), 因此一律 setTimeout 延迟。
	 * RD-28 (§10.2): **横幅写入一律经 banner-kit.emit**（本插件不再直调 §4.4 appendNotice）；
	 * 取不到 banner-kit / 类型未注册 ⇒ **停用该路径**, 只记日志（不回落直连 session.append 双路径）。
	 * `{kind:"queue", time, ...payload}` 与改前逐字一致 ⇒ 默认分支 mode="start" / rev = 0（语义不变）。
	 */
	/** 段Q（#A117 §3 口径表 v3；触发面只有发射侧知道 ⇒ 由发射侧把「触发面」编码进**条目身份**）：
	 *  · **命令面**（`/queue list|cancel|edit|run-now`）／**入队**／**系统熔断**／**任何面的「立即派发」**
	 *    ⇒ 传 `uniq: true` ⇒ **唯一 `ctxKey`**（`queue-<taskId>-u<n>`）⇒ **各出一张独立卡**；
	 *  · **工具面 编辑/取消** ⇒ 不传 `uniq` ⇒ **稳定 `ctxKey`**（`queue-<taskId>`）⇒ **原地更新**。
	 *  ⚠️ `uniq` 是**发射侧内部标记、不是条目字段** ⇒ **出网前必须剥掉**（`validateEntry` 只认冻结键集）。 */
	let uniqSeq = 0;
	// ★段U17 B1：缓存"最近一条 queue_add 的 tool/call seq"（按会话）⇒ 入队/熔断卡带上 `anchorSeq`，落回**自己那一行**
	// ★ **(c) 段 · (e) 甲案 ①（仲裁 `#A229` 五 / `#A231` 三）**：把"只认 `queue_add`"**扩到该类全部工具名** ——
	//   旧行为 = 取消/编辑/派发/列表族拿到的是"**上一次入队**的 seq"或 `null` ⇒ **结构性错落**
	//   （台账 `#55`「队列卡落错行仍未解」/ `#A198` 残差）。扩集后它们带上**自己那一次调用**的 seq。
	//   工具名全集 = 本插件注册的 6 个（`:1400` `queue` / `:1576` `queue_add` / `:1609` `queue_list` /
	//   `:1649` `queue_cancel` / `:1674` `queue_edit` / `:1702` `queue_runnow`）。
	let lastQueueToolCall = { sid: "", seq: null, turn: null };
	const QUEUE_ROW_TOOLS = new Set(["queue", "queue_add", "queue_list", "queue_cancel", "queue_edit", "queue_runnow"]);
	const anchorSeqFor = (session) => (lastQueueToolCall.seq != null && lastQueueToolCall.sid === String(session?.id ?? "") ? lastQueueToolCall.seq : null);
	// ★批12 段B（2026-10-17）：**逐族合法身份键** —— 工具面卡的 `turn` 取「与 `anchorSeq` **同一次** `tool/call`」的 `data.turn`
	//   （缓存键含 seq 比对 ⇒ **不会**把命令面/无自身行的卡错锚到上一次工具调用的回合）；取不到 ⇒ 如实 `null`（不猜）。
	const turnForSeq = (session, seq) => (typeof seq === "number" && lastQueueToolCall.seq === seq && lastQueueToolCall.sid === String(session?.id ?? "") && Number.isInteger(lastQueueToolCall.turn) ? lastQueueToolCall.turn : null);
	async function injectNotice(session, payload) {
		if (!bannerReady) { seamFail("队列横幅注入", "banner-kit 不可用或 notice/banner 未注册"); return { ok: false, reason: "banner-kit" }; }
		try {
			const bk = await loadBannerKit();
			if (typeof bk?.emit !== "function") { seamFail("队列横幅注入", "banner-kit 不可用"); return { ok: false, reason: "banner-kit" }; }
			// P1-2: 去 session（`sessionId` 随 payload 走；双轨期旧日志由中间件按 sessionId 反查补写）
			// obs#3 段P（仲裁 #A108 二）：**补唯一 `rev`**（同 `dsh-balance` 段N 成法）——
			//   旧实现不传 `rev` ⇒ 恒 `(queue,0,start)` ⇒ merge 键 `(kind,rev,mode)` 恒同 ⇒ **同 kind 互相覆盖**。
			// obs#3 段Q（#A117 §3）：身份改由 `ctxKey` 承载；客户端 `storeAlignAll` 按 `ctxKey` 分组。
			// ★批一 b.2: `cardKey` = 调用方给的**显式稳定身份**（暂停/恢复卡族用 `pauseCardKey(sid)`）；
			//   与 `uniq` 一样属**发射侧内部标记**，出网前剥离（banner-kit 冻结键集不认这两个键）。
			const { uniq: _uniq, cardKey: _cardKey, ...clean } = payload ?? {};
			const tid = clean.taskId;
			const _rev = Date.now();
			const { ctxKey: ctxKeyVal, cardId: _cardId } = deriveCardIdentity({
				sessionId: session?.id, taskId: tid, uniq: _uniq === true, rev: _rev,
				uniqSeq: _uniq === true ? ++uniqSeq : uniqSeq, cardKey: _cardKey
			});
			// ★段2 `B5`（2026-09-29；用户令「所有发射者都应该有」）：**补 `cardId`**（批7 曾在 `lib/index.js` 加过、被用户令撤除；
			//   本批按新口径**重新补回**，与 `B1` 渲染层别名回落配套）——
			//   身份 = **与 `ctxKey` 同源**：同任务（非 `uniq`）⇒ 同 `ctxKey` ⇒ **同卡、后卡覆盖、恒 1 张**（＝今日渲染语义）；
			//   `uniq` 或 `taskId` 缺失 ⇒ `ctxKey` 本身逐次不同 ⇒ 身份也逐次不同（各 1 张）⇒ **不改现有卡的合并/新增语义**。
			//   派生式含 `sid`：store 分片本就按会话隔离 ⇒ 与旧键（`source|kind|ident|rev`，不含 `sid`）**逐值等价**。
			// ★批12 段B（2026-10-17）：`turn` 由字面量 `null` 改为**可合法取到的归属回合**（仅工具面：与 `anchorSeq` 同一次 tool/call）；
			//   取不到 ⇒ 如实 `null`（命令面/熔断/派发等无自身行者**不猜**，按兜底走可见面）。
			const _anchorRaw = (typeof clean.anchorSeq === "number" ? clean.anchorSeq : null);
			// ★任务 #400（2026-12-07）：**未决锚不传** —— notice-banner 写入闸门第③步要求「显式 anchorSeq 必须解析到真实行」，
			//   而入队卡紧跟自己那次 tool/call 发射时该行常尚未 flush ⇒ 整卡被 `gate-anchor-mismatch` 拒收（实证 #397，
			//   oplog seq=65）。这里在发射前用会话日志复核锚点是否已可见：不可见 ⇒ 置 null（只带 ctxKey ⇒ poskey-defer 放行，
			//   只降位置精度、不整卡消失）。读不到日志（null）⇒ 保持原值，不改既有行为。
			let _anchorFor = _anchorRaw;
			if (_anchorFor != null) {
				try {
					const _anchorEvents = readSessionEvents(session);
					if (Array.isArray(_anchorEvents) && !_anchorEvents.some((e) => e && e.seq === _anchorFor)) _anchorFor = null;
				} catch { /* 复核失败 ⇒ 保持原值（宁可错落位置，不改变既有语义） */ }
			}
			const _turnFor = (typeof clean.turn === "number" ? clean.turn : turnForSeq(session, _anchorFor));
			// ★A95（用户裁定）：队列卡是**会话级状态**（该会话排着待执行任务）⇒ 声明 anchorLevel=SESSION，
			//   不再依赖"族名豁免"；未声明或其它非行级卡仍按 row 严格判（无行 ⇒ 异常）。
			const r = await bk.emit({ ...clean, sessionId: String(session?.id ?? ""), turn: _turnFor, anchorSeq: _anchorFor, rev: _rev, ctxKey: ctxKeyVal, cardId: _cardId, anchorLevel: bk.ANCHOR_LEVEL.SESSION, form: bk.CARD_FORM.CARD }, { source: "dsh-taskqueue" });
			if (!r?.ok) seamFail("队列横幅注入", `banner-kit.emit 失败: ${r?.reason ?? "unknown"}`);
			return r ?? { ok: false, reason: "banner-kit" };
		} catch (err) {
			seamFail("队列横幅注入", `banner-kit.emit 异常: ${String(err?.message ?? err)}`);
			return { ok: false, reason: "banner-kit" };
		}
	}
	// ---- 横幅写入: 先加载 banner-kit + 幂等注册事件类型（RD-28; 默认分支语义与改前逐字等价）----
	let bannerReady = false;
	{
		const bkm = await loadBannerKit();
		if (typeof bkm?.emit !== "function") seamFail("队列横幅注入", "banner-kit 不可用 (契约 §10.2: 不回落直连兜底)");
		else {
			let reg = null;
			try { reg = await bkm.ensureRegistered(); } // 幂等; 失败 ⇒ 不注入（写未注册类型 = 会话无法加载）
			catch (err) { seamFail("队列横幅注入", `banner-kit.ensureRegistered 异常: ${String(err?.message ?? err)}`); }
			if (reg && reg.ok !== true) seamFail("队列横幅注入", `banner-kit.ensureRegistered 失败: ${reg?.reason ?? "unknown"}`);
			bannerReady = reg?.ok === true && noticeTypesOk;
		}
	}
	// ---- 时段判定: 先动态加载 cost-tier（契约 §10.1；失败 ⇒ 记原因 + 上报 + 时段按保守高峰）----
	// 必须在任何时段判定之前 warm（`isBeijingPeak`/`nextOffpeakAt`/`currentEpisode` 是**同步薄转发**：
	// 未 warm ⇒ 保守按 peak，并把不可加载原因如实暴露给面板/命令，不静默）。
	await loadCostTier();
	/** 段Q §3(a) **文本降级层**（#A118 §3）：**原文逐字保留**，仅在末尾**追加恰好一行**卡片状态。
	 *  位置 = 该命令/工具**自身位置**（宿主把返回 `text` 渲染在命令节点 / 工具结果节点，见 `dsh-client-ui-chat:5411`）；
	 *  **不改模型可执行语义**（原文一字不动、只多一行）。`taskId == null` ⇒ 用「任务队列卡」。 */
	function withCardLine(text, taskId, action) {
		const base = typeof text === "string" ? text : String(text ?? "");
		const hh = new Date().toTimeString().slice(0, 8);
		return `${base}\n（${taskId == null ? "任务队列卡" : `任务 #${taskId} ${action}`} · ${hh}）`;
	}
	function appendQueueBanner(session, payload) {
		if (!session) return;
		// 2026-11-28（用户验收“queue 卡要像重启卡一样直接出来”）：原 100ms 延迟是历史遗留（无必要）。
		// 必须仍在 session/event 观察者派发之外执行（坑 B），setTimeout(0) 已满足：下一个宏任务、不阻塞命令返回。
		setTimeout(() => {
			try {
				void injectNotice(session, { kind: "queue", at: Date.now(), priority: 3, foldable: false, family: "queue", ...payload });
			} catch (err) {
				ctx.logger?.warn?.(`dsh-taskqueue: 横幅注入失败: ${String(err?.message ?? err)}`);
			}
		}, 0);
	}

	// ---------- G2/G3 队列事件生产者 (RD-35) ----------
	// 经 `ctx.get("notifyHub")`（G6/RD-31: 插件间唯一入口; RD-10 白名单 = 插件间服务, 非宿主面）：
	//   **优先 `sendNotification`、回退 `send`**（旧版 dsh-notify 只 provide `send` 别名同函数）。
	//   dsh-notify 未装配 / 未 provide / 抛错 ⇒ **静默跳过**（队列主流程与它无耦合）。
	// 纪律: 通知是 fire-and-forget, **全程 try/catch** —— 通知失败绝不改变队列状态机、绝不阻塞派发。
	// payload 字段 (RD-35 冻结 + RD-50 返工增补): `{ taskId, title, body, status, at, by? }`（不发明其它字段）。
	// ⚠️ **`body` 必须有内容**（2026-09-13 生产实测返工）: dsh-notify 的 `sendNotification` 只从
	//   `pages`/`body` 取推送正文; 只给 `title` 会被判"内容为空"(reason:"no-content") ⇒ **通知被静默丢弃**
	//   （离线桩只断言"被调用 + 字段齐全"查不出这类跨组件形状错配; 只有真机日志/返回值能抓到）。
	const NOTIFY_TITLE_MAX = 60;      // 标题截断上限 (RD-35: 任务标题 ≤60 字符)
	const NOTIFY_BODY_MAX = 200;      // 正文上限 (返工要求: body 非空且 ≤200 字符)
	const NOTIFY_TYPES = { dispatched: "queue.dispatched", cancelled: "queue.cancelled", failed: "queue.failed" };
	/** 任务标题 = 任务内容单行化后截断 ≤60 字符 (任务表无独立 title 字段, 以内容为准)。 */
	function taskNotifyTitle(task) {
		return oneLine(task?.content ?? "").slice(0, NOTIFY_TITLE_MAX);
	}
	/** 人读正文 (中文语气照 notify 既有生产者): `已派发：#7 内容…（操作者 auto）`; 非空且 ≤200 字符。 */
	const NOTIFY_BODY_LEAD = { dispatched: "已派发", cancelled: "已取消", failed: "失败" };
	function taskNotifyBody(kind, task, title, by) {
		const lead = NOTIFY_BODY_LEAD[kind] ?? String(kind);
		const who = by === undefined ? "" : `（操作者 ${by}）`;
		const text = `${lead}：#${task.id} ${title}${who}`;
		return text.length > NOTIFY_BODY_MAX ? `${text.slice(0, NOTIFY_BODY_MAX - 1)}…` : text;
	}
	function notifyQueue(kind, task, extra = {}) {
		try {
			if (!task || task.id === undefined || task.id === null) return; // 无 id 不发 (payload 契约要求 taskId)
			// ⚠️ 服务名必须写成**字面量调用形态** `ctx.get("notifyHub")` —— 不要用 `ctx.get?.("notifyHub")`
			// 之类的花式写法: 契约 §2.4 白名单对撞脚本按字面量扫（RD-10），可选链会让它扫不到 ⇒ 审计面出现假盲区。
			const hub = typeof ctx.get === "function" ? ctx.get("notifyHub") : null;
			const fn = typeof hub?.sendNotification === "function" ? hub.sendNotification
				: typeof hub?.send === "function" ? hub.send : null;
			if (!fn) return; // 服务未提供 ⇒ 静默跳过 (不告警: dsh-notify 未装属正常组合)
			const title = taskNotifyTitle(task);
			const by = extra.by === undefined ? undefined : String(extra.by);
			const payload = {
				taskId: task.id,
				title,
				// RD-50 返工: 必须有 ↓ —— 没有它 dsh-notify 会判"内容为空"并零请求丢弃（真机实测抓到的缺陷）
				body: taskNotifyBody(kind, task, title, by),
				status: String(task.status ?? ""),
				at: extra.at instanceof Date ? extra.at.toISOString() : String(extra.at ?? new Date().toISOString()),
				by
			};
			if (payload.by === undefined) delete payload.by; // `by?` 可缺省 ⇒ 不写空值
			void Promise.resolve(fn.call(hub, NOTIFY_TYPES[kind], payload)).then((r) => {
				// ★T2 接线：旧写法只挂 `.catch` ⇒ **resolve 值从不被检查** ⇒ dsh-notify 的
				//   `{ok:true,sent:0,failed:0,reason:"no-content|no-devices|no-route"}`（零投递）被静默丢弃（ENV §一.6②）。
				//   只**增**一条上报：不改返回值、不改抛、不吞异常；reject 分支逐字保留（`then(f,onR)` ≡ `catch(onR)`）。
				if (r && r.ok === true && r.sent === 0 && r.failed === 0) {
					reportErr({ code: "notify-dropped", detail: "session=" + shortSession(task.sessionId) + " cap=notifyHub task=" + String(task.id) + " reason=" + String(r.reason ?? "-"), severity: "user" });
				}
			}, (err) => {
				ctx.logger?.warn?.(`dsh-taskqueue: 通知 ${NOTIFY_TYPES[kind]} 发送失败 (不影响队列): ${String(err?.message ?? err)}`);
			});
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: 通知 ${NOTIFY_TYPES[kind] ?? kind} 构造失败 (忽略): ${String(err?.message ?? err)}`);
		}
	}

	// ---------- 专属会话 (v0.3.0) ----------
	// 每个任务排队时建立独立会话, 派发到自己的窗口, 避免多个任务挤进同一会话。
	// 与会话创建/恢复的宿主路径 (ensureSession) 保持一致: 默认模型 + preset 挂载,
	// 否则恢复/新建的 agent 缺工具集、{{model}} 无值, 无法正常执行 (v0.2.5 踩坑)。
	// ⚠️ 建会话后必须 attach 到 cwd 对应 workspace, 否则 GUI 侧边栏落在"未分组"。
	const taskSessionHandles = new Map(); // sessionId -> AgentHandle (取消任务时销毁)
/** 宿主"新会话默认模型"现读（取不到返回 null —— 不猜）。 */
function hostDefaultSelection() {
	try {
		const sel = ctx.get?.("agentDefaultModel")?.currentSelection?.();
		return sel && typeof sel === "object" ? sel : null;
	} catch { return null; }
}
/** v0.16.0: 某任务此刻的派发模型（task.model > settings.model > modelInherited > 宿主默认）。 */
function dispatchModelOf(task, settings) {
	return resolveEffectiveModel(task, settings, hostDefaultSelection());
}
/** v0.16.0: 派发模型落地的宿主调用 —— 已有会话在派发前 select（覆盖后保持）；失败即抛（不静默换模型）。 */
async function applyDispatchModel(agent, task, settings) {
	const eff = dispatchModelOf(task, settings);
	if (eff.source !== "task" && eff.source !== "global") return { applied: false, model: eff };
	const payload = { provider: eff.provider, model: eff.model, ...(eff.reasoningEffort ? { reasoningEffort: eff.reasoningEffort } : {}) };
	const mod = agent?.model;
	if (!mod || typeof mod.select !== "function") throw new Error(`模型覆盖失败: 目标会话不支持 agent.model.select（${eff.provider}/${eff.model}）`);
	try {
		await mod.select(payload);
	} catch (err) {
		throw new Error(`模型覆盖失败（${eff.provider}/${eff.model}${eff.reasoningEffort ? " · " + eff.reasoningEffort : ""}）: ${String(err?.message ?? err)}`);
	}
	task.appliedModel = { ...payload, source: eff.source, at: new Date().toISOString() };
	void appendDiag({ event: "dispatch.model-select", taskId: task.id, provider: eff.provider, model: eff.model, effort: eff.reasoningEffort ?? null, source: eff.source });
	return { applied: true, model: eff };
}
/**
 * v0.16.0 面板"新建会话"任务: 入队不建会话, 首次派发时才创建 (创建即绑定, 持久化后重试不重复建)。
 * 三态语义: new_once = 首次建 + 整条序列复用; new_each = 每次派发前清掉上一次 sessionId 并新建;
 * session = 指定会话, 不建。新建时把派发模型的 provider/model/reasoningEffort 放进 agentOptions。
 */
async function ensureDispatchSession(state, task, settings) {
	if (!task) return null;
	const mode = normalizeTargetMode(task);
	if (mode === "session") return null;
	if (mode === "new_once" && task.sessionId) return null; // 沿用首次派发的会话
	if (mode === "new_each") {
		// 每次派发新建: 清掉上一次会话绑定 (该次 sessionId 仍留在派发记录里, 供历史查看)
		delete task.sessionId;
		delete task.ownSession;
		delete task.taskSession;
		delete task.confirmMessageId;
	}
	const eff = settings === undefined ? dispatchModelOf(task, normalizeDispatchSettings(null)) : dispatchModelOf(task, settings);
	const created = await createTaskSession(resolveTaskDispatchBinding(task), eff.source === "none" ? null : eff);
	task.sessionId = created.sessionId;
	task.ownSession = true;
	task.taskSession = true;
	task.targetMode = mode;
	task.createdSessionAt = new Date().toISOString();
	task.sessionSerial = (Number.isInteger(task.sessionSerial) ? task.sessionSerial : 0) + 1;
	const boundOk = await writeState(state);
	if (!boundOk) throw new Error(storageWriteRefusal("任务会话绑定") || "任务会话绑定写库失败（writeState 返回 false）");
	void appendDiag({ event: "dispatch.deferred-session", taskId: task.id, sessionId: shortSession(task.sessionId), targetMode: mode, serial: task.sessionSerial });
	return created;
}
/** 是否待办（无下发条件）：trigger=none 或 id 为负数草稿号（尚未赋正式序列号）。 */
function isDraftTask(task) {
	return !!task && (task.trigger === TRIGGER_NONE || (Number.isInteger(task.id) && task.id < 0));
}
/** v0.19.0（#423 用户口径）：没有指定派发日期和条件的待办任务（仅 pending），不算排队任务。 */
function isTodoTask(task) {
	return !!task && task.status === "pending" && isDraftTask(task);
}
/** v0.16.0: 下一条任务 id (同 0.15.1 取法)。v0.16.7：只统计正序列号（待办草稿号为负数，不占号；历史空洞不回填）。 */
function nextTaskId(state) {
	const ids = (state.tasks || []).map((t) => t.id).filter((id) => Number.isInteger(id) && id > 0);
	return ids.length ? Math.max(...ids) + 1 : 1;
}
/** v0.16.7：下一条草稿号（负数，--1、--2…），待办任务创建时使用。 */
function nextDraftId(state) {
	const neg = (state.tasks || []).map((t) => t.id).filter((id) => Number.isInteger(id) && id < 0);
	return neg.length ? Math.min(...neg) - 1 : -1;
}
/** v0.16.7：待办任务正式下发前赋号（编辑为有条件下发 / 立即派发时调用；已有正号不动）。 */
function assignTaskSerial(state, task) {
	if (!task) return null;
	if (!Number.isInteger(task.id) || task.id < 0) task.id = nextTaskId(state);
	if (task.trigger === TRIGGER_NONE) delete task.trigger; // 待办转正/立即派发后不再保留 trigger=none（否则会被误判为待办）
	delete task.trigger_none;
	return task.id;
}
/**
 * v0.16.0: 派发成功后克隆下一条 pending 任务（内容/目标/模型/模板/重复参数/seriesId 全带）。
 * new_once / session 复制 sessionId（整条序列复用同一会话）；new_each 清空（下次派发重新建）。
 */
function buildNextRepeatTask(state, task, plan) {
	const mode = normalizeTargetMode(task);
	const next = {
		id: nextTaskId(state),
		content: task.content,
		createdAt: new Date().toISOString(),
		status: "pending",
		scheduledAt: plan.scheduledAt,
		targetMode: mode,
		repeat: { intervalMs: task.repeat.intervalMs, count: task.repeat.count ?? null },
		deferToOffpeak: task.deferToOffpeak === true,
		occurrence: Number.isInteger(plan.index) ? plan.index : (Number.isInteger(task.occurrence) ? task.occurrence + 1 : 2),
		skipped: (Number.isInteger(task.skipped) ? task.skipped : 0) + (Number.isInteger(plan.skippedDelta) ? plan.skippedDelta : 0),
		seriesId: task.seriesId ?? null,
		seriesTotal: task.seriesTotal ?? (task.repeat.count ?? null),
		seriesBaseAt: task.seriesBaseAt ?? task.scheduledAt,
		cwd: task.cwd ?? process.cwd(),
		...(task.workspaceId ? { workspaceId: task.workspaceId } : {})
	};
	if ((mode === "new_once" || mode === "session") && task.sessionId) {
		next.sessionId = task.sessionId;
		if (mode === "new_once") {
			next.ownSession = true;
			next.taskSession = true;
			next.createdSessionAt = task.createdSessionAt;
			next.sessionSerial = Number.isInteger(task.sessionSerial) ? task.sessionSerial : 1;
		}
	}
	if (task.model) next.model = { ...task.model };
	if (task.modelInherited) next.modelInherited = { ...task.modelInherited };
	if (task.template) next.template = { ...task.template };
	if (task.createdBySessionId) next.createdBySessionId = task.createdBySessionId;
	if (task.createdByKind) next.createdByKind = task.createdByKind;
	return next;
}
/** v0.16.0: 派发成功后推进序列（次数用尽/始终重复两分支）；返回新任务或 null。 */
function advanceRepeatSeries(state, task, nowMs = Date.now()) {
	if (!task?.repeat || !task.scheduledAt) return null;
	const plan = repeatNextAfterDispatch(task, nowMs);
	if (!plan) return null; // 次数用尽（当前即最后保留的一次）
	if (plan.end) {
		task.skipped = (Number.isInteger(task.skipped) ? task.skipped : 0) + (plan.skippedDelta || 0);
		task.seriesEnded = true;
		void appendDiag({ event: "dispatch.repeat-series-end", taskId: task.id, seriesId: task.seriesId ?? null, skipped: task.skipped, total: task.seriesTotal ?? null });
		return null;
	}
	const next = buildNextRepeatTask(state, task, plan);
	state.tasks.push(next);
	void appendDiag({ event: "dispatch.repeat-next", taskId: task.id, nextTaskId: next.id, occurrence: next.occurrence, skippedDelta: plan.skippedDelta || 0, scheduledAt: next.scheduledAt, targetMode: next.targetMode });
	return next;
}

/** 取消时把"队列自有会话"的标题纯代码改成 已取消：任务 #N (不调模型、不改内容、不删会话)。 */
async function renameQueueSessionForCancel(task) {
	if (!task || !task.sessionId) return false;
	if (task.ownSession !== true && task.taskSession !== true) return false;
	const title = `已取消：任务 #${task.id}`;
	try {
		let agent = ctx.agents.get?.(task.sessionId) ?? null;
		if (!agent) agent = await resumeSessionAgent(task.sessionId);
		if (!agent?.session) return false;
		agent.session.append("session/title", { title, messageSeqs: [], source: { kind: "user" } });
		titledSessions.add(String(task.sessionId));
		void appendDiag({ event: "cancel.session-renamed", taskId: task.id, sessionId: shortSession(task.sessionId), title });
		return true;
	} catch (err) {
		ctx.logger?.warn?.(`dsh-taskqueue: 取消时重命名任务 #${task.id} 的会话失败: ${String(err?.message ?? err)}`);
		void appendDiag({ event: "cancel.session-rename-failed", taskId: task.id, error: String(err?.message ?? err) });
		return false;
	}
}

	async function createTaskSession(cwd, model = null) {
		const spec = typeof cwd === "string" ? { cwd, workspaceId: null } : (cwd && typeof cwd === "object" ? cwd : {});
		let registry = null;
		try { registry = ctx.get?.("workspaceRegistry") ?? null; } catch { registry = null; }
		let workspace = null;
		let sessionCwd = typeof spec.cwd === "string" && spec.cwd.length > 0 ? spec.cwd : null;
		if (spec.workspaceId && registry) {
			try { workspace = workspaceById(registry, spec.workspaceId); } catch { workspace = null; }
			if (workspace) {
				const main = workspaceMainDirectory(registry, workspace);
				if (main && !sessionCwd) sessionCwd = main;
			}
		}
		if (!workspace && registry && sessionCwd) {
			try {
				let matches = [];
				if (typeof registry.findByMainDirectory === "function") {
					const found = await registry.findByMainDirectory(sessionCwd);
					if (Array.isArray(found)) matches = found;
				}
				if (!matches.length) matches = workspacesByMainDirectory(registry, sessionCwd);
				if (matches.length === 1) workspace = matches[0];
				else if (matches.length > 1) {
					ctx.logger?.warn?.(`dsh-taskqueue: 专属会话 cwd=${sessionCwd} 命中 ${matches.length} 个同目录/同名工作区（无显式 workspaceId），不猜归属，保持未分组`);
				} else if (typeof registry.resolveByPath === "function") {
					workspace = (await registry.resolveByPath(sessionCwd)) ?? null; // 旧宿主兜底（唯一路径匹配）
				}
			} catch (err) {
				ctx.logger?.warn?.(`dsh-taskqueue: 解析 cwd=${sessionCwd} 对应 workspace 失败: ${String(err?.message ?? err)}`);
			}
		}
		if (!sessionCwd) sessionCwd = process.cwd();
		const sessionId = `session-${randomUUID()}`;
		// v0.16.0: 派发模型覆盖时把 provider/model/reasoningEffort 带进 agentOptions（未覆盖则沿用宿主新会话默认）。
		const defaultModel = hostDefaultSelection() ?? {};
		const chosen = model && model.provider && model.model ? model : defaultModel;
		const presets = ctx.get?.("agentPresets");
		let agentPreset;
		if (presets) {
			try {
				agentPreset = (await presets.resolve()).id; // 默认 preset id (standard-fetch)
			} catch { /* 无 preset 名单时跳过, 与宿主一致 */ }
		}
		const handle = await ctx.agents.create({
			sessionId,
			agentOptions: {
				...(chosen.provider ? { provider: chosen.provider } : {}),
				...(chosen.model ? { model: chosen.model } : {}),
				...(chosen.reasoningEffort ? { reasoningEffort: chosen.reasoningEffort } : {})
			},
			meta: {
				cwd: sessionCwd,
				...(agentPreset === void 0 ? {} : { agentPreset })
			},
			setup: async (agentCtx) => {
				if (presets) await presets.mount(agentCtx);
			}
		});
		// attach 到解析出的 workspace（显式 workspaceId/唯一主目录优先；多工作区同目录不猜）: 否则会话落在未分组
		try {
			if (workspace) await workspace.attachSession(sessionId);
			else ctx.logger?.warn?.(`dsh-taskqueue: 专属会话 ${shortSession(sessionId)} 未找到 cwd=${sessionCwd} 对应 workspace, 将显示在未分组`);
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: 专属会话 ${shortSession(sessionId)} attach workspace 失败: ${String(err?.message ?? err)}`);
		}
		taskSessionHandles.set(sessionId, handle);
		return { sessionId, agent: handle.agent, cwd: sessionCwd, workspaceId: workspace?.id ?? null };
	}
	/** 取消任务时销毁其专属会话 (释放 agent), 失败仅告警不阻塞 */
	async function disposeTaskSession(sessionId) {
		const handle = taskSessionHandles.get(sessionId);
		if (!handle) return;
		taskSessionHandles.delete(sessionId);
		try {
			await handle.dispose();
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: 销毁专属会话 ${shortSession(sessionId)} 失败: ${String(err?.message ?? err)}`);
		}
	}

	// ---------- 任务会话 cwd 线索 (v0.18.5) ----------
	// 面板"新建会话"目标此前只按 process.cwd() 兜底。DSH Desktop 壳把 profile 目录作为宿主子进程 cwd
	// (app.asar/lib/main.js: activeProject = paths.profile, spawn cwd = projectDir) ⇒ 任务会话 cwd 恒为
	// <DSH_HOME>/profiles/desktop, resolveByPath 匹配不到任何工作区 ⇒ 侧栏未分组, 且运行目录与工作区规则都错。
	// 现改口径: 入队会话的 cwd 优先, 其次唯一注册工作区路径, 最后才回落宿主 cwd。binding 语义不变。
	function contextSessionCwd(sessionId) {
		if (!sessionId) return null;
		try {
			const agent = ctx.agents?.get?.(sessionId) ?? null;
			const session = agent?.session ?? null;
			if (!session) return null;
			try {
				const wd = ctx.get?.("workingDirectory");
				const dir = wd && typeof wd.get === "function" ? wd.get(session) : null;
				if (typeof dir === "string" && dir.length > 0) return dir;
			} catch { /* 旧宿主无 workingDirectory ⇒ 回落 header.cwd */ }
			const headerCwd = session.header?.cwd;
			return typeof headerCwd === "string" && headerCwd.length > 0 ? headerCwd : null;
		} catch { return null; }
	}
	function onlyWorkspaceCwd() {
		try {
			const registry = ctx.get?.("workspaceRegistry");
			const list = registry && typeof registry.list === "function" ? registry.list() : [];
			if (Array.isArray(list) && list.length === 1) {
				const ws = list[0];
				// 0.4 workspace v3：优先读 environments.mainDirectory(defaultEnvironmentId)（0.3 无此字段 ⇒ 回落 path）
				try {
					if (ws?.defaultEnvironmentId && registry.environments && typeof registry.environments.mainDirectory === "function") {
						const dir = registry.environments.mainDirectory(ws.defaultEnvironmentId);
						if (typeof dir === "string" && dir.length > 0) return dir;
					}
				} catch { /* 0.4 环境不可取 ⇒ 回退旧字段 */ }
				const path = ws?.path;
				if (typeof path === "string" && path.length > 0) return path;
			}
		} catch { /* 无工作区服务 ⇒ 不猜 */ }
		return null;
	}
	function resolveTaskTarget(contextSessionId, fallbackCwd, explicitWorkspaceId = null) {
		let registry = null;
		try { registry = ctx.get?.("workspaceRegistry") ?? null; } catch { registry = null; }
		const fromSession = contextSessionCwd(contextSessionId);
		// 无会话线索时保留仅唯一工作区兜底（0.4 主目录；0.3 path）
		const onlyCwd = (!explicitWorkspaceId && !contextSessionId && !fromSession) ? onlyWorkspaceCwd() : null;
		const r = resolveNewSessionTarget(registry, {
			explicitWorkspaceId,
			sessionId: contextSessionId,
			fromSessionCwd: fromSession,
			fallbackCwd,
			onlyWorkspaceCwd: onlyCwd,
		});
		return {
			cwd: r.cwd || fallbackCwd || process.cwd(),
			workspaceId: r.workspaceId || null,
			workspace: r.workspace || null,
			source: r.source || "fallback",
			ambiguous: r.ambiguous === true,
			...(r.missingWorkspaceId ? { missingWorkspaceId: r.missingWorkspaceId } : {}),
		};
	}
	function resolveTaskCwd(contextSessionId, fallback) {
		return resolveTaskTarget(contextSessionId, fallback).cwd;
	}
	function applyNewSessionTarget(t, contextSessionId, fallbackCwd, explicitWorkspaceId = null) {
		let registry = null;
		try { registry = ctx.get?.("workspaceRegistry") ?? null; } catch { registry = null; }
		const fromSession = contextSessionCwd(contextSessionId);
		const onlyCwd = (!explicitWorkspaceId && !contextSessionId && !fromSession) ? onlyWorkspaceCwd() : null;
		const target = applyNewSessionTargetToTask(t, registry, {
			explicitWorkspaceId,
			sessionId: contextSessionId,
			fromSessionCwd: fromSession,
			fallbackCwd: fallbackCwd || process.cwd(),
			onlyWorkspaceCwd: onlyCwd,
		});
		return target;
	}
	/** 派发时解析任务的新会话绑定：显式 workspaceId 优先；无则按 task.cwd 主目录匹配（唯一才绑定）。 */
	function resolveTaskDispatchBinding(task) {
		let registry = null;
		try { registry = ctx.get?.("workspaceRegistry") ?? null; } catch { registry = null; }
		const r = resolveWorkspaceSelection(registry, { workspaceId: task?.workspaceId ?? null, cwd: task?.cwd ?? null });
		return { cwd: r.cwd || task?.cwd || process.cwd(), workspaceId: r.workspaceId || null };
	}

	// ---------- 会话日志读取 (v0.8.4, 0.1.2 适配) ----------
	// ⚠️ 0.1.2-rc.1 起宿主 `Session` **没有 `events` 属性**了 (dsh-session: 只有
	// header/surface/seq/eventAt/snapshotEvents()/ownEvents())。历史上有 5 处读
	// `session.events`, 于是全部静默失效 —— 其中**最严重的是 blank 判定**:
	// `Array.isArray(session?.events)` 恒 false ⇒ blank 恒 false ⇒ 「新会话转正」
	// (v0.3.1 的防串台机制) **从未触发**, GUI 会继续把 blank 会话当"新会话"复用,
	// 多个任务落进同一个新会话 (2026-09-12 用户实测反馈)。
	// 统一走本 helper: 旧版取 session.events (RD-9: 阶段 1 保留该分支, 待阶段 2 收口),
	// 0.1.2 起改经 host-compat seam §4.1 readSessionEvents (snapshotEvents() 优先 / ownEvents() 兜底,
	// 语义与改造前的 helper 完全一致); 能力缺失 ⇒ 返回 null = "日志不可读" (调用方 fail-safe),
	// **不直连兜底** (§10.2)。
	function readSessionEvents(session) {
		if (!session) return null;
		if (Array.isArray(session.events)) return session.events; // < 0.1.2
		const fn = capOk("sessionEvents") ? seamFn("sessionEvents") : null;
		if (!fn) { seamFail("会话日志读取", "缺能力 sessionEvents"); return null; }
		const r = fn(session);
		return Array.isArray(r) ? r : null;
	}
	/**
	 * 是否仍是 GUI 里的"新会话"(blank)。
	 * 与宿主同口径 (dsh-api-session-controller 服务端半: `blank = metadata?.blank ?? session.seq === 0`,
	 * 增量规则 `state.blank && event.type !== "turn/start"`): 日志里没有 turn/start 即 blank。
	 * 读不到日志 → 返回 false (fail-safe: 宁可不发转正确认 turn, 也不误发/抛错)。
	 */
	function isBlankSession(session) {
		if (!session) return false;
		if (typeof session.seq === "number" && session.seq === 0) return true; // 空日志必为 blank
		const events = readSessionEvents(session);
		if (events === null) return false;
		return !events.some((e) => e && e.type === "turn/start");
	}
	/** 日志里是否已有某类型事件 (读不到日志 → null = 未知, 由调用方决定默认) */
	function hasSessionEvent(session, type) {
		const events = readSessionEvents(session);
		if (events === null) return null;
		return events.some((e) => e && e.type === type);
	}

	// ---------- 入队 (v0.3.1 统一入口: 命令 add / 工具 queue_add 共用) ----------
	// 默认模式: 任务绑当前会话; 会话若为 blank(无 turn/start, 即 GUI 里的"新会话"),
	// 立即 followup 一条极简确认消息让 agent 跑一个轻量 turn 完成"转正" ——
	// 产生真实 turn/start → 侧边栏可见、离开不消失、不会被 connectWorkspace 当
	// 新会话复用。确认 turn 只回一句"已创建, 等待派发", 不执行任何操作。
	// config.ownSession=true 时保留 v0.3.0 行为: 排队即新建专属会话。
	async function enqueueTask({ state, id, content, at, when, agent: agentIn, sessionId: explicitSessionId, panelTarget = null, repeat = null, deferToOffpeak = false, model = null, template = null, targetMode = null, draft = false, userInitiated = false, attachments = null, skipBinding = false, provenance = null }) {
		const explicit = explicitSessionId ?? null;
		// v0.8.4: 只给 sessionId 的调用方 (高峰期客户端拦截 RPC add) 内部反查 live agent ——
		// 否则拿不到 session ⇒ blank 判定(转正) 与队列横幅都会静默丢失
		const agent = agentIn ?? (explicit ? ctx.agents?.get?.(explicit) ?? null : null);
		const session = agent?.session;
		// v0.7.0: RPC add (客户端错峰拦截) 无 agent 但带明确 sessionId → 优先用显式会话绑定
		// v0.21.0: queue_add target=new_once/new_each 时 skipBinding=true —— 不绑当前会话、不转正、不改当前会话标题
		const sessionId = skipBinding ? null : (explicit ?? agent?.id ?? session?.id ?? null);
		// v0.16.0: 入队时捕获"继承模型" —— 绑会话取该会话 agent.model.current()；新建会话取宿主新会话默认；取不到留空。
		const inheritedModel = (() => {
			try {
				// v0.21.0 task-7: 新建会话目标（skipBinding=true，target=new_once/new_each）与 RPC add 同语义 —
				// 新会话缺省继承宿主默认模型，不继承创建者当前会话模型；target=session 仍继承当前会话。
				if (!skipBinding && agent?.model && typeof agent.model.current === "function") {
					const cur = agent.model.current();
					const norm = normalizeModelObject(cur);
					if (norm) return norm;
				}
			} catch { /* 读不到 ⇒ 留空（不猜） */ }
			if (!sessionId || skipBinding) return normalizeModelObject(hostDefaultSelection());
			return null;
		})();
		// v0.16.0: 指定时间重复 —— 只有 trigger=at 才有重复；seriesId/seriesBaseAt/occurrence/skipped 一次定好。
		const repeatSpec = at && repeat ? { intervalMs: repeat.intervalMs, count: repeat.count === undefined ? null : repeat.count } : null;
		const task = {
			id, content, createdAt: new Date().toISOString(), status: "pending",
			...(sessionId ? { sessionId } : {}),
			...(at ? { scheduledAt: at } : {}),
			// v0.6.0: when="restart" → 容器重启后派发 (trigger 字段, 不入 scheduledAt)
			...(when === "restart" ? { trigger: "restart" } : {}),
			// v0.16.7（任务 #400）：无下发条件（待办）—— trigger=none、不占序列号（id 为负数草稿号）、不自动派发
			...(draft === true ? { trigger: TRIGGER_NONE } : {}),
			// v0.16.0: 三态目标 / 重复 / 推迟 / 模型 / 模板（全部 additive，缺省键不写 ⇒ 旧行为字节不变）
			...(targetMode ? { targetMode } : {}),
			// v0.16.0 裁决（2026-12-05 仲裁）：推迟开关对**任意 trigger=at** 生效（单次与重复都算）；
			//   发生点推进/跳过仍只对重复任务生效。字段必须在 repeatSpec 之外落盘，否则单次 at 会被丢弃。
			...(at && deferToOffpeak === true ? { deferToOffpeak: true } : {}),
			...(repeatSpec ? {
				repeat: repeatSpec,
				occurrence: 1,
				skipped: 0,
				seriesId: randomUUID(),
				seriesTotal: repeatSpec.count,
				seriesBaseAt: at
			} : {}),
			...(model ? { model: { ...model } } : {}),
			...(template ? { template: { ...template } } : {}),
			...(inheritedModel ? { modelInherited: inheritedModel } : {}),
			// v0.21.0 错峰步数宽限: 任务来源（仅判定「本会话已布置错峰任务」用；用户/面板/RPC 不算）
			...(provenance && typeof provenance === "object" ? {
				...(typeof provenance.createdBySessionId === "string" && provenance.createdBySessionId ? { createdBySessionId: provenance.createdBySessionId } : {}),
				...(typeof provenance.createdByKind === "string" && provenance.createdByKind ? { createdByKind: provenance.createdByKind } : {})
			} : {}),
			// 2026-12-11（任务队列附件支持，additive）：附件引用元数据（无附件不写键 ⇒ 旧任务字节不变）
			...(Array.isArray(attachments) && attachments.length ? { attachments: attachments.map((a) => ({ type: a.type, attachment: { ...a.attachment } })) } : {})
		};
		const whenText = draft === true
			? "未设下发条件（待办）"
			: at
				? `于 ${beijingNowString(new Date(at))}${repeatSpec ? ` 起${repeatSummary(repeatSpec)}${deferToOffpeak === true ? "（推迟到低谷）" : ""}` : ""}`
				: when === "restart"
					? "容器重启后"
					: "等低谷时段自动执行";
		let engaged = false; // v0.8.4: 是否因本任务触发 blank 会话转正 (确认 turn)
		if (!skipBinding && cfg.ownSession && !panelTarget) {
			// 专属会话模式 (默认关闭): 排队时新建独立会话
			// 面板带 target 的入队不走本模式（面板自己决定新建/复用，见 normalizePanelTarget）
			const cwd = session?.header?.cwd;
			try {
				const created = await createTaskSession(cwd ?? process.cwd());
				task.sessionId = created.sessionId;
				task.ownSession = true;
				task.taskSession = true; // 真·专属会话: 取消时 dispose
			} catch (err) {
				ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${id} 专属会话创建失败, 回退绑定当前会话: ${String(err?.message ?? err)}`);
			}
		} else if (!skipBinding) {
			// 默认模式: blank 会话 → 极简确认 turn 转正 (防串台: GUI 会复用 blank 会话当"新会话")
			// v0.8.4 (2026-09-12): 0.1.2 起 `session.events` 已不存在, 旧写法
			// `Array.isArray(session?.events)` 恒 false ⇒ blank 恒 false ⇒ **转正从未触发**;
			// 改用 isBlankSession() (与宿主同口径: 日志无 turn/start 即 blank)。
			// 同一 blank 会话在"第一个确认 turn 真正开始前"连发多条消息时, 不要重复投确认 turn
			// (turn/start 出现前 session 仍是 blank; 已有 pending 的 confirmMessageId 即视为转正中)
			const engaging = state.tasks.some((t) => t.sessionId === sessionId && t.status === "pending" && t.confirmMessageId);
			const blank = !engaging && isBlankSession(session);
			if (blank && !agent) {
				ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${id} 命中 blank 会话 ${shortSession(sessionId)} 但该会话无 live agent, 无法转正 (会话仍会被 GUI 当"新会话"复用)`);
				void appendDiag({ event: "enqueue.blank-no-agent", taskId: id, sessionId: shortSession(sessionId) });
			}
			if (blank && agent) {
				try {
					const confirm = createUserMessage({
						content: [{ type: "text", text: `[任务队列] 任务 #${id} 已入队, 等待派发执行。请仅回复"任务 #${id} 已创建, 等待派发", 不要执行任何其他操作、不要读取任何文件。` }],
						source: { kind: "user" }
					});
					task.ownSession = true; // 标记: 会话因本任务转正(取消时可归档移出列表)
					task.confirmMessageId = confirm.id;
					// v0.19.x C1: followup 前登记确认消息 id（pre-step 最外层据此让该 turn 变空）
					rememberConfirmId(confirm.id, id);
					// 入队即抢回 pre-step 最外层（预设级 time-context 等 prepend 插件可能晚于本插件挂载；claim 时再抢一次）
					promoteEmptyTurnHandler();
					agent.followup(confirm);
					engaged = true;
					void appendDiag({ event: "enqueue.engaged", taskId: id, sessionId: shortSession(sessionId) });
				} catch (err) {
					ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${id} 转正确认消息投递失败: ${String(err?.message ?? err)}`);
					void appendDiag({ event: "enqueue.engage-failed", taskId: id, error: String(err?.message ?? err) });
				}
			}
		}
		// 自动标题 (v0.3.1): 入队即设, agent 第一次回复前标题必然已在; 不覆盖已有标题
		try {
			// v0.8.4: 0.1.2 起 session.events 不存在 → readSessionEvents(); 读不到(null)按"无标题"处理(旧行为)
			const hasTitle = hasSessionEvent(session, "session/title") === true;
			if (!skipBinding && session && !hasTitle) {
				session.append("session/title", {
					title: `任务 #${id} · ${oneLine(content).slice(0, 20)}`,
					messageSeqs: [],
					source: { kind: "user" }
				});
			}
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: 设置任务 #${id} 会话标题失败: ${String(err?.message ?? err)}`);
		}
		state.tasks.push(task);
		// 入队唯一提示: notice/banner 横幅 (非 surface 事件, 零 token)
		// v0.4.1: 内容完整显示不截断 (原 slice(0,40) 截断已去掉, 横幅可折叠长内容无妨)
		// v0.4.3: openPanel=true → 横幅出现即展开手风琴面板, 新任务可直接编辑 (未派发前)
		// v0.8.5: 横幅内容行只给短预览 (与 v0.4.1 之前一致), 避免把整段长消息糊在会话里;
		// 全文仍在队列面板 (横幅内可展开) 中查看/编辑 —— 面板读的是任务状态文件, 不受此处影响。
		// v0.19.x（#423 §4.2 入队明确反馈）：C1 空 turn 后确认回复消失，横幅是会话内唯一持久凭证 ⇒
		//   标题与首行必须一眼说清「已入队/已保存、不是发送失败、何时派发」；at/restart 给对应短语。
		const bannerTitle = draft === true
			? "待办已加入 · 未设下发条件"
			: at
				? `任务 #${id} 已入队 · 定时派发`
				: when === "restart"
					? `任务 #${id} 已入队 · 重启后派发`
					: `任务 #${id} 已入队 · 等低谷时段派发`;
		const bannerPreview = `内容: ${oneLine(content).slice(0, 40)}${oneLine(content).length > 40 ? "…" : ""}`;
		const bannerLines = draft === true
			? ["已加入待办（未设下发条件），不会自动派发；可在下方队列卡片指定条件或点派发", `执行: ${whenText}`, bannerPreview]
			: ["已保存，不是发送失败；到点自动派发（想现在执行：点任务行右侧 ▼ 展开后点「派发」按钮）", `执行: ${whenText}`, bannerPreview];
		appendQueueBanner(session, {
			openPanel: true,
			taskId: id,
			// 用户主动（RPC add：面板/对话拦截入队）⇒ 落当前回合尾并豁免折叠；agent 工具调用不加（过程卡可折叠）
			...(userInitiated ? { queueOrigin: "user" } : {}),
			title: bannerTitle,
			uniq: true,
			anchorSeq: anchorSeqFor(session),
			lines: bannerLines
		});
		return { id, when: whenText, engaged };
	}

	/** v0.5.0: 已派发且派发消息仍在目标会话收件箱排队 (未被 claim 执行) —— "排队发送中",
	 *  可取消窗口。派发 = followup 进收件箱 + 立即标 dispatched; 若目标会话正在对话
	 *  (回合未结束), 消息躺在 inbox.nextTurn 排队等当前回合结束才被取走执行。
	 *  A7 (2026-09-14 阶段6): 宿主 1.5 的 `Inbox` **公开接口收窄** (只剩
	 *  nextTurn/nextStep/clear/append/prepend/replace/remove/splice, `locate` 是实现细节)
	 *  ⇒ 改用与同文件 `isMessageInInbox()` 相同的自查写法 (1.2 的 locate 就是把
	 *  ["next-turn","next-step"] 两张表都 findIndex, 语义等价); 读不到按"不在 inbox"处理。 */
	function isQueuedSending(t) {
		if (t.status !== "dispatched" || !t.messageId) return false;
		try {
			const agent = ctx.agents.get(t.sessionId);
			if (!agent?.inbox) return false;
			if (agent.inbox.nextTurn?.some((m) => m.id === t.messageId)) return true;
			if (agent.inbox.nextStep?.some((m) => m.id === t.messageId)) return true;
			return false;
		} catch { return false; }
	}

	/**
	 * 取消任务 (命令/工具/RPC 共用):
	 *   - pending: 排队中 → 直接取消 (转正会话归档/专属会话 dispose, 原逻辑)
	 *   - dispatched + 消息仍在收件箱 (v0.5.0): 已派发但目标会话正忙, 消息在
	 *     inbox 排队未执行 —— 视为"排队中"可取消: 标记 cancelled + Inbox.remove
	 *     撤回消息 (与 GUI 会话消息队列编辑同一持久化原语, 纯删除, 会话不会执行)。
	 *   - dispatched + 消息已被 claim 进会话历史: 已开始执行, 不可取消 (删除=改写历史)。
	 */
	async function cancelTask(state, id) {
		const t = state.tasks.find((x) => x.id === id);
		if (!t) return { kind: "error", text: `未找到任务 #${id}` };
		if (t.status === "cancelled") return { kind: "error", text: `任务 #${id} 已取消` };
		// ★批一 b.5（两阶段取消）: **第一步先写持久化取消标记**（caller 的 mutateState 在本函数返回后统一落盘）。
		//   之后所有派发路径（派发前查标记 / followup 后复核 / 重启自补偿）都能看到它；
		//   取消语义不再依赖宿主 inbox 事务的原子性。取消**未生效**（已被 claim）时在第 2 步清掉标记。
		if (t.cancelRequested !== true) { t.cancelRequested = true; t.cancelRequestedAt = new Date().toISOString(); }
		if (t.status === "dispatched") {
			try {
				const agent = ctx.agents.get(t.sessionId);
				if (t.messageId && agent?.inbox && agent.inbox.remove(t.messageId)) {
					t.status = "cancelled";
					t.cancelledAt = new Date().toISOString();
					// G2 (RD-35): 人工取消「排队发送中」任务 ⇒ 发一次 queue.cancelled (by=user)
					notifyQueue("cancelled", t, { at: t.cancelledAt, by: "user" });
					const renamed = await renameQueueSessionForCancel(t);
					const suffix = renamed ? "；任务会话已改名为「已取消：任务 #" + id + "」" : "";
					return { kind: "success", text: `任务 #${id} 已取消 (派发消息仍在排队, 已撤回, 会话不会执行${suffix})` };
				}
			} catch (err) {
				ctx.logger?.warn?.(`dsh-taskqueue: 撤回任务 #${id} 派发消息失败: ${String(err?.message ?? err)}`);
			}
			// 第二阶段失败（消息已不在收件箱/已被 claim）⇒ 取消未生效，清掉标记并保持既有 dispatched 语义（#276）
			delete t.cancelRequested;
			delete t.cancelRequestedAt;
			return { kind: "error", text: `任务 #${id} 已派发并开始执行 (或绑定会话离线), 无法取消` };
		}
		if (t.status === "pending") {
			t.status = "cancelled";
			t.cancelledAt = new Date().toISOString();
			t.cancelledBy = "user";
			// G2 (RD-35): 人工取消「排队中」任务 ⇒ 发一次 queue.cancelled (by=user)
			notifyQueue("cancelled", t, { at: t.cancelledAt, by: "user" });
			// 2026-12-04 用户裁: 队列自有会话取消时不再归档/销毁, 改为纯代码改名「已取消：任务 #N」
			//   (不调模型、不改内容、不删会话; 用户自己的对话不动)
			const renamed = await renameQueueSessionForCancel(t);
			return { kind: "success", text: `任务 #${id} 已取消${renamed ? "（任务会话已改名为「已取消：任务 #" + id + "」）" : ""}` };
		}
		return { kind: "error", text: `任务 #${id} 状态异常, 无法取消` };
	}

	// ---------- 派发 ----------
	// 派发是"读状态->派发->写状态"的非原子流程, 并发(定时 tick + 手动 run-now)
	// 时可能基于旧状态互相覆盖, 导致任务被重复派发。用 promise 链把所有派发串行化。
	let dispatchChain = Promise.resolve();
	function serialized(fn) {
		const run = dispatchChain.then(fn, fn);
		dispatchChain = run.catch(() => {});
		return run;
	}
	/** 存储写入拒绝原因（degraded/只读 ⇒ 非空；供 mutateState/dispatchTask 等统一报错文案）。 */
	function storageWriteRefusal(what = "任务状态") {
		if (storage.mode === "sqlite") return "";
		return `${what}未落盘（存储降级/只读）: ${storage.error || storage.note || "SQLite 不可用"}`;
	}
	/** 串行化的"读状态->改->写盘", 所有会写状态的操作都走这里, 避免并发覆盖。
	 *  收紧口径（2026-12-17）：degraded/只读时**不得**先执行 fn 产生副作用再静默丢写 —
	 *  进入前即抛错；写后 writeState=false 也必须抛错（不得把失败当成功）。 */
	function mutateState(fn) {
		return serialized(async () => {
			const refusal = storageWriteRefusal("任务状态");
			if (refusal) throw new Error(refusal);
			const state = await readState();
			const result = await fn(state);
			const ok = await writeState(state);
			if (!ok) throw new Error(storageWriteRefusal("任务状态") || "任务状态写库失败（writeState 返回 false）");
			return result;
		});
	}

	// ================= E: 降级 / 熔断 / 终态 (2026-09-10) =================
	// 原则(写进代码与文档): 缺能力 → 静默停用该入口(fail-safe off); 禁止重试风暴;
	//   禁止把失败当成功; 禁止历史任务自动重放; 自动路径只处理 fresh pending。
	let autoDisabled = false;            // 本进程内自动派发是否停用 (重启自动重测能力, 不持久化)
	let autoDisabledReason = null;
	let tickFailStreak = 0;              // tick 全局连续异常计数 (某轮零异常即清零)
	const dispatchedMsgIds = new Map();  // messageId -> taskId (claim 事件快速过滤, 避免无关消息写盘)
	const claimedMsgIds = new Set();     // 已被 claim 成会话内 user/message 的 messageId (0.1.2 事件观察者维护)
	// v0.19.x（#423 第3项 C1）: 本插件确认消息 id → {taskId, at}（仅内存；followup 前登记）。
	//   用途：agent/pre-step 最外层识别「本批 claimed 仅本插件确认消息」⇒ 空 turn 转正（不调模型/不注入）。
	//   ⚠️ 不能依赖 state.tasks 的 confirmMessageId（并发/取消/改目标时可能已被清），也不得靠文本匹配
	//      （用户可能复述确认文案）；id 不匹配/读不到 ⇒ 回退旧确认 turn（fail-safe）。内存表按 TTL 清理。
	const confirmMessageIds = new Map();
	const CONFIRM_ID_TTL_MS = 30 * 60 * 1000;
	function rememberConfirmId(messageId, taskId) {
		if (!messageId) return;
		const now = Date.now();
		if (confirmMessageIds.size >= 64) {
			for (const [k, v] of confirmMessageIds) if (now - (v?.at ?? 0) > CONFIRM_ID_TTL_MS) confirmMessageIds.delete(k);
			// 兜底：仍未降到阈值以下则按插入序淘汰最旧（防极端情况下无限增长；确认消息只用于一次判定）
			while (confirmMessageIds.size >= 128) { const oldest = confirmMessageIds.keys().next().value; if (oldest === undefined) break; confirmMessageIds.delete(oldest); }
		}
		confirmMessageIds.set(messageId, { taskId, at: now });
	}
	// ★批5 `T27`（`#A335`；并自 seed `v0.8.6` 的 `dropCauseOf` 族）：`sessionId -> 最近观察到的容器启动标识`。
	//   判定：派发时记下的 `task.dispatchedBootId` ≠ 当前 boot ⇒ 消息跨了一次容器重启 ⇒ `dropCause="restart"`；
	//   否则＝同一次启动内被丢弃 ⇒ `dropCause="removed"`（人工删队／主动移除）。
	const sessionBootIds = new Map();
	const titledSessions = new Set();    // 本插件已设过标题的会话 (替代不可用的 session.events 判定)

	/** 能力门闩: boot 时静态探测宿主能力, 缺失即停用自动路径 (宁停勿发) */
	function probeCapabilities() {
		const missing = [];
		const A = ctx.agents;
		if (!A) missing.push("agents 服务");
		else {
			if (typeof A.get !== "function") missing.push("agents.get");
			if (typeof A.list !== "function") missing.push("agents.list");
			if (typeof A.resume !== "function") missing.push("agents.resume");
		}
		if (typeof ctx.on !== "function") missing.push("ctx.on(事件订阅)");
		if (typeof ctx.effect !== "function") missing.push("ctx.effect");
		return missing.length ? { ok: false, reason: `缺少能力: ${missing.join(", ")}` } : { ok: true };
	}

	/** 停用自动派发 (只记日志, 不重试; 人工 run-now --force 不受影响) */
	function disableAuto(reason) {
		if (autoDisabled) return;
		autoDisabled = true;
		autoDisabledReason = reason;
		ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 自动派发已整体停用 — ${reason} (历史任务不再自动处理; 需执行请人工 /queue run-now <id> --force)`);
	}

	const _caps = probeCapabilities();
	if (!_caps.ok) disableAuto(_caps.reason);

	/** 终态置位 (单向: 已到终态不再改; 顺手清掉 claim 索引) */
	function setTerminal(task, status, extra = {}) {
		if (TERMINAL_STATUS.has(task.status)) return false;
		task.status = status;
		task[status === "done" ? "doneAt" : status === "failed" ? "failedAt" : "cancelledAt"] = new Date().toISOString();
		Object.assign(task, extra);
		if (task.messageId) dispatchedMsgIds.delete(task.messageId);
		// G3 (RD-33/RD-35): **置终态的统一出口** —— 状态机把任务置 `failed` 即发一次 queue.failed。
		// 现有 3 条真实触发路径都在此汇合: ① 派发消息被 inbox 丢弃(onDiscarded)
		// ② 派发异常连续 3 次熔断 ③ 派发后连续 3 轮无 claim 且不在 inbox(未确认熔断)。
		// 挂统一出口而非逐点重复: 新增任何置 failed 的路径自动覆盖 (by=auto: 均由状态机自动判定)。
		if (status === "failed") notifyQueue("failed", task, { at: task.failedAt, by: "auto" });
		// ★批5 `T27`：终态改 `cancelled` 后**不静默丢通知能力** —— 同一出口按同一口径发 `queue.cancelled`
		//   （类型/路由皆已存在，无新类型；`by:"auto"` 与人工取消的 `by:"user"` 区分。人工取消路径**不经本出口** ⇒ 无双发）
		else if (status === "cancelled") notifyQueue("cancelled", task, { at: task.cancelledAt, by: "auto" });
		return true;
	}

	/** 熔断/失败/**取消**告警: 日志 warn + (会话在线时)队列横幅; 绝不重发。
	 *  ★批5 `T27`（`#A335`；并自 seed `v0.8.6`）：可传 `opts.title` 覆盖横幅标题 ——
	 *  **取消类告警不该写"已熔断"**（seed 原话）。`taskId`/`anchorSeq`/`uniq` 三个真源侧字段**一字不动**。 */
	function alertTask(task, text, opts = {}) {
		ctx.logger?.warn?.(`dsh-taskqueue: ${text}`);
		try {
			const agent = task.sessionId ? ctx.agents.get?.(task.sessionId) : null;
			if (agent?.session) {
				appendQueueBanner(agent.session, {
					state: "warn",
					taskId: task.id,
					title: opts.title ?? `任务 #${task.id} 已熔断`,
				anchorSeq: anchorSeqFor(agent.session),
					uniq: true,
					lines: [text, `内容: ${oneLine(task.content).slice(0, 120)}`]
				});
			}
		} catch { /* 告警失败不影响主流程 */ }
	}

	/** 是否已被 claim 成会话内 user/message (完成证据; 只看同一进程内的会话视图, 不 resume) */
	function isMessageClaimed(task, agent) {
		if (!task.messageId) return false;
		if (claimedMsgIds.has(task.messageId)) return true; // 0.1.2: 观察者维护的权威来源
		try {
			const evs = readSessionEvents(agent?.session) ?? []; // v0.8.4: 0.1.2 适配 (原 session.events 恒 undefined)
			for (let i = evs.length - 1; i >= 0; i--) {
				const e = evs[i];
				if (e.type === "user/message" && e.data?.id === task.messageId) return true;
			}
		} catch { /* 会话不可读 → 无证据(也不重发) */ }
		return false;
	}

	/** 消息是否仍挂在 inbox (在飞, 非失败) */
	function isMessageInInbox(task, agent) {
		if (!task.messageId) return false;
		try {
			if (agent?.inbox?.nextTurn?.some((m) => m.id === task.messageId)) return true;
			if (agent?.inbox?.nextStep?.some((m) => m.id === task.messageId)) return true;
		} catch { /* 保守: 读不到按不在 inbox 处理 */ }
		return false;
	}

	/** 人工 force 重新排队 (E6: 历史任务只允许人工 run-now; 这是唯一允许回到 pending 的路径) */
	function requeueForManualForce(task) {
		task.lastTerminal = { status: task.status, at: task[task.status + "At"] ?? null };
		task.status = "pending";
		// ★批一 b.5: 人工 force 是唯一允许重排的路径 ⇒ 显式清除取消标记（否则 b.5 自补偿会把它再置 cancelled）
		delete task.cancelRequested;
		delete task.cancelRequestedAt;
		task.requeuedAt = new Date().toISOString();
		task.requeuedBy = "manual-force";
		delete task.dispatchedAt;
		delete task.messageId;
		delete task.dispatchedBootId; // ★批5 `T27`: 重新排队 ⇒ 丢弃分类基线一并清掉（同 seed `v0.8.6`）
		task.roundId = null;
		task.dispatchCount = 0;
		task.unconfirmedCount = 0;
		task.failCount = 0;
		delete task.failReason;
	}

	/** claim = 消息被 agent 真正取走执行 → done (E3 完成依据; 只置终态, 从不重发) */
	async function onClaimed(payload) {
		try {
			const msgId = payload?.message?.id;
			if (!msgId || !dispatchedMsgIds.has(msgId)) return; // 快速过滤: 与队列无关的消息零写盘
			await mutateState((state) => {
				let hit = 0;
				for (const t of state.tasks) {
					if (t.status !== "dispatched" || t.messageId !== msgId) continue;
					if (isMechanized(t)) {
						// 段 3: 机械化任务 claim 只置 running (完成由判据+预授权/签收置位)
						const r = onClaim(t, { turn: payload?.turn ?? null });
						if (r.changed) { Object.assign(t, r.patch); hit++; }
						continue;
					}
					if (setTerminal(t, "done", { doneTurn: payload?.turn ?? null, failCount: 0, unconfirmedCount: 0 })) hit++;
				}
				if (hit) ctx.logger?.info?.(`dsh-taskqueue: claim 确认 ${hit} 个任务 → ${hit && state.tasks.some((x) => x.status === "running") ? "running/done" : "done"} (messageId=${String(msgId).slice(0, 8)}${payload?.turn != null ? `, turn=${payload.turn}` : ""})`);
				return hit;
			});
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: claim 处理失败(忽略, 不重发): ${String(err?.message ?? err)}`);
		}
	}

	/** discarded = 派发消息被 inbox 丢弃, 从未执行 → **`cancelled`（人工终态）**；绝不重发。
	 *  ★批5 `T27`（`#A335`；并自 seed `v0.8.6`，seed 原话：2026-09-14 用户实测「我在 GUI 队列里手动删除, 却被记成熔断」）：
	 *  消息被移出 inbox 有两种来源，**都必须记 `cancelled` 而非 `failed`**，且**标识要分开**（用户拍板）：
	 *   · `dropCause="restart"` ← `task.dispatchedBootId ≠ 当前 boot`（消息跨了一次容器重启，inbox 被冲掉）
	 *   · `dropCause="removed"` ← 同一次启动内被丢弃 ⇒ 人工删队／主动移除
	 *  宿主语义背书（`dsh-agent` 的 `types/inbox.js`）：discard 恒带 `outcome:"canceled"`（"work dropped unrun"）。 */
	async function onDiscarded(payload) {
		try {
			const msgId = payload?.message?.id;
			if (!msgId || !dispatchedMsgIds.has(msgId)) return;
			const bootNow = readBootId();
			const dropped = [];
			await mutateState((state) => {
				for (const t of state.tasks) {
					if (t.status !== "dispatched" || t.messageId !== msgId) continue;
					const cause = dropCauseOf(t, bootNow, sessionBootIds.get(t.sessionId));
					const extra = cause === "restart"
						? { dropCause: "restart", failReason: "容器重启清空 inbox, 派发消息未执行 (不重发)" }
						: { dropCause: "removed", failReason: "派发消息已被移出队列 (人工删除/主动移除), 未执行" };
					if (setTerminal(t, "cancelled", extra)) dropped.push({ task: t, cause });
					sessionBootIds.delete(t.sessionId);
				}
				return dropped.length;
			});
			for (const { task, cause } of dropped) {
				const text = cause === "restart"
					? `任务 #${task.id} 因容器重启清空 inbox 而未执行 → 已取消(重启丢弃, 不重发; 需执行请 /queue run-now ${task.id} --force)`
					: `任务 #${task.id} 的派发消息已被移出队列 → 已取消(人工删除, 未执行; 需执行请 /queue run-now ${task.id} --force)`;
				alertTask(task, text, { title: cause === "restart" ? `任务 #${task.id} 已取消(重启丢弃)` : `任务 #${task.id} 已取消(人工删除)` });
			}
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: discarded 处理失败(忽略, 不重发): ${String(err?.message ?? err)}`);
		}
	}

	// 订阅 claim/discarded (全局钩子: cordis dispatch 对 global 不做作用域过滤, 与 reconcile 同法)
	// 2026-09-10 (0.1.2 适配): agent.session.events 不再可用 → 用 session/event 观察者
	// 自行跟踪"派发消息已被 claim 成会话内 user/message"(只记我们关心的 messageId, 内存有界)
	ctx.on("session/event", (_session, event) => {
		try {
			const id = event?.data?.id;
			// ★批5 `T27`：记录"本会话被观察到的容器启动标识" —— `dropCauseOf` 的第二判据（容器重启后首次观测即刷新）
			const _sid = _session?.id ? String(_session.id) : null;
			if (_sid) { const _b = readBootId(); if (_b && sessionBootIds.get(_sid) !== _b) sessionBootIds.set(_sid, _b); }
			if (event?.type === "user/message" && id && dispatchedMsgIds.has(id)) claimedMsgIds.add(id);
			// v0.19.x C1: 确认消息若走旧确认 turn 落成 user/message（C1 未生效/回退），从内存表清理，避免残留
			if (event?.type === "user/message" && id && confirmMessageIds.has(id)) confirmMessageIds.delete(id);
			// v0.21.0 错峰步数宽限: 记录本回合起点（交接任务窗口）+ turn/end 退出分类（只记账，不同步 append）
			if (_sid && event?.type === "turn/start") {
				const _t = Number.isFinite(Number(event?.time)) ? Number(event.time) : Date.now();
				sessionTurnStartAt.set(_sid, _t);
				if (stepBudgetJournalLoaded && stepBudgetEntries.has(_sid)) void stepBudgetOnTurnStart(_sid, event);
				if (controlReady) void controlOnTurnStart(_sid, event);
			}
			if (_sid && event?.type === "turn/end") {
				if (stepBudgetJournalLoaded && stepBudgetEntries.has(_sid)) void stepBudgetOnTurnEnd(_sid, event);
				if (controlReady) void controlOnTurnEnd(_sid, event);
			}
			// ★段U17 B1：识别"本条 tool/call 是不是 queue_add"（字段名按实测：`event.data.name`；生产日志核验 seq=438828 dataKeys=[turn,step,callId,name,arguments]）
			if (event?.type === "tool/call" && QUEUE_ROW_TOOLS.has(String(event?.data?.name ?? "")) && typeof event.seq === "number") lastQueueToolCall = { sid: String(_session?.id ?? ""), seq: event.seq, turn: Number.isInteger(event?.data?.turn) ? event.data.turn : null };
		} catch { /* 忽略 */ }
	}, { global: true });
	ctx.on("agent/inbox/claimed", (payload) => { void onClaimed(payload); }, { global: true });
	ctx.on("agent/inbox/discarded", (payload) => { void onDiscarded(payload); }, { global: true });

	// boot 引导: 建 claim 索引 + 状态表版本标记 (只读+一次版本落盘; 不触发任何派发)
	void serialized(async () => {
		try {
			if (storage.mode !== "sqlite") {
				disableAuto("存储降级");
				reportDegraded?.("存储降级", storage.note || storage.error || "SQLite 不可用");
			}
			const st = await readState();
			for (const t of st.tasks ?? []) if (t.status === "dispatched" && t.messageId) dispatchedMsgIds.set(t.messageId, t.id);
			// v0.19.x C1: 重启后若确认消息仍在 inbox 待 claim，重建内存表（只登记 pending 且带 confirmMessageId 的任务）
			for (const t of st.tasks ?? []) if (t.confirmMessageId && t.status === "pending") rememberConfirmId(t.confirmMessageId, t.id);
			if (st.schemaVersion !== SCHEMA_VERSION) {
				if (storage.mode === "sqlite") {
					st.schemaVersion = SCHEMA_VERSION;
					const ok = await writeState(st);
					if (!ok) ctx.logger?.warn?.(`dsh-taskqueue: 状态表版本写回失败（期望 v${SCHEMA_VERSION}）；保持旧版本，下次启动重试`);
				} else {
					ctx.logger?.warn?.(`dsh-taskqueue: 存储降级/只读，状态表版本 v${st.schemaVersion ?? 2} 未写回（期望 v${SCHEMA_VERSION}）；启动继续，自动派发停用`);
				}
			}
			ctx.logger?.info?.(`dsh-taskqueue: 状态表 v${st.schemaVersion ?? 2} → v${SCHEMA_VERSION} 就绪; 待确认派发消息 ${dispatchedMsgIds.size} 个; 自动派发=${autoDisabled ? `停用(${autoDisabledReason})` : "启用"}`);
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: 启动引导失败(自动路径保守停用): ${String(err?.message ?? err)}`);
			disableAuto("启动引导异常");
		}
	});

	// v0.16.0: 旧 settings 文件（schemaVersion 1 / 无字段）自动迁移到 schemaVersion 2（幂等；失败只记 diag，不阻断派发）
	void migrateDispatchSettingsFile().then((r) => {
		if (r && r.migrated === true) {
			ctx.logger?.info?.(`dsh-taskqueue: 派发配置已迁移到 schemaVersion ${r.schemaVersion}（from ${r.from}）`);
			void appendDiag({ event: "dispatch.settings-migrated", from: r.from, to: r.schemaVersion });
		} else if (r && r.ok === false) {
			ctx.logger?.warn?.(`dsh-taskqueue: 派发配置迁移失败（不影响派发）: ${r.reason}`);
			void appendDiag({ event: "dispatch.settings-migrate-failed", reason: r.reason });
		}
	}, () => { /* 迁移异常不影响主流程 */ });

	// ================= F: 判据运行器 (v0.17.0 段 2) =================
	// 静态判据登记表路径由 DSH_TASKQUEUE_GATE_REGISTRY 指定; 未配置 ⇒ inert, 零行为变化 (R6 独立性)。
	// 启动校验登记表/判据/夹具哈希; 首次使用前跑 L1 正控 (基线必须红、正控必须绿); 任一不过 ⇒ 判据停用并告警 (不静默)。
	// 判据被改 (运行前后哈希不一致/与登记表不符) ⇒ 本次运行判红; 白名单外的 gateId 一律拒绝。
	const GATE_AUDIT_FILE = joinPath(LOG_DIR, "gates-audit.jsonl");
	let gateRuntime = { status: "inert", reason: "no-registry-configured", registryPath: null, verifiedAt: null, controlsAt: null };
	async function ensureGateRuntime() {
		const registryPath = process.env.DSH_TASKQUEUE_GATE_REGISTRY || gateRuntime.registryPath || null;
		if (!registryPath) {
			if (gateRuntime.status !== "inert") gateRuntime = { status: "inert", reason: "no-registry-configured", registryPath: null, verifiedAt: null, controlsAt: null };
			return gateRuntime;
		}
		if (gateRuntime.status === "ok" || gateRuntime.status === "failed") return gateRuntime;
		const v = verifyRegistry(registryPath, { checkFixtures: true });
		if (!v.ok) {
			gateRuntime = { status: "failed", reason: "registry-invalid", registryPath, errors: v.errors.slice(0, 8), verifiedAt: new Date().toISOString(), controlsAt: null };
			ctx.logger?.warn?.(`dsh-taskqueue: [gates] 判据登记表校验失败 ⇒ 判据停用: ${v.errors.slice(0, 3).join("; ")}`);
			void appendDiag({ event: "gates.registry-invalid", registryPath, errors: v.errors.slice(0, 6) });
			return gateRuntime;
		}
		const controls = await runControls(registryPath, { auditPath: GATE_AUDIT_FILE });
		if (!controls.ok) {
			const errs = (controls.reasons ?? []).concat((controls.gates ?? []).filter((g) => !g.ok).map((g) => `${g.gateId}:baseline=${g.baseline?.ok},positive=${g.positive?.ok}`));
			gateRuntime = { status: "failed", reason: "l1-controls-failed", registryPath, errors: errs.slice(0, 8), verifiedAt: new Date().toISOString(), controlsAt: new Date().toISOString() };
			ctx.logger?.warn?.(`dsh-taskqueue: [gates] L1 正控失败 ⇒ 判据停用: ${errs.slice(0, 3).join("; ")}`);
			void appendDiag({ event: "gates.controls-failed", registryPath, errors: errs.slice(0, 6) });
			return gateRuntime;
		}
		gateRuntime = { status: "ok", reason: null, registryPath, gates: v.gates.map((g) => ({ id: g.id, level: g.level, sha256: g.sha256Actual, fixturesOk: g.fixturesOk })), verifiedAt: new Date().toISOString(), controlsAt: new Date().toISOString() };
		ctx.logger?.info?.(`dsh-taskqueue: [gates] 判据运行器就绪 (${v.gates.length} 条白名单, 基线红/正控绿)`);
		void appendDiag({ event: "gates.ready", registryPath, gates: gateRuntime.gates.map((g) => g.id) });
		return gateRuntime;
	}
	const gateApi = {
		version: 1,
		status: () => ({ ...gateRuntime }),
		ensureReady: () => ensureGateRuntime(),
		run: async (gateId, opts = {}) => {
			const rt = await ensureGateRuntime();
			if (rt.status !== "ok") return { ok: false, reason: rt.status === "inert" ? "gates-inert" : rt.reason, errors: rt.errors ?? null };
			return runGate(rt.registryPath, { ...opts, gateId, auditPath: GATE_AUDIT_FILE });
		},
		controls: async () => {
			const rt = await ensureGateRuntime();
			if (rt.status !== "ok") return { ok: false, reason: rt.status === "inert" ? "gates-inert" : rt.reason };
			return runControls(rt.registryPath, { auditPath: GATE_AUDIT_FILE });
		},
		auditPath: GATE_AUDIT_FILE,
	};
	try {
		if (typeof ctx.provide === "function") ctx.provide("taskqueueGates", gateApi);
	} catch (err) {
		ctx.logger?.warn?.(`dsh-taskqueue: [gates] taskqueueGates 服务注册失败: ${String(err?.message ?? err)}`);
	}
	// 启动即校验 (不阻塞 boot; 失败只停用判据, 不影响既有派发路径)
	void ensureGateRuntime().catch((err) => { ctx.logger?.warn?.(`dsh-taskqueue: [gates] 启动校验异常: ${String(err?.message ?? err)}`); });

	// ================= G: 完成判定状态机 (v0.17.0 段 3) =================
	// claim 只置 running, accepted 由判据+预授权/签收置位; 判据只在会话静默期且工作区清单哈希变化时跑;
	// 跑前后清单哈希一致才采纳; 判据红按 retry.max 回喂, 用尽停住告警 (不自动判失败)。
	const MECH_SILENCE_MS = 5000;
	/** 工作区清单哈希: 按任务声明的 manifestPaths 逐项取 (目录清单/文件哈希); 变更即触发判据。 */
	function computeGateManifest(paths) {
		if (!Array.isArray(paths) || paths.length === 0) return null;
		const parts = [];
		for (const p of paths) {
			if (typeof p !== "string" || !p) { parts.push("?:"); continue; }
			try {
				const st = statSync(p);
				if (st.isDirectory()) parts.push(`${p}:${manifestSha(p) ?? "dir-empty"}`);
				else parts.push(`${p}:${sha256File(p)}`);
			} catch { parts.push(`${p}:missing`); }
		}
		return createHash("sha256").update(parts.join("|")).digest("hex");
	}

	// ================= H: 计划与依赖编排 (v0.17.0 段 4) =================
	// 计划导入记录 planHash/判据哈希/产物基线; 下游依赖上游 accepted 且产物哈希与钉住值一致才派发;
	// 写面互斥、同会话在飞 1 条、全局并发槽位上限; 上游被撤销时下游失效 (不就地改上游)。
	let plansCache = { version: 1, plans: {} };
	let plansReady = false;
	let plansChain = Promise.resolve();
	async function loadPlans() {
		if (plansReady) return plansCache;
		if (storage.mode === "sqlite") {
			const r = storage.mod.readKv(storage.store, "plans", null);
			if (!r.ok) ctx.logger?.warn?.(`dsh-taskqueue: [plans] 读取失败: ${r.error}`);
			else if (r.found && r.value && typeof r.value === "object" && r.value.plans) plansCache = r.value;
		} else {
			try {
				const raw = await readFile(PLANS_FILE, "utf8");
				const j = JSON.parse(raw);
				if (j && typeof j === "object" && j.plans) plansCache = j;
			} catch { plansCache = { version: 1, plans: {} }; }
		}
		plansReady = true;
		return plansCache;
	}
	function mutatePlans(fn) {
		const run = plansChain.then(async () => {
			const cur = await loadPlans();
			const next = await fn(cur);
			plansCache = next ?? cur;
			if (storage.mode === "sqlite") {
				const w = storage.mod.writeKv(storage.store, "plans", plansCache);
				if (!w.ok) ctx.logger?.warn?.(`dsh-taskqueue: [plans] 写库失败: ${w.error}`);
				return plansCache;
			}
			ctx.logger?.warn?.("[plans] 存储降级/只读，未落盘");
			return plansCache;
		});
		plansChain = run.then(() => {}, () => {});
		return run;
	}
	function planOf(planId) { return plansCache?.plans?.[planId] ?? null; }
	/** 上游各阶段当前产物清单哈希 (与计划钉住值对比用)。 */
	function upstreamHashesFor(task, state) {
		const out = {};
		const plan = task?.planId ? planOf(task.planId) : null;
		for (const d of Array.isArray(task?.dependsOn) ? task.dependsOn : []) {
			const st = plan?.stageState?.[String(d)] ?? (plan?.stages && !Array.isArray(plan.stages) ? plan.stages[String(d)] : null);
			const upTask = st?.taskId != null ? (state?.tasks ?? []).find((x) => x.id === st.taskId) : null;
			out[d] = upTask ? computeGateManifest(upTask.gate?.manifestPaths) : null;
		}
		return out;
	}
	function planDispatchCheck(state, t) {
		if (!t?.planId) return { ok: true, reason: "no-plan" };
		const plan = planOf(t.planId);
		if (!plan) return { ok: false, reason: "plan-missing" };
		return dispatchGate(t, { plan, planState: plan, tasks: state.tasks, currentUpstreamHashes: upstreamHashesFor(t, state) });
	}
	void loadPlans();

	// ================= I: away 开关与签收 (v0.17.0 段 5) =================
	// away 用显式开关 (不用活动推断): 开 => 零派发/零重试/零重复通知; 判据评估与人工签收不唤醒会话。
	// 签收: release=sign 的阶段判据通过后置 waiting_human 并发签到横幅; plan.sign 记签收/拒签, 拒签回喂原会话。
	let awayState = { on: false, since: null, by: null, note: null };
	let awayReady = false;
	let awayChain = Promise.resolve();
	async function loadAway() {
		if (awayReady) return awayState;
		if (storage.mode === "sqlite") {
			const r = storage.mod.readKv(storage.store, "away", null);
			if (!r.ok) ctx.logger?.warn?.(`dsh-taskqueue: [away] 读取失败: ${r.error}`);
			else if (r.found && r.value && typeof r.value === "object") awayState = { on: r.value.on === true, since: r.value.since ?? null, by: r.value.by ?? null, note: r.value.note ?? null };
		} else {
			try { const j = JSON.parse(await readFile(AWAY_FILE, "utf8")); if (j && typeof j === "object") awayState = { on: j.on === true, since: j.since ?? null, by: j.by ?? null, note: j.note ?? null }; } catch { /* default off */ }
		}
		awayReady = true;
		return awayState;
	}
	function mutateAway(fn) {
		const run = awayChain.then(async () => {
			const refusal = storageWriteRefusal("away 状态");
			if (refusal) throw new Error(refusal);
			await loadAway();
			awayState = fn(awayState) ?? awayState;
			const w = storage.mod.writeKv(storage.store, "away", awayState);
			if (!w.ok) throw new Error(`away 状态写库失败: ${w.error}`);
			return awayState;
		});
		awayChain = run.then(() => {}, () => {});
		return run;
	}
	void loadAway();

	async function dispatchTask(state, task, agent, opts = {}) {
		const force = opts.force === true;
		const refusal = storageWriteRefusal("任务状态");
		if (refusal) {
			ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 存储降级/只读，拒绝派发任务 #${task?.id ?? "?"}`);
			void appendDiag({ event: "dispatch.storage-degraded", taskId: task?.id ?? null });
			return false;
		}
		// v0.16.7（任务 #400）：待办（无下发条件）任务只允许人工「立即派发」⇒ 派发前赋正式序列号（不占号直到此刻）。
		if (isDraftTask(task)) {
			if (!force) return false; // 自动路径绝不派发待办
			assignTaskSerial(state, task);
			void appendDiag({ event: "dispatch.draft-assigned", taskId: task.id, via: "runnow" });
		}
		// E 硬门闩: 自动路径只允许 pending; 历史/终态任务必须人工 force 显式重排 (防任何未来 bug 造成重放)
		if (task.status !== "pending" && !force) {
			ctx.logger?.warn?.(`dsh-taskqueue: 拒绝隐式重发任务 #${task.id} (status=${task.status}); 历史任务只能人工 /queue run-now ${task.id} --force`);
			return false;
		}
		if (autoDisabled && !force) {
			ctx.logger?.warn?.(`dsh-taskqueue: 自动派发停用中(${autoDisabledReason}), 跳过任务 #${task.id}`);
			return false;
		}
		// ★批一 b.5: 派发前查**持久化取消标记**（任务可能来自旧内存快照 / 取消在窗口内写入）⇒ 不投递
		if (task.cancelRequested === true && !force) {
			ctx.logger?.info?.(`dsh-taskqueue: 任务 #${task.id} 已请求取消 (cancelRequested) ⇒ 不派发`);
			return false;
		}
		// 去重键 (E4): (sessionId + taskId + roundId) 幂等; 本轮已有 claim 证据 → 直接终态, 不重复发送
		const roundId = force ? randomUUID() : (task.roundId ?? randomUUID());
		task.roundId = roundId;
		task.dedupeKey = `${task.sessionId ?? "-"}|${task.id}|${roundId}`;
		if (task.messageId && isMessageClaimed(task, agent)) {
			setTerminal(task, "done", { failCount: 0 });
			ctx.logger?.info?.(`dsh-taskqueue: 任务 #${task.id} 本轮(${roundId.slice(0, 8)})已有 claim 证据 → 判 done, 不重复发送`);
			return true;
		}
		// ★批四（2026-11-24 用户要求）: 开头/结尾模板**每次派发前实时读取**（改配置下次派发生效）。
		//   读取失败/文件损坏 ⇒ 回落默认模板 + 可见 diag，绝不阻断派发（fail-safe）。
		//   v0.16.0: tick/runnow 一次读到的 settings 可经 opts.settings 传入（同一轮多任务共用一次读）。
		const dispatchSettingsRes = opts.settings && typeof opts.settings === "object"
			? { ok: true, settings: opts.settings, source: "cache", warnings: [] }
			: await readDispatchSettings();
		if (!dispatchSettingsRes.ok) {
			ctx.logger?.warn?.(`dsh-taskqueue: 派发文案配置不可用 (${dispatchSettingsRes.reason}) ⇒ 本次回落默认模板`);
			void appendDiag({ event: "dispatch.settings-invalid", reason: dispatchSettingsRes.reason, action: "fallback-default" });
		}
		// v0.16.0: 派发模型落地（任务覆盖/全局默认 ⇒ 已有会话派发前 select；失败按派发异常抛出，不静默换模型）
		await applyDispatchModel(agent, task, dispatchSettingsRes.settings);
		// v0.16.0: 头尾模板层级 —— 任务级 > 类型模板 > 全局默认（字段级回落）
		const tplResolved = resolveDispatchTemplates(task, dispatchSettingsRes.settings);
		// v0.16.7（任务 #400）：尾部重命名提示策略 —— 默认 off（不追加）；newSessionFirst 仅「本次派发新建会话」时追加。
		// o v0.19.x（#423 §4.4）：入队时建会话/确认转正/ownSession 的自动任务会话，首次派发同样追加（isAutoSessionFirstDispatch）。
		//   任务级/类型级/全局显式改写的 suffix 不受影响（用户口径：手动覆写照常派发）。
		const autoSessionFirst = isAutoSessionFirstDispatch(state, task);
		const suffixResolved = resolveDispatchSuffix(tplResolved, dispatchSettingsRes.settings, task, opts.freshSession === true, autoSessionFirst);
		if (suffixResolved.dropped === true) void appendDiag({ event: "dispatch.rename-hint-dropped", taskId: task.id, source: suffixResolved.source });
		const dispatchText = renderDispatchMessage(task, { prefix: tplResolved.prefix, suffix: suffixResolved.suffix });
		// 2026-12-11（任务队列附件支持）：附件引用转 image/file 内容块随派发消息投递（模型可见图、文件给只读路径）
		const attachmentBlocksRes = taskAttachmentsToBlocks(task);
		if (attachmentBlocksRes.dropped > 0) void appendDiag({ event: "dispatch.attachments-dropped", taskId: task.id, dropped: attachmentBlocksRes.dropped });
		const message = createUserMessage({
			// 批四：正文 = 可配置开头模板（默认 `[任务队列] 【自动调度任务 #{id}】 {content}`）+ 可配置结尾模板
			//   （默认 = 批前 DISPATCH_TRAILING_HINT：要求 agent 首次回答用 session_rename 改标题；空结尾=不追加）。
			content: [{ type: "text", text: dispatchText }, ...attachmentBlocksRes.blocks],
			// source.kind="user" 让 GUI 把它渲染成普通用户气泡(与 /goal 插件一致),
			// 派发后在对话中形成可见的记录, 而不是折叠的"上下文注入"灰条。
			source: { kind: "user" }
		});
		// ★批一 b.5 派发前**二次核对持久化状态**（fail-safe）：状态不可读 / 任务消失 / 已请求取消 / 已终态 ⇒ 不派发。
		//   人工 force 重排路径跳过本核对（其状态由 mutateState 内的重新入队保证，且必须在同一事务内完成）。
		if (!force) {
			let freshBefore = null;
			try { freshBefore = await readState(); } catch { freshBefore = null; }
			if (freshBefore === null) {
				ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 派发前状态不可读 ⇒ 不派发 (保持 pending, 等下一轮)`);
				return false;
			}
			const curBefore = Array.isArray(freshBefore.tasks) ? freshBefore.tasks.find((x) => x.id === task.id) : null;
			if (!curBefore || curBefore.cancelRequested === true || TERMINAL_STATUS.has(curBefore.status)) {
				ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 派发前复核不通过 (消失/已请求取消/已终态) ⇒ 不派发`);
				if (curBefore?.cancelRequested === true) task.cancelRequested = true;
				return false;
			}
		}
		task.messageId = message.id; // 记录消息 id (claim 匹配/去重键的核心)
		task.dispatchedBootId = readBootId(); // ★批5 `T27`: 派发时的容器启动标识 (丢弃来源分类基线)
		task.dispatchCount = (task.dispatchCount || 0) + 1;
		task.dispatchedBy = force ? "manual-force" : "auto";
		task.status = "dispatched";
		task.dispatchedAt = new Date().toISOString();
		// ⚠️ 不要在此重置 failCount: 它是"连续失败"熔断计数, 只有 claim/done 才清零;
		//    否则投递失败会被每轮重置, 熔断永远不触发 (2026-09-10 harness 实测踩到)。
		task.unconfirmedCount = 0;
		// ⚠️ 顺序关键 (2026-09-10 E2E 实测教训): 必须在 followup 之前完成
		//   ① 置 dispatched ② 登记 claim 索引 ③ 落盘 —— claim 事件可能紧随 followup
		//   触发; 若登记/落盘在后, 处理函数会因"索引未命中"或"状态文件里还是 pending"
		//   而漏掉本次 claim, 任务将永远停在 dispatched (无终态)。
		dispatchedMsgIds.set(task.messageId, task.id);
		const persisted = await writeState(state);
		if (!persisted) {
			// 落盘失败 ⇒ 不得继续投递（否则消息发了但状态未写，重启会重复派发/无法收敛）
			dispatchedMsgIds.delete(task.messageId);
			delete task.messageId;
			delete task.dispatchedBootId;
			delete task.dispatchedAt;
			task.status = "pending";
			throw new Error(storageWriteRefusal("任务状态") || "派发状态写库失败（writeState 返回 false）");
		}
		// ④ 最后才真正投递 (此处可能同步/紧随触发 claim 事件 → 上面三步保证能被匹配到)
		try {
			agent.followup(message);
		} catch (err) {
			// 投递失败 = 消息未送达: 回滚为 pending(清掉 messageId/索引, 避免留下"假 dispatched"),
			// 再由 tick 的熔断计数决定是否重试/停发 (最多 TASK_FAIL_BREAKER 次, 不是重试风暴)。
			dispatchedMsgIds.delete(task.messageId);
			delete task.messageId;
			delete task.dispatchedBootId; // ★批5 `T27`: 派发失败回滚 ⇒ 丢弃分类基线清掉
			delete task.dispatchedAt;
			task.status = "pending";
			await writeState(state);
			throw err;
		}
		// 自动标题 (v0.3.0): 若目标会话尚无标题, 按任务内容设置确定性标题 —
		// 让派发窗口在侧边栏立即可辨识 (source.kind="user" 固定标题, 不触发 LLM 生成)。
		try {
			const session = agent.session;
			// v0.8.4: 优先读会话日志 (0.1.2 用 snapshotEvents); 日志不可读时退回内存集合 (2026-09-10 的兜底)
			const titleInLog = hasSessionEvent(session, "session/title");
			const hasTitle = titleInLog === null ? titledSessions.has(String(session?.id ?? "")) : titleInLog;
			if (session && !hasTitle) {
				const title = `任务 #${task.id} · ${oneLine(task.content).slice(0, 20)}`;
				session.append("session/title", {
					title,
					messageSeqs: [],
					source: { kind: "user" }
				});
				titledSessions.add(String(session.id ?? ""));
			}
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: 设置任务 #${task.id} 会话标题失败: ${String(err?.message ?? err)}`);
		}
		// followup 期间 claim 处理函数可能已把本任务置终态并落盘 → 合并回来再写,
		// 否则会用陈旧的内存状态覆盖掉刚写入的 done (stale write)。
		try {
			const fresh = await readState();
			const ft = fresh?.tasks?.find((x) => x.id === task.id);
			// ★批一 b.5 第三阶段: followup 后复核 —— 派发窗口内被取消 ⇒ 用现有 inbox.remove 撤回消息并自补偿置 cancelled
			if (ft && (ft.cancelRequested === true || ft.status === "cancelled") && !TERMINAL_STATUS.has(task.status)) {
				let withdrew = false;
				try { withdrew = agent?.inbox?.remove?.(task.messageId) === true; } catch { withdrew = false; }
				setTerminal(task, "cancelled", { cancelRequested: true, cancelledBy: ft.cancelledBy ?? "user", dropCause: "removed", failReason: withdrew ? "派发窗口内被取消: 派发消息已撤回" : "派发窗口内被取消: 消息可能已被消费, 已置 cancelled 并如实记录" });
				ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 在派发窗口内被取消 ⇒ ${withdrew ? "已撤回派发消息" : "撤回失败(可能已消费)"}, 置 cancelled`);
				void appendDiag({ event: "task.cancel-complete", taskId: task.id, stage: "post-followup", withdrew, messageId: task.messageId ?? null });
			} else if (ft && TERMINAL_STATUS.has(ft.status) && !TERMINAL_STATUS.has(task.status)) {
				task.status = ft.status;
				task.doneAt = ft.doneAt ?? task.doneAt;
				task.doneTurn = ft.doneTurn ?? task.doneTurn;
				task.failReason = ft.failReason ?? task.failReason;
			}
		} catch { /* 读回失败则按内存状态落盘 */ }
		// v0.16.0: 指定时间重复 —— 派发成功后若还有发生点, 创建下一条 pending 任务（同一次落盘）。
		//   · new_once/ session: 复制 sessionId（整条序列复用）；new_each: 清空（下次派发重新建）。
		//   · 中间漏掉的发生点计入 skipped；次数按发生点计，用尽后序列结束。
		//   · 人工 force 重排历史任务不推进序列（opts.seriesAdvance=false），避免复活已结束的序列。
		if (opts.seriesAdvance !== false && (task.status === "dispatched" || task.status === "done")) advanceRepeatSeries(state, task);
		const ok = await writeState(state);
		if (!ok) ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 已派发但状态落盘失败, 重启后可能重复派发`);
		ctx.logger?.info?.(`dsh-taskqueue: 已派发任务 #${task.id} 到 agent ${agent.id} (round=${roundId.slice(0, 8)}, by=${task.dispatchedBy})`);
		// G2 (RD-35): 任务**真正派发成功**(含自动派发与人工 run-now) ⇒ 发一次 queue.dispatched。
		// status 取当前真实状态: 若 followup 期间已收到 claim(上面的合并), 此处 task.status 已是 done,
		// 通知如实带 done 而**不谎报 dispatched**; by 取既有语义值 (auto / manual-force / ...)。
		notifyQueue("dispatched", task, { at: task.dispatchedAt, by: task.dispatchedBy });
		return true;
	}

	/**
	 * 校验派发消息是否仍存活:
	 *   - 在 agent 的 inbox 里排队等待消费 -> 存活
	 *   - 已被 claim 成会话里的 user/message (id 匹配) -> 已消费
	 *   - 都没有 -> 消息丢失(典型: 派发后未消费就遇到容器重启, dispose 会清空 inbox)
	 */
	function isMessageAlive(task, agent) {
		if (!task.messageId) return true; // 旧任务无 messageId, 不参与校验
		try {
			if (agent.inbox?.nextTurn?.some((m) => m.id === task.messageId)) return true;
			if (agent.inbox?.nextStep?.some((m) => m.id === task.messageId)) return true;
			const evs = readSessionEvents(agent?.session) ?? []; // v0.8.4: 0.1.2 适配
			for (let i = evs.length - 1; i >= 0; i--) {
				const e = evs[i];
				if (e.type === "user/message" && e.data?.id === task.messageId) return true;
			}
		} catch { /* 会话不可读时保守跳过 */ }
		return false;
	}

	// 目标会话解析优先级:
	//   1) 任务创建时的会话 (task.sessionId), 不在线则尝试 resume 恢复(无人值守也能派发)
	//   2) /queue target 设置的兜底目标会话 (state.targetSessionId)
	//   ★批4 T30 (2026-09-26 用户裁定「宁可不发，不可错发」): **撤除**原第 3 级「任意在线 agent」——
	//     绑定靶与兜底靶都不可达 ⇒ **不发**(返回 null, 任务保持 pending) ＋ **如实上报**。
	//     依据: 批4 段1 定因 —— 第 38 次重启后绑定靶离线, 旧第 3 级把自测消息投进了**无关会话**
	//     (taskqueue.json #238 记 sessionId=兜底会话, 消息实际落执行线会话; 见
	//      `log/obs3s7/2026-09-26-批4-段1-只读定位.md` §2)。
	const noTargetDiagAt = new Map(); // taskId -> 上次如实上报时刻 (节流, 防每 tick 刷屏)
	const NO_TARGET_DIAG_TTL_MS = 10 * 60 * 1000;
	function reportNoTarget(state, task, boundId) {
		const online = (() => { try { return (ctx.agents?.list?.() ?? []).length; } catch { return -1; } })();
		ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task?.id} 目标会话不可达 (绑定靶 ${shortSession(boundId)}, 兜底靶 ${shortSession(state?.targetSessionId)}); 按"宁可不发"保持 pending, 不落其它会话`);
		const key = task?.id ?? -1;
		const now = Date.now();
		if (now - (noTargetDiagAt.get(key) ?? 0) < NO_TARGET_DIAG_TTL_MS) return;
		noTargetDiagAt.set(key, now);
		// 如实上报走 diag (落 log/taskqueue/offpeak-debug.log ＋ mode.get 回读最近 8 条 ⇒ 远程可取证;
		// ctx.logger 在 dsh web 下不转出 ⇒ 只写 logger 等于静默)。
		void appendDiag({ event: "dispatch.no-target", taskId: task?.id ?? null, bound: shortSession(boundId), fallback: shortSession(state?.targetSessionId), online, action: "skip-keep-pending" });
	}

	/* ================= 批一 b.1 派发门（2026-11-24 用户裁）: blocked 才等低谷 ================= */
	// 规则: blocked = peakEff ∧ ((G1 ∧ ¬S1) ∨ (G2 ∧ ¬S1 ∧ ¬S2))，按**实际投递目标会话**判定；
	//   blocked ⇒ 保持 pending 等低谷（绑定会话 blocked 时**不主动 resume**，避免高峰把人叫醒）；
	//   blocked=false ⇒ 立即派发；--at 指定时间任务按点派发（不受本规则影响）；restart 类同规则。
	//   失败安全: 读模式/窗口失败、目标不可解析、状态不确定 ⇒ 一律不派发 + 可见诊断（绝不猜测派发）。
	const dispatchWaitDiagAt = new Map(); // `${taskId}:${kind}` -> 上次诊断时刻 (节流，防每 tick 刷屏)
	const DISPATCH_WAIT_DIAG_TTL_MS = 10 * 60 * 1000;
	const gateDiagAt = new Map(); // reason -> 上次诊断时刻
	const GATE_DIAG_TTL_MS = 5 * 60 * 1000;
	function reportDispatchWaitBlocked(task, sessionId, gate) {
		const d = dispatchBlockedDetail({ mode: gate.mode, peakEff: gate.peakEff, sessionId });
		ctx.logger?.info?.(`dsh-taskqueue: 任务 #${task?.id} 等待低谷 — 目标会话 ${shortSession(sessionId)} 当前被错峰/自动暂停挡住 (peak=${d.peakEff} g1=${d.g1} g2=${d.g2} s1=${d.s1} s2=${d.s2})`);
		const key = `${task?.id ?? -1}:bound`;
		const now = Date.now();
		if (now - (dispatchWaitDiagAt.get(key) ?? 0) < DISPATCH_WAIT_DIAG_TTL_MS) return;
		dispatchWaitDiagAt.set(key, now);
		void appendDiag({ event: "dispatch.wait-blocked", taskId: task?.id ?? null, sessionId: shortSession(sessionId), where: "bound", peak: d.peakEff, g1: d.g1, g2: d.g2, s1: d.s1, s2: d.s2, action: "skip-keep-pending" });
	}
	function reportDispatchBlockedTarget(task, sessionId, gate) {
		const d = dispatchBlockedDetail({ mode: gate.mode, peakEff: gate.peakEff, sessionId });
		ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task?.id} 实际落点 ${shortSession(sessionId)} 被 blocked ⇒ 保持 pending 不投递 (宁可不发, 不可错发)`);
		const key = `${task?.id ?? -1}:target`;
		const now = Date.now();
		if (now - (dispatchWaitDiagAt.get(key) ?? 0) < DISPATCH_WAIT_DIAG_TTL_MS) return;
		dispatchWaitDiagAt.set(key, now);
		void appendDiag({ event: "dispatch.blocked-target", taskId: task?.id ?? null, sessionId: shortSession(sessionId), where: "resolved", peak: d.peakEff, g1: d.g1, g2: d.g2, s1: d.s1, s2: d.s2, action: "skip-keep-pending" });
	}
	function reportGateUnavailable(reason) {
		const now = Date.now();
		const key = String(reason ?? "unknown");
		if (now - (gateDiagAt.get(key) ?? 0) < GATE_DIAG_TTL_MS) return;
		gateDiagAt.set(key, now);
		ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 派发门状态不确定 (${key}) ⇒ 本轮自动派发全部跳过, 任务保持 pending`);
		void appendDiag({ event: "dispatch.gate-unavailable", reason: key, action: "skip-all-keep-pending" });
	}
	/** 纯代码恢复某会话的 live agent (带默认模型与部署 preset); 失败返回 null, 不落其它会话。 */
	async function resumeSessionAgent(sessionId, model = null) {
		if (!sessionId) return null;
		try {
			// resume 必须带 agentOptions(provider/model) 和 setup(挂载默认 preset):
			// 否则恢复出来的 agent 没有 preset(standard-fetch) 组合, 工具集只剩插件工具、
			// 系统提示词 {{model}} 无值, 无法正常执行。与宿主冷恢复路径
			// (createApiRemoteAgentResolver + composeAgent) 保持一致。
			// v0.16.0: 任务有派发模型覆盖时, provider/model/reasoningEffort 一并带进 agentOptions。
			const defaultModel = hostDefaultSelection() ?? {};
			const chosen = model && model.provider && model.model ? model : defaultModel;
			const handle = await ctx.agents.resume?.({
				resumeSessionId: sessionId,
				agentOptions: {
					...(chosen.provider ? { provider: chosen.provider } : {}),
					...(chosen.model ? { model: chosen.model } : {}),
					...(chosen.reasoningEffort ? { reasoningEffort: chosen.reasoningEffort } : {})
				},
				setup: async (agentCtx) => {
					// 挂载部署默认 preset (当前 standard-fetch), 恢复的 agent 才能
					// 解析到该 preset 的工具集/提示词段; 无 preset 名单时跳过(与宿主一致)。
					const presets = ctx.get?.("agentPresets");
					if (presets) await presets.mount(agentCtx);
				}
			});
			const restored = handle?.agent ?? ctx.agents.get(sessionId);
			if (restored) {
				ctx.logger?.info?.(`dsh-taskqueue: 已恢复会话 ${shortSession(sessionId)} 的 agent`);
				return restored;
			}
		} catch (e) {
			ctx.logger?.warn?.(`dsh-taskqueue: 恢复会话 ${shortSession(sessionId)} 失败: ${e?.message ?? e}`);
		}
		return null;
	}

	async function findTargetAgent(state, task, settings = null) {
		const agents = ctx.agents;
		const boundId = task?.sessionId ?? state.targetSessionId;
		if (boundId) {
			const a = agents.get(boundId);
			if (a) return a;
			// v0.16.0: resume 时把派发模型带进 agentOptions（取不到 settings ⇒ 沿用宿主默认，行为不变）
			const eff = settings ? dispatchModelOf(task, settings) : null;
			const restored = await resumeSessionAgent(boundId, eff && eff.source !== "none" ? eff : null);
			if (restored) return restored;
		}
		if (state.targetSessionId && state.targetSessionId !== boundId) {
			const a = agents.get(state.targetSessionId);
			if (a) return a;
		}
		// ★批4 T30: **到此为止 ⇒ 不发**（撤除旧「兜底: 第一个在线 agent」，否则会落到无关会话）。
		reportNoTarget(state, task, boundId);
		return null;
	}

	// ---------- 定时检查 ----------
	async function tick() {
		if (fiberRuntime.isAborted()) return;
		await serialized(async () => {
			if (fiberRuntime.isAborted()) return;
			const state = await readState();
			// ★批一 b.1 失败安全: 读模式/窗口严格化 —— 任一步失败 ⇒ 本轮自动派发**一条都不发**
			//   （任务保持 pending + 可见诊断 dispatch.gate-unavailable），降级绝不变成误发。
			let gate = { ok: true, mode: null, peakEff: null, reason: null };
			try {
				const mr = await readModeStrict();
				if (!mr.ok) gate = { ok: false, mode: null, peakEff: null, reason: `read-mode:${mr.reason}` };
				else {
					const wsNow = await resolveWindows();
					if (!wsNow || !Array.isArray(wsNow.windows) || wsNow.windows.length === 0) {
						gate = { ok: false, mode: mr.mode, peakEff: null, reason: "windows-unavailable" };
					} else {
						gate = { ok: true, mode: mr.mode, peakEff: effectivePeak(mr.mode, wsNow), reason: null };
					}
				}
			} catch (err) {
				gate = { ok: false, mode: null, peakEff: null, reason: `gate:${String(err?.message ?? err).slice(0, 120)}` };
			}
			const now = Date.now();
			// v0.6.0: 容器重启检测 —— PID1 starttime 变化 = 发生一次重启。
			// trigger=restart 的任务只在"检测到重启的这一次 tick"派发 (尝试一次;
			// 派发失败保持 pending, 下次重启再试 —— 满足"已重启未发送又重启,
			// 再次重启后发送"); 尝试后消费事件 (更新 lastBootId 落盘)。
			const bootId = readBootId();
			const restartDetected = bootId !== null && state.lastBootId !== bootId;
			if (bootId === null) ctx.logger?.warn?.("dsh-taskqueue: 无法读取容器启动标识 (/proc/1/stat), 跳过重启触发检测");
			// 1) 派发到期任务 (**仅 pending**); v0.4.3: 编辑锁中的任务 (及同会话后续任务) 跳过
			cleanupStaleLocks(state);
			let changed = false;
			const pendingAlerts = [];
			let tickHadError = false;
			// E 可观测性: 自动路径的熔断/恢复状态落盘 (dsh web 不转出插件 logger, 日志不可取证)
			if (autoDisabled && state.failSafe?.disabled !== true) {
				state.failSafe = { disabled: true, reason: autoDisabledReason, at: new Date().toISOString() };
				changed = true;
			} else if (!autoDisabled && state.failSafe?.disabled === true) {
				state.failSafe = { disabled: false, at: new Date().toISOString(), note: "能力探测通过, 自动路径恢复" };
				changed = true;
			}
			if (autoDisabled) {
				ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 自动派发停用中 (${autoDisabledReason}); 本轮只观测不派发, 待人工 run-now`);
			}
			// v0.8.5: 「重启后发送」类任务也遵循错峰出行 —— 重启发生即把这类任务标记为
			// **已就绪(armed, 持久化)**, 但只有**当前是低谷**才真正派发 (用户在高峰期重启时,
			// 任务不再立刻按高峰价执行, 而是等低谷窗口)。armed 在"真正尝试派发"时消费掉,
			// 保持原有语义: 每次重启只尝试一次, 失败/异常保持 pending 等下次重启。
			if (restartDetected) {
				for (const t of state.tasks) {
					if (t.status === "pending" && t.trigger === "restart" && t.armed !== true) {
						t.armed = true;
						t.armedAt = new Date().toISOString();
						changed = true;
					}
				}
			}
			// ★批一 b.5 自补偿（两阶段取消的第二阶段）：重启/遗留的「已请求取消但未落终态」任务
			//   ⇒ 本轮统一置 cancelled，**绝不重派**（不依赖宿主、fail-safe）。
			const cancelRecovered = [];
			for (const t of state.tasks) {
				if (t.cancelRequested === true && !TERMINAL_STATUS.has(t.status)) {
					if (setTerminal(t, "cancelled", { cancelRequested: true, dropCause: t.dropCause ?? "removed", failReason: "取消标记兜底: 派发前生命周期未完成, 重启后补偿置 cancelled" })) {
						changed = true;
						cancelRecovered.push(t.id);
					}
				}
			}
			if (cancelRecovered.length) {
				ctx.logger?.warn?.(`dsh-taskqueue: 批一 b.5 自补偿 — 已请求取消的遗留任务置 cancelled: [${cancelRecovered.join(", ")}]`);
				void appendDiag({ event: "dispatch.cancel-recovered", taskIds: cancelRecovered, action: "terminal-cancelled-no-redispatch" });
			}
			// v0.16.0: 本轮派发用的配置读一次 (模板层级 + 全局模型 + 重复任务的"等低谷"判定口径)
			let dispatchSettings = (await readDispatchSettings()).settings;
			// v0.16.0 指定时间重复: **高峰等待期间的发生点推进**（在 due 之前做，保证本轮看到的是推进后的发生点）。
			//   语义（计划 c.2 ③）：开关开 + 当前高峰 + 已越过下一次发生点 ⇒ 当前发生点推进到最近一次，
			//   中间发生点计入 skipped 并视为已触发；次数用尽后最后保留的一次仍等到低谷派发。
			//   ⚠️ 只在 trigger=at 且带 repeat 的任务上生效，不影响等低谷与重启后任务。
			if (gate.ok && gate.peakEff === true) {
				for (const t of state.tasks) {
					if (t.status !== "pending" || t.cancelRequested === true) continue;
					if (!t.repeat || t.trigger === "restart" || typeof t.scheduledAt !== "string") continue;
					if (t.deferToOffpeak !== true) continue;
					if (isTaskLocked(state, t)) continue;
					if (!(now >= Date.parse(t.scheduledAt))) continue;
					const adv = repeatHoldAdvance(t, now);
					if (!adv) continue;
					const before = t.occurrence;
					t.occurrence = adv.occurrence;
					t.skipped = (Number.isInteger(t.skipped) ? t.skipped : 0) + adv.skippedDelta;
					t.scheduledAt = adv.scheduledAt;
					changed = true;
					void appendDiag({ event: "dispatch.repeat-hold-advance", taskId: t.id, from: before, to: t.occurrence, skippedDelta: adv.skippedDelta, scheduledAt: t.scheduledAt, seriesId: t.seriesId ?? null });
				}
			}
			// 时间到达条件（blocked 判定在下面逐任务做，不在这里）；--at 只看时间（b.1: 指定时间任务不受等待规则影响）
			// v0.16.0: 指定时间 + 重复 + deferToOffpeak ⇒ 高峰时**不派发**，保留发生点等低谷（不阻塞其它任务）。
			// 段 4: 依赖门 pre-pass —— 上游产物哈希与钉住值不符 => 下游标 stale 停链告警 (不派发)
			for (const t of state.tasks) {
				if (t.status !== "pending" || !t.planId || isDraftTask(t) || t.planInvalidated === true) continue;
				const chk = planDispatchCheck(state, t);
				if (!chk.ok && chk.reason === "upstream-hash-mismatch") {
					t.planInvalidated = true;
					t.staleReason = "upstream-hash-mismatch";
					t.staleAt = new Date().toISOString();
					t.health = MECH_HEALTH.STALLED;
					changed = true;
					appendDiag({ event: "plan.stale-chain", taskId: t.id, planId: t.planId, dep: chk.details?.dep ?? null });
					alertTask(t, `任务 #${t.id} 上游产物哈希与计划钉住值不符 ⇒ 已停链(不派发)，等待人工处理`, { title: `任务 #${t.id} 依赖失效` });
				}
			}
			if (awayState.on) { ctx.logger?.info?.("dsh-taskqueue: [away] 开关打开 ⇒ 本轮零派发/零重试/零通知"); }
			const due = (autoDisabled || !gate.ok || awayState.on) ? [] : state.tasks.filter((t) => t.status === "pending"
				&& t.cancelRequested !== true
				&& t.trigger !== TRIGGER_NONE
				&& !isTaskLocked(state, t)
				&& (t.planId ? planDispatchCheck(state, t).ok : true)
				&& (t.trigger === "restart"
					? (t.armed === true)
					: (t.scheduledAt ? (now >= Date.parse(t.scheduledAt)
						&& !(t.deferToOffpeak === true && gate.peakEff === true)) : true)));
			if (autoDisabled) reportGateUnavailable(`auto-disabled:${autoDisabledReason ?? "unknown"}`);
			else if (!gate.ok) reportGateUnavailable(gate.reason);
			let blockedBound = 0, blockedTarget = 0;
			for (const task of due) {
				if (fiberRuntime.isAborted()) break;
				try {
					if (!gate.ok) break; // 失败安全: 状态不确定 ⇒ 一条都不发（上面已留诊断）
					const atTask = typeof task.scheduledAt === "string" && task.scheduledAt;
					// ① 先按**绑定会话**判 blocked：blocked ⇒ 跳过，且**不主动 resume**（用户裁：别在高峰把人叫醒）
					const boundId = task.sessionId ?? state.targetSessionId ?? null;
					if (!atTask && boundId && isDispatchBlocked({ mode: gate.mode, peakEff: gate.peakEff, sessionId: boundId })) {
						blockedBound += 1;
						reportDispatchWaitBlocked(task, boundId, gate);
						continue;
					}
					// ①b 面板新建会话任务: 入队不建会话, 首次到点派发时才创建 (随后按真实落点复核)
					//     v0.16.0: 三态 —— new_once 首次建后复用; new_each 每次派发前清掉上一次并新建。
					// v0.16.7（任务 #400）：本次派发是否新建了会话（尾部重命名提示策略 newSessionFirst 的判定输入）
					let freshSession = false;
					if (task.targetMode === "new" || task.targetMode === "new_once" || task.targetMode === "new_each") {
						const created = await ensureDispatchSession(state, task, dispatchSettings);
						if (created) { changed = true; freshSession = true; }
					}
					const agent = await findTargetAgent(state, task, dispatchSettings);
					if (!agent) continue; // 该任务无可用会话, 下次再试 (armed 保留, 下轮可派发时继续找)
					// ② 可发后**复核实际落点**：落点被 blocked ⇒ 保持 pending 不投递（宁可不发，不可错发）
					if (!atTask && isDispatchBlocked({ mode: gate.mode, peakEff: gate.peakEff, sessionId: agent.id })) {
						blockedTarget += 1;
						reportDispatchBlockedTarget(task, agent.id, gate);
						continue;
					}
					// ③ 真正尝试派发即消费"重启已就绪"标记 (每次重启只尝试一次)
					if (task.trigger === "restart" && task.armed === true) { delete task.armed; delete task.armedAt; changed = true; }
					const sent = await dispatchTask(state, task, agent, { settings: dispatchSettings, freshSession });
					if (sent) changed = true;
				} catch (err) {
					// E 熔断: 派发异常 → 任务失败计数 + 全局连续异常计数(按异常次数累加); 达限即停发
					tickHadError = true;
					tickFailStreak += 1;
					task.failCount = (task.failCount || 0) + 1;
					task.lastFailReason = String(err?.message ?? err);
					ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 派发异常 (任务失败计数 ${task.failCount}/${TASK_FAIL_BREAKER}, 全局连续异常 ${tickFailStreak}/${TICK_FAIL_BREAKER}): ${task.lastFailReason}`);
					changed = true;
					if (tickFailStreak >= TICK_FAIL_BREAKER) disableAuto(`tick 连续 ${tickFailStreak} 次派发异常`);
					if (task.failCount >= TASK_FAIL_BREAKER) {
						if (setTerminal(task, "failed", { failReason: `连续 ${task.failCount} 次派发异常: ${task.lastFailReason}` })) pendingAlerts.push(task);
					}
				}
			}
			if (gate.ok && (blockedBound || blockedTarget)) {
				ctx.logger?.info?.(`dsh-taskqueue: 批一 b.1 派发等待 — 绑定会话 blocked 跳过 ${blockedBound} 个 / 实际落点 blocked 保持 pending ${blockedTarget} 个`);
			}
			// 消费重启事件: 无论 restart 任务是否全部派发成功, 都更新 lastBootId,
			// 防止后续 tick 重复触发 (派发失败的任务保持 pending, 等下次重启再试)
			if (restartDetected) {
				if (storage.mode === "sqlite") {
					state.lastBootId = bootId;
					const wok = await writeState(state);
					if (!wok) ctx.logger?.warn?.("dsh-taskqueue: 重启事件落盘失败（lastBootId 未更新）；下次 tick 重试");
				} else {
					ctx.logger?.warn?.("dsh-taskqueue: 存储降级/只读，容器重启事件未落盘（不更新 lastBootId；自动派发停用）");
				}
				const armedN = state.tasks.filter((t) => t.status === "pending" && t.trigger === "restart" && t.armed === true).length;
				const restartNote = !gate.ok ? " (派发门不可用, 本轮未派发; armed 保留待可派发)" : (gate.peakEff ? " (当前高峰 → 遵循 b.1 等待规则, 待非 blocked 再派发)" : "");
				ctx.logger?.info?.(`dsh-taskqueue: 检测到容器重启 (bootId=${bootId}), restart 触发任务 本次派发 ${due.filter((t) => t.trigger === "restart").length} 个 / 已就绪待派发 ${armedN} 个${restartNote}`);
			}
			// 2) E: 已派发任务的**完成观测 (claim 驱动)** —— 本段只观测/置终态, **绝不重发**。
			//    历史 dispatched: 目标会话已含同 messageId 的 user/message → done;
			//    仍挂在 inbox → 在飞(不计数); 既不在 inbox 又无 claim 且超过 CLAIM_TIMEOUT_MS
			//    → 记一次"未确认", 连续 TASK_FAIL_BREAKER 次 → failed + 告警。
			//    ⚠️ 本段**不使用 agents.resume**: 只读在线 agent 视图, 避免重现 0.1.2
			//    resume 语义误判("已执行任务被判丢失") → 无限重发的原始事故链。
			for (const task of state.tasks) {
				// (D, 2026-09-10) 2026-09-09 的 kill switch `if (true) continue;` 已删除:
				// E 的 claim 驱动完成 + 熔断已接管, 且本块**不含任何重发调用**(只观测/置终态)。
				if (task.status !== "dispatched" || !task.dispatchedAt) continue;
				const sid = task.sessionId ?? state.targetSessionId;
				const agent = sid ? ctx.agents.get?.(sid) : null;
				if (!agent) continue; // 会话不在线: 无证据, 状态不动 (等人工或下次在线)
				if (isMessageClaimed(task, agent)) {
					if (isMechanized(task)) {
						const r2 = onClaim(task, { turn: null });
						if (r2.changed) { Object.assign(task, r2.patch); changed = true; ctx.logger?.info?.(`dsh-taskqueue: 任务 #${task.id} 观测到 claim 证据 → running (机械化)`); }
						continue;
					}
					if (setTerminal(task, "done", { failCount: 0, unconfirmedCount: 0 })) {
						changed = true;
						ctx.logger?.info?.(`dsh-taskqueue: 任务 #${task.id} 观测到 claim 证据 → done`);
					}
					continue;
				}
				if (isMessageInInbox(task, agent)) { task.unconfirmedCount = 0; continue; }
				if (now - Date.parse(task.dispatchedAt) < CLAIM_TIMEOUT_MS) continue;
				task.unconfirmedCount = (task.unconfirmedCount || 0) + 1;
				task.lastUnconfirmedAt = new Date().toISOString();
				changed = true;
				ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 派发后无 claim 且不在 inbox (未确认 ${task.unconfirmedCount}/${TASK_FAIL_BREAKER})`);
				if (task.unconfirmedCount >= TASK_FAIL_BREAKER) {
					if (setTerminal(task, "failed", { failReason: `派发后连续 ${task.unconfirmedCount} 轮无 claim 且不在 inbox (未执行/凭据失败等)` })) pendingAlerts.push(task);
				}
			}
			// 2b) 段 3: 机械化任务判定 (只在 tick 内做; 派发/回喂/告警之外不产生唤醒)
			for (const task of state.tasks) {
				if (!isMechanized(task)) continue;
				try {
					if (task.status === "accepted") {
						// 接受后产物漂移: 重跑判据并撤销 accepted (b.3); 下游失效由段 4 依赖检查处理
						const cur = computeGateManifest(task.gate?.manifestPaths);
						if (cur && task.acceptedManifestHash && cur !== task.acceptedManifestHash) {
							const run = await gateApi.run(task.gate.id, { args: gateArgsOf(task), cwd: task.gate.cwd ?? task.cwd ?? process.cwd(), timeoutMs: task.gate.timeoutMs });
							const patch = revokeAcceptedPatch(task, { reason: "artifact-drift-after-accept" });
							if (patch) {
								Object.assign(task, patch);
								Object.assign(task, applyGateRun(task, run, { manifestHash: cur }));
								task.needsResign = true;
								changed = true;
								appendDiag({ event: "mech.accepted-revoked", taskId: task.id, gateOk: run.ok === true, manifest: cur.slice(0, 12) });
								ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 验收后产物漂移 ⇒ 撤销 accepted (重跑判据 ${run.ok ? "PASS" : "FAIL"}), 需重新验收`);
								alertTask(task, `任务 #${task.id} 验收后产物被改动 ⇒ 已撤销验收，等待重新判据/签收`, { title: `任务 #${task.id} 验收已撤销` });
								if (task.planId) {
									const plan = planOf(task.planId);
									const inv = invalidateDownstream(plan, task.planId, state.tasks, Number(task.stage), { reason: "upstream-revoked-after-drift" });
									for (const did of inv.revokedTaskIds) {
										const dt = state.tasks.find((x) => x.id === did);
										if (!dt) continue;
										const rp = revokeAcceptedPatch(dt, { reason: "upstream-invalidated" });
										if (rp) { Object.assign(dt, rp); dt.needsResign = true; changed = true; }
									}
									if (inv.invalidatedTasks.length) {
										changed = true;
										appendDiag({ event: "plan.downstream-invalidated", planId: task.planId, fromStage: task.stage, invalidated: inv.invalidatedTasks });
									}
									void mutatePlans((pc) => {
										const p = pc.plans?.[task.planId];
										if (!p) return pc;
										return { ...pc, plans: { ...pc.plans, [task.planId]: { ...p, stageState: inv.planState.stageState ?? inv.planState.stages } } };
									});
								}
							}
						}
						continue;
					}
					if (task.status === "waiting_human") {
						// 人工签收后: 判据记录仍绿且产物未漂移 => accepted; 产物漂移 => 撤销签收回到 running 重新判据
						if (task.sign?.accepted === true && task.lastGate?.ok === true) {
							const curSig = computeGateManifest(task.gate?.manifestPaths);
							if (curSig && task.lastGate.manifestHash && curSig === task.lastGate.manifestHash) {
								const patch = acceptPatch(task, { artifactHash: curSig, gateSha256: task.lastGate.gateSha256, acceptedBy: "sign" });
								if (patch) {
									Object.assign(task, patch);
									task.acceptedManifestHash = curSig;
									delete task.needsResign;
									changed = true;
									appendDiag({ event: "mech.accepted", taskId: task.id, planId: task.planId, stage: task.stage ?? null, gateChecks: task.lastGate.checks ?? null, artifactHash: curSig.slice(0, 16), by: "sign" });
									if (!awaySuppresses(awayState, "notify")) alertTask(task, `任务 #${task.id} 已签收 ⇒ accepted`, { title: `任务 #${task.id} 已签收` });
									if (task.planId) {
										const upHash = curSig;
										void mutatePlans((pc) => { const p = pc.plans?.[task.planId]; if (!p) return pc; const stages = { ...(p.stageState ?? (Array.isArray(p.stages) ? {} : p.stages) ?? {}) }; stages[String(task.stage)] = { ...(stages[String(task.stage)] ?? {}), acceptedAt: task.acceptedAt, acceptedBy: "sign", taskId: task.id, artifactHashes: upHash, acceptedManifestHash: upHash }; return { ...pc, plans: { ...pc.plans, [task.planId]: { ...p, stageState: stages } } }; });
									}
								}
							} else if (curSig && task.lastGate.manifestHash && curSig !== task.lastGate.manifestHash) {
								task.sign = { accepted: false, invalidatedByDrift: true, at: new Date().toISOString() };
								task.status = MECH_STATUS.RUNNING;
								task.needsResign = true;
								task.health = MECH_HEALTH.STALLED;
								changed = true;
								appendDiag({ event: "mech.sign-invalidated-drift", taskId: task.id });
								if (!awaySuppresses(awayState, "notify")) alertTask(task, `任务 #${task.id} 签收后产物漂移 ⇒ 签收失效，重新判据`, { title: `任务 #${task.id} 签收失效` });
							}
						}
						continue;
					}
					if (task.status !== "running") continue;
					const h = healthOf(task, now);
					if (task.health !== h) { task.health = h; changed = true; }
					const sid = task.sessionId;
					const agent = sid ? ctx.agents.get?.(sid) : null;
					if (!agent) { task.lastWaitReason = "session-offline"; continue; }
					const entries = readSessionEvents(agent.session);
					if (entries === null) { task.lastWaitReason = "session-log-unreadable"; continue; }
					const ready = readyToEvaluate(task, entries, { now, silenceMs: MECH_SILENCE_MS });
					if (!ready.ready) { task.lastWaitReason = ready.reason; continue; }
					const manifestPaths = task.gate?.manifestPaths;
					const cur = computeGateManifest(manifestPaths);
					const gateGate = manifestGate(task, cur);
					if (!gateGate.run) { task.lastWaitReason = gateGate.reason; continue; }
					const rt = await gateApi.ensureReady();
					if (rt.status !== "ok") {
						if (task.health !== MECH_HEALTH.STALLED) { task.health = MECH_HEALTH.STALLED; changed = true; }
						task.lastWaitReason = `gates-${rt.status}`;
						alertTask(task, `任务 #${task.id} 判据运行器不可用(${rt.status === "inert" ? "未配置登记表" : rt.reason}) ⇒ 已停住，等待人工处理`, { title: `任务 #${task.id} 已停住` });
						continue;
					}
					const before = cur;
					const run = await gateApi.run(task.gate.id, { args: gateArgsOf(task), cwd: task.gate.cwd ?? task.cwd ?? process.cwd(), timeoutMs: task.gate.timeoutMs });
					const after = computeGateManifest(manifestPaths);
					if (before !== null && after !== null && before !== after) {
						// 跑前后清单不一致: 本轮结果不采纳 (b.3)
						task.lastWaitReason = "manifest-changed-during-gate";
						changed = true;
						continue;
					}
					const release = releaseOf(task);
					const preauthOk = release === "auto" ? true : release === "pre" ? (task.preauth?.ok === true && task.preauth?.planHash === task.planHash) : false;
					const decision = decideOutcome(task, run, { preauthOk, manifestBefore: before, manifestAfter: after, hasSignRecord: task.sign?.accepted === true, now: new Date().toISOString() });
					Object.assign(task, applyGateRun(task, run, { manifestHash: after }));
					changed = true;
					appendDiag({ event: "mech.gate-run", taskId: task.id, planId: task.planId, stage: task.stage ?? null, ok: run.ok === true, action: decision.action, checks: run.result?.counts?.checks ?? null, failed: run.result?.counts?.failed ?? null });
					if (decision.action === "accept") {
						const patch = acceptPatch(task, { artifactHash: after, gateSha256: run.gateSha256, acceptedBy: decision.patch?.acceptedBy ?? "preauth" });
						if (patch) {
							Object.assign(task, patch);
							task.acceptedManifestHash = after;
							task.acceptedPlanHash = task.planHash ?? null;
							delete task.needsResign;
							if (task.planId) {
								const upHash = after ?? computeGateManifest(task.gate?.manifestPaths);
								void mutatePlans((pc) => {
									const p = pc.plans?.[task.planId];
									if (!p) return pc;
									const stages = { ...(p.stageState ?? (Array.isArray(p.stages) ? {} : p.stages) ?? {}) };
									stages[String(task.stage)] = { ...(stages[String(task.stage)] ?? {}), acceptedAt: task.acceptedAt, acceptedBy: task.acceptedBy, taskId: task.id, artifactHashes: upHash, acceptedManifestHash: upHash };
									return { ...pc, plans: { ...pc.plans, [task.planId]: { ...p, stageState: stages } } };
								});
							}
							appendDiag({ event: "mech.accepted", taskId: task.id, planId: task.planId, stage: task.stage ?? null, gateChecks: run.result?.counts?.checks ?? null, artifactHash: after ? after.slice(0, 16) : null });
							ctx.logger?.info?.(`dsh-taskqueue: 任务 #${task.id} 机械判据通过 ⇒ accepted (by=${task.acceptedBy})`);
						}
					} else if (decision.action === "sign") {
						if (task.status !== MECH_STATUS.WAITING_HUMAN) {
							task.status = MECH_STATUS.WAITING_HUMAN;
							task.waitingSince = task.waitingSince ?? decision.patch?.waitingSince ?? new Date().toISOString();
							task.health = MECH_HEALTH.WAITING;
							changed = true;
							appendDiag({ event: "mech.waiting-sign", taskId: task.id, gateChecks: run.result?.counts?.checks ?? null });
							if (!awaySuppresses(awayState, "notify")) alertTask(task, `任务 #${task.id} 判据已通过，等待签收 (release=sign)。签收/拒签经 RPC plan.sign 或面板签收卡；拒签请填理由。`, { title: `任务 #${task.id} 待签收` });
						}
					} else if (decision.action === "retry") {
						const max = retryMaxOf(task);
						const count = retryCountOf(task);
						task.retry = { max, count: count + 1, lastAt: new Date().toISOString() };
						task.health = MECH_HEALTH.OK;
						const failedIds = (run.result?.failed ?? []).map((f) => f?.id).filter(Boolean).slice(0, 6).join(", ");
						try {
							const msg = createUserMessage({ content: [{ type: "text", text: `[完成判定] 任务 #${task.id} 机械判据未通过${failedIds ? `（${failedIds}）` : ""}。请按失败项继续修正产物后结束回合；不要提问、不要修改判据。` }], source: { kind: "user" } });
							agent.followup(msg);
							appendDiag({ event: "mech.retry-feedback", taskId: task.id, retry: task.retry.count, max, failedIds });
							alertTask(task, `任务 #${task.id} 判据未过 ⇒ 已回喂原会话重做 (${task.retry.count}/${max})`, { title: `任务 #${task.id} 重做中` });
						} catch (err) {
							task.lastFeedbackError = String(err?.message ?? err);
							ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 判据失败回喂异常: ${task.lastFeedbackError}`);
						}
					} else if (decision.action === "stall") {
						task.health = MECH_HEALTH.STALLED;
						task.lastWaitReason = (decision.reasons ?? []).join("; ");
						changed = true;
						appendDiag({ event: "mech.stalled", taskId: task.id, reasons: (decision.reasons ?? []).slice(0, 6), checks: run.result?.counts?.checks ?? null, failed: run.result?.counts?.failed ?? null });
						alertTask(task, `任务 #${task.id} 判据连续未过且重试次数用尽 ⇒ 已停住(不自动判失败)，等待人工处理`, { title: `任务 #${task.id} 已停住` });
					}
				} catch (err) {
					task.lastMechError = String(err?.message ?? err);
					changed = true;
					appendDiag({ event: "mech.error", taskId: task.id, error: task.lastMechError.slice(0, 160) });
					ctx.logger?.warn?.(`dsh-taskqueue: 任务 #${task.id} 机械化判定异常: ${task.lastMechError}`);
				}
			}
			// E 熔断: 某轮零异常 → 全局连续异常计数清零 (累计在 catch 内按异常次数进行)
			if (!tickHadError) tickFailStreak = 0;
			for (const t of pendingAlerts) { if (awaySuppresses(awayState, "notify")) continue; alertTask(t, `任务 #${t.id} 已熔断为 failed: ${t.failReason ?? "未知原因"} (不重发; 需重跑请人工 /queue run-now ${t.id} --force)`); }
			if (changed) {
				if (storage.mode === "sqlite") {
					const wok = await writeState(state);
					if (!wok) ctx.logger?.warn?.("dsh-taskqueue: tick 状态变更落盘失败");
				} else {
					ctx.logger?.warn?.("dsh-taskqueue: 存储降级/只读，本轮 tick 状态变更未落盘");
				}
			}
			// v0.21.0 错峰步数宽限: 低谷释放 active / 续跑 pending（与任务派发同 tick 串行，避免同刻双 followup）
			if (!fiberRuntime.isAborted()) {
				try { await stepBudgetTick({ mode: gate.ok ? gate.mode : null, peakEff: gate.ok ? gate.peakEff : null }); }
				catch (err) { void appendDiag({ event: "step-budget.tick-error", error: String(err?.message ?? err).slice(0, 160) }); }
			}
			// v0.24.0 taskqueueControl: 公共重续（offpeak 条目等低谷；now 条目失败后重试；与 taskqueue 任务派发串行）
			if (!fiberRuntime.isAborted()) {
				try { await controlTick({ peakEff: gate.ok ? gate.peakEff : null }); }
				catch (err) { void appendDiag({ event: "control.tick-error", error: String(err?.message ?? err).slice(0, 160) }); }
			}
		});
	}

	// v0.25.0（Fiber 精选）：定时器由 createTickLoop 统一接管 —— tick 单飞（在飞时跳过重叠触发）、
	// fiber.task 登记（卸载等待在飞 tick 落定）、fiber.signal abort 自动停表；无 fiber 时回退旧定时器行为。
	// v0.19.0 兼容：测试夹具仍可 await tickLoop.invoke() 消除「静默期猜完成」抖动。
	const tickLoop = createTickLoop({ runtime: fiberRuntime, run: tick, intervalMs: CHECK_INTERVAL_MS, initialDelayMs: 3000 });
	if (typeof ctx.effect === "function") {
		ctx.effect(() => { tickLoop.start(); return () => { tickLoop.stop(); }; }, "dsh-taskqueue: dispatcher timer");
	} else {
		tickLoop.start();
	}

	// ================= v0.9.0: 高峰暂停闸门 (+ v0.10.0 规格 v2) =================
	// 挂点: `ctx.on("agent/pre-step", async (payload, next) => …)` —— 每一步开始前的**瀑布中间件**。
	//   在 next() 之前 await ⇒ 本步的模型调用与工具照常跑完, **下一步的 LLM 请求被挡住** ⇒
	//   回合停在"当前步骤结束后", 等待期零 token。`next()` 必须**恰好调用一次**。
	// 释放(任一即立即恢复执行): 低谷到达 / pause=false / 本会话被豁免(S1 或 S2) /
	//   提问卡答①(本回合余下步骤放行) / signal.aborted(用户点停止)。
	// v0.10.0 真并列: `enabled`(错峰出行) **不再是**暂停的开关或释放条件。
	// ★可见性: 全部横幅**一律**经既有 `appendQueueBanner()` → `loadBannerKit()` → `bk.emit({…, anchorSeq})`
	//   （`ENV §一.7①`：不新增任何直连宿主的接触点；本闸门**不出现** `session.append`）。
	const pauseWaiters = new Map();    // sessionId -> waiter (等待中的回合; 也是 mode.get 的 paused 摘要来源)
	const pauseAsked = new Map();      // sessionId -> 已弹过提问卡的高峰窗口 key (每会话每高峰窗口最多一次)
	const pauseTurnAllow = new Set();  // `${sessionId}:${turn}` 提问卡答① ⇒ 本回合余下步骤放行
	const pauseSkipDiagAt = new Map(); // `${sessionId}:${reason}` -> 上次 skip 诊断时刻 (节流, 防刷屏)
	let pauseTimer = null;             // 共享轮询器 (只在有等待者时运行)
	let pauseGateReason = null;        // 非空 = 闸门自检失败, 暂停路径停用 (其余功能照旧)

	function windowKey(windows, now = new Date()) {
		return `${new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10)} ${currentPeakWindowText(windows, now)}`;
	}

	// P1 (2026-09-14 修): mode 文件的**串行化读改写** —— 同文件读写不得并发 (与 STATE_FILE 的 serialized 同纪律)。
	let modeChain = Promise.resolve();
	function serializedMode(fn) {
		const p = modeChain.then(fn, fn);
		modeChain = p.then(() => {}, () => {});
		return p;
	}
	/** 自有三键 (时段自动管理只准动这三个) */
	const MODE_POLICY_KEYS = ["pause", "pauseManual", "pauseEpoch"];
	/**
	 * **收窄**的原子读改写: 只覆盖 patch 里出现的键, 其余键一律原样保留 (避免"整份写回用旧快照"覆盖并发写入);
	 * 值真的变化才写盘 (避免每 15s 轮询抖动写)。返回 { mode, wrote }。
	 * ⚠️ 纪律: 调用方**不得**手列键集去重建 mode 对象 (那是本次事故的根因 —— 手列会丢键)。
	 */
	async function patchMode(patch) { return serializedMode(() => patchModeLocked(patch)); }
	/** ⚠️ 只允许在 serializedMode 段内调用 (否则请用 patchMode) —— 防重入死锁 */
	async function patchModeLocked(patch) {
		const cur = await readMode();
		const next = { ...cur, ...patch };
		const keys = Object.keys(patch);
		const changed = keys.some((k) => JSON.stringify(cur[k] ?? null) !== JSON.stringify(next[k] ?? null));
		if (!changed) return { mode: cur, wrote: false };
		const wrote = await writeMode(next);
		if (!wrote) throw new Error(`写入 offpeak-mode 失败（存储降级/只读）: ${storage.error || "SQLite 不可用"}`);
		return { mode: next, wrote: true };
	}

	/**
	 * v0.10.0 (G2 时段自动管理): 进入新高/平峰时段时自动设定 pause, 并**每个时段边界只应用一次**
	 *   (用 currentEpisode 记账, 持久化 pauseEpoch; 否则每分钟 tick 都会覆盖用户手动值)。
	 *   规则: 高峰 ⇒ pause=true 且清手动覆盖; 平峰 ⇒ pause=(手动覆盖===true); 手动切换 ⇒ pauseManual 记账。
	 *   ★写面**只准动 `MODE_POLICY_KEYS` 三键**（`patchMode` 收窄写）—— 手列键集重建 mode 会吞并发写入。
	 * @returns {Promise<object|null>} 应用后的 mode (未跨边界则 null)
	 */
	async function syncPausePolicy(now = new Date()) {
		try {
			const mode = await readMode();
			const ws = await resolveWindows();
			const ep = currentEpisode(mode, ws, now);
			if (mode.pauseEpoch === ep) return null; // 本时段已应用过 ⇒ 不反复覆盖
			const peak = peakAtMs(mode, ws, now.getTime());
			const prevPause = mode.pause, prevEpoch = mode.pauseEpoch;
			// **只写自有三键** + 串行化 + 值不变不写盘 (P1)
			const patch = { pauseEpoch: ep };
			if (peak) {
				if (mode.autoPeakPause === false) {
					// v0.13.2（d.4 关闭态）: 高峰不再自动打开暂停，也不清手动值；只记纪元与诊断（写面仅 pauseEpoch）
					void appendDiag({ event: "pause.auto", epoch: ep, prevEpoch, peak: true, skipped: "autoPeakPause-off", pause: mode.pause, pauseManual: mode.pauseManual, changed: false, wrote: false, via: "boundary" });
					ctx.logger?.info?.(`dsh-taskqueue: 时段边界自动应用 — 高峰 (epoch=${ep}) ⇒ 跳过（autoPeakPause 关，保持 pause=${mode.pause}）`);
					await patchMode({ pauseEpoch: ep });
					return null;
				}
				patch.pause = true; patch.pauseManual = null;             // 进高峰: 自动开 + 清手动覆盖
			}
			else { patch.pause = mode.pauseManual === true; }            // 进平峰: 默认关; 手动开的保持
			// 不变量 (2026-09-14 事故根因防护): 本函数的**写面键集必须 ⊆ MODE_POLICY_KEYS** ——
			//   手列键集重建 mode 会吞掉并发写入的 exempt/pauseExempt 等键。
			if (!Object.keys(patch).every((k) => MODE_POLICY_KEYS.includes(k))) {
				throw new Error(`syncPausePolicy 越界写: [${Object.keys(patch).join(", ")}] ⊄ MODE_POLICY_KEYS`);
			}
			const { mode: next, wrote } = await patchMode(patch);
			void appendDiag({ event: "pause.auto", epoch: ep, prevEpoch, peak, pause: next.pause, pauseManual: next.pauseManual, changed: next.pause !== prevPause, wrote, via: "boundary" });
			ctx.logger?.info?.(`dsh-taskqueue: 时段边界自动应用 — ${peak ? "高峰" : "平峰"} (epoch=${ep}) ⇒ pause=${next.pause}${next.pauseManual === null ? " (自动)" : " (手动覆盖)"}`);
			if (!next.pause) releaseAllForReason("pause-off-auto"); // ★批一 b.2: 时段边界自动关闭 ⇒ 独立原因码
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: 时段边界自动应用失败(忽略, 沿用现值): ${String(err?.message ?? err)}`);
			return null;
		}
	}

	/** mode.get 的 paused 摘要: { count, sessions:[{sessionId, since, turn, step, nextOffpeakAt, mode, syntheticNext}] } */
	function pauseSummary() {
		const sessions = [];
		for (const w of pauseWaiters.values()) {
			if (w.released) continue;
			sessions.push({ sessionId: w.sessionId, since: w.since, turn: w.turn, step: w.step, nextOffpeakAt: w.nextOffpeakAt, syntheticNext: w.synthetic === true, mode: w.mode });
		}
		return { count: sessions.length, sessions };
	}

	/** skip 诊断: 同会话同原因 5 分钟内只记一条 (闸门每步都会评估, 不节流会刷屏) */
	function diagSkip(sessionId, reason) {
		const key = `${sessionId ?? "-"}:${reason}`;
		const now = Date.now();
		if (now - (pauseSkipDiagAt.get(key) ?? 0) < PAUSE_SKIP_DIAG_TTL_MS) return;
		pauseSkipDiagAt.set(key, now);
		void appendDiag({ event: "pause.skip", reason, sessionId: shortSession(sessionId) });
	}

	function stopPauseTimerIfIdle() {
		if (pauseTimer && (pauseWaiters.size === 0 || fiberRuntime.isAborted())) { clearInterval(pauseTimer); pauseTimer = null; }
	}

	function ensurePauseTimer() {
		if (pauseTimer || pauseGateReason || fiberRuntime.isAborted()) return;
		pauseTimer = setInterval(() => {
			void fiberRuntime.task(() => checkPauseWaiters()).catch(() => {});
		}, PAUSE_POLL_MS);
		pauseTimer.unref?.();
	}

	/** 释放一个等待者 (幂等): 恢复回合 + 恢复横幅 + diag; 任何可见性失败都不影响释放本身 */
	function releaseWaiter(w, reason) {
		if (!w || w.released) return;
		w.released = true;
		w.releasedReason = reason;
		pauseWaiters.delete(w.sessionId);
		try { if (w.abortHandler && typeof w.signal?.removeEventListener === "function") w.signal.removeEventListener("abort", w.abortHandler); } catch { /* 忽略 */ }
		try {
			// ★批一 b.2: 恢复卡与暂停卡**同一稳定身份**（cardKey=pause-<sid>）⇒ 走同卡替换、常留不收起；
			//   原因按下表如实映射（用户 2026-11-24 裁：低谷到达/手动放行/关闭自动暂停/时段自动关闭/
			//   两豁免/停止/提问卡两选项/模式异常/被替换；重启或外部中断按无横幅处理，见 tick/报告说明）。
			//   只保留简洁状态消息：不加按钮、不加任务列表、不加管理入口。
			const releaseText = pauseReleaseText(reason);
			appendQueueBanner(w.session, {
				cardKey: pauseCardKey(w.sessionId),
				title: releaseText.title,
				lines: [`第 ${w.step} 步后继续 · ${releaseText.detail}`]
			});
		} catch { /* 横幅失败不影响恢复 */ }
		// ★批一 b.6: `pause.handoff.next` 只在**真实交接**（等待者被释放、next() 即将执行）时记录一条，
		//   不再对每个 step≥2 的普通步骤无条件刷屏（原实现每步一条 ⇒ 日志洪泛、diag 环形缓冲被淹没）。
		void appendDiag({ event: "pause.handoff.next", reason, sessionId: shortSession(w.sessionId), step: w.step, turn: w.turn });
		void appendDiag({ event: "pause.release", reason, sessionId: shortSession(w.sessionId), step: w.step, waitedSec: Math.max(0, Math.round((Date.now() - Date.parse(w.since)) / 1000)) });
		stopPauseTimerIfIdle();
		try { w.resolve(); } catch { /* 忽略 */ }
	}

	function releaseAllForReason(reason) {
		for (const w of [...pauseWaiters.values()]) releaseWaiter(w, reason);
	}

	/** 共享轮询器: 一轮读完模式/窗口, 再逐个判定释放 (单会话异常不影响其他等待者) */
	async function checkPauseWaiters() {
		if (fiberRuntime.isAborted()) { releaseAllForReason("plugin-unload"); return; }
		if (pauseWaiters.size === 0) { stopPauseTimerIfIdle(); return; }
		let mode = null, ws = null, err = null;
		try { mode = await readMode(); ws = await resolveWindows(); } catch (e) { err = e; }
		const now = new Date();
		for (const w of [...pauseWaiters.values()]) {
			try {
				if (w.signal?.aborted) { releaseWaiter(w, "abort"); continue; }
				// 规则②: 读不到模式 = 异常 ⇒ 立即放行 (绝不无限阻塞)
				if (err || !mode) { releaseWaiter(w, "error"); continue; }
				// v0.10.0 真并列: `enabled`(错峰出行) 不再是暂停的释放条件
				if (mode.pause === false) { releaseWaiter(w, "pause-off"); continue; }
				if (w.sessionId && mode.pauseExempt?.[w.sessionId]) { releaseWaiter(w, "pause-exempt"); continue; }
				if (w.sessionId && mode.exempt?.[w.sessionId]) { releaseWaiter(w, "exempt"); continue; }
				// 仅"高峰中停"等低谷; 平峰手动暂停**不自动恢复**(提问卡是唯一放行路径)
				// ★批一 b.2: 原因如实 —— debug 强制平峰导致的释放要与"真实低谷到达"区分（不同文案）。
				if (w.mode === "peak" && !peakAtMs(mode, ws, now.getTime())) { releaseWaiter(w, mode?.debug === "offpeak" ? "debug-offpeak" : "offpeak"); continue; }
			} catch { /* 单个等待者判定异常: 保持暂停, 下轮再判 */ }
		}
	}

	/** 豁免开关 (RPC mode.exempt 与提问卡③ 共用): 写 offpeak-mode.json 的 exempt map */
	async function setExemptMap(sessionId, exempt) {
		return serializedMode(async () => {
			const cur = await readMode();
			const exemptMap = { ...cur.exempt };
			if (exempt) exemptMap[sessionId] = true;
			else delete exemptMap[sessionId];
			const { mode: next } = await patchModeLocked({ exempt: exemptMap });
			return next.exempt ?? exemptMap;
		});
	}

	/**
	 * 提问卡 (每会话每高峰窗口最多一次): ① 继续到本回合结束 ② 保持暂停至低谷 ③ 豁免本会话。
	 * 无人应答/解析失败/异常(含子 agent 的 DELEGATED_CALLER) ⇒ **保持暂停** (静默, 不抛)。
	 */
	function askPauseChoice(w) {
		let uq = null;
		try { uq = ctx.get?.("userQuestions"); } catch { uq = null; }
		if (!uq || typeof uq.ask !== "function") {
			void appendDiag({ event: "pause.ask", reason: "no-service", sessionId: shortSession(w.sessionId) });
			return;
		}
		Promise.resolve()
			.then(() => uq.ask({
				questions: [{
					id: PAUSE_ASK_ID,
					header: "高峰暂停",
					question: `已进入高峰（${w.windowText}），本会话已暂停在第 ${w.step} 步后。是否继续？`,
					detail: w.mode === "offpeak"
						? "平峰手动暂停：不会自动继续，需要你选择（不回答 = 保持暂停；等待期零 token）。"
						: `低谷时段预计 ${beijingHm(new Date(w.nextOffpeakAt))} 到达；不回答 = 保持暂停至低谷（等待期零 token）。`,
					options: (w.mode === "offpeak" ? PAUSE_ASK_OPTIONS_OFFPEAK : PAUSE_ASK_OPTIONS).map((label) => ({ label }))
				}],
				agent: w.agent,
				signal: w.signal
			}))
			.then((res) => {
				const answers = Array.isArray(res?.answers) ? res.answers : [];
				const ans = answers.find((a) => a?.id === PAUSE_ASK_ID) ?? answers[0] ?? null;
				const selected = Array.isArray(ans?.selected) ? ans.selected : [];
				const OPTS = w.mode === "offpeak" ? PAUSE_ASK_OPTIONS_OFFPEAK : PAUSE_ASK_OPTIONS;
				const idx = selected.map((s) => OPTS.indexOf(s)).find((i) => i >= 0);
				if (idx === 0) {
					pauseTurnAllow.add(`${w.sessionId}:${w.turn}`);
					void appendDiag({ event: "pause.ask", reason: "allow-turn", sessionId: shortSession(w.sessionId) });
					releaseWaiter(w, "ask-allow-turn");
					return;
				}
				if (OPTS[idx] === PAUSE_ASK_OPTIONS[2] || OPTS[idx] === PAUSE_ASK_OPTIONS_OFFPEAK[1]) { // 「豁免本会话」
					void appendDiag({ event: "pause.ask", reason: "exempt", sessionId: shortSession(w.sessionId) });
					void setExemptMap(w.sessionId, true)
						.then(() => releaseWaiter(w, "ask-exempt"))
						.catch(() => releaseWaiter(w, "ask-exempt")); // 写盘失败也放行 (不阻塞回合)
					return;
				}
				// ② 保持暂停至低谷 / 未识别答案 ⇒ 保持暂停
				void appendDiag({ event: "pause.ask", reason: idx >= 0 ? "stay" : "unparsed", sessionId: shortSession(w.sessionId) });
			})
			.catch((err) => {
				const msg = String(err?.message ?? err);
				void appendDiag({ event: "pause.ask", reason: /DELEGATED_CALLER/.test(msg) ? "delegated" : "error", error: msg, sessionId: shortSession(w.sessionId) });
			});
	}

	/** 进入暂停: 登记等待者 + 横幅 + diag + 提问卡 + abort 监听; 返回的 promise 在释放时 resolve */
	async function waitForPause(info) {
		if (fiberRuntime.isAborted()) return;
		const sessionId = info.sessionId ?? `agent:${randomUUID()}`;
		const previous = pauseWaiters.get(sessionId);
		if (previous) releaseWaiter(previous, "replaced"); // 同会话重复进入(理论不会) ⇒ 先放行旧的, 防悬挂
		const w = {
			sessionId,
			agent: info.agent,
			session: info.session,
			step: info.step,
			turn: info.turn,
			signal: info.signal,
			since: new Date().toISOString(),
			nextOffpeakAt: info.nextAt ? info.nextAt.toISOString() : null, // 平峰手动暂停无 ETA
			windowText: currentPeakWindowText(info.windowsNow),
			synthetic: info.synthetic === true,
			degraded: info.degraded === true,
			mode: info.mode === "offpeak" ? "offpeak" : "peak",
			released: false,
			resolve: null,
			abortHandler: null
		};
		const promise = new Promise((resolve) => { w.resolve = resolve; });
		pauseWaiters.set(sessionId, w);
		ensurePauseTimer();
		// 状态下发: 进入暂停 (v0.11.0 ⇒ 经既有 appendQueueBanner → banner-kit.emit; 可见性失败绝不影响暂停本身)
		try {
			appendQueueBanner(info.session, {
				state: "warn",
				cardKey: pauseCardKey(sessionId), // ★批一 b.2: 暂停/恢复共用稳定身份 ⇒ 同一张卡原地更新（常留不收起）
				title: w.mode === "offpeak"
					? `⏸ 已暂停 · 等待你确认（平峰手动暂停）（第 ${w.step} 步后）`
					: `⏸ 已暂停 · 高峰窗口 ${w.windowText} · 预计 ${beijingHm(info.nextAt)} 继续（第 ${w.step} 步后）${w.degraded ? "（时段库不可用：保守暂停 10 分钟后重判）" : (w.synthetic ? "（debug 模拟低谷边界）" : "")}`,
				lines: w.mode === "offpeak"
					? ["平峰手动暂停：**不会自动继续**，请在提问卡里选择（等待期零 token）", "或 /queue pause off 关闭自动暂停以恢复"]
					: ["等待期零 token（下一步的 LLM 请求已挡住）", "立即继续: 提问卡选「继续到本回合结束」, 或 /queue pause off; 查看: /queue pause"]
			});
		} catch { /* 横幅失败不影响暂停 */ }
		void appendDiag({ event: "pause.enter", sessionId: shortSession(sessionId), step: w.step, turn: w.turn, nextOffpeakAt: w.nextOffpeakAt, window: w.windowText, syntheticNext: w.synthetic, degraded: w.degraded, mode: w.mode });
		// 提问卡: 每会话每高峰窗口最多一次
		const key = `${sessionId}:${windowKey(info.windowsNow)}`;
		if (!pauseAsked.has(key)) { pauseAsked.set(key, Date.now()); askPauseChoice(w); }
		// abort (用户点停止) 立即释放; 轮询器只作兜底
		try {
			if (info.signal && typeof info.signal.addEventListener === "function") {
				w.abortHandler = () => releaseWaiter(w, "abort");
				info.signal.addEventListener("abort", w.abortHandler);
				if (info.signal.aborted) releaseWaiter(w, "abort");
			}
		} catch { /* 无 signal 能力 ⇒ 靠轮询 */ }
		void appendDiag({ event: "pause.handoff.begin", sessionId: shortSession(sessionId), step: w.step, turn: w.turn, mode: w.mode });
		await promise;
		void appendDiag({ event: "pause.handoff.done", sessionId: shortSession(sessionId), step: w.step, turn: w.turn, releasedReason: w.releasedReason });
	}

	// ================= v0.21.0: 错峰步数宽限（step-budget） =================
	// 触发=甲（暂停闸门软停）；仅根会话；名义 N 步（告知 agent），隐藏余量 5 步；
	// N+5 步 pre-step 边界 agent.cancel({kind:'hook', reason:'dsh-taskqueue/step-budget'}, {keepInbox:true})；
	// 低谷由 tick 复用 resumeSessionAgent + followup(source.kind='offpeak-continuation')；
	// 「已布置错峰任务」只认 createdBySessionId + createdByKind==='agent_tool' + 非 draft + 窗口内。
	const stepBudgetEntries = new Map(); // sessionId -> entry（journal 内存镜像）
	const stepBudgetSeen = new Map();    // sessionId -> windowKey（同峰窗只触发一次）
	let stepBudgetJournalLoaded = false;
	let stepBudgetGateProblem = null;    // 非空 = 步数宽限路径停用（pre-step 不可用）
	let stepBudgetCancelProblem = null;  // 非空 = agent.cancel 不可用 ⇒ 不再启动/继续预算
	let stepBudgetChain = Promise.resolve();
	const sessionTurnStartAt = new Map(); // sessionId -> 本回合起点 ms（交接任务窗口）

	function withStepBudget(fn) {
		const p = stepBudgetChain.then(fn, fn);
		stepBudgetChain = p.then(() => {}, () => {});
		return p;
	}
	function stepBudgetInstalled() { return pauseGateReason === null && stepBudgetGateProblem === null && stepBudgetCancelProblem === null; }
	function stepBudgetProblemText() { return pauseGateReason ?? stepBudgetGateProblem ?? stepBudgetCancelProblem ?? null; }
	function stepBudgetSummary() {
		const active = [], pending = [];
		for (const e of stepBudgetEntries.values()) {
			if (e.phase === "active") {
				active.push({ sessionId: shortSession(e.sessionId), stepsUsed: e.stepsUsed, allowedSteps: e.allowedSteps, graceSteps: e.graceSteps, triggeredAt: e.triggeredAt, turn: e.triggerTurn, step: e.triggerStep, windowKey: e.windowKey });
			} else {
				pending.push({ sessionId: shortSession(e.sessionId), phase: e.phase, exitClass: e.exitClass || "", stepsUsed: e.stepsUsed, allowedSteps: e.allowedSteps, resumeAttempts: e.resumeAttempts, lastError: e.lastError, triggeredAt: e.triggeredAt, windowKey: e.windowKey });
			}
		}
		return { active, pending, installed: stepBudgetInstalled(), degradedReason: stepBudgetProblemText(), note: STEP_BUDGET_INDEPENDENCE_NOTE };
	}
	async function loadStepBudgetJournal() {
		if (stepBudgetJournalLoaded) return;
		let raw = null;
		if (storage.mode === "sqlite") {
			const r = storage.mod.readKv(storage.store, "step-budget", null);
			if (r.ok) raw = r.value;
			else void appendDiag({ event: "step-budget.state-read-failed", error: String(r.error).slice(0, 160) });
		} else {
			try { raw = JSON.parse(await readFile(STEP_BUDGET_FILE, "utf8")); }
			catch (err) {
				if (err && err.code !== "ENOENT") void appendDiag({ event: "step-budget.state-read-failed", error: String(err?.message ?? err).slice(0, 160) });
				else if (storage.mode !== "sqlite") void appendDiag({ event: "step-budget.state-read-failed", error: "存储降级/旧 JSON 不存在" });
			}
		}
		const j = normalizeStepBudgetJournal(raw);
		stepBudgetEntries.clear();
		for (const [sid, e] of Object.entries(j.entries)) stepBudgetEntries.set(sid, e);
		stepBudgetSeen.clear();
		for (const [sid, key] of Object.entries(j.seen)) stepBudgetSeen.set(sid, key);
		stepBudgetJournalLoaded = true;
	}
	async function writeStepBudgetJournal() {
		const body = { schemaVersion: 1, entries: Object.fromEntries(stepBudgetEntries), seen: Object.fromEntries(stepBudgetSeen) };
		if (storage.mode === "sqlite") {
			const w = storage.mod.writeKv(storage.store, "step-budget", body);
			if (!w.ok) { void appendDiag({ event: "step-budget.state-write-failed", error: String(w.error).slice(0, 160) }); return false; }
			return true;
		}
		void appendDiag({ event: "step-budget.state-write-failed", error: "存储降级/只读" });
		return false;
	}
	async function stepBudgetReleaseAll(reason) {
		await withStepBudget(async () => {
			await loadStepBudgetJournal();
			let n = 0;
			for (const [sid, e] of [...stepBudgetEntries.entries()]) {
				if (e.phase !== "active") continue;
				stepBudgetEntries.delete(sid);
				n++;
				void appendDiag({ event: "step-budget.release", sessionId: shortSession(sid), reason: String(reason ?? "release") });
			}
			if (n) await writeStepBudgetJournal();
		}).catch(() => {});
	}
	async function stepBudgetReleaseEntry(sessionId, reason) {
		if (!sessionId) return;
		await withStepBudget(async () => {
			await loadStepBudgetJournal();
			const e = stepBudgetEntries.get(sessionId);
			if (!e || e.phase !== "active") return;
			stepBudgetEntries.delete(sessionId);
			await writeStepBudgetJournal();
			void appendDiag({ event: "step-budget.release", sessionId: shortSession(sessionId), reason: String(reason ?? "release") });
		}).catch(() => {});
	}
	async function stepBudgetClear() {
		return await withStepBudget(async () => {
			await loadStepBudgetJournal();
			const cleared = stepBudgetEntries.size;
			stepBudgetEntries.clear();
			stepBudgetSeen.clear();
			await writeStepBudgetJournal();
			void appendDiag({ event: "step-budget.clear", cleared });
			return cleared;
		}).catch(() => 0);
	}
	/** turn/end 观察者：只记账；真正的低谷续跑判定在 tick 里读会话日志后做。 */
	async function stepBudgetOnTurnEnd(sessionId, event) {
		if (!sessionId) return;
		await withStepBudget(async () => {
			await loadStepBudgetJournal();
			const e = stepBudgetEntries.get(sessionId);
			if (!e) return;
			if (e.phase !== "active") {
				stepBudgetEntries.delete(sessionId);
				await writeStepBudgetJournal();
				void appendDiag({ event: "step-budget.skip", sessionId: shortSession(sessionId), reason: "new-activity" });
				return;
			}
			const summary = summarizeTurnEnd(event?.data?.reason, STEP_BUDGET_KILL_REASON);
			e.exitClass = summary.exitClass;
			e.lastTurnEnd = summary;
			e.exitSeq = Number.isInteger(event?.seq) ? event.seq : null;
			e.exitAt = new Date().toISOString();
			e.updatedAt = e.exitAt;
			const resumable = summary.exitClass === "killed-by-budget" || summary.exitClass === "error-exit" || summary.exitClass === "max-tokens";
			if (resumable) {
				e.phase = "pending";
				await writeStepBudgetJournal();
				void appendDiag({ event: "step-budget.exit", sessionId: shortSession(sessionId), exitClass: summary.exitClass, turn: event?.data?.turn ?? null });
				if (summary.exitClass === "killed-by-budget") {
					const a = ctx.agents?.get?.(sessionId) ?? null;
					if (a?.session) { try { appendQueueBanner(a.session, { cardKey: `step-budget-${sessionId}`, ...buildStepBudgetBanner({ event: "kill", steps: e.allowedSteps, stepsUsed: e.stepsUsed }) }); } catch { /* ignore */ } }
				}
			} else {
				stepBudgetEntries.delete(sessionId);
				await writeStepBudgetJournal();
				void appendDiag({ event: "step-budget.skip", sessionId: shortSession(sessionId), reason: summary.exitClass });
			}
		}).catch((err) => { void appendDiag({ event: "step-budget.exit-error", error: String(err?.message ?? err).slice(0, 160) }); });
	}
	async function stepBudgetOnTurnStart(sessionId, event) {
		if (!sessionId) return;
		await withStepBudget(async () => {
			await loadStepBudgetJournal();
			const e = stepBudgetEntries.get(sessionId);
			if (!e) return;
			// active: 同一预算跨回合继续（用户插话开新回合）；resuming: 是本功能自己的续跑回合；其余视为用户已继续
			if (e.phase === "active" || e.phase === "resuming") return;
			stepBudgetEntries.delete(sessionId);
			await writeStepBudgetJournal();
			void appendDiag({ event: "step-budget.skip", sessionId: shortSession(sessionId), reason: "new-activity" });
		}).catch(() => {});
	}
	/** 低谷续跑单条（tick 内调用；skipped 也清条目，failed 留待人工/clear 可见）。 */
	async function stepBudgetResumeOne(entry, { mode, taskState } = {}) {
		const sid = entry.sessionId;
		const skip = async (reason) => {
			await withStepBudget(async () => {
				await loadStepBudgetJournal();
				stepBudgetEntries.delete(sid);
				await writeStepBudgetJournal();
			}).catch(() => {});
			void appendDiag({ event: "step-budget.skip", sessionId: shortSession(sid), reason: String(reason ?? "skip") });
		};
		const update = async (patch) => {
			let cur = null;
			await withStepBudget(async () => {
				await loadStepBudgetJournal();
				cur = stepBudgetEntries.get(sid) ?? null;
				if (!cur) return;
				Object.assign(cur, patch, { updatedAt: new Date().toISOString() });
				await writeStepBudgetJournal();
			}).catch(() => {});
			return cur;
		};
		// v0.24.0 taskqueueControl：更高优先级 claim 生效时不在低谷/此时续跑（交更高优先级机制管）
		{
			const preempt = controlPreemptedBy(sid, { id: CONTROL_BUILTIN_CAUSE_ID, priority: CONTROL_PRIORITY_TIERS.stepBudget }, { at: new Date().toISOString() });
			if (preempt) {
				await skip(`preempted-by:${preempt.id}`);
				return;
			}
		}
		// 拍板：已 kill/异常待续跑的 pending 条目即使在低谷时开关已关也要续跑（用户可 /queue step-budget clear 显式清）；
		// 关闭开关只释放 active（stepBudgetReleaseAll），不静默遗弃 pending。
		if ((entry.resumeAttempts ?? 0) >= STEP_BUDGET_RESUME_MAX_ATTEMPTS) {
			await update({ phase: "failed", lastError: entry.lastError || "max-attempts" });
			void appendDiag({ event: "step-budget.resume-fail", sessionId: shortSession(sid), reason: "max-attempts" });
			return;
		}
		// 已布置错峰任务：只认 agent 工具创建、窗口内、非 draft；任务状态不限
		const tasks = Array.isArray(taskState?.tasks) ? taskState.tasks : [];
		if (tasks.some((t) => isHandoffScheduledBySession(t, sid, entry.windowStartMs ?? entry.triggeredAtMs ?? 0))) {
			await skip("handoff-task");
			return;
		}
		let agent = ctx.agents?.get?.(sid) ?? null;
		if (!agent) {
			try { agent = await resumeSessionAgent(sid); } catch { agent = null; }
		}
		if (!agent) { await skip("session-missing"); return; }
		const events = readSessionEvents(agent.session);
		if (events === null) {
			const attempts = (entry.resumeAttempts ?? 0) + 1;
			if (attempts >= STEP_BUDGET_RESUME_MAX_ATTEMPTS) {
				await update({ phase: "failed", resumeAttempts: attempts, lastError: "session-log-unreadable" });
				void appendDiag({ event: "step-budget.resume-fail", sessionId: shortSession(sid), reason: "session-log-unreadable", attempts });
			} else {
				await update({ phase: "pending", resumeAttempts: attempts, lastError: "session-log-unreadable" });
				void appendDiag({ event: "step-budget.resume-retry", sessionId: shortSession(sid), reason: "session-log-unreadable", attempts });
			}
			return;
		}
		let lastTurnEndEvent = null;
		for (let i = events.length - 1; i >= 0; i--) {
			if (events[i]?.type === "turn/end") { lastTurnEndEvent = events[i]; break; }
		}
		const lastTurnEnd = lastTurnEndEvent?.data?.reason;
		const exitSeq = Number.isInteger(entry.exitSeq) ? entry.exitSeq : (Number.isInteger(lastTurnEndEvent?.seq) ? lastTurnEndEvent.seq : null);
		// 只在「本次退出之后」找新活动/续跑消息：避免旧宽限窗/旧重启留下的 source 误判本次为 own/native/restart。
		// 优先 seq > exitSeq；无 exitSeq（异常/无 turn/end）时退化为 event.time > 触发时刻。
		const afterExit = (e) => {
			if (exitSeq !== null && Number.isInteger(e?.seq)) return e.seq > exitSeq;
			if (Number.isFinite(entry.triggeredAtMs) && Number.isFinite(Number(e?.time))) return Number(e.time) > entry.triggeredAtMs;
			return false;
		};
		const hasNewTurnAfterExit = events.some((e) => e?.type === "turn/start" && afterExit(e));
		const sources = new Set();
		for (const e of events) {
			if (e?.type === "user/message" && afterExit(e) && typeof e?.data?.source?.kind === "string") sources.add(e.data.source.kind);
		}
		const inboxPending = !!(agent.inbox && ((Array.isArray(agent.inbox.nextTurn) && agent.inbox.nextTurn.length > 0) || (Array.isArray(agent.inbox.nextStep) && agent.inbox.nextStep.length > 0) || agent.inbox.hasPending === true));
		const decision = evaluateResume({
			lastTurnEnd,
			handoffTask: false,
			nativeResume: sources.has("session-auto-resume"),
			restartContinuation: sources.has("restart-continuation"),
			ownContinuation: sources.has("offpeak-continuation") || sources.has(CONTROL_CONTINUATION_KIND),
			newTurnAfterExit: hasNewTurnAfterExit,
			agentRunning: agent.status === "running",
			inboxPending,
			sessionMissing: false,
			featureEnabled: true
		});
		if (!decision.resume) { await skip(decision.reason || "not-eligible"); return; }
		const attempts = (entry.resumeAttempts ?? 0) + 1;
		await update({ phase: "resuming", resumeAttempts: attempts, exitClass: decision.exitClass || entry.exitClass || "" });
		const msg = createUserMessage({
			content: [{ type: "text", text: buildStepBudgetContinuationText({ exitClass: decision.exitClass || entry.exitClass || "" }) }],
			source: { kind: STEP_BUDGET_CONTINUATION_KIND, form: "notice", summary: STEP_BUDGET_CONTINUATION_SUMMARY }
		});
		try {
			agent.followup(msg);
		} catch (err) {
			const msgErr = String(err?.message ?? err).slice(0, 160);
			if (attempts >= STEP_BUDGET_RESUME_MAX_ATTEMPTS) {
				await update({ phase: "failed", resumeAttempts: attempts, lastError: msgErr });
				try { appendQueueBanner(agent.session, { cardKey: `step-budget-${sid}`, ...buildStepBudgetBanner({ event: "failed", steps: entry.allowedSteps }) }); } catch { /* ignore */ }
				void appendDiag({ event: "step-budget.resume-fail", sessionId: shortSession(sid), attempts, error: msgErr });
			} else {
				await update({ phase: "pending", resumeAttempts: attempts, lastError: msgErr });
				void appendDiag({ event: "step-budget.resume-retry", sessionId: shortSession(sid), attempts, error: msgErr });
			}
			return;
		}
		await withStepBudget(async () => {
			await loadStepBudgetJournal();
			stepBudgetEntries.delete(sid);
			await writeStepBudgetJournal();
		}).catch(() => {});
		try { appendQueueBanner(agent.session, { cardKey: `step-budget-${sid}`, ...buildStepBudgetBanner({ event: "resume", steps: entry.allowedSteps, exitClass: decision.exitClass || entry.exitClass }) }); } catch { /* ignore */ }
		void appendDiag({ event: "step-budget.resume", sessionId: shortSession(sid), exitClass: decision.exitClass || entry.exitClass || "", attempts });
	}
	/** 低谷 tick：active 在低谷释放（不杀）；pending 逐条判定并 resume/followup；失败有限重试可见。 */
	async function stepBudgetTick({ mode, peakEff } = {}) {
		if (!mode || typeof peakEff !== "boolean") return;
		if (peakEff !== false) return;
		let snapshot = [];
		let taskState = null;
		await withStepBudget(async () => {
			await loadStepBudgetJournal();
			let changed = false;
			for (const [sid, e] of [...stepBudgetEntries.entries()]) {
				if (e.phase === "active") {
					stepBudgetEntries.delete(sid);
					changed = true;
					void appendDiag({ event: "step-budget.release", sessionId: shortSession(sid), reason: "offpeak" });
				} else if (e.phase === "pending" || e.phase === "resuming") {
					snapshot.push({ ...e });
				}
			}
			if (changed) await writeStepBudgetJournal();
		}).catch((err) => { void appendDiag({ event: "step-budget.tick-error", error: String(err?.message ?? err).slice(0, 160) }); });
		if (!snapshot.length) return;
		try { taskState = await readState(); } catch { taskState = null; }
		for (const entry of snapshot) {
			try { await stepBudgetResumeOne(entry, { mode, taskState }); }
			catch (err) { void appendDiag({ event: "step-budget.resume-fail", sessionId: shortSession(entry.sessionId), error: String(err?.message ?? err).slice(0, 160) }); }
		}
	}
	/** pre-step 内的步数宽限评估（由 pauseGate 调用）。返回 null=交给暂停/常规路径；{messages}=放行并注入；{kill}=到边界杀。 */
	async function stepBudgetPreStep({ payload, sessionId, step, turn, messages, mode, peakNow, nextAt, now, windowKey: wkey } = {}) {
		if (!sessionId) return null;
		const agent = payload?.agent ?? null;
		const session = agent?.session ?? null;
		const eligible = session?.header?.origin !== "subagent";
		const featureOn = mode?.stepBudgetEnabled === true;
		// 宽限与自动暂停互不依赖：触发/释放都不看 pauseOn（只由 feature/豁免/低谷等决定）
		const exempt = !!(sessionId && (mode?.pauseExempt?.[sessionId] === true || mode?.exempt?.[sessionId] === true));
		const turnAllowed = !!(sessionId && pauseTurnAllow.has(`${sessionId}:${turn}`));
		const nowMs = now instanceof Date ? now.getTime() : (Number(now) || Date.now());
		const nextAtMs = nextAt instanceof Date ? nextAt.getTime() : (Number.isFinite(Number(nextAt)) ? Number(nextAt) : null);
		// v0.24.0 taskqueueControl 优先级裁决：更高优先级 claim（如硬线）生效 ⇒ 步数宽限让路（不触发/不计步/不 kill），active 条目释放。
		const preempt = controlPreemptedBy(sessionId, { id: CONTROL_BUILTIN_CAUSE_ID, priority: CONTROL_PRIORITY_TIERS.stepBudget }, { turn, step, at: new Date(nowMs).toISOString() });
		if (preempt) {
			await withStepBudget(async () => {
				await loadStepBudgetJournal();
				const cur = stepBudgetEntries.get(sessionId);
				if (cur && cur.phase === "active") {
					stepBudgetEntries.delete(sessionId);
					await writeStepBudgetJournal();
				}
			}).catch(() => {});
			void appendDiag({ event: "step-budget.release", sessionId: shortSession(sessionId), reason: `preempted-by:${preempt.id}` });
			return null;
		}
		let out = null;
		await withStepBudget(async () => {
			await loadStepBudgetJournal();
			const entry = stepBudgetEntries.get(sessionId);
			if (entry && entry.phase === "active") {
				const res = stepBudgetStep({ entry, nowMs, peakNow, exempt, featureOn });
				if (res.action === "release") {
					stepBudgetEntries.delete(sessionId);
					await writeStepBudgetJournal();
					void appendDiag({ event: "step-budget.release", sessionId: shortSession(sessionId), reason: res.reason });
					if (session) { try { appendQueueBanner(session, { cardKey: `step-budget-${sessionId}`, ...buildStepBudgetBanner({ event: "release", steps: entry.allowedSteps, reason: res.reason }) }); } catch { /* ignore */ } }
					return;
				}
				if (res.action === "kill") {
					if (typeof agent?.cancel !== "function") {
						stepBudgetCancelProblem = "agent.cancel unavailable";
						stepBudgetEntries.delete(sessionId);
						await writeStepBudgetJournal();
						void appendDiag({ event: "step-budget.degraded", sessionId: shortSession(sessionId), reason: "cancel-unavailable", action: "fallback-pause" });
						return;
					}
					entry.killRequestedAt = new Date(nowMs).toISOString();
					entry.updatedAt = entry.killRequestedAt;
					await writeStepBudgetJournal();
					void appendDiag({ event: "step-budget.kill-request", sessionId: shortSession(sessionId), stepsUsed: entry.stepsUsed, allowedSteps: entry.allowedSteps, maxSteps: res.maxSteps });
					out = { kill: true, sessionId };
					return;
				}
				if (res.action === "allow") {
					entry.stepsUsed = res.stepsUsed;
					entry.updatedAt = new Date(nowMs).toISOString();
					const msgs = [];
					if (res.nominal) {
						entry.nominalWarned = true;
						msgs.push(createUserMessage({
							content: [{ type: "text", text: buildStepBudgetNominalText({ steps: entry.allowedSteps }) }],
							source: { kind: STEP_BUDGET_INSTRUCTION_KIND, form: "notice", summary: "错峰出行 · 步数用满" }
						}));
					}
					await writeStepBudgetJournal();
					if (res.nominal) {
						if (session) { try { appendQueueBanner(session, { cardKey: `step-budget-${sessionId}`, ...buildStepBudgetBanner({ event: "nominal", steps: entry.allowedSteps, stepsUsed: entry.stepsUsed }) }); } catch { /* ignore */ } }
						void appendDiag({ event: "step-budget.nominal", sessionId: shortSession(sessionId), steps: entry.allowedSteps });
					}
					out = msgs.length ? { messages: msgs } : { allow: true };
					return;
				}
			}
			if (entry && entry.phase !== "active") {
				// kill/异常后出现新一步 = 用户已继续：清条目、跳过续跑（同峰窗 seen 仍阻止再触发）
				stepBudgetEntries.delete(sessionId);
				await writeStepBudgetJournal();
				void appendDiag({ event: "step-budget.skip", sessionId: shortSession(sessionId), reason: "new-activity" });
				return;
			}
			if (!featureOn || !eligible) return;
			if (typeof agent?.cancel !== "function") {
				stepBudgetCancelProblem = "agent.cancel unavailable";
				void appendDiag({ event: "step-budget.degraded", sessionId: shortSession(sessionId), reason: "cancel-unavailable", action: "fallback-pause" });
				return;
			}
			const messagesEmpty = Array.isArray(messages) && messages.length === 0;
			const alreadyTriggered = stepBudgetSeen.get(sessionId) === wkey;
			const degraded = stepBudgetGateProblem !== null || pauseGateReason !== null || stepBudgetCancelProblem !== null;
			const ok = canTriggerStepBudget({ enabled: featureOn, eligible, degraded, exempt, turnAllowed, step, messagesEmpty, peakNow, nextAtMs, nowMs, minLeadMs: PAUSE_MIN_LEAD_MS, alreadyTriggered });
			if (!ok) return;
			// 交接任务窗口 = 本次宽限触发时刻（插话时刻）起算：只认触发后由 agent 工具新建的错峰任务；
			// 本回合更早、与本次交接无关的 queue_add 不计入（用户口径：agent 在宽限内交接）。
			const windowStartMs = nowMs;
			const newEntry = createStepBudgetEntry({ sessionId, windowKey: wkey, allowedSteps: mode.stepBudgetSteps, graceSteps: STEP_BUDGET_GRACE_STEPS, nowMs, turn, step, windowStartMs });
			newEntry.stepsUsed = 1; // 触发步计入 N
			newEntry.injectedAt = new Date(nowMs).toISOString();
			stepBudgetEntries.set(sessionId, newEntry);
			stepBudgetSeen.set(sessionId, wkey);
			const wrote = await writeStepBudgetJournal();
			if (!wrote) {
				stepBudgetEntries.delete(sessionId);
				stepBudgetSeen.delete(sessionId);
				await writeStepBudgetJournal().catch(() => {});
				void appendDiag({ event: "step-budget.state-write-failed", sessionId: shortSession(sessionId), action: "fallback-pause" });
				return;
			}
			const msg = createUserMessage({
				content: [{ type: "text", text: buildStepBudgetTriggerText({ steps: newEntry.allowedSteps, turn, step }) }],
				source: { kind: STEP_BUDGET_INSTRUCTION_KIND, form: "notice", summary: "错峰出行 · 再允许 N 步" }
			});
			if (session) { try { appendQueueBanner(session, { cardKey: `step-budget-${sessionId}`, ...buildStepBudgetBanner({ event: "trigger", steps: newEntry.allowedSteps, triggerStep: step }) }); } catch { /* ignore */ } }
			void appendDiag({ event: "step-budget.trigger", sessionId: shortSession(sessionId), steps: newEntry.allowedSteps, turn, step, window: wkey });
			out = { messages: [msg] };
		}).catch((err) => { void appendDiag({ event: "step-budget.error", sessionId: shortSession(sessionId), error: String(err?.message ?? err).slice(0, 160) }); });
		return out;
	}
	// 启动对账：载入 journal（真正生死判定在低谷 tick 用会话日志做；这里只留可见痕迹）
	void withStepBudget(async () => {
		await loadStepBudgetJournal();
		const active = [...stepBudgetEntries.values()].filter((e) => e.phase === "active").length;
		const pending = [...stepBudgetEntries.values()].filter((e) => e.phase === "pending" || e.phase === "resuming").length;
		if (active || pending) void appendDiag({ event: "step-budget.boot-reconcile", active, pending });
	}).catch(() => {});

	// ================= v0.24.0: 公共强停 / 续跑控制面（taskqueueControl API V1） =================
	// 前因：强停/续跑/优先级原分散在 taskqueue（pause、step-budget、offpeak continuation）、graceful-restart、
	//   line-guard 各自实现；VM P9 实测 taskqueue 暂停闸门会先挡住 line-guard 硬线。
	// 口径：只暴露「强停/续跑控制面」，不暴露队列 CRUD/派发/建会话；硬线状态机、询问卡、文案、通知仍留 line-guard。
	// 边界：永不新建会话（不调 ensureDispatchSession/createTaskSession/queue_add）；只 resume+followup 被登记强停原因杀死的已有会话。
	// 契约：docs/plugins/dsh-taskqueue.md 的 taskqueueControl 节；实现耦合点见下方各函数注释。
	const controlCauses = new Map();      // causeId -> {id, owner, hookReason, label, priority, continuation, claim, builtin, token, registeredAt}
	const controlCauseByHook = new Map(); // hookReason -> causeId
	const controlStops = new Map();       // sessionId -> 最近一次被登记原因强停的观测记录
	const controlEntries = new Map();     // sessionId -> 待处理/进行中的续跑条目（一会话最多一条）
	const controlRequests = new Map();    // requestId -> 续跑/取消历史（幂等与查询；有上限）
	const controlSubscribers = new Set();
	const controlInflight = new Map();    // sessionId -> {causeId, requestId, at, atMs, expiresAtMs}
	const controlStopCache = new Map();   // requestId -> 强停结果（进程内幂等；有上限）
	const controlDegraded = new Map();    // feature -> reason（getStatus.degraded 如实报）
	const controlClaimWarned = new Set();
	let controlJournalLoaded = false;
	let controlJournalProblem = null;
	let controlChain = Promise.resolve();
	let controlEventSeq = 0;
	let controlTokenSeq = 0;

	function withControl(fn) {
		const p = controlChain.then(fn, fn);
		controlChain = p.then(() => {}, () => {});
		return p;
	}
	function trimInsertionMap(map, max) {
		while (map.size > max) { const k = map.keys().next().value; map.delete(k); }
	}
	async function loadControlJournal() {
		if (controlJournalLoaded) return;
		let raw = null;
		controlJournalProblem = null;
		try {
			if (storage.mode === "sqlite") {
				const r = storage.mod.readKv(storage.store, "control", null);
				if (r.ok) raw = r.value;
				else controlJournalProblem = `读取失败: ${String(r.error).slice(0, 120)}`;
			} else {
				try { raw = JSON.parse(await readFile(CONTROL_FILE, "utf8")); }
				catch (err) { if (err && err.code !== "ENOENT") controlJournalProblem = `读取失败: ${String(err?.message ?? err).slice(0, 120)}`; }
			}
		} catch (err) { controlJournalProblem = `读取异常: ${String(err?.message ?? err).slice(0, 120)}`; }
		const j = normalizeControlJournal(raw);
		controlStops.clear();
		for (const [sid, v] of Object.entries(j.stops)) controlStops.set(sid, v);
		controlEntries.clear();
		for (const [sid, v] of Object.entries(j.entries)) controlEntries.set(sid, v);
		controlRequests.clear();
		for (const [rid, v] of Object.entries(j.requests)) controlRequests.set(rid, v);
		controlJournalLoaded = true;
		if (controlJournalProblem) {
			controlDegraded.set("journal", controlJournalProblem);
			void appendDiag({ event: "control.journal-load-failed", error: controlJournalProblem });
		}
	}
	async function writeControlJournal() {
		if (!controlJournalLoaded) return false;
		const body = {
			schemaVersion: CONTROL_SCHEMA_VERSION,
			stops: Object.fromEntries(controlStops),
			entries: Object.fromEntries(controlEntries),
			requests: Object.fromEntries(controlRequests),
		};
		if (storage.mode === "sqlite") {
			try {
				const w = storage.mod.writeKv(storage.store, "control", body);
				if (!w.ok) { controlDegraded.set("journal", `写入失败: ${String(w.error).slice(0, 120)}`); return false; }
				controlDegraded.delete("journal");
				return true;
			} catch (err) { controlDegraded.set("journal", `写入异常: ${String(err?.message ?? err).slice(0, 120)}`); return false; }
		}
		controlDegraded.set("journal", storage.note || "存储降级/只读");
		return false;
	}
	function emitControl(type, payload = {}) {
		const evt = { type, seq: ++controlEventSeq, at: new Date().toISOString(), ...payload };
		for (const fn of [...controlSubscribers]) {
			try {
				const r = fn(evt);
				if (r && typeof r.then === "function") r.then(() => {}, () => {});
			} catch { /* 监听者异常隔离 */ }
		}
		return evt;
	}
	/** 当前生效的 external claims（只调用带 claim 回调的已登记原因；异常/非 true 一律忽略）。 */
	function controlClaims(info = {}, excludeCauseId = null) {
		const out = [];
		for (const c of controlCauses.values()) {
			if (!c.claim || c.id === excludeCauseId) continue;
			let active = false;
			try { active = c.claim({ sessionId: info.sessionId ?? null, turn: info.turn ?? null, step: info.step ?? null, at: info.at ?? new Date().toISOString() }) === true; }
			catch (err) {
				if (!controlClaimWarned.has(c.id)) {
					controlClaimWarned.add(c.id);
					ctx.logger?.warn?.(`dsh-taskqueue: taskqueueControl claim 异常 (${c.id}): ${String(err?.message ?? err)}`);
					void appendDiag({ event: "control.claim-error", causeId: c.id, error: String(err?.message ?? err).slice(0, 160) });
				}
			}
			if (active) out.push({ id: c.id, owner: c.owner, label: c.label, priority: c.priority });
		}
		return out.sort(compareRank);
	}
	/** 更高优先级 claim 是否压过 contender；压过则返回该 claim，否则 null。 */
	function controlPreemptedBy(sessionId, contender, info = {}, excludeCauseId = null) {
		if (!sessionId || !contender) return null;
		const claims = controlClaims({ sessionId, ...info }, excludeCauseId);
		return preemptedByClaim(contender, claims);
	}
	function resolveOwnerCause(causeId, owner) {
		const c = controlCauses.get(causeId);
		if (!c) return { error: controlError("cause-unregistered", `强停原因未登记: ${causeId}`) };
		if (c.owner !== owner) return { error: controlError("not-owner", "只能操作本插件登记的强停原因") };
		return { cause: c };
	}
	function registerStopCauseInternal(spec, { builtin = false } = {}) {
		const v = validateCauseSpec(spec, { builtin });
		if (!v.ok) return controlError("invalid-request", v.errors.join("；"), { errors: v.errors });
		const s = v.spec;
		const existingById = controlCauses.get(s.id);
		if (existingById) {
			if (existingById.owner !== s.owner) return controlError("cause-conflict", `cause id 已被 ${existingById.owner} 注册`, { id: s.id, owner: existingById.owner });
			if (existingById.builtin !== s.builtin) return controlError("cause-conflict", "内置原因不可被替换", { id: s.id });
		}
		const otherHook = controlCauseByHook.get(s.hookReason);
		if (otherHook && otherHook !== s.id) return controlError("cause-conflict", `hookReason 已被 cause ${otherHook} 占用`, { hookReason: s.hookReason, causeId: otherHook });
		if (!existingById && controlCauses.size >= CONTROL_MAX_CAUSES) return controlError("too-many-causes", `最多登记 ${CONTROL_MAX_CAUSES} 个强停原因`);
		const token = ++controlTokenSeq;
		const cause = { ...s, token, registeredAt: new Date().toISOString() };
		if (existingById && existingById.hookReason !== s.hookReason) controlCauseByHook.delete(existingById.hookReason);
		controlCauses.set(cause.id, cause);
		controlCauseByHook.set(cause.hookReason, cause.id);
		const pub = publicCause(cause);
		emitControl("cause.changed", { action: existingById ? "updated" : "registered", id: cause.id, owner: cause.owner, priority: cause.priority, builtin: cause.builtin });
		void appendDiag({ event: "control.cause", action: existingById ? "updated" : "registered", causeId: cause.id, owner: cause.owner, hookReason: cause.hookReason, priority: cause.priority, continuation: cause.continuation });
		if (!builtin) ctx.logger?.info?.(`dsh-taskqueue: taskqueueControl 已登记强停原因 ${cause.id} (owner=${cause.owner}, priority=${cause.priority}, continuation=${cause.continuation})`);
		const handle = {
			cause: pub,
			requestStop: (req) => requestStopInternal(cause.id, cause.owner, req),
			requestContinuation: (req) => requestContinuationInternal(cause.id, cause.owner, req),
			cancelContinuation: (req) => cancelContinuationInternal(cause.id, cause.owner, req),
			unregister: () => unregisterStopCauseInternal(cause.id, cause.owner, token),
		};
		return { ok: true, cause: pub, replaced: !!existingById, handle };
	}
	function unregisterStopCauseInternal(id, owner, token) {
		const c = controlCauses.get(id);
		if (!c) return { ok: true, removed: false };
		if (c.builtin) return controlError("builtin-cause", "内置原因不可注销");
		if (c.owner !== owner) return controlError("not-owner", "只能注销本插件登记的原因");
		if (c.token !== token) return controlError("stale-handle", "该登记已被新登记替换，旧句柄不可注销");
		controlCauses.delete(id);
		controlCauseByHook.delete(c.hookReason);
		emitControl("cause.changed", { action: "unregistered", id, owner, priority: c.priority, builtin: false });
		void appendDiag({ event: "control.cause", action: "unregistered", causeId: id, owner });
		return { ok: true, removed: true };
	}
	function requestStopInternal(causeId, owner, req) {
		try {
			const rc = resolveOwnerCause(causeId, owner);
			if (rc.error) return rc.error;
			const cause = rc.cause;
			const v = validateStopRequest(req);
			if (!v.ok) return controlError("invalid-request", v.errors.join("；"), { errors: v.errors });
			const { sessionId, turn, step } = v.value;
			const requestId = v.value.requestId || `stop-${randomUUID()}`;
			const cached = controlStopCache.get(requestId);
			if (cached) {
				if (cached.sessionId !== sessionId || cached.causeId !== cause.id) return controlError("request-id-conflict", "requestId 已用于其它强停请求", { requestId });
				return { ...cached, already: true };
			}
			const at = new Date().toISOString();
			const nowMs = Date.now();
			for (const [sid, inf] of controlInflight) { if (nowMs >= inf.expiresAtMs) controlInflight.delete(sid); }
			const winner = controlPreemptedBy(sessionId, { id: cause.id, priority: cause.priority }, { turn, step, at }, cause.id);
			if (winner) return controlError("yielded", `更高优先级机制正在接管该会话: ${winner.id}`, { winner });
			const inflight = controlInflight.get(sessionId);
			if (inflight) {
				if (inflight.causeId === cause.id) return { ok: true, already: true, sessionId, causeId: cause.id, owner: cause.owner, hookReason: cause.hookReason, requestId: inflight.requestId };
				return controlError("stop-in-flight", `该会话已有强停请求在途（${inflight.causeId}）`, { causeId: inflight.causeId, requestId: inflight.requestId });
			}
			const agent = ctx.agents?.get?.(sessionId) ?? null;
			if (!agent) return controlError("session-missing", "会话没有在线 agent", { sessionId });
			if (typeof agent.cancel !== "function") {
				controlDegraded.set("stop", "agent.cancel 不可用");
				return controlError("degraded", "agent.cancel 不可用", { feature: "stop" });
			}
			controlInflight.set(sessionId, { causeId: cause.id, requestId, at, atMs: nowMs, expiresAtMs: nowMs + CONTROL_INFLIGHT_TTL_MS });
			try {
				const maybePromise = agent.cancel({ kind: "hook", reason: cause.hookReason }, { keepInbox: true });
				if (maybePromise && typeof maybePromise.then === "function") maybePromise.then(() => {}, (err) => { void appendDiag({ event: "control.cancel-reject", sessionId: shortSession(sessionId), error: String(err?.message ?? err).slice(0, 160) }); });
			} catch (err) {
				controlInflight.delete(sessionId);
				return controlError("cancel-failed", `agent.cancel 失败: ${String(err?.message ?? err).slice(0, 120)}`, { sessionId, causeId: cause.id });
			}
			const result = { ok: true, sessionId, causeId: cause.id, owner: cause.owner, hookReason: cause.hookReason, requestId, already: false };
			controlStopCache.set(requestId, result);
			trimInsertionMap(controlStopCache, 200);
			controlDegraded.delete("stop");
			emitControl("stop.requested", { sessionId, causeId: cause.id, owner: cause.owner, hookReason: cause.hookReason, requestId, turn: turn ?? null, step: step ?? null });
			void appendDiag({ event: "control.stop", sessionId: shortSession(sessionId), causeId: cause.id, owner: cause.owner, hookReason: cause.hookReason, requestId });
			return result;
		} catch (err) {
			return controlError("internal", String(err?.message ?? err).slice(0, 160));
		}
	}
	async function requestContinuationInternal(causeId, owner, req) {
		try {
			const rc = resolveOwnerCause(causeId, owner);
			if (rc.error) return rc.error;
			const cause = rc.cause;
			const v = validateContinuationRequest(req);
			if (!v.ok) return controlError("invalid-request", v.errors.join("；"), { errors: v.errors });
			const { sessionId, when, userApproved, handoff } = v.value;
			if (cause.continuation === "never") return controlError("continuation-not-allowed", `强停原因 ${cause.id} 不允许续跑`);
			if (cause.continuation === "user-only" && userApproved !== true) return controlError("user-consent-required", "该强停原因需 userApproved=true（用户明确同意）才可续跑");
			const requestId = v.value.requestId || `cont-${randomUUID()}`;
			const at = new Date().toISOString();
			const atMs = Date.now();
			const sched = await withControl(async () => {
				if (!controlJournalLoaded) await loadControlJournal();
				const prevReq = controlRequests.get(requestId);
				if (prevReq) {
					if (prevReq.sessionId !== sessionId || prevReq.causeId !== cause.id) return { error: controlError("request-id-conflict", "requestId 已用于其它请求", { requestId }) };
					return { replay: prevReq };
				}
				for (const e of controlEntries.values()) {
					if (e.requestId === requestId) {
						if (e.sessionId !== sessionId || e.causeId !== cause.id) return { error: controlError("request-id-conflict", "requestId 已用于其它请求", { requestId }) };
						return { replay: { requestId, sessionId, causeId: cause.id, when: e.when, state: e.phase, reason: null, attempts: e.attempts }, pending: true };
					}
				}
				const cur = controlEntries.get(sessionId);
				if (cur) {
					if (cur.phase === "resuming") return { error: controlError("continuation-in-progress", "该会话的续跑正在进行中", { requestId: cur.requestId, causeId: cur.causeId }) };
					const curCause = controlCauses.get(cur.causeId);
					const outranks = curCause ? compareRank({ id: cause.id, priority: cause.priority }, { id: curCause.id, priority: curCause.priority }) < 0 : true;
					if (!outranks) return { error: controlError("continuation-pending", `该会话已有待处理续跑（${cur.causeId} / ${cur.requestId}）`, { requestId: cur.requestId, causeId: cur.causeId }) };
					controlEntries.delete(sessionId);
					const oldRec = { requestId: cur.requestId, kind: "continuation", causeId: cur.causeId, sessionId, when: cur.when, state: "cancelled", reason: `replaced-by:${cause.id}`, attempts: cur.attempts, at, atMs };
					controlRequests.set(cur.requestId, oldRec);
					trimInsertionMap(controlRequests, CONTROL_HISTORY_MAX);
					emitControl("continuation.cancelled", { requestId: cur.requestId, sessionId, causeId: cur.causeId, reason: oldRec.reason });
					void appendDiag({ event: "control.continuation-cancelled", sessionId: shortSession(sessionId), causeId: cur.causeId, requestId: cur.requestId, reason: oldRec.reason });
				}
				const winner = controlPreemptedBy(sessionId, { id: cause.id, priority: cause.priority }, { at }, cause.id);
				if (winner) return { error: controlError("yielded", `更高优先级机制正在接管该会话: ${winner.id}`, { winner }) };
				const lastStop = controlStops.get(sessionId) ?? null;
				const killAtMs = lastStop ? (Date.parse(lastStop.at) || atMs) : null;
				const entry = {
					requestId, sessionId, causeId: cause.id, owner: cause.owner, when, handoff: handoff ?? null, userApproved: userApproved === true,
					phase: "pending", attempts: 0, requestedAt: at, requestedAtMs: atMs,
					exitSeq: lastStop && Number.isInteger(lastStop.seq) ? lastStop.seq : null, killAtMs, lastError: null,
				};
				controlEntries.set(sessionId, entry);
				trimInsertionMap(controlEntries, CONTROL_ENTRIES_MAX);
				const wrote = await writeControlJournal();
				if (!wrote) {
					controlEntries.delete(sessionId);
					return { error: controlError("degraded", "续跑状态写入失败（journal 不可写）", { feature: "journal", reason: controlDegraded.get("journal") ?? null }) };
				}
				emitControl("continuation.scheduled", { requestId, sessionId, causeId: cause.id, when, userApproved: userApproved === true });
				void appendDiag({ event: "control.continuation-scheduled", sessionId: shortSession(sessionId), causeId: cause.id, requestId, when });
				return { entry };
			});
			if (sched.error) return sched.error;
			if (sched.replay) {
				const r = sched.replay;
				if (r.state === "resumed" || r.state === "scheduled" || r.state === "pending" || r.state === "resuming") return { ok: true, requestId: r.requestId, sessionId: r.sessionId, causeId: r.causeId, when: r.when ?? when, state: r.state, already: true };
				return controlError(r.reason || r.state, `该续跑请求已结束（${r.state}${r.reason ? `: ${r.reason}` : ""}）`, { requestId: r.requestId, sessionId: r.sessionId, causeId: r.causeId, state: r.state, reason: r.reason ?? null, already: true });
			}
			const entry = sched.entry;
			if (when !== "now") return { ok: true, requestId, sessionId, causeId: cause.id, when, state: "scheduled", already: false };
			const res = await controlResumeOne(entry);
			if (res.outcome === "resumed") return { ok: true, requestId, sessionId, causeId: cause.id, when, state: "resumed", already: false };
			if (res.outcome === "skipped") return controlError(res.reason || "not-eligible", `续跑被跳过: ${res.reason || "not-eligible"}`, { requestId, sessionId, causeId: cause.id, state: "skipped", reason: res.reason ?? null });
			if (res.outcome === "failed") return controlError("resume-failed", `续跑失败: ${res.reason || "unknown"}`, { requestId, sessionId, causeId: cause.id, state: "failed", reason: res.reason ?? null, attempts: res.attempts ?? null });
			if (res.outcome === "gone") return controlError("cancelled", "续跑条目已被取消或替换", { requestId, sessionId, causeId: cause.id });
			return { ok: true, requestId, sessionId, causeId: cause.id, when, state: "pending", retry: true, reason: res.reason ?? null, already: false };
		} catch (err) {
			return controlError("internal", String(err?.message ?? err).slice(0, 160));
		}
	}
	async function cancelContinuationInternal(causeId, owner, req) {
		try {
			const rc = resolveOwnerCause(causeId, owner);
			if (rc.error) return rc.error;
			const cause = rc.cause;
			const v = validateCancelRequest(req);
			if (!v.ok) return controlError("invalid-request", v.errors.join("；"), { errors: v.errors });
			const { sessionId, requestId } = v.value;
			const out = await withControl(async () => {
				if (!controlJournalLoaded) await loadControlJournal();
				let entry = null;
				if (requestId) {
					for (const e of controlEntries.values()) if (e.requestId === requestId) { entry = e; break; }
				}
				if (!entry && sessionId) entry = controlEntries.get(sessionId) ?? null;
				if (!entry) {
					const rec = requestId ? controlRequests.get(requestId) : null;
					if (rec) {
						if (rec.causeId !== cause.id || (sessionId && rec.sessionId !== sessionId)) return { error: controlError("not-found", "该请求不属于此强停原因或会话") };
						if (rec.state === "cancelled") return { result: { ok: true, already: true, requestId: rec.requestId, sessionId: rec.sessionId, causeId: rec.causeId, cancelled: true } };
						return { error: controlError("already-final", `该续跑请求已结束（${rec.state}）`, { state: rec.state, reason: rec.reason ?? null }) };
					}
					return { error: controlError("not-found", "没有可取消的待处理续跑") };
				}
				if (entry.causeId !== cause.id) return { error: controlError("not-owner", "只能取消本插件发起的续跑") };
				if (requestId && entry.requestId !== requestId) return { error: controlError("not-found", "requestId 与待处理续跑不匹配") };
				if (entry.phase === "resuming") return { error: controlError("in-progress", "续跑进行中，无法取消") };
				const at = new Date().toISOString();
				controlEntries.delete(entry.sessionId);
				const rec = { requestId: entry.requestId, kind: "continuation", causeId: entry.causeId, sessionId: entry.sessionId, when: entry.when, state: "cancelled", reason: "cancelled-by-owner", attempts: entry.attempts, at, atMs: Date.now() };
				controlRequests.set(entry.requestId, rec);
				trimInsertionMap(controlRequests, CONTROL_HISTORY_MAX);
				await writeControlJournal();
				emitControl("continuation.cancelled", { requestId: entry.requestId, sessionId: entry.sessionId, causeId: entry.causeId, reason: rec.reason });
				void appendDiag({ event: "control.continuation-cancelled", sessionId: shortSession(entry.sessionId), causeId: entry.causeId, requestId: entry.requestId, reason: rec.reason });
				return { result: { ok: true, requestId: entry.requestId, sessionId: entry.sessionId, causeId: entry.causeId, cancelled: true, already: false } };
			});
			if (out.error) return out.error;
			return out.result;
		} catch (err) {
			return controlError("internal", String(err?.message ?? err).slice(0, 160));
		}
	}
	async function finalizeControlEntry(entry, state, reason = null) {
		const at = new Date().toISOString();
		await withControl(async () => {
			if (!controlJournalLoaded) await loadControlJournal();
			const cur = controlEntries.get(entry.sessionId);
			if (cur && cur.requestId === entry.requestId) controlEntries.delete(entry.sessionId);
			const rec = { requestId: entry.requestId, kind: "continuation", causeId: entry.causeId, sessionId: entry.sessionId, when: entry.when ?? "offpeak", state, reason: reason ? String(reason).slice(0, 200) : null, attempts: Number.isInteger(entry.attempts) ? entry.attempts : 0, at, atMs: Date.now() };
			controlRequests.set(entry.requestId, rec);
			trimInsertionMap(controlRequests, CONTROL_HISTORY_MAX);
			await writeControlJournal();
			emitControl(`continuation.${state}`, { requestId: entry.requestId, sessionId: entry.sessionId, causeId: entry.causeId, reason: rec.reason, attempts: rec.attempts });
			void appendDiag({ event: `control.continuation-${state}`, sessionId: shortSession(entry.sessionId), causeId: entry.causeId, requestId: entry.requestId, reason: rec.reason, attempts: rec.attempts });
		});
	}
	async function controlRetryOrFail(entry, reason, attemptsOverride = null) {
		const attempts = Number.isInteger(attemptsOverride) ? attemptsOverride : (entry.attempts ?? 0) + 1;
		const r = String(reason ?? "unknown").slice(0, 200);
		if (attempts >= CONTROL_MAX_ATTEMPTS) {
			await finalizeControlEntry({ ...entry, attempts }, "failed", r);
			return { outcome: "failed", reason: r, attempts };
		}
		let still = false;
		await withControl(async () => {
			if (!controlJournalLoaded) await loadControlJournal();
			const e = controlEntries.get(entry.sessionId);
			if (!e || e.requestId !== entry.requestId) return;
			e.phase = "pending";
			e.attempts = attempts;
			e.lastError = r;
			await writeControlJournal();
			still = true;
			emitControl("continuation.retry", { requestId: e.requestId, sessionId: e.sessionId, causeId: e.causeId, reason: r, attempts });
			void appendDiag({ event: "control.continuation-retry", sessionId: shortSession(e.sessionId), causeId: e.causeId, requestId: e.requestId, reason: r, attempts });
		});
		if (!still) return { outcome: "gone", reason: "entry-gone" };
		return { outcome: "retry", reason: r, attempts };
	}
	/** 公共重续单条：只续被登记强停原因杀死的会话（不新建会话）；失败有限重试并可见。 */
	async function controlResumeOne(rawEntry, { taskState = null } = {}) {
		const entry = { ...rawEntry };
		const sid = entry.sessionId;
		const cause = controlCauses.get(entry.causeId);
		if (!cause) {
			await finalizeControlEntry(entry, "skipped", "cause-unregistered");
			return { outcome: "skipped", reason: "cause-unregistered" };
		}
		if (cause.continuation === "never" || (cause.continuation === "user-only" && entry.userApproved !== true)) {
			await finalizeControlEntry(entry, "skipped", "continuation-not-allowed");
			return { outcome: "skipped", reason: "continuation-not-allowed" };
		}
		const pre = controlPreemptedBy(sid, { id: cause.id, priority: cause.priority }, { at: new Date().toISOString() }, cause.id);
		if (pre) {
			await finalizeControlEntry(entry, "skipped", `preempted-by:${pre.id}`);
			return { outcome: "skipped", reason: `preempted-by:${pre.id}` };
		}
		const cur = controlEntries.get(sid);
		if (!cur || cur.requestId !== entry.requestId) return { outcome: "gone", reason: "entry-gone" };
		let agent = ctx.agents?.get?.(sid) ?? null;
		if (!agent) {
			if (!capOk("agents") || typeof ctx.agents?.resume !== "function") {
				controlDegraded.set("continuation", "ctx.agents.resume 不可用");
				return await controlRetryOrFail(entry, "resume-unavailable");
			}
			try { agent = await resumeSessionAgent(sid); } catch { agent = null; }
		}
		if (!agent) {
			await finalizeControlEntry(entry, "skipped", "session-missing");
			return { outcome: "skipped", reason: "session-missing" };
		}
		const events = readSessionEvents(agent.session);
		if (events === null) return await controlRetryOrFail(entry, "session-log-unreadable");
		let lastTurnEndEvent = null;
		for (let i = events.length - 1; i >= 0; i--) { if (events[i]?.type === "turn/end") { lastTurnEndEvent = events[i]; break; } }
		// 已布置交接任务（只认 agent 工具创建、非 draft、强停之后窗口内）⇒ 不重复续跑。
		// 窗口起点优先取会话日志里强停 turn/end 的真实事件时间，其次观测时间，最后请求时间。
		let ts = taskState;
		if (!ts) { try { ts = await readState(); } catch { ts = null; } }
		const tasks = Array.isArray(ts?.tasks) ? ts.tasks : [];
		const killWindowStartMs = Number.isFinite(Number(lastTurnEndEvent?.time))
			? Number(lastTurnEndEvent.time)
			: (Number.isFinite(entry.killAtMs) ? entry.killAtMs : entry.requestedAtMs);
		if (tasks.some((t) => isHandoffScheduledBySession(t, sid, killWindowStartMs))) {
			await finalizeControlEntry(entry, "skipped", "handoff-task");
			return { outcome: "skipped", reason: "handoff-task" };
		}
		const lastTurnEnd = lastTurnEndEvent?.data?.reason;
		const exitSeq = Number.isInteger(entry.exitSeq) ? entry.exitSeq : (Number.isInteger(lastTurnEndEvent?.seq) ? lastTurnEndEvent.seq : null);
		const fallbackMs = Number.isFinite(entry.killAtMs) ? entry.killAtMs : entry.requestedAtMs;
		const afterExit = (e) => {
			if (exitSeq !== null && Number.isInteger(e?.seq)) return e.seq > exitSeq;
			if (Number.isFinite(fallbackMs) && Number.isFinite(Number(e?.time))) return Number(e.time) > fallbackMs;
			return false;
		};
		const hasNewTurnAfterExit = events.some((e) => e?.type === "turn/start" && afterExit(e));
		const sources = new Set();
		for (const e of events) { if (e?.type === "user/message" && afterExit(e) && typeof e?.data?.source?.kind === "string") sources.add(e.data.source.kind); }
		const inboxPending = !!(agent.inbox && ((Array.isArray(agent.inbox.nextTurn) && agent.inbox.nextTurn.length > 0) || (Array.isArray(agent.inbox.nextStep) && agent.inbox.nextStep.length > 0) || agent.inbox.hasPending === true));
		const decision = evaluateResume({
			lastTurnEnd,
			killReason: cause.hookReason,
			handoffTask: false,
			nativeResume: sources.has("session-auto-resume"),
			restartContinuation: sources.has("restart-continuation"),
			ownContinuation: sources.has("offpeak-continuation") || sources.has(CONTROL_CONTINUATION_KIND),
			newTurnAfterExit: hasNewTurnAfterExit,
			agentRunning: agent.status === "running",
			inboxPending,
			sessionMissing: false,
			featureEnabled: true,
		});
		if (!decision.resume) {
			const reason = decision.reason || "not-eligible";
			await finalizeControlEntry(entry, "skipped", reason);
			return { outcome: "skipped", reason };
		}
		// 公共重续只接「被本次登记的强停原因杀死的会话」；error/max-tokens 的内部续跑仍归 step-budget 自己。
		if (decision.exitClass !== "killed-by-budget") {
			await finalizeControlEntry(entry, "skipped", "not-killed");
			return { outcome: "skipped", reason: "not-killed" };
		}
		const attempts = (entry.attempts ?? 0) + 1;
		let marked = false;
		await withControl(async () => {
			if (!controlJournalLoaded) await loadControlJournal();
			const e = controlEntries.get(sid);
			if (!e || e.requestId !== entry.requestId) return;
			e.phase = "resuming";
			e.attempts = attempts;
			e.exitSeq = exitSeq;
			e.lastError = null;
			await writeControlJournal();
			marked = true;
		});
		if (!marked) return { outcome: "gone", reason: "entry-gone" };
		emitControl("continuation.started", { requestId: entry.requestId, sessionId: sid, causeId: cause.id, attempts });
		void appendDiag({ event: "control.continuation-started", sessionId: shortSession(sid), causeId: cause.id, requestId: entry.requestId, attempts });
		let msg;
		try {
			msg = createUserMessage({
				content: [{ type: "text", text: buildControlContinuationText({ causeLabel: cause.label, handoff: entry.handoff ?? null }) }],
				source: { kind: CONTROL_CONTINUATION_KIND, form: "notice", summary: `${CONTROL_CONTINUATION_SUMMARY_PREFIX} · ${cause.label}` },
			});
		} catch (err) {
			return await controlRetryOrFail({ ...entry, attempts }, `message-build-failed:${String(err?.message ?? err).slice(0, 80)}`, attempts);
		}
		try { agent.followup(msg); }
		catch (err) { return await controlRetryOrFail({ ...entry, attempts }, String(err?.message ?? err), attempts); }
		controlDegraded.delete("continuation");
		await finalizeControlEntry({ ...entry, attempts }, "resumed", null);
		return { outcome: "resumed", attempts };
	}
	async function controlOnTurnStart(sessionId, event) {
		if (!controlReady) return;
		try {
			await withControl(async () => {
				if (!controlJournalLoaded) await loadControlJournal();
				const e = controlEntries.get(sessionId);
				if (!e || e.phase !== "pending") return; // resuming=本功能自己的续跑回合，不取消
				controlEntries.delete(sessionId);
				const rec = { requestId: e.requestId, kind: "continuation", causeId: e.causeId, sessionId, when: e.when, state: "skipped", reason: "new-activity", attempts: e.attempts, at: new Date().toISOString(), atMs: Date.now() };
				controlRequests.set(e.requestId, rec);
				trimInsertionMap(controlRequests, CONTROL_HISTORY_MAX);
				await writeControlJournal();
				emitControl("continuation.skipped", { requestId: rec.requestId, sessionId, causeId: rec.causeId, reason: rec.reason, attempts: rec.attempts });
				void appendDiag({ event: "control.continuation-skipped", sessionId: shortSession(sessionId), causeId: rec.causeId, requestId: rec.requestId, reason: rec.reason });
			});
		} catch (err) {
			void appendDiag({ event: "control.turn-start-error", error: String(err?.message ?? err).slice(0, 160) });
		}
	}
	async function controlOnTurnEnd(sessionId, event) {
		if (!controlReady) return;
		try {
			await withControl(async () => {
				if (!controlJournalLoaded) await loadControlJournal();
				controlInflight.delete(sessionId);
				const reason = event?.data?.reason;
				const cause = findRegisteredKillCause(reason, [...controlCauses.values()]);
				if (!cause) return;
				const rec = {
					sessionId, causeId: cause.id, owner: cause.owner, hookReason: cause.hookReason,
					turn: Number.isInteger(event?.data?.turn) ? event.data.turn : null,
					at: new Date().toISOString(),
					seq: Number.isInteger(event?.seq) ? event.seq : null,
					exitClass: "killed-by-hook",
				};
				controlStops.set(sessionId, rec);
				trimInsertionMap(controlStops, CONTROL_STOPS_MAX);
				await writeControlJournal();
				emitControl("stop.observed", { ...rec });
				void appendDiag({ event: "control.stop-observed", sessionId: shortSession(sessionId), causeId: cause.id, owner: cause.owner, hookReason: cause.hookReason, turn: rec.turn, seq: rec.seq });
			});
		} catch (err) {
			void appendDiag({ event: "control.turn-end-error", error: String(err?.message ?? err).slice(0, 160) });
		}
	}
	async function controlTick({ peakEff } = {}) {
		if (!controlReady) return;
		try {
			const nowMs = Date.now();
			for (const [sid, inf] of controlInflight) {
				if (nowMs >= inf.expiresAtMs) { controlInflight.delete(sid); void appendDiag({ event: "control.stop-inflight-expired", sessionId: shortSession(sid), causeId: inf.causeId }); }
			}
			if (!controlJournalLoaded) await loadControlJournal();
			const snapshot = [...controlEntries.values()].filter((e) => e.phase === "pending").map((e) => ({ ...e }));
			if (!snapshot.length) return;
			let taskState = null;
			try { taskState = await readState(); } catch { taskState = null; }
			for (const entry of snapshot) {
				// offpeak 条目只在低谷处理；now 条目（用户同意后立即续跑）失败重试不受时段限制（每次重跑仍重验资格）
				if (entry.when !== "now" && peakEff !== false) continue;
				try { await controlResumeOne(entry, { taskState }); }
				catch (err) { await controlRetryOrFail(entry, String(err?.message ?? err).slice(0, 160)).catch(() => {}); }
			}
		} catch (err) {
			void appendDiag({ event: "control.tick-error", error: String(err?.message ?? err).slice(0, 160) });
		}
	}
	async function getSessionStateInternal(sessionId) {
		try {
			if (typeof sessionId !== "string" || !sessionId.trim()) return controlError("invalid-request", "sessionId 必填");
			const sid = sessionId.trim();
			if (!controlJournalLoaded) await loadControlJournal();
			const nowMs = Date.now();
			for (const [sid2, inf] of controlInflight) { if (nowMs >= inf.expiresAtMs) controlInflight.delete(sid2); }
			const at = new Date(nowMs).toISOString();
			const claims = controlClaims({ sessionId: sid, at });
			const entry = controlEntries.get(sid) ?? null;
			let lastContinuation = null;
			for (const rec of controlRequests.values()) {
				if (rec.kind === "continuation" && rec.sessionId === sid && (!lastContinuation || (rec.atMs ?? 0) >= (lastContinuation.atMs ?? 0))) lastContinuation = rec;
			}
			const inf = controlInflight.get(sid) ?? null;
			const sb = stepBudgetEntries.get(sid) ?? null;
			const pw = pauseWaiters.get(sid) ?? null;
			return {
				ok: true,
				apiVersion: CONTROL_API_VERSION,
				sessionId: sid,
				lastStop: controlStops.get(sid) ?? null,
				activeClaims: claims,
				continuation: entry ? {
					requestId: entry.requestId, causeId: entry.causeId, when: entry.when, phase: entry.phase, attempts: entry.attempts,
					lastError: entry.lastError, requestedAt: entry.requestedAt, userApproved: entry.userApproved, handoff: entry.handoff,
				} : null,
				lastContinuation: lastContinuation ? {
					requestId: lastContinuation.requestId, causeId: lastContinuation.causeId, when: lastContinuation.when, state: lastContinuation.state,
					reason: lastContinuation.reason, attempts: lastContinuation.attempts, at: lastContinuation.at,
				} : null,
				stopInFlight: inf ? { causeId: inf.causeId, requestId: inf.requestId, at: inf.at } : null,
				pause: pw && !pw.released ? { paused: true, since: pw.since, turn: pw.turn, step: pw.step, nextOffpeakAt: pw.nextOffpeakAt, mode: pw.mode } : { paused: false },
				stepBudget: sb ? {
					phase: sb.phase, stepsUsed: sb.stepsUsed, allowedSteps: sb.allowedSteps, graceSteps: sb.graceSteps,
					windowKey: sb.windowKey, triggeredAt: sb.triggeredAt, resumeAttempts: sb.resumeAttempts, lastError: sb.lastError ?? null,
				} : null,
			};
		} catch (err) {
			return controlError("internal", String(err?.message ?? err).slice(0, 160));
		}
	}
	async function getStatusInternal() {
		try {
			let mode = null;
			try { mode = await readMode(); } catch { mode = null; }
			const degraded = [];
			const addDeg = (feature, reason) => { if (reason) degraded.push({ feature, reason: String(reason).slice(0, 200) }); };
			if (pauseGateReason) addDeg("pause", pauseGateReason);
			const sbProb = stepBudgetProblemText?.();
			if (sbProb) addDeg("stepBudget", sbProb);
			if (!capOk("agents")) addDeg("agents", "agents 能力缺失（get/list/resume 不完整）");
			if (storage.mode !== "sqlite") addDeg("storage", storage.note || storage.error || storage.mode);
			for (const [f, r] of controlDegraded) addDeg(f, r);
			const causes = [...controlCauses.values()].map(publicCause).sort(compareRank);
			const pending = [...controlEntries.values()].filter((e) => e.phase === "pending" || e.phase === "resuming");
			return {
				ok: true,
				apiVersion: CONTROL_API_VERSION,
				plugin: { name: "dsh-taskqueue", version: PLUGIN_VERSION },
				priorityTiers: { ...CONTROL_PRIORITY_TIERS },
				causes,
				mechanisms: {
					pause: { installed: pauseGateReason === null, enabled: mode?.pause === true },
					stepBudget: { installed: stepBudgetInstalled(), enabled: mode?.stepBudgetEnabled === true },
					stepBudgetResume: { installed: capOk("agents") },
					stop: { cancelAvailable: typeof ctx.agents?.get === "function" },
					continuation: { resumeAvailable: capOk("agents") && typeof ctx.agents?.resume === "function", maxAttempts: CONTROL_MAX_ATTEMPTS },
				},
				pendingContinuations: pending.map((e) => ({ requestId: e.requestId, sessionId: e.sessionId, causeId: e.causeId, when: e.when, phase: e.phase, attempts: e.attempts })),
				degraded,
				subscribers: controlSubscribers.size,
				journal: { schemaVersion: CONTROL_SCHEMA_VERSION, loaded: controlJournalLoaded, problem: controlJournalProblem },
			};
		} catch (err) {
			return controlError("internal", String(err?.message ?? err).slice(0, 160));
		}
	}
	const controlService = {
		apiVersion: CONTROL_API_VERSION,
		priorityTiers: { ...CONTROL_PRIORITY_TIERS },
		registerStopCause: (spec) => {
			try { return registerStopCauseInternal(spec, { builtin: false }); }
			catch (err) { return controlError("internal", String(err?.message ?? err).slice(0, 160)); }
		},
		listStopCauses: () => {
			try {
				return { ok: true, apiVersion: CONTROL_API_VERSION, causes: [...controlCauses.values()].map(publicCause).sort(compareRank), priorityTiers: { ...CONTROL_PRIORITY_TIERS } };
			} catch (err) { return controlError("internal", String(err?.message ?? err).slice(0, 160)); }
		},
		getStatus: () => getStatusInternal(),
		getSessionState: (sessionId) => getSessionStateInternal(sessionId),
		subscribe: (listener) => {
			if (typeof listener !== "function") return controlError("invalid-request", "listener 需为函数");
			controlSubscribers.add(listener);
			let active = true;
			return {
				ok: true,
				unsubscribe: () => {
					const removed = active ? controlSubscribers.delete(listener) : false;
					active = false;
					return { ok: true, removed };
				},
			};
		},
	};
	// 内置强停原因（step-budget 用同一 hook reason；供查询与优先级比较）
	registerStopCauseInternal({
		id: CONTROL_BUILTIN_CAUSE_ID,
		owner: CONTROL_BUILTIN_OWNER,
		hookReason: STEP_BUDGET_KILL_REASON,
		label: "错峰步数宽限",
		priority: CONTROL_PRIORITY_TIERS.stepBudget,
		continuation: "auto",
	}, { builtin: true });
	try { await loadControlJournal(); }
	catch (err) { controlJournalProblem = `读取异常: ${String(err?.message ?? err).slice(0, 120)}`; controlDegraded.set("journal", controlJournalProblem); }
	controlReady = true;
	if (typeof ctx.provide === "function") {
		try { ctx.provide("taskqueueControl", controlService); }
		catch (err) {
			const reason = String(err?.message ?? err).slice(0, 120);
			controlDegraded.set("service", reason);
			ctx.logger?.warn?.(`dsh-taskqueue: taskqueueControl 服务注册失败: ${reason}`);
			reportDegraded?.("taskqueueControl", `taskqueueControl 服务注册失败：${reason}`);
		}
	} else {
		controlDegraded.set("service", "ctx.provide 不可用");
		ctx.logger?.warn?.("dsh-taskqueue: ctx.provide 不可用 ⇒ taskqueueControl 服务未注册（其余功能照旧）");
		reportDegraded?.("taskqueueControl", "taskqueueControl 服务未注册：ctx.provide 不可用");
	}
	void appendDiag({ event: "control.ready", apiVersion: CONTROL_API_VERSION, causes: controlCauses.size, journalLoaded: controlJournalLoaded, journalProblem: controlJournalProblem });

	/**
	 * 闸门评估 (返回即"可以放行"): 触发条件见文首冻结契约。
	 * 任一条件不满足 ⇒ 记 skip diag 并立即返回 (调用方随即 next())。
	 * v0.21.0: 返回非空 = 步数宽限接管（{messages} 放行并注入；{kill} 到边界杀）；null = 走暂停/常规放行。
	 */
	async function pauseGate(payload) {
		if (fiberRuntime.isAborted()) return null;
		const sessionId = payload?.agent?.session?.id ? String(payload.agent.session.id) : null;
		const step = Number(payload?.step) || 1;
		const turn = Number(payload?.turn) || 0;
		const messages = payload?.messages;
		const mode0 = await readMode();
		const windowsNow = await resolveWindows();
		// 时段边界自动管理 (每 epoch 一次; 未跨边界返回 null ⇒ 沿用现值)
		// P6.3: 加**超时兜底** —— 策略要读窗口/写盘, 绝不允许把闸门(进而 next())拖住; 超时即沿用现值并记诊断
		let policy = null;
		try {
			policy = await Promise.race([
				syncPausePolicy(),
				new Promise((r) => { const t = setTimeout(() => r("timeout"), 2500); t?.unref?.(); })
			]);
		} catch { policy = null; }
		if (policy === "timeout") void appendDiag({ event: "pause.policy-timeout", sessionId: shortSession(sessionId) });
		const mode = (policy && policy !== "timeout") ? policy : mode0;
		// v0.11.0: 时段判定库未接入 ⇒ 如实记一条 (时段按"保守高峰"; 绝不静默失效)
		const ctHealth = costTierHealth();
		if (!ctHealth.loaded) void appendDiag({ event: "pause.cost-tier-unavailable", reason: ctHealth.reason ?? "not-warmed", sessionId: shortSession(sessionId) });
		const now = new Date();
		const peakNow = peakAtMs(mode, windowsNow, now.getTime());
		let nextAt = null, synthetic = false;
		if (peakNow) {
			const r = effectiveNextOffpeak(mode, windowsNow, now);
			nextAt = r.at; synthetic = r.synthetic;
		}
		// v0.21.0: 步数宽限优先评估（active 计步/释放；本应暂停时改为启动预算并放行）
		const sb = await stepBudgetPreStep({ payload, sessionId, step, turn, messages, mode, peakNow, nextAt, now, windowKey: windowKey(windowsNow, now) });
		if (sb) return sb;
		// v0.10.0 真并列: **不再要求 enabled** —— 错峰出行关着时"自动暂停"照样生效
		if (mode.pause === false) return diagSkip(sessionId, "pause-off");
		if (sessionId && mode.pauseExempt?.[sessionId]) return diagSkip(sessionId, "pause-exempt");
		if (sessionId && mode.exempt?.[sessionId]) return diagSkip(sessionId, "exempt");
		if (sessionId && pauseTurnAllow.has(`${sessionId}:${turn}`)) return diagSkip(sessionId, "turn-allowed");
		if (step < 2) return diagSkip(sessionId, "step1");                                  // 规则①: 第一步永不拦
		if (!Array.isArray(messages) || messages.length !== 0) return diagSkip(sessionId, "has-messages"); // 规则①: 本步有消息不拦
		if (peakNow) {
			// 高峰中停: 等低谷 (debug=peak 时合成"模拟低谷边界"); 距低谷不足 5min ⇒ 不暂停
			if (!nextAt || nextAt.getTime() - now.getTime() < PAUSE_MIN_LEAD_MS) return diagSkip(sessionId, "min-lead");
		}
		// v0.24.0 taskqueueControl 优先级裁决：更高优先级 claim（如 line-guard 硬线）生效 ⇒ 本步不暂停，
		// 让 next() 放过去由该机制自己的 pre-step 走询问/强停（修 VM P9「暂停闸门先挡、硬线不优先」）。
		if (sessionId) {
			const preempt = controlPreemptedBy(sessionId, { id: CONTROL_PEAK_PAUSE_ID, priority: CONTROL_PRIORITY_TIERS.peakPause }, { turn, step, at: now.toISOString() });
			if (preempt) return diagSkip(sessionId, `preempted-by:${preempt.id}`);
		}
		// 平峰手动暂停: **立刻停**, 无 min-lead、不等低谷, 提问卡是唯一放行路径
		await waitForPause({ sessionId, agent: payload?.agent ?? null, session: payload?.agent?.session ?? null, step, turn, signal: payload?.signal, nextAt, synthetic, degraded: !ctHealth.loaded, mode: peakNow ? "peak" : "offpeak", windowsNow });
		return null;
	}

	/** RPC 统一返回体: 注入闸门自检结果 (坑 19: 闭包变量必须显式传参, 不用模块级 helper 读闭包) */
	const modeOut = (mode, windows) => modeValue(mode, windows, windowSource, pauseSummary(), pauseGateReason === null, stepBudgetSummary());

	// 安装自检 (路径级降级): pre-step 订不上 ⇒ **只停用"高峰暂停"这一条路径**, 其余功能照旧。
	try {
		if (typeof ctx.on !== "function") throw new Error("ctx.on 不可用");
		// ⚠️ 必须带 { global: true }: cordis dispatch 对非 global 订阅做**作用域过滤** ⇒ 本插件作用域外的
		// agent(pre-step 属于 agent 自己的作用域) 事件根本不会到达本 handler —— 表现为"闸门装上了但从不触发"
		// (VM 真机实测: turn 跑完也无任何 pause.* diag)。本插件既有观察者(session/event、inbox/claimed)同法。
		ctx.on("agent/pre-step", async (payload, next) => {
			let sbPlan = null;
			try {
				if (!pauseGateReason) sbPlan = await pauseGate(payload);
			} catch (err) {
				// 规则② fail-open: 闸门内任何异常立即放行 (绝不阻塞、绝不吞消息)
				void appendDiag({ event: "pause.skip", reason: "error", error: String(err?.message ?? err) });
				sbPlan = null;
			}
			// P6: 释放后必须"纯内存置位 + 立即 next()" —— next() 不得跨任何锁/网络/文件 IO
			// ★批一 b.6: 此处不再记 `pause.handoff.next`（原实现每个 step≥2 都记一条 ⇒ 每会话每步刷屏）；
			//   真实交接的 `pause.handoff.next` 已移到 releaseWaiter 释放点（只在等待者被放行时记一条）。
			const decision = await next(); // ⚠️ next() 恰好调用一次 (暂停/放行/预算三条路径都走这里)
			// v0.21.0 步数宽限：X+5 边界先拿到 decision 再 cancel（保留 reject 语义；不进入模型调用）
			if (sbPlan && sbPlan.kill) {
				if (decision && decision.kind === "enter") {
					try {
						if (typeof payload?.agent?.cancel !== "function") throw new Error("agent.cancel 不可用");
						payload.agent.cancel({ kind: "hook", reason: STEP_BUDGET_KILL_REASON }, { keepInbox: true });
					} catch (err) {
						stepBudgetCancelProblem = String(err?.message ?? err);
						void appendDiag({ event: "step-budget.degraded", reason: "cancel-unavailable", error: String(err?.message ?? err) });
						await stepBudgetReleaseAll("cancel-unavailable").catch(() => {});
					}
				} else {
					await stepBudgetReleaseEntry(sbPlan.sessionId ?? null, "pre-step-reject").catch(() => {});
				}
				return decision;
			}
			// v0.21.0 插话：只在真实 enter 决策上追加，不被外层插件反包、不丢 claimed 用户消息
			if (sbPlan && Array.isArray(sbPlan.messages) && sbPlan.messages.length && decision && decision.kind === "enter") {
				return { ...decision, messages: [...(Array.isArray(decision.messages) ? decision.messages : []), ...sbPlan.messages] };
			}
			return decision;
		}, { global: true });
		ctx.effect(() => () => { if (pauseTimer) { clearInterval(pauseTimer); pauseTimer = null; } });
	} catch (err) {
		pauseGateReason = String(err?.message ?? err);
		void appendDiag({ event: "pause.install-failed", reason: pauseGateReason });
		ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 高峰暂停闸门未安装 — ${pauseGateReason} (仅暂停路径停用; 入队/派发/豁免等其余功能照旧)`);
	}
	// Fiber 卸载/重载：放行所有暂停等待者并停掉共享轮询器，避免 pre-step 悬挂在已卸载插件上。
	fiberRuntime.onAbort(() => {
		try { releaseAllForReason("plugin-unload"); } catch { /* 忽略 */ }
		if (pauseTimer) { clearInterval(pauseTimer); pauseTimer = null; }
	});
	// ================= v0.19.x（#423 第3项 C1）: 空 turn 转正 =================
	// 背景：blank 会话入队时 followup 确认消息，目的是让宿主落一次 `turn/start` 把会话从 blank 翻成
	//   正式会话（侧栏可见、不被 connectWorkspace 当「新会话」复用）。旧实现让该确认消息跑完整模型 turn，
	//   代价 ~29k tokens/次且把指令/技能/runtime/time 注入提前到入队时（实测 20 个样本 turn1 tool/call 全 0，
	//   没有提前读文件，纯浪费）。C1：同一确认消息仍 followup，但 pre-step 把它变成**空首步**——
	//   宿主 `ReactLoopAgent.turn()` 的 `phase.step === 0 && decision.messages.length === 0` 分支直接
	//   补 `turn/end(completed)`，不写 step/start、user/message、system/message、request/header，不调模型、不计费；
	//   派发首步再按正常 pre-step 重新生成指令/技能/runtime/time 注入。
	// 挂点：`{ global: true, prepend: true }`，且必须保证在**真实** pre-step 链最外层。⚠️ 2026-12-15 VM 实测：
	//   预设级插件 `@deepseek-ai/dsh-time-context` 由 preset-studio 按预设（assistant）在 taskqueue apply 之后才挂载、
	//   并以 prepend:true 注册；它会无条件给「空 decision」追加 time-context ⇒ 若它在 C1 外层，空 turn 会变
	//   「只有 time-context(+step 自动补 runtime-context) 的模型调用」。因此每次「本插件确认消息被 claim」（以及入队
	//   followup 前）都把本 handler **重新 prepend 到最前**（cordis 的 agent/inbox/claimed 在 preStep 内、waterfall
	//   解析 hooks 之前同步 emit ⇒ 可行）；再保留一个兜底：若外层仍有插件反抗，本 handler 只动纯确认批次，
	//   其它情况原样透传。**先 `await next()` 再覆盖**，保留归档门/子 agent 归档门/其它插件 reject 语义。
	// 语义：仅 `step===1` 且本批 claimed 含本插件确认消息时生效；纯确认 ⇒ 返回空 messages（丢弃本轮全部注入）；
	//   混合批次 ⇒ 只剔除确认消息，真实用户消息与注入全部保留；`next()` 异常/非 enter ⇒ fail-safe 回退原决策。
	//   注：0.2.2-rc.1 与 0.3.0-rc.1 宿主源码均有空首步分支（评估件 §3.1 行号）；更老宿主不在 engines 支持面。
	let emptyTurnDispose = null;
	const emptyTurnHandler = async (payload, next) => {
		const decision = await next();
		try {
			if (confirmMessageIds.size === 0) return decision;
			if (Number(payload?.step) !== 1) return decision;
			const claimed = Array.isArray(payload?.messages) ? payload.messages : [];
			if (claimed.length === 0) return decision;
			const { ours, rest, pure } = partitionConfirmBatch(claimed, confirmMessageIds);
			if (ours.length === 0) return decision;
			const taskIds = ours.map((m) => confirmMessageIds.get(m.id)?.taskId ?? null).filter((x) => x !== null);
			for (const m of ours) confirmMessageIds.delete(m.id);
			const sessionId = payload?.agent?.session?.id ? String(payload.agent.session.id) : null;
			if (decision.kind !== "enter") {
				// 归档门等 reject：保留原 decision（turn 以 blocked 收口，确认消息不落盘）；不冒充空 turn
				void appendDiag({ event: "enqueue.empty-turn.rejected", sessionId: shortSession(sessionId), taskIds, reason: String(decision.kind ?? "?") });
				return decision;
			}
			if (pure) {
				void appendDiag({ event: "enqueue.empty-turn", sessionId: shortSession(sessionId), taskIds, turn: payload?.turn ?? null });
				return { kind: "enter", messages: [] };
			}
			const oursIds = new Set(ours.map((m) => m.id));
			void appendDiag({ event: "enqueue.empty-turn.mixed", sessionId: shortSession(sessionId), taskIds, keptClaimed: rest.length });
			return { ...decision, messages: decision.messages.filter((m) => !(m && oursIds.has(m.id))) };
		} catch (err) {
			// 规则② fail-safe：本 handler 任何异常都不改变原决策（退回旧确认 turn），绝不吞消息/阻塞
			void appendDiag({ event: "enqueue.empty-turn.error", error: String(err?.message ?? err).slice(0, 160) });
			return decision;
		}
	};
	/** 把空 turn handler 重新 prepend 到 pre-step 链最前（频率：每确认消息 1 次 + 入队 1 次；低频）。
	 *  cordis prepend = unshift；重新注册前先 dispose 旧 hook，避免 hook 数组堆积。 */
	function promoteEmptyTurnHandler() {
		try {
			if (typeof emptyTurnDispose === "function") { try { emptyTurnDispose(); } catch { /* 旧 hook 已卸载 */ } }
			emptyTurnDispose = ctx.on("agent/pre-step", emptyTurnHandler, { global: true, prepend: true });
			return true;
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 空 turn 转正重排失败 — ${String(err?.message ?? err)}`);
			void appendDiag({ event: "enqueue.empty-turn.install-failed", reason: String(err?.message ?? err).slice(0, 160) });
			return false;
		}
	}
	try {
		if (typeof ctx.on !== "function") throw new Error("ctx.on 不可用");
		promoteEmptyTurnHandler();
		// claim 在 preStep 内、waterfall 解析 hooks 之前同步 emit ⇒ 此时重新 prepend 可确保本 handler 为最外层
		// （time-context 等预设级 prepend 插件晚于 taskqueue 挂载，必须在每次确认消息被 claim 时抢回最外层）。
		ctx.on("agent/inbox/claimed", (payload) => {
			try { const id = payload?.message?.id; if (id && confirmMessageIds.has(id)) promoteEmptyTurnHandler(); } catch { /* fail-safe */ }
		}, { global: true });
	} catch (err) {
		ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 空 turn 转正未安装 — ${String(err?.message ?? err)} (确认 turn 退回旧行为; 入队/派发其余功能照旧)`);
		void appendDiag({ event: "enqueue.empty-turn.install-failed", reason: String(err?.message ?? err).slice(0, 160) });
	}

	// ================= v0.23.0: 高峰期前置提示 (peak notice) =================
	// 用户 2026-12-21 口径：可配置文本；错峰出行开启 + 高峰期时，在「用户发出的第一个消息面前」发出；
	//   错峰出行关闭 ⇒ 不生效；错峰出行开启但本会话豁免（选择立即发送）⇒ 固定触发；
	//   默认不发送，用户设置了文本才发送。实现：在用户消息所在步骤的 pre-step 决策里，
	//   把一条 notice（source.form="notice"）插到首条 source.kind="user" 的消息之前 ⇒
	//   宿主会把它作为独立 user/message 落盘，GUI 以「上下文注入」行展示在用户气泡前，模型也能看到。
	//   · 只加消息、不唤醒/不 steer/不 followup/不改消息内容；next() 仍恰好一次。
	//   · 错峰出行关闭 / 平峰 / 文本为空 / 无用户消息 / 非 enter / abort ⇒ 原样透传。
	//   · 本会话是否豁免不影响判定（豁免=立即发送时最需要这句提醒；未豁免的普通高峰消息已在客户端入队，
	//     根本不会在高峰进入 pre-step；高峰派发的队列任务/附件直发等实际在高峰送达的路径照常命中）。
	//   · 放置在内层 ({global:true} 不 prepend)：空 turn C1（确认消息）在外层直接返回空 messages，
	//     不会把提示带进空 turn；仍在 next() 之后执行，异常只记 diag、绝不改变原 decision。
	try {
		if (typeof ctx.on !== "function") throw new Error("ctx.on 不可用");
		ctx.on("agent/pre-step", async (payload, next) => {
			const decision = await next();
			try {
				if (!decision || decision.kind !== "enter") return decision;
				if (payload?.signal?.aborted === true) return decision;
				const messages = Array.isArray(decision.messages) ? decision.messages : [];
				const userMsgs = messages.filter((m) => m && m.source && m.source.kind === "user");
				if (!userMsgs.length) return decision;
				// C1 确认消息：纯确认批次交给外层 emptyTurnHandler 置空；这里先跳过，避免无谓读配置
				if (userMsgs.every((m) => m && m.id && confirmMessageIds.has(m.id))) return decision;
				if (messages.some((m) => m && m.source && m.source.kind === PEAK_NOTICE_SOURCE_KIND)) return decision;
				// 先读文本：默认空串时不触发任何时段/网络判定（新功能未配置时零开销）
				let settingsRes = null;
				try { settingsRes = await readDispatchSettings(); } catch { settingsRes = null; }
				const rawText = settingsRes?.ok ? (settingsRes.settings?.peakNotice || "") : "";
				if (String(rawText).trim() === "") return decision;
				const mode = await readMode();
				if (!mode || mode.enabled !== true) return decision;
				const ws = await resolveWindows();
				const peak = effectivePeak(mode, ws, new Date());
				const plan = decidePeakNoticeInjection({
					decisionKind: decision.kind, messages,
					aborted: payload?.signal?.aborted === true,
					enabled: mode.enabled === true, peak,
					text: rawText,
					alreadyInjected: messages.some((m) => m && m.source && m.source.kind === PEAK_NOTICE_SOURCE_KIND)
				});
				if (!plan.inject) return decision;
				const steps = normalizeStepBudgetSteps(mode.stepBudgetSteps);
				const rendered = renderPeakNotice(rawText, { steps });
				if (!rendered) return decision;
				const notice = createUserMessage({
					content: [{ type: "text", text: rendered }],
					source: { kind: PEAK_NOTICE_SOURCE_KIND, form: "notice", summary: PEAK_NOTICE_SUMMARY }
				});
				const nextMessages = messages.slice();
				nextMessages.splice(plan.insertAt, 0, notice);
				const sessionId = payload?.agent?.session?.id ? String(payload.agent.session.id) : null;
				void appendDiag({ event: "peak-notice.inject", sessionId: shortSession(sessionId), turn: payload?.turn ?? null, step: payload?.step ?? null, chars: rendered.length, steps, debug: mode.debug });
				return { ...decision, messages: nextMessages };
			} catch (err) {
				// 规则② fail-safe：提示注入失败绝不阻断/改变原决策
				void appendDiag({ event: "peak-notice.error", error: String(err?.message ?? err).slice(0, 160) });
				return decision;
			}
		}, { global: true });
	} catch (err) {
		ctx.logger?.warn?.(`dsh-taskqueue: [fail-safe] 高峰期前置提示未安装 — ${String(err?.message ?? err)} (其余功能照旧)`);
		void appendDiag({ event: "peak-notice.install-failed", reason: String(err?.message ?? err).slice(0, 160) });
	}
	// 准入红线② (路径级 SKIPPED, 如实标注): 暂停闸门/提问卡/横幅/时段库的降级必须写进适配状态 note ——
	//   否则面板显示 OK 而"高峰暂停"这条路径其实是坏的 (= 禁止的"报 OK 而功能坏")。
	try {
		const uqOk = (() => { try { return typeof ctx.get?.("userQuestions")?.ask === "function"; } catch { return false; } })();
		const extra = [];
		if (pauseGateReason) extra.push(`高峰暂停: 未安装(${pauseGateReason})`);
		if (!uqOk) extra.push("提问卡降级为自动暂停");
		if (capBlocked.includes("eventTypeRegistry")) extra.push("无横幅但暂停仍生效");
		const ctH = costTierHealth();
		if (!ctH.loaded) extra.push(`时段判定(cost-tier) 未接入(${ctH.reason ?? "not-warmed"}) ⇒ 按保守高峰`);
		if (extra.length) reportDegraded?.("高峰暂停", extra.join(" · "));
	} catch { /* 上报失败不影响功能 */ }

	// ---------- 命令 ----------
	ctx.commands.register({
		name: "queue",
		description: "任务队列: 入队等低谷自动执行 / 指定时间 / 查看修改取消",
		input: { hint: "add [--at \"HH:mm\"] <内容> | list | cancel <id> | edit <id> <内容> | run-now <id> | target [会话id]" },
		handler: async (invocation) => {
			const raw = (invocation?.rawInput ?? "").trim();
			const parts = raw.split(/\s+/);
			const sub = (parts[0] ?? "").toLowerCase();
			const rest = raw.slice(parts[0]?.length ?? 0).trim();

			switch (sub) {
			case "add": {
				let at = null;
				let on = null;
				let content = rest;
				const atMatch = /^--at\s+("[^"]*"|'[^']*'|\S+)\s*(.*)$/.exec(rest);
				const onMatch = /^--on\s+("[^"]*"|'[^']*'|\S+)\s*(.*)$/.exec(rest);
				// v0.6.1: -r = --on restart 的单横线简写 (iOS 上 -- 难输入); 无需再打 restart
				const rMatch = /^-r\s+(.*)$/.exec(rest);
				if ((atMatch && onMatch) || ((atMatch || onMatch) && rMatch)) return { kind: "error", text: "--at / --on / -r 只能同时用一个" };
				if (atMatch) {
					at = parseAt(atMatch[1].replace(/^["']|["']$/g, ""));
					content = atMatch[2];
				} else if (onMatch) {
					on = onMatch[1].replace(/^["']|["']$/g, "");
					content = onMatch[2];
				} else if (rMatch) {
					on = "restart";
					content = rMatch[1];
				}
				if (!content || /^(?:--at|--on|-r)$/.test(rest.trim())) return { kind: "error", text: "用法: /queue add [--at \"HH:mm\" | --on restart | -r] <内容>" };
				if (rest.includes("--at") && !at) return { kind: "error", text: "--at 时间格式无效 (HH:mm 或 YYYY-MM-DD HH:mm, 且需为未来)" };
				if (on !== null && on !== "restart") return { kind: "error", text: "--on/-r 目前仅支持 restart (容器重启后派发)" };
				return await mutateState(async (state) => {
					const id = nextTaskId(state); // v0.19.0：待办为负号草稿号，正序列号只能由 nextTaskId 取（旧写法在只有待办时会算出 0）
					// v0.3.1: 任务绑当前会话; blank 会话走极简确认 turn 转正
					const r = await enqueueTask({ state, id, content, at, when: on, agent: invocation?.agent, provenance: { createdBySessionId: invocation?.agent?.id ?? invocation?.agent?.session?.id ?? null, createdByKind: "user_command" } });
					return { kind: "success", text: withCardLine(`任务 #${r.id} 已入队`, r.id, "已入队") };
				});
			}
			case "list": {
				const state = await readState();
				const pending = state.tasks.filter((t) => t.status === "pending");
				// v0.19.0（#423）：待办（无下发条件）不算排队任务，单独列示
				const todos = pending.filter((t) => isTodoTask(t));
				const queuedPending = pending.filter((t) => !isTodoTask(t));
				const queued = state.tasks.filter((t) => isQueuedSending(t)); // v0.5.0: 已派发未执行也算排队中
				const rest2 = state.tasks.filter((t) => t.status !== "pending" && !isQueuedSending(t));
				const queueN = queuedPending.length + queued.length;
				const windowsNow = await resolveWindows();
				const modeNow = await readMode();
				const peak = effectivePeak(modeNow, windowsNow);
				const textLines = [
					`任务队列: ${queueN} 排队中${todos.length ? ` / ${todos.length} 待办` : ""} / ${rest2.length} 历史 · 时段: ${peak ? "高峰" : "平峰"} · ${peakSourceText(modeNow, windowSource)}`,
					...(queueN ? queueTaskLines([...queuedPending, ...queued]) : ["(排队为空)"]),
					...(todos.length ? ["待办（未设下发条件，不自动派发）:", ...queueTaskLines(todos)] : []),
					...(rest2.length ? ["最近历史:", ...queueTaskLines(rest2.slice(-10).reverse())] : [])
				];
				// v0.4.3: 横幅文字精简 (历史移到面板底部), openPanel=true 出现即展开手风琴
				appendQueueBanner(invocation?.agent?.session, {
					// ★(乙) T18 键1（2026-09-20 用户已签）：带上**宿主发放的同源标识** `commandId`
					//   —— 宿主一处铸造、三处同用（`dsh-commands/lib/index.js:308 mintCommandId` ⇒ `command/run` `:309` / `invocation` `:359` / `command/done` `:316`/`:379`），
					//   并自带不变量校验（`invariant.js:24`）⇒ **与 `command/done.data.commandId` 逐字同值**。
					//   ⚠️ **仍不传 `anchorSeq`**（不推宿主 seq，`计划.md:30` 不变）。
					commandId: (typeof invocation?.commandId === "string" && invocation.commandId) ? invocation.commandId : null,
					// 用户主动命令（/queue …）⇒ 落当前回合尾并豁免折叠（任务 #400 批，用户裁定）
					queueOrigin: "user",
					// #A247 三 已裁（C）：命令面（/queue …）在事件流里只发 command/run + command/done、**不发 tool/call**（320 会话实测 name=="queue" 的 tool/call = 0）⇒ 缓存拿不到其自身 seq；naive 传 anchorSeqFor 会错锚到上一次队列工具调用 ⇒ 暂不传（待裁项）
					openPanel: true,
					title: `任务队列 · 排队中 ${queueN} 个${todos.length ? ` · 待办 ${todos.length} 个` : ""}`,
					uniq: true,
					lines: [
						(queueN === 0 && todos.length === 0)
							? "(队列为空)"
							: `排队中 ${queueN} 个${todos.length ? ` / 待办 ${todos.length} 个` : ""} / 历史 ${rest2.length} 个`,
						`时段: ${peak ? "高峰" : "平峰"} · ${peakSourceText(modeNow, windowSource)}`,
						"任务列表见下方面板: 点行展开可 编辑/取消/立即派发 (已派发未执行的也可取消)"
					]
				});
				return { kind: "success", text: withCardLine(textLines.join("\n"), null, "队列列表") };
			}
			case "cancel": {
				const id = parseInt(rest, 10);
				if (!Number.isInteger(id)) return { kind: "error", text: "用法: /queue cancel <id>" };
				return await mutateState(async (state) => {
					const r = await cancelTask(state, id);
					if (r.kind === "error") return r;
					// v0.4.2: 取消反馈注入横幅卡片 (完整内容)
					const t = state.tasks.find((x) => x.id === id);
					appendQueueBanner(invocation?.agent?.session, {
					// ★(乙) T18 键1（2026-09-20 用户已签）：带上**宿主发放的同源标识** `commandId`
					//   —— 宿主一处铸造、三处同用（`dsh-commands/lib/index.js:308 mintCommandId` ⇒ `command/run` `:309` / `invocation` `:359` / `command/done` `:316`/`:379`），
					//   并自带不变量校验（`invariant.js:24`）⇒ **与 `command/done.data.commandId` 逐字同值**。
					//   ⚠️ **仍不传 `anchorSeq`**（不推宿主 seq，`计划.md:30` 不变）。
					commandId: (typeof invocation?.commandId === "string" && invocation.commandId) ? invocation.commandId : null,
					// 用户主动命令（/queue …）⇒ 落当前回合尾并豁免折叠（任务 #400 批，用户裁定）
					queueOrigin: "user",
						// #A247 三 已裁（C）：命令面（/queue …）在事件流里只发 command/run + command/done、**不发 tool/call**（320 会话实测 name=="queue" 的 tool/call = 0）⇒ 缓存拿不到其自身 seq；naive 传 anchorSeqFor 会错锚到上一次队列工具调用 ⇒ 暂不传（待裁项）
						taskId: id,
						title: `任务 #${id} 已取消`,
						uniq: true,
						lines: t ? [`内容: ${t.content}`] : []
					});
					return { kind: "success", text: withCardLine(r.text, (typeof id !== "undefined" ? id : null), "已取消") };
				});
			}
			case "edit": {
				const m = /^(\d+)\s+(.+)$/.exec(rest);
				if (!m) return { kind: "error", text: "用法: /queue edit <id> <新内容>" };
				return await mutateState(async (state) => {
					const t = state.tasks.find((x) => x.id === parseInt(m[1], 10) && x.status === "pending");
					if (!t) return { kind: "error", text: `未找到排队中的任务 #${m[1]}` };
					t.content = m[2];
					// v0.4.2: 修改反馈注入横幅卡片 (完整新内容)
					appendQueueBanner(invocation?.agent?.session, {
					// ★(乙) T18 键1（2026-09-20 用户已签）：带上**宿主发放的同源标识** `commandId`
					//   —— 宿主一处铸造、三处同用（`dsh-commands/lib/index.js:308 mintCommandId` ⇒ `command/run` `:309` / `invocation` `:359` / `command/done` `:316`/`:379`），
					//   并自带不变量校验（`invariant.js:24`）⇒ **与 `command/done.data.commandId` 逐字同值**。
					//   ⚠️ **仍不传 `anchorSeq`**（不推宿主 seq，`计划.md:30` 不变）。
					commandId: (typeof invocation?.commandId === "string" && invocation.commandId) ? invocation.commandId : null,
					// 用户主动命令（/queue …）⇒ 落当前回合尾并豁免折叠（任务 #400 批，用户裁定）
					queueOrigin: "user",
						// #A247 三 已裁（C）：命令面（/queue …）在事件流里只发 command/run + command/done、**不发 tool/call**（320 会话实测 name=="queue" 的 tool/call = 0）⇒ 缓存拿不到其自身 seq；naive 传 anchorSeqFor 会错锚到上一次队列工具调用 ⇒ 暂不传（待裁项）
						taskId: t.id,
						title: `任务 #${t.id} 内容已更新`,
						uniq: true,
						lines: [`新内容: ${t.content}`]
					});
					return { kind: "success", text: withCardLine(`任务 #${t.id} 内容已更新`, t.id, "内容已更新") };
				});
			}
			case "run-now": {
				// E6: 历史/终态任务只允许人工强制重排 (--force); 自动路径永远不会重放历史
				const force = /(^|\s)--force(\s|$)/.test(rest);
				const id = parseInt(rest.replace(/--force/g, "").trim(), 10);
				if (!Number.isInteger(id)) return { kind: "error", text: "用法: /queue run-now <id> [--force]  (--force = 人工重新派发历史/终态任务)" };
				return await mutateState(async (state) => {
					const t = state.tasks.find((x) => x.id === id && (x.status === "pending" || force));
					if (!t) return { kind: "error", text: `未找到排队中的任务 #${id} (历史/终态任务需 --force)` };
					if (t.status !== "pending") requeueForManualForce(t);
					if (isTaskLocked(state, t)) return { kind: "error", text: `任务 #${id} 正在编辑中, 暂不能派发 (保存或取消编辑后再试)` };
					const agent = await findTargetAgent(state, t);
					if (!agent) return { kind: "error", text: "任务绑定会话已离线且无兜底会话, 稍后再试" };
					await dispatchTask(state, t, agent, { force: true });
					// v0.4.2: 派发反馈注入横幅卡片 (完整内容)
					appendQueueBanner(invocation?.agent?.session, {
					// ★(乙) T18 键1（2026-09-20 用户已签）：带上**宿主发放的同源标识** `commandId`
					//   —— 宿主一处铸造、三处同用（`dsh-commands/lib/index.js:308 mintCommandId` ⇒ `command/run` `:309` / `invocation` `:359` / `command/done` `:316`/`:379`），
					//   并自带不变量校验（`invariant.js:24`）⇒ **与 `command/done.data.commandId` 逐字同值**。
					//   ⚠️ **仍不传 `anchorSeq`**（不推宿主 seq，`计划.md:30` 不变）。
					commandId: (typeof invocation?.commandId === "string" && invocation.commandId) ? invocation.commandId : null,
					// 用户主动命令（/queue …）⇒ 落当前回合尾并豁免折叠（任务 #400 批，用户裁定）
					queueOrigin: "user",
						// #A247 三 已裁（C）：命令面（/queue …）在事件流里只发 command/run + command/done、**不发 tool/call**（320 会话实测 name=="queue" 的 tool/call = 0）⇒ 缓存拿不到其自身 seq；naive 传 anchorSeqFor 会错锚到上一次队列工具调用 ⇒ 暂不传（待裁项）
						taskId: id,
						title: `任务 #${id} 已派发`,
						uniq: true,
						lines: [`内容: ${t.content}`, `派发到: ${shortSession(agent.id)}`]
					});
					return { kind: "success", text: withCardLine(`任务 #${id} 已立即派发到 ${shortSession(agent.id)}`, id, "已派发") };
				});
			}
			case "target": {
				if (!rest) {
					const state = await readState();
					return { kind: "success", text: `兜底派发目标会话: ${state.targetSessionId ? shortSession(state.targetSessionId) : "未设置(任务默认派发回创建它的会话)"}` };
				}
				return await mutateState(async (state) => {
					state.targetSessionId = rest;
					return { kind: "success", text: `兜底派发目标会话已设为 ${rest}` };
				});
			}
			// v0.8.3 debug: 强制当前时段 (平峰期实测错峰功能; 客户端拦截与服务端派发同口径)
			case "debug": case "forcepeak": {
				const arg = rest.trim().toLowerCase();
				const cur = await readMode();
				if (!arg) {
					return { kind: "success", text: `当前强制时段: ${cur.debug}${cur.debug === "auto" ? " (按官方页判定)" : ""}\n用法: /queue debug peak | offpeak | auto` };
				}
				if (!DEBUG_VALUES.includes(arg)) {
					return { kind: "error", text: `用法: /queue debug peak | offpeak | auto (当前: ${cur.debug})` };
				}
				await patchMode({ debug: arg }); // P1: 收窄写 (绝不手列键集重建 mode)
				await appendDiag({ event: "mode.debug", debug: arg, via: "slash" });
				if (arg === "offpeak") releaseAllForReason("debug-offpeak"); // ★批一 b.2: 强制平峰 ≠ 真实低谷 ⇒ 独立原因码（文案如实）
				const windowsNow = await resolveWindows();
				const peak = effectivePeak({ ...cur, debug: arg }, windowsNow);
				const label = arg === "peak" ? "强制高峰" : arg === "offpeak" ? "强制平峰" : "自动(官方页判定)";
				return { kind: "success", text: [
					`已设置: ${label} (debug=${arg})`,
					arg === "peak" ? "→ 客户端: 高峰时段消息自动入队; 服务端: 队列暂停派发" :
						arg === "offpeak" ? "→ 客户端: 消息正常直发; 服务端: 到期任务立即派发" :
							`→ 恢复官方页判定: 当前${peak ? "高峰" : "平峰"} (${windowSource})`,
					"恢复: /queue debug auto"
				].join("\n") };
			}
			// v0.9.0 高峰暂停 (子开关): 高峰时把**正在跑的回合**停在当前步骤结束后, 阻塞到低谷自动继续
			//   (不是 abort, 等待期零 token)。无参 = 查看暂停中的会话/开始时刻/恢复时刻/下一低谷。
			case "pause": {
				const arg = rest.trim().toLowerCase();
				if (arg === "on" || arg === "off") {
					const cur = await readMode();
					const pause = arg === "on";
					// v0.10.0: 命令切 pause = **手动覆盖** (记 pauseManual); P1: 收窄写
					await patchMode({ pause, pauseManual: pause });
					await appendDiag({ event: pause ? "pause.switch-on" : "pause.switch-off", via: "slash", pauseManual: pause });
					if (!pause) releaseAllForReason("pause-off"); // v0.21.0 解耦：关暂停不释放步数宽限 active（宽限独立）
					return { kind: "success", text: [
						`高峰暂停(全局)已${pause ? "开启" : "关闭"} (offpeak-mode.json 的 pause=${pause})`,
						pause ? "高峰时段正在跑的回合会停在步骤边界, 到低谷自动继续" : "等待中的回合已立即恢复执行; 其余错峰功能不变"
					].join("\n") };
				}
				if (arg && arg !== "status") return { kind: "error", text: `用法: /queue pause [on|off|status] (当前: ${arg})` };
				const mode = await readMode();
				const ws = await resolveWindows();
				const sum = pauseSummary();
				const nx = effectiveNextOffpeak(mode, ws);
				const nextAt = nx.at;
				const ex1 = Object.keys(mode.exempt ?? {}).filter((k) => mode.exempt[k]);
				const ex2 = Object.keys(mode.pauseExempt ?? {}).filter((k) => mode.pauseExempt[k]);
				const ctH = costTierHealth();
				return { kind: "success", text: [
					`暂停闸门: ${pauseGateReason === null ? "已安装" : `未安装(${pauseGateReason})`}`,
					`自动暂停(G2, 全局): ${mode.pause === false ? "关" : "开"}${mode.pauseManual === null ? " (自动管理)" : ` (手动覆盖 pauseManual=${mode.pauseManual})`} · 时段纪元 epoch=${mode.pauseEpoch ?? "—"}`,
					`当前时段: ${effectivePeak(mode, ws) ? "高峰" : "平峰"} (${peakSourceText(mode, windowSource)}) · 高峰窗口 ${(ws?.windows ?? []).map(([s, e]) => `${String(s).padStart(2, "0")}:00-${String(e).padStart(2, "0")}:00`).join(" ")}`,
					`时段判定库: ${ctH.loaded ? "已接入(@ericality/dsh-cost-tier, 含节假日表)" : `未接入 ⇒ 按保守高峰 (${ctH.reason ?? "not-warmed"})`}`,
					`暂停中的回合: ${sum.count} 个`,
					...sum.sessions.map((s) => `  · ${shortSession(s.sessionId)}: 自 ${beijingHm(new Date(s.since))} 起暂停 (第 ${s.step} 步后, ${s.mode === "offpeak" ? "平峰手动暂停·等你确认" : `预计 ${beijingHm(new Date(s.nextOffpeakAt))} 恢复`})`),
					`错峰豁免(S1) 会话: ${ex1.length ? ex1.map(shortSession).join(", ") : "无"}`,
					`暂停豁免(S2) 会话: ${ex2.length ? ex2.map(shortSession).join(", ") : "无"}`,
					`下一个低谷: ${nextAt ? beijingHm(nextAt) : "—"}${nx.synthetic ? "（debug 模拟低谷边界）" : ""} (距不足 5 分钟则不暂停)`,
					"用法: /queue pause on | off | status"
				].join("\n") };
			}
			case "step-budget": case "budget": {
				const args = rest.split(/\s+/).filter(Boolean);
				const sub = (args[0] ?? "status").toLowerCase();
				if (sub === "on" || sub === "off") {
					const enabled = sub === "on";
					await patchMode({ stepBudgetEnabled: enabled });
					await appendDiag({ event: "step-budget.switch", via: "slash", enabled });
					if (enabled) releaseAllForReason("step-budget-on"); // 让当前暂停等待者继续，下一步边界由宽限接管；不动 pause/autoPeakPause
					if (!enabled) await stepBudgetReleaseAll("feature-off").catch(() => {});
					return { kind: "success", text: `错峰步数宽限已${enabled ? "开启" : "关闭"} (offpeak-mode.json 的 stepBudgetEnabled=${enabled})${enabled ? "；当前暂停等待者已释放，将按宽限接管；未改自动暂停开关" : "；active 预算已释放；已 kill/异常的 pending 仍会在低谷续跑（如需放弃请 /queue step-budget clear）"}` };
				}
				if (sub === "steps") {
					const n = Number(args[1]);
					if (!Number.isInteger(n) || n < 1 || n > 50) return { kind: "error", text: "用法: /queue step-budget steps <1..50>" };
					await patchMode({ stepBudgetSteps: n });
					await appendDiag({ event: "step-budget.steps-set", via: "slash", steps: n });
					return { kind: "success", text: `错峰步数宽限的步数已设为 ${n}（余量 5 步仍为代码常量；对已触发的预算不追改）` };
				}
				if (sub === "clear") {
					if (storage.mode !== "sqlite") {
						return { kind: "error", text: `存储降级（只读），步数宽限状态不可清空: ${storage.error || storage.note || "SQLite 不可用"}` };
					}
					const cleared = await stepBudgetClear();
					return { kind: "success", text: `已清空错峰步数宽限状态：${cleared} 条（active 已释放、pending 不再续跑；不杀正在跑的回合）` };
				}
				if (sub !== "status") return { kind: "error", text: "用法: /queue step-budget [on|off|steps N|status|clear]" };
				await withStepBudget(() => loadStepBudgetJournal()).catch(() => {});
				const mode = await readMode();
				const ws = await resolveWindows();
				const sb = stepBudgetSummary();
				const peak = effectivePeak(mode, ws);
				return { kind: "success", text: [
					`错峰步数宽限: ${mode.stepBudgetEnabled === true ? "开" : "关"} · N=${mode.stepBudgetSteps} 步 · 隐藏余量=${STEP_BUDGET_GRACE_STEPS} 步（关闭只释放 active；pending 仍低谷续跑，clear 可放弃）`,
					`与自动暂停关系: ${STEP_BUDGET_INDEPENDENCE_NOTE}`,
					`自动暂停=${mode.pause === false ? "关" : "开"} · 当前=${peak ? "高峰" : "平峰"} · 闸门/取消能力=${sb.installed ? "已就绪" : `不可用(${sb.degradedReason ?? "unknown"})`}`,
					`生效条件: 仅根会话；高峰且 step>=2/本步无消息/距低谷>=5min 时再允许 N 步（不要求自动暂停开启）；N 步内无法完成应交接并 queue_add(target="new_once") 布置错峰任务`,
					`active 预算: ${sb.active.length ? sb.active.map((x) => `${x.sessionId}(${x.stepsUsed}/${x.allowedSteps}+${x.graceSteps})`).join(", ") : "无"}`,
					`pending 待续跑: ${sb.pending.length ? sb.pending.map((x) => `${x.sessionId}[${x.phase}${x.exitClass ? "/" + x.exitClass : ""}${x.resumeAttempts ? "/retry" + x.resumeAttempts : ""}]`).join(", ") : "无"}`,
					"用法: /queue step-budget on | off | steps <1..50> | status | clear"
				].join("\n") };
			}
			case "help": case "":
				return { kind: "success", text: [
					"/queue add <内容>                   入队(绑当前会话), 等低谷自动执行",
					"/queue add --at \"HH:mm\" <内容>    指定时间执行 (HH:mm 或 YYYY-MM-DD HH:mm)",
					"/queue add --on restart <内容>     容器重启后、到低谷时段自动执行 (v0.8.5 遵循错峰; 每次重启尝试一次, 失败等下次重启)",
					"/queue add -r <内容>               同 --on restart (iOS 单横线简写)",
					"/queue list                         查看队列(含各任务绑定会话)",
					"/queue cancel <id>                  取消任务(排队中/已派发未执行的均可取消)",
					"/queue edit <id> <新内容>           修改任务内容",
					"/queue run-now <id>                 立即派发(不等低谷)",
					"/queue target [会话id]              查看/设置兜底派发目标会话",
					"/queue debug peak|offpeak|auto      强制当前时段 (调试: 平峰期实测错峰功能)",
					"/queue pause [on|off|status]        高峰暂停: 高峰期把正在跑的回合停在步骤边界, 到低谷自动继续 (默认开; 与步数宽限独立, 宽限优先)",
					"/queue step-budget [on|off|steps N|status|clear]  错峰步数宽限: 高峰 step>=2/无消息时再允许 N 步(默认10,1..50); 公告 N 步, 隐藏余量 5 步后强制终止; 低谷自动续跑; 与自动暂停独立, 同时开启时宽限优先, 关暂停不影响本项",
					"/queue help                         本帮助",
					"低谷时段由官方页动态解析(当前: 周一至周五 9-12/14-18 高峰, 其余低谷)"
				].join("\n") };
			default:
				return { kind: "error", text: "未知子命令, 用 /queue help 查看用法" };
			}
		}
	});

	// ---------- 模型工具 (不依赖客户端斜杠命令, 自然语言即可调用) ----------
	ctx.tools.register(defineTool({
		name: "queue_add",
		description: "把任务加入低谷时段任务队列: 默认 target=\"session\" 绑当前会话执行, 等官方低谷价时段(动态解析官方页)自动派发; target=\"new_once\" 新建会话并复用整条序列, target=\"new_each\" 每次派发新建会话 (新会话在低谷派发时创建, cwd 取当前会话)。也可用 at 指定时间(北京时区 HH:mm 或 YYYY-MM-DD HH:mm), 或用 when=\"restart\" 指定容器重启后(且在低谷时段)自动派发; draft=true 则只加为待办(不设下发条件、不占序列号、不自动派发, 之后可指定条件或立即派发)。可选细项与面板/RPC 同语义: workspaceId 显式指定新建会话所属工作区(仅 target=new_once/new_each 生效, 按工作区 id 精确绑定, 不猜同名/同目录归属); model={provider,model,reasoningEffort?} 指定派发模型(缺省继承当前会话/宿主默认); template={prefix?,suffix?} 任务级头尾模板(缺省继承类型/全局配置, 入队前按任务>类型>全局组合校验); repeat={intervalMs,count?} 仅配合 at 的重复(缺省 count=null 始终重复); deferToOffpeak=true 仅配合 at 的推迟到低谷; attachments=[{type:\"image\"|\"file\", data:<base64>, mediaType?, name?}] 附件(图片需 mediaType), 均与 target 三态可组合",
		parameters: {
			content: { type: "string", required: true, description: "任务内容" },
			at: { type: "string", description: "可选指定时间: HH:mm 或 YYYY-MM-DD HH:mm (北京时区)" },
			when: { type: "string", description: "可选发送时机: restart=容器重启后自动派发 (v0.8.5 起同样遵循错峰: 重启发生在高峰时等到低谷再执行; 每次重启尝试一次, 失败等下次重启; 默认缺省=等低谷时段自动派发)" },
			draft: { type: "boolean", description: "v0.16.7: true=只作为待办加入（不设下发条件、不占序列号、一直不自动派发；可之后指定下发条件或立即派发）" },
			target: { type: "string", description: "可选目标三态: session(默认,绑当前会话) / new_once(新建会话并复用) / new_each(每次派发新建); 用于「交接并布置错峰任务, 让新对话继续」时选 new_once" },
			workspaceId: { type: "string", description: "可选目标工作区 id（仅 target=new_once/new_each 生效）: 显式绑定新建会话到该工作区，cwd 取该工作区主目录；不传则按当前会话/唯一工作区推断，同名/多目录工作区不猜归属；不存在的 id 报错" },
			model: {
				type: "object", additionalProperties: false,
				description: "可选派发模型覆盖 {provider, model, reasoningEffort?}; 缺省继承当前会话/宿主默认; reasoningEffort 留空=跟随模型默认",
				properties: {
					provider: { type: "string", required: true, description: "模型提供方 (如 official / openai)" },
					model: { type: "string", required: true, description: "模型 id" },
					reasoningEffort: { type: "string", description: "可选推理档位: off / minimal / low / medium / high / xhigh / max (留空=跟随模型默认)" }
				}
			},
			template: {
				type: "object", additionalProperties: false,
				description: "可选任务级头尾模板 {prefix?, suffix?} (至少一个键); 缺省继承类型/全局模板; 入队前按 任务>类型>全局 组合校验",
				properties: {
					prefix: { type: "string", description: "派发消息开头 (可含 {id}/{content}); 留空=继承上层" },
					suffix: { type: "string", description: "派发消息结尾 (可含 {id}/{content}); 留空=继承上层" }
				}
			},
			repeat: {
				type: "object", additionalProperties: false,
				description: "可选重复 {intervalMs, count?}; 仅配合 at(指定时间) 开放; count 省略/null=始终重复; 最小间隔 1 分钟",
				properties: {
					intervalMs: { type: "number", required: true, description: "重复间隔毫秒 (60000..366天)" },
					count: { type: "integer", description: "可选总次数 1..10000; 省略/null=始终重复" }
				}
			},
			deferToOffpeak: { type: "boolean", description: "可选: true=到 at 指定时间若为高峰则推迟到低谷再派发; 仅配合 at 开放" },
			attachments: {
				type: "array",
				description: "可选附件数组 (base64, 同 RPC add): [{type:\"image\"|\"file\", data:<base64>, mediaType?, name?}]; 图片需 mediaType 且在部署限制内; 成功存为宿主附件引用",
				items: {
					type: "object", additionalProperties: false,
					properties: {
						type: { type: "string", enum: ["image", "file"], required: true, description: "附件类型: image 或 file" },
						data: { type: "string", required: true, description: "base64 编码内容 (非 data URL)" },
						mediaType: { type: "string", description: "图片 MIME 类型 (image 必填; 如 image/png)" },
						name: { type: "string", description: "可选文件名" }
					}
				}
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					id: { type: "integer", required: true },
					text: { type: "string", required: true }
				}
			},
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (args, exec) => {
			const draft = args.draft === true;
			const at = args.at ? parseAt(args.at) : null;
			if (args.at && !at) throw new Error("at 时间格式无效 (HH:mm 或 YYYY-MM-DD HH:mm, 且需为未来)");
			if (args.when && args.when !== "restart") throw new Error("when 仅支持 restart (容器重启后派发)");
			if (draft && (args.at || args.when)) throw new Error("draft=true 表示暂不下发，不能同时指定 at / when（可之后编辑任务指定条件）");
			const targetRaw = (args.target === undefined || args.target === null || args.target === "") ? null : String(args.target).trim();
			let targetMode = null;
			if (targetRaw !== null && targetRaw !== "session") {
				const tr = normalizeTargetPayload({ mode: targetRaw });
				if (tr.error) throw new Error(tr.error);
				targetMode = tr.target.mode;
			} else if (targetRaw === "session") {
				targetMode = "session";
			}
			const explicitWorkspaceId = typeof args.workspaceId === "string" && args.workspaceId.trim() ? args.workspaceId.trim() : null;
			if (explicitWorkspaceId) {
				if (targetMode !== "new_once" && targetMode !== "new_each") throw new Error("workspaceId 仅对 target=new_once / new_each 生效（指定会话目标用 target=session）");
				let registry = null;
				try { registry = ctx.get?.("workspaceRegistry") ?? null; } catch { registry = null; }
				const wsCheck = resolveExplicitWorkspace(registry, explicitWorkspaceId);
				if (!wsCheck.workspace) throw new Error(`workspaceId 不存在: ${explicitWorkspaceId}`);
			}
			// v0.21.0 对齐面板/RPC add: repeat / deferToOffpeak / model / template / attachments 一律在入队前校验
			// （失败抛 Error、不写 state；模板按 任务>类型>全局 组合后 validateDispatchTemplates）。
			const hasRepeat = Object.prototype.hasOwnProperty.call(args, "repeat");
			const hasDefer = Object.prototype.hasOwnProperty.call(args, "deferToOffpeak");
			const hasModel = Object.prototype.hasOwnProperty.call(args, "model");
			const hasTemplate = Object.prototype.hasOwnProperty.call(args, "template");
			const hasAttachments = Object.prototype.hasOwnProperty.call(args, "attachments");
			const repeatRes = hasRepeat ? normalizeRepeatPayload(args.repeat) : { repeat: null, error: null };
			if (repeatRes.error) throw new Error(repeatRes.error);
			const deferToOffpeak = hasDefer && args.deferToOffpeak === true;
			if (draft && (repeatRes.repeat || deferToOffpeak)) throw new Error("待办任务（draft=true）不能带 repeat / deferToOffpeak（先指定下发条件）");
			if (repeatRes.repeat && (!at || args.when === "restart")) throw new Error("repeat 只对 at（指定时间）开放");
			if (deferToOffpeak && (!at || args.when === "restart")) throw new Error("deferToOffpeak 只对 at（指定时间）开放");
			const modelRes = hasModel ? validateModelPayload(args.model) : { model: null, error: null };
			if (modelRes.error) throw new Error(modelRes.error);
			const templateRes = hasTemplate ? normalizeTaskTemplate(args.template) : { template: null, error: null };
			if (templateRes.error) throw new Error(templateRes.error);
			if (templateRes.template) {
				const settingsNow = (await readDispatchSettings()).settings;
				const probeTask = { id: 1, content: args.content, ...(at ? { scheduledAt: at } : {}), ...(args.when === "restart" ? { trigger: "restart" } : {}), template: templateRes.template };
				const composed = resolveDispatchTemplates(probeTask, settingsNow);
				const v = validateDispatchTemplates({ prefix: composed.prefix, suffix: composed.suffix });
				if (!v.ok) throw new Error(`任务级模板校验失败: ${v.errors.join("；")}`);
			}
			let savedAttachments = [];
			if (hasAttachments) {
				const partsRes = normalizeAttachmentParts(args.attachments, attachmentLimitsSafe());
				if (partsRes.error) throw new Error(partsRes.error);
				if (partsRes.attachments.length) {
					const saved = await saveAttachmentsSafe(partsRes.attachments);
					if (!saved.ok) {
						throw new Error(`附件保存失败: ${saved.reason}${Number.isInteger(saved.index) ? `（第 ${saved.index + 1} 个）` : ""}`);
					}
					savedAttachments = Array.isArray(saved.attachments) ? saved.attachments : [];
					void appendDiag({ event: "enqueue.attachments-saved", count: savedAttachments.length, kinds: savedAttachments.map((a) => a.type), via: "queue_add" });
				}
			}
			const createdBySessionId = exec?.agent?.id ?? exec?.agent?.session?.id ?? null;
			return await mutateState(async (state) => {
				// v0.16.7（任务 #400）：待办用负数草稿号（不占序列号）；有条件下发用正式序列号
				const id = draft ? nextDraftId(state) : nextTaskId(state);
				// v0.3.1: 默认绑当前会话; v0.21.0 target=new_once/new_each 时不绑当前会话、不转正、不改当前会话标题
				const r = await enqueueTask({
					state, id, content: args.content, at, when: args.when, agent: exec?.agent, draft,
					targetMode,
					repeat: repeatRes.repeat,
					deferToOffpeak,
					model: modelRes.model,
					template: templateRes.template,
					attachments: savedAttachments,
					skipBinding: targetMode !== null && targetMode !== "session",
					provenance: { createdBySessionId, createdByKind: "agent_tool" }
				});
				const t = state.tasks.find((x) => x.id === r.id);
				if (t && targetMode) {
					t.targetMode = targetMode;
					if (targetMode !== "session") applyNewSessionTarget(t, createdBySessionId, t.cwd ?? process.cwd(), explicitWorkspaceId);
				}
				return { id: r.id, text: draft ? `已加入待办（未设下发条件；可用队列面板指定条件或立即派发）` : `任务 #${r.id} 已入队` };
			});
		},
		presentCall: (args) => ({ card: "generic", title: "加入任务队列", kind: "other", rawInput: args })
	}));

	ctx.tools.register(defineTool({
		name: "queue_list",
		description: "查看任务队列(排队中任务、待办及各自绑定会话/历史/兜底目标会话/当前高峰窗口来源)",
		parameters: {},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					text: { type: "string", required: true }
				}
			},
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (_args, exec) => {
			const state = await readState();
			const windowsNow = await resolveWindows();
			const modeNow = await readMode();
			const peak = effectivePeak(modeNow, windowsNow);
			const pending = state.tasks.filter((t) => t.status === "pending");
			// v0.19.0（#423）：待办（无下发条件）不算排队任务，单独列示
			const todos = pending.filter((t) => isTodoTask(t));
			const queuedPending = pending.filter((t) => !isTodoTask(t));
			const queued = state.tasks.filter((t) => isQueuedSending(t)); // v0.5.0
			const done = state.tasks.filter((t) => t.status !== "pending" && !isQueuedSending(t));
			const queueN = queuedPending.length + queued.length;
			const textLines = [
				`任务队列: ${queueN} 排队中${todos.length ? ` / ${todos.length} 待办` : ""} / ${done.length} 历史 · 时段: ${peak ? "高峰" : "平峰"} · ${peakSourceText(modeNow, windowSource)}`,
				...(queueN ? queueTaskLines([...queuedPending, ...queued]) : ["(排队为空)"]),
				...(todos.length ? ["待办（未设下发条件，不自动派发）:", ...queueTaskLines(todos)] : []),
				...(done.length ? ["最近历史:", ...queueTaskLines(done.slice(-10).reverse())] : [])
			];
			// v0.4.3: 横幅文字精简 (历史移到面板底部), openPanel=true 出现即展开手风琴
			appendQueueBanner(exec?.agent?.session, {
				anchorSeq: anchorSeqFor(exec?.agent?.session),
				openPanel: true,
				title: `任务队列 · 排队中 ${queueN} 个${todos.length ? ` · 待办 ${todos.length} 个` : ""}`,
				lines: [
					(queueN === 0 && todos.length === 0)
						? "(队列为空)"
						: `排队中 ${queueN} 个${todos.length ? ` / 待办 ${todos.length} 个` : ""} / 历史 ${done.length} 个`,
					`时段: ${peak ? "高峰" : "平峰"} · ${peakSourceText(modeNow, windowSource)}`,
					"任务列表见下方面板: 点行展开可 编辑/取消/立即派发 (已派发未执行的也可取消)"
				]
			});
			return { text: withCardLine(textLines.join("\n"), null, "队列列表") };
		},
		presentCall: () => ({ card: "generic", title: "查看任务队列", kind: "other" })
	}));

	ctx.tools.register(defineTool({
		name: "queue_cancel",
		description: "取消任务(按 id; 排队中的, 或已派发但派发消息仍在目标会话排队未执行的均可取消, 已开始执行的无法取消)",
		parameters: { id: { type: "integer", required: true, description: "任务 id" } },
		output: {
			schema: { type: "object", additionalProperties: false, properties: { text: { type: "string", required: true } } },
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (args, exec) => {
			return await mutateState(async (state) => {
				const r = await cancelTask(state, args.id);
				if (r.kind === "error") throw new Error(r.text);
				// v0.4.2: 取消反馈注入横幅卡片 (完整内容)
				const t = state.tasks.find((x) => x.id === args.id);
				appendQueueBanner(exec?.agent?.session, {
					anchorSeq: anchorSeqFor(exec?.agent?.session),
					taskId: args.id,
					title: `任务 #${args.id} 已取消`,
					lines: t ? [`内容: ${t.content}`] : []
				});
				return { text: withCardLine(r.text, (typeof id !== "undefined" ? id : null), "已取消") };
			});
		},
		presentCall: (args) => ({ card: "generic", title: "取消任务", kind: "other", rawInput: args })
	}));

	ctx.tools.register(defineTool({
		name: "queue_edit",
		description: "修改排队中任务的内容(按 id)",
		parameters: {
			id: { type: "integer", required: true, description: "任务 id" },
			content: { type: "string", required: true, description: "新内容" }
		},
		output: {
			schema: { type: "object", additionalProperties: false, properties: { text: { type: "string", required: true } } },
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (args, exec) => {
			return await mutateState(async (state) => {
				const t = state.tasks.find((x) => x.id === args.id && x.status === "pending");
				if (!t) throw new Error(`未找到排队中的任务 #${args.id}`);
				t.content = args.content;
				// v0.4.2: 修改反馈注入横幅卡片 (完整新内容)
				appendQueueBanner(exec?.agent?.session, {
					anchorSeq: anchorSeqFor(exec?.agent?.session),
					taskId: t.id,
					title: `任务 #${t.id} 内容已更新`,
					lines: [`新内容: ${t.content}`]
				});
				return { text: withCardLine(`任务 #${t.id} 内容已更新`, t.id, "内容已更新") };
			});
		},
		presentCall: (args) => ({ card: "generic", title: "修改任务", kind: "other", rawInput: args })
	}));

	ctx.tools.register(defineTool({
		name: "queue_runnow",
		description: "立即派发排队中的任务(不等低谷时段, 按 id; force=true 才可人工重排历史/终态任务)",
		parameters: {
			id: { type: "integer", required: true, description: "任务 id" },
			force: { type: "boolean", description: "人工强制重新派发历史/终态任务 (E6: 自动路径永不重放历史; 缺省 false)" }
		},
		output: {
			schema: { type: "object", additionalProperties: false, properties: { text: { type: "string", required: true } } },
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (args, exec) => {
			const force = args.force === true;
			return await mutateState(async (state) => {
				const t = state.tasks.find((x) => x.id === args.id && (x.status === "pending" || force));
				if (!t) throw new Error(`未找到排队中的任务 #${args.id} (历史/终态任务需 force=true)`);
				const wasTerminal = t.status !== "pending";
				if (wasTerminal) requeueForManualForce(t);
				if (isTaskLocked(state, t)) throw new Error(`任务 #${args.id} 正在编辑中, 暂不能派发 (保存或取消编辑后再试)`);
				const settingsNow = (await readDispatchSettings()).settings;
				const tmode = normalizeTargetMode(t);
				// v0.16.7（任务 #400）：人工「立即派发」新建会话同样算「新建会话第一条派发」（尾部提示策略输入）
				let freshSession = false;
				if (tmode !== "session" && (tmode === "new_each" || !t.sessionId)) {
					try { const created = await ensureDispatchSession(state, t, settingsNow); freshSession = !!created; }
					catch (err) { throw new Error(`创建任务会话失败: ${String(err?.message ?? err)}`); }
				}
				const agent = await findTargetAgent(state, t, settingsNow);
				if (!agent) return { text: `任务 #${t.id} 绑定会话已离线且无兜底会话, 保持排队` };
				await dispatchTask(state, t, agent, { force: true, settings: settingsNow, seriesAdvance: !wasTerminal, freshSession });
				// v0.4.2: 派发反馈注入横幅卡片 (完整内容)
				appendQueueBanner(exec?.agent?.session, {
					anchorSeq: anchorSeqFor(exec?.agent?.session),
					taskId: t.id,
					title: `任务 #${t.id} 已派发`,
					uniq: true,
					lines: [`内容: ${t.content}`, `派发到: ${shortSession(agent.id)}`]
				});
				return { text: withCardLine(`任务 #${t.id} 已立即派发到 ${shortSession(agent.id)}`, t.id, "已派发") };
			});
		},
		presentCall: (args) => ({ card: "generic", title: "立即派发任务", kind: "other", rawInput: args })
	}));

	// ---------- /queue RPC 通道 (v0.4.0) ----------
	// 浏览器端 client 插件 (dsh-notice-banner 队列面板) 通过框架通用 RPC
	// (ctx.connection.rpc.call("/queue", "<endpoint>", payload)) 直接读写队列,
	// 不走模型回合、零 token —— 解决"查看/修改任务列表不方便、修改无弹窗反馈"。
	// 通道信任策略与 /api 一致 (不传 authority → 沿用 client-connection 的
	// trustedHosts, 隧道/局域网域名均可访问)。端点:
	//   list   → { tasks: [...], pendingCount, peak, windowSource, targetSession* }
	//   edit   { id, content }   → 改排队中任务内容
	//   cancel { id }            → 取消
	//   runnow { id }            → 立即派发 (不等低谷; 编辑锁中阻止)
	//   editstart { id }         → 锁定任务 (客户端开始编辑, 防派发) (v0.4.3)
	//   editend { id }           → 释放锁 (保存/取消/卸载) (v0.4.3)
	// 返回 { ok: true, value } | { ok: false, error: { code, message } }。
	// options 传 {}: 不设 authority → register 用 this.trustedHosts (与 /api 同源
	// 信任列表, 隧道/局域网域名可访问); 传 { authority: "loopback" } 则只认回环。
	// ⚠️ options 不能省略: register 里直接读 options.authority, 缺参会 TypeError。
	const queueRpcHandler = async (endpoint, payload) => {
		try {
			switch (endpoint) {
			case "list": {
				const state = await readState();
				const windowsNow = await resolveWindows();
				const modeNow = await readMode();
				const peak = effectivePeak(modeNow, windowsNow);
				const settingsNow = (await readDispatchSettings()).settings;
				const hostSel = hostDefaultSelection();
				cleanupStaleLocks(state);
				const tasks = state.tasks.map((t) => ({
					id: t.id,
					content: t.content,
					status: t.status,
					statusText: isTodoTask(t) ? "待办" : (STATUS_TEXT[t.status] ?? MECH_STATUS_TEXT[t.status] ?? t.status),
					queuedSending: isQueuedSending(t), // v0.5.0: 已派发且消息仍在收件箱排队 (可撤回)
					todo: isTodoTask(t), // v0.19.0（#423）：无下发条件即待办，不计入排队任务
					createdAt: t.createdAt,
					scheduledAt: t.scheduledAt ?? null,
					trigger: t.trigger ?? null, // v0.6.0: "restart" = 容器重启后派发
					sessionShort: shortSession(t.sessionId),
					// 2026-12-04 面板扩展: 目标模式与完整会话 id (面板要回填编辑与"待创建"标记; 旧消费方忽略新增键)
					sessionId: t.sessionId ?? null,
					// v0.16.0: targetMode 三值（旧 "new" 读作 new_once；无该字段按有无 sessionId 归一）
					targetMode: normalizeTargetMode(t),
					// v0.25.0（0.4 显式工作区）：新建会话目标显式绑定的工作区与解析出的 cwd（additive）
					workspaceId: t.workspaceId ?? null,
					cwd: t.cwd ?? null,
					// v0.21.0: 活动分栏只读 provenance（additive；缺省显式 null，形状恒在）
					createdBySessionId: t.createdBySessionId ?? null,
					createdByKind: t.createdByKind ?? null,
					deferredSession: normalizeTargetMode(t) !== "session" && !t.sessionId,
					ownedSession: !!(t.ownSession === true || t.taskSession === true), // 队列自有会话 (取消时改名)
					// v0.16.0 只读回显: 重复参数 / 推迟开关 / 已发生点与已跳过数 / 序列标识 / 任务级模型与模板 / 实际派发模型
					repeat: t.repeat ? { intervalMs: t.repeat.intervalMs, count: t.repeat.count ?? null } : null,
					repeatText: t.repeat ? repeatSummary(t.repeat) : "",
					deferToOffpeak: t.deferToOffpeak === true,
					occurrence: Number.isInteger(t.occurrence) ? t.occurrence : (t.repeat ? 1 : null),
					skipped: Number.isInteger(t.skipped) ? t.skipped : (t.repeat ? 0 : null),
					seriesId: t.seriesId ?? null,
					seriesTotal: t.seriesTotal ?? (t.repeat ? (t.repeat.count ?? null) : null),
					sessionSerial: Number.isInteger(t.sessionSerial) ? t.sessionSerial : null,
					model: t.model ? { ...t.model } : null,
					modelInherited: t.modelInherited ? { ...t.modelInherited } : null,
					template: t.template ? { ...t.template } : null,
					effectiveModel: (() => { const m = resolveEffectiveModel(t, settingsNow, hostSel); return { ...m, text: effectiveModelText(m) }; })(),
					// ★批5 `T27`：RPC `list` 带上 `dropCause`（`"restart"`／`"removed"`／缺省 `null`）——
					//   消费侧**早已在位**（`dsh-notice-banner` 队列面板 `lib/client.js:2124`：`status==="cancelled" && dropCause==="restart"` ⇒ 标签「已取消 · 重启丢弃」）
					//   ⇒ 只增服务端一侧，**不改 notice-banner**；缺省 `null` 显式给键（形状恒在，`E22`）
					dropCause: t.dropCause ?? null,
					attachments: taskAttachmentSummary(t), // 2026-12-11 additive：附件摘要 {count,items[]}
					
					// ★批一 b.1: 等待文案按**实际投递目标会话**的 blocked 判定（不再只看全局时段）——
					//   面板显示的"等低谷/立即派发"必须与服务端真实派发决策同口径。
					whenText: isTodoTask(t)
						? "未设下发条件"
						: t.trigger === "restart"
							? (t.armed === true
								? (isDispatchBlocked({ mode: modeNow, peakEff: peak, sessionId: t.sessionId ?? state.targetSessionId }) ? "重启后 · 等低谷" : "重启后 · 待派发")
								: "等待容器重启")
							: (t.scheduledAt
								? `定于 ${beijingNowString(new Date(t.scheduledAt)).slice(5, 16)}${t.repeat ? ` · ${repeatSummary(t.repeat)}` : ""}${t.repeat && t.deferToOffpeak === true ? " · 推迟到低谷" : ""}`
								: (isDispatchBlocked({ mode: modeNow, peakEff: peak, sessionId: t.sessionId ?? state.targetSessionId }) ? "等低谷" : "立即派发")),
					locked: isTaskLocked(state, t), // v0.4.3: 编辑锁标记 (客户端显示"编辑中")
					// v0.17.0 段 3: 机械化完成判定只读面 (additive; 旧消费方忽略)
					health: isMechanized(t) ? healthOf(t) : (t.health ?? null),
					planId: t.planId ?? null,
					stage: t.stage ?? null,
					release: t.release ?? null,
					retry: isMechanized(t) ? { max: retryMaxOf(t), count: retryCountOf(t) } : null,
					acceptedAt: t.acceptedAt ?? null,
					acceptedBy: t.acceptedBy ?? null,
					lastGate: t.lastGate ?? null,
					gateRunCount: Number.isInteger(t.gateRunCount) ? t.gateRunCount : null
				}));
				return { ok: true, value: {
					tasks,
					pendingCount: tasks.filter((t) => t.status === "pending").length,
					// v0.19.0（#423）：待办不计入排队；counts 为 additive 只读面（旧消费方忽略）
					todoCount: tasks.filter((t) => t.status === "pending" && t.todo === true).length,
					queuedCount: tasks.filter((t) => t.status === "pending" && t.todo !== true).length,
					targetSessionId: state.targetSessionId,
					targetSessionShort: shortSession(state.targetSessionId),
					peak,
					windowSource,
					peakSource: peakSourceText(modeNow, windowSource),
					debug: modeNow.debug
				} };
			}
			case "away.get": {
				await loadAway();
				return { ok: true, value: { ...awayState } };
			}
			case "away.set": {
				if (typeof payload?.on !== "boolean") return { ok: false, error: { code: "bad-request", message: "需要 on(布尔)" } };
				const out = await mutateAway((cur) => ({ on: payload.on, since: payload.on ? (cur.on ? cur.since : new Date().toISOString()) : null, by: typeof payload.by === "string" ? payload.by : "rpc", note: typeof payload.note === "string" ? payload.note : null }));
				appendDiag({ event: "away.set", on: out.on, by: out.by, note: out.note });
				ctx.logger?.info?.(`dsh-taskqueue: [away] ${out.on ? "打开" : "关闭"} (by=${out.by})`);
				return { ok: true, value: { ...out } };
			}
			case "plan.sign": {
				const planId = payload?.planId;
				const decision = payload?.decision === "reject" ? "reject" : "accept";
				const reason = typeof payload?.reason === "string" ? payload.reason : "";
				const by = typeof payload?.by === "string" ? payload.by : "human";
				const plan = planId ? planOf(planId) : null;
				if (!plan) return { ok: false, error: { code: "not-found", message: "planId 不存在" } };
				const state = await readState();
				const targets = state.tasks.filter((t) => t.planId === planId && t.status === MECH_STATUS.WAITING_HUMAN);
				if (!targets.length) return { ok: false, error: { code: "no-pending-sign", message: "该计划没有待签收任务" } };
				let signed = 0, rejected = 0;
				const follows = [];
				await mutateState((st) => {
					for (const t of st.tasks) {
						if (t.planId !== planId || t.status !== MECH_STATUS.WAITING_HUMAN) continue;
						const d = decideSignOutcome(t, { decision, reason, by });
						if (!d.ok) continue;
						Object.assign(t, d.patch);
						if (d.action === "signed") signed++;
						else { rejected++; follows.push(t); }
					}
					return signed + rejected;
				});
				for (const t of follows) {
					const agent = t.sessionId ? ctx.agents.get?.(t.sessionId) : null;
					if (!agent) continue;
					try { agent.followup(createUserMessage({ content: [{ type: "text", text: `[签收] 任务 #${t.id} 被拒签${reason ? `：${reason}` : ""}。请按拒签理由继续修正产物后结束回合；不要提问、不要修改判据。` }], source: { kind: "user" } })); } catch { /* ignore */ }
				}
				void mutatePlans((pc) => {
					const p = pc.plans?.[planId];
					if (!p) return pc;
					const signs = Array.isArray(p.signs) ? p.signs.slice(-19) : [];
					signs.push({ at: new Date().toISOString(), decision, reason, by, signed, rejected });
					return { ...pc, plans: { ...pc.plans, [planId]: { ...p, signs, signedAt: decision === "accept" ? new Date().toISOString() : p.signedAt ?? null } } };
				});
				appendDiag({ event: "plan.sign", planId, decision, signed, rejected, by });
				ctx.logger?.info?.(`dsh-taskqueue: [sign] 计划 ${planId} ${decision === "accept" ? "签收" : "拒签"} (signed=${signed}, rejected=${rejected})`);
				return { ok: true, value: { planId, decision, signed, rejected } };
			}
			case "plan.import": {
				const rt = await gateApi.ensureReady();
				if (rt.status !== "ok") return { ok: false, error: { code: "gates-unavailable", message: `判据运行器不可用 (${rt.status}${rt.reason ? ": " + rt.reason : ""})` } };
				const gateIds = new Set((rt.gates ?? []).map((g) => g.id));
				const v = validatePlanSpec(payload?.plan, { gateIds });
				if (!v.ok) return { ok: false, error: { code: "bad-plan", message: v.errors.join("; ") } };
				const pc = await loadPlans();
				const existing = pc.plans?.[v.spec.planId];
				if (existing && existing.planHash !== v.planHash) return { ok: false, error: { code: "plan-conflict", message: "同 planId 已导入且 planHash 不同; 修改计划请换 planId" } };
				const created = [];
				await mutateState((state) => {
					const tasksNew = makeTasksFromPlan(v.spec, { now: new Date().toISOString(), nextId: nextTaskId(state) });
					for (const t of tasksNew) {
						t.planHash = v.planHash;
						t.preauth = { ok: t.release !== "sign", planHash: v.planHash, at: new Date().toISOString(), by: "plan-import" };
					}
					state.tasks.push(...tasksNew);
					created.push(...tasksNew.map((t) => t.id));
					return tasksNew.length;
				});
				await mutatePlans((cur) => ({ ...cur, plans: { ...cur.plans, [v.spec.planId]: { ...v.spec, planHash: v.planHash, importedAt: new Date().toISOString(), gateHashes: Object.fromEntries((rt.gates ?? []).map((g) => [g.id, g.sha256])), stageState: {} } } }));
				appendDiag({ event: "plan.imported", planId: v.spec.planId, planHash: v.planHash, taskIds: created });
				ctx.logger?.info?.(`dsh-taskqueue: [plans] 计划 ${v.spec.planId} 已导入 (${created.length} 阶段, planHash=${v.planHash.slice(0, 12)})`);
				return { ok: true, value: { planId: v.spec.planId, planHash: v.planHash, taskIds: created } };
			}
			case "plan.list": {
				const pc = await loadPlans();
				return { ok: true, value: { plans: Object.values(pc.plans ?? {}).map((p) => planSummary(p, p)) } };
			}
			case "plan.get": {
				const planId = payload?.planId;
				const p = planId ? planOf(planId) : null;
				if (!p) return { ok: false, error: { code: "not-found", message: "planId 不存在" } };
				return { ok: true, value: planSummary(p, p) };
			}
			case "edit": {
				const id = payload?.id;
				if (!Number.isInteger(id)) return { ok: false, error: { code: "bad-request", message: "需要 id(整数)" } };
				const hasContent = !!payload && Object.prototype.hasOwnProperty.call(payload, "content");
				const hasTrigger = !!payload && Object.prototype.hasOwnProperty.call(payload, "trigger");
				const hasTarget = !!payload && Object.prototype.hasOwnProperty.call(payload, "target");
				// v0.16.0: 新增载荷（全部 additive：不传 = 不改动该字段）
				const hasRepeat = !!payload && Object.prototype.hasOwnProperty.call(payload, "repeat");
				const hasDefer = !!payload && Object.prototype.hasOwnProperty.call(payload, "deferToOffpeak");
				const hasModel = !!payload && Object.prototype.hasOwnProperty.call(payload, "model");
				const hasTemplate = !!payload && Object.prototype.hasOwnProperty.call(payload, "template");
				// v0.19.0（#423）：attachments 可选（全量列表：keep 保留原附件 + 新上传）；不传 = 不改附件
				const hasAttachments = !!payload && Object.prototype.hasOwnProperty.call(payload, "attachments");
				const hasWorkspaceId = !!payload && Object.prototype.hasOwnProperty.call(payload, "workspaceId");
				if (!hasContent && !hasTrigger && !hasTarget && !hasRepeat && !hasDefer && !hasModel && !hasTemplate && !hasAttachments && !hasWorkspaceId) {
					return { ok: false, error: { code: "bad-request", message: "需要 content / trigger / target / workspaceId / repeat / deferToOffpeak / model / template / attachments 至少一项" } };
				}
				let content = null;
				if (hasContent) {
					content = typeof payload.content === "string" ? payload.content.trim() : "";
					if (!content) return { ok: false, error: { code: "bad-request", message: "content 需为非空字符串" } };
				}
				let trigRes = { trigger: null, at: null, error: null };
				if (hasTrigger) {
					trigRes = normalizePanelTrigger(payload);
					if (trigRes.error) return { ok: false, error: { code: "bad-request", message: trigRes.error } };
				}
				let targetRes = { target: null, error: null };
				if (hasTarget) {
					targetRes = normalizePanelTarget(payload);
					if (targetRes.error) return { ok: false, error: { code: "bad-request", message: targetRes.error } };
				}
				// v0.18.5: 面板编辑同样把入队会话 id 作为新建会话目标的 cwd 线索（指定会话目标不受影响）
				const contextSessionId = payload?.sessionId && ((targetRes.target && targetRes.target.mode !== "session") || (!targetRes.target && hasWorkspaceId))
					? String(payload.sessionId) : null;
				const explicitWorkspaceId = typeof payload?.workspaceId === "string" && payload.workspaceId.trim() ? payload.workspaceId.trim() : null;
				if (explicitWorkspaceId) {
					let registry = null;
					try { registry = ctx.get?.("workspaceRegistry") ?? null; } catch { registry = null; }
					const wsCheck = resolveExplicitWorkspace(registry, explicitWorkspaceId);
					if (!wsCheck.workspace) return { ok: false, error: { code: "bad-request", message: `workspaceId 不存在: ${explicitWorkspaceId}` } };
				}
				let repeatRes = { repeat: null, error: null };
				if (hasRepeat) {
					repeatRes = normalizeRepeatPayload(payload.repeat);
					if (repeatRes.error) return { ok: false, error: { code: "bad-request", message: repeatRes.error } };
				}
				let modelRes = { model: null, error: null };
				if (hasModel) {
					modelRes = validateModelPayload(payload.model);
					if (modelRes.error) return { ok: false, error: { code: "bad-request", message: modelRes.error } };
				}
				let templateRes = { template: null, error: null };
				if (hasTemplate) {
					templateRes = normalizeTaskTemplate(payload.template);
					if (templateRes.error) return { ok: false, error: { code: "bad-request", message: templateRes.error } };
				}
				// v0.19.0（#423）：附件更新/删除 —— 先按当前任务校验 keep 下标并保存新图，再进串行状态写入
				//   （saveAttachments 是宿主 I/O，放锁外；写前再核一次原附件快照，避免编辑期间被别处改动）。
				let attachmentEdit = null;
				if (hasAttachments) {
					const preState = await readState();
					const preTask = preState.tasks.find((x) => x.id === id && x.status === "pending");
					if (!preTask) return { ok: false, error: { code: "not-found", message: `未找到排队中的任务 #${id}` } };
					const limitsNow = attachmentLimitsSafe();
					const planRes = normalizeEditAttachments(payload.attachments, preTask.attachments, limitsNow);
					if (planRes.error) return { ok: false, error: { code: "bad-request", message: planRes.error } };
					let savedNow = [];
					if (planRes.newParts.length) {
						const savedRes = await saveAttachmentsSafe(planRes.newParts);
						if (!savedRes.ok) {
							const code = savedRes.reason === "attachments" ? "attachment-unavailable" : "attachment-save-failed";
							let at = savedRes.index;
							if (Number.isInteger(at)) {
								const planIdx = planRes.plan.findIndex((p) => p.kind === "new" && p.pos === at);
								if (planIdx >= 0) at = planIdx;
							}
							return { ok: false, error: { code, message: `附件保存失败: ${savedRes.reason}${Number.isInteger(at) ? `（第 ${at + 1} 个）` : ""}` } };
						}
						savedNow = Array.isArray(savedRes.attachments) ? savedRes.attachments : [];
					}
					attachmentEdit = {
						plan: planRes.plan,
						existing: Array.isArray(preTask.attachments) ? preTask.attachments : [],
						existingSnapshot: JSON.stringify(Array.isArray(preTask.attachments) ? preTask.attachments : []),
						saved: savedNow
					};
					void appendDiag({ event: "edit.attachments-saved", taskId: id, kept: planRes.plan.filter((p) => p.kind === "keep").length, added: savedNow.length });
				}
				return await mutateState(async (state) => {
					const t = state.tasks.find((x) => x.id === id && x.status === "pending");
					if (!t) return { ok: false, error: { code: "not-found", message: `未找到排队中的任务 #${id}` } };
					if (attachmentEdit) {
						if (JSON.stringify(Array.isArray(t.attachments) ? t.attachments : []) !== attachmentEdit.existingSnapshot) {
							return { ok: false, error: { code: "conflict", message: "任务附件在编辑期间已发生变化，请刷新后重试" } };
						}
						const nextAtts = composeEditAttachments(attachmentEdit.plan, attachmentEdit.existing, attachmentEdit.saved);
						if (nextAtts.length !== attachmentEdit.plan.length) return { ok: false, error: { code: "internal", message: "附件重建条目数不一致，未保存" } };
						if (nextAtts.length) t.attachments = nextAtts; else delete t.attachments;
					}
					if (hasContent) t.content = content;
					if (hasTrigger) {
						// v0.16.7（任务 #400）：待办（trigger=none）与有条件下发互转 —— 转正赋正式序列号；转待办撤号改草稿号。
						const wasDraft = isDraftTask(t);
						if (trigRes.trigger === "at") { t.scheduledAt = trigRes.at; delete t.trigger; }
						else if (trigRes.trigger === "restart") { t.trigger = "restart"; delete t.scheduledAt; }
						else if (trigRes.trigger === TRIGGER_NONE) {
							delete t.scheduledAt; delete t.trigger;
							t.trigger = TRIGGER_NONE;
							if (Number.isInteger(t.id) && t.id > 0) t.id = nextDraftId(state); // 撤号（序列号空洞不回填）
						}
						else { delete t.trigger; delete t.scheduledAt; }
						if (wasDraft && trigRes.trigger !== TRIGGER_NONE && trigRes.trigger !== null) {
							delete t.trigger;
							assignTaskSerial(state, t); // 待办指定下发条件 ⇒ 此刻才赋正式序列号
						}
						// 换触发方式 ⇒ 重复与推迟只对指定时间有意义，一并清掉（如实不残留死字段）
						if (trigRes.trigger !== "at") { delete t.repeat; delete t.occurrence; delete t.skipped; delete t.seriesId; delete t.seriesTotal; delete t.seriesBaseAt; delete t.deferToOffpeak; }
					}
					let workspaceApplied = false;
					if (targetRes.target) {
						if (targetRes.target.mode === "session") {
							t.sessionId = targetRes.target.sessionId;
							t.targetMode = "session";
							delete t.workspaceId; // 指定会话目标不再保留新建会话的工作区绑定
						} else {
							delete t.sessionId;
							delete t.ownSession;
							delete t.confirmMessageId;
							delete t.taskSession;
							delete t.sessionSerial;
							t.targetMode = targetRes.target.mode; // new_once | new_each
							// 显式 workspaceId 优先；无则入队会话/唯一工作区兜底；多工作区同目录不猜。
							applyNewSessionTarget(t, contextSessionId, t.cwd ?? process.cwd(), explicitWorkspaceId);
							workspaceApplied = true;
						}
					}
					if (hasWorkspaceId && !workspaceApplied && (!targetRes.target || targetRes.target.mode !== "session") && normalizeTargetMode(t) !== "session") {
						applyNewSessionTarget(t, contextSessionId, t.cwd ?? process.cwd(), explicitWorkspaceId);
					}
					if (hasRepeat) {
						if (repeatRes.repeat) {
							if (!t.scheduledAt) return { ok: false, error: { code: "bad-request", message: "repeat 只对 trigger=at（指定时间）开放" } };
							const same = !!t.repeat && t.repeat.intervalMs === repeatRes.repeat.intervalMs && (t.repeat.count ?? null) === (repeatRes.repeat.count ?? null);
							t.repeat = repeatRes.repeat;
							if (!same) {
								// 间隔/次数变了 ⇒ 序列重新起算（发生点从当前 scheduledAt 重新计数）
								t.occurrence = 1;
								t.skipped = 0;
								t.seriesId = t.seriesId ?? randomUUID();
								t.seriesTotal = repeatRes.repeat.count;
								t.seriesBaseAt = t.scheduledAt;
								delete t.seriesEnded;
							}
						} else {
							delete t.repeat; delete t.occurrence; delete t.skipped; delete t.seriesId; delete t.seriesTotal; delete t.seriesBaseAt; delete t.deferToOffpeak;
						}
					}
					if (hasDefer) {
						if (payload.deferToOffpeak === true) {
							if (!t.scheduledAt) return { ok: false, error: { code: "bad-request", message: "deferToOffpeak 只对 trigger=at（指定时间）开放" } };
							t.deferToOffpeak = true;
						} else delete t.deferToOffpeak;
					}
					if (hasModel) {
						if (modelRes.model) t.model = modelRes.model;
						else delete t.model;
					}
					if (hasTemplate) {
						const settingsNow = (await readDispatchSettings()).settings;
						if (templateRes.template) {
							const probeTask = { ...t, template: templateRes.template };
							const composed = resolveDispatchTemplates(probeTask, settingsNow);
							const v = validateDispatchTemplates({ prefix: composed.prefix, suffix: composed.suffix });
							if (!v.ok) return { ok: false, error: { code: "bad-request", message: `任务级模板校验失败: ${v.errors.join("；")}` } };
							t.template = templateRes.template;
						} else delete t.template;
					}
					if (state.locks) delete state.locks[id]; // 保存成功即释放编辑锁
					return { ok: true, value: {
						id: t.id, content: t.content,
						trigger: t.trigger ?? null, scheduledAt: t.scheduledAt ?? null,
						draft: isDraftTask(t),
						targetMode: normalizeTargetMode(t), sessionId: t.sessionId ?? null,
						workspaceId: t.workspaceId ?? null,
						cwd: t.cwd ?? null,
						repeat: t.repeat ? { intervalMs: t.repeat.intervalMs, count: t.repeat.count ?? null } : null,
						deferToOffpeak: t.deferToOffpeak === true,
						model: t.model ?? null,
						template: t.template ?? null,
						attachmentCount: Array.isArray(t.attachments) ? t.attachments.length : 0
					} };
				});
			}
			case "cancel": {
				const id = payload?.id;
				if (!Number.isInteger(id)) return { ok: false, error: { code: "bad-request", message: "需要 id(整数)" } };
				return await mutateState(async (state) => {
					const r = await cancelTask(state, id);
					if (r.kind === "error") return { ok: false, error: { code: "not-found", message: r.text } };
					if (state.locks) delete state.locks[id];
					return { ok: true, value: { id, text: r.text } };
				});
			}
			case "runnow": case "run-now": {
				// E6: payload.force=true 才允许人工重排历史/终态任务 (面板按钮不带 force, 行为不变)
				// ★批一 b.3: `runnow` 为主端点；旧名 `run-now` 保留为**别名**（EPS 两者都注册，不破坏既有调用方）
				const id = payload?.id;
				const force = payload?.force === true;
				if (!Number.isInteger(id)) return { ok: false, error: { code: "bad-request", message: "需要 id(整数)" } };
				return await mutateState(async (state) => {
					const t = state.tasks.find((x) => x.id === id && (x.status === "pending" || force));
					if (!t) return { ok: false, error: { code: "not-found", message: `未找到排队中的任务 #${id}` } };
					const wasTerminal = t.status !== "pending";
					if (wasTerminal) requeueForManualForce(t);
					if (isTaskLocked(state, t)) {
						return { ok: false, error: { code: "locked", message: `任务 #${id} 正在编辑中, 暂不能派发 (保存或取消编辑后再试)` } };
					}
					const settingsNow = (await readDispatchSettings()).settings;
					const tmode = normalizeTargetMode(t);
					// v0.16.7（任务 #400）：人工「立即派发」新建会话同样算「新建会话第一条派发」（尾部提示策略输入）
					let freshSession = false;
					if (tmode !== "session" && (tmode === "new_each" || !t.sessionId)) {
						try { const created = await ensureDispatchSession(state, t, settingsNow); freshSession = !!created; }
						catch (err) { return { ok: false, error: { code: "session-create-failed", message: `创建任务会话失败: ${String(err?.message ?? err)}` } }; }
					}
					const agent = await findTargetAgent(state, t, settingsNow);
					if (!agent) return { ok: false, error: { code: "unavailable", message: "任务绑定会话已离线且无兜底会话, 稍后再试" } };
					// v0.16.0: 人工「立即派发」照常推进重复序列（历史/终态任务 force 重排不推进，避免复活已结束的序列）
					await dispatchTask(state, t, agent, { force: true, settings: settingsNow, seriesAdvance: !wasTerminal, freshSession });
					// v0.16.7（任务 #400）：待办任务派发时已赋正式序列号 ⇒ 卡片/回执按**赋号后的真实 id**
					const realId = Number.isInteger(t.id) ? t.id : id;
					// 段Q（#A117 §3 口径表 v3）：**面板按钮「立即派发」⇒ 独立卡**（唯一例外）。
					appendQueueBanner(agent?.session, {
						taskId: realId,
						queueOrigin: "dispatch",
						title: `任务 #${realId} 已派发`,
						lines: [`内容: ${t.content}`, `派发到: ${shortSession(agent.id)}`],
						uniq: true
					});
					return { ok: true, value: { id: realId, text: `任务 #${realId} 已立即派发到 ${shortSession(agent.id)}` } };
				});
			}
			case "editstart": {
				const id = payload?.id;
				if (!Number.isInteger(id)) return { ok: false, error: { code: "bad-request", message: "需要 id(整数)" } };
				return await mutateState(async (state) => {
					const t = state.tasks.find((x) => x.id === id && x.status === "pending");
					if (!t) return { ok: false, error: { code: "not-found", message: `未找到排队中的任务 #${id}` } };
					state.locks = state.locks ?? {};
					state.locks[id] = { sessionId: t.sessionId ?? null, since: new Date().toISOString() };
					return { ok: true, value: { id } };
				});
			}
			case "editend": {
				const id = payload?.id;
				if (!Number.isInteger(id)) return { ok: false, error: { code: "bad-request", message: "需要 id(整数)" } };
				return await mutateState(async (state) => {
					if (state.locks) delete state.locks[id];
					return { ok: true, value: { id } };
				});
			}
			// ── v0.7.0 错峰出行模式 ────────────────────────────────────────────
			// mode.get    → { enabled, peak, windowSource, peakSource, debug, exempt } 开关 + 实时时段 + 豁免 map
			// mode.set    { enabled }                               持久化开关 (写 MODE_FILE, 保留 exempt/debug)
			// mode.exempt { sessionId, exempt } (v0.8.0)            单会话豁免切换 (高峰照常发送)
			// mode.debug  { debug: auto|peak|offpeak } (v0.8.3)     强制当前时段 (调试; 客户端拦截与服务端派发同口径)
			// diag        { event, ...} (v0.8.3)                    客户端诊断上报 (落 log/taskqueue/offpeak-debug.log)
			// diag.get    → { recent, file }                        回读最近诊断 (无控制台远程取证)
			// add         { content, sessionId }                    客户端拦截后入队 (绑指定会话,
			//                                                        与 queue_add 工具同路径, 零 token)
			// ui.get / ui.set：左栏入口显隐（界面偏好，独立 ui.json；计划书 d.3）
			case "ui.get": {
				return { ok: true, value: { ui: await readUiPrefs() } };
			}
			case "ui.set": {
				const raw = payload && payload.ui && typeof payload.ui === "object" ? payload.ui : payload;
				if (!raw || typeof raw !== "object") return { ok: false, error: { code: "bad-request", message: "缺少 ui 对象" } };
				const patch = {};
				for (const [k, v] of Object.entries(raw)) {
					if (k !== "sidebarEntry") return { ok: false, error: { code: "bad-request", message: `未知字段 ui.${k}` } };
					if (typeof v !== "boolean") return { ok: false, error: { code: "bad-request", message: "ui.sidebarEntry 必须是布尔值" } };
					patch.sidebarEntry = v;
				}
				if (!Object.keys(patch).length) return { ok: false, error: { code: "bad-request", message: "ui 没有可保存的字段" } };
				const w = await writeUiPrefs(patch);
				if (!w.ok) return w;
				return { ok: true, value: { ui: w.ui } };
			}
			case "mode.get": {
				await syncPausePolicy(); // 边界自动管理 (每 epoch 一次; UI 15s 轮询即能反映)
				const mode = await readMode();
				const windowsNow = await resolveWindows();
				await withStepBudget(() => loadStepBudgetJournal()).catch(() => {});
				return { ok: true, value: { ...modeOut(mode, windowsNow), diag: diagRecent.slice(-8) } };
			}
			case "mode.set": {
				// 缺省 = 不改动该字段; ⚠️ P1: 用 patchMode **收窄写**, 绝不手列键集重建 mode (会丢 pauseExempt/pauseEpoch)
				const patch = {};
				if (payload && Object.prototype.hasOwnProperty.call(payload, "enabled")) patch.enabled = payload.enabled === true;
				if (payload && Object.prototype.hasOwnProperty.call(payload, "pause")) {
					patch.pause = payload.pause !== false;
					patch.pauseManual = patch.pause; // v0.10.0: RPC/命令切 pause = **手动覆盖**
				}
				// v0.13.2（2026-11-27 d.4）: 高峰自动开启暂停开关（收窄写；不影响 pause/pauseManual 现值）
				if (payload && Object.prototype.hasOwnProperty.call(payload, "autoPeakPause")) patch.autoPeakPause = payload.autoPeakPause !== false;
				// v0.21.0: 错峰步数宽限开关/步数（收窄写；非法值拒收、原值不变）
				if (payload && Object.prototype.hasOwnProperty.call(payload, "stepBudgetEnabled")) patch.stepBudgetEnabled = payload.stepBudgetEnabled === true;
				if (payload && Object.prototype.hasOwnProperty.call(payload, "stepBudgetSteps")) {
					const rawSteps = payload.stepBudgetSteps;
					const n = typeof rawSteps === "number" ? rawSteps : Number(rawSteps);
					if (!Number.isInteger(n) || n < 1 || n > 50) return { ok: false, error: { code: "bad-request", message: "stepBudgetSteps 必须是 1..50 的整数" } };
					patch.stepBudgetSteps = n;
				}
				const { mode: next } = await patchMode(patch);
				// v0.21.0 解耦：开宽限时释放暂停等待者（宽限优先接管）；关暂停只释放暂停等待者，不释放宽限 active；
				// 只有显式 stepBudgetEnabled=false 才释放 active 宽限（pending 仍低谷续跑）。
				const budgetExplicit = payload && Object.prototype.hasOwnProperty.call(payload, "stepBudgetEnabled");
				if (budgetExplicit && payload.stepBudgetEnabled === true) releaseAllForReason("step-budget-on");
				if (next.pause === false) releaseAllForReason("pause-off");
				if (budgetExplicit && payload.stepBudgetEnabled === false) await stepBudgetReleaseAll("feature-off").catch(() => {});
				const windowsNow = await resolveWindows();
				return { ok: true, value: modeOut(next, windowsNow) };
			}
			case "mode.pause": {
				if (typeof payload?.pause !== "boolean") {
					return { ok: false, error: { code: "bad-request", message: "需要 pause(布尔)" } };
				}
				const { mode: next } = await patchMode({ pause: payload.pause, pauseManual: payload.pause }); // 手动覆盖 (收窄写)
				await appendDiag({ event: payload.pause ? "pause.switch-on" : "pause.switch-off", via: "rpc" });
				if (!payload.pause) releaseAllForReason("pause-off"); // v0.21.0 解耦：关暂停不释放步数宽限 active
				const windowsNow = await resolveWindows();
				return { ok: true, value: modeOut(next, windowsNow) };
			}
			// v0.10.0: payload 支持 {sessionId, exempt?} 与 {sessionId, pauseExempt?} —— 两个会话级豁免同端点 (返回两者)
			case "mode.exempt": case "mode.pauseExempt": {
				const sessionId = typeof payload?.sessionId === "string" ? payload.sessionId : "";
				if (!sessionId) {
					return { ok: false, error: { code: "bad-request", message: "需要 sessionId(当前会话)" } };
				}
				const cur = await readMode();
				const has1 = payload && Object.prototype.hasOwnProperty.call(payload, "exempt");
				const has2 = payload && Object.prototype.hasOwnProperty.call(payload, "pauseExempt");
				if (!has1 && !has2) return { ok: false, error: { code: "bad-request", message: "需要 exempt 或 pauseExempt(布尔)" } };
				if (has1) await setExemptMap(sessionId, payload.exempt === true);
				if (has2) {
					const m = { ...cur.pauseExempt };
					if (payload.pauseExempt === true) m[sessionId] = true; else delete m[sessionId];
					await patchMode({ pauseExempt: m }); // P1: 收窄写, 不整份回写
					// S2 打开 ⇒ 该会话已暂停的回合立即释放 (不等轮询)
					if (payload.pauseExempt === true) { const w = pauseWaiters.get(sessionId); if (w) releaseWaiter(w, "pause-exempt"); }
				}
				if (has1 && payload.exempt === true) { const w = pauseWaiters.get(sessionId); if (w) releaseWaiter(w, "exempt"); }
				await appendDiag({ event: "mode.exempt", via: "rpc", exempt: has1 ? payload.exempt === true : undefined, pauseExempt: has2 ? payload.pauseExempt === true : undefined, sessionId: shortSession(sessionId) });
				const windowsNow = await resolveWindows();
				return { ok: true, value: modeOut(await readMode(), windowsNow) };
			}
			// v0.8.3 强制时段 (debug): 平峰期实测错峰功能用 —— "peak" = 当作高峰(消息入队/队列不派发),
			// "offpeak" = 当作平峰(消息直发/到期任务立即派发), "auto" = 恢复官方页判定。
			case "mode.debug": {
				const debug = normalizeDebug(payload?.debug);
				const raw = typeof payload?.debug === "string" ? payload.debug : "";
				if (raw && debug === "auto" && raw !== "auto") {
					return { ok: false, error: { code: "bad-request", message: `debug 只接受 ${DEBUG_VALUES.join(" / ")}` } };
				}
				const cur = await readMode();
				await patchMode({ debug }); // P1: 收窄写 (绝不手列键集重建 mode)
				const windowsNow = await resolveWindows();
				await appendDiag({ event: "mode.debug", debug });
				if (debug === "offpeak") releaseAllForReason("debug-offpeak"); // ★批一 b.2: 强制平峰 ≠ 真实低谷 ⇒ 独立原因码
				return { ok: true, value: modeOut({ ...cur, debug }, windowsNow) };
			}
			// v0.8.3 客户端诊断: 错峰拦截器在浏览器里, 静默失效时无从取证 —— 客户端 apply/渲染/命中都上报。
			case "diag": {
				const event = typeof payload?.event === "string" ? payload.event.slice(0, 64) : "unknown";
				const rest = (payload && typeof payload === "object") ? { ...payload } : {};
				delete rest.event;
				await appendDiag({ event, ...rest });
				return { ok: true, value: { file: DIAG_LOG } };
			}
			case "diag.get": {
				return { ok: true, value: { recent: diagRecent.slice(-20), file: DIAG_LOG } };
			}
			// ── 批四: 派发文案配置（开头/结尾模板） ──────────────────────────
			// config.get → { settings:{prefix,suffix}, defaults, placeholders, limits, schemaVersion, source, warnings, invalid }
			// config.set {prefix?, suffix?} → { settings, warnings } | { ok:false, error }
			case "config.get": {
				const r = await readDispatchSettings();
				const hostSel = normalizeModelObject(hostDefaultSelection());
				return { ok: true, value: {
					settings: r.settings,
					defaults: { ...DISPATCH_TEMPLATE_DEFAULTS },
					placeholders: DISPATCH_PLACEHOLDERS,
					limits: DISPATCH_TEMPLATE_LIMITS,
					schemaVersion: DISPATCH_SETTINGS_SCHEMA,
					source: r.source,
					warnings: r.warnings ?? [],
					invalid: r.ok ? null : r.reason,
					// v0.16.0 additive: 类型模板键集 / 当前宿主新会话默认（"跟随宿主"的显示基准）/ 档位取值
					templateTypes: DISPATCH_TEMPLATE_TYPES,
					hostDefault: hostSel,
					efforts: MODEL_EFFORTS,
					modelSource: r.settings.model ? "file" : "host",
					legacySchema: r.legacySchema ?? null,
					// v0.16.7（任务 #400）：尾部重命名提示策略（off 默认 / newSessionFirst 仅新建会话第一条）
					renameHintPolicy: r.settings.renameHintPolicy,
					renameHintPolicies: RENAME_HINT_POLICIES,
					renameHintPolicyDefault: RENAME_HINT_POLICY_DEFAULT,
					// v0.23.0（新功能）：高峰期前置提示（默认空串 = 不发送；占位符 {steps} 取错峰步数）
					peakNotice: r.settings.peakNotice,
					peakNoticeDefault: PEAK_NOTICE_DEFAULT,
					peakNoticeLimits: { max: PEAK_NOTICE_MAX },
					peakNoticePlaceholders: PEAK_NOTICE_PLACEHOLDERS
				} };
			}
			case "config.set": {
				const patch = {};
				if (payload && Object.prototype.hasOwnProperty.call(payload, "prefix")) patch.prefix = typeof payload.prefix === "string" ? payload.prefix : String(payload.prefix ?? "");
				if (payload && Object.prototype.hasOwnProperty.call(payload, "suffix")) patch.suffix = typeof payload.suffix === "string" ? payload.suffix : String(payload.suffix ?? "");
				// v0.16.0: templates（三类，逐字段收窄）/ model（null = 恢复跟随宿主）
				if (payload && Object.prototype.hasOwnProperty.call(payload, "templates")) {
					if (payload.templates !== null && (typeof payload.templates !== "object" || Array.isArray(payload.templates))) {
						return { ok: false, error: { code: "bad-request", message: "templates 必须是对象（或 null 表示全部恢复默认）" } };
					}
					patch.templates = payload.templates;
				}
				if (payload && Object.prototype.hasOwnProperty.call(payload, "model")) {
					const m = validateModelPayload(payload.model);
					if (m.error) return { ok: false, error: { code: "bad-request", message: m.error } };
					patch.model = m.model;
				}
				// v0.16.7（任务 #400）：尾部重命名提示策略
				if (payload && Object.prototype.hasOwnProperty.call(payload, "renameHintPolicy")) {
					if (!RENAME_HINT_POLICIES.includes(payload.renameHintPolicy)) {
						return { ok: false, error: { code: "bad-request", message: `renameHintPolicy 必须是 ${RENAME_HINT_POLICIES.join(" / ")} 之一` } };
					}
					patch.renameHintPolicy = payload.renameHintPolicy;
				}
				// v0.23.0：高峰期前置提示（空串 = 不发送/清空）
				if (payload && Object.prototype.hasOwnProperty.call(payload, "peakNotice")) {
					if (typeof payload.peakNotice !== "string") {
						return { ok: false, error: { code: "bad-request", message: "peakNotice 必须是字符串（空串 = 不发送）" } };
					}
					patch.peakNotice = payload.peakNotice;
				}
				if (!Object.keys(patch).length) return { ok: false, error: { code: "bad-request", message: "需要 prefix / suffix / templates / model / renameHintPolicy / peakNotice 至少一项" } };
				const r = await writeDispatchSettings(patch);
				if (!r.ok) return { ok: false, error: r.error };
				void appendDiag({ event: "dispatch.settings-set", fields: Object.keys(patch), prefixLen: r.settings.prefix.length, suffixLen: r.settings.suffix.length, renameHintPolicy: r.settings.renameHintPolicy, peakNoticeLen: r.settings.peakNotice.length, warnings: (r.warnings ?? []).length });
				return { ok: true, value: {
					settings: r.settings,
					defaults: { ...DISPATCH_TEMPLATE_DEFAULTS },
					warnings: r.warnings ?? [],
					hostDefault: normalizeModelObject(hostDefaultSelection()),
					modelSource: r.settings.model ? "file" : "host",
					schemaVersion: DISPATCH_SETTINGS_SCHEMA,
					peakNoticeDefault: PEAK_NOTICE_DEFAULT,
					peakNoticeLimits: { max: PEAK_NOTICE_MAX },
					peakNoticePlaceholders: PEAK_NOTICE_PLACEHOLDERS
				} };
			}
			case "add": {
				const content = typeof payload?.content === "string" ? payload.content.trim() : "";
				if (!content) {
					return { ok: false, error: { code: "bad-request", message: "需要 content(非空字符串)" } };
				}
				const targetRes = normalizePanelTarget(payload);
				if (targetRes.error) return { ok: false, error: { code: "bad-request", message: targetRes.error } };
				const trigRes = normalizePanelTrigger(payload);
				if (trigRes.error) return { ok: false, error: { code: "bad-request", message: trigRes.error } };
				// v0.25.0（0.4 显式工作区）：新建会话目标可带显式 workspaceId；仅按 id 精确解析，不按目录/标题猜。
				const explicitWorkspaceId = typeof payload?.workspaceId === "string" && payload.workspaceId.trim() ? payload.workspaceId.trim() : null;
				const newSessionTarget = !!(targetRes.target && targetRes.target.mode !== "session");
				if (explicitWorkspaceId && newSessionTarget) {
					let registry = null;
					try { registry = ctx.get?.("workspaceRegistry") ?? null; } catch { registry = null; }
					const wsCheck = resolveExplicitWorkspace(registry, explicitWorkspaceId);
					if (!wsCheck.workspace) return { ok: false, error: { code: "bad-request", message: `workspaceId 不存在: ${explicitWorkspaceId}` } };
				}
				const legacySessionId = typeof payload?.sessionId === "string" ? payload.sessionId : null;
				const sessionId = targetRes.target
					? (targetRes.target.mode === "session" ? targetRes.target.sessionId : null)
					: legacySessionId;
				if (!targetRes.target && !sessionId) {
					return { ok: false, error: { code: "bad-request", message: "需要 sessionId(当前会话) 或 target" } };
				}
				// v0.18.5: 非指定会话目标时 payload.sessionId 只作 cwd 线索, 不改变绑定语义
				const contextSessionId = targetRes.target && targetRes.target.mode !== "session" && typeof payload?.sessionId === "string"
					? payload.sessionId : null;
				const at = trigRes.trigger === "at" ? trigRes.at : null;
				const when = trigRes.trigger === "restart" ? "restart" : null;
				// v0.16.0 新增载荷（additive）：repeat / deferToOffpeak / model / template
				const hasRepeat = !!payload && Object.prototype.hasOwnProperty.call(payload, "repeat");
				const hasDefer = !!payload && Object.prototype.hasOwnProperty.call(payload, "deferToOffpeak");
				const hasModel = !!payload && Object.prototype.hasOwnProperty.call(payload, "model");
				const hasTemplate = !!payload && Object.prototype.hasOwnProperty.call(payload, "template");
				const repeatRes = hasRepeat ? normalizeRepeatPayload(payload.repeat) : { repeat: null, error: null };
				if (repeatRes.error) return { ok: false, error: { code: "bad-request", message: repeatRes.error } };
				if (repeatRes.repeat && trigRes.trigger !== "at") {
					return { ok: false, error: { code: "bad-request", message: "repeat 只对 trigger=at（指定时间）开放" } };
				}
				const modelRes = hasModel ? validateModelPayload(payload.model) : { model: null, error: null };
				if (modelRes.error) return { ok: false, error: { code: "bad-request", message: modelRes.error } };
				const templateRes = hasTemplate ? normalizeTaskTemplate(payload.template) : { template: null, error: null };
				if (templateRes.error) return { ok: false, error: { code: "bad-request", message: templateRes.error } };
				if (hasDefer && payload.deferToOffpeak === true && trigRes.trigger !== "at") {
					return { ok: false, error: { code: "bad-request", message: "deferToOffpeak 只对 trigger=at（指定时间）开放" } };
				}
				// v0.16.7（任务 #400）：trigger=none ⇒ 待办（不占序列号；id 用负数草稿号，直到人工派发/指定条件才赋号）
				const draft = trigRes.trigger === TRIGGER_NONE;
				if (draft && (repeatRes.repeat || (hasDefer && payload.deferToOffpeak === true))) {
					return { ok: false, error: { code: "bad-request", message: "待办任务（trigger=none）不能带 repeat / deferToOffpeak（先指定下发条件）" } };
				}
				// v0.21.0 task-9：任务级模板组合校验前置到任何 state 写入/附件保存之前（与 queue_add 同口径）。
				// 探针任务补齐 targetMode/trigger/repeat/defer 等字段；组合 = 任务 > 类型 > 全局。
				if (templateRes.template) {
					const settingsNow = (await readDispatchSettings()).settings;
					const probeTask = {
						id: 0, content,
						...(at ? { scheduledAt: at } : {}),
						...(when === "restart" ? { trigger: "restart" } : {}),
						...(draft ? { trigger: TRIGGER_NONE } : {}),
						...(targetRes.target ? { targetMode: targetRes.target.mode } : {}),
						...(repeatRes.repeat ? { repeat: repeatRes.repeat } : {}),
						...(hasDefer && payload.deferToOffpeak === true ? { deferToOffpeak: true } : {}),
						template: templateRes.template
					};
					const composed = resolveDispatchTemplates(probeTask, settingsNow);
					const v = validateDispatchTemplates({ prefix: composed.prefix, suffix: composed.suffix });
					if (!v.ok) return { ok: false, error: { code: "bad-request", message: `任务级模板校验失败: ${v.errors.join("；")}` } };
				}
				// 2026-12-11（任务队列附件支持，方案 A）：可选附件（图片/文件 base64）⇒ 经 host-compat seam 存成宿主附件引用
				const hasAttachments = !!payload && Object.prototype.hasOwnProperty.call(payload, "attachments");
				let savedAttachments = [];
				if (hasAttachments) {
					const partsRes = normalizeAttachmentParts(payload.attachments, attachmentLimitsSafe());
					if (partsRes.error) return { ok: false, error: { code: "bad-request", message: partsRes.error } };
					if (partsRes.attachments.length) {
						const saved = await saveAttachmentsSafe(partsRes.attachments);
						if (!saved.ok) {
							const code = saved.reason === "attachments" ? "attachment-unavailable" : "attachment-save-failed";
							return { ok: false, error: { code, message: `附件保存失败: ${saved.reason}${Number.isInteger(saved.index) ? `（第 ${saved.index + 1} 个）` : ""}` } };
						}
						savedAttachments = Array.isArray(saved.attachments) ? saved.attachments : [];
						void appendDiag({ event: "enqueue.attachments-saved", count: savedAttachments.length, kinds: savedAttachments.map((a) => a.type) }); // taskId 在 mutateState 内才定义，此处只记附件面
					}
				}
				return await mutateState(async (state) => {
					const id = draft ? nextDraftId(state) : nextTaskId(state);
					// 绑客户端传来的会话: 先查 live agent (有则走完整入队含转正/横幅), 无则仅绑会话 id
					const agent = sessionId ? ctx.agents?.get?.(sessionId) ?? null : null;
					const r = await enqueueTask({
						state, id, content, at, when, agent, sessionId, draft, userInitiated: true,
						panelTarget: targetRes.target ? targetRes.target.mode : null,
						targetMode: targetRes.target ? targetRes.target.mode : null,
						repeat: repeatRes.repeat,
						deferToOffpeak: hasDefer && payload.deferToOffpeak === true,
						model: modelRes.model,
						template: templateRes.template,
						attachments: savedAttachments,
						provenance: {
							createdBySessionId: (typeof payload?.sessionId === "string" && payload.sessionId) ? payload.sessionId : (sessionId ?? null),
							// v0.21.0: 客户端错峰拦截走同一 RPC add（client.js 只发 content/sessionId[/attachments]）⇒ 按载荷形状区分；
							// 面板/外部的带条件 add 仍记 user_rpc。两者都不是 agent_tool，不参与「已布置错峰任务」判定。
							createdByKind: (!payload?.target && !payload?.trigger && !payload?.repeat && !payload?.deferToOffpeak && !payload?.model && !payload?.template && !Object.prototype.hasOwnProperty.call(payload ?? {}, "draft")) ? "client_intercept" : "user_rpc"
						}
					});
					const t = state.tasks.find((x) => x.id === id);
					if (t && targetRes.target) {
						t.targetMode = targetRes.target.mode;
						if (targetRes.target.mode !== "session") {
							// 面板"新建会话"任务: 入队不建会话, 到点派发时才建 (ensureDispatchSession)
							delete t.sessionId;
							delete t.ownSession;
							delete t.taskSession;
							delete t.confirmMessageId;
							// 显式 workspaceId 优先；无则入队会话所属工作区/唯一工作区兜底；多工作区同目录不猜归属。
							applyNewSessionTarget(t, contextSessionId, t.cwd ?? process.cwd(), explicitWorkspaceId);
						}
					}
					// v0.8.4: 回传 engaged (blank 会话已发转正确认 turn) —— 客户端诊断用, 也可远程确证防串台机制生效
					return { ok: true, value: {
						id: r.id, when: r.when, engaged: r.engaged === true,
						attachmentCount: savedAttachments.length, // 2026-12-11 additive：本任务附件数（0=无附件）
						
						draft: draft === true,
						targetMode: t ? normalizeTargetMode(t) : null,
						workspaceId: t?.workspaceId ?? null,
						cwd: t?.cwd ?? null,
						repeat: t && t.repeat ? { intervalMs: t.repeat.intervalMs, count: t.repeat.count ?? null } : null,
						deferToOffpeak: t ? t.deferToOffpeak === true : false,
						model: t?.model ?? null,
						template: t?.template ?? null
					} };
				});
			}
			default:
				return { ok: false, error: { code: "bad-request", message: `未知端点 ${endpoint}` } };
			}
		} catch (err) {
			ctx.logger?.warn?.(`dsh-taskqueue: /queue RPC ${endpoint} 失败: ${String(err?.message ?? err)}`);
			return { ok: false, error: { code: "internal", message: String(err?.message ?? err) } };
		}
	};
	registerRpc("/queue", queueRpcHandler, {});
	/** ★ 批 4 件②（「丙」）：**仅"能力未就绪"才订阅** ⇒ 就绪后补注册（`registerRpc` 内部幂等打标 ⇒ 防 `duplicate`）。 */
	try {
		if (!capOk("rpcHandle")) {
			const sub = subscribeCompatReady(ctx, (reason, r) => {
				readySubState = r.ok ? "registered" : "failed";
				readySubReason = r.ok ? `就绪订阅触发(${reason}) ⇒ RPC 已补注册` : `就绪订阅触发(${reason}) ⇒ 补注册失败: ${r.reason}`;
				ctx.logger?.info?.(`dsh-taskqueue: ${readySubReason}`);
			}, () => registerRpc("/queue", queueRpcHandler, {}));
			readySubState = sub.state;
			readySubReason = sub.reason;
		}
	} catch (err) { readySubState = "failed"; readySubReason = `订阅接线异常: ${String(err?.message ?? err)}`; }

	// ---------- 会话标题工具 (v0.3.0) ----------
	// agent 发现本会话第一条消息是队列自动派发任务时, 可在回答时顺手把会话标题
	// 改成更贴切的标题 (用户需求: "agent 顺便把当前的会话标题修改成合适的标题")。
	ctx.tools.register(defineTool({
		name: "session_rename",
		description: "把当前会话的标题修改为指定标题 (固定标题, 不会再次被自动生成覆盖; 适合在队列自动派发任务等场景给会话起个贴切的名字)",
		parameters: { title: { type: "string", required: true, description: "新会话标题" } },
		output: {
			schema: { type: "object", additionalProperties: false, properties: { text: { type: "string", required: true } } },
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (args, exec) => {
			const session = exec?.agent?.session;
			if (!session) throw new Error("无法获取当前会话");
			const normalized = String(args.title ?? "").trim();
			if (!normalized) throw new Error("标题不能为空");
			// 优先走 sessionTitle 服务 (规范化 + 固定 + 取代在途自动生成), 退化则直接 append
			// (source=user + messageSeqs=[] 满足标题不变式: user 来源必须空 messageSeqs)。
			const titles = ctx.get?.("sessionTitle");
			if (titles?.rename) {
				const accepted = titles.rename(session, normalized);
				return { text: `会话标题已改为: ${accepted.title}` };
			}
			session.append("session/title", {
				title: normalized,
				messageSeqs: [],
				source: { kind: "user" }
			});
			return { text: `会话标题已改为: ${normalized}` };
		},
		presentCall: (args) => ({ card: "generic", title: "修改会话标题", kind: "other", rawInput: args })
	}));
}
