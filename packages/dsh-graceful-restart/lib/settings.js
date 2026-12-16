/**
 * 纯设置层（无宿主/无文件 IO）：设置归一化与 set 前校验的单一来源。
 * 抽出的目的：离线单测（probes/restart-gate-settings-test.mjs）可直接 import，不触碰宿主包。
 * 2026-12-08 计划段2：新增 continuationText（断点续跑文案，用户冻结口径 + 设置可编辑）与续跑来源类型常量。
 */

/** 左栏常驻入口等界面状态：ui.sidebarEntry（默认隐藏，计划书 d.3）。 */
export const SETTINGS_UI_DEFAULT = Object.freeze({ sidebarEntry: false });
/** 断点续跑文案默认值（用户 2026-12-08 冻结口径：默认用用户认可那句，且设置里可编辑）。 */
export const DEFAULT_CONTINUATION_TEXT = "服务已按计划重启，请从当前进度继续；先核对已完成步骤，不要重复有副作用的操作。";
/**
 * 默认值 = 改造前常量（QUIET_WINDOW_MS=10s、TIMEOUT_MS=15min、允许模型工具触发）。
 * 2026-12-16 优雅安装 P1：新增 installEnabled 与三段超时（默认 120s / 300s / 600s，可在设置或请求覆盖）。
 */
export const SETTINGS_DEFAULTS = Object.freeze({
	quietWindowSec: 10,
	timeoutMin: 15,
	allowAgentTrigger: true,
	continuationText: DEFAULT_CONTINUATION_TEXT,
	ui: SETTINGS_UI_DEFAULT,
	installEnabled: true,
	installDrainTimeoutMs: 120 * 1000,
	installTimeoutMs: 300 * 1000,
	installTotalTimeoutMs: 600 * 1000
});
export const SETTINGS_NUMBERS = Object.freeze({
	quietWindowSec: [3, 120],
	timeoutMin: [1, 120],
	installDrainTimeoutMs: [5000, 30 * 60 * 1000],
	installTimeoutMs: [10000, 60 * 60 * 1000],
	installTotalTimeoutMs: [10000, 60 * 60 * 1000]
});
export const SETTINGS_BOOLS = Object.freeze(["allowAgentTrigger", "installEnabled"]);
/** 字符串设置项：[最小长度, 最大长度]（trim 后判定；空串/超长回默认值）。 */
export const SETTINGS_STRINGS = Object.freeze({ continuationText: [1, 2000] });
/** 断点续跑消息的 source.kind（客户端触发条专用文案依据；非 user 来源 ⇒ 历史里不是用户气泡）。 */
export const RESUME_SOURCE_KIND = "restart-continuation";

/** 归一化：缺省/坏值一律回默认值。 */
export function cleanSettings(input) {
	const src = input && typeof input === "object" ? input : {};
	const out = { ...SETTINGS_DEFAULTS };
	for (const [key, [min, max]] of Object.entries(SETTINGS_NUMBERS)) {
		const v = src[key];
		if (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max) out[key] = v;
	}
	for (const key of SETTINGS_BOOLS) if (typeof src[key] === "boolean") out[key] = src[key];
	for (const [key, [min, max]] of Object.entries(SETTINGS_STRINGS)) {
		const v = typeof src[key] === "string" ? src[key].trim() : "";
		if (v.length >= min && v.length <= max) out[key] = v;
	}
	// ui 子对象按已知键容错归一：缺键/坏值回默认，不保留未知键
	const srcUi = src.ui && typeof src.ui === "object" ? src.ui : {};
	out.ui = { sidebarEntry: typeof srcUi.sidebarEntry === "boolean" ? srcUi.sidebarEntry : SETTINGS_UI_DEFAULT.sidebarEntry };
	return out;
}

/** set 的前置校验：类型与范围不符 ⇒ ok:false（原值不变）。空串 ⇒ 恢复默认文案（负控判据）。 */
export function validateSettings(payload) {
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
		} else if (Object.hasOwn(SETTINGS_STRINGS, key)) {
			const [min, max] = SETTINGS_STRINGS[key];
			if (typeof value !== "string") return { ok: false, message: `${key} 必须是字符串` };
			const v = value.trim();
			if (v.length === 0) { patch[key] = DEFAULT_CONTINUATION_TEXT; continue; } // 清空 ⇒ 恢复默认（负控判据）
			if (v.length < min || v.length > max) return { ok: false, message: `${key} 长度必须在 ${min} 到 ${max} 字之间` };
			patch[key] = v;
		} else if (key === "ui") {
			if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, message: "ui 必须是对象" };
			const ui = {};
			for (const [uk, uv] of Object.entries(value)) {
				if (uk !== "sidebarEntry") return { ok: false, message: `未知字段 ui.${uk}` };
				if (typeof uv !== "boolean") return { ok: false, message: "ui.sidebarEntry 必须是布尔值" };
				ui.sidebarEntry = uv;
			}
			if (!Object.keys(ui).length) return { ok: false, message: "ui 没有可保存的字段" };
			patch.ui = ui;
		} else {
			return { ok: false, message: `未知字段 ${key}` };
		}
	}
	if (!Object.keys(patch).length) return { ok: false, message: "没有可保存的字段" };
	return { ok: true, patch };
}
