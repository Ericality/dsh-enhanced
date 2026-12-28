/**
 * @ericality/dsh-preset-studio — 预设工作室（host 侧）。
 *
 * 职责：
 *   1. 在 DSH_HOME/plugin-data/preset-studio/presets/<id>/ 下保管预设定义（preset.json）
 *      与规则列表（rules.json）；规则项支持「文字」与「文件」两种；
 *   2. 激活时把每个预设注册进官方 agentPresets 服务（预设选择器/设置页自动可见）；
 *      预算模式为「强制」时自动追加 budget-guard 行，为「仅规则提示」时不追加；
 *   3. 提供 /preset-studio RPC 通道（经 host-compat seams.channelFace，Fetch 面），
 *      供客户端「预设工作室」页与插件页配置卡读写。
 *
 * 边界（如实报错，不静默降级）：
 *   - 注册失败（重名、插件行激活失败等）在状态里带 broken 原因；
 *   - 规则文件缺失/为空/读取失败：状态里带逐项告警，注入时写进提示词并要求告知用户；
 *   - 进行中的会话保留启动时的预设修订：文字/文件规则下一回合生效；预算模式、名称、排序属新会话生效。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, dirname, join } from "node:path";
import { homedir } from "node:os";
import z from "@deepseek-ai/schemastery";
import { readJsonFile } from "./json-read.js";
import {
	legacyRulesFile,
	presetDir,
	presetsDir,
	presetFile,
	rulesJsonFile,
	studioRoot,
	uiPrefsFile
} from "./paths.js";
import {
	ASSISTANT_BASE_ROWS,
	DEFAULT_BUDGET,
	DEFAULT_RULES,
	INSERT_TEMPLATES,
	PLACEHOLDER_KEYS,
	SEED_PRESETS,
	SEED_VERSION
} from "./seed.js";
import { BUDGET_PLUGIN, RULES_PLUGIN, TOOL_GUARD_PLUGIN, buildDefinition, normalizeBudget, stripManagedRows } from "./definition.js";
import { buildRulesPrompt } from "./rules-core.js";
import {
	PLUGIN_TOOL_TAGS,
	buildTagCatalog,
	isOfficialTool,
	migrateLegacyAssistantPolicy,
	normalizeToolPolicy,
	tagOfTool,
	validateToolPolicy
} from "./tool-tags.js";

export const name = "dsh-preset-studio";
export const inject = ["agentPresets", "connection"];
export const VERSION = "0.2.0";

const CHANNEL = "/preset-studio";
const ENDPOINTS = ["state", "save", "create", "delete", "reset", "ui.get", "ui.set", "file.import", "tools.get"];
const HC_ID = "dsh-preset-studio";
/** 0.4 起宿主能力键：RPC 通道（rpcHandle）与预设工具策略守卫依赖的 tools 服务。 */
const COMPAT_REQUIRES = ["rpcHandle", "tools"];

const UI_DEFAULTS = Object.freeze({ sidebarEntry: true, pendingApply: null });

export const Config = z.object({
	/** 首次启动时是否写入首发预设（问答助手）。 */
	autoSeed: z.boolean().default(true)
});

const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

const registered = new Map();
const registrationErrors = new Map();

const warn = (ctx, msg) => { try { ctx.logger?.warn?.(`dsh-preset-studio: ${msg}`); } catch { /* 日志失败不影响主流程 */ } };

/* ---------------- 文件读写 ---------------- */

function readJson(file) {
	return readJsonFile(file);
}

/** 比较用换行归一（CRLF/CR → LF）：只用于 file.import 去重比较，不改写落盘内容。 */
function normalizeNewlines(text) {
	return String(text ?? "").replace(/\r\n?/g, "\n");
}

function writeJsonAtomic(file, value) {
	mkdirSync(dirname(file), { recursive: true });
	const tmp = `${file}.tmp`;
	writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
	renameSync(tmp, file);
}

function normalizePendingApply(raw) {
	if (raw === null || typeof raw !== "object") return null;
	const at = typeof raw.at === "string" ? raw.at : undefined;
	if (at === undefined) return null;
	const presetId = typeof raw.presetId === "string" ? raw.presetId : undefined;
	const action = typeof raw.action === "string" ? raw.action : undefined;
	return { at, ...(presetId === undefined ? {} : { presetId }), ...(action === undefined ? {} : { action }) };
}

/** 常见文件系统错误 → 面向用户的中文提示（含路径与建议）。 */
export function describeFsError(err, action, target) {
	const code = String(err?.code ?? "");
	const path = target ? `（${target}）` : "";
	switch (code) {
	case "EACCES":
	case "EPERM":
		return `${action}失败：没有权限写入${path}。请检查目录属主与权限（需要可写）。`;
	case "EROFS":
		return `${action}失败：文件系统只读${path}。`;
	case "ENOSPC":
		return `${action}失败：磁盘空间不足${path}。`;
	case "ENOENT":
		return `${action}失败：路径不存在${path}。`;
	case "ENOTDIR":
		return `${action}失败：路径不是目录${path}。`;
	case "EEXIST":
		return `${action}失败：目标已存在同名文件或目录${path}。`;
	default:
		return `${action}失败${path}：${String(err?.message ?? err)}`;
	}
}

let startupError = null;

function writeTextAtomic(file, text) {
	mkdirSync(dirname(file), { recursive: true });
	const tmp = `${file}.tmp`;
	writeFileSync(tmp, text, { mode: 0o600 });
	renameSync(tmp, file);
}

function readUiPrefs() {
	try {
		const raw = readJson(uiPrefsFile());
		return { sidebarEntry: raw?.sidebarEntry !== false, pendingApply: normalizePendingApply(raw?.pendingApply) };
	} catch {
		return { ...UI_DEFAULTS };
	}
}

function writeUiPrefs(patch) {
	const next = { ...readUiPrefs(), ...patch };
	writeJsonAtomic(uiPrefsFile(), next);
	return next;
}

/** 任一修改保存后挂「仅新会话生效」提示；新会话（agent/created source=startup）时清除。 */
function markPendingApply(ctx, presetId, action) {
	try {
		writeUiPrefs({ pendingApply: { at: new Date().toISOString(), presetId, action } });
	} catch (err) {
		warn(ctx, `未生效提示写入失败: ${String(err?.message ?? err)}`);
	}
}

function clearPendingApply(ctx) {
	try {
		if (readUiPrefs().pendingApply !== null) writeUiPrefs({ pendingApply: null });
	} catch (err) {
		warn(ctx, `未生效提示清除失败: ${String(err?.message ?? err)}`);
	}
}

/* ---------------- 预设数据 ---------------- */

function managedIds() {
	try {
		return readdirSync(presetsDir(), { withFileTypes: true })
			.filter((entry) => entry.isDirectory() && existsSync(presetFile(entry.name)))
			.map((entry) => entry.name)
			.sort();
	} catch {
		return [];
	}
}



/* ---------------- 工具策略（2026-12-07 从宿主适配层迁入） ---------------- */

/** 宿主适配层（host-compat）的历史配置：只读，仅用于一次性迁移 assistant 的工具开关。 */
function hostCompatUiFile() {
	const dir = process.env.DSH_COMPAT_DIR
		|| join(process.env.DSH_HOME || join(homedir(), ".dsh"), "plugin-data", "host-compat");
	return join(dir, "ui.json");
}

function readLegacyAssistantConfig() {
	try {
		const raw = readJson(hostCompatUiFile());
		const assistant = raw?.assistant;
		if (assistant === null || typeof assistant !== "object") return null;
		return {
			enabled: assistant.enabled !== false,
			allowed: Array.isArray(assistant.allowed) ? assistant.allowed.filter((v) => typeof v === "string") : [],
			source: hostCompatUiFile()
		};
	} catch {
		return null;
	}
}

/** 工具策略守卫的诊断文件（tool-guard.js 写；读不到返回 null，面板显示"尚未生效"）。 */
function guardStateFile(id) {
	return join(studioRoot(), "tool-guard", `${String(id)}.json`);
}

function readGuardState(id) {
	try {
		return readJson(guardStateFile(id));
	} catch {
		return null;
	}
}

/** 宿主全局层全部工具名（供工具目录/策略计算；任何异常回落空数组，绝不阻断状态接口）。 */
function globalToolNames(ctx) {
	try {
		// 本插件 inject 不含 tools ⇒ 用 ctx.get 宽松取（不新增 inject，避免装配顺序耦合）；
		// 宿主以属性直出时也兼容。
		let toolsSvc = null;
		try { toolsSvc = ctx?.tools ?? null; } catch { toolsSvc = null; }
		if (!toolsSvc) { try { toolsSvc = ctx?.get?.("tools") ?? null; } catch { toolsSvc = null; } }
		const defs = toolsSvc && typeof toolsSvc.definitions === "function" ? toolsSvc.definitions() : [];
		const names = [];
		for (const def of defs || []) if (def && typeof def.name === "string" && def.name) names.push(def.name);
		return [...new Set(names)].sort();
	} catch (err) {
		warn(ctx, `工具目录读取失败: ${String(err?.message ?? err)}`);
		return [];
	}
}

/** 预设工具策略的缺省/迁移：seed 默认 → 旧宿主配置一次性合并（仅 assistant）。 */
function initialToolPolicy(id, preset) {
	const seedTools = SEED_PRESETS[id]?.tools;
	if (preset?.tools !== undefined && preset?.tools !== null) return normalizeToolPolicy(preset.tools, id);
	if (seedTools !== undefined) {
		const base = normalizeToolPolicy(seedTools, id);
		if (id !== "assistant") return base;
		const legacy = readLegacyAssistantConfig();
		return legacy === null ? base : migrateLegacyAssistantPolicy(legacy, [], id, base);
	}
	return normalizeToolPolicy(undefined, id);
}

function cloneRow(row) {
	return JSON.parse(JSON.stringify(row));
}

function findSeedRow(rows, seedRow) {
	return rows.find((row) => row && typeof row === "object" && (row.id === seedRow.id || row.name === seedRow.name));
}

/**
 * 问答助手补齐 0.4 assistant seed 行（2026-12-28 R9；只补缺失行，不覆盖用户已有行/配置）：
 *   - 0.4 web-app 把多数工具行从全局层移进 preset；已装 preset.json 若仍缺这些行，assistant 在 0.4 下会丢工具；
 *   - 按 seed 行顺序补入（time-context 缺时仍插到首位），compaction 组内补 tool-result-pruner 与 isolate 键；
 *   - 幂等：第二次读取不再变更；只动 assistant，不碰用户自建预设。
 */
export function ensureAssistantSeedRows(id, plugins) {
	if (id !== "assistant" || !Array.isArray(plugins)) return false;
	let changed = false;
	for (const seedRow of ASSISTANT_BASE_ROWS) {
		const existing = findSeedRow(plugins, seedRow);
		if (!existing) {
			const row = cloneRow(seedRow);
			if (seedRow.id === "time-context") plugins.unshift(row);
			else plugins.push(row);
			changed = true;
			continue;
		}
		if (!Array.isArray(seedRow.config) || !Array.isArray(existing.config)) continue;
		for (const seedSub of seedRow.config) {
			if (!findSeedRow(existing.config, seedSub)) {
				existing.config.push(cloneRow(seedSub));
				changed = true;
			}
		}
		if (seedRow.isolate && typeof seedRow.isolate === "object") {
			if (!existing.isolate || typeof existing.isolate !== "object") existing.isolate = {};
			for (const [key, value] of Object.entries(seedRow.isolate)) {
				if (existing.isolate[key] === undefined) {
					existing.isolate[key] = cloneRow(value);
					changed = true;
				}
			}
		}
	}
	return changed;
}

/** v1 数据迁移：rules.md → rules.json；补齐 schema 2 与 budget/tools；剔除动态生成行；补日期上下文行。 */
function migratePreset(id, raw) {
	const preset = raw && typeof raw === "object" ? raw : {};
	const hadTools = preset.tools !== undefined && preset.tools !== null && typeof preset.tools === "object";
	const next = {
		...preset,
		schema: 2,
		id,
		budget: normalizeBudget(preset.budget),
		tools: initialToolPolicy(id, preset),
		plugins: stripManagedRows(preset.plugins)
	};
	const rowsAdded = ensureAssistantSeedRows(id, next.plugins);
	if (!existsSync(rulesJsonFile(id))) {
		const legacyFile = legacyRulesFile(id);
		if (existsSync(legacyFile)) {
			const text = readFileSync(legacyFile, "utf8");
			writeJsonAtomic(rulesJsonFile(id), [{
				id: "legacy",
				kind: "text",
				title: "规则",
				text
			}]);
		} else {
			writeJsonAtomic(rulesJsonFile(id), JSON.parse(JSON.stringify(DEFAULT_RULES)));
		}
	}
	if (preset.schema !== 2 || !hadTools || rowsAdded) {
		try { writeJsonAtomic(presetFile(id), next); }
		catch (err) { warn(null, `预设 ${id} 数据迁移写盘失败: ${String(err?.message ?? err)}`); }
	}
	return next;
}

function readPreset(id) {
	const raw = readJson(presetFile(id));
	if (raw === null || typeof raw !== "object") throw new Error(`preset.json 不是对象: ${presetFile(id)}`);
	if (raw.id !== id) throw new Error(`preset.json 的 id(${String(raw.id)}) 与目录名(${id}) 不一致`);
	const preset = migratePreset(id, raw);
	if (!Array.isArray(preset.plugins) || preset.plugins.length === 0) throw new Error(`preset.json 缺少 plugins 列表: ${presetFile(id)}`);
	return preset;
}

function readRules(id) {
	const raw = readJson(rulesJsonFile(id));
	if (!Array.isArray(raw)) throw new Error(`rules.json 不是数组: ${rulesJsonFile(id)}`);
	return raw;
}

function resolveRulePath(presetId, path) {
	const raw = String(path ?? "").trim();
	if (raw.length === 0) return undefined;
	return isAbsolute(raw) ? raw : join(presetDir(presetId), raw);
}

/** 规则项的文件状态（缺失/为空/不可读都在状态里报出来）。 */
function ruleFileStatus(presetId, rule) {
	if (rule?.kind !== "file") return undefined;
	const resolved = resolveRulePath(presetId, rule.path);
	if (resolved === undefined) return { ok: false, error: "缺少文件路径" };
	try {
		const info = statSync(resolved);
		if (!info.isFile()) return { ok: false, error: "路径不是文件" };
		const text = readFileSync(resolved, "utf8");
		if (text.trim().length === 0) return { ok: false, error: "文件内容为空" };
		return { ok: true, size: info.size };
	} catch (err) {
		return { ok: false, error: String(err?.code ?? err?.message ?? err) };
	}
}


/* ---------------- 注册 ---------------- */

function ensureSeed() {
	const seeded = [];
	for (const [id, def] of Object.entries(SEED_PRESETS)) {
		if (!existsSync(presetFile(id))) {
			writeJsonAtomic(presetFile(id), def);
			seeded.push(id);
		}
		if (!existsSync(rulesJsonFile(id))) {
			writeJsonAtomic(rulesJsonFile(id), JSON.parse(JSON.stringify(DEFAULT_RULES)));
			seeded.push(`${id}:rules`);
		}
	}
	return seeded;
}

async function registerOne(ctx, id) {
	const preset = readPreset(id);
	const prompt = buildRulesPrompt(id);
	registrationErrors.delete(id);
	const dispose = await ctx.agentPresets.register(buildDefinition(preset, prompt));
	registered.set(id, { preset, dispose, prompt, budget: normalizeBudget(preset.budget) });
	return preset;
}

async function unregisterOne(id) {
	const entry = registered.get(id);
	if (entry === undefined) return;
	registered.delete(id);
	await entry.dispose();
}

async function reRegister(ctx, id) {
	const previous = registered.get(id);
	try {
		await unregisterOne(id);
		return await registerOne(ctx, id);
	} catch (err) {
		const message = String(err?.message ?? err);
		registrationErrors.set(id, message);
		warn(ctx, `预设 ${id} 重新注册失败: ${message}`);
		if (previous !== undefined && !registered.has(id)) {
			try {
				const dispose = await ctx.agentPresets.register(buildDefinition(previous.preset, previous.prompt));
				registered.set(id, { preset: previous.preset, dispose, prompt: previous.prompt, budget: previous.budget });
			} catch (rollbackError) {
				warn(ctx, `预设 ${id} 回滚注册也失败: ${String(rollbackError?.message ?? rollbackError)}`);
			}
		}
		throw new Error(`预设 ${id} 注册失败: ${message}`);
	}
}

/* ---------------- 校验 ---------------- */

function validateMeta(payload) {
	const name = String(payload?.name ?? "").trim();
	const description = String(payload?.description ?? "").trim();
	const order = Number(payload?.order);
	if (name.length === 0) throw new Error("名称不能为空");
	if (name.length > 60) throw new Error("名称最长 60 个字符");
	if (description.length > 200) throw new Error("描述最长 200 个字符");
	if (!Number.isFinite(order)) throw new Error("排序必须是数字");
	return { name, description, order };
}

function validateBudget(raw) {
	const budget = normalizeBudget(raw);
	const mode = raw?.mode;
	if (mode !== undefined && mode !== "advisory" && mode !== "hard") throw new Error("预算模式只能是 advisory 或 hard");
	if (!Number.isInteger(Number(raw?.searchMax)) || Number(raw.searchMax) < 0 || Number(raw.searchMax) > 50) throw new Error("web_search 上限必须是 0-50 的整数");
	if (!Number.isInteger(Number(raw?.fetchMax)) || Number(raw.fetchMax) < 0 || Number(raw.fetchMax) > 50) throw new Error("web_fetch 上限必须是 0-50 的整数");
	return budget;
}

function validateRules(raw) {
	if (!Array.isArray(raw) || raw.length === 0) throw new Error("至少需要一条规则");
	if (raw.length > 30) throw new Error("规则最多 30 条");
	return raw.map((rule, index) => {
		if (rule === null || typeof rule !== "object") throw new Error(`第 ${index + 1} 条规则格式不对`);
		const kind = rule.kind === "file" ? "file" : rule.kind === "text" ? "text" : undefined;
		if (kind === undefined) throw new Error(`第 ${index + 1} 条规则类型只能是 text 或 file`);
		const title = String(rule.title ?? "").trim();
		if (title.length > 60) throw new Error(`第 ${index + 1} 条规则标题最长 60 个字符`);
		const base = { id: String(rule.id ?? `rule-${index + 1}`), kind, ...(title ? { title } : {}) };
		if (kind === "file") {
			const path = String(rule.path ?? "").trim();
			if (path.length === 0) throw new Error(`第 ${index + 1} 条文件规则缺少路径`);
			if (path.length > 500) throw new Error(`第 ${index + 1} 条规则路径过长`);
			return { ...base, path };
		}
		const text = String(rule.text ?? "");
		if (text.trim().length === 0) throw new Error(`第 ${index + 1} 条文字规则不能为空`);
		if (text.length > 8000) throw new Error(`第 ${index + 1} 条文字规则最长 8000 个字符`);
		return { ...base, text };
	});
}

/* ---------------- 状态快照 ---------------- */

function snapshot(ctx) {
	const rows = [];
	for (const id of managedIds()) {
		let preset;
		let error;
		try { preset = readPreset(id); } catch (err) { error = String(err?.message ?? err); }
		let rules = [];
		let rulesError;
		try { rules = readRules(id); } catch (err) { rulesError = String(err?.message ?? err); }
		const rulesWithStatus = rules.map((rule) => {
			const status = ruleFileStatus(id, rule);
			return status === undefined ? rule : { ...rule, resolvedPath: resolveRulePath(id, rule.path), status };
		});
		const warnings = rulesWithStatus
			.filter((rule) => rule.status && rule.status.ok === false)
			.map((rule) => ({ id: rule.id, title: rule.title ?? "", path: rule.resolvedPath, error: rule.status.error }));
		rows.push({
			id,
			name: preset?.name ?? id,
			description: preset?.description ?? "",
			order: preset?.order ?? 100,
			budget: normalizeBudget(preset?.budget),
			tools: preset?.tools ?? normalizeToolPolicy(undefined, id),
			toolsGuard: readGuardState(id),
			plugins: Array.isArray(preset?.plugins) ? preset.plugins.length : 0,
			prompt: registered.get(id)?.prompt,
			guardBudget: normalizeBudget(preset?.budget),
			registeredBudget: registered.get(id)?.budget,
			budgetDrift: (() => {
				const live = normalizeBudget(preset?.budget);
				const frozen = registered.get(id)?.budget;
				return frozen !== undefined
					&& (live.mode !== frozen.mode || live.searchMax !== frozen.searchMax || live.fetchMax !== frozen.fetchMax);
			})(),
			builtin: Object.prototype.hasOwnProperty.call(SEED_PRESETS, id),
			rules: rulesWithStatus,
			rulesError,
			warnings,
			registrationError: registrationErrors.get(id),
			error
		});
	}
	return {
		dataRoot: studioRoot(),
		startupError: startupError ?? undefined,
		seedVersion: SEED_VERSION,
		defaultId: ctx.agentPresets.defaultId,
		ui: readUiPrefs(),
		insertTemplates: INSERT_TEMPLATES,
		placeholderKeys: PLACEHOLDER_KEYS,
		presets: rows.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
	};
}

async function attachBroken(ctx, snap) {
	try {
		const roster = await ctx.agentPresets.list();
		const byId = new Map(roster.map((row) => [row.id, row]));
		for (const row of snap.presets) {
			const rosterRow = byId.get(row.id);
			if (rosterRow?.broken !== undefined) row.broken = rosterRow.broken;
		}
	} catch (err) {
		snap.rosterError = String(err?.message ?? err);
	}
	return snap;
}

/* ---------------- 端点 ---------------- */

async function handle(ctx, endpoint, payload) {
	const body = payload && typeof payload === "object" ? payload : {};
	const id = String(body.id ?? "").trim();
	switch (endpoint) {
	case "state":
		return { ok: true, value: await attachBroken(ctx, snapshot(ctx)) };
	case "tools.get": {
		// 工具目录（按 tag 分组）+ 各预设策略 + 守卫生效读数；客户端「工具」页一次拉齐。
		const known = globalToolNames(ctx);
		const { tags, totalTools } = buildTagCatalog(known);
		const catalogTools = known.map((name) => {
			let plugin = null;
			for (const [pkg, tools] of Object.entries(PLUGIN_TOOL_TAGS)) {
				if (tools.includes(name)) { plugin = pkg; break; }
			}
			return { name, tag: tagOfTool(name), official: isOfficialTool(name), plugin };
		});
		const presetsOut = [];
		for (const pid of managedIds()) {
			let preset;
			try { preset = readPreset(pid); } catch { continue; }
			const guard = readGuardState(pid);
			presetsOut.push({
				id: pid,
				name: preset.name,
				tools: preset.tools,
				guard: guard === null ? null : {
					at: guard.at,
					mode: guard.mode,
					enabled: guard.enabled,
					appliedCount: guard.appliedCount ?? 0,
					visibleCount: guard.visibleCount ?? null,
					knownCount: guard.knownCount ?? null,
					errors: guard.errors ?? 0,
					lastError: guard.lastError ?? null
				}
			});
		}
		const legacy = readLegacyAssistantConfig();
		return {
			ok: true,
			value: {
				schema: 1,
				catalog: { tools: catalogTools, tags, totalTools },
				presets: presetsOut,
				legacy: legacy === null ? null : { source: legacy.source, enabled: legacy.enabled, allowed: legacy.allowed }
			}
		};
	}
	case "save": {
		if (!managedIds().includes(id)) throw new Error(`预设不存在: ${id}`);
		const meta = validateMeta(body);
		const budget = validateBudget(body.budget);
		const rules = validateRules(body.rules);
		const preset = readPreset(id);
		// 工具策略（可选；旧客户端不传 ⇒ 保留现值）
		const tools = body.tools === undefined ? preset.tools : validateToolPolicy(body.tools, id);
		writeJsonAtomic(presetFile(id), { ...preset, schema: 2, name: meta.name, description: meta.description, order: meta.order, budget, tools });
		writeJsonAtomic(rulesJsonFile(id), rules);
		await reRegister(ctx, id);
		markPendingApply(ctx, id, "save");
		return { ok: true, value: await attachBroken(ctx, snapshot(ctx)) };
	}
	case "create": {
		const newId = String(body.id ?? "").trim();
		if (!ID_RE.test(newId)) throw new Error("预设 id 只能用小写字母、数字和连字符，最长 40 个字符");
		if (managedIds().includes(newId)) throw new Error(`预设已存在: ${newId}`);
		const from = String(body.from ?? "assistant").trim();
		const source = managedIds().includes(from) ? readPreset(from) : null;
		const name = String(body.name ?? "").trim() || newId;
		if (name.length > 60) throw new Error("名称最长 60 个字符");
		const order = Number.isFinite(Number(body.order)) ? Number(body.order) : 100;
		writeJsonAtomic(presetFile(newId), {
			schema: 2,
			id: newId,
			name,
			description: String(body.description ?? "").trim() || `由 ${from} 复制`,
			order,
			budget: source?.budget ?? { ...DEFAULT_BUDGET },
			tools: normalizeToolPolicy(source?.tools ?? undefined, newId),
			plugins: JSON.parse(JSON.stringify(source?.plugins ?? []))
		});
		let sourceRules;
		try { sourceRules = readRules(from); } catch { sourceRules = undefined; }
		writeJsonAtomic(rulesJsonFile(newId), JSON.parse(JSON.stringify(sourceRules ?? DEFAULT_RULES)));
		await registerOne(ctx, newId);
		markPendingApply(ctx, newId, "create");
		return { ok: true, value: await attachBroken(ctx, snapshot(ctx)) };
	}
	case "delete": {
		if (!managedIds().includes(id)) throw new Error(`预设不存在: ${id}`);
		await unregisterOne(id);
		rmSync(presetDir(id), { recursive: true, force: true });
		markPendingApply(ctx, id, "delete");
		return { ok: true, value: await attachBroken(ctx, snapshot(ctx)) };
	}
	case "reset": {
		if (!Object.prototype.hasOwnProperty.call(SEED_PRESETS, id)) throw new Error(`预设 ${id} 没有可重置的出厂内容`);
		writeJsonAtomic(presetFile(id), SEED_PRESETS[id]);
		writeJsonAtomic(rulesJsonFile(id), JSON.parse(JSON.stringify(DEFAULT_RULES)));
		await reRegister(ctx, id);
		markPendingApply(ctx, id, "reset");
		return { ok: true, value: await attachBroken(ctx, snapshot(ctx)) };
	}
	case "file.import": {
		if (!managedIds().includes(id)) throw new Error(`预设不存在: ${id}`);
		const filename = String(body.filename ?? "").trim().split(/[\\/]/).pop() ?? "";
		if (!/^[A-Za-z0-9._-]{1,80}$/.test(filename)) throw new Error("文件名只能包含字母、数字、点、下划线和连字符（最长 80）");
		const text = String(body.text ?? "");
		if (text.length === 0) throw new Error("文件内容为空");
		if (text.length > 200000) throw new Error("文件超过 200000 字符上限");
		const rulesDir = join(presetDir(id), "rules");
		mkdirSync(rulesDir, { recursive: true });
		const dot = filename.lastIndexOf(".");
		const base = dot > 0 ? filename.slice(0, dot) : filename;
		const ext = dot > 0 ? filename.slice(dot) : "";
		let candidate = filename;
		let renamed = false;
		for (let seq = 2; existsSync(join(rulesDir, candidate)); seq += 1) {
			let same = false;
			try { same = normalizeNewlines(readFileSync(join(rulesDir, candidate), "utf8")) === normalizeNewlines(text); } catch { same = false; }
			if (same) return { ok: true, value: { path: `rules/${candidate}`, reused: true } };
			if (seq > 20) throw new Error(`同名文件过多：${filename}`);
			candidate = `${base}-${seq}${ext}`;
			renamed = true;
		}
		const relative = `rules/${candidate}`;
		writeTextAtomic(join(presetDir(id), relative), text);
		return { ok: true, value: { path: relative, renamed, original: filename } };
	}
	case "ui.get":
		return { ok: true, value: { ui: readUiPrefs() } };
	case "ui.set": {
		const raw = body.ui && typeof body.ui === "object" ? body.ui : body;
		const patch = {};
		for (const [key, value] of Object.entries(raw ?? {})) {
			if (key !== "sidebarEntry") throw new Error(`未知字段 ui.${key}`);
			if (typeof value !== "boolean") throw new Error("ui.sidebarEntry 必须是布尔值");
			patch.sidebarEntry = value;
		}
		if (Object.keys(patch).length === 0) throw new Error("ui 没有可保存的字段");
		return { ok: true, value: { ui: writeUiPrefs(patch) } };
	}
	default:
		throw new Error(`未知端点 ${endpoint}`);
	}
}

/* ---------------- 通道 ---------------- */

function registerChannel(ctx, handler) {
	const eps = [...ENDPOINTS];
	const legacy = () => {
		try { ctx.get?.("connection")?.rpc?.handle?.(CHANNEL, handler); }
		catch (err) { warn(ctx, `旧通道注册失败（预期，0.2.2）: ${String(err?.message ?? err)}`); }
	};
	import("@ericality/dsh-host-compat/seams").then((seams) => {
		if (typeof seams?.channelFace !== "function") { legacy(); return; }
		const face = seams.channelFace(ctx, CHANNEL, eps, handler);
		if (!face?.ok) {
			warn(ctx, `Fetch 通道注册失败 ${JSON.stringify(face?.results ?? [])}`);
			legacy();
		}
	}).catch((err) => {
		warn(ctx, `通道中间件不可用，回落旧通道: ${String(err?.message ?? err)}`);
		legacy();
	});
}

/* ---------------- 宿主能力上报（host-compat 可选；2026-12-28 补 c.9 探测缺口） ---------------- */

/**
 * 纯函数：把 probe 结果与 channelFace 可用性合成 host-compat 分片条目（离线可测）。
 * 诚实降级：probe 缺失/未知 ⇒ 不伪报 OK；channelFace 缺失 ⇒ DEGRADED 并写明回落旧 RPC；
 * 未知能力键由 host-compat 侧按缺失处理，这里只保留本包声明的两个键。
 */
export function composeCompatEntry({ probe = null, hasFace = true, version = VERSION } = {}) {
	const allowed = new Set(COMPAT_REQUIRES);
	const missing = Array.isArray(probe?.missing) ? probe.missing.filter((key) => allowed.has(key)) : [];
	const blocked = Array.isArray(probe?.blocked) ? probe.blocked.filter((key) => missing.includes(key)) : [];
	let state = probe && ["OK", "DEGRADED", "BLOCKED"].includes(probe.state) ? probe.state : "OK";
	const notes = [];
	if (probe?.notes) notes.push(String(probe.notes));
	if (hasFace !== true) {
		if (state === "OK") state = "DEGRADED";
		notes.push("host-compat 未提供 channelFace ⇒ 通道回落旧 RPC（如实降级）");
	}
	const base = "预设注册经 agentPresets；RPC 通道经 seams.channelFace；工具策略守卫在预设 scope 内调 tools.restrict";
	return {
		id: HC_ID,
		version: String(version ?? VERSION),
		state,
		missing,
		blocked,
		note: notes.length ? `${base}；${notes.join("；")}` : base
	};
}

async function reportCompat(ctx) {
	try {
		const seams = await import("@ericality/dsh-host-compat/seams").catch(() => null);
		const hc = await import("@ericality/dsh-host-compat").catch(() => null);
		const prober = (typeof seams?.probe === "function" ? seams : null) || (typeof hc?.probe === "function" ? hc : null);
		const reporter = (typeof hc?.report === "function" ? hc : null) || (typeof seams?.report === "function" ? seams : null);
		const hasFace = typeof seams?.channelFace === "function";
		let probeResult = null;
		if (prober) {
			try { probeResult = prober.probe(COMPAT_REQUIRES, HC_ID, VERSION, ctx); } catch { probeResult = null; }
		}
		const entry = composeCompatEntry({ probe: probeResult, hasFace });
		if (reporter) { reporter.report(entry); return entry; }
		const base = process.env.DSH_COMPAT_DIR || join(process.env.DSH_HOME || join(homedir(), ".dsh"), "plugin-data", "host-compat");
		mkdirSync(join(base, "compat-status.d"), { recursive: true });
		writeFileSync(join(base, "compat-status.d", `${HC_ID}.json`), JSON.stringify({ schema: 1, ...entry, probedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
		return entry;
	} catch (err) {
		try { ctx?.logger?.warn?.(`${HC_ID}: host-compat 适配上报失败（仅内存态）: ${String(err?.message ?? err)}`); } catch { /* 忽略 */ }
		return null;
	}
}

/* ---------------- 入口 ---------------- */

export async function apply(ctx, config) {
	try {
		mkdirSync(presetsDir(), { recursive: true });
	} catch (err) {
		startupError = describeFsError(err, "创建数据目录", presetsDir());
		warn(ctx, startupError);
	}
	if (config?.autoSeed !== false) {
		try {
			const seeded = ensureSeed();
			if (seeded.length > 0) warn(ctx, `已写入首发内容: ${seeded.join(", ")}`);
		} catch (err) {
			startupError = describeFsError(err, "写入首发内容", presetsDir());
			warn(ctx, startupError);
		}
	}

	for (const id of managedIds()) {
		try {
			await registerOne(ctx, id);
		} catch (err) {
			const message = String(err?.message ?? err);
			registrationErrors.set(id, message);
			warn(ctx, `预设 ${id} 注册失败: ${message}`);
		}
	}

	// ★ 2026-12-07 插件治理批 A：**注册面 owner 必须可重放**（模块级 `registered` Map 不能当"已注册真值"）。
	//   `ctx.agentPresets.register()` 的 disposer **不随 fiber 自动回收**（registry 明文："the declaring plugin owns it"），
	//   而本包把 disposer 收在模块级 Map 里：① 同模块 re-apply（entry 级关再开）时旧 Map 残留 ⇒ 不注销就重注册
	//   ⇒ `Duplicate agent preset`，新代预设**静默注册失败**；② 模块替换（HMR 新模块实例）时旧代注册**永不注销**。
	//   ⇒ 用 `ctx.effect` 在 fiber 卸载/重载前**显式注销本代全部预设**（异步 disposer 逐个 await，单个失败不影响其余）。
	if (typeof ctx.effect === "function") {
		try {
			ctx.effect(() => async () => {
				const entries = [...registered.entries()];
				registered.clear();
				registrationErrors.clear();
				for (const [, entry] of entries) {
					try {
						await entry.dispose?.();
					} catch (err) {
						warn(ctx, `预设注销失败（继续注销其余）: ${String(err?.message ?? err)}`);
					}
				}
			}, "dsh-preset-studio: 预设注销（可重放注册）");
		} catch (err) {
			warn(ctx, `预设注销钩子注册失败 ⇒ 热重载后可能重注册失败: ${String(err?.message ?? err)}`);
		}
	} else {
		warn(ctx, "ctx.effect 不可用 ⇒ 无法登记预设注销钩子（热重载后可能重注册失败）");
	}

	// 发起新会话（非子 agent）后清除「仅新会话生效」提示；resume/clear/compact 不清。
	ctx.on("agent/created", (payload) => {
		try {
			if (payload?.source !== "startup") return;
			const header = payload?.agent?.session?.header;
			if (header?.origin === "subagent") return;
			clearPendingApply(ctx);
		} catch (err) {
			warn(ctx, `新会话清除未生效提示失败: ${String(err?.message ?? err)}`);
		}
	});

	registerChannel(ctx, async (endpoint, payload) => {
		try {
			return await handle(ctx, endpoint, payload);
		} catch (err) {
			const code = String(err?.code ?? "");
			const message = /^(EACCES|EPERM|EROFS|ENOSPC|ENOENT|ENOTDIR|EEXIST)$/.test(code)
				? describeFsError(err, "操作", err?.path)
				: String(err?.message ?? err);
			return { ok: false, error: { code: "bad-request", message, details: {} } };
		}
	});
	void reportCompat(ctx);
}

/** 离线自测钩子（仅供 evidence 探针使用；生产无消费者）。 */
export const __test = {
	migratePreset,
	ensureAssistantSeedRows,
	initialToolPolicy,
	globalToolNames,
	readLegacyAssistantConfig,
	readGuardState,
	guardStateFile,
	hostCompatUiFile,
	composeCompatEntry,
	reportCompat,
	handle
};
