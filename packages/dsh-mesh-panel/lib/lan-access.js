// dsh-mesh-panel · 手机局域网访问的纯逻辑层（令牌、会话、IP 判定、cookie 签名）
// 设计见 docs/任务记录/2026-12-06-缺横幅提醒美化与手机局域网访问设计.md#c
// 本文件不碰网络、不碰宿主；二维码/票据仍在内存，会话可经 opts.sessionStore 落 SQLite（0.7.3），
// 无 sessionStore 时退回仅内存，便于离线测试。
import crypto from "node:crypto";
import net from "node:net";

/** 规范化来源地址：去掉 IPv4 映射前缀与 zone id；非法输入返回空串。 */
export function normalizeIp(raw) {
	let ip = String(raw ?? "").trim();
	if (!ip) return "";
	if (ip.startsWith("::ffff:")) ip = ip.slice(7);
	const zone = ip.indexOf("%");
	if (zone >= 0) ip = ip.slice(0, zone);
	if (net.isIPv4(ip)) return ip;
	if (net.isIPv6(ip)) return ip.toLowerCase();
	return "";
}

/** 私有/局域网地址判定：IPv4 私网与链路本地、IPv6 本地与 ULA、回环。 */
export function isPrivateIp(raw) {
	const ip = normalizeIp(raw);
	if (!ip) return false;
	if (net.isIPv4(ip)) {
		const [a, b] = ip.split(".").map(Number);
		if (a === 10 || a === 127) return true;
		if (a === 172 && b >= 16 && b <= 31) return true;
		if (a === 192 && b === 168) return true;
		if (a === 169 && b === 254) return true;
		return false;
	}
	if (ip === "::1") return true;
	if (/^f[cd][0-9a-f]{2}:/.test(ip)) return true;
	if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
	return false;
}

function b64url(buf) { return Buffer.from(buf).toString("base64url"); }
function sha256Hex(value) { return crypto.createHash("sha256").update(String(value)).digest("hex"); }
function hmacB64url(secret, value) { return crypto.createHmac("sha256", secret).update(String(value)).digest("base64url"); }

function safeEqualText(a, b) {
	const left = Buffer.from(String(a ?? ""));
	const right = Buffer.from(String(b ?? ""));
	if (!left.length || !right.length) return false;
	const ha = crypto.createHash("sha256").update(left).digest();
	const hb = crypto.createHash("sha256").update(right).digest();
	return left.length === right.length && crypto.timingSafeEqual(ha, hb);
}

const DEFAULTS = Object.freeze({
	qrTtlSec: 60,
	sessionTtlSec: 8 * 3600,
	neverExpire: false,
	maxSessions: 5,
	hostOverride: "",
});
const LIMITS = Object.freeze({ qrTtlSec: [30, 600], sessionTtlSec: [300, 30 * 24 * 3600], maxSessions: [1, 20] });

/** 设备备注名归一化：去控制字符、压空格、截 24 字；空串表示清除。 */
export function normalizeDeviceName(raw) {
	const s = String(raw === undefined || raw === null ? "" : raw)
		.replace(/[\u0000-\u001f\u007f]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	return s.slice(0, 24);
}

/** 设备标识：dev- 前缀 + 16 到 64 位十六进制。旧的 UA 哈希键（纯十六进制）不再承接名称。 */
export const DEVICE_KEY_RE = /^dev-[0-9a-f]{16,64}$/;
export function isDeviceKey(raw) { return DEVICE_KEY_RE.test(String(raw || "")); }
/** 设备备注名表归一化：键取设备标识（dev- 前缀），值取备注名；最多 48 项。 */
export function normalizeDeviceNames(raw) {
	const src = raw && typeof raw === "object" ? raw : {};
	const out = {};
	let n = 0;
	for (const [key, value] of Object.entries(src)) {
		const k = String(key || "").toLowerCase();
		if (!DEVICE_KEY_RE.test(k)) continue;
		const name = normalizeDeviceName(value);
		if (!name) continue;
		out[k] = name;
		n += 1;
		if (n >= 48) break;
	}
	return out;
}

/** 归一化配置：坏值回默认，未知键丢弃。 */
export function normalizeLanSettings(raw) {
	const src = raw && typeof raw === "object" ? raw : {};
	const out = { ...DEFAULTS };
	const num = (v, [min, max], fallback) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : fallback);
	out.qrTtlSec = num(src.qrTtlSec, LIMITS.qrTtlSec, DEFAULTS.qrTtlSec);
	out.sessionTtlSec = num(src.sessionTtlSec, LIMITS.sessionTtlSec, DEFAULTS.sessionTtlSec);
	out.neverExpire = src.neverExpire === true;
	out.maxSessions = num(src.maxSessions, LIMITS.maxSessions, DEFAULTS.maxSessions);
	out.hostOverride = String(src.hostOverride || "").trim().slice(0, 120);
	return out;
}

/**
 * 创建手机访问状态机。
 * opts: { secret: Buffer(>=16 bytes), now?: () => number, settings?: object, cookieName?: string, instanceId?: string, sessionStore?: { loadAll, put, delete, clear } }
 */
export function createLanAccess(opts = {}) {
	const secret = Buffer.isBuffer(opts.secret) ? opts.secret : Buffer.from(String(opts.secret || ""), "utf8");
	if (secret.length < 16) throw new Error("lan-access: secret 至少 16 字节");
	const now = typeof opts.now === "function" ? opts.now : Date.now;
	const instanceId = String(opts.instanceId || "inst").slice(0, 40);
	const cookieSuffix = sha256Hex(instanceId).slice(0, 8);
	const cookieName = String(opts.cookieName || `mesh-lan-${cookieSuffix}`).replace(/[^A-Za-z0-9_-]/g, "");
	const deviceCookieName = String(opts.deviceCookieName || `mesh-lan-dev-${cookieSuffix}`).replace(/[^A-Za-z0-9_-]/g, "");
	let settings = normalizeLanSettings(opts.settings);
	let deviceNames = normalizeDeviceNames(opts.deviceNames);
	const store = opts.sessionStore && typeof opts.sessionStore === "object" ? opts.sessionStore : null;

	/** 当前二维码（同一时刻只保留一张，新码顶掉旧码）。 */
	let qr = null; // { hash, url, expiresAt, createdAt }
	/** 已签发会话。会话 id 的 sha256 -> { ip, ua, deviceKey, name, createdAt, expiresAt, lastSeenAt } */
	const sessions = new Map();
	/** 直开一次性票据。hash -> { expiresAt, peerId } */
	const tickets = new Map();

	function keyOf(id) { return sha256Hex(String(id || "")); }
	function persistPut(key, s) {
		if (!store || typeof store.put !== "function") return;
		try { store.put({ key, ip: s.ip, ua: s.ua, deviceKey: s.deviceKey, name: s.name, createdAt: s.createdAt, lastSeenAt: s.lastSeenAt, expiresAt: s.expiresAt }); } catch {}
	}
	function persistDelete(key) {
		if (!store || typeof store.delete !== "function") return;
		try { store.delete(key); } catch {}
	}
	function persistClear() {
		if (!store || typeof store.clear !== "function") return;
		try { store.clear(); } catch {}
	}
	function loadPersistedSessions() {
		if (!store || typeof store.loadAll !== "function") return;
		let rows = [];
		try { rows = store.loadAll() || []; } catch { return; }
		const t = now();
		for (const row of rows) {
			if (!row || typeof row !== "object") continue;
			const key = String(row.key || "");
			if (!/^[0-9a-f]{64}$/.test(key)) continue;
			const ip = normalizeIp(row.ip);
			if (!ip) continue;
			const expiresAt = row.expiresAt === null || row.expiresAt === undefined ? null : Number(row.expiresAt);
			if (expiresAt !== null && (!Number.isFinite(expiresAt) || expiresAt <= t)) { persistDelete(key); continue; }
			const deviceKey = String(row.deviceKey || "").slice(0, 64);
			const storedName = normalizeDeviceName(row.name === undefined || row.name === null ? "" : row.name);
			sessions.set(key, {
				ip,
				ua: String(row.ua || "").slice(0, 240),
				deviceKey,
				name: deviceNames[deviceKey] || storedName,
				createdAt: Number(row.createdAt) > 0 ? Number(row.createdAt) : t,
				lastSeenAt: Number(row.lastSeenAt) > 0 ? Number(row.lastSeenAt) : t,
				expiresAt,
			});
		}
		cleanupLegacySharedNames();
	}
	loadPersistedSessions();

	/** 0.7.4 迁移：旧版按 UA 哈希共享备注名；同一旧键下多条会话同名时只保留最新一条的名字，其余清空。 */
	function cleanupLegacySharedNames() {
		const groups = new Map();
		for (const [key, s] of sessions) {
			if (isDeviceKey(s.deviceKey)) continue;
			const legacyKey = String(s.deviceKey || "");
			if (!groups.has(legacyKey)) groups.set(legacyKey, []);
			groups.get(legacyKey).push({ key, s });
		}
		for (const group of groups.values()) {
			if (group.length <= 1) continue;
			group.sort((a, b) => (Number(b.s.createdAt) || 0) - (Number(a.s.createdAt) || 0));
			const keep = group.find((x) => normalizeDeviceName(x.s.name)) || group[0];
			const keepName = normalizeDeviceName(keep.s.name);
			if (!keepName) continue;
			for (const entry of group) {
				if (entry === keep) continue;
				if (normalizeDeviceName(entry.s.name) !== keepName) continue;
				entry.s.name = "";
				persistPut(entry.key, entry.s);
			}
		}
	}

	function live(expiresAt) { return expiresAt === null || expiresAt === undefined || expiresAt > now(); }

	function purge() {
		const t = now();
		for (const [key, s] of sessions) if (s.expiresAt !== null && s.expiresAt <= t) { sessions.delete(key); persistDelete(key); }
		for (const [h, q] of tickets) if (q.expiresAt <= t) tickets.delete(h);
		if (qr && qr.expiresAt <= t) qr = null;
	}

	function settingsView() { return { ...settings }; }
	function setSettings(patch) {
		settings = normalizeLanSettings({ ...settings, ...(patch || {}) });
		return { ok: true, settings: settingsView() };
	}

	function cookieOf(sessionId) {
		const body = `v1.${sessionId}`;
		return `${cookieName}=${body}.${hmacB64url(secret, body)}`;
	}
	function parseCookie(header) {
		const raw = String(header || "");
		const parts = raw.split(/;\s*/);
		for (const part of parts) {
			const eq = part.indexOf("=");
			if (eq <= 0) continue;
			if (part.slice(0, eq).trim() !== cookieName) continue;
			const value = part.slice(eq + 1).trim();
			const m = /^v1\.([A-Za-z0-9_-]{16,128})\.([A-Za-z0-9_-]{20,128})$/.exec(value);
			if (!m) return "";
			const body = `v1.${m[1]}`;
			if (!safeEqualText(hmacB64url(secret, body), m[2])) return "";
			return m[1];
		}
		return "";
	}

	function readCookieValue(header, name) {
		const raw = String(header || "");
		const parts = raw.split(/;\s*/);
		for (const part of parts) {
			const eq = part.indexOf("=");
			if (eq <= 0) continue;
			if (part.slice(0, eq).trim() !== name) continue;
			return part.slice(eq + 1).trim();
		}
		return "";
	}
	/** 设备标识 cookie：随机 32 位十六进制并经 HMAC 签名，用于备注名沿用与同设备重授权替换。 */
	function newDeviceId() { return crypto.randomBytes(16).toString("hex"); }
	function deviceCookieOf(id) {
		const body = `d1.${id}`;
		return `${deviceCookieName}=${body}.${hmacB64url(secret, body)}`;
	}
	function parseDeviceCookie(header) {
		const value = readCookieValue(header, deviceCookieName);
		const m = /^d1\.([0-9a-f]{32})\.([A-Za-z0-9_-]{20,128})$/.exec(value);
		if (!m) return null;
		const body = `d1.${m[1]}`;
		if (!safeEqualText(hmacB64url(secret, body), m[2])) return null;
		return { id: m[1], key: `dev-${m[1]}`, cookie: deviceCookieOf(m[1]) };
	}
	function createDevice() {
		const id = newDeviceId();
		return { id, key: `dev-${id}`, cookie: deviceCookieOf(id) };
	}

	function setDeviceNames(next) { deviceNames = normalizeDeviceNames(next); return { ...deviceNames }; }
	function deviceNamesView() { return { ...deviceNames }; }

	/**
	 * 新建手机会话。
	 * opts.allowPublic=true 时允许公网来源（公开入口经票据授权后使用）；默认仍要求私有/回环来源。
	 * opts.deviceKey 为浏览器设备标识（dev- 键）；缺省时随机生成，不再按 UA 哈希共用备注名。
	 */
	function newSession(ip, ua, sessionOpts = {}) {
		purge();
		const src = normalizeIp(ip);
		if (!src) return { ok: false, error: { code: "bad-source", message: "来源地址无效" } };
		if (!isPrivateIp(src) && sessionOpts.allowPublic !== true) {
			return { ok: false, error: { code: "source-not-private", message: "只允许局域网私有地址访问" } };
		}
		const deviceKey = isDeviceKey(sessionOpts.deviceKey) ? sessionOpts.deviceKey : `dev-${newDeviceId()}`;
		// 同一设备重新授权：先撤销该设备旧会话，再创建新会话，避免同设备/同 IP 越堆越多。
		let replaced = 0;
		for (const [key, old] of [...sessions]) {
			if (old.deviceKey !== deviceKey) continue;
			sessions.delete(key);
			persistDelete(key);
			replaced += 1;
		}
		if (sessions.size >= settings.maxSessions) return { ok: false, error: { code: "session-limit", message: `已授权 ${sessions.size} 台手机，请先在面板撤销一台` } };
		const id = b64url(crypto.randomBytes(32));
		const sessionKey = keyOf(id);
		const t = now();
		const uaText = String(ua || "").slice(0, 240);
		const s = { ip: src, ua: uaText, deviceKey, name: deviceNames[deviceKey] || "", createdAt: t, lastSeenAt: t, expiresAt: settings.neverExpire ? null : t + settings.sessionTtlSec * 1000 };
		sessions.set(sessionKey, s);
		persistPut(sessionKey, s);
		return { ok: true, id, sessionId: id, session: s, cookie: cookieOf(id), replaced };
	}

	/** 生成二维码：token 只返回一次，服务端只存哈希；默认 60 秒过期，新码顶掉旧码。 */
	function issueQr(baseUrl) {
		purge();
		const t = now();
		const token = b64url(crypto.randomBytes(32));
		const hash = sha256Hex(token);
		const sep = String(baseUrl).includes("?") ? "&" : "?";
		const url = `${String(baseUrl).replace(/\/$/, "")}/lan/join${sep}t=${encodeURIComponent(token)}`;
		qr = { hash, url, createdAt: t, expiresAt: t + settings.qrTtlSec * 1000 };
		return { ok: true, token, url, expiresAt: qr.expiresAt, refreshInSec: settings.qrTtlSec };
	}
	function currentQr() {
		purge();
		if (!qr) return null;
		return { url: qr.url, expiresAt: qr.expiresAt, refreshInSec: Math.max(1, Math.ceil((qr.expiresAt - now()) / 1000)) };
	}
	function clearQr() { qr = null; }

	/** 扫码兑换：token 一次一用；成功后发会话 cookie。 */
	function redeemQr(token, ip, ua, redeemOpts = {}) {
		purge();
		if (!qr) return { ok: false, error: { code: "no-qr", message: "二维码已过期，请在电脑端刷新后再扫" } };
		if (!live(qr.expiresAt)) { qr = null; return { ok: false, error: { code: "qr-expired", message: "二维码已过期，请在电脑端刷新后再扫" } }; }
		if (!safeEqualText(sha256Hex(String(token || "")), qr.hash)) return { ok: false, error: { code: "qr-invalid", message: "二维码无效或已被使用" } };
		qr = null; // 一次一用：验证通过立即作废
		const made = newSession(ip, ua, { allowPublic: redeemOpts.allowPublic === true, deviceKey: redeemOpts.deviceKey });
		if (!made.ok) return made;
		return { ok: true, sessionId: made.id, cookie: made.cookie, session: made.session, replaced: made.replaced };
	}

	/** 校验会话 cookie + 来源 IP。返回 { ok, sessionId?, session?, reason? } */
	function verify(cookieHeader, ip) {
		purge();
		const id = parseCookie(cookieHeader);
		if (!id) return { ok: false, reason: "no-cookie" };
		const key = keyOf(id);
		const s = sessions.get(key);
		if (!s) return { ok: false, reason: "unknown-session" };
		if (!live(s.expiresAt)) { sessions.delete(key); persistDelete(key); return { ok: false, reason: "expired" }; }
		const src = normalizeIp(ip);
		if (!src || src !== s.ip) {
			sessions.delete(key); // 用户口径：换 IP 立即失效，须重新扫码
			persistDelete(key);
			return { ok: false, reason: "ip-changed", boundIp: s.ip };
		}
		s.lastSeenAt = now();
		return { ok: true, sessionId: id, session: s };
	}

	/** 按会话 cookie 找会话（不校验 IP）：供重授权/设备迁移沿用同一设备标识；cookie 本身已签名。 */
	function findSessionByCookie(cookieHeader) {
		purge();
		const id = parseCookie(cookieHeader);
		if (!id) return null;
		const key = keyOf(id);
		const s = sessions.get(key);
		if (!s) return null;
		return { sessionId: id, key, session: s };
	}

	/** 确保会话有 dev- 设备标识；旧 UA 哈希键迁移为新设备键并承接原备注名。 */
	function ensureSessionDevice(sessionId, cookieHeader) {
		purge();
		const raw = String(sessionId || "");
		const key = sessions.has(raw) ? raw : keyOf(raw);
		const s = sessions.get(key);
		if (!s) return null;
		let changed = false;
		if (!isDeviceKey(s.deviceKey)) {
			const incoming = parseDeviceCookie(cookieHeader);
			s.deviceKey = incoming ? incoming.key : `dev-${newDeviceId()}`;
			changed = true;
			const nm = normalizeDeviceName(s.name);
			if (nm) deviceNames[s.deviceKey] = nm;
		}
		if (changed) persistPut(key, s);
		const deviceId = s.deviceKey.slice(4);
		return { id: deviceId, key: s.deviceKey, cookie: deviceCookieOf(deviceId), changed, deviceNames: { ...deviceNames } };
	}

	function listSessions() {
		purge();
		return [...sessions.entries()].map(([key, s]) => ({
			id: key.slice(0, 8) + "…",
			fullId: key,
			name: s.name || deviceNames[s.deviceKey] || "",
			ip: s.ip,
			ua: s.ua,
			createdAt: s.createdAt,
			lastSeenAt: s.lastSeenAt,
			expiresAt: s.expiresAt,
		}));
	}
	/** 给已授权会话改备注名；空名字表示清除。名称按设备标识持久化，重新扫码后沿用。 */
	function renameSession(id, name) {
		purge();
		const raw = String(id || "");
		const key = sessions.has(raw) ? raw : keyOf(raw);
		const s = sessions.get(key);
		if (!s) return { ok: false, error: { code: "unknown-session", message: "会话不存在或已过期" } };
		const clean = normalizeDeviceName(name);
		const deviceKey = isDeviceKey(s.deviceKey) ? s.deviceKey : `dev-${newDeviceId()}`;
		s.deviceKey = deviceKey;
		s.name = clean;
		if (clean) deviceNames[deviceKey] = clean;
		else delete deviceNames[deviceKey];
		for (const [otherKey, other] of sessions) {
			if (otherKey === key || other.deviceKey !== deviceKey) continue;
			other.name = clean;
			persistPut(otherKey, other);
		}
		persistPut(key, s);
		return { ok: true, name: clean, deviceNames: { ...deviceNames }, deviceKey };
	}
	function revoke(id) {
		if (id === "all") { sessions.clear(); persistClear(); return { ok: true, revoked: "all" }; }
		const raw = String(id || "");
		const key = sessions.has(raw) ? raw : keyOf(raw);
		const hit = sessions.delete(key);
		if (hit) persistDelete(key);
		return hit ? { ok: true, revoked: 1 } : { ok: false, error: { code: "unknown-session" } };
	}

	/** 直开回退：给已配对对端换一次性跳转票据（60 秒、一次一用、绑定 peerId）。 */
	function issueTicket(peerId) {
		purge();
		const t = now();
		const token = b64url(crypto.randomBytes(32));
		tickets.set(sha256Hex(token), { expiresAt: t + 60_000, peerId: String(peerId || "") });
		return { ok: true, ticket: token, expiresAt: t + 60_000 };
	}
	function redeemTicket(token, ip, ua, redeemOpts = {}) {
		purge();
		const hash = sha256Hex(String(token || ""));
		const rec = tickets.get(hash);
		if (!rec || rec.expiresAt <= now()) return { ok: false, error: { code: "ticket-invalid", message: "跳转票据无效或已过期" } };
		tickets.delete(hash);
		return newSession(ip, ua, { allowPublic: redeemOpts.allowPublic === true, deviceKey: redeemOpts.deviceKey });
	}

	return {
		cookieName,
		deviceCookieName,
		settingsView,
		setSettings,
		setDeviceNames,
		deviceNamesView,
		renameSession,
		issueQr,
		currentQr,
		clearQr,
		redeemQr,
		verify,
		listSessions,
		revoke,
		issueTicket,
		redeemTicket,
		cookieOf,
		deviceCookieOf,
		parseDeviceCookie,
		createDevice,
		findSessionByCookie,
		ensureSessionDevice,
		_parseCookie: parseCookie,
		_parseDeviceCookie: parseDeviceCookie,
	};
}
