/**
 * @ericality/dsh-host-compat — 插件面（主入口）
 *
 * 契约：`docs/待办/2026-09-13-契约-host-compat-v1.md`（v1 冻结；禁止发明字段）
 * 落点：`docs/待办/2026-09-13-阶段1-契约落点与决策.md`（§2 落点表 / §3 裁决 / §5 文件分区）
 *
 * 职责（§1「主入口是插件」）：
 *   探测（boot 一次，§4.8/§4.9 转出）· 状态（§5 分片 + 汇总，**单写者**）·
 *   RPC（§6 通道 `/host-compat`）· 横幅（§8，仅 DEGRADED/BLOCKED）· 聚合（§4.10 report）·
 *   **总线端点注册表**（P1-1 additive，契约 §12-21：`ctx.provide("compatBus", {registerEndpoint,
 *   listEndpoints})` —— 通用端点注册、**不写死任何具体消费者**、不新增 RPC 通道/宿主能力 key；
 *   `rpcHandler` 的 `default` 分支先查注册表，未注册仍回 `not-found`）
 *
 * 纪律：零第三方依赖；**顶层 import 永不 throw**；`apply` 内部全程 try/catch（缺包/缺服务
 * 不得让宿主崩溃循环，§10.1/§10.2）；探测不用有副作用 API（§10.8）；本包内**不放业务逻辑**
 * （§10.6，只做适配与状态聚合）。
 *
 * 消费方用法（一律动态 import + try/catch，§1/§2.3/§10.1）：
 *   const seams = await import("@ericality/dsh-host-compat/seams");   // §4.1–§4.9 纯函数面
 *   const compat = await import("@ericality/dsh-host-compat");        // §4.10 report（+ probe/hostInfo 转出）
 */

import {
	appendNotice,
	ensureEventTypes,
	hostInfo,
	onReadySubscribe,
	probe,
	readSessionEvents,
	readyStats,
	rpcHandle,
	fetchRoute,
	setNoticeSinkResolver,
	setRpcRegistration,
	rpcRegistrationState,
	resolveTurnForEvent,
	setProbeRootCtx,
	setSessionResolver,
	setTeamResolvers,
	setAttachmentsResolver,
	setWebServerService,
	webServerPrefix,
} from "./seams.js";
import { normalizeAssistant, readPluginCatalog, invalidateCatalog, readJsonFileSafe } from "./assistant-catalog.js";
import { deriveMcpGroups, HOST_ALLOW_TOOLS, ASSISTANT_TOOL_MAP } from "./assistant-tools.js";
import {
	STATE_KEYS, compatRoot, compatDbFile, openCompatState, stateInfo,
	readStateDoc, writeStateDoc, readShardMap, putShardEntry,
} from "./state-store.js";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** 插件名（= 面板卡 key = Loader entry id 约定，RD-7） */
export const name = "dsh-host-compat";
/** 宿主服务依赖：RPC 注册 + 客户端连接（apply 在 connection 就绪后执行，保证 §4.6 注册成功） */
export const inject = ["connection", "webServer"];

const VERSION = "0.1.56"; // 0.1.56（2026-12-29，聚合主册动态刷新+自愈与幽灵行去重）：① compat-status.json 不再只在 report/dismiss 写——启动后轮询 loader 稳定（已知条目非 pending/loading）或超时补写一次；运行期按 internal/status、internal/plugin、loader/entry-init、loader/partial-dispose 事件去抖刷新，另有 TTL 兜底；去抖+最小间隔+内容对撞（忽略 host.detectedAt），状态未变不写；② status RPC 读端发现镜像缺失/被改旧/probedAt 或行状态落后于 DB/loader 时一次调用内重建并写回；写失败不抛，status.mirror 如实标记（ok/writes/writtenAt/lastError）；镜像保持 strict §5 六键；③ 幽灵行按 loader entry/fiber 对象去重：同一失败只补 1 行（保留全名 id 语义），全名/短名不重复计。沿革：0.1.55（2026-12-28，0.4 推荐批精选：原生槽迁移）——仅客户端新增三类 0.4 原生槽接入，服务端仅版本常量与注释：① plugins.bundle.settings：在 @ericality/ 与 @local/ bundle 的「设置」tab 原生渲染「宿主适配层」段（左侧栏入口开关 + 适配状态 + 打开宿主适配层）；② plugins.detail.badge：详情页标题徽标显示该包宿主适配状态；③ pluginNavigation.openBundle：清单行「详情」与设置段「打开宿主适配层」深链。0.3 无此槽/服务 ⇒ 不注册或按钮隐藏，行为与 0.1.54 一致；保留 0.1.51 隐藏 CSS 作旧包兜底。0.1.54（2026-12-28，0.4.0-rc.1 兼容，仅兼容声明与版本匹配，无新功能/无数据面变化）：① package.json 的 engines.dsh、peerDependencies["@deepseek-ai/dsh"]、dshCompat.host 均追加 `|| ^0.4.0-rc.1`，peerDependencies["@deepseek-ai/cordis"] 追加 `|| ~4.3.0`（保留原范围），其他依赖不变（0.1.53 只覆盖 0.2/0.3，在 0.4.0-rc.1 下会被整包跳过）；② ADAPTED_HOSTS 补 0.4.0-rc.1，两个版本门控适配开关（旧内核弹层修复、新会话默认团队协作）默认值保持不变，升级后面板不再显示未适配；③ 客户端两处适配开关文案与服务端注释、团队默认日志同步为 0.2.2-rc.5 / 0.3.0-rc.1 / 0.3.0-rc.2 / 0.4.0-rc.1 默认开启；探测逻辑、能力键、seam、RPC 载荷、UI 结构与数据面均不变；无 0.4 实机，仅静态评估+现有离线测试。0.1.53（2026-12-21）：helper 加载改顶层 await import（修 0.1.52 同步 require(esm) 与其它插件并发 import 的竞态；状态层不再降级）；0.1.52（2026-12-21，遗留 315 批）：① 状态层迁 SQLite——host-compat.db 为真源（KV：ui/shards/dismiss/assistant-guard/compat-backfill/meta），旧 JSON 保留为兼容镜像/回滚面；helper 缺失或坏库退回旧 JSON 并如实降级；② makeEnvelopeFetch 网关自造错误与 handler 失败结果统一补 `details:{}`（已有 record details 保留；code/message 归一为 string；成功回包原样；非法 handler 结果归为 gateway/internal），防宿主客户端 parseConnectionResponse 抛 invalid server-response failure；纯服务端 lib/seams.js + lib/state-store.js 改动，无能力键/UI/RPC 载荷变化。0.1.51（2026-12-17，任务 #440，详情页配置项隐藏）：仅客户端全局样式追加一条规则——装了宿主适配层时，隐藏 @ericality/ 包的 bundle 详情页里的 plugins.bundle.config 配置段与 data-hc-detail 适配段；没装宿主适配层时无此样式，各插件自己的配置界面与入口开关照旧自管；开关分工、配置真源、RPC、左栏页与入口汇总条均不变；无新增能力键、无服务端逻辑变化。0.1.50（2026-12-17，任务 #439，详情段隔离）：仅客户端 plugins.detail.section 注入收窄——HostCompatDetailSection 只在本包（@ericality/dsh-host-compat）的 bundle 详情页渲染，官方插件、其它自研插件、row/item 与无 subject 一律直接返回 null 且不拉 /api/host-compat/status；本包详情页两 tab、左栏「宿主适配层」页与入口汇总条不变；无新增能力键、无 RPC 载荷/面板改动。0.1.48（2026-12-15，0.3.0-rc.2 前置）：ADAPTED_HOSTS 补 0.3.0-rc.2，两个版本门控适配开关（旧内核弹层修复、新会话默认团队协作）默认值保持不变；客户端两处开关说明同步为 0.2.2-rc.5 / 0.3.0-rc.1 / 0.3.0-rc.2 默认开启；无新增能力键、无 UI 结构变化。0.1.47（2026-12-13，0.3.0-rc.1 兼容）：① 会话能力探测按宿主 loader 解析面取 Session 类——0.3.0 把 Session 从 dsh-session 迁到 dsh-session-store，旧探测恒判缺 sessionEvents/sessionAppend（连带 5 个插件误报 DEGRADED）；新实现 store 优先、dsh-session 回退，且不替换插件自身 createRequire 目标（上一版直接替换打歪了宿主版本探测）。② ADAPTED_HOSTS 补 0.3.0-rc.1：两个版本门控适配开关（旧内核弹层修复、新会话默认团队协作）默认值保持不变，升级后用户可感知默认值不变。无新增能力键、无 UI 结构变化。0.1.44（2026-12-11：新增 attachments 能力键与 saveAttachments/attachmentLimits seam（任务队列附件支持；用户「可以」批准方向）；仅在 apply 注入惰性解析器，无既有行为变化）。0.1.28（2026-12-08：内部 VERSION 常量对齐 package.json —— 0.1.26 曾未随包升版导致自我上报版本过期、面板版读失准；本版三分类配色为客户端改动，服务端仅此版本常量变更）。0.1.26（2026-12-07 真机热关开修正）：每次 apply 重置 fetchRouteSet（entry 级热重载复用模块实例时不会误判 already 而漏挂路由）。0.1.25（2026-12-07 注册自愈）：compatBus 端点注册表与就绪订阅改为 globalThis 单例，热重载后自动收养旧端点并补挂 Fetch 路由（无需重启、无需消费方重注册）；新增 unregisterEndpoint/busStats additive 键；工具/插件开关迁到「预设工作室」（本包移除助手模式 tab，assistant 端点保留只读迁移用）。0.1.24（2026-12-06 迁移）：问答助手 preset 迁至 @ericality/dsh-preset-studio，本包删除 preset-assistant 声明（导出与 assistant-guard 保留）。0.1.23（2026-12-06 修复）：assistant preset 的 tool-fs 补 applyPatch:false、tool-fs-search 补 sampleOverCapGlobResults:false（与官方 standard preset 同配置，否则 preset 校验失败无法建会话）。0.1.22（2026-12-06，用户补充）：问答助手 preset 实际装入 tool-fs（文件读写/编辑/read_image）、tool-fs-search（glob/grep）、tool-bash、tool-present 与本包 assistant-session-rename（改会话标题）；白名单同步加 write/edit/apply_patch；persona 口径更新。0.1.21（2026-12-06，用户补充）：助手白名单扩容——在联网/抓取/提问外，保留 read/glob/grep/read_image（读文件与查工作区）、bash（跑 python 或生成 SVG）、present（展示文件）、session_rename（改会话标题）；其余宿主工具仍固定屏蔽。0.1.20（2026-12-06，用户要求收窄助手工具面）：助手模式改白名单口径——只保留联网搜索/抓取/提问；插件工具与 MCP 工具（mcp__* 按 server 分组）默认整体屏蔽、可逐组开启；命令/文件编辑/团队任务板/子 agent/任务队列/定时/目标等宿主内建工具固定屏蔽；新增 assistant.get 的 mcp/host 分组载荷。0.1.19（2026-12-06，修复 0.1.18 回归）：逐项开关点击回调失真（把当前屏蔽态当目标态传入，点击后又被重新屏蔽/无法打开）；改回传 !blocked。0.1.18（2026-12-06，用户反馈修正）：助手模式逐项开关语义反转——打开＝在问答助手中启用该插件（此前打开＝开始屏蔽，歧义）；摘要/状态徽标/脚注文案同步；无服务端行为变更。0.1.17（2026-12-06，B 线）：助手模式——ui.json 增 assistant 配置与 /api/host-compat/assistant.get|set 端点（非官方插件清单/默认全屏蔽/逐项开启）；cordis.patch.yml 增 assistant agent preset 与 preset 作用域限制插件 assistant-guard；0.1.16 未改代码、仅发布链路试点；0.1.15（2026-12-06）：团队默认开启覆盖「复用空白会话」的 resume 路径（Web 新会话常在空白会话上 resume，原实现只认 startup 会漏）；插件自身设置页（左栏宿主适配层）也分「适配开关/已接入插件」两 tab；0.1.14（2026-12-06）：插件详情页「适配开关」与「适配状态」分成两个 tab（开关默认落在首 tab，用户要求）；0.1.13（2026-12-06）：适配开关——旧内核弹层定位修复（rc.5）＋新会话默认开启团队协作（rc.5）；均按宿主版本门控，其他版本默认关、可手动开；0.1.12（2026-12-05，批三）: 仅客户端展示层——左栏面板页新增「已接入插件」清单区（摘要/筛选/搜索/刷新/三态），服务端只升版本号；0.1.11（2026-12-03，scroll-exact）: hostScroll 改为「上一次滚动后的真实 slack ≤1px 才补」，删 800ms 闸门/突发合并/25px 近底/selfSend 分支，返回 gated:"reader-off-bottom"；0.1.10: 适配状态分类（kind：plugin/lib/not-loaded；降级只算 DEGRADED/BLOCKED）＋ hostScroll idle 判定（契约 r8，2026-11-29）；0.1.9: 常量对齐包版本；0.1.3: boot 快照假阴根修（W10h，2026-11-25）
const CHANNEL = "/host-compat"; // §6
const BANNER_KIND = "compat"; // §8（RD-7）
const OWN_ID = "dsh-host-compat";
const OWN_REQUIRES = ["sessionEvents", "sessionAppend", "eventTypeRegistry", "rpcHandle"];
const BANNER_TYPES = ["notice/banner", "notice/banner-replace"];
const STATE_RANK = { OK: 0, DEGRADED: 1, BLOCKED: 2 };

/** 日志句柄（apply 注入；仅为告警用，不是业务状态） */
let logger = null;
/** §5 内存态（写盘失败时的唯一兜底，绝不跨进程当数据源；不是业务缓存） */
const memShards = new Map();
let memDismiss = null;

/* ------------------------------------------------------------------ 0.1.56 聚合镜像动态刷新与自愈
 * 真源仍是 host-compat.db / status RPC；compat-status.json 只是兼容镜像。
 * 旧实现只在 report/dismiss 写镜像 ⇒ boot 后无人 report 时停在启动瞬间（含 loader pending 幽灵行）。
 * 现：① 启动后轮询 loader 稳定（已知条目非 pending/loading）或超时补写一次；② 运行期按
 * internal/status、internal/plugin、loader/entry-init、loader/partial-dispose 事件去抖刷新，另有
 * TTL 兜底；③ status RPC 读端发现镜像缺失/内容（含 probedAt）落后于 DB/loader 时一次调用内重建；
 * ④ 去抖 + 最小间隔 + 内容对撞，状态未变不写，读端写失败不抛并在 status.mirror 如实标记。 */
const refreshEnvMs = (name, fallback) => {
	const raw = process.env[name];
	if (raw === undefined || raw === "") return fallback;
	const n = Number(raw);
	return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const BOOT_STABLE_TIMEOUT_MS = refreshEnvMs("DSH_HOST_COMPAT_BOOT_TIMEOUT_MS", 30000);
const BOOT_STABLE_POLL_MS = refreshEnvMs("DSH_HOST_COMPAT_BOOT_POLL_MS", 250);
const REFRESH_DEBOUNCE_MS = refreshEnvMs("DSH_HOST_COMPAT_REFRESH_DEBOUNCE_MS", 200);
const REFRESH_MIN_INTERVAL_MS = refreshEnvMs("DSH_HOST_COMPAT_REFRESH_MIN_INTERVAL_MS", 1000);
const REFRESH_TTL_MS = refreshEnvMs("DSH_HOST_COMPAT_REFRESH_TTL_MS", 60000);
let mirrorState = { ok: null, writes: 0, writtenAt: null, checkedAt: null, lastReason: "", lastError: "" };
let lastPersistedDismiss = null;
let refreshTimer = null;
let bootTimer = null;
let ttlTimer = null;
let lastRefreshAt = 0;
let refreshRun = null;
const mirrorSnapshot = () => ({
	ok: mirrorState.ok,
	writes: mirrorState.writes,
	writtenAt: mirrorState.writtenAt,
	checkedAt: mirrorState.checkedAt,
	lastReason: mirrorState.lastReason,
	lastError: mirrorState.lastError
});

const nowIso = () => new Date().toISOString();
const warn = (message) => {
	try {
		logger?.warn?.(`dsh-host-compat: ${message}`);
	} catch {
		/* 日志不可用 → 静默 */
	}
};

/* ------------------------------------------------------------------ §5 状态文件路径 */

/** `${DSH_COMPAT_DIR:-$DSH_HOME:-$DSH_HOME}`（§5 / RD-8） */
function statusRoot() {
	return process.env.DSH_COMPAT_DIR || join(process.env.DSH_HOME || join(homedir(), ".dsh"), "plugin-data", "host-compat");
}
/** §5 汇总：`<root>/compat-status.json`（0600） */
function statusPath() {
	return join(statusRoot(), "compat-status.json");
}

/** 左栏入口等界面偏好（计划书 d.3）：独立 ui.json，只写本插件自有数据。 */
const UI_FILE = process.env.DSH_HOST_COMPAT_UI_FILE || join(statusRoot(), "ui.json");
const UI_DEFAULTS = Object.freeze({ sidebarEntry: false });
/** 0.1.13 适配开关（按宿主版本门控；0.1.48 起 0.2.2-rc.5、0.3.0-rc.1、0.3.0-rc.2 同为已适配宿主；
 *  0.1.54 起追加 0.4.0-rc.1，升级后两项默认值保持不变 = 不改用户可感知默认值）。 */
const ADAPTED_HOSTS = Object.freeze(["0.2.2-rc.5", "0.3.0-rc.1", "0.3.0-rc.2", "0.4.0-rc.1"]);
const ADAPT_KEYS = Object.freeze(["anchorFix", "teamDefault"]);
/** 三态：true/false = 用户显式选择；null = 跟随宿主版本默认 */
function normalizeAdapt(raw) {
	const out = {};
	for (const key of ADAPT_KEYS) out[key] = typeof raw?.[key] === "boolean" ? raw[key] : null;
	return out;
}
function normalizeUi(raw) { return { sidebarEntry: raw?.sidebarEntry === true, ...normalizeAdapt(raw), assistant: normalizeAssistant(raw?.assistant) }; }
function readUiPrefs() {
	const r = readStateDoc(STATE_KEYS.ui, null);
	if (r.ok) return normalizeUi(r.found ? r.value : null);
	try { return normalizeUi(JSON.parse(readFileSync(UI_FILE, "utf8"))); } catch { return normalizeUi(null); }
}

/* ------------------------------------------------------------------ 0.1.17 助手模式（B 线）配置与清单 */

/**
 * 助手模式配置：ui.json 的 assistant 键，与 lib/assistant-guard.js 共用同一份文件与规范化规则。
 *   enabled: 总开关；关闭 ⇒ assistant preset 会话不做任何额外屏蔽（功能不动作）。
 *   allowed: 显式手动开启的包名（缺省空数组 ⇒ 全部非官方插件默认屏蔽；新装插件也自动落回屏蔽）。
 */
function readAssistantPrefs() {
	const r = readStateDoc(STATE_KEYS.ui, null);
	if (r.ok) return normalizeAssistant(r.found ? r.value?.assistant : null);
	try { return normalizeAssistant(JSON.parse(readFileSync(UI_FILE, "utf8"))?.assistant); } catch { return normalizeAssistant(null); }
}

/** 读预设作用域限制插件写出的诊断文件（lib/assistant-guard.js 写；缺省 null）。 */
function readGuardState() {
	const r = readStateDoc(STATE_KEYS.guard, null);
	if (r.ok) return r.found ? r.value : null;
	return readJsonFileSafe(join(statusRoot(), "assistant-guard.json"));
}

/** assistant.get / assistant.set 的统一载荷（配置 + 清单 + 生效读数；只读）。 */
function assistantPayload() {
	const cfg = readAssistantPrefs();
	const catalog = readPluginCatalog({ rootCtx, fallbackStatus: buildStatus, force: true });
	const plugins = catalog.plugins.map((p) => ({
		...p,
		// blocked = 该插件当前的屏蔽配置（与总开关无关；总开关关闭时另由 enabled=false 表达「不动作」）
		blocked: p.supported ? !cfg.allowed.includes(p.id) : true,
		canToggle: p.supported === true
	}));
	const blockedRows = plugins.filter((p) => p.blocked === true);
	const toolsBlocked = blockedRows.reduce((n, p) => n + (p.toolCount || 0), 0);
	// MCP 工具面（非插件）：从限制器诊断的 knownTools 推导 server 分组；与插件同口径，默认整体屏蔽、可逐组开启。
	const guard = readGuardState();
	const knownToolNames = Array.isArray(guard?.knownTools) ? guard.knownTools : [];
	const mcpGroups = deriveMcpGroups(knownToolNames).map((g) => ({
		id: g.id,
		server: g.server,
		title: g.title,
		tools: g.tools,
		toolCount: g.tools.length,
		blocked: !cfg.allowed.includes(g.id),
		canToggle: true
	}));
	const mcpBlockedRows = mcpGroups.filter((g) => g.blocked === true);
	const mcpToolsTotal = mcpGroups.reduce((n, g) => n + g.toolCount, 0);
	const mcpToolsBlocked = mcpBlockedRows.reduce((n, g) => n + g.toolCount, 0);
	// 宿主内建工具：白名单外、且不属于插件映射/MCP 分组的宿主工具（团队任务板/子 agent/队列/定时/目标等）
	const allowSet = new Set(HOST_ALLOW_TOOLS);
	const mappedToolSet = new Set(Object.values(ASSISTANT_TOOL_MAP).flat());
	const mcpToolSet = new Set(mcpGroups.flatMap((g) => g.tools));
	const hostOnly = knownToolNames.filter((n) => !allowSet.has(n) && !mappedToolSet.has(n) && !mcpToolSet.has(n));
	const host = {
		title: "宿主内建工具（问答助手不需要）",
		toolCount: hostOnly.length,
		blocked: true,
		canToggle: false,
		sample: hostOnly.slice(0, 12),
		allow: [...HOST_ALLOW_TOOLS]
	};
	return {
		assistant: cfg,
		enabled: cfg.enabled,
		plugins,
		host,
		mcp: {
			groups: mcpGroups,
			summary: {
				total: mcpGroups.length,
				blocked: mcpBlockedRows.length,
				allowed: mcpGroups.filter((g) => !g.blocked).length,
				toolsTotal: mcpToolsTotal,
				toolsBlocked: mcpToolsBlocked
			}
		},
		summary: {
			total: plugins.length,
			supported: plugins.filter((p) => p.supported).length,
			unsupported: plugins.filter((p) => !p.supported).length,
			blocked: blockedRows.length,
			allowed: plugins.filter((p) => p.supported && !p.blocked).length,
			toolsBlocked
		},
		catalog: { source: catalog.source, error: catalog.error, at: catalog.at, profileDir: catalog.profileDir || "" },
		mapping: catalog.mapping,
		guard,
		hostVersion: (() => { try { return String(hostInfo()?.version ?? ""); } catch { return ""; } })(),
		version: VERSION
	};
}

/** 宿主版本是否在已适配清单内（当前认 0.2.2-rc.5、0.3.0-rc.1、0.3.0-rc.2、0.4.0-rc.1）。 */
function hostVersionMatched(version) {
	const v = String(version ?? "").trim().replace(/^v/i, "");
	return ADAPTED_HOSTS.includes(v);
}
/** 版本门控的默认值 + 生效值（ui.get/ui.set 与运行时钩子共用同一口径）。 */
function adaptFlags() {
	let version = "";
	try { version = String(hostInfo()?.version ?? ""); } catch { version = ""; }
	const matched = hostVersionMatched(version);
	const prefs = readUiPrefs();
	const ui = { sidebarEntry: prefs.sidebarEntry };
	const stored = {};
	const defaults = {};
	for (const key of ADAPT_KEYS) {
		stored[key] = typeof prefs[key] === "boolean" ? prefs[key] : null;
		defaults[key] = matched;
		ui[key] = typeof prefs[key] === "boolean" ? prefs[key] : matched;
	}
	return { ui, stored, defaults, hostVersion: version, versionMatched: matched };
}
function writeUiPrefsSync(patch) {
	const next = normalizeUi({ ...readUiPrefs(), ...(patch || {}) });
	const w = writeStateDoc(STATE_KEYS.ui, next);
	if (!w.ok && w.mode === "sqlite") return { ok: false, error: { code: "internal", message: `ui 写库失败: ${String(w.error ?? "未知原因")}` } };
	try {
		mkdirSync(dirname(UI_FILE), { recursive: true });
		const tmp = `${UI_FILE}.tmp`;
		writeFileSync(tmp, JSON.stringify(next, null, 2));
		renameSync(tmp, UI_FILE);
		return { ok: true, ui: next };
	} catch (err) {
		if (w.ok) return { ok: true, ui: next }; // SQLite 真源已落盘；兼容镜像写失败不影响真源
		return { ok: false, error: { code: "internal", message: `ui 写盘失败: ${String(err?.message ?? err)}` } };
	}
}

/** §5 分片目录：`<root>/compat-status.d/<pluginId>.json` */
function shardDir() {
	return join(statusRoot(), "compat-status.d");
}
/** pluginId → 安全文件名（防路径穿越；契约只约定目录，未约定字符集） */
function safeId(id) {
	return String(id).replace(/[^A-Za-z0-9._@-]/g, "_").slice(0, 120) || "unknown";
}
function shardPath(id) {
	return join(shardDir(), `${safeId(id)}.json`);
}

/** 原子写 + 0600（失败抛错，由调用方决定是否降级为内存态） */
function writeJson0600(file, value) {
	mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
	const tmp = `${file}.tmp-${process.pid}`;
	writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
	try {
		chmodSync(tmp, 0o600);
	} catch {
		/* 某些文件系统不支持 chmod → 忽略（mode 已在 writeFileSync 生效） */
	}
	renameSync(tmp, file);
	try {
		chmodSync(file, 0o600);
	} catch {
		/* 同上 */
	}
}

/* ------------------------------------------------------------------ §5 分片读写 + 聚合 */

const asStringArray = (value) => (Array.isArray(value) ? value.filter((v) => typeof v === "string" && v) : []);
const asString = (value) => (typeof value === "string" ? value : "");

/** 状态取值：非法/缺失时**由 missing/blocked 推导**（等价于 §4.9 的判定规则，绝不凭空默认 OK） */
function normalizeState(value, missing = [], blocked = []) {
	if (value === "OK" || value === "DEGRADED" || value === "BLOCKED") return value;
	if (blocked.length) return "BLOCKED";
	if (missing.length) return "DEGRADED";
	return value === undefined || value === null ? "OK" : "DEGRADED"; // 非法值 ⇒ 按降级处置（fail-safe）
}

/**
 * 规范化一条插件记录。
 * **分片文件形状（RD-15 冻结，8 键）**：`{schema,id,version,state,missing,blocked,note,probedAt}`
 *   = §5 `plugins[]` 的一条（6 键）+ `probedAt`（汇总 `probedAt` 的来源）+ `schema`
 *   （与汇总同版本号，供 C 线"缺 host-compat 时自写分片"逐字段复刻）。
 * 汇总里只映射 §5 的 6 键（见 `buildStatus()`），故 `schema`/`probedAt` **不会**泄漏进 `compat-status.json`。
 */
function normalizeEntry(raw) {
	const missing = asStringArray(raw?.missing);
	const blocked = asStringArray(raw?.blocked);
	return {
		schema: 1,
		id: asString(raw?.id),
		version: asString(raw?.version),
		state: normalizeState(raw?.state, missing, blocked),
		missing,
		blocked,
		note: asString(raw?.note),
		probedAt: typeof raw?.probedAt === "string" && raw.probedAt ? raw.probedAt : null
	};
}

/** 读全部分片（盘上 → 内存覆盖：内存至少与盘一样新）。坏分片跳过，绝不 throw。 */
function readShards() {
	const byId = new Map();
	const fromStore = readShardMap();
	if (fromStore.ok) {
		for (const [id, raw] of Object.entries(fromStore.shards)) {
			const normalized = normalizeEntry({ ...raw, id: asString(raw?.id) || id });
			if (normalized.id) byId.set(normalized.id, normalized);
		}
	} else {
		/* 降级（helper 缺失/坏库）：退回旧分片目录 + 内存态 */
		try {
			const dir = shardDir();
			if (existsSync(dir)) {
				for (const entry of readdirSync(dir)) {
					if (!entry.endsWith(".json")) continue;
					try {
						const raw = JSON.parse(readFileSync(join(dir, entry), "utf8"));
						const normalized = normalizeEntry({ ...raw, id: asString(raw?.id) || entry.slice(0, -5) });
						if (normalized.id) byId.set(normalized.id, normalized);
					} catch {
						/* 坏分片 → 跳过（不因单个分片拖垮面板） */
					}
				}
			}
		} catch {
			/* 目录不可读 → 只用内存态 */
		}
	}
	for (const [id, entry] of memShards) byId.set(id, entry);
	return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** dismiss 记录：内存优先（本进程刚写过），其次盘上（§5 `dismiss`） */
function readDismiss() {
	if (memDismiss) return memDismiss;
	const fromStore = readStateDoc(STATE_KEYS.dismiss, null);
	if (fromStore.ok) {
		const dismiss = fromStore.found ? fromStore.value : null;
		if (dismiss && typeof dismiss === "object") {
			return {
				hostVersion: asString(dismiss.hostVersion),
				capabilitySignature: asString(dismiss.capabilitySignature),
				at: asString(dismiss.at)
			};
		}
		return null;
	}
	try {
		const raw = JSON.parse(readFileSync(statusPath(), "utf8"));
		const dismiss = raw?.dismiss;
		if (dismiss && typeof dismiss === "object") {
			return {
				hostVersion: asString(dismiss.hostVersion),
				capabilitySignature: asString(dismiss.capabilitySignature),
				at: asString(dismiss.at)
			};
		}
	} catch {
		/* 无文件 / 坏 JSON → null */
	}
	return null;
}

/** 全域最坏者（§5 `state`） */
/** ★`#A60`：第三态（未参与探测／被版本门停用）**只进面板列表、不抬聚合 state** ——
 *  否则每会话都会注入 compat 横幅（噪声）；面板侧照旧按 `state !== "OK"` 计数与着色。 */
const NON_AGGREGATING_STATES = new Set(["NOT-INSTRUMENTED", "DISABLED-BY-PREFLIGHT"]);
function worstState(plugins) {
	let worst = "OK";
	for (const plugin of plugins) {
		if (NON_AGGREGATING_STATES.has(plugin.state)) continue;
		if ((STATE_RANK[plugin.state] ?? 1) > (STATE_RANK[worst] ?? 0)) worst = plugin.state;
	}
	return worst;
}

/**
 * `capabilitySignature` = **两段**排序串的 sha256 **前 16 位**（§5，D2；**RD-16 增补**）：
 *   ① 既有段 ＝ 全域 `missing`/`blocked` **去重 → 字典序 → 逗号连接**
 *   ② **新增段** ＝ **全插件 `id@version` → 字典序 → 逗号连接**（批 14，用户 2026-10-17 签）
 *   两段以 `|` 连接后取 UTF-8 sha256 前 16 位；两段皆空（无分片且无缺失键）则等价旧口径（对空串取摘要）。
 *
 * **为什么要加 ②（目的与背景，`§g`）**：旧口径只在 `missing∪blocked` 变化时变 ⇒ **全 OK 时签名恒为空串 sha256**
 * （生产盘上 `dismiss.capabilitySignature = sha256:e3b0c44298fc1c14` 即此），一旦用户 `dismiss` 过，
 * **此后任何版本的降级都永久静默**（`#74` 用户实测「我没关闭却显示已关闭」的同族）。并入插件版本后：
 * **任一插件升版 ⇒ 签名变 ⇒ `dismiss` 失配 ⇒ 真降级时重新提示**；版本不变 ⇒ 签名不变 ⇒ 仍静默（负控）。
 * 禁项（同批硬口径）：**不改 §3 键集**（`missing[]` 仍只收 §3 服务端能力键）、**不改 §8 注入条件**、
 * **不改 `dismiss` 数据结构**（`{hostVersion, capabilitySignature, at}`）。
 */
function capabilitySignature(plugins) {
	const keys = new Set();
	for (const plugin of plugins) {
		for (const key of plugin.missing) keys.add(key);
		for (const key of plugin.blocked) keys.add(key);
	}
	const keyPart = [...keys].sort().join(",");
	// ② 全插件身份段：`id@version`（id 必非空；version 缺失按空串，仍确定性）
	const verPart = plugins.map((plugin) => `${plugin.id}@${plugin.version || ""}`).sort().join(",");
	const joined = `${keyPart}|${verPart}`;
	return `sha256:${createHash("sha256").update(joined, "utf8").digest("hex").slice(0, 16)}`;
}

/** dismiss 记忆键：`hostVersion + capabilitySignature`（§8：任一变化 ⇒ 视为新事件） */
const dismissKey = (hostVersion, signature) => `${hostVersion}\u0000${signature}`;

/**
 * 组装 §5 完整对象（RPC `status` 的 value）。
 * 额外含 `capabilitySignature`（**追加字段，已提契约变更申请 A-1**）：§5 没有当前签名的落点，
 * 而 §8 的 dismiss 按钮必须回传"用户看到的那个签名"。落盘文件**不含**该字段（严格 §5）。
 */
/** ★`#A60` 步1：已装但**未参与** host-compat 探测的插件 ⇒ 面板必须如实列出（第三态）。
 *  来源 = 生产 profile 的 node_modules（只认声明了 `dsh` 的包）∪ loader 里指向该目录的条目；
 *  状态取 loader 的 `disabled`：true ⇒ `DISABLED-BY-PREFLIGHT`，否则 `NOT-INSTRUMENTED`。
 *  **禁**把"没检查"当"检查通过"（`ENV §一.6②`）。 */
/* ★`#A64` 步2：`unprobedPluginRows` 的**目录扫描**是整个 `status` 里唯一的常数级 I/O
 *  （`readdirSync` ＋ 逐包 `readFileSync(package.json)`），原先**每次 status 都重扫**。
 *  实测：`POST /api/host-compat/status` 冷 30.3ms／温 14.7ms（`#A63` curl），而客户端在**每次切会话**时都会打一发
 *  ⇒ 会话切换的固定开销里我方占一项本可省的常数成本。改为进程级缓存（TTL 60s，key = node_modules 路径），
 *  命中期只重做**廉价的 loader 状态合并**（`loader.entries()` 是内存遍历）。禁把"缓存"做成"永不刷新"：
 *  TTL 到期即重扫；`knownIds` 变化不影响本缓存（缓存的是"已装且声明 dsh 的包清单"，与分片无关）。 */
const PROBE_SCAN_TTL_MS = 60000;
let probeScanCache = { at: 0, nm: "", installed: null };
function scanInstalledDshPackages(nm) {
	const now = Date.now();
	if (probeScanCache.installed && probeScanCache.nm === nm && now - probeScanCache.at < PROBE_SCAN_TTL_MS) {
		return probeScanCache.installed;
	}
	const installed = new Map();
	try {
		const dirs = [];
		for (const name of readdirSync(nm)) {
			if (name.startsWith(".")) continue;
			if (name.startsWith("@")) {
				try { for (const sub of readdirSync(join(nm, name))) dirs.push(`${name}/${sub}`); } catch { /* 忽略 */ }
			} else dirs.push(name);
		}
		for (const id of dirs) {
			try {
				const pkg = JSON.parse(readFileSync(join(nm, id, "package.json"), "utf8"));
				if (!pkg || typeof pkg !== "object" || pkg.dsh === undefined) continue;
				installed.set(id, { version: pkg.version || "unknown", bundle: !!(pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch) });
			} catch { /* 非包目录 / 读不到 ⇒ 跳过 */ }
		}
	} catch { /* 目录不可读 ⇒ 空集 */ }
	probeScanCache = { at: now, nm, installed };
	return installed;
}

function unprobedPluginRows(knownIds) {
	const rows = [];
	try {
		const profileDir = join(process.env.DSH_HOME || join(homedir(), ".dsh"), "profiles", "web");
		const nm = join(profileDir, "node_modules");
		// ① node_modules 里声明了 dsh 的包（★`#A64`：常数级扫描走缓存）
		const installedAll = scanInstalledDshPackages(nm);
		const installed = new Map();
		// ★`#A60`：分片 id 是**短名**（`dsh-cost-guard`），包名带 scope（`@deepseek-ai/dsh-cost-guard`）
		//   ⇒ 用 **basename** 对撞，否则会把已参与探测的 8 件重复列一遍。
		for (const [id, meta] of installedAll) {
			const base = String(id).split("/").pop();
			if (knownIds.has(id) || knownIds.has(base)) continue;
			installed.set(id, meta);
		}
		// ② loader 状态：disabled（被版本门停用）／loaded（有 active 条目）—— 用于区分"未参与探测""未加载""共享库"
		let disabled = new Set();
		let loaded = new Set();
		try {
			const loader = rootCtx?.get?.("loader", false);
			if (loader && typeof loader.entries === "function") {
				for (const e of loader.entries()) {
					const n = e?.options?.name;
					if (typeof n !== "string" || !n) continue;
					if (e?.disabled === true) disabled.add(n);
					else loaded.add(n);
				}
			}
		} catch { disabled = new Set(); loaded = new Set(); }
		for (const [id, meta] of installed) {
			const short = String(id).split("/").pop();
			const off = disabled.has(id) || disabled.has(short);
			const isLoaded = loaded.has(id) || loaded.has(short);
			const isLib = meta.bundle !== true;   // 无 dsh.bundle.patch ⇒ 共享库/非插件：不参与适配判定
			let state, note, kind;
			if (off) {
				state = "DISABLED-BY-PREFLIGHT"; kind = "plugin";
				note = "被 0.2.2 profile 兼容 preflight 停用（版本门；原文见 dsh 启动 stderr `disabling profile plugin`）⇒ 未运行、未自评";
			} else if (isLib) {
				state = "NOT-INSTRUMENTED"; kind = "lib";
				note = "共享库/非插件（package.json 无 dsh.bundle.patch）⇒ 不参与适配判定";
			} else if (!isLoaded) {
				state = "NOT-INSTRUMENTED"; kind = "not-loaded";
				note = "已装但当前未加载（不在 profile bundles 或未生效，如故意停用）⇒ 不判定健康";
			} else {
				state = "NOT-INSTRUMENTED"; kind = "plugin";
				note = "未参与 host-compat 能力探测（无自评分片）⇒ **状态未知，不等于 OK**";
			}
			rows.push({ id, version: meta.version, state, missing: [], blocked: [], note, kind });
		}
	} catch { /* 目录不可读 ⇒ 只回已知项 */ }
	return rows;
}

/* ★`#A64` 步3（用户令「先解决面板假绿」）：**面板与 loader 同源**。
 *  背景：`#A63` 现读发现 `bg-image` 在 `plugin_manager` 是 `fiberPhase:"failed"`
 *  （诊断 `cannot get property "webServer" without inject`），而 host-compat 面板仍报 **OK** ——
 *  因为旧实现只认 `entry.disabled`（preflight 停用），**不认 fiber 失败** ⇒ 假 OK，违 `ENV §一.6②`。
 *  ⇒ 现读 `loader.entries()[].fiber.state`（cordis 跨包 const enum：0 pending／1 loading／2 active／
 *  3 failed／4 disposed／5 unloading），**非 active 一律不得报 OK**：failed ⇒ `BLOCKED`（跑不起来，
 *  与"能力缺失被拦"同档，客户端既有红点/横幅规则可直接复用），pending/loading ⇒ `DEGRADED`。
 *  诊断原文：cordis 的失败原因要 `await fiber.await()` 才拿到（同步 API 没有），故后台惰性补采一次，
 *  写进 `fiberDiag` 供下一次 status 带上（**不阻塞 status**，也不伪造：拿不到就如实写"待补采"）。 */
const FIBER_PHASE = { 0: "pending", 1: "loading", 2: "active", 3: "failed", 4: null, 5: "unloading" };
const fiberDiag = new Map();
let fiberDiagScanAt = 0;
function loaderEntryPhases() {
	const map = new Map();
	try {
		const loader = rootCtx?.get?.("loader", false);
		if (!loader || typeof loader.entries !== "function") return map;
		for (const e of loader.entries()) {
			const n = e?.options?.name;
			if (typeof n !== "string" || !n) continue;
			const st = typeof e?.fiber?.state === "number" ? e.fiber.state : null;
			const rec = { phase: st === null ? null : FIBER_PHASE[st], state: st, fiber: e?.fiber, disabled: e?.disabled === true, name: n };
			map.set(n, rec);
			// ★`#A64` 修正：分片/未探测行的 id 是**短名**（`dsh-bg-image`），loader 的 `options.name` 是**全名**
			//   （`@deepseek-ai/dsh-bg-image`）⇒ 只按全名查会 miss（实测 `loaderPhase:null`）。双向都建键。
			const short = String(n).split("/").pop();
			if (short && !map.has(short)) map.set(short, rec);
		}
	} catch { /* 取不到 loader ⇒ 空表（保持分片原值，不臆造） */ }
	return map;
}
function refreshFiberDiags(entries) {
	const now = Date.now();
	if (now - fiberDiagScanAt < 5000) return;
	fiberDiagScanAt = now;
	for (const [name, meta] of entries) {
		if (meta.state !== 3 || fiberDiag.has(name)) continue;
		try {
			Promise.resolve(meta.fiber?.await?.()).then(() => { fiberDiag.set(name, "（fiber 已恢复，无异常）"); },
				(err) => { fiberDiag.set(name, String(err?.message ?? err).slice(0, 300)); });
		} catch (err) { fiberDiag.set(name, String(err?.message ?? err).slice(0, 300)); }
	}
}

function buildStatus() {
	const info = hostInfo();
	const plugins = readShards();
	for (const plugin of plugins) { if (!plugin.kind) plugin.kind = "plugin"; }
	let probedAt = null;
	for (const plugin of plugins) if (plugin.probedAt && (!probedAt || plugin.probedAt > probedAt)) probedAt = plugin.probedAt;
	// ★`#A60`：**分片存在但条目被 loader 停用** ⇒ 不得沿用旧分片冒充 OK（否则是"陈分片假绿"）
	try {
		const loader0 = rootCtx?.get?.("loader", false);
		if (loader0 && typeof loader0.entries === "function") {
			const off = new Set();
			for (const e of loader0.entries()) {
				const n = e?.options?.name;
				if (typeof n === "string" && n && e?.disabled === true) { off.add(n); off.add(n.split("/").pop()); }
			}
			for (const p of plugins) {
				if (off.has(p.id) || off.has(String(p.id).split("/").pop())) {
					p.state = "DISABLED-BY-PREFLIGHT";
					p.note = "被 0.2.2 profile 兼容 preflight 停用（版本门）⇒ 分片为历史读数，**不代表当前在跑**";
				}
			}
		}
	} catch { /* 取不到 loader ⇒ 保持分片原值 */ }

	// ★`#A60`：把"已装但未参与探测"的插件并入（第三态），并整体排序
	const _known = new Set(plugins.map((p) => p.id));
	const _extras = unprobedPluginRows(_known);
	const _all = [...plugins, ..._extras].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

	// ★`#A64` 步3：**loader 相位并入**（同一真源 ⇒ 禁假绿）。非 active 一律不得报 OK：
	//   failed ⇒ `BLOCKED`（跑不起来）｜pending/loading ⇒ `DEGRADED`（没跑起来，别当跑通）。
	const _phases = loaderEntryPhases();
	refreshFiberDiags(_phases);
	const _phaseOf = (id) => {
		const k = String(id);
		return _phases.get(k) ?? _phases.get(k.split("/").pop()) ?? null;
	};
	// ★`#A64`：**失败即隐身**也要堵 —— 无分片、package.json 又没声明 `dsh` 的插件（实测 `dsh-bing-wallpaper`）
	//   原本既不进分片行也不进未探测行 ⇒ 面板 16 行里根本没有它。凡 loader 里**非 active 且未停用**的条目，
	//   一律补进面板（failed ⇒ BLOCKED / pending|loading ⇒ DEGRADED），确保「跑不起来」不可能被面板藏掉。
	const _seenKeys = new Set();
	for (const p of _all) { _seenKeys.add(String(p.id)); _seenKeys.add(String(p.id).split("/").pop()); }
	const _ghosts = [];
	// 同一 loader entry/fiber 在 `_phases` 里同时有全名与短名两个键（同值引用）；按记录对象去重，
	// 保证一条失败只补 1 行，全名/短名不重复计数。首行仍取全名，保持既有行 id 语义。
	const _ghostSeen = new Set();
	for (const [nm2, ph] of _phases) {
		if (!ph || !ph.phase || ph.phase === "active" || ph.disabled) continue;
		if (_ghostSeen.has(ph)) continue;
		_ghostSeen.add(ph);
		const short2 = String(nm2).split("/").pop();
		if (_seenKeys.has(String(nm2)) || _seenKeys.has(short2)) continue;
		const diag2 = [...fiberDiag.entries()].find(([n]) => n === nm2 || n === short2)?.[1];
		_ghosts.push({
			id: nm2,
			version: "unknown",
			kind: "plugin",
			state: ph.phase === "failed" ? "BLOCKED" : "DEGRADED",
			missing: [],
			blocked: [],
			note: `loader fiber ${ph.phase}（未 active；面板与 loader 同源）${diag2 ? `：${diag2}` : ""}`,
			loaderPhase: ph.phase
		});
	}
	const _all2 = _all.map((plugin) => {
		const ph = _phaseOf(plugin.id);
		let state = plugin.state;
		let note = plugin.note;
		if (ph && ph.phase && ph.phase !== "active" && state !== "BLOCKED") {
			const diag = [...fiberDiag.entries()].find(([n]) => n === String(plugin.id) || n === String(plugin.id).split("/").pop())?.[1];
			if (ph.phase === "failed") {
				state = "BLOCKED";
				note = `loader fiber failed（面板与 loader 同源：source=loader.entries().fiber.state=3）${diag ? `：${diag}` : "：诊断原文待补采（下一次 status 带上）"}`;
			} else if (state === "OK") {
				state = "DEGRADED";
				note = `loader fiber ${ph.phase}（未 active；面板与 loader 同源）`;
			}
		}
		return { ...plugin, state, note, loaderPhase: ph ? ph.phase : null };
	});
	const _all3 = [..._all2, ..._ghosts].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	return {
		schema: 1,
		host: { version: info.version, detectedAt: info.detectedAt },
		probedAt,
		state: (selfIssues.length && worstState(_all3) === "OK") ? "DEGRADED" : worstState(_all3),
		plugins: _all3.map((plugin) => ({
			id: plugin.id,
			version: plugin.version,
			kind: plugin.kind || "plugin",
			state: plugin.state,
			missing: plugin.missing,
			blocked: plugin.blocked,
			note: plugin.note,
			loaderPhase: plugin.loaderPhase
		})),
		dismiss: readDismiss(),
		// ★`ENV §一.7④`"端点注册表必须可见可查"：把注册表**进面板数据**（原仅服务级可查 ⇒ 缺口）
		endpoints: (() => { try { return listEndpoints(); } catch (e) { return null; } })(),
		// ★0.1.25 additive：注册自愈读数（代数/收养端点/恢复路由；判据与排障用）
		bus: (() => { try { return busStats(); } catch (e) { return null; } })(),
		// ★自检异常（如实上屏，不静默）
		issues: selfIssues.slice(),
		capabilitySignature: capabilitySignature(plugins),
		// ★0.1.56 additive：聚合镜像自愈读数（missing/changed 自愈次数、最近错误）
		mirror: mirrorSnapshot()
	};
}

/** 严格 §5 六键兼容镜像（不把 status 的追加字段写进文件） */
function aggregateMirror(status) {
	return {
		schema: status.schema,
		host: status.host,
		probedAt: status.probedAt,
		state: status.state,
		plugins: status.plugins,
		dismiss: status.dismiss
	};
}

/** 镜像对撞：`host.detectedAt` 每次 hostInfo 重探会变，但它不是适配状态；仅此变化不重写镜像。 */
function mirrorEquivalent(existing, mirror) {
	if (!existing || typeof existing !== "object" || Array.isArray(existing)) return false;
	const strip = (value) => {
		if (!value || typeof value !== "object") return value;
		const host = value.host && typeof value.host === "object" ? { ...value.host } : value.host;
		if (host && typeof host === "object") delete host.detectedAt;
		return { ...value, host };
	};
	return JSON.stringify(strip(existing)) === JSON.stringify(strip(mirror));
}

/**
 * 把当前聚合写回 §5 汇总文件（单写者：只有本包写）。
 * 与盘上镜像逐字段对撞：相同则不写（防写风暴）；写失败记录 mirrorState 并抛错，
 * 由 report/dismiss 既有路径降级为内存态，读端自愈路径自行捕获（不抛）。
 */
function persistAggregate(opts = {}) {
	const reason = opts.reason || "report";
	const writeDismiss = opts.writeDismiss !== false;
	const status = opts.status || buildStatus();
	if (writeDismiss && status.dismiss) {
		const sig = JSON.stringify(status.dismiss);
		if (sig !== lastPersistedDismiss) {
			const w = writeStateDoc(STATE_KEYS.dismiss, status.dismiss);
			if (!w.ok && w.mode === "sqlite") throw new Error(`dismiss 写库失败: ${String(w.error ?? "未知原因")}`);
			lastPersistedDismiss = sig;
		}
	}
	const mirror = aggregateMirror(status);
	const existing = readJsonFileSafe(statusPath());
	if (existing && mirrorEquivalent(existing, mirror)) {
		mirrorState = { ...mirrorState, ok: true, checkedAt: nowIso(), lastError: "" };
		return { ok: true, changed: false, status };
	}
	try {
		writeJson0600(statusPath(), mirror);
		mirrorState = {
			ok: true,
			writes: mirrorState.writes + 1,
			writtenAt: nowIso(),
			checkedAt: nowIso(),
			lastReason: reason,
			lastError: ""
		};
		return { ok: true, changed: true, status };
	} catch (err) {
		mirrorState = { ...mirrorState, ok: false, checkedAt: nowIso(), lastReason: reason, lastError: String(err?.message ?? err) };
		warn(`聚合镜像写入失败（${reason}）: ${String(err?.message ?? err)}`);
		throw err;
	}
}

/** 读端/后台刷新：重建或补齐镜像；写失败只记录，不向调用方抛。 */
function selfHealAggregate(status, reason) {
	try {
		return persistAggregate({ reason, status, writeDismiss: false });
	} catch {
		return { ok: false, changed: false, status };
	}
}

/** 后台刷新（事件/TTL/启动稳定）：同状态不写；异常吞掉并留下 mirrorState 读数。 */
function refreshAggregateSafe(reason) {
	lastRefreshAt = Date.now();
	try {
		return selfHealAggregate(buildStatus(), reason);
	} catch (err) {
		mirrorState = { ...mirrorState, ok: false, checkedAt: nowIso(), lastReason: reason, lastError: String(err?.message ?? err) };
		warn(`聚合刷新异常（${reason}）: ${String(err?.message ?? err)}`);
		return { ok: false, changed: false };
	}
}

/** 加载器是否已稳定（已知条目均非 pending/loading，或被停用）。取不到 loader ⇒ 视为稳定。 */
function loaderStable() {
	try {
		const loader = rootCtx?.get?.("loader", false);
		if (!loader || typeof loader.entries !== "function") return true;
		const phases = loaderEntryPhases();
		const seen = new Set();
		for (const ph of phases.values()) {
			if (!ph || seen.has(ph)) continue;
			seen.add(ph);
			if (ph.disabled) continue;
			// 条目还没建出 fiber（仍在 import）也属未稳定；已 dispose（state=4）不算。
			if (ph.state === null || ph.phase === "pending" || ph.phase === "loading") return false;
		}
		return true;
	} catch {
		return true;
	}
}

/** 事件刷新：去抖（合并突发）+ 最小间隔限频；状态未变由 persistAggregate 对撞跳过。 */
function scheduleRefresh(reason = "event", delay = REFRESH_DEBOUNCE_MS) {
	if (refreshTimer) return;
	const fire = () => {
		refreshTimer = null;
		const wait = Math.max(0, REFRESH_MIN_INTERVAL_MS - (Date.now() - lastRefreshAt));
		if (wait > 0) {
			refreshTimer = setTimeout(fire, wait);
			refreshTimer.unref?.();
			return;
		}
		refreshAggregateSafe(reason);
	};
	refreshTimer = setTimeout(fire, Math.max(0, delay));
	refreshTimer.unref?.();
}

function stopDynamicRefresh() {
	if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
	if (bootTimer) { clearTimeout(bootTimer); bootTimer = null; }
	if (ttlTimer) { clearInterval(ttlTimer); ttlTimer = null; }
	refreshRun = null;
}

/** 启动后等 loader 稳定补写一次；运行期事件/ TTL 刷新；卸载时按世代清理定时器。 */
function startDynamicRefresh(ctx) {
	stopDynamicRefresh();
	const token = {};
	refreshRun = token;
	const active = () => refreshRun === token;
	const onEvent = () => { if (active()) scheduleRefresh("loader-event"); };
	for (const ev of ["internal/status", "internal/plugin", "loader/entry-init", "loader/partial-dispose"]) {
		try { ctx.on(ev, onEvent, { global: true }); } catch { /* 旧宿主/桩无该事件 ⇒ 忽略 */ }
	}
	const startedAt = Date.now();
	const poll = () => {
		if (!active()) return;
		const stable = loaderStable();
		if (stable || Date.now() - startedAt >= BOOT_STABLE_TIMEOUT_MS) {
			bootTimer = null;
			refreshAggregateSafe(stable ? "boot-stable" : "boot-timeout");
			return;
		}
		bootTimer = setTimeout(poll, BOOT_STABLE_POLL_MS);
		bootTimer.unref?.();
	};
	bootTimer = setTimeout(poll, Math.min(BOOT_STABLE_POLL_MS, BOOT_STABLE_TIMEOUT_MS));
	bootTimer.unref?.();
	if (REFRESH_TTL_MS > 0) {
		ttlTimer = setInterval(() => { if (active()) refreshAggregateSafe("ttl"); }, REFRESH_TTL_MS);
		ttlTimer.unref?.();
	}
	try {
		ctx.effect?.(() => () => { if (active()) stopDynamicRefresh(); });
	} catch { /* 旧宿主无 effect ⇒ 定时器已 unref，不阻进程退出 */ }
}

/* ------------------------------------------------------------------ §4.10 report */

/**
 * §4.10 `report(result)` → `void`
 *
 * 入参 = §4.9 的返回 + 元信息：`{state, missing, blocked, notes?, id|pluginId, version|pluginVersion, note?}`。
 * 行为：**自己写分片**（`compat-status.d/<id>.json`，形状见 `normalizeEntry`：RD-15 的 8 键）
 * + 触发汇总（`compat-status.json`，严格 §5 六键）。
 * 本函数**不依赖任何"另一个 host-compat 实例"**（即使插件面没被装配，动态 import 本文件即可用）。
 * 写失败 ⇒ **静默降级为只用内存态**（§5）。永不 throw。
 */
export function report(result) {
	try {
		const id = asString(result?.id) || asString(result?.pluginId);
		if (!id) {
			warn("report() 缺少 id/pluginId → 无法定位分片，已忽略");
			return;
		}
		const entry = normalizeEntry({
			id,
			version: asString(result?.version) || asString(result?.pluginVersion),
			state: result?.state,
			missing: result?.missing,
			blocked: result?.blocked,
			note: asString(result?.note) || asString(result?.notes),
			probedAt: nowIso()
		});
		memShards.set(id, entry); // 内存态先落地：后面任何写盘失败都不影响面板读数
		try {
			const w = putShardEntry(entry);
			if (!w.ok && w.mode === "sqlite") throw new Error(`分片写库失败: ${String(w.error ?? "未知原因")}`);
		} catch (err) {
			warn(`分片写库失败 → 只用内存态 (${id}: ${String(err?.message ?? err)})`);
		}
		try {
			writeJson0600(shardPath(id), entry); // 兼容镜像（旧版/取证脚本）
		} catch (err) {
			warn(`分片镜像写入失败 (${id}: ${String(err?.message ?? err)})`);
		}
		try {
			persistAggregate();
		} catch (err) {
			warn(`汇总写入失败 → 只用内存态 (${String(err?.message ?? err)})`);
		}
	} catch (err) {
		warn(`report() 异常已忽略: ${String(err?.message ?? err)}`);
	}
}

/* ------------------------------------------------------------------ 总线端点注册表（P1-1 additive） */

/**
 * 通用端点注册表（契约 §12-21 / ENV 红线 7；2026-09-14 用户拍板「通用端点注册」，**不做专用 case**）。
 *   · 中间件**不认识任何具体消费者**（**禁止**写死 `case "notice/list"` 之类），只做路由；
 *   · **不持有业务数据**（契约 §10.6）：注册表里只有 `name → handler` 函数引用；
 *   · `inject` 保持 `["connection"]` 不变；**不新增 RPC 通道、不新增宿主能力 key**（additive 面）。
 *   · 保留名 `status` / `dismiss`（§6 内置端点）⇒ 注册被拒（`{ok:false, reason:"reserved"}`）。
 */
const RESERVED_ENDPOINTS = Object.freeze(["status", "dismiss", "ui.get", "ui.set", "assistant.get", "assistant.set"]);

/* ★2026-12-07 注册自愈（遗留 196）：总线端点注册表必须**跨模块代际存活**。
 *   背景（2026-12-06 15:23 事故）：host-compat 被原地替换后，模块级 `endpointRegistry` 随旧模块丢弃，
 *   而消费方（notice-banner 6 个端点、bg-image 1 个）用动态 import 拿本包、不在静态依赖图上 ⇒
 *   不被 HMR 连带重载 ⇒ 端点永远回不来（/api/host-compat/* 全 404，直到重启）。
 *   做法：状态挂 globalThis Symbol 单例；新版 apply 时**收养**旧注册表并**补注册 Fetch 路由**，
 *   于是「中间件热重载后消费方端点自动恢复」，无需重启、也无需消费方重注册。
 *   边界：只共享 name→handler 函数引用（契约 §10.6：中间件不持业务数据）；不新增宿主能力 key。 */
const BUS_STATE_KEY = Symbol.for("@ericality/dsh-host-compat/compat-bus/v1");
function busStore() {
	let store = globalThis[BUS_STATE_KEY];
	if (store && typeof store === "object" && store.endpoints instanceof Map) return store;
	store = {
		generation: 0,
		endpoints: new Map(),
		ctx: null,
		adoptedAtApply: 0,
		restoredRoutes: 0,
		lastApplyAt: null
	};
	try {
		Object.defineProperty(globalThis, BUS_STATE_KEY, { value: store, configurable: true, enumerable: false, writable: false });
	} catch { /* 极端沙箱定义失败 ⇒ 退回本代模块状态（功能降级，不抛） */ }
	return store;
}
const busState = busStore();
const endpointRegistry = busState.endpoints;
/** 本代模块注册的 Fetch 路由集合（**每代重置**：代际切换后旧路由已随旧 fiber 回收）。 */
let fetchRouteSet = new Set();

/**
 * 注册一个总线端点（永不 throw）。
 * @param name 端点名（字符串；建议命名空间式，如 `notice/list`）
 * @param handler `(payload) => 结果对象`（handler 抛错由 `rpcHandler` 包成 `io-error`，**不抛到宿主**）
 * @returns `{ok:true}` | `{ok:true, replaced:true}`（同名重复注册 ⇒ 覆盖）| `{ok:false, reason}`
 */
/* ★`#A55` 步1：0.2.2 起 `connection.rpc.handle` 必失败（官方面 = `connection.fetch.register`）。
 *   每个端点额外（**幂等**）注册一条精确 Fetch 路由 `/api/host-compat/<name>`；
 *   旧宿主没有 `connection.fetch` ⇒ 返回 `{ok:false}`，只走既有 `rpcHandle` 回落，**不改变 0.1.2 行为**。 */
let fetchRouteFailures = 0;
let fetchRouteLastReason = "";

/** 容错判定：路径已被本代/上一代注册过（换代收养时旧路由可能尚未随旧 fiber 回收）。 */
function isAlreadyRegistered(reason) {
	return /already registered/i.test(String(reason || ""));
}

function ensureFetchRoute(name, handler) {
	try {
		// ★自愈：用**全局总线状态里的最新 ctx**（不是本代模块的 rootCtx）⇒ 旧代 bus 对象的迟到注册
		//   也能落到活着的连接服务上（消费方可能在热重载后仍有重试定时器）。
		const ctx = busState.ctx ?? rootCtx;
		if (ctx === null || ctx === undefined) return { ok: false, reason: "no-ctx" };
		const path = `/api/host-compat/${name}`;
		if (fetchRouteSet.has(path)) return { ok: true, already: true };
		const r = fetchRoute(ctx, path, name, handler);
		if (r?.ok) {
			fetchRouteSet.add(path);
			return { ok: true, via: "fetch" };
		}
		if (isAlreadyRegistered(r?.reason)) {
			fetchRouteSet.add(path);
			return { ok: true, already: true };
		}
		fetchRouteFailures += 1;
		fetchRouteLastReason = String(r?.reason ?? "unknown");
		return { ok: false, reason: fetchRouteLastReason };
	} catch (err) {
		fetchRouteFailures += 1;
		fetchRouteLastReason = `ensure-fetch-threw:${String(err?.message ?? err)}`;
		return { ok: false, reason: fetchRouteLastReason };
	}
}

/** 把已注册端点全部补注册 Fetch 路由（apply 末尾/惰性重试时调用；幂等）。
 *  ★自愈核心：**收养来的**旧代端点也走这里重新挂上新代 fiber 的 Fetch 路由 ⇒ 端点在热重载后自动恢复。 */
function flushFetchRoutes() {
	let ok = 0;
	let failed = 0;
	for (const name of endpointRegistry.keys()) {
		// ⚠️ 必须挂 `rpcHandler`（信封分发器），不是消费方裸 handler：
		//    裸 handler 的签名是 `(payload)`，信封层给的是 `(endpoint, payload)` ⇒ 会把 endpoint 当 payload。
		const r = ensureFetchRoute(name, rpcHandler);
		if (r.ok) ok += 1;
		else failed += 1;
	}
	return { ok, failed };
}

/** 注销一个总线端点（additive；消费方 dispose 时可调，避免换代后残留旧 handler）。永不 throw。 */
function unregisterEndpoint(name) {
	try {
		if (typeof name !== "string" || !name.trim()) return { ok: false, reason: "bad-name" };
		const existed = endpointRegistry.delete(name);
		return existed ? { ok: true, removed: true } : { ok: true, removed: false };
	} catch (err) {
		return { ok: false, reason: `unregister-failed:${String(err?.message ?? err)}` };
	}
}

/** 总线自愈读数（诊断/判据用）：代数、收养端点、恢复路由数、就绪订阅代数。永不 throw。 */
function busStats() {
	try {
		return {
			generation: busState.generation,
			endpoints: listEndpoints(),
			adoptedAtApply: busState.adoptedAtApply,
			restoredRoutes: busState.restoredRoutes,
			lastApplyAt: busState.lastApplyAt,
			routesThisGeneration: fetchRouteSet.size,
			routeFailures: fetchRouteFailures,
			routeLastReason: fetchRouteLastReason,
			ctxBound: busState.ctx !== null && busState.ctx !== undefined
		};
	} catch (err) {
		return { generation: -1, error: String(err?.message ?? err) };
	}
}

function registerEndpoint(name, handler) {
	try {
		if (typeof name !== "string" || !name.trim()) return { ok: false, reason: "bad-name" };
		if (typeof handler !== "function") return { ok: false, reason: "bad-handler" };
		if (RESERVED_ENDPOINTS.includes(name)) return { ok: false, reason: "reserved" };
		const replaced = endpointRegistry.has(name);
		endpointRegistry.set(name, handler);
		// ★`#A55`/`#A56`：0.2.2 通道面 —— 顺带（幂等）注册 Fetch 路由；失败**不阻断**端点注册（读通道降级由 probe 上屏）。
		// ⚠️ 必须用 **rpcHandler**（= 旧通道同一分发器）：compatBus 端点 handler 的签名是 `(payload)`，
		//    而信封层给的是 `(endpoint, payload)`；且 rpcHandler 负责包 `{ok:true,value}` 外壳
		//    ⇒ 用原 handler 会把 endpoint 字符串当 payload（实测：`notice/list` 恒 0 条）。
		const fetchReg = ensureFetchRoute(name, rpcHandler);
		// ★`#A63` 步1：返回值**严格守契约 §12-21 形状** —— `{ok:true}` / `{ok:true,replaced:true}`。
		//   `#A57` 曾在返回值上挂 `via`（诊断哪条通道注册成功）⇒ `notice-banner/selftest.mjs` 的
		//   `E-h`（契约深等于）变红 `pass=63 fail=4`。`via` 现读**零消费者**（grep `\.via`：仅
		//   `channelFaceStatus` 自己的 `reg.via`，与本函数无关），且通道面成败已由
		//   `fetchRouteSet`/`fetchRouteFailures` + `channelFaceStatus()` 上屏、失败另有 warn
		//   ⇒ 诊断能力不减，返回形状回归契约（不与调用方隐含耦合）。
		if (!fetchReg.ok && fetchReg.reason !== "no-ctx") warn(`Fetch 路由 /api/host-compat/${name} 注册失败 (${fetchReg.reason})`);
		return replaced ? { ok: true, replaced: true } : { ok: true };
	} catch (err) {
		return { ok: false, reason: `register-failed:${String(err?.message ?? err)}` };
	}
}

/** 已注册端点名（**排序数组**；可见可查 —— ENV 红线 7 ④「端点注册表必须可见可查」）。永不 throw。 */
function listEndpoints() {
	try {
		return [...endpointRegistry.keys()].sort();
	} catch {
		return [];
	}
}

/* ------------------------------------------------------------------ §6 RPC 通道 `/host-compat` */

const badRequest = (message) => ({ ok: false, error: { code: "bad-request", message } });

/** §6 handler：`(endpoint, payload)` → `{ok:true,value}` | `{ok:false,error:{code,message}}` */
function rpcHandler(endpoint, payload) {
	try {
		switch (endpoint) {
		case "status": {
			const status = buildStatus();
			// 0.1.56 读端自愈：一次 status 调用内发现镜像缺失/落后（含 probedAt 与行状态）即重建；
			// 写失败不抛（记录在 status.mirror，如实降级，真源 DB/RPC 不受影响）。
			selfHealAggregate(status, "status-selfheal");
			status.mirror = mirrorSnapshot();
			return { ok: true, value: status };
		}
		case "dismiss": {
			const hostVersion = asString(payload?.hostVersion).trim();
			if (!hostVersion) return badRequest("需要 hostVersion（非空字符串）");
			const rawSignature = payload?.capabilitySignature;
			if (rawSignature !== undefined && rawSignature !== null && typeof rawSignature !== "string") {
				return badRequest("capabilitySignature 必须是字符串");
			}
			const status = buildStatus();
			// 允许空字符串 ⇒ 用服务端**当前**签名（客户端拿不到当前签名的兼容路径，见 README）
			const dismiss = {
				hostVersion,
				capabilitySignature: asString(rawSignature).trim() || status.capabilitySignature,
				at: nowIso()
			};
			memDismiss = dismiss;
			try {
				persistAggregate();
			} catch (err) {
				return { ok: false, error: { code: "io-error", message: String(err?.message ?? err) } };
			}
			return { ok: true, value: { ok: true, dismiss } };
		}
		case "ui.get": {
			const f = adaptFlags();
			return { ok: true, value: { ui: f.ui, stored: f.stored, defaults: f.defaults, hostVersion: f.hostVersion, versionMatched: f.versionMatched } };
		}
		case "ui.set": {
			const raw = payload && payload.ui && typeof payload.ui === "object" ? payload.ui : payload;
			if (!raw || typeof raw !== "object") return badRequest("缺少 ui 对象");
			const patch = {};
			for (const [k, v] of Object.entries(raw)) {
				if (k === "sidebarEntry") {
					if (typeof v !== "boolean") return badRequest("ui.sidebarEntry 必须是布尔值");
					patch.sidebarEntry = v;
					continue;
				}
				if (ADAPT_KEYS.includes(k)) {
					// null = 清除显式选择，回到「按宿主版本」的默认
					if (v !== null && typeof v !== "boolean") return badRequest(`ui.${k} 必须是布尔值或 null`);
					patch[k] = v;
					continue;
				}
				return badRequest(`未知字段 ui.${k}`);
			}
			if (!Object.keys(patch).length) return badRequest("ui 没有可保存的字段");
			const w = writeUiPrefsSync(patch);
			if (!w.ok) return w;
			const f = adaptFlags();
			return { ok: true, value: { ui: f.ui, stored: f.stored, defaults: f.defaults, hostVersion: f.hostVersion, versionMatched: f.versionMatched } };
		}
		case "assistant.get": {
			return { ok: true, value: assistantPayload() };
		}
		case "assistant.set": {
			const raw = payload && payload.assistant && typeof payload.assistant === "object" ? payload.assistant : payload;
			if (!raw || typeof raw !== "object") return badRequest("缺少 assistant 对象");
			const cur = readAssistantPrefs();
			const next = normalizeAssistant({
				enabled: Object.prototype.hasOwnProperty.call(raw, "enabled") ? raw.enabled : cur.enabled,
				allowed: Object.prototype.hasOwnProperty.call(raw, "allowed") ? raw.allowed : cur.allowed
			});
			if (Object.prototype.hasOwnProperty.call(raw, "enabled") && typeof raw.enabled !== "boolean") return badRequest("assistant.enabled 必须是布尔值");
			if (Object.prototype.hasOwnProperty.call(raw, "allowed")) {
				if (!Array.isArray(raw.allowed)) return badRequest("assistant.allowed 必须是字符串数组");
				if (raw.allowed.some((v) => typeof v !== "string")) return badRequest("assistant.allowed 必须是字符串数组");
			}
			// 只保存已纳入且确实存在于当前清单的包名 / MCP 分组 id（未纳入固定屏蔽，不进 allowed；未知来源丢弃）
			const known = new Set(readPluginCatalog({ rootCtx, fallbackStatus: buildStatus }).plugins.filter((p) => p.supported).map((p) => p.id));
			try {
				const gs = deriveMcpGroups(Array.isArray(readGuardState()?.knownTools) ? readGuardState().knownTools : []);
				for (const g of gs) known.add(g.id);
			} catch { /* MCP 分组不可读 ⇒ 本次只保存插件 id */ }
			next.allowed = next.allowed.filter((id) => known.has(id));
			const w = writeUiPrefsSync({ assistant: next });
			if (!w.ok) return w;
			invalidateCatalog();
			return { ok: true, value: assistantPayload() };
		}
		default: {
			// P1-1 additive：**先查总线注册表**（通用端点注册；host-compat 不认识任何具体消费者）。
			// 未注册 ⇒ **保持现行** `{ok:false,error:{code:"not-found"}}`（**不新增错误码**）。
			let handler = null;
			try {
				handler = endpointRegistry.get(endpoint) ?? null;
			} catch {
				handler = null;
			}
			if (typeof handler !== "function") return { ok: false, error: { code: "not-found", message: `未知端点: ${String(endpoint)}` } };
			try {
				return { ok: true, value: handler(payload) };
			} catch (err) {
				// handler 抛错 ⇒ 包成 io-error（**不抛到宿主**：宿主侧失败面 = 500/崩树面）
				return { ok: false, error: { code: "io-error", message: String(err?.message ?? err) } };
			}
		}
		}
	} catch (err) {
		return { ok: false, error: { code: "io-error", message: String(err?.message ?? err) } };
	}
}

/* ------------------------------------------------------------------ §8 横幅 */

const isCompatBanner = (event) =>
	(event?.type === "notice/banner" || event?.type === "notice/banner-replace") && event?.data?.kind === BANNER_KIND;

/** §8 payload（字段严格按契约：kind/rev/severity/title/body/buttons；`rev` 由 §4.4 计算覆盖）
 *  P1-2：**追加 §2 schema 必填键**（`schemaVersion/sessionId/source/role/state/text/at`）——
 *  缺键 ⇒ store 逐条丢弃 + 计数（设计稿 §2「不许静默」）；旧键**逐字保留**（旧客户端/旧会话回放）。 */
/** A113：卡身份单点派生（写入与查重共用；同会话恒定 ⇒ 覆盖写）。 */
function compatCardIdOf(sessionId) {
	return sessionId ? createHash("sha256").update("dsh-host-compat|compat|" + String(sessionId)).digest("hex").slice(0, 32) : null;
}

function bannerPayload(status, sessionId = null) {
	// 契约 r8：横幅/面板的"降级"只算 DEGRADED/BLOCKED；未适配、库、未加载单列（不清零、不静默，但不冒充降级）
	const affected = status.plugins.filter((plugin) => plugin.state === "DEGRADED" || plugin.state === "BLOCKED");
	const notInstrumented = status.plugins.filter((plugin) => plugin.state === "NOT-INSTRUMENTED" && (plugin.kind || "plugin") === "plugin").length;
	const notLoaded = status.plugins.filter((plugin) => (plugin.kind || "") === "not-loaded").length;
	const libCount = status.plugins.filter((plugin) => (plugin.kind || "") === "lib").length;
	const severity = status.state === "BLOCKED" ? "blocked" : "degraded";
	const title = affected.length
		? `插件适配状态：${affected.length} 项${severity === "blocked" ? "阻断" : "降级"}`
		: `插件适配状态：OK（未适配 ${notInstrumented}，未加载 ${notLoaded}，库 ${libCount}）`;
	// ★`#A58`：结构化条目（供对话内降级卡片逐项渲染）；`body` 保留**一行摘要**（旧客户端仍可读）
	const adviceOf = (keys) => {
		if (keys.some((k) => /eventTypeRegistry/.test(k))) return "装/修 host-compat（事件类型注册面）";
		if (keys.some((k) => /projcache/.test(k))) return "检查 projcache 文件可读";
		if (keys.some((k) => /agents/.test(k))) return "该功能已 fail-safe 停用，无需处理";
		if (keys.some((k) => /rpcHandle|channel/.test(k))) return "通道未注册 ⇒ 待迁 /api 新面";
		return "见插件页「宿主适配层」适配状态段";
	};
	const items = affected.map((plugin) => {
		const keys = [...plugin.missing, ...plugin.blocked];
		return {
			id: plugin.id,
			capState: plugin.state,
			missing: keys,
			why: plugin.note || (keys.length ? `缺少 ${keys.join("、")} 能力` : "适配降级"),
			advice: adviceOf(keys)
		};
	});
	const body = items.length ? items.map((it) => `${it.id} ${it.why}`).join("；") : `无降级；未适配 ${notInstrumented}、未加载 ${notLoaded}、库 ${libCount}（仅登记面板，不计入降级）`;
	return {
		// ---- §2 schema 必填键（P1-2）----
		schemaVersion: 1,
		sessionId: sessionId ?? null,
		source: OWN_ID,
		role: "banner",
		state: severity === "blocked" ? "error" : "warn",
		text: title,
		at: Date.now(),
		// ---- §8 旧键（逐字保留：旧客户端 bundle + 旧会话日志回放）----
		kind: BANNER_KIND,
		priority: 2, foldable: true, family: "compat",
		rev: 0,
		// ★批7 `T15`（`#A342`）：**稳定身份**（每会话一条）；**本家绕开 `banner-kit`** ⇒ 无其形状校验保护 ⇒ 必须自保 32 hex 形状
		cardId: compatCardIdOf(sessionId),
		severity,
		title,
		body,
		// ★`#A58`：结构化降级条目（additive；旧客户端忽略未知键）
		items,
		buttons: [{ label: "本版本不再提示", action: "dismiss" }],
		// ★A95（用户裁定）：适配状态卡是**跨会话聚合**的状态 ⇒ 声明 anchorLevel=global（不再靠族名豁免）。
		//   中间件自身不发 banner-kit（R7：不认识消费者）⇒ 本行是唯一手工声明点。 anchor-level-lint: allow
		anchorLevel: "global",
		form: "card" // ★A97：compat 卡为常规卡（中间件手工声明） anchor-level-lint: allow
	};
}

/**
 * §8 注入判定（全同步，无并发窗口）：
 *   ① 全域 `state` 必须是 `DEGRADED`/`BLOCKED`（全 OK **不注入**）；
 *   ② `dismiss` 记忆的 `hostVersion + capabilitySignature` 与当前**一致** ⇒ 不注入（用户已关闭）；
 *      任一变化 ⇒ 视为新事件，可再提示；
 *   ③ **每会话一条**：优先查**自有 store**（P1-2 起横幅权威面是 store；步③ 断开日志写入后
 *      "日志里已有 compat 横幅"这条判据会失效 ⇒ 必须有 store 侧判据），store 不可用 ⇒ 退回
 *      会话日志扫描（双轨期/旧会话仍有效）。**不扫描、不改写历史/不活跃会话**（D11/§10.4）。
 */
/* ------------------------------------------------------------------ P1-2 写路径注入（中间件侧） */

/** apply 期注入的宿主 ctx（**只用于惰性 `ctx.get(...)`**；绝不缓存任何服务引用 —— 契约 §12-21 ⑤） */
let rootCtx = null;

/** `noticeState` 服务惰性解析（**字面量形态 + try/catch**；失败 ⇒ `null`，调用方按"服务缺失"降级） */
/* ★`#A66` 步2（**发射侧唯一落点**）：给 `noticeState.append` 包一层**回合号补全**。
 *  背景：`banner-kit.emit()` 直连 sink（不经过 §4.4 `appendNotice`），所以补全必须挂在这里；
 *  `restart`/`queue`/`error`/`compat` 全部经同一 sink ⇒ **四个生产者都覆盖，零业务语义改动**。
 *  只补 `turn === null` 的条目（有值的逐字不动）；取不到就保持 null（消费侧有可诊断兜底）。 */
let wrappedSinkOf = { raw: null, wrapped: null };
function noticeSinkOf() {
	try {
		if (!rootCtx || typeof rootCtx.get !== "function") return null;
		const raw = rootCtx.get("noticeState");
		if (!raw || typeof raw.append !== "function") return raw;
		if (wrappedSinkOf.raw === raw) return wrappedSinkOf.wrapped;
		const wrapped = {
			...raw,
			append: async (entry) => {
				let out = entry;
				try {
					if (entry && typeof entry === "object" && (entry.turn === undefined || entry.turn === null)) {
						const session = entry.sessionId ? rootCtx.get("agents")?.get?.(entry.sessionId)?.session : null;
						const t = resolveTurnForEvent(session, entry);
						if (Number.isFinite(t) && t > 0) out = { ...entry, turn: t };
					}
				} catch { /* 取不到 ⇒ 原样写 */ }
				return raw.append(out);
			}
		};
		wrappedSinkOf = { raw, wrapped };
		return wrapped;
	} catch {
		return null;
	}
}

function hasCompatBanner(sessionId, cardId) {
	// A113：同 cardId 已存在才跳过；无 cardId 的旧式条目不阻断写入。
	if (!cardId) return false;
	try {
		const sink = noticeSinkOf();
		if (sink && typeof sink.list === "function") {
			const r = sink.list(sessionId ?? null);
			if (r && r.ok === true && Array.isArray(r.entries)) {
				return r.entries.some((entry) => entry?.kind === BANNER_KIND && entry?.cardId === cardId);
			}
		}
	} catch {
		/* store 不可用 ⇒ 不阻断（宁写一张，交给同 cardId 覆盖） */
	}
	return false;
}

function maybeInjectBanner(session) {
	try {
		if (!session || !session.id) return;
		// 子 agent 会话不是用户可见会话 ⇒ 不注入 UI 横幅（同 cost-ledger「滤注入 ≠ 抑制写入」先例）
		if (session.header?.origin === "subagent") return;
		const status = buildStatus();
		// A113：状态 OK 也写一张同 cardId 的当前状态卡（客户端按 OK 隐藏），保证"降级→OK"能覆盖旧卡。
		const cardId = compatCardIdOf(session.id);
		const key = dismissKey(status.host.version ?? "", status.capabilitySignature);
		if (status.dismiss && dismissKey(status.dismiss.hostVersion, status.dismiss.capabilitySignature) === key) return;
		// A114（用户裁 A）：状态 OK ⇒ 按稳定 cardId 删本会话 compat 卡（store.deleteCard，oplog 留 snapshot），不再写零降级卡。
		if (status.state === "OK") {
			if (!hasCompatBanner(session.id, cardId)) return;
			const sink = noticeSinkOf();
			if (!sink || typeof sink.deleteCard !== "function") { warn("compat 删卡跳过：noticeState.deleteCard 不可用"); return; }
			void Promise.resolve(sink.deleteCard({ sessionId: session.id, cardId, owner: OWN_ID }))
				.then((r) => { if (!r?.ok) warn(`compat 删卡未成: ${String(r?.reason ?? "unknown")}`); })
				.catch((err) => warn(`compat 删卡异常已忽略: ${String(err?.message ?? err)}`));
			return;
		}
		if (hasCompatBanner(session.id, cardId)) return;
		const result = appendNotice(session, bannerPayload(status, session.id));
		if (result?.ok) {
			warn(`已向会话 ${String(session.id).slice(0, 12)} 注入适配状态横幅 (rev=${result.rev})`);
		}
	} catch (err) {
		warn(`横幅注入异常已忽略: ${String(err?.message ?? err)}`);
	}
}

/** 派发路径外执行（避免在 created/append 发布过程中重入 append） */
function defer(fn) {
	try {
		const timer = setTimeout(fn, 0);
		timer?.unref?.();
	} catch {
		/* 定时器不可用 → 放弃本次（绝不同步 append，避免重入） */
	}
}

/* ------------------------------------------------------------------ 插件装配 */

/* ---------------------------------------------------------------- 可选「会话喂入」注入点
 * obs3S7 段W-2a **2a-2 T1a 骨架件**（仲裁 `#A203` 一 = 六条硬条件，逐条落点）：
 *   ① **`seams.js` 的 §4 冻结面一字不动** ⇒ 本件**完全不碰 `seams.js`**（注入点落在本文件，同 `:524` 先例的位置）；
 *   ② **零新增宿主接触点** ⇒ 只复用 `:541`(`session/created`) 与既有 `session/event`(`turn/start`) 回调里**本就拿到**的 `session`；
 *   ③ 走既有先例（`:524` `setNoticeSinkResolver(() => noticeSinkOf())` 同款"**惰性解析 + try/catch**"）⇒
 *      **存在性检查 + try/catch + 缺失/异常 no-op + 如实降级**（禁"报 OK 而功能坏"）；
 *   ④ **正控**：摘掉 `observeSession` ⇒ 本函数退化为纯 no-op，**既有写入路径逐字不变**（`defer(() => maybeInjectBanner(…))` 一字未改）；
 *   ⑤ **双登记**：`docs/plugins/dsh-host-compat.md`（内部注入点 + 降级语义）+ 设计稿 §12；
 *   ⑥ **可见可查**：`observeSessionState` 进状态分片 `note`（**标注"apply 时快照"**，不冒充运行态）+ 首次定性结果打一条 log。
 *
 * 语义：B（`dsh-notice-banner`）可在其 `noticeState` 服务上加**可选方法** `observeSession(session, event)`；
 *  本中间件**只做转发**、**不持有业务数据**、不认识具体消费者（红线 §一.7③）；**不消费返回值**。
 *  **触发面 = 设计稿 §12.8 裁定 (A)**（`#A205` 四）：`session/created` ⇒ `event = null`；**`session/event` 的每个事件都转发**
 *  （**增量 O(1)/事件**，避免 `readSessionEvents` 整份快照被每事件调用 ⇒ O(n²)）；**行白名单判定留在消费者侧**
 *  （中间件不塞业务类型知识）。
 */
let observeSessionState = "absent"; // absent | ok | throw:<msg> | guard-throw:<msg>
let observeLogged = false;
/* ★ T5（`#A220` 四①）：**冷启动回填** —— 行事实**不跨 boot 存活**（B 侧 `slots/<sid>.json` 只在 `turn/end` 落盘，
 *   进程内 pending 随 boot 丢失）⇒ 首次喂入时把该会话**既有事件**补喂给消费者。
 *   触发面 = **每进程每会话恰一次**（`readSessionEvents` 是整份快照 ⇒ 绝不能每事件调，见 §12.8 裁定 (A) 的成本论证）。
 *
 * ★ A84（`#A84`，2026-11-19）：上版**每次重启都从头回填**（逐事件喂 + 每 `turn/end` 一次 flush ⇒ 全库分钟级主线程独占：
 *   node22 ≈5min／node24 ≈15m42s）。本版三件（**不删回填、不静默、不改官方件、不降功能**）：
 *     ① **断点续（乙）**：`sink.backfillState(sessionId).observedSeq > 0` ⇒ 只喂 `seq > 断点` 的尾部（断点由 B 侧随行事实落盘）；
 *     ② **空转短路（B 侧 `flushSlots`）**：行事实/统计无变化 ⇒ 不重建 ②、不重算全局聚合；
 *     ③ **分片让出（丙）**：待喂 > `OBSERVE_SYNC_MAX` 条时异步分片（每 `OBSERVE_FEED_CHUNK` 条让出一次事件循环），
 *        期间到达的 live 事件**排队保序**（历史先、live 后）⇒ 行事实顺序与全量回填一致。
 *   **"未回填"一律如实上报**：每 boot 一条汇总 log ＋ `compat-backfill.json` 状态件（禁静默）。
 *   ⚠️ 断点缺失（旧会话/被清）⇒ **退回全量回填**（负控口径）；无卡片且无断点 ⇒ 如实"跳过"并记账。 */
const OBSERVE_SYNC_MAX = 400;    // ≤ 此条数同步直喂（断点续常态 = 0–数十条）
const OBSERVE_FEED_CHUNK = 200;  // 分片让出：每 200 条让出一次（实测单块 ≪ 300ms）
const observeBackfilled = new Set();   // sessionId（字符串）：本进程已处理过首次喂入
let observeBackfillCount = 0;          // 最近一次回填喂入的事件数（可见可查）
const observeBackfillStats = { sessions: 0, resumed: 0, full: 0, skipped: 0, feed: 0, skippedEvents: 0, async: 0, maxBlockMs: 0, at: null };
/** ★ A84 ②判据：单次主线程占用峰值（同步直喂 / 单个分片块含其 flush） */
function recordBlock(startedAt) { try { const ms = Number(process.hrtime.bigint() - startedAt) / 1e6; if (ms > observeBackfillStats.maxBlockMs) observeBackfillStats.maxBlockMs = Math.round(ms * 10) / 10; } catch { /* 忽略 */ } }
const observeInFlight = new Map();     // sid → { queue: [] }（回填未完时 live 事件排队）
let observeSummaryTimer = null;

/** 汇总落三处：log ＋ `<statusRoot>/compat-backfill.json`（可见可查；写失败 ⇒ 只影响可见面，不影响任何写路径）。 */
function writeBackfillSummary() {
	const body = { at: nowIso(), ...observeBackfillStats };
	const w = writeStateDoc(STATE_KEYS.backfill, body);
	if (!w.ok && w.mode === "sqlite") warn(`回填汇总写库失败: ${String(w.error ?? "未知原因")}`);
	try { writeJson0600(join(statusRoot(), "compat-backfill.json"), body); } catch { /* 兼容镜像写失败 ⇒ 仍有 DB/log */ }
	try {
		logger?.info?.(`dsh-host-compat: 会话行事实冷启动回填汇总 会话=${body.sessions} 按断点续=${body.resumed} 全量=${body.full} 跳过无卡片=${body.skipped} 喂入=${body.feed} 跳过事件=${body.skippedEvents} 分片异步=${body.async} 单次峰值=${body.maxBlockMs}ms`);
	} catch { /* 日志失败不影响任何路径 */ }
}
/** 回填静默 2s 后写汇总（多次 backfill 合并成一条，避免刷屏）。 */
function scheduleBackfillSummary() {
	try {
		observeBackfillStats.at = nowIso();
		if (observeSummaryTimer) clearTimeout(observeSummaryTimer);
		observeSummaryTimer = setTimeout(() => { observeSummaryTimer = null; writeBackfillSummary(); }, 2000);
		observeSummaryTimer?.unref?.();
	} catch { /* 定时器不可用 ⇒ 放弃汇总（每会话回填仍有 log） */ }
}
/** live 事件转发（原 `notifyObserveSession` 尾段逐字保留语义）。 */
function forwardObserve(sink, session, event) {
	try {
		sink.observeSession(session, event);
		observeSessionState = "ok";
		if (!observeLogged) {
			observeLogged = true;
			try { logger?.info?.(`dsh-host-compat: 会话喂入注入点已启用（observeSession ok；会话 ${String(session.id).slice(0, 12)}）`); } catch { /* 日志失败不影响任何路径 */ }
		}
	} catch (err) {
		observeSessionState = `throw:${String(err?.message ?? err)}`;
		if (!observeLogged) {
			observeLogged = true;
			try { warn(`会话喂入注入点抛错 ⇒ **如实降级为 no-op**（不影响既有写入路径）: ${String(err?.message ?? err)}`); } catch { /* 同上 */ }
		}
	}
}
/** 分片异步回填（丙）：每 `OBSERVE_FEED_CHUNK` 条 `setImmediate` 让出；结束后 flush 一次并排空 live 队列。 */
async function runObserveBackfill(sink, session, feed, entry) {
	try {
		for (let i = 0; i < feed.length; i += OBSERVE_FEED_CHUNK) {
			const blockAt = process.hrtime.bigint();
			const chunk = feed.slice(i, i + OBSERVE_FEED_CHUNK);
			for (const ev of chunk) { try { sink.observeSession(session, ev); } catch { /* 逐事件隔离 */ } }
			recordBlock(blockAt);
			await new Promise((resolve) => setImmediate(resolve));
		}
		const flushAt = process.hrtime.bigint();
		try { if (typeof sink.flushRows === "function") sink.flushRows(session); } catch { /* 可选方法 */ }
		recordBlock(flushAt);
	} catch { /* 兜底：异步路径绝不冒泡 */ } finally {
		const sid = String(session.id);
		try { for (const ev of entry.queue) forwardObserve(sink, session, ev); } catch { /* 逐事件隔离 */ }
		observeInFlight.delete(sid);
		scheduleBackfillSummary();
	}
}

/**
 * ★ A84：**回填计划**（纯函数；导出供判据仪器直接对撞 —— 与 `notifyObserveSession` 用**同一实现**，禁止两处各写一份）。
 * @param {Array<object>|null} hist 既有事件快照（`readSessionEvents` 的返回）
 * @param {object|null} bstate 消费者断点（`sink.backfillState` 的返回；旧消费者 ⇒ null）
 * @returns {{mode:"empty"|"skip-nocard"|"resume"|"resume-none"|"full", feed:Array, resumeSeq:number, cards:number|null, total:number, skipped:number}}
 */
export function planObserveBackfill(hist, bstate) {
	const total = Array.isArray(hist) ? hist.length : 0;
	const known = !!(bstate && bstate.ok !== false);
	const resumeSeq = known && Number.isFinite(Number(bstate.observedSeq)) ? Number(bstate.observedSeq) : 0;
	const cards = known && Number.isFinite(Number(bstate.cards)) ? Number(bstate.cards) : null;
	let feed = [];
	let mode = "full";
	if (!Array.isArray(hist) || total === 0) mode = "empty";
	else if (known && resumeSeq <= 0 && cards === 0) mode = "skip-nocard";
	else if (resumeSeq > 0) {
		const lastSeq = (() => { for (let i = hist.length - 1; i >= 0; i -= 1) { const sq = hist[i]?.seq; if (Number.isInteger(sq)) return sq; } return 0; })();
		if (lastSeq <= resumeSeq) mode = "resume-none";
		else { feed = hist.filter((e) => Number.isInteger(e?.seq) && e.seq > resumeSeq); mode = "resume"; }
	} else feed = hist;
	return { mode, feed, resumeSeq, cards, total, skipped: Math.max(0, total - feed.length) };
}

function notifyObserveSession(session, event = null) {
	try {
		if (!session || session.id === undefined || session.id === null) return;
		const sink = noticeSinkOf();
		if (!sink || typeof sink.observeSession !== "function") {
			observeSessionState = "absent";
			return;
		}
		const bkey = String(session.id);
		const inflight = observeInFlight.get(bkey);
		if (inflight) { inflight.queue.push(event); return; }   // ★ 回填未完 ⇒ live 事件排队（保序）
		if (observeBackfilled.has(bkey)) { forwardObserve(sink, session, event); return; }
		// ★ T5：**首次喂入 ⇒ 断点续/回填该会话既有事件**（只读既存 §4.1 面；失败 ⇒ 如实降级、不影响既有路径）
		try {
			observeBackfilled.add(bkey);                        // 先占位（防重入；失败也不再重试 ⇒ 不放大成本）
			let bstate = null;
			try { if (typeof sink.backfillState === "function") bstate = sink.backfillState(bkey); } catch { bstate = null; }
			const hist = readSessionEvents(session);
			const plan = planObserveBackfill(hist, bstate);   // ★ 与判据仪器同一实现
			const { mode, feed, resumeSeq, skipped } = plan;
			observeBackfillStats.sessions += 1;
			observeBackfillCount = feed.length;
			if (mode === "skip-nocard") {
				observeBackfillStats.skipped += 1;
				observeBackfillStats.skippedEvents += skipped;
			} else if (feed.length) {
				observeBackfillStats.feed += feed.length;
				observeBackfillStats.skippedEvents += skipped;
				if (mode === "resume") observeBackfillStats.resumed += 1; else observeBackfillStats.full += 1;
			}
			try {
				if (feed.length) logger?.info?.(`dsh-host-compat: 会话行事实冷启动回填 ${mode === "resume" ? "按断点续" : "全量"} 喂 ${feed.length} 条 / 跳过 ${skipped} 条（断点 seq=${resumeSeq}；会话 ${bkey.slice(0, 12)}）`);
				else if (mode === "skip-nocard") logger?.info?.(`dsh-host-compat: 会话行事实冷启动回填 跳过（无卡片且无断点；${skipped} 条事件未回填；会话 ${bkey.slice(0, 12)}）`);
			} catch { /* 日志失败不影响任何路径 */ }
			if (feed.length > OBSERVE_SYNC_MAX) {
				observeBackfillStats.async += 1;
				const entry = { queue: [event] };
				observeInFlight.set(bkey, entry);
				void runObserveBackfill(sink, session, feed, entry);   // ★ 丙：分片异步（不 await、不阻塞宿主事件分发）
				scheduleBackfillSummary();
				return;
			}
			const syncAt = process.hrtime.bigint();
			for (const ev of feed) { try { sink.observeSession(session, ev); } catch { /* 逐事件隔离 */ } }
			if (feed.length) { try { if (typeof sink.flushRows === "function") sink.flushRows(session); } catch { /* 同上：可选方法，失败即 no-op */ } }
			if (feed.length) recordBlock(syncAt);
			forwardObserve(sink, session, event);
			scheduleBackfillSummary();
			return;
		} catch (err) {
			try { warn(`会话行事实冷启动回填失败 ⇒ **如实降级为 no-op**（不影响既有写入路径）: ${String(err?.message ?? err)}`); } catch { /* 同上 */ }
		}
		forwardObserve(sink, session, event);
	} catch (err) {
		observeSessionState = `guard-throw:${String(err?.message ?? err)}`;
	}
}

/* ------------------------------------------------ 就绪订阅面（批 4 件②：「丙」） */

/** RPC 通道是否已成功注册（**幂等打标** —— `#A96` 条 2 ②③：已注册成功 ⇒ 不再注册，防 `duplicate`）。 */
let ownRpcRegistered = false;
/** 就绪订阅的接入状态（**如实降级用** —— `#A98` 补充约束②）。 */
let readySubState = "absent"; // absent | subscribed | catch-up | unsupported | failed
let readySubReason = "";

/**
 * 尝试注册 §6 RPC 通道（**幂等**：成功过即跳过）。
 * @returns `{ok:true, already?:true}` | `{ok:false, reason}`
 */
function tryRegisterOwnRpc() {
	if (ownRpcRegistered) return { ok: true, already: true };
	try {
		const r = rpcHandle(rootCtx, CHANNEL, rpcHandler);
		if (r?.ok) {
			ownRpcRegistered = true;
			return { ok: true };
		}
		// ★ 失败语义**如实点名**（不得折成模糊码）：`rpcHandle`（能力未就绪）／`duplicate …`（打标失效）
		return { ok: false, reason: String(r?.reason ?? "unknown") };
	} catch (err) {
		return { ok: false, reason: `rpc-handle-threw:${String(err?.message ?? err)}` };
	}
}

/**
 * 向 `compatBus` 订阅「能力就绪」（**含 catch-up**；`#A98` 裁定 1）。
 * 兼容性（`#A98` 补充约束③）：**旧版/桩 bus 无 `onReady` ⇒ 不抛崩**、如实记 `unsupported`。
 * 耗尽/失败 ⇒ **不得只 `warn` 了事**（补充约束②）⇒ 记 `readySubState/readySubReason`，由 `report()` 进分片 note。
 */
function subscribeReady() {
	const bus = (() => {
		try {
			// ★ 件⑪ 修法（`#A113` 条 1）：**必须传 `false`（非 strict）** —— `provide()` 走 fiber effect，
			//   同一 fiber 的**同步阶段** strict 取不到（实测 `strict=undefined` / `loose=取到`）⇒ 否则自订阅恒落 `unsupported`。
			return rootCtx?.get?.("compatBus", false) ?? null;
		} catch {
			return null;
		}
	})();
	if (!bus || typeof bus.onReady !== "function") {
		readySubState = "unsupported";
		readySubReason = "compatBus 无 onReady（旧版/桩 bus）⇒ 未接入就绪订阅（如实降级，不抛崩）";
		warn(`dsh-host-compat: ${readySubReason}`);
		return;
	}
	const r = bus.onReady((reason) => {
		const before = ownRpcRegistered;
		const reg = tryRegisterOwnRpc();
		readySubState = reg.ok ? (reg.already ? "subscribed" : "registered") : "failed";
		readySubReason = reg.ok ? `就绪订阅触发(${reason}) ⇒ RPC 通道${reg.already ? "此前已注册" : "已补注册"}` : `就绪订阅触发(${reason}) ⇒ 补注册失败: ${reg.reason}`;
		logger?.info?.(`dsh-host-compat: ${readySubReason}（前值 registered=${before}）`);
	});
	if (r && r.ok === false) {
		readySubState = "failed";
		readySubReason = `订阅失败: ${String(r.reason ?? "unknown")}`;
		return;
	}
	readySubState = r?.ready === true ? "catch-up" : "subscribed";
	readySubReason = r?.ready === true ? "订阅时能力已就绪 ⇒ 已按 catch-up 补注册" : "已订阅，等待能力就绪";
}

/* ------------------------------------------------ 0.1.13 适配开关：资源路由 + 团队默认开启 */

/** 允许下发的静态资源（白名单；路径穿越防护 = 只按名字取表）。 */
const ASSET_MIME = Object.freeze({ "anchor-fix.js": "text/javascript; charset=utf-8" });
let assetRouteState = "absent"; // absent | registered | failed:xxx

/**
 * 注册 `/host-compat/assets/<name>` 静态资源路由（旧内核弹层修复脚本）。
 * 只走 webServer 前缀路由，不新增 /api 端点；未就绪 ⇒ 如实记状态、不抛。
 */
function registerAssetRoutes() {
	if (assetRouteState.startsWith("registered") || assetRouteState.startsWith("failed")) return;
	try {
		const baseDir = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
		const cache = new Map();
		const handler = (req, res) => {
			try {
				const url = new URL(String(req?.url || "/"), "http://127.0.0.1");
				const name = decodeURIComponent(url.pathname.split("/").pop() || "");
				if (!ASSET_MIME[name]) { res.statusCode = 404; res.setHeader("content-type", "text/plain; charset=utf-8"); res.end("not found"); return; }
				let text = cache.get(name);
				if (text === undefined) {
					text = readFileSync(join(baseDir, name), "utf8");
					cache.set(name, text);
				}
				res.statusCode = 200;
				res.setHeader("content-type", ASSET_MIME[name]);
				res.setHeader("cache-control", "no-cache");
				res.end(text);
			} catch (err) {
				try { res.statusCode = 500; res.setHeader("content-type", "text/plain; charset=utf-8"); res.end(`asset error: ${String(err?.message ?? err)}`); } catch { /* ignore */ }
			}
		};
		const r = webServerPrefix("/host-compat/assets", handler);
		if (r && r.ok) { assetRouteState = "registered"; return; }
		assetRouteState = `failed:${String(r?.reason ?? "unknown")}`;
		warn(`静态资源路由注册失败（${assetRouteState}）⇒ 旧内核弹层修复不可下发`);
	} catch (err) {
		assetRouteState = `failed:threw:${String(err?.message ?? err)}`;
		warn(`静态资源路由注册异常（${String(err?.message ?? err)}）`);
	}
}

/**
 * 0.1.13：新会话「默认开启智能体团队协作」（宿主侧 agent/created 钩子）。
 *
 * 与官方 `agent-team.defaultEnabled` 同路径、同语义，但由本插件开关 + 宿主版本门控：
 *   · 只在开关生效值 = true 时动作（开关默认值见 adaptFlags：0.2.2-rc.5、0.3.0-rc.1、0.3.0-rc.2、0.4.0-rc.1 默认开）；
 *   · 只对新建根会话（source=startup 且非 subagent）且**尚无 team/mode 选择**的会话追加一次；
 *   · 恢复会话（source=resume）与子会话不动；已有选择不动；宿主无 agentTeams 服务时不动。
 * 监听器**永不抛**（agent/created 是串行创建链，抛错会拒绝建 agent）。
 */
function installTeamDefaultHook() {
	try {
		if (typeof rootCtx?.on !== "function") return;
		rootCtx.on("agent/created", async (payload) => {
			try {
				const agent = payload?.agent;
				const source = payload?.source;
				if (!agent || (source !== "startup" && source !== "resume")) return;
				if (!adaptFlags().ui.teamDefault) return;
				const session = agent.session;
				if (!session || session.header?.origin === "subagent") return;
				let svc = null;
				try { svc = rootCtx.get("agentTeams") ?? null; } catch { svc = null; }
				if (!svc) return; // 宿主未挂团队服务 ⇒ 不动
				const events = readSessionEvents(session);
				if (Array.isArray(events) && events.some((e) => e?.type === "team/mode")) return; // 已有选择
				// ★0.1.15：Web 端「新会话」常在空白会话上走 resume（复用它而不是新建），官方 defaultEnabled
				//   只认 startup 会漏。这里对 resume 只放行「从未跑过回合的空白会话」，真旧会话不动。
				if (source === "resume") {
					if (!Array.isArray(events)) return; // 读不到事件 ⇒ 保守不动
					if (events.some((e) => e?.type === "turn/start")) return; // 旧会话
				}
				try {
					session.append("team/mode", { enabled: true });
				} catch (err) {
					warn(`团队默认开启：追加 team/mode 失败（${String(err?.message ?? err)}）⇒ 按未开启处理`);
					return;
				}
				try { await rootCtx.get("sessions")?.flush?.(session); } catch (err) { warn(`团队默认开启：flush 失败（${String(err?.message ?? err)}）`); }
				logger?.info?.("dsh-host-compat: 新会话默认开启团队协作（版本门控 0.2.2-rc.5 / 0.3.0-rc.1 / 0.3.0-rc.2 / 0.4.0-rc.1）");
			} catch (err) {
				warn(`团队默认开启钩子异常（已忽略）: ${String(err?.message ?? err)}`);
			}
		}, { global: true });
	} catch (err) {
		warn(`团队默认开启钩子注册失败（${String(err?.message ?? err)}）`);
	}
}

/** 0.1.13 适配开关的就绪面（面板/诊断用；只读）。 */
function adaptState() {
	try {
		const f = adaptFlags();
		return { hostVersion: f.hostVersion, versionMatched: f.versionMatched, anchorFix: f.ui.anchorFix, teamDefault: f.ui.teamDefault, stored: f.stored, defaults: f.defaults, assetRoute: assetRouteState };
	} catch {
		return null;
	}
}

/**
 * 装配（永不 throw）：
 *   ① boot 能力探测一次（§4.8，填 §1 允许的缓存）；
 *   ② 注册自定义事件类型（否则横幅落盘后会话无法加载）；
 *   ③ 注册 §6 RPC 通道（自动带 GUI cookie 门禁）；
 *   ④ 自检 + §4.10 report 自己的分片（触发首次聚合）；
 *   ⑤ 挂 §8 横幅注入（`session/created` = 新会话/恢复会话；`turn/start` = 用到的会话）
 *      ＋ **可选会话喂入**（2a-2 T1a；见上，no-op 安全）。
 */
/** ★自检异常（`ENV §一.6②`：禁"报 OK 而功能坏"）——只在**确实发生**时入列，并由 `buildStatus()` 如实上屏 */
const selfIssues = [];

export async function apply(ctx) {
	try {
		logger = ctx?.logger ?? null;
		stopDynamicRefresh();
		// 状态层：SQLite 为真源；helper 缺失/坏库时退回旧 JSON 读写并如实上屏。
		try {
			const st = openCompatState();
			if (st.mode === "sqlite") {
				const info = stateInfo();
				logger?.info?.(`dsh-host-compat: 状态存储 SQLite（${info.dbFile}；${info.migration?.migrated ? `旧 JSON 已迁移 shards=${info.migration.counts?.shards ?? 0} 备份=${info.migration.backupDir || "-"}` : "已有库"}）`);
			} else {
				if (!selfIssues.some((x) => x.code === "state-store")) selfIssues.push({ code: "state-store", reason: st.error || "SQLite 不可用，已退回旧 JSON 读写" });
				warn(`状态存储降级（退回旧 JSON 读写）：${st.error || "未知原因"}`);
			}
		} catch (err) {
			warn(`状态层初始化异常已忽略: ${String(err?.message ?? err)}`);
		}
		try { const d0 = readDismiss(); lastPersistedDismiss = d0 ? JSON.stringify(d0) : null; } catch { lastPersistedDismiss = null; }
		try {
			let ws = null;
			try { ws = ctx?.webServer ?? null; } catch {}
			if (!ws) { try { ws = ctx?.root?.get?.("webServer", false) ?? null; } catch {} }
			setWebServerService(ws);
		} catch { /* 宿主无 webServer ⇒ 路由出口如实不可用 */ }
		const info = hostInfo(ctx); // ① boot 探测

		const types = ensureEventTypes(BANNER_TYPES); // ②
		if (!types.ok) {
			// ★顺带修既有缺口（`ENV §一.6②`）：原实现**只 warn** ⇒ 出现"报 OK 而功能（横幅注入）坏"。
			//   现在：入 `selfIssues` ⇒ `buildStatus()` 把它上屏（面板可见）＋ 聚合 `state` 如实降级。
			selfIssues.push({ code: "event-types", reason: String(types.reason) });
			warn(`自定义事件类型注册失败 (${types.reason}) → 横幅将不注入（已如实登记到面板）`);
		}

		// ②b P1-1 additive：总线端点注册表（`ctx.provide` 写法照 dsh-notify 的 notifyHub）。
		// 中间件**不持有业务数据**、不认识具体消费者；消费方（如 notice-banner）自行注册端点。
		// ★0.1.25 注册自愈：本代 apply 先**收养**上代全局注册表并重绑活 ctx，再补挂 Fetch 路由。
		try {
			busState.ctx = ctx;
			busState.generation += 1;
			busState.adoptedAtApply = endpointRegistry.size;
			busState.lastApplyAt = nowIso();
			if (busState.adoptedAtApply > 0) {
				logger?.info?.(`dsh-host-compat: 总线自愈收养 ${busState.adoptedAtApply} 个端点（第 ${busState.generation} 代）⇒ 将补挂 Fetch 路由`);
			}
		} catch (err) {
			warn(`总线自愈初始化失败（本次按空注册表运行）: ${String(err?.message ?? err)}`);
		}
		try {
			// ②b P1-1 additive ＋ **批 4 件②「丙」第 3 键 `onReady(cb)`**（`#A98` 补充约束①）：
		//   `compatBus` 键集**可见可查**；旧版/桩 bus 只有两键 ⇒ 消费方须如实降级、**不得抛崩**。
		ctx.provide?.("compatBus", {
			registerEndpoint,
			listEndpoints,
			/** ★0.1.25 additive：注销端点（消费方 dispose 时调；旧版 bus 无此键 ⇒ 消费方须按缺能力降级）。永不 throw。 */
			unregisterEndpoint,
			/** 订阅「服务类能力首次就绪」（含 **catch-up**：订阅时已就绪 ⇒ 立即回调一次）。
			 *  @returns `{ok:true, ready, unsubscribes}` | `{ok:false, reason}` —— **永不 throw**。 */
			onReady: (cb) => onReadySubscribe(cb),
			/** 就绪面只读读数（判据用）：`{fired, subs, lastRpcHandle, generation}`。 */
			readyStats: () => readyStats(),
			/** ★0.1.25 additive：总线自愈读数（代数/收养端点/恢复路由）。永不 throw。 */
			busStats: () => busStats()
		});
		} catch (err) {
			warn(`compatBus 服务注册失败 (${String(err?.message ?? err)}) → 端点注册面不可用（读通道随之降级）`);
		}

		// ②c P1-2：把 §4.4 的写入 sink 解析器注入 seams（**中间件是唯一持有宿主 ctx 的地方**；
		// 解析一律「字面量 + 惰性 + try/catch」——服务可能后到/退出，**禁止** apply 期缓存服务引用）。
		rootCtx = ctx;
		// ★`#A66`：把根上下文交给 seams（`rpcHandle` 探测的兜底视野；见 seams `setProbeRootCtx`）
		try { setProbeRootCtx(rootCtx); } catch { /* 旧 seams 无此导出 ⇒ 忽略 */ }
		// ★`#A66`：给 `appendNotice` 注入会话解析器（banner-kit 的 emit 传 null session）
		try {
			setSessionResolver((sid) => {
				try { return rootCtx?.get?.("agents")?.get?.(sid)?.session || null; } catch { return null; }
			});
		} catch { /* 旧 seams ⇒ 忽略 */ }
		try {
			setNoticeSinkResolver(() => noticeSinkOf());
		} catch (err) {
			warn(`§4.4 写入 sink 注入失败 (${String(err?.message ?? err)}) → 横幅写自有 store 面将降级为 reason:"noticeState"`);
		}

		// ★2026-11-24 增补 r6：Agent Teams 团队成员判定（seam `teamMemberOf`）。
		//   宿主接触点**全在本文件**（字面量 ctx.get + 惰性 + try/catch）；seams 纯函数零宿主接触。
		//   服务可能晚到/退出 ⇒ 每次调用现解析，**禁止** apply 期缓存服务引用。
		try {
			setTeamResolvers({
				teamService: () => { try { return rootCtx?.get?.("agentTeams") || null; } catch { return null; } },
				agentOf: (sid) => { try { return rootCtx?.get?.("agents")?.get?.(sid) || null; } catch { return null; } }
			});
		} catch { /* 旧 seams ⇒ 忽略（插件方按缺能力降级） */ }

		// ★2026-12-11 增补（任务队列附件支持，用户「可以」批准方向）：宿主附件库 seam。
		//   同 r6 手法：宿主接触点**全在本文件**（字面量 ctx.get + 惰性 + try/catch），seams 纯函数零宿主接触；
		//   服务可能晚到/退出 ⇒ 每次调用现解析，**禁止** apply 期缓存服务引用。
		try {
			setAttachmentsResolver(() => { try { return rootCtx?.get?.("attachments") || null; } catch { return null; } });
		} catch { /* 旧 seams ⇒ 忽略（消费方按缺能力降级） */ }

		const rpc = tryRegisterOwnRpc(); // ③（幂等：成功过即跳过）
		if (!rpc.ok) warn(`RPC 通道 ${CHANNEL} 注册失败 (${rpc.reason})`);
		// ★`#A55` 步1/步3：0.2.2 通道面 = `/api/host-compat/<endpoint>` 精确 Fetch 路由（复用 /api cookie 门禁）。
		// ★0.1.26（2026-12-07 真机 hot-toggle 修正）：`fetchRouteSet` 必须**每次 apply 重置**。
		//   背景：entry 级热重载/关再开（Plugin Manager set_plugin / set_bundle 关再开）在模块**未被替换**时
		//   会复用同一模块实例 ⇒ 模块级 Set 仍记着上一代路径 ⇒ ensureFetchRoute 误判 "already" 不补挂 ⇒ /api/* 404。
		//   真 HMR 模块替换会重新求值模块（Set 天然为空）⇒ 本重置只影响「同模块 re-apply」，两种路径都正确。
		//   真机读数：0.1.25 关再开 include:host-compat 后 status 报「第2代 收养7/恢复7」但 HTTP 仍 404，即此缺陷。
		fetchRouteSet = new Set();
		fetchRouteFailures = 0;
		fetchRouteLastReason = "";
		// ★`#A56`：host-compat **自身**端点（status/dismiss）不在 compatBus 里 ⇒ 单独补注册（同一条 rpcHandler）
		try {
			ensureFetchRoute("status", rpcHandler);
			ensureFetchRoute("dismiss", rpcHandler);
			ensureFetchRoute("ui.get", rpcHandler);
			ensureFetchRoute("ui.set", rpcHandler);
			// ★0.1.17（B 线）：助手模式端点（additive；与 status/dismiss/ui.* 同一 rpcHandler）
			ensureFetchRoute("assistant.get", rpcHandler);
			ensureFetchRoute("assistant.set", rpcHandler);
		} catch (err) {
			warn(`自身端点 Fetch 路由注册异常: ${String(err?.message ?? err)}`);
		}
		const flushed = flushFetchRoutes();
		busState.restoredRoutes = flushed.ok;
		const viaFetch = fetchRouteSet.size > 0;
		setRpcRegistration({
			via: rpc.ok ? "rpc" : (viaFetch ? "fetch" : "none"),
			ok: rpc.ok === true || viaFetch === true,
			reason: rpc.ok || viaFetch ? "" : String(rpc.reason ?? fetchRouteLastReason ?? "unknown"),
			routes: fetchRouteSet.size,
			failed: flushed.failed
		});
		if (!rpc.ok) warn(`旧通道 rpc.handle 不可用（${rpc.reason}）⇒ 已改用 /api Fetch 路由 ${fetchRouteSet.size} 条${flushed.failed ? `（另有 ${flushed.failed} 条失败：${fetchRouteLastReason}）` : ""}`);
		if (busState.adoptedAtApply > 0) {
			logger?.info?.(`dsh-host-compat: 注册自愈完成 ⇒ 收养端点 ${busState.adoptedAtApply} 个、路由恢复 ${busState.restoredRoutes} 条（失败 ${flushed.failed}）`);
		}

		// ③b ★「丙」（批 4 件②）：**必须覆盖 host-compat 自身**（`#A96` 裁定③）——它既播报也需自订阅
		try {
			subscribeReady();
		} catch (err) {
			readySubState = "failed";
			readySubReason = `就绪订阅异常: ${String(err?.message ?? err)}`;
			warn(`dsh-host-compat: ${readySubReason}`);
		}

		const own = probe(OWN_REQUIRES, OWN_ID, VERSION, ctx); // ④
		// ★`#A55` 步3：**实际注册结果**进面板（不能只判方法存在）；两路都失败 ⇒ 如实 DEGRADED 并点名。
		const reg = rpcRegistrationState();
		const channelOk = reg?.ok === true;
		const channelNote = reg === null
			? "通道面: 未尝试"
			: channelOk
				? `通道面: OK（${reg.via === "fetch" ? `fetch ${reg.routes} 条 /api/host-compat/*` : "rpc.handle 旧通道"}）`
				: `通道面: **未注册**（rpc.handle 与 fetch 均失败：${reg.reason}）`;
		// ★`#A57`：自身已走 Fetch 面时，`rpcHandle`（旧通道）失败**不构成降级** —— 只按"其余能力 + 通道面"判定
		const ownMissing = own.missing.filter((k) => !(channelOk && k === "rpcHandle"));
		const ownBlocked = (own.blocked || []).filter((k) => !(channelOk && k === "rpcHandle"));
		const ownState = ownBlocked.length ? "BLOCKED" : (ownMissing.length ? "DEGRADED" : "OK");
		const stateOut = ownState === "OK" && !channelOk && reg !== null ? "DEGRADED" : ownState;
		// 去重（`#A55` 曾出现 missing ["rpcHandle","rpcHandle"]）
		const missingOut = channelOk || reg === null
			? [...new Set(ownMissing)]
			: [...new Set([...ownMissing, "rpcHandle"])];
		report({
			...own,
			state: stateOut,
			missing: missingOut,
			id: OWN_ID,
			version: VERSION,
			// ★`#A60` 步2：note 与 `state/missing` **同源**（此前 note 用过滤前 `own.missing`，会出现
			//   `state=OK` 却写"缺失 rpcHandle"的自相矛盾）
			note: `${ownState === "OK" ? "适配层自身能力齐备" : `适配层自身能力缺失: ${[...ownMissing, ...ownBlocked].join(", ") || "(未列明)"}`}｜ ${channelNote}｜ 会话喂入注入点(apply 时快照): ${observeSessionState}｜ 就绪订阅: ${readySubState}${readySubReason ? `(${readySubReason})` : ""}｜ 注册自愈: 第${busState.generation}代${busState.adoptedAtApply > 0 ? `, 收养端点${busState.adoptedAtApply}个/恢复路由${busState.restoredRoutes}条(失败${flushed.failed})` : ""}`
		});
		// 0.1.56 动态刷新 + 自愈：loader 稳定后补写一次；运行期事件/ TTL 刷新（状态未变不写）
		startDynamicRefresh(ctx);

		// ⑤b 0.1.13：静态资源路由（旧内核弹层修复脚本）＋ 团队默认开启钩子
		try { registerAssetRoutes(); } catch (err) { warn(`资源路由注册异常: ${String(err?.message ?? err)}`); }
		try { installTeamDefaultHook(); } catch (err) { warn(`团队默认开启钩子安装异常: ${String(err?.message ?? err)}`); }

		if (typeof ctx?.on === "function") { // ⑤
			ctx.on("session/created", (session) => {
				notifyObserveSession(session, null); // 2a-2 T1a：可选喂入（缺失/异常 = no-op；**不改** 下面 defer 的既有语义）
				defer(() => maybeInjectBanner(session));
			}, { global: true });
			ctx.on(
				"session/event",
				(session, event) => {
					// §12.8 裁定 (A)：**每个事件**都转发（增量 O(1)/事件）；白名单在消费者侧早退
					notifyObserveSession(session, event);
					if (event?.type === "turn/start") defer(() => maybeInjectBanner(session)); // 既有行为一字不变
				},
				{ global: true }
			);
		}

		logger?.info?.(
			`dsh-host-compat: 就绪 v${VERSION}（宿主 ${info.version ?? "未知"}，状态 ${buildStatus().state}，通道 ${CHANNEL}${rpc.ok ? "" : " 未注册"}）`
		);
	} catch (err) {
		warn(`apply 异常已忽略（不阻断宿主装配）: ${String(err?.message ?? err)}`);
	}
}

/* ------------------------------------------------------------------ 主入口转出（§4.8/§4.9/§4.10 见上面的实现） */

export { hostInfo, probe };
