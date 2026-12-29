// dsh-host-compat · SQLite 状态层（2026-12-21，遗留待改「持久化切 SQLite」）
// 真源：<statusRoot>/host-compat.db（KV 文档：ui / shards / dismiss / assistant-guard / compat-backfill / meta）。
// 兼容镜像：旧 JSON 文件继续由主入口/助手守卫写出，但不再作为读取真源（只在 DB 不可用时降级读取）。
// 回滚：旧 JSON 镜像保持最新，装回 0.1.51 即可直接读；也可用 probes/state-migrate.mjs export 导出后再回退。

import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const DB_FILE = "host-compat.db";
export const APP_ID = "HCMP";
export const SCHEMA_VERSION = 1;
export const STATE_KEYS = Object.freeze({
	ui: "ui",
	shards: "shards",
	dismiss: "dismiss",
	guard: "assistant-guard",
	backfill: "compat-backfill",
	meta: "meta"
});

/** 状态根沿用既有口径：DSH_COMPAT_DIR 优先，其次 $DSH_HOME/plugin-data/host-compat。 */
export function compatRoot() {
	return process.env.DSH_COMPAT_DIR || join(process.env.DSH_HOME || join(homedir(), ".dsh"), "plugin-data", "host-compat");
}
export function compatDbFile(root = compatRoot()) {
	return process.env.DSH_HOST_COMPAT_DB_FILE || join(root, DB_FILE);
}

export function legacyPaths(root = compatRoot()) {
	return {
		ui: process.env.DSH_HOST_COMPAT_UI_FILE || join(root, "ui.json"),
		aggregate: join(root, "compat-status.json"),
		shards: join(root, "compat-status.d"),
		guard: join(root, "assistant-guard.json"),
		backfill: join(root, "compat-backfill.json")
	};
}

/** 加载共享 helper：用顶层 await import 与其它插件的动态 import 共享同一 ESM 实例。
 *  不能用同步 require(esm)：宿主启动时其它插件（sqlite-store 消费方）可能正在并发 import 同一模块，
 *  require 会报 “not yet fully loaded” 竞态（2026-12-21 生产 0.1.52 首启实测）；TLA 的 import 会等待其完成。 */
let HELPER = null;
let HELPER_ERROR = "";
try {
	const mod = await import("@ericality/dsh-sqlite-store");
	if (!mod || typeof mod.openStore !== "function") throw new Error("helper 缺 openStore");
	HELPER = mod;
} catch (err) {
	HELPER = null;
	HELPER_ERROR = String(err?.message ?? err);
}
function loadHelper() { return { ok: !!HELPER, mod: HELPER, error: HELPER_ERROR }; }

function readJsonSafe(file) {
	try { return { ok: true, value: JSON.parse(readFileSync(file, "utf8")) }; }
	catch (err) { return { ok: false, error: String(err?.message ?? err) }; }
}

function stamp() {
	return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function copyLegacyBackup(root, paths, backupDir) {
	const dir = backupDir || join(root, `legacy-backup-${stamp()}`);
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	const copied = [];
	for (const [name, src] of Object.entries(paths)) {
		if (!existsSync(src)) continue;
		const dst = join(dir, name === "shards" ? "compat-status.d" : name === "aggregate" ? "compat-status.json" : name === "guard" ? "assistant-guard.json" : name === "backfill" ? "compat-backfill.json" : "ui.json");
		try {
			if (statSync(src).isDirectory()) cpSync(src, dst, { recursive: true });
			else { copyFileSync(src, dst); try { chmodSync(dst, 0o600); } catch { /* ignore */ } }
			copied.push(dst);
		} catch { /* 备份失败不阻止迁移，但会记录 */ }
	}
	return { dir, copied };
}

function normalizeShard(raw, fallbackId) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const id = typeof raw.id === "string" && raw.id ? raw.id : (typeof fallbackId === "string" ? fallbackId : "");
	if (!id) return null;
	const missing = Array.isArray(raw.missing) ? raw.missing.filter((x) => typeof x === "string" && x) : [];
	const blocked = Array.isArray(raw.blocked) ? raw.blocked.filter((x) => typeof x === "string" && x) : [];
	const state = raw.state === "OK" || raw.state === "DEGRADED" || raw.state === "BLOCKED" ? raw.state : (blocked.length ? "BLOCKED" : missing.length ? "DEGRADED" : "OK");
	return {
		schema: 1,
		id,
		version: typeof raw.version === "string" ? raw.version : "",
		state,
		missing,
		blocked,
		note: typeof raw.note === "string" ? raw.note : "",
		probedAt: typeof raw.probedAt === "string" && raw.probedAt ? raw.probedAt : null
	};
}

/** 从旧 JSON 读取状态（用于首次迁移 / 降级回退 / 对照）。 */
export function readLegacyState(root = compatRoot()) {
	const paths = legacyPaths(root);
	const out = { ui: null, shards: {}, dismiss: null, guard: null, backfill: null, present: { ui: false, aggregate: false, shards: [], guard: false, backfill: false } };
	const ui = readJsonSafe(paths.ui);
	if (ui.ok && ui.value && typeof ui.value === "object" && !Array.isArray(ui.value)) { out.ui = ui.value; out.present.ui = true; }
	const agg = readJsonSafe(paths.aggregate);
	if (agg.ok && agg.value && typeof agg.value === "object" && !Array.isArray(agg.value)) {
		out.present.aggregate = true;
		if (agg.value.dismiss && typeof agg.value.dismiss === "object") {
			out.dismiss = {
				hostVersion: typeof agg.value.dismiss.hostVersion === "string" ? agg.value.dismiss.hostVersion : "",
				capabilitySignature: typeof agg.value.dismiss.capabilitySignature === "string" ? agg.value.dismiss.capabilitySignature : "",
				at: typeof agg.value.dismiss.at === "string" ? agg.value.dismiss.at : ""
			};
		}
	}
	if (existsSync(paths.shards)) {
		try {
			for (const name of readdirSync(paths.shards)) {
				if (!name.endsWith(".json")) continue;
				const parsed = readJsonSafe(join(paths.shards, name));
				if (!parsed.ok) continue;
				const n = normalizeShard(parsed.value, name.slice(0, -5));
				if (n) { out.shards[n.id] = n; out.present.shards.push(name); }
			}
		} catch { /* 目录不可读 */ }
	}
	// 兜底：分片目录缺失/为空时，才用聚合里的 plugins 行补分片（只有 6 键；probedAt 取汇总 probedAt）。
	// 聚合含大量未上报的目录条目（NOT-INSTRUMENTED 等），分片目录存在时绝不混入。
	if (out.present.shards.length === 0 && agg.ok && Array.isArray(agg.value?.plugins)) {
		for (const p of agg.value.plugins) {
			const n = normalizeShard({ ...p, probedAt: p?.probedAt ?? agg.value.probedAt }, p?.id);
			if (n) out.shards[n.id] = n;
		}
	}
	const guard = readJsonSafe(paths.guard);
	if (guard.ok && guard.value && typeof guard.value === "object" && !Array.isArray(guard.value)) { out.guard = guard.value; out.present.guard = true; }
	const backfill = readJsonSafe(paths.backfill);
	if (backfill.ok && backfill.value && typeof backfill.value === "object" && !Array.isArray(backfill.value)) { out.backfill = backfill.value; out.present.backfill = true; }
	return out;
}

function writeMeta(store, body) {
	return store.kv.set(STATE_KEYS.meta, body);
}

/** 首次打开库时把旧 JSON 导入；已有库时合并「host-compat 缺席期」插件回退写的分片（按 probedAt 新者胜）。 */
function migrateFresh(root, store, paths, helper) {
	const legacy = readLegacyState(root);
	const backup = copyLegacyBackup(root, paths);
	const writes = [];
	if (legacy.ui) writes.push([STATE_KEYS.ui, legacy.ui]);
	if (Object.keys(legacy.shards).length) writes.push([STATE_KEYS.shards, legacy.shards]);
	if (legacy.dismiss) writes.push([STATE_KEYS.dismiss, legacy.dismiss]);
	if (legacy.guard) writes.push([STATE_KEYS.guard, legacy.guard]);
	if (legacy.backfill) writes.push([STATE_KEYS.backfill, legacy.backfill]);
	for (const [k, v] of writes) {
		const r = store.kv.set(k, v);
		if (!r.ok) throw new Error(`写入 ${k} 失败：${r.error}`);
	}
	const meta = {
		schemaVersion: SCHEMA_VERSION,
		appId: APP_ID,
		helperVersion: helper.HELPER_VERSION || "",
		migratedAt: new Date().toISOString(),
		source: "legacy-json",
		backupDir: backup.dir,
		counts: { ui: legacy.ui ? 1 : 0, shards: Object.keys(legacy.shards).length, dismiss: legacy.dismiss ? 1 : 0, guard: legacy.guard ? 1 : 0, backfill: legacy.backfill ? 1 : 0 }
	};
	if (!writeMeta(store, meta).ok) throw new Error("写入 meta 失败");
	return { migrated: true, counts: meta.counts, backupDir: backup.dir };
}

function mergeFallbackShards(root, store, paths) {
	if (!paths || !existsSync(paths.shards)) return { merged: 0 };
	const curRes = store.kv.get(STATE_KEYS.shards);
	const cur = curRes.ok && curRes.found && curRes.value && typeof curRes.value === "object" && !Array.isArray(curRes.value) ? { ...curRes.value } : {};
	let merged = 0;
	try {
		for (const name of readdirSync(paths.shards)) {
			if (!name.endsWith(".json")) continue;
			const parsed = readJsonSafe(join(paths.shards, name));
			if (!parsed.ok) continue;
			const n = normalizeShard(parsed.value, name.slice(0, -5));
			if (!n) continue;
			const old = normalizeShard(cur[n.id], n.id);
			const oldAt = old?.probedAt || "";
			const newAt = n.probedAt || "";
			if (!old || newAt > oldAt) { cur[n.id] = n; merged += 1; }
		}
	} catch { /* ignore */ }
	if (merged > 0) {
		const w = store.kv.set(STATE_KEYS.shards, cur);
		if (!w.ok) return { merged: 0, error: w.error };
	}
	return { merged };
}

let RUNTIME = null;

/** 打开（或复用）状态运行时。永不 throw；失败返回 mode:"degraded"（调用方退回旧 JSON 读写）。 */
export function openCompatState({ force = false } = {}) {
	const root = compatRoot();
	const dbFile = compatDbFile(root);
	const key = `${root}|${dbFile}`;
	if (!force && RUNTIME && RUNTIME.key === key) return RUNTIME;
	if (RUNTIME?.store) { try { RUNTIME.store.close(); } catch { /* ignore */ } }
	const helper = loadHelper();
	if (!helper.ok) {
		RUNTIME = { key, mode: "degraded", root, dbFile, store: null, helper: null, error: `SQLite helper 不可用：${helper.error}`, note: "退回旧 JSON 读写（降级）" };
		return RUNTIME;
	}
	const paths = legacyPaths(root);
	const existed = existsSync(dbFile);
	const store = helper.mod.openStore({ file: dbFile, appId: APP_ID, schemaVersion: SCHEMA_VERSION, migrations: [], timeoutMs: 5000, onError: () => {} });
	if (!store?.ok) {
		RUNTIME = { key, mode: "degraded", root, dbFile, store: null, helper: helper.mod, error: `SQLite 库不可用：${store?.error || "未知原因"}`, note: "退回旧 JSON 读写（降级）" };
		return RUNTIME;
	}
	let migration = null;
	try {
		if (!existed) migration = migrateFresh(root, store, paths, helper.mod);
		else {
			const m = mergeFallbackShards(root, store, paths);
			if (m.merged || m.error) migration = { migrated: false, fallbackMerged: m.merged, ...(m.error ? { error: m.error } : {}) };
		}
	} catch (err) {
		try { store.close(); } catch { /* ignore */ }
		if (!existed) {
			for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`]) { try { rmSync(f, { force: true }); } catch { /* ignore */ } }
		}
		RUNTIME = { key, mode: "degraded", root, dbFile, store: null, helper: helper.mod, error: `旧状态迁移失败：${String(err?.message ?? err)}`, note: "退回旧 JSON 读写（降级）" };
		return RUNTIME;
	}
	RUNTIME = { key, mode: "sqlite", root, dbFile, store, helper: helper.mod, error: "", note: "", migration };
	return RUNTIME;
}

/** 测试用：清掉进程内单例并关闭连接。 */
export function resetCompatStateForTest() {
	if (RUNTIME?.store) { try { RUNTIME.store.close(); } catch { /* ignore */ } }
	RUNTIME = null;
}

export function stateInfo() {
	const rt = openCompatState();
	return { mode: rt.mode, root: rt.root, dbFile: rt.dbFile, error: rt.error, migration: rt.migration || null };
}

/** 读 KV 文档；degraded 时 ok:false / mode:"degraded"。 */
export function readStateDoc(key, fallback = null) {
	const rt = openCompatState();
	if (rt.mode !== "sqlite") return { ok: false, mode: "degraded", found: false, value: fallback, error: rt.error };
	const r = rt.store.kv.get(key);
	if (!r.ok) return { ok: false, mode: "sqlite", found: false, value: fallback, error: r.error };
	return { ok: true, mode: "sqlite", found: r.found === true, value: r.found ? r.value : fallback };
}

export function writeStateDoc(key, value) {
	const rt = openCompatState();
	if (rt.mode !== "sqlite") return { ok: false, mode: "degraded", error: rt.error };
	const r = rt.store.kv.set(key, value);
	return r.ok ? { ok: true, mode: "sqlite" } : { ok: false, mode: "sqlite", error: r.error };
}

/** 分片读写（KV 文档 shards：{id: entry}）。 */
export function readShardMap() {
	const rt = openCompatState();
	if (rt.mode !== "sqlite") return { ok: false, mode: "degraded", shards: {}, error: rt.error };
	const r = rt.store.kv.get(STATE_KEYS.shards);
	if (!r.ok) return { ok: false, mode: "sqlite", shards: {}, error: r.error };
	const map = {};
	const raw = r.found && r.value && typeof r.value === "object" && !Array.isArray(r.value) ? r.value : {};
	for (const [id, entry] of Object.entries(raw)) {
		const n = normalizeShard(entry, id);
		if (n) map[n.id] = n;
	}
	return { ok: true, mode: "sqlite", shards: map };
}
export function putShardEntry(entry) {
	const rt = openCompatState();
	if (rt.mode !== "sqlite") return { ok: false, mode: "degraded", error: rt.error };
	const cur = readShardMap();
	if (!cur.ok) return { ok: false, mode: "sqlite", error: cur.error };
	const n = normalizeShard(entry, entry?.id);
	if (!n) return { ok: false, mode: "sqlite", error: "bad shard entry" };
	const next = { ...cur.shards, [n.id]: n };
	const w = rt.store.kv.set(STATE_KEYS.shards, next);
	return w.ok ? { ok: true, mode: "sqlite" } : { ok: false, mode: "sqlite", error: w.error };
}

/** 生成旧版兼容 JSON 文件（export / 回滚 / 对照用）。 */
export function exportLegacyStateToDir(outDir, { root = compatRoot(), fromLegacy = false, host = null } = {}) {
	const dir = outDir || join(root, `export-${stamp()}`);
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	mkdirSync(join(dir, "compat-status.d"), { recursive: true, mode: 0o700 });
	let data;
	if (fromLegacy) {
		const l = readLegacyState(root);
		data = { ui: l.ui, shards: l.shards, dismiss: l.dismiss, guard: l.guard, backfill: l.backfill };
	} else {
		const rt = openCompatState();
		if (rt.mode !== "sqlite") return { ok: false, mode: "degraded", error: rt.error };
		const shardRes = readShardMap();
		data = {
			ui: readStateDoc(STATE_KEYS.ui, null).value,
			shards: shardRes.ok ? shardRes.shards : {},
			dismiss: readStateDoc(STATE_KEYS.dismiss, null).value,
			guard: readStateDoc(STATE_KEYS.guard, null).value,
			backfill: readStateDoc(STATE_KEYS.backfill, null).value
		};
	}
	const write0600 = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
	let shardCount = 0;
	if (data.ui) write0600(join(dir, "ui.json"), data.ui);
	if (data.guard) write0600(join(dir, "assistant-guard.json"), data.guard);
	if (data.backfill) write0600(join(dir, "compat-backfill.json"), data.backfill);
	for (const [id, entry] of Object.entries(data.shards || {})) {
		write0600(join(dir, "compat-status.d", `${id}.json`), entry);
		shardCount += 1;
	}
	// 聚合文件按旧版结构落一份（0.2.0 起真实状态，不再写死 OK），供旧版/回滚/取证读取。
	const rows = Object.values(data.shards || {}).map((e) => ({
		id: e.id,
		version: e.version,
		kind: e.kind || "plugin",
		state: e.state,
		missing: Array.isArray(e.missing) ? e.missing : [],
		blocked: Array.isArray(e.blocked) ? e.blocked : [],
		note: e.note || ""
	})).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	let state = "OK";
	const rank = { OK: 0, DEGRADED: 1, BLOCKED: 2 };
	for (const row of rows) {
		if (row.state === "NOT-INSTRUMENTED" || row.state === "DISABLED-BY-PREFLIGHT") continue;
		if ((rank[row.state] ?? 1) > (rank[state] ?? 0)) state = row.state;
	}
	let probedAt = data.backfill?.at || null;
	for (const e of Object.values(data.shards || {})) if (e.probedAt && (!probedAt || e.probedAt > probedAt)) probedAt = e.probedAt;
	write0600(join(dir, "compat-status.json"), {
		schema: 1,
		host: typeof host === "string" && host ? { version: host, detectedAt: null } : (host || null),
		probedAt,
		state,
		plugins: rows,
		dismiss: data.dismiss || null
	});
	return { ok: true, dir, files: { ui: !!data.ui, guard: !!data.guard, backfill: !!data.backfill, shards: shardCount, aggregate: true }, aggregate: { state, probedAt, rows: rows.length } };
}

/** 回滚：把导出目录（或当前 DB）的 JSON 写回原数据根；可选保留 DB 文件不动。 */
export function restoreLegacyStateFromDir(srcDir, { root = compatRoot(), backup = true } = {}) {
	const dst = legacyPaths(root);
	if (!existsSync(srcDir)) return { ok: false, error: `导出目录不存在：${srcDir}` };
	const stampStr = stamp();
	const backupDir = join(root, `legacy-restore-backup-${stampStr}`);
	if (backup) {
		try { copyLegacyBackup(root, dst, backupDir); } catch { /* ignore */ }
	}
	rmSync(dst.shards, { recursive: true, force: true });
	mkdirSync(dst.shards, { recursive: true, mode: 0o700 });
	const copy = (name, dest) => {
		const src = join(srcDir, name);
		if (!existsSync(src)) return false;
		cpSync(src, dest, { recursive: true });
		return true;
	};
	const files = {
		ui: copy("ui.json", dst.ui),
		aggregate: copy("compat-status.json", dst.aggregate),
		guard: copy("assistant-guard.json", dst.guard),
		backfill: copy("compat-backfill.json", dst.backfill),
		shards: 0
	};
	const shardSrc = join(srcDir, "compat-status.d");
	if (existsSync(shardSrc)) {
		for (const name of readdirSync(shardSrc)) {
			if (!name.endsWith(".json")) continue;
			copyFileSync(join(shardSrc, name), join(dst.shards, name));
			files.shards += 1;
		}
	}
	return { ok: true, root, files, backupDir: backup ? backupDir : "" };
}

/** 对撞：DB 当前内容 vs 旧 JSON 镜像/备份目录。返回差异列表（空 = 一致）。 */
export function verifyAgainstLegacy(legacyDir = compatRoot()) {
	const rt = openCompatState();
	if (rt.mode !== "sqlite") return { ok: false, error: rt.error, diffs: [] };
	const legacy = readLegacyState(legacyDir);
	const diffs = [];
	const dbUi = readStateDoc(STATE_KEYS.ui, null);
	if (legacy.ui && dbUi.ok && JSON.stringify(dbUi.value) !== JSON.stringify(legacy.ui)) diffs.push("ui");
	const dbShards = readShardMap();
	if (legacy.shards && dbShards.ok) {
		const keys = new Set([...Object.keys(legacy.shards), ...Object.keys(dbShards.shards)]);
		for (const id of keys) {
			if (JSON.stringify(legacy.shards[id] ?? null) !== JSON.stringify(dbShards.shards[id] ?? null)) diffs.push(`shard:${id}`);
		}
	}
	const dbDismiss = readStateDoc(STATE_KEYS.dismiss, null);
	if (JSON.stringify(dbDismiss.value ?? null) !== JSON.stringify(legacy.dismiss ?? null)) diffs.push("dismiss");
	const dbGuard = readStateDoc(STATE_KEYS.guard, null);
	if (JSON.stringify(dbGuard.value ?? null) !== JSON.stringify(legacy.guard ?? null)) diffs.push("assistant-guard");
	const dbBackfill = readStateDoc(STATE_KEYS.backfill, null);
	if (JSON.stringify(dbBackfill.value ?? null) !== JSON.stringify(legacy.backfill ?? null)) diffs.push("compat-backfill");
	return { ok: diffs.length === 0, diffs, dbFile: rt.dbFile, legacyRoot: legacyDir };
}

/**
 * 只读状态快照（0.2.0：status RPC 之外的 DB / 离线读端；绝不写盘、不迁移、不建库）。
 * 优先只读打开 DB；DB 不存在/不可用且 legacy=true 时回落旧 JSON（A 兼容回落，source 标注）。
 * 注：快照来自 DB 的分片/dismiss/ui 文档，不含 loader 实时行；完整运行态仍以 status RPC 为准。
 */
export function readStatusSnapshot({ root = compatRoot(), legacy = true } = {}) {
	const dbFile = compatDbFile(root);
	const helper = loadHelper();
	const nonAggregating = new Set(["NOT-INSTRUMENTED", "DISABLED-BY-PREFLIGHT"]);
	const rank = { OK: 0, DEGRADED: 1, BLOCKED: 2 };
	const summarize = (shards, backfill) => {
		const plugins = Object.values(shards || {}).map((s) => normalizeShard(s, s?.id)).filter(Boolean)
			.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
		let worst = "OK";
		let probedAt = null;
		for (const p of plugins) {
			if (!nonAggregating.has(p.state) && (rank[p.state] ?? 1) > (rank[worst] ?? 0)) worst = p.state;
			if (p.probedAt && (!probedAt || p.probedAt > probedAt)) probedAt = p.probedAt;
		}
		return { plugins, state: worst, probedAt: probedAt || backfill?.at || null };
	};
	if (helper.ok) {
		let store = null;
		try {
			store = helper.mod.openStore({ file: dbFile, appId: APP_ID, schemaVersion: SCHEMA_VERSION, migrations: [], timeoutMs: 5000, readOnly: true, onError: () => {} });
			if (store?.ok) {
				const read = (key, fallback = null) => { const r = store.kv.get(key); return r.ok && r.found ? r.value : fallback; };
				const rawShards = read(STATE_KEYS.shards, {});
				const shards = {};
				for (const [id, entry] of Object.entries(rawShards && typeof rawShards === "object" && !Array.isArray(rawShards) ? rawShards : {})) {
					const n = normalizeShard(entry, id);
					if (n) shards[n.id] = n;
				}
				const dismiss = read(STATE_KEYS.dismiss, null);
				const ui = read(STATE_KEYS.ui, null);
				const guard = read(STATE_KEYS.guard, null);
				const backfill = read(STATE_KEYS.backfill, null);
				const meta = read(STATE_KEYS.meta, null);
				const sum = summarize(shards, backfill);
				return { ok: true, mode: "sqlite", source: "sqlite", readOnly: true, root, dbFile, shards, ...sum, dismiss, ui, guard, backfill, meta };
			}
		} catch { /* 只读打开失败 → 按 legacy 回落 */ }
		finally { try { store?.close?.(); } catch { /* ignore */ } }
	}
	if (!legacy) return { ok: false, mode: "degraded", source: "none", readOnly: true, root, dbFile, shards: {}, plugins: [], state: "OK", probedAt: null, dismiss: null, ui: null, guard: null, backfill: null, meta: null, error: helper.ok ? "只读打开 DB 失败" : `SQLite helper 不可用：${helper.error}` };
	const l = readLegacyState(root);
	const sum = summarize(l.shards, l.backfill);
	return { ok: true, mode: "legacy-json", source: "legacy-json", readOnly: true, root, dbFile, shards: l.shards, ...sum, dismiss: l.dismiss, ui: l.ui, guard: l.guard, backfill: l.backfill, meta: null };
}
