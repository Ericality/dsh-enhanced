import { mkdirSync, appendFileSync, chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createUserMessage, isAgentLoopRequest } from "@deepseek-ai/dsh-llm";
/** ★批7 `T15`（`#A342`）：**稳定身份** `cardId` —— **同一次排程的 `scheduleId` 恒定**（排程卡与 `phase="invalid"` 自扫卡**共用同一身份** ⇒ 相位更新原地继承，不跳位）；缺 `scheduleId` ⇒ 显式 `null`。 */
const _cardIdOfSchedule = (scheduleId) => ((scheduleId === null || scheduleId === undefined || scheduleId === "") ? null
	: createHash("sha256").update("dsh-graceful-restart|restart|" + String(scheduleId)).digest("hex").slice(0, 32));
/** ★2026-12-22 方案 B：install 卡身份（与 restart 前缀区分；operationId 稳定 ⇒ 同卡原地更新）。 */
const _cardIdOfInstall = (operationId) => ((operationId === null || operationId === undefined || operationId === "") ? null
	: createHash("sha256").update("dsh-graceful-restart|install|" + String(operationId)).digest("hex").slice(0, 32));
/** install 卡 start/replace 记账（模块级；emit 成功才记，失败下次仍 replace:false 重试）。 */
const installCardStarted = new Set();
const installCardLastPhase = new Map();
/** install 卡逐 operationId 串行队列（防止相邻相位并发 emit 时都按 replace:false 发成 start）。 */
const installCardQueue = new Map();
const INSTALL_CARD_STATE_MAX = 256;
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { SETTINGS_DEFAULTS, SETTINGS_NUMBERS, SETTINGS_BOOLS, SETTINGS_STRINGS, SETTINGS_UI_DEFAULT, DEFAULT_CONTINUATION_TEXT, RESUME_SOURCE_KIND, cleanSettings, validateSettings } from "./settings.js";
import { countRestartRows, restartStatsValues } from "./counts.js";
import { pickAnchorFromIndex } from "./anchor.js";
import { PHASE, CONFIRM_NOTE, INSTALL_PHASE, titleOf, actionAuth, compatView, phaseText, phaseDesc, installPhaseText, installTitleOf } from "./phases.js";
import {
	DEFAULT_INSTALL_TIMEOUTS, QUIESCE_AUX_GRACE_MS, INSTALL_USAGE,
	canonicalJson, compareFingerprints, fingerprintParts, fingerprintSummary, normalizeModelSelection,
	normalizeInstallRequest, parseInstallCommand, readPackageMeta, renderSystemPrompt,
	sanitizeRequestForJournal, selfCheck, sha256Hex, toolSchemaOf, toErrorInfo
} from "./install.js";
import { toServiceQuestions, questionAnswerText, mergePendingQuestions, dropPendingQuestion, isValidPendingQuestion } from "./questions.js";
import { collectLiveJobs, buildJobRoster, formatJobRosterLines } from "./jobs-roster.js";
import { createFiberRuntime } from "./fiber-runtime.js";
export { cleanSettings, validateSettings, DEFAULT_CONTINUATION_TEXT, RESUME_SOURCE_KIND } from "./settings.js";
export { pickAnchorFromIndex } from "./anchor.js";

/** 数据根：DSH_HOME（缺省 ~/.dsh）；本插件自有数据落 <root>/plugin-data/graceful-restart/。 */
const DSH_HOME = process.env.DSH_HOME || join(homedir(), ".dsh");
const PLUGIN_DATA = join(DSH_HOME, "plugin-data", "graceful-restart");
/** 壳侧能力：桌面壳在 spawn 宿主时写入 DSH_DESKTOP_RESTART_IPC=1；只有该值为 1 才发 restart IPC。 */
const DESKTOP_RESTART_IPC = process.env.DSH_DESKTOP_RESTART_IPC === "1"
	&& typeof process.send === "function"
	&& Number.isInteger(process.ppid) && process.ppid > 0;
/** 运行在 Electron 桌面壳里的宿主：Desktop（Windows/macOS）不得自动退出，准备完成后等用户手动退出重开。 */
const IS_DESKTOP = Boolean(process.versions && process.versions.electron);
/** 桌面端手动重启口径（工具与命令描述、回报文案共用）。 */
const MANUAL_RESTART_NOTE = IS_DESKTOP
	? " 桌面端（Windows/macOS）不自动退出应用：停稳后抑制全部会话并显示全屏提示，必须由用户完全退出 DeepSeek Harness 后重新打开，重启后按恢复清单续跑。仅用于必须整进程重启的场景（官方 restart-required、需要干净进程态或用户明确要求）；插件安装/升级/启停与配置变更已由官方 HMR 自动生效，不要调用本工具。"
	: "";

// ---------- 插件配置（/api/graceful-restart/config，落 plugin-data/graceful-restart/settings.json，schemaVersion 1） ----------
const SETTINGS_FILE = process.env.DSH_GR_SETTINGS_FILE || join(PLUGIN_DATA, "settings.json");
const SETTINGS_SCHEMA = 1;
const settingsState = { mtimeMs: -1, value: { ...SETTINGS_DEFAULTS } };

/** 现读配置（按 mtime 失效；文件缺失回默认值，永不 throw）。 */
async function readSettings() {
	try {
		const st = await stat(SETTINGS_FILE);
		if (st.mtimeMs === settingsState.mtimeMs) return settingsState.value;
		const raw = JSON.parse(await readFile(SETTINGS_FILE, "utf8"));
		const clean = cleanSettings(raw && typeof raw === "object" && raw.settings ? raw.settings : raw);
		settingsState.mtimeMs = st.mtimeMs;
		settingsState.value = clean;
		return clean;
	} catch {
		return { ...SETTINGS_DEFAULTS };
	}
}

/** 落盘（合并后写全量，schemaVersion 1）。 */
async function writeSettings(patch) {
	const current = await readSettings();
	const merged = { ...current, ...(patch || {}) };
	if (patch && patch.ui && typeof patch.ui === "object") merged.ui = { ...current.ui, ...patch.ui };
	const next = cleanSettings(merged);
	try {
		mkdirSync(PLUGIN_DATA, { recursive: true });
		await writeFile(SETTINGS_FILE, JSON.stringify({ schemaVersion: SETTINGS_SCHEMA, settings: next }, null, 2), "utf8");
		settingsState.mtimeMs = -1;
		settingsState.value = next;
		return { ok: true, settings: next };
	} catch (err) {
		return { ok: false, message: String(err?.message ?? err) };
	}
}

/** 注册 /api/graceful-restart/config 的 get / set / reset（经 host-compat 通道面；失败如实 warn）。 */
function registerConfigApi(ctx) {
	const handler = async (endpoint, payload) => {
		try {
			if (endpoint === "get") return { ok: true, value: { settings: await readSettings(), defaults: { ...SETTINGS_DEFAULTS } } };
			if (endpoint === "reset") {
				const r = await writeSettings({ ...SETTINGS_DEFAULTS });
				return r.ok ? { ok: true, value: { settings: r.settings, defaults: { ...SETTINGS_DEFAULTS } } } : { ok: false, error: { code: "internal", message: r.message } };
			}
			if (endpoint === "set") {
				const v = validateSettings(payload);
				if (!v.ok) return { ok: false, error: { code: "bad-request", message: v.message } };
				const r = await writeSettings(v.patch);
				return r.ok ? { ok: true, value: { settings: r.settings, defaults: { ...SETTINGS_DEFAULTS } } } : { ok: false, error: { code: "internal", message: r.message } };
			}
			return { ok: false, error: { code: "bad-request", message: `未知端点 ${endpoint}` } };
		} catch (err) {
			ctx.logger?.warn?.(`dsh-graceful-restart: /api/graceful-restart/config ${endpoint} 失败: ${String(err?.message ?? err)}`);
			return { ok: false, error: { code: "internal", message: String(err?.message ?? err) } };
		}
	};
	import("@ericality/dsh-host-compat/seams").then((seams) => {
		if (typeof seams?.channelFace !== "function") { ctx.logger?.warn?.("dsh-graceful-restart: host-compat 未提供 channelFace，/api/graceful-restart/config 不可用"); return; }
		const face = seams.channelFace(ctx, "/graceful-restart/config", ["get", "set", "reset"], handler);
		if (!face?.ok) ctx.logger?.warn?.(`dsh-graceful-restart: /api/graceful-restart/config 注册失败 ${JSON.stringify(face?.results ?? [])}`);
	}).catch((err) => { ctx.logger?.warn?.(`dsh-graceful-restart: host-compat 加载失败 ${String(err?.message ?? err)}`); });
}
const LOG_DIR = join(DSH_HOME, "logs", "graceful-restart");
import { defineTool } from "@deepseek-ai/dsh-tools";

/**
 * @deepseek-ai/dsh-graceful-restart (本地辅助插件, 非官方包)
 *
 * 优雅重启: 解决"重启容器 = 当前回合被掐断成 interrupted, 重启后缓存失效全量重传"的痛点。
 *
 * 原理 (源码验证):
 *   - dsh-session 的 interruptedTurnClosers() 只会在会话日志尾部存在"未闭合 turn/start"
 *     时合成 turn/end {reason:{kind:'interrupted'}} + 未落盘 tool 的 error 结果。
 *   - 因此只要重启时所有会话日志 balanced (回合已闭合落盘), 重启后就是干净的"完成",
 *     无 interrupted 合成、无对账重做、无 token 浪费。
 *   - SIGTERM (kill 7) 走 process interrupt 路径: abort 信号 + 5s 强制 forceExit,
 *     运行中回合来不及闭合 → 粗鲁。本插件改用 ctx.appExit (= shutdown.shutdown):
 *     dispose 完成后自然退出, 不强制掐断。前提是触发时所有 agent 已 idle。
 *
 * 触发 (两种都会弹横幅 kind=restart, 内嵌按钮面板经 /graceful-restart RPC, 零 token):
 *   - 用户: /graceful-restart [原因] → 排程, 空闲后横幅 [确认重启] 按钮 = 二次确认
 *   - agent: graceful_restart 工具 (描述要求: 调用前必须先 ask_user_question 问用户,
 *     用户确认后才调用 → 工具被调用即视为用户已确认, 空闲后自动进入观察, 无需按钮)
 *
 * 状态机 (横幅通过 notice/banner + notice/banner-replace 原地替换同一条, 固定 context):
 *   scheduled(等待空闲) → ready(空闲待确认) → observing(静默观察10s) → exiting(appExit)
 *   └── cancelled / timedout (取消 / 15分钟超时)
 *
 * 兜底:
 *   - 静默观察重置: 观察期间任何活动(新消息/新任务唤醒 agent)重置 10s 倒计时
 *   - 超时取消: 15min 未就绪/未确认自动取消, 绝不强制
 *   - 重启后 taskqueue 自动重新派发 pending 任务 (已有机制)
 */
export const name = "dsh-graceful-restart";
// connection 注入: 浏览器端 RPC 通道 (/graceful-restart) 需要 dsh-client-connection
export const inject = ["commands", "agents", "tools", "connection"];

/* ==========================================================================================
 * P1-2 · R3 修复（B1 清零）：模块顶层**不得**碰宿主
 *   改前：模块顶层 `KNOWN_SESSION_EVENT_TYPES.add(...)` ×2（静态 import 宿主包 `@deepseek-ai/dsh-session`）
 *        ⇒ 违反 doctrine R3/ENV 红线 6（加载期必须 inert）。
 *   改后：**注册动作本身保留**（1.5 的进程内读路径 `ownEvents()/readSessionEvents` 仍需要该类型在白名单里，
 *        也仍是持久化读取路径的硬要求），但改在 **apply 内**、经**中间件**（host-compat §4.5
 *        `ensureEventTypes` seam，动态 import + try/catch）+ 幂等（成功过一次就不再调）。
 *   能力缺失 / 共享库缺失 ⇒ **停用注册并如实告警**（不回落直连宿主；契约 §10.2）。
 * ========================================================================================== */
const BANNER_TYPES = ["notice/banner", "notice/banner-replace"];
let bannerTypesRegistered = false;
/** banner-kit 模块缓存（**只缓存共享库模块**；不缓存任何宿主服务引用 —— 契约 §12-21 ⑤） */
let bannerKitMod;
let bannerKitDead = false;
async function loadBannerKit() {
	if (bannerKitMod !== undefined) return bannerKitMod;
	if (bannerKitDead) return null;
	try {
		bannerKitMod = await import("@ericality/dsh-banner-kit");
		// ★段2 `B6`（2026-09-29，"不得静默" · WRAP-B6）：emit **拒收**（形状非法）⇒ **必须面板可见 ＋ 点名** ——
		//   经中间件 `wrapBannerKit` 包一层（emit 非 ok 且属拒收 ⇒ 落 store ① `rejected` ⇒ 面板 `rejectedByReason`）。
		//   中间件不可用/旧版（无该面）⇒ **原样使用模块**（不伪造、不回落直连宿主）。
		try {
			const _smB6 = await import("@ericality/dsh-host-compat/seams");
			if (typeof _smB6.wrapBannerKit === "function") bannerKitMod = _smB6.wrapBannerKit(bannerKitMod, "dsh-graceful-restart");
		} catch { /* 中间件不可用 ⇒ 保持原模块（随后 emit 自身会如实返回原因） */ }
	} catch {
		bannerKitDead = true;
		bannerKitMod = null;
	}
	return bannerKitMod;
}
/** 幂等注册 notice/banner 事件类型（经 banner-kit → §4.5 `ensureEventTypes` seam）。永不 throw。 */
async function ensureBannerTypes(logger) {
	if (bannerTypesRegistered) return { ok: true, cached: true };
	try {
		const bk = await loadBannerKit();
		if (!bk || typeof bk.ensureRegistered !== "function") {
			logger?.warn?.(`${name}: 事件类型注册停用 — banner-kit 不可用（契约 §10.2: 不回落直连宿主）`);
			return { ok: false, reason: "banner-kit" };
		}
		const r = await bk.ensureRegistered();
		if (r?.ok === true) {
			bannerTypesRegistered = true;
			return { ok: true, registered: r.registered };
		}
		logger?.warn?.(`${name}: 事件类型注册失败 — ${r?.reason ?? "unknown"}（注入方须停写）`);
		return { ok: false, reason: r?.reason ?? "unknown" };
	} catch (err) {
		logger?.warn?.(`${name}: 事件类型注册异常（已忽略）: ${String(err?.message ?? err)}`);
		return { ok: false, reason: `register-failed:${String(err?.message ?? err)}` };
	}
}

const DEBUG_ENABLED = process.env.DSH_GR_DEBUG === "1";
const DEBUG_LOG = join(LOG_DIR, "debug.log");
function debug(msg) {
	if (!DEBUG_ENABLED) return;
	try {
		mkdirSync(LOG_DIR, { recursive: true });
		appendFileSync(DEBUG_LOG, `[${new Date().toISOString()}] ${msg}\n`);
	} catch { /* ignore */ }
}

/** 发 host 到 shell 的 restart 请求；返回 false 表示壳不支持或通道不可用，调用方回退 appExit。 */
function requestDesktopRestart(reason) {
	if (!DESKTOP_RESTART_IPC) return false;
	try {
		process.send({ type: "restart", reason: String(reason ?? "").slice(0, 200) });
		debug(`desktop restart ipc: sent reason=${reason}`);
		return true;
	} catch (err) {
		debug(`desktop restart ipc: send failed ${String(err?.message ?? err)}`);
		return false;
	}
}

/** 默认配置: 轮询间隔 / 静默观察窗口 / 总超时 */
const POLL_INTERVAL_MS = 2000;
const QUIET_WINDOW_MS = 10000;
const TIMEOUT_MS = 15 * 60 * 1000;

/** 正常重启路径的"硬退兜底"（`#57`；2026-10-17 批 11 落码）：
 *  背景 —— 2026-10-15 实况：`appExit(0)` 只关监听、进程停在 `ep_poll`（socket 数 0、RSS 2.5 GB）
 *  ⇒ 容器不退出、`unless-stopped` 不触发 ⇒ GUI 不可用 ≈18 min 22 s（"假活"），最后靠用户侧
 *  `docker restart -t 15` 才恢复。本函数只兜"正常重启路径"（SIGTERM 路径已由宿主 5 s `forceExit` 兜）。
 *  行为：`appExit(0)` 之后起一个 **8 s 定时器**（**unref**，见下 `#57` 修法），
 *  到时进程仍在 ⇒ `process.exit(0)` 强制退出，让容器重建。
 *  负控（不得提前杀）：进程若在 8 s 内自行退出 ⇒ `exit` 钩子清掉定时器并留痕（`cleared`）。
 *  debug 留痕：开火记 `fired`、清除记 `cleared`（两行可机械判别"兜底是否生效/是否被提前触发"）。 */
const HARD_EXIT_DELAY_MS = 8000;
function armHardExitWatchdog() {
	let fired = false;
	let timer = null;
	try {
		timer = setTimeout(() => {
			fired = true;
			debug(`hard-exit watchdog fired: process still alive ${HARD_EXIT_DELAY_MS}ms after appExit(0) ⇒ process.exit(0)`);
			try { process.exit(0); } catch (err) { debug(`hard-exit watchdog exit unavailable: ${String(err?.message ?? err)}`); }
		}, HARD_EXIT_DELAY_MS);
		// ★ `#57`（2026-10-17 批 16；离线三臂定因件 §4 修法 (a)）：**unref** ⇒ 定时器**不再钉住事件循环**。
		//   旧行为（不 unref）＝ 定时器自己就是"撑住 loop 的最后一个人" ⇒ 进程**必然**活到 8 s ⇒ `fired`
		//   恒真、不可证伪（用户可见后果：明明 dispose 已排空，GUI 仍白等 8 s，且日志里永远有一条假告警）。
		//   新语义（三臂实测）：**无残留句柄 ⇒ 0–2 s 自然退出且不误报 `cleared/fired`**；
		//   **有残留句柄 ⇒ 仍 8 s 开火**（兜底不削牙，臂 C 已证）⇒ `fired` 从此**有判别力**（开火 ⇒ 确实有别的句柄）。
		try { timer.unref?.(); } catch { /* 忽略 */ }
		process.once("exit", () => {
			if (fired) return; // 已开火 ⇒ 无需清（此时进程正因兜底退出）
			try { clearTimeout(timer); } catch { /* 忽略 */ }
			debug(`hard-exit watchdog cleared: process exited within ${HARD_EXIT_DELAY_MS}ms (normal exit, not killed early)`);
		});
	} catch (err) {
		debug(`hard-exit watchdog unavailable: ${String(err?.message ?? err)}`);
	}
}

// ---------- 件A（`#A222`）：自记账（跨重启）＋ 开机自扫（取代已失效的 `invalid-scan`）----------
// 为什么：容器重启后内存 `intent` 消失，重启前"未终态"的排程卡会以"还在等待空闲"的僵尸形态留在屏上
//   （点确认报 not-found）。原 `invalid-scan` 读 `session.ownEvents()`（会话日志面），而 P1-2 后写入源
//   已改 `banner-kit.emit` 且 `seams.DUAL_TRACK_LOG=false`（写入路径已无日志分支）⇒ 它读的那个面**不再被写入**，
//   结构性失明 ⇒ 改由**本插件自有记账文件**承载"哪次排程可能跨了重启"，开机时据此如实标 `invalid`。
// 纪律：只读写**自有**数据（doctrine R2）；文件放持久卷（`/tmp` 重启即丢，正是本件要跨的那一次重启）；
//   原子写 `.tmp → rename`（照抄 `dsh-taskqueue/lib/index.js:116/220-240` 先例）；env 可覆盖（供判据隔离）。
/** 记账目录/文件（`DSH_GR_DIR` / `DSH_GR_STATE_FILE` 仅测试用；缺省 = `$DSH_HOME/plugin-data/graceful-restart`） */
const GR_DIR = process.env.DSH_GR_DIR || PLUGIN_DATA;
const GR_STATE_FILE = process.env.DSH_GR_STATE_FILE || join(GR_DIR, "graceful-restart-state.json");
const GR_TMP_FILE = `${GR_STATE_FILE}.tmp`;
const GR_LEDGER_SCHEMA = 1;
/** 上界：超出按 `askedAt` 淘汰最旧（与 store 单会话 2000 条兜底同向，这里更紧是因为条目语义等长于"排程"） */
const MAX_LEDGER = 20;
/** 终态相位：这些相位一旦 emit 成功 ⇒ 该排程已收束 ⇒ 划账（不再参与开机自扫） */
const TERMINAL_PHASES = new Set(["cancelled", "timedout", "error"]);
/** 本进程启动时刻（毫秒）。开机自扫只处理「进程启动前就已存在」的记账条目 ——
 *  否则开机后 15s 内新建的排程会被自扫误标 invalid（2026-12-08 VM 真 GUI 实测：agent 发起后 0.5s 被标失效）。 */
const PROCESS_BOOT_AT = Date.now();
/** 进程实例身份：同一宿主进程内 HMR 重载插件不改变，真实进程重启才改变。用于防止恢复清单被同进程误消费。 */
const PROCESS_STARTED_AT = Math.round(Date.now() - process.uptime() * 1000);
const PROCESS_INSTANCE_ID = `${process.pid}:${PROCESS_STARTED_AT}`;
/** 确认相位（用户主动发起 / 直接发起强制重启，待用户选择）。 */
const CONFIRM_PHASES = new Set([PHASE.CONFIRM, PHASE.CONFIRM_FORCE]);
/** 正常重启等待相位（已排程/空闲待确认/静默观察）。 */
const WAIT_PHASES = new Set([PHASE.SCHEDULED, PHASE.READY, PHASE.OBSERVING]);
/** 可被「立即重启」覆盖的相位（确认中或等待中；执行中不可覆盖）。 */
const OVERRIDABLE_PHASES = new Set([...CONFIRM_PHASES, ...WAIT_PHASES]);

/** 只读记账（缺文件/坏 JSON ⇒ 空表，**绝不 throw** —— 记账故障不得挡住重启流程） */
function readLedger() {
	try {
		if (!existsSync(GR_STATE_FILE)) return [];
		const raw = JSON.parse(readFileSync(GR_STATE_FILE, "utf8"));
		const arr = Array.isArray(raw?.entries) ? raw.entries : [];
		return arr.filter((e) => e && typeof e.scheduleId === "string" && e.scheduleId && typeof e.sessionId === "string" && e.sessionId);
	} catch (err) {
		debug(`ledger read fail: ${String(err?.message ?? err)}`);
		return [];
	}
}

/** 原子写（`.tmp` → `rename`，`0600`；目录 `0700`）。失败 ⇒ 返回 false（后果仅"漏划"，不 throw） */
function writeLedger(entries) {
	try {
		mkdirSync(dirname(GR_STATE_FILE), { recursive: true, mode: 0o700 });
		writeFileSync(GR_TMP_FILE, `${JSON.stringify({ schema: GR_LEDGER_SCHEMA, entries }, null, "\t")}\n`, { mode: 0o600 });
		try { chmodSync(GR_TMP_FILE, 0o600); } catch { /* 平台不支持 ⇒ 忽略 */ }
		renameSync(GR_TMP_FILE, GR_STATE_FILE);
		try { chmodSync(GR_STATE_FILE, 0o600); } catch { /* 同上 */ }
		return true;
	} catch (err) {
		debug(`ledger write fail: ${String(err?.message ?? err)}`);
		return false;
	}
}

/** upsert（**唯一键 = `scheduleId`** ⇒ 天然防重复）；超上界淘汰最旧 */
function ledgerUpsert(entry) {
	try {
		if (!entry?.scheduleId || !entry?.sessionId) return false;
		const list = readLedger().filter((e) => e.scheduleId !== entry.scheduleId);
		list.push({ ...entry, at: Number.isFinite(entry.at) ? entry.at : Date.now() });
		list.sort((a, b) => ((a.at ?? a.askedAt ?? a.requestedAt) ?? 0) - ((b.at ?? b.askedAt ?? b.requestedAt) ?? 0));
		return writeLedger(list.slice(-MAX_LEDGER));
	} catch (err) {
		debug(`ledger upsert fail: ${String(err?.message ?? err)}`);
		return false;
	}
}

/** 划账（终态 emit 成功 / `exiting` / 自扫成功后）。
 *  失败最坏后果 = "下次开机重复 emit 一次 invalid"（同 `ctxKey` ＋ `replace` ⇒ 可见卡恒 1 张，幂等无害）。 */
function ledgerSettle(scheduleId) {
	try {
		if (!scheduleId) return false;
		const list = readLedger();
		const next = list.filter((e) => e.scheduleId !== scheduleId);
		if (next.length === list.length) return true; // 本就不在账上 ⇒ 无事可做
		return writeLedger(next);
	} catch (err) {
		debug(`ledger settle fail: ${String(err?.message ?? err)}`);
		return false;
	}
}

/* ==========================================================================================
 * ★件B（2026-12-08，计划段2）：请求边界闸门（立即重启）＋ 断点续跑
 *   与现役「等全空闲」并存：等待结束模式逐字复用现役逻辑；立即重启走本件。
 *   自有数据（doctrine R2）：
 *     - restart-journal.json：停稳后落盘「恢复清单」（跨重启唯一依据；进程重启后消费并置空）
 *     - last-continue.json：恢复结果（证据面，供 VM/真机判读）
 *   字段口径（计划 l 节）：全量拦截；对活跃的阻塞等待与后台 bash 作业打断并保留状态，
 *   其余会话正常 hold 在请求边界；父静默加载、子经根恢复；计划性结算通知压制。
 * ========================================================================================== */
const RESTART_JOURNAL_FILE = join(PLUGIN_DATA, "restart-journal.json");
const RESTART_JOURNAL_TMP = `${RESTART_JOURNAL_FILE}.tmp`;
const RESTART_LAST_CONTINUE_FILE = join(PLUGIN_DATA, "last-continue.json");
const JOURNAL_SCHEMA = 1;
const RESUME_SUMMARY = "服务重启 · 断点续跑";

/* ★2026-12-14 互斥（S9 新增约束一）：官方 session-auto-resume 与自有续跑互斥。
 *   原生只在「进程退出时回合仍开着」的会话上动作（S8 实测：任何 turn/end 都会清掉标记）；
 *   本插件 journal 里的会话按请求边界收口 ⇒ 正常路径天然互斥。
 *   兜底：恢复前若发现该会话已有原生续跑消息（source.kind=session-auto-resume）⇒ 跳过自有续跑并留日志。
 *   只读 agent.session.deriveMessages()，不新增宿主接触点。 */
const NATIVE_RESUME_SOURCE = "session-auto-resume";
function nativeResumed(agent) {
	try {
		const msgs = agent?.session?.deriveMessages?.() ?? [];
		for (let i = msgs.length - 1, n = 0; i >= 0 && n < 8; i--, n++) {
			const kind = msgs[i]?.source?.kind;
			if (kind === NATIVE_RESUME_SOURCE) return true;
			if (kind === RESUME_SOURCE_KIND) return false;
		}
	} catch { /* 读取失败 ⇒ 按未发现处理（不改变原有恢复行为） */ }
	return false;
}
/** 重启后续跑的启动延迟：等宿主服务就绪（照段0 实验 2.5s 口径）。 */
const IMMEDIATE_RESUME_DELAY_MS = 2500;
/** 立即重启的停稳/恢复文案（banner subtitle/statusNote 复用既有注册键，不新增字段）。 */
const IMMEDIATE_DESC = "全部会话停在请求边界后重启；被中断的会话重启后自动从断点续跑。";

/** 只读恢复清单（缺文件/坏 JSON ⇒ null，绝不 throw）。 */
function readRestartJournal() {
	try {
		if (!existsSync(RESTART_JOURNAL_FILE)) return null;
		const raw = JSON.parse(readFileSync(RESTART_JOURNAL_FILE, "utf8"));
		if (!raw || !Array.isArray(raw.sessions) || typeof raw.at !== "number") return null;
		// sessions 允许为空：全空闲时立即重启没有人被打断，但「正在重启」卡仍需在开机后收口成 resumed。
		return raw;
	} catch (err) {
		debug(`restart journal read fail: ${String(err?.message ?? err)}`);
		return null;
	}
}

/** 原子写恢复清单；失败 ⇒ false（后果 = 开机不恢复，如实降级，不 throw）。 */
function writeRestartJournal(value) {
	try {
		mkdirSync(dirname(RESTART_JOURNAL_FILE), { recursive: true, mode: 0o700 });
		writeFileSync(RESTART_JOURNAL_TMP, `${JSON.stringify(value === null ? null : { schema: JOURNAL_SCHEMA, ...value }, null, "\t")}\n`, { mode: 0o600 });
		try { chmodSync(RESTART_JOURNAL_TMP, 0o600); } catch { /* 平台不支持 ⇒ 忽略 */ }
		renameSync(RESTART_JOURNAL_TMP, RESTART_JOURNAL_FILE);
		return true;
	} catch (err) {
		debug(`restart journal write fail: ${String(err?.message ?? err)}`);
		return false;
	}
}

/** 恢复结果证据（best-effort，不 throw）。 */
function writeLastContinue(value) {
	try {
		mkdirSync(dirname(RESTART_LAST_CONTINUE_FILE), { recursive: true, mode: 0o700 });
		writeFileSync(RESTART_LAST_CONTINUE_FILE, `${JSON.stringify(value, null, "\t")}\n`, { mode: 0o600 });
	} catch { /* 证据失败不影响主流程 */ }
}

/* ==========================================================================================
 * ★优雅安装 P1（2026-12-16）：install journal（每步落盘）与历史摘要
 *   自有数据（doctrine R2）：只写 plugin-data/graceful-restart/install-journal.json（原子写 0600）。
 *   P1 不自动恢复崩溃中的事务；保留 phase 供开机/人工读取，P2 再做开机对账。
 * ========================================================================================== */
const INSTALL_JOURNAL_FILE = join(GR_DIR, "install-journal.json");
const INSTALL_JOURNAL_TMP = `${INSTALL_JOURNAL_FILE}.tmp`;
const INSTALL_JOURNAL_SCHEMA = 1;
const MAX_INSTALL_HISTORY = 20;

/** 只读安装 journal（缺文件/坏 JSON ⇒ null，绝不 throw）。 */
function readInstallJournal() {
	try {
		if (!existsSync(INSTALL_JOURNAL_FILE)) return null;
		const raw = JSON.parse(readFileSync(INSTALL_JOURNAL_FILE, "utf8"));
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
		return raw;
	} catch (err) {
		debug(`install journal read fail: ${String(err?.message ?? err)}`);
		return null;
	}
}

/** 原子写安装 journal（0600；失败 ⇒ false，不 throw）。 */
function writeInstallJournal(value) {
	try {
		mkdirSync(dirname(INSTALL_JOURNAL_FILE), { recursive: true, mode: 0o700 });
		writeFileSync(INSTALL_JOURNAL_TMP, `${JSON.stringify(value, null, "\t")}\n`, { mode: 0o600 });
		try { chmodSync(INSTALL_JOURNAL_TMP, 0o600); } catch { /* 平台不支持 ⇒ 忽略 */ }
		renameSync(INSTALL_JOURNAL_TMP, INSTALL_JOURNAL_FILE);
		return true;
	} catch (err) {
		debug(`install journal write fail: ${String(err?.message ?? err)}`);
		return false;
	}
}

/** 上一份 journal 的摘要（写进新 journal 的 history；不含 request/指纹大字段）。 */
function installJournalSummary(j) {
	if (!j || typeof j !== "object" || !j.operationId) return null;
	return {
		operationId: j.operationId,
		at: typeof j.at === "number" ? j.at : null,
		updatedAt: typeof j.updatedAt === "number" ? j.updatedAt : null,
		phase: typeof j.phase === "string" ? j.phase : null,
		ok: typeof j.ok === "boolean" ? j.ok : null,
		kind: typeof j.kind === "string" ? j.kind : null,
		target: j.target ?? null,
		from: j.from ?? null,
		to: j.to ?? null,
		applied: j.applied === true,
		rolledBack: j.rolledBack === true,
		rollbackFailed: j.rollbackFailed === true,
		toolSetChanged: typeof j.toolSetChanged === "boolean" ? j.toolSetChanged : null,
		error: j.error ?? null
	};
}

/* ==========================================================================================
 * ★件C（2026-12-09，用户 2026-12-08 23:5x 口述）：ask_user_question 的「先打断、后原样重问」＋ 取消恢复
 *   用户口径（逐条对应）：
 *     ① ask_user_question 要特殊处理：它属于「活跃的阻塞等待」，立即重启停稳时应**先打断**，不等 120s 兜底；
 *     ② 恢复时**再问一遍同样的提问与选项**（同一份 questions 载荷，不改写）⇒ 相当于没打断；
 *     ③ 既然已经打断，就必须继续重启，不许停在停稳（本次卡死根因见 2026-12-08 定位件）；
 *     ④ 打断后的恢复状态必须落盘（本文件）⇒ 跨重启、连续重启、取消重启都不丢；
 *     ⑤ 重启取消时，被打断的回合要恢复：提问重问，非提问类注入续跑消息，不许不管。
 *   自有数据（doctrine R2）：只写 plugin-data/graceful-restart/pending-questions.json；不碰宿主会话数据。
 *   字段：{ schema, items: [{ sessionId, callId, questions, at, reason }] }；questions 为宿主 user-questions
 *   服务词汇（id/question/header/options/multiSelect），原样来自 tool/call 的 arguments，不改写。
 * ========================================================================================== */
const PENDING_QUESTIONS_FILE = join(PLUGIN_DATA, "pending-questions.json");
const PENDING_QUESTIONS_TMP = `${PENDING_QUESTIONS_FILE}.tmp`;
const PENDING_QUESTIONS_SCHEMA = 1;
const RESUME_QUESTION_SUMMARY = "服务重启 · 提问已恢复";
const RESUME_QUESTION_SOURCE = "restart-question-restore";
const RESUME_CANCEL_SUMMARY = "重启已取消 · 恢复被打断的回合";
const RESUME_CANCEL_SOURCE = "restart-cancel-restore";
/** 恢复提问的重试节奏：GUI 未连上/客户端断开时 waterfall 报 NO_PROVIDER/ASK_ABORTED，等下次重试。 */
const QUESTION_RESTORE_RETRY_MS = 10000;
const QUESTION_RESTORE_MAX_ATTEMPTS = 90; // 10s × 90 ≈ 15 分钟；到点保留待下次开机
/** ask_user_question 工具名（宿主 dsh-tool-ask-user；legacy 模式=阻塞等待，无超时）。 */
const ASK_USER_TOOL = "ask_user_question";

/** 只读待恢复提问（缺文件/坏 JSON ⇒ 空表，绝不 throw）。 */
function readPendingQuestions() {
	try {
		if (!existsSync(PENDING_QUESTIONS_FILE)) return [];
		const raw = JSON.parse(readFileSync(PENDING_QUESTIONS_FILE, "utf8"));
		const arr = Array.isArray(raw?.items) ? raw.items : [];
		return arr.filter(isValidPendingQuestion);
	} catch (err) {
		debug(`pending questions read fail: ${String(err?.message ?? err)}`);
		return [];
	}
}

/** 原子写待恢复提问（失败 ⇒ false，如实降级，不 throw）。 */
function writePendingQuestions(items) {
	try {
		mkdirSync(dirname(PENDING_QUESTIONS_FILE), { recursive: true, mode: 0o700 });
		writeFileSync(PENDING_QUESTIONS_TMP, `${JSON.stringify({ schema: PENDING_QUESTIONS_SCHEMA, items: Array.isArray(items) ? items : [] }, null, "\t")}\n`, { mode: 0o600 });
		try { chmodSync(PENDING_QUESTIONS_TMP, 0o600); } catch { /* 平台不支持 ⇒ 忽略 */ }
		renameSync(PENDING_QUESTIONS_TMP, PENDING_QUESTIONS_FILE);
		return true;
	} catch (err) {
		debug(`pending questions write fail: ${String(err?.message ?? err)}`);
		return false;
	}
}

/** 合并写入（同 sessionId+callId 覆盖，其余保留）。 */
function upsertPendingQuestions(records) {
	const list = mergePendingQuestions(readPendingQuestions(), records);
	writePendingQuestions(list);
	return list;
}

/** 移除一条待恢复提问（回答到达 / 用户放弃 / 已恢复）。 */
function removePendingQuestion(sessionId, callId) {
	const list = dropPendingQuestion(readPendingQuestions(), sessionId, callId);
	writePendingQuestions(list);
	return list;
}

/* ==========================================================================================
 * ★`#A193` 件③（2026-09-23 obs3S7）：**host-compat 申报面**（准入三条①"闸门申报"／②"未适配即降级"）
 *   · 本插件此前 **0 处 `requires`** ⇒ **不参加能力探测** ⇒ 能力缺失（`sessionEvents` 订阅不到）**静默**。
 *   · 现申报 `sessionEvents`（＝工具面「按 `exec.callId` 取 `tool/call` seq」的唯一来源）。
 *   · 缺失时：**如实 `DEGRADED` ＋ `report` 面板可见**；工具面**如实无行身份**（不猜）。
 *     ⇒ 撤族级豁免后，该情形由**写入闸门如实拒收**（可见、可 grep），**不静默**（用户令）。
 *   · 本插件**不依赖 host-compat 做写入** ⇒ host-compat 不可用时**不阻断**（只不申报）。
 * ========================================================================================== */
const REQUIRES = ["sessionEvents"];
function ownMeta() {
	try {
		const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
		return { version: pkg?.version ?? "unknown" };
	} catch { return { version: "unknown" }; }
}
async function reportCapability(ctx) {
	try {
		const seams = await import("@ericality/dsh-host-compat/seams").catch(() => null);
		const compat = await import("@ericality/dsh-host-compat").catch(() => null);
		const localMissing = REQUIRES.filter((k) => (k === "sessionEvents" ? typeof ctx?.on !== "function" : false));
		const prober = (typeof compat?.probe === "function") ? compat : ((typeof seams?.probe === "function") ? seams : null);
		let missing = localMissing;
		let state = localMissing.length ? "DEGRADED" : "OK";
		if (prober) {
			try {
				const r = prober.probe(REQUIRES, name, ownMeta().version, ctx);
				if (Array.isArray(r?.missing)) missing = [...new Set([...r.missing.filter((k) => REQUIRES.includes(k)), ...localMissing])];
				if (typeof r?.state === "string") state = r.state;
			} catch { /* probe 失败 ⇒ 退回本地探测（口径一致，不升级） */ }
		}
		const entry = {
			id: name, version: ownMeta().version, state, missing, blocked: [],
			note: state === "OK" ? "" : `缺 ${missing.join(", ")} ⇒ 工具面（\`graceful_restart\`）取不到行身份 ⇒ 该卡**如实无行身份**（不猜；由写入闸门如实处理，不静默）`
		};
		const reporter = (typeof compat?.report === "function") ? compat : ((typeof seams?.report === "function") ? seams : null);
		if (reporter) { try { reporter.report(entry); } catch { /* 上报失败不影响主流程 */ } }
		else ctx?.logger?.warn?.(`${name}: host-compat 不可用 ⇒ 能力申报未上报（state=${state} missing=[${missing.join(", ")}]）`);
	} catch { /* 绝不 throw（准入三条③：加载期 inert） */ }
}

export const apply = (ctx) => {
	// 0.4 Fiber 精选：用 ctx.fiber.signal 在卸载/重载时取消轮询与等待；ctx.fiber.task 登记在飞任务供卸载等待落定。
	//   0.3 无 ctx.fiber / signal / task 时由 createFiberRuntime 回退旧行为（定时器经 effect 清理，任务直接执行）。
	const fiberRt = createFiberRuntime(ctx);
	const runFiberTask = (label, fn) => fiberRt.task(fn).catch((err) => {
		debug(`fiber task ${label} failed: ${String(err?.stack ?? err?.message ?? err)}`);
		return null;
	});
	registerConfigApi(ctx);
	// ★`#A193` 件③（2026-09-23 obs3S7；用户令「有问题就修问题，不要藏起来」）：**补 host-compat 申报面**。
	//   本插件此前 **0 处 `requires`** ⇒ 不参加能力探测 ⇒ 「拿不到 `sessionEvents`（工具面行身份的唯一来源）」是**静默的**。
	//   现申报 `sessionEvents`：缺失 ⇒ **如实 `DEGRADED` ＋ 面板可见**（`report`），且工具面**如实无行身份**（不猜、不静默）。
	void reportCapability(ctx);
	// P1-2 (R3/B1 清零)：事件类型注册从**模块顶层**移进 apply —— 经中间件 + 幂等 + try/catch，
	// **注册动作本身保留**（1.5 进程内读路径 / 持久化白名单仍需要它）。异步启动、不阻塞 apply。
	void ensureBannerTypes(ctx?.logger ?? null);
	/** 重启意图状态 (内存态; 重启后自然消失, 取消也自然) */
	const bannerStarted = new Set(); // scheduleId 集合: 本进程内已 start 过的重启横幅 (0.1.2 无 events 可用)
	let intent = null; // { reason, askedAt, cutoffMs, notifySessionId, userOk, phase, pollTimer, quietTimer, quietSince }
	/** 0.6.0 简版回退横幅：最近一次结束（取消/超时/错误）的只读摘要；仅 status 读，保留时间见 LAST_SUMMARY_TTL_MS。 */
	let lastIntentSummary = null;
	const LAST_SUMMARY_TTL_MS = 2 * 60 * 1000;
	let inboxShapeWarned = false; // v0.1.10: inbox 形状异常只告警一次
	let lastParkedSig = ""; // v0.1.10: 滞留 nextStep 上下文日志签名 (去重)
	/** 0.6.0 简版回退横幅：当前排程影响到的会话（发起会话 + 停稳/已取消会话）。只读，不写会话事件。 */
	function intentSessionIds() {
		const out = new Set();
		if (intent?.notifySessionId) out.add(String(intent.notifySessionId));
		if (gate) {
			try { for (const sid of heldSessions(gate)) out.add(String(sid)); } catch { /* ignore */ }
			try { for (const sid of gate.cancelled) out.add(String(sid)); } catch { /* ignore */ }
		}
		return [...out];
	}
	/** 0.6.0 简版回退横幅：活跃会话数（仅诊断/事实行；口径与 allAgentsIdle 的 busy 同源）。 */
	function liveBusyAgentCount() {
		try {
			const agents = ctx.agents.list?.() ?? [];
			let n = 0;
			for (const a of agents) {
				const pending = Array.isArray(a?.inbox?.nextTurn) ? a.inbox.nextTurn.length : 0;
				if (a && (a.status !== "idle" || pending > 0)) n += 1;
			}
			return n;
		} catch { return null; }
	}
	/** 优雅安装 P1（2026-12-16）：进程内当前安装操作；同一时刻只允许一个 operation（与 intent 互斥）。 */
	let installOp = null;
	/** 最近一次已结束的安装结果（status 快速读取；权威记录仍是 install-journal.json）。 */
	let lastInstallResult = null;
	/** 在飞 aux（非 agent loop）模型请求数；quiesce 等它归零或 3s 宽限。 */
	let activeAux = 0;
	/** 安装闸门请求 id 序号（gate.held 按请求 id 存，不按 sessionId）。 */
	let installHoldSeq = 0;

	/* ---------------- 件B：请求边界闸门（立即重启）的进程内状态 ---------------- */
	/** 子→父血缘（本进程内由 subagent/start 记录；跨重启由 journal 的 depth/rootId 承载）。 */
	const creators = new Map();
	let resumeSeq = 0;
	/** 断点续跑消息：自有 source.kind ＋ form=notice ＋ summary（客户端触发条据此显示专用文案；非用户气泡）。 */
	function continuationMessage(text) {
		return createUserMessage({ content: [{ type: "text", text }], source: { kind: RESUME_SOURCE_KIND, form: "notice", summary: RESUME_SUMMARY } });
	}
	const agentOf = (sid) => { try { return ctx.agents.get?.(sid); } catch { return undefined; } };
	const liveAgents = () => { try { return ctx.agents.list?.() ?? []; } catch { return []; } };
	/** 宿主服务惰性取用（不写进 inject：缺服务的 profile 也要能加载，缺能力时如实降级）。 */
	const svc = (name) => { try { return ctx.get?.(name, false) ?? null; } catch { return null; } };
	const ancestorsOf = (sid) => {
		const out = []; let cur = String(sid); const seen = new Set();
		for (let i = 0; i < 12; i++) {
			const p = creators.get(cur);
			if (!p || seen.has(p)) break;
			seen.add(p); out.push(p); cur = p;
		}
		return out;
	};
	const depthOf = (sid) => ancestorsOf(sid).length;
	const rootOfSession = (sid) => { const a = ancestorsOf(sid); return a.length ? a[a.length - 1] : String(sid); };
	const pendingInboxCount = (a) => { try { return (a?.inbox?.nextTurn?.length ?? 0) + (a?.inbox?.nextStep?.length ?? 0); } catch { return 0; } };
	/** 列出某个 agent 的待处理 inbox 条目（只读；用于压制与证据）。 */
	const inboxEntries = (a) => {
		const out = [];
		try {
			for (const target of ["nextTurn", "nextStep"]) {
				const arr = a?.inbox?.[target] ?? [];
				for (const m of arr) out.push({ target, id: String(m?.id ?? ""), kind: String(m?.source?.kind ?? ""), stopReason: String(m?.source?.stopReason ?? ""), summary: String(m?.source?.summary ?? "") });
			}
		} catch { /* ignore */ }
		return out;
	};
	const jobsService = () => { try { return ctx.get?.("jobs") ?? null; } catch { return null; } };
	/** 计划 l 节：等待结束模式等后台作业跑完；立即重启模式打断并保留记录。
	 *  0.4：无参 list() 只含无主作业，有主作业按 live agent 的 session id 逐个 list(sid) 汇总去重；
	 *  同时读取 JobView.attached（true＝前台等待作业，缺省/false＝detached）；0.3 缺字段时按 detached 降级。 */
	function liveJobs() {
		try {
			const agentIds = liveAgents().map((a) => String(a?.id ?? "")).filter(Boolean);
			return collectLiveJobs(jobsService(), agentIds);
		} catch { return []; }
	}
	function jobRoster() {
		try { return buildJobRoster(liveJobs()); } catch { return { total: 0, attached: [], detached: [] }; }
	}
	/** 确认/强制确认卡：有运行中作业时用已登记的 lines 键展示「立即重启将打断」清单；无作业不产出空行/空壳。 */
	function confirmBannerExtra(phase, base = {}) {
		const extra = { phase, ...base };
		if (phase === PHASE.CONFIRM || phase === PHASE.CONFIRM_FORCE) {
			try {
				const lines = formatJobRosterLines(jobRoster());
				if (lines.length) extra.lines = lines;
			} catch { /* 清单组装失败不挡确认卡 */ }
		}
		return extra;
	}
	function killLiveJobs(reason) {
		let killed = 0;
		try {
			const js = jobsService();
			for (const job of liveJobs()) {
				try { js.kill(job.id, undefined, reason); killed++; debug(`job kill ${job.id} kind=${job.kind} attached=${job.attached === true} owner=${String(job.owner ?? "")}`); }
				catch (err) { debug(`job kill fail ${job.id}: ${String(err?.message ?? err)}`); }
			}
		} catch { /* 能力缺失 ⇒ 如实降级（不打断、不静默：debug 留痕） */ }
		return killed;
	}
	/** 停稳阶段：只删「计划性」结算通知（stopReason !== completed）；真完成（completed）保留，留给父会话自然回报。 */
	function cleanPlannedSettled(log, phase) {
		const removed = [];
		try {
			for (const a of liveAgents()) {
				const sid = String(a.id ?? "");
				for (const item of inboxEntries(a)) {
					if (item.kind !== "subagent-settled") continue;
					if (item.stopReason === "completed") continue;
					try { if (a.inbox?.remove?.(item.id)) removed.push({ sessionId: sid, id: item.id, stopReason: item.stopReason, target: item.target }); }
					catch (err) { log?.(`${phase}: inbox.remove 失败 ${sid} ${item.id} ${String(err?.message ?? err)}`); }
				}
			}
		} catch { /* 清理失败不挡重启（最坏留一条假通知，开机恢复时还会再清一次） */ }
		return removed;
	}
	/** 清理单个 agent 的 inbox（开机静默加载后兜底；同时保护性执行一次）。 */
	function cleanPlannedSettledOnAgent(a) {
		const removed = [];
		try {
			for (const item of inboxEntries(a)) {
				if (item.kind !== "subagent-settled" || item.stopReason === "completed") continue;
				try { if (a.inbox?.remove?.(item.id)) removed.push(item.id); } catch { /* ignore */ }
			}
		} catch { /* ignore */ }
		return removed;
	}

	/* ==========================================================================================
	 * 件B：立即重启（请求边界闸门）状态机
	 *   confirm（确认卡三选项）→ draining（全量拦截 + 等待关系/后台作业打断 + 收敛）
	 *   → 落恢复清单 + 发卡 + appExit → 开机 recoverImmediate（父静默、子续跑、自然回报）
	 * ========================================================================================== */
	let gate = null; // { held: Map<rid,{sid,kind,at,resolve,reject}>, cancelled: Set, ..., operation: "restart"|"install" }
	let confirmTimer = null;
	let immediateWatchdog = null;
	function newGate(fired = false, operation = "restart") {
		return { held: new Map(), cancelled: new Set(), deadlockAt: 0, timedOutAt: 0, stable: 0, fired, armedAt: Date.now(), removed: [], restoreQuestions: [], operation };
	}
	/** gate.held 按请求 id 存；以下按会话聚合（restart 的 deadlock/stable 与 status 都按会话看）。 */
	function heldSessions(g = gate) {
		const out = new Set();
		if (g?.held) for (const holder of g.held.values()) if (holder?.sid) out.add(String(holder.sid));
		return out;
	}
	function heldRequestCount(g = gate) { return g?.held?.size ?? 0; }
	/**
	 * 把一次被挂起的模型请求登记进 gate.held（按请求 id），返回 promise。
	 * resolve/reject 只生效一次；signal abort 时自行移除并 reject（与旧实现同义）。
	 */
	function waitHeld(g, { sid, kind = "loop", options = null, toolsHash = null } = {}) {
		return new Promise((resolve, reject) => {
			const rid = `h${++installHoldSeq}`;
			const holder = { rid, sid: String(sid ?? ""), kind, at: Date.now(), toolsHash: toolsHash ?? null, settled: false, resolve: null, reject: null };
			let onAbort = null;
			const cleanup = () => {
				try { if (onAbort) options?.signal?.removeEventListener?.("abort", onAbort); } catch { /* ignore */ }
			};
			holder.resolve = () => {
				if (holder.settled) return;
				holder.settled = true; cleanup(); g.held.delete(rid); resolve();
			};
			holder.reject = (err) => {
				if (holder.settled) return;
				holder.settled = true; cleanup(); g.held.delete(rid); reject(err);
			};
			onAbort = () => holder.reject(new Error("dsh-graceful-restart: gated request aborted"));
			try {
				if (options?.signal?.aborted) { holder.reject(new Error("dsh-graceful-restart: gated request aborted")); return; }
				options?.signal?.addEventListener?.("abort", onAbort, { once: true });
			} catch { /* 无 abort 面 ⇒ 只能等 release */ }
			g.held.set(rid, holder);
		});
	}

	function clearConfirmTimer() { if (confirmTimer) { fiberRt.clearInterval(confirmTimer); confirmTimer = null; } }
	function clearGateTimers() {
		clearConfirmTimer();
		if (intent?.pollTimer) { fiberRt.clearInterval(intent.pollTimer); intent.pollTimer = null; }
		if (intent?.quietTimer) { fiberRt.clearInterval(intent.quietTimer); intent.quietTimer = null; }
		if (immediateWatchdog) { fiberRt.clearInterval(immediateWatchdog); immediateWatchdog = null; }
	}
	function releaseGate(reject) {
		if (!gate) return;
		for (const [rid, holder] of gate.held) {
			try { reject ? holder.reject(new Error("dsh-graceful-restart: released")) : holder.resolve(); } catch { /* ignore */ }
			debug(`${reject ? "unhold-reject" : "release"} ${holder?.sid ?? "?"} rid=${rid} kind=${holder?.kind ?? "loop"}`);
		}
		gate.held.clear();
	}

	/* ==========================================================================================
	 * 件C：ask_user_question 的「先打断、后原样重问」与取消恢复（口径见文件头「件C」注释）
	 * ========================================================================================== */
	/** 在途的 ask_user_question：sessionId → { callId, questions, at }（tool/call 记入、tool/result 移除）。 */
	const pendingAsk = new Map();
	const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

	/** 打断前快照：把该会话在途提问记入 gate.restoreQuestions（同一会话只记一次）。 */
	function capturePendingQuestion(sid, why) {
		const item = pendingAsk.get(sid);
		if (!item || !item.questions?.length) return null;
		pendingAsk.delete(sid);
		const record = { sessionId: sid, callId: String(item.callId ?? ""), questions: item.questions, at: Date.now(), reason: why };
		if (gate && !gate.restoreQuestions.some((x) => x.sessionId === sid)) gate.restoreQuestions.push(record);
		debug(`capture question sid=${sid.slice(0, 12)} why=${why} questions=${record.questions.length}`);
		return record;
	}

	/** 停稳时先打断「阻塞在用户提问」的会话（活跃的阻塞等待；不等 120s 兜底）。 */
	function interruptQuestionWaits(why) {
		let n = 0;
		for (const a of liveAgents()) {
			const sid = String(a.id ?? "");
			if (!sid || !pendingAsk.has(sid)) continue;
			if (gate?.cancelled.has(sid)) continue;
			capturePendingQuestion(sid, why);
			forceCancelForGate(sid, why);
			n++;
		}
		if (n) debug(`interrupt question waits: ${n} 个会话（why=${why}）`);
		return n;
	}

	/** 恢复一条提问：按原 questions 原样重问；回答到达后把「原提问＋回答」注入会话让任务继续。
	 *  用户放弃（ASK_CANCELLED）⇒ 注入「已放弃」说明；无应答器/客户端断开 ⇒ 10s 重试；重试用尽保留待下次开机。
	 *  0.4 Fiber：等待与提问可被卸载/重载中止（pending-questions.json 不动，留待下次开机重问）。 */
	async function restoreOneQuestion(record) {
		const sid = String(record?.sessionId ?? "");
		if (!sid || fiberRt.isCancelled()) return;
		const uq = svc("userQuestions");
		if (!uq || typeof uq.ask !== "function") {
			debug(`restore question: userQuestions 能力不可用 ⇒ 保留待下次开机（sid=${sid.slice(0, 12)}）`);
			return;
		}
		for (let attempt = 1; attempt <= QUESTION_RESTORE_MAX_ATTEMPTS; attempt++) {
			if (fiberRt.isCancelled()) { debug(`restore question: 卸载/重载中，停止重试（保留待下次开机）sid=${sid.slice(0, 12)}`); return; }
			let agent = null;
			try { const r = await svc("sessionController")?.resolveAgent?.(sid); agent = r?.agent ?? null; } catch { agent = null; }
			if (!agent) {
				const w = await fiberRt.wait(QUESTION_RESTORE_RETRY_MS);
				if (w === "aborted" || fiberRt.isCancelled()) return;
				continue;
			}
			const askAbort = new AbortController();
			const offAbort = fiberRt.onAbort(() => { try { askAbort.abort(); } catch { /* ignore */ } });
			try {
				const res = await uq.ask({ questions: record.questions, agent, signal: askAbort.signal });
				if (fiberRt.isCancelled() || askAbort.signal.aborted) {
					debug(`restore question: 卸载/重载中，放弃本次回答（保留待下次开机）sid=${sid.slice(0, 12)}`);
					return;
				}
				removePendingQuestion(sid, record.callId);
				try {
					agent.followup(createUserMessage({ content: [{ type: "text", text: questionAnswerText(record, res?.answers) }], source: { kind: RESUME_QUESTION_SOURCE, form: "notice", summary: RESUME_QUESTION_SUMMARY } }));
					debug(`restore question answered ⇒ 注入回答 sid=${sid.slice(0, 12)} attempt=${attempt}`);
				} catch (err) { debug(`restore question followup fail sid=${sid.slice(0, 12)}: ${String(err?.message ?? err)}`); }
				return;
			} catch (err) {
				if (fiberRt.isCancelled() || askAbort.signal.aborted) {
					debug(`restore question: 卸载/重载中止提问（保留待下次开机）sid=${sid.slice(0, 12)}`);
					return;
				}
				const code = String(err?.code ?? "");
				if (code === "ASK_CANCELLED") {
					removePendingQuestion(sid, record.callId);
					try {
						agent.followup(createUserMessage({ content: [{ type: "text", text: "服务重启前的提问已恢复；你选择了放弃这组问题。请继续原任务；若仍需要该信息，请重新提问。" }], source: { kind: RESUME_QUESTION_SOURCE, form: "notice", summary: RESUME_QUESTION_SUMMARY } }));
					} catch { /* ignore */ }
					debug(`restore question dismissed by user sid=${sid.slice(0, 12)}`);
					return;
				}
				debug(`restore question attempt ${attempt} sid=${sid.slice(0, 12)} code=${code || "?"} ${String(err?.message ?? err).slice(0, 120)}`);
				const w = await fiberRt.wait(QUESTION_RESTORE_RETRY_MS);
				if (w === "aborted" || fiberRt.isCancelled()) return;
			} finally {
				offAbort();
			}
		}
		debug(`restore question: 重试用尽 ⇒ 保留待下次开机（sid=${sid.slice(0, 12)}）`);
	}

	/** 恢复待恢复提问（开机调用；onlySids 限定本次要恢复的会话）。 */
	function restorePendingQuestions(onlySids) {
		if (fiberRt.isCancelled()) { debug("restore pending questions: 卸载/重载中，跳过（保留待下次开机）"); return 0; }
		const items = readPendingQuestions();
		let n = 0;
		for (const item of items) {
			if (onlySids && !onlySids.has(item.sessionId)) continue;
			n++;
			void runFiberTask("restoreQuestion", () => restoreOneQuestion(item));
		}
		debug(`restore pending questions: ${n}/${items.length}`);
		return n;
	}

	/** 取消重启后的恢复：提问重问；被强制打断且非提问的会话注入续跑消息（不许不管）。 */
	function restoreInterruptedOnCancel(g) {
		if (!g) return;
		const asks = new Set((g.restoreQuestions ?? []).map((x) => String(x.sessionId)));
		if (asks.size) {
			upsertPendingQuestions(g.restoreQuestions);
			restorePendingQuestions(asks);
		}
		for (const sid of g.cancelled) {
			if (asks.has(String(sid))) continue;
			const a = agentOf(String(sid));
			if (!a) continue;
			try {
				a.followup(createUserMessage({ content: [{ type: "text", text: "重启已取消（没有执行重启）。刚才为停稳打断的回合请从当前进度继续；先核对已完成步骤，不要重复有副作用的操作。" }], source: { kind: RESUME_CANCEL_SOURCE, form: "notice", summary: RESUME_CANCEL_SUMMARY } }));
				debug(`cancel restore continue ${String(sid).slice(0, 12)}`);
			} catch (err) { debug(`cancel restore fail ${String(sid).slice(0, 12)}: ${String(err?.message ?? err)}`); }
		}
		g.cancelled.clear();
		g.restoreQuestions = [];
	}

	/** 取消当前排程（含恢复）：先放行被拦请求（resolve，不是 reject），再恢复被打断的回合，最后清意图。 */
	function cancelRestart(why) {
		if (!intent) return false;
		const g = gate;
		const wasAwaiting = intent.phase === PHASE.AWAITING_RESTART;
		if (g) { releaseGate(false); gate = null; }
		intent.phase = PHASE.CANCELLED;
		pushBanner({ phase: PHASE.CANCELLED });
		if (g) restoreInterruptedOnCancel(g);
		clearIntent(`cancelled: ${why}`);
		if (wasAwaiting) writeRestartJournal(null);
		return true;
	}
	/** 确认/等待超时的统一文案（超时自动取消，绝不自动执行；时长来自设置项 timeoutMin）。 */
	function timeoutNote(why) {
		const minutes = intent ? Math.max(1, Math.round((intent.cutoffMs - intent.askedAt) / 60000)) : SETTINGS_DEFAULTS.timeoutMin;
		return `已超时自动取消（${minutes} 分钟${why || "未选择"}；超时不会自动执行）`;
	}

	/** 闸门 RPC/命令用到的状态文本（面板与状态查询同源）。 */
	function gateStatusText() {
		const held = gate ? [...heldSessions(gate)] : [];
		const agents = liveAgents().map((a) => `${String(a.id ?? "").slice(-10)}:${a.status}`);
		return `phase=${intent?.phase ?? "none"} mode=${intent?.mode ?? "-"} held=${held.length} jobs=${liveJobs().length} agents=[${agents.join(" ")}]`;
	}

	/** 检查所有 live agent (含子 agent) 是否全部空闲。
	 *  必须包含触发会话自身 (v0.1.3): appExit 前要等自己回合闭合落盘,
	 *  否则退出时掐断自己回合 → interrupted → 重传 token (v0.1.2 的 excludeSelf 是错误修复)。
	 *
	 *  ⚠️ v0.1.10 (2026-09-12, 0.1.2 语义修正 —— 排程卡死根因):
	 *  `inbox.hasPending` = nextTurn **或** nextStep 非空, 但两者语义完全不同:
	 *    · nextTurn = 排队等自己回合的普通消息 (followup 必然唤醒 driver) → 算"忙";
	 *    · nextStep = `agent.inject()` 注入的模型上下文。dsh 官方类型定义原文:
	 *      "Queue model-facing context for the next pre-step **without waking the driver** …
	 *       idle drivers leave it pending until follow-up or steering wakes them"
	 *      ⇒ idle 会话里的 nextStep **永远不会被消费** (没人唤醒 driver), 不能当"忙",
	 *      否则一旦有滞留 nextStep, 全空闲判定永远为假 → 排程卡死到 15min 超时。
	 *  实测 (2026-09-12 14:22-14:27 生产): 回合以 TRANSPORT 错误结束时, 后台子 agent 结算通知
	 *  (inject → next-step) 永久滞留在 session-0d27 的 idle inbox → 旧判定刷 "busy 1/6 … pending=true"
	 *  直到 15min 超时, 优雅重启完全不可用。
	 *  代价说明: nextStep 里的注入上下文会在 appExit 的 dispose 里被 canceled (与手动重启相同) —
	 *  调试日志会记一行 `parked-context` 以便追查丢了什么。
	 */
	function allAgentsIdle() {
		try {
			const agents = ctx.agents.list?.() ?? [];
			// 兼容未知 inbox 形状: 拿不到 nextTurn 时只认 status (宁可放行, 不再永久卡死), 并记一次告警
			const pendingTurns = (a) => {
				const t = a?.inbox?.nextTurn;
				if (Array.isArray(t)) return t.length;
				if (t === undefined && !inboxShapeWarned) {
					inboxShapeWarned = true;
					debug(`warn: agent inbox.nextTurn 不可读 (inbox 形状变化?), 本进程只按 status 判定空闲`);
				}
				return 0;
			};
			const busy = agents.filter((a) => a.status !== "idle" || pendingTurns(a) > 0);
			// 2026-12-08（计划 l 节）：等待结束模式也要等后台 bash 作业跑完（对应用户口径「等待后台任务跑完」）。
			const jobs = liveJobs();
			if (jobs.length) {
				debug(`busy jobs ${jobs.length}: ${jobs.slice(0, 5).map((j) => `${String(j.id ?? "?")}(${j.kind},owner=${String(j.owner ?? "").slice(0, 12)})`).join(" ")}`);
			}
			// 2026-09-10: 加可观测性 —— 超时后能直接从日志看出是谁在忙 (原来完全查不到)
			if (busy.length) {
				debug(`busy ${busy.length}/${agents.length}: ${busy.slice(0, 5).map((a) => `${String(a.id ?? "?").slice(0, 12)}(status=${a.status},pending=${a.inbox?.hasPending},nextTurn=${pendingTurns(a)})`).join(" ")}`);
				lastParkedSig = "";
			} else {
				// 滞留的 nextStep 注入上下文: 不阻塞排程, 但记一行 (签名去重, 避免每 2s 刷日志)
				const parked = agents.filter((a) => a.status === "idle" && (a.inbox?.nextStep?.length ?? 0) > 0);
				const sig = parked.map((a) => `${a.id}:${a.inbox?.nextStep?.length ?? 0}`).join(",");
				if (parked.length && sig !== lastParkedSig) {
					lastParkedSig = sig;
					debug(`parked-context ${parked.length}/${agents.length} (不阻塞空闲判定, 重启会丢弃): ${parked.slice(0, 5).map((a) => `${String(a.id ?? "?").slice(0, 12)}(nextStep=${a.inbox?.nextStep?.length ?? 0})`).join(" ")}`);
				}
			}
			return busy.length === 0 && jobs.length === 0;
		} catch (err) {
			debug(`allAgentsIdle error: ${String(err?.message ?? err)}`);
			return false;
		}
	}

	/** 横幅数据 (client 按 phase 渲染状态与按钮) */
	/** ★本插件**不再给横幅传 `ttlMs`**（2026-09-24 obs3S7 `#A211`/`#A217`：用户裁「不能做 30 分钟有效期」；`#A212` 只读可行性确认 + `#A214`–`#A216` 机制链）。
	 *  原实现：`RESTART_BANNER_TTL_MS = 30*60*1000` 写进**每张**卡 ⇒ 排程结束（`pushBanner(); clearIntent();`，含 `cancelled`/`timedout`/`exiting`）后**不再刷新 `at`** ⇒
	 *  `at + 30min` 一到整张卡**不再渲染** —— 而那正是用户最想看"结果"的时刻（活跃相位靠 `at` 自刷新本就永不过期 ⇒ TTL 实际只咬终局后）。
	 *  **"永久可见"的写法 ＝ 不传 `ttlMs`**（`dsh-banner-kit` `OPTIONAL_KEYS`；`isVisible`：无 `ttlMs`／非有限数 ⇒ 可见）⇒ **少传一个可选键 ⇒ 非键集变更**，不触读面契约、不新增键。
	 *  僵尸卡（容器重启后残留的 `scheduled`/`observing`）不再靠"消失"掩盖，改由**客户端自愈**如实显示"已失效"（`dsh-notice-banner/lib/client.js` 活跃相位向 `/graceful-restart status` 核对）。
	 *  口径见 `docs/DSH内部机制速查.md` §2.16 ／ `docs/plugins/dsh-notice-banner.md` ★可见期口径 ／ `docs/测试踩坑手册.md` E43。 */

	function bannerData(extra = {}) {
		const remainMs = intent ? Math.max(0, intent.cutoffMs - Date.now()) : 0;
		const { phase: phaseArg, statusNote: noteArg, ...rest } = extra;
		const realPhase = String(phaseArg ?? intent?.phase ?? PHASE.NONE);
		// 2026-12-08（计划 l 节 + 21:5x 用户追加）：沿用现役 restart 卡同族同色，只增内容 —— 标题/说明/按钮面板。
		// 旧客户端兼容（notice-banner ≤0.11.82 不认识 confirm/confirm-force/draining/resumed）：
		//   payload.phase = 兼容别名（旧客户端认识）；payload.panelPhase = 真实相位（新客户端按它渲染）。
		//   别名 invalid 的相位由 compatView 补说明行（旧客户端显示 statusNote ⇒ 可读 + 刷新提示），
		//   不再出现原始相位串 / 缺按钮；等待相位沿用旧相位 ⇒ 旧客户端行为不变。
		const view = compatView(realPhase, typeof noteArg === "string" ? noteArg : "");
		const base = {
			kind: "restart",
			priority: 3, foldable: (typeof intent?.commandId === "string" && intent.commandId) ? false : true, family: "restart",
			scheduleId: intent?.scheduleId ?? "", // v0.1.4: client context id 用, 每次排程独立横幅
			reason: intent?.reason ?? "",
			phase: view.phase,
			panelPhase: view.panelPhase,
			at: Date.now(),
			remainSec: Math.ceil(remainMs / 1000),
			title: titleOf(realPhase, intent?.mode ?? null),
			subtitle: (realPhase === PHASE.CONFIRM || realPhase === PHASE.CONFIRM_FORCE || realPhase === PHASE.DRAINING) ? "服务重启" : undefined,
			statusNote: view.statusNote || undefined,
			...rest
		};
		if (base.subtitle === undefined) delete base.subtitle;
		if (base.statusNote === undefined) delete base.statusNote;
		return base;
	}

	/** 向通知会话 append 横幅 (start 或 replace 原地替换, log-only 不唤醒 agent)。
	 *  每次 schedule 新排程时强制 start (forceStart=true) — 不用历史 hasStart 判断,
	 *  否则历史 60+ 条 restart replace 会让 client context 错乱, 新横幅无法渲染 (v0.1.4)。
	 *  P1-2: 写入源 = **banner-kit.emit（去 session）**（经 §4.4 seam → 中间件 sink → 自有 store）；
	 *  本插件**不再直连 `session.append`**（R1）。 */
	function pushBanner(extra, forceStart = false) {
		const session = ctx.agents.get?.(intent?.notifySessionId)?.session;
		const sid = String(session?.id ?? intent?.notifySessionId ?? "");
		if (!sid) return;
		// ★件A 记账写入点：**必须在上面 `if (!sid) return` 之后**（`#A222` 硬口径）——
		//   否则会出现"记账有、卡没有" ⇒ 下次开机凭空 emit 一张 invalid 卡。记账记的是"**这条排程真的在跑**"，
		//   与"本进程有没有把卡发出去"分开：`sid` 都取不到 ⇒ 连卡都发不出 ⇒ 不该记。
		const ledgerId = intent?.scheduleId ?? "";
		if (ledgerId) {
			ledgerUpsert({
				scheduleId: ledgerId,
				sessionId: sid,
				// ★A90 修：记账存**真实 anchorSeq**（仅作提示）；开机自扫前必须经 `pickAnchorFromIndex()` 验证该 seq
				//   在行事实里可解析才带上，否则退回无锚 —— 原写法恒 null ⇒ 重启后的 invalid 卡必然丢锚（rowless-unknown）。
				anchorSeq: Number.isInteger(intent?.anchorSeq) && intent.anchorSeq > 0 ? intent.anchorSeq : null,
				commandId: (typeof intent?.commandId === "string" && intent.commandId) ? intent.commandId : null,
				face: intent?.commandId ? "command" : (Number.isInteger(intent?.anchorSeq) ? "tool" : "none"),
				reason: intent?.reason ?? "",
			});
		}
		try {
			// 2026-09-10 (0.1.2 适配): agent.session 不再暴露 events 数组 → 旧实现
			// session.events.some(...) 抛 "Cannot read properties of undefined (reading 'some')"
			// → 横幅**所有后续更新(含 timedout/invalid 收尾)被静默丢弃**, 客户端永远停在
			// "等待空闲"。改为内存跟踪每个 scheduleId 是否已 start (本进程内)。
			const schedId = intent?.scheduleId ?? "";
			const hasStart = forceStart ? false : (schedId !== "" && bannerStarted.has(schedId));
			// ★`#A193` 件⑥ **VM 门亲验到的竞态修复**：身份必须**同步捕获** —— `bk.emit()` 在 `.then` 异步回调里执行，
			//   而 `clearIntent()` 可能先跑（取消/超时路径：`pushBanner(); clearIntent();`）⇒ 回调里读 `intent` 会拿到 `null`
			//   ⇒ 身份丢失 ⇒ 该卡落 `session`（**pre 臂 VM 门实测到**：`restart` 命令面卡 placed、取消卡 session）。
			const rowId = { anchorSeq: intent?.anchorSeq ?? null, commandId: intent?.commandId ?? null };
			const payload = { ...bannerData(extra), sessionId: sid };
			// ★件A 划账（`exiting` ＝ **真重启** ⇒ 必须**当刻同步**划，不能等 emit promise：进程 1s 后即退）
			//   —— 漏了这条 ⇒ 下次开机把"正在优雅重启"的卡改写成"已失效"（**语义反转、误导用户**，`#A222` 硬口径）。
			// 2026-12-08：立即重启的 exiting 卡保留记账 ⇒ 开机恢复成功后划账（emit resumed）；恢复失败则由自扫如实标 invalid。
			// ★兼容别名后，划账判据一律用**真实相位**（panelPhase），不能用 payload.phase（旧客户端兼容别名）。
			if (String(payload.panelPhase ?? payload.phase ?? "") === "exiting" && ledgerId && intent?.mode !== "immediate") ledgerSettle(ledgerId);
			if (schedId !== "") bannerStarted.add(schedId);
			void loadBannerKit().then((bk) => {
				if (!bk || typeof bk.emit !== "function") {
					debug(`banner 跳过: banner-kit 不可用 (phase=${intent?.phase ?? "none"})`);
					return null;
				}
				return bk.emit({ ...payload, cardId: _cardIdOfSchedule(payload.scheduleId),
					anchorLevel: (Number.isInteger(rowId.anchorSeq) || rowId.commandId) ? bk.ANCHOR_LEVEL.ROW : bk.ANCHOR_LEVEL.SESSION, form: bk.CARD_FORM.CARD,
					// ★`#A67`：**ctxKey 带真实锚点 seq**（工具面 `anchorSeq`／命令面 `commandId` 对应的 seq 在客户端解析）
					//   ⇒ 客户端 ② 身份臂可把卡钉到"自己那一行"（0.1.2 靠事件信封 `turn/turnFrom`，0.2.2 该字段已丢）。
					//   取不到 seq ⇒ 退回 `restart-<scheduleId>`（**不编造 seq**，客户端按回合兜底并标 `turn`）。
					ctxKey: (Number.isInteger(rowId.anchorSeq) && rowId.anchorSeq > 0) ? ("restart-" + rowId.anchorSeq) : (payload.scheduleId ? "restart-" + payload.scheduleId : null),
					// ★`#A193` 件②：身份随**本次排程的一等身份**走（命令面 `commandId`／工具面 `anchorSeq`），**相位更新沿用同一身份** ⇒ 落位继承、不跳位。
					//   注意：发射侧表达式**只引用键名**（`anchorSeq`/`commandId`），归一化在 `schedule()` 里做 —— 否则静态键集对撞器会把
					//   `Number.isInteger`/`intent.rowAnchorSeq` 记成"引用未解析键"（站点红）。
					anchorSeq: rowId.anchorSeq,
					commandId: rowId.commandId }, { replace: hasStart, source: "dsh-graceful-restart" });
			}).then((r) => {
				if (r && r.ok !== true) debug(`banner fail: ${r?.reason ?? "unknown"}`);
				else if (r) debug(`banner ${hasStart ? "replace" : "start"} phase=${intent?.phase ?? "none"} sid=${sid.slice(0, 12)}${forceStart ? " (forced start)" : ""}`);
				// ★件A 划账（`#A222` 硬口径「**emit `ok===true` 才划**」）：终态相位 emit 成功 ⇒ 该排程已收束 ⇒ 从记账移除。
				//   失败/异常 ⇒ **保留**（最坏后果 = 下次开机重复 emit 一次 invalid；同 ctxKey＋replace ⇒ 幂等无害）。
				if (r && r.ok === true && ledgerId && TERMINAL_PHASES.has(String(payload.panelPhase ?? payload.phase ?? ""))) {
					debug(`ledger 划账（${payload.phase} emit ok）: ${ledgerId}`);
					ledgerSettle(ledgerId);
				}
			}).catch((err) => debug(`banner fail: ${String(err?.message ?? err)}`));
		} catch (err) {
			debug(`banner fail: ${String(err?.message ?? err)}`);
		}
	}

	/** 清意图与定时器 */
	function clearIntent(reason) {
		if (!intent) return;
		debug(`clear intent: ${reason}`);
		// 0.6.0 简版回退横幅：终态摘要（取消/超时/错误）供 status.last 短暂显示；先取 gate 受影响会话再放行。
		lastIntentSummary = {
			phase: intent.phase,
			at: Date.now(),
			sessionId: intent.notifySessionId ?? null,
			sessionIds: intentSessionIds(),
			mode: intent.mode ?? null,
			reason: intent.reason ?? ""
		};
		clearGateTimers();
		releaseGate(true);
		gate = null;
		intent = null;
	}

	/* ==========================================================================================
	 * 件B：确认卡三选项（取消 / 等待结束 / 立即重启）
	 * ========================================================================================== */
	/** 进入「等待重启」：复用现役等全空闲 + 静默观察逻辑（不打断回合、不产生续跑通知）。
	 *  可从 confirm / confirm-force（确认中）进入；已在等待中再次选择 ⇒ 幂等返回当前相位。 */
	function chooseWaitMode(source) {
		if (!intent) return { ok: false, error: { code: "not-found", message: "没有进行中的重启排程" } };
		if (WAIT_PHASES.has(intent.phase)) return { ok: true, value: { mode: "wait", phase: intent.phase, already: true } };
		if (!CONFIRM_PHASES.has(intent.phase)) return { ok: false, error: { code: "stale", message: `当前相位 ${intent.phase}，不能选择等待重启` } };
		clearConfirmTimer();
		intent.mode = "wait";
		intent.userOk = true;
		debug(`choose wait mode (from ${source})`);
		if (allAgentsIdle()) { intent.phase = PHASE.OBSERVING; startQuietObservation(); }
		else { intent.phase = PHASE.SCHEDULED; startPolling(); pushBanner({ phase: PHASE.SCHEDULED }); }
		return { ok: true, value: { mode: "wait", phase: intent.phase } };
	}

	/** 进入「立即重启」（强制）：请求边界闸门；可从确认中/等待中**覆盖**进入（计划 e 节 force 放开）。
	 *  返回后由 immediateTick 收敛。 */
	function chooseImmediateMode(source) {
		if (!intent) return { ok: false, error: { code: "not-found", message: "没有进行中的重启排程" } };
		if (intent.phase === PHASE.DRAINING || intent.phase === PHASE.EXITING) return { ok: false, error: { code: "busy", message: `已在执行（相位 ${intent.phase}）` } };
		if (!OVERRIDABLE_PHASES.has(intent.phase)) return { ok: false, error: { code: "stale", message: `当前相位 ${intent.phase}，不能选择立即重启` } };
		const from = intent.phase;
		clearConfirmTimer();
		if (intent.pollTimer) { fiberRt.clearInterval(intent.pollTimer); intent.pollTimer = null; }
		if (intent.quietTimer) { fiberRt.clearInterval(intent.quietTimer); intent.quietTimer = null; }
		intent.mode = "immediate";
		intent.userOk = true;
		intent.phase = PHASE.DRAINING;
		gate = newGate(false);
		const killed = killLiveJobs("dsh-graceful-restart 立即重启：打断后台 bash 作业");
		// 2026-12-09（用户口径）：阻塞在 ask_user_question 的会话＝活跃的阻塞等待 ⇒ 停稳开始就先打断并记录待重问。
		const asked = interruptQuestionWaits("immediate");
		debug(`choose immediate mode (from ${source}, 原相位 ${from}) jobs-killed=${killed} questions-interrupted=${asked} agents=${liveAgents().length}`);
		pushBanner({ phase: PHASE.DRAINING, statusNote: `已拦截新请求；后台作业已打断 ${killed} 个${asked ? `；用户提问已打断 ${asked} 个（重启后按原提问重问）` : ""}` });
		immediateWatchdog = fiberRt.setInterval(() => { void runFiberTask("immediateTick", () => immediateTick()); }, 200);
		intent.pollTimer = immediateWatchdog;
		return { ok: true, value: { mode: "immediate", phase: PHASE.DRAINING, from } };
	}

	/** 发起后进入「确认」相位：正常重启（用户主动发起）或强制重启（直接发起强制重启）待用户选择。
	 *  两种确认都**不选择不执行**、超时自动取消（绝不自动执行）。 */
	function beginConfirmPhase(force = false) {
		intent.phase = force ? PHASE.CONFIRM_FORCE : PHASE.CONFIRM;
		if (force) intent.mode = "immediate"; // 待确认的强制重启（不确认不执行）
		pushBanner(confirmBannerExtra(intent.phase, { statusNote: CONFIRM_NOTE[intent.phase] }), true);
		clearConfirmTimer();
		confirmTimer = fiberRt.setInterval(() => {
			if (!intent || !CONFIRM_PHASES.has(intent.phase)) { clearConfirmTimer(); return; }
			if (Date.now() > intent.cutoffMs) {
				debug(`confirm phase timeout ⇒ cancelled (${intent.phase})`);
				intent.phase = PHASE.TIMEDOUT;
				pushBanner({ phase: PHASE.TIMEDOUT, statusNote: timeoutNote("未选择") });
				clearIntent("confirm timeout");
			}
		}, 2000);
	}

	/** 新发起（正常模式）但已有排程：**不新建排程**，重发同一张卡（同样的进度、新的卡片）。
	 *  口径：用户 2026-12-08 21:5x 追加「新发起的重启 如果有排程了 也应该显示同一张卡片」。 */
	function reshowExistingCard(why = "") {
		if (!intent) return { ok: false, error: { code: "not-found", message: "没有进行中的重启排程" } };
		if (intent.phase === PHASE.AWAITING_RESTART) {
			debug(`reshow existing: awaiting manual restart why=${why}`);
			return { ok: true, value: { phase: intent.phase, mode: intent.mode ?? null, existing: true, awaiting: true } };
		}
		pushBanner(confirmBannerExtra(intent.phase), true);
		debug(`reshow existing card phase=${intent.phase} why=${why}`);
		return { ok: true, value: { phase: intent.phase, mode: intent.mode ?? null, existing: true } };
	}

	/** 立即重启的停稳判定与开火。 */
	async function immediateTick() {
		if (!intent || intent.phase !== "draining" || !gate || gate.fired) return;
		if (fiberRt.isCancelled()) { debug("immediateTick: fiber 卸载/重载中，跳过本次停稳判定"); return; }
		try {
			const agents = liveAgents();
			// 2026-12-09：停稳期间才落地的用户提问（模型请求已在飞、工具随后才到）⇒ 立刻打断并记录待重问。
			interruptQuestionWaits("drain");
			const heldSet = heldSessions(gate);
			const held = [...heldSet];
			const busy = agents.filter((a) => {
				const sid = String(a.id ?? "");
				if (heldSet.has(sid) || gate.cancelled.has(sid)) return false;
				return a.status !== "idle" || pendingInboxCount(a) > 0;
			});
			// 死锁：被 hold 的请求存在「运行中的祖先」（父在工具内同步等子）⇒ 宽限后打断该祖先及其被拦后代
			if (!gate.deadlockAt) {
				const stuck = held.filter((sid) => ancestorsOf(sid).some((p) => { const a = agentOf(p); return a && a.status === "running"; }));
				if (stuck.length) { gate.deadlockAt = Date.now(); debug(`immediate: deadlock-suspect held-with-running-ancestor=${stuck.join(",")} busy=${busy.map((a) => String(a.id)).join(",")}`); }
			} else if (Date.now() - gate.deadlockAt > 8000) {
				debug(`immediate: deadlock-confirmed ⇒ cancel running ancestors + held`);
				const toCancel = new Set(held);
				for (const sid of held) for (const anc of ancestorsOf(sid)) { const a = agentOf(anc); if (a && a.status === "running") toCancel.add(anc); }
				for (const sid of toCancel) forceCancelForGate(sid, "deadlock");
				gate.deadlockAt = 0;
				return;
			}
			// 超时兜底（保时间）：到上限仍不收敛 ⇒ **一次性**打断所有在跑的；不 return ⇒ 下一 tick 起照常走收敛判定。
			// ★2026-12-08 卡死根因修复：原实现该分支无条件 return，而条件 armedAt+120s 一旦成立就永久为真
			//   ⇒ 每个 tick 都在这里返回，永远到不了下面的开火判定；draining 又没有别的超时 ⇒ 永久停在正在停稳。
			if (!gate.timedOutAt && Date.now() - gate.armedAt > 120000) {
				gate.timedOutAt = Date.now();
				debug("immediate: drain timeout ⇒ force-cancel running (once)");
				for (const a of agents) if (a.status !== "idle") forceCancelForGate(String(a.id), "timeout");
			}
			// 强退后仍不收敛（cancel 无效/仍有在跑）⇒ 硬上限直接开火，绝不再永久停在 draining。
			if (gate.timedOutAt && Date.now() - gate.timedOutAt > 10000) {
				debug("immediate: hard fire after timeout fallback");
				if (fiberRt.isCancelled()) return;
				await fireImmediate();
				return;
			}
			if (busy.length === 0) {
				gate.stable++;
				if (gate.stable >= 3 && !fiberRt.isCancelled()) await fireImmediate();
			} else gate.stable = 0;
		} catch (err) {
			debug(`immediateTick error: ${String(err?.stack ?? err?.message ?? err)}`);
		}
	}

	function forceCancelForGate(sid, why) {
		const a = agentOf(sid);
		if (!a) return;
		// 2026-12-09：打断前先把在途用户提问快照进恢复清单（cancel 会让 tool/result 落地，事后就取不到了）。
		capturePendingQuestion(String(sid), why);
		try { a.cancel?.({ kind: "hook", reason: `dsh-graceful-restart/${why}` }, { keepInbox: true }); gate.cancelled.add(sid); debug(`gate force-cancel ${sid} why=${why}`); }
		catch (err) { debug(`gate force-cancel fail ${sid}: ${String(err?.message ?? err)}`); }
	}

	/** 停稳收敛后：压制计划性通知 → 落清单 → 逐会话发卡 → 退出。 */
	async function fireImmediate() {
		if (!intent || !gate || gate.fired) return;
		gate.fired = true;
		if (IS_DESKTOP) gate.manualHold = true;
		intent.phase = "exiting";
		if (immediateWatchdog) { fiberRt.clearInterval(immediateWatchdog); immediateWatchdog = null; }
		if (intent.pollTimer) { fiberRt.clearInterval(intent.pollTimer); intent.pollTimer = null; }
		const settings = await readSettings().catch(() => ({ ...SETTINGS_DEFAULTS }));
		const scheduleId = intent.scheduleId;
		const touched = new Set([...heldSessions(gate), ...gate.cancelled]);
		// 件C：被打断的用户提问先落盘（跨重启唯一依据；开机 recoverImmediate 读它 ⇒ 跳过续跑、按原提问原样重问）
		const restoreQuestions = Array.isArray(gate.restoreQuestions) ? gate.restoreQuestions.slice() : [];
		if (restoreQuestions.length) {
			upsertPendingQuestions(restoreQuestions);
			debug(`fire immediate: pending questions=${restoreQuestions.length} 已落盘`);
		}
		// 1) 受影响的根（本进程血缘里带活子树的根）
		const hasLiveChildren = (sid) => [...creators.values()].some((p) => p === sid);
		const roots = new Set();
		for (const a of liveAgents()) { const sid = String(a.id ?? ""); if (hasLiveChildren(sid)) roots.add(sid); else if (creators.has(sid)) roots.add(rootOfSession(sid)); }
		for (const sid of touched) { const r = rootOfSession(sid); if (hasLiveChildren(r)) roots.add(r); }
		// 2) drain 子树：子会话结算通知静默入父 inbox（不唤醒父）
		for (const rid of roots) {
			const ra = agentOf(rid);
			if (!ra) continue;
			try { await svc("subagents")?.drainDescendants?.([ra]); debug(`drain descendants root=${rid} ok`); }
			catch (err) { debug(`drain descendants root=${rid} fail: ${String(err?.message ?? err)}`); }
		}
		// 3) 删除计划性结算通知（只删非 completed；保留真完成，留给父会话自然回报）
		gate.removed = cleanPlannedSettled(debug, "fire");
		// 4) 干净取消被拦/被打断的会话（keepInbox 保留排队输入）
		for (const sid of touched) {
			const a = agentOf(sid);
			if (!a) continue;
			try { a.cancel?.({ kind: "hook", reason: "dsh-graceful-restart/planned" }, { keepInbox: true }); debug(`cancel ${sid} (planned)`); }
			catch (err) { debug(`cancel fail ${sid}: ${String(err?.message ?? err)}`); }
		}
		await new Promise((r) => setTimeout(r, 300));
		releaseGate(true);
		const idleTimedOut = new Set();
		for (const sid of touched) {
			const a = agentOf(sid);
			let closed = false;
			try {
				closed = await Promise.race([
					(a?.whenIdle?.() ?? Promise.resolve()).then(() => true),
					new Promise((r) => setTimeout(() => r(false), 8000))
				]);
			} catch { closed = false; }
			// 2026-12-14 互斥硬化：回合未在窗口内收口（硬退）⇒ 标记，交给原生 session-auto-resume 的恢复卡处理
			if (!closed) idleTimedOut.add(String(sid));
			try { if (a?.session) await svc("sessions")?.flush?.(a.session); } catch { /* flush 失败不挡退出 */ }
		}
		// 5) 恢复清单：等待子会话的父静默加载（silent）；其余被中断会话续跑（continue）
		const parentHasCancelledChild = (sid) => [...creators.entries()].some(([child, parent]) => parent === sid && gate.cancelled.has(child));
		const rows = [...touched].map((sid) => ({
			sessionId: sid, depth: depthOf(sid), rootId: rootOfSession(sid),
			action: parentHasCancelledChild(sid) ? "silent" : "continue",
			unsettled: idleTimedOut.has(String(sid)) ? true : undefined
		}));
		for (const a of liveAgents()) {
			const sid = String(a.id ?? "");
			if (rows.some((r) => r.sessionId === sid)) continue;
			if (hasLiveChildren(sid)) rows.push({ sessionId: sid, depth: depthOf(sid), rootId: rootOfSession(sid), action: "silent" });
		}
		const journal = {
			at: Date.now(), scheduleId, reason: intent.reason ?? "", mode: "immediate",
			processId: PROCESS_INSTANCE_ID, processPid: process.pid, processStartedAt: PROCESS_STARTED_AT,
			notifySessionId: intent.notifySessionId ?? null,
			anchorSeq: Number.isInteger(intent.anchorSeq) ? intent.anchorSeq : null,
			commandId: typeof intent.commandId === "string" && intent.commandId ? intent.commandId : null,
			sessions: rows, removedSettled: gate.removed,
			pendingQuestions: restoreQuestions,
			continuationText: settings.continuationText, summaryText: RESUME_SUMMARY, sourceKind: RESUME_SOURCE_KIND
		};
		const journalOk = writeRestartJournal(journal);
		debug(`fire immediate: journal ok=${journalOk} rows=${JSON.stringify(rows)} removed=${gate.removed.length} pendingQuestions=${restoreQuestions.length}`);
		// 6) 逐会话发「正在重启」卡（含被压制通知的父；notify 会话沿用其行身份）
		const cards = rows.map((r) => emitImmediateCard(r.sessionId, "exiting", {
			scheduleId,
			title: IS_DESKTOP ? "优雅重启 · 等待退出重开" : "优雅重启 · 正在重启",
			statusNote: IS_DESKTOP
				? `已停稳并保存恢复清单；请完全退出 DeepSeek Harness 后重新打开（重启后自动续跑 ${rows.filter((x) => x.action === "continue").length} 个会话、静默加载 ${rows.filter((x) => x.action === "silent").length} 个父会话；只关窗口不算退出）`
				: `正在重启；恢复时续跑 ${rows.filter((x) => x.action === "continue").length} 个会话、静默加载 ${rows.filter((x) => x.action === "silent").length} 个父会话`,
			reason: intent.reason ?? "",
			anchorSeq: r.sessionId === journal.notifySessionId ? journal.anchorSeq : null,
			commandId: r.sessionId === journal.notifySessionId ? journal.commandId : null
		}));
		try { await Promise.race([Promise.allSettled(cards), new Promise((r) => setTimeout(r, 1500))]); } catch { /* 卡失败不挡退出 */ }
		if (IS_DESKTOP) {
			// Desktop（Windows/macOS）：不自动退出宿主，保留 intent 与 manualHold gate，等用户手动退出重开。
			// 计划中的「已重启」卡留给下次真正启动时的 recoverImmediate 发（cardPlanned=false）。
			journal.cardPlanned = false;
			writeRestartJournal(journal);
			intent.phase = PHASE.AWAITING_RESTART;
			intent.awaitingSince = Date.now();
			intent.resumeCount = rows.length;
			intent.pendingQuestionCount = restoreQuestions.length;
			debug(`fire immediate: desktop awaiting manual quit rows=${rows.length} pendingQuestions=${restoreQuestions.length}`);
			return;
		}
		// 6b) ★2026-12-08 用户口径：**最终状态在退出前写好**（恢复清单此时已知），开机不再依赖 sink 就绪去补卡；
		//     开机只在「恢复异常」或本段发卡失败时补发/更正（见 recoverImmediate）。
		// ⚠️ 2026-12-08 真机验收：emitResumedCards 需要计数对象 {continued, silent}，不是 stats 数组；
		//   0.3.1 误传数组导致卡面「undefined 个会话/父会话」（0.3.2 修）。
		const plannedCounts = countRestartRows(rows);
		const plannedStats = restartStatsValues(plannedCounts);
		let planned = { attempted: 0, ok: 0 };
		try {
			if (rows.length > 0) planned = await emitResumedCards(journal, rows, plannedCounts, true);
			else if (journal.notifySessionId) {
				planned = { attempted: 1, ok: 0 };
				const doneOk = await emitImmediateCard(journal.notifySessionId, "resumed", {
					scheduleId, title: "优雅重启 · 已重启",
					statusNote: "已重启：重启时全部会话空闲，无需续跑",
					reason: intent.reason ?? "",
					stats: plannedStats,
					anchorSeq: journal.anchorSeq ?? null, commandId: journal.commandId ?? null, replace: true
				});
				if (doneOk) planned.ok = 1;
			}
		} catch (err) { debug(`fire: planned card fail ${String(err?.message ?? err)}`); }
		journal.cardPlanned = planned.attempted > 0 && planned.ok >= planned.attempted;
		writeRestartJournal(journal);
		debug(`fire: planned cards ok=${planned.ok}/${planned.attempted} cardPlanned=${journal.cardPlanned}`);
		const exit = ctx.get?.("appExit");
		debug("immediate: exit in 1s");
		intent = null;
		setTimeout(() => {
			if (DESKTOP_RESTART_IPC && requestDesktopRestart("immediate")) {
				setTimeout(() => {
					try { if (typeof exit === "function") exit(0); else process.exit(0); } catch { try { process.exit(0); } catch { /* ignore */ } }
				}, 10000);
				return;
			}
			try { if (typeof exit === "function") exit(0); else process.exit(0); } catch { try { process.exit(0); } catch { /* ignore */ } }
			armHardExitWatchdog();
		}, 1000);
	}

	/** 发一张 immediate 模式卡（经 banner-kit；失败只记 debug，不静默改流程）。
	 *  2026-12-08：与 bannerData 同一套旧客户端兼容口径 —— payload.phase 写兼容别名、真实相位写 panelPhase。 */
	function emitImmediateCard(sessionId, phase, meta = {}) {
		return (async () => {
			try {
				const bk = await loadBannerKit();
				if (!bk || typeof bk.emit !== "function") { debug(`immediate card skip: banner-kit unavailable ${sessionId}`); return null; }
				try { await bk.ensureRegistered?.(); } catch { /* ignore */ }
				const anchorSeq = Number.isInteger(meta.anchorSeq) && meta.anchorSeq > 0 ? meta.anchorSeq : null;
				const view = compatView(phase, meta.statusNote ?? "");
				const payload = {
					kind: "restart", priority: 3, foldable: true, family: "restart",
					scheduleId: meta.scheduleId ?? "",
					phase: view.phase,
					panelPhase: view.panelPhase,
					at: Date.now(), remainSec: 0,
					title: meta.title ?? titleOf(phase),
					reason: meta.reason ?? "",
					statusNote: view.statusNote ?? "",
					cardId: _cardIdOfSchedule(meta.scheduleId ?? ""),
					anchorLevel: (anchorSeq || meta.commandId) ? bk.ANCHOR_LEVEL.ROW : bk.ANCHOR_LEVEL.SESSION,
					form: bk.CARD_FORM.CARD,
					anchorSeq,
					commandId: typeof meta.commandId === "string" && meta.commandId ? meta.commandId : null,
					ctxKey: anchorSeq ? `restart-${anchorSeq}` : `restart-${meta.scheduleId ?? ""}`
				};
				if (Array.isArray(meta.stats)) payload.stats = meta.stats;
				const r = await bk.emit({ ...payload, sessionId }, { replace: meta.replace === true, source: "dsh-graceful-restart" });
				debug(`immediate card ${phase} sid=${String(sessionId).slice(0, 12)} ok=${r?.ok}`);
				return r?.ok === true;
			} catch (err) { debug(`immediate card fail: ${String(err?.message ?? err)}`); return false; }
		})();
	}


	/** 空闲检测轮询: 全空闲 → phase=ready → 停轮询; agent 触发(userOk)直接进观察。
	 *  进入 ready 后保持轮询: 若又有会话/子agent 活跃 (如队列低谷自动派发),
	 *  退回 scheduled 并更新横幅, 避免横幅停留在 ready 误导用户点确认 (v0.1.1 修复)。
	 *  ⚠️ v0.1.5: 进观察前必须先停本 timer, 否则 polling 与 observing 双 timer 竞态
	 *  (每 2s 重复 new 观察 timer + 覆盖 phase → 10s 窗口永远被重置, 卡死)。 */
	function startPolling() {
		if (fiberRt.isCancelled()) return;
		const timer = fiberRt.setInterval(() => {
			if (!intent) { fiberRt.clearInterval(timer); return; }
			if (Date.now() > intent.cutoffMs) {
				intent.phase = "timedout";
				pushBanner({ phase: "timedout", statusNote: timeoutNote("未完成等待") });
				clearIntent("timeout");
				return;
			}
			if (intent.phase === "ready" && !allAgentsIdle()) {
				intent.phase = "scheduled"; // 重新活跃 → 退回等待
				debug("ready → scheduled (activity detected), keep waiting");
				pushBanner({ phase: "scheduled" });
				return;
			}
			if (allAgentsIdle()) {
				if (intent.userOk) {
					fiberRt.clearInterval(timer); // v0.1.5: 先停 polling, 再进观察
					intent.pollTimer = null;
					startQuietObservation();
					return;
				}
				// v0.1.10 (2026-09-12): 仅在相位真正切换时推横幅 —— 旧实现每 2s 重复
				// pushBanner({phase:"ready"}) (实测日志 58 条、间隔 2s 成串), 每条都是落盘的
				// 会话事件 → 会话日志膨胀 + 客户端反复重渲染。
				if (intent.phase !== "ready") {
					intent.phase = "ready";
					debug("all idle → ready");
					pushBanner({ phase: "ready" });
				}
			}
		}, POLL_INTERVAL_MS);
		intent.pollTimer = timer;
	}

	/** 静默观察: 等所有 agent (含触发会话自身) 全 idle 后, 连续 QUIET_WINDOW_MS 无活动
	 *  → exiting → appExit(0)。确认时若自身还在跑 (如用户触发后会话仍在处理),
	 *  先等它自然结束 (completed 落盘), 从全 idle 那一刻起算 10s — 绝不掐断自己回合 (v0.1.3)。
	 *  ⚠️ v0.1.5: 防重入 — 已有 quietTimer 直接返回; 调用前须确保 pollTimer 已停
	 *  (confirm handler 与 startPolling 内部都先 clearInterval 再调本函数)。 */
	function startQuietObservation() {
		if (!intent || intent.quietTimer) return;
		if (fiberRt.isCancelled()) return;
		if (intent.pollTimer) { fiberRt.clearInterval(intent.pollTimer); intent.pollTimer = null; } // 兜底停 polling
		intent.phase = "observing";
		intent.quietSince = null; // null = 尚未全 idle, 不开始计时
		// v0.1.8: 确认即进观察; 若此刻仍有活动, 通知"等待所有会话空闲" (不开始倒计时)
		pushBanner({ phase: "observing", statusNote: allAgentsIdle() ? "" : "等待所有会话空闲…" });
		const timer = fiberRt.setInterval(() => {
			if (!intent) { fiberRt.clearInterval(timer); return; }
			if (Date.now() > intent.cutoffMs) {
				intent.phase = "timedout";
				pushBanner({ phase: "timedout", statusNote: timeoutNote("未完成等待") });
				clearIntent("timeout");
				return;
			}
			if (!allAgentsIdle()) {
				// v0.1.7: 活动重置时发横幅带原因 — client 收到后更新文案并重新倒计时,
				// 避免 client 到 0s 误显示"正在优雅重启" (实际还在等待)
				if (intent.quietSince !== null) {
					intent.quietSince = null;
					pushBanner({ phase: "observing", statusNote: "检测到活动，重新等待静默" });
					debug("quiet observation: activity → reset, notify client");
				}
				return;
			}
			if (intent.quietSince === null) {
				intent.quietSince = Date.now(); // 首次全 idle → 开始 10s 计时
				pushBanner({ phase: "observing", statusNote: "" }); // v0.1.7: 清除原因, 重新倒计时
				debug(`quiet observation: all idle, ${Math.round((intent.quietWindowMs ?? QUIET_WINDOW_MS) / 1000)}s window starts`);
				return;
			}
			if (Date.now() - intent.quietSince >= (intent.quietWindowMs ?? QUIET_WINDOW_MS)) {
				fiberRt.clearInterval(timer);
				if (IS_DESKTOP) {
					// Desktop（Windows/macOS）：停稳后不退出宿主，抑制全部会话并等待用户手动完全退出重开。
					if (intent.pollTimer) { fiberRt.clearInterval(intent.pollTimer); intent.pollTimer = null; }
					intent.quietTimer = null;
					intent.phase = PHASE.AWAITING_RESTART;
					intent.awaitingSince = Date.now();
					intent.resumeCount = 0;
					intent.pendingQuestionCount = 0;
					if (!gate) gate = newGate(true);
					gate.manualHold = true;
					gate.fired = true;
					const journalOk = writeRestartJournal({
						at: Date.now(), processId: PROCESS_INSTANCE_ID, processPid: process.pid, processStartedAt: PROCESS_STARTED_AT, scheduleId: intent.scheduleId,
						reason: intent.reason ?? "", mode: "normal",
						notifySessionId: intent.notifySessionId ?? null,
						anchorSeq: Number.isInteger(intent.anchorSeq) ? intent.anchorSeq : null,
						commandId: typeof intent.commandId === "string" && intent.commandId ? intent.commandId : null,
						sessions: [], removedSettled: [], pendingQuestions: [], cardPlanned: false
					});
					pushBanner({ phase: PHASE.EXITING, title: "优雅重启 · 等待退出重开",
						statusNote: "已停稳；请完全退出 DeepSeek Harness 后重新打开应用（只关窗口不算退出）" });
					debug(`quiet window passed: desktop awaiting manual quit journal=${journalOk}`);
					return;
				}
				intent.phase = "exiting";
				pushBanner({ phase: "exiting" });
				debug("quiet window passed, exit in 1s (let client render exiting)");
				const exit = ctx.get?.("appExit");
				if (typeof exit !== "function" && !DESKTOP_RESTART_IPC) {
					debug("appExit unavailable!");
					intent.phase = "error";
					pushBanner({ phase: "error" });
					clearIntent("appExit unavailable");
					return;
				}
				intent = null; // 清状态后退出
				// v0.1.6: 延迟 1s 再退出 — 让客户端先收到/渲染 exiting 横幅 (否则进程秒退,
				// 客户端卡在 observing+0s 看不到"正在优雅重启")。exit 由进程退出, 无需 await。
				// ★批 11（2026-10-17）：正常重启路径补"硬退兜底"（#57）—— appExit(0) 后 8s 进程仍在 ⇒ process.exit(0)。
				setTimeout(() => {
					if (DESKTOP_RESTART_IPC && requestDesktopRestart("normal")) {
						setTimeout(() => {
							try { if (typeof exit === "function") exit(0); else process.exit(0); } catch (err) { debug(`appExit threw: ${String(err?.message ?? err)}`); }
						}, 10000);
						return;
					}
					try { exit(0); } catch (err) { debug(`appExit threw: ${String(err?.message ?? err)}`); }
					armHardExitWatchdog();
				}, 1000);
			}
		}, POLL_INTERVAL_MS);
		intent.quietTimer = timer;
	}

	/** 新建意图并启动流程 (命令/工具共用)
	 *  ★`#A193` 件②（2026-09-23）：第 4 参 `row` ＝ **本次排程的行身份**（`{ commandId }` 命令面 ／ `{ anchorSeq }` 工具面）；
	 *  取不到 ⇒ `null`（**不猜**）⇒ 该卡如实无行身份，由写入闸门如实处理（撤族级豁免后＝拒收 ＋ 面板可见）。 */
	/** 新建意图并启动流程（命令/工具/RPC 共用）。
	 *  mode: null=等用户三选一（确认卡）；"wait"=等待结束（现役逻辑）；"immediate"=立即重启（请求边界闸门）。
	 *  ★`#A193` 件②（2026-09-23）：第 4 参 `row` ＝ **本次排程的行身份**（`{ commandId }` 命令面 ／ `{ anchorSeq }` 工具面）；
	 *  取不到 ⇒ `null`（**不猜**）⇒ 该卡如实无行身份，由写入闸门如实处理（撤族级豁免后＝拒收 ＋ 面板可见）。 */
	function schedule(reason, sessionId, confirmedByAgent, row = null, settings = null, mode = null) {
		if (isInstallActive()) throw new Error(installBusyText());
		if (fiberRt.isCancelled()) throw new Error("插件卸载/重载中，无法新建重启排程");
		lastIntentSummary = null; // 新排程开始：旧的终态摘要作废（回退横幅只看当前排程）
		const quietWindowMs = Math.max(1000, Math.round((Number(settings?.quietWindowSec) || SETTINGS_DEFAULTS.quietWindowSec) * 1000));
		const timeoutMs = Math.max(60000, Math.round((Number(settings?.timeoutMin) || SETTINGS_DEFAULTS.timeoutMin) * 60000));
		intent = {
			reason,
			askedAt: Date.now(),
			// 配置在排程时快照: 排程中的重启不因改配置取消, 下一次排程生效（规格 b.4 边界）
			quietWindowMs,
			cutoffMs: Date.now() + timeoutMs,
			notifySessionId: sessionId,
			userOk: confirmedByAgent, // agent 触发 = 已问过用户 = 已确认
			mode, // null=待确认 | wait=等待结束 | immediate=立即重启
			phase: "scheduled",
			pollTimer: null,
			quietTimer: null,
			quietSince: 0,
			scheduleId: `rs-${Date.now()}`, // v0.1.4: 排程实例 id, 横幅 context 用 (每次排程独立横幅, 不串历史)
			anchorSeq: Number.isInteger(row?.anchorSeq) ? row.anchorSeq : null,
			commandId: (typeof row?.commandId === "string" && row.commandId) ? row.commandId : null
		};
		debug(`schedule: reason="${reason}" userOk=${confirmedByAgent} mode=${mode ?? "confirm"} sid=${String(sessionId).slice(0, 12)} scheduleId=${intent.scheduleId} anchorSeq=${intent.anchorSeq} commandId=${intent.commandId ? intent.commandId.slice(0, 8) : "null"}`);
		// 直接发起强制重启（用户 force / agent 显式 mode=immediate）⇒ 强制重启确认卡（确认（执行强制重启）/ 选择等待重启 / 取消）。
		// ★2026-12-08 21:5x 用户追加：确认卡不选择不执行、超时自动取消。
		if (mode === "immediate" || mode === "force") { beginConfirmPhase(true); return PHASE.CONFIRM_FORCE; }
		// 用户主动发起（未选择模式）⇒ 正常重启确认卡（确认（等待重启）/ 立即重启 / 取消）。
		if (!mode) { beginConfirmPhase(false); return PHASE.CONFIRM; }
		// agent 发起默认＝正常重启（计划 e 节：默认正常重启、不自动强制）；等待相位卡面＝取消 / 立即重启。
		if (allAgentsIdle()) {
			debug("already idle → observing");
			intent.phase = PHASE.OBSERVING;
			startQuietObservation();
			return "ready-observing";
		}
		intent.phase = PHASE.SCHEDULED;
		startPolling();
		pushBanner({ phase: PHASE.SCHEDULED }, true); // 新排程强制 start 新横幅 (v0.1.4)
		return PHASE.SCHEDULED;
	}

	/* ==========================================================================================
	 * ★优雅安装 P1（2026-12-16）：/graceful-install 命令 + ctx.provide("gracefulInstall") 服务
	 *   口径：docs/任务记录/2026-12-16-优雅安装实现计划与交接.md（c–f 节）
	 *   - 单一 operation：installOp 非空即占用；与 restart intent 互斥；gate.operation="install"。
	 *   - 两阶段 hold：draining 只挂 loop（运行中祖先豁免，避免父子等待死锁；不 cancel、不杀 jobs）
	 *     → quiescing 起 holdAll（loop+aux+新会话全挂，等 activeAux 归零或 3s 宽限）
	 *     → quiesced → applying → verifying → rolling-back? → releasing → done/failed/cancelled。
	 *   - 安装只经 pluginManager：registry/git 升级 updateBundle（自带 restore）；本地 tgz/目录升级
	 *     removeBundle→installBundle→失败装回 rollback；新装 installBundle→验证失败 removeBundle；
	 *     restart-required / pendingBuilds / 异常一律失败并回滚；回滚失败 fail-loud。
	 *   - 指纹：系统提示装配优先（systemPrompt.assemble）＋按序工具表＋模型；取不到如实 unknown。
	 *   - 放行前完成回滚；任何失败/超时/取消都必须走到 releasing，绝不永久 freeze。
	 * ========================================================================================== */
	const INSTALL_FINAL_PHASES = new Set([INSTALL_PHASE.DONE, INSTALL_PHASE.FAILED, INSTALL_PHASE.CANCELLED]);

	function isInstallActive() { return Boolean(installOp && installOp.finished !== true); }
	function installBusyText() {
		const phase = installOp?.phase ? installPhaseText(installOp.phase) : "进行中";
		const target = installOp?.target ?? installOp?.request?.target ?? "";
		return `优雅安装进行中（${phase}${target ? `，target=${target}` : ""}），暂不能发起重启或再次安装；等待结束或 /graceful-install cancel。`;
	}
	function installError(code, message) {
		const e = new Error(String(message ?? code));
		e.code = String(code ?? "error");
		return e;
	}
	function normalizeInstallError(err) {
		const info = toErrorInfo(err);
		if (!info.code || info.code === "error") info.code = "internal";
		return { code: info.code, message: info.message, ...(info.diagnostic ? { diagnostic: info.diagnostic } : {}) };
	}
	function installRejectedResult(error, request) {
		const err = error && typeof error === "object"
			? { code: String(error.code ?? "bad-request"), message: String(error.message ?? error) }
			: { code: "bad-request", message: String(error ?? "bad-request") };
		return {
			ok: false, operationId: null, kind: request?.target ? "upgrade" : "install", target: request?.target ?? null, from: null, to: null,
			applied: false, rolledBack: false, rollbackFailed: false, toolSetChanged: null, fingerprint: null, affectedWarmSessions: [],
			warmSessions: null, error: { ...err, phase: "preflight" }, releasedAt: null, durationMs: 0, phase: "preflight", journalPath: INSTALL_JOURNAL_FILE
		};
	}

	/** 安装 drain 只挂 loop；若存在未挂且非 idle 的祖先（父在等子），放行后代让父步跑完，父挂起后后代不再豁免。 */
	function installShouldHoldLoop(sid) {
		if (!installOp || !sid) return false;
		if (installOp.holdAll === true) return true;
		if (installOp.phase !== INSTALL_PHASE.DRAINING) return false;
		const heldSids = heldSessions(gate);
		const runningAncestors = ancestorsOf(sid).filter((p) => {
			const a = agentOf(p);
			return a && a.status !== "idle" && !heldSids.has(p);
		});
		if (runningAncestors.length) {
			debug(`install drain pass sid=${sid} running-ancestors=${runningAncestors.join(",")}`);
			return false;
		}
		return true;
	}

	/** 热会话候选：有 request header / 有消息 / 非 idle 的 live agent；空白冷会话不计。 */
	function installEligibleSessions() {
		const out = [];
		const seen = new Set();
		for (const a of liveAgents()) {
			const sid = String(a?.id ?? "");
			if (!sid || seen.has(sid)) continue;
			seen.add(sid);
			const session = a.session;
			let hasHeader = false;
			try { hasHeader = Boolean(session?.requestHeader?.()); } catch { /* ignore */ }
			let msgCount = 0;
			try { const msgs = session?.deriveMessages?.(); msgCount = Array.isArray(msgs) ? msgs.length : 0; } catch { /* ignore */ }
			const active = a.status !== "idle";
			if (!hasHeader && msgCount === 0 && !active) continue;
			out.push({ agent: a, sid, active });
		}
		return out;
	}

	function modelSelectionOf(agent, session, fallback) {
		try {
			const cur = normalizeModelSelection(agent?.model?.current?.());
			if (cur) return cur;
		} catch { /* ignore */ }
		try {
			const cur = normalizeModelSelection(session?.requestContext?.());
			if (cur) return cur;
		} catch { /* ignore */ }
		try {
			const cur = normalizeModelSelection(session?.requestHeader?.()?.config);
			if (cur) return cur;
		} catch { /* ignore */ }
		if (fallback) return fallback;
		return null;
	}

	/**
	 * 采集指纹：全局（systemPrompt.assemble({})）与热会话（assemble({agent,session,scope:agent})）。
	 * 取不到的部分标 unknown（hash=null），不猜；模型取 agent.model.current / 默认选择 / 会话记录。
	 */
	async function captureInstallFingerprints({ includeSessions = true, referenceSessionId = null } = {}) {
		const sp = svc("systemPrompt");
		const toolsSvc = svc("tools") ?? ctx.tools ?? null;
		const defaultSelection = normalizeModelSelection(svc("agentDefaultModel")?.currentSelection?.());
		const eligible = installEligibleSessions();
		const ref = (referenceSessionId ? eligible.find((e) => e.sid === referenceSessionId) : null) ?? eligible[0] ?? null;
		const readAssembly = async (ctxArg, agent = null) => {
			let asm = null;
			if (sp && typeof sp.assemble === "function") {
				try { asm = await sp.assemble(ctxArg); } catch (err) { debug(`install fingerprint: assemble fail: ${String(err?.message ?? err)}`); }
			}
			let prompt = null;
			if (asm) {
				try { prompt = renderSystemPrompt(asm); } catch (err) { debug(`install fingerprint: renderPrompt fail: ${String(err?.message ?? err)}`); }
			}
			let tools = Array.isArray(asm?.tools) ? asm.tools : null;
			if (tools === null) {
				try { const all = typeof toolsSvc?.getAll === "function" ? toolsSvc.getAll(agent ?? undefined) : null; if (Array.isArray(all)) tools = all; } catch (err) { debug(`install fingerprint: tools.getAll fail: ${String(err?.message ?? err)}`); }
			}
			return { prompt, tools };
		};
		// 指纹必须是模型可见的 agent 作用域（global assemble 只有全局工具，不含 agent/session 作用域工具）。
		let global;
		{
			const refModel = ref ? modelSelectionOf(ref.agent, ref.agent.session, defaultSelection) : defaultSelection;
			const { prompt, tools } = ref
				? await readAssembly({ agent: ref.agent, session: ref.agent.session, scope: ref.agent }, ref.agent)
				: await readAssembly({}, null);
			global = fingerprintParts({ model: refModel, systemPrompt: prompt, tools });
		}
		const sessions = [];
		if (includeSessions) {
			for (const { agent: a, sid } of eligible) {
				const session = a.session;
				const model = modelSelectionOf(a, session, defaultSelection);
				const { prompt, tools } = await readAssembly({ agent: a, session, scope: a }, a);
				const fp = fingerprintParts({ model, systemPrompt: prompt, tools });
				sessions.push({ sessionId: sid, status: a.status ?? null, fingerprint: fp });
			}
		}
		return { at: Date.now(), global, sessions, reference: ref ? { sessionId: ref.sid } : null, scope: ref ? "agent" : "global" };
	}

	async function captureProfileSnapshot(pm) {
		const list = await pm.listBundles();
		const rows = (Array.isArray(list) ? list : [])
			.map((b) => ({ name: String(b?.name ?? ""), installed: b?.installed === true, enabled: b?.enabled === true, version: b?.version ?? null, source: typeof b?.source === "string" ? b.source : null }))
			.filter((x) => x.name)
			.sort((x, y) => x.name.localeCompare(y.name));
		return { hash: sha256Hex(canonicalJson(rows)), count: rows.length, rows };
	}

	function sanitizeChangeResult(res) {
		if (!res || typeof res !== "object") return null;
		const out = {
			changed: res.changed === true,
			application: res.application ?? null,
			stage: res.stage ?? null,
			target: res.target ?? null,
			enabled: typeof res.enabled === "boolean" ? res.enabled : null,
			version: res.version ?? null,
			bundle: res.bundle ?? null,
			restartReason: res.restartReason ?? null,
			error: res.error ? toErrorInfo(res.error) : null
		};
		if (Array.isArray(res.pendingBuilds) && res.pendingBuilds.length) out.pendingBuilds = res.pendingBuilds.slice(0, 20);
		return out;
	}
	function sanitizeUpdateResult(upd) {
		if (!upd || typeof upd !== "object") return null;
		return { from: upd.from ?? null, to: upd.to ?? null, step: upd.step ?? null, result: sanitizeChangeResult(upd.result), restore: upd.restore ? sanitizeChangeResult(upd.restore) : null };
	}
	function summarizePmCall(call) {
		return {
			result: sanitizeChangeResult(call?.value),
			error: call?.error ? toErrorInfo(call.error) : null,
			timedOut: call?.timedOut === true,
			pending: call?.pending === true,
			durationMs: Number.isFinite(call?.durationMs) ? call.durationMs : null
		};
	}
	function pmErrorFromResult(label, res) {
		if (Array.isArray(res?.pendingBuilds) && res.pendingBuilds.length) {
			return { code: "needs-approval", message: `${label}: 需要批准构建脚本（pendingBuilds=${res.pendingBuilds.join(", ")}）；未自动批准，按失败回滚` };
		}
		if (res?.application === "restart-required") {
			return { code: "restart-required", message: `${label}: 需要重启才生效（restartReason=${res.restartReason ?? "unknown"}）；P1 视为失败并回滚` };
		}
		const e = res?.error ? toErrorInfo(res.error) : null;
		if (res?.application === "cancelled") return { code: "cancelled", message: `${label}: 被取消` };
		return { code: "install-failed", message: `${label}: ${res?.application ?? "failed"}${e ? ` — ${e.code}: ${e.message}` : ""}` };
	}
	function pmErrorFromUpdate(op, upd) {
		const res = upd?.result ?? null;
		if (Array.isArray(res?.pendingBuilds) && res.pendingBuilds.length) {
			return { code: "needs-approval", message: `updateBundle: 需要批准构建脚本（pendingBuilds=${res.pendingBuilds.join(", ")}）；未自动批准，按失败回滚` };
		}
		if (res?.application === "restart-required") {
			return { code: "restart-required", message: `updateBundle: 需要重启才生效（restartReason=${res.restartReason ?? "unknown"}）；P1 视为失败并回滚` };
		}
		const e = res?.error ? toErrorInfo(res.error) : null;
		const step = upd?.step ?? "?";
		const app = res?.application ?? "?";
		const restoreText = upd?.restore ? `；restore=${upd.restore.application ?? "?"}` : "";
		return {
			code: step === "check" ? "update-refused" : "install-failed",
			message: `updateBundle(${op.target ?? "?"}) 失败（step=${step}, application=${app}）${e ? ` — ${e.code}: ${e.message}` : ""}${restoreText}`
		};
	}

	/**
	 * 有界调用 pluginManager 操作：超时先 cancelInstall(requestId)（若可取消），再等原操作收口；
	 * 收口后返回 {timedOut:true, value/error}，由调用方走回滚；15s 仍未收口标 pending（不并发回滚）。
	 */
	async function runPmCall(op, label, fn, { deadline, requestId = null } = {}) {
		const startedAt = Date.now();
		const effectiveDeadline = Number.isFinite(deadline) ? deadline : Date.now() + 60000;
		let timer = null;
		const promise = Promise.resolve().then(fn);
		const first = await Promise.race([
			promise.then((value) => ({ value }), (error) => ({ error })),
			new Promise((resolve) => { timer = setTimeout(() => resolve({ timedOut: true }), Math.max(0, effectiveDeadline - Date.now())); })
		]);
		if (timer) { clearTimeout(timer); timer = null; }
		if (!first.timedOut) return { timedOut: false, value: first.value, error: first.error, durationMs: Date.now() - startedAt };
		op.timeout = { label, at: Date.now() };
		debug(`install: ${label} 超时 ⇒ 尝试取消/等待收口（requestId=${requestId ?? "-"}）`);
		if (requestId) {
			try { const pm = svc("pluginManager"); await pm?.cancelInstall?.(requestId); } catch (err) { debug(`install: cancelInstall(${requestId}) fail: ${String(err?.message ?? err)}`); }
		}
		let hardTimer = null;
		const settled = await Promise.race([
			promise.then((value) => ({ value }), (error) => ({ error })),
			new Promise((resolve) => { hardTimer = setTimeout(() => resolve({ pending: true }), 15000); })
		]);
		if (hardTimer) clearTimeout(hardTimer);
		if (settled.pending) {
			op.pendingOperation = { label, at: Date.now() };
			return { timedOut: true, pending: true, durationMs: Date.now() - startedAt };
		}
		return { timedOut: true, value: settled.value, error: settled.error, durationMs: Date.now() - startedAt };
	}

	/** 验证目标包处于期望版本/启用/加载态（listBundles + listPlugins；HMR 激活给少量轮询）。 */
	async function verifyInstalledState(target, { expectedVersion = null, expectedEnabled = null, deadline = 0, attempts = 10 } = {}) {
		const pm = svc("pluginManager");
		let last = null;
		for (let i = 0; i < attempts; i++) {
			if (i > 0 && deadline && Date.now() > deadline) break;
			try {
				const [bundles, plugins] = await Promise.all([
					pm.listBundles({ names: [target] }),
					pm.listPlugins()
				]);
				const info = (Array.isArray(bundles) ? bundles : []).find((b) => b?.name === target) ?? null;
				const rows = Array.isArray(info?.rows) ? info.rows : [];
				const rowEntryIds = rows.map((r) => r?.entryId).filter(Boolean);
				const entries = Array.isArray(plugins) ? plugins : [];
				const matching = rowEntryIds.length ? entries.filter((p) => rowEntryIds.includes(p.entryId)) : [];
				// 启用中的 bundle 可能有按平台/条件禁用的行；至少一行带 entryId 且所有带 entryId 的行 active 即视为加载。
				const rowsLoaded = rows.length === 0 ? null : rowEntryIds.length > 0;
				const pluginsActive = rows.length === 0 ? null : (matching.length > 0 && matching.every((p) => p.enabled === true && p.fiberPhase === "active" && !p.diagnostic));
				const versionOk = !expectedVersion || info?.version === expectedVersion;
				const enabledOk = expectedEnabled === null || expectedEnabled === undefined || info?.enabled === expectedEnabled;
				const wantLoaded = expectedEnabled !== false;
				const loadedOk = wantLoaded ? (rowsLoaded === null ? !info?.error : (rowsLoaded === true && pluginsActive === true)) : true;
				const ok = Boolean(info && info.installed !== false && !info.error && versionOk && enabledOk && loadedOk);
				last = {
					ok, attempts: i + 1,
					setup: {
						name: target, found: Boolean(info), installed: info?.installed === true, enabled: info?.enabled ?? null,
						version: info?.version ?? null, availability: info?.availability ?? null,
						error: info?.error ? toErrorInfo(info.error) : null,
						rows: rows.map((r) => ({ rowId: r?.rowId ?? null, moduleName: r?.moduleName ?? null, entryId: r?.entryId ?? null })),
						rowsLoaded, pluginsActive,
						matching: matching.map((p) => ({ entryId: p.entryId, enabled: p.enabled, fiberPhase: p.fiberPhase, diagnostic: p.diagnostic ?? null }))
					}
				};
				if (ok) return last;
			} catch (err) {
				last = { ok: false, attempts: i + 1, error: toErrorInfo(err) };
			}
			if (i + 1 < attempts) await waitMs(250);
		}
		return last ?? { ok: false, attempts: 0, error: { code: "verify-failed", message: "验证未取得读数" } };
	}

	/** 验证新包已不在位（新装失败/回滚用）。 */
	async function verifyAbsentState(target) {
		const pm = svc("pluginManager");
		try {
			const bundles = await pm.listBundles({ names: [target] });
			const info = (Array.isArray(bundles) ? bundles : []).find((b) => b?.name === target) ?? null;
			let pluginActive = false;
			try {
				const plugins = await pm.listPlugins();
				pluginActive = (Array.isArray(plugins) ? plugins : []).some((p) => p?.moduleName === target && p?.fiberPhase === "active");
			} catch { /* ignore */ }
			return {
				ok: info?.installed !== true && !pluginActive,
				installed: info?.installed === true,
				pluginActive,
				info: info ? { name: info.name, installed: info.installed === true, enabled: info.enabled === true, version: info.version ?? null } : null
			};
		} catch (err) {
			return { ok: false, error: toErrorInfo(err) };
		}
	}

	/** 回滚：升级回到旧版（优先 rollback/source/from+target@from）；新装确保新包不在位。幂等。 */
	async function rollbackTarget(op, { deadline = null } = {}) {
		const pm = svc("pluginManager");
		const target = op.target ?? op.plan?.targetName ?? null;
		const from = op.from ?? null;
		const enabled = op.enabled !== false;
		const rbDeadline = deadline ?? (Date.now() + 60000);
		const rbRequestId = `gr-install-rb-${op.operationId}`;
		if (!Array.isArray(op.rollbackOps)) op.rollbackOps = [];
		const pushOp = (entry) => { op.rollbackOps.push(entry); };
		if (op.plan?.mode === "fresh") {
			const name = op.plan.targetName ?? op.target ?? op.pluginManager?.result?.bundle ?? null;
			if (!name) {
				try {
					const snap = await captureProfileSnapshot(pm);
					if (op.profileHash && snap.hash === op.profileHash) return { ok: true, action: "none", note: "profile 未变化" };
				} catch { /* ignore */ }
				return { ok: false, error: { code: "rollback-failed", message: "新装失败但无法确认包名，不能验证/移除新包" } };
			}
			try {
				const cur = await pm.listBundles({ names: [name] });
				const info = (Array.isArray(cur) ? cur : []).find((b) => b?.name === name);
				if (info?.installed === true) {
					const rm = await runPmCall(op, "rollback-removeBundle", () => pm.removeBundle(name), { deadline: rbDeadline });
					pushOp({ action: "removeBundle", target: name, ...summarizePmCall(rm) });
					if (rm.timedOut || rm.error || rm.value?.application !== "applied") {
						return { ok: false, error: { code: "rollback-failed", message: `移除新装包 ${name} 失败: ${rm.error?.message ?? rm.value?.application ?? "timeout"}` } };
					}
				}
			} catch (err) { return { ok: false, error: toErrorInfo(err) }; }
			const absent = await verifyAbsentState(name);
			return { ok: absent.ok === true, action: "remove", verify: absent };
		}
		// 升级：先确认旧版是否已在位且加载正常（updateBundle.restore 成功时通常命中）。
		const sameVersionLocal = op.plan?.mode === "local" && (op.to === null || op.to === from);
		if (target && from && !sameVersionLocal) {
			try {
				const cur = await verifyInstalledState(target, { expectedVersion: from, expectedEnabled: enabled, attempts: 2 });
				if (cur?.ok === true) return { ok: true, action: "none", verify: cur };
			} catch { /* ignore */ }
		}
		let oldSpec = null;
		if (op.plan?.mode === "local") oldSpec = op.plan.oldSpec ?? op.request.rollback ?? null;
		else if (op.plan?.mode === "updateBundle") {
			if (op.plan.updateKind === "registry") oldSpec = from ? `${target}@${from}` : null;
			else oldSpec = op.fromSource ?? null;
		}
		if (target) {
			try {
				const cur = await pm.listBundles({ names: [target] });
				const info = (Array.isArray(cur) ? cur : []).find((b) => b?.name === target);
				if (info?.installed === true) {
					const rm = await runPmCall(op, "rollback-removeBundle", () => pm.removeBundle(target), { deadline: rbDeadline });
					pushOp({ action: "removeBundle", target, ...summarizePmCall(rm) });
					if (rm.timedOut || rm.error || rm.value?.application !== "applied") {
						return { ok: false, error: { code: "rollback-failed", message: `移除当前版本 ${target} 失败: ${rm.error?.message ?? rm.value?.application ?? "timeout"}` } };
					}
				}
			} catch (err) { return { ok: false, error: toErrorInfo(err) }; }
		}
		if (!oldSpec) return { ok: false, error: { code: "rollback-failed", message: "缺少旧包规格，无法回滚" } };
		const opts = { enabled, requestId: rbRequestId };
		if (from && target) opts.expected = { name: target, version: from };
		let inst;
		try { inst = await runPmCall(op, "rollback-installBundle", () => pm.installBundle(oldSpec, opts), { deadline: rbDeadline, requestId: rbRequestId }); }
		catch (err) { return { ok: false, error: toErrorInfo(err) }; }
		pushOp({ action: "installBundle", target, role: "rollback", ...summarizePmCall(inst) });
		if (inst.timedOut || inst.error || inst.value?.application !== "applied") {
			return { ok: false, error: { code: "rollback-failed", message: `重装旧版 ${target} 失败: ${inst.error?.message ?? inst.value?.application ?? "timeout"}` } };
		}
		const verify = await verifyInstalledState(target, { expectedVersion: from, expectedEnabled: enabled, deadline: rbDeadline });
		return { ok: verify?.ok === true, action: "reinstall", verify };
	}

	/** 应用安装计划（只做 pluginManager 调用；失败即 throw，由外层 handleApplyFailure 统一回滚）。 */
	async function applyInstallPlan(op, pm, { applyDeadline, totalDeadline }) {
		const req = op.request;
		const plan = op.plan;
		const deadline = Math.min(applyDeadline, totalDeadline);
		const target = op.target ?? plan.targetName ?? null;
		const enabled = op.enabled !== false;
		const requestId = `gr-install-${op.operationId}`;
		op.requestId = requestId;
		const check = () => {
			if (op.cancelRequested) throw installError("cancelled", "安装已按请求取消");
			if (Date.now() >= totalDeadline) throw installError("total-timeout", `安装总超时（${op.timeouts.totalTimeoutMs}ms）`);
		};
		if (plan.mode === "updateBundle") {
			const opts = { requestId };
			if (plan.updateKind === "git") opts.spec = plan.spec;
			else if (plan.updateKind === "registry" && plan.registry) opts.registry = plan.registry;
			const call = await runPmCall(op, "updateBundle", () => pm.updateBundle(target, plan.to, opts), { deadline, requestId });
			op.pluginManager = { method: "updateBundle", name: target, version: plan.to, updateKind: plan.updateKind, timedOut: call.timedOut === true, pending: call.pending === true, result: sanitizeUpdateResult(call.value), error: call.error ? toErrorInfo(call.error) : null };
			if (call.timedOut) throw installError(call.pending ? "install-timeout-pending" : (Date.now() >= totalDeadline ? "total-timeout" : "install-timeout"), `pluginManager.updateBundle 超时（installTimeoutMs=${op.timeouts.installTimeoutMs}）`);
			if (call.error) throw installError("install-failed", `updateBundle 异常: ${toErrorInfo(call.error).message}`);
			const upd = call.value;
			if (!upd || typeof upd !== "object") throw installError("install-failed", "updateBundle 未返回结果");
			if (upd.step !== "install" || upd.result?.application !== "applied") {
				const msg = pmErrorFromUpdate(op, upd);
				throw installError(msg.code, msg.message);
			}
			if (Array.isArray(upd.result?.pendingBuilds) && upd.result.pendingBuilds.length) throw installError("needs-approval", `updateBundle 需要批准构建脚本（pendingBuilds=${upd.result.pendingBuilds.join(", ")}）`);
			op.to = plan.to;
			check();
			return;
		}
		if (plan.mode === "local") {
			const rm = await runPmCall(op, "removeBundle", () => pm.removeBundle(target), { deadline });
			op.pluginManager = { method: "remove+/install", name: target, remove: summarizePmCall(rm) };
			if (rm.timedOut) throw installError(rm.pending ? "install-timeout-pending" : (Date.now() >= totalDeadline ? "total-timeout" : "install-timeout"), `pluginManager.removeBundle 超时（installTimeoutMs=${op.timeouts.installTimeoutMs}）`);
			if (rm.error || rm.value?.application !== "applied") {
				const e = rm.error ? toErrorInfo(rm.error) : (rm.value?.error ? toErrorInfo(rm.value.error) : null);
				throw installError(e?.code === "cancelled" ? "cancelled" : "install-failed", `removeBundle(${target}) 失败: ${e?.message ?? rm.value?.application ?? "unknown"}`);
			}
			check();
			const instOpts = { enabled, requestId };
			if (plan.expected) instOpts.expected = plan.expected;
			const inst = await runPmCall(op, "installBundle", () => pm.installBundle(plan.newSpec, instOpts), { deadline, requestId });
			op.pluginManager.install = summarizePmCall(inst);
			if (inst.timedOut) throw installError(inst.pending ? "install-timeout-pending" : (Date.now() >= totalDeadline ? "total-timeout" : "install-timeout"), `pluginManager.installBundle 超时（installTimeoutMs=${op.timeouts.installTimeoutMs}）`);
			if (inst.error) throw installError("install-failed", `installBundle 异常: ${toErrorInfo(inst.error).message}`);
			const res = inst.value;
			if (!res || res.application !== "applied") {
				const msg = pmErrorFromResult(`installBundle(${req.package})`, res);
				throw installError(msg.code, msg.message);
			}
			if (Array.isArray(res.pendingBuilds) && res.pendingBuilds.length) throw installError("needs-approval", `installBundle 需要批准构建脚本（pendingBuilds=${res.pendingBuilds.join(", ")}）`);
			op.to = op.to ?? res.version ?? null;
			check();
			return;
		}
		if (plan.mode === "fresh") {
			const instOpts = { enabled: true, requestId };
			if (plan.expected) instOpts.expected = plan.expected;
			if (plan.registry) instOpts.registry = plan.registry;
			const inst = await runPmCall(op, "installBundle", () => pm.installBundle(req.package, instOpts), { deadline, requestId });
			op.pluginManager = { method: "installBundle", name: plan.targetName ?? op.target ?? null, request: sanitizeRequestForJournal(req), result: sanitizeChangeResult(inst.value), error: inst.error ? toErrorInfo(inst.error) : null, timedOut: inst.timedOut === true, pending: inst.pending === true };
			if (inst.timedOut) throw installError(inst.pending ? "install-timeout-pending" : (Date.now() >= totalDeadline ? "total-timeout" : "install-timeout"), `pluginManager.installBundle 超时（installTimeoutMs=${op.timeouts.installTimeoutMs}）`);
			if (inst.error) throw installError("install-failed", `installBundle 异常: ${toErrorInfo(inst.error).message}`);
			const res = inst.value;
			if (!res || res.application !== "applied") {
				const msg = pmErrorFromResult(`installBundle(${req.package})`, res);
				throw installError(msg.code, msg.message);
			}
			if (Array.isArray(res.pendingBuilds) && res.pendingBuilds.length) throw installError("needs-approval", `installBundle 需要批准构建脚本（pendingBuilds=${res.pendingBuilds.join(", ")}）`);
			op.target = op.target ?? plan.targetName ?? res.bundle ?? null;
			op.to = op.to ?? res.version ?? null;
			op.enabled = true;
			check();
			return;
		}
		throw installError("internal", `未知安装计划 ${plan.mode}`);
	}

	/** 计算 before/after 全局与热会话指纹差异（affectedWarmSessions）。 */
	function evaluateInstallFingerprints(op) {
		const before = op.beforeFp ?? null;
		const after = op.afterFp ?? null;
		const beforeGlobal = before?.global ?? null;
		const afterGlobal = after?.global ?? null;
		const compare = compareFingerprints(beforeGlobal, afterGlobal);
		const beforeSessions = new Map((before?.sessions ?? []).map((s) => [String(s.sessionId), s.fingerprint]));
		const afterSessions = new Map((after?.sessions ?? []).map((s) => [String(s.sessionId), s.fingerprint]));
		const details = [];
		const affected = [];
		let unchanged = 0; let unknownSessions = 0; let ended = 0;
		let toolChangedSessions = 0; let promptChangedSessions = 0; let modelChangedSessions = 0;
		for (const [sid, bfp] of beforeSessions) {
			const afp = afterSessions.get(sid) ?? null;
			if (!afp) {
				ended++;
				details.push({ sessionId: sid, ended: true, changed: null, toolSetChanged: null, promptChanged: null, modelChanged: null, hashBefore: bfp?.hash ?? null, hashAfter: null, beforeToolCount: bfp?.toolCount ?? null, afterToolCount: null, beforeModel: bfp?.model ?? null, afterModel: null });
				continue;
			}
			const c = compareFingerprints(bfp, afp);
			if (c.changed === true) affected.push(sid);
			else if (c.changed === false) unchanged++;
			else unknownSessions++;
			if (c.toolSetChanged === true) toolChangedSessions++;
			if (c.promptChanged === true) promptChangedSessions++;
			if (c.modelChanged === true) modelChangedSessions++;
			details.push({
				sessionId: sid, changed: c.changed, toolSetChanged: c.toolSetChanged, promptChanged: c.promptChanged, modelChanged: c.modelChanged,
				hashBefore: c.hashBefore, hashAfter: c.hashAfter,
				beforeToolCount: bfp?.toolCount ?? null, afterToolCount: afp?.toolCount ?? null,
				beforeModel: bfp?.model ?? null, afterModel: afp?.model ?? null
			});
		}
		const knownDetails = details.filter((d) => !d.ended);
		// 会话级 anyTrue 必须压过全局值：agent 作用域工具/提示变化可能不在全局 assemble 里。
		const merge = (globalValue, anyTrue, allKnownFalse) => (anyTrue ? true : ((globalValue !== null && globalValue !== undefined) ? globalValue : (allKnownFalse ? false : null)));
		const toolSetChanged = merge(compare.toolSetChanged, toolChangedSessions > 0, knownDetails.length > 0 && knownDetails.every((d) => d.toolSetChanged === false));
		const promptChanged = merge(compare.promptChanged, promptChangedSessions > 0, knownDetails.length > 0 && knownDetails.every((d) => d.promptChanged === false));
		const modelChanged = merge(compare.modelChanged, modelChangedSessions > 0, knownDetails.length > 0 && knownDetails.every((d) => d.modelChanged === false));
		let changed;
		if (affected.length > 0) changed = true;
		else if (unknownSessions > 0) changed = null;
		else if (compare.changed !== null && compare.changed !== undefined) changed = compare.changed;
		else if (knownDetails.length > 0) changed = false;
		else changed = null;
		const sessionsSummary = {
			total: beforeSessions.size, checked: beforeSessions.size - ended, affected: affected.length, unchanged, unknown: unknownSessions, ended,
			newSessions: [...afterSessions.keys()].filter((sid) => !beforeSessions.has(sid)).length,
			toolChanged: toolChangedSessions, promptChanged: promptChangedSessions, modelChanged: modelChangedSessions
		};
		return {
			fingerprint: {
				status: (beforeGlobal?.hash && afterGlobal?.hash) ? "ok" : "unknown",
				before: fingerprintSummary(beforeGlobal), after: fingerprintSummary(afterGlobal),
				compare: { changed: compare.changed, toolSetChanged: compare.toolSetChanged, promptChanged: compare.promptChanged, modelChanged: compare.modelChanged, hashBefore: compare.hashBefore, hashAfter: compare.hashAfter },
				changed, toolSetChanged, promptChanged, modelChanged,
				required: op.request.requireSameFingerprint === true,
				scope: op.fingerprintScope ?? before?.scope ?? null,
				sessions: sessionsSummary
			},
			affected, sessionsSummary, details
		};
	}

	function setNotAppliedFingerprint(op) {
		const g = op.beforePreflightFp?.global ?? op.beforeFp?.global ?? null;
		const summary = fingerprintSummary(g);
		const known = Boolean(g?.hash);
		const compare = { changed: known ? false : null, toolSetChanged: known ? false : null, promptChanged: known ? false : null, modelChanged: known ? false : null, hashBefore: g?.hash ?? null, hashAfter: g?.hash ?? null };
		const total = Array.isArray(op.warmBrief) ? op.warmBrief.length : 0;
		const sessions = { total, checked: 0, affected: 0, unchanged: 0, unknown: 0, ended: 0, newSessions: 0, toolChanged: 0, promptChanged: 0, modelChanged: 0 };
		op.fingerprint = {
			status: known ? "not-applied" : "unknown",
			before: summary, after: summary, compare,
			changed: compare.changed, toolSetChanged: compare.toolSetChanged, promptChanged: compare.promptChanged, modelChanged: compare.modelChanged,
			required: op.request.requireSameFingerprint === true, scope: op.fingerprintScope ?? op.beforePreflightFp?.scope ?? null, sessions
		};
		op.affectedWarmSessions = [];
		op.warmSessions = sessions;
		op.fingerprintDetails = [];
	}

	function describeFingerprintChanges(fp) {
		const parts = [];
		if (fp.toolSetChanged === true) parts.push("工具表变化");
		if (fp.promptChanged === true) parts.push("系统提示变化");
		if (fp.modelChanged === true) parts.push("模型变化");
		if (fp.sessions?.affected) parts.push(`受影响热会话 ${fp.sessions.affected} 个`);
		if (fp.sessions?.unknown) parts.push(`未知热会话 ${fp.sessions.unknown} 个`);
		return parts.length ? parts.join("、") : "指纹不同";
	}

	async function resolveInstallPlan(op, pm) {
		const req = op.request;
		const cwd = process.cwd();
		const meta = readPackageMeta(req.package, cwd);
		if (!meta.ok) throw installError(meta.kind === "local-missing" ? "local-missing" : "invalid-spec", meta.error ?? "无法读取 package 元数据");
		if (req.target) {
			const pre = selfCheck({ target: req.target, packageSpec: req.package, meta, targetBundle: null });
			if (pre.self) throw installError("self-install", `拒绝：${pre.reason}；GR 自身升级走重启`);
			let targetBundle = null;
			try {
				const list = await pm.listBundles({ names: [req.target] });
				targetBundle = (Array.isArray(list) ? list : []).find((b) => b?.name === req.target) ?? null;
			} catch (err) { throw installError("plugin-manager-error", `读取已装包 ${req.target} 失败: ${toErrorInfo(err).message}`); }
			if (!targetBundle || targetBundle.installed !== true) throw installError("target-not-installed", `target ${req.target} 未安装或不可管理`);
			if (targetBundle.removable === false) throw installError("not-removable", `target ${req.target} 不可移除/更新（readOnlyReason=${targetBundle.readOnlyReason ?? "unknown"}）`);
			const sc = selfCheck({ target: req.target, packageSpec: req.package, meta, targetBundle });
			if (sc.self) throw installError("self-install", `拒绝：${sc.reason}；GR 自身升级走重启`);
			op.kind = "upgrade"; op.target = req.target;
			op.from = targetBundle.version ?? null;
			op.fromSource = typeof targetBundle.source === "string" ? targetBundle.source : null;
			op.enabled = targetBundle.enabled !== false;
			const updateMode = targetBundle.update;
			if (updateMode === "registry") {
				if (meta.kind !== "registry") throw installError("package-mismatch", `target ${req.target} 是 registry 更新目标，package 必须是 registry spec（当前 ${meta.kind}）`);
				if (meta.name && meta.name !== req.target) throw installError("package-mismatch", `package 解析出的包名 ${meta.name} 与 target ${req.target} 不一致`);
				const to = req.version || meta.version || null;
				if (!to) throw installError("version-required", "registry 升级必须提供 --version（或 package 带版本）");
				op.to = to;
				op.plan = { mode: "updateBundle", updateKind: "registry", to, spec: null, registry: req.registry ?? null };
				return;
			}
			if (updateMode === "git") {
				if (meta.kind !== "git") throw installError("package-mismatch", `target ${req.target} 是 git 更新目标，package 必须是 git spec（当前 ${meta.kind}）`);
				if (!req.version) throw installError("version-required", "git 升级必须提供 --version（宿主 updateBundle 要求目标版本高于已装版本，另用 package 传固定 40 位 commit 的 git spec）");
				op.to = req.version;
				op.plan = { mode: "updateBundle", updateKind: "git", to: req.version, spec: req.package };
				return;
			}
			if (meta.kind !== "local-tarball" && meta.kind !== "local-dir") {
				throw installError("package-not-local", `target ${req.target} 不是 registry/git 可更新来源；本地 tgz 升级请把 package 指向本地 tgz/目录并提供 --rollback（当前 ${meta.kind}）`);
			}
			if (!req.rollback) throw installError("rollback-required", "本地 tgz 升级必须提供 --rollback（旧 tgz/旧 spec）；否则无法回滚");
			if (meta.name && meta.name !== req.target) throw installError("package-mismatch", `待安装包名 ${meta.name} 与 target ${req.target} 不一致`);
			const rbMeta = readPackageMeta(req.rollback, cwd);
			if (!rbMeta.ok) throw installError("bad-rollback", `rollback 不可读: ${rbMeta.error ?? "unknown"}`);
			if (rbMeta.name && rbMeta.name !== req.target) throw installError("bad-rollback", `rollback 包名 ${rbMeta.name} 与 target ${req.target} 不一致`);
			op.to = meta.version ?? null;
			op.plan = {
				mode: "local", newSpec: req.package, oldSpec: req.rollback, targetName: req.target,
				expected: (meta.name && meta.version) ? { name: meta.name, version: meta.version } : undefined,
				rollbackExpected: (rbMeta.name && rbMeta.version) ? { name: rbMeta.name, version: rbMeta.version } : undefined
			};
			return;
		}
		// 新装
		op.kind = "install"; op.enabled = true;
		if (meta.name) {
			// 先判自装，再判已安装：GR 已装时 fresh 自装必须报 self-install，而不是 already-installed。
			const scPre = selfCheck({ target: null, packageSpec: req.package, meta, targetBundle: null });
			if (scPre.self) throw installError("self-install", `拒绝：${scPre.reason}；请先用重启升级 GR 自身`);
			let existingInfo = null;
			try {
				const list = await pm.listBundles({ names: [meta.name] });
				existingInfo = (Array.isArray(list) ? list : []).find((b) => b?.name === meta.name) ?? null;
			} catch { /* ignore */ }
			if (existingInfo && (existingInfo.installed === true || existingInfo.availability === "installation")) {
				throw installError("already-installed", `包 ${meta.name} 已安装（或由宿主安装提供）；升级请用 --target`);
			}
			const sc = selfCheck({ target: null, packageSpec: req.package, meta, targetBundle: existingInfo ?? null });
			if (sc.self) throw installError("self-install", `拒绝：${sc.reason}；请先用重启升级 GR 自身`);
			op.target = meta.name;
			op.to = meta.version ?? req.version ?? null;
			op.plan = { mode: "fresh", targetName: meta.name, expected: (meta.name && (meta.version ?? req.version)) ? { name: meta.name, version: meta.version ?? req.version } : undefined };
			if (meta.kind === "registry" && req.registry) op.plan.registry = req.registry;
			return;
		}
		const sc = selfCheck({ target: null, packageSpec: req.package, meta, targetBundle: null });
		if (sc.self) throw installError("self-install", `拒绝：${sc.reason}；请先用重启升级 GR 自身`);
		op.target = null;
		op.to = req.version ?? null;
		op.plan = { mode: "fresh", targetName: null, expected: undefined };
	}

	function createInstallOp(req, settings) {
		const startedAt = Date.now();
		const operationId = `gi-${startedAt.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
		const pick = (reqVal, settingVal, fallback) => {
			const v = reqVal ?? settingVal ?? fallback;
			return Math.max(1000, Math.min(60 * 60 * 1000, Math.round(Number(v)) || fallback));
		};
		const timeouts = {
			drainTimeoutMs: pick(req.drainTimeoutMs, settings.installDrainTimeoutMs, DEFAULT_INSTALL_TIMEOUTS.drainTimeoutMs),
			installTimeoutMs: pick(req.installTimeoutMs, settings.installTimeoutMs, DEFAULT_INSTALL_TIMEOUTS.installTimeoutMs),
			totalTimeoutMs: pick(req.totalTimeoutMs, settings.installTotalTimeoutMs, DEFAULT_INSTALL_TIMEOUTS.totalTimeoutMs)
		};
		const op = {
			operationId, startedAt, kind: req.target ? "upgrade" : "install", phase: INSTALL_PHASE.PREFLIGHT, phaseAt: { preflight: startedAt },
			request: req, target: req.target ?? null, from: null, to: null, enabled: true, plan: null, fromSource: null,
			timeouts, settings: { installEnabled: settings.installEnabled !== false },
			ok: null, applied: false, rolledBack: false, rollbackFailed: false, error: null,
			enteredApply: false, holdAll: false, cancelRequested: false,
			profileHash: null, profileRows: null,
			beforePreflightFp: null, beforeFp: null, afterFp: null,
			fingerprint: null, fingerprintDetails: null, affectedWarmSessions: [], warmSessions: null, warmBrief: [],
			pluginManager: null, rollback: null, rollbackOps: [], verify: null,
			auxAtQuiesce: null, quiesceGraceExpired: false, pendingOperation: null, heldSummary: null,
			releasedAt: null, finishedAt: null, journal: null
		};
		op.journal = buildInstallJournalBase(op, readInstallJournal());
		return op;
	}

	function buildInstallJournalBase(op, prev) {
		const history = [];
		if (Array.isArray(prev?.history)) for (const h of prev.history) history.push(h);
		if (prev && prev.operationId) {
			const s = installJournalSummary(prev);
			if (s) history.push(s);
		}
		return {
			schema: INSTALL_JOURNAL_SCHEMA, operationId: op.operationId, at: op.startedAt, updatedAt: op.startedAt,
			phase: op.phase, request: sanitizeRequestForJournal(op.request), timeouts: op.timeouts,
			kind: op.kind, target: op.target, from: op.from, to: op.to, ok: null,
			applied: false, rolledBack: false, rollbackFailed: false, error: null, releasedAt: null,
			history: history.slice(-MAX_INSTALL_HISTORY)
		};
	}

	function syncInstallJournal(op) {
		const j = op.journal;
		if (!j) return;
		j.phase = op.phase;
		j.updatedAt = Date.now();
		j.startedAt = op.startedAt;
		j.kind = op.kind;
		j.target = op.target;
		j.from = op.from;
		j.to = op.to;
		j.ok = typeof op.ok === "boolean" ? op.ok : null;
		j.applied = op.applied === true;
		j.rolledBack = op.rolledBack === true;
		j.rollbackFailed = op.rollbackFailed === true;
		j.error = op.error ?? null;
		j.releasedAt = op.releasedAt ?? null;
		j.durationMs = op.finishedAt ? op.finishedAt - op.startedAt : null;
		j.phaseAt = op.phaseAt;
		j.holdAll = op.holdAll === true;
		j.request = sanitizeRequestForJournal(op.request);
		j.timeouts = op.timeouts;
		j.plan = op.plan ? { mode: op.plan.mode ?? null, updateKind: op.plan.updateKind ?? null, targetName: op.plan.targetName ?? null, hasExpected: Boolean(op.plan.expected), hasRollbackExpected: Boolean(op.plan.rollbackExpected) } : null;
		j.profileHash = op.profileHash ?? null;
		j.beforePreflightFingerprint = fingerprintSummary(op.beforePreflightFp?.global ?? op.beforeFp?.global ?? null);
		j.beforeFingerprint = fingerprintSummary(op.beforeFp?.global ?? null);
		j.afterFingerprint = fingerprintSummary(op.afterFp?.global ?? null);
		j.fingerprint = op.fingerprint ?? null;
		j.fingerprintDetails = op.fingerprintDetails ?? null;
		j.fingerprintAttempt = op.fingerprintAttempt ?? null;
		j.affectedWarmSessions = Array.isArray(op.affectedWarmSessions) ? op.affectedWarmSessions.slice() : [];
		j.warmSessions = op.warmSessions ?? null;
		j.warmBrief = Array.isArray(op.warmBrief) ? op.warmBrief : null;
		j.pluginManager = op.pluginManager ?? null;
		j.rollback = op.rollback ?? null;
		j.rollbackOps = Array.isArray(op.rollbackOps) ? op.rollbackOps : [];
		j.verify = op.verify ?? null;
		j.aux = { atQuiesce: op.auxAtQuiesce ?? null, graceExpired: op.quiesceGraceExpired === true };
		j.held = op.heldSummary ?? null;
		j.heldRequests = op.heldSummary ?? null;
		j.pendingOperation = op.pendingOperation ?? null;
		j.timeout = op.timeout ?? null;
	}
	/** 2026-12-22 方案 B：install 卡门控 —— 新 notice-banner（capabilities.pinned）且本会话客户端请求过 types
	 *  （clientSupportsPinned(sid)）才发 install 卡；旧服务端/旧客户端 ⇒ 不发（保持仅文本命令旧行为）。
	 *  restart 卡不走此门控（旧客户端能按 flow 显示 + 服务端兼容别名照旧）。 */
	function pinnedAvailableFor(sid) {
		try {
			const ns = ctx.get?.("noticeState");
			if (!ns || ns.capabilities?.pinned !== true) return false;
			if (typeof ns.clientSupportsPinned !== "function") return false;
			return ns.clientSupportsPinned(String(sid ?? "")) === true;
		} catch { return false; }
	}

	function installCardTargetOf(op) {
		return op?.target ?? op?.plan?.targetName ?? op?.request?.target ?? null;
	}

	/** 安装卡 statusNote：成功摘要 / 失败 error.message / 其它相位简短进度说明（纯展示，不改安装结果）。 */
	function installCardStatusNote(op, phase) {
		const target = installCardTargetOf(op);
		if (phase === INSTALL_PHASE.DONE) {
			const affected = Array.isArray(op?.affectedWarmSessions) ? op.affectedWarmSessions.length : 0;
			const tsc = op?.fingerprint && typeof op.fingerprint.toolSetChanged === "boolean" ? (op.fingerprint.toolSetChanged ? "是" : "否") : "未知";
			return `${op?.kind === "upgrade" ? "已升级" : "已安装"} ${target ?? "安装事务"}：${op?.from ?? "-"} → ${op?.to ?? "-"}；影响热会话 ${affected}；工具表变化 ${tsc}`;
		}
		if (phase === INSTALL_PHASE.FAILED || phase === INSTALL_PHASE.CANCELLED) {
			return String(op?.error?.message ?? (phase === INSTALL_PHASE.CANCELLED ? "安装已取消" : "安装失败"));
		}
		switch (phase) {
		case INSTALL_PHASE.PREFLIGHT: return "施工前检查：解析目标与版本、校验回滚包与热会话指纹";
		case INSTALL_PHASE.DRAINING: return "等待进行中的模型步骤收口（不取消回合、不杀后台作业）";
		case INSTALL_PHASE.QUIESCING: return "已挂起新请求；等待辅助请求（压缩/摘要等）收口";
		case INSTALL_PHASE.QUIESCED: return "会话与辅助请求均已停在请求边界";
		case INSTALL_PHASE.APPLYING: return "正在安装/升级目标包；失败将自动回滚";
		case INSTALL_PHASE.VERIFYING: return "正在验证目标版本、启用与加载状态";
		case INSTALL_PHASE.ROLLING_BACK: return "安装失败，正在回滚旧版本";
		case INSTALL_PHASE.RELEASING: return "正在放行被挂起的请求";
		default: return installPhaseText(phase);
		}
	}

	/** 发一张优雅安装置顶卡（kind=install / family=restart；新客户端按 install 变体/与 restart 同色同图标/InstallPanel 渲染）。
	 *  fire-and-forget（调用方 void）：失败只 debug，不阻塞、不改变安装结果。
	 *  首次 start、后续 replace:true（模块级 installCardStarted）；emit 失败不记 ⇒ 下次仍 replace:false 重试；
	 *  同 op 同相位已成功发过则跳过，终态（done/failed/cancelled）必须发。
	 *  逐 operationId 串行（installCardQueue）：相邻相位同时 flush 时，后一张必须等前一张落定后再判
	 *  `installCardStarted`，避免都按 `replace:false` 发成 start（2026-12-22 首张 preflight 延后到版本解析后的配套修正）。 */
	function emitInstallCard(op, extraPhase = null) {
		const key = String(op?.operationId ?? "");
		if (!key) return Promise.resolve(false);
		// 调用当刻锁定相位（排队期间 op.phase 会继续推进；否则 releasing 可能被读成 done）。
		const phaseAtCall = String(extraPhase ?? op?.phase ?? "");
		const prev = installCardQueue.get(key);
		const task = (async () => {
			if (prev) { try { await prev; } catch { /* 前一张失败不挡后一张 */ } }
			return await emitInstallCardNow(op, phaseAtCall || null);
		})();
		installCardQueue.set(key, task);
		return task.finally(() => {
			if (installCardQueue.get(key) === task) installCardQueue.delete(key);
		});
	}

	async function emitInstallCardNow(op, extraPhase = null) {
		try {
			const phase = String(extraPhase ?? op?.phase ?? "");
			const sid = String(op?.request?.invokedBySessionId ?? "");
			if (!sid || !op?.operationId) return false;
			if (!pinnedAvailableFor(sid)) return false;
			const operationId = String(op.operationId);
			const terminal = INSTALL_FINAL_PHASES.has(phase);
			if (!terminal && installCardLastPhase.get(operationId) === phase) return true;
			// 同步快照：异步 loadBannerKit/emit 期间 op 仍会继续变化，卡面必须锁定本次相位的数据。
			const target = installCardTargetOf(op);
			const from = op.from ?? "-";
			const to = op.to ?? "-";
			const now = Date.now();
			const elapsedSec = Math.max(0, Math.round(((op.finishedAt ?? now) - (op.startedAt ?? now)) / 1000));
			const statusNote = installCardStatusNote(op, phase);
			const stats = [
				{ label: "目标", value: target ?? "安装事务" },
				{ label: "版本", value: `${from} → ${to}` },
				{ label: "阶段", value: installPhaseText(phase) },
				{ label: "耗时", value: `${elapsedSec}s` }
			];
			const lines = [
				`目标：${target ?? "安装事务"}`,
				`版本：${from} → ${to}`,
				`阶段：${installPhaseText(phase)}（已用 ${elapsedSec}s）`
			];
			const cardId = _cardIdOfInstall(operationId);
			const scheduleId = operationId;
			const reason = op.request?.reason ?? "";
			const replace = installCardStarted.has(operationId);
			const bk = await loadBannerKit();
			if (!bk || typeof bk.emit !== "function") { debug(`install card skip: banner-kit unavailable op=${operationId} phase=${phase}`); return false; }
			try { await bk.ensureRegistered?.(); } catch { /* ignore */ }
			const r = await bk.emit({
				kind: "install", family: "restart",
				cardId, scheduleId,
				phase, panelPhase: phase,
				title: installTitleOf(phase),
				subtitle: target ?? "安装事务",
				statusNote, lines, stats,
				reason, at: now,
				priority: 3, foldable: true,
				anchorLevel: bk.ANCHOR_LEVEL.SESSION, form: bk.CARD_FORM.CARD,
				ctxKey: null, anchorSeq: null, turn: null, commandId: null,
				sessionId: sid,
				source: "dsh-graceful-restart"
			}, { replace, source: "dsh-graceful-restart" });
			if (r?.ok === true) {
				installCardStarted.add(operationId);
				installCardLastPhase.set(operationId, phase);
				while (installCardStarted.size > INSTALL_CARD_STATE_MAX) installCardStarted.delete(installCardStarted.values().next().value);
				while (installCardLastPhase.size > INSTALL_CARD_STATE_MAX) installCardLastPhase.delete(installCardLastPhase.keys().next().value);
				debug(`install card ${phase} op=${operationId} sid=${sid.slice(0, 12)} replace=${replace} ok=true`);
				return true;
			}
			debug(`install card fail op=${operationId} phase=${phase} reason=${r?.reason ?? "unknown"}`);
			return false;
		} catch (err) {
			debug(`install card error op=${op?.operationId ?? "?"}: ${String(err?.message ?? err)}`);
			return false;
		}
	}

	function flushInstallJournal(op) {
		syncInstallJournal(op);
		writeInstallJournal(op.journal);
		// 2026-12-22 方案 B：每个相位写入后发/更新 pinned 卡（fire-and-forget；去重与终态必须发在 emitInstallCard 内）。
		void emitInstallCard(op);
	}

	function buildInstallResult(op) {
		const fp = op.fingerprint ?? null;
		return {
			ok: op.ok === true,
			operationId: op.operationId,
			kind: op.kind,
			target: op.target ?? null,
			from: op.from ?? null,
			to: op.to ?? null,
			applied: op.applied === true,
			rolledBack: op.rolledBack === true,
			rollbackFailed: op.rollbackFailed === true,
			toolSetChanged: fp && typeof fp.toolSetChanged === "boolean" ? fp.toolSetChanged : null,
			fingerprint: fp,
			fingerprintAttempt: op.fingerprintAttempt ?? null,
			affectedWarmSessions: Array.isArray(op.affectedWarmSessions) ? op.affectedWarmSessions.slice() : [],
			warmSessions: op.warmSessions ?? null,
			error: op.error ?? null,
			releasedAt: op.releasedAt ?? null,
			durationMs: op.finishedAt ? op.finishedAt - op.startedAt : null,
			phase: op.phase,
			heldRequests: op.heldSummary ?? null,
			journalPath: INSTALL_JOURNAL_FILE
		};
	}

	/** 统一释放与收口：放行前记录还被挂住的请求，释放 gate，写最终 journal，清 installOp。失败也必走此路。 */
	async function finalizeInstallRelease(op, finalPhase) {
		try {
			const held = gate && gate.operation === "install" ? [...gate.held.values()] : [];
			const afterTools = op.fingerprint?.after?.toolsHash ?? null;
			op.heldSummary = {
				total: held.length,
				loop: held.filter((h) => h.kind === "loop").length,
				aux: held.filter((h) => h.kind === "aux").length,
				staleToolTable: (afterTools && held.some((h) => h.kind === "loop")) ? held.filter((h) => h.kind === "loop" && h.toolsHash && h.toolsHash !== afterTools).length : null,
				sessions: [...new Set(held.map((h) => h.sid).filter(Boolean))]
			};
		} catch { op.heldSummary = null; }
		op.phase = INSTALL_PHASE.RELEASING;
		op.phaseAt.releasing = Date.now();
		op.holdAll = false;
		op.releasedAt = Date.now();
		flushInstallJournal(op);
		try { if (gate && gate.operation === "install") releaseGate(false); } catch { /* ignore */ }
		if (gate && gate.operation === "install") gate = null;
		op.finishedAt = Date.now();
		op.phase = finalPhase;
		op.phaseAt[finalPhase] = Date.now();
		if (finalPhase === INSTALL_PHASE.DONE) { op.ok = true; op.error = null; }
		else {
			op.ok = false;
			if (!op.error) op.error = { code: finalPhase === INSTALL_PHASE.CANCELLED ? "cancelled" : "install-failed", message: finalPhase === INSTALL_PHASE.CANCELLED ? "安装已取消" : "安装失败", phase: finalPhase };
		}
		const result = buildInstallResult(op);
		syncInstallJournal(op);
		op.journal.finishedAt = op.finishedAt;
		op.journal.result = result;
		writeInstallJournal(op.journal);
		if (installOp === op) installOp = null;
		lastInstallResult = result;
		// 2026-12-22 方案 B：终态卡（done/failed/cancelled）必须发一次；失败只 debug，不阻塞/不改变安装结果。
		void emitInstallCard(op, finalPhase);
		op.pendingOperation = null;
		debug(`install: finished op=${op.operationId} ok=${result.ok} applied=${result.applied} rolledBack=${result.rolledBack} rollbackFailed=${result.rollbackFailed} phase=${op.phase} held=${op.heldSummary?.total ?? 0}`);
		return result;
	}

	async function handlePreApplyFailure(op, err) {
		const info = normalizeInstallError(err);
		op.error = { ...info, phase: op.phase };
		op.ok = false; op.applied = false; op.rolledBack = false; op.rollbackFailed = false;
		setNotAppliedFingerprint(op);
		flushInstallJournal(op);
		return await finalizeInstallRelease(op, info.code === "cancelled" ? INSTALL_PHASE.CANCELLED : INSTALL_PHASE.FAILED);
	}

	async function handleApplyFailure(op, err) {
		const info = normalizeInstallError(err);
		op.error = { ...info, phase: op.phase };
		op.ok = false; op.applied = false;
		if (op.pendingOperation) {
			op.rollbackFailed = true; op.rolledBack = false;
			op.rollback = { ok: false, skipped: true, error: { code: "rollback-failed", message: "pluginManager 后台操作未在宽限内收口，未再并发发起回滚；已 fail-loud 并释放" } };
			op.error = { ...op.error, code: "rollback-failed", message: `${info.message}；且 pluginManager 后台操作仍未收口，无法确认回滚`, previousCode: info.code };
		} else {
			op.phase = INSTALL_PHASE.ROLLING_BACK;
			op.phaseAt.rollingBack = Date.now();
			flushInstallJournal(op);
			let rb;
			try { rb = await rollbackTarget(op, { deadline: Math.max(Date.now() + 5000, op.startedAt + op.timeouts.totalTimeoutMs + 30000) }); }
			catch (e) { rb = { ok: false, error: toErrorInfo(e) }; }
			op.rollback = rb;
			op.rolledBack = rb?.ok === true;
			op.rollbackFailed = rb?.ok !== true;
			if (!op.rolledBack) {
				const rbMsg = rb?.error?.message ?? rb?.verify?.error?.message ?? "未确认旧状态";
				op.error = { ...op.error, code: "rollback-failed", message: `${info.message}；回滚失败：${rbMsg}；已释放，请人工核对`, previousCode: info.code };
			}
		}
		try { op.afterFp = await captureInstallFingerprints({ includeSessions: true, referenceSessionId: op.referenceSessionId ?? null }); } catch (e) { debug(`install: after fingerprint capture fail: ${String(e?.message ?? e)}`); }
		const ev = evaluateInstallFingerprints(op);
		op.fingerprint = ev.fingerprint;
		op.fingerprintDetails = ev.details;
		op.affectedWarmSessions = ev.affected;
		op.warmSessions = ev.sessionsSummary;
		flushInstallJournal(op);
		return await finalizeInstallRelease(op, (info.code === "cancelled" && op.rolledBack) ? INSTALL_PHASE.CANCELLED : INSTALL_PHASE.FAILED);
	}

	async function runInstallBody(op, pm) {
		const req = op.request;
		const totalDeadline = op.startedAt + op.timeouts.totalTimeoutMs;
		const checkAbort = (where) => {
			if (op.cancelRequested) throw installError("cancelled", `安装已按请求取消（${where}）`);
			if (Date.now() >= totalDeadline) throw installError("total-timeout", `安装总超时（${op.timeouts.totalTimeoutMs}ms，${where}）`);
		};
		// 1) preflight
		await resolveInstallPlan(op, pm);
		op.profile = await captureProfileSnapshot(pm);
		op.profileHash = op.profile.hash;
		op.profileRows = op.profile.rows;
		op.beforePreflightFp = await captureInstallFingerprints({ includeSessions: false, referenceSessionId: op.request.invokedBySessionId ?? null });
		op.warmBrief = installEligibleSessions().map(({ sid, active }) => ({ sessionId: sid, status: agentOf(sid)?.status ?? (active ? "active" : "idle") }));
		op.phaseAt.preflight = Date.now();
		flushInstallJournal(op);
		checkAbort("preflight");
		// 2) drain：只挂 loop 请求（运行中祖先豁免），不 cancel、不杀 jobs。
		op.phase = INSTALL_PHASE.DRAINING;
		op.phaseAt.draining = Date.now();
		op.drainStartedAt = op.phaseAt.draining;
		op.holdAll = false;
		flushInstallJournal(op);
		const drainDeadline = Math.min(op.drainStartedAt + op.timeouts.drainTimeoutMs, totalDeadline);
		let stable = 0;
		let lastBusy = [];
		for (;;) {
			checkAbort("drain");
			const busyNow = liveAgents().filter((a) => {
				const sid = String(a?.id ?? "");
				if (!sid) return false;
				if (heldSessions(gate).has(sid)) return false;
				if (a.status !== "idle") return true;
				const t = a?.inbox?.nextTurn;
				return Array.isArray(t) && t.length > 0;
			});
			lastBusy = busyNow;
			if (Date.now() >= drainDeadline) {
				const sids = busyNow.map((a) => String(a?.id ?? "").slice(-12));
				if (Date.now() >= totalDeadline) throw installError("total-timeout", `安装总超时（${op.timeouts.totalTimeoutMs}ms，drain 阶段）`);
				throw installError("drain-timeout", `等待会话收口超时（drainTimeoutMs=${op.timeouts.drainTimeoutMs}）：仍有 ${busyNow.length} 个会话未空闲/未挂起${sids.length ? `（${sids.join(",")}）` : ""}；已释放全部挂起请求，未改动插件`);
			}
			if (busyNow.length === 0) {
				stable++;
				if (stable >= 3) break;
			} else stable = 0;
			await waitMs(200);
		}
		op.drainConvergedAt = Date.now();
		op.drainStable = stable;
		debug(`install: drain converged after ${op.drainConvergedAt - op.drainStartedAt}ms held=${heldRequestCount(gate)}`);
		// 3) quiesce：holdAll（含 aux 与新会话）；等 in-flight aux 归零或 3s 宽限。
		op.phase = INSTALL_PHASE.QUIESCING;
		op.phaseAt.quiescing = Date.now();
		op.quiesceStartedAt = op.phaseAt.quiescing;
		op.holdAll = true;
		flushInstallJournal(op);
		const graceDeadline = Math.min(op.quiesceStartedAt + QUIESCE_AUX_GRACE_MS, totalDeadline);
		while (activeAux > 0 && Date.now() < graceDeadline) {
			checkAbort("quiesce");
			await waitMs(100);
		}
		op.auxAtQuiesce = activeAux;
		op.quiesceGraceExpired = activeAux > 0;
		if (op.quiesceGraceExpired) debug(`install: quiesce 宽限 ${QUIESCE_AUX_GRACE_MS}ms 后仍有 ${activeAux} 个 aux 在飞；继续安装并如实记录`);
		checkAbort("quiesce");
		op.phase = INSTALL_PHASE.QUIESCED;
		op.phaseAt.quiesced = Date.now();
		op.quiescedAt = op.phaseAt.quiesced;
		flushInstallJournal(op);
		// 4) applying 前复查 profile 未变；再采权威 before 指纹（此时无在飞 provider 请求）。
		let profileNow;
		try { profileNow = await captureProfileSnapshot(pm); } catch (err) { throw installError("plugin-manager-error", `复查 profile 失败: ${toErrorInfo(err).message}`); }
		if (op.profileHash && profileNow.hash !== op.profileHash) throw installError("concurrent-change", "preflight 后 profile 状态已变化（可能并发安装了其它包）；已中止，未改动插件");
		op.beforeFp = await captureInstallFingerprints({ includeSessions: true, referenceSessionId: op.request.invokedBySessionId ?? null });
		op.referenceSessionId = op.beforeFp.reference?.sessionId ?? null;
		op.fingerprintScope = op.beforeFp.scope ?? null;
		op.warmSessions = { total: op.beforeFp.sessions.length, checked: op.beforeFp.sessions.length, affected: 0, unchanged: 0, unknown: 0, newSessions: 0, toolChanged: 0, promptChanged: 0, modelChanged: 0 };
		op.enteredApply = true;
		op.phase = INSTALL_PHASE.APPLYING;
		op.phaseAt.applying = Date.now();
		op.applyStartedAt = op.phaseAt.applying;
		flushInstallJournal(op);
		const applyDeadline = Math.min(op.applyStartedAt + op.timeouts.installTimeoutMs, totalDeadline);
		checkAbort("apply");
		// 5) 安装
		await applyInstallPlan(op, pm, { applyDeadline, totalDeadline });
		checkAbort("post-apply");
		// 6) 验证
		op.phase = INSTALL_PHASE.VERIFYING;
		op.phaseAt.verifying = Date.now();
		flushInstallJournal(op);
		const targetName = op.target ?? op.plan?.targetName ?? op.pluginManager?.result?.bundle ?? null;
		if (!targetName) throw installError("verify-failed", "安装完成但无法确定 target 包名，不能验证");
		op.target = targetName;
		const verify = await verifyInstalledState(targetName, { expectedVersion: op.to ?? null, expectedEnabled: op.enabled !== false, deadline: Math.min(applyDeadline, totalDeadline), attempts: 10 });
		op.verify = verify;
		if (!verify?.ok) {
			const detail = verify?.error?.message ?? verify?.setup?.error?.message ?? `目标 ${targetName} 未处于预期版本/启用/加载状态（version=${verify?.setup?.version ?? "?"}，enabled=${verify?.setup?.enabled ?? "?"}，rowsLoaded=${verify?.setup?.rowsLoaded ?? "?"}，pluginsActive=${verify?.setup?.pluginsActive ?? "?"}）`;
			throw installError("verify-failed", `安装后验证失败：${detail}`);
		}
		checkAbort("post-verify");
		// 7) after 指纹与 requireSameFingerprint
		op.afterFp = await captureInstallFingerprints({ includeSessions: true, referenceSessionId: op.referenceSessionId ?? null });
		const ev = evaluateInstallFingerprints(op);
		op.fingerprint = ev.fingerprint;
		op.fingerprintDetails = ev.details;
		op.affectedWarmSessions = ev.affected;
		op.warmSessions = ev.sessionsSummary;
		flushInstallJournal(op);
		if (req.requireSameFingerprint === true) {
			const unknown = (ev.fingerprint.changed === null) || (ev.sessionsSummary.unknown > 0);
			if (unknown || ev.fingerprint.changed === true || ev.affected.length > 0) {
				const why = unknown
					? `指纹不可完整确认（changed=${String(ev.fingerprint.changed)}，unknownSessions=${ev.sessionsSummary.unknown}）`
					: `指纹已变化（${describeFingerprintChanges(ev.fingerprint)}）`;
				op.fingerprintAttempt = { changed: ev.fingerprint.changed, toolSetChanged: ev.fingerprint.toolSetChanged, promptChanged: ev.fingerprint.promptChanged, modelChanged: ev.fingerprint.modelChanged, affected: ev.affected, sessions: ev.sessionsSummary, before: ev.fingerprint.before, after: ev.fingerprint.after };
				throw installError("fingerprint-changed", `requireSameFingerprint=true 且${why}；已回滚旧版`);
			}
		}
		checkAbort("pre-release");
		op.applied = true;
		op.ok = true;
		op.error = null;
		return await finalizeInstallRelease(op, INSTALL_PHASE.DONE);
	}

	async function runInstall(input) {
		const normalized = normalizeInstallRequest(input);
		if (!normalized.ok) return installRejectedResult(normalized.error, input);
		const req = normalized.request;
		if (isInstallActive()) return installRejectedResult({ code: "busy", message: installBusyText() }, req);
		if (intent || (gate && gate.operation === "restart")) {
			return installRejectedResult({ code: "busy", message: `重启排程/重启执行进行中（相位 ${intent?.phase ?? "restart"}），不能启动安装；请先 /graceful-restart cancel 或等重启结束` }, req);
		}
		let settings;
		try { settings = await readSettings(); } catch { settings = { ...SETTINGS_DEFAULTS }; }
		if (settings.installEnabled === false) return installRejectedResult({ code: "disabled", message: "安装功能已关闭（settings.installEnabled=false）" }, req);
		const pm = svc("pluginManager");
		if (!pm || typeof pm.listBundles !== "function" || typeof pm.listPlugins !== "function" || typeof pm.installBundle !== "function" || typeof pm.updateBundle !== "function" || typeof pm.removeBundle !== "function") {
			return installRejectedResult({ code: "plugin-manager-unavailable", message: "pluginManager 服务不可用（缺 listBundles/listPlugins/installBundle/updateBundle/removeBundle），无法安装" }, req);
		}
		const op = createInstallOp(req, settings);
		installOp = op;
		gate = newGate(false, "install");
		let onAbort = null;
		try {
			onAbort = () => { if (installOp === op) { op.cancelRequested = true; debug(`install: request signal aborted op=${op.operationId}`); } };
			if (req.signal?.aborted) op.cancelRequested = true;
			else req.signal?.addEventListener?.("abort", onAbort, { once: true });
			// 2026-12-22 方案 B：此处只落 journal、不发卡 —— 此刻 op.from/op.to 尚未解析，
			// 首张 preflight 卡若在此发出会显示「- → -」；让首个 preflight 卡在 runInstallBody 的
			// `resolveInstallPlan` 之后（flushInstallJournal(op)）发出，版本/目标才是真值。
			// 若 preflight 在解析前失败，handlePreApplyFailure 的 flush 仍会补发 preflight 卡（不丢卡）。
			syncInstallJournal(op);
			writeInstallJournal(op.journal);
			return await runInstallBody(op, pm);
		} catch (err) {
			if (op.releasedAt || INSTALL_FINAL_PHASES.has(op.phase)) return lastInstallResult ?? buildInstallResult(op);
			if (op.enteredApply) return await handleApplyFailure(op, err);
			return await handlePreApplyFailure(op, err);
		} finally {
			try { req.signal?.removeEventListener?.("abort", onAbort); } catch { /* ignore */ }
		}
	}

	function installStatusSnapshot() {
		if (isInstallActive()) {
			const op = installOp;
			return {
				active: true, operationId: op.operationId, phase: op.phase, phaseText: installPhaseText(op.phase),
				kind: op.kind, target: op.target ?? op.request?.target ?? null, from: op.from ?? null, to: op.to ?? null,
				startedAt: op.startedAt, elapsedMs: Date.now() - op.startedAt,
				holdAll: op.holdAll === true, heldSessions: heldSessions(gate).size, heldRequests: heldRequestCount(gate), activeAux,
				cancelRequested: op.cancelRequested === true, requireSameFingerprint: op.request?.requireSameFingerprint === true
			};
		}
		if (lastInstallResult) return { active: false, phase: lastInstallResult.phase ?? "idle", last: lastInstallResult };
		const j = readInstallJournal();
		if (j) {
			return {
				active: false, phase: j.phase ?? "idle",
				last: {
					operationId: j.operationId ?? null, phase: j.phase ?? null, ok: typeof j.ok === "boolean" ? j.ok : null,
					kind: j.kind ?? null, target: j.target ?? null, from: j.from ?? null, to: j.to ?? null,
					applied: j.applied === true, rolledBack: j.rolledBack === true, rollbackFailed: j.rollbackFailed === true,
					error: j.error ?? null, affectedWarmSessions: Array.isArray(j.affectedWarmSessions) ? j.affectedWarmSessions : [],
					at: j.updatedAt ?? j.at ?? null
				}
			};
		}
		return { active: false, phase: "idle", last: null };
	}

	function formatInstallResult(result) {
		if (!result || !result.operationId) return `优雅安装未启动: ${result?.error?.code ?? "error"}: ${result?.error?.message ?? "unknown"}`;
		const lines = [];
		lines.push(`优雅安装${result.ok ? "成功" : "失败"}（${result.operationId}，${result.kind === "upgrade" ? "升级" : "新装"}${result.target ? `，target=${result.target}` : ""}）：${result.from ?? "-"} → ${result.to ?? "-"}；applied=${result.applied} rolledBack=${result.rolledBack} rollbackFailed=${result.rollbackFailed}；工具表变化=${result.toolSetChanged === null ? "unknown" : result.toolSetChanged}；受影响热会话=${result.affectedWarmSessions?.length ?? 0}`);
		if (result.fingerprint) {
			const f = result.fingerprint;
			lines.push(`指纹: status=${f.status} changed=${f.changed === null ? "unknown" : f.changed} before=${f.before?.hash ? f.before.hash.slice(0, 12) : "unknown"} after=${f.after?.hash ? f.after.hash.slice(0, 12) : "unknown"} 热会话=${f.sessions?.checked ?? 0}/${f.sessions?.total ?? 0} affected=${f.sessions?.affected ?? 0} unknown=${f.sessions?.unknown ?? 0}`);
		}
		if (result.heldRequests) lines.push(`放行前挂起请求: total=${result.heldRequests.total} loop=${result.heldRequests.loop} aux=${result.heldRequests.aux} staleToolTable=${result.heldRequests.staleToolTable ?? "unknown"}`);
		if (result.error) lines.push(`错误: ${result.error.code}: ${result.error.message}`);
		lines.push(`journal: ${result.journalPath ?? INSTALL_JOURNAL_FILE}`);
		return lines.join("\n");
	}
	function formatInstallStatus(status) {
		if (status.active) {
			return `优雅安装进行中（${status.operationId}，${status.phaseText}）：${status.kind}${status.target ? ` target=${status.target}` : ""}，已用 ${Math.round((status.elapsedMs ?? 0) / 1000)}s；holdAll=${status.holdAll} heldRequests=${status.heldRequests}（会话 ${status.heldSessions}）activeAux=${status.activeAux} cancelRequested=${status.cancelRequested}`;
		}
		if (status.last) {
			const l = status.last;
			return `没有进行中的优雅安装；最近一次 ${l.operationId ?? "?"}：${l.ok === true ? "成功" : "失败"}（${l.phase ?? "?"}），target=${l.target ?? "-"}，${l.from ?? "-"} → ${l.to ?? "-"}，applied=${l.applied} rolledBack=${l.rolledBack} rollbackFailed=${l.rollbackFailed}${l.error ? `，错误 ${l.error.code}: ${l.error.message}` : ""}；journal: ${INSTALL_JOURNAL_FILE}`;
		}
		return `没有进行中的优雅安装，也没有历史 journal（${INSTALL_JOURNAL_FILE}）`;
	}

	// ---------- 命令: /graceful-install（P1 只加命令/服务，不注册模型工具、不加系统提示） ----------
	ctx.commands.register({
		name: "graceful-install",
		description: "优雅安装（P1）：一次性 install 事务——先停稳旧/新会话的模型请求，再卸载/安装并验证，失败自动回滚，最后放行；不新增模型工具、不改变 graceful_restart。用户命令即视为本回合授权；服务调用须在 reason 写清授权来源。" + INSTALL_USAGE,
		input: { hint: "<package> [--target <已装名>] [--version <版本>] [--rollback <旧tgz/旧spec>] [--registry <url>] [--reason <原因>] [--require-same-fingerprint] | status | cancel" },
		handler: async (invocation) => {
			const agent = invocation?.agent;
			if (!agent) return { kind: "error", text: "未找到当前会话 agent，无法执行优雅安装" };
			const parsed = parseInstallCommand(invocation?.rawInput ?? "");
			if (!parsed.ok) return { kind: "error", text: parsed.error?.message ?? "参数错误" };
			if (parsed.action === "help") return { kind: "success", text: INSTALL_USAGE };
			if (parsed.action === "status") return { kind: "success", text: formatInstallStatus(installStatusSnapshot()) };
			if (parsed.action === "cancel") {
				if (!isInstallActive()) return { kind: "error", text: "没有进行中的优雅安装" };
				installOp.cancelRequested = true;
				debug(`install: cancel requested by command op=${installOp.operationId} phase=${installOp.phase}`);
				return { kind: "success", text: `已请求取消优雅安装（${installOp.operationId}，当前相位 ${installPhaseText(installOp.phase)}）；将在安全点停止/回滚并放行；进行中的 pluginManager 操作不会被硬杀。` };
			}
			const request = { ...parsed.request, invokedBySessionId: agent.session?.id ?? null, via: "command" };
			const result = await runInstall(request);
			return { kind: result.ok === true ? "success" : "error", text: formatInstallResult(result) };
		}
	});

	// 服务：ctx.provide("gracefulInstall", { install, status })；应用侧调用服务，用户侧用命令。
	try {
		if (typeof ctx.provide === "function") {
			ctx.provide("gracefulInstall", {
				install: (request) => runInstall(request),
				status: () => installStatusSnapshot()
			});
		} else {
			ctx.logger?.warn?.("dsh-graceful-restart: ctx.provide 不可用 ⇒ gracefulInstall 服务未注册");
		}
	} catch (err) {
		ctx.logger?.warn?.(`dsh-graceful-restart: gracefulInstall 服务注册失败: ${String(err?.message ?? err)}`);
	}
	// P1 不自动恢复崩溃中的事务；开机只读 journal 并留痕（P2 再做开机对账）。
	try {
		const j0 = readInstallJournal();
		if (j0 && j0.operationId && !INSTALL_FINAL_PHASES.has(j0.phase)) {
			debug(`install: boot found non-terminal journal op=${j0.operationId} phase=${j0.phase}（P1 不自动恢复）`);
		}
	} catch { /* ignore */ }

	// ---------- 命令族共用: 确认排程 ----------
	// 2026-12-07（任务 #389，用户选甲）：confirm 原来只是 /graceful-restart 的参数，命令面板里没有独立行，
	//   与 graceful-restart-cancel 不对称，缺横幅插件时用户找不到确认入口（v0.2.7 的文本确认只写在提示里）。
	//   这里抽出共用实现，并给 confirm 注册独立命令 graceful-restart-confirm（与 cancel 对称，热加即可，不必重启）。
	const confirmScheduled = async () => {
		if (isInstallActive()) return { kind: "error", text: installBusyText() };
		if (!intent) return { kind: "error", text: "没有进行中的重启排程" };
		const r = await _grHandler("confirm", {});
		if (r?.ok) return { kind: "success", text: `已选择「确认（等待重启）」（原因: ${intent.reason}）：等所有会话与后台任务自然结束后再等 ${(await readSettings()).quietWindowSec}s 静默窗口自动优雅重启；期间有活动自动顺延，可随时 /graceful-restart cancel 取消；也可 /graceful-restart force 改选立即重启。` };
		return { kind: "error", text: `确认失败: ${r?.error?.message ?? "unknown"}` };
	};

	/** 发起/覆盖「立即重启（强制）」：
	 *  · 无排程 ⇒ 直接发起强制重启（出确认卡：确认（执行强制重启）/ 选择等待重启 / 取消；不确认不执行）；
	 *  · 已有排程（确认中/等待中）⇒ **覆盖**为立即重启（计划 e 节：force 在 scheduled/observing 可用）；
	 *  · 执行中（draining/exiting）⇒ 如实报 busy，不静默。 */
	const forceNow = async (invocation, reasonRaw = "") => {
		if (isInstallActive()) return { kind: "error", text: installBusyText() };
		if (!intent) {
			const agent = invocation?.agent;
			if (!agent) return { kind: "error", text: "未找到当前会话 agent, 无法排程重启" };
			const reason = String(reasonRaw ?? "").trim() || "用户手动触发强制重启";
			const settings = await readSettings();
			schedule(reason, agent.session.id, false, { commandId: (typeof invocation?.commandId === "string" && invocation.commandId) ? invocation.commandId : null }, settings, "force");
			return { kind: "success", text: `强制重启已发起（原因: ${reason}）：已发出确认卡 —— [取消] 放弃本次重启；[选择等待重启] 改为等所有会话与后台任务自然结束后再重启；[确认（执行强制重启）] 停在请求边界并打断活跃等待/后台作业，重启后从断点续跑。没装横幅插件时用 /graceful-restart-force 再执行一次（或 /graceful-restart cancel 取消）；${settings.timeoutMin} 分钟未选择自动取消。` };
		}
		const r = await _grHandler("force", {});
		if (r?.ok) return { kind: "success", text: `已选择「立即重启」（原因: ${intent.reason}）：新请求停在请求边界，活跃的阻塞等待与后台 bash 作业将被打断并保留状态；随后退出重启，重启后按清单有序恢复、从断点续跑。` };
		if (r?.error?.code === "busy") return { kind: "error", text: `已在执行（${r.error.message}），不能改选立即重启。` };
		return { kind: "error", text: `立即重启失败: ${r?.error?.message ?? "unknown"}` };
	};

	// ---------- 命令: /graceful-restart [原因|confirm|wait|force|cancel] (用户触发, 需二次确认) ----------
	// 2026-12-05（用户拍板）：只装本插件、没装横幅插件（dsh-notice-banner）时，横幅按钮不存在 ⇒
	//   二次确认没有入口 ⇒ 降级 = 文本选择：confirm/wait 等同点 [等待结束]，force 等同点 [立即重启]，
	//   cancel 等同点 [取消]。文案两条路都写（文本恒可用，装横幅时按钮也在），不靠探测分支。
	// 2026-12-08（计划 l 节）：新增三选项确认面（取消 / 等待结束 / 立即重启），触发命令只出确认卡，不自动执行。
	ctx.commands.register({
		name: "graceful-restart",
		description: "优雅重启排程: 默认正常重启（等所有会话与后台任务自然结束+静默窗口）；用户主动发起先出确认卡（取消 / 确认（等待重启）/ 立即重启），装了横幅插件时点卡上按钮，没装时用 /graceful-restart confirm|force|cancel；立即重启=强制，停在请求边界并打断活跃等待/后台作业，重启后按清单从断点续跑。已有排程时再次发起会重新显示同一张卡（同样的进度）；后跟文字为重启原因" + MANUAL_RESTART_NOTE,
		input: { hint: "[重启原因(可选)] 或 confirm / wait / force / cancel" },
		handler: async (invocation) => {
			const agent = invocation?.agent;
			if (!agent) return { kind: "error", text: "未找到当前会话 agent, 无法排程重启" };
			if (isInstallActive()) return { kind: "error", text: installBusyText() };
			const raw = String(invocation?.rawInput ?? "").trim();
			const sub = raw.toLowerCase();
			const howCancel = "/graceful-restart cancel";
			if (sub === "confirm" || sub === "wait" || sub === "确认" || sub === "等待结束") return await confirmScheduled();
			if (sub === "force" || sub === "立即重启") return await forceNow(invocation, "");
			if (sub === "cancel" || sub === "取消") {
				if (!intent) return { kind: "error", text: "没有进行中的重启排程" };
				const r = await _grHandler("cancel", {});
				if (r?.ok) return { kind: "success", text: "重启排程已取消。" };
				return { kind: "error", text: `取消失败: ${r?.error?.message ?? "unknown"}` };
			}
			// 2026-12-08 21:5x 用户追加：已有排程时**新发起**不报错 ⇒ 重新显示同一张卡（同样的进度、新的卡片）。
			if (intent) {
				if (intent.phase === PHASE.AWAITING_RESTART) return { kind: "success", text: `已停稳并进入等待退出重开（原因: ${intent.reason}）；请完全退出 DeepSeek Harness 后重新打开，取消准备可用 /graceful-restart cancel。` };
				reshowExistingCard("user re-initiate");
				return { kind: "success", text: `已有重启排程进行中（原因: ${intent.reason}，${phaseText(intent.phase)}）：已重新显示同一张卡（同样的进度）。可在卡上选择「确认（等待重启）」「立即重启」或「取消」；没装横幅插件时用 /graceful-restart confirm（等待重启）/ force（立即重启）/ cancel（取消）。` };
			}
			const reason = raw || "用户手动触发";
			// ★`#A193` 件②：命令面把**宿主发放的同源 `commandId`** 交给排程（与 `dsh-balance:507` 逐字同形）⇒ 该卡落**自己那条命令行**下。
			const settings = await readSettings();
			const r = schedule(reason, agent.session.id, false, { commandId: (typeof invocation?.commandId === "string" && invocation.commandId) ? invocation.commandId : null }, settings, null);
			if (r === PHASE.CONFIRM) return { kind: "success", text: `重启已排程（原因: ${reason}）：已发出确认卡 —— [取消] 放弃本次重启；[确认（等待重启）] 等所有会话与后台任务自然结束后再重启；[立即重启] 停在请求边界并打断活跃等待/后台作业，重启后从断点续跑。没装横幅插件时用 /graceful-restart confirm（等待重启）/ force（立即重启）/ cancel（取消）；${settings.timeoutMin} 分钟未选择自动取消。` };
			return { kind: "success", text: `重启已排程（原因: ${reason}），相位 ${phaseText(r)}。` };
		}
	});

	ctx.commands.register({
		name: "graceful-restart-confirm",
		description: "选择「确认（等待重启）」：等所有会话与后台任务自然结束再优雅重启（等同 /graceful-restart confirm）",
		handler: async () => confirmScheduled()
	});

	ctx.commands.register({
		name: "graceful-restart-force",
		description: "立即重启（强制）：无排程时直接发起强制重启（出确认卡）；已有排程时覆盖为立即重启 —— 请求边界闸门 + 打断活跃等待/后台作业 + 重启后从断点续跑",
		handler: async (invocation) => forceNow(invocation, "")
	});

	ctx.commands.register({
		name: "graceful-restart-cancel",
		description: "取消优雅重启排程",
		handler: async () => {
			if (isInstallActive()) return { kind: "error", text: installBusyText() };
			if (!intent) return { kind: "error", text: "没有进行中的重启排程" };
			// 件C：取消＝放行被拦请求 ＋ 恢复被打断的回合（提问重问、非提问注入续跑），不许不管。
			cancelRestart("command");
			return { kind: "success", text: "重启排程已取消；被停稳打断的回合已恢复（用户提问会按原提问原样重问）。" };
		}
	});

	// ---------- 模型工具: graceful_restart (agent 触发, 描述要求先 ask_user_question) ----------
	ctx.tools.register(defineTool({
		name: "graceful_restart",
		// 2026-12-08（计划 e 节 + 21:5x 用户追加）：agent 发起默认＝正常重启（等待重启；卡面＝取消 / 立即重启，
		//   用户可手动覆盖成强制重启）；显式 mode=immediate ⇒ 直接发起强制重启（确认卡：确认（执行强制重启）/
		//   选择等待重启 / 取消，不确认不执行）。已有排程时：mode=wait 重发同一张卡（同样的进度）；mode=immediate
		//   覆盖为立即重启（执行中则如实报不可覆盖）。
		description: "优雅重启容器: 部署/改动需要重启生效时使用。调用前必须先 ask_user_question 询问用户是否确认重启, 用户确认后才调用本工具 (调用即视为用户已确认)。默认正常重启(mode=wait): 等所有会话与后台任务自然空闲后静默窗口再退出, 不打断任何回合; 卡面给「取消 / 立即重启」, 用户可手动覆盖成强制重启。mode=immediate 则直接发起强制重启: 先出确认卡(取消 / 选择等待重启 / 确认（执行强制重启）), 用户确认后新请求停在请求边界、活跃的阻塞等待与后台 bash 作业被打断并保留状态, 其余会话正常 hold, 重启后按清单有序恢复并从断点续跑(父会话静默等待, 子会话继续跑完自然回报)。已有排程时新发起不会报错: 重发同一张卡(同样的进度)或按 mode 覆盖。阻塞在 ask_user_question 的会话会被先打断并记入恢复清单, 重启后按原提问与原选项重新提问(回答后继续原任务, 相当于没打断); 取消重启则恢复被打断的回合(提问重问、其余注入续跑)。重启后 GUI 断开约10-30s自动恢复, 已排队任务由任务队列自动重新派发" + MANUAL_RESTART_NOTE,
		parameters: {
			reason: { type: "string", required: true, description: "重启原因, 如: 部署新插件 xxx 生效" },
			mode: { type: "string", description: "wait(默认,正常重启) 或 immediate(直接发起强制重启, 会先出确认卡)" }
		},
		output: {
			schema: { type: "object", additionalProperties: false, properties: { text: { type: "string", required: true } } },
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (args, exec) => {
			const session = exec?.agent?.session;
			if (!session) throw new Error("无法获取当前会话");
			if (isInstallActive()) return { text: installBusyText() };
			const reason = String(args?.reason ?? "").trim() || "agent 触发";
			const modeRaw = String(args?.mode ?? "").trim().toLowerCase();
			if (modeRaw && modeRaw !== "immediate" && modeRaw !== "wait") throw new Error("mode 只支持 wait（正常重启，默认）或 immediate（直接发起强制重启）");
			const mode = modeRaw === "immediate" ? "immediate" : "wait";
			const settings = await readSettings();
			if (settings.allowAgentTrigger !== true) throw new Error("配置已关闭模型工具发起重启（allowAgentTrigger=false）；用户可用 /graceful-restart 命令排程");
			// 2026-12-08 21:5x 用户追加：已有排程时**新发起不报错** —— 重发同一张卡（同样的进度）或按 mode 覆盖。
			if (intent) {
				if (intent.phase === PHASE.AWAITING_RESTART) return { text: `已停稳并等待你完全退出并重新打开 DeepSeek Harness（原因: ${intent.reason}）；不会重复排程。取消准备请用 /graceful-restart cancel。` };
				if (mode === "immediate") {
					const r = await _grHandler("force", {});
					if (r?.ok) return { text: `已有重启排程（原因: ${intent.reason}，原相位 ${phaseText(r.value?.from ?? "")}）：已按本次调用覆盖为「立即重启」—— 新请求停在请求边界，活跃的阻塞等待与后台 bash 作业被打断并保留状态；重启后按清单有序恢复、从断点续跑。` };
					if (r?.error?.code === "busy") return { text: `已有重启排程正在执行（${r.error.message}），无法覆盖为立即重启；请等待其完成。` };
					return { text: `已有重启排程（原因: ${intent.reason}，${phaseText(intent.phase)}），本次未能覆盖为立即重启：${r?.error?.message ?? "unknown"}。` };
				}
				reshowExistingCard("agent re-initiate");
				return { text: `已有重启排程进行中（原因: ${intent.reason}，${phaseText(intent.phase)}）：已重新显示同一张卡（同样的进度）。用户可在卡上选择「立即重启」覆盖为强制重启，或「取消」；本工具不会重复排新程。` };
			}
			// ★`#A193` 件②（路 A）：按**本次调用的 `exec.callId`** 精确取该次 `tool/call` 的 `seq`（**不再取"最近一条"**）。
			//   `exec.callId` ＝ 甲级明文（上游 `ToolExecutionInput.callId`）；取不到 ⇒ `null`（**不猜**）⇒ 如实无身份。
			const _callId = String(exec?.callId ?? "");
			const _row = { anchorSeq: (_callId && restartRowByCallId.has(_callId)) ? restartRowByCallId.get(_callId) : null };
			const r = schedule(reason, session.id, true, _row, settings, mode);
			if (mode === "wait") {
				const base = `优雅重启已排程（原因: ${reason}，正常重启）。已视为用户确认，等所有会话与后台任务空闲后静默观察 ${settings.quietWindowSec}s 自然退出，不打断任何回合；卡面可取消或改选立即重启。${MANUAL_RESTART_NOTE}`;
				return { text: r === "ready-observing" ? `${base} 当前环境已空闲，已进入静默观察。` : `${base} 当前有会话/后台任务活跃，将自动等待。` };
			}
			return { text: `强制重启已发起（原因: ${reason}）：已发出确认卡 —— [取消] / [选择等待重启] / [确认（执行强制重启）]；用户确认后才执行（不确认不会执行，${settings.timeoutMin} 分钟未选择自动取消）。` };
		},
		presentCall: (args) => ({ card: "generic", title: "优雅重启容器", kind: "other", rawInput: args })
	}));

	// ---------- /graceful-restart RPC 通道 (浏览器端横幅按钮面板, 零 token) ----------
	// 端点:
	//   status  {}        → 当前意图状态 (无排程时 intent:null)
	//   confirm {}        → 横幅 [确认重启] 按钮 → 进入静默观察
	//   cancel  {}        → 横幅 [取消] 按钮 → 取消排程
	// 返回 { ok: true, value } | { ok: false, error: { code, message } }。
	const _grHandler = async (endpoint, payload) => {
		try {
			// 优雅安装 P1：安装进行中，重启按钮/确认/取消一律拒（status 仍可读，便于诊断）。
			if (isInstallActive() && endpoint !== "status") {
				return { ok: false, error: { code: "busy", message: "优雅安装进行中，暂不能操作重启；等待安装结束或 /graceful-install cancel" } };
			}
			switch (endpoint) {
			case "status": {
				const roster = jobRoster();
				return { ok: true, value: intent ? {
					reason: intent.reason,
					phase: intent.phase,
					panelPhase: intent.phase,
					mode: intent.mode ?? null,
					// 按钮授权（服务端唯一判据）：卡面按钮 ⊆ 本表；也供 VM 判据/诊断读取。
					actions: actionAuth(intent.phase),
					// v0.1.10: client 用它核对横幅是否为"僵尸"(重启前遗留的排程) — scheduleId 不匹配 = 已失效
					scheduleId: intent.scheduleId,
					userOk: intent.userOk,
					askedAt: intent.askedAt,
					cutoffMs: intent.cutoffMs,
					remainSec: Math.max(0, Math.ceil((intent.cutoffMs - Date.now()) / 1000)),
					// 0.6.0 简版回退横幅（只读补充字段；不影响共享卡 payload/兼容别名）：
					//   发起会话 + 本轮停稳波及会话（回退横幅只在相关会话显示）；标题/说明与共享卡同口径。
					sessionId: intent.notifySessionId ?? null,
					sessionIds: intentSessionIds(),
					title: titleOf(intent.phase, intent.mode ?? null),
					desc: phaseDesc(intent.phase),
					// 静默窗口剩余秒（observing 且已进入计时；未全空闲时为 null ⇒ 显示"等待所有会话空闲"）。
					quietRemainSec: (intent.phase === PHASE.OBSERVING && typeof intent.quietSince === "number")
						? Math.max(0, Math.ceil(((Number(intent.quietWindowMs) || 10000) - (Date.now() - intent.quietSince)) / 1000))
						: null,
					quietWindowSec: Number.isFinite(Number(intent.quietWindowMs)) ? Math.round(Number(intent.quietWindowMs) / 1000) : null,
					// 2026-12-08：立即重启的停稳读数（面板/诊断用；不新增卡字段）
					heldCount: gate ? heldSessions(gate).size : 0,
					heldRequests: gate ? heldRequestCount(gate) : 0,
					cancelledCount: gate ? gate.cancelled.size : 0,
					liveJobs: roster.total,
					// 0.4 jobs 视图清单：将被「立即重启」打断的 live 作业（attached/detached 分组；无作业时为空数组）。
					interruptedJobs: roster,
					busyCount: liveBusyAgentCount(),
					gateText: gate ? gateStatusText() : undefined,
					desktop: IS_DESKTOP,
					platform: process.platform,
					awaitingRestart: intent.phase === PHASE.AWAITING_RESTART,
					resumeCount: Number.isInteger(intent.resumeCount) ? intent.resumeCount : null,
					pendingQuestionCount: Number.isInteger(intent.pendingQuestionCount) ? intent.pendingQuestionCount : null,
					awaitingSince: typeof intent.awaitingSince === "number" ? intent.awaitingSince : null
				} : {
					phase: PHASE.NONE,
					actions: actionAuth(PHASE.NONE),
					// 0.6.0 简版回退横幅：取消/超时/错误后短暂显示终态（客户端只展示约 8s；服务端保留 2 分钟）。
					last: (lastIntentSummary && Date.now() - lastIntentSummary.at <= LAST_SUMMARY_TTL_MS) ? lastIntentSummary : null
				} };
			}
			// 2026-12-08：confirm 保持向后兼容 = 选择「确认（等待重启）」（现役逻辑）；wait 为同义端点。
			case "confirm":
			case "wait": {
				if (!intent) return { ok: false, error: { code: "not-found", message: "没有进行中的重启排程" } };
				if (WAIT_PHASES.has(intent.phase)) return { ok: true, value: { mode: "wait", phase: intent.phase, already: true } };
				if (!CONFIRM_PHASES.has(intent.phase)) {
					if (intent.phase === PHASE.DRAINING || intent.phase === PHASE.EXITING) return { ok: false, error: { code: "busy", message: `已在执行（相位 ${intent.phase}）` } };
					return { ok: false, error: { code: "stale", message: `当前相位 ${intent.phase}，不能选择等待重启` } };
				}
				return chooseWaitMode(endpoint);
			}
			// 2026-12-08（计划 e 节）：force 在 confirm / confirm-force / scheduled / ready / observing 均可用；
			// 从等待相位点「立即重启」＝平滑覆盖为立即重启（不再报「当前相位 scheduled，不能选择立即重启」）。
			case "force": {
				if (!intent) return { ok: false, error: { code: "not-found", message: "没有进行中的重启排程" } };
				return chooseImmediateMode("force");
			}
			case "cancel": {
				if (!intent) return { ok: false, error: { code: "not-found", message: "没有进行中的重启排程" } };
				// 件C：取消＝放行被拦请求（resolve）＋ 恢复被打断的回合（提问按原提问重问、非提问注入续跑）。
				cancelRestart("banner");
				return { ok: true, value: { phase: "cancelled" } };
			}
			default:
				return { ok: false, error: { code: "bad-request", message: `未知端点 ${endpoint}` } };
			}
		} catch (err) {
			ctx.logger?.warn?.(`dsh-graceful-restart: /graceful-restart RPC ${endpoint} 失败: ${String(err?.message ?? err)}`);
			return { ok: false, error: { code: "internal", message: String(err?.message ?? err) } };
		}
	};

	// ★`#A57`：0.2.2 起 `rpc.handle` 必抛 ⇒ 先走官方 Fetch 面 `/api/graceful-restart/<ep>`，失败回落旧通道；
	//   apply 不得抛崩（旧实现把 throw 冒到 apply ⇒ fiber failed，命令与横幅全失效）。
	// ---------- /graceful-install RPC 通道（InstallPanel 取消/查询；零 token） ----------
	// 端点: status {} → installStatusSnapshot()；cancel {} → 置 cancelRequested（无 active ⇒ not-found）。
	// 与 /graceful-restart 同错误信封 { ok:false, error:{ code, message } }。
	const _installHandler = async (endpoint, payload) => {
		try {
			switch (endpoint) {
			case "status":
				return { ok: true, value: installStatusSnapshot() };
			case "cancel": {
				if (!isInstallActive()) return { ok: false, error: { code: "not-found", message: "没有进行中的优雅安装" } };
				installOp.cancelRequested = true;
				debug(`install: cancel requested by RPC op=${installOp.operationId} phase=${installOp.phase}`);
				return { ok: true, value: { phase: installOp.phase, operationId: installOp.operationId, cancelRequested: true } };
			}
			default:
				return { ok: false, error: { code: "bad-request", message: `未知端点 ${endpoint}` } };
			}
		} catch (err) {
			ctx.logger?.warn?.(`dsh-graceful-restart: /graceful-install RPC ${endpoint} 失败: ${String(err?.message ?? err)}`);
			return { ok: false, error: { code: "internal", message: String(err?.message ?? err) } };
		}
	};
	const _grEps = ["status", "confirm", "wait", "force", "cancel"];
	const _installEps = ["status", "cancel"];
	const _grLegacy = () => { try { ctx.get?.("connection")?.rpc?.handle?.("/graceful-restart", _grHandler); } catch (err) { ctx.logger?.warn?.(`dsh-graceful-restart: 旧通道注册失败（预期，0.2.2）${String(err?.message ?? err)}`); } };
	const _installLegacy = () => { try { ctx.get?.("connection")?.rpc?.handle?.("/graceful-install", _installHandler); } catch (err) { ctx.logger?.warn?.(`dsh-graceful-restart: /graceful-install 旧通道注册失败（预期，0.2.2）${String(err?.message ?? err)}`); } };
	import("@ericality/dsh-host-compat/seams").then((seams) => {
		if (typeof seams?.channelFace !== "function") { _grLegacy(); _installLegacy(); return; }
		const face = seams.channelFace(ctx, "/graceful-restart", _grEps, _grHandler);
		if (!face?.ok) { ctx.logger?.warn?.(`dsh-graceful-restart: Fetch 通道注册失败 ${JSON.stringify(face?.results ?? [])}`); _grLegacy(); }
		const installFace = seams.channelFace(ctx, "/graceful-install", _installEps, _installHandler);
		if (!installFace?.ok) { ctx.logger?.warn?.(`dsh-graceful-restart: /graceful-install Fetch 通道注册失败 ${JSON.stringify(installFace?.results ?? [])}`); _installLegacy(); }
	}).catch(() => { _grLegacy(); _installLegacy(); });

	// ---------- 件B：血缘订阅 + llm/stream 请求边界闸门 ----------
	// 血缘：本进程内记录 child→parent，用于「立即重启」判断父子等待关系（跨重启由 journal 的 depth/rootId 承载）。
	try {
		if (typeof ctx.on === "function") {
			ctx.on("subagent/start", (info) => {
				try {
					const child = String(info?.id ?? ""); const parent = String(info?.parentSessionId ?? "");
					if (child && parent) creators.set(child, parent);
				} catch { /* 血缘记录失败不挡主流程 */ }
			});
		}
	} catch { /* 缺事件面 ⇒ 按普通会话处理（如实降级） */ }
	// 闸门：请求真正发往 provider 之前挂住（不调 next）。
	//   2026-12-16 优雅安装 P1：gate.held 改按请求 id 存；安装操作按相位决定挂起范围：
	//   - draining：只挂 loop 请求（aux 不挂）；安装模式下若存在未挂且非 idle 的祖先（父在等子），
	//     放行后代请求让父步跑完，父自己挂起后后代不再享豁免（不取消、不杀 jobs，超时则释放报 drain-timeout）；
	//   - quiesce（holdAll=true）起：loop 与 aux 全挂；新会话同样被挂；activeAux 统计在飞 aux。
	//   重启路径保持原语义：只有 intent.phase==="draining" 或 manualHold 时拦 loop，aux 不拦。
	//   停点是「下一步模型请求前」——当前模型请求与工具已跑完，是进程级静默点（预研 f.2 现读结论）。
	try {
		if (typeof ctx.on === "function") {
			ctx.on("llm/stream", (options, next) => {
				try {
					const sid = String(options?.sessionId ?? "");
					let loop = false;
					try { loop = isAgentLoopRequest(options); } catch { loop = false; }
					/** 非 loop 请求一律计入 activeAux（只有真正调用 next() 才算在飞）。 */
					const runAuxNext = () => {
						activeAux++;
						let stream;
						try { stream = next(); } catch (err) { activeAux = Math.max(0, activeAux - 1); throw err; }
						return (async function* () {
							try { yield* stream; } finally { activeAux = Math.max(0, activeAux - 1); debug(`aux release active=${activeAux}`); }
						})();
					};
					// 优雅安装：drain 只挂 loop（运行中祖先豁免）；quiesce 起 holdAll 挂全部（含 aux）。
					if (installOp && gate && gate.operation === "install") {
						const wantHold = installOp.holdAll === true || (loop && installShouldHoldLoop(sid));
						if (wantHold) {
							debug(`install gate hold sid=${sid} kind=${loop ? "loop" : "aux"} phase=${installOp.phase} holdAll=${installOp.holdAll === true}`);
							return (async function* () {
								const heldToolsHash = Array.isArray(options?.tools) ? sha256Hex(canonicalJson(options.tools.map(toolSchemaOf))) : null;
								await waitHeld(gate, { sid, kind: loop ? "loop" : "aux", options, toolsHash: heldToolsHash });
								debug(`install gate release sid=${sid} kind=${loop ? "loop" : "aux"}`);
								if (loop) { yield* next(); return; }
								yield* runAuxNext();
							})();
						}
						if (!loop) return runAuxNext();
						return next();
					}
					// 重启闸门（保持旧语义）：只有 draining 或 manualHold 拦 loop；aux 不拦。
					if (gate && intent) {
						const manualHold = gate.manualHold === true;
						const active = manualHold || (!gate.fired && intent.phase === "draining");
						if (active && loop && sid && (manualHold || !gate.cancelled.has(sid))) {
							debug(`gate hold sid=${sid} manual=${manualHold} phase=${intent.phase}`);
							return (async function* () {
								await waitHeld(gate, { sid, kind: "loop", options });
								debug(`gate release sid=${sid}`);
								yield* next();
							})();
						}
						if (loop && sid && !manualHold && gate.cancelled.has(sid)) debug(`gate pass cancelled sid=${sid}`);
						return loop ? next() : runAuxNext();
					}
					return loop ? next() : runAuxNext();
				} catch (err) {
					debug(`gate hook error: ${String(err?.message ?? err)}`);
					return next();
				}
			});
		}
	} catch (err) { debug(`gate hook unavailable (llm/stream): ${String(err?.message ?? err)}`); }

	// ---------- 件B：开机恢复（立即重启清单 → 父静默加载、子经根续跑、自然回报）----------
	// ★2026-12-08 计划 l 节：重启后按清单有序恢复；父会话只做静默加载（不注入消息、不产生回合），
	//   续跑消息只投给子会话；子会话真正完成时由宿主完成通知自然唤醒父会话。父自己的回合若被中断
	//   （不是等子），仍按 continue 投续跑消息，否则父自己的任务会丢。
	/** 恢复后把卡更新为 resumed（replace 同一 cardId；失败只 debug，不静默改流程）。 */
	async function emitResumedCards(journal, rows, stats, planned = false) {
		let ok = 0; let attempted = 0;
		for (const row of rows) {
			attempted++;
			try {
				const cardOk = await emitImmediateCard(row.sessionId, "resumed", {
					scheduleId: journal.scheduleId,
					title: "优雅重启 · 已重启",
					statusNote: row.action === "continue"
						? (planned
							? `已重启：重启后按恢复清单续跑（${stats.continued} 个会话；${stats.silent} 个父会话静默等待）`
							: `已从断点续跑（${stats.continued} 个会话续跑、${stats.silent} 个父会话静默等待子任务完成）`)
						: (planned
							? "已重启：父会话静默等待（子会话完成后由完成通知自然唤醒）"
							: "父会话静默等待：子会话完成后由完成通知自然唤醒"),
					reason: journal.reason ?? "",
					stats: [
						{ label: "已继续", value: `${stats.continued} 个会话`, strong: true },
						{ label: "静默等待", value: `${stats.silent} 个父会话` }
					],
					anchorSeq: row.sessionId === journal.notifySessionId ? journal.anchorSeq : null,
					commandId: row.sessionId === journal.notifySessionId ? journal.commandId : null,
					replace: true
				});
				if (cardOk) ok++;
			} catch (err) { debug(`resumed card fail ${row.sessionId}: ${String(err?.message ?? err)}`); }
		}
		// 2026-12-22 方案 B（核心 bug）：rows 非空但 notify 会话不在 rows（3d66 停稳影响的是别的会话）⇒
		// 额外给 notify 会话补一张 resumed 终态卡（同 cardId/scheduleId，replace 原地收口），否则它会停在 draining。
		// rows 为空保留既有「全部会话空闲」补发分支（fireImmediate/recoverImmediate 各自处理），不在此重复。
		const notifySid = journal.notifySessionId ? String(journal.notifySessionId) : "";
		const notifyInRows = rows.some((r) => String(r?.sessionId ?? "") === notifySid);
		if (rows.length > 0 && notifySid && !notifyInRows) {
			attempted++;
			try {
				const cardOk = await emitImmediateCard(notifySid, "resumed", {
					scheduleId: journal.scheduleId,
					title: "优雅重启 · 已重启",
					statusNote: `已重启：重启时本会话未受停稳影响（续跑 ${stats.continued} 个会话、静默 ${stats.silent} 个父会话）`,
					reason: journal.reason ?? "",
					stats: [
						{ label: "已继续", value: `${stats.continued} 个会话`, strong: true },
						{ label: "静默等待", value: `${stats.silent} 个父会话` }
					],
					anchorSeq: journal.anchorSeq ?? null,
					commandId: journal.commandId ?? null,
					replace: true
				});
				if (cardOk) ok++;
			} catch (err) { debug(`resumed card fail ${notifySid}: ${String(err?.message ?? err)}`); }
		}
		return { attempted, ok };
	}
	/** 恢复有失败项时的开机更正卡（唯一必要的开机写入；重试由调用方做）。 */
	async function emitFailureCards(journal, rows, stats, results) {
		const fail = results.filter((r) => !r.ok).length;
		// 2026-12-22 方案 B：rows 非空也补 notify 会话（去重）；rows 空保持原 notify 兜底。
		const targets = rows.slice();
		if (journal.notifySessionId && !targets.some((r) => String(r?.sessionId ?? "") === String(journal.notifySessionId))) {
			targets.push({ sessionId: journal.notifySessionId, action: "continue" });
		}
		let ok = 0;
		for (const row of targets) {
			try {
				const cardOk = await emitImmediateCard(row.sessionId, "resumed", {
					scheduleId: journal.scheduleId,
					title: "优雅重启 · 已重启（部分恢复失败）",
					statusNote: `已重启，但恢复异常：${fail} 个会话未能续跑，详见日志`,
					reason: journal.reason ?? "",
					stats: [
						{ label: "已继续", value: `${stats.continued} 个会话`, strong: true },
						{ label: "失败", value: `${fail} 个会话` }
					],
					anchorSeq: row.sessionId === journal.notifySessionId ? journal.anchorSeq : null,
					commandId: row.sessionId === journal.notifySessionId ? journal.commandId : null,
					replace: true
				});
				if (cardOk) ok++;
			} catch (err) { debug(`failure card fail ${row.sessionId}: ${String(err?.message ?? err)}`); }
		}
		return { attempted: targets.length, ok, mode: "failure" };
	}
	async function recoverImmediate(journal) {
		if (fiberRt.isCancelled()) { debug("recover: skipped (fiber cancelled before start)"); return; }
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const settings = await readSettings().catch(() => ({ ...SETTINGS_DEFAULTS }));
		const text = journal.continuationText || settings.continuationText || DEFAULT_CONTINUATION_TEXT;
		const rows = [...journal.sessions].sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0));
		// 件C：有在途用户提问的会话 ⇒ 不注入续跑消息，改为开机按原提问原样重问（回答到达后由回答消息继续）。
		const pendingRestore = readPendingQuestions();
		const askSids = new Set(pendingRestore.map((x) => String(x.sessionId)));
		const results = [];
		const rootsResolved = new Map();
		let okCount = 0;
		debug(`recover: start rows=${rows.length} scheduleId=${journal.scheduleId ?? ""} pendingQuestions=${pendingRestore.length}`);
		for (const row of rows) {
			const sid = String(row.sessionId ?? "");
			if (!sid) continue;
			if ((row.depth ?? 0) === 0) {
				let agent = null; let err = "";
				for (let i = 0; i < 8; i++) {
					try { const r = await svc("sessionController")?.resolveAgent?.(sid); if (r && r.agent) { agent = r.agent; break; } err = r?.error?.code ?? r?.error?.message ?? "no-agent"; }
					catch (e) { err = String(e?.message ?? e); }
					await wait(1200);
				}
				if (!agent) { results.push({ sessionId: sid, depth: 0, action: row.action, ok: false, error: err }); continue; }
				rootsResolved.set(sid, agent);
				// 互斥硬化：上次退出时回合未收口（硬退）⇒ 原生恢复卡会接管，跳过自有续跑（避免两边都续）
				if (row.unsettled === true && row.action !== "silent") {
					okCount++;
					results.push({ sessionId: sid, depth: 0, action: row.action, via: "native-unsettled", ok: true });
					debug(`native-mutex: ${sid.slice(0, 12)} 上次退出时回合未收口 ⇒ 交给原生恢复卡，跳过自有续跑`);
					continue;
				}
				// 互斥兜底：原生 auto-resume 已续跑该会话 ⇒ 跳过自有续跑（S9 新增约束一，2026-12-14）
				if (row.action !== "silent" && !askSids.has(sid) && nativeResumed(agent)) {
					okCount++;
					results.push({ sessionId: sid, depth: 0, action: row.action, via: "native-resumed", ok: true });
					debug(`native-mutex: ${sid.slice(0, 12)} 已由原生 auto-resume 续跑 ⇒ 跳过自有续跑`);
					continue;
				}
				// 兜底：静默加载后清掉可能残留的计划性结算通知（只删非 completed）
				const cleaned = cleanPlannedSettledOnAgent(agent);
				if (askSids.has(sid)) {
					// 提问待恢复：不注入续跑（否则会和提问卡抢同一个回合），等回答消息自然继续。
					try { await svc("sessions")?.flush?.(agent.session); } catch { /* ignore */ }
					okCount++;
					results.push({ sessionId: sid, depth: 0, action: "ask", via: "restore-question", ok: true, cleaned });
					continue;
				}
				if (row.action !== "silent") {
					try { agent.followup(continuationMessage(text)); }
					catch (e) { results.push({ sessionId: sid, depth: 0, action: row.action, ok: false, error: `followup:${String(e?.message ?? e)}` }); continue; }
				}
				try { await svc("sessions")?.flush?.(agent.session); } catch { /* flush 失败不影响恢复判定 */ }
				okCount++;
				results.push({ sessionId: sid, depth: 0, action: row.action, via: row.action === "silent" ? "resolve-silent" : "resolve-followup", ok: true, cleaned });
				continue;
			}
			// 子会话（depth>=1）：rc.5 子会话不能直接 resolveAgent（session/agent-busy）⇒ 经根会话 sendMessage
			let ok = false; let err = ""; let messageId = null;
			for (const cand of [row.rootId, ...rootsResolved.keys()].filter(Boolean)) {
				let rootAgent = rootsResolved.get(String(cand));
				if (!rootAgent) {
					try { const rr = await svc("sessionController")?.resolveAgent?.(String(cand)); rootAgent = rr && rr.agent; } catch { rootAgent = null; }
				}
				if (!rootAgent) { err = "no-root"; continue; }
				rootsResolved.set(String(cand), rootAgent);
				try {
					const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(15000) : new AbortController().signal;
					messageId = await (svc("subagents"))?.sendMessage?.(rootAgent, sid, [{ type: "text", text }], { signal });
					try { await svc("sessions")?.flush?.(rootAgent.session); } catch { /* ignore */ }
					ok = true;
					break;
				} catch (e) { err = `send:${String(e?.message ?? e)}`; }
			}
			if (ok) okCount++;
			results.push({ sessionId: sid, depth: row.depth, action: row.action, via: "subagent-send", ok, messageId: messageId == null ? null : String(messageId), error: ok ? undefined : err });
		}
		const stats = countRestartRows(rows);
		let bootNotify = { attempted: 0, ok: 0 };
		if (rows.length === 0 && journal.notifySessionId && journal.cardPlanned !== true) {
			// 全空闲立即重启且退出前未写最终卡（旧清单/发卡失败）：开机补发（stats 全 0；重试到 sink 就绪）
			bootNotify.attempted = 1;
			for (let attempt = 0; attempt < 6; attempt++) {
				const doneOk = await emitImmediateCard(journal.notifySessionId, "resumed", {
					scheduleId: journal.scheduleId, title: "优雅重启 · 已重启",
					statusNote: "已重启：重启时全部会话空闲，无需续跑",
					reason: journal.reason ?? "",
					stats: [{ label: "已继续", value: "0 个会话" }, { label: "静默等待", value: "0 个父会话" }],
					anchorSeq: journal.anchorSeq ?? null, commandId: journal.commandId ?? null, replace: true
				});
				if (doneOk) { bootNotify.ok = 1; break; }
				await wait(3000);
			}
		}
		// 卡面状态：按用户 2026-12-08 口径，最终态在**退出前**已写好（journal.cardPlanned）。
		// ⇒ 成功路径开机不再依赖 banner sink（这正是真机验收暴露的「已失效」根因）；
		//    只有两种情形才在开机补发/更正：①退出前发卡失败（cardPlanned=false，旧清单亦同）；②恢复有失败项。
		const failCount = results.filter((r) => !r.ok).length;
		let cardResult = { attempted: 0, ok: 0, mode: journal.cardPlanned === true ? "none" : "boot" };
		const needBootCard = journal.cardPlanned !== true || failCount > 0;
		if (rows.length === 0) {
			// rows 为空：补发只有上面 notify 那一张（含重试）⇒ 用 bootNotify 如实记账；
			// 原 `rows.length || 1` + 空 emitResumedCards 会把已补发的 notify 误算成失败并空转重试。
			if (journal.cardPlanned !== true) cardResult = { attempted: bootNotify.attempted, ok: bootNotify.ok, mode: "boot" };
		} else if (needBootCard) {
			for (let attempt = 0; attempt < 6; attempt++) {
				if (failCount > 0) cardResult = await emitFailureCards(journal, rows, stats, results);
				else {
					// 函数返回值含 rows 之外的 notify 额外卡（attempted/ok 如实）。
					const r = await emitResumedCards(journal, rows, stats, false);
					cardResult = { attempted: r.attempted, ok: r.ok, mode: "boot" };
				}
				if (cardResult.ok >= cardResult.attempted) break;
				await wait(3000);
			}
		}
		const cardsOk = journal.cardPlanned === true || cardResult.ok >= cardResult.attempted;
		writeLastContinue({ at: Date.now(), seq: ++resumeSeq, scheduleId: journal.scheduleId ?? null, results, text, summary: RESUME_SUMMARY, sourceKind: RESUME_SOURCE_KIND, cardPlanned: journal.cardPlanned === true, resumedCardOk: cardsOk, resumedCardEmit: cardResult, restoreFailCount: failCount });
		// 互斥复核（只读、只记日志）：12s 后回看，若同会话同时出现原生续跑消息 ⇒ 记双续跑风险
		if (results.some((r) => r.via === "resolve-followup")) {
			const audit = fiberRt.setTimeout(() => {
				const raced = [];
				for (const r of results) {
					if (r.via !== "resolve-followup") continue;
					const a = rootsResolved.get(String(r.sessionId));
					if (a && nativeResumed(a)) raced.push(String(r.sessionId).slice(0, 12));
				}
				debug(raced.length ? `native-mutex: 双续跑风险 session=${raced.join(",")}（原生与自有续跑消息同时存在）` : "native-mutex: 复核通过，无原生续跑消息共存");
			}, 12000);
			audit?.unref?.();
		}
		writeRestartJournal(null);
		pendingImmediateScheduleId = null;
		// 件C：按原提问原样重问（异步，不阻塞恢复收口；回答到达后注入回答消息让任务继续）。
		if (pendingRestore.length) void restorePendingQuestions();
		debug(`recover: done ok=${okCount}/${rows.length} cards=${cardResult.ok}/${cardResult.attempted} results=${JSON.stringify(results).slice(0, 800)}`);
		if (journal.scheduleId) {
			if (cardsOk) ledgerSettle(journal.scheduleId);
			else { selfScanAttempts = 0; selfScanTick(); } // 卡面未收口 ⇒ 交自扫如实标 invalid（有界重试）
		}
	}
	/** 开机待恢复清单的排程号：自扫遇到同 scheduleId 的记账条目时跳过（避免恢复前把卡标成 invalid）。 */
		let pendingImmediateScheduleId = null;
	{
		const journal0 = readRestartJournal();
		if (journal0) {
			pendingImmediateScheduleId = journal0.scheduleId ?? null;
			const sameProcess = (journal0.processId && journal0.processId === PROCESS_INSTANCE_ID)
				|| (journal0.processPid === process.pid && typeof journal0.processStartedAt === "number" && Math.abs(journal0.processStartedAt - PROCESS_STARTED_AT) <= 2000);
			if (sameProcess) {
				// 同进程内插件被 HMR 重载：恢复清单属于当前宿主，不能当新进程消费；
				// 重建「准备完成、待用户退出」的抑制状态，让全局提示继续显示，等真实退出重开后再恢复。
				const rows0 = Array.isArray(journal0.sessions) ? journal0.sessions : [];
				const restoreQuestions0 = Array.isArray(journal0.pendingQuestions) ? journal0.pendingQuestions.slice() : [];
				intent = {
					reason: journal0.reason ?? "",
					askedAt: typeof journal0.at === "number" ? journal0.at : Date.now(),
					quietWindowMs: QUIET_WINDOW_MS,
					cutoffMs: (typeof journal0.at === "number" ? journal0.at : Date.now()) + TIMEOUT_MS,
					notifySessionId: journal0.notifySessionId ?? null,
					userOk: true,
					mode: journal0.mode === "normal" ? "wait" : "immediate",
					phase: PHASE.AWAITING_RESTART,
					pollTimer: null,
					quietTimer: null,
					quietSince: 0,
					scheduleId: journal0.scheduleId,
					anchorSeq: Number.isInteger(journal0.anchorSeq) ? journal0.anchorSeq : null,
					commandId: typeof journal0.commandId === "string" && journal0.commandId ? journal0.commandId : null,
					awaitingSince: Date.now(),
					resumeCount: rows0.length,
					pendingQuestionCount: restoreQuestions0.length
				};
				gate = newGate(true);
				gate.manualHold = true;
				gate.cancelled = new Set(rows0.filter((r) => r && r.sessionId && r.action !== "silent").map((r) => String(r.sessionId)));
				gate.restoreQuestions = restoreQuestions0;
				debug(`boot: journal belongs to current process (HMR reload) ⇒ rehydrate awaiting hold rows=${rows0.length}`);
			} else {
				debug(`boot: restart journal found rows=${journal0.sessions.length} scheduleId=${pendingImmediateScheduleId ?? ""}`);
				fiberRt.setTimeout(() => { void runFiberTask("recoverImmediate", () => recoverImmediate(journal0)); }, IMMEDIATE_RESUME_DELAY_MS);
			}
		} else {
			// 件C：没有恢复清单但仍有待重问的用户提问（上一轮恢复未完成/连续重启）⇒ 开机照样按原提问重问。
			const pending0 = readPendingQuestions();
			if (pending0.length) {
				debug(`boot: pending questions=${pending0.length}（无恢复清单）⇒ 开机重问`);
				fiberRt.setTimeout(() => { void restorePendingQuestions(); }, IMMEDIATE_RESUME_DELAY_MS);
			}
		}
	}
	// ---------- 件A（`#A222`）：开机自扫（**取代**已失效的 `invalid-scan`，**不并存**）----------
	// ★段U17 B1：新增同源订阅 —— 缓存"最近一条 graceful_restart 的 tool/call seq"（按会话）⇒ 重启卡带上 `anchorSeq`，落回**自己那一行**
	// ★ **(c) 段 · (e) 甲案 ①（仲裁 `#A229` 五 / `#A231` 三）**：改为**工具名集合**判定（当前 = {`graceful_restart`}，
	//   与旧行为**逐字等价**；将来新增重启族工具只需扩集）。⚠️ 如实登记：本插件的**相位 / `invalid` 自愈**发射点
	//   **不是由工具调用触发**（排程器 tick）⇒ 属 `(e)` 的 **(ii) 无行**类，**不由本扩集解决**（处置归 `(a)` 段）。
	// ★`#A193` 件②（2026-09-23 obs3S7；用户已签）：**工具面改「路 A · 按 `exec.callId` 精确取」**（**替换**旧"最近一条猜法"）。
	//   旧法 `lastRestartToolCall` 取"最近一条 tool/call" ⇒ **并发/交错会取错**、缓存缺失时**静默无身份**（＝猜）。
	//   新法：订阅里按 `event.data.callId` 落表（`Map<callId, seq>`），工具 `execute(args, exec)` 用**自己这次的 `exec.callId`** 查 ⇒ 不猜、不串。
	//   依据（甲级明文，`#A193` 〇 外派件）：`ToolExecutionInput.callId`（上游 `packages/core/tools/src/index.ts:236/327`）＋
	//   序号取 `tool/call` 事件 `seq`（`docs/subsystems/session.md:1258`，事件"exactly as recorded"）。
	//   兜底（如实降级、**不猜**）：`ctx.on` 不可用 / 事件未送达 ⇒ 表为空 ⇒ 该卡**如实无行身份** ⇒ 由写入闸门如实拒收 ＋ 面板可见（`requires:["sessionEvents"]` 已申报）。
	const RESTART_ROW_TOOLS = new Set(["graceful_restart"]);
	const restartRowByCallId = new Map(); // callId -> tool/call 事件 seq
	try {
		if (typeof ctx.on === "function") {
			ctx.on("session/event", (session, event) => {
				try {
					if (event?.type === "tool/call" && RESTART_ROW_TOOLS.has(String(event?.data?.name ?? "")) && typeof event.seq === "number") {
						const cid = String(event?.data?.callId ?? "");
						if (cid) restartRowByCallId.set(cid, event.seq);
					}
					// 件C：跟踪在途的用户提问（legacy 阻塞模式；tool/call 记入、tool/result 移除）。
					// 记录的是工具原始参数里的 questions（原样保留，恢复时按原提问与原选项重问）。
					const sid = String(session?.id ?? "");
					if (!sid) return;
					if (event?.type === "tool/call" && String(event?.data?.name ?? "") === ASK_USER_TOOL) {
						let parsed = null;
						try { parsed = JSON.parse(String(event?.data?.arguments ?? "")); } catch { parsed = null; }
						const questions = toServiceQuestions(parsed?.questions);
						if (questions.length) pendingAsk.set(sid, { callId: String(event?.data?.callId ?? ""), questions, at: Date.now() });
					} else if (event?.type === "tool/result") {
						const cid = String(event?.data?.message?.toolCallId ?? event?.data?.message?.source?.callId ?? "");
						if (cid && pendingAsk.get(sid)?.callId === cid) pendingAsk.delete(sid);
					}
				} catch { /* 忽略 */ }
			});
		}
	} catch { /* 缺能力 ⇒ 不建表（如实无身份，不猜） */ }
	/** ★开机自扫（**不得复用 `pushBanner()`**：开机时 `intent === null` ⇒ `sid === ""` ⇒ `:235` 静默 return，一张卡都发不出）
	 *  ⇒ 直接构造 payload 调 `bk.emit()`（照旧 `invalid-scan` 的绕开写法）。
	 *  ★位置键：**只带 `ctxKey`（`anchorSeq: null`）** —— 写入闸门（`store.js:90-122`）对"显式但解析不到的 `anchorSeq`"
	 *  是**整卡拒收**（`gate-anchor-mismatch`），而"只带 `ctxKey`"必放行（`poskey-defer`；B7 Q2 实跑 9 例/3 拒）。
	 *  ★划账：**emit `ok===true` 才划**（失败保留 ⇒ 下一轮/下次开机重试；同 `ctxKey` ＋ `replace` ⇒ 重复 emit 幂等无害）。
	 *  ★重试：sink 可能尚未就绪（两插件 `apply` 先后未取证）⇒ 有界重试（`MAX` 轮 × `RETRY_MS`），**清零即停**。 */
	const SELF_SCAN_RETRY_MS = 3000;
	const SELF_SCAN_MAX_ATTEMPTS = 5;
	let selfScanAttempts = 0;
	function selfScanOnce() {
		const entries = readLedger();
		if (entries.length === 0) return 0;
		let actionable = 0;
		for (const e of entries) {
			// 2026-12-08：立即重启的记账条目由开机恢复负责更新成 resumed；恢复前跳过早扫（否则会先被标成 invalid）
			if (pendingImmediateScheduleId && e.scheduleId === pendingImmediateScheduleId) { debug(`自扫: 跳过待恢复排程 ${e.scheduleId}`); continue; }
			// 2026-12-08：本进程启动后新建的排程**不是**跨重启残留 ⇒ 跳过（防自扫把新排程误标 invalid；见 PROCESS_BOOT_AT）
			if (typeof e.at === "number" && e.at >= PROCESS_BOOT_AT) { debug(`自扫: 跳过本进程新建排程 ${e.scheduleId}`); continue; }
			// ★A90：记账里的 anchorSeq 先验证可解析才继承（见 `pickAnchorFromIndex`）；解析不到 ⇒ 退回无锚（原行为）
			const anchor = pickAnchorFromIndex(e, (sid) => ctx.get?.("noticeState")?.readIndex?.(sid));
			void loadBannerKit().then((bk) => (bk && typeof bk.emit === "function" ? bk.emit({
				kind: "restart",
				priority: 3, foldable: e.commandId ? false : true, family: "restart",
				scheduleId: e.scheduleId,
				cardId: _cardIdOfSchedule(e.scheduleId),
				ctxKey: anchor ? ("restart-" + anchor) : ("restart-" + e.scheduleId),
				anchorSeq: anchor,
				anchorLevel: anchor ? bk.ANCHOR_LEVEL.ROW : bk.ANCHOR_LEVEL.SESSION, form: bk.CARD_FORM.CARD,
				commandId: (typeof e.commandId === "string" && e.commandId) ? e.commandId : null, // 指向不存在的行也放行
				reason: e.reason ?? "",
				phase: "invalid", // 重启前未走到终态 ⇒ 如实标失效（**不再靠"到点消失"掩盖**）
				at: Date.now(),
				remainSec: 0,
				statusNote: "容器已重启，该重启排程已失效",
				sessionId: e.sessionId
			}, { replace: true, source: "dsh-graceful-restart" }) : null))
				.then((r) => {
					if (r && r.ok === true) {
						ledgerSettle(e.scheduleId);
						debug(`自扫: 已标 invalid 并划账 ${e.scheduleId} sid=${String(e.sessionId).slice(0, 12)}`);
					} else {
						debug(`自扫: emit 未成功（保留记账待重试）${e.scheduleId} reason=${r?.reason ?? "banner-kit 不可用"}`);
					}
				})
				.catch((err) => debug(`自扫: emit 异常（保留记账）${e.scheduleId} ${String(err?.message ?? err)}`));
			actionable++;
		}
		return actionable;
	}
	function selfScanTick() {
		if (fiberRt.isCancelled()) return;
		try {
			const pending = selfScanOnce();
			selfScanAttempts++;
			if (pending === 0) { debug(`自扫: 记账为空 ⇒ 零 emit（第 ${selfScanAttempts} 轮）`); return; }
			if (selfScanAttempts >= SELF_SCAN_MAX_ATTEMPTS) { debug(`自扫: 到重试上限仍未清空（如实降级，留待下次开机）attempts=${selfScanAttempts}`); return; }
			fiberRt.setTimeout(selfScanTick, SELF_SCAN_RETRY_MS);
		} catch (err) {
			debug(`自扫 error: ${String(err?.message ?? err)}`);
		}
	}
	// 插件卸载 / HMR 重载 / 宿主退出：清空定时器（含 confirm/poll/quiet/immediateWatchdog/恢复延时/自扫重试），
	//   拒绝仍被闸门挂住的模型请求，避免 shutdown 等待悬挂请求；恢复清单保留不动。
	//   0.4：ctx.fiber.signal abort 已提前清定时器；本清理在 Cordis 等待在飞 fiber.task 落定后执行，兜底 0.3 无 fiber 情况。
	try {
		if (typeof ctx.effect === "function") {
			ctx.effect(() => () => {
				try { fiberRt.dispose(); } catch { /* ignore */ }
				try { if (gate) { releaseGate(true); gate = null; } } catch { /* ignore */ }
				debug("fiber cleanup: timers cleared; held requests rejected; journal kept");
			}, "ui-graceful-restart: hold gate cleanup");
		}
	} catch { /* ignore */ }

	selfScanTick();

	debug(`apply: graceful-restart loaded (poll=${POLL_INTERVAL_MS}ms quiet=${QUIET_WINDOW_MS}ms timeout=${TIMEOUT_MS}ms)`);
};
