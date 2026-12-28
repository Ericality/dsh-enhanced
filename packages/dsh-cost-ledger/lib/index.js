import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
/** ★批7 `T15`（`#A342`）：横幅卡的**真实身份** ⇒ 32 hex `cardId`（形状由 `dsh-banner-kit` 校验：非法 ⇒ 整条被拒 ⇒ 故必须 32 hex）。
 *  口径 = **该卡既有身份输入**（同 `ctxKey` 同源）；本卡语义 = **每回合一张**（`turn`）⇒ 稳定身份，缺身份输入 ⇒ 显式 `null`（走旧路径，不伪造）。 */
const _cardId = (ns, ...parts) => (parts.some((x) => x === null || x === undefined || x === "") ? null
	: createHash("sha256").update([ns, ...parts].join("|")).digest("hex").slice(0, 32));
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
import { homedir } from "node:os";
import { join as joinPath } from "node:path";

/** 数据根：DSH_HOME（缺省 ~/.dsh）；本插件自有数据落 <root>/plugin-data/cost-ledger/。 */
const DSH_HOME = process.env.DSH_HOME || joinPath(homedir(), ".dsh");
const PLUGIN_DATA = joinPath(DSH_HOME, "plugin-data", "cost-ledger");
/** 2026-12-17 首批 SQLite 迁移：账本/配置/额度状态统一落 cost-ledger.db；旧 JSON 只读留档。 */
const LEDGER_DB_FILE = process.env.DSH_COST_LEDGER_DB_FILE || joinPath(PLUGIN_DATA, "cost-ledger.db");
/** SQLite 存储运行态：由 apply() 开头 initStorage() 设置；sqlite / degraded（库坏、helper 不可用或自动迁移失败：旧 JSON 仅只读应急，运行时唯一写面=SQLite）/ uninitialized。 */
let storage = { mode: "uninitialized", store: null, mod: null, error: "", note: "", dbFile: LEDGER_DB_FILE, migration: null };

// ---------- 插件配置（/api/cost-ledger/config，落 plugin-data/cost-ledger/settings.json，schemaVersion 1） ----------
const SETTINGS_FILE = process.env.DSH_COST_LEDGER_SETTINGS_FILE || joinPath(PLUGIN_DATA, "settings.json");
/** 左栏入口等界面偏好（2026-11-27 插件统一优化 d.3）：独立 ui.json，只写本插件自有数据。 */
const UI_FILE = process.env.DSH_COST_LEDGER_UI_FILE || joinPath(PLUGIN_DATA, "ui.json");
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
	const next = normalizeUi({ ...(await readUiPrefs()), ...(patch || {}) });
	if (storage.mode === "sqlite") {
		const w = storage.mod.writeKv(storage.store, "ui", next);
		return w.ok ? { ok: true, ui: next } : { ok: false, error: { code: "internal", message: `ui 写库失败: ${w.error}` } };
	}
	return { ok: false, error: { code: "internal", message: `存储降级（只读），ui 写入停用: ${storage.error || "SQLite 不可用"}` } };
}
const SETTINGS_SCHEMA = 1;
// 默认值 = 改造前常量（LEDGER_MAX_ENTRIES = 50），默认折叠/注入与旧行为一致
const SETTINGS_DEFAULTS = Object.freeze({ maxEntriesPerSession: 50, defaultCollapsed: true, injectTurnCard: true, quotaSources: [] });
const QUOTA_KINDS = Object.freeze(["auto", "opencode", "deepseek", "none"]);
/** 手动额度来源条目归一化（settings / RPC 共用；最多 20 条，非法条目丢弃）。 */
function cleanQuotaSources(input) {
	if (!Array.isArray(input)) return [];
	const out = [];
	for (const raw of input.slice(0, 20)) {
		if (!raw || typeof raw !== "object") continue;
		const id = String(raw.id ?? "").trim().slice(0, 80);
		if (!id) continue;
		const kind = QUOTA_KINDS.includes(raw.kind) ? raw.kind : "auto";
		const name = String(raw.name ?? "").trim().slice(0, 80);
		const ref = String(raw.ref ?? "").trim().slice(0, 64);
		out.push({ id, name, kind, ref });
	}
	return out;
}
const SETTINGS_NUMBERS = Object.freeze({ maxEntriesPerSession: [5, 500] });
const SETTINGS_BOOLS = Object.freeze(["defaultCollapsed", "injectTurnCard"]);
/** 归一化：缺省/坏值一律回默认值。 */
function cleanSettings(input) {
	const src = input && typeof input === "object" ? input : {};
	const out = { ...SETTINGS_DEFAULTS };
	for (const [key, [min, max]] of Object.entries(SETTINGS_NUMBERS)) {
		const v = src[key];
		if (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max) out[key] = v;
	}
	for (const key of SETTINGS_BOOLS) if (typeof src[key] === "boolean") out[key] = src[key];
	out.quotaSources = cleanQuotaSources(src.quotaSources);
	return out;
}

/** 现读配置（SQLite KV 或旧 JSON；缺失/损坏回默认值，永不 throw）。 */
async function readSettings() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.readKv(storage.store, "settings", null);
		if (!r.ok) { LOG(`settings 读取失败: ${r.error}`); return { ...SETTINGS_DEFAULTS }; }
		return cleanSettings(r.value && typeof r.value === "object" && r.value.settings ? r.value.settings : r.value);
	}
	try {
		const raw = JSON.parse(await readFile(SETTINGS_FILE, "utf8"));
		return cleanSettings(raw && typeof raw === "object" && raw.settings ? raw.settings : raw);
	} catch {
		return { ...SETTINGS_DEFAULTS };
	}
}

/** 落盘（合并后写全量，schemaVersion 1；SQLite KV 或旧 JSON）。 */
async function writeSettings(patch) {
	const next = cleanSettings({ ...(await readSettings()), ...(patch || {}) });
	if (storage.mode === "sqlite") {
		const w = storage.mod.writeKv(storage.store, "settings", { schemaVersion: SETTINGS_SCHEMA, settings: next });
		return w.ok ? { ok: true, settings: next } : { ok: false, message: `settings 写库失败: ${w.error}` };
	}
	return { ok: false, message: `存储降级（只读），settings 写入停用: ${storage.error || "SQLite 不可用"}` };
}

/** set 的前置校验：类型与范围不符 ⇒ ok:false（原值不变）。 */
function validateSettings(payload) {
	const src = payload && typeof payload === "object" && payload.settings && typeof payload.settings === "object" ? payload.settings : payload;
	if (!src || typeof src !== "object") return { ok: false, message: "缺少配置对象" };
	const patch = {};
	for (const [key, value] of Object.entries(src)) {
		if (Object.hasOwn(SETTINGS_NUMBERS, key)) {
			const [min, max] = SETTINGS_NUMBERS[key];
			if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return { ok: false, message: `${key} 必须是 ${min} 到 ${max} 之间的数字` };
			patch[key] = value;
		} else if (SETTINGS_BOOLS.includes(key)) {
			if (typeof value !== "boolean") return { ok: false, message: `${key} 必须是布尔值` };
			patch[key] = value;
		} else if (key === "quotaSources") {
			if (!Array.isArray(value)) return { ok: false, message: "quotaSources 必须是数组" };
			patch.quotaSources = cleanQuotaSources(value);
		} else {
			return { ok: false, message: `未知字段 ${key}` };
		}
	}
	if (!Object.keys(patch).length) return { ok: false, message: "没有可保存的字段" };
	return { ok: true, patch };
}

/** 注册 /api/cost-ledger/config 的 get / set / reset（经 host-compat 通道面；失败如实 warn）。 */
function registerConfigApi(ctx) {
	const handler = async (endpoint, payload) => {
		try {
			if (endpoint === "get") return { ok: true, value: { settings: await readSettings(), defaults: { ...SETTINGS_DEFAULTS } } };
			if (endpoint === "quota/state") {
				const settings = await readSettings();
				const st = await loadQuotaState();
				const attempts = Object.values(st.attempts || {});
				const entries = [];
				for (const e of (settings.quotaSources || [])) {
					const ref = e.kind === "opencode" ? (e.ref || quotaDefaultRef("sub", e.id)) : e.kind === "deepseek" ? (e.ref || "DEEPSEEK_API_KEY") : "";
					const refAvailable = ref ? !!(await readCredentialRef(ref)) : null;
					const last = attempts.find((a) => quotaNorm(a.provider) === quotaNorm(e.id) || (e.name && quotaNorm(a.provider) === quotaNorm(e.name))) || null;
					entries.push({ ...e, refResolved: ref, refAvailable, last });
				}
				const auto = attempts.filter((a) => !entries.some((e) => quotaNorm(a.provider) === quotaNorm(e.id) || (e.name && quotaNorm(a.provider) === quotaNorm(e.name))));
				// 公共 provider 列表（宿主 llm 服务；用于配置卡自动带出 id/显示名；取不到就空，不报错）
				const providers = [];
				try {
					const llm = ctx.get("llm");
					const arr = llm && typeof llm.listProviders === "function" ? llm.listProviders() : null;
					if (Array.isArray(arr)) {
						for (const pv of arr) {
							if (!pv) continue;
							const id = String(pv.id || pv.provider || "");
							if (!id) continue;
							providers.push({ id, name: String(pv.name || pv.displayName || id) });
						}
					}
				} catch { /* llm 服务不可用 ⇒ 仅返回空列表 */ }
				return { ok: true, value: { entries, auto, providers } };
			}
			if (endpoint === "quota/test") {
				const raw = payload && typeof payload === "object" && payload.entry && typeof payload.entry === "object" ? payload.entry : payload;
				const clean = cleanQuotaSources([raw || {}])[0];
				const provider = String((raw && raw.provider) || (clean && clean.id) || "").trim();
				if (!provider) return { ok: false, error: { code: "bad-request", message: "缺少 provider" } };
				const q = await fetchQuota(provider, clean ? [clean] : []);
				void recordQuotaAttempt(q);
				return { ok: true, value: { ok: q.kind === "balance" || q.kind === "sub", result: q } };
			}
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
			if (endpoint === "ui.get") return { ok: true, value: { ui: await readUiPrefs() } };
			if (endpoint === "ui.set") {
				const raw = payload && payload.ui && typeof payload.ui === "object" ? payload.ui : payload;
				if (!raw || typeof raw !== "object") return { ok: false, error: { code: "bad-request", message: "缺少 ui 对象" } };
				const patch = {};
				for (const [k, v] of Object.entries(raw)) {
					if (k !== "sidebarEntry") return { ok: false, error: { code: "bad-request", message: "未知字段 ui." + k } };
					if (typeof v !== "boolean") return { ok: false, error: { code: "bad-request", message: "ui.sidebarEntry 必须是布尔值" } };
					patch.sidebarEntry = v;
				}
				if (!Object.keys(patch).length) return { ok: false, error: { code: "bad-request", message: "ui 没有可保存的字段" } };
				const w = await writeUiPrefs(patch);
				return w.ok ? { ok: true, value: { ui: w.ui } } : w;
			}
			return { ok: false, error: { code: "bad-request", message: `未知端点 ${endpoint}` } };
		} catch (err) {
			ctx.logger?.warn?.(`dsh-cost-ledger: /api/cost-ledger/config ${endpoint} 失败: ${String(err?.message ?? err)}`);
			return { ok: false, error: { code: "internal", message: String(err?.message ?? err) } };
		}
	};
	import("@ericality/dsh-host-compat/seams").then((seams) => {
		if (typeof seams?.channelFace !== "function") { ctx.logger?.warn?.("dsh-cost-ledger: host-compat 未提供 channelFace，/api/cost-ledger/config 不可用"); return; }
		const face = seams.channelFace(ctx, "/cost-ledger/config", ["get", "set", "reset", "ui.get", "ui.set", "quota/state", "quota/test"], handler);
		if (!face?.ok) ctx.logger?.warn?.(`dsh-cost-ledger: /api/cost-ledger/config 注册失败 ${JSON.stringify(face?.results ?? [])}`);
	}).catch((err) => { ctx.logger?.warn?.(`dsh-cost-ledger: host-compat 加载失败 ${String(err?.message ?? err)}`); });
}
const COMPAT_DIR = process.env.DSH_COMPAT_DIR || joinPath(DSH_HOME, "plugin-data", "host-compat");
const LOG_DIR = joinPath(DSH_HOME, "logs", "cost-ledger");
// v0.3.3 (2026-09-14): 模型工具 session_cost —— agent 自查实时费用
// (算式复用本插件既有 costOf / tierOf / resolvePrices, 不新写公式; 出处见
//  docs/待办/2026-09-14-实时费用工具与人工删队取消-讨论稿.md §A)
import { defineTool } from "@deepseek-ai/dsh-tools";

/**
 * @deepseek-ai/dsh-cost-ledger (本地辅助插件, 非官方包)
 *
 * 会话账本: 回合结束 (turn/end) 自动记账 —— 每回合注入一张 ledger 横幅卡片
 * (青绿家族, 由 dsh-notice-banner client 渲染), 记录:
 *   - 当前会话费用合计预估 (复用 /cost 口径: projcache tokenUsage × 定价)
 *   - 与上次计算相比的差值 (本回合增量)
 *   - 本会话历史纪录 (每次计算的 {回合, 时间, 合计, 差值})
 *
 * 数据设计 (用户确认):
 *   - 每回合结束追加一张新卡 (独立 context ledger-<seq>, 不替换, 不刷屏: 默认折叠)
 *   - 历史按会话 id 分桶存 $DSH_HOME/cost-ledger.json (每会话最多 50 条), 不全局共享
 *   - 所有卡片共享同一份账本: 客户端展开卡片时经 /cost-ledger RPC 通道实时拉取
 *     (零 token, 与 dsh-taskqueue /queue 同机制) → 任何旧卡片点开都与最新卡片一致;
 *     RPC 失败回退横幅内嵌的静态快照
 *   - 统计格 (合计/本回合/次数) = 该卡创建时刻的快照 (记录当时账本状态)
 *
 * 定价: 状态缓存(30min) → 官方定价页 → 内置常量 (与 cost-guard 同款回退链)。
 * 零 token: 横幅为非 surface 事件 (不进模型历史); RPC 不消耗模型 token。
 */
export const name = "dsh-cost-ledger";
// v0.3.3: 追加 "tools"/"commands" —— 注册模型工具 session_cost + 斜杠命令 /cost-now
// (仅追加, 不改顺序; 与 dsh-graceful-restart / dsh-taskqueue 同一写法)
export const inject = ["commands", "tools", "connection"];

const PROJCACHE_FILE = joinPath(DSH_HOME, "storages", "session_projcache.json");
// ---- projcache 兼容读取 (2026-09-10, 0.1.2 适配) ----
// 0.1.2 起投影缓存按会话分片落盘 <root>/session_projcache/sessions/<sid>.json
// (镜像 dsh-session-projection-cache 自述: "per-record ... one document per session
//  ... instead of the whole unit"); 单体 session_projcache.json 自 09-09 05:31 起不再更新,
// 只作历史会话回退。旧代码只读单体表 → 新会话无数据 / 老会话数值陈旧 (生产实测)。
const PROJCACHE_SHARD_DIR = joinPath(DSH_HOME, "storages", "session_projcache", "sessions");

// ================= host-compat 能力声明 (阶段 1 契约 §3; RD-1) =================
/** 本插件声明需要的能力 (§3 key; 必须与 package.json `dshCompat.seams` 集合相等 — RD-1) */
const REQUIRES = ["sessionAppend", "eventTypeRegistry", "projcache", "rpcHandle", "commands", "tools"]; // ★RD-1：注册仍有 seamFn("rpcHandle") 的 fail-safe 回退路径 ⇒ REQUIRES 必须 == dshCompat.seams；#A59 的通道面走 channelFace 不变
/** 缺这些能力 ⇒ BLOCKED (§3/D1: 缺失会写坏数据 — 未注册事件类型进会话日志 ⇒ 会话无法加载) */
/** 缺这些能力 ⇒ **路径级** BLOCKED (RD-20; 与 package.json `dshCompat.blocked` 同源, 此处仅为"读 package.json 失败"时的回退) */
const BLOCKED_FALLBACK = ["eventTypeRegistry"];
/** §3 key → §4 seam 函数名 (§4 v1 冻结面; 缺 key 即视为该面不可用) */
const SEAM_OF = { sessionAppend: "appendNotice", eventTypeRegistry: "ensureEventTypes", rpcHandle: "rpcHandle" };
/** §3 `projcache` 探测 = 路径/形状探测 (本插件直读文件, 不经宿主 API) */
function projcacheReadable() {
	try { return existsSync(PROJCACHE_FILE) || existsSync(PROJCACHE_SHARD_DIR); } catch { return false; }
}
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
		ctx.logger?.warn?.(`dsh-cost-ledger: 适配状态分片写入失败 (仅内存态): ${String(err?.message ?? err)}`);
	}
}

// ================= 共享库动态加载 (契约 §10.1: 禁静态 import 共享包) =================
/** 本插件告警出口 (apply 内接 ctx.logger.warn; 未接时退回 debug 文件) */
let logWarn = null;
function LOG(msg) {
	try { (logWarn ?? debug)(`[${name}] ${msg}`); } catch { /* noop */ }
}
/** RD-43/RD-26/RD-37: 共享库缺失 ⇒ 上报 (apply 内注入; 未注入时静默) */
let reportDegraded = null;

// ---- RD-43: 动态加载取价/计费库 `@ericality/dsh-cost-pricing` ----
/** RD-43 内置兜底常量 (契约 §2.6「纯数据常量」唯一豁免; 2026-09-13 官方页 Flash 列, ¥/百万tokens) */
const FALLBACK_PRICES = {
	peak: { inputMiss: 2, inputHit: 0.04, output: 8 },
	offpeak: { inputMiss: 1, inputHit: 0.02, output: 4 }
};
/**
 * RD-43 降级垫片: **仅**当共享取价库不可加载时使用。
 * 只含「纯数据常量 + 契约 §2.1 的时段规则/计费算式」——**不含**解析逻辑、**不含** URL、**不抓页**;
 * projcache 读取一律**停用**(空结果), **不写第二套 fs 实现** (契约 §10.2 / D12)。
 */
const DEGRADED_PRICING = {
	degraded: false,
	reasons: [],
	loadPrices: async () => ({ prices: FALLBACK_PRICES, source: "内置常量" }),
	// ★批2a：**本地不再自算时段**（点判定唯一权威 = `@ericality/dsh-cost-tier`，经 `@ericality/dsh-cost-pricing` 转发）。
	//   本垫片只在共享库整体不可加载时使用 ⇒ 时段判定**如实降级**：保守按 `peak`（宁可多算不可少算）＋ 置降级标记。
	tierOf: () => { DEGRADED_PRICING.degraded = true; if (!DEGRADED_PRICING.reasons.length) DEGRADED_PRICING.reasons.push("共享取价/时段库不可加载 ⇒ 时段判定降级：保守按 peak（批2a 起本地不再自算）"); return "peak"; },
	costOf: (totals, price, opts = {}) => {
		const t = totals ?? {}, p = price ?? {};
		const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
		return ((n(t.uncachedInputTokens) + n(t.cacheWriteTokens)) * n(p.inputMiss)
			+ n(t.cacheReadTokens) * n(p.inputHit)
			+ n(t.outputTokens) * n(p.output)) / 1e6
			+ (n(opts?.reasoning) * n(p.output)) / 1e6;
	},
	readProjcacheAll: async () => ({}),
	readProjcacheOne: async () => null
};
let pricingMod;             // undefined = 尚未尝试
let pricingDead = false;    // true = 已判定不可用（不重试）
/** 取价库 (RD-43): 动态 import 成功 ⇒ 真库; 失败 ⇒ DEGRADED_PRICING + 一行 warn (永不 throw) */
async function pricingLib() {
	if (pricingMod !== undefined) return pricingMod ?? DEGRADED_PRICING;
	if (pricingDead) return DEGRADED_PRICING;
	try {
		pricingMod = await import("@ericality/dsh-cost-pricing");
			await pricingMod?.warmTier?.();   // 批2a：预热时段权威（失败不抛，垫片如实降级）
	} catch (err) {
		pricingDead = true; pricingMod = null;
		LOG(`取价库缺失 → 用内置常量: ${String(err?.message ?? err)}`);
		reportDegraded?.("cost-pricing", "取价库缺失 → 用内置常量");
	}
	return pricingMod ?? DEGRADED_PRICING;
}

// ---- RD-37: 动态加载 reconcile (契约 §10.1 禁静态 import 共享包) ----
let reconcileMod;             // undefined = 尚未尝试
let reconcileDead = false;    // true = 已判定不可用（不重试）
export async function loadReconcile() {
	if (reconcileMod !== undefined) return reconcileMod;
	if (reconcileDead) return null;
	try {
		reconcileMod = await import("@ericality/dsh-reconcile");
	} catch (err) {
		reconcileDead = true; reconcileMod = null;
		LOG(`reconcile 不可用 → 对账路径停用: ${String(err?.message ?? err)}`);
		reportDegraded?.("reconcile", "reconcile 缺失 → 对账路径停用");   // 有 host-compat 的插件必须上报
	}
	return reconcileMod;
}

// ---- RD-26/RD-28: 动态加载横幅库 `@ericality/dsh-banner-kit` ----
let bannerKitMod;             // undefined = 尚未尝试
let bannerKitDead = false;    // true = 已判定不可用（不重试）
export async function loadBannerKit() {
	if (bannerKitMod !== undefined) return bannerKitMod;
	if (bannerKitDead) return null;
	try {
		bannerKitMod = await import("@ericality/dsh-banner-kit");
		// ★段2 `B6`（2026-09-29，"不得静默" · WRAP-B6）：emit **拒收**（形状非法）⇒ **必须面板可见 ＋ 点名** ——
		//   经中间件 `wrapBannerKit` 包一层（emit 非 ok 且属拒收 ⇒ 落 store ① `rejected` ⇒ 面板 `rejectedByReason`）。
		//   中间件不可用/旧版（无该面）⇒ **原样使用模块**（不伪造、不回落直连宿主）。
		try {
			const _smB6 = await import("@ericality/dsh-host-compat/seams");
			if (typeof _smB6.wrapBannerKit === "function") bannerKitMod = _smB6.wrapBannerKit(bannerKitMod, "dsh-cost-ledger");
		} catch { /* 中间件不可用 ⇒ 保持原模块（随后 emit 自身会如实返回原因） */ }
	} catch (err) {
		bannerKitDead = true; bannerKitMod = null;
		LOG(`banner-kit 不可用 → 横幅注入停用: ${String(err?.message ?? err)}`);
		reportDegraded?.("banner-kit", "banner-kit 缺失 → 横幅注入停用");
	}
	return bannerKitMod;
}

/** 取价 (RD-43): 共享库 loadPrices (缓存/解析/回退链全在库里) → 缺库降级内置常量。永不 throw */
async function resolvePrices(opts) {
	const m = await pricingLib();
	try {
		const r = await m.loadPrices(opts);
		if (r?.prices) return { prices: r.prices, source: r.source ?? "内置常量" };
	} catch (err) {
		LOG(`取价库调用异常 → 用内置常量: ${String(err?.message ?? err)}`);
	}
	return { prices: FALLBACK_PRICES, source: "内置常量" };
}
/** 全部会话 record: 共享库导出; 缺库 ⇒ 停用(空) */
async function readProjcacheAll() {
	try { return await (await pricingLib()).readProjcacheAll(); } catch { return {}; }
}
/** 单会话 record: 共享库导出 (分片优先, 单体回退); 缺库 ⇒ 停用(null) */
async function readProjcacheOne(sid) {
	try { return await (await pricingLib()).readProjcacheOne(sid); } catch { return null; }
}
/** 时段判定 (逐字复刻口径): 共享库已加载 ⇒ tierOf(ms); 缺库 ⇒ 降级垫片同规则（保守 peak） */
function tierOf(ms) {
	const f = pricingMod?.tierOf;
	return typeof f === "function" ? f(ms) : DEGRADED_PRICING.tierOf(ms);
}
/** 时段判据健康态（v0.3.9：缺 cost-tier / 未预热 ⇒ 降级＝保守 peak，必须卡片可见）。
 *  来源：`@ericality/dsh-cost-pricing` 的 `tierHealth()`（权威在 `@ericality/dsh-cost-tier`）；
 *  共享库整体缺失 ⇒ 垫片恒集 `degraded`。本插件**不自算时段**（批2a 口径）。 */
function tierHealthNow() {
	try {
		const h = pricingMod?.tierHealth;
		if (typeof h === "function") { const r = h(); return { degraded: r?.degraded === true, reasons: Array.isArray(r?.reasons) ? r.reasons : [], authority: r?.authority ?? "@ericality/dsh-cost-tier" }; }
		if (pricingMod) return { degraded: true, reasons: ["共享取价库无 tierHealth ⇒ 无法确认时段判据就绪"], authority: "unknown" };
	} catch { /* 落到垫片 */ }
	return { degraded: DEGRADED_PRICING.degraded === true, reasons: [...DEGRADED_PRICING.reasons], authority: "@ericality/dsh-cost-tier" };
}
/** 计费 (RD-30): 共享库 costOf(totals, price, {reasoning}); 缺库 ⇒ 降级垫片同算式 */
function costOf(totals, price, opts) {
	const f = pricingMod?.costOf;
	return typeof f === "function" ? f(totals, price, opts) : DEGRADED_PRICING.costOf(totals, price, opts);
}

// ================= v0.3.9 峰谷分段计价（用户 2026-11-26 00:00 报告「跨峰谷/跨天金额不准」） =================
// 定因（事实见 log/迁移/W10-修复/2026-11-26-W10l-cost-ledger-峰谷分段.md）：0.3.8 及以前
//   ①`total = costOf(projcache 累计 tokens, 写账时刻那一档单价)` —— 会话一旦跨峰谷/跨天，
//     历史用量被**当前时段单价整笔重算** ⇒ 峰段按谷价少算、谷段按峰价多算；
//   ②`delta = total − 上条 total` 因此跟着失真；③`session_cost`/`/cost-now` 同病。
// 可精确到「每次模型请求」的依据（2026-11-26 现读，26/26 真实跨时段会话逐字段相等）：
//   宿主每次模型请求都有一条结算事件（`assistant/message` 直带 `data.usage`；`assistant/attempt`
//   的 usage 在 `stream` 末帧），事件自带 `time`（`Session.append` 落 `time: Date.now()`，毫秒），
//   宿主 `dsh-token-meter` 的 tokenUsage 投影对同一 `(turn,step)` **替换**、`llm/retry-started` **重置槽位**；
//   本插件按下述同规则折叠逐请求求和，与 projcache `rows.tokenUsage.val.totals` 逐字段相等
//   ⇒ 按**请求结算时刻**定档是精确的（不按回合时长比例拆分）。
// 口径（卡片/工具文本如实标注）：
//   · 每笔请求 = 其结算事件 `time` 所属时段（唯一权威 `@ericality/dsh-cost-tier`，经 cost-pricing 转发）；
//   · 跨边界的那一笔**整笔**归其完成时刻，误差上界 = 单个请求时长（不臆造更细的拆分）；
//   · 累计金额 = 上条已结算 total + 本次增量（**绝不用当前时段单价重算历史**）；
//   · 观察不到的历史/停机窗口 token（插件未运行、观测缓存被淘汰、projcache 滞后）
//     ⇒ 记 `未归属` 桶，**保守按高峰价**计并具名标注（不静默、不假装精确）。
/** 分档键（`unknown` = 未归属，按高峰价保守计） */
const TIER_KEYS = Object.freeze(["peak", "offpeak", "unknown"]);
const zeroTok = () => ({ u: 0, r: 0, w: 0, o: 0 });
const zeroByTier = () => ({ peak: zeroTok(), offpeak: zeroTok(), unknown: zeroTok() });
const TOK_FIELDS = Object.freeze(["u", "r", "w", "o"]);
/** 本进程实例标识：跨重启/重载后 `obs`（本实例累计观测）不可与上条比较 ⇒ 换实例即不取基线 */
const INSTANCE_ID = createHash("sha256").update(`${process.pid}|${Date.now()}|${Math.random()}`).digest("hex").slice(0, 12);
/** 逐会话「逐请求」观测累计（本实例内；技能同 ledgerEventCache 量级，FIFO 淘汰） */
const REQ_METER_MAX = 300;
const reqMeters = new Map(); // sid -> { tokens: {peak,offpeak,unknown}, reasoning: {peak,offpeak,unknown}, lastKey, lastTok, lastTier, lastReasoning }
function reqMeter(sid) {
	let m = reqMeters.get(sid);
	if (!m) {
		m = { tokens: zeroByTier(), reasoning: { peak: 0, offpeak: 0, unknown: 0 }, lastKey: null, lastTok: null, lastTier: null, lastReasoning: 0 };
		reqMeters.set(sid, m);
		if (reqMeters.size > REQ_METER_MAX) reqMeters.delete(reqMeters.keys().next().value);
	}
	return m;
}
/** 逐请求记账：与宿主 tokenUsage 投影同规则（同 (turn,step) 替换；llm/retry-started 重置槽位）。
 *  **只用事件自带 time**（不用 Date.now()）；时段判定走 tierOf（cost-tier 权威）。 */
function meterEvent(session, event) {
	try {
		const sid = String(session?.id ?? "");
		if (!sid || !event?.type) return;
		const m = reqMeter(sid);
		if (event.type === "llm/retry-started") { m.lastKey = null; m.lastTok = null; m.lastTier = null; m.lastReasoning = 0; return; }
		const usage = settlementUsage(event);
		if (!usage) return;
		const tok = { u: usage.inputTokens ?? 0, r: usage.cacheReadTokens ?? 0, w: usage.cacheWriteTokens ?? 0, o: usage.outputTokens ?? 0 };
		const reasoning = usage.reasoningTokens ?? 0;
		const key = `${event.data?.turn ?? "?"}:${event.data?.step ?? "?"}`;
		const tier = tierOf(Number.isFinite(event.time) ? event.time : Date.now());
		// 同一 (turn,step) 的后续样本替换前一样本（前一样本可能落在另一档 ⇒ 从原档扣回）
		if (m.lastKey === key && m.lastTok && m.lastTier) {
			const prevBucket = m.tokens[m.lastTier] ?? m.tokens.unknown;
			for (const f of TOK_FIELDS) prevBucket[f] -= m.lastTok[f] ?? 0;
			m.reasoning[m.lastTier] = Math.max(0, (m.reasoning[m.lastTier] ?? 0) - (m.lastReasoning ?? 0));
		}
		const bucket = m.tokens[tier] ?? (m.tokens[tier] = zeroTok());
		for (const f of TOK_FIELDS) bucket[f] += tok[f];
		m.reasoning[tier] = (m.reasoning[tier] ?? 0) + reasoning;
		m.lastKey = key; m.lastTok = tok; m.lastTier = tier; m.lastReasoning = reasoning;
	} catch { /* ignore */ }
}
/** 本实例观测快照（写进账本条目，供下一条取基线/审计） */
function meterSnapshot(sid) {
	const m = reqMeters.get(String(sid ?? ""));
	if (!m) return { inst: INSTANCE_ID, tokens: zeroByTier(), reasoning: { peak: 0, offpeak: 0, unknown: 0 } };
	const tokens = zeroByTier();
	for (const t of TIER_KEYS) for (const f of TOK_FIELDS) tokens[t][f] = Math.max(0, m.tokens[t]?.[f] ?? 0);
	const reasoning = { peak: Math.max(0, m.reasoning.peak ?? 0), offpeak: Math.max(0, m.reasoning.offpeak ?? 0), unknown: Math.max(0, m.reasoning.unknown ?? 0) };
	return { inst: INSTANCE_ID, tokens, reasoning };
}
/** 把 total 个 token 按观测到的档位分布分摊；和**恒等于** total（余数给观测最多的一档）。
 *  `availTier` 之和 ≥ total 时等比缩放（仅 projcache 滞后臂会走到），不虚构第三档。 */
export function splitByTier(total, availTier) {
	const out = { peak: 0, offpeak: 0, unknown: 0 };
	const n = Number.isFinite(total) && total > 0 ? Math.round(total) : 0;
	if (n <= 0) return out;
	const src = TIER_KEYS.map((k) => ({ k, v: Math.max(0, Math.round(availTier?.[k] ?? 0)) }));
	const sum = src.reduce((a, x) => a + x.v, 0);
	if (sum <= 0) return out;
	if (sum <= n) { for (const x of src) out[x.k] = x.v; return out; }
	let assigned = 0;
	for (const x of src) { out[x.k] = Math.floor((x.v * n) / sum); assigned += out[x.k]; }
	const top = src.slice().sort((a, b) => b.v - a.v)[0];
	out[top.k] += n - assigned;
	return out;
}
/**
 * 纯函数：峰谷分段计价（离线判据与线上同源；无 IO、无时间读取）。
 * @param {object} o
 * @param {object|null} o.usage projcache 累计 totals（权威 token 口径）
 * @param {object|null} o.prev 上一条账本条目（取已结算 total 与 token/分档基线）
 * @param {object|null} o.obs 本实例逐请求观测快照 { inst, tokens:{peak,offpeak,unknown}, reasoning:{...} }
 * @param {object} o.prices { peak:{inputMiss,inputHit,output}, offpeak:{...} }
 * @param {number} [o.reasoning] reasoning 累计值（carry 口径）
 * @param {boolean} [o.tierDegraded] 时段判据降级（缺 cost-tier 等）
 * @returns {{total:number, totalInc:number, incByTier:object, incCostByTier:object, residual:object,
 *   residualCost:number, tiers:object, mode:string, lag:boolean, reasoningDelta:number, reasoningByTier:object, degraded:boolean}}
 */
export function tierAccounting({ usage = null, prev = null, obs = null, prices, reasoning = 0, tierDegraded = false }) {
	const priceOf = (t) => prices?.[t] ?? prices?.peak ?? { inputMiss: 0, inputHit: 0, output: 0 };
	const cum = { u: Number(usage?.uncachedInputTokens) || 0, r: Number(usage?.cacheReadTokens) || 0, w: Number(usage?.cacheWriteTokens) || 0, o: Number(usage?.outputTokens) || 0 };
	const prevCum = { u: Number(prev?.u) || 0, r: Number(prev?.r) || 0, w: Number(prev?.w) || 0, o: Number(prev?.o) || 0 };
	const inc = { u: Math.max(0, cum.u - prevCum.u), r: Math.max(0, cum.r - prevCum.r), w: Math.max(0, cum.w - prevCum.w), o: Math.max(0, cum.o - prevCum.o) };
	// 观测基线：只有同一进程实例的 `obs` 才能与上条 `obs` 相减（重启/重载后本实例观测从 0 起算）
	const sameInst = !!(prev && obs && prev.obsInst && obs.inst && prev.obsInst === obs.inst);
	const prevObs = sameInst ? (prev.obs ?? null) : null;
	const obsTok = { peak: obs?.tokens?.peak ?? zeroTok(), offpeak: obs?.tokens?.offpeak ?? zeroTok(), unknown: obs?.tokens?.unknown ?? zeroTok() };
	const obsReason = { peak: obs?.reasoning?.peak ?? 0, offpeak: obs?.reasoning?.offpeak ?? 0, unknown: obs?.reasoning?.unknown ?? 0 };
	const dObs = zeroByTier();
	for (const t of TIER_KEYS) for (const f of TOK_FIELDS) dObs[t][f] = Math.max(0, (obsTok[t]?.[f] ?? 0) - (prevObs?.tokens?.[t]?.[f] ?? 0));
	const incByTier = zeroByTier();
	const residual = zeroTok();
	let lag = false;
	for (const f of TOK_FIELDS) {
		const avail = TIER_KEYS.reduce((a, t) => a + dObs[t][f], 0);
		if (avail > inc[f]) lag = true;                       // projcache 尚滞后于已观测事件
		const attributed = Math.min(inc[f], avail);
		const dist = splitByTier(attributed, { peak: dObs.peak[f], offpeak: dObs.offpeak[f], unknown: dObs.unknown[f] });
		for (const t of TIER_KEYS) incByTier[t][f] = dist[t];
		residual[f] = inc[f] - attributed;
	}
	// reasoning 增量：累计 carry 值的增量，按观测到的档位分布分摊（残差同样归未归属档）
	const rInc = Math.max(0, (Number(reasoning) || 0) - (Number(prev?.reasoning) || 0));
	const rDeltaObs = { peak: 0, offpeak: 0, unknown: 0 };
	for (const t of TIER_KEYS) rDeltaObs[t] = Math.max(0, (obsReason[t] ?? 0) - (prevObs?.reasoning?.[t] ?? 0));
	const reasoningByTier = splitByTier(rInc, rDeltaObs);
	// 计费库入参是宿主长字段名（uncachedInputTokens/cacheReadTokens/…），分档桶用短名 ⇒ 这里换算
	const toTotals = (b) => ({ uncachedInputTokens: b?.u ?? 0, cacheReadTokens: b?.r ?? 0, cacheWriteTokens: b?.w ?? 0, outputTokens: b?.o ?? 0 });
	const incCostByTier = { peak: 0, offpeak: 0, unknown: 0 };
	for (const t of TIER_KEYS) incCostByTier[t] = costOf(toTotals(incByTier[t]), priceOf(t), { reasoning: reasoningByTier[t] });
	const residualCost = costOf(toTotals(residual), priceOf("peak"), {});   // 未归属 ⇒ 保守按高峰价
	const totalInc = incCostByTier.peak + incCostByTier.offpeak + incCostByTier.unknown + residualCost;
	const total = (Number(prev?.total) || 0) + totalInc;
	// 累计分档 token（跨条目单调累计，审计/展示用；历史已结算额仍以 prev.total 为准，不重算）
	const tiers = zeroByTier();
	for (const t of TIER_KEYS) for (const f of TOK_FIELDS) tiers[t][f] = Math.max(0, (prev?.tiers?.[t]?.[f] ?? 0)) + incByTier[t][f];
	for (const f of TOK_FIELDS) tiers.unknown[f] += residual[f];
	const residualSum = residual.u + residual.r + residual.w + residual.o;
	const attributedSum = TOK_FIELDS.reduce((a, f) => a + inc[f], 0) - residualSum;
	const mode = residualSum <= 0 ? "request" : (attributedSum > 0 ? "partial" : "no-observation");
	return { total, totalInc, incByTier, incCostByTier, residual, residualCost, tiers, mode, lag, reasoningDelta: rInc, reasoningByTier, degraded: tierDegraded === true };
}

const LEDGER_FILE = joinPath(PLUGIN_DATA, "cost-ledger.json");
const LEDGER_MAX_ENTRIES = 50;
const DEBUG_ENABLED = process.env.DSH_COST_LEDGER_DEBUG === "1";
const DEBUG_LOG = joinPath(LOG_DIR, "cost-ledger-debug.log");

function debug(msg) {
	if (!DEBUG_ENABLED) return;
	try { mkdirSync(LOG_DIR, { recursive: true }); appendFileSync(DEBUG_LOG, `[${new Date().toISOString()}] ${msg}\n`); } catch { /* ignore */ }
}

function beijingHm(ms) {
	return new Date(ms + 8 * 3600 * 1000).toISOString().slice(11, 16);
}

/** ISO → 北京 "MM-DD HH:mm" */
function beijingMd(iso) {
	if (!iso) return "";
	try { return new Date(Date.parse(iso) + 8 * 3600 * 1000).toISOString().slice(5, 16).replace("T", " "); } catch { return ""; }
}

// ── 额度快照（2026-11-27 账本卡重设计 段1；预研 docs/协作任务/账本卡重设计/预研-额度快照.md） ──
// 口径：写卡时刻取一次，随 payload 固定；客户端只渲染，不轮询、不重取（判据 8）。
// 来源优先级（2026-11-27 追加，用户拍板）：
//   ① 手动指定（settings.quotaSources：provider id 优先、显示名归一化兜底；kind=auto/opencode/deepseek/none）
//   ② 自动：opencode-go[-N] 走订阅额度接口（OPENCODE_GO[_N]_API_KEY）；
//      deepseek-official/deepseek 走官方余额接口（DEEPSEEK_API_KEY）；其余具名「额度未适配」。
//   失败文案：手动指定失败 ⇒ 额度获取失败；自动匹配失败 ⇒ 额度未取到；provider 未知 ⇒ 额度获取失败。
//   最近一次 provider 落 plugin-data/cost-ledger/quota-state.json（重载后可兜底）；最近取数结果同理（供设置详情页）。
// 凭据边界：只读（env 优先，其次 $DSH_HOME/.credentials.yaml 的 refs；不回显、不写、不落地）。
const QUOTA_TIMEOUT_MS = 6000;   // 2026-11-27 实测 opencode usage 接口 2.6–3.7s，2.5s 会误报超时
const QUOTA_BALANCE_URL = "https://api.deepseek.com/user/balance";
const QUOTA_USAGE_URL = "https://opencode.ai/zen/go/v1/usage";
const QUOTA_CREDENTIALS_FILE = process.env.DSH_CREDENTIALS_FILE || joinPath(DSH_HOME, ".credentials.yaml");
const QUOTA_STATE_FILE = process.env.DSH_COST_LEDGER_QUOTA_STATE_FILE || joinPath(PLUGIN_DATA, "quota-state.json");

/** 归一化比较键（provider id / 显示名共用）：小写、去空白/下划线/连字符。 */
function quotaNorm(v) { return String(v ?? "").toLowerCase().replace(/[\s_\-]+/g, ""); }

/** 凭据 ref 只读解析：env 优先，其次 .credentials.yaml 行式 refs；失败返回空串（不抛、不回显）。 */
async function readCredentialRef(name) {
	try {
		const fromEnv = process.env[name];
		if (typeof fromEnv === "string" && fromEnv.trim()) return fromEnv.trim();
	} catch { /* ignore */ }
	try {
		const txt = await readFile(QUOTA_CREDENTIALS_FILE, "utf8");
		const m = txt.match(new RegExp("^\\s*" + name + ":\\s*(\\S+)\\s*$", "m"));
		return m ? m[1] : "";
	} catch { return ""; }
}

/** 默认凭据 ref：opencode-go[-N] 的序号推 OPENCODE_GO[_N]_API_KEY；余额固定 DEEPSEEK_API_KEY。 */
function quotaDefaultRef(kind, provider) {
	if (kind === "balance") return "DEEPSEEK_API_KEY";
	const m = String(provider || "").match(/^opencode-go(?:-(\d+))?$/i);
	const suffix = m && m[1] ? m[1] : "";
	return suffix ? "OPENCODE_GO_" + suffix + "_API_KEY" : "OPENCODE_GO_API_KEY";
}

/** provider → 取数源（纯函数，离线判据同源）。quotaSources = settings.quotaSources（手动优先）。 */
export function quotaSourceOf(provider, quotaSources) {
	const p = String(provider || "").trim();
	const sources = Array.isArray(quotaSources) ? quotaSources : [];
	const pn = quotaNorm(p);
	let manual = null;
	if (pn) {
		for (const entry of sources) {
			if (!entry || typeof entry !== "object") continue;
			const idn = quotaNorm(entry.id);
			const namen = quotaNorm(entry.name);
			const idHit = !!idn && idn === pn;
			const nameHit = !!namen && namen.length >= 3 && (namen === pn || pn.includes(namen) || namen.includes(pn));
			if (idHit || nameHit) { manual = entry; break; }
		}
	}
	if (!p) return { kind: "unknown", reason: "本回合 provider 未知", manual: false };
	const mk = manual && manual.kind;
	if (mk === "none") return { kind: "na", reason: "手动指定不取额度", manual: true, entry: manual.id };
	if (mk === "opencode") return { kind: "sub", ref: (manual.ref || quotaDefaultRef("sub", p)), manual: true, entry: manual.id };
	if (mk === "deepseek") return { kind: "balance", ref: (manual.ref || "DEEPSEEK_API_KEY"), manual: true, entry: manual.id };
	if (p === "deepseek-official" || p === "deepseek") return { kind: "balance", ref: "DEEPSEEK_API_KEY", manual: false };
	const m = p.match(/^opencode-go(?:-(\d+))?$/i);
	if (m) {
		const suffix = m[1] || "";
		return { kind: "sub", ref: suffix ? "OPENCODE_GO_" + suffix + "_API_KEY" : "OPENCODE_GO_API_KEY", account: suffix || "1", manual: false };
	}
	return { kind: "na", reason: "provider " + p + " 未适配额度接口", manual: false };
}

const quotaYuan = (n) => "¥" + (Math.round(n * 100) / 100).toFixed(2);
/** 额度快照的短注（折叠行 stat.note 用；异步占位也用同一套文案）。 */
function quotaNoteShort(q) {
	if (!q) return "取数失败";
	if (q.kind === "balance") return "官方余额";
	if (q.kind === "sub") return "订阅读数";
	if (q.kind === "na") return "接口未适配";
	if (q.kind === "pending") return "查询中";
	return q.manual === true ? "获取失败" : "取数失败";
}

// ── 最近 provider / 最近取数结果（落盘，供重载兜底与设置详情页；只写本插件自有数据） ──
const quotaState = { loaded: false, loading: null, data: { sessions: {}, attempts: {} }, timer: null };
async function loadQuotaState() {
	if (quotaState.loaded) return quotaState.data;
	if (quotaState.loading) return quotaState.loading;
	quotaState.loading = (async () => {
		let raw = null;
		if (storage.mode === "sqlite") {
			const r = storage.mod.readKv(storage.store, "quota-state", null);
			if (r.ok) raw = r.value;
			else LOG(`quota-state 读取失败: ${r.error}`);
		} else if (storage.mode !== "sqlite") {
			try { raw = JSON.parse(await readFile(QUOTA_STATE_FILE, "utf8")); } catch { /* 首次/坏文件 ⇒ 空态 */ }
		}
		if (raw && typeof raw === "object") {
			if (raw.sessions && typeof raw.sessions === "object") quotaState.data.sessions = raw.sessions;
			if (raw.attempts && typeof raw.attempts === "object") quotaState.data.attempts = raw.attempts;
		}
		quotaState.loaded = true;
		quotaState.loading = null;
		return quotaState.data;
	})();
	return quotaState.loading;
}
function scheduleQuotaFlush() {
	if (quotaState.timer) return;
	quotaState.timer = setTimeout(() => { quotaState.timer = null; void flushQuotaState(); }, 800);
}
async function flushQuotaState() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.writeKv(storage.store, "quota-state", { schemaVersion: 1, ...quotaState.data });
		if (!r.ok) LOG(`quota-state 写库失败: ${r.error}`);
		return;
	}
	LOG(`quota-state 未落盘（存储降级/只读）: ${storage.error || "SQLite 不可用"}`);
}
/** 记本会话最近 provider（缓存命中即写内存；异步落盘节流）。 */
function rememberSessionProvider(sid, provider, model) {
	if (!sid || !provider) return;
	quotaState.data.sessions[String(sid)] = { provider, model: model || "", at: Date.now() };
	scheduleQuotaFlush();
}
/** 记一次取数结果（设置详情页展示；最多保留 20 个 provider）。 */
async function recordQuotaAttempt(q) {
	try {
		await loadQuotaState();
		const key = String(q.provider || "(unknown)");
		quotaState.data.attempts[key] = {
			provider: String(q.provider || ""),
			at: Number.isFinite(q.at) ? q.at : Date.now(),
			kind: String(q.kind || ""),
			manual: q.manual === true,
			ok: q.kind === "balance" || q.kind === "sub",
			text: String(q.text || ""),
			detail: String(q.detail || "").slice(0, 400)
		};
		const keys = Object.keys(quotaState.data.attempts);
		if (keys.length > 20) delete quotaState.data.attempts[keys[0]];
		scheduleQuotaFlush();
	} catch { /* ignore */ }
}
// ── 会话日志逐请求 usage（公共口径；2026-11-27 用户要求：按每条请求的时间算峰谷，不靠插件私有累计） ──
/** 解全部 zstd 帧（会话日志按批追加；整文件通常 ≤ 数 MB，直接全解）。 */
function decodeZstdAll(buf) {
	try {
		const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
		const offsets = [];
		let i = buf.indexOf(MAGIC, 0);
		while (i !== -1) { offsets.push(i); i = buf.indexOf(MAGIC, i + 4); }
		if (offsets.length <= 1) {
			try { return zstdDecompressSync(buf).toString("utf8"); } catch { return ""; }
		}
		offsets.push(buf.length);
		const parts = [];
		for (let k = 0; k < offsets.length - 1; k++) {
			try { parts.push(zstdDecompressSync(buf.subarray(offsets[k], offsets[k + 1])).toString("utf8")); } catch { /* 假边界 */ }
		}
		return parts.join("");
	} catch { return ""; }
}
/** 读会话日志文本（zstd 多帧或明文；找不到返回空串）。 */
async function readSessionLogText(sid) {
	try {
		const root = joinPath(DSH_HOME, "sessions");
		for (const dir of readdirSync(root)) {
			const z = joinPath(root, dir, String(sid), "session.v4.jsonl.zstd");
			if (existsSync(z)) return decodeZstdAll(await readFile(z));
			const plain = joinPath(root, dir, String(sid), "session.v4.jsonl");
			if (existsSync(plain)) return await readFile(plain, "utf8");
		}
	} catch { /* ignore */ }
	return "";
}
/** 按会话日志里本回合每条 assistant/message|attempt 的 event.time 归峰/谷，返回 meterSnapshot 同形绝对观测。
 *  inst 唯一 ⇒ tierAccounting 视作"本回合绝对观测"（不受插件重载/实例基线影响）。 */
async function readTurnUsageFromLog(sid, turn) {
	try {
		if (!Number.isInteger(turn)) return null;
		const text = await readSessionLogText(sid);
		if (!text) return null;
		// 时段权威未就绪时 tierOf 会保守返回 peak ⇒ 先加载取价库并预热（正常运行路径已由 resolvePrices 完成）
		try { await pricingLib(); } catch { /* 加载失败 ⇒ 垫片保守 peak */ }
		const tokens = zeroByTier();
		const reasoning = { peak: 0, offpeak: 0, unknown: 0 };
		const lastByStep = new Map();   // turn:step -> { tier, tok, rs }（同一步多份 usage ⇒ 后到覆盖）
		let hits = 0;
		for (const line of text.split("\n")) {
			if (!line) continue;
			let j;
			try { j = JSON.parse(line); } catch { continue; }
			if (!j || (j.type !== "assistant/message" && j.type !== "assistant/attempt")) continue;
			const d = j.data || {};
			if (Number(d.turn) !== turn) continue;
			let usage = d.usage;
			if (!usage && Array.isArray(d.stream)) {
				for (let si = d.stream.length - 1; si >= 0; si--) {
					const rec = d.stream[si];
					if (rec && rec.type === "chunk" && rec.chunk && rec.chunk.type === "usage" && rec.chunk.usage) { usage = rec.chunk.usage; break; }
				}
			}
			if (!usage || typeof usage !== "object") continue;
			hits++;
			const tok = { u: usage.inputTokens ?? 0, r: usage.cacheReadTokens ?? 0, w: usage.cacheWriteTokens ?? 0, o: usage.outputTokens ?? 0 };
			const rs = usage.reasoningTokens ?? 0;
			const tierKey = tierOf(Number.isFinite(j.time) ? j.time : Date.now());
			const tier = TIER_KEYS.includes(tierKey) ? tierKey : "unknown";
			const stepKey = String(d.turn) + ":" + String(d.step);
			const prev = lastByStep.get(stepKey);
			if (prev) {
				for (const f of TOK_FIELDS) tokens[prev.tier][f] -= prev.tok[f] ?? 0;
				reasoning[prev.tier] = Math.max(0, (reasoning[prev.tier] ?? 0) - prev.rs);
			}
			for (const f of TOK_FIELDS) tokens[tier][f] += tok[f] ?? 0;
			reasoning[tier] = (reasoning[tier] ?? 0) + rs;
			lastByStep.set(stepKey, { tier, tok, rs });
		}
		if (!hits) return null;
		return { inst: "log:" + String(sid) + ":" + turn + ":" + Date.now(), tokens, reasoning, source: "session-log" };
	} catch { return null; }
}
/** 诊断导出（只读探针）：某回合按会话日志算出的分档 usage。 */
export async function turnUsageFromLogDiag(sid, turn) { return readTurnUsageFromLog(sid, turn); }

// ── 会话日志尾部兜底：request/header|request/context 只在头部变化时发；插件重载后缓存空 ⇒ 从日志补 ──
const PROVIDER_LOG_CACHE = new Map();   // sid -> { provider, model }
const PROVIDER_LOG_CACHE_MAX = 200;
/** 多帧 zstd：按 magic 切帧，只解尾部若干帧（避免整文件解压）；失败返回空串。 */
function decodeZstdTail(buf, keepFrames) {
	try {
		const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
		const offsets = [];
		let i = buf.indexOf(MAGIC, 0);
		while (i !== -1) { offsets.push(i); i = buf.indexOf(MAGIC, i + 4); }
		if (offsets.length <= 1) {
			try { return zstdDecompressSync(buf).toString("utf8"); } catch { return ""; }
		}
		offsets.push(buf.length);
		const start = Math.max(0, offsets.length - 1 - (Number(keepFrames) || 40));
		const parts = [];
		for (let k = start; k < offsets.length - 1; k++) {
			try { parts.push(zstdDecompressSync(buf.subarray(offsets[k], offsets[k + 1])).toString("utf8")); } catch { /* 假边界跳过 */ }
		}
		return parts.join("");
	} catch { return ""; }
}
/** 从会话日志尾部找最近一次 request/header|request/context 的 provider/model（只读本机 DSH_HOME 会话文件）。 */
async function readProviderFromSessionLog(sid) {
	const key = String(sid || "");
	if (!key) return null;
	const cached = PROVIDER_LOG_CACHE.get(key);
	if (cached) return cached;
	try {
		const root = joinPath(DSH_HOME, "sessions");
		let file = null;
		for (const dir of readdirSync(root)) {
			const z = joinPath(root, dir, key, "session.v4.jsonl.zstd");
			if (existsSync(z)) { file = z; break; }
			const plain = joinPath(root, dir, key, "session.v4.jsonl");
			if (existsSync(plain)) { file = plain; break; }
		}
		if (!file) return null;
		let text = "";
		if (file.endsWith(".zstd")) {
			const buf = await readFile(file);
			text = decodeZstdTail(buf, 80);
		} else {
			text = await readFile(file, "utf8");
		}
		const lines = String(text).split("\n").filter(Boolean);
		for (let li = lines.length - 1; li >= 0; li--) {
			if (lines[li].indexOf('"request/header"') < 0 && lines[li].indexOf('"request/context"') < 0) continue;
			try {
				const j = JSON.parse(lines[li]);
				const d = j && j.data && typeof j.data === "object" ? j.data : {};
				let provider = typeof d.provider === "string" ? d.provider : "";
				let model = typeof d.model === "string" ? d.model : "";
				const cfg = d.header && typeof d.header === "object" ? d.header.config : null;
				if (!provider && cfg && typeof cfg.provider === "string") provider = cfg.provider;
				if (!model && cfg && typeof cfg.model === "string") model = cfg.model;
				if (provider) {
					const out = { provider, model };
					PROVIDER_LOG_CACHE.set(key, out);
					if (PROVIDER_LOG_CACHE.size > PROVIDER_LOG_CACHE_MAX) PROVIDER_LOG_CACHE.delete(PROVIDER_LOG_CACHE.keys().next().value);
					return out;
				}
			} catch { /* 继续向前找 */ }
		}
	} catch { /* 文件不存在/解压失败 ⇒ 放弃兜底 */ }
	return null;
}

/** 本会话最近 provider（内存 → quota-state 落盘 → 会话日志尾部；第三层解决重载后 header 事件不再重发）。 */
async function providerSnapshotAsync(sid) {
	const snap = providerSnapshot(sid);
	if (snap.provider) return snap;
	try {
		const st = await loadQuotaState();
		const saved = st.sessions[String(sid ?? "")];
		if (saved && typeof saved.provider === "string" && saved.provider) {
			return { provider: saved.provider, model: typeof saved.model === "string" ? saved.model : "", fromStore: true };
		}
	} catch { /* ignore */ }
	try {
		const fromLog = await readProviderFromSessionLog(sid);
		if (fromLog && fromLog.provider) {
			rememberSessionProvider(sid, fromLog.provider, fromLog.model);
			return { provider: fromLog.provider, model: fromLog.model || "", fromLog: true };
		}
	} catch { /* ignore */ }
	return snap;
}

/** 诊断导出（只读探针用，不改运行路径）：provider 解析三层结果。 */
export async function providerSnapshotDiag(sid) { return providerSnapshotAsync(sid); }

/** 取一次额度快照（永不 throw；超时/失败/未适配都返回具名状态）。 */
async function fetchQuota(provider, quotaSources) {
	const at = Date.now();
	const hm = beijingHm(at);
	const prov = String(provider || "");
	const src = quotaSourceOf(prov, quotaSources);
	const manual = src.manual === true;
	if (src.kind === "unknown") return { kind: "fail", code: "unknown", manual: false, text: "额度获取失败", detail: "额度获取失败（本回合 provider 未知）· " + hm, at, provider: prov };
	if (src.kind === "na") return { kind: "na", code: "na", manual, text: "额度未适配", detail: "额度未适配（" + src.reason + "）· " + hm, at, provider: prov };
	const failText = manual ? "额度获取失败" : "额度未取到";
	let key = "";
	try { key = await readCredentialRef(src.ref); } catch { key = ""; }
	if (!key) return { kind: "fail", code: "no-credential", manual, text: failText, detail: failText + "（凭据 " + src.ref + " 不可用）· " + hm, at, provider: prov };
	try {
		if (src.kind === "balance") {
			const resp = await fetch(QUOTA_BALANCE_URL, { headers: { authorization: "Bearer " + key }, signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS) });
			if (!resp.ok) throw new Error("HTTP " + resp.status);
			const j = await resp.json();
			const infos = Array.isArray(j?.balance_infos) ? j.balance_infos : [];
			const cny = infos.find((x) => String(x?.currency || "").toUpperCase() === "CNY") || infos[0];
			const num = parseFloat(cny?.total_balance);
			if (!Number.isFinite(num)) throw new Error("余额字段缺失");
			const currency = String(cny?.currency || "CNY");
			return { kind: "balance", code: "ok", manual, text: "余额" + quotaYuan(num), detail: "DeepSeek 官方余额 " + quotaYuan(num) + "（" + currency + "）· " + hm, at, provider: prov };
		}
		const resp = await fetch(QUOTA_USAGE_URL, { headers: { authorization: "Bearer " + key }, signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS) });
		if (!resp.ok) throw new Error("HTTP " + resp.status);
		const j = await resp.json();
		const u = j?.usage || {};
		const wins = [["rolling", "滚动"], ["weekly", "周"], ["monthly", "月"]]
			.map(([k, label]) => ({ k, label, percent: Number(u?.[k]?.percent) }))
			.filter((x) => Number.isFinite(x.percent));
		if (!wins.length) throw new Error("额度字段缺失");
		const top = wins.reduce((a, b) => (b.percent >= a.percent ? b : a));
		const parts = wins.map((w) => w.label + w.percent + "%").join(" / ");
		return { kind: "sub", code: "ok", manual, percent: top.percent, text: "订阅" + top.percent + "%", detail: "OpenCode 订阅已用 " + top.percent + "%（" + parts + "，取最高）· " + hm, at, provider: prov };
	} catch (err) {
		const msg = String(err?.message ?? err).slice(0, 80);
		return { kind: "fail", code: "fetch", manual, text: failText, detail: failText + "（" + msg + "）· " + hm, at, provider: prov };
	}
}

/** 兑现额度快照：优先用 turn/end 时并行发起的 promise；对账路径现场取一次。 */
async function resolveQuota(opts, sid) {
	const pending = opts && opts.quotaP;
	const settings = await readSettings().catch(() => ({ ...SETTINGS_DEFAULTS }));
	const sources = Array.isArray(settings.quotaSources) ? settings.quotaSources : [];
	let q;
	if (pending) {
		try { q = await Promise.resolve(pending); } catch { q = null; }
	}
	if (!q) {
		const snap = (opts && opts.provSnap) || providerSnapshot(sid);
		try { q = await fetchQuota(snap.provider, sources); }
		catch (err) { q = { kind: "fail", code: "internal", manual: false, text: "额度未取到", detail: "额度未取到（" + String(err?.message ?? err).slice(0, 80) + "）· " + beijingHm(Date.now()), at: Date.now(), provider: String(snap.provider || "") }; }
	}
	void recordQuotaAttempt(q);
	return q;
}

/** 离线判据用导出（只读探针，不改运行路径）：额度取数单函数。 */
export { fetchQuota as fetchQuotaSnapshot };

/** 当前会话 tokenUsage.totals (projcache 落盘后), 无则 null */
async function readSessionUsage(sessionId) {
	try {
		const s = await readProjcacheOne(sessionId); // 0.1.2: 分片优先, 单体表回退
		const tu = s?.rows?.tokenUsage?.val?.totals ?? s?.rows?.tokenUsage?.totals;
		return tu && (tu.uncachedInputTokens !== undefined || tu.cacheReadTokens !== undefined || tu.outputTokens !== undefined) ? tu : null;
	} catch {
		return null;
	}
}

// ── v0.3.3 (2026-09-14): 实时会话费用快照 + agent 工具 session_cost ──────────
// 动因: 账本 entries 是**回合结束后**才落一条 ⇒ 回合进行中读账本 = 读到"上一回合的累计"
//   (实测: 读到 ¥0.27, 实际该回合增量 ¥1.05 / 累计 ¥1.32, 差近 4×)。
// 实时口径 = projcache `rows.tokenUsage.val.totals`(每次 LLM 请求增量写) × 现行价
//   (costOf / tierOf / resolvePrices 全为本插件既有函数, 不新写公式)。
// 出参刻意极简: 默认 4 行文本, 不吐 JSON —— agent 只要"现在的数 + 口径", 不要明细。
async function sessionCostSnapshot(sessionId, session = null, opts = {}) {
	const usage = await readSessionUsage(sessionId);
	const { prices, source: priceSource } = await resolvePrices();
	const tier = tierOf(Date.now());          // 仅用于展示「当前所处时段」，**不用于重算历史**
	const p = prices[tier];
	// 账本读数 (回合结算快照; 也提供"已结算的累计 reasoning")
	let entry = null, entryCount = 0, entries = [];
	try {
		const ledger = await readLedger();
		entries = ledger?.sessions?.[sessionId]?.entries ?? [];
		entryCount = entries.length;
		entry = entries.length ? entries[entries.length - 1] : null;
	} catch { /* 账本不可读 ⇒ entry 保持 null */ }
	// reasoning 累计值 (RD-30: 按输出价计): 账本最后一条已含累计 reasoning ⇒ 以它为准;
	// 无账本记录时保守取 0 (避免重复计入 observer 缓存的增量读数)。
	const reasoning = entry?.reasoning ?? 0;
	// v0.3.9：实时金额同样**分段计价**（已结算基 + 逐请求增量），不再用当前时段单价重算历史累计
	const th = tierHealthNow();
	const acct = tierAccounting({ usage, prev: entry, obs: meterSnapshot(sessionId), prices, reasoning, tierDegraded: th.degraded });
	const liveTotal = usage ? acct.total : null;
	let children = null;
	if (opts.includeChildren) {
		try {
			const treeMod = await loadCostTree();
			if (treeMod) {
				const ids = (await treeMod.subtreeIds(sessionId)).filter((id) => id !== sessionId);
				if (ids.length) children = treeLedgerLatestTotal(await readLedger(), ids);
			}
		} catch { children = null; }
	}
	return { sessionId, usage, tier, price: p, prices, priceSource, reasoning, liveTotal, acct, tierHealth: th, entry, entryCount, entries, children };
}

/** 快照 → 紧凑文本 (默认 4 行; detail=true 展开分项与单价; turns>0 附最近 N 回合账本 delta) */
function formatSessionCost(sn, opts = {}) {
	const tierCn = sn.tier === "peak" ? "高峰" : "低谷";
	const L = [];
	if (!sn.usage && !sn.entry) {
		return `会话 ${String(sn.sessionId).slice(0, 12)} 暂无费用数据 (projcache 未落盘且账本无记录; 该会话可能尚未跑过模型请求)`;
	}
	const live = sn.liveTotal === null ? "—" : "¥" + sn.liveTotal.toFixed(2);
	const led = sn.entry ? "¥" + sn.entry.total.toFixed(2) : "—";
	const acct = sn.acct ?? null;
	const splitOf = (a) => (a ? `峰 ¥${a.incCostByTier.peak.toFixed(2)} · 谷 ¥${a.incCostByTier.offpeak.toFixed(2)}${(a.residual.u + a.residual.r + a.residual.w + a.residual.o) > 0 ? ` · 未归属 ¥${a.residualCost.toFixed(2)}（高峰保守）` : ""}` : "");
	L.push(`实时费用 ${live} (峰谷分段计价 · 已结算基 + 逐请求增量; 含进行中回合 · 当前时段${tierCn})`);
	if (acct) L.push(`其中未结算增量 ${splitOf(acct)}${acct.mode === "request" ? "（逐请求定档：精确）" : acct.mode === "partial" ? "（部分 token 未观测到时段 ⇒ 高峰保守）" : "（本进程未观测到时段 ⇒ 全程高峰保守）"}${acct.lag ? " · projcache 滞后已按观测上限归属" : ""}`);
	L.push(`账本已结算 ${led}${sn.entryCount ? ` (${sn.entryCount} 回合` + (sn.entry ? ` · 末回合 #${sn.entry.t} +¥${(sn.entry.delta ?? 0).toFixed(2)} @${beijingMd(sn.entry.at)}` : "") + ")" : ""} · 回合结束后才落账 ⇒ 进行中回合未计入`);
	if (sn.liveTotal !== null && sn.entry) {
		const diff = sn.liveTotal - sn.entry.total;
		L.push(`差额 ¥${diff.toFixed(2)}${diff > 0.005 ? ` = 账本口径未含的增量(末回合结算后新产生的 token; 主要来自缓存读)` : diff < -0.005 ? " (实时低于账本: 疑似价格/口径差异, 请核价)" : " (一致)"}`);
	}
	if (sn.tierHealth?.degraded) L.push(`时段判据降级: cost-tier 不可用 ⇒ 保守按高峰价并已标注（${String((sn.tierHealth.reasons ?? [])[0] ?? "unknown").slice(0, 80)}）`);
	if (sn.children && sn.children.count > 0) L.push(`含子 agent 树: ${sn.children.count} 个 · 树合计 +¥${sn.children.total.toFixed(2)} (账本口径)`);
	if (opts.detail) {
		const u = sn.usage ?? {};
		L.push(`token: 未命中输入 ${fmtTokens(u.uncachedInputTokens ?? 0)} · 缓存读 ${fmtTokens(u.cacheReadTokens ?? 0)} · 缓存写 ${fmtTokens(u.cacheWriteTokens ?? 0)} · 输出 ${fmtTokens(u.outputTokens ?? 0)}${sn.reasoning > 0 ? ` · 推理 ${fmtTokens(sn.reasoning)}` : ""}`);
		if (acct) {
			const t = acct.tiers;
			L.push(`累计 token 分档（自 0.3.9 起分段累计）: 峰 输入 ${fmtTokens(t.peak.u + t.peak.w)} / 缓存 ${fmtTokens(t.peak.r)} / 输出 ${fmtTokens(t.peak.o)} · 谷 输入 ${fmtTokens(t.offpeak.u + t.offpeak.w)} / 缓存 ${fmtTokens(t.offpeak.r)} / 输出 ${fmtTokens(t.offpeak.o)}${(t.unknown.u + t.unknown.r + t.unknown.w + t.unknown.o) > 0 ? ` · 未归属 ${fmtTokens(t.unknown.u + t.unknown.r + t.unknown.w + t.unknown.o)}（高峰保守）` : ""}`);
		}
		const px = sn.prices ?? null;
		L.push(`单价(¥/百万): 峰 输入 ${sn.price.inputMiss} / 缓存命中 ${sn.price.inputHit} / 输出 ${sn.price.output}${px ? ` · 谷 输入 ${px.offpeak.inputMiss} / 缓存命中 ${px.offpeak.inputHit} / 输出 ${px.offpeak.output}` : ""} · 定价来源: ${sn.priceSource}`);
	}
	if (opts.turns > 0 && sn.entryCount > 0) {
		const tail = (sn.entries ?? []).slice(-opts.turns);
		L.push(`最近 ${tail.length} 回合账本: ${tail.map((e) => `#${e.t} ¥${e.total.toFixed(2)}(+${(e.delta ?? 0).toFixed(2)} ${e.tier === "peak" ? "峰" : "谷"})`).join(" · ")}`);
	}
	L.push(`口径: 实时=已结算基+逐请求分段增量(含进行中回合) · 账本=回合结算快照(逐请求定档) · 累计金额不随当前时段重算; 报数请注明用的是哪个`);
	return L.join("\n");
}


// 1.5 起 assistant/attempt (失败/重试/取消的尝试结算) 不带 data.usage, 用量在 stream 末帧;
// 宿主 tokenUsageProjection 两类都吃 ⇒ 只扫 assistant/message 会系统性少计。
// 1.2 无 assistant/attempt 且 assistant/message 无 data.stream ⇒ 本函数对 1.2 是纯 additive 空操作。
// 末帧 = 记录数组里最后一个 { type:"chunk", chunk:{ type:"usage", usage } }。
function lastStreamUsage(stream) {
	if (!Array.isArray(stream)) return undefined;
	for (let i = stream.length - 1; i >= 0; i -= 1) {
		const rec = stream[i];
		if (rec?.type === "chunk" && rec.chunk?.type === "usage" && rec.chunk.usage) return rec.chunk.usage;
	}
	return undefined;
}

/** 结算事件 (assistant/message | assistant/attempt) 的 usage; 无用量返回 undefined (跳过, 不抛)。 */
function settlementUsage(event) {
	const type = event?.type;
	if (type !== "assistant/message" && type !== "assistant/attempt") return undefined;
	return event.data?.usage ?? lastStreamUsage(event.data?.stream);
}

// 2026-09-10 (0.1.2 适配): agent.session.events 已移除 → 观察者侧维护最近事件视图
// (推理 tokens 累计 / 最新回合号 / 会话标题), 否则这三个维度静默取空值。
const ledgerEventCache = new Map(); // sid -> { reasoning, maxTurn, title }
const LEDGER_CACHE_MAX = 300;
function cacheLedgerEvent(session, event) {
	try {
		const sid = String(session?.id ?? "");
		if (!sid || !event?.type) return;
		let e = ledgerEventCache.get(sid);
		if (!e) {
			e = { reasoning: 0, maxTurn: 0, title: "" };
			ledgerEventCache.set(sid, e);
			if (ledgerEventCache.size > LEDGER_CACHE_MAX) ledgerEventCache.delete(ledgerEventCache.keys().next().value);
		}
		const u = settlementUsage(event); // A4: message 直带 usage / attempt 取 stream 末帧
		if (u) {
			e.reasoning += u.reasoningTokens ?? 0;
			if (Number.isInteger(event.data.turn) && event.data.turn > e.maxTurn) e.maxTurn = event.data.turn;
		}
		if (event.type === "session/title" && typeof event.data?.title === "string") e.title = event.data.title;
		// v0.3.10 段1：记本会话最近一次路由 provider/model（request/context 与 request/header 都带；
		// 零新增宿主接触点，沿用本观察者缓存）。额度快照据此选源（与成本卡同回合口径）。
		const d = event.data;
		if (d && typeof d === "object") {
			let provider = typeof d.provider === "string" ? d.provider : "";
			let model = typeof d.model === "string" ? d.model : "";
			const cfg = d.header && typeof d.header === "object" ? d.header.config : null;
			if (!provider && cfg && typeof cfg.provider === "string") provider = cfg.provider;
			if (!model && cfg && typeof cfg.model === "string") model = cfg.model;
			if (provider) {
				e.provider = provider;
				e.providerAt = Number.isFinite(event.time) ? event.time : Date.now();
				if (model) e.model = model;
				// 2026-11-27：最近 provider 落盘（插件重载后仍可兜底，避免「本回合 provider 未知」）
				void rememberSessionProvider(sid, provider, model);
			}
		}
	} catch { /* ignore */ }
}

/** 本会话最近一次路由 provider/model 快照（取不到 ⇒ 空串，额度侧如实标未适配）。 */
function providerSnapshot(sid) {
	const e = ledgerEventCache.get(String(sid ?? ""));
	return {
		provider: e && typeof e.provider === "string" ? e.provider : "",
		model: e && typeof e.model === "string" ? e.model : ""
	};
}

/** 会话全部 usage 的推理 tokens 之和 (projcache totals 不含 reasoning, 需从事件补, 按输出价计费) */
function sumReasoningTokens(session) {
	return reasoningReading(session).value;
}

/**
 * reasoning 读数 + 来源标记 (projcache totals 不含 reasoning, 需从事件补, 按输出价计费)。
 * 0.1.2 起宿主 `session.events` 不再是事件视图 (Session.prototype 无 `events`) → 读数来自
 * 观察者侧缓存 `ledgerEventCache` (源="cache"); 旧宿主仍走事件视图 (源="events")。
 * ⚠️ 两个源的读数都**不是持久累计值**: 缓存会因容器重启 / 300 条 FIFO 淘汰重建 / 插件重载
 * 整体回退 → 必须经 carryReasoning 折算, 不能直接当累计值写账本。
 * @returns {{ value: number, source: "cache" | "events" }}
 */
function reasoningReading(session) {
	if (!Array.isArray(session?.events)) {
		return { value: ledgerEventCache.get(String(session?.id ?? ""))?.reasoning ?? 0, source: "cache" };
	}
	let sum = 0;
	for (const ev of session.events) {
		const u = settlementUsage(ev); // A4: 含 assistant/attempt (1.5)
		if (u) sum += u.reasoningTokens ?? 0;
	}
	return { value: sum, source: "events" };
}

/**
 * reasoning 增量 carry-forward 纯函数 (2026-09-12 修, 诊断见
 * docs/任务记录/2026-09-12-账本负差值诊断.md): 把"读数"当**增量源**而非累计值。
 *
 * 背景: `total = usage×价 + reasoning×价` 是**全量累计重算**, 而 reasoning 读数会因
 * 容器重启 / 观察者缓存 300 条 FIFO 淘汰重建 / 插件重载而整体回退 ⇒ 旧实现直接把读数写进
 * `reasoning` 会让 total 比上一条小 → 差值为负 + 合计被低估 (实测 t=8:
 * 日志全量 74519, 账本仅 1721 → −¥0.24)。
 *
 * 规则:
 *  - 基线 = 上一条 entry.rc (上一条记账时刻的同源读数);
 *  - 同源且读数未回退: 累计 = 上条 reasoning + (读数 − 基线) —— 只吃真实增量;
 *  - 同源但读数回退 (重置): 累计 = 上条 reasoning (不回退、不虚增), 基线重置为当前读数,
 *    其后按新基线继续吃增量;
 *  - 旧条目无 rc 或数据源切换 (cache ⇄ events): 累计 = max(上条 reasoning, 读数) —— 不回退、
 *    也不把已经算进去的历史重复加一遍。
 * @param prev - 上一条账本条目 (可含 reasoning / rc / rcs); 无 → 首条
 * @param rc - 当前 reasoning 读数
 * @param rcs - 当前读数来源 ("cache" | "events")
 * @returns {{ reasoning: number, rc: number, rcs: string, reset: boolean }}
 */
export function carryReasoning(prev, rc, rcs) {
	const now = Number.isFinite(rc) && rc > 0 ? rc : 0;
	const prevR = Number.isFinite(prev?.reasoning) && prev.reasoning > 0 ? prev.reasoning : 0;
	if (!prev) return { reasoning: now, rc: now, rcs, reset: false };
	if (typeof prev.rcs === "string" && prev.rcs === rcs && Number.isFinite(prev.rc)) {
		const reset = now < prev.rc;
		const base = reset ? now : prev.rc;
		return { reasoning: prevR + (now - base), rc: now, rcs, reset };
	}
	return { reasoning: Math.max(prevR, now), rc: now, rcs, reset: false };
}

/** 会话最新回合号 (assistant/message usage 事件的最大 turn), 无则 null */
function latestTurn(session) {
	if (!Array.isArray(session?.events)) return ledgerEventCache.get(String(session?.id ?? ""))?.maxTurn || null;
	let max = 0;
	for (const ev of session.events) {
		if (ev.type === "assistant/message" && Number.isInteger(ev.data?.turn)) {
			if (ev.data.turn > max) max = ev.data.turn;
		}
	}
	return max || null;
}

function sessionTitle(session) {
	const cached = ledgerEventCache.get(String(session?.id ?? ""))?.title;
	if (cached) return cached;
	const ev = session?.events?.findLast?.((e) => e.type === "session/title" && typeof e.data?.title === "string");
	return ev?.data?.title ?? "";
}

const fmtMoney = (n) => (Math.round(n * 100) / 100).toLocaleString("zh-CN");

// ---- dsh-cost-tree 动态加载 (复用策略 B: optionalDependency, 缺失/失败 → null 降级) ----
// ⚠️ 禁止顶层静态 import("@ericality/dsh-cost-tree") — 会重建"缺包崩溃"硬链 (设计 §0.2/§8.3)。
let costTreePromise = null;
export function loadCostTree() {
	costTreePromise ??= import("@ericality/dsh-cost-tree/lib/index.js")
		.catch((err) => {
			debug(`dsh-cost-tree 不可用, 退回单会话口径: ${String(err?.message ?? err)}`);
			return null;
		});
	return costTreePromise;
}

/**
 * 树合计纯函数 (设计 §3.3): Σ 各子会话 cost-ledger.json 子桶**最新一条 entry.total**。
 * ledger 已是账本口径 (含 reasoning/按记账时刻 tier 计价) → 不再乘价、不碰 projcache, 天然无双计。
 * child 无子桶/无 entries → 贡献 0; 返回 { count, total, settledIds }。
 * 纯函数, 供 checkAndAppend / RPC history / 单测共用。
 */
export function treeLedgerLatestTotal(ledger, childIds) {
	const childList = Array.isArray(childIds) ? childIds : [];
	const settledIds = [];
	let total = 0;
	for (const cid of childList) {
		const entries = ledger?.sessions?.[cid]?.entries;
		if (!Array.isArray(entries) || entries.length === 0) continue;
		const last = entries[entries.length - 1];
		if (typeof last?.total !== "number") continue;
		settledIds.push(cid);
		total += last.total;
	}
	return { count: settledIds.length, total, settledIds };
}

// ================= v0.3.4 团队口径小改（批三 2026-11-24；规格 d.2） =================
// v0.3.8（2026-11-25 W9b）：**恢复迁移前旧卡观感**（用户裁决「像之前一样显示增量和总费用；有子
//   agent 时总量加背景」）—— stats 行序/标签恢复 0.3.4 旧卡：合计预估（本会话累计）、本回合（增量）、
//   计算次数、含子 agent（N 个 · 树合计，不含本会话）。团队总量由客户端折叠行按「第1格 + 含子 agent 行」
//   合成并以淡青绿胶囊底展示（带 title 分解），即用户所说总量加背景；cost-tree 不可用仍以团队口径行
//   具名降级（不静默）。团队采样字段（teamChildCount/teamCum/teamDelta）不变。
// ① 主数字标注「本会话口径」；② 团队附录＝成员数/团队累计/团队本回合增量（账本口径，参考既有子
//   agent 树合计做法，不做面板与成员明细）；③ 成员超阈值聚合提醒（按成员账本条目+节流，不依赖
//   guard 数据）。阈值仅数值对齐 guard 保守单回合默认 consTurnYuan=0.40。导出纯函数供离线判据/正控。
export const TEAM_ALERT_TURN_YUAN = 0.4;
export const TEAM_ALERT_THROTTLE_MS = 30 * 60 * 1000;
export const TEAM_ALERT_MAX_SHOW = 3;

/** 主数字网格（v0.3.8 恢复旧卡：合计预估/本回合/计算次数；团队总量由客户端折叠行合成）。 */
export function ledgerMainStats(entry, prev, t) {
	const delta = entry.delta;
	const pct = delta !== null && prev && prev.total > 0 ? Math.round((delta / prev.total) * 100) : null;
	return [
		{ label: "合计预估", value: `¥${fmtMoney(entry.total)}`, strong: true, note: "本会话累计" },
		{ label: "本回合", value: delta !== null ? `+¥${fmtMoney(delta)}` : "—", note: delta !== null ? `较上次${pct !== null ? ` +${pct}%` : ""}` : "首次记账" },
		{ label: "计算次数", value: String(t), note: "每回合自动" }
	];
}

/** 子 agent 合计行（v0.3.8 恢复旧卡格式）：N 个 · 树合计 +¥treeSum（各成员账本最新已结算合计，
 *  不含本会话）；notice-banner 折叠行按本行与第 1 格合成团队总量并套胶囊底（旧卡样式 A）。 */
export function teamAppendixStat(teamChildCount, treeSum) {
	const n = Number(teamChildCount) || 0;
	if (n <= 0 || !Number.isFinite(treeSum)) return null;
	return { label: "含子 agent", value: `${n} 个 · 树合计 +¥${fmtMoney(treeSum)}`, note: "账本口径 · 截至当前已结算" };
}

/** 成员超阈值（按成员账本最新一条：优先回合增量 delta，首条无 delta 用累计 total 判定） */
export function overThresholdMembers(ledger, childIds, threshold = TEAM_ALERT_TURN_YUAN) {
	const out = [];
	for (const cid of Array.isArray(childIds) ? childIds : []) {
		const entries = ledger?.sessions?.[cid]?.entries;
		if (!Array.isArray(entries) || entries.length === 0) continue;
		const last = entries[entries.length - 1];
		const v = typeof last?.delta === "number" && Number.isFinite(last.delta) ? last.delta : (typeof last?.total === "number" ? last.total : null);
		if (v === null || !(v > threshold)) continue;
		out.push({ sid: cid, turn: Number.isInteger(last.t) ? last.t : null, yuan: Math.round(v * 100) / 100, basis: typeof last?.delta === "number" ? "delta" : "total" });
	}
	return out.sort((a, b) => b.yuan - a.yuan);
}

/** 聚合提醒签名＝成员 id 集合（金额变化不触发"新成员"，仅成员集合变化才提前提示） */
export function teamAlertSignature(alerts) {
	return (Array.isArray(alerts) ? alerts : []).map((a) => String(a.sid)).sort().join("|");
}

/** 节流判定：无历史/超窗口/窗口内出现新成员 ⇒ 发；否则抑制（默认 30min） */
export function shouldAnnounceTeamAlert(alerts, prevState, now = Date.now(), throttleMs = TEAM_ALERT_THROTTLE_MS) {
	if (!Array.isArray(alerts) || alerts.length === 0) return false;
	if (!prevState || !Number.isFinite(prevState.at)) return true;
	if (now - prevState.at >= throttleMs) return true;
	return teamAlertSignature(alerts) !== String(prevState.sig ?? "");
}

/** 聚合提醒行（最多列 3 名，其余折叠为"等 N 名"） */
export function teamAlertStat(alerts) {
	if (!Array.isArray(alerts) || alerts.length === 0) return null;
	const shown = alerts.slice(0, TEAM_ALERT_MAX_SHOW).map((a) => `${String(a.sid).slice(0, 12)}=¥${fmtMoney(a.yuan)}${a.turn !== null ? `@#${a.turn}` : ""}`);
	const more = alerts.length > TEAM_ALERT_MAX_SHOW ? ` 等 ${alerts.length} 名` : "";
	return { label: "团队成员提醒", value: `${alerts.length} 名超阈值（${shown.join(" · ")}${more}）`, note: `阈值 ¥${fmtMoney(TEAM_ALERT_TURN_YUAN)}/回合 · 账本口径` };
}

/** 峰谷拆分行（v0.3.9）：本回合增量按「请求时刻」所在时段拆开；缺 cost-tier ⇒ 降级具名。
 *  未归属 token（本进程观测不到时段）生产上按高峰价保守计并在此标注，不当精确值展示。 */
export function tierSplitStat(acct) {
	if (!acct) return null;
	const peak = acct.incCostByTier.peak;
	const off = acct.incCostByTier.offpeak;
	const unknownCost = acct.residualCost;
	let note;
	if (acct.degraded) note = "时段判据降级：缺 cost-tier ⇒ 高峰保守";
	else if (acct.mode === "request") note = "按每次请求定档";
	else if (acct.mode === "partial") note = "部分 token 未观测到时段 ⇒ 高峰保守";
	else note = "本进程未观测到时段 ⇒ 高峰保守";
	const value = `峰 ¥${fmtMoney(peak)} · 谷 ¥${fmtMoney(off)}${unknownCost > 0 ? ` · 未归属 ¥${fmtMoney(unknownCost)}` : ""}`;
	return { label: "峰谷拆分", value, note };
}

/** 渲染层组装（v0.3.8 旧卡口径）：合计预估 + 本回合 + 计算次数 + 峰谷拆分 + 含子 agent（有则并入折叠总量）
 *  + 成员超阈值提醒；cost-tree 不可用时以团队口径行具名降级（不静默）。 */
export function buildLedgerStats({ entry, prev, t, teamChildCount = 0, teamCum = null, teamTreeTotal = null, teamAlerts = null, teamDegraded = false, tierAcct = null }) {
	const stats = ledgerMainStats(entry, prev, t);
	const splitStat = tierSplitStat(tierAcct);   // 只按标签查（客户端折叠行不依赖行序），插在 含子 agent 之前
	if (splitStat) stats.push(splitStat);
	if (teamDegraded) {
		stats.push({ label: "团队口径", value: "不可用（cost-tree 缺失）", note: "降级：仅本会话口径，非静默" });
	} else {
		const treeSum = Number.isFinite(teamTreeTotal) ? teamTreeTotal : (Number.isFinite(teamCum) ? Math.round((teamCum - entry.total) * 100) / 100 : null);
		const teamStat = teamAppendixStat(teamChildCount, treeSum);
		if (teamStat) stats.push(teamStat);
	}
	const alertStat = teamAlertStat(teamAlerts);
	if (alertStat) stats.push(alertStat);
	return stats;
}

/**
 * 后代行级明细 (期乙 §4.1, 2026-09-06): 供 client 委托树区渲染每行
 * { sid, parentSid, depth, label, total }。
 * - total = 该子桶**最新一条 entry.total** (账本口径, 未结算 0);
 * - label = 树库 childLabel (projcache subagent.identity.label → title → 短 sid);
 *   任一环节失败 → undefined (client 以短 sid 兜底), 整函数异常 → [] (RPC 忽略 rows)。
 * 只读 readTreeIndex (TTL 缓存) + readProjcacheSessions + readLedger 已有数据, 零写入。
 * @param {string[]} childIds 后代 id 列表 (不含自身, subtreeIds 先序)
 * @param {object} treeMod dsh-cost-tree 模块 (loadCostTree 返回值)
 * @param {object} ledger 账本对象 (readLedger 返回值)
 * @returns {Promise<Array<object>>}
 */
async function treeSubtreeRows(childIds, treeMod, ledger) {
	try {
		const index = await treeMod.readTreeIndex();
		const byId = index?.byId instanceof Map ? index.byId : new Map();
		let proj = null;
		try { proj = treeMod.readProjcacheSessions(); } catch { /* 无 projcache → label 兜底 */ }
		/** 委托深度: delegationDepth → 沿 parentSession 链回退计数 (防环) */
		const depthOf = (cid) => {
			const rec = byId.get(cid);
			if (rec && Number.isInteger(rec.delegationDepth) && rec.delegationDepth >= 0) return rec.delegationDepth;
			let depth = 0;
			const seen = new Set();
			let cur = rec;
			while (cur?.parentSession && !seen.has(cur.parentSession)) {
				seen.add(cur.parentSession);
				depth += 1;
				cur = byId.get(cur.parentSession);
			}
			return depth;
		};
		return childIds.map((cid) => {
			const edge = byId.get(cid);
			let label;
			const row = proj?.[cid];
			if (row) {
				try { label = treeMod.childLabel(row, cid); } catch { /* undefined 兜底 */ }
			}
			const entries = ledger?.sessions?.[cid]?.entries;
			const last = Array.isArray(entries) && entries.length ? entries[entries.length - 1] : null;
			return {
				sid: cid,
				parentSid: typeof edge?.parentSession === "string" && edge.parentSession ? edge.parentSession : undefined,
				depth: depthOf(cid),
				label: typeof label === "string" && label ? label : undefined,
				total: last && typeof last.total === "number" ? Math.round(last.total * 100) / 100 : 0
			};
		});
	} catch (err) {
		debug(`ledger subtree rows 计算失败, 忽略 rows: ${String(err?.message ?? err)}`);
		return [];
	}
}
const fmtTokens = (n) => `${(Math.round(n / 1000)).toLocaleString("zh-CN")}k`;

// ---- 账本读写 (v0.2.1 原子串行化): 读-改-写整段进写链, 防多回合并发基于旧
//      状态互相覆盖丢条目 (旧版只串行化 writeFile, 读在链外 → 竞态丢账);
//      临时文件+rename 原子落盘, 防写一半被杀留下损坏文件 (损坏会让 readLedger
//      回退空账本 → 对账把已记账回合误判缺失而重复补记) ----
let ledgerChain = Promise.resolve();

async function readLedger() {
	if (storage.mode === "sqlite") {
		const r = storage.mod.readLedgerFromStore(storage.store);
		if (!r.ok) throw new Error(`读取账本库失败：${r.error}`);
		return r.ledger;
	}
	// 降级只读应急：仅当旧 JSON 仍在（迁移失败/helper 缺失）时可读；已迁移后旧 JSON 在 legacy-json/，无此文件则明确报错。
	try { return JSON.parse(await readFile(LEDGER_FILE, "utf8")); }
	catch { throw new Error(`账本存储降级（只读）：${storage.error || "SQLite 不可用"}`); }
}

function serializeLedger(fn) {
	const run = ledgerChain.then(async () => {
		if (storage.mode === "sqlite") {
			const read = storage.mod.readLedgerFromStore(storage.store);
			if (!read.ok) throw new Error(`读取账本库失败：${read.error}`);
			const ledger = read.ledger;
			const before = storage.mod.snapshotLedger(ledger);
			const result = await fn(ledger);
			const written = storage.mod.persistLedgerDiff(storage.store, ledger, before);
			if (!written.ok) throw new Error(`写入账本库失败：${written.error}`);
			return result;
		}
		throw new Error(`账本存储降级（只读），禁止写入：${storage.error || "SQLite 不可用"}`);
	});
	ledgerChain = run.catch(() => {});
	return run;
}

/** 初始化 SQLite 存储（apply 开头 await）：库坏/缺 helper/自动迁移失败一律如实降级；旧 JSON 只读应急、不再写回。 */
async function initLedgerStorage(ctx) {
	const legacy = { ledger: LEDGER_FILE, settings: SETTINGS_FILE, ui: UI_FILE, quota: QUOTA_STATE_FILE };
	const dbFile = LEDGER_DB_FILE;
	let mod = null;
	try {
		mod = await import("./sqlite-store.js");
	} catch (err) {
		const hasLegacy = Object.values(legacy).some((p) => existsSync(p));
		storage = {
			mode: "degraded", store: null, mod: null, dbFile, migration: null,
			error: `SQLite helper 不可用：${String(err?.message ?? err)}`,
			note: `SQLite helper 不可用${hasLegacy ? "（旧 JSON 只读应急）" : "，存储停用"}`,
		};
		ctx.logger?.warn?.(`dsh-cost-ledger: ${storage.note}`);
		return;
	}
	try {
		const result = await mod.ensureLedgerStorage({
			pluginData: PLUGIN_DATA,
			dbFile,
			legacy,
			backupDir: process.env.DSH_COST_LEDGER_MIGRATION_BACKUP_DIR || undefined,
			logger: (m) => ctx.logger?.warn?.(m),
			onError: (m) => ctx.logger?.warn?.(`dsh-cost-ledger: 账本存储: ${m}`),
		});
		storage = { mode: result.mode, store: result.store || null, mod, error: result.error || "", note: "", dbFile, migration: result.migration || null };
		if (result.mode === "sqlite") {
			if (result.migration) ctx.logger?.info?.(`dsh-cost-ledger: 旧 JSON 已迁移至 SQLite（sessions=${result.migration.stats?.sessions ?? "?"} entries=${result.migration.stats?.entries ?? "?"}）`);
			if (storage.store && typeof ctx.effect === "function") {
				const openedStore = storage.store;
				ctx.effect(() => () => { try { openedStore.close(); } catch { /* ignore */ } }, "dsh-cost-ledger: SQLite 关闭");
			}
		} else {
			const hasOld = existsSync(LEDGER_FILE);
			storage.note = `SQLite 账本库不可用${hasOld ? "（旧 JSON 只读应急）" : ""}：${result.error || "未知原因"}`;
			ctx.logger?.warn?.(`dsh-cost-ledger: ${storage.note}`);
		}
	} catch (err) {
		storage = {
			mode: "degraded", store: null, mod, dbFile, migration: null,
			error: `存储初始化异常：${String(err?.message ?? err)}`,
			note: `存储初始化异常：${String(err?.message ?? err)}`,
		};
		ctx.logger?.warn?.(`dsh-cost-ledger: ${storage.note}`);
	}
}

export async function apply(ctx) {
	await initLedgerStorage(ctx);
	registerConfigApi(ctx);
	// ================= host-compat 适配闸门 (阶段 1; 契约 §2/§3/§4/§10) =================
	// 加载强制: 动态 import + try/catch (§2.3)。§10.1 禁静态 import host-compat/共享包 —
	// 缺包 ⇒ 模块加载失败 ⇒ 容器崩溃循环。§10.2 禁 legacy 直连兜底双路径 ⇒ 缺能力即停用 + 上报。
	const PLUGIN_ID = name;
	// 共享库降级的统一告警出口 (RD-37/43/26: §2.3 禁止静默)
	logWarn = (m) => { try { ctx.logger?.warn?.(m); } catch { /* noop */ } };
	const { version: PLUGIN_VERSION, blocked: pkgBlocked } = ownMeta();
	// 路径级阻断清单 (RD-20): 运行时取自自身 package.json 的 dshCompat.blocked; 读失败 ⇒ 内置回退 + 告警
	const BLOCKING = (Array.isArray(pkgBlocked) ? pkgBlocked : BLOCKED_FALLBACK).filter((k) => REQUIRES.includes(k));
	if (!Array.isArray(pkgBlocked)) ctx.logger?.warn?.(`${PLUGIN_ID}: dshCompat.blocked 读取失败 → 回退内置清单 [${BLOCKING.join(", ")}]`);
	let seams = null;
	let compat = null;
	try { seams = await import("@ericality/dsh-host-compat/seams"); }
	catch (err) { ctx.logger?.warn?.(`dsh-cost-ledger: host-compat/seams 不可用 → 横幅注入/RPC 通道停用 (${String(err?.message ?? err)})`); }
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
	// 能力探测: 优先 host-compat `probe()` (§4.9, 与 dshCompat.seams 同集); 未提供 ⇒ 本地按 §3 语义兜底。
	// obs#3 段P 小件（仲裁 #A109①/红线 6②）：`commands`/`tools` 是**宿主原生面**（无 §4 seam 函数），
	//   须按 `dsh-taskqueue` 既有口径探测（否则会恒判缺失 ⇒ 假 DEGRADED）——**只补声明，不改任何行为**。
	const localMissing = () => REQUIRES.filter((k) => {
		if (k === "projcache") return !projcacheReadable();
		if (k === "commands") return typeof ctx.commands?.register !== "function";
		if (k === "tools") return typeof ctx.tools?.register !== "function";
		return typeof seamFn(k) !== "function";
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
		} catch (err) { ctx.logger?.warn?.(`dsh-cost-ledger: probe() 失败 → 退回本地探测 (${String(err?.message ?? err)})`); }
	}
	// RD-20 ④: probe 可用 ⇒ 逐字采信其 state/blocked; 不可用 ⇒ 本地按同一清单兜底 (口径一致)
	const capBlocked = capBlockedProbe ?? capMissing.filter((k) => BLOCKING.includes(k));
	// v0.6.5（2026-12-01 独立性修复）：projcache 是宿主投影缓存，全新实例在"还没跑过回合"前本就不存在，
	// 属"尚未生成"而非能力缺失 ⇒ 不计 missing、不判降级，note 如实说明；缓存出现后自动恢复（定时重探）。
	let projcachePending = false;
	if (capMissing.length === 1 && capMissing[0] === "projcache" && capBlocked.length === 0) {
		projcachePending = true;
		capMissing = [];
		capStateProbe = "OK";
	}
	let capState = capStateProbe ?? (capBlocked.length ? "BLOCKED" : (capMissing.length ? "DEGRADED" : "OK"));
	const capNote = capState === "OK" ? "" : "缺 eventTypeRegistry ⇒ 横幅注入停用(写未注册类型会让会话无法加载) · 缺 projcache ⇒ 记账停摆(不写) · 缺 sessionAppend ⇒ 卡片不注入(账本照写) · 缺 rpcHandle ⇒ 卡片实时拉取回退卡内快照";
	const finalNote = (capBlocked.length ? `${capNote}${capNote ? " ｜ " : ""}路径级阻断(仅停该能力对应路径): ${capBlocked.join(", ")}` : capNote) + (projcachePending ? `${capBlocked.length || capNote ? " ｜ " : ""}projcache 尚未生成（宿主投影缓存需首个回合后才有）⇒ 暂不判降级，出现后自动接入` : "") + (readySubState !== "absent" ? `${capNote || projcachePending ? " ｜ " : ""}就绪订阅: ${readySubState}${readySubReason ? `(${readySubReason})` : ""}` : ""); // 阻断清单＋projcache 待生成＋就绪订阅状态并入面板文案
	if (capState !== "OK") ctx.logger?.warn?.(`dsh-cost-ledger: 适配状态 ${capState} — 缺能力 [${capMissing.join(", ")}] 阻断 [${capBlocked.join(", ")}]; ${finalNote}`);
	const capEntry = { id: PLUGIN_ID, version: PLUGIN_VERSION, state: capState, missing: capMissing, blocked: capBlocked, note: finalNote };
	const reporter = typeof compat?.report === "function" ? compat : (typeof seams?.report === "function" ? seams : null);
	if (reporter) { try { reporter.report(capEntry); } catch { writeShard(ctx, capEntry); } } else writeShard(ctx, capEntry);

	// v0.6.5：projcache 生成后自动恢复（5s 轮询重探，成功即重报 OK；dispose 时清）
	if (projcachePending) {
		const iv = setInterval(() => {
			try {
				if (!projcachePending) { clearInterval(iv); return; }
				if (!projcacheReadable()) return;
				projcachePending = false;
				capMissing = capMissing.filter((k) => k !== "projcache");
				capEntry.missing = capMissing;
				if (capEntry.state === "DEGRADED" && capMissing.length === 0) capEntry.state = "OK";
				capEntry.note = `${capEntry.note}${capEntry.note ? " ｜ " : ""}projcache 已生成 → 能力恢复`;
				if (reporter) { try { reporter.report(capEntry); } catch { writeShard(ctx, capEntry); } } else writeShard(ctx, capEntry);
				ctx.logger?.info?.("dsh-cost-ledger: projcache 已生成 → 适配状态恢复");
			} catch { /* 重探失败不影响主流程 */ }
		}, 5000);
		iv.unref?.();
		ctx.effect(() => () => { try { clearInterval(iv); } catch { /* ignore */ } }, "dsh-cost-ledger: projcache 重探清理");
	}

	/** RD-37/RD-43/RD-26 + **RD-47**(2026-09-13 协调人裁决): 共享库缺失 (晚于 probe 才发现) ⇒ 重报。
	 *  ⚠️ `missing[]`/`blocked[]`/`state` **只由 §3 能力探测结果决定**(面板 §7 按 §3 语义渲染) ⇒ 共享库名
	 *  **不得**塞进 `missing`;成因写 `note`(§5 允许的自由文本) + `ctx.logger.warn`。
	 *  **唯一例外(真实能力缺失, 契约正确)**: 缺 `cost-pricing` 会让本插件**读取 projcache 也停用**
	 *  (RD-43 降级垫片不含第二套 fs 实现) ⇒ 此时把 §3 key **`projcache`** 计入 `missing`。
	 *  §4.10/§5 单写者: 只写自己的分片; 形状仍是 §5 的扁平 8 键。 */
	const DEGRADE_NOTES = {
		"reconcile": "reconcile 缺失 → 对账路径停用",
		"cost-pricing": "取价库缺失 → 用内置常量（projcache 读取随之停用）",
		"banner-kit": "banner-kit 缺失 → 横幅注入停用"
	};
	function reportDegradedLib(key, note) {
		try {
			const text = note ?? DEGRADE_NOTES[key] ?? key;
			if (key === "cost-pricing" && !capMissing.includes("projcache")) capMissing.push("projcache"); // RD-47: §3 key 计入
			capEntry.state = capEntry.blocked.length ? "BLOCKED" : ((key === "storage" || capMissing.length) ? "DEGRADED" : "OK");
			capEntry.note = `${capEntry.note}${capEntry.note ? " ｜ " : ""}${text}`;
			if (reporter) { try { reporter.report(capEntry); } catch { writeShard(ctx, capEntry); } } else writeShard(ctx, capEntry);
			debug(`适配状态重报: [${key}] ${text}`);
		} catch (err) { debug(`适配状态重报失败: ${String(err?.message ?? err)}`); }
	}
	reportDegraded = reportDegradedLib;   // 供模块级 loadPricing/loadBannerKit/loadReconcile 回调
	if (storage.note) reportDegraded("storage", storage.note);
	// RD-43: 启动期探测共享取价库 —— 缺库立即 warn + report (不等首次记账才暴露; §2.3 禁止静默)
	await pricingLib();

	const capOk = (key) => !capMissing.includes(key) && !capBlocked.includes(key); // 阻断 key 同样按"该路径停用"处理 (RD-20)
	const seamWarned = new Set();
	/** 能力缺失/调用失败的统一告警 (每组合只报一次; §2.3 禁止静默) */
	function seamFail(what, reason) {
		const k = `${what}|${reason}`;
		if (seamWarned.has(k)) return;
		seamWarned.add(k);
		ctx.logger?.warn?.(`dsh-cost-ledger: ${what} 已停用 — ${reason} (契约 §10.2: 不降级为直连宿主)`);
	}
	/** §4.6 rpcHandle: 注册已认证 RPC 通道 (缺能力 ⇒ 通道不可用, 客户端回退卡内静态快照) */
	const rpcRegistered = new Set(); // ★ 批 4 件②：**幂等打标**（成功过即跳过，防宿主 `duplicate` 抛错）
	function registerRpc(channel, handler, options) {
		if (rpcRegistered.has(channel)) return { ok: true, already: true };
		// ★`#A59`：0.2.2 先走官方 Fetch 面（`/api/cost-ledger/<ep>`）
		try {
			if (typeof seams?.channelFace === "function") {
				const face = seams.channelFace(ctx, channel, ["history"], handler);
				if (face?.ok) { rpcRegistered.add(channel); return { ok: true, via: "fetch", routes: face.routes }; }
			}
		} catch (err) { seamFail(`RPC ${channel}`, `channelFace 异常: ${String(err?.message ?? err)}`); }
		if (!capOk("rpcHandle")) { seamFail(`RPC ${channel}`, "缺能力 rpcHandle"); return { ok: false, reason: "rpcHandle" }; }
		try {
			const r = seamFn("rpcHandle")(ctx, channel, handler, options);
			if (!r?.ok) { seamFail(`RPC ${channel}`, `rpcHandle 失败: ${r?.reason ?? "unknown"}`); return r ?? { ok: false, reason: "rpcHandle" }; }
			rpcRegistered.add(channel);
			return r;
		} catch (err) {
			seamFail(`RPC ${channel}`, `rpcHandle 异常: ${String(err?.message ?? err)}`);
			return { ok: false, reason: "rpcHandle" };
		}
	}

	// 自定义会话事件类型注册 (幂等; 非 surface 事件不进模型历史)。
	// ledger 无 replace 语义 (每回合一张新卡), 只需 notice/banner。
	// RD-26/RD-28: **唯一注册路径 = banner-kit `ensureRegistered()`** (它经 §4.5 ensureEventTypes
	// + 模块级幂等缓存); 本插件**不再**直接调 seam ensureEventTypes (同一进程只保留一条注册路径)。
	// 注册失败/能力缺失/库缺失 ⇒ **禁止注入** (未注册类型会让会话日志无法加载)。
	let bannerKit = null;
	let bannerKitOk = false;
	if (!capOk("eventTypeRegistry")) { seamFail("事件类型注册(notice/banner)", "缺能力 eventTypeRegistry(路径级阻断)"); }
	else {
		bannerKit = await loadBannerKit();
		if (!bannerKit) seamFail("事件类型注册(notice/banner)", "banner-kit 不可用");
		else {
			const reg = await bannerKit.ensureRegistered();
			bannerKitOk = reg?.ok === true;
			if (!bannerKitOk) seamFail("事件类型注册(notice/banner)", `ensureRegistered 失败: ${reg?.reason ?? "unknown"}`);
		}
	}
	/** RD-26/RD-28: 注入一张 ledger 提醒卡 —— 经 banner-kit `emit(session, payload)`
	 *  (**不传 opts** ⇒ 恒 `mode:"start"` / `rev = payload.rev ?? 0`, 与改前 §4.4 直调逐字等价) */
	async function injectNotice(session, payload) {
		if (!bannerKitOk || !bannerKit) { seamFail("横幅注入", "notice/banner 类型未注册"); return { ok: false, reason: "eventTypeRegistry" }; }
		// P1-2: 去 session（`sessionId` 随 payload 走；双轨期旧日志由中间件按 sessionId 反查补写）
		const r = await bannerKit.emit({ ...payload, sessionId: String(session?.id ?? ""), anchorLevel: (Number.isInteger(payload.turn) || Number.isInteger(payload.anchorSeq) || payload.commandId) ? bannerKit.ANCHOR_LEVEL.ROW : bannerKit.ANCHOR_LEVEL.SESSION, form: bannerKit.CARD_FORM.CARD }, { source: "dsh-cost-ledger" });
		if (!r?.ok) seamFail("横幅注入", `banner-kit emit 失败: ${r?.reason ?? "unknown"}`);
		return r ?? { ok: false, reason: "banner-kit" };
	}

	/** 回合结束自动记账: usage → 定价 → 追加本会话历史 → 注入一张新卡
	 *  opts.turn: 指定记账回合号 (对账补记用; 实时路径省略则取日志最新回合) */
	async function checkAndAppend(session, opts = {}) {
		const sid = String(session?.id ?? "");
		if (!sid) return;
		// §9.3 Q3 (2026-09-06): 子会话 (origin=subagent) 只跳过卡片/横幅 UI 注入,
		// 记账照常 (serializeLedger/对账/t 去重 一律不动) — "滤注入 ≠ 抑制写入"。
		const isSubagent = session?.header?.origin === "subagent";
		const settings = await readSettings();
		const usage = await readSessionUsage(sid);
		if (!usage) {
			debug(`ledger ${sid.slice(0, 12)}: projcache 无数据, 跳过`);
			return;
		}
		const { prices, source } = await resolvePrices();
		const tier = tierOf(Date.now()); // 当前所处时段（仅展示；不用于计价，v0.3.9）
		const p = prices[tier];
		const tierHealth = tierHealthNow();   // 缺 cost-tier ⇒ 降级（保守 peak），卡片具名标注
		// 逐请求观测快照：turn/end 时刻抓的实时观测；随后用会话日志（公共事件时间）现算覆盖。
		let obs = opts.meterSnap ?? meterSnapshot(sid);
		// reasoning 读数 (数据源可能整体回退) → 在写锁内经 carryReasoning 折算成累计值 + 记基线 rc
		const reading = reasoningReading(session);

		const t = opts.turn ?? latestTurn(session);
		if (!Number.isInteger(t)) return { skipped: true };
		// 2026-11-27（用户）：峰谷定档按**公共会话事件**逐请求时间算，插件重载不影响；取不到才回落实时观测。
		try {
			const logObs = await readTurnUsageFromLog(sid, t);
			if (logObs) obs = logObs;
		} catch { /* 日志不可读 ⇒ 回落实时观测 */ }

		// §d.2 团队口径：成员子树 id 预计算（只对将要出卡的会话；subagent 记账仍走原路径）。
		//   cost-tree 缺失/异常 ⇒ treeDegraded=true，卡片如实标「团队口径不可用」（不静默降级）。
		let teamChildIds = [];
		let teamTreeDegraded = false;
		if (!isSubagent) {
			const treeMod = await loadCostTree();
			if (!treeMod) teamTreeDegraded = true;
			else {
				try { teamChildIds = (await treeMod.subtreeIds(sid)).filter((id) => id !== sid); }
				catch (err) { teamTreeDegraded = true; debug(`ledger ${sid.slice(0, 12)}: 团队子树计算失败, 团队口径如实降级: ${String(err?.message ?? err)}`); }
			}
		}

		// 读-改-写原子串行: 防并发覆盖; t 去重幂等 (实时/对账重复调用同一回合只记一次);
		// 按回合号排序 (补记的旧回合插到前面, 历史列表/游标才正确)
		let out;
		try {
			out = await serializeLedger(async (ledger) => {
				const rec = (ledger.sessions[sid] ??= { entries: [] });
				const entries = rec.entries;
				if (entries.some((e) => e.t === t)) return { skipped: true };
				const prev = entries.length ? entries[entries.length - 1] : null;
				// reasoning 累计 = 上条基线 + 真实增量 (2026-09-12: 数据源回退不再击穿 total)
				const cr = carryReasoning(prev, reading.value, reading.source);
				const reasoning = cr.reasoning;
				// v0.3.9：**分段计价** —— 累计 total = 上条已结算 total + 本次增量（按每次请求时刻所在时段）；
				//   历史用量一律不重算，缺失观测的 token 落 未归属 桶并保守按高峰价（见 tierAccounting）。
				const acct = tierAccounting({ usage, prev, obs, prices, reasoning, tierDegraded: tierHealth.degraded });
				const total = acct.total;
				const delta = prev ? acct.totalInc : null;
				if (cr.reset) {
					debug(`ledger ${sid.slice(0, 12)}: reasoning 数据源回退 (rc ${prev?.rc} → ${cr.rc}, 源=${reading.source}), 基线重置, 累计保持 ¥${cr.reasoning}`);
				}
				const entry = {
					t,
					at: new Date().toISOString(),
					total,
					delta,
					tier,
					u: usage.uncachedInputTokens ?? 0,
					r: usage.cacheReadTokens ?? 0,
					w: usage.cacheWriteTokens ?? 0,
					o: usage.outputTokens ?? 0,
					reasoning,
					rc: cr.rc,
					rcs: cr.rcs,
					priceSource: source,
					// v0.3.9 峰谷分段（新增字段，旧消费者忽略；下一条取基线用）
					tierMode: acct.mode,
					tierDegraded: acct.degraded,
					tierLag: acct.lag,
					tiers: acct.tiers,
					tierInc: acct.incByTier,
					tierCost: acct.incCostByTier,
					tierResidual: acct.residual,
					obs,
					obsInst: obs?.inst ?? null
				};
				// §d.2 团队口径采样（账本口径＝自身已结算 + 各成员最新已结算；不依赖 cost-guard 数据）
				let team = { childCount: 0, cum: total, delta: null, alerts: [] };
				if (!isSubagent) {
					const childInfo = treeLedgerLatestTotal(ledger, teamChildIds);
					const cum = total + childInfo.total;
					const teamDelta = prev && Number.isFinite(prev.teamCum) ? cum - prev.teamCum : null;
					const alerts = overThresholdMembers(ledger, teamChildIds); // 按成员账本条目判定
					const announce = shouldAnnounceTeamAlert(alerts, rec.teamAlertState ?? null); // 节流
					if (announce) rec.teamAlertState = { at: Date.now(), sig: teamAlertSignature(alerts), count: alerts.length };
					entry.teamChildCount = childInfo.count;
					entry.teamCum = Math.round(cum * 100) / 100;
					entry.teamDelta = teamDelta === null ? null : Math.round(teamDelta * 100) / 100;
					team = { childCount: childInfo.count, cum: entry.teamCum, delta: entry.teamDelta, childTotal: Math.round(childInfo.total * 100) / 100, alerts: announce ? alerts : [] };
				}
				entries.push(entry);
				entries.sort((a, b) => a.t - b.t);
				if (entries.length > settings.maxEntriesPerSession) entries.splice(0, entries.length - settings.maxEntriesPerSession);
				return { entry, prev, entries, team, treeDegraded: teamTreeDegraded, acct };
			});
		} catch (err) {
			ctx.logger.warn(`dsh-cost-ledger: 账本写入失败: ${String(err?.message ?? err)}`);
			return { skipped: true };
		}
		if (out?.skipped) return out;

		// §9.3 Q3 (2026-09-06): 子会话只跳过 UI 注入 → 卡片/横幅不发, 记账已照常
		// (out 来自 serializeLedger, 账本写入已完成; 注入抑制 ≠ 写入抑制)。
		if (isSubagent) {
			debug(`ledger ${sid.slice(0, 12)}: 子会话 (origin=subagent), 跳过卡片注入, 记账已照常`);
			return { entry: out.entry };
		}
		if (!settings.injectTurnCard) {
			debug(`ledger ${sid.slice(0, 12)}: 配置 injectTurnCard=false, 跳过卡片注入, 记账已照常`);
			return { entry: out.entry };
		}

		// ---- 注入一张 ledger 新卡 (独立 context, 每回合追加) ----
		const { entry, prev } = out;
		const entries = out.entries;
		const delta = entry.delta;
		const u = entry.u, r = entry.r, w = entry.w, o = entry.o;
		const hit = (() => {
			const billed = u + r + w;
			return billed > 0 ? Math.round((r / billed) * 100) : null;
		})();
		let deltaKv;
		if (prev) {
			const du = Math.max(0, u - prev.u);
			const dr = Math.max(0, r - prev.r);
			const dout = Math.max(0, (o + entry.reasoning) - (prev.o + prev.reasoning));
			deltaKv = `输入 +${fmtTokens(du)} · 缓存 +${fmtTokens(dr)} · 输出+推理 +${fmtTokens(dout)} → +¥${fmtMoney(delta)}`;
		} else {
			deltaKv = "首次记账（下回合起显示增量）";
		}
		// v0.3.4 §d.2：主数字标注「本会话口径」＋团队附录（成员数/团队累计/团队本回合增量，账本口径）
		// ＋成员超阈值聚合提醒（节流）。组装逻辑在模块级 buildLedgerStats（离线判据同源、可正控）。
		// v0.3.9：追加「峰谷拆分」行（本回合增量按请求时刻分档；降级/未归属具名）。
		const stats = buildLedgerStats({
			entry, prev, t,
			teamChildCount: out.team.childCount, teamCum: out.team.cum, teamTreeTotal: out.team.childTotal,
			teamAlerts: out.team.alerts, teamDegraded: out.treeDegraded, tierAcct: out.acct
		});
		// v0.3.10 段1：额度快照（写卡时刻一次）。载具＝已登记键 stats ＋ kv（banner-kit A104 字段门禁
		//   拒未登记顶层键 ⇒ 不新增 payload 字段；信息完整保留：格值上折叠行，详情进展开明细）。
		// 2026-11-27（用户）：额度取数**不得阻塞弹卡** —— 先发占位「额度查询中…」，取回后原地更新同一张卡。
		const quotaP = opts && opts.quotaP ? Promise.resolve(opts.quotaP) : null;
		const quota = quotaP
			? { kind: "pending", code: "pending", manual: false, text: "额度查询中…", detail: "额度查询中（异步取数，完成后本卡自动更新）· " + beijingHm(Date.now()), at: Date.now(), provider: String((opts && opts.provSnap && opts.provSnap.provider) || "") }
			: await resolveQuota(opts, sid);
		stats.push({ label: "额度快照", value: quota.text, note: quotaNoteShort(quota) + " · " + beijingHm(quota.at) });
		// v0.3.9 计算细则：按「峰/谷」两档分别列算式（旧版是单档 × 全部累计 token ⇒ 跨时段必错）
		const acct = out.acct;
		const segText = (tierKey, label) => {
			const b = acct.incByTier[tierKey] ?? { u: 0, r: 0, w: 0, o: 0 };
			const px = prices[tierKey] ?? prices.peak;
			const rs = acct.reasoningByTier?.[tierKey] ?? 0;
			if (b.u + b.r + b.w + b.o + rs <= 0) return null;
			return `${label} 输入 ${fmtTokens(b.u + b.w)}×¥${px.inputMiss} + 缓存 ${fmtTokens(b.r)}×¥${px.inputHit} + 输出+推理 ${fmtTokens(b.o + rs)}×¥${px.output} = ¥${fmtMoney(acct.incCostByTier[tierKey])}`;
		};
		const segs = [segText("peak", "峰"), segText("offpeak", "谷")].filter(Boolean);
		const residualSum = acct.residual.u + acct.residual.r + acct.residual.w + acct.residual.o;
		const detailKv = `本回合增量分段: ${segs.length ? segs.join(" ｜ ") : "无新增 token"}`
			+ (residualSum > 0 ? ` ｜ 未归属 ${fmtTokens(residualSum)} tokens 按高峰价保守计 ¥${fmtMoney(acct.residualCost)}` : "");
		const kv = [
			{ k: "额度快照", v: quota.detail },
			{ k: "计算细则", v: `${detailKv} → 合计 ¥${fmtMoney(entry.total)}（已结算基 ¥${fmtMoney(entry.total - (delta ?? acct.totalInc))} + 本回合 ¥${fmtMoney(delta ?? acct.totalInc)}）` },
			{ k: "本回合增量", v: deltaKv },
			{ k: "定价", v: `峰 ¥${prices.peak.inputMiss} / ${prices.peak.inputHit} / ${prices.peak.output} · 谷 ¥${prices.offpeak.inputMiss} / ${prices.offpeak.inputHit} / ${prices.offpeak.output}（每百万）· 按请求时刻定档 · 来源: ${source}`
				+ (tierHealth.degraded ? ` · 时段判据降级(保守按高峰): ${String((tierHealth.reasons ?? [])[0] ?? "cost-tier 不可用").slice(0, 100)}` : "") }
		];
		// 历史快照 (最新在前): 客户端展开时优先实时 RPC, RPC 失败回退此快照
		const history = entries.slice().reverse().map((e) => ({
			t: e.t,
			clock: beijingMd(e.at),
			total: `¥${fmtMoney(e.total)}`,
			delta: e.delta !== null ? `+${fmtMoney(e.delta)}` : null
		}));
		// ★批7 `T15`：**稳定身份**（同会话同回合恒定 ⇒ store 走 `cardId` 幂等分支、原地更新不新增卡）
		const _ledgerCtxKey = "ledger-" + (Number.isInteger(t) ? t : (Number.isInteger(opts?.event?.seq) ? opts.event.seq : Date.now()));
		const _ledgerCardId = _cardId("dsh-cost-ledger|ledger", sid, _ledgerCtxKey);
		const tierNote = acct.degraded ? "时段判据降级·高峰保守" : (acct.mode === "request" ? "峰谷分段" : "峰谷分段(部分高峰保守)");
		const payload = {
			// A 阶段（obs#3）：ledger 卡补 turn + anchorSeq + ctxKey（旧 id 形态 `ledger-<seq>`）
			turn: Number.isInteger(t) ? t : null,
			anchorSeq: Number.isInteger(opts?.event?.seq) ? opts.event.seq : null,
			// obs#3 段M（#A83 五）：**发射侧给身份键** —— store 覆盖键 = (kind, rev, mode) 三者全等；
			//   不传 `replace` 时 `rev` 恒 0 ⇒ 每回合的账本卡会**互相覆盖**（实测分片 `ledger` 仅剩 1 条）。
			//   ⇒ `ctxKey` 用**回合身份**、`rev` 用**回合号**（每回合恰 1 条；无回合号时退化为时间戳保证唯一）。
			ctxKey: _ledgerCtxKey,
			cardId: _ledgerCardId,
			kind: "ledger",
			priority: 3, foldable: settings.defaultCollapsed === true, defaultCollapsed: settings.defaultCollapsed === true, family: "ledger",
			rev: Number.isInteger(t) ? t : Date.now(),
			title: `回合 #${t} · 会话费用`,
			subtitle: `会话 ${sid.slice(8, 16)} · ${tierNote}${hit !== null ? ` · 命中 ${hit}%` : ""}`,
			stats,
			kv,
			history,
			sessionId: sid,
			metaText: `回合 #${t} 结束 · 每回合自动记账 · 按每次请求时刻分档计价 · 本地估算，实际扣费以官方账单为准`,
			advice: "",
			at: Date.now()
		};
		// v1 (§4.4): 经 seam 注入; 能力缺失 ⇒ 停用注入但**记账已落盘/照常返回**(不静默, seamFail 已告警)
		const injected = await injectNotice(session, payload);
		// 额度异步回来 ⇒ 原地更新同一张卡（banner-kit 按 cardId 幂等更新；rev/ctxKey 不变）
		if (quotaP) {
			const applyQuotaToPayload = (q) => {
				if (!q || typeof q !== "object") return;
				try {
					if (Array.isArray(payload.stats)) {
						for (let qi = 0; qi < payload.stats.length; qi++) {
							if (payload.stats[qi] && payload.stats[qi].label === "额度快照") {
								payload.stats[qi] = { label: "额度快照", value: q.text, note: quotaNoteShort(q) + " · " + beijingHm(q.at) };
								break;
							}
						}
					}
					if (Array.isArray(payload.kv) && payload.kv.length && payload.kv[0] && payload.kv[0].k === "额度快照") {
						payload.kv[0] = { k: "额度快照", v: String(q.detail || "") };
					}
				} catch { /* ignore */ }
			};
			const failQuota = () => ({ kind: "fail", code: "internal", manual: false, text: "额度未取到", detail: "额度未取到（异步取数异常）· " + beijingHm(Date.now()), at: Date.now(), provider: String((opts && opts.provSnap && opts.provSnap.provider) || "") });
			void quotaP.then(function (q) {
				const resolved = q && typeof q.text === "string" && q.text ? q : failQuota();
				applyQuotaToPayload(resolved);
				void recordQuotaAttempt(resolved);
				return injectNotice(session, payload);
			}, function () {
				const resolved = failQuota();
				applyQuotaToPayload(resolved);
				void recordQuotaAttempt(resolved);
				return injectNotice(session, payload);
			}).catch(function () { /* 更新失败不影响已上屏的卡 */ });
		}
		if (injected.ok) debug(`ledger ${sid.slice(0, 12)}: 回合 #${t} 注入成功 合计 ¥${fmtMoney(entry.total)}${delta !== null ? ` (+¥${fmtMoney(delta)})` : ""} 历史 ${entries.length} 条`);
		else debug(`ledger ${sid.slice(0, 12)}: 回合 #${t} 卡片未注入 (${injected.reason}) — 账本已写入, 客户端仍可经 RPC 拉取`);
		return { entry };
	}

	// ---- turn/end 钩子: 延迟 1s 等 projcache 落盘, 读不到则跳过 (下回合自然再记)。
	// 显式传 turn/end 事件自己的回合号 (不用 latestTurn: 并发/多回合时 latestTurn
	// 取全日志最大回合号会记错回合; 事件回合号是权威) ----
	ctx.on("session/event", (session, event) => {
		cacheLedgerEvent(session, event); // 2026-09-10: 0.1.2 无 session.events → 观察者侧缓存
		meterEvent(session, event);       // v0.3.9: 逐请求 usage + 事件 time → 峰谷分档累计
		if (event?.type !== "turn/end" || !session?.id) return;
		// 快照必须取在 turn/end 时刻（1s 后可能已混入下一回合的请求）
		const meterSnap = meterSnapshot(session.id);
		const turn = event.data?.turn;
		const isSubagent = session?.header?.origin === "subagent";
		// v0.3.10 段1：额度快照在 turn/end 即**并行**发起（不占写卡关键路径；2.5s 自超时）；
		//   子会话不发卡 ⇒ 不取（省请求）。provider 取观察者缓存，缓存空则读落盘兜底（重载后不丢）。
		void (async () => {
			try {
				const provSnap = await providerSnapshotAsync(session.id);
				let quotaP = null;
				if (!isSubagent) {
					const settings = await readSettings().catch(() => ({ ...SETTINGS_DEFAULTS }));
					const sources = Array.isArray(settings.quotaSources) ? settings.quotaSources : [];
					quotaP = fetchQuota(provSnap.provider, sources);
				}
				setTimeout(() => { void checkAndAppend(session, { turn, meterSnap, provSnap, quotaP }); }, 1000);
			} catch (err) { debug(`额度快照准备失败: ${String(err?.message ?? err)}`); }
		})();
	});

	// ---- 幂等对账 (v0.2.2): 容器重启掐断的回合, 其 turn/end 由会话重载修复
	// 机制合成 (reason=interrupted) 并持久化, 但种子事件不派发观察者 → 这里在
	// 会话恢复 (session/created) 时**只补"被中断的尾回合"** (一次最多补 1 张)。
	// ⚠️ v0.2.1 教训: "缺失回合集合"对账会把历史上从未记过账的会话全部补记
	// (启动扫描 ctx.sessions.list() 覆盖所有会话 → 31 会话全量刷屏, total 全相同)。
	// 账本有时效性: 历史缺失一律不补, 只补被重启掐断、且账本未记录的回合。
	// RD-37: reconcile 改**动态加载** (契约 §10.1 禁静态 import 共享包); 取不到 ⇒
	// **对账路径整体停用** + report() 上报 (reason:"reconcile"), **禁止**静态兜底双路径 (§10.2/D12)。
	const rc = await loadReconcile();
	if (rc && typeof rc.attachReconcile === "function" && typeof rc.lastTurnEnd === "function") {
		rc.attachReconcile(ctx, {
			name: "cost-ledger",
			shouldReconcile: async (session) => {
				const end = rc.lastTurnEnd(session);
				// 只认"最后一个 turn/end 是被中断的"——修复机制只在日志尾部合成一个
				// interrupted turn/end (重启场景的唯一真实缺失); completed 尾回合
				// 说明没有未处理的中断, 历史缺账不补
				if (!end || end.reason !== "interrupted" || !Number.isInteger(end.turn)) return false;
				let ledger = null;
				try { ledger = await readLedger(); }
				catch (err) { ctx.logger?.warn?.(`dsh-cost-ledger: 对账读取账本失败，本轮跳过: ${String(err?.message ?? err)}`); return false; }
				const recorded = new Set((ledger.sessions?.[session.id]?.entries ?? []).map((e) => e.t));
				return !recorded.has(end.turn); // 该中断回合尚未记账才补 (已补过不再补)
			},
			reconcile: async (session) => {
				const end = rc.lastTurnEnd(session);
				if (!end) return;
				await checkAndAppend(session, { turn: end.turn });
			}
		});
	} else {
		ctx.logger?.warn?.(`${PLUGIN_ID}: 对账路径停用 — reconcile 不可用 (契约 §10.2: 不降级为静态兜底)`);
	}

	// ---- /cost-ledger RPC 通道 (v0.1.0) ----
	// 浏览器端 client (dsh-notice-banner 账本历史区) 经框架通用 RPC
	// (ctx.connection.rpc.call("/cost-ledger", "<endpoint>", payload)) 实时拉取本会话账本,
	// 不走模型回合、零 token —— 任何一张旧卡片点开都与最新卡片一致。
	// 信任策略与 /api 一致 (options 省略 → trustedHosts, 隧道/局域网域名可访问)。
	// 端点:
	//   history { sessionId, includeDescendants? } → { count, entries: [{ t, at, total, delta }] (最新在前),
	//     subtree?: { count, ids, total, at, rows: [{ sid, parentSid, depth, label, total }] } }
	//     — includeDescendants=true 时**恒附 subtree** (账本口径: Σ 各后代子桶最新 entry.total, 不再乘价;
	//       缺省 = 现状单桶, 向后兼容, §3.3); 库缺失/子树计算异常 → { count:0, ids:[], total:0, at, rows:[] }
	//       (接口形状不变, 客户端判 rows 空/缺 → 不渲染委托树行)。
	//     rows (期乙 §4.1, 2026-09-06 追加, v0.3.1): 每个后代一行供 client 委托树区渲染 —
	//       sid=后代全 id / parentSid=树索引直系父 (加: 供 client 推导树形线/分支合计/孙行 dim;
	//       undefined=父不在索引) / depth=delegationDepth (孙行>1; 索引无则沿 parentSession 链回退计数) /
	//       label=projcache subagent.identity.label → title (childLabel 回退; 无 projcache 行 → undefined,
	//       client 以短 sid 兜底) / total=该子桶最新 entry.total (未结算 0, 账本口径, 不再乘价);
	//       rows 顺序 = subtreeIds DFS 先序; 服务端只算行值, 「占子树 %」由 client 按 rows 合计算。
	const ledgerRpcHandler = async (endpoint, payload) => {
		try {
			switch (endpoint) {
			case "history": {
				const sid = typeof payload?.sessionId === "string" ? payload.sessionId : "";
				if (!sid) return { ok: false, error: { code: "bad-request", message: "需要 sessionId" } };
				const ledger = await readLedger();
				const entries = ledger.sessions?.[sid]?.entries ?? [];
				const value = {
					count: entries.length,
					entries: entries.slice().reverse().map((e) => ({
						t: e.t,
						clock: beijingMd(e.at),
						total: `¥${fmtMoney(e.total)}`,
						delta: e.delta !== null ? `+${fmtMoney(e.delta)}` : null
					}))
				};
				// §3.3/§4.1 (2026-09-06 期甲+期乙定稿): 可选 includeDescendants=true → **恒附 subtree**:
				//   { count, ids, total, at, rows } — rows 行级明细 (委托树区渲染, treeSubtreeRows);
				//   **降级: dsh-cost-tree 缺失 / 子树计算异常 → subtree { count:0, ids:[], total:0, rows:[] }**
				//   (接口形状不变, 客户端判 rows 空/缺 → 不渲染委托树行); 缺省/非 true → 现状单桶 (向后兼容)
				if (payload?.includeDescendants === true) {
					const at = new Date().toISOString();
					const treeMod = await loadCostTree();
					if (treeMod) {
						try {
							const ids = await treeMod.subtreeIds(sid, { force: true });
							const childIds = ids.filter((id) => id !== sid);
							const { count, total } = treeLedgerLatestTotal(ledger, childIds);
							const rows = await treeSubtreeRows(childIds, treeMod, ledger);
							value.subtree = { count, ids: childIds, total: Math.round(total * 100) / 100, at, rows };
						} catch (err) {
							debug(`rpc history includeDescendants 失败, 附空 subtree: ${String(err?.message ?? err)}`);
							value.subtree = { count: 0, ids: [], total: 0, at, rows: [] };
						}
					} else {
						value.subtree = { count: 0, ids: [], total: 0, at, rows: [] };
					}
				}
				return { ok: true, value };
			}
			default:
				return { ok: false, error: { code: "not-found", message: `未知端点 ${endpoint}` } };
			}
		} catch (err) {
			return { ok: false, error: { code: "internal", message: String(err?.message ?? err) } };
		}
	};
	registerRpc("/cost-ledger", ledgerRpcHandler, {}); // options 不能省略: register 直接读 options.authority (与 dsh-taskqueue 同)

	/** ★ 批 4 件②（「丙」）：**仅"能力未就绪"才订阅** ⇒ 就绪后补注册（`registerRpc` 内部幂等打标 ⇒ 防 `duplicate`）。 */
	try {
		if (!capOk("rpcHandle")) {
			const sub = subscribeCompatReady(ctx, (reason, r) => {
				readySubState = r.ok ? "registered" : "failed";
				readySubReason = r.ok ? `就绪订阅触发(${reason}) ⇒ RPC 已补注册` : `就绪订阅触发(${reason}) ⇒ 补注册失败: ${r.reason}`;
				ctx.logger?.info?.(`dsh-cost-ledger: ${readySubReason}`);
			}, () => registerRpc("/cost-ledger", ledgerRpcHandler, {}));
			readySubState = sub.state;
			readySubReason = sub.reason;
		}
	} catch (err) { readySubState = "failed"; readySubReason = `订阅接线异常: ${String(err?.message ?? err)}`; }

	// ============ v0.3.3 (2026-09-14): 模型工具 session_cost + 斜杠命令 /cost-now ============
	// 为什么加: 账本 entries 回合结束才落账, 回合进行中读它是"上一回合的累计"(实测差近 4×);
	//   而 agent 此前**没有**实时费用入口 ⇒ 只能手拼 shell 读 projcache, 口径易错。
	// 出参: 默认 4 行文本(实时 / 账本已结算 / 差额 / 口径), detail|turns 才展开 —— 不吐 JSON。
	async function runSessionCost(args = {}, exec = null) {
		const execSid = exec?.agent?.session?.id ?? null;
		const requested = typeof args.sessionId === "string" && args.sessionId.trim() ? args.sessionId.trim() : null;
		const sid = requested ?? execSid;
		if (!sid) throw new Error("无法确定会话: 未传 sessionId 且当前回合无绑定会话");
		// 只允许在"本会话"或"本会话的委托子树"上查 (避免 agent 顺手侦察其它会话);
		// 目标会话在 projcache 里完全没有行 ⇒ 不是"该不该查"的问题, 直接回"无数据"(避免误导性拒绝)
		let scope = "current";
		if (requested && execSid && requested !== execSid) {
			const hasRows = (await readSessionUsage(requested)) !== null;
			let inSubtree = false;
			try {
				const treeMod = await loadCostTree();
				if (treeMod) inSubtree = (await treeMod.subtreeIds(execSid)).includes(requested);
			} catch { inSubtree = false; }
			if (!inSubtree && hasRows) {
				return { text: `拒绝: 会话 ${requested.slice(0, 12)} 不是本会话的委托子会话(只允许查本会话及其子 agent)` };
			}
			scope = inSubtree ? "subtree-of-current" : "unknown-session";
		}
		const sn = await sessionCostSnapshot(sid, exec?.agent?.session ?? null, { includeChildren: args.includeChildren === true });
		const text = formatSessionCost(sn, { detail: args.detail === true, turns: Number.isInteger(args.turns) ? Math.max(0, Math.min(10, args.turns)) : 0 });
		return { text, scope };
	}

	ctx.tools.register(defineTool({
		name: "session_cost",
		description: "查询会话实时费用(元): 实时口径取 projcache(每次请求增量写, 含进行中回合), 账本口径为回合结算快照 —— 报告成本/判断是否接近预算时用本工具, 不要只看历史账本汇总。缺省查本会话 (参数全可选); 查子 agent 会话需 includeChildren 语义外的显式 sessionId(仅限本会话的委托子树)",
		parameters: {
			sessionId: { type: "string", description: "可选: 目标会话 id (缺省=本会话; 非本会话时仅允许本会话的委托子会话)" },
			detail: { type: "boolean", description: "可选: 展开 token 分项与单价 (缺省 false, 只给 4 行摘要)" },
			turns: { type: "integer", description: "可选: 附最近 N 回合账本明细 (0–10, 缺省 0 = 不附)" },
			includeChildren: { type: "boolean", description: "可选: 附委托子树合计 (账本口径, 缺省 false)" }
		},
		output: {
			schema: { type: "object", additionalProperties: false, properties: { text: { type: "string", required: true } } },
			render: (_args, value) => [{ type: "text", text: value.text }]
		},
		execute: async (args, exec) => {
			const r = await runSessionCost(args, exec);
			return { text: r.text };
		},
		presentCall: () => ({ card: "generic", title: "查询会话实时费用", kind: "other" })
	}));

	ctx.commands.register({
		name: "cost-now",
		description: "实时会话费用 (projcache 口径, 含进行中回合) + 账本已结算 + 差额; 可带会话 id 或 --detail",
		input: { hint: "[会话id] [--detail]" },
		handler: async (invocation) => {
			const raw = String(invocation?.rawInput ?? "").trim();
			const detail = /--detail\b/.test(raw);
			const sidArg = raw.replace(/--detail\b/g, "").trim() || null;
			try {
				const r = await runSessionCost({ sessionId: sidArg ?? undefined, detail }, { agent: invocation?.agent });
				return { kind: "success", text: r.text };
			} catch (err) {
				return { kind: "error", text: `实时费用查询失败: ${String(err?.message ?? err)}` };
			}
		}
	});
}
