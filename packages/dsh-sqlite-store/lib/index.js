// @ericality/dsh-sqlite-store · 共享 SQLite 存储 helper
// 纯库：统一打开、KV/文档面、表/事务面、迁移、备份/校验与降级回报。
// 不读宿主 ctx/seam，不写宿主 storage 或 session 库；数据根与文件名由调用方传入。
// 约定：读写方法不抛异常，返回 {ok, ...}；失败记 lastError 并经 onError 去重回声。
import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";

export const HELPER_VERSION = "0.1.0";
export const KV_TABLE = "kv";

const requireCjs = createRequire(import.meta.url);
let sqlite = null;
let sqliteLoadError = "";
try {
	const mod = requireCjs("node:sqlite");
	if (mod && typeof mod.DatabaseSync === "function" && typeof mod.backup === "function") sqlite = mod;
	else sqliteLoadError = "node:sqlite 缺少 DatabaseSync/backup";
} catch (err) {
	sqliteLoadError = String(err?.message ?? err);
}

const DEFAULT_TIMEOUT_MS = 5000;
const MAX_TIMEOUT_MS = 120000;
const STATEMENT_CACHE_MAX = 128;
const MAX_ERROR_LEN = 500;

/** 4 字符 ASCII 标签转 SQLite application_id（非负 32 位整数）。 */
export function appIdFromTag(tag) {
	const s = String(tag ?? "");
	if (!/^[\x20-\x7e]{4}$/.test(s)) throw new Error("appId 标签必须是 4 个可打印 ASCII 字符");
	return (((s.charCodeAt(0) << 24) | (s.charCodeAt(1) << 16) | (s.charCodeAt(2) << 8) | s.charCodeAt(3)) >>> 0);
}

function normalizeAppId(raw) {
	if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw <= 0x7fffffff) return raw;
	if (typeof raw === "string") return appIdFromTag(raw);
	throw new Error("appId 必须是 0..2147483647 的整数或 4 字符标签");
}

function normalizeTimeout(raw) {
	const n = Number(raw);
	if (!Number.isFinite(n) || n < 0) return DEFAULT_TIMEOUT_MS;
	return Math.min(Math.round(n), MAX_TIMEOUT_MS);
}

function normalizeMigrations(raw) {
	if (raw === undefined || raw === null) return [];
	if (!Array.isArray(raw)) throw new Error("migrations 必须是数组");
	const seen = new Set();
	const out = [];
	for (const step of raw) {
		if (!step || typeof step !== "object") throw new Error("migrations 条目必须是对象");
		const version = Number(step.version);
		if (!Number.isInteger(version) || version < 1) throw new Error("migrations.version 必须是 >=1 的整数");
		if (typeof step.up !== "function") throw new Error(`migrations[${version}].up 必须是函数`);
		if (seen.has(version)) throw new Error(`migrations 版本重复：${version}`);
		seen.add(version);
		out.push({ version, up: step.up });
	}
	return out.sort((a, b) => a.version - b.version);
}

function normalizeParams(params) {
	if (params === undefined || params === null) return [];
	if (Array.isArray(params)) return params;
	if (typeof params === "object") return [params];
	return [params];
}

function textOf(err) {
	return String(err?.message ?? err ?? "未知错误").slice(0, MAX_ERROR_LEN);
}

/**
 * 打开或创建 SQLite 存储。
 * opts: { file, appId, schemaVersion, migrations?, timeoutMs?, readOnly?, onError? }
 * - file 必填；调用方决定数据根，helper 不写死路径
 * - appId 必填；写 PRAGMA application_id；已有非 0 且不符即拒绝
 * - schemaVersion 必填；写 PRAGMA user_version；高于当前支持即拒绝
 * - migrations 可选 [{version, up(handle)}]；同步执行；每步一个事务；失败回滚该步
 * 返回 Store；打开失败时 Store 仍可用但 ok=false，所有操作返回 {ok:false,error}。
 */
export function openStore(opts = {}) {
	const options = opts && typeof opts === "object" ? opts : {};
	const file = String(options.file ?? "").trim();
	const readOnly = options.readOnly === true;
	const timeoutMs = normalizeTimeout(options.timeoutMs);
	const onError = typeof options.onError === "function" ? options.onError : () => {};
	const status = {
		ok: false,
		file,
		backend: "sqlite",
		error: "",
		lastError: "",
		schemaVersion: 0,
		appId: 0,
		journalMode: "",
		busyTimeoutMs: timeoutMs,
		readOnly,
		sqliteVersion: "",
		helperVersion: HELPER_VERSION,
	};
	let db = null;
	let inTx = false;
	let activeHandle = null;
	let notified = "";
	let statements = new Map();

	function report(message) {
		const text = String(message ?? "").slice(0, MAX_ERROR_LEN);
		if (!text) return;
		status.lastError = text;
		if (text !== notified) {
			notified = text;
			try { onError(text); } catch { /* 回调异常不外溢 */ }
		}
	}

	function closeStatements() {
		for (const prepared of statements.values()) {
			try { prepared?.close?.(); } catch { /* ignore */ }
		}
		statements = new Map();
	}

	function harden() {
		if (!file || file === ":memory:" || !db) return;
		for (const path of [file, `${file}-wal`, `${file}-shm`]) {
			try {
				if (existsSync(path)) chmodSync(path, 0o600);
			} catch { /* 非 POSIX/权限不足：忽略权限位，不影响功能 */ }
		}
	}

	function stmt(sql) {
		const key = String(sql);
		const hit = statements.get(key);
		if (hit) {
			statements.delete(key);
			statements.set(key, hit);
			return hit;
		}
		const prepared = db.prepare(key);
		statements.set(key, prepared);
		if (statements.size > STATEMENT_CACHE_MAX) {
			const oldest = statements.entries().next().value;
			if (oldest) {
				statements.delete(oldest[0]);
				try { oldest[1]?.close?.(); } catch { /* ignore */ }
			}
		}
		return prepared;
	}

	// ---- 底层（throw；仅 tx handle 与内部复用）----
	function _run(sql, params) {
		const r = stmt(sql).run(...normalizeParams(params));
		return { changes: Number(r?.changes ?? 0), lastInsertRowid: r?.lastInsertRowid ?? 0 };
	}
	function _get(sql, params) {
		return stmt(sql).get(...normalizeParams(params));
	}
	function _all(sql, params) {
		return stmt(sql).all(...normalizeParams(params));
	}
	function _exec(sql) {
		db.exec(String(sql));
	}
	function _kvGet(key) {
		const row = stmt(`SELECT value FROM ${KV_TABLE} WHERE key = ?`).get(String(key));
		if (!row) return { found: false, value: undefined };
		return { found: true, value: JSON.parse(row.value) };
	}
	function _kvSet(key, value) {
		if (value === undefined) throw new Error("kv 值不能是 undefined");
		const text = JSON.stringify(value);
		if (text === undefined) throw new Error("kv 值必须可 JSON 序列化");
		stmt(`INSERT INTO ${KV_TABLE} (key, value, updated_at) VALUES (?, ?, ?)
			ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
			.run(String(key), text, Date.now());
	}
	function _kvDel(key) {
		return Number(stmt(`DELETE FROM ${KV_TABLE} WHERE key = ?`).run(String(key))?.changes ?? 0);
	}
	function _kvKeys(prefix) {
		const p = String(prefix ?? "");
		const rows = stmt(`SELECT key FROM ${KV_TABLE} ORDER BY key`).all();
		const keys = [];
		for (const row of rows) {
			const k = String(row.key);
			if (!p || k.startsWith(p)) keys.push(k);
		}
		return keys;
	}

	function makeTxHandle() {
		const handle = {
			failed: "",
			run(sql, params) {
				try { return { ok: true, ..._run(sql, params) }; }
				catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
			},
			get(sql, params) {
				try { return { ok: true, row: _get(sql, params) }; }
				catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
			},
			all(sql, params) {
				try { return { ok: true, rows: _all(sql, params) }; }
				catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
			},
			exec(sql) {
				try { _exec(sql); return { ok: true }; }
				catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
			},
			kv: {
				get(key) {
					try { return { ok: true, ..._kvGet(key) }; }
					catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
				},
				set(key, value) {
					try { _kvSet(key, value); return { ok: true }; }
					catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
				},
				del(key) {
					try { return { ok: true, deleted: _kvDel(key) }; }
					catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
				},
				keys(prefix) {
					try { return { ok: true, keys: _kvKeys(prefix) }; }
					catch (err) { handle.failed ||= textOf(err); report(handle.failed); return { ok: false, error: textOf(err) }; }
				},
			},
		};
		return handle;
	}

	let setupError = "";
	let appId = 0;
	let schemaVersion = 0;
	let migrations = [];
	try {
		appId = normalizeAppId(options.appId);
		const sv = Number(options.schemaVersion);
		if (!Number.isInteger(sv) || sv < 1 || sv > 2147483647) throw new Error("schemaVersion 必须是 >=1 的整数");
		schemaVersion = sv;
		migrations = normalizeMigrations(options.migrations);
		if (!file) throw new Error("缺少库路径 file");
		for (const step of migrations) {
			if (step.version > schemaVersion) throw new Error(`迁移版本 ${step.version} 高于 schemaVersion ${schemaVersion}`);
		}
	} catch (err) {
		setupError = textOf(err);
	}

	if (!setupError) {
		try {
			if (!sqlite) throw new Error(`node:sqlite 不可用：${sqliteLoadError || "未加载"}`);
			if (readOnly) {
				if (file !== ":memory:" && !existsSync(file)) throw new Error(`只读打开失败：库不存在 ${file}`);
			} else if (file !== ":memory:") {
				mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
			}
			db = new sqlite.DatabaseSync(file, { timeout: timeoutMs, readOnly });
			if (readOnly) {
				db.exec(`PRAGMA busy_timeout = ${timeoutMs};`);
			} else {
				db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = ${timeoutMs};`);
			}
			const currentAppId = Number(_get("PRAGMA application_id")?.application_id ?? 0);
			if (currentAppId !== 0 && currentAppId !== appId) throw new Error(`application_id 非本库（现有 ${currentAppId}，期望 ${appId}）`);
			if (currentAppId === 0) {
				if (readOnly) throw new Error("库未设置 application_id，不能只读打开");
				db.exec(`PRAGMA application_id = ${appId}`);
			}
			let currentVersion = Number(_get("PRAGMA user_version")?.user_version ?? 0);
			if (currentVersion > schemaVersion) throw new Error(`库版本 ${currentVersion} 高于当前支持 ${schemaVersion}`);
			if (!readOnly) db.exec(`CREATE TABLE IF NOT EXISTS ${KV_TABLE} (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`);
			if (currentVersion < schemaVersion) {
				if (readOnly) throw new Error(`库版本 ${currentVersion} 低于当前支持 ${schemaVersion}，只读打开不迁移`);
				if (migrations.length === 0 && schemaVersion === 1 && currentVersion === 0) {
					db.exec(`BEGIN IMMEDIATE; PRAGMA user_version = ${schemaVersion}; COMMIT;`);
					currentVersion = schemaVersion;
				} else {
					const byVersion = new Map(migrations.map((s) => [s.version, s]));
					for (let v = currentVersion + 1; v <= schemaVersion; v++) {
						if (!byVersion.has(v)) throw new Error(`缺少迁移步骤 ${v}（当前 ${currentVersion}，目标 ${schemaVersion}）`);
					}
					for (let v = currentVersion + 1; v <= schemaVersion; v++) {
						const handle = makeTxHandle();
						handle.failed = "";
						try {
							db.exec("BEGIN IMMEDIATE");
							const result = byVersion.get(v).up(handle);
							if (result && typeof result.then === "function") throw new Error(`迁移 ${v} 的 up 必须是同步函数`);
							if (handle.failed) throw new Error(handle.failed);
							db.exec(`PRAGMA user_version = ${v}`);
							db.exec("COMMIT");
						} catch (err) {
							try { db.exec("ROLLBACK"); } catch { /* ignore */ }
							throw new Error(`迁移 ${v} 失败：${textOf(err)}`);
						}
						currentVersion = v;
					}
				}
			}
			status.appId = appId;
			status.schemaVersion = currentVersion;
			status.ok = true;
			status.journalMode = String(_get("PRAGMA journal_mode")?.journal_mode ?? "");
			status.busyTimeoutMs = Number(_get("PRAGMA busy_timeout")?.timeout ?? timeoutMs);
			try { status.sqliteVersion = String(_get("SELECT sqlite_version() AS v")?.v ?? ""); } catch { /* ignore */ }
			harden();
		} catch (err) {
			status.error = textOf(err);
			report(status.error);
			closeStatements();
			try { db?.close(); } catch { /* ignore */ }
			db = null;
		}
	} else {
		status.error = setupError;
		report(setupError);
	}

	function unavailable() {
		return status.error || status.lastError || "存储不可用";
	}

	function run(sql, params) {
		if (!db) return { ok: false, error: unavailable() };
		try {
			const r = _run(sql, params);
			harden();
			return { ok: true, ...r };
		} catch (err) {
			const text = `写入失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function get(sql, params) {
		if (!db) return { ok: false, error: unavailable() };
		try { return { ok: true, row: _get(sql, params) }; }
		catch (err) {
			const text = `读取失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function all(sql, params) {
		if (!db) return { ok: false, error: unavailable() };
		try { return { ok: true, rows: _all(sql, params) }; }
		catch (err) {
			const text = `读取失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function exec(sql) {
		if (!db) return { ok: false, error: unavailable() };
		try { _exec(sql); harden(); return { ok: true }; }
		catch (err) {
			const text = `执行失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function kvGet(key) {
		if (!db) return { ok: false, error: unavailable() };
		try { return { ok: true, ..._kvGet(key) }; }
		catch (err) {
			const text = `KV 读取失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function kvSet(key, value) {
		if (!db) return { ok: false, error: unavailable() };
		try { _kvSet(key, value); harden(); return { ok: true }; }
		catch (err) {
			const text = `KV 写入失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function kvDel(key) {
		if (!db) return { ok: false, error: unavailable() };
		try { const deleted = _kvDel(key); harden(); return { ok: true, deleted }; }
		catch (err) {
			const text = `KV 删除失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function kvKeys(prefix) {
		if (!db) return { ok: false, error: unavailable() };
		try { return { ok: true, keys: _kvKeys(prefix) }; }
		catch (err) {
			const text = `KV 枚举失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function tx(fn) {
		if (!db) return { ok: false, error: unavailable() };
		if (typeof fn !== "function") return { ok: false, error: "tx 需要同步函数" };
		if (inTx) {
			if (activeHandle) activeHandle.failed ||= "tx 不支持嵌套";
			return { ok: false, error: "tx 不支持嵌套" };
		}
		const handle = makeTxHandle();
		try {
			db.exec("BEGIN IMMEDIATE");
			inTx = true;
			activeHandle = handle;
			const value = fn(handle);
			if (value && typeof value.then === "function") throw new Error("tx 回调必须是同步函数");
			if (handle.failed) throw new Error(handle.failed);
			db.exec("COMMIT");
			inTx = false;
			activeHandle = null;
			harden();
			return { ok: true, value };
		} catch (err) {
			try { db.exec("ROLLBACK"); } catch { /* ignore */ }
			inTx = false;
			activeHandle = null;
			const text = `事务失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function checkpoint() {
		if (!db) return { ok: false, error: unavailable() };
		if (inTx) return { ok: false, error: "事务中不能 checkpoint" };
		try {
			const row = _get("PRAGMA wal_checkpoint(TRUNCATE)") || {};
			return {
				ok: true,
				busy: Number(row.busy ?? 0),
				log: Number(row.log ?? 0),
				checkpointed: Number(row.checkpointed ?? 0),
				fully: Number(row.busy ?? 0) === 0,
			};
		} catch (err) {
			const text = `checkpoint 失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function integrityCheck() {
		if (!db) return { ok: false, error: unavailable() };
		try {
			const rows = _all("PRAGMA integrity_check");
			const result = rows.map((r) => String(r.integrity_check ?? ""));
			const good = result.length === 1 && result[0] === "ok";
			return good ? { ok: true, result } : { ok: false, error: `integrity_check 未通过：${result.join("; ").slice(0, 300)}`, result };
		} catch (err) {
			const text = `完整性校验失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	async function backupTo(path) {
		if (!db) return { ok: false, error: unavailable() };
		if (inTx) return { ok: false, error: "事务中不能备份" };
		const target = String(path ?? "").trim();
		if (!target) return { ok: false, error: "缺少备份路径" };
		if (target === file) return { ok: false, error: "备份路径不能等于库路径" };
		try {
			if (target !== ":memory:") mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
			await sqlite.backup(db, target);
			if (target !== ":memory:") {
				try { chmodSync(target, 0o600); } catch { /* ignore */ }
			}
			return { ok: true, path: target };
		} catch (err) {
			const text = `备份失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function dumpJson() {
		if (!db) return { ok: false, error: unavailable() };
		try {
			const kv = {};
			for (const row of _all(`SELECT key, value FROM ${KV_TABLE} ORDER BY key`)) kv[String(row.key)] = JSON.parse(row.value);
			const tables = {};
			const names = _all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ? ORDER BY name", [KV_TABLE]);
			for (const item of names) {
				const name = String(item.name);
				const quoted = `"${name.replaceAll("\"", "\"\"")}"`;
				tables[name] = _all(`SELECT * FROM ${quoted}`).map((row) => ({ ...row }));
			}
			return {
				ok: true,
				data: {
					appId: status.appId,
					schemaVersion: Number(_get("PRAGMA user_version")?.user_version ?? 0),
					kv,
					tables,
				},
			};
		} catch (err) {
			const text = `导出失败：${textOf(err)}`;
			report(text);
			return { ok: false, error: text };
		}
	}
	function close() {
		if (!db) return;
		try { db.close(); } catch { /* ignore */ }
		db = null;
		inTx = false;
		activeHandle = null;
		closeStatements();
		status.ok = false;
	}
	function getStatus() {
		return { ...status };
	}

	return {
		get ok() { return status.ok; },
		get error() { return status.error || status.lastError; },
		get file() { return file; },
		status: getStatus,
		run,
		get,
		all,
		exec,
		tx,
		kv: { get: kvGet, set: kvSet, del: kvDel, keys: kvKeys },
		checkpoint,
		integrityCheck,
		backupTo,
		dumpJson,
		close,
	};
}
