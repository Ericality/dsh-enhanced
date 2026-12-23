// dsh-taskqueue · SQLite 持久层（2026-12-17 首批迁移）
// 数据根沿用 $DSH_HOME/plugin-data/taskqueue/；库文件 taskqueue.db；appId=TQUE，schemaVersion=1。
// tasks/locks 用表；queue-meta/offpeak-mode/step-budget/dispatch-settings/ui/plans/away 用 KV 文档。
// 本模块只经 @ericality/dsh-sqlite-store 访问 SQLite；迁移/备份/导出/回滚供插件自动迁移与 CLI 共用。
import { createHash } from "node:crypto";
import {
	chmodSync, chownSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync,
	readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
// S3 独立性审计：helper 只允许动态 import（静态 import 记 RED）；TLA 在模块求值完成前就绪。
const { openStore } = await import("@ericality/dsh-sqlite-store");

export const APP_ID = "TQUE";
export const DB_SCHEMA_VERSION = 1;
export const DB_FILE_NAME = "taskqueue.db";
export const LEGACY_NAMES = {
	state: "taskqueue.json",
	mode: "offpeak-mode.json",
	stepBudget: "step-budget.json",
	settings: "taskqueue-settings.json",
	ui: "ui.json",
	plans: "plans.json",
	away: "away.json",
};
export const MIGRATIONS = [{
	version: 1,
	up(tx) {
		tx.exec(`CREATE TABLE tasks (
			id INTEGER PRIMARY KEY NOT NULL,
			position INTEGER NOT NULL,
			status TEXT NOT NULL,
			trigger TEXT,
			session_id TEXT,
			created_at TEXT,
			scheduled_at TEXT,
			dispatched_at TEXT,
			done_at TEXT,
			cancelled_at TEXT,
			payload TEXT NOT NULL
		);
		CREATE INDEX idx_tasks_position ON tasks(position);
		CREATE INDEX idx_tasks_status ON tasks(status);
		CREATE INDEX idx_tasks_session ON tasks(session_id);
		CREATE TABLE locks (
			task_id TEXT PRIMARY KEY NOT NULL,
			payload TEXT NOT NULL
		);`);
	},
}];

const KV_META = "queue-meta";
const KV_DOCS = {
	mode: "offpeak-mode",
	stepBudget: "step-budget",
	settings: "dispatch-settings",
	ui: "ui",
	plans: "plans",
	away: "away",
};
const KV_MIGRATION = "__migration";

export function resolveDbFile(pluginData) {
	const fromEnv = process.env.DSH_TASKQUEUE_DB_FILE;
	return typeof fromEnv === "string" && fromEnv.trim() ? fromEnv.trim() : join(pluginData, DB_FILE_NAME);
}

export function resolveLegacyPaths(pluginData) {
	return {
		state: process.env.DSH_TASKQUEUE_STATE_FILE || join(pluginData, "taskqueue.json"),
		mode: process.env.DSH_TASKQUEUE_MODE_FILE || join(pluginData, "offpeak-mode.json"),
		stepBudget: process.env.DSH_TASKQUEUE_STEP_BUDGET_FILE || join(pluginData, "step-budget.json"),
		settings: process.env.DSH_TASKQUEUE_SETTINGS_FILE || join(pluginData, "taskqueue-settings.json"),
		ui: process.env.DSH_TASKQUEUE_UI_FILE || join(pluginData, "ui.json"),
		plans: join(pluginData, "plans.json"),
		away: join(pluginData, "away.json"),
	};
}

function sha256File(file) { return createHash("sha256").update(readFileSync(file)).digest("hex"); }
function sha256Text(text) { return createHash("sha256").update(String(text)).digest("hex"); }

export function canonical(value) {
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	if (Array.isArray(value)) return `[${value.map((v) => canonical(v)).join(",")}]`;
	const keys = Object.keys(value).sort();
	return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
}
function deepEqual(a, b) { return canonical(a) === canonical(b); }
function secretMode(mode) { return Number.isInteger(mode) ? (mode & 0o777) : 0o600; }

export function openTaskqueueSqliteStore({ file, readOnly = false, timeoutMs = 5000, onError } = {}) {
	return openStore({
		file, appId: APP_ID, schemaVersion: DB_SCHEMA_VERSION, migrations: MIGRATIONS, timeoutMs, readOnly, onError,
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
	try { return { present: true, value: JSON.parse(text), sha256: sha256Text(text) }; }
	catch (err) { return { present: false, error: `${label} JSON 解析失败：${String(err?.message ?? err)}` }; }
}

function metaOfState(state) {
	const meta = {};
	for (const [k, v] of Object.entries(state || {})) if (k !== "tasks" && k !== "locks") meta[k] = v;
	return meta;
}

/**
 * 读取旧 JSON 并校验。data = { state:{version,targetSessionId,tasks,locks,...}, docs:{mode,stepBudget,settings,ui,plans,away} }
 * state 顶层保留所有非 tasks/locks 字段（含 lastBootId/schemaVersion/migratedAt）。
 */
export function readLegacyData({ legacy } = {}) {
	const paths = legacy || {};
	const files = [];
	const presence = { state: false, mode: false, stepBudget: false, settings: false, ui: false, plans: false, away: false };
	const raw = {};
	for (const [key, label] of Object.entries(LEGACY_NAMES)) {
		const p = paths[key];
		if (!p) continue;
		const r = readJsonFile(p, label);
		if (r.error) return { ok: false, error: r.error };
		presence[key] = r.present;
		if (r.present) {
			raw[key] = r.value;
			files.push({ key, file: p, sha256: r.sha256, bytes: statSync(p).size });
		}
	}
	let state = { version: 2, targetSessionId: null, tasks: [], locks: {} };
	if (presence.state) {
		const s = raw.state;
		if (!s || typeof s !== "object" || Array.isArray(s)) return { ok: false, error: "taskqueue.json 形状无效" };
		if (!Array.isArray(s.tasks)) return { ok: false, error: "taskqueue.json 缺少 tasks 数组" };
		const seen = new Set();
		for (const [i, t] of s.tasks.entries()) {
			if (!t || typeof t !== "object" || Array.isArray(t)) return { ok: false, error: `tasks[${i}] 不是对象` };
			if (!Number.isInteger(t.id)) return { ok: false, error: `tasks[${i}] 缺整数 id` };
			if (seen.has(t.id)) return { ok: false, error: `tasks 中 id 重复：${t.id}` };
			seen.add(t.id);
		}
		if (s.locks !== undefined && (s.locks === null || typeof s.locks !== "object" || Array.isArray(s.locks))) {
			return { ok: false, error: "taskqueue.json locks 形状无效" };
		}
		state = { ...s, tasks: s.tasks, locks: s.locks || {} };
	}
	const stats = { tasks: state.tasks.length, statuses: {}, locks: Object.keys(state.locks).length, metaKeys: Object.keys(metaOfState(state)) };
	for (const t of state.tasks) stats.statuses[String(t.status)] = (stats.statuses[String(t.status)] || 0) + 1;
	const docs = {};
	for (const key of ["mode", "stepBudget", "settings", "ui", "plans", "away"]) {
		if (presence[key]) docs[key] = raw[key];
	}
	return { ok: true, data: { state, docs, presence }, files, stats };
}

// ---------- DB 读写 ----------

function parseJson(value, label) {
	try { return { ok: true, value: JSON.parse(value) }; }
	catch (err) { return { ok: false, error: `${label} JSON 损坏：${String(err?.message ?? err)}` }; }
}

function taskColumns(t) {
	return {
		id: t.id,
		status: String(t.status ?? ""),
		trigger: t.trigger === undefined || t.trigger === null ? null : String(t.trigger),
		sessionId: typeof t.sessionId === "string" ? t.sessionId : null,
		createdAt: typeof t.createdAt === "string" ? t.createdAt : null,
		scheduledAt: typeof t.scheduledAt === "string" ? t.scheduledAt : null,
		dispatchedAt: typeof t.dispatchedAt === "string" ? t.dispatchedAt : null,
		doneAt: typeof t.doneAt === "string" ? t.doneAt : null,
		cancelledAt: typeof t.cancelledAt === "string" ? t.cancelledAt : null,
	};
}

const snapshots = new WeakMap();

function makeSnapshot(state) {
	const tasks = new Map();
	for (const [pos, t] of (state.tasks || []).entries()) tasks.set(t.id, { pos, json: JSON.stringify(t) });
	const locks = new Map();
	for (const [k, v] of Object.entries(state.locks || {})) locks.set(k, JSON.stringify(v));
	return { tasks, locks, meta: canonical(metaOfState(state)) };
}

function snapshotFromStore(store) {
	const tr = store.all("SELECT id, position, payload FROM tasks ORDER BY position, rowid");
	if (!tr.ok) return { ok: false, error: tr.error };
	const lr = store.all("SELECT task_id, payload FROM locks ORDER BY task_id");
	if (!lr.ok) return { ok: false, error: lr.error };
	const mr = store.kv.get(KV_META);
	if (!mr.ok) return { ok: false, error: mr.error };
	const tasks = new Map();
	for (const row of tr.rows) tasks.set(Number(row.id), { pos: Number(row.position), json: String(row.payload) });
	const locks = new Map();
	for (const row of lr.rows) locks.set(String(row.task_id), String(row.payload));
	return { ok: true, snapshot: { tasks, locks, meta: canonical(mr.found ? mr.value : {}) } };
}

/** DB → 原 state 形状 {version,targetSessionId,tasks,locks,...}；不吞错误。 */
export function readStateFromStore(store) {
	const mr = store.kv.get(KV_META);
	if (!mr.ok) return { ok: false, error: `读取 queue-meta 失败：${mr.error}` };
	const meta = mr.found && mr.value && typeof mr.value === "object" ? mr.value : {};
	const tr = store.all("SELECT id, position, payload FROM tasks ORDER BY position, rowid");
	if (!tr.ok) return { ok: false, error: `读取 tasks 失败：${tr.error}` };
	const lr = store.all("SELECT task_id, payload FROM locks ORDER BY task_id");
	if (!lr.ok) return { ok: false, error: `读取 locks 失败：${lr.error}` };
	const tasks = [];
	for (const row of tr.rows) {
		const parsed = parseJson(row.payload, `任务 #${row.id}`);
		if (!parsed.ok) return { ok: false, error: parsed.error };
		tasks.push(parsed.value);
	}
	const locks = {};
	for (const row of lr.rows) {
		const parsed = parseJson(row.payload, `锁 ${row.task_id}`);
		if (!parsed.ok) return { ok: false, error: parsed.error };
		locks[String(row.task_id)] = parsed.value;
	}
	const state = {
		version: meta.version ?? 2,
		targetSessionId: meta.targetSessionId ?? null,
		tasks,
		locks,
	};
	for (const [k, v] of Object.entries(meta)) {
		if (k === "version" || k === "targetSessionId" || k === "tasks" || k === "locks") continue;
		state[k] = v;
	}
	snapshots.set(state, makeSnapshot(state));
	return { ok: true, state };
}

/** 把 state 相对快照的变化写入 DB（事务；任务/锁按行 upsert，meta 变化才写 KV）。 */
export function persistStateToStore(store, state) {
	if (!state || !Array.isArray(state.tasks)) return { ok: false, error: "state.tasks 不是数组" };
	const ids = new Set();
	for (const [pos, t] of state.tasks.entries()) {
		if (!t || typeof t !== "object" || !Number.isInteger(t.id)) return { ok: false, error: `tasks[${pos}] 缺整数 id` };
		if (ids.has(t.id)) return { ok: false, error: `tasks 中 id 重复：${t.id}` };
		ids.add(t.id);
	}
	if (state.locks !== undefined && (state.locks === null || typeof state.locks !== "object" || Array.isArray(state.locks))) {
		return { ok: false, error: "state.locks 形状无效" };
	}
	let before = snapshots.get(state);
	if (!before) {
		const cur = snapshotFromStore(store);
		if (!cur.ok) return { ok: false, error: `读取当前任务库失败：${cur.error}` };
		before = cur.snapshot;
	}
	const afterTasks = new Map();
	const changedTasks = [];
	for (const [pos, t] of state.tasks.entries()) {
		const json = JSON.stringify(t);
		afterTasks.set(t.id, { pos, json });
		const old = before.tasks.get(t.id);
		if (!old || old.pos !== pos || old.json !== json) changedTasks.push(t);
	}
	const removedTasks = [];
	for (const id of before.tasks.keys()) if (!afterTasks.has(id)) removedTasks.push(id);
	const afterLocks = new Map();
	const changedLocks = [];
	for (const [k, v] of Object.entries(state.locks || {})) {
		const json = JSON.stringify(v);
		afterLocks.set(k, json);
		if (before.locks.get(k) !== json) changedLocks.push([k, v]);
	}
	const removedLocks = [];
	for (const k of before.locks.keys()) if (!afterLocks.has(k)) removedLocks.push(k);
	const meta = metaOfState(state);
	const metaChanged = canonical(meta) !== before.meta;
	if (!changedTasks.length && !removedTasks.length && !changedLocks.length && !removedLocks.length && !metaChanged) {
		snapshots.set(state, { tasks: afterTasks, locks: afterLocks, meta: canonical(meta) });
		return { ok: true, changedTasks: 0, removedTasks: 0, changedLocks: 0, removedLocks: 0, metaChanged: false };
	}
	const r = store.tx((h) => {
		for (const id of removedTasks) h.run("DELETE FROM tasks WHERE id = ?", [id]);
		for (const t of changedTasks) {
			const c = taskColumns(t);
			h.run(
				`INSERT INTO tasks (id, position, status, trigger, session_id, created_at, scheduled_at, dispatched_at, done_at, cancelled_at, payload)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				 ON CONFLICT(id) DO UPDATE SET
				   position = excluded.position, status = excluded.status, trigger = excluded.trigger,
				   session_id = excluded.session_id, created_at = excluded.created_at, scheduled_at = excluded.scheduled_at,
				   dispatched_at = excluded.dispatched_at, done_at = excluded.done_at, cancelled_at = excluded.cancelled_at,
				   payload = excluded.payload`,
				[c.id, afterTasks.get(t.id).pos, c.status, c.trigger, c.sessionId, c.createdAt, c.scheduledAt, c.dispatchedAt, c.doneAt, c.cancelledAt, JSON.stringify(t)],
			);
		}
		for (const k of removedLocks) h.run("DELETE FROM locks WHERE task_id = ?", [k]);
		for (const [k, v] of changedLocks) {
			h.run("INSERT INTO locks (task_id, payload) VALUES (?, ?) ON CONFLICT(task_id) DO UPDATE SET payload = excluded.payload", [k, JSON.stringify(v)]);
		}
		if (metaChanged) h.kv.set(KV_META, meta);
	});
	if (!r.ok) return { ok: false, error: r.error };
	snapshots.set(state, { tasks: afterTasks, locks: afterLocks, meta: canonical(meta) });
	return {
		ok: true,
		changedTasks: changedTasks.length,
		removedTasks: removedTasks.length,
		changedLocks: changedLocks.length,
		removedLocks: removedLocks.length,
		metaChanged,
	};
}

export function readKv(store, key, fallback = undefined) {
	const r = store.kv.get(key);
	if (!r.ok) return { ok: false, error: r.error };
	return { ok: true, found: r.found, value: r.found ? r.value : fallback };
}
export function writeKv(store, key, value) { return store.kv.set(key, value); }
export function docKeyOf(name) {
	if (name === "state") return KV_META;
	return KV_DOCS[name] || null;
}

// ---------- 导入 / 校验 / 导出 ----------

function importLegacy(store, data) {
	const meta = metaOfState(data.state);
	const r = store.tx((h) => {
		h.kv.set(KV_META, meta);
		for (const [pos, t] of data.state.tasks.entries()) {
			const c = taskColumns(t);
			h.run(
				"INSERT INTO tasks (id, position, status, trigger, session_id, created_at, scheduled_at, dispatched_at, done_at, cancelled_at, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
				[c.id, pos, c.status, c.trigger, c.sessionId, c.createdAt, c.scheduledAt, c.dispatchedAt, c.doneAt, c.cancelledAt, JSON.stringify(t)],
			);
		}
		for (const [k, v] of Object.entries(data.state.locks || {})) {
			h.run("INSERT INTO locks (task_id, payload) VALUES (?, ?)", [k, JSON.stringify(v)]);
		}
		for (const [name, kvKey] of Object.entries(KV_DOCS)) {
			if (data.presence?.[name]) h.kv.set(kvKey, data.docs[name]);
		}
		h.kv.set(KV_MIGRATION, { source: "legacy-json", migratedAt: new Date().toISOString(), appId: APP_ID, schemaVersion: DB_SCHEMA_VERSION });
	});
	return r.ok ? { ok: true } : { ok: false, error: r.error };
}

export function exportLegacyFromStore(store) {
	const sr = readStateFromStore(store);
	if (!sr.ok) return sr;
	const docs = {};
	const presence = { state: true };
	for (const [name, kvKey] of Object.entries(KV_DOCS)) {
		const r = store.kv.get(kvKey);
		if (!r.ok) return { ok: false, error: r.error };
		presence[name] = r.found;
		if (r.found) docs[name] = r.value;
	}
	const meta = store.kv.get(KV_MIGRATION);
	return { ok: true, data: { state: sr.state, docs, presence }, meta: meta.ok && meta.found ? meta.value : null };
}

function compareData(expected, actual) {
	const checks = [];
	const es = expected.state;
	const as = actual.state;
	const expIds = es.tasks.map((t) => t.id);
	const actIds = as.tasks.map((t) => t.id);
	const expStatuses = {};
	const actStatuses = {};
	for (const t of es.tasks) expStatuses[String(t.status)] = (expStatuses[String(t.status)] || 0) + 1;
	for (const t of as.tasks) actStatuses[String(t.status)] = (actStatuses[String(t.status)] || 0) + 1;
	checks.push({ name: "tasks", pass: es.tasks.length === as.tasks.length, expect: es.tasks.length, actual: as.tasks.length });
	checks.push({ name: "taskStatuses", pass: canonical(expStatuses) === canonical(actStatuses), expect: expStatuses, actual: actStatuses });
	checks.push({ name: "taskIdsOrder", pass: canonical(expIds) === canonical(actIds), expect: expIds.length, actual: actIds.length });
	checks.push({ name: "locks", pass: canonical(es.locks || {}) === canonical(as.locks || {}), expect: Object.keys(es.locks || {}).length, actual: Object.keys(as.locks || {}).length });
	checks.push({ name: "stateDeepEqual", pass: deepEqual(es, as) });
	for (const name of Object.keys(KV_DOCS)) {
		const expPresent = expected.presence?.[name] === true;
		const actPresent = actual.presence?.[name] === true;
		checks.push({ name: `${name}DeepEqual`, pass: expPresent === actPresent && deepEqual(expPresent ? expected.docs?.[name] : undefined, actPresent ? actual.docs?.[name] : undefined) });
	}
	// 抽样：前/中/后各取若干任务逐字段对撞
	const sampleIdx = [...new Set([0, 1, Math.floor(es.tasks.length / 2), Math.max(0, es.tasks.length - 2), es.tasks.length - 1])].filter((i) => i >= 0 && i < es.tasks.length);
	let sampleOk = true;
	for (const i of sampleIdx) {
		const et = es.tasks[i];
		const at = as.tasks.find((t) => t.id === et.id);
		if (!at || !deepEqual(et, at)) { sampleOk = false; break; }
	}
	checks.push({ name: "sampleTasks", pass: sampleOk, samples: sampleIdx.length });
	return { ok: checks.every((c) => c.pass), checks };
}

export function verifyStoreAgainstLegacy(store, legacyData) {
	const ex = exportLegacyFromStore(store);
	if (!ex.ok) return { ok: false, error: ex.error, checks: [] };
	return { ok: true, ...compareData(legacyData, ex.data) };
}

export function inspectStore(store) {
	const integ = store.integrityCheck();
	const tr = store.all("SELECT count(*) AS c FROM tasks");
	const lr = store.all("SELECT count(*) AS c FROM locks");
	const sr = store.all("SELECT status, count(*) AS c FROM tasks GROUP BY status ORDER BY status");
	return {
		ok: integ.ok && tr.ok && lr.ok && sr.ok,
		integrity: integ,
		tasks: tr.ok ? Number(tr.rows[0].c) : null,
		locks: lr.ok ? Number(lr.rows[0].c) : null,
		statuses: sr.ok ? Object.fromEntries(sr.rows.map((r) => [String(r.status), Number(r.c)])) : null,
		error: !integ.ok ? integ.error : (!tr.ok ? tr.error : (!lr.ok ? lr.error : (!sr.ok ? sr.error : ""))),
	};
}

// ---------- 备份 / 留档 / 锁 ----------

function stampNow() {
	return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

/**
 * 取旧数据文件名（跨平台）：Windows 路径用 `\` 分隔，POSIX 用 `/`。
 * 2026-12-23 #509：备份/留档曾用 `p.split("/").pop()`，Windows 上取到整条路径，
 * `join(dir, 整条路径)` 造出 `...\backup-xxx\C:\Users\...` 非法目标 ⇒ copyFileSync ENOENT
 * ⇒ 自动迁移失败并整体降级（入队报「备份旧文件失败」）；改为同时识别两种分隔符。
 */
export function legacyBaseName(p) {
	const s = String(p ?? "");
	const parts = s.split(/[\\/]/);
	return parts[parts.length - 1] || "";
}

export function backupLegacyFiles({ legacy, dbFile, backupDir } = {}) {
	const stamp = stampNow();
	const dir = backupDir || join(dirname(dbFile), `backup-sqlite-migration-${stamp}`);
	const entries = [];
	try {
		mkdirSync(dir, { recursive: true, mode: 0o700 });
		for (const [key, p] of Object.entries(legacy || {})) {
			if (!p || !existsSync(p)) continue;
			const base = legacyBaseName(p);
			if (!base) continue;
			const st = statSync(p);
			const dest = join(dir, base);
			copyFileSync(p, dest);
			try { chmodSync(dest, 0o600); } catch { /* ignore */ }
			entries.push({ key, source: p, backup: dest, sha256: sha256File(p), bytes: st.size, mode: st.mode & 0o777, uid: st.uid, gid: st.gid });
		}
		const manifest = { schema: 1, kind: "sqlite-migration-backup", createdAt: new Date().toISOString(), appId: APP_ID, dbFile, files: entries };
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
			const base = legacyBaseName(p);
			if (!base) continue;
			const dest = join(dir, base);
			const hash = sha256File(p);
			if (existsSync(dest)) {
				if (sha256File(dest) === hash) {
					try { unlinkSync(p); moved.push({ key, target: dest, sha256: hash, deduped: true }); } catch (err) { errors.push(`${p}: ${String(err?.message ?? err)}`); }
				} else errors.push(`${p}: 留档目标已存在且内容不同（${dest}）`);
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
			schema: 1, appId: APP_ID, schemaVersion: DB_SCHEMA_VERSION,
			migratedAt: prev.migratedAt || new Date().toISOString(),
			dbFile, backupDir: backupDir || prev.backupDir || "",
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
			try { if (Date.now() - statSync(lockFile).mtimeMs > 10 * 60 * 1000) { unlinkSync(lockFile); continue; } } catch { /* retry */ }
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

export async function migrateLegacy({ legacy, dbFile, backupDir, logger, lockWaitMs = 8000 } = {}) {
	const log = typeof logger === "function" ? logger : () => {};
	if (existsSync(dbFile)) {
		const store = openTaskqueueSqliteStore({ file: dbFile, onError: log });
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
			const store = openTaskqueueSqliteStore({ file: dbFile, onError: log });
			return store.ok ? { ok: true, already: true, store, dbFile } : { ok: false, error: `库已存在但无法打开：${store.error}`, dbFile };
		}
		const backup = backupLegacyFiles({ legacy, dbFile, backupDir });
		if (!backup.ok) return { ok: false, error: backup.error, dbFile };
		tempDb = `${dbFile}.migrating-${process.pid}-${Date.now()}`;
		cleanupTemp(tempDb);
		const temp = openTaskqueueSqliteStore({ file: tempDb, onError: log });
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
		const store = openTaskqueueSqliteStore({ file: dbFile, onError: log });
		if (!store.ok) throw new Error(`切换后打开失败：${store.error}`);
		const archive = archiveLegacyFiles({ legacy, dbFile, migration: { stats: legacyData.stats }, backupDir: backup.dir });
		if (!archive.ok) log(`dsh-taskqueue: 旧 JSON 留档有告警：${archive.error || archive.errors.join("; ")}`);
		log(`dsh-taskqueue: 旧 JSON 迁移完成 tasks=${legacyData.stats.tasks} locks=${legacyData.stats.locks}；备份 ${backup.dir}`);
		return { ok: true, already: false, store, dbFile, stats: legacyData.stats, backupDir: backup.dir, checks: verified.checks, archive: { dir: archive.dir, ok: archive.ok, errors: archive.errors } };
	} catch (err) {
		if (tempDb) cleanupTemp(tempDb);
		return { ok: false, error: String(err?.message ?? err), dbFile };
	} finally {
		lock.release();
	}
}

export async function ensureTaskqueueStorage({ pluginData, dbFile, legacy, backupDir, onError, logger, lockWaitMs = 8000 } = {}) {
	const paths = legacy || resolveLegacyPaths(pluginData);
	const file = dbFile || resolveDbFile(pluginData);
	const log = typeof logger === "function" ? logger : () => {};
	const hasLegacy = Object.values(paths).some((p) => p && existsSync(p));
	if (existsSync(file)) {
		const store = openTaskqueueSqliteStore({ file, onError });
		if (store.ok) {
			const archive = archiveLegacyFiles({ legacy: paths, dbFile: file, backupDir });
			return { ok: true, mode: "sqlite", store, dbFile: file, archive };
		}
		log(`dsh-taskqueue: 任务库存在但打开失败：${store.error}`);
		return { ok: false, mode: "degraded", store: null, dbFile: file, error: store.error };
	}
	if (hasLegacy) {
		const mig = await migrateLegacy({ legacy: paths, dbFile: file, backupDir, logger: log, lockWaitMs });
		if (mig.ok) return { ok: true, mode: "sqlite", store: mig.store, dbFile: file, migration: mig };
		log(`dsh-taskqueue: 自动迁移失败，旧 JSON 只读保留：${mig.error}`);
		return { ok: false, mode: "degraded", store: null, dbFile: file, error: mig.error };
	}
	const store = openTaskqueueSqliteStore({ file, onError });
	if (store.ok) return { ok: true, mode: "sqlite", store, dbFile: file, fresh: true };
	return { ok: false, mode: "degraded", store: null, dbFile: file, error: store.error };
}

export function rollbackLegacy({ legacy, dbFile, backupDir, fromDir = "", stamp } = {}) {
	const paths = legacy || {};
	const ts = stamp || stampNow();
	const rollbackDir = join(dirname(dbFile), `rollback-${ts}`);
	const restored = [];
	const errors = [];
	let manifest = null;
	if (backupDir) {
		try { manifest = JSON.parse(readFileSync(join(backupDir, "manifest.json"), "utf8")); } catch { manifest = null; }
	}
	for (const [key, label] of Object.entries(LEGACY_NAMES)) {
		const dest = paths[key];
		if (!dest) continue;
		const entry = manifest?.files?.find((f) => f.key === key);
		let src = null;
		let fromExport = false;
		const candidates = [];
		if (fromDir) {
			const exp = join(fromDir, label);
			if (existsSync(exp)) { src = exp; fromExport = true; }
		}
		if (backupDir) {
			candidates.push(join(backupDir, label), join(backupDir, `${key}-${label}`));
		}
		candidates.push(join(dirname(dbFile), "legacy-json", label));
		if (!src) for (const c of candidates) { if (existsSync(c)) { src = c; break; } }
		if (!src) continue;
		try {
			if (existsSync(dest)) { errors.push(`${dest} 已存在，拒绝覆盖`); continue; }
			copyFileSync(src, dest);
			if (fromExport) { try { chmodSync(dest, 0o600); } catch { /* ignore */ } }
			else if (entry && Number.isInteger(entry.mode)) { try { chmodSync(dest, secretMode(entry.mode)); } catch { /* ignore */ } }
			if (entry && Number.isInteger(entry.uid) && Number.isInteger(entry.gid)) { try { chownSync(dest, entry.uid, entry.gid); } catch { /* ignore */ } }
			const hash = sha256File(dest);
			if (!fromExport && entry?.sha256 && hash !== entry.sha256) throw new Error("sha256 校验不符");
			restored.push({ key, dest, sha256: hash });
		} catch (err) { errors.push(`${label}: ${String(err?.message ?? err)}`); }
	}
	const movedDb = [];
	try {
		if (existsSync(dbFile) || existsSync(`${dbFile}-wal`) || existsSync(`${dbFile}-shm`)) {
			mkdirSync(rollbackDir, { recursive: true, mode: 0o700 });
			for (const [suffix, name] of [["", "taskqueue.db"], ["-wal", "taskqueue.db-wal"], ["-shm", "taskqueue.db-shm"]]) {
				const p = dbFile + suffix;
				if (!existsSync(p)) continue;
				renameSync(p, join(rollbackDir, name));
				movedDb.push(join(rollbackDir, name));
			}
		}
	} catch (err) { errors.push(`DB 旁置失败：${String(err?.message ?? err)}`); }
	return { ok: errors.length === 0, restored, movedDb, rollbackDir, errors };
}
