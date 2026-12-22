/**
 * 条幅类型注册表（2026-12-22，方案 B · 遗留 307）—— `#A307`。
 *
 * 定位：**内部模块**，由 `lib/index.js` 再导出；banner-kit 的 `emit`、notice-banner 的
 * 客户端渲染与 notice/list 读面共用本表。
 *
 * 要解决的问题：旧实现里 family 是封闭枚举（`CARD_FAMILIES`），图标/徽章/深浅色板
 * 硬编码在 notice-banner 客户端；任何插件要上「账本同款」共享横幅都得改公开包。
 * 本表把「类型」变成可注册数据：内置族也是注册项；新插件 `registerBannerType(def)`
 * 即可声明 family / 图标 / 浅深色板 / 徽章 / priority / foldable / surface / lifecycle /
 * renderer 名，`emit` 按注册表校验 family（未注册即拒收，不静默）。
 *
 * 形态纪律：
 *   · 纯函数 + 常量；零 IO、零宿主访问、零模块级业务状态（唯一可变状态 = 运行时注册表）；
 *   · 所有导出值为 JSON 可序列化（notice/list 的 `want.types` 直接回传客户端渲染）；
 *   · 顶层永不 throw；非法注册返回 `{ok:false, reason}`，不抛；
 *   · 注册表只增不改：已有 family（内置或他方）拒绝以不同定义覆盖（`type-exists`），
 *     同定义重复注册幂等成功（多插件重复声明同一类型不炸）。
 *
 * 字段口径：
 *   family   家族键（必填；^[a-z][a-z0-9-]{1,31}$；emit 的 family 校验与客户端色板/落位族取它）
 *   label    徽章文案（如「优雅重启」「优雅安装」）
 *   icon     家族图标（emoji 或短文本）
 *   renderer 客户端渲染器名：restart / install / queue / ledger / cost / costs / balance /
 *            compat / status / notify（通用卡）/ generic（将来声明式通用卡）；缺省 generic
 *   priority 默认优先级 0..3（0 告警 / 1 状态 / 2 通知与适配 / 3 其余）
 *   foldable 默认是否可进折叠族（条目仍自声明 foldable；本值仅作缺省/说明）
 *   surface  "flow"（会话流内，默认）| "pinned"（置顶表面：脱离会话流，标题栏下方）
 *   lifecycle { mode:"normal" | "active", terminalPhases?: string[] }
 *            active = 只显示活跃相位；条目相位（panelPhase || phase）命中 terminalPhases
 *            即终态（pinned 层立即隐藏、不再常态化显示）；normal = 旧行为
 *   palette  { accent, accentSoft, bg, border, badgeText, body, meta, lightBg }
 *            bg 为深色/内联渐变；lightBg 为浅色主题覆盖（`body:not([data-ds-dark-theme])`）
 *   variants 可选：按 kind 覆盖 label/icon/renderer/palette/priority/foldable/surface/lifecycle
 *            （例：restart 家族的 kind="install" 变体 → 仅覆盖 label「优雅安装」与 renderer install；
 *            用户 2026-12-22 裁定「强调色应该和图标保持一致 不建议出变体」⇒ 不覆盖 palette/icon，
 *            与 restart 同色同图标）
 *   severityPalettes 可选：按 severity（degraded/blocked）覆盖 palette（compat 两档）
 *   severityIcons    可选：按 severity 覆盖 icon
 *
 * 兼容：旧卡无 family/类型信息 ⇒ 消费方回落 kind 与旧硬编码表（不由本表猜）；
 *       旧客户端不请求 `want.types` ⇒ 本表不参与其渲染；条目键集零变更（不新增字段）。
 */

export const BANNER_SURFACE = Object.freeze({ FLOW: "flow", PINNED: "pinned" });
export const BANNER_LIFECYCLE = Object.freeze({ NORMAL: "normal", ACTIVE: "active" });
export const BANNER_SURFACES = Object.freeze(Object.values(BANNER_SURFACE));
export const BANNER_LIFECYCLE_MODES = Object.freeze(Object.values(BANNER_LIFECYCLE));

const PALETTE_KEYS = Object.freeze(["accent", "accentSoft", "bg", "border", "badgeText", "body", "meta", "lightBg"]);
const FAMILY_RE = /^[a-z][a-z0-9-]{1,31}$/;
const KIND_RE = /^[a-z][a-z0-9-]{0,31}$/;

/** 浅色主题底（`body:not([data-ds-dark-theme])`）逐字沿用旧硬编码规则；深色/内联 bg 沿用旧色板。 */
const LIGHT = Object.freeze({
	amber: "linear-gradient(180deg,rgba(245,158,11,.18) 0%,rgba(255,255,255,.05) 100%)",
	green: "linear-gradient(180deg,rgba(34,197,94,.16) 0%,rgba(255,255,255,.05) 100%)",
	blue: "linear-gradient(180deg,rgba(65,118,230,.16) 0%,rgba(255,255,255,.05) 100%)",
	violet: "linear-gradient(180deg,rgba(167,139,250,.18) 0%,rgba(255,255,255,.05) 100%)",
	red: "linear-gradient(180deg,rgba(239,68,68,.16) 0%,rgba(255,255,255,.05) 100%)",
	teal: "linear-gradient(180deg,rgba(20,184,166,.18) 0%,rgba(255,255,255,.05) 100%)",
	sky: "linear-gradient(180deg,rgba(14,165,233,.18) 0%,rgba(255,255,255,.05) 100%)",
	indigo: "linear-gradient(180deg,rgba(129,140,248,.18) 0%,rgba(255,255,255,.05) 100%)"
});

const META = "var(--dsw-alias-label-secondary, #9aa3b2)";

/** 内置族色板（值与 notice-banner 0.12.6 的 PALETTE 逐字同值；改值＝改观感，须走 UI 流程）。 */
const PALETTE = Object.freeze({
	cost: Object.freeze({
		accent: "#ff8964", accentSoft: "#ff622c",
		bg: "linear-gradient(180deg, rgba(255,137,100,0.15), rgba(255,137,100,0.05))",
		border: "rgba(255,137,100,0.25)", badgeText: "#241a02",
		body: "var(--dsw-alias-label-primary, #e8d9b8)", meta: META, lightBg: LIGHT.amber
	}),
	notify: Object.freeze({
		accent: "#0cc27a", accentSoft: "#02aa6b",
		bg: "linear-gradient(180deg, rgba(12,194,122,0.15), rgba(12,194,122,0.05))",
		border: "rgba(12,194,122,0.25)", badgeText: "#0c1f14",
		body: "var(--dsw-alias-label-primary, #d9f0e2)", meta: META, lightBg: LIGHT.green
	}),
	queue: Object.freeze({
		accent: "#03b8e3", accentSoft: "#00a2c7",
		bg: "linear-gradient(180deg, rgba(3,184,227,0.15), rgba(3,184,227,0.05))",
		border: "rgba(3,184,227,0.25)", badgeText: "#0d1a33",
		body: "var(--dsw-alias-label-primary, #dbe6f7)", meta: META, lightBg: LIGHT.blue
	}),
	balance: Object.freeze({
		accent: "#f89002", accentSoft: "#db7e02",
		bg: "linear-gradient(180deg, rgba(248,144,2,0.15), rgba(248,144,2,0.05))",
		border: "rgba(248,144,2,0.25)", badgeText: "#1b1033",
		body: "var(--dsw-alias-label-primary, #e9e0fb)", meta: META, lightBg: LIGHT.violet
	}),
	error: Object.freeze({
		accent: "#ef4444", accentSoft: "#f87171",
		bg: "linear-gradient(180deg, rgba(239,68,68,0.15), rgba(239,68,68,0.05))",
		border: "rgba(239,68,68,0.25)", badgeText: "#2a0a0a",
		body: "var(--dsw-alias-label-primary, #f3d3d3)", meta: META, lightBg: LIGHT.red
	}),
	ledger: Object.freeze({
		accent: "#a99eff", accentSoft: "#9683fe",
		bg: "linear-gradient(180deg, rgba(169,158,255,0.15), rgba(169,158,255,0.05))",
		border: "rgba(169,158,255,0.25)", badgeText: "#052e2b",
		body: "var(--dsw-alias-label-primary, #d6efe9)", meta: META, lightBg: LIGHT.teal
	}),
	costs: Object.freeze({
		accent: "#d2a306", accentSoft: "#b88f06",
		bg: "linear-gradient(180deg, rgba(210,163,6,0.15), rgba(210,163,6,0.05))",
		border: "rgba(210,163,6,0.25)", badgeText: "#082f49",
		body: "var(--dsw-alias-label-primary, #d9ecf7)", meta: META, lightBg: LIGHT.sky
	}),
	status: Object.freeze({
		accent: "#9aa3b2", accentSoft: "#aab3c0",
		bg: "transparent", border: "transparent", badgeText: "#ffffff",
		body: "var(--dsw-alias-label-tertiary, #9aa3b2)", meta: "var(--dsw-alias-label-tertiary, #9aa3b2)", lightBg: "transparent"
	}),
	restart: Object.freeze({
		accent: "#db88ff", accentSoft: "#d264ff",
		bg: "linear-gradient(180deg, rgba(219,136,255,0.15), rgba(219,136,255,0.05))",
		border: "rgba(219,136,255,0.25)", badgeText: "#14102e",
		body: "var(--dsw-alias-label-primary, #e4e2f7)", meta: META, lightBg: LIGHT.indigo
	}),
	compatDegraded: Object.freeze({
		accent: "#f59e0b", accentSoft: "#f7ad31",
		bg: "linear-gradient(180deg, rgba(245,158,11,0.15), rgba(245,158,11,0.05))",
		border: "rgba(245,158,11,0.25)", badgeText: "#241a02",
		body: "var(--dsw-alias-label-primary, #e8d9b8)", meta: META, lightBg: LIGHT.amber
	}),
	compatBlocked: Object.freeze({
		accent: "#ef4444", accentSoft: "#f87171",
		bg: "linear-gradient(180deg, rgba(239,68,68,0.15), rgba(239,68,68,0.05))",
		border: "rgba(239,68,68,0.25)", badgeText: "#2a0a0a",
		body: "var(--dsw-alias-label-primary, #f3d3d3)", meta: META, lightBg: LIGHT.red
	})
});

/**
 * 终态相位（pinned active 生命周期）：重启/安装两套相位的终态并集（无冲突：draining 两边都是进行中）。
 * 用户 2026-12-22 裁定：error（宿主退出失败）保留显示，作为终态例外直到手动重启/刷新
 * ⇒ 本表**不含 error**；resumed/cancelled/timedout/invalid 与安装 done/failed 仍立即隐藏。
 * （若日后要求 error 也立即隐藏，只改本表一处并同步 notice-banner 客户端判据。）
 */
const RESTART_TERMINAL_PHASES = Object.freeze(["resumed", "cancelled", "timedout", "invalid", "done", "failed"]);

/** 内置族（作为注册项；顺序即文档/列表序）。 */
const BUILTIN_DEFS = Object.freeze([
	{ family: "cost", label: "费用提醒", icon: "💰", renderer: "cost", priority: 3, foldable: false, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.cost },
	{ family: "notify", label: "任务完成", icon: "✅", renderer: "notify", priority: 3, foldable: true, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.notify },
	{ family: "queue", label: "任务队列", icon: "📋", renderer: "queue", priority: 3, foldable: true, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.queue },
	{ family: "balance", label: "余额", icon: "💳", renderer: "balance", priority: 3, foldable: false, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.balance },
	{ family: "error", label: "错误", icon: "⚠️", renderer: "notify", priority: 0, foldable: true, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.error },
	{ family: "ledger", label: "会话账本", icon: "🧾", renderer: "ledger", priority: 3, foldable: true, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.ledger },
	{ family: "costs", label: "多会话费用", icon: "📊", renderer: "costs", priority: 3, foldable: false, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.costs },
	{ family: "status", label: "状态", icon: "•", renderer: "status", priority: 1, foldable: false, surface: "flow", lifecycle: { mode: "normal" }, palette: PALETTE.status },
	{
		family: "compat", label: "适配状态", icon: "🧩", renderer: "compat", priority: 2, foldable: true, surface: "flow",
		lifecycle: { mode: "normal" }, palette: PALETTE.compatDegraded,
		severityPalettes: { degraded: PALETTE.compatDegraded, blocked: PALETTE.compatBlocked },
		severityIcons: { degraded: "🧩", blocked: "⛔" }
	},
	{
		// 2026-12-22 方案 B：restart 家族声明 pinned + active（终态立即隐藏）；kind=install 为其变体
		// （family 仍 restart：旧客户端认这个 family，不会因未知族色板取不到而崩；新客户端按变体取
		//  「优雅安装」/ renderer=install，**不覆盖色板与图标**——用户裁定强调色与图标保持一致，
		//  与 restart 同色同图标）。终态相位 = 重启终态（不含 error）∪ 安装终态。
		family: "restart", label: "优雅重启", icon: "🔄", renderer: "restart", priority: 3, foldable: true,
		surface: "pinned", lifecycle: { mode: "active", terminalPhases: RESTART_TERMINAL_PHASES },
		palette: PALETTE.restart,
		variants: {
			install: { label: "优雅安装", renderer: "install" }
		}
	}
]);

/* ------------------------------------------------------------------ 归一 / 校验 */

const isStr = (v) => typeof v === "string";
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isPlain = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

function clone(v) {
	try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); }
}

function normPalette(raw, where) {
	if (!isPlain(raw)) return { ok: false, reason: `bad-type:palette${where}` };
	const out = {};
	for (const k of PALETTE_KEYS) {
		const v = raw[k];
		if (!isStr(v) || v === "") return { ok: false, reason: `bad-type:palette.${k}${where}` };
		out[k] = v;
	}
	return { ok: true, value: out };
}

function normLifecycle(raw, where) {
	if (raw === undefined || raw === null) return { ok: true, value: { mode: "normal" } };
	if (!isPlain(raw)) return { ok: false, reason: `bad-type:lifecycle${where}` };
	const mode = raw.mode === undefined ? "normal" : raw.mode;
	if (!BANNER_LIFECYCLE_MODES.includes(mode)) return { ok: false, reason: `bad-enum:lifecycle.mode${where}` };
	if (mode === "normal") return { ok: true, value: { mode: "normal" } };
	if (!Array.isArray(raw.terminalPhases) || !raw.terminalPhases.every((x) => isStr(x) && x)) {
		return { ok: false, reason: `bad-type:lifecycle.terminalPhases${where}` };
	}
	return { ok: true, value: { mode: "active", terminalPhases: [...new Set(raw.terminalPhases)] } };
}

function normPriority(raw, where) {
	if (raw === undefined) return { ok: true, value: 3 };
	if (!Number.isInteger(raw) || raw < 0 || raw > 3) return { ok: false, reason: `bad-type:priority${where}` };
	return { ok: true, value: raw };
}

function normFoldable(raw, where) {
	if (raw === undefined) return { ok: true, value: true };
	if (typeof raw !== "boolean") return { ok: false, reason: `bad-type:foldable${where}` };
	return { ok: true, value: raw };
}

function normSurface(raw, where) {
	if (raw === undefined) return { ok: true, value: "flow" };
	if (!BANNER_SURFACES.includes(raw)) return { ok: false, reason: `bad-enum:surface${where}` };
	return { ok: true, value: raw };
}

function normVariant(raw, kind) {
	const where = `.variants.${kind}`;
	if (!isPlain(raw)) return { ok: false, reason: `bad-type:variants${where}` };
	const out = {};
	if (raw.label !== undefined) {
		if (!isStr(raw.label) || !raw.label) return { ok: false, reason: `bad-type:label${where}` };
		out.label = raw.label;
	}
	if (raw.icon !== undefined) {
		if (!isStr(raw.icon) || !raw.icon) return { ok: false, reason: `bad-type:icon${where}` };
		out.icon = raw.icon;
	}
	if (raw.renderer !== undefined) {
		if (!isStr(raw.renderer) || !raw.renderer) return { ok: false, reason: `bad-type:renderer${where}` };
		out.renderer = raw.renderer;
	}
	if (raw.palette !== undefined) {
		const p = normPalette(raw.palette, where);
		if (!p.ok) return p;
		out.palette = p.value;
	}
	if (raw.priority !== undefined) {
		const p = normPriority(raw.priority, where);
		if (!p.ok) return p;
		out.priority = p.value;
	}
	if (raw.foldable !== undefined) {
		const f = normFoldable(raw.foldable, where);
		if (!f.ok) return f;
		out.foldable = f.value;
	}
	if (raw.surface !== undefined) {
		const s = normSurface(raw.surface, where);
		if (!s.ok) return s;
		out.surface = s.value;
	}
	if (raw.lifecycle !== undefined) {
		const l = normLifecycle(raw.lifecycle, where);
		if (!l.ok) return l;
		out.lifecycle = l.value;
	}
	return { ok: true, value: out };
}

/** 校验并归一化一个类型定义（纯函数；不改入参）。 */
export function normalizeBannerType(def) {
	if (!isPlain(def)) return { ok: false, reason: "bad-type:def" };
	const family = def.family;
	if (!isStr(family) || !FAMILY_RE.test(family)) return { ok: false, reason: `bad-type:family:${String(family)}` };
	if (!isStr(def.label) || !def.label) return { ok: false, reason: "bad-type:label" };
	if (!isStr(def.icon) || !def.icon) return { ok: false, reason: "bad-type:icon" };
	const renderer = def.renderer === undefined ? "generic" : def.renderer;
	if (!isStr(renderer) || !renderer) return { ok: false, reason: "bad-type:renderer" };
	const prio = normPriority(def.priority, "");
	if (!prio.ok) return prio;
	const fold = normFoldable(def.foldable, "");
	if (!fold.ok) return fold;
	const surf = normSurface(def.surface, "");
	if (!surf.ok) return surf;
	const life = normLifecycle(def.lifecycle, "");
	if (!life.ok) return life;
	const pal = normPalette(def.palette, "");
	if (!pal.ok) return pal;
	const out = {
		family, label: def.label, icon: def.icon, renderer,
		priority: prio.value, foldable: fold.value, surface: surf.value,
		lifecycle: life.value, palette: pal.value
	};
	if (def.variants !== undefined) {
		if (!isPlain(def.variants)) return { ok: false, reason: "bad-type:variants" };
		const vs = {};
		for (const k of Object.keys(def.variants).sort()) {
			if (!KIND_RE.test(k)) return { ok: false, reason: `bad-type:variants.${k}` };
			const v = normVariant(def.variants[k], k);
			if (!v.ok) return v;
			vs[k] = v.value;
		}
		if (Object.keys(vs).length) out.variants = vs;
	}
	if (def.severityPalettes !== undefined) {
		if (!isPlain(def.severityPalettes)) return { ok: false, reason: "bad-type:severityPalettes" };
		const sp = {};
		for (const k of Object.keys(def.severityPalettes).sort()) {
			const p = normPalette(def.severityPalettes[k], `.severity.${k}`);
			if (!p.ok) return p;
			sp[k] = p.value;
		}
		if (Object.keys(sp).length) out.severityPalettes = sp;
	}
	if (def.severityIcons !== undefined) {
		if (!isPlain(def.severityIcons)) return { ok: false, reason: "bad-type:severityIcons" };
		const si = {};
		for (const k of Object.keys(def.severityIcons).sort()) {
			if (!isStr(def.severityIcons[k]) || !def.severityIcons[k]) return { ok: false, reason: `bad-type:severityIcons.${k}` };
			si[k] = def.severityIcons[k];
		}
		if (Object.keys(si).length) out.severityIcons = si;
	}
	return { ok: true, value: out };
}

/** 规范化 JSON 串（键序稳定），用于幂等比较。 */
function canon(v) {
	if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
	if (isPlain(v)) return `{${Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",")}}`;
	return JSON.stringify(v);
}

/* ------------------------------------------------------------------ 注册表 */

const REGISTRY = new Map(); // family -> normalized def
for (const d of BUILTIN_DEFS) {
	const n = normalizeBannerType(d);
	if (n.ok) REGISTRY.set(n.value.family, n.value);
}

/** 内置族名（顺序＝注册序）。 */
export const BANNER_FAMILIES = Object.freeze([...REGISTRY.keys()]);

/** 全部类型定义（内置 + 运行时注册；深拷贝，调用方改不坏注册表）。 */
export function listBannerTypes() {
	return [...REGISTRY.values()].map((d) => clone(d));
}

/** 按 family 取类型定义（深拷贝）；未注册 ⇒ null。 */
export function getBannerType(family) {
	const d = REGISTRY.get(String(family ?? ""));
	return d ? clone(d) : null;
}

/** family 是否已注册（内置或运行时注册）。 */
export function isBannerFamily(family) {
	return REGISTRY.has(String(family ?? ""));
}

/**
 * 注册一个新类型（幂等；同名不同定义 ⇒ `type-exists`，不覆盖内置/他方）。
 * @returns `{ok:true, family}` | `{ok:false, reason}`
 */
export function registerBannerType(def) {
	const n = normalizeBannerType(def);
	if (!n.ok) return { ok: false, reason: n.reason };
	const family = n.value.family;
	const cur = REGISTRY.get(family);
	if (cur) {
		if (canon(cur) === canon(n.value)) return { ok: true, family };
		return { ok: false, reason: `type-exists:${family}` };
	}
	REGISTRY.set(family, n.value);
	return { ok: true, family };
}
