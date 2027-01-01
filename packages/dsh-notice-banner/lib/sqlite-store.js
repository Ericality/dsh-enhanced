/**
 * dsh-notice-banner · SQLite 持久层（0.15.0）
 *
 * 数据面：`$DSH_HOME/plugin-data/notice-banner/notice-banner.db`（WAL/FULL/0600、application_id=NBNR、
 * user_version 事务内迁移、busy_timeout），统一经 `@ericality/dsh-sqlite-store` 访问。
 *
 * 本模块只处理：schema、打开、旧 JSON 文件读取/备份/归档/锁/导出/回滚与文件级工具；
 * 业务派生（索引/行事实/oplog/rollup 语义）在 `lib/store.js`，迁移编排在 `lib/migrate.js`。
 * 不碰宿主 ctx/seam，不写旧 JSON（除备份/归档/回滚/导出工具显式调用）。
 */
import { createHash } from "node:crypto";
import {
	chmodSync, chownSync, closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, openSync,
	readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

// S3 独立性审计：helper 只允许动态 import（静态 import 记 RED）；TLA 在模块求值完成前就绪。
const { openStore, appIdFromTag } = await import("@ericality/dsh-sqlite-store");

export const APP_ID = "NBNR";
export const APP_ID_NUM = appIdFromTag(APP_ID);
export const SCHEMA_VERSION = 1;
export const DB_FILE_NAME = "notice-banner.db";
export const LEGACY_STATE_DIR = "notice-state";
export const LEGACY_ARCHIVE_DIR = "legacy-json";
export const LEGACY_ACK_FILE = "reject-acks.json";

export const MIGRATIONS = [{
	version: 1,
	up(tx) {
		tx.exec(`
CREATE TABLE session_rollup (
  session_id TEXT PRIMARY KEY NOT NULL,
  has_shard INTEGER NOT NULL DEFAULT 0,
  has_index INTEGER NOT NULL DEFAULT 0,
  slots_present INTEGER NOT NULL DEFAULT 0,
  index_updated_at TEXT,
  index_updated_at_ms INTEGER,
  counters_cards INTEGER,
  counters_placed INTEGER,
  counters_unplaced INTEGER,
  counters_slots INTEGER,
  counters_malformed_slots INTEGER,
  counters_adopt_ambiguous INTEGER,
  counters_session_cards INTEGER,
  counters_orphans INTEGER,
  counters_unknown_row_types INTEGER,
  row_unknown_ok INTEGER NOT NULL DEFAULT 0,
  row_unknown_filtered INTEGER,
  legacy_historic INTEGER NOT NULL DEFAULT 0,
  legacy_consumed_raw INTEGER NOT NULL DEFAULT 0,
  anomaly_no_anchor INTEGER NOT NULL DEFAULT 0,
  anomaly_anchor_mismatch INTEGER NOT NULL DEFAULT 0,
  anomaly_rowless_unknown INTEGER NOT NULL DEFAULT 0,
  level_row INTEGER NOT NULL DEFAULT 0,
  level_session INTEGER NOT NULL DEFAULT 0,
  level_global INTEGER NOT NULL DEFAULT 0,
  level_undeclared INTEGER NOT NULL DEFAULT 0,
  anomaly_samples_json TEXT,
  render_last_at_ms INTEGER,
  render_last_unplaced REAL,
  render_last_unplaced_renderable REAL,
  render_last_pending_no_node REAL,
  render_stale_count INTEGER NOT NULL DEFAULT 0,
  unplaced_effective REAL,
  oplog_total_bytes INTEGER NOT NULL DEFAULT 0,
  oplog_last_seq INTEGER NOT NULL DEFAULT 0,
  oplog_last_ord INTEGER NOT NULL DEFAULT -1,
  oplog_bad_lines INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);
CREATE TABLE session_index (
  session_id TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  v INTEGER,
  order_hash TEXT,
  updated_at TEXT,
  updated_at_ms INTEGER,
  counters_json TEXT,
  counters_cards INTEGER,
  counters_placed INTEGER,
  counters_unplaced INTEGER,
  counters_slots INTEGER,
  counters_malformed_slots INTEGER,
  counters_adopt_ambiguous INTEGER,
  counters_session_cards INTEGER,
  counters_orphans INTEGER,
  counters_unknown_row_types INTEGER,
  cards_count INTEGER,
  placed_count INTEGER,
  unplaced_count INTEGER,
  session_cards_count INTEGER,
  slots_count INTEGER
);
CREATE TABLE session_slots (
  session_id TEXT PRIMARY KEY NOT NULL,
  face_json TEXT NOT NULL,
  rows_json TEXT NOT NULL,
  stats_json TEXT,
  observed_seq INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE session_entries (
  session_id TEXT NOT NULL,
  ord INTEGER NOT NULL,
  entry_json TEXT NOT NULL,
  card_id TEXT,
  kind TEXT,
  at INTEGER,
  PRIMARY KEY (session_id, ord)
);
CREATE INDEX idx_entries_card ON session_entries(session_id, card_id);
CREATE TABLE oplog_events (
  session_id TEXT NOT NULL,
  ord INTEGER NOT NULL,
  seq INTEGER,
  at TEXT,
  op TEXT,
  owner TEXT,
  card_id TEXT,
  slot_id TEXT,
  result TEXT,
  reason TEXT,
  line_start INTEGER NOT NULL DEFAULT 0,
  line_len INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL,
  render_expect REAL,
  render_actual REAL,
  render_unplaced REAL,
  render_unplaced_renderable REAL,
  render_cards REAL,
  render_cards_panel REAL,
  render_visible INTEGER,
  render_pending_no_node REAL,
  render_counters_json TEXT,
  PRIMARY KEY (session_id, ord)
);
CREATE INDEX idx_oplog_seq ON oplog_events(session_id, seq);
CREATE INDEX idx_oplog_op ON oplog_events(session_id, op, ord);
CREATE INDEX idx_oplog_result ON oplog_events(result, session_id, ord);
CREATE INDEX idx_oplog_line ON oplog_events(result, session_id, line_start);
CREATE TABLE reject_acks (
  session_id TEXT PRIMARY KEY NOT NULL,
  acked_seq INTEGER NOT NULL DEFAULT 0,
  at TEXT,
  note TEXT,
  raw_json TEXT
);
`);
	},
}];

export function resolveDataRoot() {
	return dirname(resolveLegacyDir());
}

/** 旧 JSON 状态根：沿用 `DSH_NOTICE_DIR` 覆盖（测试/回滚）或默认 `$DSH_HOME/plugin-data/notice-banner/notice-state`。 */
export function resolveLegacyDir() {
	if (typeof process.env.DSH_NOTICE_DIR === "string" && process.env.DSH_NOTICE_DIR.trim()) return process.env.DSH_NOTICE_DIR.trim();
	const home = process.env.DSH_HOME || join(homedir(), ".dsh");
	return join(home, "plugin-data", "notice-banner", LEGACY_STATE_DIR);
}

export function resolveDbFile() {
	if (typeof process.env.DSH_NOTICE_DB_FILE === "string" && process.env.DSH_NOTICE_DB_FILE.trim()) return process.env.DSH_NOTICE_DB_FILE.trim();
	return join(resolveDataRoot(), DB_FILE_NAME);
}

export function openNoticeStore({ file, readOnly = false, timeoutMs = 5000, onError } = {}) {
	const target = file || resolveDbFile();
	return openStore({
		file: target,
		appId: APP_ID,
		schemaVersion: SCHEMA_VERSION,
		migrations: MIGRATIONS,
		timeoutMs: Number.isFinite(timeoutMs) && timeoutMs >= 0 ? timeoutMs : 5000,
		readOnly: readOnly === true,
		onError,
	});
}

function codeOf(err) {
	return String(err?.code ?? err?.message ?? err);
}

export function dirEntries(dir) {
	try { return readdirSync(dir); } catch { return []; }
}

/** 旧数据是否存在（任一有效文件/目录非空）——决定：可降级只读旧 JSON，或新建空库。 */
export function legacyHasData(dir = resolveLegacyDir()) {
	if (!existsSync(dir)) return false;
	try {
		const list = readdirSync(dir);
		for (const name of list) {
			if (name.startsWith(".")) continue;
			if (name === "index" || name === "slots" || name === "oplog") {
				if (dirEntries(join(dir, name)).some((f) => /\.(json|jsonl)$/.test(f))) return true;
			} else if (name.endsWith(".json")) return true;
		}
	} catch { return false; }
	return false;
}

/** 旧目录的活跃文件清单（与旧读面一致：排除 `.bak-`/`.tmp-` 等非活跃文件）。 */
export function legacyInventory(dir = resolveLegacyDir()) {
	const top = dirEntries(dir);
	const shards = top.filter((f) => f.endsWith(".json") && f !== LEGACY_ACK_FILE);
	const index = dirEntries(join(dir, "index")).filter((f) => f.endsWith(".json") && !f.includes(".bak-") && !f.includes(".tmp-"));
	const slots = dirEntries(join(dir, "slots")).filter((f) => f.endsWith(".json") && !f.includes(".bak-") && !f.includes(".tmp-"));
	const oplog = dirEntries(join(dir, "oplog")).filter((f) => f.endsWith(".jsonl"));
	const ackFile = join(dir, LEGACY_ACK_FILE);
	const ack = existsSync(ackFile) ? readJsonFile(ackFile) : { present: false, value: null };
	return { dir, shards, index, slots, oplog, ackFile, ack, top };
}

export function canonical(value) {
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map((v) => canonical(v)).join(",")}]`;
	const keys = Object.keys(value).sort();
	return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
}

export function sha256File(file) {
	return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function readJsonFile(file, { allowMissing = false } = {}) {
	if (!existsSync(file)) {
		if (allowMissing) return { present: false, value: null, sha256: "", bytes: 0 };
		return { present: false, error: `文件不存在：${file}` };
	}
	try {
		const text = readFileSync(file, "utf8");
		return { present: true, value: JSON.parse(text), sha256: createHash("sha256").update(text).digest("hex"), bytes: Buffer.byteLength(text) };
	} catch (err) {
		return { present: false, error: `读取/解析失败 ${file}: ${codeOf(err)}` };
	}
}

export function stampNow(d = new Date()) {
	return d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

export function tempDbPath(dbFile) {
	return `${dbFile}.migrating-${process.pid}-${Date.now()}`;
}

export function cleanupTempDb(tempDb) {
	for (const p of [tempDb, `${tempDb}-wal`, `${tempDb}-shm`]) {
		try { if (p && existsSync(p)) unlinkSync(p); } catch { /* ignore */ }
	}
}

/* ------------------------------------------------------------------ 迁移锁 / 停写校验 */

export async function acquireMigrationLock({ dbFile, waitMs = 8000 } = {}) {
	const lockFile = `${dbFile}.migrate.lock`;
	const deadline = Date.now() + Math.max(0, Number(waitMs) || 0);
	mkdirSync(dirname(dbFile), { recursive: true, mode: 0o700 });
	for (;;) {
		try {
			const fd = openSync(lockFile, "wx", 0o600);
			try { writeFileSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString(), tool: "notice-banner-migrate" })); } catch { /* ignore */ }
			closeSync(fd);
			try { chmodSync(lockFile, 0o600); } catch { /* ignore */ }
			return { ok: true, lockFile, release() { try { unlinkSync(lockFile); } catch { /* ignore */ } } };
		} catch (err) {
			if (codeOf(err) !== "EEXIST") return { ok: false, error: `拿迁移锁失败：${codeOf(err)}` };
			try {
				const st = statSync(lockFile);
				if (Date.now() - st.mtimeMs > 10 * 60 * 1000) { try { unlinkSync(lockFile); } catch { /* ignore */ } continue; }
			} catch { /* 锁刚释放/不可读：重试 */ }
			if (Date.now() >= deadline) return { ok: false, error: `迁移锁被占用（${lockFile}；等待超时）` };
			await new Promise((r) => setTimeout(r, 120));
		}
	}
}

/** 旧写者工具锁（`.banner-writer.lock`）：新鲜则拒绝迁移（避免工具与迁移并发）。 */
export function writerLockFresh(legacyDir = resolveLegacyDir()) {
	const file = join(legacyDir, ".banner-writer.lock");
	let st;
	try { st = statSync(file); } catch { return { fresh: false, absent: true }; }
	if (Date.now() - st.mtimeMs >= 120000) return { fresh: false, stale: true, file };
	let body = {};
	try { body = JSON.parse(readFileSync(file, "utf8")); } catch { body = {}; }
	const pid = Number.isInteger(body?.pid) ? body.pid : null;
	let alive = null;
	if (pid !== null && pid > 0) {
		try { process.kill(pid, 0); alive = true; } catch (err) { alive = String(err?.code ?? "") === "EPERM"; }
	}
	return { fresh: alive === true || alive === null, file, pid, alive };
}

/** 旧目录文件指纹（size+mtimeMs+ino），用于迁移期间检测并发写入（迁移必须停写）。 */
export function legacyFingerprint(dir = resolveLegacyDir()) {
	const out = new Map();
	const walk = (d, rel) => {
		let names = [];
		try { names = readdirSync(d); } catch { return; }
		for (const name of names.sort()) {
			const p = join(d, name);
			const r = rel ? `${rel}/${name}` : name;
			let st;
			try { st = lstatSync(p); } catch { continue; }
			if (st.isDirectory()) { walk(p, r); continue; }
			out.set(r, `${st.size}:${Math.round(st.mtimeMs)}:${st.ino}`);
		}
	};
	walk(dir, "");
	return out;
}

export function diffFingerprint(a, b) {
	const changed = [];
	const added = [];
	const removed = [];
	for (const [k, v] of b) {
		if (!a.has(k)) added.push(k);
		else if (a.get(k) !== v) changed.push(k);
	}
	for (const k of a.keys()) if (!b.has(k)) removed.push(k);
	return { changed, added, removed, equal: changed.length === 0 && added.length === 0 && removed.length === 0 };
}

/* ------------------------------------------------------------------ 备份 / 归档 / 回滚 */

function walkFiles(dir, rel = "", acc = []) {
	let names = [];
	try { names = readdirSync(dir); } catch { return acc; }
	for (const name of names.sort()) {
		const p = join(dir, name);
		const r = rel ? `${rel}/${name}` : name;
		let st;
		try { st = lstatSync(p); } catch { continue; }
		if (st.isDirectory()) walkFiles(p, r, acc);
		else if (st.isFile()) acc.push({ rel: r, abs: p, st });
	}
	return acc;
}

function copyFilePreserve(src, dest, st) {
	mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
	copyFileSync(src, dest);
	try { chmodSync(dest, st.mode & 0o777); } catch { /* ignore */ }
	try { chownSync(dest, st.uid, st.gid); } catch { /* ignore */ }
}

/**
 * 迁移备份：完整复制 notice-state（含非活跃 .bak 文件）＋ 已存在的 DB 三件（含 WAL/SHM）。
 * manifest.json 记录每个文件 sha256/mode/uid/gid/bytes。调用方仍需自行备份 profile 与旧包。
 * 备份目标已存在时拒绝（防覆盖旧备份）。
 */
export function backupMigration({ legacyDir = resolveLegacyDir(), dbFile = resolveDbFile(), backupDir, dbBackupDir } = {}) {
	const stamp = stampNow();
	const target = backupDir || join(dirname(dbFile), `backup-sqlite-migration-${stamp}`);
	if (existsSync(target)) return { ok: false, error: `备份目录已存在：${target}` };
	const files = [];
	const dbFiles = [];
	try {
		mkdirSync(target, { recursive: true, mode: 0o700 });
		if (existsSync(legacyDir)) {
			const destRoot = join(target, LEGACY_STATE_DIR);
			for (const item of walkFiles(legacyDir)) {
				const dest = join(destRoot, item.rel);
				copyFilePreserve(item.abs, dest, item.st);
				const sha = sha256File(item.abs);
				files.push({ rel: item.rel, source: item.abs, backup: dest, sha256: sha, bytes: item.st.size, mode: item.st.mode & 0o777, uid: item.st.uid, gid: item.st.gid });
			}
		}
		// 已存在的 DB 三件（WAL/SHM）也纳入迁移备份（重跑/已有库场景）
		const dbDir = dbBackupDir || join(target, "db");
		const dbBase = basename(dbFile);
		for (const [suffix, label] of [["", dbBase], ["-wal", `${dbBase}-wal`], ["-shm", `${dbBase}-shm`]]) {
			const p = dbFile + suffix;
			if (!existsSync(p)) continue;
			mkdirSync(dbDir, { recursive: true, mode: 0o700 });
			const dest = join(dbDir, label);
			const st = statSync(p);
			copyFilePreserve(p, dest, st);
			dbFiles.push({ source: p, backup: dest, sha256: sha256File(p), bytes: st.size, mode: st.mode & 0o777, uid: st.uid, gid: st.gid });
		}
		const manifest = {
			schema: 1, kind: "notice-banner-sqlite-migration-backup", createdAt: new Date().toISOString(),
			appId: APP_ID, schemaVersion: SCHEMA_VERSION, legacyDir, dbFile, files, dbFiles,
		};
		writeFileSync(join(target, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
		return { ok: true, dir: target, files, dbFiles, manifest };
	} catch (err) {
		return { ok: false, error: `迁移备份失败：${codeOf(err)}`, dir: target, files, dbFiles };
	}
}

/** 旧 JSON 归档：notice-state 整体移入 `<dataRoot>/legacy-json/notice-state`，文件 0400（只读留档）。 */
export function archiveLegacyState({ legacyDir = resolveLegacyDir(), dataRoot = dirname(legacyDir), migration = null } = {}) {
	const archiveRoot = join(dataRoot, LEGACY_ARCHIVE_DIR);
	const dest = join(archiveRoot, LEGACY_STATE_DIR);
	const moved = [];
	const errors = [];
	try {
		if (!existsSync(legacyDir)) return { ok: true, dir: archiveRoot, dest, moved, errors, already: true };
		if (existsSync(dest)) return { ok: false, error: `归档目标已存在：${dest}`, dir: archiveRoot, dest, moved, errors };
		mkdirSync(archiveRoot, { recursive: true, mode: 0o700 });
		try {
			renameSync(legacyDir, dest);
		} catch {
			// 跨设备：复制后删除
			for (const item of walkFiles(legacyDir)) {
				const to = join(dest, item.rel);
				copyFilePreserve(item.abs, to, item.st);
				moved.push({ rel: item.rel, target: to });
			}
			rmSync(legacyDir, { recursive: true, force: true });
		}
		let readonlyFailed = 0;
		for (const item of walkFiles(dest)) {
			try { chmodSync(item.abs, 0o400); moved.push({ rel: item.rel, target: item.abs, mode: 0o400 }); }
			catch { readonlyFailed += 1; }
		}
		try { chmodSync(dest, 0o500); } catch { /* ignore */ }
		const manifest = {
			schema: 1, appId: APP_ID, schemaVersion: SCHEMA_VERSION, kind: "notice-banner-legacy-json-archive",
			migratedAt: new Date().toISOString(), legacyDir, archiveDir: dest,
			stats: migration?.stats || null, fileCount: moved.length, readonlyFailed,
		};
		writeFileSync(join(archiveRoot, "archive-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
		return { ok: errors.length === 0, dir: archiveRoot, dest, moved: moved.length, errors, manifest, readonlyFailed };
	} catch (err) {
		return { ok: false, error: `旧 JSON 归档失败：${codeOf(err)}`, dir: archiveRoot, dest, moved, errors };
	}
}

function copyTree(srcRoot, destRoot, { modeOverride = null } = {}) {
	mkdirSync(destRoot, { recursive: true, mode: 0o700 });
	const files = [];
	for (const item of walkFiles(srcRoot)) {
		const dest = join(destRoot, item.rel);
		mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
		copyFileSync(item.abs, dest);
		const mode = modeOverride !== null ? modeOverride : (item.st.mode & 0o777);
		try { chmodSync(dest, mode); } catch { /* ignore */ }
		files.push({ rel: item.rel, dest, mode });
	}
	return files;
}

/** 找出可恢复的 legacy 源目录：fromDir（export 目录/其 notice-state 子目录）→ backupDir（备份根或其 notice-state）→ 归档。 */
function resolveRestoreSource({ legacyDir, backupDir, fromDir }) {
	const candidates = [];
	if (fromDir) {
		candidates.push({ dir: join(fromDir, LEGACY_STATE_DIR), kind: "export" }, { dir: fromDir, kind: "export" });
	}
	if (backupDir) {
		candidates.push({ dir: join(backupDir, LEGACY_STATE_DIR), kind: "backup" }, { dir: backupDir, kind: "backup" });
	}
	const dataRoot = dirname(legacyDir);
	candidates.push({ dir: join(dataRoot, LEGACY_ARCHIVE_DIR, LEGACY_STATE_DIR), kind: "archive" });
	for (const c of candidates) {
		try {
			if (existsSync(c.dir) && statSync(c.dir).isDirectory() && readdirSync(c.dir).length > 0) return c;
		} catch { /* ignore */ }
	}
	return null;
}

/**
 * 回滚：恢复旧 JSON notice-state（来自 export / 迁移备份 / 0400 归档；优先 export=保留迁移后增量），
 * 并把 DB 三件旁置到 `rollback-<stamp>/`（不删）。恢复后旧 0.14.2 读面可读。
 */
export function rollbackNoticeState({ legacyDir = resolveLegacyDir(), dbFile = resolveDbFile(), backupDir = "", fromDir = "", stamp } = {}) {
	const ts = stamp || stampNow();
	const dataRoot = dirname(dbFile);
	const rollbackDir = join(dataRoot, `rollback-${ts}`);
	const errors = [];
	const restored = [];
	let source = null;
	try {
		// 1) 先把 DB 三件旁置（不删；回滚不丢迁移后数据）
		if (existsSync(dbFile) || existsSync(`${dbFile}-wal`) || existsSync(`${dbFile}-shm`)) {
			mkdirSync(rollbackDir, { recursive: true, mode: 0o700 });
			for (const [suffix, name] of [["", DB_FILE_NAME], ["-wal", `${DB_FILE_NAME}-wal`], ["-shm", `${DB_FILE_NAME}-shm`]]) {
				const p = dbFile + suffix;
				if (!existsSync(p)) continue;
				const dest = join(rollbackDir, name);
				renameSync(p, dest);
				try { chmodSync(dest, 0o600); } catch { /* ignore */ }
				restored.push({ kind: "db-moved", from: p, to: dest });
			}
		}
		// 2) 恢复旧 JSON（不覆盖已存在且内容不同的文件）
		source = resolveRestoreSource({ legacyDir, backupDir, fromDir });
		if (!source) return { ok: false, error: "没有可恢复的旧 JSON 源（export/备份/归档均不可用）", rollbackDir, restored, errors, legacyDir };
		const srcRoot = source.dir;
		for (const item of walkFiles(srcRoot)) {
			const dest = join(legacyDir, item.rel);
			if (existsSync(dest)) {
				// 已存在：内容一致则跳过；不同则拒绝覆盖（保留现场）
				let same = false;
				try { same = sha256File(dest) === sha256File(item.abs); } catch { same = false; }
				if (same) { restored.push({ kind: "unchanged", dest, from: source.kind }); continue; }
				errors.push(`${dest} 已存在且内容不同，拒绝覆盖`);
				continue;
			}
			mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
			copyFileSync(item.abs, dest);
			const mode = source.kind === "backup" ? (item.st.mode & 0o777) : 0o600;
			try { chmodSync(dest, mode); } catch { /* ignore */ }
			restored.push({ kind: "restored", dest, from: source.kind, sha256: sha256File(dest), mode });
		}
		const manifest = {
			schema: 1, kind: "notice-banner-rollback", at: new Date().toISOString(),
			legacyDir, dbFile, source: { kind: source.kind, dir: srcRoot }, rollbackDir,
			restoredCount: restored.filter((r) => r.kind === "restored").length, errors,
		};
		try { writeFileSync(join(rollbackDir, "rollback-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 }); } catch { /* ignore */ }
		return { ok: errors.length === 0, legacyDir, source, rollbackDir, restored, errors };
	} catch (err) {
		errors.push(codeOf(err));
		return { ok: false, error: codeOf(err), legacyDir, source, rollbackDir, restored, errors };
	}
}

/* ------------------------------------------------------------------ DB → 旧 JSON 导出 */

/** 从 DB 导出完整旧 JSON 读面到 outDir（不覆盖已存在且不同的文件；输出 0600）。 */
export function exportDbToLegacyDir({ dbFile = resolveDbFile(), outDir, logger } = {}) {
	const log = typeof logger === "function" ? logger : () => {};
	if (!outDir) return { ok: false, error: "缺少导出目录 outDir" };
	const store = openNoticeStore({ file: dbFile, readOnly: true, onError: log });
	if (!store.ok) return { ok: false, error: `只读打开失败：${store.error}`, dbFile };
	const files = [];
	const write = (rel, text) => {
		const dest = join(outDir, rel);
		mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
		writeFileSync(dest, text, { encoding: "utf8", mode: 0o600 });
		try { chmodSync(dest, 0o600); } catch { /* ignore */ }
		files.push({ rel, bytes: Buffer.byteLength(text) });
	};
	try {
		const rollups = store.all("SELECT session_id, has_shard FROM session_rollup ORDER BY rowid");
		if (!rollups.ok) return { ok: false, error: rollups.error, dbFile };
		const sessions = rollups.rows.map((r) => String(r.session_id));
		let shardCount = 0, indexCount = 0, slotsCount = 0, oplogCount = 0, oplogRecords = 0;
		for (const key of sessions) {
			const shardFlag = store.get("SELECT has_shard FROM session_rollup WHERE session_id = ?", [key]);
			if (shardFlag.ok && Number(shardFlag.row?.has_shard) === 1) {
				const er = store.all("SELECT entry_json FROM session_entries WHERE session_id = ? ORDER BY ord", [key]);
				if (!er.ok) throw new Error(er.error);
				const entries = er.rows.map((r) => JSON.parse(r.entry_json));
				// 旧 writeShardFile 形状：2 空格缩进 + 末尾换行
				write(`${key}.json`, `${JSON.stringify(entries, null, 2)}\n`);
				shardCount += 1;
			}
			const ir = store.get("SELECT payload FROM session_index WHERE session_id = ?", [key]);
			if (ir.ok && ir.row) {
				const idx = JSON.parse(ir.row.payload);
				write(join("index", `${key}.json`), `${JSON.stringify(idx, null, 2)}\n`);
				indexCount += 1;
			}
			const sr = store.get("SELECT face_json FROM session_slots WHERE session_id = ?", [key]);
			if (sr.ok && sr.row) {
				const face = JSON.parse(sr.row.face_json);
				write(join("slots", `${key}.json`), `${JSON.stringify(face, null, 2)}\n`);
				slotsCount += 1;
			}
			const or = store.all("SELECT payload FROM oplog_events WHERE session_id = ? ORDER BY ord", [key]);
			if (or.ok && or.rows.length) {
				const lines = or.rows.map((r) => String(r.payload));
				write(join("oplog", `${key}.jsonl`), `${lines.join("\n")}\n`);
				oplogCount += 1;
				oplogRecords += lines.length;
			}
		}
		// reject-acks
		const metaRaw = store.kv.get("reject_acks_meta");
		const meta = metaRaw.ok && metaRaw.found && metaRaw.value && typeof metaRaw.value === "object" ? metaRaw.value : null;
		const ackRows = store.all("SELECT session_id, raw_json, acked_seq, at, note FROM reject_acks ORDER BY rowid");
		if (!ackRows.ok) throw new Error(ackRows.error);
		if (meta || ackRows.rows.length) {
			const sessionsObj = {};
			for (const row of ackRows.rows) {
				let val;
				if (row.raw_json) { try { val = JSON.parse(row.raw_json); } catch { val = null; } }
				if (val === null || val === undefined) {
					val = { ackedSeq: Number(row.acked_seq) || 0 };
					if (row.at !== null && row.at !== undefined) val.at = row.at;
					if (row.note !== null && row.note !== undefined) val.note = row.note;
				}
				sessionsObj[String(row.session_id)] = val;
			}
			const out = {
				version: meta?.version ?? 1,
				...(meta?.at !== undefined ? { at: meta.at } : {}),
				...(meta?.note !== undefined ? { note: meta.note } : {}),
				sessions: sessionsObj,
			};
			write(LEGACY_ACK_FILE, `${JSON.stringify(out, null, 2)}\n`);
		}
		const metaKv = store.kv.get("meta");
		const inspect = {
			integrity: store.integrityCheck().ok,
			rollups: sessions.length,
		};
		return {
			ok: true, dbFile, outDir, files, stats: { sessions: sessions.length, shards: shardCount, indexes: indexCount, slots: slotsCount, oplogs: oplogCount, oplogRecords }, inspect,
			meta: metaKv.ok && metaKv.found ? metaKv.value : null,
		};
	} catch (err) {
		return { ok: false, error: `导出失败：${codeOf(err)}`, dbFile, outDir, files };
	} finally {
		store.close();
	}
}

/* ------------------------------------------------------------------ 旧 JSON 读取（白盒对照/迁移/验证） */

export function legacyFileName(key, ext) {
	return `${key}${ext}`;
}

export function readLegacyShard(legacyDir, key) {
	const file = join(legacyDir, `${key}.json`);
	if (!existsSync(file)) return { present: false, entries: [] };
	const r = readJsonFile(file);
	if (r.error) return { present: true, error: r.error };
	if (!Array.isArray(r.value)) return { present: true, error: "shard-not-array" };
	return { present: true, entries: r.value, sha256: r.sha256, bytes: r.bytes };
}

export function readLegacyIndex(legacyDir, key) {
	const file = join(legacyDir, "index", `${key}.json`);
	if (!existsSync(file)) return { present: false, index: null };
	const r = readJsonFile(file);
	if (r.error) return { present: true, error: r.error };
	return { present: true, index: r.value, sha256: r.sha256 };
}

export function readLegacySlots(legacyDir, key) {
	const file = join(legacyDir, "slots", `${key}.json`);
	if (!existsSync(file)) return { present: false, face: null };
	const r = readJsonFile(file);
	if (r.error) return { present: true, error: r.error };
	return { present: true, face: r.value, sha256: r.sha256 };
}

export function readLegacyOplog(legacyDir, key) {
	const file = join(legacyDir, "oplog", `${key}.jsonl`);
	if (!existsSync(file)) return { present: false, records: [], badLines: 0, totalBytes: 0, text: "" };
	const text = readFileSync(file, "utf8");
	const records = [];
	let badLines = 0;
	const buf = Buffer.from(text, "utf8");
	let offset = 0;
	for (const rawLine of text.split("\n")) {
		const lineLen = Buffer.byteLength(rawLine, "utf8") + 1;
		if (rawLine.trim()) {
			try {
				const o = JSON.parse(rawLine);
				if (o && typeof o === "object" && !Array.isArray(o)) {
					records.push({ record: o, line: rawLine, lineStart: offset, lineLen: Math.min(lineLen, buf.length - offset) });
				} else badLines += 1;
			} catch { badLines += 1; }
		}
		offset += lineLen;
	}
	return { present: true, records, badLines, totalBytes: buf.length, text };
}

export function readLegacyRejectAcks(legacyDir) {
	const file = join(legacyDir, LEGACY_ACK_FILE);
	if (!existsSync(file)) return { present: false, raw: null, sessions: {}, meta: null };
	const r = readJsonFile(file);
	if (r.error) return { present: true, error: r.error, raw: null, sessions: {}, meta: null };
	const j = r.value && typeof r.value === "object" && !Array.isArray(r.value) ? r.value : {};
	const hasSessions = j && j.sessions && typeof j.sessions === "object" && !Array.isArray(j.sessions);
	const sessions = hasSessions ? j.sessions : j;
	const meta = hasSessions ? { version: j.version, at: j.at, note: j.note } : null;
	return { present: true, raw: r.value, sessions, meta, sha256: r.sha256 };
}
