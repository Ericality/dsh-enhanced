/**
 * @ericality/dsh-host-compat/lib/assistant-catalog — 助手模式的非官方插件清单（只读）
 *
 * 用途：给宿主面 RPC assistant.get / assistant.set 与助手模式面板提供「非官方插件清单」：
 *   包名、展示名（locale 的 meta.title）、版本、一句说明、是否已纳入工具映射表、所含工具名。
 * 来源（按优先级）：
 *   ① profile 目录（ctx.profileContext.dir 或 DSH_HOST_COMPAT_PROFILE_DIR）的 package.json：
 *      非 @deepseek-ai/* 的 dsh.profile.bundles 行 + 依赖中带 dsh.bundle.patch 的包；
 *   ② 回落：调用方传入的 compat 状态行（本进程已探测到的非官方插件，可能缺未上报插件）；
 *   ③ 补充：Loader 现挂载的非官方行（profile 依赖清单不完整时兜底）。
 * 纪律：纯只读；任何异常都以 {source:"status", error} 如实返回，不抛、不写盘。
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ASSISTANT_TOOL_MAP_META, isMappedPackage, toolsOfPackage } from "./assistant-tools.js";

/** 助手模式配置缺省值与规范化（主入口 index.js 与限制插件 assistant-guard.js 共用口径）。 */
export const ASSISTANT_DEFAULTS = Object.freeze({ enabled: true, allowed: Object.freeze([]) });
export function normalizeAssistant(raw) {
	const a = raw && typeof raw === "object" ? raw : {};
	const allowed = Array.isArray(a.allowed) ? [...new Set(a.allowed.filter((v) => typeof v === "string" && v))] : [];
	return { enabled: a.enabled !== false, allowed };
}

/** 非官方 = 不以 @deepseek-ai/ 开头的已命名包。 */
export function isNonOfficial(name) {
	return typeof name === "string" && name.length > 0 && !name.startsWith("@deepseek-ai/");
}

export function readJsonFileSafe(file) {
	try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; }
}

/** 读 profile 目录：优先宿主 profileContext，其次环境变量覆盖（自测/无 profile 启动场景）。 */
export function profileDirFrom(rootCtx, env = process.env) {
	try {
		const pc = rootCtx?.get?.("profileContext", false) ?? null;
		if (pc && typeof pc.dir === "string" && pc.dir) return pc.dir;
	} catch { /* profileContext 不可用 ⇒ 回落环境变量 */ }
	const override = env?.DSH_HOST_COMPAT_PROFILE_DIR;
	return typeof override === "string" && override ? override : null;
}

/** 包目录定位：profile 的 node_modules 直挂；pnpm 极端布局下再试 .pnpm 目录。 */
export function locatePackageDir(dir, pkgName) {
	for (const candidate of [join(dir, "node_modules", pkgName), join(dir, "node_modules", ".pnpm", "node_modules", pkgName)]) {
		try { if (existsSync(join(candidate, "package.json"))) return candidate; } catch { /* 继续下一候选 */ }
	}
	return null;
}

/** 是否为 bundle 插件（声明了 dsh.bundle.patch，字符串或非空数组）。 */
export function isBundleManifest(manifest) {
	const patch = manifest?.dsh?.bundle?.patch;
	return typeof patch === "string" || (Array.isArray(patch) && patch.length > 0);
}

const pickText = (v) => (typeof v === "string" && v.trim() ? v.trim() : "");
function shortName(pkgName) {
	return (String(pkgName).split("/").pop() || String(pkgName)).replace(/^dsh-/, "");
}

/** 展示名：locale 的 meta.title（zh 优先、en 次选），缺省用包名短名。 */
export function pluginTitle(pkgDir, pkgName) {
	const zh = readJsonFileSafe(join(pkgDir, "locale", "zh.json"));
	const en = readJsonFileSafe(join(pkgDir, "locale", "en.json"));
	return pickText(zh?.meta?.title) || pickText(en?.meta?.title) || shortName(pkgName);
}

/** 一句说明：locale 的 meta.description，次选 package.json 的 description（截 160 字）。 */
export function pluginDescription(pkgDir, manifest) {
	const zh = readJsonFileSafe(join(pkgDir, "locale", "zh.json"));
	const en = readJsonFileSafe(join(pkgDir, "locale", "en.json"));
	const text = pickText(zh?.meta?.description) || pickText(en?.meta?.description) || pickText(manifest?.description);
	return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

/** 组装一行（工具名来自集中映射表；未纳入 ⇒ mapped=false、tools=[]、supported=false）。 */
export function pluginRowFor(pkgName, pkgDir, manifest, origin) {
	const mapped = isMappedPackage(pkgName);
	const tools = mapped ? [...(toolsOfPackage(pkgName) || [])] : [];
	return {
		id: pkgName,
		title: pkgDir ? pluginTitle(pkgDir, pkgName) : shortName(pkgName),
		version: typeof manifest?.version === "string" ? manifest.version : "",
		description: pkgDir ? pluginDescription(pkgDir, manifest) : "",
		kind: "plugin",
		origin,
		mapped,
		supported: mapped,
		tools,
		toolCount: tools.length
	};
}

let catalogCache = { at: 0, value: null };

/** 清缓存（assistant.set 写盘后调用，保证下一次读拿到新配置对应的清单）。 */
export function invalidateCatalog() {
	catalogCache = { at: 0, value: null };
}

/**
 * 读全部非官方插件（只读，缓存 5s）。
 * @param options.rootCtx 宿主根上下文（取 profileContext 与 loader；缺省不退化为异常）
 * @param options.fallbackStatus 可选：返回 { plugins: [...] } 的函数（profile 不可读时回落 compat 状态行）
 * @param options.force 忽略缓存
 * @returns {{source:string,error:string,at:string,plugins:object[],mapping:object,profileDir:string}}
 */
export function readPluginCatalog(options = {}) {
	const now = Date.now();
	if (!options.force && catalogCache.value && now - catalogCache.at < 5000) return catalogCache.value;
	const rows = [];
	const seen = new Set();
	let source = "profile";
	let error = "";
	let dir = null;
	try {
		dir = profileDirFrom(options.rootCtx);
		if (!dir) throw new Error("profileContext 与 DSH_HOST_COMPAT_PROFILE_DIR 均不可用");
		const profilePath = join(dir, "package.json");
		const profile = readJsonFileSafe(profilePath);
		if (!profile) throw new Error(`profile package.json 不可读: ${profilePath}`);
		const deps = profile.dependencies && typeof profile.dependencies === "object" ? Object.keys(profile.dependencies) : [];
		const bundles = Array.isArray(profile?.dsh?.profile?.bundles) ? profile.dsh.profile.bundles.filter((v) => typeof v === "string") : [];
		const candidates = [...new Set([...bundles.filter(isNonOfficial), ...deps.filter(isNonOfficial)])].sort();
		for (const pkgName of candidates) {
			if (seen.has(pkgName)) continue;
			const pkgDir = locatePackageDir(dir, pkgName);
			const manifest = pkgDir ? readJsonFileSafe(join(pkgDir, "package.json")) : null;
			if (!manifest) continue; // 已声明但未安装 ⇒ 不列（无工具可屏蔽）
			if (!isBundleManifest(manifest) && !bundles.includes(pkgName)) continue; // 依赖带入的库不算插件
			seen.add(pkgName);
			rows.push(pluginRowFor(pkgName, pkgDir, manifest, bundles.includes(pkgName) ? "bundle" : "dependency"));
		}
	} catch (err) {
		source = "status";
		error = String(err?.message ?? err);
		try {
			const status = typeof options.fallbackStatus === "function" ? options.fallbackStatus() : null;
			for (const p of status?.plugins || []) {
				const id = String(p?.id || "");
				if (!isNonOfficial(id) || seen.has(id)) continue;
				seen.add(id);
				rows.push({
					id,
					title: shortName(id),
					version: String(p?.version || ""),
					description: "",
					kind: "plugin",
					origin: "status",
					mapped: isMappedPackage(id),
					supported: isMappedPackage(id),
					tools: isMappedPackage(id) ? [...(toolsOfPackage(id) || [])] : [],
					toolCount: isMappedPackage(id) ? (toolsOfPackage(id) || []).length : 0
				});
			}
		} catch { /* 状态面也不可用 ⇒ 空清单，面板给空态 */ }
	}
	// 补充来源：Loader 现挂载的非官方行（只补 profile 依赖清单缺的行）
	try {
		const loader = options.rootCtx?.get?.("loader", false) ?? null;
		const entries = loader && typeof loader.entries === "function" ? [...loader.entries()] : [];
		for (const entry of entries) {
			const pkgName = String(entry?.options?.name || "");
			if (!isNonOfficial(pkgName) || seen.has(pkgName)) continue;
			const pkgDir = dir ? locatePackageDir(dir, pkgName) : null;
			const manifest = pkgDir ? readJsonFileSafe(join(pkgDir, "package.json")) : null;
			if (!manifest || !isBundleManifest(manifest)) continue;
			seen.add(pkgName);
			rows.push(pluginRowFor(pkgName, pkgDir, manifest, "loader"));
		}
	} catch { /* loader 面不可用 ⇒ 忽略 */ }
	rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
	const value = { source, error, at: new Date(now).toISOString(), plugins: rows, mapping: ASSISTANT_TOOL_MAP_META, profileDir: dir || "" };
	catalogCache = { at: now, value };
	return value;
}
