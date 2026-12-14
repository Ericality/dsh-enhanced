// dsh-mesh-panel · 来源与反向代理头解析（纯函数；供监听准入、手机访问与离线探针复用）
// 设计：plugins/dsh-mesh-panel 手册「公开入口与反代识别」节；口径见 docs/待办/2026-12-14-多端互联公开入口加固与设备备注名-方案.md
// 关键取舍：
// - 只在来源 socket 是私有/回环地址时才信任透传头（反代通常同机或同局域网），公网直连一律以 socket 地址为准，
//   避免公网请求伪造 X-Forwarded-For 把自己伪装成内网；
// - X-Forwarded-For 取最右一项（紧邻反代的那一跳才是真实客户端；左侧可被客户端伪造）；
// - CF-Connecting-IP 优先（Cloudflare Tunnel/代理场景），其次 X-Forwarded-For 最右，再次 X-Real-IP。
import { isPrivateIp, normalizeIp } from "./lan-access.js";
import net from "node:net";

/** 取逗号分隔头里最后一个合法 IP（X-Forwarded-For 由反代追加在右侧）。 */
export function lastIpInHeader(raw) {
	const parts = String(raw || "").split(",");
	for (let i = parts.length - 1; i >= 0; i -= 1) {
		const ip = normalizeIp(parts[i]);
		if (ip) return ip;
	}
	return "";
}

function headerValue(headers, name) {
	if (!headers || typeof headers !== "object") return "";
	const key = String(name || "").toLowerCase();
	const raw = headers[key];
	if (Array.isArray(raw)) return raw.join(",");
	return raw === undefined || raw === null ? "" : String(raw);
}

/**
 * 解析一次请求的真实客户端地址。
 * @param {string} socketIp TCP 对端地址（req.socket.remoteAddress）
 * @param {object} headers 请求头（小写键）
 * @param {{trustProxyHeaders?: boolean}} [opts] trustProxyHeaders=false 时完全不用透传头
 * @returns {{socketIp:string, clientIp:string, viaProxy:boolean, proxyIp:string, publicSource:boolean, header:string}}
 */
export function resolveClient(socketIp, headers, opts = {}) {
	const sock = normalizeIp(socketIp);
	const trustProxyHeaders = opts.trustProxyHeaders !== false;
	const trustedSource = Boolean(sock) && isPrivateIp(sock);
	let clientIp = sock;
	let viaProxy = false;
	let proxyIp = "";
	let header = "";
	if (trustProxyHeaders && trustedSource) {
		const cf = normalizeIp(headerValue(headers, "cf-connecting-ip"));
		const xff = lastIpInHeader(headerValue(headers, "x-forwarded-for"));
		const xri = normalizeIp(headerValue(headers, "x-real-ip"));
		const candidate = cf || xff || xri;
		if (candidate) {
			proxyIp = sock;
			clientIp = candidate;
			viaProxy = true;
			header = cf ? "cf-connecting-ip" : (xff ? "x-forwarded-for" : "x-real-ip");
		}
	}
	return {
		socketIp: sock,
		clientIp,
		viaProxy,
		proxyIp,
		publicSource: Boolean(clientIp) && !isPrivateIp(clientIp),
		header,
	};
}

/** 供需要“是否公网来源”单判定的调用点使用。 */
export function isPublicSource(info) {
	return Boolean(info && info.publicSource);
}

/**
 * 推导手机二维码“对外地址”的 origin（0.7.0 同时修正端口语义）。
 * 规则：
 * - 显式写了端口（含 :443 / :80）：按写的端口，URL 默认端口由浏览器省略；
 * - 没写端口且主机是 IP：补监听端口（旧行为，直连场景）；
 * - 没写端口且主机是域名：按标准端口（https 443 / http 80），供反向代理 / Cloudflare Tunnel 使用。
 * @param {string} raw 用户填写的对外地址
 * @param {{listenerPort?:number, listenerProtocol?:string}} [opts]
 * @returns {{origin:string, mode:"explicit"|"listener"|"standard", explicitPort:number|null}|null}
 */
export function deriveLanBase(raw, opts = {}) {
	const text = String(raw === undefined || raw === null ? "" : raw).trim();
	if (!text) return null;
	const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
	let url;
	try { url = new URL(withScheme); } catch { return null; }
	if (url.protocol !== "http:" && url.protocol !== "https:") return null;
	if (!url.hostname) return null;
	const explicit = /^[a-z][a-z0-9+.-]*:\/\/(?:\[[^\]]+\]|[^/:?#]+):(\d{1,5})(?:[/?#]|$)/i.exec(withScheme);
	const listenerPort = Number(opts.listenerPort) > 0 ? Number(opts.listenerPort) : 0;
	if (explicit) {
		const p = Number(explicit[1]);
		if (!(Number.isInteger(p) && p > 0 && p < 65536)) return null;
		const isDefault = (url.protocol === "https:" && p === 443) || (url.protocol === "http:" && p === 80);
		if (!isDefault) url.port = String(p);
		return { origin: url.origin, mode: "explicit", explicitPort: p };
	}
	if (url.port) return { origin: url.origin, mode: "explicit", explicitPort: Number(url.port) };
	const host = url.hostname.replace(/^\[|\]$/g, "");
	if (net.isIP(host)) {
		if (listenerPort) url.port = String(listenerPort);
		return { origin: url.origin, mode: "listener", explicitPort: listenerPort || null };
	}
	return { origin: url.origin, mode: "standard", explicitPort: null };
}
