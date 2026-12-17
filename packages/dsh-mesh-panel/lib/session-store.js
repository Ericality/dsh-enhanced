// dsh-mesh-panel · 手机会话 SQLite 持久层（0.7.3）
// 只存会话元数据（会话 id 的 sha256 键，不存 cookie 明文、令牌或二维码）；独立库自带，
// 与 state.json / peer-state.json 解耦。打开失败或 node:sqlite 不可用时如实返回错误，
// 由 index.js 降级为仅内存并在面板 warnings 与日志提示。
import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";

const requireCjs = createRequire(import.meta.url);
const APP_ID = 0x4d455348; // "MESH"
const SCHEMA_VERSION = 1;

let sqlite = null;
let sqliteLoadError = "";
try {
	const mod = requireCjs("node:sqlite");
	if (mod && typeof mod.DatabaseSync === "function") sqlite = mod;
	else sqliteLoadError = "node:sqlite 缺少 DatabaseSync";
} catch (err) {
	sqliteLoadError = String(err?.message ?? err);
}

export const SESSION_SCHEMA_VERSION = SCHEMA_VERSION;

/**
 * 创建手机会话存储。
 * opts: { file, timeoutMs?, onError? }
 * 返回 { info, loadAll, put, delete, clear, close }；所有方法同步、不抛异常。
 */
export function createSessionStore(opts = {}) {
	const file = String(opts.file || "").trim();
	const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? Math.round(opts.timeoutMs) : 5000;
	const onError = typeof opts.onError === "function" ? opts.onError : () => {};
	const status = { ok: false, file, backend: "sqlite", error: "", lastError: "", schemaVersion: 0 };
	let db = null;
	let putStmt = null;
	let deleteStmt = null;
	let clearStmt = null;
	let notified = "";

	function report(message) {
		const text = String(message || "").slice(0, 500);
		status.lastError = text;
		if (text && text !== notified) {
			notified = text;
			try { onError(text); } catch {}
		}
	}
	function harden() {
		if (!file || file === ":memory:") return;
		for (const path of [file, `${file}-wal`, `${file}-shm`]) {
			try { if (existsSync(path)) chmodSync(path, 0o600); } catch {}
		}
	}

	try {
		if (!file) throw new Error("未配置会话库路径");
		if (!sqlite) throw new Error(`node:sqlite 不可用：${sqliteLoadError || "未加载"}`);
		if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
		db = new sqlite.DatabaseSync(file, { timeout: timeoutMs });
		db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;");
		const appId = Number(db.prepare("PRAGMA application_id").get()?.application_id ?? 0);
		const userVersion = Number(db.prepare("PRAGMA user_version").get()?.user_version ?? 0);
		if (appId !== 0 && appId !== APP_ID) throw new Error(`会话库 application_id 非本插件（${appId}）`);
		if (userVersion > SCHEMA_VERSION) throw new Error(`会话库版本 ${userVersion} 高于当前支持 ${SCHEMA_VERSION}`);
		if (appId === 0) db.exec(`PRAGMA application_id = ${APP_ID};`);
		db.exec(`CREATE TABLE IF NOT EXISTS lan_sessions (
			key TEXT PRIMARY KEY NOT NULL,
			ip TEXT NOT NULL,
			ua TEXT NOT NULL DEFAULT '',
			device_key TEXT NOT NULL DEFAULT '',
			name TEXT NOT NULL DEFAULT '',
			created_at INTEGER NOT NULL,
			last_seen_at INTEGER NOT NULL,
			expires_at INTEGER
		);
		CREATE INDEX IF NOT EXISTS idx_lan_sessions_expires ON lan_sessions(expires_at);`);
		if (userVersion < SCHEMA_VERSION) db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
		putStmt = db.prepare(`INSERT INTO lan_sessions (key, ip, ua, device_key, name, created_at, last_seen_at, expires_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(key) DO UPDATE SET
				ip = excluded.ip,
				ua = excluded.ua,
				device_key = excluded.device_key,
				name = excluded.name,
				created_at = excluded.created_at,
				last_seen_at = excluded.last_seen_at,
				expires_at = excluded.expires_at`);
		deleteStmt = db.prepare("DELETE FROM lan_sessions WHERE key = ?");
		clearStmt = db.prepare("DELETE FROM lan_sessions");
		harden();
		status.ok = true;
		status.schemaVersion = SCHEMA_VERSION;
	} catch (err) {
		status.error = String(err?.message ?? err).slice(0, 500);
		try { db?.close(); } catch {}
		db = null;
		putStmt = null;
		deleteStmt = null;
		clearStmt = null;
		report(status.error);
	}

	function loadAll() {
		if (!db) return [];
		try {
			return db.prepare("SELECT key, ip, ua, device_key, name, created_at, last_seen_at, expires_at FROM lan_sessions").all().map((row) => ({
				key: String(row.key || ""),
				ip: String(row.ip || ""),
				ua: String(row.ua || ""),
				deviceKey: String(row.device_key || ""),
				name: String(row.name || ""),
				createdAt: Number(row.created_at) || 0,
				lastSeenAt: Number(row.last_seen_at) || 0,
				expiresAt: row.expires_at === null || row.expires_at === undefined ? null : Number(row.expires_at),
			}));
		} catch (err) {
			report(`读取会话库失败：${err?.message ?? err}`);
			return [];
		}
	}

	function put(record) {
		if (!db || !putStmt) return { ok: false, error: status.error || "会话库不可用" };
		try {
			const key = String(record?.key || "");
			if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("会话 key 非法");
			putStmt.run(
				key,
				String(record?.ip || ""),
				String(record?.ua || ""),
				String(record?.deviceKey || ""),
				String(record?.name || ""),
				Number(record?.createdAt) || 0,
				Number(record?.lastSeenAt) || 0,
				record?.expiresAt === null || record?.expiresAt === undefined ? null : Number(record.expiresAt),
			);
			harden();
			return { ok: true };
		} catch (err) {
			report(`写会话库失败：${err?.message ?? err}`);
			return { ok: false, error: status.lastError };
		}
	}

	function remove(key) {
		if (!db || !deleteStmt) return { ok: false, error: status.error || "会话库不可用" };
		try {
			deleteStmt.run(String(key || ""));
			return { ok: true };
		} catch (err) {
			report(`删会话库失败：${err?.message ?? err}`);
			return { ok: false, error: status.lastError };
		}
	}

	function clear() {
		if (!db || !clearStmt) return { ok: false, error: status.error || "会话库不可用" };
		try {
			clearStmt.run();
			return { ok: true };
		} catch (err) {
			report(`清会话库失败：${err?.message ?? err}`);
			return { ok: false, error: status.lastError };
		}
	}

	function close() {
		if (!db) return;
		try { db.close(); } catch {}
		db = null;
		putStmt = null;
		deleteStmt = null;
		clearStmt = null;
	}

	function info() {
		return {
			ok: status.ok,
			file: status.file,
			backend: status.backend,
			error: status.error,
			lastError: status.lastError,
			schemaVersion: status.schemaVersion,
		};
	}

	return { info, loadAll, put, delete: remove, clear, close };
}
