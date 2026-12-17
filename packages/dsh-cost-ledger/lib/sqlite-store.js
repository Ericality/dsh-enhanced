// dsh-cost-ledger · SQLite 持久层（2026-12-17 首批迁移）
// 数据根沿用 $DSH_HOME/plugin-data/cost-ledger/；库文件 cost-ledger.db；appId=CLED，schemaVersion=1。
// 本模块只经 @ericality/dsh-sqlite-store 访问 SQLite；迁移/备份/导出/回滚供插件自动迁移与 CLI 探针共用。
import { createHash } from "node:crypto";
import {
	chmodSync, chownSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync,
	readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
// S3 独立性审计：helper 只允许动态 import（静态 import 记 RED）；TLA 在模块求值完成前就绪。
const { openStore } = await import("@ericality/dsh-sqlite-store");

export const APP_ID = "CLED";
export const SCHEMA_VERSION = 1;
export const DB_FILE_NAME = "cost-ledger.db";
export const LEGACY_FILES = ["cost-ledger.json", "settings.json", "ui.json", "quota-state.json"];
export const MIGRATIONS = [{
	version: 1,
	up(tx) {
		tx.exec(`CREATE TABLE ledger_sessions (
			session_id TEXT PRIMARY KEY NOT NULL,
			team_alert_state TEXT
		);
		CREATE TABLE ledger_entries (
			session_id TEXT NOT NULL REFERENCES ledger_sessions(session_id) ON DELETE CASCADE,
			seq INTEGER NOT NULL,
			turn INTEGER NOT NULL,
			at TEXT NOT NULL,
			total REAL NOT NULL,
			tier TEXT,
			payload TEXT NOT NULL,
			PRIMARY KEY (session_id, seq)
		);
		CREATE UNIQUE INDEX idx_ledger_entries_turn ON ledger_entries(session_id, turn);`);
	},
}];

const KV_SETTINGS = "settings";
const KV_UI = "ui";
const KV_QUOTA = "quota-state";
const KV_META = "__migration";

export function resolveDbFile(pluginData) {
	const fromEnv = process.env.DSH_COST_LEDGER_DB_FILE;
	return typeof fromEnv === "string" && fromEnv.trim() ? fromEnv.trim() : join(pluginData, DB_FILE_NAME);
}

export function resolveLegacyPaths(pluginData) {
	return {
		ledger: process.env.DSH_COST_LEDGER_LEDGER_FILE || join(pluginData, "cost-ledger.json"),
		settings: process.env.DSH_COST_LEDGER_SETTINGS_FILE || join(pluginData, "settings.json"),
		ui: process.env.DSH_COST_LEDGER_UI_FILE || join(pluginData, "ui.json"),
		quota: process.env.DSH_COST_LEDGER_QUOTA_STATE_FILE || join(pluginData, "quota-state.json"),
	};
}

function sha256File(file) {
	return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function sha256Text(text) {
	return createHash("sha256").update(String(text)).digest("hex");
}

/** 稳定序列化（对象键排序）用于深比；不改原对象。 */
export function canonical(value) {
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map((v) => canonical(v)).join(",")}]`;
	const keys = Object.keys(value).sort();
	return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
}

function deepEqual(a, b) {
	return canonical(a) === canonical(b);
}

function sumLedgerTotal(ledger) {
	let sum = 0;
	for (const sid of Object.keys(ledger?.sessions || {}).sort()) {
		for (const e of ledger.sessions[sid]?.entries || []) sum += Number(e.total) || 0;
	}
	return sum;
}

function secretMode(mode) {
	return Number.isInteger(mode) ? (mode & 0o777) : 0o600;
}

export function openLedgerSqliteStore({ file, readOnly = false, timeoutMs = 5000, onError } = {}) {
	return openStore({
		file,
		appId: APP_ID,
		schemaVersion: SCHEMA_VERSION,
		migrations: MIGRATIONS,
		timeoutMs,
		readOnly,
		onError,
	});
}

// ---------- 旧 JSON 读取与校验 ----------

function readJsonFile(file, label) {
	let text;
	try { text = readFileSync(file, "utf8"); }
	catch (err) {
		if (err && err.code === "ENOENT") return { present: false, value: null, sha256: "" };
		return { present: false, error: `${label} 读取失败：${String(err?.message ?? err)}` };
	}
	try {
		return { present: true, value: JSON.parse(text), sha256: sha256Text(text) };
	} catch (err) {
		return { present: false, error: `${label} JSON 解析失败：${String(err?.message ?? err)}` };
	}
}

/**
 * 读取旧 JSON 并做迁移前校验。
 * 返回 { ok, data:{ledger, settings, ui, quota}, presence, files, stats, error? }
 */
export function readLegacyData({ legacy } = {}) {
	const paths = legacy || {};
	const files = [];
	const presence = { ledger: false, settings: false, ui: false, quota: false };
	for (const [key, label] of [["ledger", "cost-ledger.json"], ["settings", "settings.json"], ["ui", "ui.json"], ["quota", "quota-state.json"]]) {
		const p = paths[key];
		if (!p) continue;
		const r = readJsonFile(p, label);
		if (r.error) return { ok: false, error: r.error };
		presence[key] = r.present;
		if (r.present) files.push({ key, file: p, sha256: r.sha256, bytes: statSync(p).size });
	}
	let ledger = { version: 1, sessions: {} };
	const ledgerRead = paths.ledger && presence.ledger ? readJsonFile(paths.ledger, "cost-ledger.json") : null;
	if (ledgerRead && ledgerRead.present) {
		ledger = ledgerRead.value;
		if (!ledger || typeof ledger !== "object" || Array.isArray(ledger) || !ledger.sessions || typeof ledger.sessions !== "object" || Array.isArray(ledger.sessions)) {
			return { ok: false, error: "cost-ledger.json 形状无效：缺少 sessions 对象" };
		}
		if (ledger.version !== 1 && ledger.version !== undefined) {
			return { ok: false, error: `cost-ledger.json 版本 ${String(ledger.version)} 不受支持（期望 1）` };
		}
		ledger = { version: 1, sessions: ledger.sessions };
	}
	let stats = { sessions: 0, entries: 0, totalSum: 0, perSession: {} };
	for (const [sid, rec] of Object.entries(ledger.sessions)) {
		if (!rec || typeof rec !== "object" || !Array.isArray(rec.entries)) return { ok: false, error: `会话 ${sid.slice(0, 24)} 缺少 entries 数组` };
		for (const [i, e] of rec.entries.entries()) {
			if (!e || typeof e !== "object") return { ok: false, error: `会话 ${sid.slice(0, 24)} 第 ${i + 1} 条 entry 不是对象` };
			if (!Number.isInteger(e.t)) return { ok: false, error: `会话 ${sid.slice(0, 24)} 第 ${i + 1} 条 entry 缺整数 t` };
			if (!Number.isFinite(Number(e.total))) return { ok: false, error: `会话 ${sid.slice(0, 24)} 第 ${i + 1} 条 entry 的 total 非数值` };
		}
		stats.perSession[sid] = rec.entries.length;
		stats.entries += rec.entries.length;
	}
	stats.sessions = Object.keys(ledger.sessions).length;
	stats.totalSum = sumLedgerTotal(ledger);

	const docs = {};
	for (const key of ["settings", "ui", "quota"]) {
		if (presence[key]) docs[key] = readJsonFile(paths[key], `${key}.json`).value;
	}
	return { ok: true, data: { ledger, docs, presence }, files, stats };
}

// ---------- DB 读写 ----------

function parseJson(value, label) {
	try { return { ok: true, value: JSON.parse(value) }; }
	catch (err) { return { ok: false, error: `${label} JSON 损坏：${String(err?.message ?? err)}` }; }
}

/** DB → 旧账本形状 {version:1, sessions}（sessions 按原插入顺序，entries 按 seq）。 */
export function readLedgerFromStore(store) {
	const sr = store.all("SELECT session_id, team_alert_state FROM ledger_sessions ORDER BY rowid");
	if (!sr.ok) return { ok: false, error: `读取 ledger_sessions 失败：${sr.error}` };
	const er = store.all("SELECT session_id, seq, payload FROM ledger_entries ORDER BY session_id, seq");
	if (!er.ok) return { ok: false, error: `读取 ledger_entries 失败：${er.error}` };
	const bySession = new Map();
	for (const row of er.rows) {
		const sid = String(row.session_id);
		if (!bySession.has(sid)) bySession.set(sid, []);
		const parsed = parseJson(row.payload, `entry ${sid.slice(0, 16)}/${row.seq}`);
		if (!parsed.ok) return { ok: false, error: parsed.error };
		bySession.get(sid).push(parsed.value);
	}
	const sessions = {};
	for (const row of sr.rows) {
		const sid = String(row.session_id);
		const rec = { entries: bySession.get(sid) || [] };
		if (row.team_alert_state !== null && row.team_alert_state !== undefined) {
			const parsed = parseJson(row.team_alert_state, `会话 ${sid.slice(0, 16)} team_alert_state`);
			if (!parsed.ok) return { ok: false, error: parsed.error };
			rec.teamAlertState = parsed.value;
		}
		sessions[sid] = rec;
	}
	return { ok: true, ledger: { version: 1, sessions } };
}

/** 写前快照：session_id -> JSON 字符串（用于 diff，只落变化会话）。 */
export function snapshotLedger(ledger) {
	const snap = new Map();
	for (const [sid, rec] of Object.entries(ledger?.sessions || {})) snap.set(sid, JSON.stringify(rec));
	return snap;
}

function entryColumns(e) {
	return {
		turn: e.t,
		at: typeof e.at === "string" ? e.at : "",
		total: Number(e.total) || 0,
		tier: typeof e.tier === "string" ? e.tier : null,
	};
}

/** 把内存账本相对 before 的变化写入 DB（事务；只重写变化会话的 entries 行）。 */
export function persistLedgerDiff(store, ledger, before) {
	const sessions = ledger?.sessions || {};
	const changed = [];
	for (const [sid, rec] of Object.entries(sessions)) {
		const after = JSON.stringify(rec);
		if (before.get(sid) !== after) changed.push(sid);
	}
	const removed = [];
	for (const sid of before.keys()) if (!Object.hasOwn(sessions, sid)) removed.push(sid);
	if (!changed.length && !removed.length) return { ok: true, changed: 0, removed: 0 };
	const r = store.tx((h) => {
		for (const sid of removed) h.run("DELETE FROM ledger_sessions WHERE session_id = ?", [sid]);
		for (const sid of changed) {
			const rec = sessions[sid];
			h.run(
				`INSERT INTO ledger_sessions (session_id, team_alert_state) VALUES (?, ?)
				 ON CONFLICT(session_id) DO UPDATE SET team_alert_state = excluded.team_alert_state`,
				[sid, rec.teamAlertState === undefined ? null : JSON.stringify(rec.teamAlertState)],
			);
			h.run("DELETE FROM ledger_entries WHERE session_id = ?", [sid]);
			for (const [seq, e] of rec.entries.entries()) {
				const col = entryColumns(e);
				h.run(
					"INSERT INTO ledger_entries (session_id, seq, turn, at, total, tier, payload) VALUES (?, ?, ?, ?, ?, ?, ?)",
					[sid, seq, col.turn, col.at, col.total, col.tier, JSON.stringify(e)],
				);
			}
		}
	});
	return r.ok ? { ok: true, changed: changed.length, removed: removed.length } : { ok: false, error: r.error };
}

export function readKv(store, key, fallback = undefined) {
	const r = store.kv.get(key);
	if (!r.ok) return { ok: false, error: r.error };
	return { ok: true, found: r.found, value: r.found ? r.value : fallback };
}

export function writeKv(store, key, value) {
	return store.kv.set(key, value);
}

// ---------- 导入 / 校验 / 导出 ----------

function importLegacy(store, data) {
	const kvOf = { settings: KV_SETTINGS, ui: KV_UI, quota: KV_QUOTA };
	const r = store.tx((h) => {
		for (const [sid, rec] of Object.entries(data.ledger.sessions)) {
			h.run(
				"INSERT INTO ledger_sessions (session_id, team_alert_state) VALUES (?, ?)",
				[sid, rec.teamAlertState === undefined ? null : JSON.stringify(rec.teamAlertState)],
			);
			for (const [seq, e] of rec.entries.entries()) {
				const col = entryColumns(e);
				h.run(
					"INSERT INTO ledger_entries (session_id, seq, turn, at, total, tier, payload) VALUES (?, ?, ?, ?, ?, ?, ?)",
					[sid, seq, col.turn, col.at, col.total, col.tier, JSON.stringify(e)],
				);
			}
		}
		for (const [key, value] of Object.entries(data.docs || {})) h.kv.set(kvOf[key] || key, value);
		h.kv.set(KV_META, { source: "legacy-json", migratedAt: new Date().toISOString(), appId: APP_ID, schemaVersion: SCHEMA_VERSION });
	});
	return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** DB → 旧文件形状（用于回滚导出与对撞）。 */
export function exportLegacyFromStore(store) {
	const lr = readLedgerFromStore(store);
	if (!lr.ok) return lr;
	const docs = {};
	const presence = { settings: false, ui: false, quota: false };
	for (const [key, kvKey] of [["settings", KV_SETTINGS], ["ui", KV_UI], ["quota", KV_QUOTA]]) {
		const r = store.kv.get(kvKey);
		if (!r.ok) return { ok: false, error: r.error };
		if (r.found) { docs[key] = r.value; presence[key] = true; }
	}
	const meta = store.kv.get(KV_META);
	return { ok: true, data: { ledger: lr.ledger, docs, presence }, presence, meta: meta.ok && meta.found ? meta.value : null };
}

function compareData(expected, actual) {
	const checks = [];
	const expLedger = expected.ledger;
	const actLedger = actual.ledger;
	const expSessions = Object.keys(expLedger.sessions);
	const actSessions = Object.keys(actLedger.sessions);
	const expCount = expSessions.reduce((a, s) => a + expLedger.sessions[s].entries.length, 0);
	const actCount = actSessions.reduce((a, s) => a + actLedger.sessions[s].entries.length, 0);
	const expTotal = sumLedgerTotal(expLedger);
	const actTotal = sumLedgerTotal(actLedger);
	checks.push({ name: "sessions", pass: expSessions.length === actSessions.length, expect: expSessions.length, actual: actSessions.length });
	checks.push({ name: "entries", pass: expCount === actCount, expect: expCount, actual: actCount });
	checks.push({ name: "totalSum", pass: Math.abs(expTotal - actTotal) < 1e-9, expect: expTotal, actual: actTotal });
	checks.push({ name: "ledgerDeepEqual", pass: deepEqual(expLedger, actLedger) });
	for (const key of ["settings", "ui", "quota"]) {
		const expPresent = expected.presence?.[key] === true;
		const actPresent = actual.presence?.[key] === true;
		const expVal = expPresent ? expected.docs?.[key] : undefined;
		const actVal = actPresent ? actual.docs?.[key] : undefined;
		checks.push({ name: `${key}DeepEqual`, pass: expPresent === actPresent && deepEqual(expVal, actVal) });
	}
	// 抽样：每个非空会话取首/尾各一条，以及最大会话全部字段对撞
	let samples = 0;
	let sampleOk = true;
	for (const sid of expSessions) {
		const ee = expLedger.sessions[sid].entries;
		const ae = actLedger.sessions[sid]?.entries || [];
		if (ee.length !== ae.length) { sampleOk = false; break; }
		if (ee.length) {
			for (const e of [ee[0], ee[ee.length - 1]]) {
				const hit = ae.find((x) => x.t === e.t);
				samples += 1;
				if (!hit || !deepEqual(hit, e)) { sampleOk = false; break; }
			}
		}
		if (!sampleOk) break;
	}
	checks.push({ name: "sampleEntries", pass: sampleOk, samples });
	return { ok: checks.every((c) => c.pass), checks };
}

export function verifyStoreAgainstLegacy(store, legacyData) {
	const ex = exportLegacyFromStore(store);
	if (!ex.ok) return { ok: false, error: ex.error, checks: [] };
	return { ok: true, ...compareData(legacyData, ex.data) };
}

/** 校验 DB 内部可用性（供 status/verify）：完整性 + 计数 + 总额。 */
export function inspectStore(store) {
	const integ = store.integrityCheck();
	const s = store.all("SELECT count(*) AS c FROM ledger_sessions");
	const e = store.all("SELECT count(*) AS c, coalesce(sum(total), 0) AS total FROM ledger_entries");
	return {
		ok: integ.ok && s.ok && e.ok,
		integrity: integ,
		sessions: s.ok ? Number(s.rows[0].c) : null,
		entries: e.ok ? Number(e.rows[0].c) : null,
		totalSum: e.ok ? Number(e.rows[0].total) : null,
		error: !integ.ok ? integ.error : (!s.ok ? s.error : (!e.ok ? e.error : "")),
	};
}

// ---------- 备份 / 留档 ----------

function stampNow() {
	return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z").replace("T", "T");
}

export function backupLegacyFiles({ legacy, dbFile, backupDir } = {}) {
	const stamp = stampNow();
	const dir = backupDir || join(dirname(dbFile), `backup-sqlite-migration-${stamp}`);
	const entries = [];
	try {
		mkdirSync(dir, { recursive: true, mode: 0o700 });
		for (const [key, p] of Object.entries(legacy || {})) {
			if (!p || !existsSync(p)) continue;
			const st = statSync(p);
			const dest = join(dir, `${key}-${p.split("/").pop()}`.replace(/^([a-z]+)-/, ""));
			copyFileSync(p, dest);
			try { chmodSync(dest, 0o600); } catch { /* ignore */ }
			entries.push({
				key, source: p, backup: dest,
				sha256: sha256File(p), bytes: st.size,
				mode: st.mode & 0o777, uid: st.uid, gid: st.gid,
			});
		}
		const manifest = {
			schema: 1, kind: "sqlite-migration-backup", createdAt: new Date().toISOString(),
			appId: APP_ID, dbFile, files: entries,
		};
		writeFileSync(join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
		return { ok: true, dir, files: entries, manifest };
	} catch (err) {
		return { ok: false, error: `备份旧文件失败：${String(err?.message ?? err)}`, dir, files: entries };
	}
}

export function archiveLegacyFiles({ legacy, dbFile, migration, backupDir } = {}) {
	const dir = join(dirname(dbFile), "legacy-json");
	const moved = [];
	const errors = [];
	try {
		mkdirSync(dir, { recursive: true, mode: 0o700 });
		for (const [key, p] of Object.entries(legacy || {})) {
			if (!p || !existsSync(p)) continue;
			const dest = join(dir, p.split("/").pop());
			const hash = sha256File(p);
			if (existsSync(dest)) {
				if (sha256File(dest) === hash) {
					try { unlinkSync(p); moved.push({ key, target: dest, sha256: hash, deduped: true }); } catch (err) { errors.push(`${p}: ${String(err?.message ?? err)}`); }
				} else {
					errors.push(`${p}: 留档目标已存在且内容不同（${dest}）`);
				}
				continue;
			}
			renameSync(p, dest);
			try { chmodSync(dest, 0o400); } catch { /* ignore */ }
			moved.push({ key, target: dest, sha256: hash });
		}
		const manifestPath = join(dir, "migration-manifest.json");
		let prev = {};
		try { prev = JSON.parse(readFileSync(manifestPath, "utf8")); } catch { prev = {}; }
		const manifest = {
			...prev,
			schema: 1, appId: APP_ID, schemaVersion: SCHEMA_VERSION,
			migratedAt: prev.migratedAt || new Date().toISOString(),
			dbFile,
			backupDir: backupDir || prev.backupDir || "",
			stats: migration?.stats || prev.stats || null,
			files: (() => {
				const byKey = new Map();
				for (const f of Array.isArray(prev.files) ? prev.files : []) {
					if (f && typeof f === "object" && typeof f.key === "string" && f.key && !byKey.has(f.key)) byKey.set(f.key, f);
				}
				for (const m of moved) if (m && typeof m.key === "string" && m.key) byKey.set(m.key, m);
				return [...byKey.values()];
			})(),
		};
		writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
		return { ok: errors.length === 0, dir, moved, errors, manifest };
	} catch (err) {
		return { ok: false, error: `旧 JSON 留档失败：${String(err?.message ?? err)}`, dir, moved, errors };
	}
}

// ---------- 迁移锁 ----------

async function acquireMigrationLock(dbFile, waitMs = 8000) {
	const lockFile = `${dbFile}.migrate.lock`;
	const deadline = Date.now() + Math.max(0, Number(waitMs) || 0);
	mkdirSync(dirname(dbFile), { recursive: true, mode: 0o700 });
	for (;;) {
		try {
			const fd = openSync(lockFile, "wx");
			try { writeFileSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); } catch { /* ignore */ }
			closeSync(fd);
			return { ok: true, lockFile, release() { try { unlinkSync(lockFile); } catch { /* ignore */ } } };
		} catch (err) {
			if (!err || err.code !== "EEXIST") return { ok: false, error: `拿迁移锁失败：${String(err?.message ?? err)}` };
			try {
				const st = statSync(lockFile);
				if (Date.now() - st.mtimeMs > 10 * 60 * 1000) { unlinkSync(lockFile); continue; }
			} catch { /* 锁刚消失或不可读：重试 */ }
			if (Date.now() >= deadline) return { ok: false, error: "迁移锁被其他实例占用（等待超时）" };
			await new Promise((r) => setTimeout(r, 120));
		}
	}
}

function cleanupTemp(tempDb) {
	for (const p of [tempDb, `${tempDb}-wal`, `${tempDb}-shm`]) {
		try { if (existsSync(p)) unlinkSync(p); } catch { /* ignore */ }
	}
}

// ---------- 迁移 / 自动迁移 / 回滚 ----------

/**
 * 显式迁移：旧 JSON → 新库；先备份、临时库导入、校验、原子改名、归档旧 JSON。
 * 不覆盖已存在的库（already:true）。失败时旧 JSON 原样保留，不产生最终库。
 */
export async function migrateLegacy({ legacy, dbFile, backupDir, logger, lockWaitMs = 8000 } = {}) {
	const log = typeof logger === "function" ? logger : () => {};
	if (existsSync(dbFile)) {
		const store = openLedgerSqliteStore({ file: dbFile, onError: log });
		if (store.ok) return { ok: true, already: true, store, dbFile };
		return { ok: false, error: `库已存在但无法打开：${store.error}`, dbFile };
	}
	const legacyData = readLegacyData({ legacy });
	if (!legacyData.ok) return { ok: false, error: legacyData.error, dbFile };
	if (!legacyData.files.length) return { ok: false, error: "没有可迁移的旧 JSON 文件", dbFile };
	const lock = await acquireMigrationLock(dbFile, lockWaitMs);
	if (!lock.ok) return { ok: false, error: lock.error, dbFile };
	let tempDb = "";
	try {
		if (existsSync(dbFile)) {
			const store = openLedgerSqliteStore({ file: dbFile, onError: log });
			return store.ok ? { ok: true, already: true, store, dbFile } : { ok: false, error: `库已存在但无法打开：${store.error}`, dbFile };
		}
		const backup = backupLegacyFiles({ legacy, dbFile, backupDir });
		if (!backup.ok) return { ok: false, error: backup.error, dbFile };
		tempDb = `${dbFile}.migrating-${process.pid}-${Date.now()}`;
		cleanupTemp(tempDb);
		const temp = openLedgerSqliteStore({ file: tempDb, onError: log });
		if (!temp.ok) throw new Error(`创建临时库失败：${temp.error}`);
		const imported = importLegacy(temp, legacyData.data);
		if (!imported.ok) { temp.close(); throw new Error(`导入失败：${imported.error}`); }
		const verified = verifyStoreAgainstLegacy(temp, legacyData.data);
		if (!verified.ok) { temp.close(); throw new Error(`对撞失败：${JSON.stringify(verified.checks.filter((c) => !c.pass))}`); }
		const cp = temp.checkpoint();
		if (!cp.ok) { temp.close(); throw new Error(`checkpoint 失败：${cp.error}`); }
		temp.close();
		const walSize = existsSync(`${tempDb}-wal`) ? statSync(`${tempDb}-wal`).size : 0;
		if (walSize > 0) throw new Error(`临时库 WAL 未归零（${walSize} B），拒绝切换`);
		cleanupTemp(`${tempDb}-wal`);
		cleanupTemp(`${tempDb}-shm`);
		renameSync(tempDb, dbFile);
		tempDb = "";
		const store = openLedgerSqliteStore({ file: dbFile, onError: log });
		if (!store.ok) throw new Error(`切换后打开失败：${store.error}`);
		const archive = archiveLegacyFiles({ legacy, dbFile, migration: { stats: legacyData.stats }, backupDir: backup.dir });
		if (!archive.ok) log(`dsh-cost-ledger: 旧 JSON 留档有告警：${archive.error || archive.errors.join("; ")}`);
		log(`dsh-cost-ledger: 旧 JSON 迁移完成 sessions=${legacyData.stats.sessions} entries=${legacyData.stats.entries}；备份 ${backup.dir}`);
		return {
			ok: true, already: false, store, dbFile,
			stats: legacyData.stats, backupDir: backup.dir, checks: verified.checks,
			archive: { dir: archive.dir, ok: archive.ok, errors: archive.errors },
		};
	} catch (err) {
		if (tempDb) cleanupTemp(tempDb);
		return { ok: false, error: String(err?.message ?? err), dbFile };
	} finally {
		lock.release();
	}
}

/**
 * 插件启动入口：决定使用 SQLite 或降级（2026-12-17 收紧：运行时只写 SQLite，旧 JSON 仅迁移输入/只读应急）。
 * - 库存在：打开；失败 ⇒ degraded（不改写旧 JSON）
 * - 库不存在 + 旧 JSON 存在：自动迁移；失败 ⇒ degraded（旧 JSON 原样保留、仅只读可看，下次启动重试迁移）
 * - 库不存在 + 无旧 JSON：新建空库；失败 ⇒ degraded
 */
export async function ensureLedgerStorage({ pluginData, dbFile, legacy, backupDir, onError, logger, lockWaitMs = 8000 } = {}) {
	const paths = legacy || resolveLegacyPaths(pluginData);
	const file = dbFile || resolveDbFile(pluginData);
	const log = typeof logger === "function" ? logger : () => {};
	const hasLegacy = Object.values(paths).some((p) => p && existsSync(p));
	if (existsSync(file)) {
		const store = openLedgerSqliteStore({ file, onError });
		if (store.ok) {
			const archive = archiveLegacyFiles({ legacy: paths, dbFile: file, backupDir });
			return { ok: true, mode: "sqlite", store, dbFile: file, archive };
		}
		log(`dsh-cost-ledger: 账本库存在但打开失败：${store.error}`);
		return { ok: false, mode: "degraded", store: null, dbFile: file, error: store.error };
	}
	if (hasLegacy) {
		const mig = await migrateLegacy({ legacy: paths, dbFile: file, backupDir, logger: log, lockWaitMs });
		if (mig.ok) return { ok: true, mode: "sqlite", store: mig.store, dbFile: file, migration: mig };
		log(`dsh-cost-ledger: 自动迁移失败，旧 JSON 只读保留：${mig.error}`);
		return { ok: false, mode: "degraded", store: null, dbFile: file, error: mig.error };
	}
	const store = openLedgerSqliteStore({ file, onError });
	if (store.ok) return { ok: true, mode: "sqlite", store, dbFile: file, fresh: true };
	return { ok: false, mode: "degraded", store: null, dbFile: file, error: store.error };
}

/** 回滚：优先 fromDir（export 导出的最新数据）→ backupDir（迁移时备份）→ legacy-json 留档；DB 三件旁置，不删。 */
export function rollbackLegacy({ legacy, dbFile, backupDir, fromDir = "", stamp } = {}) {
	const paths = legacy || {};
	const ts = stamp || stampNow();
	const rollbackDir = join(dirname(dbFile), `rollback-${ts}`);
	const restored = [];
	const errors = [];
	const findBackup = (key, originalName, sha) => {
		if (fromDir) {
			const exp = join(fromDir, originalName);
			if (existsSync(exp)) return { file: exp, from: "export" };
		}
		if (backupDir) {
			const dirs = [backupDir, backupDir];
			for (const dir of dirs) {
				for (const candidate of [join(dir, originalName), join(dir, `${key}-${originalName}`)]) {
					if (existsSync(candidate)) return { file: candidate, from: "backup" };
				}
			}
		}
		const arch = join(dirname(dbFile), "legacy-json", originalName);
		if (existsSync(arch)) return { file: arch, from: "legacy-json" };
		return null;
	};
	let manifest = null;
	if (backupDir) {
		try { manifest = JSON.parse(readFileSync(join(backupDir, "manifest.json"), "utf8")); } catch { manifest = null; }
	}
	for (const [key, label] of [["ledger", "cost-ledger.json"], ["settings", "settings.json"], ["ui", "ui.json"], ["quota", "quota-state.json"]]) {
		const dest = paths[key];
		if (!dest) continue;
		let entry = manifest?.files?.find((f) => f.key === key);
		const src = findBackup(key, label, entry?.sha256);
		if (!src) { continue; }
		if (src.from === "export") entry = null; // 导出件不套迁移时备份的属主/权限；统一 0600
		try {
			if (existsSync(dest)) { errors.push(`${dest} 已存在，拒绝覆盖`); continue; }
			copyFileSync(src.file, dest);
			if (entry && Number.isInteger(entry.mode)) { try { chmodSync(dest, secretMode(entry.mode)); } catch { /* ignore */ } }
			else { try { chmodSync(dest, 0o600); } catch { /* ignore */ } }
			if (entry && Number.isInteger(entry.uid) && Number.isInteger(entry.gid)) { try { chownSync(dest, entry.uid, entry.gid); } catch { /* ignore */ } }
			const hash = sha256File(dest);
			if (entry?.sha256 && hash !== entry.sha256) throw new Error("sha256 校验不符");
			restored.push({ key, dest, from: src.from, sha256: hash });
		} catch (err) {
			errors.push(`${label}: ${String(err?.message ?? err)}`);
		}
	}
	let movedDb = [];
	try {
		if (existsSync(dbFile) || existsSync(`${dbFile}-wal`) || existsSync(`${dbFile}-shm`)) {
			mkdirSync(rollbackDir, { recursive: true, mode: 0o700 });
			for (const [suffix, name] of [["", "cost-ledger.db"], ["-wal", "cost-ledger.db-wal"], ["-shm", "cost-ledger.db-shm"]]) {
				const p = dbFile + suffix;
				if (!existsSync(p)) continue;
				renameSync(p, join(rollbackDir, name));
				movedDb.push(join(rollbackDir, name));
			}
		}
	} catch (err) {
		errors.push(`DB 旁置失败：${String(err?.message ?? err)}`);
	}
	return { ok: errors.length === 0, restored, movedDb, rollbackDir, errors };
}
