/**
 * 优雅安装（graceful-install）纯工具层：不碰宿主服务、不写盘（只读本地 tgz / 目录），
 * 供 `lib/index.js` 与离线 probes 共用。
 *
 * 覆盖：命令行解析、安装请求归一、spec 分类、本地 tgz / 目录元数据读取、自装判定、
 * 指纹规范化与比较、系统提示渲染、journal 请求脱敏。
 *
 * 口径来源：docs/任务记录/2026-12-16-优雅安装实现计划与交接.md（c/e/f 节）与
 * 2026-12-16-优雅安装两阶段hold与集成约定.md。
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

/** 本包名与 bundle patch 行 id（自装判定用；与 package.json / cordis.patch.yml 保持一致）。 */
export const GR_PACKAGE_NAME = "@ericality/dsh-graceful-restart";
export const GR_ROW_ID = "graceful-restart";

/** P1 默认超时（毫秒）：drain 120s、安装 300s、总 600s；settings / 请求可覆盖。 */
export const DEFAULT_INSTALL_TIMEOUTS = Object.freeze({
	drainTimeoutMs: 120 * 1000,
	installTimeoutMs: 300 * 1000,
	totalTimeoutMs: 600 * 1000
});

/** quiesce 等 in-flight aux 的宽限（毫秒）。 */
export const QUIESCE_AUX_GRACE_MS = 3000;

/** 默认最大原因长度（防止把超长文本写进 journal）。 */
const MAX_REASON_LEN = 500;
const MAX_SPEC_LEN = 2000;

export function isPlainObject(value) {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** 规范化 JSON：对象键按字典序递归排序，数组保序；undefined 键省略。 */
export function canonicalValue(value) {
	if (value === null || typeof value !== "object") return value;
	if (Array.isArray(value)) return value.map((x) => canonicalValue(x));
	const out = {};
	for (const key of Object.keys(value).sort()) {
		const v = canonicalValue(value[key]);
		if (v !== undefined) out[key] = v;
	}
	return out;
}

export function canonicalJson(value) {
	const v = canonicalValue(value);
	return v === undefined ? "undefined" : JSON.stringify(v);
}

export function sha256Hex(text) {
	return createHash("sha256").update(String(text), "utf8").digest("hex");
}

/** 工具 schema 的指纹形状（只取 name / description / parameters；deferLoading 若显式为 true 也纳入）。 */
export function toolSchemaOf(tool) {
	const src = isPlainObject(tool) ? tool : {};
	const out = {
		name: String(src.name ?? ""),
		description: String(src.description ?? ""),
		parameters: isPlainObject(src.parameters) ? src.parameters : {}
	};
	if (src.deferLoading === true) out.deferLoading = true;
	return out;
}

/** 模型选择归一：只取缓存相关字段（provider / model / reasoningEffort）。 */
export function normalizeModelSelection(selection) {
	if (!isPlainObject(selection)) return null;
	const provider = typeof selection.provider === "string" ? selection.provider.trim() : "";
	const model = typeof selection.model === "string" ? selection.model.trim() : "";
	if (!provider && !model) return null;
	const out = { provider, model };
	if (typeof selection.reasoningEffort === "string" && selection.reasoningEffort) out.reasoningEffort = selection.reasoningEffort;
	return out;
}

/**
 * 计算一个状态的指纹（模型 + 系统提示 + 按序工具表）。
 * 任一部分缺失时该部分为 null，`hash` 为 null（不猜）。
 * @param {{model?: object|null, systemPrompt?: string|null, tools?: readonly object[]|null}} parts
 */
export function fingerprintParts(parts) {
	const src = isPlainObject(parts) ? parts : {};
	const model = normalizeModelSelection(src.model);
	const prompt = typeof src.systemPrompt === "string" ? src.systemPrompt : null;
	const tools = Array.isArray(src.tools) ? src.tools.map(toolSchemaOf) : null;
	const modelHash = model ? sha256Hex(canonicalJson(model)) : null;
	const promptHash = prompt === null ? null : sha256Hex(prompt);
	const toolsHash = tools === null ? null : sha256Hex(canonicalJson(tools));
	const complete = model !== null && prompt !== null && tools !== null;
	const hash = complete ? sha256Hex(canonicalJson({ v: 1, model, systemPrompt: prompt, tools })) : null;
	return {
		hash,
		model,
		modelHash,
		promptHash,
		toolsHash,
		toolCount: tools === null ? null : tools.length,
		toolNames: tools === null ? [] : tools.map((t) => t.name)
	};
}

/** 比较前后指纹；任一部分不可比时对应比较为 null（unknown）。 */
export function compareFingerprints(before, after) {
	const b = isPlainObject(before) ? before : null;
	const a = isPlainObject(after) ? after : null;
	const cmp = (key) => {
		const bv = b?.[key];
		const av = a?.[key];
		if (bv === null || bv === undefined || av === null || av === undefined) return null;
		return bv !== av;
	};
	const modelChanged = cmp("modelHash");
	const promptChanged = cmp("promptHash");
	const toolSetChanged = cmp("toolsHash");
	const hashChanged = (typeof b?.hash === "string" && typeof a?.hash === "string") ? b.hash !== a.hash : null;
	let changed;
	if (hashChanged !== null) changed = hashChanged;
	else if ([modelChanged, promptChanged, toolSetChanged].some((v) => v === true)) changed = true;
	else if ([modelChanged, promptChanged, toolSetChanged].every((v) => v === false)) changed = false;
	else changed = null;
	return {
		changed,
		toolSetChanged,
		promptChanged,
		modelChanged,
		hashBefore: b?.hash ?? null,
		hashAfter: a?.hash ?? null
	};
}

const VARIABLE_NAME = /^[a-z][a-z0-9_]*$/;
const GROUP_AT = /^\{\{([^{}]*)\}\}/;

/** 复刻宿主 renderPrompt 的插值/裁切/连接口径（用于指纹里的系统提示）。 */
function interpolateSection(input, variables) {
	const text = typeof input?.text === "string" ? input.text : "";
	let result = "";
	let last = 0;
	for (let open = text.indexOf("{{"); open >= 0; open = text.indexOf("{{", last)) {
		const group = GROUP_AT.exec(text.slice(open));
		if (group === null) {
			if (text.indexOf("}}", open + 2) >= 0) throw new Error(`malformed prompt variable reference in section "${input?.name ?? ""}"`);
			result += text.slice(last, open + 2);
			last = open + 2;
			continue;
		}
		const name = group[0].slice(2, -2);
		if (!VARIABLE_NAME.test(name)) throw new Error(`malformed prompt variable "{{${name}}}" in section "${input?.name ?? ""}"`);
		if (!Object.hasOwn(variables, name) || variables[name] === undefined) throw new Error(`unknown prompt variable "{{${name}}}" in section "${input?.name ?? ""}"`);
		result += text.slice(last, open) + String(variables[name]);
		last = open + group[0].length;
	}
	return result + text.slice(last);
}

/**
 * 从 systemPrompt.assemble() 的返回渲染系统提示文本。
 * @param {{sections?: Array<{name?:string,order?:number,text?:string,interpolate?:boolean,retire?:boolean}>, variables?: Record<string,string|undefined>}} assembly
 */
export function renderSystemPrompt(assembly) {
	const sections = Array.isArray(assembly?.sections) ? assembly.sections.slice() : [];
	const variables = isPlainObject(assembly?.variables) ? assembly.variables : {};
	sections.sort((x, y) => {
		const ox = Number.isFinite(x?.order) ? x.order : 0;
		const oy = Number.isFinite(y?.order) ? y.order : 0;
		if (ox !== oy) return ox - oy;
		return String(x?.name ?? "").localeCompare(String(y?.name ?? ""));
	});
	return sections
		.filter((s) => s && s.retire !== true)
		.map((s) => (s.interpolate === false ? String(s.text ?? "") : interpolateSection(s, variables)))
		.map((text) => text.trim())
		.filter((text) => text.length > 0)
		.join("\n\n");
}

const SELF_SPEC_RE = /(^|[/@:=\s])dsh-graceful-restart($|[/@#:?&=\s])/i;

export function isSelfName(name) {
	const v = String(name ?? "").trim();
	return v === GR_PACKAGE_NAME || v === "dsh-graceful-restart";
}

export function specMentionsSelf(spec) {
	return SELF_SPEC_RE.test(String(spec ?? ""));
}

/** 待安装包的 bundle patch 是否引用优雅重启自身（防“把 GR 行包进别的 bundle”）。 */
export function patchMentionsSelf(patchText) {
	const text = String(patchText ?? "");
	if (!text) return false;
	if (text.includes(GR_PACKAGE_NAME)) return true;
	if (/^\s*-?\s*id:\s*['"]?graceful-restart['"]?\s*$/m.test(text)) return true;
	if (/^\s*name:\s*['"]?@ericality\/dsh-graceful-restart['"]?\s*$/m.test(text)) return true;
	return false;
}

/**
 * GR 自装判定：target 是 GR、待安装包是 GR、待安装包 patch 含 GR、git/registry spec 指向 GR、
 * 或目标 bundle 的行声明了 GR。
 * @returns {{self:boolean, reason?:string}}
 */
export function selfCheck({ target, packageSpec, meta, targetBundle } = {}) {
	if (isSelfName(target)) return { self: true, reason: `target ${target} 是优雅重启自身` };
	if (meta?.name && isSelfName(meta.name)) return { self: true, reason: `待安装包 ${meta.name} 是优雅重启自身` };
	if (meta?.patchText && patchMentionsSelf(meta.patchText)) return { self: true, reason: "待安装包的 bundle patch 引用优雅重启自身" };
	if (!meta?.name && packageSpec && specMentionsSelf(packageSpec)) return { self: true, reason: "package spec 指向优雅重启自身" };
	if (isPlainObject(targetBundle)) {
		if (isSelfName(targetBundle.name)) return { self: true, reason: `target bundle ${targetBundle.name} 是优雅重启自身` };
		const rows = Array.isArray(targetBundle.rows) ? targetBundle.rows : [];
		if (rows.some((r) => isSelfName(r?.moduleName) || r?.rowId === GR_ROW_ID)) {
			return { self: true, reason: "目标 bundle 的行声明包含优雅重启自身" };
		}
	}
	return { self: false };
}

/** 解析 registry spec（name / name@version / npm:name@version；支持 scope）。 */
export function parseRegistrySpec(spec) {
	let s = String(spec ?? "").trim();
	if (s.startsWith("npm:")) s = s.slice(4);
	if (!s) return null;
	if (s.startsWith("@")) {
		const m = /^(@[^/\s]+\/[^@\s]+)(?:@(.+))?$/.exec(s);
		if (!m) return null;
		return { name: m[1], version: m[2] ?? null };
	}
	const at = s.indexOf("@");
	if (at > 0) return { name: s.slice(0, at), version: s.slice(at + 1) };
	if (/[\s/]/.test(s)) return null;
	return { name: s, version: null };
}

/** 本地路径解析（支持 file:/abs、file:///abs、file:./rel、~/x、~\x、相对路径与 Windows 盘符路径）。 */
export function resolveLocalPath(spec, cwd = process.cwd()) {
	const raw = String(spec ?? "").trim();
	// file:./rel 与 file:.\rel 是相对 cwd 的旧写法（标准 file URL 会把它解析到根），先保留原语义。
	if (/^file:\.{1,2}[\\/]/.test(raw)) return resolve(cwd, raw.slice(5));
	if (raw.startsWith("file:")) {
		// 标准 file URL 交给 fileURLToPath（Windows 下 file:///C:/... 还原为盘符路径）。
		try { return fileURLToPath(new URL(raw)); } catch { /* 保留非常规 file: 写法 fallthrough */ }
		let s = raw.slice(5);
		if (s.startsWith("///")) s = s.slice(2);
		else if (s.startsWith("//")) {
			try { return fileURLToPath(`file:${s}`); } catch { /* fallthrough */ }
		}
		if (isAbsolute(s)) return s;
		return resolve(cwd, s);
	}
	if (raw === "~") return homedir();
	if (raw.startsWith("~/") || raw.startsWith("~\\")) return join(homedir(), raw.slice(2));
	if (isAbsolute(raw) || /^[A-Za-z]:[\\/]/.test(raw)) return raw;
	return resolve(cwd, raw);
}

function statKind(path) {
	try {
		const st = statSync(path);
		if (st.isDirectory()) return "dir";
		return "file";
	} catch { return null; }
}

/**
 * 分类 package spec：git / remote-tarball / remote-spec / local-tarball / local-dir / local-missing / registry / invalid。
 * @param {string} spec
 * @param {string} [cwd]
 */
export function classifySpec(spec, cwd = process.cwd()) {
	const s = String(spec ?? "").trim();
	if (!s) return { kind: "invalid" };
	if (/^(git\+|git:|github:|gitlab:|bitbucket:|git@|ssh:\/\/)/i.test(s)) return { kind: "git", spec: s };
	if (/^https?:\/\//i.test(s)) {
		if (/\.(tgz|tar\.gz)(\?.*)?(?:#.*)?$/i.test(s)) return { kind: "remote-tarball", spec: s };
		return { kind: "git", spec: s };
	}
	if (s.startsWith("file:")) {
		const path = resolveLocalPath(s, cwd);
		const k = statKind(path);
		if (k === "dir") return { kind: "local-dir", path, spec: s };
		if (k === "file") return { kind: "local-tarball", path, spec: s };
		return { kind: "local-missing", path, spec: s };
	}
	// Windows 原生路径（盘符、UNC、反斜杠相对/家目录）与 POSIX 前缀一视同仁走本地分支，不落 registry。
	const pathLike = isAbsolute(s) || /^[A-Za-z]:[\\/]/.test(s) || /^\.{1,2}[\\/]/.test(s)
		|| s === "~" || s.startsWith("~/") || s.startsWith("~\\")
		|| /\.(tgz|tar\.gz)$/i.test(s) || (s.includes("/") && !s.startsWith("@"))
		|| (s.includes("\\") && !s.startsWith("@"));
	if (pathLike) {
		const path = resolveLocalPath(s, cwd);
		const k = statKind(path);
		if (k === "dir") return { kind: "local-dir", path, spec: s };
		if (k === "file") return { kind: "local-tarball", path, spec: s };
		return { kind: "local-missing", path, spec: s };
	}
	const parsed = parseRegistrySpec(s);
	if (!parsed) return { kind: "invalid" };
	return { kind: "registry", name: parsed.name, version: parsed.version, spec: s };
}

function cstr(buf, start, len) {
	let end = start;
	const max = Math.min(buf.length, start + len);
	while (end < max && buf[end] !== 0) end++;
	return buf.subarray(start, end).toString("utf8");
}

function parsePaxPath(data) {
	let off = 0;
	while (off < data.length) {
		const sp = data.indexOf(0x20, off);
		if (sp < 0) break;
		const len = Number.parseInt(data.subarray(off, sp).toString("ascii"), 10);
		if (!Number.isFinite(len) || len <= 0 || off + len > data.length) break;
		const line = data.subarray(sp + 1, off + len - 1).toString("utf8");
		const eq = line.indexOf("=");
		if (eq > 0 && line.slice(0, eq) === "path") return line.slice(eq + 1);
		off += len;
	}
	return null;
}

/** 读取 tar（已解压）条目：name → Buffer；支持 ustar 前缀、GNU longname、PAX path。 */
export function parseTarEntries(buf) {
	const entries = new Map();
	let off = 0;
	let longName = null;
	let paxPath = null;
	while (off + 512 <= buf.length) {
		const header = buf.subarray(off, off + 512);
		if (header.every((b) => b === 0)) break;
		const rawName = cstr(header, 0, 100);
		const prefix = cstr(header, 345, 155);
		let name = prefix ? `${prefix}/${rawName}` : rawName;
		const sizeText = cstr(header, 124, 12).trim();
		const size = Number.parseInt(sizeText, 8) || 0;
		const type = String.fromCharCode(header[156] || 48);
		const dataStart = off + 512;
		const dataEnd = dataStart + size;
		if (dataEnd > buf.length) break;
		const data = buf.subarray(dataStart, dataEnd);
		off = dataStart + Math.ceil(size / 512) * 512;
		if (type === "L") { longName = cstr(data, 0, data.length); continue; }
		if (type === "x") { const p = parsePaxPath(data); if (p) paxPath = p; continue; }
		if (type === "g") continue;
		if (longName) { name = longName; longName = null; }
		if (paxPath) { name = paxPath; paxPath = null; }
		entries.set(name.replace(/^\.\//, ""), data);
	}
	return entries;
}

function pickEntry(entries, matcher) {
	for (const [name, data] of entries) if (matcher(name)) return { name, data };
	return null;
}

/** 读本地 tgz / tar.gz 的 package.json 与 bundle patch 文本。 */
export function readTarballMeta(filePath) {
	try {
		const raw = readFileSync(filePath);
		const buf = gunzipSync(raw);
		const entries = parseTarEntries(buf);
		const pkgEntry = pickEntry(entries, (n) => n === "package/package.json")
			?? pickEntry(entries, (n) => /(^|\/)package\.json$/.test(n) && !n.includes("node_modules/"));
		if (!pkgEntry) return { ok: false, error: "tgz 内找不到 package/package.json" };
		let pkg;
		try { pkg = JSON.parse(pkgEntry.data.toString("utf8")); } catch (err) { return { ok: false, error: `package.json 解析失败: ${String(err?.message ?? err)}` }; }
		const patchRel = pkg?.dsh?.bundle?.patch;
		let patchText = "";
		if (typeof patchRel === "string" && patchRel) {
			const want = patchRel.replace(/^\.\//, "");
			const hit = pickEntry(entries, (n) => n === `package/${want}` || n === want || n.endsWith(`/${want}`));
			if (hit) patchText = hit.data.toString("utf8");
		}
		if (!patchText) {
			const hit = pickEntry(entries, (n) => /(^|\/)cordis\.patch\.ya?ml$/.test(n));
			if (hit) patchText = hit.data.toString("utf8");
		}
		return {
			ok: true,
			name: typeof pkg?.name === "string" ? pkg.name : undefined,
			version: typeof pkg?.version === "string" ? pkg.version : undefined,
			bundle: typeof patchRel === "string" && Boolean(patchRel),
			patchText,
			fileCount: entries.size
		};
	} catch (err) {
		return { ok: false, error: `读取 tgz 失败: ${String(err?.message ?? err)}` };
	}
}

/** 读本地目录包的 package.json 与 bundle patch 文本。 */
export function readLocalDirMeta(dir) {
	try {
		const pkgPath = join(dir, "package.json");
		const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
		const patchRel = pkg?.dsh?.bundle?.patch;
		let patchText = "";
		if (typeof patchRel === "string" && patchRel) {
			try { patchText = readFileSync(resolve(dir, patchRel), "utf8"); } catch { /* patch 缺失时留空 */ }
		}
		return {
			ok: true,
			name: typeof pkg?.name === "string" ? pkg.name : undefined,
			version: typeof pkg?.version === "string" ? pkg.version : undefined,
			bundle: typeof patchRel === "string" && Boolean(patchRel),
			patchText,
			fileCount: undefined
		};
	} catch (err) {
		return { ok: false, error: `读取目录包失败: ${String(err?.message ?? err)}` };
	}
}

/**
 * 读取本地 spec 的包元数据；registry spec 只解析 name/version；git/远程 spec 返回空元数据。
 * @returns {{ok:boolean, kind:string, name?:string, version?:string|null, patchText?:string, bundle?:boolean, path?:string, error?:string}}
 */
export function readPackageMeta(spec, cwd = process.cwd()) {
	const c = classifySpec(spec, cwd);
	if (c.kind === "local-tarball") return { ...readTarballMeta(c.path), kind: c.kind, path: c.path };
	if (c.kind === "local-dir") return { ...readLocalDirMeta(c.path), kind: c.kind, path: c.path };
	if (c.kind === "registry") return { ok: true, kind: c.kind, name: c.name, version: c.version };
	if (c.kind === "local-missing") return { ok: false, kind: c.kind, path: c.path, error: `本地包不存在: ${c.path}` };
	if (c.kind === "invalid") return { ok: false, kind: c.kind, error: "无法识别的 package spec" };
	return { ok: true, kind: c.kind, name: undefined, version: undefined };
}

/** 矩阵化 JSON 的兼容别名（供 probes 直接断言）。 */
export function canonicalJsonOf(value) {
	return canonicalJson(value);
}

/** 脱敏 spec（URL userinfo / token 查询参数）。 */
export function sanitizeSpec(spec) {
	let s = String(spec ?? "");
	try {
		s = s.replace(/(\/\/)[^/@\s]+@/g, "$1<redacted>@");
		s = s.replace(/([?&](?:token|access_token|auth|key|password)=)[^&#\s]*/gi, "$1<redacted>");
	} catch { /* ignore */ }
	return s.length > MAX_SPEC_LEN ? `${s.slice(0, MAX_SPEC_LEN - 1)}…` : s;
}

/** 安装请求归一（供命令与服务共用）。 */
export function normalizeInstallRequest(input) {
	if (!isPlainObject(input)) return { ok: false, error: { code: "bad-request", message: "安装请求必须是对象" } };
	const pkg = typeof input.package === "string" ? input.package.trim() : "";
	if (!pkg) return { ok: false, error: { code: "bad-request", message: "缺少 package（本地 tgz 或 registry/git spec）" } };
	if (pkg.length > MAX_SPEC_LEN) return { ok: false, error: { code: "bad-request", message: `package 过长（上限 ${MAX_SPEC_LEN} 字）` } };
	const target = input.target == null ? "" : String(input.target).trim();
	const version = input.version == null ? "" : String(input.version).trim();
	const rollback = input.rollback == null ? "" : String(input.rollback).trim();
	const registry = input.registry == null ? "" : String(input.registry).trim();
	const reasonRaw = input.reason == null ? "" : String(input.reason).trim();
	if (!reasonRaw) return { ok: false, error: { code: "bad-request", message: "缺少 reason（服务调用须写清用户授权来源）" } };
	const reason = reasonRaw.length > MAX_REASON_LEN ? reasonRaw.slice(0, MAX_REASON_LEN) : reasonRaw;
	const requireSameFingerprint = input.requireSameFingerprint === true;
	const readMs = (keys) => {
		for (const key of keys) {
			const v = input[key];
			if (v === undefined || v === null) continue;
			if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return { error: { code: "bad-request", message: `${key} 必须是正数（毫秒）` } };
			return { value: Math.min(Math.round(v), 60 * 60 * 1000) };
		}
		return {};
	};
	const drain = readMs(["drainTimeoutMs"]);
	if (drain.error) return { ok: false, error: drain.error };
	const install = readMs(["installTimeoutMs"]);
	if (install.error) return { ok: false, error: install.error };
	const total = readMs(["totalTimeoutMs", "timeoutMs"]);
	if (total.error) return { ok: false, error: total.error };
	const invokedBySessionId = typeof input.invokedBySessionId === "string" && input.invokedBySessionId ? input.invokedBySessionId : null;
	return {
		ok: true,
		request: {
			package: pkg,
			target: target || null,
			version: version || null,
			rollback: rollback || null,
			registry: registry || null,
			reason,
			requireSameFingerprint,
			drainTimeoutMs: drain.value,
			installTimeoutMs: install.value,
			totalTimeoutMs: total.value,
			invokedBySessionId,
			signal: input.signal,
			via: typeof input.via === "string" && input.via ? input.via : "service"
		}
	};
}

/** 简单 shell-like 分词（支持单/双引号与反斜杠转义）。 */
export function tokenizeCommandLine(raw) {
	const out = [];
	let cur = "";
	let quote = null;
	let esc = false;
	for (const ch of String(raw ?? "")) {
		if (esc) { cur += ch; esc = false; continue; }
		if (ch === "\\" && quote !== "'") { esc = true; continue; }
		if (quote) {
			if (ch === quote) quote = null;
			else cur += ch;
			continue;
		}
		if (ch === '"' || ch === "'") { quote = ch; continue; }
		if (/\s/.test(ch)) {
			if (cur) { out.push(cur); cur = ""; }
			continue;
		}
		cur += ch;
	}
	if (esc) cur += "\\";
	if (cur) out.push(cur);
	return out;
}

const INSTALL_OPTION_KEYS = new Set([
	"--target", "--version", "--rollback", "--reason", "--package",
	"--drain-timeout-ms", "--install-timeout-ms", "--total-timeout-ms", "--timeout-ms",
	"--require-same-fingerprint", "--registry"
]);

/** 命令帮助文本（命令与服务共用）。 */
export const INSTALL_USAGE = "用法: /graceful-install <package> [--target <已装名>] [--version <版本>] [--rollback <旧tgz/旧spec>] [--registry <url>] [--reason <原因>] [--require-same-fingerprint] [--drain-timeout-ms N] [--install-timeout-ms N] [--total-timeout-ms N]\n" +
	"  或: /graceful-install status | /graceful-install cancel\n" +
	"  说明: 升级（带 --target）时，registry/git 目标走 pluginManager.updateBundle（需 --version）；本地 tgz 目标走 removeBundle→installBundle，必须用 --rollback 提供旧包；新装省略 --target。";

/**
 * 解析 /graceful-install 命令行。
 * @returns {{ok:true, action:"install"|"status"|"cancel"|"help", request?:object} | {ok:false, error:{code:string,message:string}}}
 */
export function parseInstallCommand(rawInput) {
	const raw = String(rawInput ?? "").trim();
	if (!raw) return { ok: true, action: "help" };
	const tokens = tokenizeCommandLine(raw);
	if (!tokens.length) return { ok: true, action: "help" };
	const head = tokens[0].toLowerCase();
	if ((head === "status" || head === "cancel") && tokens.length === 1) return { ok: true, action: head };
	if (head === "help" || tokens[0] === "--help" || tokens[0] === "-h") return { ok: true, action: "help" };
	const opts = {};
	let pkg = null;
	for (let i = 0; i < tokens.length; i++) {
		const tok = tokens[i];
		if (tok === "--") { if (i + 1 < tokens.length && !pkg) { pkg = tokens[i + 1]; i++; } continue; }
		if (tok.startsWith("--")) {
			const eq = tok.indexOf("=");
			const key = eq >= 0 ? tok.slice(0, eq) : tok;
			if (!INSTALL_OPTION_KEYS.has(key)) return { ok: false, error: { code: "bad-request", message: `未知选项 ${key}\n${INSTALL_USAGE}` } };
			if (key === "--require-same-fingerprint") {
				if (eq >= 0) {
					const v = tok.slice(eq + 1).toLowerCase();
					if (v !== "true" && v !== "false") return { ok: false, error: { code: "bad-request", message: "--require-same-fingerprint 只接受 true 或 false" } };
					opts.requireSameFingerprint = v === "true";
				} else opts.requireSameFingerprint = true;
				continue;
			}
			if (key === "--reason") {
				if (eq >= 0) {
					const value = tok.slice(eq + 1);
					if (!value) return { ok: false, error: { code: "bad-request", message: "--reason 缺少原因文本" } };
					opts.reason = value;
					continue;
				}
				// 未加引号的原因可含空格；遇到下一个已知选项即停止（便于 --reason 后继续写开关）。
				const parts = [];
				let j = i + 1;
				for (; j < tokens.length; j++) {
					const t = tokens[j];
					if (t.startsWith("--")) {
						const k = t.includes("=") ? t.slice(0, t.indexOf("=")) : t;
						if (INSTALL_OPTION_KEYS.has(k)) break;
					}
					parts.push(t);
				}
				opts.reason = parts.join(" ").trim();
				if (!opts.reason) return { ok: false, error: { code: "bad-request", message: "--reason 缺少原因文本" } };
				i = j - 1; // 下一个循环从停止处继续解析选项
				continue;
			}
			let value;
			if (eq >= 0) value = tok.slice(eq + 1);
			else {
				value = tokens[i + 1];
				if (value === undefined || value.startsWith("--")) return { ok: false, error: { code: "bad-request", message: `${key} 缺少参数值` } };
				i++;
			}
			if (key === "--target") opts.target = value;
			else if (key === "--version") opts.version = value;
			else if (key === "--rollback") opts.rollback = value;
			else if (key === "--registry") opts.registry = value;
			else if (key === "--package") opts.package = value;
			else if (key === "--drain-timeout-ms") opts.drainTimeoutMs = Number(value);
			else if (key === "--install-timeout-ms") opts.installTimeoutMs = Number(value);
			else if (key === "--total-timeout-ms") opts.totalTimeoutMs = Number(value);
			else if (key === "--timeout-ms") opts.timeoutMs = Number(value);
			continue;
		}
		if (pkg === null) pkg = tok;
		else if (!opts.reason) return { ok: false, error: { code: "bad-request", message: `多余的参数 ${tok}（原因请用 --reason 传入）\n${INSTALL_USAGE}` } };
	}
	pkg = pkg ?? opts.package ?? null;
	if (!pkg) return { ok: false, error: { code: "bad-request", message: `缺少 package\n${INSTALL_USAGE}` } };
	const reason = opts.reason ?? "用户命令 /graceful-install";
	const normalized = normalizeInstallRequest({
		package: pkg,
		target: opts.target,
		version: opts.version,
		rollback: opts.rollback,
		registry: opts.registry,
		reason,
		requireSameFingerprint: opts.requireSameFingerprint === true,
		drainTimeoutMs: opts.drainTimeoutMs,
		installTimeoutMs: opts.installTimeoutMs,
		totalTimeoutMs: opts.totalTimeoutMs,
		timeoutMs: opts.timeoutMs,
		via: "command"
	});
	if (!normalized.ok) return { ok: false, error: normalized.error };
	return { ok: true, action: "install", request: normalized.request };
}

/** 供 journal 落盘的请求摘要（脱敏、去 signal）。 */
export function sanitizeRequestForJournal(request) {
	const r = isPlainObject(request) ? request : {};
	const out = {
		package: sanitizeSpec(r.package),
		target: r.target ?? null,
		version: r.version ?? null,
		rollback: r.rollback ? sanitizeSpec(r.rollback) : null,
		registry: r.registry ? sanitizeSpec(r.registry) : null,
		reason: typeof r.reason === "string" ? r.reason.slice(0, MAX_REASON_LEN) : "",
		requireSameFingerprint: r.requireSameFingerprint === true,
		via: typeof r.via === "string" ? r.via : "service"
	};
	if (Number.isFinite(r.drainTimeoutMs)) out.drainTimeoutMs = r.drainTimeoutMs;
	if (Number.isFinite(r.installTimeoutMs)) out.installTimeoutMs = r.installTimeoutMs;
	if (Number.isFinite(r.totalTimeoutMs)) out.totalTimeoutMs = r.totalTimeoutMs;
	if (typeof r.invokedBySessionId === "string" && r.invokedBySessionId) out.invokedBySessionId = r.invokedBySessionId;
	return out;
}

/** 错误归一为可入 journal 的形状（不写入 stack / 凭据）。 */
export function toErrorInfo(err) {
	if (err && typeof err === "object") {
		const code = typeof err.code === "string" && err.code ? err.code : "error";
		const message = String(err.message ?? err.diagnostic ?? err).slice(0, 1500);
		const out = { code, message };
		if (typeof err.diagnostic === "string" && err.diagnostic && err.diagnostic !== message) out.diagnostic = err.diagnostic.slice(0, 1500);
		return out;
	}
	return { code: "error", message: String(err ?? "").slice(0, 1500) };
}

/** 指纹摘要（供结果/状态展示；只保留关键读数）。 */
export function fingerprintSummary(fp) {
	if (!isPlainObject(fp)) return null;
	return {
		hash: typeof fp.hash === "string" ? fp.hash : null,
		model: fp.model ?? null,
		toolCount: fp.toolCount ?? null,
		toolNames: Array.isArray(fp.toolNames) ? fp.toolNames.slice(0, 40) : [],
		promptHash: typeof fp.promptHash === "string" ? fp.promptHash : null,
		toolsHash: typeof fp.toolsHash === "string" ? fp.toolsHash : null
	};
}

/** 文件系统事实（供 probes 断言）：导出内部用的 cstr 等不必要；保留最小面。 */
export function fileKind(path) {
	return statKind(path);
}

/** 兼容旧 node 的简单存在检查（供 index 用）。 */
export function pathExists(path) {
	return Boolean(path) && existsSync(path);
}
