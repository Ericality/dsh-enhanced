import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import z from "@deepseek-ai/schemastery";
import { DATA_DIR, DEFAULT_WALLPAPER_ROOT, LEGACY_CONFIG_FILE, mountWallpaper } from "./wallpaper.js";

/**
 * @ericality/dsh-bg-image —— 页面背景壁纸插件（web）。
 *
 * v8.0.0：合并原 dsh-bing-wallpaper 的服务端壁纸能力，四个模式共用一套端点与一份配置：
 *   每日（Bing 直连，可换成自建源）／文件夹随机（every、daily、interval 三策略）／自定义图片。
 * 七个同源端点在 /api/wallpaper/* 下，见 lib/wallpaper.js。
 *
 * 配置走宿主官方 Config（volatile 字段）：插件页保存即生效，不再读写自建设置 RPC。
 * 首次启动会把旧 bg-image-settings.json 与 bing-wallpaper-config.json 合并迁移到新配置，
 * 旧文件改名 .bak 留档。
 */
export const name = "dsh-bg-image";
export const inject = ["connection"];

/** 数据目录：$DSH_HOME/plugin-data/bg-image（可用 DSH_DATA_DIR 覆盖）。 */
export const dataDir = () => process.env.DSH_DATA_DIR || DATA_DIR;

/** 左栏入口等界面偏好（计划书 d.3）：独立 ui.json，只写本插件自有数据。 */
const UI_FILE = process.env.DSH_BG_IMAGE_UI_FILE || path.join(dataDir(), "ui.json");
const UI_DEFAULTS = Object.freeze({ sidebarEntry: true });
function normalizeUi(raw) { return { sidebarEntry: typeof raw?.sidebarEntry === "boolean" ? raw.sidebarEntry : UI_DEFAULTS.sidebarEntry }; }
function readUiPrefs() { try { return normalizeUi(JSON.parse(readFileSync(UI_FILE, "utf8"))); } catch { return { ...UI_DEFAULTS }; } }
function writeUiPrefsSync(patch) {
	const next = normalizeUi({ ...readUiPrefs(), ...(patch || {}) });
	try {
		mkdirSync(path.dirname(UI_FILE), { recursive: true });
		const tmp = `${UI_FILE}.tmp`;
		writeFileSync(tmp, JSON.stringify(next, null, 2));
		renameSync(tmp, UI_FILE);
		return { ok: true, ui: next };
	} catch (err) { return { ok: false, error: { code: "internal", message: `ui 写盘失败: ${String(err?.message ?? err)}` } }; }
}


/** 官方 Config：全部为可在线保存的 volatile 字段。 */
export const Config = z.object({
	mode: z.union(["daily", "folder", "custom"]).default("daily").volatile(),
	strategy: z.union(["every", "daily", "interval"]).default("every").volatile(),
	intervalMin: z.number().default(30).volatile(),
	image: z.string().default("").volatile(),
	debugPath: z.boolean().default(false).volatile(),
	// 8.0.2：恢复旧版的「随机来源」(all/likes/list:<id>)。8.0.0/8.0.1 合并时该字段丢失，
	// 且 server 把客户端的 source 误映射到 daily.source（外网源 URL）⇒ 随机来源失效。
	source: z.string().default("all").volatile(),
	look: z.object({
		// 8.0.1：单位与 client 消费口径对齐（0-100 百分比 / px）。8.0.0 的 0.45/0.6 是比例口径，
		// 经 client 的 Math.max(50, ...) 夹取与 0=跟随面板语义后会得到错误观感（侧栏近透明、无磨砂）。
		opacity: z.number().default(78),
		// 8.0.6：blur/surfaceBlur 只作旧键迁移源（不再直接驱动样式），新单一「壁纸磨砂」用 frost。
		blur: z.number().default(14),
		surfaceBlur: z.number().default(18),
		frost: z.number().default(23),
		frostSet: z.boolean().default(false),
		// 0 = 跟随主遮罩；>0 = 左侧栏区域独立浓度（0-100）
		sidebarOpacity: z.number().default(0),
		// 8.0.6 全部 additive，默认与 8.0.5 观感一致。
		tint: z.union(["auto", "dark", "light", "custom"]).default("auto"),
		tintColor: z.string().default("#000000"),
		brightness: z.number().default(100),
		saturation: z.number().default(125),
		fill: z.union(["cover", "contain", "tile", "blurfill"]).default("cover"),
		vignette: z.number().default(0)
	}).volatile(),
	folder: z.object({
		root: z.string().default(""),
		path: z.string().default(""),
		recursive: z.boolean().default(true),
		allowedExts: z.array(z.string()).default([".jpg", ".jpeg", ".png", ".webp", ".gif"]),
		lockMs: z.number().default(120000)
	}).volatile(),
	daily: z.object({
		// 8.0.2：恢复旧版 bing-wallpaper 的「内网优先、外网兜底」双源与可配置路径。
		// lanSource 为空 = 不启用内网源（等价旧 patch 的 lanBase: ''）。
		lanSource: z.string().default(""),
		source: z.string().default(""),
		refreshTime: z.string().default("00:10"),
		cacheTtlMs: z.number().default(43200000),
		fetchTimeoutMs: z.number().default(20000),
		imagePath: z.string().default("/today.jpg"),
		notePath: z.string().default("/note.txt")
	}).volatile()
});


/** 8.0.1：旧值归一 —— 历史配置里若出现 0-1 比例（如 0.45/0.6），按百分比 ×100；其余原样。 */
const toPercent = (v, fallback) => {
	const n = Number(v);
	if (!Number.isFinite(n)) return fallback;
	if (n > 0 && n <= 1) return Math.round(n * 1000) / 10;
	return n;
};

/** 8.0.6：数值夹取 / 枚举校验 / 颜色校验（服务端是越界数据的最后一道闸）。 */
const clamp = (v, min, max, fallback) => {
	const n = Number(v);
	if (!Number.isFinite(n)) return fallback;
	return Math.min(max, Math.max(min, n));
};
const TINT_MODES = ["auto", "dark", "light", "custom"];
const FILL_MODES = ["cover", "contain", "tile", "blurfill"];
const TINT_COLOR_DEFAULT = "#000000";
const tintColorOf = (v) => {
	const s = String(v ?? "").trim();
	return /^#[0-9a-f]{3,8}$/i.test(s) ? s : TINT_COLOR_DEFAULT;
};
/** 单一「壁纸磨砂」：旧双模糊按两段高斯串联等价式 frost = round(sqrt(blur² + surfaceBlur²)) 迁移；夹到 0-40。 */
function frostOfLook(look) {
	const l = look || {};
	if (l.frostSet === true && l.frost !== undefined && l.frost !== null && l.frost !== "") {
		return Math.round(clamp(l.frost, 0, 40, 23));
	}
	const b = clamp(l.blur, 0, 40, 14);
	const sf = clamp(l.surfaceBlur, 0, 40, 18);
	return Math.round(clamp(Math.sqrt(b * b + sf * sf), 0, 40, 23));
}

/** 设置服务（显式解析，避免 inject 守卫）。 */
const settingsOf = (ctx) => { try { return ctx.get?.("settings", false) || null; } catch { return null; } };

/** volatile 叶子在运行态是带 get() 的引用，统一取当前值。 */
const val = (x, fallback) => {
	try { return x && typeof x.get === "function" ? x.get() : (x === undefined || x === null ? fallback : x); } catch { return fallback; }
};

/** 供壁纸模块现读的配置快照。 */
export function readConfig(config) {
	const look = val(config?.look, {}) || {};
	const folder = val(config?.folder, {}) || {};
	const daily = val(config?.daily, {}) || {};
	return {
		mode: val(config?.mode, "daily"),
		strategy: val(config?.strategy, "every"),
		intervalMin: Number(val(config?.intervalMin, 30)) || 30,
		image: val(config?.image, ""),
		debugPath: val(config?.debugPath, false) === true,
		source: String(val(config?.source, "all") || "all"),
		// 8.0.2：读侧也做 0-1 比例到百分比的归一（旧行为/旧配置混入比例值时，遮罩不至于被压成 50 或 0.6%）。
		look: {
			opacity: Math.round(clamp(toPercent(look.opacity, 78), 50, 100, 78)),
			blur: clamp(look.blur, 0, 40, 14),
			surfaceBlur: clamp(look.surfaceBlur, 0, 40, 18),
			frost: frostOfLook(look),
			frostSet: look.frostSet === true,
			sidebarOpacity: look.sidebarOpacity === undefined || look.sidebarOpacity === null || look.sidebarOpacity === "" ? 0 : Math.round(clamp(toPercent(look.sidebarOpacity, 0), 0, 100, 0)),
			tint: TINT_MODES.indexOf(String(look.tint ?? "")) >= 0 ? String(look.tint) : "auto",
			tintColor: tintColorOf(look.tintColor),
			brightness: Math.round(clamp(look.brightness, 50, 150, 100)),
			saturation: Math.round(clamp(look.saturation, 0, 200, 125)),
			fill: FILL_MODES.indexOf(String(look.fill ?? "")) >= 0 ? String(look.fill) : "cover",
			vignette: Math.round(clamp(look.vignette, 0, 100, 0))
		},
		folder: { root: String(folder.root ?? ""), path: String(folder.path ?? ""), recursive: folder.recursive !== false, allowedExts: Array.isArray(folder.allowedExts) ? folder.allowedExts : [".jpg", ".jpeg", ".png", ".webp", ".gif"], lockMs: Number(folder.lockMs ?? 120000) },
		daily: { lanSource: String(daily.lanSource ?? ""), source: String(daily.source ?? ""), refreshTime: String(daily.refreshTime ?? "00:10"), cacheTtlMs: Number(daily.cacheTtlMs ?? 43200000), fetchTimeoutMs: Number(daily.fetchTimeoutMs ?? 20000), imagePath: String(daily.imagePath ?? "/today.jpg"), notePath: String(daily.notePath ?? "/note.txt") }
	};
}

/** 本插件声明需要的能力（与 package.json dshCompat.seams 集合相等）。 */
const REQUIRES = ["rpcHandle"];
const SEAM_OF = { rpcHandle: "rpcHandle" };
/** 自有总线端点名：浏览器侧回传「设壁纸主通道」取用结果。 */
const SEAM_STATE_ENDPOINT = "bg-image/seam-state";
/** 端点注册退避（ms）。 */
const REGISTER_DELAYS = [0, 200, 500, 1000, 2000];
/** 运行期降级码（与客户端三处降级分支逐条对应）。 */
const DEGRADE_REASONS = ["unavailable", "bad-response", "transport"];

/** 自身元信息：版本。禁静态 import JSON，读失败回退 unknown。 */
function ownMeta() {
	try {
		const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
		return { version: typeof pkg?.version === "string" && pkg.version ? pkg.version : "unknown" };
	} catch { return { version: "unknown" }; }
}

/** 旧文件路径（迁移源）。 */
const legacyPaths = () => {
	const root = dataDir();
	const home = process.env.DSH_HOME || path.join(homedir(), ".dsh");
	return {
		bg: [path.join(root, "bg-image-settings.json"), path.join(home, "bg-image-settings.json")],
		bing: [LEGACY_CONFIG_FILE, path.join(home, "bing-wallpaper-config.json")],
		lists: [path.join(root, "wallpaper-lists.json"), path.join(home, "wallpaper-lists.json")]
	};
};

const readJson = (p) => {
	for (const f of p) {
		try { if (existsSync(f)) return { file: f, data: JSON.parse(readFileSync(f, "utf8")) }; } catch { /* 下一个候选 */ }
	}
	return null;
};

const backup = (file) => {
	try { if (existsSync(file) && !existsSync(`${file}.bak`)) renameSync(file, `${file}.bak`); } catch { /* 迁移备份失败不阻断 */ }
};

/** 旧配置 → 官方 Config 的迁移（只在用户层为空时执行一次）。 */
export async function migrateLegacy(ctx) {
	try {
		const mergedPath = path.join(dataDir(), "bg-image-settings.json");
		const lists = readJson(legacyPaths().lists);
		if (lists?.data && lists.file !== path.join(dataDir(), "wallpaper-lists.json")) {
			const target = path.join(dataDir(), "wallpaper-lists.json");
			try {
				mkdirSync(path.dirname(target), { recursive: true });
				if (lists.file !== target) writeFileSync(target, JSON.stringify(lists.data, null, 2), "utf8");
				backup(lists.file);
			} catch { /* 列表迁移失败只影响图片列表 */ }
		}
		let current = null;
		try { current = settingsOf(ctx)?.describe?.()?.find((row) => row.ns === "bg-image")?.user; } catch { current = null; }
		if (current && Object.keys(current).length) return false;
		// 合并记录已存在 ⇒ 迁移已完成（防止把合并文件当旧文件二次导入）。
		if (existsSync(mergedPath)) { try { const m = JSON.parse(readFileSync(mergedPath, "utf8")); if ((m?.schemaVersion ?? 0) >= 2) return false; } catch { /* 坏文件 ⇒ 继续按旧文件迁移 */ } }
		const bgRaw = readJson(legacyPaths().bg);
		const bg = bgRaw && (bgRaw.data?.schemaVersion ?? 0) >= 2 ? null : bgRaw;
		const bing = readJson(legacyPaths().bing);
		if (!bg && !bing) return false;
		const b = bg?.data ?? {}, c = bing?.data ?? {};
		const patch = {
			mode: b.mode ?? "daily",
			strategy: b.strategy ?? "every",
			intervalMin: Number(b.intervalMin) > 0 ? Number(b.intervalMin) : 30,
			image: String(b.image ?? ""),
			debugPath: b.debugPath === true,
			// 8.0.1：旧根状态只有 opacity/blur（百分比/px）。新键（surfaceBlur/sidebarOpacity）缺省时
			// **回填 client 同口径默认值**（18px / 0=跟随面板），而不是 8.0.0 的 0 / 0.6（单位错 ⇒ 遮罩关闭）。
			look: {
				opacity: toPercent(b.opacity, 78),
				blur: Number.isFinite(Number(b.blur)) ? Number(b.blur) : 14,
				surfaceBlur: Number.isFinite(Number(b.surfaceBlur)) ? Math.max(0, Math.min(40, Number(b.surfaceBlur))) : 18,
				sidebarOpacity: b.sidebarOpacity === undefined || b.sidebarOpacity === null || b.sidebarOpacity === "" ? 0 : Math.max(0, Math.min(100, toPercent(b.sidebarOpacity, 0)))
			},
			folder: {
				root: String(c.baseDir || b.baseDir || ""),
				path: String(b.folderPath || ""),
				recursive: c.recursive !== false,
				allowedExts: Array.isArray(c.allowedExts) && c.allowedExts.length ? c.allowedExts : [".jpg", ".jpeg", ".png", ".webp", ".gif"],
				lockMs: Number(c.folderLockMs) > 0 ? Number(c.folderLockMs) : (Number(b.lockSec) > 0 ? Number(b.lockSec) * 1000 : 120000)
			},
			// 8.0.2：旧 bing-wallpaper 配置的内网/外网源分别回 lanSource/source；路径也一并迁移。
			source: String(b.source || "all"),
			daily: {
				lanSource: String(c.lanBase || ""),
				source: String(c.wanBase || b.wanBase || ""),
				refreshTime: String(c.dailyRefreshTime || "00:10"),
				cacheTtlMs: Number(c.cacheTtlMs) > 0 ? Number(c.cacheTtlMs) : 43200000,
				fetchTimeoutMs: Number(c.fetchTimeoutMs) > 0 ? Number(c.fetchTimeoutMs) : 20000,
				imagePath: String(c.imagePath || "/today.jpg"),
				notePath: String(c.notePath || "/note.txt")
			}
		};
		// 合并后的设置文件留档（schemaVersion 2），配置本身由宿主保存。
		const merged = mergedPath;
		const record = { schemaVersion: 2, migratedAt: new Date().toISOString(), ...patch };
		try {
			mkdirSync(path.dirname(merged), { recursive: true });
			if (!existsSync(merged)) writeFileSync(merged, JSON.stringify(record, null, 2), "utf8");
		} catch { /* 留档失败不阻断迁移 */ }
		try { await settingsOf(ctx)?.update("bg-image", patch); } catch (err) {
			try { ctx.logger?.warn?.(`${name}: 旧配置迁移到官方 Config 失败（保留旧文件）: ${String(err?.message ?? err)}`); } catch { /* ignore */ }
			return false;
		}
		for (const f of [bg?.file, bing?.file]) if (f) backup(f);
		return true;
	} catch (err) {
		try { ctx.logger?.warn?.(`${name}: 旧配置迁移异常（已忽略）: ${String(err?.message ?? err)}`); } catch { /* ignore */ }
		return false;
	}
}

/**
 * §4.10 兜底: host-compat 不可用/未装配时插件**自己写**状态分片 (§5 单写者: 只写自己的分片; 0600)。
 * 分片形状照 RD-15 裁定 (扁平 8 键: schema/id/version/state/missing/blocked/note/probedAt)。
 * 失败 ⇒ 只告警 (禁止静默: 至少容器日志留痕)。
 */
function writeShard(ctx, shardEntry) {
	try {
		const dir = `${process.env.DSH_COMPAT_DIR || path.join(process.env.DSH_HOME || path.join(homedir(), ".dsh"), "plugin-data", "host-compat")}/compat-status.d`;
		mkdirSync(dir, { recursive: true });
		writeFileSync(`${dir}/${shardEntry.id}.json`, JSON.stringify({ schema: 1, ...shardEntry, probedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
	} catch (err) {
		ctx?.logger?.warn?.(`${name}: 适配状态分片写入失败 (仅内存态): ${String(err?.message ?? err)}`);
	}
}

/**
 * 经 `compatBus` 注册**本插件自有**端点 `bg-image/seam-state` (惰性重试; 退避 0/200/500/1000/2000ms)。
 * 纪律: `ctx.get("compatBus")` **字面量 + 每次惰性解析**、apply 期不缓存服务引用;
 * 注册失败 ⇒ **warnOnce 且绝不 throw**(/bg-image 主通道照常)。
 */
function registerSeamStateEndpoint(ctx, handler) {
	let attempt = 0;
	let stopped = false;
	let warned = false;
	/** 本代是否注册成功（2026-12-07 插件治理批 A）—— dispose 时据此注销，禁留陈旧 handler。 */
	let registered = false;
	const warnOnce = (message) => {
		if (warned) return;
		warned = true;
		try { ctx.logger?.warn?.(`${name}: ${message}`); } catch { /* 日志不可用 ⇒ 静默 */ }
	};
	const tick = () => {
		if (stopped) return;
		attempt++;
		let bus = null;
		try { bus = ctx.get("compatBus"); } catch { bus = null; } // ← 字面量形态 + 每次惰性解析
		if (bus && typeof bus.registerEndpoint === "function") {
			let res = null;
			try { res = bus.registerEndpoint(SEAM_STATE_ENDPOINT, handler); }
			catch (err) { res = { ok: false, reason: `register-threw:${String(err?.message ?? err)}` }; }
			if (res && res.ok === true) {
				registered = true;
				stopped = true;
				try { ctx.logger?.info?.(`${name}: 已注册总线端点 ${SEAM_STATE_ENDPOINT}${res.replaced ? "（覆盖同名）" : ""}（第 ${attempt} 次尝试）`); } catch { /* 忽略 */ }
				return;
			}
			if (res && res.reason === "reserved") {
				stopped = true;
				warnOnce(`总线端点 ${SEAM_STATE_ENDPOINT} 命中保留名 ⇒ 放弃注册（配置错误，重试无意义）`);
				return;
			}
		}
		if (attempt >= REGISTER_DELAYS.length) {
			stopped = true;
			warnOnce(`总线端点 ${SEAM_STATE_ENDPOINT} 注册失败（compatBus 未提供，已重试 ${attempt} 次）⇒ 设壁纸主通道降级无法自报（面板将不反映；/bg-image 主通道照常）`);
			return;
		}
		const delay = REGISTER_DELAYS[attempt] ?? REGISTER_DELAYS[REGISTER_DELAYS.length - 1];
		try {
			const timer = setTimeout(tick, delay);
			if (timer && typeof timer.unref === "function") timer.unref();
		} catch {
			stopped = true;
			warnOnce(`定时器不可用 ⇒ 端点 ${SEAM_STATE_ENDPOINT} 不再重试`);
		}
	};
	/**
	 * 卸载时注销本代已注册的端点（2026-12-07 插件治理批 A）：
	 *   用**当前** `ctx.get("compatBus")` 现取（bus 晚到/换代不缓存旧引用）；幂等、绝不 throw；
	 *   先置 `stopped` ⇒ 未完成的退避定时器不再补注册。
	 * @returns {{ok:boolean, removed:number, reason?:string}}
	 */
	const dispose = () => {
		stopped = true;
		if (!registered) return { ok: true, removed: 0 };
		let bus = null;
		try { bus = ctx.get("compatBus"); } catch { bus = null; }
		if (!bus || typeof bus.unregisterEndpoint !== "function") return { ok: false, removed: 0, reason: "no-bus" };
		let removed = 0;
		try {
			const r = bus.unregisterEndpoint(SEAM_STATE_ENDPOINT);
			if (r && r.ok === true && r.removed !== false) removed = 1;
		} catch { /* 幂等：卸载路径绝不 throw */ }
		registered = false;
		return { ok: true, removed };
	};
	try { tick(); } catch (err) { warnOnce(`端点注册异常（已忽略，不影响宿主）: ${String(err?.message ?? err)}`); }
	return { dispose };
}

/**
 * 插件主体。
 * @param ctx - cordis 上下文 (connection 服务经 inject 注入)。
 */
export async function apply(ctx, config) {
	// settings 服务可能在 apply 之后才就绪：等它可用再做旧配置迁移（只跑一次）。
	try {
		ctx.inject(["settings"], (child) => {
			Promise.resolve().then(() => migrateLegacy(child)).catch(() => { /* 迁移失败不阻断插件 */ });
		});
	} catch { Promise.resolve().then(() => migrateLegacy(ctx)).catch(() => {}); }
	await mountWallpaper(ctx, () => readConfig(config));

	// 设置 RPC（卡片仍经此通道逐项保存；落盘走宿主官方 Config）
	const sectionOf = (c) => {
		const cfg = readConfig(c);
		return {
			mode: cfg.mode, image: cfg.image, strategy: cfg.strategy, intervalMin: cfg.intervalMin,
			debugPath: cfg.debugPath, opacity: cfg.look.opacity, blur: cfg.look.blur,
			surfaceBlur: cfg.look.surfaceBlur, sidebarOpacity: cfg.look.sidebarOpacity,
			// 8.0.6 additive 参数（旧键仍原样返回，供 8.0.5 客户端/回滚时读取）
			frost: cfg.look.frost, frostSet: cfg.look.frostSet, tint: cfg.look.tint, tintColor: cfg.look.tintColor,
			brightness: cfg.look.brightness, saturation: cfg.look.saturation, fill: cfg.look.fill, vignette: cfg.look.vignette,
			folderPath: cfg.folder.path, lockSec: Math.round(cfg.folder.lockMs / 1000),
			// 8.0.2：source 恢复为「随机来源」(all/likes/list:<id>)；lanBase/wanBase 恢复为双源字段，
			// 不再把 daily.source 冒充成随机来源（旧版由 bing-wallpaper 的 section 提供这三项）。
			source: cfg.source, refreshSec: 0,
			lanBase: cfg.daily.lanSource, wanBase: cfg.daily.source, imagePath: cfg.daily.imagePath, notePath: cfg.daily.notePath,
			baseDir: cfg.folder.root, recursive: cfg.folder.recursive,
			allowedExts: cfg.folder.allowedExts, dailyRefreshTime: cfg.daily.refreshTime,
			cacheTtlMs: cfg.daily.cacheTtlMs, fetchTimeoutMs: cfg.daily.fetchTimeoutMs, folderLockMs: cfg.folder.lockMs
		};
	};
	const patchOf = (section) => {
		if (!section || typeof section !== "object") return null;
		const patch = {};
		if (section.mode !== undefined) patch.mode = String(section.mode);
		if (section.image !== undefined) patch.image = String(section.image);
		if (section.strategy !== undefined) patch.strategy = String(section.strategy);
		if (section.intervalMin !== undefined) patch.intervalMin = Number(section.intervalMin) || 30;
		if (section.debugPath !== undefined) patch.debugPath = section.debugPath === true;
		const look = {};
		for (const [from, to] of [["opacity", "opacity"], ["blur", "blur"], ["surfaceBlur", "surfaceBlur"], ["sidebarOpacity", "sidebarOpacity"]]) {
			if (section[from] !== undefined) look[to] = Number(section[from]);
		}
		// 8.0.6：新参数写入前逐项夹取；frost 一旦写入即打 frostSet（此后不再被旧 blur/surfaceBlur 覆盖）
		if (section.frost !== undefined) { look.frost = Math.round(clamp(section.frost, 0, 40, 23)); look.frostSet = true; }
		if (look.sidebarOpacity !== undefined) look.sidebarOpacity = Math.round(clamp(look.sidebarOpacity, 0, 100, 0));
		if (look.opacity !== undefined) look.opacity = Math.round(clamp(look.opacity, 50, 100, 78));
		if (look.blur !== undefined) look.blur = clamp(look.blur, 0, 40, 14);
		if (look.surfaceBlur !== undefined) look.surfaceBlur = clamp(look.surfaceBlur, 0, 40, 18);
		if (section.brightness !== undefined) look.brightness = Math.round(clamp(section.brightness, 50, 150, 100));
		if (section.saturation !== undefined) look.saturation = Math.round(clamp(section.saturation, 0, 200, 125));
		if (section.vignette !== undefined) look.vignette = Math.round(clamp(section.vignette, 0, 100, 0));
		if (section.tint !== undefined && TINT_MODES.indexOf(String(section.tint)) >= 0) look.tint = String(section.tint);
		if (section.tintColor !== undefined) look.tintColor = tintColorOf(section.tintColor);
		if (section.fill !== undefined && FILL_MODES.indexOf(String(section.fill)) >= 0) look.fill = String(section.fill);
		if (Object.keys(look).length) patch.look = { ...readConfig(config).look, ...look };
		const folder = {};
		if (section.folderPath !== undefined) folder.path = String(section.folderPath);
		if (section.lockSec !== undefined) folder.lockMs = Math.max(0, Number(section.lockSec) || 0) * 1000;
		if (Object.keys(folder).length) patch.folder = { ...readConfig(config).folder, ...folder };
		// 8.0.2：随机来源写回 Config.source（不再误写 daily.source）。
		if (section.source !== undefined) patch.source = String(section.source || "all");
		const daily = {};
		// 旧「壁纸源」段：内网源与每日源分别回各自字段（恢复内网优先/外网兜底）。
		if (section.lanBase !== undefined) daily.lanSource = String(section.lanBase || "");
		if (section.wanBase !== undefined) daily.source = String(section.wanBase || "");
		if (section.imagePath !== undefined) daily.imagePath = String(section.imagePath || "/today.jpg");
		if (section.notePath !== undefined) daily.notePath = String(section.notePath || "/note.txt");
		if (section.dailyRefreshTime !== undefined) daily.refreshTime = String(section.dailyRefreshTime);
		if (section.cacheTtlMs !== undefined) daily.cacheTtlMs = Number(section.cacheTtlMs) || 43200000;
		if (section.fetchTimeoutMs !== undefined) daily.fetchTimeoutMs = Number(section.fetchTimeoutMs) || 20000;
		if (Object.keys(daily).length) patch.daily = { ...readConfig(config).daily, ...daily };
		const legacyFolder = {};
		if (section.baseDir !== undefined) legacyFolder.root = String(section.baseDir);
		if (section.recursive !== undefined) legacyFolder.recursive = section.recursive === true || section.recursive === "true" || section.recursive === 1 || section.recursive === "1";
		if (Array.isArray(section.allowedExts)) legacyFolder.allowedExts = section.allowedExts.map((x) => String(x).toLowerCase()).filter(Boolean);
		if (section.folderLockMs !== undefined) legacyFolder.lockMs = Number(section.folderLockMs) || 120000;
		if (Object.keys(legacyFolder).length) patch.folder = { ...readConfig(config).folder, ...legacyFolder };
		return patch;
	};
	const cfgHandler = async (endpoint, payload) => {
		try {
			const both = () => {
				const c = readConfig(config);
				const current = {
					lanBase: c.daily.lanSource, wanBase: c.daily.source, imagePath: c.daily.imagePath, notePath: c.daily.notePath,
					cacheTtlMs: c.daily.cacheTtlMs, fetchTimeoutMs: c.daily.fetchTimeoutMs, dailyRefreshTime: c.daily.refreshTime,
					baseDir: c.folder.root, allowedExts: c.folder.allowedExts, folderLockMs: c.folder.lockMs, recursive: c.folder.recursive
				};
				return { section: sectionOf(config), current, overrides: {} };
			};
			if (endpoint === "get") return { ok: true, value: both() };
			if (endpoint === "reset") {
				// 8.0.2：恢复默认要真正清空 user 层（8.0.0/8.0.1 是空操作，滑块“恢复默认”不生效）。
				const settings = settingsOf(ctx);
				if (!settings || typeof settings.replace !== "function") return { ok: false, error: { code: "unavailable", message: "settings 服务不可用" } };
				const rev = settings.describe?.().find?.((row) => row.ns === "bg-image")?.revision;
				await settings.replace("bg-image", {}, rev);
				return { ok: true, value: both() };
			}
			if (endpoint === "set") {
				const patch = patchOf(payload?.section ?? payload?.patch);
				if (!patch) return { ok: false, error: { code: "bad-request", message: "缺少 section" } };
				const settings = settingsOf(ctx);
				if (!settings || typeof settings.update !== "function") return { ok: false, error: { code: "unavailable", message: "settings 服务不可用" } };
				await settings.update("bg-image", patch);
				return { ok: true, value: both() };
			}
			if (endpoint === "ui.get") return { ok: true, value: { ui: readUiPrefs() } };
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
				const w = writeUiPrefsSync(patch);
				return w.ok ? { ok: true, value: { ui: w.ui } } : w;
			}
			return { ok: false, error: { code: "bad-request", message: "未知端点 " + String(endpoint) } };
		} catch (err) {
			ctx.logger?.warn?.("dsh-bg-image: 设置 RPC " + String(endpoint) + " 失败: " + String(err?.message ?? err));
			return { ok: false, error: { code: "internal", message: String(err?.message ?? err) } };
		}
	};
	try {
		const seams = await import("@ericality/dsh-host-compat/seams");
		if (typeof seams?.channelFace === "function") {
			seams.channelFace(ctx, "bg-image", ["get", "set", "reset", "ui.get", "ui.set"], cfgHandler);
			seams.channelFace(ctx, "bing-wallpaper", ["get", "set", "reset"], cfgHandler);
		}
	} catch { /* 缺 host-compat ⇒ 设置卡显示读取失败，壁纸本体照常 */ }
	// =====================================================================================
	//  适配闸门申报 (契约 §3.1 `dshCompat` / §4.9 `probe` / §4.10 `report`; 路线 A)
	//  ① host-compat 只做**动态 import + try/catch** (§2.3/§10.1: 禁静态 import ⇒ 缺包不得崩树);
	//  ② `probe` 的 keys = `REQUIRES`，与 package.json `dshCompat.seams` **集合相等** (RD-1);
	//  ③ host-compat 不可用 ⇒ **自写分片兜底**(禁静默); ④ 运行期失败码进 `note`，**不塞 `missing[]`**(只收 §3 键)。
	// =====================================================================================
	const PLUGIN_ID = name;
	const { version: PLUGIN_VERSION } = ownMeta();
	let seams = null;
	let compat = null;
	try { seams = await import("@ericality/dsh-host-compat/seams"); }
	catch (err) { ctx.logger?.warn?.(`${PLUGIN_ID}: host-compat/seams 不可用 → 自写分片兜底 (${String(err?.message ?? err)})`); }
	try { compat = await import("@ericality/dsh-host-compat"); } catch { compat = null; }

	const seamFn = (key) => (typeof seams?.[SEAM_OF[key]] === "function" ? seams[SEAM_OF[key]] : null);
	// 能力探测: 优先 host-compat `probe()` (§4.9, 第 4 参传 ctx —— `rpcHandle` 是服务类 key, 不传 ctx 会误判缺失);
	// 不可用 ⇒ 本地按"§4 seam 是否在位"兜底(host-compat 缺席 ⇒ seam 缺席 ⇒ 如实 DEGRADED, 不当 OK)。
	const localMissing = () => REQUIRES.filter((k) => typeof seamFn(k) !== "function");
	const prober = typeof seams?.probe === "function" ? seams : (typeof compat?.probe === "function" ? compat : null);
	const reporter = typeof compat?.report === "function" ? compat : (typeof seams?.report === "function" ? seams : null);
	let capMissing = localMissing();
	let capBlocked = [];
	let capState = capMissing.length ? "DEGRADED" : "OK";
	let capNotes = "";
	if (prober) {
		try {
			const r = prober.probe(REQUIRES, PLUGIN_ID, PLUGIN_VERSION, ctx);
			if (Array.isArray(r?.missing)) capMissing = r.missing.filter((k) => REQUIRES.includes(k));
			if (Array.isArray(r?.blocked)) capBlocked = r.blocked.filter((k) => REQUIRES.includes(k));
			if (typeof r?.state === "string") capState = r.state;
			if (typeof r?.notes === "string") capNotes = r.notes;
		} catch (err) {
			capMissing = localMissing();
			capBlocked = [];
			capState = capMissing.length ? "DEGRADED" : "OK";
			capNotes = `probe() 失败 → 退回本地探测 (${String(err?.message ?? err)})`;
		}
	} else {
		capNotes = "host-compat 不可用 ⇒ 本地探测（闸门未取证）";
	}

	/** 闸门层 note (能力面) —— `missing[]` 只收 §3 键，原因文案一律人可读文本。 */
	const gateNote = capState === "OK" ? ""
		: (capMissing.length ? `缺少能力 ${capMissing.join(", ")} ⇒ 设壁纸主通道适配未就绪` : "设壁纸主通道适配闸门未取证");

	// 运行期自报态: 浏览器侧「设壁纸主通道」取用失败码（"" = 正常）
	let seamReason = "";
	/** §4.10 上报: host-compat 可用 ⇒ `report()`; 不可用 ⇒ `writeShard()`（禁静默）。永不 throw。 */
	const publish = () => {
		const state = seamReason ? "DEGRADED" : capState;
		const runtimeNote = seamReason ? `设壁纸主通道降级(${seamReason})` : "";
		const entry = {
			id: PLUGIN_ID,
			version: PLUGIN_VERSION,
			state,
			missing: capMissing,        // §5.1: 只收 §3 键（运行期失败码不进这里）
			blocked: capBlocked,        // 当前不填非空（阻断清单待用户列表审）
			note: [runtimeNote, gateNote, capNotes && state !== "OK" ? capNotes : ""].filter(Boolean).join(" ｜ ")
		};
		try {
			if (reporter) reporter.report(entry);
			else writeShard(ctx, entry);
		} catch (err) {
			try { writeShard(ctx, entry); } catch { /* 分片也失败 ⇒ 上面已告警 */ }
			ctx.logger?.warn?.(`${PLUGIN_ID}: 适配状态上报失败 (仅内存态): ${String(err?.message ?? err)}`);
		}
	};
	publish();

	/** `bg-image/seam-state` handler: `{state:"OK"}` 清空降级; `{state:"DEGRADED", reason, section}` 如实降级。
	 *  归一后经 §4.10 写自有分片（形状 = 契约 §5.1 八键）。永不 throw（异常由 `/host-compat` 包成 io-error）。 */
	const onSeamState = (payload) => {
		const p = payload && typeof payload === "object" && !Array.isArray(payload) ? payload : null;
		// 错误面如实上报（不用"豁免/静默"消化：协议误用必须留痕，否则等于把缺面藏起来）
		if (!p) {
			ctx.logger?.warn?.(`${PLUGIN_ID}: bg-image/seam-state 载荷非对象 ⇒ 已忽略 (bad-request)`);
			return { ok: false, reason: "bad-request" };
		}
		if (p.state !== "OK" && p.state !== "DEGRADED") {
			ctx.logger?.warn?.(`${PLUGIN_ID}: bg-image/seam-state 未知 state=${String(p.state)} ⇒ 已忽略 (bad-request:state)`);
			return { ok: false, reason: "bad-request:state" };
		}
		if (p.state === "OK") {
			seamReason = "";
		} else if (DEGRADE_REASONS.includes(p.reason)) {
			seamReason = p.reason;
		} else {
			seamReason = "unknown";
			ctx.logger?.warn?.(`${PLUGIN_ID}: bg-image/seam-state 未知降级码 ${String(p.reason)} ⇒ 按 unknown 如实上报`);
		}
		publish();
		return { ok: true, state: seamReason ? "DEGRADED" : "OK", reason: seamReason || null };
	};

	// 自有端点注册 (惰性退避; 失败只 warnOnce —— /bg-image 主通道与已有可见面零影响)
	let endpointReg = null;
	try {
		endpointReg = registerSeamStateEndpoint(ctx, onSeamState);
	} catch (err) {
		ctx.logger?.warn?.(`${PLUGIN_ID}: 端点注册异常 (已忽略): ${String(err?.message ?? err)}`);
	}
	// ★ 2026-12-07 插件治理批 A：**消费方 dispose 必须注销**（端点表挂 globalThis 单例，不注销则卸载后留陈旧 handler）。
	if (typeof ctx.effect === "function") {
		try {
			ctx.effect(() => () => {
				try {
					endpointReg?.dispose?.();
				} catch { /* 卸载路径绝不 throw */ }
			}, `${PLUGIN_ID}: compatBus 端点注销`);
		} catch (err) {
			ctx.logger?.warn?.(`${PLUGIN_ID}: 端点注销钩子注册失败 ⇒ 卸载后可能留陈旧端点: ${String(err?.message ?? err)}`);
		}
	} else {
		ctx.logger?.warn?.(`${PLUGIN_ID}: ctx.effect 不可用 ⇒ 无法登记端点注销钩子（卸载后可能留陈旧端点）`);
	}
}
