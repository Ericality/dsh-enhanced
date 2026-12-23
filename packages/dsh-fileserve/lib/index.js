import { readFile, stat, realpath, lstat, mkdir, readdir, writeFile, rename } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { once } from "node:events";
import { resolve, sep, extname, join, relative, basename, dirname, isAbsolute } from "node:path";
import { homedir } from "node:os";

/**
 * @ericality/dsh-fileserve
 *
 * 只读文件服务 + agent 文件链接工具。官方 DSH bundle 的单包形态：
 *   - /files/<workspace 相对路径>   登录后访问，只读服务配置的服务根
 *   - /public/<相对路径>            免登录公开区，只服务 <root>/public/
 *   - fileserve 工具                生成相对/绝对链接 + markdown，供 agent 放进回复正文
 *   - /api/fileserve/{status,resolve,set}  插件页数据面（走宿主 /api 的 cookie 门禁）
 *
 * 不写死任何部署方域名/路径；外链基址（origin）是唯一全局真源：默认空，只有配置面
 * 显式请求同步时才从 location.origin 采纳；回环地址（127.x/localhost/[::1]）自动同步永不采纳，
 * 手动保存则保留（本机用途）。状态文件：$DSH_HOME/fileserve/settings.json（0600）。
 */

export const name = "fileserve";
export const inject = ["webServer", "connection"];

const VERSION = "0.7.28"; // 0.7.6: 常量对齐 package.json（2026-12-08 修复：0.7.4 未随包升版，导致版本一致性自检失败报 DEGRADED；versionCheck 需相等）
const COMPAT_ID = "dsh-fileserve";
const COMPAT_REQUIRES = ["tools", "rpcHandle", "webServerRoute", "webServerPrefix"];
const COMPAT_BASE_NOTE = "只读文件服务：路由/工具/API 缺失时按功能降级（页面显示未注册）";
/** 正文链接使用的自有 scheme：正文不落任何部署方地址，点击时由客户端插件按当前基址解析。 */
const LINK_SCHEME = "dsh-fileserve";
const PUBLIC_DIR_NAME = "public";
const DEFAULT_PUBLIC_TITLE = "dsh-fileserve 公开分享目录 · 只读";

/* 版本一致性自检：包内 VERSION 常量必须等于 package.json 的 version。
 * 背景：0.3.1 曾因常量仍是 0.3.0、与 package.json 不一致，导致 host-compat 分片版本读数错误（遗留 133/136）。
 * 判据：不一致 ⇒ 面板行如实降级并点名，防"装的是新包、报的是旧版本"再发。 */
const versionCheck = { checked: false, consistent: false, pkgVersion: "", reason: "" };

/* 下发 MIME：常见文本/图片/音视频/Office/压缩包逐一映射；未登记的后缀一律
 * application/octet-stream（浏览器按下载处理，而不是把二进制当文本渲染成乱码）。
 * 0.7.0 前只映射图片/PDF/HTML，其余回落 text/plain，音视频与 Office 外链打开即乱码。 */
const TEXT_CONTENT_TYPES = {
	".txt": "text/plain; charset=utf-8",
	".md": "text/markdown; charset=utf-8",
	".markdown": "text/markdown; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".jsonl": "application/x-ndjson; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".cjs": "text/javascript; charset=utf-8",
	".jsx": "text/jsx; charset=utf-8",
	".ts": "text/plain; charset=utf-8",
	".tsx": "text/plain; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".html": "text/html; charset=utf-8",
	".htm": "text/html; charset=utf-8",
	".xml": "application/xml; charset=utf-8",
	".yml": "text/yaml; charset=utf-8",
	".yaml": "text/yaml; charset=utf-8",
	".toml": "text/plain; charset=utf-8",
	".ini": "text/plain; charset=utf-8",
	".conf": "text/plain; charset=utf-8",
	".csv": "text/csv; charset=utf-8",
	".tsv": "text/tab-separated-values; charset=utf-8",
	".log": "text/plain; charset=utf-8",
	".sh": "text/x-shellscript; charset=utf-8",
	".py": "text/x-python; charset=utf-8",
	".go": "text/x-go; charset=utf-8",
	".rs": "text/x-rust; charset=utf-8",
	".java": "text/x-java-source; charset=utf-8",
	".c": "text/x-c; charset=utf-8",
	".h": "text/x-c; charset=utf-8",
	".cpp": "text/x-c++; charset=utf-8",
	".sql": "text/x-sql; charset=utf-8",
	".diff": "text/x-diff; charset=utf-8",
	".patch": "text/x-diff; charset=utf-8"
};
const IMAGE_CONTENT_TYPES = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".gif": "image/gif",
	".svg": "image/svg+xml",
	".bmp": "image/bmp",
	".ico": "image/x-icon",
	".avif": "image/avif",
	".heic": "image/heic",
	".heif": "image/heif",
	".tif": "image/tiff",
	".tiff": "image/tiff"
};
const DOCUMENT_CONTENT_TYPES = {
	".pdf": "application/pdf",
	".doc": "application/msword",
	".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	".xls": "application/vnd.ms-excel",
	".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	".ppt": "application/vnd.ms-powerpoint",
	".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	".odt": "application/vnd.oasis.opendocument.text",
	".ods": "application/vnd.oasis.opendocument.spreadsheet",
	".odp": "application/vnd.oasis.opendocument.presentation"
};
const AUDIO_CONTENT_TYPES = {
	".mp3": "audio/mpeg",
	".wav": "audio/wav",
	".flac": "audio/flac",
	".m4a": "audio/mp4",
	".aac": "audio/aac",
	".ogg": "audio/ogg",
	".oga": "audio/ogg",
	".opus": "audio/opus",
	".wma": "audio/x-ms-wma"
};
const VIDEO_CONTENT_TYPES = {
	".mp4": "video/mp4",
	".webm": "video/webm",
	".mov": "video/quicktime",
	".mkv": "video/x-matroska",
	".avi": "video/x-msvideo",
	".m4v": "video/x-m4v",
	".wmv": "video/x-ms-wmv",
	".flv": "video/x-flv",
	".ogv": "video/ogg",
	".mpeg": "video/mpeg",
	".mpg": "video/mpeg",
	".ts": "video/mp2t"
};
const ARCHIVE_CONTENT_TYPES = {
	".zip": "application/zip",
	".gz": "application/gzip",
	".tgz": "application/gzip",
	".tar": "application/x-tar",
	".bz2": "application/x-bzip2",
	".xz": "application/x-xz",
	".zst": "application/zstd",
	".7z": "application/x-7z-compressed",
	".rar": "application/vnd.rar",
	".jar": "application/java-archive"
};
const EXT_CONTENT_TYPES = {
	...TEXT_CONTENT_TYPES,
	...IMAGE_CONTENT_TYPES,
	...DOCUMENT_CONTENT_TYPES,
	...AUDIO_CONTENT_TYPES,
	...VIDEO_CONTENT_TYPES,
	...ARCHIVE_CONTENT_TYPES
};
const DEFAULT_CONTENT_TYPE = "application/octet-stream";

/** 浏览器 <img> 能直接解码、宿主预览面板也认的后缀（内联图片白名单）。 */
const INLINE_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".ico", ".svg"]);
const IMAGE_EXTS = new Set([...INLINE_IMAGE_EXTS, ".avif", ".heic", ".heif", ".tif", ".tiff"]);
const TEXT_EXTS = new Set(Object.keys(TEXT_CONTENT_TYPES));
const DOCUMENT_EXTS = new Set(Object.keys(DOCUMENT_CONTENT_TYPES));
const MEDIA_EXTS = new Set([...Object.keys(AUDIO_CONTENT_TYPES), ...Object.keys(VIDEO_CONTENT_TYPES)]);
const ARCHIVE_EXTS = new Set(Object.keys(ARCHIVE_CONTENT_TYPES));

function contentTypeFor(path) {
	return EXT_CONTENT_TYPES[extname(path).toLowerCase()] ?? DEFAULT_CONTENT_TYPE;
}

/** 文件大类：image/document/media/archive/text/other（工具输出与卡片取图标用）。 */
function kindFor(path) {
	const ext = extname(path).toLowerCase();
	if (IMAGE_EXTS.has(ext)) return "image";
	if (DOCUMENT_EXTS.has(ext)) return "document";
	if (MEDIA_EXTS.has(ext)) return "media";
	if (ARCHIVE_EXTS.has(ext)) return "archive";
	if (TEXT_EXTS.has(ext)) return "text";
	return "other";
}

/** 工作区路径 → markdown 目标：encodeURI 后补 # 与 ?，外层用尖括号兼容空格与括号。 */
function markdownPathTarget(absolutePath) {
	return `<${
		encodeURI(String(absolutePath).replaceAll("\\", "/"))
			.replaceAll("#", "%23")
			.replaceAll("?", "%3F")
	}>`;
}

/** markdown 链接文字：反斜杠与方括号转义，避免破坏链接语法。 */
function markdownLinkText(name) {
	return String(name).replace(/[\\[\]]/g, "\\$&");
}

/* ------------------------------------------------------------------ 敏感路径黑名单 */

const BLOCKED_SEGMENT_NAMES = new Set(["env.md", "id_rsa", "id_ed25519", "id_ecdsa", "id_dsa"]);
const BLOCKED_SEGMENT_SUBSTRINGS = ["credentials"];
const BLOCKED_SEGMENT_EXTS = new Set([".pat", ".token", ".key", ".pem", ".p12", ".pfx"]);

function normalizeSegment(seg) {
	return String(seg).toLowerCase().replace(/[. ]+$/, "");
}

function isBlockedSegment(seg) {
	const raw = String(seg);
	if (raw === "" || raw === "." || raw === "..") return true;
	if (raw.startsWith(".")) return true;
	const norm = normalizeSegment(raw);
	if (norm === "") return true;
	if (norm.startsWith(".")) return true;
	if (BLOCKED_SEGMENT_NAMES.has(norm)) return true;
	for (const s of BLOCKED_SEGMENT_SUBSTRINGS) {
		if (norm.includes(s)) return true;
	}
	return BLOCKED_SEGMENT_EXTS.has(extname(norm));
}

function isBlockedPath(pathname) {
	return String(pathname)
		.split("/")
		.filter((seg) => seg !== "" && seg !== ".")
		.some(isBlockedSegment);
}

/* ------------------------------------------------------------------ 响应与格式化 */

function notFound(res, message = "not found") {
	res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
	res.end(message);
}

function forbidden(res, message) {
	res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
	res.end(message);
}

function escapeHtml(s) {
	return String(s)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

function formatSize(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	const units = ["KB", "MB", "GB", "TB"];
	let v = bytes / 1024;
	let i = 0;
	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i += 1;
	}
	return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[i]}`;
}

function formatTime(d) {
	const p = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ------------------------------------------------------------------ 路径解析 */

function toUrlPath(rel) {
	return String(rel).split(sep).join("/");
}

/**
 * Windows 文件系统路径比较大小写不敏感；POSIX 敏感。caseInsensitive 可显式注入供离线测试模拟 Windows。
 * 仅用于已 resolve/normalize 后的包含与相等比较；越界判定仍先 resolve/realpath（见 resolveReal）。
 */
function foldPath(p, caseInsensitive) {
	return caseInsensitive ? String(p).toLowerCase() : String(p);
}
export function pathEquals(a, b, { caseInsensitive = process.platform === "win32" } = {}) {
	return foldPath(a, caseInsensitive) === foldPath(b, caseInsensitive);
}
export function pathContains(root, candidate, { caseInsensitive = process.platform === "win32" } = {}) {
	const r = foldPath(root, caseInsensitive);
	const c = foldPath(candidate, caseInsensitive);
	const prefix = r.endsWith(sep) ? r : r + sep;
	return c === r || c.startsWith(prefix);
}

function encodePath(rel) {
	return String(rel)
		.split("/")
		.filter((s) => s !== "")
		.map((s) => encodeURIComponent(s))
		.join("/");
}

/**
 * 把 rel 解析到 root 下的真实路径，并做三重校验：
 *   1) resolve 字符串归一化后仍在 root 内（防 .. / 编码穿越）
 *   2) realpath 解开符号链接后仍在 root 内（防软链逃逸）
 *   3) realpath 后的真实相对路径再过一遍敏感黑名单（修 v0.2.0 的软链绕过）
 * 返回 { real, realRel } 或 { code, message }。
 */
export async function resolveReal(root, rel) {
	if (rel.includes("\0")) return { code: "bad-path", message: "invalid path" };
	const target = resolve(root, rel);
	if (!pathContains(root, target)) {
		return { code: "outside", message: "outside served root" };
	}
	let real;
	try {
		real = await realpath(target);
	} catch (error) {
		if (error?.code === "ENOENT") return { code: "missing", message: "not found" };
		throw error;
	}
	if (!pathContains(root, real)) {
		return { code: "outside", message: "outside served root" };
	}
	const realRel = toUrlPath(relative(root, real));
	if (isBlockedPath("/" + realRel)) {
		return { code: "blocked", message: "sensitive path" };
	}
	return { real, realRel };
}

/**
 * /public 的严格校验：在 resolveReal 之上，拒绝任何软链与硬链。
 * 软链判定用 realpath === resolve(root, rel)；任一中间目录或末级是软链都会不相等。
 */
export async function strictPublicTarget(publicRoot, rel) {
	const resolved = await resolveReal(publicRoot, rel);
	if (resolved.code) return resolved;
	const target = resolve(publicRoot, rel);
	// 软链判定保留：realpath 必须与 resolve 后的原路径相等（Windows 下仅大小写差异不算软链）。
	if (!pathEquals(resolved.real, target)) {
		return { code: "symlink", message: "symbolic links are not served from the public area" };
	}
	const info = await lstat(resolved.real);
	if (info.isSymbolicLink()) {
		return { code: "symlink", message: "symbolic links are not served from the public area" };
	}
	if (info.isFile() && info.nlink > 1) {
		return { code: "hardlink", message: "hard links are not served from the public area" };
	}
	if (!info.isFile() && !info.isDirectory()) {
		return { code: "not-file", message: "not a regular file or directory" };
	}
	return { ...resolved, info, target };
}

/* ------------------------------------------------------------------ 目录索引 */

function breadcrumbHtml(prefix, rel) {
	const segs = rel.split("/").filter(Boolean);
	let acc = prefix;
	let html = `<a href="${prefix}/">${escapeHtml(prefix)}</a>`;
	for (let i = 0; i < segs.length - 1; i += 1) {
		acc += `/${encodeURIComponent(segs[i])}`;
		html += ` / <a href="${acc}/">${escapeHtml(segs[i])}</a>`;
	}
	if (segs.length > 0) html += ` / ${escapeHtml(segs[segs.length - 1])}`;
	return html;
}

async function serveIndex(req, res, realDir, prefix, rel, strict) {
	const entries = await readdir(realDir, { withFileTypes: true });
	const visible = [];
	for (const ent of entries) {
		if (isBlockedSegment(ent.name)) continue;
		let info = null;
		try {
			info = await lstat(join(realDir, ent.name));
		} catch { /* stat 失败不阻塞列表 */ }
		if (strict && info !== null) {
			if (info.isSymbolicLink()) continue;
			if (info.isFile() && info.nlink > 1) continue;
		}
		visible.push({ ent, info });
	}
	visible.sort((a, b) => {
		const ad = a.ent.isDirectory() ? 0 : 1;
		const bd = b.ent.isDirectory() ? 0 : 1;
		return ad !== bd ? ad - bd : a.ent.name.localeCompare(b.ent.name, "zh-CN");
	});
	let rows = "";
	for (const { ent, info } of visible) {
		const isDir = ent.isDirectory();
		const href = `${encodeURIComponent(ent.name)}${isDir ? "/" : ""}`;
		let size = "—";
		let mtime = "—";
		if (info !== null) {
			size = info.isFile() ? formatSize(info.size) : "—";
			mtime = formatTime(info.mtime);
		}
		rows += `<tr><td class="n"><a href="${href}">${isDir ? "&#128193;" : "&#128196;"} ${escapeHtml(ent.name)}${isDir ? "/" : ""}</a></td><td class="s">${size}</td><td class="t">${mtime}</td></tr>`;
	}
	const bodyHtml = rows === ""
		? `<div class="empty">（空目录）</div>`
		: `<table><thead><tr><th class="n">名称</th><th class="s">大小</th><th class="t">修改时间</th></tr></thead><tbody>${rows}</tbody></table>`;
	const title = `${prefix}${rel === "" ? "/" : `/${rel}`}`;
	const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: #f6f7f9; color: #1a2332; font-family: -apple-system,"PingFang SC","Microsoft YaHei",sans-serif; }
  .card { max-width: 860px; margin: 0 auto; background: #fff; border-radius: 10px; box-shadow: 0 2px 12px rgba(0,0,0,.08); overflow: hidden; }
  .head { padding: 16px 20px; border-bottom: 1px solid #e8eaee; }
  .head h1 { margin: 0; font-size: 16px; font-weight: 600; }
  .crumb { font-size: 13px; color: #888; margin-top: 6px; word-break: break-all; }
  .crumb a { color: #4d6bfe; text-decoration: none; }
  .crumb a:hover { text-decoration: underline; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { padding: 8px 20px; border-top: 1px solid #f0f2f5; background: #fafbfc; color: #666; font-weight: 600; font-size: 12px; text-align: left; }
  td { padding: 9px 20px; border-top: 1px solid #f0f2f5; }
  td.n a { color: #1a2332; text-decoration: none; }
  td.n a:hover { color: #4d6bfe; text-decoration: underline; }
  th.s, td.s { width: 90px; text-align: right; font-variant-numeric: tabular-nums; color: #888; }
  th.t, td.t { width: 140px; color: #888; font-variant-numeric: tabular-nums; }
  .empty { padding: 40px 20px; text-align: center; color: #aaa; font-size: 14px; }
  .foot { padding: 10px 20px; border-top: 1px solid #e8eaee; color: #aaa; font-size: 12px; text-align: right; }
</style>
</head><body>
<div class="card">
  <div class="head">
    <h1>${escapeHtml(title)}</h1>
    <div class="crumb">${rel !== "" ? `<a href="../">&#11014; 上级目录</a> · ` : ""}${breadcrumbHtml(prefix, rel)}</div>
  </div>
  ${bodyHtml}
  <div class="foot">${escapeHtml(DEFAULT_PUBLIC_TITLE)}</div>
</div>
</body></html>`;
	const data = Buffer.from(html, "utf-8");
	res.writeHead(200, {
		"Content-Type": "text/html; charset=utf-8",
		"Content-Length": data.length,
		"Cache-Control": "no-store",
		"X-Content-Type-Options": "nosniff"
	});
	if (req.method === "HEAD") res.end();
	else res.end(data);
}

/* ------------------------------------------------------------------ HTTP 路由 */

/** 解析单段 Range（bytes=start-end / start- / -suffix）；返回 {start,end}、null（不处理）或 "unsatisfiable"。 */
function parseRange(header, size) {
	if (typeof header !== "string") return null;
	const raw = header.trim();
	if (!/^bytes=/i.test(raw)) return null;
	const spec = raw.slice(6).trim();
	if (spec === "" || spec.includes(",")) return null; // 空或多段：按无 Range 处理，回 200 全量
	const match = /^(\d*)-(\d*)$/.exec(spec);
	if (match === null) return "unsatisfiable";
	const [, first, last] = match;
	if (first === "" && last === "") return "unsatisfiable";
	if (first === "") {
		const suffix = Number(last);
		if (!Number.isSafeInteger(suffix) || suffix <= 0 || size === 0) return "unsatisfiable";
		return { start: Math.max(0, size - suffix), end: size - 1 };
	}
	const start = Number(first);
	if (!Number.isSafeInteger(start) || start >= size) return "unsatisfiable";
	let end = last === "" ? size - 1 : Number(last);
	if (!Number.isSafeInteger(end) || end < start) return "unsatisfiable";
	if (end >= size) end = size - 1;
	return { start, end };
}

/**
 * 下发单个文件：支持单段 Range（206/416）、HEAD、流式读取（不再把整件读入内存）。
 * 保留 no-store 与 nosniff；Content-Type 由后缀映射，未登记后缀回 application/octet-stream。
 */
async function serveFile(req, res, real, info) {
	const size = Number(info.size ?? 0);
	const headers = {
		"Content-Type": contentTypeFor(real),
		"Cache-Control": "no-store",
		"X-Content-Type-Options": "nosniff",
		"Accept-Ranges": "bytes"
	};
	const range = parseRange(req.headers?.range, size);
	if (range === "unsatisfiable") {
		res.writeHead(416, {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"Accept-Ranges": "bytes",
			"Content-Range": `bytes */${size}`
		});
		res.end();
		return;
	}
	let status = 200;
	let start = 0;
	let end = size - 1;
	if (range !== null) {
		status = 206;
		start = range.start;
		end = range.end;
		headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
	}
	const length = size === 0 ? 0 : end - start + 1;
	headers["Content-Length"] = String(length);
	res.writeHead(status, headers);
	if (req.method === "HEAD" || length === 0) {
		res.end();
		return;
	}
	const stream = createReadStream(real, { start, end });
	try {
		for await (const chunk of stream) {
			if (res.write(chunk) === false) await once(res, "drain");
		}
		res.end();
	} catch {
		try { stream.destroy(); } catch { /* 已关闭 */ }
		try { res.destroy(); } catch { /* 已关闭 */ }
	}
}

function makeHandler({ root, prefix, allowDir, strict }) {
	return async (req, res) => {
		try {
			if (req.method !== "GET" && req.method !== "HEAD") {
				res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
				res.end("method not allowed");
				return;
			}
			let pathname;
			let rawPath;
			try {
				rawPath = decodeURIComponent(String(req.url ?? "").split(/[?#]/, 1)[0]);
				pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
			} catch {
				res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
				res.end("bad request");
				return;
			}
			if (isBlockedPath(rawPath) || isBlockedPath(pathname)) {
				return forbidden(res, "forbidden: sensitive path");
			}
			if (pathname === prefix) {
				res.writeHead(301, { Location: `${prefix}/` });
				res.end();
				return;
			}
			if (!pathname.startsWith(`${prefix}/`)) return notFound(res);
			const rel = pathname.slice(prefix.length + 1);
			const resolved = strict
				? await strictPublicTarget(root, rel)
				: await resolveReal(root, rel);
			if (resolved.code === "blocked") return forbidden(res, "forbidden: sensitive path");
			if (resolved.code === "outside") return forbidden(res, "forbidden: outside served root");
			if (resolved.code === "missing") return notFound(res);
			if (resolved.code === "symlink" || resolved.code === "hardlink") {
				return forbidden(res, `forbidden: ${resolved.message}`);
			}
			if (resolved.code) return forbidden(res, `forbidden: ${resolved.message}`);
			const info = resolved.info ?? await stat(resolved.real);
			if (info.isFile()) {
				await serveFile(req, res, resolved.real, info);
				return;
			}
			if (info.isDirectory() && allowDir) {
				await serveIndex(req, res, resolved.real, prefix, rel, strict);
				return;
			}
			return notFound(res, "not a file");
		} catch (error) {
			if (error?.code === "ENOENT") return notFound(res);
			res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
			res.end(String(error?.message ?? error));
		}
	};
}

/* ------------------------------------------------------------------ 设置与 origin */

function dshHome() {
	return resolve(process.env.DSH_HOME || join(homedir(), ".dsh"));
}

const settingsDir = join(dshHome(), "fileserve");
const settingsFile = join(settingsDir, "settings.json");

/** 左栏常驻入口等界面状态：ui.sidebarEntry（默认隐藏，计划书 d.3）。 */
const uiDefault = () => ({ sidebarEntry: false });
/** 正文内联图片上限（字节）：默认与宿主 /api/file 的 50 MiB 上限对齐；0 = 一律不内联。 */
const DEFAULT_MAX_INLINE_BYTES = 50 * 1024 * 1024;
function normalizeMaxInlineBytes(value) {
	const n = Number(value);
	return Number.isSafeInteger(n) && n >= 0 && n <= 1024 * 1024 * 1024 ? n : null;
}
let state = { origin: "", originSource: "auto", ui: uiDefault(), maxInlineBytes: DEFAULT_MAX_INLINE_BYTES };

function normalizeOrigin(value) {
	const raw = String(value ?? "").trim();
	if (raw === "") return "";
	let url;
	try {
		url = new URL(raw);
	} catch {
		return null;
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") return null;
	return `${url.protocol}//${url.host}`;
}

/** 回环/无意义主机名（自动同步永不采纳；手动保存允许，供本机/桌面壳用途）。 */
function isLoopbackHostname(hostname) {
	const host = String(hostname ?? "").trim().toLowerCase().replace(/^\[|\]$/g, "");
	if (host === "" || host === "0.0.0.0" || host === "::") return true;
	if (host === "localhost" || host.endsWith(".localhost")) return true;
	if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
	if (host === "::1" || host === "0:0:0:0:0:0:0:1") return true;
	return false;
}

function originHostname(origin) {
	try {
		return new URL(origin).hostname;
	} catch {
		return "";
	}
}

function isLoopbackOrigin(origin) {
	return Boolean(origin) && isLoopbackHostname(originHostname(origin));
}

/** 私网/链路本地主机名：用于「不让已配置的公网基址被自动降级成内网地址」。 */
function isPrivateHostname(hostname) {
	const host = String(hostname ?? "").trim().toLowerCase().replace(/^\[|\]$/g, "");
	if (host === "") return false;
	if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
	if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
	if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
	if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
	if (/^f[cd][0-9a-f]{2}:/.test(host)) return true;
	return false;
}

function isPrivateOrigin(origin) {
	return Boolean(origin) && isPrivateHostname(originHostname(origin));
}

/** 载入状态时丢弃的脏值说明（0.4.4 及更早：任意页面把 location.origin 自动写成全局基址）。 */
let originNote = "";

async function loadState() {
	originNote = "";
	try {
		const raw = await readFile(settingsFile, "utf8");
		const parsed = JSON.parse(raw);
		const origin = normalizeOrigin(parsed?.origin);
		if (origin === null) return;
		const originSource = parsed?.originSource === "manual" ? "manual" : "auto";
		const dropAutoLoopback = originSource === "auto" && isLoopbackOrigin(origin);
		const maxInlineBytes = normalizeMaxInlineBytes(parsed?.maxInlineBytes);
		state = {
			origin: dropAutoLoopback ? "" : origin,
			originSource,
			ui: { sidebarEntry: parsed?.ui?.sidebarEntry === true },
			maxInlineBytes: maxInlineBytes === null ? DEFAULT_MAX_INLINE_BYTES : maxInlineBytes
		};
		if (dropAutoLoopback) {
			originNote = `历史自动写入的回环基址 ${origin} 已忽略（自动模式不采纳回环地址；本机用途请手动保存）`;
		}
	} catch { /* 缺失/损坏 ⇒ 默认 */ }
}

async function saveState() {
	try {
		await mkdir(settingsDir, { recursive: true, mode: 0o700 });
		const tmp = join(settingsDir, `.settings.${process.pid}.${Date.now()}.tmp`);
		await writeFile(tmp, JSON.stringify({ schema: 1, ...state, updatedAt: new Date().toISOString() }, null, "\t") + "\n", { mode: 0o600 });
		await rename(tmp, settingsFile);
	} catch { /* 状态写入失败不阻塞服务；页面上会显示 origin 为空 */ }
}

function effectiveOrigin() {
	return state.origin || "";
}

/* ------------------------------------------------------------------ 链接解析（HTTP API 与工具共用） */

class LinkError extends Error {
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

async function scanPublic(publicRoot, strict) {
	let entries;
	try {
		entries = await readdir(publicRoot, { withFileTypes: true });
	} catch {
		return { count: 0, recent: [] };
	}
	const files = [];
	for (const ent of entries) {
		if (isBlockedSegment(ent.name)) continue;
		let info = null;
		try {
			info = await lstat(join(publicRoot, ent.name));
		} catch { continue; }
		if (strict) {
			if (info.isSymbolicLink()) continue;
			if (info.isFile() && info.nlink > 1) continue;
		}
		if (!info.isFile() && !info.isDirectory()) continue;
		files.push({
			name: ent.name,
			path: `public/${ent.name}${info.isDirectory() ? "/" : ""}`,
			size: info.isFile() ? info.size : 0,
			mtime: info.mtime.getTime(),
			directory: info.isDirectory()
		});
	}
	files.sort((a, b) => b.mtime - a.mtime);
	return {
		count: files.length,
		recent: files.slice(0, 6).map((f) => ({
			name: f.name,
			path: f.path,
			size: f.size,
			mtime: f.mtime,
			directory: f.directory
		}))
	};
}

/**
 * 校验一个路径并返回链接。
 * @param {{root:string, publicRoot:string, strictPublic:boolean}} cfg
 * @param {{path?:unknown, public?:unknown}} input
 */
export async function resolveLink(cfg, input) {
	const raw = String(input?.path ?? "").trim();
	if (raw === "") throw new LinkError("bad-request", "请输入文件路径");
	if (raw.split(/[\\/]/).some((seg) => seg === "..")) {
		throw new LinkError("bad-request", "路径不能包含 ..");
	}
	if (raw.includes("\0")) throw new LinkError("bad-request", "路径非法");
	const wantPublic = input?.public === true;
	const servedRoot = wantPublic ? cfg.publicRoot : cfg.root;
	const abs = resolve(isAbsolute(raw) ? raw : join(cfg.root, raw));
	if (!pathContains(cfg.root, abs)) {
		throw new LinkError("outside", "路径不在服务工作区内");
	}
	const rel = toUrlPath(relative(cfg.root, abs));
	if (isBlockedPath("/" + rel)) throw new LinkError("blocked", "敏感路径，拒绝生成");

	let resolved;
	if (wantPublic) {
		if (!pathContains(cfg.publicRoot, abs)) {
			throw new LinkError("public-only", "公链只服务工作区根目录 public/ 下的文件；先把文件放到 public/ 或改用私链");
		}
		const relPublic = toUrlPath(relative(cfg.publicRoot, abs));
		resolved = cfg.strictPublic
			? await strictPublicTarget(cfg.publicRoot, relPublic)
			: await resolveReal(cfg.publicRoot, relPublic);
	} else {
		resolved = await resolveReal(cfg.root, rel);
	}
	if (resolved.code === "missing") throw new LinkError("not-found", "文件不存在");
	if (resolved.code === "blocked") throw new LinkError("blocked", "敏感路径，拒绝生成");
	if (resolved.code === "outside") throw new LinkError("outside", "路径不在服务工作区内");
	if (resolved.code === "symlink" || resolved.code === "hardlink") {
		throw new LinkError(resolved.code, wantPublic ? "公链拒绝软链/硬链" : resolved.message);
	}
	if (resolved.code) throw new LinkError("bad-request", resolved.message);

	const info = resolved.info ?? await stat(resolved.real);
	if (info.isDirectory() && !wantPublic) {
		throw new LinkError("directory", "私链不提供目录页；请指定文件，或改用公链");
	}
	if (!info.isFile() && !info.isDirectory()) {
		throw new LinkError("not-file", "不是普通文件");
	}
	const isDirectory = info.isDirectory();
	const relPublic = wantPublic ? toUrlPath(relative(cfg.publicRoot, abs)) : "";
	const urlPath = wantPublic
		? `/public/${isDirectory ? encodePath(relPublic) + (relPublic ? "/" : "") : encodePath(relPublic)}`
		: `/files/${encodePath(rel)}`;
	const origin = effectiveOrigin();
	const externalUrl = origin ? origin + urlPath : "";
	// 正文链接两种（0.7.0 起）：目录仍走自有 scheme（打开索引页）；文件走工作区路径引用。
	// 图片（浏览器可解码且不超过 maxInlineBytes）用图片语法内联，其余用文件卡；路径引用由宿主按
	// 当前页面基址与工作区解析，不含任何部署方地址。externalUrl 仅供卡片打开/复制。
	const link = `${LINK_SCHEME}://${urlPath.replace(/^\//, "")}`;
	const displayName = isDirectory ? (basename(relPublic || cfg.publicRoot) || "public") : basename(abs);
	const linkName = markdownLinkText(displayName);
	const kind = isDirectory ? "directory" : kindFor(abs);
	const fileSize = info.isFile() ? Number(info.size ?? 0) : 0;
	const inline = !isDirectory
		&& INLINE_IMAGE_EXTS.has(extname(abs).toLowerCase())
		&& state.maxInlineBytes !== 0
		&& fileSize <= state.maxInlineBytes;
	const markdown = isDirectory
		? `[${linkName}](${link})`
		: `${inline ? "!" : ""}[${linkName}](${markdownPathTarget(resolved.real)})`;
	return {
		url: urlPath,
		link,
		externalUrl,
		markdown,
		kind,
		inline,
		path: toUrlPath(rel),
		absolutePath: resolved.real,
		mode: wantPublic ? "public" : "files",
		name: displayName,
		size: info.isFile() ? info.size : 0,
		contentType: isDirectory ? "text/html; charset=utf-8" : contentTypeFor(abs),
		directory: isDirectory
	};
}

/* ------------------------------------------------------------------ 目录浏览（插件页取链器） */

/**
 * 插件页「取链接」的文件浏览器数据：列目录、分私链/公链两个根。
 * 私链根 = 服务根；公链根 = public 根。路径一律返回 workspace 相对路径，
 * 这样页面直接把它填进取链器即可（公链路径形如 public/xxx）。
 */
export async function listDirectory(cfg, input) {
	const wantPublic = input?.public === true;
	const baseRoot = wantPublic ? cfg.publicRoot : cfg.root;
	const raw = String(input?.path ?? "").trim();
	if (raw.split(/[\\/]/).some((seg) => seg === "..")) {
		throw new LinkError("bad-request", "路径不能包含 ..");
	}
	const abs = raw === "" ? baseRoot : resolve(isAbsolute(raw) ? raw : join(cfg.root, raw));
	if (!pathContains(cfg.root, abs)) {
		throw new LinkError("outside", "路径不在服务工作区内");
	}
	if (wantPublic && !pathContains(cfg.publicRoot, abs)) {
		throw new LinkError("public-only", "公链只服务 public/ 下的目录");
	}
	const relBase = toUrlPath(relative(baseRoot, abs));
	const resolved = wantPublic
		? await strictPublicTarget(cfg.publicRoot, relBase)
		: await resolveReal(cfg.root, toUrlPath(relative(cfg.root, abs)));
	if (resolved.code === "missing") throw new LinkError("not-found", "目录不存在");
	if (resolved.code === "blocked") throw new LinkError("blocked", "敏感路径，拒绝访问");
	if (resolved.code === "outside") throw new LinkError("outside", "路径不在服务工作区内");
	if (resolved.code === "symlink" || resolved.code === "hardlink") {
		throw new LinkError(resolved.code, wantPublic ? "公链拒绝软链/硬链" : resolved.message);
	}
	if (resolved.code) throw new LinkError("bad-request", resolved.message);
	const info = resolved.info ?? await stat(resolved.real);
	if (!info.isDirectory()) throw new LinkError("not-directory", "不是目录");
	const rootRel = toUrlPath(relative(cfg.root, baseRoot));
	const current = toUrlPath(relative(cfg.root, resolved.real));
	const parent = current === rootRel ? "" : (() => {
		const p = dirname(current);
		return p === "." || p === "" ? "" : p;
	})();
	const entries = [];
	let dirents;
	try {
		dirents = await readdir(resolved.real, { withFileTypes: true });
	} catch {
		throw new LinkError("not-found", "目录不可读");
	}
	for (const ent of dirents) {
		if (isBlockedSegment(ent.name)) continue;
		const entryAbs = join(resolved.real, ent.name);
		let entryInfo;
		try {
			entryInfo = await lstat(entryAbs);
		} catch { continue; }
		if (wantPublic) {
			if (entryInfo.isSymbolicLink()) continue;
			if (entryInfo.isFile() && entryInfo.nlink > 1) continue;
		} else {
			const entryResolved = await resolveReal(cfg.root, toUrlPath(relative(cfg.root, entryAbs)));
			if (entryResolved.code) continue;
		}
		if (!entryInfo.isFile() && !entryInfo.isDirectory()) continue;
		const entryPath = toUrlPath(relative(cfg.root, entryAbs));
		entries.push({
			name: ent.name,
			path: entryPath,
			directory: entryInfo.isDirectory(),
			size: entryInfo.isFile() ? entryInfo.size : 0,
			mtime: entryInfo.mtime.getTime()
		});
	}
	entries.sort((a, b) => {
		if (a.directory !== b.directory) return a.directory ? -1 : 1;
		return a.name.localeCompare(b.name, "zh-CN");
	});
	return { mode: wantPublic ? "public" : "files", root: rootRel, current, parent, entries };
}

/* ------------------------------------------------------------------ 宿主 API（/api/fileserve/*） */

function makeEnvelopeFetch(endpoint, handler, prefix) {
	const reply = (rpcId, result) => new Response(JSON.stringify({ type: "server-response", rpcId, result }), {
		status: 200,
		headers: { "content-type": "application/json", "cache-control": "no-store" }
	});
	return async function fetchHandler(request) {
		let body;
		try {
			body = await request.json();
		} catch {
			return reply("invalid", { ok: false, error: { code: "bad-request", message: "body is not JSON" } });
		}
		const rpcId = typeof body?.rpcId === "string" ? body.rpcId : "invalid";
		if (body?.type !== "client-request") {
			return reply(rpcId, { ok: false, error: { code: "bad-request", message: "not a client-request" } });
		}
		const methodRaw = typeof body.method === "string" ? body.method : "";
		const methodOk = methodRaw === endpoint || methodRaw === `${prefix}/${endpoint}`;
		if (!methodOk) {
			return reply(rpcId, { ok: false, error: { code: "bad-request", message: `method ${JSON.stringify(methodRaw)} does not match endpoint ${JSON.stringify(endpoint)}` } });
		}
		try {
			return reply(rpcId, await handler(endpoint, body.payload, request.signal));
		} catch (error) {
			return reply(rpcId, { ok: false, error: { code: "internal", message: String(error?.message ?? error) } });
		}
	};
}

async function buildStatus(clientOrigin, syncRequested) {
	// 基址唯一真源：status 默认只读；只有配置面显式带 syncOrigin:true 才允许自动采纳。
	// 自动采纳三条硬规则：① 手动模式不覆盖；② 回环地址（127.x/localhost/[::1]）永不采纳；
	// ③ 已配置公网基址时不被自动降级成私网地址。主观来源在插件页，agent 工具只读。
	const sync = { requested: syncRequested === true, applied: false, ignored: "", origin: "" };
	if (sync.requested) {
		const candidate = normalizeOrigin(clientOrigin);
		sync.origin = candidate === null ? "" : candidate;
		if (state.originSource !== "auto") sync.ignored = "manual";
		else if (candidate === null) sync.ignored = "invalid";
		else if (candidate === "") sync.ignored = "empty";
		else if (isLoopbackOrigin(candidate)) sync.ignored = "loopback";
		else if (state.origin && !isLoopbackOrigin(state.origin) && !isPrivateOrigin(state.origin) && isPrivateOrigin(candidate)) sync.ignored = "private-downgrade";
		else if (state.origin !== candidate) {
			state = { ...state, origin: candidate };
			sync.applied = true;
			await saveState();
		}
	}
	const publicInfo = await scanPublic(publicRoot, true);
	return {
		version: VERSION,
		packageVersion: versionCheck.pkgVersion,
		versionConsistent: versionCheck.consistent,
		root,
		publicRoot,
		origin: effectiveOrigin(),
		originSource: state.originSource,
		originSync: sync,
		originSanitized: originNote,
		ui: { sidebarEntry: state.ui?.sidebarEntry === true },
		maxInlineBytes: state.maxInlineBytes,
		defaultMaxInlineBytes: DEFAULT_MAX_INLINE_BYTES,
		strictPublic: true,
		routes: { files: routes.files, public: routes.public },
		api: { registered: apiRegistered },
		tool: { registered: toolRegistered, name: "fileserve" },
		publicCount: publicInfo.count,
		publicRecent: publicInfo.recent,
		sample: { url: "/public/", label: "公开区索引页" }
	};
}

function dispatchApi(endpoint, payload) {
	if (endpoint === "status") return buildStatus(payload?.origin, payload?.syncOrigin === true).then((value) => ({ ok: true, value }));
	if (endpoint === "resolve") {
		return resolveLink({ root, publicRoot, strictPublic: true }, payload ?? {})
			.then((value) => ({ ok: true, value }))
			.catch((error) => ({ ok: false, error: { code: error?.code ?? "resolve-failed", message: String(error?.message ?? error) } }));
	}
	if (endpoint === "list") {
		return listDirectory({ root, publicRoot, strictPublic: true }, payload ?? {})
			.then((value) => ({ ok: true, value }))
			.catch((error) => ({ ok: false, error: { code: error?.code ?? "list-failed", message: String(error?.message ?? error) } }));
	}
	if (endpoint === "set") {
		// 三类写入：origin（原行为）、ui.sidebarEntry（左栏入口显隐）、maxInlineBytes（正文内联图片上限）；缺省字段不改
		const hasOrigin = payload && Object.prototype.hasOwnProperty.call(payload, "origin");
		const hasUi = payload && payload.ui && typeof payload.ui === "object";
		const hasLimit = payload && Object.prototype.hasOwnProperty.call(payload, "maxInlineBytes");
		if (!hasOrigin && !hasUi && !hasLimit) return Promise.resolve({ ok: false, error: { code: "bad-request", message: "没有可保存的字段" } });
		const next = { ...state };
		let originIgnored = "";
		if (hasUi) {
			const ui = {};
			for (const [k, v] of Object.entries(payload.ui)) {
				if (k !== "sidebarEntry") return Promise.resolve({ ok: false, error: { code: "bad-request", message: `未知字段 ui.${k}` } });
				if (typeof v !== "boolean") return Promise.resolve({ ok: false, error: { code: "bad-request", message: "ui.sidebarEntry 必须是布尔值" } });
				ui.sidebarEntry = v;
			}
			if (!Object.keys(ui).length) return Promise.resolve({ ok: false, error: { code: "bad-request", message: "ui 没有可保存的字段" } });
			next.ui = { ...next.ui, ...ui };
		}
		if (hasLimit) {
			const n = normalizeMaxInlineBytes(payload.maxInlineBytes);
			if (n === null) return Promise.resolve({ ok: false, error: { code: "bad-request", message: "maxInlineBytes 必须是 0 到 1073741824 之间的整数（字节；0 = 不内联）" } });
			next.maxInlineBytes = n;
		}
		if (hasOrigin) {
			const source = payload?.source === "manual" ? "manual" : "auto";
			const origin = normalizeOrigin(payload?.origin);
			if (origin === null) return Promise.resolve({ ok: false, error: { code: "bad-request", message: "origin 必须是 http(s) 地址" } });
			if (source === "manual" && origin === "") return Promise.resolve({ ok: false, error: { code: "bad-request", message: "手动模式需要非空 origin" } });
			// 自动模式的显式保存与自动同步同口径：回环地址不写入（手动保存则保留，供本机/桌面壳用途）。
			if (source === "auto" && origin && isLoopbackOrigin(origin)) {
				next.origin = "";
				originIgnored = "loopback";
			} else {
				next.origin = source === "auto" ? origin || "" : origin;
			}
			next.originSource = source;
			originNote = "";
		}
		state = next;
		return saveState().then(() => buildStatus("")).then((value) => {
			if (originIgnored) value.originIgnored = originIgnored;
			return { ok: true, value };
		});
	}
	return Promise.resolve({ ok: false, error: { code: "not-found", message: `unknown endpoint ${endpoint}` } });
}

let apiRegistered = 0;
function registerApi(ctx) {
	try {
		const register = ctx.connection?.fetch?.register;
		if (typeof register !== "function") return 0;
		let ok = 0;
		for (const endpoint of ["status", "resolve", "list", "set"]) {
			try {
				register({
					path: `/api/fileserve/${endpoint}`,
					methods: ["POST"],
					requestBody: "buffered",
					fetch: makeEnvelopeFetch(endpoint, dispatchApi, "fileserve")
				});
				ok += 1;
			} catch { /* 已注册/HMR 重复 ⇒ 跳过 */ }
		}
		return ok;
	} catch {
		return 0;
	}
}

/* ------------------------------------------------------------------ agent 工具 */

/**
 * 加载 defineTool：生产走宿主包；测试环境（DSH_FILESERVE_TEST=1）允许注入桩，
 * 这样桩测试不需要在工作区目录下解析宿主包。
 */
async function loadDefineTool() {
	if (process.env.DSH_FILESERVE_TEST === "1" && typeof globalThis.__DSH_FILESERVE_DEFINETOOL__ === "function") {
		return globalThis.__DSH_FILESERVE_DEFINETOOL__();
	}
	const mod = await import("@deepseek-ai/dsh-tools");
	return mod.defineTool;
}

let toolRegistered = false;
function registerTool(ctx) {
	if (typeof ctx.inject !== "function") return;
	try {
		ctx.inject(["tools"], async (child) => {
			let defineTool;
			try {
				defineTool = await loadDefineTool();
			} catch {
				return;
			}
			try {
				child.tools.register(defineTool({
					name: "fileserve",
					description: "为工作区文件生成可直接放进回复正文的查看引用（不要自己拼接 /files 链接）。返回的 markdown 用工作区路径引用：浏览器可解码且在 maxInlineBytes 内的图片给内联图片语法，其余给文件卡（点击由宿主打开右侧预览）；路径引用不含任何部署方地址，换域名、桌面壳或迁移后端都跟随当前页面解析。public=true 仅适用于 <root>/public/ 下的文件；外链分享仍用卡片「打开/复制」（按当前基址实时解析）。externalUrl 只是调用时点的绝对地址，仅供卡片兜底，不要写进正文。",
					parameters: {
						path: { type: "string", required: true, description: "文件路径：绝对路径，或相对服务工作区根（不是会话 cwd）的路径" },
						public: { type: "boolean", description: "true = 生成免登录公链；仅限工作区 public/ 下的文件" },
						description: { type: "string", description: "可选：一句话说明这个文件是什么" }
					},
					output: {
						schema: {
							type: "object",
							additionalProperties: false,
							properties: {
								url: { type: "string", required: true },
								link: { type: "string", required: true },
								externalUrl: { type: "string", required: true },
								markdown: { type: "string", required: true },
								kind: { type: "string", required: true },
								inline: { type: "boolean", required: true },
								path: { type: "string", required: true },
								absolutePath: { type: "string", required: true },
								mode: { type: "string", required: true },
								name: { type: "string", required: true },
								size: { type: "integer", required: true },
								contentType: { type: "string", required: true },
								directory: { type: "boolean", required: true }
							}
						},
						render: (_args, value) => [{
							type: "text",
							text: `${value.markdown}\n\n相对路径：${value.url}\n（正文请原样使用上面的 markdown：文件走工作区路径引用，图片按类型内联；外链分享用卡片「复制」按当前基址生成）`
						}],
						presentationMeta: (_args, value) => ({
							url: value.url,
							link: value.link,
							externalUrl: value.externalUrl,
							markdown: value.markdown,
							kind: value.kind,
							inline: value.inline,
							path: value.path,
							absolutePath: value.absolutePath,
							mode: value.mode,
							name: value.name,
							size: value.size,
							contentType: value.contentType,
							directory: value.directory
						})
					},
					async execute(args) {
						try {
							return await resolveLink({ root, publicRoot, strictPublic: true }, args);
						} catch (error) {
							throw new Error(String(error?.message ?? error));
						}
					},
					presentCall: (args) => ({
						card: "generic",
						title: "生成文件查看链接",
						kind: "read",
						rawInput: { path: args.path, public: args.public === true }
					})
				}));
				toolRegistered = true;
			} catch { /* tools 服务不可用/工具重复 ⇒ 页面显示未注册 */ }
		});
	} catch { /* ctx.inject 不可用 ⇒ 无工具 */ }
}

/* ------------------------------------------------------------------ 宿主能力上报（host-compat 可选） */

/** 版本一致性自检（一次）：读本包 package.json，与包内 VERSION 常量比对；失败不 throw。
 * 背景：0.3.1 曾因包内 VERSION 常量仍是 0.3.0、与 package.json 0.3.1 不一致，导致能力分片版本读数错误
 * （遗留 133/136）。本自检每次 apply 现读 package.json 比对，不一致 ⇒ 日志 warn + 状态 API 暴露 + 能力上报如实降级。 */
async function checkVersionConsistency(ctx) {
	try {
		const raw = await readFile(new URL("../package.json", import.meta.url), "utf8");
		const pkgVersion = String(JSON.parse(raw)?.version ?? "");
		versionCheck.checked = true;
		versionCheck.pkgVersion = pkgVersion;
		versionCheck.consistent = pkgVersion !== "" && pkgVersion === VERSION;
		if (!versionCheck.consistent) {
			versionCheck.reason = `包内 VERSION=${VERSION} 与 package.json version=${pkgVersion || "(空)"} 不一致`;
			try { ctx.logger?.warn?.(`fileserve 版本一致性自检失败：${versionCheck.reason}`); } catch { /* logger 不可用 */ }
		}
	} catch (error) {
		versionCheck.checked = true;
		versionCheck.consistent = false;
		versionCheck.reason = `package.json 读取失败：${String(error?.message ?? error)}`;
		try { ctx.logger?.warn?.(`fileserve 版本一致性自检失败：${versionCheck.reason}`); } catch { /* logger 不可用 */ }
	}
}

function reportCompat(ctx) {
	if (process.env.DSH_FILESERVE_TEST === "1") return;
	void (async () => {
		try {
			const seams = await import("@ericality/dsh-host-compat/seams");
			const hc = await import("@ericality/dsh-host-compat");
			const result = seams.probe(COMPAT_REQUIRES, COMPAT_ID, VERSION, ctx);
			const selfCheckNote = versionCheck.consistent
				? ""
				: `版本一致性自检失败：${versionCheck.reason || "未取证"}`;
			hc.report({
				...result,
				state: versionCheck.consistent ? result.state : "DEGRADED",
				id: COMPAT_ID,
				version: VERSION,
				note: selfCheckNote ? `${COMPAT_BASE_NOTE}；${selfCheckNote}` : COMPAT_BASE_NOTE
			});
		} catch { /* 未安装 host-compat ⇒ 不参与面板 */ }
	})();
}

/* ------------------------------------------------------------------ 插件入口 */

let root = "";
let publicRoot = "";
const routes = { files: false, public: false };

export async function apply(ctx) {
	root = resolve(process.env.DSH_FILESERVE_ROOT || process.cwd());
	// root 先 realpath，与 resolveReal/strictPublicTarget 的 realpath 结果同口径（Windows 大小写/软链/8.3 短名）。
	try { root = await realpath(root); } catch { /* 保持 resolve 结果，后续按原路径报错 */ }
	publicRoot = resolve(root, PUBLIC_DIR_NAME);
	try {
		await mkdir(publicRoot, { recursive: true });
	} catch { /* 目录缺失时 /public 自然 404 */ }
	try { publicRoot = await realpath(publicRoot); } catch { /* 同上 */ }
	await loadState();
	await checkVersionConsistency(ctx);
	if (originNote) {
		try { ctx.logger?.warn?.(`fileserve ${VERSION}: ${originNote}`); } catch { /* logger 不可用 */ }
	}

	try {
		ctx.effect(() => ctx.webServer.register({
			kind: "prefix",
			path: "/files",
			handler: makeHandler({ root, prefix: "/files", allowDir: false, strict: false })
		}));
		routes.files = true;
	} catch { routes.files = false; }

	try {
		ctx.effect(() => ctx.webServer.register({
			kind: "prefix",
			path: "/public",
			handler: makeHandler({ root: publicRoot, prefix: "/public", allowDir: true, strict: true })
		}));
		routes.public = true;
	} catch { routes.public = false; }

	apiRegistered = registerApi(ctx);
	registerTool(ctx);
	reportCompat(ctx);

	try {
		ctx.logger?.info?.(`fileserve ${VERSION}: root=${root} routes=/files:${routes.files}/public:${routes.public} api=${apiRegistered} pkg.version=${versionCheck.pkgVersion || "?"} versionConsistent=${versionCheck.consistent}`);
	} catch { /* logger 不可用 */ }
}
