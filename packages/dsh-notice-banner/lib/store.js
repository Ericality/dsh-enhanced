/**
 * dsh-notice-banner · 自有数据面 store（**host 半**，2026-09-14 阶段 7 · P1-1）
 *
 * 依据：契约 §12-21（台账行 `12-21`）
 *     + `docs/待办/2026-09-14-P1-设计稿-横幅公共设施化.md` **§2（schema 键集）+ §3（store 设计）**
 *
 * 定位（ENV 红线 7 ③ / doctrine R1）：**横幅数据的归属方与唯一写者**。
 *   · 落点 = `${DSH_NOTICE_DIR || DSH_HOME || "$DSH_HOME"}/notice-state/`（**自有面**）；
 *   · 分片 = `<safeSessionId>.json` + `_global.json`（`sessionId` 为 null/undefined/"" ⇒ 全局）；
 *   · 单写者：**本文件是唯一写者**（渲染方只读；host-compat **不持有**业务数据）。
 *
 * 纪律（逐条对应验收判据）：
 *   ① **apply 期零 IO / 零写**：目录与文件**懒创建**（首次真正 append 才 `mkdir`）；
 *      读失败 / 不存在 ⇒ **空结果**（绝不 throw、绝不影响宿主）；
 *   ② **原子写**：`writeFileSync(tmp, {mode:0o600})` + `renameSync`（同目录 rename 原子）；
 *      失败 ⇒ `{ok:false, reason}`（**永不 throw**）；
 *   ③ **每条读出的 entry 过 `validateEntry`**：坏条**丢弃 + 计数**（per-emitter 隔离，
 *      坏条不得影响其它条；`missing` 计数按缺失键名分桶，必须能在面板看到）；
 *   ④ **R6**：文件坏（JSON 解析失败 / 非数组）/ `schemaVersion` 不符 ⇒ 重命名 `.bad-<ts>`
 *      留痕 + 重建（绝不抛、绝不写宿主面）；
 *   ⑤ **清理**：单会话 **2000 条**兜底（按 `at` 淘汰最旧）；`ttlMs` **只影响可见性**（不删档，
 *      判定在 `banner-kit.isVisible`）；会话删除 ⇒ `removeShard(sessionId)`（**本批不接删除钩子**）；
 *   ⑥ **依赖 banner-kit 只走动态 `await import("@ericality/dsh-banner-kit")` + try/catch + 成功后缓存**
 *      （契约 §10.1 禁静态 import 共享包；缺包 ⇒ **store 整体禁用**，**不是半开**）。
 *
 * 形态纪律：本文件**不碰宿主**（无 `ctx` / 无 `session` / 无网络）；只有 `node:fs` 自有面 IO。
 */

import { accessSync, appendFileSync, chmodSync, closeSync, constants as FS, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import {
	resolveDbFile, resolveLegacyDir, legacyHasData, openNoticeStore, SCHEMA_VERSION,
} from "./sqlite-store.js";

/** schema 版本（契约 §12-21 冻结 = 1）。**必须**与 `banner-kit.SCHEMA_VERSION` 相等
 *  （由 `selftest.mjs` 的键集对撞断言；此处为"banner-kit 缺席时降级返回"仍需该字面量而保留）。 */
export const NOTICE_SCHEMA_VERSION = 1;

/** 单会话兜底上限（设计稿 §3 清理规则④：超出按 `at` 淘汰最旧；≈ 数百字节/条 ⇒ ≤1MB/会话） */
const MAX_ENTRIES = 2000;
/** 全局分片的文件名（`sessionId` 为 null/undefined/"" ⇒ 全局） */
const GLOBAL_FILE = "_global";

/** ★★ `T-E′` 误报修正（2026-09-21 obs3S7 `#A61` ⑤；**批 1 部署前必修**）：**已如实申报的"结构性无行"族**
 *   —— 这些族的卡**天生不属于任何行**（族级申报见 `scripts/banner-payload-key-collision.mjs` 的
 *   `B6_FAMILY_DECLARED` ＋ `B6_FAMILY_CLASS`，`rowless-structural` 类）⇒ **一律不计入异常**
 *   （否则健康会话被点亮 = 误报、直接打扰用户，违反「有异常才显示」与「健康会话 ⇒ 信号 == 0」）。
 *   **可见性**：其条数走**非异常读数** `rowlessDeclared`（**不做屏上分列** —— 那是可见性决定，须用户点头）。
 *   ⚠️ **两处必须逐字一致**（判据：`te2-anomaly-gate` 的对撞项 ⇒ 缺一即红）：
 *      运行时本集合 ↔ 开发侧 `B6_FAMILY_CLASS` 中 `rowless-structural` 的族集合。
 *   ★★ **`#A193` 件④（2026-09-23 obs3S7；用户令「有问题就修问题，不要藏起来」）**：
 *      **撤出 `dsh-graceful-restart|restart`** —— 该族**已获得行身份**（命令面 `invocation.commandId`；工具面按 `exec.callId`
 *      取该次 `tool/call` 的 `seq`；相位/取消/`invalid` 自愈**沿用同一身份**）⇒ **不再属于"结构性无行"**。
 *      ⇒ 其无身份实例**如实计入 `rowless-unknown`（异常面点名）**，**不再被族级豁免静默放行**
 *      （旧写法 ＝「用一个集合把『拿不到能力』变成『合法状态』」＝ **静默放行**反模式，见 `docs/插件开发准入清单.md`）。
 *      **同时补齐 `dsh-host-compat|compat`**（开发侧久已申报 `rowless-structural`、运行时集合此前落后 ⇒ 对撞项 `H⑧` 恒红，
 *      且 compat 的**设计性**无行被误计入异常面）⇒ 运行时集合与开发侧**逐字一致**。 */
/** ★A94（用户现场）：**卡范围是唯一判据**，族名豁免两机制（`DECLARED_ROWLESS_FAMILIES`／
 *  `DECLARED_ROWLESS_PREDICATES`）**整套退役**。`anchorLevel ∈ {row,session,global}`：
 *   · `row`（**含未声明**）⇒ 取不到行身份就计 `rowless-unknown`（真异常）；
 *   · `session` ⇒ 会话级状态，不计异常，计入 `levelSession`；
 *   · `global` ⇒ 跨会话状态，不计异常，计入 `levelGlobal`；
 *   · 未声明 ⇒ 另计 `levelUndeclared`（可见），但**照常按 row 判定**（无行 ⇒ 报警）。
 *  不再按 `owner|kind` 名字放行（含 `#A193` 之后的 `graceful-restart|restart` 正确判断不动）。 */
export const ANCHOR_LEVELS = Object.freeze(["row", "session", "global"]);
const ANCHOR_LEVEL_SET = new Set(ANCHOR_LEVELS);
function anchorLevelOf(e) {
	return typeof e?.anchorLevel === "string" && ANCHOR_LEVEL_SET.has(e.anchorLevel) ? e.anchorLevel : null;
}

/* ★**批4 段A（2026-09-26 `#A313`）历史存量封闭清单**：`data/legacy-anomalies.json`
 *   （判据可用 `DSH_NOTICE_LEGACY_LIST` 指向夹具）。**只读、纯函数、可缓存**；
 *   清单不可读 ⇒ **零存量**（不崩、**不静默放行任何卡** ⇒ 未列出的卡一律照常告警）。 */
let legacyCache = null;
function legacyList() {
	if (legacyCache !== null) return legacyCache;
	legacyCache = { bySid: new Map(), total: 0 };
	try {
		const p = process.env.DSH_NOTICE_LEGACY_LIST || new URL("../data/legacy-anomalies.json", import.meta.url).pathname;
		const j = JSON.parse(readFileSync(p, "utf8"));
		for (const e of (Array.isArray(j && j.entries) ? j.entries : [])) {
			if (!e || typeof e.sid !== "string") continue;
			if (!legacyCache.bySid.has(e.sid)) legacyCache.bySid.set(e.sid, { cards: new Set(), quota: new Map() });
			const b = legacyCache.bySid.get(e.sid);
			if (e.cls === "rowless-unknown") b.cards.add(`${e.owner || "?"}|${e.kind || "?"}|${e.at}`);
			else if (e.cls === "no-anchor") { const k = String(e.owner || "?"); b.quota.set(k, (b.quota.get(k) || 0) + 1); }
			legacyCache.total += 1;
		}
	} catch { /* 见上：零存量 */ }
	return legacyCache;
}
/** 本会话的历史存量视图：`hasCard()` 走**逐张复合键**；`consumeUnplaced()` 走**同 owner 配额的索引序** */
function legacyFor(sid) {
	const b = legacyList().bySid.get(String(sid));
	const cards = b ? b.cards : new Set();
	const quota = new Map(b ? b.quota : []);
	return {
		hasCard: (c) => !!c && cards.has(`${c.owner || "?"}|${c.kind || "?"}|${c.at}`),
		consumeUnplaced: (owner) => { const n = quota.get(owner) || 0; if (n > 0) { quota.set(owner, n - 1); return true; } return false; }
	};
}

/** ★ **`T-G`（2026-09-21 obs3S7 批 2 件①；`#A71` 裁决一/四）**：**写入入口校验的"显式无行"成员**
 *  —— 由 `kind` 承载（`计划.md` `#A53` 四「走零新键」：`banner-kit normalizeEmitPayload()` 在
 *  `emit()` 路径**恒补齐** `turn`/`ctxKey`/`anchorSeq` ⇒ "显式 null"与"键缺席"**在实现上不可区分**
 *  ⇒ 不能由"显式 null"独立承载 ⇒ **唯一成员 = `compat`**，B 自产状态卡不经 POST 入口、不在判据内）。 */
const GATE_ROWLES_KINDS = new Set(["compat"]);

/** 位置键 4（`计划 §4【裁决 #8】`／设计件 §⑭B 允许集合）—— 判"卡有没有可声明的行身份"用的键集。 */
const GATE_POS_KEYS = ["anchorSeq", "ctxKey", "turn", "commandId"];

/** `ctxKey` 内嵌真实锚点 seq 的唯一形态（`buildIndex()` 的 `ctxKey` 臂与入口校验**共用同一常量**）。 */
// ★ A89（`#A88` 批步3）：前缀扩到 restart/queue/error/compat —— 这些族同样把**锚点 seq**嵌在 ctxKey 里
//   （`restart-<seq>` / `queue-<n>-<ts>-<i>` 的 `<n>` 不是 seq ⇒ 只有真正 `<prefix>-<seq>` 形态才命中），
//   扩后这些卡由 `poskey-defer` 变 `poskey`；不合法/seq 不存在的仍 `poskey-defer`（负控）。
const GATE_CTX_RX = /^(?:cost|ledger|restart|queue|error|compat)-(\d{4,})$/;

/* ------------------------------------------------------------------ 写入入口校验（`T-G` 件①） */

/**
 * **`T-G` 入口校验 —— 纯函数判定（`#A71` 裁决一：分两类）**。
 *
 *   · **(i) 形状/取值不合法 ⇒ 拒**（`rejected`）：`turn` 非正整数／`anchorSeq` 非整数／
 *     `commandId` 非非空字符串／`ctxKey` 非合法正则形态／**位置键 4 全缺且该族未申报**；
 *     例外（**必须拒**）：**显式 `anchorSeq` 指向不存在的行**（设计件 §⑮ 正控）。
 *   · **(ii) 形状合法但"行此刻尚未存在" ⇒ 放行 ＋ 如实未定位 ＋ 计数（不拒）** ——
 *     依据 `N67`：卡写入**早于其自身命令行事件 ≈102ms**（既定事实）⇒ 若要求"写入时即解析到真实行"，
 *     **命令类卡几乎全被拒 ＝ 灾难性误拒**。⇒ 只要**有合法形状的位置键被声明**即属允许集合。
 *   · **放行分支**：①（`#A68`③-A）位置键 4 任一合法声明 ∧ **能解析到真实行**；②（-B）`kind ∈ {compat}`；
 *     ③（-C）★A94 起改为：条目声明 `anchorLevel:"session"|"global"`（族名豁免已退役）。
 *
 * ★ **2026-12-07（插件治理批 · `E-GATE-ANCHOR` 裁决）**：显式 `anchorSeq` 不再"查无此行一律拒"，改按
 * **行事实水位**区分两类（生产实例：taskqueue 入队卡声明自己刚创建的 `tool/call` seq=2878，卡比事件送达早 32ms
 * ⇒ 旧判据整卡拒收）：
 *   · **未决锚**（`anchorSeq > observedSeq`，水位已知）：该行**尚无机会被观测** ⇒ **放行 + 如实未定位**
 *     （`poskey-defer`，`buildIndex` 落 `unplaced` 并在行到达后的下一次 rebuild 自动归位）；**不得整卡拒收**。
 *   · **假锚/旧锚**（`anchorSeq <= observedSeq` 且查无此行）：水位已越过它仍不存在 ⇒ **必拒**（§⑮ 正控不破）。
 *   · **水位未知**（`observedSeq` 缺省/0）：无法区分"未决"与"假锚" ⇒ **退回旧严格判据**（宁拒不猜）。
 *
 * ⚠️ **本函数是判定唯一实现**（`commit` 的 `buildIndex()` 与判据夹具共用同序解析臂，禁止两处各写一份）。
 * @param {object} raw 原始 entry（**未归一化也适用**：本函数只按形状判，不做类型归一）
 * @param {{bySeq:Map,byTurn:Map,byCmd:Map}} res 行解析表（`rowResolvers(rows)`）
 * @param {{observedSeq?:number}} [opts] 行事实水位（`slotFaceFor()` 现读；0/缺省 ⇒ 严格判据）
 * @returns {{reject:false, via:"poskey"|"poskey-defer"|"compat"|"family"|"anchor", declared:string[]}
 *          |{reject:true, code:string, declared:string[]}}
 */
export function gateVerdict(raw, res, opts = {}) {
	const e = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
	const ok0 = (v) => v === undefined || v === null;   // 缺省/显式 null ⇒ **不算声明**（合法）
	// ---- ① 形状（`#A71` 裁决一 (i)：不合法一律拒、优先级最高） ----
	if (!ok0(e.turn) && !(Number.isInteger(e.turn) && e.turn > 0)) return { reject: true, code: "gate-shape-turn", declared: [] };
	if (!ok0(e.anchorSeq) && !Number.isInteger(e.anchorSeq)) return { reject: true, code: "gate-shape-anchorSeq", declared: [] };
	if (!ok0(e.commandId) && !(typeof e.commandId === "string" && e.commandId)) return { reject: true, code: "gate-shape-commandId", declared: [] };
	if (!ok0(e.ctxKey) && !(typeof e.ctxKey === "string" && e.ctxKey)) return { reject: true, code: "gate-shape-ctxKey", declared: [] };
	// ---- ② 位置键是否"被声明"（合法形状的声明集合） ----
	const declared = [];
	if (Number.isInteger(e.anchorSeq)) declared.push("anchorSeq");
	if (typeof e.ctxKey === "string" && e.ctxKey) declared.push("ctxKey");
	if (Number.isInteger(e.turn) && e.turn > 0) declared.push("turn");
	if (typeof e.commandId === "string" && e.commandId) declared.push("commandId");
	// ---- ③ 显式 `anchorSeq`：按**行事实水位**判「未决锚（放行+如实未定位）」与「假锚/旧锚（必拒）」 ----
	//   ★ 2026-12-07：水位已知且 `anchorSeq > observedSeq` ⇒ 该行尚未进入本侧观测 ⇒ **不得整卡拒收**
	//     （`E-GATE-ANCHOR` 生产实例：入队卡比其 tool/call 事件送达早 32ms，锚点本身是真实行）。
	if (Number.isInteger(e.anchorSeq)) {
		if (res && res.bySeq instanceof Map && res.bySeq.has(e.anchorSeq)) return { reject: false, via: "anchor", declared };
		const wm = Number.isInteger(opts?.observedSeq) && opts.observedSeq > 0 ? opts.observedSeq : 0;
		if (wm > 0 && e.anchorSeq > wm) return { reject: false, via: "poskey-defer", declared, pendingAnchor: true };
		return { reject: true, code: "gate-anchor-mismatch", declared };
	}
	// ---- ④ (ii) 形状合法但行可能尚未存在 ⇒ **放行、如实未定位**（不拒） ----
	if (declared.length > 0) {
		const hit = res && res.byCmd instanceof Map && typeof e.commandId === "string" && e.commandId && res.byCmd.has(e.commandId);
		const m = typeof e.ctxKey === "string" ? GATE_CTX_RX.exec(e.ctxKey) : null;
		const byCtx = !!(m && res && res.bySeq instanceof Map && res.bySeq.has(Number(m[1])));
		const byTurn = !!(Number.isInteger(e.turn) && e.turn > 0 && res && res.byTurn instanceof Map && res.byTurn.has(e.turn));
		return { reject: false, via: (hit || byCtx || byTurn) ? "poskey" : "poskey-defer", declared };
	}
	// ---- ⑤ 无位置键声明：显式无行成员 / 结构性无行族 / 否则拒 ----
	if (GATE_ROWLES_KINDS.has(String(e.kind))) return { reject: false, via: "compat", declared };
	// ★A94：非行级范围（session/global）允许无位置键；未声明/row ⇒ 仍须有位置键
	const al = anchorLevelOf(e);
	if (al === "session" || al === "global") return { reject: false, via: "anchorLevel", declared };
	return { reject: true, code: "gate-no-position-key", declared };
}

/** 由行事实面构建**解析表**（`bySeq` / `byTurn` / `byCmd`）—— `buildIndex()` 与 `gateVerdict()` **共用**。 */
export function rowResolvers(rows) {
	const list = Array.isArray(rows) ? rows : [];
	const bySeq = new Map(); const byTurn = new Map(); const byCmd = new Map();
	for (const r of list) {
		if (typeof r?.slotId !== "string" || !r.slotId) continue;
		if (Number.isInteger(r.seq)) bySeq.set(r.seq, r.slotId);
		if (r.defKind === "command" && typeof r.id === "string" && r.id) byCmd.set(r.id, r.slotId);
		if (Number.isInteger(r.turn)) {
			const cur = byTurn.get(r.turn);
			const isTail = slotKindOf(r.slotId) === "turn-tail";
			if (cur === undefined || (isTail && slotKindOf(cur) !== "turn-tail")) byTurn.set(r.turn, r.slotId);
		}
	}
	return { bySeq, byTurn, byCmd };
}

/* ------------------------------------------------------------------ banner-kit 动态加载 */

let kitMod;          // undefined = 尚未尝试；null = 已判定不可用
let kitDead = false; // true = 已判定不可用（不再重试；解析不到 ⇒ **store 整体禁用**）

/**
 * 动态加载 `@ericality/dsh-banner-kit`（纯库面：schema 常量 + 纯函数）。
 * 规范字面量必须**内联写在 `import(...)` 里**（自测脚本按此重写 specifier）。
 * 失败 ⇒ 缓存 `null` 并返回 null（调用方据此把 store 整体判为不可用）。永不 throw。
 */
async function loadKit() {
	if (kitMod !== undefined) return kitMod;
	if (kitDead) return null;
	try {
		kitMod = await import("@ericality/dsh-banner-kit");
	} catch {
		kitDead = true;
		kitMod = null;
	}
	return kitMod;
}

/* ------------------------------------------------------------------ 路径 / 文件名 */

/** store 根：`${DSH_NOTICE_DIR || DSH_HOME || "$DSH_HOME"}/notice-state`（设计稿 §3；env 覆盖**仅测试用**） */
export function storeRoot() {
	return process.env.DSH_NOTICE_DIR || join(process.env.DSH_HOME || join(homedir(), ".dsh"), "plugin-data", "notice-banner", "notice-state");
}

/** sessionId → 安全文件名（口径与 host-compat `safeId` 一致：白名单字符集 + 长度上限，防路径穿越） */
function safeSessionId(sessionId) {
	if (sessionId === null || sessionId === undefined || sessionId === "") return GLOBAL_FILE;
	return String(sessionId).replace(/[^A-Za-z0-9._@-]/g, "_").slice(0, 120) || "unknown";
}

/** 分片文件绝对路径 */
function shardFile(sessionId) {
	return join(storeRoot(), `${safeSessionId(sessionId)}.json`);
}

/* ------------------------------------------------------------------ 计数与判据（全部纯函数级） */

/** 空丢弃计数（形状 = 契约 §12-21 端点返回的 `dropped`） */
function emptyDropped() {
	return { missing: {}, badSchema: 0, oversized: 0 };
}

/** 归桶：缺键按**键名**分桶（面板要能显示"丢弃 N 条（缺键 text）"）；其余一律计入 `badSchema` */
function countDrop(dropped, reason, key) {
	if (reason === "missing-key" && typeof key === "string" && key) dropped.missing[key] = (dropped.missing[key] ?? 0) + 1;
	else dropped.badSchema += 1;
}

/** `dropped` 归一化（端点返回形状固定三键，绝不因上游形状漂移而变） */
function normalizeDropped(raw) {
	const out = emptyDropped();
	const missing = raw && typeof raw.missing === "object" && raw.missing !== null ? raw.missing : {};
	for (const [k, v] of Object.entries(missing)) if (typeof v === "number" && Number.isFinite(v) && v > 0) out.missing[k] = v;
	for (const k of ["badSchema", "oversized"]) {
		const v = raw?.[k];
		if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
	}
	return out;
}

/* ================================================================== 0.15.0 SQLite 存储核心
 * 数据面 = `notice-banner.db`（见 lib/sqlite-store.js）；运行时唯一写面为 SQLite。
 * 降级：DB 缺失/坏库/未迁移/helper 缺失 ⇒ 旧 JSON 只读应急（不写旧 JSON）+ DEGRADED 可见；
 * 无旧 JSON 且库不可用 ⇒ degraded（不静默 0 卡）。
 * ================================================================================== */
const DB = {
	state: "uninit",       // "uninit" | "sqlite" | "legacy-readonly" | "degraded"
	store: null,
	error: "",
	dbFile: "",
	legacyRoot: "",
};

export function ensureStorage() {
	if (DB.state !== "uninit") return DB;
	const dbFile = resolveDbFile();
	const legacyRoot = resolveLegacyDir();
	DB.dbFile = dbFile;
	DB.legacyRoot = legacyRoot;
	let openErr = "";
	if (existsSync(dbFile)) {
		const st = openNoticeStore({ file: dbFile, onError: (msg) => { DB.error = String(msg || ""); } });
		if (st.ok) {
			DB.state = "sqlite";
			DB.store = st;
			DB.error = "";
			return DB;
		}
		openErr = `db-open-failed:${st.error || "unknown"}`;
	} else if (!legacyHasData(legacyRoot)) {
		// 新装：无旧数据可迁 ⇒ 允许创建空库
		const st = openNoticeStore({ file: dbFile, onError: (msg) => { DB.error = String(msg || ""); } });
		if (st.ok) {
			DB.state = "sqlite";
			DB.store = st;
			DB.error = "";
			return DB;
		}
		openErr = `db-create-failed:${st.error || "unknown"}`;
	} else {
		// 有旧数据但库不存在：不自动迁移（迁移须停写并由 convert 工具执行）⇒ 只读应急 + DEGRADED
		openErr = "db-missing:legacy-not-migrated";
	}
	const hasLegacy = legacyHasData(legacyRoot);
	DB.state = hasLegacy ? "legacy-readonly" : "degraded";
	DB.store = null;
	DB.error = openErr;
	return DB;
}

export function noticeStorageInfo() {
	const st = ensureStorage();
	return {
		ok: st.state === "sqlite",
		mode: st.state,
		sqlite: st.state === "sqlite",
		dbFile: st.dbFile,
		legacyRoot: st.legacyRoot,
		reason: st.error || (st.state === "sqlite" ? "ok" : st.state),
		degraded: st.state !== "sqlite",
	};
}

export function _resetNoticeStorage() {
	try { DB.store?.close?.(); } catch { /* ignore */ }
	DB.state = "uninit";
	DB.store = null;
	DB.error = "";
	DB.dbFile = "";
	DB.legacyRoot = "";
	globalCountersCache = { at: 0, value: null };
	globalCountersDirty = true;
}

function storageMode() { return ensureStorage().state; }
function sqliteMode() { return ensureStorage().state === "sqlite"; }
function storageDegradedReason() {
	const st = ensureStorage();
	return `storage-degraded:${st.error || st.state}`;
}
function isNum(v) { return typeof v === "number" && Number.isFinite(v); }
function numOrNull(v) { return isNum(v) ? v : null; }
function hGet(h, sql, params) {
	const r = h.get(sql, params);
	if (!r.ok) throw new Error(r.error || "sql-get");
	return r.row || null;
}
function hAll(h, sql, params) {
	const r = h.all(sql, params);
	if (!r.ok) throw new Error(r.error || "sql-all");
	return r.rows || [];
}
function hRun(h, sql, params) {
	const r = h.run(sql, params);
	if (!r.ok) throw new Error(r.error || "sql-run");
	return r;
}

/** 旧 `unifiedUnplaced()` 的纯函数版（输入 render/索引时刻与 counters）。 */
function computeUnifiedUnplaced({ unplacedRenderable, unplaced, renderAtMs, indexAtMs, counters }) {
	const r = isNum(unplacedRenderable) ? unplacedRenderable : null;
	const u = isNum(unplaced) ? unplaced : null;
	const rAt = isNum(renderAtMs) ? renderAtMs : null;
	const idxAt = isNum(indexAtMs) ? indexAtMs : null;
	const stale = idxAt !== null && rAt !== null && idxAt > rAt;
	const cU = counters && isNum(counters.unplaced) ? counters.unplaced : null;
	if (!stale) {
		if (r !== null) return r;
		if (u !== null) return u;
		return cU;
	}
	const a = r !== null ? r : u;
	if (a === null) return cU;
	if (cU === null) return a;
	return Math.min(a, cU);
}

function parseUpdatedAtMs(index) {
	if (!index || typeof index !== "object") return null;
	const v = index.updatedAt !== undefined ? index.updatedAt : index.at;
	const ms = typeof v === "number" ? v : Date.parse(String(v || ""));
	return Number.isFinite(ms) ? ms : null;
}

/** 每会话索引/行事实派生（与旧 computeGlobalCounters 逐条同口径）：供 rollup 行与迁移使用。 */
function deriveRollupAnalysis({ sessionId, index, slotsPresent, slotStats }) {
	const counters = index && index.counters && typeof index.counters === "object" && !Array.isArray(index.counters) ? index.counters : null;
	const out = {
		counters: {
			cards: counters ? numOrNull(counters.cards) : null,
			placed: counters ? numOrNull(counters.placed) : null,
			unplaced: counters ? numOrNull(counters.unplaced) : null,
			slots: counters ? numOrNull(counters.slots) : null,
			malformedSlots: counters ? numOrNull(counters.malformedSlots) : null,
			adoptAmbiguous: counters ? numOrNull(counters.adoptAmbiguous) : null,
			sessionCards: counters ? numOrNull(counters.sessionCards) : null,
			orphans: counters ? numOrNull(counters.orphans) : null,
			unknownRowTypes: counters ? numOrNull(counters.unknownRowTypes) : null,
		},
		rowUnknownOk: slotsPresent ? 1 : 0,
		rowUnknownFiltered: slotsPresent ? rowUnknownTotal(slotStats || {}) : null,
		legacyHistoric: 0,
		legacyConsumedRaw: 0,
		anomalyNoAnchor: 0,
		anomalyAnchorMismatch: 0,
		anomalyRowlessUnknown: 0,
		levelRow: 0,
		levelSession: 0,
		levelGlobal: 0,
		levelUndeclared: 0,
		anomalySamples: [],
	};
	if (!index) return out;
	const lg = legacyFor(sessionId);
	const samples = out.anomalySamples;
	const addSample = (cls, owner, family) => {
		if (samples.length >= 6) return;
		const key = `${cls}|${owner || "?"}|${family || "?"}`;
		if (samples.some((x) => x && x.key === key)) return;
		samples.push({ key, cls, owner: owner || null, family: family || null });
	};
	const un0 = Array.isArray(index.unplaced) ? index.unplaced : [];
	const cards0 = Array.isArray(index.cards) ? index.cards : [];
	const scopeByCardId = new Map();
	for (const c3 of cards0) if (c3 && typeof c3.cardId === "string") scopeByCardId.set(c3.cardId, c3.anchorLevel ?? null);
	for (const u of un0) {
		const rs = String((u && u.reason) || "");
		const cls = rs === "no-anchor" ? "no-anchor" : (rs === "anchor-mismatch" ? "anchor-mismatch" : null);
		if (!cls) continue;
		const usc = u?.anchorLevel ?? (typeof u?.cardId === "string" ? scopeByCardId.get(u.cardId) : null);
		if (usc === "session" || usc === "global") continue;
		if (lg.consumeUnplaced(String((u && u.owner) || "?"))) { out.legacyHistoric += 1; out.legacyConsumedRaw += 1; continue; }
		if (cls === "no-anchor") out.anomalyNoAnchor += 1; else out.anomalyAnchorMismatch += 1;
		addSample(cls, u && u.owner, `${(u && u.owner) || "?"}|${rs}`);
	}
	for (const c2 of cards0) {
		if (!c2) continue;
		const scAll = c2.anchorLevel ?? null;
		if (scAll === "row") out.levelRow += 1;
		else if (scAll === "session") out.levelSession += 1;
		else if (scAll === "global") out.levelGlobal += 1;
		else if (scAll === null && c2.placeState === "session" && c2.owner && !lg.hasCard(c2)) out.levelUndeclared += 1;
		else out.levelRow += 1;
		if (c2.placeState !== "session") continue;
		const famKey = `${c2.owner || "?"}|${c2.kind || "?"}`;
		if (lg.hasCard(c2)) { out.legacyHistoric += 1; continue; }
		const sc2 = c2.anchorLevel ?? null;
		if (sc2 === "session" || sc2 === "global") continue;
		out.anomalyRowlessUnknown += 1;
		addSample("rowless-unknown", c2.owner, famKey);
	}
	return out;
}

function _ensureRollup(h, key) {
	hRun(h, "INSERT OR IGNORE INTO session_rollup (session_id, updated_at) VALUES (?, ?)", [key, new Date().toISOString()]);
}

function _setShardFlag(h, key, flag) {
	_ensureRollup(h, key);
	hRun(h, "UPDATE session_rollup SET has_shard = ? WHERE session_id = ?", [flag ? 1 : 0, key]);
}

function _setOplogBadLines(h, key, n) {
	_ensureRollup(h, key);
	hRun(h, "UPDATE session_rollup SET oplog_bad_lines = ? WHERE session_id = ?", [Number(n) || 0, key]);
}

function _writeEntriesTx(h, key, entries) {
	_ensureRollup(h, key);
	hRun(h, "DELETE FROM session_entries WHERE session_id = ?", [key]);
	for (let i = 0; i < entries.length; i++) {
		const e = entries[i];
		hRun(h, "INSERT INTO session_entries (session_id, ord, entry_json, card_id, kind, at) VALUES (?, ?, ?, ?, ?, ?)", [
			key, i, JSON.stringify(e), typeof e?.cardId === "string" ? e.cardId : null,
			e?.kind === undefined ? null : e.kind, Number.isFinite(e?.at) ? e.at : null,
		]);
	}
	hRun(h, "UPDATE session_rollup SET has_shard = 1 WHERE session_id = ?", [key]);
}

function _upsertSlotsTx(h, key, rows, stats = {}, observedSeq = 0, opts = {}) {
	_ensureRollup(h, key);
	const cleanStats = stats && typeof stats === "object" && !Array.isArray(stats) && Object.keys(stats).length ? stats : null;
	const obs = Number.isInteger(observedSeq) && observedSeq > 0 ? observedSeq : 0;
	let faceJson;
	if (typeof opts.faceRaw === "string" && opts.faceRaw) {
		faceJson = opts.faceRaw;
	} else {
		const face = { v: 1, sessionId: opts.faceSessionId === undefined ? key : opts.faceSessionId, rows };
		if (cleanStats) face.stats = cleanStats;
		if (obs > 0) face.observedSeq = obs;
		faceJson = JSON.stringify(face, null, 2);
	}
	hRun(h, `INSERT INTO session_slots (session_id, face_json, rows_json, stats_json, observed_seq) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(session_id) DO UPDATE SET face_json = excluded.face_json, rows_json = excluded.rows_json, stats_json = excluded.stats_json, observed_seq = excluded.observed_seq`,
	[key, faceJson, JSON.stringify(rows), cleanStats ? JSON.stringify(cleanStats) : null, obs]);
	hRun(h, "UPDATE session_rollup SET slots_present = 1 WHERE session_id = ?", [key]);
}

function _upsertIndexTx(h, key, idx) {
	_ensureRollup(h, key);
	const counters = idx && idx.counters && typeof idx.counters === "object" && !Array.isArray(idx.counters) ? idx.counters : {};
	const cards = Array.isArray(idx?.cards) ? idx.cards : [];
	const unplaced = Array.isArray(idx?.unplaced) ? idx.unplaced : [];
	const sessionCards = Array.isArray(idx?.sessionCards) ? idx.sessionCards : [];
	const slots = Array.isArray(idx?.slots) ? idx.slots : [];
	const payload = JSON.stringify(idx);
	const updatedAt = idx?.updatedAt !== undefined ? idx.updatedAt : (idx?.at !== undefined ? idx.at : null);
	const updatedAtMs = parseUpdatedAtMs(idx);
	hRun(h, `INSERT INTO session_index (session_id, payload, v, order_hash, updated_at, updated_at_ms, counters_json,
		counters_cards, counters_placed, counters_unplaced, counters_slots, counters_malformed_slots, counters_adopt_ambiguous,
		counters_session_cards, counters_orphans, counters_unknown_row_types, cards_count, placed_count, unplaced_count, session_cards_count, slots_count)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(session_id) DO UPDATE SET payload = excluded.payload, v = excluded.v, order_hash = excluded.order_hash,
		updated_at = excluded.updated_at, updated_at_ms = excluded.updated_at_ms, counters_json = excluded.counters_json,
		counters_cards = excluded.counters_cards, counters_placed = excluded.counters_placed, counters_unplaced = excluded.counters_unplaced,
		counters_slots = excluded.counters_slots, counters_malformed_slots = excluded.counters_malformed_slots,
		counters_adopt_ambiguous = excluded.counters_adopt_ambiguous, counters_session_cards = excluded.counters_session_cards,
		counters_orphans = excluded.counters_orphans, counters_unknown_row_types = excluded.counters_unknown_row_types,
		cards_count = excluded.cards_count, placed_count = excluded.placed_count, unplaced_count = excluded.unplaced_count,
		session_cards_count = excluded.session_cards_count, slots_count = excluded.slots_count`,
	[key, payload, Number.isInteger(idx?.v) ? idx.v : null, typeof idx?.orderHash === "string" ? idx.orderHash : null,
		typeof updatedAt === "string" ? updatedAt : (updatedAt === null ? null : String(updatedAt)), updatedAtMs,
		JSON.stringify(counters),
		numOrNull(counters.cards), numOrNull(counters.placed), numOrNull(counters.unplaced), numOrNull(counters.slots),
		numOrNull(counters.malformedSlots), numOrNull(counters.adoptAmbiguous), numOrNull(counters.sessionCards),
		numOrNull(counters.orphans), numOrNull(counters.unknownRowTypes),
		cards.length, cards.filter((c) => c && c.placeState === "placed").length, unplaced.length,
		sessionCards.length, slots.length]);
	hRun(h, "UPDATE session_rollup SET has_index = 1 WHERE session_id = ?", [key]);
}

/** 由 DB 当前状态重算 rollup（索引/行事实派生 + unplaced_effective）；保留既有 render/oplog 列。 */
function _refreshRollup(h, key) {
	_ensureRollup(h, key);
	const idxRow = hGet(h, "SELECT payload, updated_at_ms FROM session_index WHERE session_id = ?", [key]);
	let index = null;
	let indexAtMs = null;
	if (idxRow) {
		try { index = JSON.parse(idxRow.payload); } catch { index = null; }
		indexAtMs = idxRow.updated_at_ms === undefined ? null : idxRow.updated_at_ms;
		if (indexAtMs === null || indexAtMs === undefined) indexAtMs = parseUpdatedAtMs(index);
	}
	const slotsRow = hGet(h, "SELECT stats_json FROM session_slots WHERE session_id = ?", [key]);
	let slotStats = {};
	if (slotsRow && slotsRow.stats_json) {
		try {
			const v = JSON.parse(slotsRow.stats_json);
			if (v && typeof v === "object" && !Array.isArray(v)) slotStats = v;
		} catch { slotStats = {}; }
	}
	const cur = hGet(h, "SELECT * FROM session_rollup WHERE session_id = ?", [key]) || {};
	const a = deriveRollupAnalysis({ sessionId: key, index, slotsPresent: !!slotsRow, slotStats });
	const unplacedEffective = computeUnifiedUnplaced({
		unplacedRenderable: cur.render_last_unplaced_renderable,
		unplaced: cur.render_last_unplaced,
		renderAtMs: cur.render_last_at_ms,
		indexAtMs,
		counters: index && index.counters ? index.counters : {},
	});
	const cols = {
		has_shard: Number(cur.has_shard) || 0,
		has_index: index ? 1 : 0,
		slots_present: slotsRow ? 1 : 0,
		index_updated_at: typeof index?.updatedAt === "string" ? index.updatedAt : (index?.updatedAt === undefined ? null : String(index.updatedAt ?? "")),
		index_updated_at_ms: indexAtMs,
		counters_cards: a.counters.cards,
		counters_placed: a.counters.placed,
		counters_unplaced: a.counters.unplaced,
		counters_slots: a.counters.slots,
		counters_malformed_slots: a.counters.malformedSlots,
		counters_adopt_ambiguous: a.counters.adoptAmbiguous,
		counters_session_cards: a.counters.sessionCards,
		counters_orphans: a.counters.orphans,
		counters_unknown_row_types: a.counters.unknownRowTypes,
		row_unknown_ok: a.rowUnknownOk,
		row_unknown_filtered: a.rowUnknownFiltered,
		legacy_historic: a.legacyHistoric,
		legacy_consumed_raw: a.legacyConsumedRaw,
		anomaly_no_anchor: a.anomalyNoAnchor,
		anomaly_anchor_mismatch: a.anomalyAnchorMismatch,
		anomaly_rowless_unknown: a.anomalyRowlessUnknown,
		level_row: a.levelRow,
		level_session: a.levelSession,
		level_global: a.levelGlobal,
		level_undeclared: a.levelUndeclared,
		anomaly_samples_json: a.anomalySamples.length ? JSON.stringify(a.anomalySamples) : null,
		render_last_at_ms: cur.render_last_at_ms ?? null,
		render_last_unplaced: cur.render_last_unplaced ?? null,
		render_last_unplaced_renderable: cur.render_last_unplaced_renderable ?? null,
		render_last_pending_no_node: cur.render_last_pending_no_node ?? null,
		render_stale_count: Number(cur.render_stale_count) || 0,
		unplaced_effective: unplacedEffective,
		oplog_total_bytes: Number(cur.oplog_total_bytes) || 0,
		oplog_last_seq: Number(cur.oplog_last_seq) || 0,
		oplog_last_ord: Number.isInteger(cur.oplog_last_ord) ? cur.oplog_last_ord : -1,
		oplog_bad_lines: Number(cur.oplog_bad_lines) || 0,
		updated_at: new Date().toISOString(),
	};
	const keys = Object.keys(cols);
	hRun(h, `UPDATE session_rollup SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE session_id = ?`, [...keys.map((k) => cols[k]), key]);
	return cols;
}

function extractRenderCols(record) {
	if (!record || record.op !== "RENDER") return {
		render_expect: null, render_actual: null, render_unplaced: null, render_unplaced_renderable: null,
		render_cards: null, render_cards_panel: null, render_visible: null, render_pending_no_node: null, render_counters_json: null,
	};
	const ctr = record.counters && typeof record.counters === "object" && !Array.isArray(record.counters) ? record.counters : null;
	return {
		render_expect: numOrNull(record.expect),
		render_actual: numOrNull(record.actual),
		render_unplaced: numOrNull(record.unplaced),
		render_unplaced_renderable: numOrNull(record.unplacedRenderable),
		render_cards: numOrNull(record.cards),
		render_cards_panel: numOrNull(record.cardsPanel),
		render_visible: record.visible === true ? 1 : (record.visible === false ? 0 : null),
		render_pending_no_node: ctr && isNum(ctr.pendingNoNode) ? ctr.pendingNoNode : null,
		render_counters_json: ctr ? JSON.stringify(ctr) : null,
	};
}

/** 插入一条 oplog 行并同步 rollup（render 状态 / oplog meta / unplaced_effective）。 */
function _insertOplogRow(h, key, record, meta = {}) {
	_ensureRollup(h, key);
	const cur = hGet(h, "SELECT * FROM session_rollup WHERE session_id = ?", [key]) || {};
	const curLastOrd = Number.isInteger(cur.oplog_last_ord) ? cur.oplog_last_ord : -1;
	const curLastSeq = Number(cur.oplog_last_seq) || 0;
	const curTotal = Number(cur.oplog_total_bytes) || 0;
	const ord = Number.isInteger(meta.ord) ? meta.ord : curLastOrd + 1;
	let seqCol;
	let nextLastSeq = curLastSeq;
	if (Number.isInteger(meta.seq)) { seqCol = meta.seq; nextLastSeq = meta.seq; }
	else if (meta.seq === null) { seqCol = null; }
	else { seqCol = curLastSeq + 1; nextLastSeq = seqCol; }
	const payload = typeof meta.payload === "string" ? meta.payload : JSON.stringify(record);
	const lineStart = Number.isFinite(meta.lineStart) ? meta.lineStart : curTotal;
	const lineLen = Number.isFinite(meta.lineLen) ? meta.lineLen : Buffer.byteLength(payload, "utf8") + 1;
	const totalAfter = Number.isFinite(meta.totalBytesAfter) ? meta.totalBytesAfter : lineStart + lineLen;
	const rcols = extractRenderCols(record);
	hRun(h, `INSERT INTO oplog_events (session_id, ord, seq, at, op, owner, card_id, slot_id, result, reason,
		line_start, line_len, payload, render_expect, render_actual, render_unplaced, render_unplaced_renderable,
		render_cards, render_cards_panel, render_visible, render_pending_no_node, render_counters_json)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
		key, ord, seqCol,
		typeof record.at === "string" ? record.at : null,
		typeof record.op === "string" ? record.op : null,
		typeof record.owner === "string" ? record.owner : null,
		typeof record.cardId === "string" ? record.cardId : null,
		typeof record.slotId === "string" ? record.slotId : null,
		typeof record.result === "string" ? record.result : null,
		typeof record.reason === "string" ? record.reason : (record.reason === null || record.reason === undefined ? null : String(record.reason)),
		lineStart, lineLen, payload,
		rcols.render_expect, rcols.render_actual, rcols.render_unplaced, rcols.render_unplaced_renderable,
		rcols.render_cards, rcols.render_cards_panel, rcols.render_visible, rcols.render_pending_no_node, rcols.render_counters_json,
	]);
	let renderAt = cur.render_last_at_ms ?? null;
	let renderU = cur.render_last_unplaced ?? null;
	let renderUR = cur.render_last_unplaced_renderable ?? null;
	let renderPN = cur.render_last_pending_no_node ?? null;
	if (record.op === "RENDER") {
		const ms = Date.parse(String(record.at || ""));
		renderAt = Number.isFinite(ms) ? ms : null;
		if (isNum(record.unplaced)) renderU = record.unplaced;
		if (isNum(record.unplacedRenderable)) renderUR = record.unplacedRenderable;
		if (record.counters && isNum(record.counters.pendingNoNode)) renderPN = record.counters.pendingNoNode;
	}
	const staleCount = (Number(cur.render_stale_count) || 0) + (typeof record.reason === "string" && record.reason.startsWith("render-stale") ? 1 : 0);
	const unEff = computeUnifiedUnplaced({
		unplacedRenderable: renderUR, unplaced: renderU, renderAtMs: renderAt,
		indexAtMs: cur.index_updated_at_ms ?? null,
		counters: Number(cur.has_index) === 1 ? { unplaced: cur.counters_unplaced } : {},
	});
	hRun(h, `UPDATE session_rollup SET oplog_last_ord = ?, oplog_last_seq = ?, oplog_total_bytes = ?,
		render_last_at_ms = ?, render_last_unplaced = ?, render_last_unplaced_renderable = ?, render_last_pending_no_node = ?,
		render_stale_count = ?, unplaced_effective = ?, updated_at = ? WHERE session_id = ?`,
	[ord, nextLastSeq, totalAfter, renderAt, renderU, renderUR, renderPN, staleCount, unEff, new Date().toISOString(), key]);
	return { ord, seq: seqCol };
}

function _appendOplogRecordTx(h, sessionIdRaw, rec) {
	const key = safeSessionId(sessionIdRaw);
	_ensureRollup(h, key);
	const cur = hGet(h, "SELECT oplog_last_ord, oplog_last_seq, oplog_total_bytes FROM session_rollup WHERE session_id = ?", [key]) || {};
	const ord = (Number.isInteger(cur.oplog_last_ord) ? cur.oplog_last_ord : -1) + 1;
	const seq = (Number(cur.oplog_last_seq) || 0) + 1;
	const record = { v: OPLOG_VERSION, seq, at: new Date().toISOString(), ...rec };
	const line = JSON.stringify(record);
	const len = Buffer.byteLength(line, "utf8") + 1;
	const start = Number(cur.oplog_total_bytes) || 0;
	_insertOplogRow(h, key, record, { ord, seq, lineStart: start, lineLen: len, payload: line, totalBytesAfter: start + len });
	return seq;
}

/** 迁移用：在一个事务内导入一个会话的 shard/slots/index/oplog 并生成 rollup。 */
export function _migrateInsertSession(store, key, payload = {}) {
	return store.tx((h) => {
		_ensureRollup(h, key);
		if (payload.shard?.present) {
			_writeEntriesTx(h, key, Array.isArray(payload.shard.entries) ? payload.shard.entries : []);
		}
		if (payload.slots?.present && payload.slots.face) {
			const face = payload.slots.face;
			_upsertSlotsTx(h, key, Array.isArray(face.rows) ? face.rows : [],
				face.stats && typeof face.stats === "object" && !Array.isArray(face.stats) ? face.stats : {},
				Number.isInteger(face.observedSeq) ? face.observedSeq : 0,
				{ faceRaw: typeof payload.slots.faceRaw === "string" ? payload.slots.faceRaw : undefined });
		}
		if (payload.index?.present && payload.index.index) {
			_upsertIndexTx(h, key, payload.index.index);
		}
		if (payload.oplog?.present) {
			const op = payload.oplog;
			let ord = 0;
			for (const item of op.records || []) {
				const rec = item.record;
				_insertOplogRow(h, key, rec, {
					ord, seq: Number.isInteger(rec?.seq) ? rec.seq : null,
					lineStart: item.lineStart, lineLen: item.lineLen, payload: item.line,
				});
				ord += 1;
			}
			_setOplogBadLines(h, key, Number(op.badLines) || 0);
			// 文件总字节以真实文件为准（无坏行时等于累计；有坏行时也记录实际 size）
			if (Number.isFinite(op.totalBytes)) hRun(h, "UPDATE session_rollup SET oplog_total_bytes = ? WHERE session_id = ?", [op.totalBytes, key]);
		}
		_refreshRollup(h, key);
		return { ok: true };
	});
}

/* ------------------------------------------------------------------ 读（含 R6 重建） */

/**
 * 读一个分片。**永不 throw**。
 * @returns `{ entries, dropped, rebuilt }` —— 不存在/读失败 ⇒ 空结果；坏文件 ⇒ `.bad-<ts>` 留痕 + 重建。
 */
function readShardLegacy(kit, sessionId, { readOnly = false } = {}) {
	const dropped = emptyDropped();
	const file = shardFile(sessionId);
	let text;
	try {
		text = readFileSync(file, "utf8");
	} catch {
		return { entries: [], dropped, rebuilt: false };
	}
	let parsed;
	try { parsed = JSON.parse(text); } catch { parsed = undefined; }
	const usable = kit.isShardReusable(parsed);
	if (!usable.ok) {
		let renamed = false;
		if (!readOnly) {
			try { renameSync(file, `${file}.bad-${Date.now()}`); renamed = true; } catch { /* ignore */ }
		}
		dropped.badSchema += Array.isArray(parsed) ? Math.max(parsed.length, 1) : 1;
		return { entries: [], dropped, rebuilt: true, reason: usable.reason, renamed };
	}
	return { entries: validateShardEntries(kit, parsed, dropped), dropped, rebuilt: false };
}

function validateShardEntries(kit, rawList, dropped) {
	const entries = [];
	for (const raw of rawList) {
		const r = kit.validateEntry(raw);
		if (r.ok) {
			entries.push(r.entry);
			if (r.truncated) dropped.oversized += 1;
		} else {
			countDrop(dropped, r.reason, r.key);
		}
	}
	return entries;
}

function readShardDb(kit, sessionId) {
	const dropped = emptyDropped();
	const st = ensureStorage();
	const key = safeSessionId(sessionId);
	const r = st.store.all("SELECT entry_json FROM session_entries WHERE session_id = ? ORDER BY ord", [key]);
	if (!r.ok) return { entries: [], dropped, rebuilt: false, error: r.error };
	const raws = [];
	for (const row of r.rows) {
		try { raws.push(JSON.parse(row.entry_json)); }
		catch { countDrop(dropped, "bad-schema", null); }
	}
	return { entries: validateShardEntries(kit, raws, dropped), dropped, rebuilt: false };
}

function readShardCurrent(kit, sessionId) {
	const st = ensureStorage();
	return st.state === "sqlite" ? readShardDb(kit, sessionId) : readShardLegacy(kit, sessionId, { readOnly: true });
}

/* ------------------------------------------------------------------ 写（原子 + 0600） */

/** 原子写分片：tmp → rename；`mode 0o600`；目录**懒创建**（首次真正写才 mkdir）。永不 throw。 */
function writeShardFile(file, entries) {
	try {
		mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
		const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
		writeFileSync(tmp, `${JSON.stringify(entries, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
		try {
			chmodSync(tmp, 0o600);
		} catch {
			/* 某些文件系统不支持 chmod → 忽略（mode 已在 writeFileSync 生效） */
		}
		renameSync(tmp, file);
		try {
			chmodSync(file, 0o600);
		} catch {
			/* 同上 */
		}
		return { ok: true };
	} catch (err) {
		return { ok: false, reason: `io-error:${String(err?.message ?? err)}` };
	}
}

/* ================================================================== ①② 权威流（obs3S7 段W-2a 件B）
 *
 * 依据：计划 v5 §2.1–§2.6 / §3 / §4.1 / §7① / §11 + 仲裁 `#A201` 一（件B）与 `#A199` 一（A1 走 (I)）。
 * 三条纪律（**先①后② · ①只增 · ②可由①重放**）：
 *   ① `oplog/<safeSessionId>.jsonl` = **权威流**（一行一记录，含**完整内容快照**与**结果**）；
 *   ② `index/<safeSessionId>.json`  = **影子索引**（卡片→归属/未定位 + 计数）⇒ 可由 ① 重放得到；
 *   ⇒ 顺序恒为 **写① → 写分片 → 写②**；**① 失败 ⇔ 整体失败且分片不写**；① 的更正一律**追加**（绝不改写旧行）。
 * ⚠️ 2a-1 明确**不做**（`#A201` 一「明确不做」）：端点只增字段 / client 渲染 / replay 与迁移工具 / 版本升级。
 * ================================================================================== */

/** ① 的格式版本（与卡片 `schemaVersion` **分离**：① 的演进不得再逼卡片迁移） */
export const OPLOG_VERSION = 1;
/** ② 的格式版本 */
export const INDEX_VERSION = 2;

function oplogFile(sessionId) {
	return join(storeRoot(), "oplog", `${safeSessionId(sessionId)}.jsonl`);
}
function indexFile(sessionId) {
	return join(storeRoot(), "index", `${safeSessionId(sessionId)}.json`);
}

/** ① 的 `seq` 缓存（模块级可变状态之一；**失效条件 = `size ∨ mtimeMs ∨ 尾部哈希`** —— 设计稿 §12.6） */
const oplogSeqCache = new Map(); // file -> {size, mtimeMs, lastSeq, tailSha}

/** 读文件尾部 `n` 字节（用于取末行 `seq`；**不整份读**） */
function readTail(file, n = 4096) {
	let fd = null;
	try {
		fd = openSync(file, "r");
		const size = statSync(file).size;
		const len = Math.min(n, size);
		if (len <= 0) return { text: "", size };
		const buf = Buffer.allocUnsafe(len);
		readSync(fd, buf, 0, len, size - len);
		return { text: buf.toString("utf8"), size };
	} catch {
		return { text: "", size: -1 };
	} finally {
		if (fd !== null) { try { closeSync(fd); } catch { /* 忽略 */ } }
	}
}

const sha16 = (s) => createHash("sha256").update(String(s), "utf8").digest("hex").slice(0, 16);

/** 从尾部文本里取**最后一条**可解析记录的 `seq`（缺失 ⇒ 0） */
function lastSeqOf(text) {
	const lines = String(text).split("\n").filter((l) => l.trim());
	for (let i = lines.length - 1; i >= 0; i--) {
		try { const o = JSON.parse(lines[i]); if (o && Number.isInteger(o.seq)) return o.seq; } catch { /* 半行/坏行 ⇒ 继续往前找 */ }
	}
	return 0;
}

/**
 * 下一个 `seq`（会话内单调）。**失效条件 = `size ∨ mtimeMs ∨ 尾部哈希` 任一变化**（§12.6）⇒
 * 外部**等长改写**（`--apply`/compact/人工修 `seq`）也会被 mtime/尾部哈希抓住，**不再静默沿用旧 `seq`**。
 * 自身成功 append 后由 `appendOplog` 直接**回填缓存**（不重读）⇒ 稳态 O(1)。
 */
function nextOplogSeq(file) {
	let st = null;
	try { st = statSync(file); } catch { st = null; }
	const tail = st ? readTail(file) : { text: "", size: -1 };
	const sig = st ? { size: st.size, mtimeMs: st.mtimeMs, tailSha: sha16(tail.text) } : { size: -1, mtimeMs: -1, tailSha: "" };
	const c = oplogSeqCache.get(file);
	if (c && c.size === sig.size && c.mtimeMs === sig.mtimeMs && c.tailSha === sig.tailSha) return c.lastSeq + 1;
	const lastSeq = st ? lastSeqOf(tail.text) : 0;
	oplogSeqCache.set(file, { ...sig, lastSeq });
	return lastSeq + 1;
}

/** 显式清 ① 的 `seq` 缓存（**写者工具**：`--apply`/compact/迁移后必须调用；设计稿 §12.6 ②） */
export function resetOplogSeqCache() {
	oplogSeqCache.clear();
}

/* ---------------------------------------------------------------- 数据槽登记（2a-2 T1a-2）
 *
 * 事实来源 = 宿主会话事件（**经中间件转发**：`sink.observeSession(session, event)`，(A) 裁定 ⇒ 增量 O(1)/事件）。
 * **行白名单只在 B 侧**（中间件不认识业务类型，红线 §一.7③）。
 * ⚠️ **只登记"官方行身份已钉死且过真 DOM 对撞"的行**（T3 起 = 计划 v5 §4【裁决 #6】白名单的**可对撞子集**）：
 *   `tool/call` ⇒ `tool-call`（`callId`）｜`turn/start`/`turn/end` ⇒ `turn-process`（`turn`）｜
 *   `user/message`（含注入类上下文块）⇒ `input-message`（`data.id`）｜`assistant/message` ⇒ `assistant-step`（`turn:step`）。
 *   **未登记的**：`command/done`（无 DOM 样本 ⇒ 无对撞物）、`agent/inbox/*`（官方 `publication:"none"` ⇒ 无行节点）、
 *   `tool/result`（与 `tool/call` 同行 ⇒ 不另建槽）⇒ **一律不猜**，仅计入 `unknownRowTypes`（§15 观测 #3）。
 * 存储：`slots/<safeSessionId>.json`（**行事实面**；行不是"写操作" ⇒ **不进 ①**）
 *   ⇒ ② 的权威口径 = **f(①, 行事实面)**（重放判据据此表述；见 §7 纪律 3 的精化）。
 */

/** 已钉死身份的行白名单（`type` → `{defKind, idOf, turnOf?, filter?}`）；**新增一行前必须先钉死其官方 `defKind`/`id`**
 *
 * obs3S7 段W-2a **T3**（仲裁 `#A214` 五，计划 v5 §4【裁决 #6】的 7 类行白名单）：由"只有 `tool/call`"补齐为**逐 kind 钉死**。
 *   ★ **id 来源全部取自官方 Definition 本体**（`@deepseek-ai/dsh-client-ui-chat/lib/client.js`，逐条 file:line 见
 *     `log/obs3-s7/segW2b-verdicts.md` §7）：`conversationContextKey(kind,id)` 的 `(kind,id)` 必须与客户端**同源**。
 *   ★ **每条登记都必须过真 DOM 集合对撞**（`w2a2-t3-verdicts.mjs`；A 缺项 ⇒ 该 kind **不得登记**）。
 *   ★ **未登记**（如实回报，见判据件）：`command/done`（本窗口无 DOM 样本 ⇒ 无对撞物）、
 *     `agent/inbox/*`（官方 Definition `publication:()=>"none"` ⇒ **不产生行节点**，无行身份）、
 *     `tool/result`（**与对应 `tool/call` 同行** ⇒ 不另建槽，§4 原话）。
 */
/**
 * ★ **`#A263` S1（依据 = `#A260` 取证 ＋ `#E15`/`#E16` 两路互证）**：`compaction/start|summary|end` 的**行 id**。
 *   宿主 `dsh-client-ui-chat/lib/client.js:5576-5604` `compactionDefinition`：`kind:"compaction"`（:5577）、`target:"chat"`、
 *   `match`（:5585-5592）命中这三类 ⇒ `id = data.compactionId`（**非空字符串**才返回行；`role` = `start`/`update`）；
 *   ★ **带 `data.sourceCommandId` ⇒ :5586 `return null`** ⇒ 该事件改由 `commandDefinition` 认领（`kind:"command"`、
 *   id = `String(sourceCommandId)`，:5525-5535）⇒ 本规则**同样返回 `null`**（= 不建**第二个** `slotId`，不违反
 *   "同一 `commandId` 只允许一个 `slotId`"；代价 = **命令面触发的压缩不建行**，登记为已知残差）。
 * @param {object} d - 事件 `data`
 * @returns {string|null}
 */
function compactionIdOf(d) {
	if (d && d.sourceCommandId !== undefined) return null;
	return d && typeof d.compactionId === "string" && d.compactionId ? d.compactionId : null;
}

const ROW_RULES = new Map([
	["tool/call", { defKind: "tool-call", idOf: (d) => (d && d.callId !== undefined && d.callId !== null ? String(d.callId) : null) }],
	// ★ `#A279` ②（依据 `#E3` ① 取证）：`llm/retry` / `llm/retry-started` —— 宿主**有行身份**：
	//   `@deepseek-ai/dsh-client-ui-chat/lib/client.js:5858-5930` `retryDefinition`（`kind:"model-retry"`、`target:"chat"`、
	//   `match()` ⇒ `{id: data.retryId, role: retry===1?"start":"update"}`；`llm/retry-started` ⇒ `{id: retryId, role:"update"}`；
	//   `buildViewNode` ⇒ `chatNode(context,"model-retry",…)`（**默认 visible**）。
	//   ⚠️ `idOf` **非空才建行**（与官方 `match()` 的非空约束同义；返回 `null` ⇒ `observeRow` 不建行）。
	//   ⚠️ 真 DOM 键对撞**本批未取到**（两会话 retry 事件在已挂载窗口外）⇒ 留 VM/生产臂（第 27 次卡 §4 ③）。
	["llm/retry", { defKind: "model-retry", idOf: (d) => (d && typeof d.retryId === "string" && d.retryId ? d.retryId : null) }],
	["llm/retry-started", { defKind: "model-retry", idOf: (d) => (d && typeof d.retryId === "string" && d.retryId ? d.retryId : null) }],
	// `turn-process`（id = 回合号）＝**回合容器行**：`turn/start` 建行，`turn/end` 只更新（`turnTailDefinition` 之外的那条）
	["turn/start", { defKind: "turn-process", turnOf: (d) => (Number.isInteger(d?.turn) ? d.turn : null), idOf: (d) => (Number.isInteger(d?.turn) ? String(d.turn) : null) }],
	// ★ **T4 修正（仲裁 `#A215` 四；台账 `#41` 三源合判 + 用户实测）**：`turn/end` 的**承载行 = `turn-tail`**（不是 `turn-process`）——
	//   `turnTailDefinition`（官方 chat `:6858`）对 `turn/end` 返回 `role:"update"`，位置取 `closingAnchor()` ⇒
	//   账本/费用/状态卡族落**该回合全部工具/命令行之下**。⇒ 若错映射成 `turn-process`，该族卡会被注入**回合容器行** = 可见位置回归。
	//   三源实测（`log/obs3-s7/segment-W2b` T4 段）：DOM `turn-tail` 回合集 {6,7} **恰等于**窗口内 `turn/end` 回合集（差集空）；
	//   `turn-process` {6,7,8} = `turn/start`{7,8} ∪ `turn/end`{6,7}（回合 8 未结束 ⇒ 无 `turn-tail`）⇒ 两 kind 由**事件**区分。
	["turn/end", { defKind: "turn-tail", turnOf: (d) => (Number.isInteger(d?.turn) ? d.turn : null), idOf: (d) => (Number.isInteger(d?.turn) ? String(d.turn) : null) }],
	// `command`（id = `String(data.commandId)`）：**(f) 段登记（仲裁 `#A234` 三 批准 = 取到样本才登记）**
	//   ★ 样本（**生产只读**两路互证，非推断）：① DOM 键字面量 = `7:commandcmd-<uuid>-<n>`（会话 `517b7894`
	//     19 行，`log/obs3-s7/w2b-t9-dom-517b.out`）② 真事件流 `command/done` 的 `data.commandId = "cmd-<uuid>-<n>"`
	//     （32 条，`log/obs3-s7/w2b-f-command-ids.json`）⇒ `rowSlotId("command", commandId)` **逐字等于** DOM 键。
	["command/done", { defKind: "command", idOf: (d) => (d && d.commandId !== undefined && d.commandId !== null ? String(d.commandId) : null) }],
	// ★ **`#A250` 二 口径收全（子线 C 宿主源码依据，2026-09-20）**：`command/run` **是行类型**（`role:"start"`）——
	//   `dsh-client-ui-chat/lib/client.js:5513-5519` 的 `commandDefinition` match **命中 `command/run`**，id = `String(data.commandId)`，
	//   与上面的 `command/done`（`role:"update"`）**同一 `command` 行**（`dsh-client-ui-goal/lib/client.js:296` 注释亦印证）
	//   ⇒ 原先**漏登记** ⇒ 健康会话把它当"未知行"计数（生产实测 **33 次 / 2 会话**，`log/obs3-s7/segU23-unknown-types-report.md`）
	//   ⇒ 本批**补登记**（**slotId 与 `command/done` 逐字相同 ⇒ 不新增槽、位置轴零变化**；命令面传参**不动**）。
	["command/run", { defKind: "command", idOf: (d) => (d && d.commandId !== undefined && d.commandId !== null ? String(d.commandId) : null) }],
	// ★ **`#A252` 三 判据落地（子线 E 三路互证，2026-09-20）**：`request/header` **官方有行身份** ⇒ 补登记：
	//   宿主源码 `dsh-client-ui-chat/lib/client.js:5802-5809` `requestPromptDefinition`：kind `"request-prompt"`、`match` 命中
	//   `request/header`、`role:"start"`、**id = `String(event.seq)`**（**取自事件本体 ⇒ 需 `idOf(data, event)` 第二参**）、
	//   **无 `publication` ⇒ 默认 `immediate`**（`ui-conversation:844/910`；`:897-905` 每次 match 建行槽）；
	//   生产 DOM 实证：`14:request-prompt<seq>`（两个新近会话分别形如 `14:request-prompt73148`、`14:request-prompt355884`）。
	//   ⚠️ `buildViewNode` **有条件**（`showsPrompt && prompt.system !== ""`；生产 **29/29** 满足）⇒ **行槽恒建、可见行可能少**（虚拟化）；
	//   `kind` 与既有 7 条**无一同 slotId** ⇒ 不并槽、不动既有位置轴。
	["request/header", { defKind: "request-prompt", idOf: (d, ev) => (ev && ev.seq !== undefined && ev.seq !== null ? String(ev.seq) : null) }],
	// ★ **`#A263` S1 补登记（三路互证，2026-09-20）**：`compaction/start|summary|end` = **官方有行身份**
	//   ⇒ `defKind:"compaction"`、`id = data.compactionId`（分支口径见 `compactionIdOf` 上注）。
	//   ① 宿主源码：`dsh-client-ui-chat/lib/client.js:5576-5604`（`kind:"compaction"`、`:5585-5592` 命中三类）；
	//   ② 真事件（生产只读，会话 `810db2a5`）：`seq 543624/543625/543627` 三条**同一** `data.compactionId =
	//      "a7bfc43d-8970-4f6d-b871-0fa228db7080"`（非空、**均无 `sourceCommandId`**）；
	//   ③ **真 DOM 键对撞**（生产只读真浏览器，`#E16`）：键 `10:compactiona7bfc43d-8970-4f6d-b871-0fa228db7080`
	//      **found=true**（该节点 `kind="compaction"`、可见、`hidden=null`）＋ 负控（改错 id ⇒ found=false）
	//      ⇒ `store.js` 的"**每条登记都必须过真 DOM 集合对撞**"前置条件**已满足**（本文件 :270-276 所在纪律段）。
	//   ⚠️ **可见行由 checkpoint 承载**：`buildViewNode` 需 `state.checkpoint`（`:5600` 否则 `return null`），而 checkpoint =
	//      `surfaceOp` 为 replacement 的 `user/message`（`compactSource`，`:5433-5441`；真事件 `seq=543626` 存在 ✓）
	//      ⇒ **行槽恒建、可见行可能少**（与 `request/header` 同族口径，不改变既有位置轴）。
	["compaction/start", { defKind: "compaction", idOf: compactionIdOf }],
	["compaction/summary", { defKind: "compaction", idOf: compactionIdOf }],
	["compaction/end", { defKind: "compaction", idOf: compactionIdOf }],
	// `input-message`（id = `String(data.id)`）：**注入类（系统提示/上下文块）走同一行**；官方只排除 compaction 检查点
	["user/message", { defKind: "input-message", filter: (ev) => (ev?.surfaceOp === "append") && !isCompactionCheckpointEvent(ev), idOf: (d) => (d && d.id !== undefined && d.id !== null ? String(d.id) : null) }],
	// `assistant-step`（id = `${turn}:${step}`）：官方 `assistant/message` 仅在 `surfaceOp === "append"` 时更新该行
	["assistant/message", { defKind: "assistant-step", filter: (ev) => ev?.surfaceOp === "append", turnOf: (d) => (Number.isInteger(d?.turn) ? d.turn : null), idOf: (d) => (Number.isInteger(d?.turn) && Number.isInteger(d?.step) ? `${d.turn}:${d.step}` : null) }]
]);

/** 官方 `isCompactionCheckpoint`：0.4/0.3 实际为 `source.kind === "compact-checkpoint"`（`compaction/src/types.ts:19`，
 *  ui-chat `conversation-nodes/message.ts` 同判据）；保留旧 `{kind:"plugin",plugin:"compact"}` 兼容。 */
function isCompactionCheckpointEvent(ev) {
	const s = ev?.data?.source;
	return !!(s && typeof s === "object" && (s.kind === "compact-checkpoint" || (s.kind === "plugin" && s.plugin === "compact")));
}

/** `slotId = conversationContextKey(defKind, id)` —— **逐字**照官方 `${kind.length}:${kind}${id}`（设计稿 §10.2 钉死） */
export function rowSlotId(defKind, id) {
	return `${defKind.length}:${defKind}${id}`;
}

/**
 * **反解 `slotId` 的契约形态** ⇒ 返回 `kind`；**形态非法 ⇒ `null`（不猜）**。
 * `#A234` 零 唯一要求：族判定**必须**走严格形态（长度前缀 = kind 字符数），
 * 禁止用子串匹配（`includes(":turn-tail")` 会把 kind 里恰含该子串的非 tail 族**误判**为 tail）。
 * @returns `string | null`
 */
function slotKindOf(slotId) {
	if (typeof slotId !== "string") return null;
	const m = /^(\d+):/.exec(slotId);
	if (!m) return null;
	const n = Number(m[1]);
	const rest = slotId.slice(m[0].length);
	if (!Number.isInteger(n) || n <= 0 || rest.length < n) return null;
	return rest.slice(0, n);
}

function slotsFile(sessionId) {
	return join(storeRoot(), "slots", `${safeSessionId(sessionId)}.json`);
}

/** 内存 pending（模块级可变状态之二）：`sessionId → Map<slotId, row>`；**flush 才落盘**（每回合 ≤2–3 次）*/
const pendingSlots = new Map();

/**
 * ★ A84（`#A84` 冷启动回填）：**回填断点**（`sessionId → 本进程已喂入的最大事件 seq`）。
 *   · 写入面 = `slots/<sid>.json` 的顶层 `observedSeq`（**只增键**，旧文件不会被改写形态以外的字节）；
 *   · 语义 = "该 `seq` 及之前的事件都已过 `observeRow`，其行事实已随最近一次 flush 落盘" ⇒ 重启后只喂
 *     `seq > observedSeq` 的尾部事件（**行事实等价性**见 `log/0.2.2升级/证据-A84-冷启动回填.md`）；
 *   · 断点缺失（旧文件/被清）⇒ 调用方退回**全量回填**（负控口径）；**不得**用 `observedSeq=0` 冒充已回填。
 *   ⚠️ 只做存储与查询，**不改变行事实判定**（`observeRow` 的 `ROW_RULES`/位置臂一字未动）。
 */
const observedSeqMax = new Map();
function bumpObservedSeq(sessionId, event) {
	const seq = event?.seq;
	if (!Number.isInteger(seq)) return;
	const cur = observedSeqMax.get(sessionId);
	if (cur === undefined || seq > cur) observedSeqMax.set(sessionId, seq);
}
function observedSeqOf(sessionId) {
	return observedSeqMax.get(sessionId) || 0;
}

/**
 * 观测 #3（obs3S7 段W-2b `(b)`；设计稿 §3.2 行 3）：**白名单外事件类型**的增量计数
 *   （`sessionId → Map<eventType, count>`）。**只增不猜、不建行**（`#A229` 五 F3 的"不猜"口径）。
 *   ⇒ 随**行事实面**一同落盘（`slots/<sid>.json` 的 `stats`）⇒ ② 的 `counters.unknownRowTypes`
 *   仍是 **(①, 行事实面) 的纯函数**（判据 3"清空 ② 用 ① 重放 ⇒ 逐字相同"不破）。
 */
const unknownRowTypeDelta = new Map();

/**
 * ★ **计划 v5 §4「不计入」清单**（仲裁 `#A247` 一 修入；口径 = 这些类型**不是"未知行"**，只是"**不建槽**"）：
 *   流式分片四类（`text-chunks`/`assistant/chunk`/`reasoning-chunks`/`tool-call-chunks`）＋ `tool/result`（与对应 `tool/call` 同行）。
 *   ⚠️ 把它们算进 `unknownRowTypes` ⇒ **健康会话恒亮 `E-ROW` 告警**（"狼来了"，`#A214` 四(i) 同族；`#A247` 零 用户实测 `×251479`/全局 `×1152400`）。
 */
/* ★`#A71`（2026-11-18）：补 **官方作业事件** `job/registered`／`job/settled` —— 依据（现读、非推断）：
 *   · 生产者 `@deepseek-ai/dsh-jobs-local/lib/index.js:617-618` 只 `session.append("job/registered"|"job/settled", …)`；
 *   · 消费者侧 `@deepseek-ai/dsh-client-ui-chat`／`dsh-client-ui-jobs` **grep 0 命中** ⇒ chat 面**不渲染**该事件
 *     ⇒ 与既有项同型（有状态、**无行身份**）。
 *   · 生产量级（现读解码 3 个会话日志）：`kind` 100% = `bash`、`distinctJobIds == registered 数`（无重复/无循环），
 *     即「每次 bash 工具调用注册一个作业、结束结算」⇒ **正常活动量**，不是异常源。
 *   ⚠️ 本项只清"误报的狼来了"；**不等于**把未知类型整类静默 —— 白名单外的其它类型仍照计入（见下方 `isCountedUnknownType`）。 */
const ROW_NOT_COUNTED = new Set(["text-chunks", "assistant/chunk", "reasoning-chunks", "tool-call-chunks", "tool/result", "job/registered", "job/settled"]);

/**
 * ★ **`#A250` 二 口径收全（2026-09-20）：「已知非行清单」** —— 官方**结构上无行身份**的宿主事件类型。
 *   口径：**"真未知行类型" = `ROW_RULES` 白名单外 ∧ 不在 `ROW_NOT_COUNTED` ∧ 不在本清单内**；
 *   本清单内的一律**不计入** `unknownRowTypes`（否则**任何有正常活动的会话恒亮 `E-ROW`** ⇒ 狼来了 ⇒ 真信号被淹）。
 *   **准入纪律**：新增项**必须附"该类型官方无行身份"的依据**（防清单变垃圾桶），逐项依据须同步写进
 *   `docs/plugins/dsh-notice-banner.md` 同名节；**依据不足者不得入清单**（例：`request/header` = **有条件行身份**
 *   ⇒ 待裁，见 `log/obs3-s7/segU23-unknown-types-report.md`「依据不足」子表）。
 *   本批依据链（子线 C 穷举、非推断）：`dsh-session/lib/types/surface.js:11-15`（surface 事件仅
 *   `user/message`/`assistant/message`/`tool/result`）＋ `dsh-client-ui-chat/lib/client.js:5615-5624`
 *   （兜底 Definition 仅 `isAppendSurfaceEvent` 才建节点 ⇒ 非这 3 类**结构上不可能经兜底建行**）
 *   ＋ chat 面 Definition 注册点全库穷举（chat 13 处 ＋ `goal:296` ＋ `workflow-run:573`）
 *   ＋ `publication` 默认 `immediate`、显式 `"none"` 全库仅 4 处。生产读数（26/26 会话）见上述报告。
 */
export const KNOWN_NON_ROW_EVENT_TYPES = [
	"step/start",                // chat:4468 命中，但 :4507-4508 publication → "none"（有状态、无行）
	"step/end",                  // chat 仅 :6489/:6747/:6775（update/谓词），无 match 返回它；生产不带 surfaceOp
	"agent/inbox/spliced",       // chat:5718 publication "none"
	"session/title",             // chat 面 0 引用；会话标题元数据（client-connection）
	"permission/preset",         // chat 面 0 引用；设置帧
	"approval/policy",           // 同上
	"sandbox/mode",              // 同上
	"request/context",           // chat 面 0 引用；元数据帧
	"session/title-llm-request", // chat 面 0 引用；session-title-llm 内部台账
	"subagent/descriptor",       // chat 面 0 引用；subagent 元数据
	"todo/write",                // chat 面 0 引用；会话级 todo 状态
	"session/end-seed"           // chat 面 0 引用（无 **chat 面**行身份）；⚠️ trajectory 面另有 Definition（`dsh-client-ui-trajectory:1106-1111` `target:"trajectory"`）⇒ **若"行"口径扩到 trajectory 面须重判**（依据：`log/obs3-s7/segU23-unknown-types-report.md`）
	, "compaction/prune"          // ★ `#A263` S1（依据 `#E15` §1 三路取证）：**官方无行身份** —— ① chat 面 Definition 全库穷举 **0 引用**；② **非 surface 事件**（唯一写入点 `dsh-compaction-tool-result-pruner/lib/index.js:162` 的 `append` 调用〔写入本次类型〕**未传 `surfaceOp`**，而 `surfaceOp` 仅显式传入时写入（`dsh-session/lib/index.js:1403-1410`），surface 事件仅 3 类（`dsh-session/lib/types/surface.js:13-15`）⇒ chat 兜底 Definition（`client.js:5615-5624` 要求 `isAppendSurfaceEvent`）**结构上不可能建行**）；③ 真事件 `data` 仅 `{shadowedRange, shadowedSeqs, shadowedTokenCount}`（5 条，**无 `compactionId`**）；④ 真 DOM 旁证（缺席证据）：143 流节点 kind 分布**无 `prune` 族**
	// ★ `#A279` ①（依据 `#E3` ① 只读取证）：**官方无行身份** ⇒ 入「已知非行清单」
	, "notice/banner"             // 本插件注入的**合成事件**：宿主全库 **0 引用**（`dsh-session/lib/types/known-event-types.js` 头注：out-of-repo plugin events are outside this list by construction）；DOM 里 `21:notice-banner-context<store-anchor-…>` = **插件 match() 注入的载体节点**、**非宿主行**
	, "notice/banner-replace"     // 同上（同类合成事件）
	, "web/deepseek-search-llm-request" // 40 个 `dsh-client-ui-*` 包**递归 0 引用**；生产者 `dsh-web-search-deepseek/lib/index.js:288` 仅 `session.append`（在 `known-event-types.js` 词汇表内 **≠ 有行身份**）
	, "model/selection"           // UI 包 **0 引用**；宿主引用 = `dsh-api-session-controller/lib/index.js:312`（append）＋`:2004`（重试状态机）＋ `dsh-agent-presets`（类型声明）⇒ **会话状态/投影面**
	// ★`#A76`（依据 `#A75` 逐类取证）：**会话头记录** `{"type":"session",version,id,cwd,…}` ——
	//   **不在**官方事件词汇表（`dsh-session/lib/types/known-event-types.js`，62 类）内（它是日志 header，不是事件），
	//   且**无 `seq`**、chat 面无 definition（`ui-chat` 命中全是 `kind/scope:"session"` 字符串）⇒ **非行**。
	//   ⇒ 入「已知非行清单」（`#A71` 的"无 seq 事件按类型每会话一次"仍生效；本项使其不再计入未知）。
	, "session"
	// ★ 0.4 新事件（2026-12-28，dsh 0.4.0-rc.1 源码核对）：以下 4 类在 0.4 为 `KNOWN_SESSION_EVENT_TYPES` 成员，
	//   但 chat 面定义（`packages/client/ui-chat` conversation-nodes 及全包 grep）**0 引用** ⇒ 无行身份：
	//   · `environment/change`：`packages/session/session-environment/src/index.ts:33,174`（`{id}`，会话环境投影；仅 ui-session-panel 环境行）
	//   · `workspace-root/change`：`packages/session/working-directory/src/index.ts:84,213`（`{cwd,host?}`，工作目录投影）
	//   · `team/mode`：`packages/team/agent-team/src/index.ts:118`（`{enabled}`，团队模式投影）
	//   · `action-cards/decision`：`packages/interaction/action-cards/src/index.ts:354`（卡片决策状态；卡片由 ui-action-cards 的 turnTail/fence 渲染，非行）
	//   ⇒ 入「已知非行清单」：不建行、不计 `unknownRowTypes`；依据同步见 docs/plugins/dsh-notice-banner.md。
	, "environment/change"
	, "workspace-root/change"
	, "team/mode"
	, "action-cards/decision"
];
const KNOWN_NON_ROW = new Set(KNOWN_NON_ROW_EVENT_TYPES);

/* ★`#A71`：**未知类型计数去重水位** —— 现读实测：同一批事件在盘上被重复累加 ≈7–8 倍
 *  （`b005b8fd` 日志里 `job/registered` **419** 条，`slots.stats` 却记 **3,386**；`23045b6d` 406 → 2,924）。
 *  成因：`host-compat` 首次喂入会**回填该会话全部历史事件**（`lib/index.js:846-856`），而本进程重启后
 *  `observeBackfilled` 复位 ⇒ **每次重启都把整段历史再计一遍**，计数只增不减 ⇒ `E-ROW` 变成"重启次数计量器"。
 *  修：按会话记 **已计最大 `seq` 水位**（落 `slots.stats.unknownSeqMax`，重启后从盘上恢复）⇒ `seq ≤ 水位` 的不再计。
 *  只作用于**未知类型计数**这一路，**不影响行事实面/落位**（红线：禁把诊断数字当成落位修复）。 */
const unknownSeqMax = new Map();
function unknownWatermark(sessionId) {
	if (unknownSeqMax.has(sessionId)) return unknownSeqMax.get(sessionId);
	let v = 0;
	try { v = Number(readSlots(sessionId)?.stats?.unknownSeqMax) || 0; } catch { v = 0; }
	unknownSeqMax.set(sessionId, v);
	return v;
}

/** ★`#A71` 二：**无 `seq` 事件**（如会话头 `session` 事件）的「每会话 × 每类型只计一次」去重集 ——
 *  懒加载 `slots.stats.unknownRowTypes` 的键集（DB 或降级旧 JSON）⇒ 跨进程幂等。 */
const noSeqCounted = new Map();
function noSeqCountedTypes(sessionId) {
	if (noSeqCounted.has(sessionId)) return noSeqCounted.get(sessionId);
	const set = new Set();
	try {
		const m = readSlots(sessionId)?.stats?.unknownRowTypes;
		if (m && typeof m === "object" && !Array.isArray(m)) for (const k of Object.keys(m)) if (isCountedUnknownType(k)) set.add(k);
	} catch { /* 读不到 ⇒ 从空集起（如实降级） */ }
	noSeqCounted.set(sessionId, set);
	return set;
}

/* ★`#A76`：**官方事件全集**（`unknownRowTypes` 判据的来源）—— 见 `tools/extract-official-event-types.mjs`。
 *   口径（用户 `#A76` 逐字「应该根据我们自己自定义的 type 做检测 没定义就不应该检测」）：
 *   **只有"不在官方全集内"的类型才算未知** ⇒ 官方新增类型**自动不算未知**，不再靠逐类白名单追。
 *   来源优先级（读到哪个用哪个，**都在 counters 如实标**）：
 *     ① `DSH_OFFICIAL_TYPES_SRC`（显式，测试/紧急用）
 *     ② 宿主安装内 `dsh-session/lib/types/known-event-types.js`（可读 ⇒ **随宿主升级自动跟随**）
 *     ③ 随插件发布的静态快照 `data/official-event-types.json`（构建期由脚本生成）
 *     ④ 都读不到 ⇒ `degraded: true` ＋ **回落到原白名单判据**（会多计数，但**绝不静默**）
 *   ⚠️ 为什么不用官方 `KNOWN_SESSION_EVENT_TYPES` 的 import：该包**不在插件 profile 依赖树**内
 *      （`$DSH_HOME/profiles/web/node_modules/@deepseek-ai/` 无 `dsh-session`）⇒ 运行时无法按依赖解析，
 *      硬编码安装路径属未公开耦合 ⇒ 三档结论＝**丙（未提及/不可依赖）**，故走静态抽取＋可选宿主文件读。
 */
let officialTypesCache = null;
const officialTypesState = { n: 0, source: "none", degraded: true, version: null, at: null };
function parseOfficialTypes(text) {
	const m = /KNOWN_SESSION_EVENT_TYPES\s*=\s*new Set\(\[([\s\S]*?)\]\)/.exec(String(text || ""));
	if (!m) return null;
	const out = new Set();
	for (const mm of m[1].matchAll(/'([^']+)'|"([^"]+)"/g)) out.add(mm[1] || mm[2]);
	return out.size ? out : null;
}
function officialEventTypes() {
	if (officialTypesCache) return officialTypesCache;
	officialTypesCache = new Set();
	let source = "none";
	let version = null;
	const set = (s, src) => { if (!s) return false; officialTypesCache = s; source = src; officialTypesState.n = s.size; return true; };
	try {
		const explicit = process.env.DSH_OFFICIAL_TYPES_SRC;
		if (explicit) { try { set(parseOfficialTypes(readFileSync(explicit, "utf8")), "host"); } catch { /* 落到下一档 */ } }
		if (!officialTypesState.n) {
			const host = "/usr/local/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-session/lib/types/known-event-types.js";
			try { set(parseOfficialTypes(readFileSync(host, "utf8")), "host"); } catch { /* 落到快照 */ }
		}
		if (!officialTypesState.n) {
			try {
				const p = new URL("../data/official-event-types.json", import.meta.url).pathname;
				const j = JSON.parse(readFileSync(p, "utf8"));
				version = j && typeof j.version === "string" ? j.version : null;
				const arr = Array.isArray(j && j.types) ? j.types : [];
				set(new Set(arr), "snapshot");
			} catch { /* 落到 degraded */ }
		}
	} catch { /* 忽略：统一走下面的状态结算 */ }
	officialTypesState.source = source;
	officialTypesState.version = version;
	officialTypesState.degraded = officialTypesState.n === 0;
	officialTypesState.at = new Date().toISOString();
	return officialTypesCache;
}

/** 是否应计入 `unknownRowTypes`：**不在官方全集 ∧ 白名单外 ∧ 非「不计入」∧ 非「已知非行」**；
 *  ★`#A71` 三：另**对外导出**给数据修复工具 `tools/recount-unknown.mjs` ⇒ **重算口径与写入路径逐字同源**） */
export function isCountedUnknownType(t) {
	return typeof t === "string" && t.length > 0 && !officialEventTypes().has(t) && !ROW_RULES.has(t) && !ROW_NOT_COUNTED.has(t) && !KNOWN_NON_ROW.has(t);
}

/** 合并"盘上 stats" + "内存增量" ⇒ 新的 stats（**空增量 ⇒ 原样返回**，保证旧文件字节不变） */
function mergeRowStats(base, delta) {
	if (!delta || !delta.size) return base && typeof base === "object" ? base : {};
	const out = { ...(base && typeof base === "object" ? base : {}) };
	const prev = out.unknownRowTypes && typeof out.unknownRowTypes === "object" && !Array.isArray(out.unknownRowTypes) ? out.unknownRowTypes : {};
	const u = {};
	// ★ `#A247` 一：盘上历史若已混入「不计入」类型（= 健康会话被恒亮告警的根因）⇒ **就地剔除**（懒迁移，不写迁移脚本）
	// ★ `#A250` 二：懒迁移 + 读数兜底统一走 `isCountedUnknownType`（白名单外 ∧ 非「不计入」∧ 非「已知非行清单」）
	for (const [k, v] of Object.entries(prev)) if (isCountedUnknownType(k)) u[k] = v;
	for (const [k, v] of delta) if (isCountedUnknownType(k)) u[k] = (u[k] || 0) + v;
	out.unknownRowTypes = u;
	let total = 0;
	for (const k of Object.keys(u)) total += Number(u[k]) || 0;
	out.unknownRowTypesTotal = total;
	return out;
}

/** ★ `#A247` 一：`counters.unknownRowTypes` = **真未知类型**之和（盘上历史混入「不计入」类型时**读数处再兜一层** ⇒ 健康会话基线 = 0） */
function rowUnknownTotal(rowStats) {
	const map = rowStats && typeof rowStats.unknownRowTypes === "object" && !Array.isArray(rowStats.unknownRowTypes) ? rowStats.unknownRowTypes : null;
	if (!map) return Number.isFinite(rowStats?.unknownRowTypesTotal) ? rowStats.unknownRowTypesTotal : 0;
	let n = 0;
	for (const [k, v] of Object.entries(map)) if (isCountedUnknownType(k)) n += Number(v) || 0;
	return n;
}

/**
 * ★ **`#A263` S2（依据 `#A254` 六 机械确认）**：**会话级**告警的 `unknownRowTypes` 改与**全局聚合同源** ——
 *   从**行事实面** `slots/<sid>.json` 的 `stats` 现算（同一 `rowUnknownTotal`）。
 *   理由：盘上 `index/<sid>.json` 的 `counters.unknownRowTypes` 对**自 `#A247`/`#A252` 后从未重写**的会话是
 *   **陈旧未过滤值**（第 23/24 次部署实测：11 会话之和 215376、单会话最大 371）；`#A253` 一(c) 的
 *   "读时过滤"此前**只落到全局聚合** ⇒ **会话级 `E-ROW` 卡仍上屏陈旧数**。
 *   **slots 不可读 ⇒ 如实回退**盘上值（**不静默归零**，`#A247` 同族纪律）。
 *   ⚠️ 只改**告警卡条目**；`counts.unknownRowTypes`（写盘面 == 上屏面的对撞口径）**保持盘上原值只观测**（沿 `#A253` 一(b) 先例）。
 * @param {string} sessionId
 * @param {number} fallback - 盘上 `counters.unknownRowTypes`
 * @returns {number}
 */
function sessionRowUnknownTotal(sessionId, fallback) {
	const fb = Number.isFinite(fallback) ? fallback : 0;
	const st = ensureStorage();
	if (st.state === "sqlite") {
		const key = safeSessionId(sessionId);
		const r = st.store.get("SELECT stats_json FROM session_slots WHERE session_id = ?", [key]);
		if (!r.ok || !r.row) return fb;
		let stats = {};
		try { if (r.row.stats_json) { const v = JSON.parse(r.row.stats_json); if (v && typeof v === "object" && !Array.isArray(v)) stats = v; } } catch { stats = {}; }
		const v = rowUnknownTotal(stats);
		return Number.isFinite(v) ? v : fb;
	}
	try {
		const j = JSON.parse(readFileSync(slotsFile(sessionId), "utf8"));
		const v = rowUnknownTotal(j && typeof j.stats === "object" && j.stats && !Array.isArray(j.stats) ? j.stats : {});
		return Number.isFinite(v) ? v : fb;
	} catch { return fb; }
}

/**
 * 读行事实面（只读、永不 throw）；`stats` = 行事实面的**观测统计**（旧文件无该键 ⇒ `{}`，向后兼容）。
 * `observedSeq` = **回填断点**（A84）：本行事实面**已处理到的最大事件 `seq`**；旧文件无该键 ⇒ 0（=
 * 未知断点，调用方按"全量回填"如实降级，**不得**把 0 当成"已回填"）。
 */
export function readSlots(sessionId) {
	const st = ensureStorage();
	if (st.state === "sqlite") {
		const key = safeSessionId(sessionId);
		const r = st.store.get("SELECT rows_json, stats_json, observed_seq FROM session_slots WHERE session_id = ?", [key]);
		if (!r.ok || !r.row) return { ok: true, rows: [], stats: {}, observedSeq: 0 };
		let rows = [];
		let stats = {};
		try { rows = JSON.parse(r.row.rows_json); } catch { rows = []; }
		try {
			if (r.row.stats_json) { const v = JSON.parse(r.row.stats_json); if (v && typeof v === "object" && !Array.isArray(v)) stats = v; }
		} catch { stats = {}; }
		const obs = Number.isInteger(r.row.observed_seq) && r.row.observed_seq > 0 ? r.row.observed_seq : 0;
		return { ok: true, rows: Array.isArray(rows) ? rows : [], stats, observedSeq: obs };
	}
	return readSlotsLegacy(sessionId);
}

function readSlotsLegacy(sessionId) {
	try {
		const j = JSON.parse(readFileSync(slotsFile(sessionId), "utf8"));
		return { ok: true, rows: Array.isArray(j?.rows) ? j.rows : [], stats: j?.stats && typeof j.stats === "object" && !Array.isArray(j.stats) ? j.stats : {}, observedSeq: Number.isInteger(j?.observedSeq) && j.observedSeq > 0 ? j.observedSeq : 0 };
	} catch {
		return { ok: true, rows: [], stats: {}, observedSeq: 0 };
	}
}

function writeSlots(sessionId, rows, stats = {}, observedSeq = 0) {
	const file = slotsFile(sessionId);
	try {
		mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
		const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
		// ⚠️ 局部变量名刻意**不叫** `payload`（K-c2 键集对撞把 entry 类变量名的属性读取一律当"消费 entry 键"）
		const face = { v: 1, sessionId: sessionId === undefined ? null : sessionId, rows };
		// **形状只增**：无观测统计（= 常态）⇒ **不写 `stats` 键** ⇒ 现存文件字节逐字不变（inert）
		if (stats && typeof stats === "object" && Object.keys(stats).length) face.stats = stats;
		// ★ A84：**回填断点**（只增键；无值 ⇒ 不写 ⇒ 旧文件字节不变）。断点语义见 `readSlots` 注释。
		if (Number.isInteger(observedSeq) && observedSeq > 0) face.observedSeq = observedSeq;
		writeFileSync(tmp, `${JSON.stringify(face, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
		renameSync(tmp, file);
		return { ok: true };
	} catch (err) {
		return { ok: false, reason: `slots-io:${String(err?.message ?? err)}` };
	}
}

/**
 * ★ A84：**回填断点查询**（`host-compat` 通过可选服务方法 `backfillState` 调用；只读、永不 throw）。
 *   - `observedSeq` = 盘上断点（0 = 无断点 ⇒ 中间件按"全量回填"如实降级）；
 *   - `cards` = 该会话**自有分片**里的卡片条数（0 且无断点 ⇒ 中间件可**如实跳过**回填：没有卡就没有
 *     需要落位的对象；行事实只在"给卡定位"时被消费）；
 *   - `rows` = 盘上行数（读数用途）。
 * @returns {{ok:true, observedSeq:number, rows:number, cards:number}}
 */
export function backfillState(sessionId) {
	const st = ensureStorage();
	if (st.state === "sqlite") {
		const key = safeSessionId(sessionId);
		const slots = readSlots(sessionId);
		const r = st.store.get("SELECT COUNT(*) AS c FROM session_entries WHERE session_id = ?", [key]);
		const cards = r.ok && r.row ? Number(r.row.c) || 0 : 0;
		return { ok: true, observedSeq: slots.observedSeq, rows: slots.rows.length, cards };
	}
	const slots = readSlotsLegacy(sessionId);
	let cards = 0;
	try {
		const f = JSON.parse(readFileSync(shardFile(sessionId), "utf8"));
		cards = Array.isArray(f?.entries) ? f.entries.length : (Array.isArray(f) ? f.length : 0);
	} catch { cards = 0; }
	return { ok: true, observedSeq: slots.observedSeq, rows: slots.rows.length, cards };
}

/**
 * ★ A84 一次性**断点播种**（装件时跑；`--apply` 才写）。
 *   口径：`observedSeq = max(disk rows.seq)` —— 行事实是**只有 flush 才写**的，而 flush 只在该批事件
 *   都过完 `observeRow` 之后发生 ⇒ 盘上最大行 seq **之前的事件必然已被处理**（保守下界，绝不跳未处理事件）。
 *   已存在断点 ⇒ 不动（幂等）；空行事实 ⇒ 不种（无断点，下次按全量/跳过策略如实处理）。
 * @param {{apply?: boolean}} [opts]
 * @returns {{ok:boolean, applied:boolean, dir:string, total:number, seeded:number, already:number, empty:number, failed:number, reason?:string}}
 */
export function seedBackfillCheckpoints({ apply = false, minAgeMs = 0 } = {}) {
	const out = { ok: true, applied: apply === true, dir: join(storeRoot(), "slots"), total: 0, seeded: 0, already: 0, empty: 0, recent: 0, failed: 0, minAgeMs };
	if (!sqliteMode()) return { ...out, ok: false, reason: storageDegradedReason() };
	const st = ensureStorage();
	const rows = st.store.all("SELECT session_id, face_json, rows_json, stats_json, observed_seq FROM session_slots ORDER BY session_id");
	if (!rows.ok) return { ...out, ok: false, reason: `slots-read:${rows.error}` };
	const tasks = [];
	for (const row of rows.rows) {
		out.total += 1;
		const cur = Number(row.observed_seq) || 0;
		if (cur > 0) { out.already += 1; continue; }
		let rws = [];
		try { rws = JSON.parse(row.rows_json); } catch { rws = []; }
		let maxSeq = 0;
		for (const r of Array.isArray(rws) ? rws : []) if (Number.isInteger(r?.seq) && r.seq > maxSeq) maxSeq = r.seq;
		if (maxSeq <= 0) { out.empty += 1; continue; }
		if (apply !== true) { out.seeded += 1; continue; }
		tasks.push({ key: String(row.session_id), maxSeq, face: row.face_json, rows: rws });
	}
	if (apply !== true || !tasks.length) return out;
	const tx = st.store.tx((h) => {
		for (const t of tasks) {
			let face;
			try { face = JSON.parse(t.face); } catch { face = { v: 1, sessionId: t.key, rows: t.rows }; }
			face.observedSeq = t.maxSeq;
			hRun(h, "UPDATE session_slots SET face_json = ?, observed_seq = ? WHERE session_id = ?", [JSON.stringify(face, null, 2), t.maxSeq, t.key]);
		}
	});
	if (!tx.ok) return { ...out, ok: false, seeded: 0, failed: tasks.length, reason: tx.error };
	out.seeded = tasks.length;
	return out;
}

/**
 * 消费一个宿主事件（**O(1) 早退 + 内存累积**，**无 IO**）。永不 throw。
 * @returns `{ok:true, accepted:boolean, slotId?}`（`accepted=false` = 非白名单/形状不合 ⇒ 只计数）
 */
export function observeRow(sessionId, event) {
	try {
		// ★ A84：断点水位（**只记不改判定**；无 seq 的事件不参与）
		bumpObservedSeq(sessionId, event);
		const rule = event && typeof event.type === "string" ? ROW_RULES.get(event.type) : undefined;
		if (!rule) {
			// 观测 #3：**白名单外事件类型** ⇒ 只计数（`counters.unknownRowTypes`，可 grep / 上屏），**绝不建行**
			//   ★ `#A247` 一：**流式分片四类 ＋ `tool/result` 属"不计入"**（计划 v5 §4）⇒ 连计数都不做（否则健康会话恒亮告警）
			const t = event && typeof event.type === "string" ? event.type : null;
			if (isCountedUnknownType(t)) {
				const sq = Number.isInteger(event.seq) ? event.seq : null;
				if (sq !== null) {
					if (sq <= unknownWatermark(sessionId)) return { ok: true, accepted: false };   // ★`#A71`：已计过 ⇒ 不再累加
					unknownSeqMax.set(sessionId, sq);
				} else {
					// ★`#A71` 二（实测缺口）：**无 `seq` 的事件无法用 `seq` 水位去重**（如会话头 `session` 事件）——
					//   旧实现每次重放都 +1（正控实测：42→43→44 / 413→414），仍会随重启线性长。
					//   口径：**同一会话同一类型只计一次**（懒加载盘上 `stats.unknownRowTypes` 的键集 ⇒ 跨进程幂等）。
					const seen = noSeqCountedTypes(sessionId);
					if (seen.has(t)) return { ok: true, accepted: false };
					seen.add(t);
				}
				let um = unknownRowTypeDelta.get(sessionId);
				if (!um) { um = new Map(); unknownRowTypeDelta.set(sessionId, um); }
				um.set(t, (um.get(t) || 0) + 1);
			}
			return { ok: true, accepted: false };
		}
		// T3：**逐 kind 的官方前置条件**（`surfaceOp === "append"` 等）不满足 ⇒ 不建槽（该行不会存在）
		if (typeof rule.filter === "function" && rule.filter(event) !== true) return { ok: true, accepted: false };
		// ★ `#A252` 三：`idOf` 可读**事件本体**（第二参）—— `request/header` 的行 id = `String(event.seq)`（其 `data` 不含 seq）
		const id = rule.idOf(event.data, event);
		if (id === null || id === "") return { ok: true, accepted: false };
		const slotId = rowSlotId(rule.defKind, id);
		let m = pendingSlots.get(sessionId);
		if (!m) { m = new Map(); pendingSlots.set(sessionId, m); }
		if (!m.has(slotId)) {
			m.set(slotId, {
				slotId, defKind: rule.defKind, id, eventType: String(event.type),
				seq: Number.isInteger(event.seq) ? event.seq : null,
				turn: Number.isInteger(event.data?.turn) ? event.data.turn : (typeof rule.turnOf === "function" ? rule.turnOf(event.data) : null),
				step: Number.isInteger(event.data?.step) ? event.data.step : null,
				at: Number.isFinite(event.time) ? event.time : (Number.isFinite(event.at) ? event.at : null)
			});
		}
		return { ok: true, accepted: true, slotId };
	} catch (err) {
		return { ok: false, reason: `observe-failed:${String(err?.message ?? err)}`, accepted: false };
	}
}

/**
 * 落盘 pending 行事实（**唯一 flush 点**：`turn/end` / 显式调用），并**重建 ②**（行到齐后 ⇒ 早先的未定位卡可就地归位）。
 * @returns `{ok:true, added, total, index}` | `{ok:false, reason}`
 */
export async function flushSlots(sessionId) {
	const kit = await loadKit();
	if (!kit) return { ok: false, reason: "banner-kit" };
	if (!sqliteMode()) return { ok: false, reason: storageDegradedReason() };
	try {
		const st = ensureStorage();
		const key = safeSessionId(sessionId);
		const pend = pendingSlots.get(sessionId);
		const slotsSnap = readSlots(sessionId);
		const have = new Set(slotsSnap.rows.map((r) => r.slotId));
		const add = pend ? [...pend.values()].filter((r) => !have.has(r.slotId)) : [];
		const rows = [...slotsSnap.rows, ...add].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || String(a.slotId).localeCompare(String(b.slotId)));
		const rowDelta = unknownRowTypeDelta.get(sessionId);
		const rowStats = mergeRowStats(slotsSnap.stats, rowDelta);
		try {
			const wm = unknownWatermark(sessionId);
			if (wm > 0) rowStats.unknownSeqMax = Math.max(Number(rowStats.unknownSeqMax) || 0, wm);
		} catch { /* ignore */ }
		const wmDirty = (unknownWatermark(sessionId) || 0) > (Number(slotsSnap.stats?.unknownSeqMax) || 0);
		const obsSeq = Math.max(observedSeqOf(sessionId), Number(slotsSnap.observedSeq) || 0);
		const rowChanged = add.length > 0 || (rowDelta && rowDelta.size > 0) || wmDirty;
		const faceSid = sessionId === undefined ? null : sessionId;
		if (!rowChanged) {
			if (obsSeq > (Number(slotsSnap.observedSeq) || 0)) {
				const w = st.store.tx((h) => {
					_upsertSlotsTx(h, key, slotsSnap.rows, slotsSnap.stats, obsSeq, { faceSessionId: faceSid });
					_refreshRollup(h, key);
				});
				if (!w.ok) return { ok: false, reason: `slots-io:${w.error}` };
				return { ok: true, skipped: "checkpoint", added: 0, total: slotsSnap.rows.length, observedSeq: obsSeq };
			}
			const idxRow = st.store.get("SELECT 1 AS x FROM session_index WHERE session_id = ?", [key]);
			if (idxRow.ok && idxRow.row) return { ok: true, skipped: "no-change", added: 0, total: slotsSnap.rows.length, observedSeq: obsSeq };
		}
		const prev = readIndex(sessionId);
		const shard = readShardCurrent(kit, sessionId);
		const idx = buildIndex(sessionId, shard.entries, rows, rowStats);
		const migrated = [];
		if (prev.ok === true && prev.index && Array.isArray(prev.index.unplaced)) {
			const was = new Set(prev.index.unplaced.map((x) => x.cardId).filter((c) => typeof c === "string" && c));
			if (was.size) {
				for (const c of idx.cards) {
					if (c.placeState === "placed" && typeof c.cardId === "string" && was.has(c.cardId)) migrated.push(c);
				}
			}
		}
		const txRes = st.store.tx((h) => {
			_ensureRollup(h, key);
			if (rowChanged) _upsertSlotsTx(h, key, rows, rowStats, obsSeq, { faceSessionId: faceSid });
			_upsertIndexTx(h, key, idx);
			for (const c of migrated) {
				_appendOplogRecordTx(h, sessionId, { op: "PUT", owner: c.owner ?? "system", cardId: c.cardId, slotId: c.slotId, sessionId, result: "ok", reason: "unplaced", occ: null, snapshot: null });
			}
			_refreshRollup(h, key);
		});
		if (!txRes.ok) return { ok: false, reason: `flush-failed:${txRes.error}` };
		if (pend) pend.clear();
		if (rowDelta) rowDelta.clear();
		return { ok: true, added: add.length, total: rows.length, observedSeq: obsSeq, index: idx, migrated: migrated.length };
	} catch (err) {
		return { ok: false, reason: `flush-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * **一次性重建 ②（索引）的显式服务端入口**（`#A29` 步1 · P2′；依据 = `log/0.2.2升级/证据-P1P2改码与0卡归因.md §3.1(a)`）。
 *
 * **要解决或预防的问题**：生产实证存在「**① 分片有卡片条目、② `index/<sid>.json` 不存在**」的会话
 *   ⇒ `notice/list` 回 `indexDegraded` ＋ `slots: []` ⇒ 客户端没有权威落点 ⇒ **整会话静默 0 卡**
 *   （`#A26 F159` 负控：移走 ② ⇒ 24→0；复位 ⇒ 回 24）。② 是 **(条目, 行事实) 的纯函数**（`buildIndex`）
 *   ⇒ 修法属**数据修复**（重算派生数据），不改判据、不动 ① 的树内容。
 *
 * **硬纪律（三条，缺一即违规）**：
 *   ① **绝不自动执行**：本函数不在任何读/写热路径上被调用（调用面只 `tools/rebuild-index.mjs` 与人工入口）；
 *      B 侧发现 ② 缺失**只如实上报 `indexDegraded`、不自动重建**（禁写放大：重建是一次全量 ② 计算）。
 *   ② **写前备份**：盘上已有 ② ⇒ 先拷 `<file>.bak-<ts>` ＋ `chmod 600`（备份失败 ⇒ **不写**）。
 *   ③ **单一路径**：行事实仍由 `observeRow` → `flushSlots` 产出，② 仍由 `writeIndex` 落盘
 *      （**禁第二套写实现**；`flushSlots` 在无新行时不重写 `slots/` ⇒ 字节逐字不变）。
 *
 * @param {string} sessionId 会话 id（`session-<uuid>` 或裸 uuid，路径归一由 `shardFile()` 负责）
 * @param {object} [opts]
 * @param {Array<object>|null} [opts.events] 可选**会话日志回放**：逐条喂 `observeRow` 补行事实
 *   （缺省 `null` ⇒ 只用盘上既有 `slots/` 行事实重算 ②，**不猜行**）。仅当该会话有日志而 `slots/` 缺失时才需要。
 * @param {boolean} [opts.apply] `false`（默认）⇒ **只读预演**（零写盘，返回将要写入的形状摘要）。
 * @returns {Promise<object>} `{ok, applied, slots, cards, placed, unplaced, sessionCards, hadIndex, observed, backupFile?, skipped?, lock?}`
 *   写路径被真 `.banner-writer.lock` 跳过时返回 `applied:false` 并带 `skipped:"writer-lock"` 与锁信息（2026-11-29 修）。
 */
export async function rebuildIndex(sessionId, { events = null, apply = false } = {}) {
	const sid = sessionId;
	try {
		const kit = await loadKit();
		if (!kit) return { ok: false, reason: "banner-kit" };
		if (!sqliteMode()) return { ok: false, reason: storageDegradedReason() };
		const shard = readShardCurrent(kit, sid);
		if (!Array.isArray(shard.entries) || !shard.entries.length) return { ok: false, reason: "shard-empty" };
		let observed = 0;
		if (Array.isArray(events)) {
			for (const ev of events) {
				const r = observeRow(sid, ev);
				if (r && r.accepted === true) observed += 1;
			}
		}
		const preview = buildIndex(sid, shard.entries, slotsFor(sid), rowStatsFor(sid));
		const face = {
			ok: true, applied: false, sessionId: sid === undefined ? null : sid,
			shardEntries: shard.entries.length,
			slots: Array.isArray(preview.slots) ? preview.slots.length : 0,
			cards: Array.isArray(preview.cards) ? preview.cards.length : 0,
			placed: Number(preview.counters?.placed) || 0,
			unplaced: Number(preview.counters?.unplaced) || 0,
			sessionCards: Number(preview.counters?.sessionCards) || 0,
			hadIndex: readIndex(sid).ok === true, observed,
		};
		if (apply !== true) {
			try { pendingSlots.delete(sid); } catch { /* ignore */ }
			try { unknownRowTypeDelta.delete(sid); } catch { /* ignore */ }
			return face;
		}
		const fl = await flushSlots(sid);
		if (!fl || fl.ok !== true) return { ok: false, reason: fl?.reason || "flush-failed" };
		let idx = fl.index || null;
		if (!idx) {
			const st = ensureStorage();
			const key = safeSessionId(sid);
			const built = buildIndex(sid, shard.entries, slotsFor(sid), rowStatsFor(sid));
			const tx = st.store.tx((h) => { _upsertIndexTx(h, key, built); _refreshRollup(h, key); });
			if (!tx.ok) return { ok: false, reason: `index-io:${tx.error}` };
			idx = built;
		}
		return {
			...face, applied: true, backupFile: null, file: ensureStorage().dbFile,
			flushed: { added: fl.added, total: fl.total, migrated: fl.migrated || 0 },
			slots: Array.isArray(idx.slots) ? idx.slots.length : face.slots,
			cards: Array.isArray(idx.cards) ? idx.cards.length : face.cards,
			placed: Number(idx.counters?.placed) || 0,
			unplaced: Number(idx.counters?.unplaced) || 0,
			sessionCards: Number(idx.counters?.sessionCards) || 0,
		};
	} catch (err) {
		return { ok: false, reason: `rebuild-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * ★ **`#A71` 三（数据修复口，**非热路径**，唯一调用方 = `tools/recount-unknown.mjs`）**：
 *   按「当前会话日志**可见事件**」**重算**未知类型统计，把盘上旧值里升级前重复累加的部分洗掉。
 *
 *   **为什么必须做**（不是"只改数字"）：
 *     · `#A71` 的水位只防**新增**累加（`seq ≤ 水位` 不再计）；盘上旧值在升级前已按"每次进程启动回填一遍"
 *       叠加（实测 `b005b8fd`：日志 `job/registered` 419 条 / 盘上 3,386 = **8.08×**；`assistant/attempt` 30→270 ≈9×）。
 *     · 旧值不清 ⇒ ① `counters.unknownRowTypes` 继续上屏一个**不存在**的数；② 首次重放还会把非 `job` 类型
 *       再叠加一遍（水位从 0 起步）⇒ **修复反而多计一次**。
 *   **口径**：`counts` 必由调用方按 `isCountedUnknownType` 过滤后传入（本文件不另立第二套判据）；
 *     重算结果 = **当前日志里真实存在且应计的行类型外事件数**（日志若已压缩，则**如实少于**历史值 —— 以现存为真）。
 *   **纪律**：① 只改 `stats.unknownRowTypes/unknownRowTypesTotal/unknownSeqMax`，**`rows` 一字不动**；
 *     ② 写前**备份** `<file>.bak-<ts>`（失败 ⇒ **不写**）；③ 写入复用**同一原子写**（`tmp-<pid>-<ts>` + `rename`）
 *     ⇒ **禁第二套写实现**；④ `apply !== true` ⇒ **纯预演零写盘**。
 *   ⚠️ 本函数**不重建 ②**；调用方随后调 `rebuildIndex(sid,{apply:true})` 让 `counters` 同源刷新（② 的 `unknownRowTypes`
 *      由 `buildIndex` 用 `rowUnknownTotal(rowStats)` 算 == 本函数写入的 `stats`）。
 *
 * @param {string} sessionId
 * @param {Map<string,number>|Record<string,number>} counts 已按 `isCountedUnknownType` 过滤的类型→次数
 * @param {number} seqMax 本次重算**覆盖到的最大事件 `seq`**（之后的重放一律 `≤ 水位` ⇒ 不再计）
 * @param {{apply?:boolean}} [opts]
 * @returns {{ok:boolean, applied:boolean, file:string, before:object, after:object, backupFile?:string, reason?:string}}
 */
export function recountUnknownStats(sessionId, counts, seqMax, { apply = false } = {}) {
	const st = ensureStorage();
	if (st.state !== "sqlite") return { ok: false, applied: false, file: st.dbFile || resolveDbFile(), before: {}, after: {}, reason: storageDegradedReason() };
	const file = st.dbFile;
	const key = safeSessionId(sessionId);
	const snap = readSlots(sessionId);
	const before = { unknownRowTypes: { ...(snap.stats.unknownRowTypes || {}) }, unknownRowTypesTotal: Number(snap.stats.unknownRowTypesTotal) || 0, unknownSeqMax: Number(snap.stats.unknownSeqMax) || 0 };
	const u = {};
	for (const [k, v] of (counts instanceof Map ? counts.entries() : Object.entries(counts || {}))) {
		if (!isCountedUnknownType(k)) continue;
		const n = Number(v) || 0;
		if (n > 0) u[k] = n;
	}
	let total = 0;
	for (const v of Object.values(u)) total += v;
	const wm = Number.isFinite(seqMax) && seqMax > 0 ? Math.floor(seqMax) : 0;
	const after = { unknownRowTypes: u, unknownRowTypesTotal: total, unknownSeqMax: Math.max(wm, before.unknownSeqMax) };
	if (apply !== true) return { ok: true, applied: false, file, before, after };
	try {
		const tx = st.store.tx((h) => {
			const row = hGet(h, "SELECT face_json, rows_json, stats_json, observed_seq FROM session_slots WHERE session_id = ?", [key]);
			let face = null;
			let rows = [];
			let stats = {};
			if (row) {
				try { face = JSON.parse(row.face_json); } catch { face = null; }
				try { rows = JSON.parse(row.rows_json); } catch { rows = []; }
				try { stats = row.stats_json ? JSON.parse(row.stats_json) : {}; } catch { stats = {}; }
			}
			if (!face || typeof face !== "object" || Array.isArray(face)) face = { v: 1, sessionId: sessionId === undefined ? null : sessionId, rows: Array.isArray(rows) ? rows : [] };
			if (!Array.isArray(face.rows)) face.rows = Array.isArray(rows) ? rows : [];
			const mergedStats = { ...(stats && typeof stats === "object" && !Array.isArray(stats) ? stats : {}), ...after };
			face.stats = mergedStats;
			const obs = Number.isInteger(face.observedSeq) && face.observedSeq > 0 ? face.observedSeq : (Number(row?.observed_seq) || 0);
			_upsertSlotsTx(h, key, face.rows, mergedStats, obs, { faceRaw: JSON.stringify(face, null, 2) });
			_refreshRollup(h, key);
		});
		if (!tx.ok) return { ok: false, applied: false, file, before, after, reason: `recount-io:${tx.error}` };
		unknownSeqMax.set(sessionId, after.unknownSeqMax);
		noSeqCounted.set(sessionId, new Set(Object.keys(u)));
		try { unknownRowTypeDelta.delete(sessionId); } catch { /* ignore */ }
		return { ok: true, applied: true, file, before, after };
	} catch (err) {
		return { ok: false, applied: false, file, before, after, reason: `recount-io:${String(err?.message ?? err)}` };
	}
}

/** 写路径行事实面（磁盘行 + pending，**不落盘**）＋ **行事实水位** —— 单一取口：
 *  · `rows`：同一 slotId 以 pending 为准补齐 ⇒ 使同一次写操作也能立刻看到刚到的行；
 *  · `observedSeq`：本进程已喂入水位与盘上断点的较大者（供 `gateVerdict` 区分未决锚/假锚；0 = 未知）。
 *  ⚠️ `appendEntry` 与 `buildIndex` 一律经本函数读行事实，禁两处各读一份（防口径漂移）。 */
function slotFaceFor(sessionId) {
	const disk = readSlots(sessionId);
	const rows = disk.rows.slice();
	const pend = pendingSlots.get(sessionId);
	if (pend) for (const r of pend.values()) if (!rows.some((x) => x.slotId === r.slotId)) rows.push(r);
	const observedSeq = Math.max(observedSeqOf(sessionId), Number(disk.observedSeq) || 0);
	return { rows, observedSeq };
}
function slotsFor(sessionId) {
	return slotFaceFor(sessionId).rows;
}

/** 供写路径用：行事实面的观测统计（盘上 + 内存增量；**与 `flushSlots` 同一合并函数**，禁两处各写一份） */
function rowStatsFor(sessionId) {
	return mergeRowStats(readSlots(sessionId).stats, unknownRowTypeDelta.get(sessionId));
}

/**
 * 追加 ① 一条记录（**只增、永不改写**）。永不 throw。
 * @returns `{ok:true, seq}` | `{ok:false, reason}`（`oplog-io:<…>`）
 */
function appendOplog(sessionId, rec) {
	const st = ensureStorage();
	if (st.state !== "sqlite") return { ok: false, reason: storageDegradedReason() };
	try {
		const r = st.store.tx((h) => ({ seq: _appendOplogRecordTx(h, sessionId, rec) }));
		if (!r.ok) return { ok: false, reason: `oplog-io:${r.error}` };
		return { ok: true, seq: r.value.seq };
	} catch (err) {
		return { ok: false, reason: `oplog-io:${String(err?.message ?? err)}` };
	}
}

/**
 * **`(e)④`（设计稿 §5.2 (ii) 类）"无行 ⇒ 会话级卡"的 kind 白名单** ——
 *   (ii) 类 = **由内部 tick / 排程器相位 / 系统自愈产生、没有任何对应行**的卡：
 *   自动派发（taskqueue）/ 重启相位 `scheduled→observing→exiting` / `invalid` 自愈 / 系统熔断。
 *   ⇒ 机械判据 = **该 kind 属本白名单** **且** **行事实查不到（`reason === "no-anchor"`，即条目自己没声明
 *   `anchorSeq`、`ctxKey`/`turn` 也都试匹配不上）** ⇒ 声明为**会话级卡**（`placeState:"session"`）：
 *   **不进行、不进 `unplaced[]`** ⇒ `counters.unplaced` **不被污染**（判据 8），渲染走状态卡区块
 *   （`stateCards.kind:"session"`，F2 分区）。
 *   ⚠️ **`anchor-mismatch`（自己声明了 `anchorSeq` 却查不到行）不走本分支** ⇒ 仍如实 `unplaced + 降级`
 *     （⇒ "人为塞 `anchorSeq`" 的正控**必红**）。
 *   ⚠️ **不需要生产者新增键**（`#A229` 五 b1–b4 零契约改动；不引入 `rowless` 出网标记）。
 */
const ROWLESS_KINDS = new Set(["queue", "restart"]);

/**
 * 由分片 entries **纯函数**推出 ②（⇒ ② 无隐藏状态、恒可重建）。
 * 形状 = 设计稿 §4.1：`{v, sessionId, orderHash, cards[], unplaced[], counters, updatedAt}`。
 * **"未定位"是一等公民**：`placeState ∈ {placed, unplaced}` 二值 + 独立 `unplaced[]`
 * ⇒ **结构上无法表达"就近落"**（计划 v5 §6 裁决 #7）。
 * ⚠️ 两处**待钉**（2a-2，`#A201` 一「明确不做」）：`slotId`（U5 残留 = 行定义 kind 字面量）
 *    与 `orderHash`（插件注册序快照 `ORDER-SNAPSHOT`）。
 * ★ obs3S7 段W-2b `(e)④`：新增第三值 `placeState:"session"`（会话级卡，**不进 `unplaced[]`**）；
 *   `rowStats` = 行事实面的观测统计（`unknownRowTypes`）⇒ `counters.unknownRowTypes`（观测 #3）。
 */
function buildIndex(sessionId, entries, rows = [], rowStats = {}) {
	const list = Array.isArray(rows) ? rows : [];
	// 行事实 → `seq → slotId`（**全部已登记 kind**，T3 起不再只收 `tool-call`；其余不入表 ⇒ **不猜**）
	// `turn → slotId`（T3：§12.4「生产者未声明 `anchorSeq` ⇒ 由 `ctxKey`/`turn` 试匹配」的 `turn` 臂）
	//   ★ **T9-fix（仲裁 `#A231` 三 采「丙」）**：turn 臂内 **优先 `turn-tail<turn>`**（= 回合尾行，
	//   账本/费用/状态族的**已接受落点**，台账 `#41` 三源合判），**无则回落 `turn-process<turn>`**（回合进行中
	//   尚无 `turn-tail` 行）⇒ **统一规则、不按 kind 分叉**。
	//   不做"后到升级"（`#A231` 三 明确不做「甲」）：`buildIndex` 是 **(条目, 行事实) 的纯函数** ⇒
	//   `turn/end` 到达后的**下一次重建自然收敛**到 `turn-tail`；无需显式升级、**不改 ①**、无计数抖动窗口。
	//   ⚠️ 与 `:282-286` 自身注释一致：若把该族错映射成 `turn-process` = **可见位置回归**（回合容器行）。
	// ★ **T-A（2026-09-21 obs3S7；用户已签）新增 `commandId → slotId` 臂**：命令面卡的**官方行身份**
	//   = `command` 行（`计划 §4【裁决 #8】`／设计件 §⑭B 允许集合成员）⇒ 由行事实面里 `defKind === "command"`
	//   的行按 `id`（= 宿主 `commandId`）反查。**缺此臂 ⇒ 带 `commandId` 的卡在 ② 里恒判 `no-anchor`**
	//   （T-B 起 A 只认权威落点 ⇒ 命令面卡会**全部落到 `pending`**）⇒ 属"位置判定搬回 B"的必要件。
	//   **只增臂、不改既有臂次序**（`anchorSeq` 优先；`ctxKey`/`turn` 保持原位，其次序语义不变）。
	// ★ **`T-G`（`#A71` 裁决一）**：三个臂的构建**下沉到共用 `rowResolvers()`**（入口校验 `gateVerdict()`
	//   用**同一实现**，杜绝"两处各写一份臂、口径漂移"）；臂的**次序与语义逐字未变**。
	// ★ **形态兜底（`#A234` 零 唯一要求）**：`slotId` 的契约形态 = **`<len>:<kind><id>`**（`rowSlotId`）。
	//   **不得用子串匹配判族**（`includes(":turn-tail")` 会把"kind 里恰好含该子串"的**非 tail 族**误判为 tail）；
	//   形态**非法** ⇒ **如实计数 + 不猜**（⇒ `counters.malformedSlots`，可 grep、可上屏）⇒ **绝不静默跳过**。
	const { bySeq, byTurn, byCmd } = rowResolvers(list);
	const malformed = [];
	// 本循环只保留 `malformedSlots` 的**形态观测**（口径与位置臂无关，纯计数）。
	for (const r of list) {
		if (typeof r?.slotId !== "string" || !r.slotId) continue;
		if (Number.isInteger(r.turn) && slotKindOf(r.slotId) === null) {
			if (malformed.length < 5) malformed.push(String(r.slotId).slice(0, 48));
		}
	}
	const cards = [];
	const unplaced = [];
	// `(e)④`：会话级卡（(ii) 类）——**独立集合**（既不进 `slots[]`、也不进 `unplaced[]`）
	const sessionCards = [];
	for (const e of Array.isArray(entries) ? entries : []) {
		const anchor = Number.isInteger(e?.anchorSeq) ? e.anchorSeq : null;
		let slotId = null;
		let reason = null;
		if (anchor !== null) {
			// 声明了锚点：**只认"该 seq 真有对应行"**；查不到 ⇒ **禁止就近落**（计划 v5 §6 / 设计稿 §12.4）
			slotId = bySeq.get(anchor) ?? null;
			if (!slotId) reason = "anchor-mismatch";
		} else {
			// ★ T-A：**`commandId` 臂**（命令面卡的官方行身份 ⇒ `command` 行）—— 命中即权威落点；
			//   未命中**不报错、继续走既有臂**（缺行 ⇒ 最终 `no-anchor`／T-B 下如实 `pending`，不猜）。
			// ★任务 #400 批（用户裁定）：用户主动/派发类队列卡（`queueOrigin`）**不用命令行落点** ——
			//   命令行内容默认折叠隐藏（半展开也不接管），卡落回合行才可见；改走下方 turn 臂（tail 优先）。
			if (!(typeof e?.queueOrigin === "string" && e.queueOrigin) && typeof e?.commandId === "string" && e.commandId && byCmd.has(e.commandId)) slotId = byCmd.get(e.commandId);
			// §12.4：未声明锚点 ⇒ **由 `ctxKey`（内嵌真实锚点 seq）/`turn` 试匹配**；不中 ⇒ `no-anchor`
			const m = typeof e?.ctxKey === "string" ? /^(?:cost|ledger)-(\d{4,})$/.exec(e.ctxKey) : null;
			if (slotId === null && m && bySeq.has(Number(m[1]))) slotId = bySeq.get(Number(m[1]));
			else if (slotId === null && Number.isInteger(e?.turn) && byTurn.has(e.turn)) slotId = byTurn.get(e.turn);
			if (!slotId) reason = "no-anchor";
		}
		const card = {
			cardId: typeof e?.cardId === "string" ? e.cardId : null,
			owner: typeof e?.source === "string" ? e.source : null,
			kind: e?.kind ?? null,
			at: Number.isFinite(e?.at) ? e.at : null,
			turn: Number.isInteger(e?.turn) ? e.turn : null,
			ctxKey: typeof e?.ctxKey === "string" ? e.ctxKey : null,
			anchorSeq: anchor,
			slotId,
			placeState: slotId ? "placed" : "unplaced",
			reason: slotId ? null : reason,
			// ★A94：范围只影响**异常判定**，不影响落位机制（有行就 placed，没行再按 anchorLevel 归类）
			anchorLevel: anchorLevelOf(e)
		};
		// ★ `(e)④`（设计稿 §5.2 (ii)）：**白名单 kind + 行事实查不到 ⇒ 会话级卡**
		//   ⇒ **不进行、不进 `unplaced[]`**（`counters.unplaced` 不被污染）；A 侧从状态卡区块渲染。
		//   ⚠️ **收紧条件（本行 = 实现细化，理由随附）**：还须 **`turn` 不是整数** ——
		//     ① 真 (ii) 类的发射侧**本来就带 `turn: null`**（机械核查：`dsh-taskqueue/lib/index.js:566`
		//        显式 `turn: null`；`dsh-graceful-restart/lib/index.js` 的 `bannerData()` **不含 `turn`**）
		//        ⇒ 收紧后**仍覆盖全部真 (ii) 类**；
		//     ② 反之，**带整数 `turn` 却查不到行** = "行事实面尚未到达"（窗口/时点问题）而**不是**"设计上无行"
		//        ⇒ 保持 `unplaced`（**不把时点问题伪装成"设计如此"**）；这也让既有正控 `B4-N`
		//        （撤掉回合行登记 ⇒ 该族卡必回 `unplaced`）**继续成立**。
		if (!slotId && reason === "no-anchor" && !Number.isInteger(e?.turn) && ROWLESS_KINDS.has(String(e?.kind))) {
			card.placeState = "session";
			card.reason = null;
			sessionCards.push({ cardId: card.cardId, owner: card.owner, kind: card.kind, ctxKey: card.ctxKey, anchorLevel: card.anchorLevel });
		}
		cards.push(card);
		if (card.placeState === "unplaced") unplaced.push({ cardId: card.cardId, owner: card.owner, reason: card.reason, kind: card.kind, anchorLevel: card.anchorLevel });
	}
	// **T8 乙（b2 残留，如实计数）**：带身份条目若存在**多个**同 `ctxKey` 无身份孪生 ⇒ **未收养**（不猜、不并）
	//   ⇒ `counters.adoptAmbiguous`（② 可 grep、可上屏）；用**同一个** `findLegacyTwins`（b4：禁两处各写一份）。
	let adoptAmbiguous = 0;
	for (const e of Array.isArray(entries) ? entries : []) {
		if (!e || typeof e.cardId !== "string") continue;
		const t = findLegacyTwins(entries, { kind: e.kind, owner: e.source ?? null, ctxKey: e.ctxKey });
		if (t.ok === true && t.hits.length > 1) adoptAmbiguous += 1;
	}
	return {
		v: INDEX_VERSION,
		sessionId: sessionId === undefined ? null : sessionId,
		orderHash: null,
		slots: list.map((r) => ({ slotId: r.slotId, defKind: r.defKind, id: r.id, seq: r.seq, turn: r.turn, step: r.step })),
		cards,
		unplaced,
		// `(e)④`：**会话级卡**集合（(ii) 类；A 侧据此把它们从"行内渲染 / 未定位区"里剔除，
		//   改由状态卡区块（`stateCards.kind:"session"`）承载）——**只增键**，老读者忽略即可。
		sessionCards,
		// `counters` 只增键（`#A201` 一 口径）：新增 `sessionCards`（(ii) 类会话级卡）/`orphans`
		//   （有卡无槽 = `anchor-mismatch`）/`unknownRowTypes`（观测 #3，来自行事实面 `stats`）。
		counters: {
			cards: cards.length,
			placed: cards.length - unplaced.length - sessionCards.length,
			unplaced: unplaced.length,
			slots: list.length,
			malformedSlots: malformed.length,
			adoptAmbiguous,
			sessionCards: sessionCards.length,
			orphans: cards.filter((c) => c.placeState === "unplaced" && c.reason === "anchor-mismatch").length,
			unknownRowTypes: rowUnknownTotal(rowStats)   // ★ `#A247` 一：只含**真未知类型**（「不计入」清单已剔除）
		},
		updatedAt: new Date().toISOString()
	};
}

/* ------------------------------------------------------------------ T8 乙「单向收养」（obs3S7 段W-2b (c) 段） */

/**
 * **收养白名单（b3）**：`ctxKey ↔ 逻辑卡` 的基数**因 kind 而异** —— `cost-<seq>` 是 **1:1**；
 * 而 `queue-<taskId>` 一族同一 `ctxKey` 对应 **≥4 张语义不同的卡**（台账 `#33` Q-2）⇒ 泛化收养会**误并**。
 * ⇒ **本批只 `cost`**；新增 kind 必须先给"1:1"的机械证据 + 一条"同 `ctxKey` 不同卡不得被并"的正控。
 */
const ADOPT_KINDS = new Set(["cost"]);

/** **一键旁路（b6）**：`DSH_NOTICE_ADOPT_LEGACY="0"` ⇒ 关闭收养（回到"两张"现状，**不产生数据不可逆**） */
function adoptEnabled() {
	return process.env.DSH_NOTICE_ADOPT_LEGACY !== "0";
}

/**
 * **b2 谓词（单一实现函数；b4：与重放路径共用，禁两处各写一份）** —— 在既有条目里找"同一逻辑卡"的
 * **无身份孪生**：同 `kind` + 同 `owner`（逐字）+ **对侧 `cardId` 缺失** + `ctxKey` **非空且逐字相等**。
 * @returns `{ok:true, hits:[{index, entry}]}`｜`{ok:false, reason, hits:[]}`（`kind-not-whitelisted` / `no-ctxkey`）
 */
function findLegacyTwins(entries, { kind, owner, ctxKey }) {
	if (!ADOPT_KINDS.has(String(kind))) return { ok: false, reason: "kind-not-whitelisted", hits: [] };
	if (typeof ctxKey !== "string" || ctxKey === "") return { ok: false, reason: "no-ctxkey", hits: [] };
	const hits = [];
	const list = Array.isArray(entries) ? entries : [];
	for (let i = 0; i < list.length; i++) {
		const e = list[i];
		if (!e || typeof e.cardId === "string") continue;      // 对侧**无**身份（有身份者走 cardId 幂等，不收养）
		if (e.kind !== kind) continue;
		if ((e.source ?? null) !== (owner ?? null)) continue;
		if (e.ctxKey !== ctxKey) continue;
		hits.push({ index: i, entry: e });
	}
	return { ok: true, hits };
}

/* ------------------------------------------------------------------ obs3S7 段W-2b `(d)` 写者锁守卫
 * ★ 口径（设计稿 §4.1/§4.2；`#A230` §四 改判后 = **守卫面精确等于工具写回面**）：
 *   · 守卫面 = **只 `index/<sid>.json`（含同族 `.bak-<ts>`）一族** —— 工具侧唯一写回面（`oplog-replay.mjs --apply`
 *     → `applyReplayFromOplog()` → `writeIndex()`）；**卡分片与 `slots/` 不挡**（盲窗最小化）；**① `oplog` 永不挡**。
 *   · 锁由**工具侧**落（`.banner-writer.lock`，形状 `{pid, startedAt, tool}`）；**B 侧只识别、不创建、不删除**。
 *   · 三态：**真锁**（`pid` 存活 **或** `age < LOCK_STALE_MS`）⇒ **跳过 ② 写** ＋ ① 留痕 `reason:"writer-lock"`
 *     （⇒ 告警卡 + `counts.writerLock` 如实可读）＋ **① 照写**；**陈旧锁**（`pid` 不在 **且** `age ≥ LOCK_STALE_MS`）
 *     ⇒ **照写** ＋ 只记一条 `stale-lock` 信息行（**不出告警卡**，防"狼来了"）；**不可读**（权限/IO/非文件）
 *     ⇒ **如实降级**：① 留痕 `writer-lock-unreadable:*` ＋ **不阻断**（阻断 = 永久停写，比盲窗更坏；口径已在插件手册写明）。
 *   · **不重试放大**（沿 `#A220` 四 降级纪律）：一次写尝试最多留一条 ① 痕。
 *   · `pid === 0` / 非整数 ⇒ 视为**不可判** ⇒ **只看 `age`**，并在痕里标注 `pidUnknown`。
 */
const LOCK_NAME = ".banner-writer.lock";
const LOCK_STALE_MS = 120000;

/** 读锁面（**只读**；永不 throw）⇒ `{state: "absent"|"fresh"|"stale"|"unreadable", …}` */
function lockState() {
	const file = join(storeRoot(), LOCK_NAME);
	let st = null;
	try { st = statSync(file); } catch (err) {
		const code = String(err?.code ?? "");
		if (code === "ENOENT") return { state: "absent", file };
		return { state: "unreadable", file, reason: `stat:${code || String(err?.message ?? err)}` };
	}
	let body = null;
	try { body = JSON.parse(readFileSync(file, "utf8")); } catch (err) {
		// 目录 / 权限 / 坏 JSON ⇒ **面不可读**（**不静默**：由调用方留痕降级）
		return { state: "unreadable", file, reason: `read:${String(err?.code ?? err?.message ?? err)}` };
	}
	const pid = Number.isInteger(body?.pid) ? body.pid : null;
	const ageMs = Date.now() - (Number.isFinite(st.mtimeMs) ? st.mtimeMs : 0);
	let alive = null;                                  // null = **不可判**（pid 缺/为 0）
	if (pid !== null && pid > 0) {
		try { process.kill(pid, 0); alive = true; }
		catch (err) { alive = String(err?.code ?? "") === "EPERM" ? true : false; }
	}
	const info = { file, pid, ageMs, alive, pidUnknown: alive === null, tool: typeof body?.tool === "string" ? body.tool : null };
	// **真锁** = `pid` 存活 **或** `age < LOCK_STALE_MS`（沿设计稿 §4.2 表）
	if (alive === true || ageMs < LOCK_STALE_MS) return { state: "fresh", ...info };
	return { state: "stale", ...info };
}

/** 原子写 ②（tmp → rename；0600）。永不 throw。 */
function writeIndex(sessionId, idx, { bypassLock = false } = {}) {
	// ★ `(d)` **写前守卫**（唯一落点 = 本函数 = 工具写回面）：
	//   `bypassLock` **只由 `applyReplayFromOplog()` 传** —— 工具**自己持锁**（它就是锁的持有者，不是受害者），
	//   否则工具写回会被自己的锁挡掉 ⇒ `--apply` 静默失效（**判据 D4 会红**）。
	if (bypassLock !== true) {
		const L = lockState();
		if (L.state === "fresh") {
			const who = `pid=${L.pid ?? (L.pidUnknown ? "unknown" : "?")}/age=${L.ageMs}ms${L.tool ? `/tool=${L.tool}` : ""}`;
			appendOplog(sessionId, { op: "PUT", owner: "system", cardId: null, slotId: null, sessionId, result: "rejected", reason: "writer-lock", snapshot: null });
			return { ok: true, skipped: "writer-lock", lock: { ...L, who } };
		}
		if (L.state === "unreadable") {
			appendOplog(sessionId, { op: "PUT", owner: "system", cardId: null, slotId: null, sessionId, result: "rejected", reason: `writer-lock-unreadable:${String(L.reason ?? "")}`, snapshot: null });
			// 面不可读 ⇒ **照写**（fail-open；口径：阻断 = 永久停写，比一次盲窗更坏）＋ ① 留痕 ⇒ **不静默**
		} else if (L.state === "stale") {
			appendOplog(sessionId, { op: "PUT", owner: "system", cardId: null, slotId: null, sessionId, result: "ok", reason: `stale-lock:pid=${L.pid ?? "unknown"}/age=${L.ageMs}ms`, snapshot: null });
			// 陈旧锁 ⇒ **照写**（**不得永久停写**）；`result:"ok"` ⇒ **不进告警卡**（只作可 grep 的信息痕）
		}
	}
	// 以下为原实现（原子写 tmp → rename；0600；永不 throw）
	const file = indexFile(sessionId);
	try {
		mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
		const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
		writeFileSync(tmp, `${JSON.stringify(idx, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
		renameSync(tmp, file);
		return { ok: true };
	} catch (err) {
		return { ok: false, reason: `index-io:${String(err?.message ?? err)}` };
	}
}

/* ------------------------------------------------------------------ 导出面（设计稿 §3 的 5 项） */

/**
 * **唯一写入口**（obs3S7 段W-2a 件B）：读分片 → **判身份 / 定 `op`** → **写①** → 写分片 → 写②。永不 throw。
 *
 * 身份与 `op`（计划 v5 §3.5 三条硬口径）：
 *   · `entry.cardId` 合法 ⇒ **按 `cardId` 匹配**（命中 ⇒ `PUT` 原地更新、**忽略** `rev`/`mode`；未命中 ⇒ `POST`）；
 *   · 无 `cardId` / 显式 `null` ⇒ **逐字走旧路径**（`decideRevMode` 一字不改；命中旧三元组 ⇒ `PUT`，否则 `POST`）。
 * `occ` = **store 侧生效三元组**（`#53` 教训：日志与分片两处 `rev` 不等 ⇒ 必须在此给出单一权威解释）。
 * 失败语义：**① 失败 ⇒ 分片不写、② 不写**；分片写失败 ⇒ **追加**一条 `rejected` ① 行更正（① 只增、绝不改写）。
 */
async function commit({ entry, owner = null, slotId = null, truncated = false }) {
	const kit = await loadKit();
	if (!kit) return { ok: false, reason: "banner-kit" };
	if (!sqliteMode()) return { ok: false, reason: storageDegradedReason() };
	try {
		const st = ensureStorage();
		const sessionId = entry.sessionId;
		const key = safeSessionId(sessionId);
		const cur = readShardDb(kit, sessionId);
		const hasCardId = typeof entry.cardId === "string";
		let adoptedOcc = null;
		let baseEntries = cur.entries;
		if (hasCardId && adoptEnabled()) {
			const t = findLegacyTwins(cur.entries, { kind: entry.kind, owner: owner ?? (typeof entry.source === "string" ? entry.source : null), ctxKey: entry.ctxKey });
			if (t.ok === true && t.hits.length === 1) {
				const twin = t.hits[0].entry;
				baseEntries = cur.entries.slice();
				baseEntries[t.hits[0].index] = { ...entry };
				adoptedOcc = `${String(twin.kind)}@rev${String(twin.rev)}/${String(twin.mode ?? "start")}`;
			}
		}
		const existed = hasCardId
			? (adoptedOcc !== null ? true : cur.entries.some((e) => e.cardId === entry.cardId))
			: cur.entries.some((e) => e.kind === entry.kind && e.rev === entry.rev && (e.mode ?? "start") === (entry.mode ?? "start"));
		const op = existed ? "PUT" : "POST";
		const dec = hasCardId
			? { mode: entry.mode, rev: entry.rev }
			: (entry.mode === "replace" ? kit.decideRevMode(cur.entries, { kind: entry.kind, replace: true }) : { mode: "start", rev: entry.rev });
		const finalEntry = { ...entry, mode: dec.mode, rev: dec.rev };
		const merged = kit.mergeEntries(baseEntries, finalEntry, { maxEntries: MAX_ENTRIES });
		const base = {
			op,
			owner: typeof owner === "string" ? owner : (typeof entry.source === "string" ? entry.source : null),
			cardId: hasCardId ? entry.cardId : null,
			slotId,
			sessionId: sessionId === undefined ? null : sessionId,
			occ: { kind: finalEntry.kind, rev: finalEntry.rev, mode: finalEntry.mode, at: Number.isFinite(finalEntry.at) ? finalEntry.at : null },
		};
		const rows = slotsFor(sessionId);
		const rowStats = rowStatsFor(sessionId);
		const idx = buildIndex(sessionId, merged.entries, rows, rowStats);
		const txRes = st.store.tx((h) => {
			const seq = _appendOplogRecordTx(h, sessionId, { ...base, result: "ok", reason: adoptedOcc ? `adopt-legacy:${adoptedOcc}` : null, snapshot: finalEntry });
			_writeEntriesTx(h, key, merged.entries);
			_upsertIndexTx(h, key, idx);
			_refreshRollup(h, key);
			return { seq };
		});
		if (!txRes.ok) return { ok: false, reason: `commit-failed:${txRes.error}` };
		return {
			ok: true, mode: dec.mode, rev: dec.rev, evicted: merged.evicted, truncated,
			dropped: cur.dropped, rebuilt: cur.rebuilt === true, op, seq: txRes.value.seq,
			cardId: hasCardId ? entry.cardId : null,
		};
	} catch (err) {
		return { ok: false, reason: `commit-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * 追加 / 原地替换一条 entry（**store 是唯一写者**）。
 *   · `cardId` 合法 ⇒ `cardId` 幂等（`PUT` 原地更新；见 `commit`）；
 *   · `raw.mode === "replace"` ⇒ 走 `decideRevMode`（同 kind 的 rev 语义，逐值等价旧 `notice/banner-replace`）；
 *   · 其余 ⇒ `start` + `rev = raw.rev ?? 0`；
 *   · 合并用 `mergeEntries`（同 `(kind,rev,mode)` 幂等覆盖，超 2000 按 `at` 淘汰最旧）。
 *   · 校验失败 ⇒ **写入类错误**：① 记一条 `rejected`（**不降级、不静默**）+ 原样返回原因给生产者。
 * @returns `{ok:true, mode, rev, evicted, truncated, dropped, rebuilt, op, seq, cardId?}` | `{ok:false, reason}`
 */
export async function appendEntry(raw) {
	try {
		if (!sqliteMode()) return { ok: false, reason: storageDegradedReason() };
		const kit = await loadKit();
		if (!kit) return { ok: false, reason: "banner-kit" }; // 缺共享库 ⇒ store 整体禁用（不半开）
		const v = kit.validateEntry(raw);
		if (!v.ok) {
			const sid = raw && typeof raw === "object" && !Array.isArray(raw) && (raw.sessionId === null || typeof raw.sessionId === "string") ? raw.sessionId : null;
			appendOplog(sid, {
				op: "POST", owner: raw && typeof raw.source === "string" ? raw.source : null, cardId: null, slotId: null,
				sessionId: sid, result: "rejected", reason: `${v.reason}${v.key ? `:${v.key}` : ""}`, occ: null,
				// ★段2 `B6`：**被拒载荷整份原样留痕**（与下面 gate 分支同口径：`#A69` 裁决②"不脱敏、可事后重放复现"）
				//   —— 此前写死 `null` ⇒ 该档拒收**不可重放**（判"点名"只到 reason，无法复原违规载荷）。
				snapshot: (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : null
			});
			return { ok: false, reason: `bad-entry:${v.reason}${v.key ? `:${v.key}` : ""}` };
		}
		// ★★ **`T-G` 入口校验（2026-09-21 obs3S7 批 2 件①；`#A69` 派件 ＋ `#A71` 裁决一/四）** ——
		//   **放行 ⟺ (位置键 4 任一合法声明 ∧ 能解析到真实行) ∨ (`kind` ∈ {`compat`}) ∨ (族 ∈ 结构性无行申报)**
		//   的**宽松版**：`(ii)` 形状合法但"行此刻尚未存在" ⇒ **放行 ＋ 如实未定位**（`N67`：卡写入早于其命令行 ≈102ms
		//   ⇒ 严判会**灾难性误拒**全部命令类卡）。**拒收面 = 形状不合法 ＋ 位置键全缺且族未申报 ＋
		//   显式 `anchorSeq` 指「水位已越过仍不存在」的行（2026-12-07 起；未决锚 < 水位改为放行＋如实未定位）**。
		//   **拒 ⇒ ① 记「拒绝 ＋ 请求内容」整份原样（不脱敏、须可事后重放复现）＋ `rejectedByReason` 告警面（owner 非空即可见）**。
		//   ★ 2026-12-07：行事实与**水位**经 `slotFaceFor()` 单一取口读取 ⇒ 显式 `anchorSeq` 按水位判
		//     「未决锚 ⇒ poskey-defer 放行」「假锚/旧锚（≤ 水位） ⇒ 仍拒」（详见 `gateVerdict()` 头注）。
		const rowFace = slotFaceFor(v.entry.sessionId);
		const gv = gateVerdict(v.entry, rowResolvers(rowFace.rows), { observedSeq: rowFace.observedSeq });
		if (gv.reject === true) {
			appendOplog(v.entry.sessionId, {
				op: "POST", owner: typeof v.entry.source === "string" ? v.entry.source : null, cardId: null, slotId: null,
				sessionId: v.entry.sessionId, result: "rejected", reason: gv.code, occ: null,
				// `#A69` 裁决②（用户批复原话：「日志不脱敏 但是一定要保证完整 可以事后读取后重放复现问题」）
				//   ⇒ **整份原样**（`v.entry` 已归一化 `mode`/`rev`/`cardId` ⇒ 与真正要落的载荷逐字一致）＋ `gatedKeys` 便于 grep。
				snapshot: v.entry, gatedKeys: gv.declared
			});
			return { ok: false, reason: `gate:${gv.code}` };
		}
		return await commit({ entry: v.entry, owner: v.entry.source, truncated: v.truncated === true });
	} catch (err) {
		return { ok: false, reason: `append-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * 删除**自己的**卡（设计稿 §3 `DELETE`）：① 记一条**含被删内容**的 DELETE（⇒ 可重建）；owner 不符 ⇒ 拒绝。
 * 2a-1 无外部调用方（端点 / 工具在 2a-2），本函数供判据 7 与后续批次使用。
 */
export async function deleteCard({ sessionId = null, cardId, owner } = {}) {
	try {
		const kit = await loadKit();
		if (!kit) return { ok: false, reason: "banner-kit" };
		if (!sqliteMode()) return { ok: false, reason: storageDegradedReason() };
		if (typeof cardId !== "string" || !cardId) return { ok: false, reason: "bad-argument" };
		const st = ensureStorage();
		const key = safeSessionId(sessionId);
		const sid = sessionId === undefined ? null : sessionId;
		const cur = readShardDb(kit, sessionId);
		const i = cur.entries.findIndex((e) => e.cardId === cardId);
		const mkRec = (result, reason, snapshot) => ({
			op: "DELETE", owner: owner ?? null, cardId, slotId: null, sessionId: sid, result, reason,
			occ: snapshot ? { kind: snapshot.kind ?? null, rev: snapshot.rev ?? 0, mode: snapshot.mode ?? "start", at: Number.isFinite(snapshot.at) ? snapshot.at : null } : null,
			snapshot,
		});
		if (i < 0) {
			const w = appendOplog(sessionId, mkRec("rejected", "not_found", null));
			return w.ok ? { ok: false, reason: "not_found" } : { ok: false, reason: w.reason };
		}
		const victim = cur.entries[i];
		if (owner !== undefined && victim.source !== owner) {
			const w = appendOplog(sessionId, mkRec("rejected", "owner-mismatch", victim));
			return w.ok ? { ok: false, reason: "owner-mismatch" } : { ok: false, reason: w.reason };
		}
		const rest = cur.entries.filter((_, k) => k !== i);
		const rows = slotsFor(sessionId);
		const rowStats = rowStatsFor(sessionId);
		const idx = buildIndex(sessionId, rest, rows, rowStats);
		const txRes = st.store.tx((h) => {
			const seq = _appendOplogRecordTx(h, sessionId, mkRec("ok", null, victim));
			_writeEntriesTx(h, key, rest);
			_upsertIndexTx(h, key, idx);
			_refreshRollup(h, key);
			return { seq };
		});
		if (!txRes.ok) return { ok: false, reason: `delete-failed:${txRes.error}` };
		return { ok: true, removed: cardId, seq: txRes.value.seq };
	} catch (err) {
		return { ok: false, reason: `delete-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * 记一条 **渲染结果**（设计稿 §2.2 / §11；obs3S7 段W-2a **T2-a 件C**）：
 *   **只进 ①**（渲染不是写操作 ⇒ **不改分片、不改 ②**）；**同步**返回（读通道端点要求同步 handler）。
 * ★ **四字段语义（T10 定因，`log/obs3-s7/w2b-t10-verdicts.md`；`#A233` 一 更正后定稿）**：
 *   · `expect` = A 侧**本窗口应渲染数**（模型口径 = `keys.length − pending`，**不查 DOM**）；
 *   · `actual` = `expect − unplaced`；· `unplaced` = A 侧未定位键数 ⇒ **`unplaced>0 ⇒ expect≠actual ⇒ result:"mismatch"`（经 `actual` 间接参与判定）**；
 *   · **`cards` = "尾锚点这一个节点"下的卡数（逐锚点诊断口径）—— 不是面板卡数**（观测时勿据此判面板缺失；DOM 口径字段另立名 `cardsPanel`）。
 * @returns `{ok:true, seq, result}`；`result = (expect === actual) ? "ok" : "mismatch"`
 */
/** T11 看门狗阈值（**只观测**；provisional，按 T11(iv)/心跳静默读数复核 —— `#C5` 只观测、不上屏、不降级） */
export const RENDER_STALE_MS = 120000;
/** 每会话"上一次 RENDER 上报时刻 + 判别位"（**内存**；B 侧不落额外状态文件） */
const renderWatch = new Map();

export function recordRender({ sessionId = null, expect = null, actual = null, unplaced = null, unplacedRenderable = null, window = null, cards = null, cardsPanel = null, counters = null, visible = null, kindPanel = null, kindFolded = null, kindUnshown = null, bottom = null } = {}) {
	try {
		const num = (v) => (Number.isFinite(v) ? v : null);
		const e = num(expect), a = num(actual);
		const result = e !== null && a !== null && e === a ? "ok" : "mismatch";
		// ★ T11：`cardsPanel`（DOM 口径）/`visible`（判别位）**只增键、缺省 `null`**；**不参与 `result`**（`#C5` 只观测）
		const cp = num(cardsPanel);
		const vis = visible === true ? true : (visible === false ? false : null);
		const rec = {
			op: "RENDER", owner: "system", cardId: null, slotId: null, sessionId,
			result, reason: result === "ok" ? null : `expect=${e} actual=${a}`,
			occ: null, snapshot: null,
			expect: e, actual: a, unplaced: num(unplaced), cards: num(cards),
			window: window && typeof window === "object" ? { from: num(window.from), to: num(window.to) } : null
		};
		// ★ **缺省 = 不写键**（而非写 `null`）：老客户端（不带这两键）⇒ ① 记录与装前**逐字一致**（判据 T11a）
		if (cp !== null) rec.cardsPanel = cp;
		if (vis !== null) rec.visible = vis;
		// ★★ 批16（`#78`；用户裁「以可渲染为准、服务端同批跟」）：**只增一个键** `unplacedRenderable`
		//   ＝ A 侧算出的"**实际可渲染**的未定位张数"（唯一判据 `nsCardDropped()` 在客户端只算一次）。
		//   · 与 `unplaced`（对齐口径）**并存且不同义**：后者**保持原样**供 B 侧对账（`只登记不判改`）；
		//   · **缺省（老客户端 / 无有限数）⇒ 不写键** ⇒ 下游全部**回退老口径**（同 `cardsPanel`/`visible` 的 T11 口径）；
		//   · **不参与 `result`**（`result` 仍由 `expect/actual` 定，`actual` 仍由对齐口径派生）⇒ 本键**只影响上屏口径**。
		const unr = num(unplacedRenderable);
		if (unr !== null) rec.unplacedRenderable = unr;
		// ★ `T-E′` 前半（2026-09-21 obs3S7 `#A57`）：**只增一个键** `counters` = A 侧四个定位计数
		//   （`pending`/`pendingNoNode`/`slotIdHit`/`newRulesPending`，全为有限数才收）；**缺省 ⇒ 不写键**
		//   （老客户端 ⇒ ① 记录与装前逐字一致，同 `cardsPanel`/`visible` 的 T11 口径）；**不参与 `result`**（只观测）。
		const ctr = counters && typeof counters === "object" && !Array.isArray(counters) ? counters : null;
		const ctrOut = ctr ? { pending: num(ctr.pending), pendingNoNode: num(ctr.pendingNoNode), slotIdHit: num(ctr.slotIdHit), newRulesPending: num(ctr.newRulesPending) } : null;
		if (ctrOut) rec.counters = ctrOut;
		// ★ 批4 `#37`（范围「乙」；沿 `T11`/`T-E′` **同一口径**）：**只增三个键**
		//   · `kindPanel` = 按 `data-family` 分桶的**面板内可见卡数**（`{n, ids[], noId, idsTruncated?}`）
		//   · `kindFolded` = **折叠成因**分因（不算缺陷）｜`kindUnshown` = **真缺**（**会计红的告警信号**）
		//   **缺省（老客户端 / 补发无值 / 结构非法 / 无有限数）⇒ 键一个都不写** ⇒ ① 记录与装前**逐字一致**（判据 A6）；
		//   **不参与 `result`**、不上屏、不降级（`#C5` 只观测）。
		//   ★ **store 侧不复制白名单**（白名单单一来源在 `client.js` 的 `NOTICE_FAMILY_KINDS`；`ENV §一.6②` 禁两处各写一份）
		//     ⇒ 此处**只做结构校验**（形状 / 有限数 / 字符串 id），**不做 kind 白名单**。
		const kpIn = kindPanel && typeof kindPanel === "object" && !Array.isArray(kindPanel) ? kindPanel : null;
		let kpOut = null;
		if (kpIn) {
			kpOut = {};
			for (const k of Object.keys(kpIn)) {
				const v = kpIn[k];
				if (!v || typeof v !== "object" || Array.isArray(v)) continue;
				const nn = num(v.n);
				if (nn === null) continue;
				const ids = Array.isArray(v.ids) ? v.ids.filter((x) => typeof x === "string") : [];
				const noId = num(v.noId);
				const o1 = { n: nn, ids, noId: noId === null ? 0 : noId };
				if (v.idsTruncated === true) o1.idsTruncated = true;   /* 只在真截断时写键（未截断 ⇒ 缺省 ⇒ 不写） */
				kpOut[k] = o1;
			}
			if (Object.keys(kpOut).length === 0) kpOut = null;   /* 全非法 ⇒ 等于缺省 ⇒ 不写键 */
		}
		/** 分因映射（`{kind: 有限数}`）；非对象 / 非有限数 ⇒ 逐项剔除；全空 ⇒ `null`（＝缺省） */
		const kindNumMap = (src) => {
			const raw = src && typeof src === "object" && !Array.isArray(src) ? src : null;
			if (!raw) return null;
			const out = {};
			for (const k of Object.keys(raw)) { const nn = num(raw[k]); if (nn !== null) out[k] = nn; }
			return Object.keys(out).length ? out : null;
		};
		const kfOut = kindNumMap(kindFolded);
		const kuOut = kindNumMap(kindUnshown);
		if (kpOut) rec.kindPanel = kpOut;
		if (kfOut) rec.kindFolded = kfOut;
		if (kuOut) rec.kindUnshown = kuOut;
		// ★ 0.11.23（P3e 遥测；承 `#A63` ① / 批4 `#37` / 批16 `#78` 的"同批补链"教训）：**只增一个键** `bottom`
		//   ＝ 客户端底部浮层/spacer/补滚诊断快照（`{mode, overlayTop, overlayH, nativePad, spacerH, nudges,
		//   resizeNudges, mountNudges, revealRetry, lastNeed, lastCardId, ancestorClip[]}`）。
		//   · **缺省（老客户端 / debug 位关 / 结构非法 / 超 1KB）⇒ 不写键** ⇒ ① 记录与装前逐字一致；
		//   · **不参与 `result`**、不上屏、不降级（只观测）；`ancestorClip` 最多 3 项、逐项只留白名单字段。
		const bIn = bottom && typeof bottom === "object" && !Array.isArray(bottom) ? bottom : null;
		if (bIn) {
			const bn = (v) => (Number.isFinite(v) ? Math.round(v) : null);
			const bOut = {
				mode: typeof bIn.mode === "string" ? bIn.mode.slice(0, 12) : "scan",
				overlayTop: bn(bIn.overlayTop), overlayH: bn(bIn.overlayH), nativePad: bn(bIn.nativePad), spacerH: bn(bIn.spacerH),
				nudges: bn(bIn.nudges), resizeNudges: bn(bIn.resizeNudges), mountNudges: bn(bIn.mountNudges), revealRetry: bn(bIn.revealRetry),
				lastNeed: bn(bIn.lastNeed), lastCardId: typeof bIn.lastCardId === "string" ? bIn.lastCardId.slice(0, 48) : null,
				ancestorClip: null
			};
			const acIn = Array.isArray(bIn.ancestorClip) ? bIn.ancestorClip.slice(0, 3) : [];
			if (acIn.length) {
				const ac = [];
				for (const a of acIn) {
					if (!a || typeof a !== "object" || Array.isArray(a)) continue;
					const rr = a.rect && typeof a.rect === "object" ? a.rect : {};
					ac.push({ tag: String(a.tag || "").slice(0, 12), cls: String(a.cls || "").slice(0, 40), rect: { top: bn(rr.top), bottom: bn(rr.bottom), h: bn(rr.h) }, ch: bn(a.ch), ov: String(a.ov || "").slice(0, 12) });
				}
				bOut.ancestorClip = ac.length ? ac : null;
			}
			// ★0.11.33（P3q）：**放行 `overlap` 子键**（P3p 现场：客户端已把重叠遥测嵌进 bottom，旧白名单按固定 12 键
			//   重建 ⇒ bottom.overlap 被丢弃、遥测落库 FAIL）。只增子键、只观测：类型不对 ⇒ 忽略（缺省不写键）；
			//   pairs ≤2、host ≤1、stack ≤6、字段截断（id/kind/flow ≤48、otherTag/otherCls ≤32）；
			//   ★0.11.34（P3r）：组装完 bOut（含 overlap）后**总长硬限 1024B** —— 依次删 overlap.stack 尾部、host 尾部、
			//   pairs 尾部，最后 delete bOut.overlap；仍不 throw、不参与 result、不上屏、不降级。
			//   ★0.11.51（P4j）：放行 `fold` 子键（queue 卡折叠判定遥测，数组 ≤3 项、每项 ≤80B）；保留优先级最高：
			//   裁剪顺序里 fold 最后才删（overlap 全裁完仍超限才删 fold）。
			const ovIn = bIn.overlap && typeof bIn.overlap === "object" && !Array.isArray(bIn.overlap) ? bIn.overlap : null;
			if (ovIn) {
				const s48 = (v) => (typeof v === "string" ? v.slice(0, 48) : null);
				const s32 = (v) => (typeof v === "string" ? v.slice(0, 32) : null);
				const ov = { overlapAt: bn(ovIn.overlapAt), cards: bn(ovIn.cards), pairs: [], host: [], stack: [] };
				const metaOf = (m) => {
					if (!m || typeof m !== "object" || Array.isArray(m)) return null;
					const r = m.rect && typeof m.rect === "object" && !Array.isArray(m.rect) ? m.rect : {};
					return { id: s48(m.id), kind: s32(m.kind), routed: s32(m.routed), turn: s32(m.turn), anchor: s48(m.anchor), rect: { top: bn(r.top), left: bn(r.left), w: bn(r.w), h: bn(r.h) } };
				};
				const pairsIn = Array.isArray(ovIn.pairs) ? ovIn.pairs.slice(0, 2) : [];
				for (const p of pairsIn) {
					if (!p || typeof p !== "object" || Array.isArray(p)) continue;
					const a = metaOf(p.a), b = metaOf(p.b);
					if (!a || !b) continue;
					ov.pairs.push({ a, b, area: bn(p.area) });
				}
				const hostIn = Array.isArray(ovIn.host) ? ovIn.host.slice(0, 1) : [];
				for (const h of hostIn) {
					if (!h || typeof h !== "object" || Array.isArray(h)) continue;
					ov.host.push({ cardId: s48(h.cardId), otherTag: s32(h.otherTag), otherCls: s32(h.otherCls), area: bn(h.area) });
				}
				const stackIn = Array.isArray(ovIn.stack) ? ovIn.stack.slice(0, 6) : [];
				for (const st of stackIn) {
					if (!st || typeof st !== "object" || Array.isArray(st)) continue;
					ov.stack.push({ id: s48(st.id), kind: s32(st.kind), pos: s32(st.pos), z: s32(st.z), tf: s32(st.tf), flow: s48(st.flow), node: s48(st.node) });
				}
				bOut.overlap = ov;
			}
			let okSize = false;
			try {
				/* ★0.11.51（P4j）：fold 白名单（数组 ≤3、每项白名单字段、每项 ≤80B、总 3×80B 内）。 */
				const fIn = Array.isArray(bIn.fold) ? bIn.fold.slice(0, 3) : [];
				const fOut = [];
				for (const f of fIn) {
					if (!f || typeof f !== "object" || Array.isArray(f)) continue;
					const s8 = (v) => (typeof v === "string" ? v.slice(0, 8) : null);
					const s24 = (v) => (typeof v === "string" ? v.slice(0, 24) : null);
					const num = (v) => (Number.isFinite(v) ? Math.round(v) : null);
					const item = { cardId: s8(f.cardId), routed: s8(f.routed), turn: num(f.turn), seq: s8(f.seq), state: s8(f.state), reason: (typeof f.reason === "string" ? f.reason.slice(0, 16) : null), rowKey: s24(f.rowKey) };
					try { if (JSON.stringify(item).length <= 80) fOut.push(item); } catch { /* 单项超限 ⇒ 丢弃该项 */ }
				}
				if (fOut.length) bOut.fold = fOut;
				/* ★0.11.34（P3r）**总长硬限**：>1024 时依次删 overlap.stack 尾、host 尾、pairs 尾，再删 overlap，
				   **fold 最后才删**（保留优先级最高）；绝不 throw、不参与 result、不上屏、不降级。 */
				let js = JSON.stringify(bOut);
				while (js.length > 1024) {
					if (bOut.overlap && Array.isArray(bOut.overlap.stack) && bOut.overlap.stack.length > 0) bOut.overlap.stack.pop();
					else if (bOut.overlap && Array.isArray(bOut.overlap.host) && bOut.overlap.host.length > 0) bOut.overlap.host.pop();
					else if (bOut.overlap && Array.isArray(bOut.overlap.pairs) && bOut.overlap.pairs.length > 0) bOut.overlap.pairs.pop();
					else if (bOut.overlap) delete bOut.overlap;
					else if (bOut.fold && bOut.fold.length > 0) bOut.fold.pop();
					else break;
					js = JSON.stringify(bOut);
				}
				okSize = js.length <= 1024;
			} catch { okSize = false; }
			if (okSize) rec.bottom = bOut;
		}
		const o = appendOplog(sessionId, rec);
		if (!o.ok) return { ok: false, reason: o.reason };
		// ★ T11 心跳看门狗（**只观测、不上屏、不降级**）：**仅当本次 `visible === true`** 且"距上一次上报"超阈值 ⇒
		//   记一条 ① 痕 `reason:"render-stale:<gap>ms"`（`op:"PUT"`/`result:"ok"` ⇒ **不进告警卡、不降级**）；
		//   **判别位缺失（`visible === null`）⇒ 不判**（防把"用户切走/后台标签"报成故障）。
		//   ★ **`#A248` 四（判别位收紧）**：**还要求上一次上报也是 `visible === true`** —— 否则"用户切到别的会话
		//   （A 侧卸载 ⇒ 不再上报）→ 过阈值后切回（首报 `visible:true`）"会被读成"可见却静默" ⇒ **误报**
		//   （实测：仲裁会话 3 条 ＋ 执行会话 3 条，gap 153–551s）。A 侧已在卸载时补发一次 `visible:false`
		//   ⇒ 本条件与它配套 = 只有"**面板挂载中**却停止上报"才判 `render-stale`。
		const nowMs = Date.now();
		const prev = renderWatch.get(sessionId) || null;
		renderWatch.set(sessionId, { at: nowMs, visible: vis });
		if (prev && prev.visible === true && vis === true && Number.isFinite(prev.at) && (nowMs - prev.at) > RENDER_STALE_MS) {
			appendOplog(sessionId, { op: "PUT", owner: "system", cardId: null, slotId: null, sessionId, result: "ok", reason: `render-stale:${Math.round(nowMs - prev.at)}ms`, occ: null, snapshot: null });
		}
		return { ok: true, seq: o.seq, result };
	} catch (err) {
		return { ok: false, reason: `render-report-failed:${String(err?.message ?? err)}` };
	}
}

/** 读 ①（只读；坏行**丢弃并计数**、永不 throw） */
export function readOplog(sessionId) {
	const st = ensureStorage();
	if (st.state !== "sqlite") return readOplogLegacy(sessionId);
	const key = safeSessionId(sessionId);
	const r = st.store.all("SELECT payload FROM oplog_events WHERE session_id = ? ORDER BY ord", [key]);
	if (!r.ok) return { ok: true, records: [], badLines: 0, file: st.dbFile, error: r.error };
	const records = [];
	for (const row of r.rows) {
		try {
			const o = JSON.parse(row.payload);
			if (o && typeof o === "object" && !Array.isArray(o)) records.push(o);
		} catch { /* ignore */ }
	}
	const m = st.store.get("SELECT oplog_bad_lines FROM session_rollup WHERE session_id = ?", [key]);
	const badLines = m.ok && m.row ? Number(m.row.oplog_bad_lines) || 0 : 0;
	return { ok: true, records, badLines, file: st.dbFile };
}

function readOplogLegacy(sessionId) {
	const file = oplogFile(sessionId);
	let text = "";
	try { text = readFileSync(file, "utf8"); } catch { return { ok: true, records: [], badLines: 0, file }; }
	const records = [];
	let badLines = 0;
	for (const line of text.split("\n")) {
		if (!line.trim()) continue;
		try {
			const o = JSON.parse(line);
			if (o && typeof o === "object" && !Array.isArray(o)) records.push(o);
			else badLines++;
		} catch { badLines++; }
	}
	return { ok: true, records, badLines, file };
}

/** 读 ②（只读；永不 throw） */
export function readIndex(sessionId) {
	const st = ensureStorage();
	if (st.state !== "sqlite") return readIndexLegacy(sessionId);
	const key = safeSessionId(sessionId);
	const r = st.store.get("SELECT payload FROM session_index WHERE session_id = ?", [key]);
	if (!r.ok) return { ok: false, reason: `index-read:${r.error}`, index: null, file: st.dbFile };
	if (!r.row) return { ok: false, reason: "index-missing", index: null, file: st.dbFile };
	try {
		return { ok: true, index: JSON.parse(r.row.payload), file: st.dbFile };
	} catch (err) {
		return { ok: false, reason: `index-read:${String(err?.message ?? err)}`, index: null, file: st.dbFile };
	}
}

function readIndexLegacy(sessionId) {
	const file = indexFile(sessionId);
	try {
		return { ok: true, index: JSON.parse(readFileSync(file, "utf8")), file };
	} catch (err) {
		return { ok: false, reason: `index-read:${String(err?.message ?? err)}`, index: null, file };
	}
}

/* ================================================================== obs3S7 段W-2b `(a)(b)`
 * 状态卡（告警 `alert` / 错误 `degrade` / 会话级 `session`）＋ 观测七项上屏读数（**读通道，同步**）。
 * ★ 口径（设计稿 §1–§3；`#A229` 五 已裁）：
 *   · **只在读通道加一个键 `stateCards`**（`banner-kit` 载荷键集 = 冻结面 ⇒ **不动**）；
 *   · **同源铁律**：卡里的每个数都取自**写盘面**（② `index/<sid>.json` 的 `counters` ＋ ①
 *     `oplog/<sid>.jsonl` 的 `rejected`/`RENDER` 序列）⇒ 与面板读数**同一份**（判据 5 可逐项对撞）；
 *   · **降级面只含行 1/2**（`unplaced` / `expect≠actual`）；行 3–8 **不降级**（只出告警卡）；
 *   · **任何计数都不触发自动回滚**；`#C5` **只观测**；
 *   · **去重不掩盖**：视觉合一条 + `count:N`，而 ① **仍是 N 条**（`count` = ① 中同因条数 ⇒ 改 ① 必变）。
 */
const GLOBAL_TTL_MS = 60000;

/** 全局聚合（设计稿 §3.3 成本护栏）：**只读各会话 ② 的 `counters`，不读 `cards`**；**60s TTL 缓存**
 *  ★ A85：另加**脏标记** —— 写路径只 `globalCountersDirty = true`，不再立即 `computeGlobalCounters()`；
 *  取数时"脏 或 TTL 到期 或 未建"才重算一次（延迟有界 ≤60s）。显式实时入口 `refreshGlobalCounters()`。 */
let globalCountersCache = { at: 0, value: null };
let globalCountersDirty = true;

/**
 * ★ **`#A263` S3**：某会话的**窗口口径** `unplaced` = ① **末条 `RENDER`** 的 `unplaced`（A 侧"本窗口未定位键数"）。
 *   与 `#A253` 一(b) 的降级门同源（窗口外历史卡既不渲染、也不计 `unplaced`）。
 *   **末条 `RENDER` 不可得**（oplog 不可读 / 无 `RENDER` 记录 / 值非有限）⇒ 返回 `null` ⇒ 调用方**如实回退**盘上累计值。
 *   实现：整读 oplog 后**自尾向头**扫（命中即返回），坏行跳过；oplog 总量级 ≈1.3 MB / 23 会话（TTL 60s 内至多一轮）。
 * @param {string} sessionId
 * @returns {number|null}
 */
/** 异常样本**有界**收集（≤6 条；owner ＋ 族/码）——供 A 侧"点名插件名"；**不做全量明细**（体积/脱敏两面）。 */
function pushAnomalySample(out, cls, owner, family) {
	try {
		const arr = out.anomalySamples;
		if (!Array.isArray(arr) || arr.length >= 6) return;
		const key = `${cls}|${owner || "?"}|${family || "?"}`;
		if (arr.some((x) => x && x.key === key)) return;
		arr.push({ key, cls, owner: owner || null, family: family || null });
	} catch { /* 忽略 */ }
}

/**
 * 取某会话 `oplog` 里**末条** `RENDER` 的某个数值键（`#78` 起两用：`unplaced`＝对齐口径／
 * `unplacedRenderable`＝可渲染口径）。
 * ★ 关键：**逐键独立回溯**（不能"取末条 RENDER 再读键"） —— 老客户端/补发路径写出的 `RENDER` 可能**不带**
 *   新键，若只读末条就会把"上一条带该键的真实读数"丢掉、进而回退成老口径（时序型假阴）。
 * @returns {number|null}
 */
function lastRenderNum(sessionId, key) {
	try {
		const lines = readFileSync(oplogFile(sessionId), "utf8").split("\n");
		for (let i = lines.length - 1; i >= 0; i--) {
			const line = lines[i];
			if (!line || line.indexOf("RENDER") === -1) continue;
			try {
				const o = JSON.parse(line);
				if (o && o.op === "RENDER" && Number.isFinite(o[key])) return o[key];
			} catch { /* 坏行 ⇒ 跳过（与 readOplog 的 badLines 口径一致） */ }
		}
		return null;
	} catch { return null; }
}
function lastRenderUnplaced(sessionId) { return lastRenderNum(sessionId, "unplaced"); }
/** ★批16（`#78`）：**上屏唯一口径** ＝ "可渲染未定位张数"（客户端 `nsUnplacedRenderable()` 算出、随 `RENDER` 落盘）。 */
function lastRenderUnplacedRenderable(sessionId) { return lastRenderNum(sessionId, "unplacedRenderable"); }
/**
 * ★批16（`#78`）：**会话级"未定位"上屏数的唯一取数口**（汇总卡那行 / 降级门 / 点名行 三处共用）。
 * 回退链（**逐级如实、绝不静默归零**）：① 末条 `RENDER.unplacedRenderable`（可渲染口径）
 * → ② 末条 `RENDER.unplaced`（老客户端：对齐口径，与装前逐字一致）→ ③ 盘上 `counters.unplaced`（服务端累计）。
 * @param {string} sessionId
 * @param {object|null} counters 该会话 `index/<sid>.json` 的 `counters`（不可得 ⇒ `null`）
 * @returns {number|null} 三级都取不到 ⇒ `null`（调用方如实 `null`，不编造 0）
 */
function unifiedUnplaced(sessionId, counters) {
	const st = ensureStorage();
	if (st.state === "sqlite") {
		const key = safeSessionId(sessionId);
		const r = st.store.get("SELECT * FROM session_rollup WHERE session_id = ?", [key]);
		if (!r.ok || !r.row) return computeUnifiedUnplaced({ unplacedRenderable: null, unplaced: null, renderAtMs: null, indexAtMs: null, counters: counters || {} });
		const row = r.row;
		return computeUnifiedUnplaced({
			unplacedRenderable: row.render_last_unplaced_renderable,
			unplaced: row.render_last_unplaced,
			renderAtMs: row.render_last_at_ms,
			indexAtMs: row.index_updated_at_ms,
			counters: Number(row.has_index) === 1 ? { unplaced: row.counters_unplaced } : {},
		});
	}
	const r = lastRenderUnplacedRenderable(sessionId);
	const u = lastRenderUnplaced(sessionId);
	const idxAt = indexUpdatedAtMs(sessionId);
	const rAt = lastRenderAtMs(sessionId);
	const stale = idxAt !== null && rAt !== null && idxAt > rAt;
	if (!stale) {
		if (Number.isFinite(r)) return r;
		if (Number.isFinite(u)) return u;
		return Number.isFinite(counters && counters.unplaced) ? counters.unplaced : null;
	}
	const a = Number.isFinite(r) ? r : (Number.isFinite(u) ? u : null);
	const b = Number.isFinite(counters && counters.unplaced) ? counters.unplaced : null;
	if (a === null) return b;
	if (b === null) return a;
	return Math.min(a, b);
}

/** 会话索引的 `updatedAt`（毫秒；不可得 ⇒ null） */
function indexUpdatedAtMs(sessionId) {
	try {
		const j = JSON.parse(readFileSync(indexFile(sessionId), "utf8"));
		const v = j && (j.updatedAt !== undefined ? j.updatedAt : j.at);
		const ms = typeof v === "number" ? v : Date.parse(String(v || ""));
		return Number.isFinite(ms) ? ms : null;
	} catch { return null; }
}

/** 末条 RENDER 的 `at`（毫秒；不可得 ⇒ null） */
function lastRenderAtMs(sessionId) {
	try {
		const lines = readFileSync(oplogFile(sessionId), "utf8").split("\n");
		for (let i = lines.length - 1; i >= 0; i--) {
			const line = lines[i];
			if (!line || line.indexOf("RENDER") === -1) continue;
			try {
				const o = JSON.parse(line);
				if (!o || o.op !== "RENDER") continue;
				const ms = Date.parse(String(o.at || ""));
				return Number.isFinite(ms) ? ms : null;
			} catch { /* 坏行跳过 */ }
		}
		return null;
	} catch { return null; }
}

/**
 * ★ `#A264` 点名小件：会话 id ⇒ **短号 8 位**（去 `session-` 前缀后取前 8；供全局行"点名"用；**不新增宿主能力键**）。
 * @param {string} id
 * @returns {string}
 */
function shortSid(id) {
	const s = String(id ?? "");
	return (s.startsWith("session-") ? s.slice(8) : s).slice(0, 8);
}

/** ★ `T-E′` 后半（2026-09-21 obs3S7 `#A60`；用户已裁 4 点）：会话末条 `RENDER` 的 `counters.pendingNoNode`
 *  （A 侧"已判落点但该行本页从未挂载"的如实计数）⇒ 跨会话聚合用；不可得 ⇒ `null`（**不编造 0**）。 */
function lastRenderPendingNoNode(sessionId) {
	try {
		const lines = readFileSync(oplogFile(sessionId), "utf8").split("\n");
		for (let i = lines.length - 1; i >= 0; i--) {
			const line = lines[i];
			if (!line || line.indexOf("RENDER") === -1) continue;
			try {
				const o = JSON.parse(line);
				if (o && o.op === "RENDER" && o.counters && Number.isFinite(o.counters.pendingNoNode)) return o.counters.pendingNoNode;
			} catch { /* 坏行 ⇒ 跳过 */ }
		}
		return null;
	} catch { return null; }
}

/** A119：确认基线（sid → {ackedSeq, at, note}）；只统计 seq 大于基线的拒收（不用时间窗）。 */
function rejectAcks() {
	try {
		const p = join(storeRoot(), "reject-acks.json");
		if (!existsSync(p)) return {};
		const j = JSON.parse(readFileSync(p, "utf8"));
		return j && typeof j === "object" && !Array.isArray(j) ? (j.sessions || j) : {};
	} catch { return {}; }
}
function ackedSeqOf(sessionId) {
	const a = rejectAcks()[sessionId];
	const v = a && (typeof a === "object" ? a.ackedSeq : a);
	return Number.isFinite(Number(v)) ? Number(v) : 0;
}

/** A117：读会话 oplog 尾部，汇总 emit 拒收（owner 非 system，且 seq 大于确认基线）；供「问题会话」判定点名用。 */
function rejectedTailOf(sessionId, maxBytes = 262144) {
	try {
		const p = join(storeRoot(), "oplog", `${sessionId}.jsonl`);
		if (!existsSync(p)) return { n: 0, top: [] };
		const st = statSync(p);
		const start = Math.max(0, st.size - maxBytes);
		const len = st.size - start;
		const fd = openSync(p, "r");
		const buf = Buffer.alloc(len);
		try { readSync(fd, buf, 0, len, start); } finally { closeSync(fd); }
		const m = new Map();
		let acked = 0;
		const ack = ackedSeqOf(sessionId);
		for (const line of buf.toString("utf8").split("\n")) {
			if (!line.trim()) continue;
			let r; try { r = JSON.parse(line); } catch { continue; }
			if (r?.result !== "rejected") continue;
			const owner = typeof r.owner === "string" && r.owner && r.owner !== "system" ? r.owner : null;
			if (!owner) continue;
			if (Number.isFinite(Number(r.seq)) && Number(r.seq) <= ack) { acked += 1; continue; }
			const reason = String(r.reason || r.code || "?");
			const k = `${owner}|${reason}`;
			m.set(k, (m.get(k) || 0) + 1);
		}
		const top = [...m.entries()].map(([k, count]) => { const i = k.indexOf("|"); return { owner: k.slice(0, i), reason: k.slice(i + 1), count }; })
			.sort((a, b) => b.count - a.count || a.owner.localeCompare(b.owner)).slice(0, 3);
		return { n: top.reduce((a, b) => a + b.count, 0), top, acked };
	} catch { return { n: 0, top: [], acked: 0 }; }
}

function computeGlobalCountersLegacy() {
	const out = { at: new Date().toISOString(), sessions: 0, cards: 0, placed: 0, unplaced: 0, sessionCards: 0, malformedSlots: 0, unknownRowTypes: 0, unreadable: 0,
		// ★ `#A264` 点名小件（**用户已定文案**）：**非零会话点名** = 短号 8 ＋ 两项值，**上限 3** ＋ 总数。
		//   口径：`problemSessions` = **全局**"有问题会话"数（`unplaced`〔窗口口径〕> 0 ∨ `unknownRowTypes`〔过滤后〕> 0）；
		//   `problemTop` = 按 `(unplaced + unknownRowTypes)` 降序（并列按 sid 升序）取**前 3**。
		//   ⚠️ 与"本会话"无关 —— `computeGlobalCounters` 是**会话无关**的全局量（60s TTL）⇒ 文案里"另有 N 个"取**全局计数**。
		problemSessions: 0, problemTop: [],
		// ★ `T-E′` 后半（`#A60`）：**卡位异常三类**（跨会话聚合；**全局只出一条**由 A 侧渲染）。
		//   口径 = **显式白名单**（三类；撤任一类 ⇒ 判据必红）：`no-anchor` / `anchor-mismatch`（② `unplaced[].reason`）
		//   ／ `rowless-unknown`（② `placeState === "session"` **且该族未申报 `rowless-structural`** ⇒ **真异常**）。
		//   ⚠️ **预期类不计**（窗口外历史卡 ⇒ 走 `pending`，且 PEND 行可隐藏；`台账 #34`）。
		// ★★ **`#A68` ② / 批 2 件②（2026-09-21）**：**`pending-no-node` 已移出异常面** ——
		//   依 `§三.18⑩①`：**未载入的历史 ⇒ 卡不渲染 ＋ 计入 `pending` ＝ 预期**（长会话常态）；
		//   若计入异常面，**长会话必被误报**（第 30 次部署实测本执行会话 25）⇒ 该信号与「健康 ⇒ 0」**不可两立**。
		//   ⇒ **保留为读数/日志**（① 末条 `RENDER.counters.pendingNoNode` 原样可读、可 grep），**只是不参与告警面**。
		//   ⇒ 「**健康 ⇒ 0**」**只判异常面**（本三项）；`rowlessDeclared` 仍为非异常读数。
		// ★`#A76`：官方全集来源与降级标记（**如实可查**；读不到 ⇒ degraded:true 且回落白名单判据）
		officialTypes: officialTypesState.n, officialTypesSource: officialTypesState.source,
		officialTypesVersion: officialTypesState.version, officialTypesDegraded: officialTypesState.degraded,
		anomalies: { "no-anchor": 0, "anchor-mismatch": 0, "rowless-unknown": 0 },
		anomalyTotal: 0, anomalySamples: [],
		// ★★ `#A68` ②（批 2 件②）：`pending-no-node` = **非异常读数**（预期类；移出告警面、**读数保留**）。
		pendingNoNode: 0,
		// ★A94：**范围四读数**（`row` 不计在此——`row` 的异常在 anomalies 里）＋ 兼容保留 `rowlessDeclared`
		//   （语义改为"声明为非行级的卡数" = levelSession + levelGlobal，供旧读者平滑）
		levelRow: 0, levelSession: 0, levelGlobal: 0, levelUndeclared: 0,
		rowlessDeclared: 0,
		// ★**批4 段A（2026-09-26 `#A313`；用户裁「剩下的 87 张 ＝ 历史数据 · 不告警 · 不修」）**：
		//   **历史存量**＝在**封闭清单**（`data/legacy-anomalies.json`；逐张身份 `(sid,owner,kind,at)`；**只减不增**）
		//   内的卡数 ⇒ **计入本读数、不计入 `anomalyTotal`**（`ENV §一.6②`："不告警"≠"抹掉"）。
		legacyHistoric: 0,
		// ★**批4 段A**：清单**总容量**（只读；供面板/探针与"逐张可查"对账；≠ 存量时即为"清单被改过"的信号）。
		legacyListTotal: legacyList().total,
		// ★ W10j 0.11.8：**未定位分栏**（历史遗留 vs 真异常）。只影响 problemSessions 点名与面板分栏读数，
		//   anomalyTotal / legacyHistoric / unplaced 口径均不变；历史遗留仍计 legacyHistoric 与读数，但不点名。
		legacyUnplaced: 0, realUnplaced: 0 };
	const problemList = [];
	let files = [];
	const dir = join(storeRoot(), "index");
	try { files = readdirSync(dir); } catch { return out; }
	for (const f of files) {
		// 只收**会话索引**：排除同族备份 / 临时文件。⚠️ **不得假定 id 前缀**（真会话 id 形如 `session-<uuid>`
		//   但任意 id 都可能出现 ⇒ 用"排除法"而不是"要求 `session-` 前缀"，否则会静默少数会话）。
		if (!f.endsWith(".json") || f.includes(".bak-") || f.includes(".tmp-")) continue;
		try {
			const j = JSON.parse(readFileSync(join(dir, f), "utf8"));
			const c = j && typeof j.counters === "object" && j.counters && !Array.isArray(j.counters) ? j.counters : null;
			if (!c) { out.unreadable += 1; continue; }
			out.sessions += 1;
			// ⚠️ `unplaced` **不在此累加**（`#A263` S3：改窗口口径，见下方 `lastRenderUnplaced`）；`cards`/`placed`/`sessionCards`/
			//    `malformedSlots` 仍按 `counters` 累加（语义 = 累计量，与窗口无关）。
			for (const k of ["cards", "placed", "sessionCards", "malformedSlots"]) {
				if (Number.isFinite(c[k])) out[k] += c[k];
			}
			// ★ `#A253` 一(c)：`unknownRowTypes` **必须与读通道同源过滤** —— 盘上 `index/<sid>.json` 的值对**自 #A247/#A252 后未重写**
			//   的会话是**陈旧未过滤值**（第 23 次部署实测：11 个非零会话之和 = 215376，逐会话全部满足"== 未过滤原始和"⇒ 陈旧型；
			//   写入路径本身**已过滤**，见 `buildIndex()` 的 `unknownRowTypes: rowUnknownTotal(rowStats)`）⇒ 全局聚合改从**行事实面**
			//   `slots/<sid>.json` 的 `stats` 现算（同一 `rowUnknownTotal`）。**真未知类型仍会计入并在全局行上屏**（不得做成"全局恒 0"）；
			//   slots 不可读 ⇒ **如实回退**盘上值（不静默归零）。
			let filtered = null;
			try {
				const sj = JSON.parse(readFileSync(slotsFile(f.slice(0, -5)), "utf8"));
				filtered = rowUnknownTotal(sj && typeof sj.stats === "object" && sj.stats && !Array.isArray(sj.stats) ? sj.stats : {});
			} catch { filtered = null; }
			out.unknownRowTypes += Number.isFinite(filtered) ? filtered : (Number.isFinite(c.unknownRowTypes) ? c.unknownRowTypes : 0);
			// ★ `#A263` S3：全局行 `unplaced` 改**窗口口径** —— 各会话 ① 末条 `RENDER.unplaced` 之和；
			//   末条不可得 ⇒ **如实回退**盘上 `counters.unplaced`（累计值，**不静默归零**）。
			//   会话级 `counts.unplaced`（写盘面 == 上屏面的对撞口径）**保持原值只观测**（沿 `#A253` 一(b) 先例）。
			// ★ `T-E′` 后半（`#A60`）：逐会话累加**异常四类** ＋ 有界**点名样本**（owner ＋ 族 `source|kind` ＋ 原因码）
			let sessLegacyUnplaced = 0; // ★ W10j：本会话被封闭清单消耗的未定位卡数（用于分栏/点名；跨内层 try/catch 作用域）
			try {
				const rid0 = f.slice(0, -5);
				// ★**批4 段A（`#A313`）**：取本会话的历史存量视图（封闭清单；见 `legacyFor()`）。
				const lg = legacyFor(rid0);
				const un0 = Array.isArray(j.unplaced) ? j.unplaced : [];
				// ★**批4 ⑤（2026-09-26 `#A307`；兑现既有裁决 `#A62`⑤「未申报族才计入异常；已申报族一律不计入」）**：
				//   `cards[]` 面**已执行**族级申报判定（下方 `:1363`），但 `unplaced[]` 面**此前未执行** ⇒
				//   已申报族（如 `dsh-host-compat|compat`）的卡被**误算**成 `no-anchor` 异常。
				//   `unplaced[]` 载荷只带 `{cardId,owner,reason}`（**不带 `kind`**）⇒ **最省且零新键**的关联
				//   ＝ **本会话 `cards[]` 中同一 `owner` 的族已被申报**（`(sid,owner)` 关联，本循环已按会话分片）。
				//   ★A94：改为按**卡自身的 anchorLevel** 判定（`session/global` 不计异常）；族名豁免已退役。
				// ★A94：按**卡的 anchorLevel**（而不是族名）判定；unplaced[] 载荷只有 {cardId,owner,reason} ⇒ 用 cardId 反查 anchorLevel
				const scopeByCardId = new Map();
				for (const c3 of (Array.isArray(j.cards) ? j.cards : [])) {
					if (c3 && typeof c3.cardId === "string") scopeByCardId.set(c3.cardId, c3.anchorLevel ?? null);
				}
				for (const u of un0) {
					const rs = String((u && u.reason) || "");
					const cls = rs === "no-anchor" ? "no-anchor" : (rs === "anchor-mismatch" ? "anchor-mismatch" : null);
					if (!cls) continue;
					const usc = u?.anchorLevel ?? (typeof u?.cardId === "string" ? scopeByCardId.get(u.cardId) : null);
					if (usc === "session" || usc === "global") continue; // 非行级范围 ⇒ 不计异常
					// ★批4 段A：**封闭清单**内的历史存量 ⇒ 不计入异常（改计 `legacyHistoric`）
					if (lg.consumeUnplaced(String((u && u.owner) || "?"))) { out.legacyHistoric += 1; sessLegacyUnplaced += 1; continue; }
					out.anomalies[cls] += 1;
					pushAnomalySample(out, cls, u && u.owner, `${(u && u.owner) || "?"}|${rs}`);
				}
				for (const c2 of (Array.isArray(j.cards) ? j.cards : [])) {
					if (!c2) continue;
					// 四读数：session/global 按**全部卡**统计；`levelUndeclared` 只统计**无行卡**（未定位/会话级），
					//   否则已落位的 7 千张历史卡会把"未声明"抬成噪声（它要回答的是"还有谁没声明且没落行"）。
					const scAll = c2.anchorLevel ?? null;
					if (scAll === "row") out.levelRow += 1;
					else if (scAll === "session") out.levelSession += 1;
					else if (scAll === "global") out.levelGlobal += 1;
					else if (scAll === null && c2.placeState === "session" && c2.owner && !lg.hasCard(c2)) out.levelUndeclared += 1;
					else out.levelRow += 1;   // row 声明 或"未声明但已落位"（按 row 语义）
					if (c2.placeState !== "session") continue;
					const famKey = `${c2.owner || "?"}|${c2.kind || "?"}`;
					// ★A92：**先**判封闭清单（历史存量归历史），再判已申报族（新产生的申报无行）—— 否则历史队列卡会把
					//   `rowlessDeclared` 抬到 51（用户看到的"1 张"会被换成"51 张"），读数反而失真。
					if (lg.hasCard(c2)) { out.legacyHistoric += 1; continue; }   // ★批4 段A：**封闭清单**内的历史存量 ⇒ 不计入异常
					// ★A94：anchorLevel 是唯一判据 —— session/global 不计异常（计数已在上面按全卡统计）；未声明照常按 row 判
					const sc2 = c2.anchorLevel ?? null;
					if (sc2 === "session" || sc2 === "global") continue;
					out.anomalies["rowless-unknown"] += 1;
					pushAnomalySample(out, "rowless-unknown", c2.owner, famKey);
				}
				// ★★ **`#A68` ②（批 2 件②）**：**`pending-no-node` 不再累加进 `anomalies`**（预期类 ⇒ 移出告警面）。
				//   **但读数不丢**：末条 `RENDER.counters.pendingNoNode` 仍原样可读（① 可 grep）⇒ 本处只做**观测读数**，不再进 `anomalyTotal`。
				const pnn0 = lastRenderPendingNoNode(rid0);
				if (Number.isFinite(pnn0) && pnn0 > 0) out.pendingNoNode += pnn0;
			} catch { /* 单会话异常 ⇒ 跳过该会话（不静默归零其它会话） */ }
			// ★批16（`#78`；用户裁「以可渲染为准、服务端同批跟」）：**全局/逐会话 `unplaced` 改"可渲染口径"** ——
			//   取数走**唯一取数口** `unifiedUnplaced()`（末条 `RENDER.unplacedRenderable` → 末条 `RENDER.unplaced`
			//   → 盘上 `counters.unplaced`），与**会话汇总卡那行 / 降级门 / 降级行**三处**同一个数**。
			//   ⚠️ 旧写法只读末条 `RENDER.unplaced`（对齐口径）⇒ 与未定位区头行（过滤后）可差 1（用户 `#78` 现象）。
			//   ⚠️ 盘上 `counters.unplaced`（服务端对齐累计）**保持原样、只观测**（`state().unplacedCount` 同口径，不判改）。
			const unVal = (() => { const v = unifiedUnplaced(f.slice(0, -5), c); return Number.isFinite(v) ? v : 0; })();
			out.unplaced += unVal;
			// ★ W10j 0.11.8：未定位分栏 —— 历史遗留（封闭清单消耗）与真异常分开计；**anomalyTotal 口径不变**。
			//   口径：分栏基数 = 窗口口径 unplaced；历史遗留取 min(本会话封闭清单消耗数, 基数)，余数为真异常。
			//   problemSessions / problemTop 只按**真异常**点名（历史遗留不参与）；history 读数照旧可查。
			const unBase = Math.max(0, Math.round(unVal));
			const legacyU = Math.min(sessLegacyUnplaced, unBase);
			const realU = Math.max(0, unBase - legacyU);
			out.legacyUnplaced += legacyU;
			out.realUnplaced += realU;
			// ★ `#A264`：逐会话累积"点名"候选（判定与上面的两项**同一来源** ⇒ 不可能出现"计数非零却没被点名"的分叉）
			const unkVal = Number.isFinite(filtered) ? filtered : (Number.isFinite(c.unknownRowTypes) ? c.unknownRowTypes : 0);
			const rj = rejectedTailOf(f.slice(0, -5));
			out.rejectedAcked = (out.rejectedAcked || 0) + (rj.acked || 0);
			if (realU > 0 || unkVal > 0 || rj.n > 0) problemList.push({ sid: shortSid(f.slice(0, -5)), unplaced: realU, legacyUnplaced: legacyU, unplacedTotal: unBase, unknownRowTypes: unkVal, rejectedN: rj.n, rejected: rj.top });
		} catch { out.unreadable += 1; }
	}
	out.rowlessDeclared = out.levelSession + out.levelGlobal;
	problemList.sort((a, b) => ((b.unplaced + b.unknownRowTypes + (b.rejectedN||0)) - (a.unplaced + a.unknownRowTypes + (a.rejectedN||0))) || a.sid.localeCompare(b.sid));
	out.problemSessions = problemList.length;
	out.problemTop = problemList.slice(0, 3);
	return out;
}

/**
 * 取全局聚合（**脏 或 TTL 到期 或 未建** ⇒ 现算一次；否则直接用缓存）。
 * ★ A85：写路径不再强制重算，取数改为 **TTL 有界**（最多每 60s 一次）；返回体带 `staleMs` 与 `dirty`。
 * @param {{force?: boolean}} [opts] `force:true` ⇒ 忽略 TTL/脏标记，立即重算（**显式**入口，别在写路径隐式强刷）
 */
function computeGlobalCountersDb() {
	const store = ensureStorage().store;
	officialEventTypes();
	const rowsR = store.all(`SELECT rowid, session_id, has_index, counters_cards, counters_placed, counters_unplaced, counters_session_cards, counters_malformed_slots,
		row_unknown_ok, row_unknown_filtered, counters_unknown_row_types, render_last_pending_no_node, unplaced_effective, legacy_historic, legacy_consumed_raw,
		anomaly_no_anchor, anomaly_anchor_mismatch, anomaly_rowless_unknown, anomaly_samples_json, level_row, level_session, level_global, level_undeclared
		FROM session_rollup WHERE has_index = 1 ORDER BY rowid`);
	if (!rowsR.ok) throw new Error(rowsR.error);
	const rows = rowsR.rows;
	const out = {
		at: new Date().toISOString(), sessions: 0, cards: 0, placed: 0, unplaced: 0, sessionCards: 0, malformedSlots: 0, unknownRowTypes: 0, unreadable: 0,
		problemSessions: 0, problemTop: [],
		officialTypes: officialTypesState.n, officialTypesSource: officialTypesState.source,
		officialTypesVersion: officialTypesState.version, officialTypesDegraded: officialTypesState.degraded,
		anomalies: { "no-anchor": 0, "anchor-mismatch": 0, "rowless-unknown": 0 },
		anomalyTotal: 0, anomalySamples: [], pendingNoNode: 0,
		levelRow: 0, levelSession: 0, levelGlobal: 0, levelUndeclared: 0, rowlessDeclared: 0,
		legacyHistoric: 0, legacyListTotal: legacyList().total, legacyUnplaced: 0, realUnplaced: 0,
	};
	const metaR = store.kv.get("meta");
	if (metaR.ok && metaR.found && metaR.value && Number.isFinite(Number(metaR.value.unreadableIndex))) out.unreadable = Number(metaR.value.unreadableIndex);
	const rejR = store.all(`SELECT o.session_id, o.owner, o.reason, o.seq, a.acked_seq AS acked_seq
		FROM oplog_events o JOIN session_rollup r ON r.session_id = o.session_id AND r.has_index = 1
		LEFT JOIN reject_acks a ON a.session_id = o.session_id
		WHERE o.result = 'rejected' AND o.owner IS NOT NULL AND o.owner <> 'system'
			AND o.line_start >= MAX(0, r.oplog_total_bytes - 262144)
		ORDER BY o.session_id, o.ord`);
	if (!rejR.ok) throw new Error(rejR.error);
	const rejBySid = new Map();
	for (const r of rejR.rows) {
		const sid = String(r.session_id);
		let st = rejBySid.get(sid);
		if (!st) { st = { acked: 0, m: new Map() }; rejBySid.set(sid, st); }
		const ack = Number.isFinite(Number(r.acked_seq)) ? Number(r.acked_seq) : 0;
		if (Number.isFinite(Number(r.seq)) && Number(r.seq) <= ack) { st.acked += 1; continue; }
		const owner = String(r.owner);
		const reason = String(r.reason || "?");
		const k = `${owner}|${reason}`;
		st.m.set(k, (st.m.get(k) || 0) + 1);
	}
	const rejStatOf = (sid) => {
		const st = rejBySid.get(sid);
		if (!st) return { n: 0, top: [], acked: 0 };
		const top = [...st.m.entries()].map(([k, count]) => { const i = k.indexOf("|"); return { owner: k.slice(0, i), reason: k.slice(i + 1), count }; })
			.sort((a, b) => b.count - a.count || a.owner.localeCompare(b.owner)).slice(0, 3);
		return { n: top.reduce((a, b) => a + b.count, 0), top, acked: st.acked };
	};
	const addSample = (cls, owner, family) => {
		if (out.anomalySamples.length >= 6) return;
		const key = `${cls}|${owner || "?"}|${family || "?"}`;
		if (out.anomalySamples.some((x) => x && x.key === key)) return;
		out.anomalySamples.push({ key, cls, owner: owner || null, family: family || null });
	};
	const problemList = [];
	let rejectedAckedTotal = 0;
	for (const row of rows) {
		const sid = String(row.session_id);
		out.sessions += 1;
		for (const [k, col] of [["cards", "counters_cards"], ["placed", "counters_placed"], ["sessionCards", "counters_session_cards"], ["malformedSlots", "counters_malformed_slots"]]) {
			if (isNum(row[col])) out[k] += row[col];
		}
		const filtered = Number(row.row_unknown_ok) === 1 ? numOrNull(row.row_unknown_filtered) : null;
		const unkVal = filtered !== null ? filtered : (isNum(row.counters_unknown_row_types) ? row.counters_unknown_row_types : 0);
		out.unknownRowTypes += unkVal;
		const pnn = numOrNull(row.render_last_pending_no_node);
		if (pnn !== null && pnn > 0) out.pendingNoNode += pnn;
		out.levelRow += Number(row.level_row) || 0;
		out.levelSession += Number(row.level_session) || 0;
		out.levelGlobal += Number(row.level_global) || 0;
		out.levelUndeclared += Number(row.level_undeclared) || 0;
		out.legacyHistoric += Number(row.legacy_historic) || 0;
		out.anomalies["no-anchor"] += Number(row.anomaly_no_anchor) || 0;
		out.anomalies["anchor-mismatch"] += Number(row.anomaly_anchor_mismatch) || 0;
		out.anomalies["rowless-unknown"] += Number(row.anomaly_rowless_unknown) || 0;
		if (row.anomaly_samples_json) {
			try {
				const arr = JSON.parse(row.anomaly_samples_json);
				if (Array.isArray(arr)) for (const sp of arr) {
					if (!sp || typeof sp !== "object") continue;
					addSample(sp.cls, sp.owner, sp.family);
				}
			} catch { /* ignore */ }
		}
		const unVal = numOrNull(row.unplaced_effective) ?? 0;
		out.unplaced += unVal;
		const unBase = Math.max(0, Math.round(unVal));
		const legacyU = Math.min(Number(row.legacy_consumed_raw) || 0, unBase);
		const realU = Math.max(0, unBase - legacyU);
		out.legacyUnplaced += legacyU;
		out.realUnplaced += realU;
		const rj = rejStatOf(sid);
		rejectedAckedTotal += rj.acked || 0;
		if (realU > 0 || unkVal > 0 || rj.n > 0) problemList.push({ sid: shortSid(sid), unplaced: realU, legacyUnplaced: legacyU, unplacedTotal: unBase, unknownRowTypes: unkVal, rejectedN: rj.n, rejected: rj.top });
	}
	out.rowlessDeclared = out.levelSession + out.levelGlobal;
	if (rows.length > 0) out.rejectedAcked = rejectedAckedTotal;
	problemList.sort((a, b) => ((b.unplaced + b.unknownRowTypes + (b.rejectedN || 0)) - (a.unplaced + a.unknownRowTypes + (a.rejectedN || 0))) || a.sid.localeCompare(b.sid));
	out.problemSessions = problemList.length;
	out.problemTop = problemList.slice(0, 3);
	out.anomalyTotal = Object.values(out.anomalies).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
	return out;
}

function globalCounters({ force = false } = {}) {
	const now = Date.now();
	const st = ensureStorage();
	if (st.state === "sqlite") {
		// 0.15.0：读路径不再 60s TTL 全扫文件；rollup 行 + 索引化 SQL 聚合，实时计算（无缓存陈旧）。
		const value = computeGlobalCountersDb();
		return { value, at: now, ageMs: 0, staleMs: 0, dirty: false };
	}
	if (force === true || !globalCountersCache.value || (now - globalCountersCache.at) >= GLOBAL_TTL_MS) {
		globalCountersCache = { at: now, value: computeGlobalCountersLegacy() };
		globalCountersDirty = false;
	}
	if (globalCountersCache.value && globalCountersCache.value.anomalies) {
		globalCountersCache.value.anomalyTotal = Object.values(globalCountersCache.value.anomalies).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
	}
	const age = now - globalCountersCache.at;
	return { value: globalCountersCache.value, at: globalCountersCache.at, ageMs: age, staleMs: age, dirty: globalCountersDirty };
}

/** ★ A85：**显式**实时入口（用户主动刷新面板等）；普通读路径一律走 TTL/脏缓存。 */
export function refreshGlobalCounters() {
	return globalCounters({ force: true });
}

/** 拒绝原因 ⇒ 错误码（**只作标签显示**；客户端**不得按 `reason` 取值做分支**，`#A229` 一 条件②） */
function rejectCodeOf(reason) {
	const r = String(reason ?? "");
	if (/^not_found/.test(r)) return "E-NOTFOUND";
	if (/^owner-mismatch/.test(r)) return "E-OWNER";
	if (/^writer-lock-unreadable/.test(r)) return "E-LOCK-UNREADABLE";
	if (/^writer-lock/.test(r)) return "E-LOCK";
	if (/^bad-entry/.test(r)) return "E-SHAPE";
	if (/^bad-argument/.test(r)) return "E-ARG";
	if (/io:/.test(r)) return "E-IO";
	// ★ **段2 `B6`（2026-09-29；"不得静默"整改 · 原因码映射缺口）** —— **store 自写的 reason 无 `bad-entry:` 前缀**
	//   （`validateEntry` 的同一词表：`not-object` / `schema-version` / `missing-key:<k>` / `bad-type:<k>` / `bad-enum:<k>`，
	//   见 `appendEntry` 的形状分支）⇒ 此前落 **`E-OTHER:bad-enum_state`**（＝**等于没点名**；现网 oplog 实测 14 条
	//   `rejected` 全落此码）⇒ 与 `^bad-entry` **同一档**归 `E-SHAPE`（**同一含义、同一码；不新造码**）。
	if (/^(?:not-object|schema-version|missing-key|bad-type|bad-enum)(?::|$)/.test(r)) return "E-SHAPE";
	// ★ **`T-G`（2026-09-21 obs3S7 批 2 件①；`#A71` 裁决一）**：**写入入口校验的 4 个原因码逐码独立上屏**
	//   —— 用户可见面要的是"**点名原因码 ＋ 族 ＋ 插件名**"（`#A60`②）⇒ 打成一团 `E-OTHER` 等于**没点名**。
	if (r === "gate-shape-turn" || r === "gate-shape-anchorSeq" || r === "gate-shape-commandId" || r === "gate-shape-ctxKey") return "E-GATE-SHAPE";
	if (r === "gate-anchor-mismatch") return "E-GATE-ANCHOR";
	if (r === "gate-no-position-key") return "E-GATE-NOKEY";
	// ⚠️ **不静默归并**：未登记的原因码 ⇒ **原样透出**（可 grep、可归因；不得用 `E-OTHER` 把根因抹掉）。
	return r ? `E-OTHER:${r.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 48)}` : "E-OTHER";
}

/**
 * ★ **段2 `B6`（2026-09-29）**：**外部拒收登记**（"不得静默"整改的**唯一**登记点）。
 *
 * 背景（`ENV §一.6②` ＋ `#A394` 段2 B6）：`banner-kit.emit` 在**形状校验不过时就把 entry 退回生产者**
 *   ⇒ entry **到不了 store** ⇒ 面板上**无 `rejected`／无 `rejectedByReason`／无原因码** ⇒ **对用户可见面 ≡ 静默丢弃**。
 * ⇒ 中间件（`host-compat/seams.js` 的 `reportBannerReject`）与生产者（`wrapBannerKit`）把**该条拒收**送到这里，
 *   落**同一条 ① `rejected`**（与 `appendEntry` 的拒收**同形状**、**同一读面**）⇒ 面板 `rejectedByReason`
 *   （`owner|reason|code` 三件）**自动可见**（`readStateCards` 纯函数派生，无需另开读面）。
 *
 * 形状：`{ sessionId?, owner?, reason, snapshot? }` —— `owner` = 生产者名（**点名**）、`reason` = 原因码串、
 *   `snapshot` = 被拒载荷**整份原样**（`#A69` 裁决②：不脱敏、可事后重放复现）。
 * @returns `{ok:true, seq, code}` | `{ok:false, reason}`（**同步**；永不 throw）
 */
export function reportRejected({ sessionId = null, owner = null, reason = "unknown", snapshot = null } = {}) {
	try {
		const sid = (sessionId === null || typeof sessionId === "string") ? sessionId : null;
		const rc = typeof reason === "string" && reason ? reason : "unknown";
		const w = appendOplog(sid, {
			op: "POST", owner: (typeof owner === "string" && owner) ? owner : null, cardId: null, slotId: null,
			sessionId: sid, result: "rejected", reason: rc, occ: null, snapshot: snapshot ?? null
		});
		if (w.ok !== true) return { ok: false, reason: w.reason };
		return { ok: true, seq: w.seq, code: rejectCodeOf(rc) };
	} catch (err) {
		return { ok: false, reason: `report-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * ★ **段2 `B6`**：**同步**形状校验（宿主/中间件直调路径用；`appendNotice` 是**同步**签名 ⇒ 只能用同步面）。
 *   · banner-kit **已加载** ⇒ 返回 `kit.validateEntry(raw)` 的**原物**（**不复制、不自写第二套校验**）；
 *   · **未加载／异常** ⇒ 返回 `null` ＝ **"未知"**（**不伪造 `ok:true`**；调用方不得据此放行判定，
 *     该条随后仍由 `appendEntry` 的异步路径校验并落 `rejected` ⇒ 不静默）。
 * 永不 throw。
 */
export function validateEntrySync(raw) {
	try {
		if (!kitMod || typeof kitMod.validateEntry !== "function") return null;
		return kitMod.validateEntry(raw);
	} catch {
		return null;
	}
}

/**
 * 组装 `stateCards`（**同步**；读通道 handler 要求同步返回）。
 * @returns `{ok:true, stateCards, counts, gate, global}` | `{ok:false, reason}`
 */
function collectStateData(sqlite, sessionId) {
	const idx = readIndex(sessionId);
	const index = idx.ok === true && idx.index && typeof idx.index === "object" ? idx.index : null;
	const counters = index && index.counters && typeof index.counters === "object" && !Array.isArray(index.counters) ? index.counters : {};
	const items = [];
	const byKey = new Map();
	let notFound = 0;
	let ownerRejected = 0;
	let writerLock = 0;
	let writerLockUnreadable = 0;
	let renderStale = 0;
	let lastRender = null;
	let oplogBadLines = 0;
	const takeRejected = (ownerRaw, reasonRaw, cardIdRaw, atRaw) => {
		const owner = typeof ownerRaw === "string" ? ownerRaw : null;
		const reason = typeof reasonRaw === "string" ? reasonRaw : String(reasonRaw ?? "");
		if (reason === "not_found") notFound += 1;
		if (reason === "owner-mismatch") ownerRejected += 1;
		if (reason === "writer-lock") writerLock += 1;
		if (/^writer-lock-unreadable/.test(reason)) writerLockUnreadable += 1;
		const code = rejectCodeOf(reason);
		const k = `${owner ?? ""}|${reason}|${code}`;
		let it = byKey.get(k);
		if (!it) {
			it = { owner, reason, code, cardId: null, count: 0, firstAt: null, lastAt: null };
			byKey.set(k, it);
			items.push(it);
		}
		it.count += 1;
		if (typeof cardIdRaw === "string") it.cardId = cardIdRaw;
		if (typeof atRaw === "string") { if (!it.firstAt) it.firstAt = atRaw; it.lastAt = atRaw; }
	};
	if (sqlite) {
		const st = ensureStorage();
		const key = safeSessionId(sessionId);
		const rejR = st.store.all("SELECT owner, reason, card_id, at, seq FROM oplog_events WHERE session_id = ? AND result = 'rejected' ORDER BY ord", [key]);
		if (!rejR.ok) throw new Error(rejR.error);
		for (const r of rejR.rows) takeRejected(r.owner, r.reason, r.card_id, r.at);
		const lr = st.store.get("SELECT payload FROM oplog_events WHERE session_id = ? AND op = 'RENDER' ORDER BY ord DESC LIMIT 1", [key]);
		if (lr.ok && lr.row) { try { lastRender = JSON.parse(lr.row.payload); } catch { lastRender = null; } }
		const rr = st.store.get("SELECT render_stale_count, oplog_bad_lines FROM session_rollup WHERE session_id = ?", [key]);
		renderStale = rr.ok && rr.row ? Number(rr.row.render_stale_count) || 0 : 0;
		oplogBadLines = rr.ok && rr.row ? Number(rr.row.oplog_bad_lines) || 0 : 0;
	} else {
		const op = readOplogLegacy(sessionId);
		const recs = op.ok === true && Array.isArray(op.records) ? op.records : [];
		oplogBadLines = Number.isFinite(op.badLines) ? op.badLines : 0;
		for (const r of recs) {
			if (r && r.op === "RENDER") { lastRender = r; continue; }
			if (r && typeof r.reason === "string" && r.reason.startsWith("render-stale")) renderStale += 1;
			if (!r || r.result !== "rejected") continue;
			takeRejected(r.owner, r.reason, r.cardId, r.at);
		}
	}
	return { idx, index, counters, items, notFound, ownerRejected, writerLock, writerLockUnreadable, renderStale, lastRender, oplogBadLines };
}

/**
 * 组装 `stateCards`（**同步**；读通道 handler 要求同步返回）。
 * @returns `{ok:true, stateCards, counts, gate, global}` | `{ok:false, reason}`
 */
export function readStateCards(sessionId) {
	try {
		const sqlite = sqliteMode();
		const { idx, index, counters, items, notFound, ownerRejected, writerLock, writerLockUnreadable, renderStale, lastRender, oplogBadLines } = collectStateData(sqlite, sessionId);
		const obsAt = new Date().toISOString();
		const pushObs = (reason, code, count) => {
			if (!Number.isFinite(count) || count <= 0) return;
			items.push({ owner: "system", reason, code, cardId: null, count, firstAt: null, lastAt: obsAt });
		};
		pushObs("unknown-row-types", "E-ROW", sessionRowUnknownTotal(sessionId, counters.unknownRowTypes));
		pushObs("orphans", "E-ORPHAN", counters.orphans);
		const mism = lastRender ? (lastRender.result === "mismatch" ? 1 : 0) : null;
		const countsUnplacedRenderable = (function () { const v = unifiedUnplaced(sessionId, counters); return Number.isFinite(v) ? v : null; })();
		const counts = {
			unplaced: Number.isFinite(counters.unplaced) ? counters.unplaced : null,
			unplacedRenderable: Number.isFinite(countsUnplacedRenderable) ? countsUnplacedRenderable : null,
			mismatch: mism,
			unknownRowTypes: Number.isFinite(counters.unknownRowTypes) ? counters.unknownRowTypes : 0,
			dupHits: null,
			orphans: Number.isFinite(counters.orphans) ? counters.orphans : 0,
			notFound,
			ownerRejected,
			writerLock,
			writerLockUnreadable,
			sessionCards: Number.isFinite(counters.sessionCards) ? counters.sessionCards : null,
			lastRenderAt: lastRender && typeof lastRender.at === "string" ? lastRender.at : null,
			cardsPanelLast: lastRender && Number.isFinite(lastRender.cardsPanel) ? lastRender.cardsPanel : null,
			visibleLast: lastRender && typeof lastRender.visible === "boolean" ? lastRender.visible : null,
			renderStale,
			aCounters: lastRender && lastRender.counters && typeof lastRender.counters === "object" ? lastRender.counters : null,
			rejectedByReason: (() => { const m = {}; for (const it of items) { if (!it || !it.owner || it.owner === "system") continue; const k = String(it.code || it.reason || "?"); m[k] = (m[k] || 0) + (Number.isFinite(it.count) ? it.count : 0); } return m; })(),
			indexReadable: idx.ok === true,
			oplogBadLines,
		};
		const out = [];
		if (items.length) out.push({ kind: "alert", scope: "session", at: obsAt, counts, items });
		const unWin = countsUnplacedRenderable;
		const degraded = (unWin !== null && unWin > 0) || mism === 1;
		if (degraded) {
			const rs = [];
			if (unWin !== null && unWin > 0) rs.push(`unplaced:${unWin}`);
			if (mism === 1) rs.push("expect!=actual");
			out.push({ kind: "degrade", scope: "session", gate: "DEGRADED", reason: rs.join("+"), counts, at: obsAt });
		}
		if (index && Array.isArray(index.sessionCards) && index.sessionCards.length) {
			const sit = [];
			const smap = new Map();
			for (const c of index.sessionCards) {
				const k = `${c?.owner ?? ""}|${c?.kind ?? ""}|${c?.ctxKey ?? ""}`;
				let it = smap.get(k);
				if (!it) { it = { owner: c?.owner ?? null, kind: c?.kind ?? null, ctxKey: c?.ctxKey ?? null, cardId: null, count: 0, lastAt: null }; smap.set(k, it); sit.push(it); }
				it.count += 1;
				if (typeof c?.cardId === "string") it.cardId = c.cardId;
				if (typeof c?.at === "string") it.lastAt = c.at;
			}
			out.push({ kind: "session", scope: "session", at: obsAt, cardIds: index.sessionCards.map((c) => c?.cardId).filter((x) => typeof x === "string" && x), items: sit });
		}
		const g = globalCounters();
		out.push({ kind: "alert", scope: "global", at: new Date(g.at).toISOString(), staleMs: g.ageMs, counts: g.value, items: [] });
		const res = { ok: true, stateCards: out, counts, gate: degraded ? "DEGRADED" : "OK", global: g.value };
		if (!sqlite) { res.degraded = true; res.reason = storageDegradedReason(); }
		return res;
	} catch (err) {
		return { ok: false, reason: `state-cards-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * **按 ① 重放**得到 ②（设计稿 §7 纪律 3 / §11）：身份规则**单一来源 = `kit.mergeEntries`**。
 * ⚠️ **重建 ≠ 自愈**：本函数**只读不写**（写回 = 2a-2 的人工工具，且必须独占）；B 发现 ①② 不一致时**只告警、保留现场**。
 * @returns `{ok, index, rebuiltFrom, badLines, matches}`（`matches` = 与磁盘 ② **逐字相同**，`updatedAt` 除外）
 */
export async function replayIndexFromOplog(sessionId = null, { upto = null } = {}) {
	const kit = await loadKit();
	if (!kit) return { ok: false, reason: "banner-kit" };
	const all = readOplog(sessionId);
	const badLines = all.badLines;
	// T2-b 件E（设计稿 §2.5 纪律 4）：`--upto <seq>` = **回到某一刻的现场**（事故取证可复现"当时应渲染多少张"）。
	//   缺省 `null` ⇒ **逐字走全量**（既有行为一字不改）。
	const records = upto === null ? all.records : all.records.filter((r) => Number.isInteger(r?.seq) && r.seq <= upto);
	let entries = [];
	for (const rec of records) {
		if (rec?.result !== "ok" || !rec.snapshot) continue;
		if (rec.op === "DELETE") {
			const id = typeof rec.cardId === "string" ? rec.cardId : null;
			entries = id
				? entries.filter((e) => e.cardId !== id)
				: entries.filter((e) => !(e.kind === rec.snapshot.kind && e.rev === rec.snapshot.rev && (e.mode ?? "start") === (rec.snapshot.mode ?? "start")));
			continue;
		}
		entries = kit.mergeEntries(entries, rec.snapshot, { maxEntries: MAX_ENTRIES }).entries;
	}
	const rebuilt = buildIndex(sessionId === undefined ? null : sessionId, entries, readSlots(sessionId).rows, rowStatsFor(sessionId));
	const disk = readIndex(sessionId);
	const strip = (o) => {
		if (!o || typeof o !== "object") return null;
		const { updatedAt, ...rest } = o;
		return rest;
	};
	const matches = disk.ok === true && JSON.stringify(strip(disk.index)) === JSON.stringify(strip(rebuilt));
	return { ok: true, index: rebuilt, rebuiltFrom: records.length, badLines, matches, diskIndex: disk.ok ? disk.index : null };
}

/**
 * **把重放结果写回 ②**（obs3S7 段W-2a **T2-b 件E**；设计稿 §2.5「人工重放重建入口」）。
 *
 * ⚠️ **重建 ≠ 自愈**（计划 v5 §7）：本函数**绝不自动调用** —— 只有人工显式发起（`tools/oplog-replay.mjs --apply`）
 *    才执行；B 自身发现 ①② 不一致时**只告警、保留现场**。
 * ⚠️ **独占纪律不在本函数内**（store 不探进程 / 不碰宿主）：由调用方（工具）在调用前完成
 *    `.banner-writer.lock` + "写者静默窗口"两道检查；本函数只负责 **备份 → 原子写 → 失效 seq 缓存**。
 *
 * @returns `{ok:true, file, backupFile, matchesBefore, rebuiltFrom, recordsUpto}` | `{ok:false, reason}`
 */
export async function applyReplayFromOplog({ sessionId = null, upto = null, backup = true } = {}) {
	try {
		if (!sqliteMode()) return { ok: false, reason: storageDegradedReason() };
		const r = await replayIndexFromOplog(sessionId, { upto });
		if (!r.ok) return { ok: false, reason: r.reason };
		const st = ensureStorage();
		const key = safeSessionId(sessionId);
		const tx = st.store.tx((h) => { _upsertIndexTx(h, key, r.index); _refreshRollup(h, key); });
		if (!tx.ok) return { ok: false, reason: `index-io:${tx.error}` };
		return { ok: true, file: st.dbFile, backupFile: null, matchesBefore: r.matches, rebuiltFrom: r.rebuiltFrom, upto };
	} catch (err) {
		return { ok: false, reason: `apply-replay-failed:${String(err?.message ?? err)}` };
	}
}

/**
 * 读一个会话（`null`/缺省 = 全局）的全部条目（**原始顺序**，不过滤 `ttlMs`、不做去重）。
 * 可见性 / 顺序由 `banner-kit.selectVisible(entries, now)` 在渲染面决定（store 不做业务裁剪）。
 * @returns `{ok:true, entries, dropped, rebuilt}` | `{ok:false, reason, entries:[], dropped}`
 */
export async function listEntries(sessionId) {
	try {
		const kit = await loadKit();
		if (!kit) return { ok: false, reason: "banner-kit", entries: [], dropped: emptyDropped() };
		const shard = readShardCurrent(kit, sessionId === undefined ? null : sessionId);
		const res = { ok: true, entries: shard.entries, dropped: shard.dropped, rebuilt: shard.rebuilt === true };
		if (!sqliteMode()) { res.degraded = true; res.reason = storageDegradedReason(); }
		return res;
	} catch (err) {
		return { ok: false, reason: `list-failed:${String(err?.message ?? err)}`, entries: [], dropped: emptyDropped() };
	}
}

/**
 * **同步**读（读通道端点要求 handler **同步返回结果对象**；`host-compat` 的 wrap 不做 await）。
 * @returns 与 `listEntries` 同形（`{ok, entries, dropped, rebuilt}`）
 */
export function listEntriesSync(sessionId) {
	const kit = kitMod && typeof kitMod === "object" ? kitMod : null;
	if (!kit) return { ok: false, reason: "banner-kit", entries: [], dropped: emptyDropped() };
	try {
		const shard = readShardCurrent(kit, sessionId === undefined ? null : sessionId);
		const res = { ok: true, entries: shard.entries, dropped: shard.dropped, rebuilt: shard.rebuilt === true };
		if (!sqliteMode()) { res.degraded = true; res.reason = storageDegradedReason(); }
		return res;
	} catch (err) {
		return { ok: false, reason: `list-failed:${String(err?.message ?? err)}`, entries: [], dropped: emptyDropped() };
	}
}

/** 会话删除 ⇒ 删分片条目（运行时写面 SQLite；降级只读模式拒绝写）。永不 throw。 */
export function removeShard(sessionId) {
	const st = ensureStorage();
	if (st.state !== "sqlite") return { ok: false, reason: storageDegradedReason() };
	try {
		const key = safeSessionId(sessionId);
		const r = st.store.tx((h) => {
			hRun(h, "DELETE FROM session_entries WHERE session_id = ?", [key]);
			_setShardFlag(h, key, 0);
		});
		return r.ok ? { ok: true } : { ok: false, reason: `io-error:${r.error}` };
	} catch (err) {
		return { ok: false, reason: `io-error:${String(err?.message ?? err)}` };
	}
}

/**
 * store 可用性（供面板如实上报；ENV 红线 6/7：禁止"报 OK 而功能坏"）。
 * 0.15.0：SQLite 正常 ⇒ `{ok:true, mode:"sqlite"}`；坏库/未迁移/helper 缺失 ⇒ `{ok:false, degraded:true}`，
 * 旧 JSON 只读应急且旧读面仍返回（带 degraded 标记）。
 */
export async function storeStatus() {
	const root = storeRoot();
	const st = ensureStorage();
	const kit = await loadKit();
	if (!kit || typeof kit.validateEntry !== "function" || typeof kit.isShardReusable !== "function") {
		return { ok: false, reason: "banner-kit", root, mode: st.state, dbFile: st.dbFile, degraded: true };
	}
	if (st.state === "sqlite") {
		return { ok: true, reason: "ok", root, mode: "sqlite", storage: "sqlite", dbFile: st.dbFile, legacyRoot: st.legacyRoot, schemaVersion: SCHEMA_VERSION };
	}
	return { ok: false, reason: storageDegradedReason(), root, mode: st.state, storage: st.state, dbFile: st.dbFile, legacyRoot: st.legacyRoot, degraded: true };
}
