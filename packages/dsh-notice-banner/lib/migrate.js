/**
 * dsh-notice-banner · 0.15.0 迁移/校验/导出/回滚编排（工具面，不在运行时 apply 路径调用）。
 * convert 必须停写（关插件/停服务）：迁移锁 + 旧写者锁 + 旧目录指纹前后对撞；失败不改旧 JSON。
 */
import { existsSync, statSync } from "node:fs";
import { dirname } from "node:path";
import {
	openNoticeStore, resolveDbFile, resolveLegacyDir, legacyInventory, readLegacyShard, readLegacyIndex,
	readLegacySlots, readLegacyOplog, readLegacyRejectAcks, backupMigration, archiveLegacyState,
	acquireMigrationLock, writerLockFresh, legacyFingerprint, diffFingerprint, tempDbPath, cleanupTempDb,
	canonical, exportDbToLegacyDir, rollbackNoticeState, LEGACY_STATE_DIR,
} from "./sqlite-store.js";
import { _migrateInsertSession } from "./store.js";

function logOf(logger) { return typeof logger === "function" ? logger : () => {}; }

function insertRejectAcks(store, ack) {
	if (!ack || !ack.present) return { ok: true, count: 0 };
	const sessions = ack.sessions && typeof ack.sessions === "object" ? ack.sessions : {};
	const rows = Object.entries(sessions);
	const tx = store.tx((h) => {
		for (const [sid, val] of rows) {
			const acked = typeof val === "number" ? val : Number(val?.ackedSeq);
			const ackedSeq = Number.isFinite(acked) ? acked : 0;
			const at = val && typeof val === "object" && typeof val.at === "string" ? val.at : null;
			const note = val && typeof val === "object" && typeof val.note === "string" ? val.note : null;
			h.run("INSERT OR REPLACE INTO reject_acks (session_id, acked_seq, at, note, raw_json) VALUES (?, ?, ?, ?, ?)", [String(sid), ackedSeq, at, note, JSON.stringify(val)]);
		}
		if (ack.meta) h.kv.set("reject_acks_meta", ack.meta);
	});
	return { ok: tx.ok, count: rows.length, error: tx.ok ? "" : tx.error };
}

export async function convertNoticeState({ pluginData, dbFile, legacyDir, backupDir, skipBackup = false, lockWaitMs = 8000, logger, onStep } = {}) {
	const log = logOf(logger);
	const step = (name, detail) => { if (typeof onStep === "function") { try { onStep(name, detail); } catch { /* ignore */ } } };
	const legacy = legacyDir || resolveLegacyDir();
	const db = dbFile || resolveDbFile();
	if (existsSync(db)) {
		const chk = openNoticeStore({ file: db, readOnly: true });
		if (chk.ok) { const st = chk.status(); chk.close(); return { ok: true, already: true, dbFile: db, legacyDir: legacy, status: st }; }
		return { ok: false, dbFile: db, error: `库已存在但无法打开（拒绝覆盖）：${chk.error}` };
	}
	const inv = legacyInventory(legacy);
	if (!inv.shards.length && !inv.index.length && !inv.slots.length && !inv.oplog.length) return { ok: false, dbFile: db, legacyDir: legacy, error: "没有可迁移的旧 notice-state 数据" };
	const lock = await acquireMigrationLock({ dbFile: db, waitMs: lockWaitMs });
	if (!lock.ok) return { ok: false, dbFile: db, legacyDir: legacy, error: lock.error };
	let tempDb = "";
	let backup = null;
	let tempStore = null;
	try {
		const wl = writerLockFresh(legacy);
		if (wl.fresh) return { ok: false, dbFile: db, legacyDir: legacy, error: `旧写者锁仍新鲜，拒绝迁移（${wl.file} pid=${wl.pid}）` };
		const fpBefore = legacyFingerprint(legacy);
		if (!skipBackup) {
			step("backup");
			backup = backupMigration({ legacyDir: legacy, dbFile: db, backupDir });
			if (!backup.ok) return { ok: false, dbFile: db, legacyDir: legacy, error: backup.error, backupDir: backup.dir };
		}
		step("create-temp-db");
		tempDb = tempDbPath(db);
		cleanupTempDb(tempDb);
		tempStore = openNoticeStore({ file: tempDb, onError: (m) => log(`[notice-db] ${m}`) });
		if (!tempStore.ok) throw new Error(`创建临时库失败：${tempStore.error}`);
		step("import");
		const ack = readLegacyRejectAcks(legacy);
		if (ack.error) throw new Error(`reject-acks.json 解析失败：${ack.error}`);
		const ackRes = insertRejectAcks(tempStore, ack);
		if (!ackRes.ok) throw new Error(`reject-acks 导入失败：${ackRes.error}`);
		// 会话键顺序：index（旧全局聚合顺序）→ shard → slots → oplog → reject-acks
		const keys = [];
		const seen = new Set();
		const add = (k) => { if (k && !seen.has(k)) { seen.add(k); keys.push(k); } };
		for (const f of inv.index) add(f.replace(/\.json$/, ""));
		for (const f of inv.shards) add(f.replace(/\.json$/, ""));
		for (const f of inv.slots) add(f.replace(/\.json$/, ""));
		for (const f of inv.oplog) add(f.replace(/\.jsonl$/, ""));
		if (ack.sessions) for (const sid of Object.keys(ack.sessions)) add(String(sid));
		let done = 0;
		let entriesCount = 0;
		let oplogRecords = 0;
		for (const key of keys) {
			const shard = readLegacyShard(legacy, key);
			if (shard.error) throw new Error(`会话 ${key} 分片损坏：${shard.error}`);
			const idx = readLegacyIndex(legacy, key);
			if (idx.error) throw new Error(`会话 ${key} 索引损坏：${idx.error}`);
			const slots = readLegacySlots(legacy, key);
			if (slots.error) throw new Error(`会话 ${key} slots 损坏：${slots.error}`);
			const op = readLegacyOplog(legacy, key);
			const payload = {
				shard: { present: shard.present, entries: shard.entries },
				index: { present: idx.present, index: idx.index },
				slots: { present: slots.present, face: slots.face, faceRaw: slots.text },
				oplog: { present: op.present, records: op.records, badLines: op.badLines, totalBytes: op.totalBytes },
			};
			const r = _migrateInsertSession(tempStore, key, payload);
			if (!r.ok) throw new Error(`会话 ${key} 导入失败：${r.error}`);
			entriesCount += shard.present ? shard.entries.length : 0;
			oplogRecords += op.records.length;
			done += 1;
			if (done % 100 === 0) { step("import", { done, total: keys.length }); log(`[convert] ${done}/${keys.length} sessions`); }
		}
		step("verify-temp");
		const ver = verifyWithStore(tempStore, legacy, inv);
		if (!ver.ok) throw new Error(`导入后对撞失败（${ver.diffs.length} 项）：${JSON.stringify(ver.diffs.slice(0, 5))}`);
		// 迁移期间停写校验
		const fpAfter = legacyFingerprint(legacy);
		const fd = diffFingerprint(fpBefore, fpAfter);
		if (!fd.equal) throw new Error(`迁移期间旧目录发生变化（未停写？）：changed=${fd.changed.length} added=${fd.added.length} removed=${fd.removed.length}`);
		step("finalize-db");
		const stats = {
			sessions: keys.length, shards: inv.shards.length, indexes: inv.index.length,
			slots: inv.slots.length, oplogs: inv.oplog.length, entries: entriesCount, oplogRecords,
			rejectAcks: ackRes.count, backupFiles: backup ? backup.files.length : 0,
		};
		tempStore.kv.set("meta", { appId: "NBNR", schemaVersion: 1, source: "legacy-json", migratedAt: new Date().toISOString(), unreadableIndex: 0, stats });
		const cp = tempStore.checkpoint();
		if (!cp.ok) throw new Error(`checkpoint 失败：${cp.error}`);
		tempStore.close();
		tempStore = null;
		const walSize = existsSync(`${tempDb}-wal`) ? statSync(`${tempDb}-wal`).size : 0;
		if (walSize > 0) throw new Error(`临时库 WAL 未归零（${walSize} B），拒绝切换`);
		cleanupTempDb(`${tempDb}-wal`);
		cleanupTempDb(`${tempDb}-shm`);
		const { renameSync } = await import("node:fs");
		renameSync(tempDb, db);
		tempDb = "";
		log(`[convert] ok sessions=${stats.sessions} entries=${entriesCount} oplogRecords=${oplogRecords}`);
		step("archive");
		const archive = archiveLegacyState({ legacyDir: legacy, dataRoot: dirname(db), migration: { stats } });
		step("done");
		return { ok: true, already: false, dbFile: db, legacyDir: legacy, backupDir: backup ? backup.dir : null, stats, checks: ver.checks, archive, verify: ver.summary };
	} catch (err) {
		if (tempStore) { try { tempStore.close(); } catch { /* ignore */ } }
		if (tempDb) cleanupTempDb(tempDb);
		return { ok: false, dbFile: db, legacyDir: legacy, backupDir: backup ? backup.dir : null, error: String(err?.message ?? err) };
	} finally {
		lock.release();
	}
}

function verifyWithStore(store, legacy, inv) {
	const legacyFileKeys = {
		shards: inv.shards.map((f) => f.replace(/\.json$/, "")),
		index: inv.index.map((f) => f.replace(/\.json$/, "")),
		slots: inv.slots.map((f) => f.replace(/\.json$/, "")),
		oplog: inv.oplog.map((f) => f.replace(/\.jsonl$/, "")),
	};
	const checks = [];
	const diffs = [];
	const push = (name, pass, detail) => { checks.push({ name, pass, detail }); if (!pass && diffs.length < 50) diffs.push({ name, detail }); };
	const dbCount = (sql) => { const r = store.all(sql); return r.ok ? Number(r.rows[0].c) : -1; };
	push("counts.shards", dbCount("SELECT count(*) AS c FROM session_rollup WHERE has_shard=1") === legacyFileKeys.shards.length, { db: dbCount("SELECT count(*) AS c FROM session_rollup WHERE has_shard=1"), legacy: legacyFileKeys.shards.length });
	push("counts.indexes", dbCount("SELECT count(*) AS c FROM session_index") === legacyFileKeys.index.length, { db: dbCount("SELECT count(*) AS c FROM session_index"), legacy: legacyFileKeys.index.length });
	push("counts.slots", dbCount("SELECT count(*) AS c FROM session_slots") === legacyFileKeys.slots.length, { db: dbCount("SELECT count(*) AS c FROM session_slots"), legacy: legacyFileKeys.slots.length });
	push("counts.entries", dbCount("SELECT count(*) AS c FROM session_entries") >= 0, { db: dbCount("SELECT count(*) AS c FROM session_entries") });
	push("counts.oplog", dbCount("SELECT count(*) AS c FROM oplog_events") >= 0, { db: dbCount("SELECT count(*) AS c FROM oplog_events") });
	const ack = readLegacyRejectAcks(legacy);
	const ackN = ack.sessions ? Object.keys(ack.sessions).length : 0;
	push("counts.rejectAcks", dbCount("SELECT count(*) AS c FROM reject_acks") === ackN, { db: dbCount("SELECT count(*) AS c FROM reject_acks"), legacy: ackN });
	const keys = new Set([...legacyFileKeys.shards, ...legacyFileKeys.index, ...legacyFileKeys.slots, ...legacyFileKeys.oplog]);
	for (const sid of Object.keys(ack.sessions || {})) keys.add(String(sid));
	let checked = 0;
	for (const key of keys) {
		const shard = readLegacyShard(legacy, key);
		const er = store.all("SELECT entry_json FROM session_entries WHERE session_id = ? ORDER BY ord", [key]);
		const dbEntries = er.ok ? er.rows.map((r) => { try { return JSON.parse(r.entry_json); } catch { return null; } }) : null;
		if (shard.present) {
			if (canonical(shard.entries) !== canonical(dbEntries)) push(`entries:${key}`, false, { legacy: shard.entries.length, db: dbEntries ? dbEntries.length : null });
		} else if (dbEntries && dbEntries.length) push(`entries:${key}`, false, "db-has-extra");
		const idx = readLegacyIndex(legacy, key);
		const ir = store.get("SELECT payload FROM session_index WHERE session_id = ?", [key]);
		const dbIdx = ir.ok && ir.row ? JSON.parse(ir.row.payload) : null;
		if (idx.present) { if (canonical(idx.index) !== canonical(dbIdx)) push(`index:${key}`, false, "index-mismatch"); }
		else if (dbIdx) push(`index:${key}`, false, "db-has-extra-index");
		const slots = readLegacySlots(legacy, key);
		const sr = store.get("SELECT face_json FROM session_slots WHERE session_id = ?", [key]);
		const dbFace = sr.ok && sr.row ? JSON.parse(sr.row.face_json) : null;
		if (slots.present) { if (canonical(slots.face) !== canonical(dbFace)) push(`slots:${key}`, false, "slots-mismatch"); }
		else if (dbFace) push(`slots:${key}`, false, "db-has-extra-slots");
		const op = readLegacyOplog(legacy, key);
		const or = store.all("SELECT payload FROM oplog_events WHERE session_id = ? ORDER BY ord", [key]);
		const dbRecs = or.ok ? or.rows.map((r) => JSON.parse(r.payload)) : [];
		if (op.present) {
			if (canonical(op.records.map((r) => r.record)) !== canonical(dbRecs)) push(`oplog:${key}`, false, { legacy: op.records.length, db: dbRecs.length });
			const rr = store.get("SELECT oplog_bad_lines FROM session_rollup WHERE session_id = ?", [key]);
			const bad = rr.ok && rr.row ? Number(rr.row.oplog_bad_lines) || 0 : -1;
			if (bad !== op.badLines) push(`oplogBadLines:${key}`, false, { legacy: op.badLines, db: bad });
		} else if (dbRecs.length) push(`oplog:${key}`, false, "db-has-extra-oplog");
		if (ack.sessions && Object.prototype.hasOwnProperty.call(ack.sessions, key)) {
			const ar = store.get("SELECT raw_json FROM reject_acks WHERE session_id = ?", [key]);
			const raw = ar.ok && ar.row ? JSON.parse(ar.row.raw_json) : null;
			if (canonical(ack.sessions[key]) !== canonical(raw)) push(`rejectAck:${key}`, false, "ack-mismatch");
		}
		checked += 1;
		if (checked % 100 === 0) { /* progress */ }
	}
	push("sessions.checked", checked === keys.size, { checked, total: keys.size });
	return { ok: diffs.length === 0, checks, diffs, summary: { sessions: keys.size, checks: checks.length, failed: checks.filter((c) => !c.pass).length, diffs: diffs.slice(0, 10) } };
}

export function verifyNoticeState({ dbFile, legacyDir, readOnly = true } = {}) {
	const db = dbFile || resolveDbFile();
	const legacy = legacyDir || resolveLegacyDir();
	const store = openNoticeStore({ file: db, readOnly });
	if (!store.ok) return { ok: false, dbFile: db, legacyDir: legacy, error: `只读打开失败：${store.error}`, checks: [], diffs: [] };
	try {
		const inv = legacyInventory(legacy);
		return { dbFile: db, legacyDir: legacy, ...verifyWithStore(store, legacy, inv) };
	} finally { store.close(); }
}

export function exportNoticeState({ dbFile, outDir } = {}) {
	return exportDbToLegacyDir({ dbFile: dbFile || resolveDbFile(), outDir });
}

export function rollbackNoticeStateToLegacy({ legacyDir, dbFile, backupDir, fromDir, stamp } = {}) {
	return rollbackNoticeState({ legacyDir: legacyDir || resolveLegacyDir(), dbFile: dbFile || resolveDbFile(), backupDir, fromDir, stamp });
}

/** 回滚后旧 0.14.2 读面可用性快速检查（文件数 + 可解析 + reject-acks）。 */
export function inspectRestoredLegacy({ legacyDir } = {}) {
	const dir = legacyDir || resolveLegacyDir();
	const inv = legacyInventory(dir);
	const bad = [];
	for (const f of inv.shards) { const r = readLegacyShard(dir, f.replace(/\.json$/, "")); if (r.error) bad.push(`${f}:${r.error}`); }
	for (const f of inv.index) { const r = readLegacyIndex(dir, f.replace(/\.json$/, "")); if (r.error) bad.push(`index/${f}:${r.error}`); }
	for (const f of inv.slots) { const r = readLegacySlots(dir, f.replace(/\.json$/, "")); if (r.error) bad.push(`slots/${f}:${r.error}`); }
	const ack = readLegacyRejectAcks(dir);
	if (ack.error) bad.push(`reject-acks:${ack.error}`);
	return { ok: bad.length === 0, legacyDir: dir, counts: { shards: inv.shards.length, index: inv.index.length, slots: inv.slots.length, oplog: inv.oplog.length }, bad: bad.slice(0, 10) };
}
