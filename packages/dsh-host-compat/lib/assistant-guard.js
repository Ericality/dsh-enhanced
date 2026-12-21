/**
 * @ericality/dsh-host-compat/assistant-guard — 助手 preset 作用域的限制插件
 *
 * 挂载位置：host-compat 包 cordis.patch.yml 里 assistant preset 的 plugins 末行
 *   name: '@ericality/dsh-host-compat/assistant-guard'
 * 作用：assistant preset 的 scope 链上（preset scope → agent scope）对宿主全局工具层做
 *   `ctx.tools.restrict({ deny })`：被屏蔽插件注册的工具不出现在该 preset 会话的模型工具面。
 *   插件本体不卸载、其它 preset 的会话不在同一条 scope 链上 ⇒ 不受影响。
 *
 * 配置：与宿主面共用 host-compat 的 ui.json（host-compat 主入口写、本插件只读），键
 *   assistant: { enabled: boolean, allowed: string[] }；缺省 = { enabled:true, allowed:[] }
 *   = 助手模式下屏蔽全部已纳入的非官方插件工具。
 * 生效时点：每 2s 轮询配置/工具注册变化后重算（可用 DSH_HOST_COMPAT_ASSISTANT_POLL_MS 覆盖），
 *   新会话与进行中会话的下一步都读新限制；进程内共享同一 preset scope，开关改动不需要重启。
 * 诊断：把最近一次实际生效的 deny 列表与可见工具名写 <statusRoot>/assistant-guard.json（0600），
 *   供面板「助手模式」页与证据读取；写盘失败只告警不回滚限制、不抛。
 * 纪律：永不 throw（preset 行激活失败会让整个 assistant preset 不可用）；缺 tools 服务时如实记错并空转。
 */

import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { ASSISTANT_TOOL_MAP, ASSISTANT_TOOL_MAP_META, HOST_ALLOW_TOOLS, isMappedPackage, deriveMcpGroups } from "./assistant-tools.js";
import { STATE_KEYS, readStateDoc, writeStateDoc } from "./state-store.js";

export const name = "host-compat-assistant-guard";
/** 只依赖工具注册表：restrict 必须在有 scope 的 preset 上下文里调用。 */
export const inject = ["tools"];

const GUARD_VERSION = "0.1.24";
const STATE_FILE = "assistant-guard.json";
const DEFAULT_POLL_MS = 2000;
const HEARTBEAT_MS = 60000;

/** 助手模式配置缺省值（与主入口 index.js 的 ASSISTANT_DEFAULTS 同口径）。 */
export const ASSISTANT_DEFAULTS = Object.freeze({ enabled: true, allowed: Object.freeze([]) });

function statusRoot() {
	return process.env.DSH_COMPAT_DIR || join(process.env.DSH_HOME || join(homedir(), ".dsh"), "plugin-data", "host-compat");
}
function uiFile() {
	return process.env.DSH_HOST_COMPAT_UI_FILE || join(statusRoot(), "ui.json");
}
function guardFile() {
	return join(statusRoot(), STATE_FILE);
}

/** 规范化 assistant 配置：缺省开启；allowed 去重为字符串数组。 */
export function normalizeAssistantConfig(raw) {
	const a = raw && typeof raw === "object" ? raw : {};
	const allowed = Array.isArray(a.allowed) ? [...new Set(a.allowed.filter((v) => typeof v === "string" && v))] : [];
	return { enabled: a.enabled !== false, allowed };
}

/** 读 ui.json 里的 assistant 配置（只读；任何异常回落缺省）。 */
export function readAssistantConfig(file = uiFile()) {
	try {
		// 默认路径：先读 SQLite 真源（ui 文档）；helper 缺失/坏库时退回 ui.json 兼容镜像。
		if (file === uiFile()) {
			const r = readStateDoc(STATE_KEYS.ui, null);
			if (r.ok) return normalizeAssistantConfig(r.found ? r.value?.assistant : null);
		}
		const raw = JSON.parse(readFileSync(file, "utf8"));
		return normalizeAssistantConfig(raw?.assistant);
	} catch {
		return normalizeAssistantConfig(null);
	}
}

/** 纯函数：按配置算「应屏蔽工具名」的全集（未按当前已注册工具裁剪）。
 *  口径 = **白名单**：助手会话只保留 HOST_ALLOW_TOOLS（联网搜索/抓取/提问/读文件/查工作区/read_image/bash/python-SVG/present/改会话标题）+ 已手动开启插件的工具 +
 *  已手动开启 MCP 分组的工具；其余宿主工具（命令/文件编辑/团队任务板/子 agent/任务队列/定时/目标/MCP 记忆等）
 *  一律默认屏蔽。新工具无需改表也会自动落入屏蔽（默认安全）。 */
export function computeDesiredDeny(config, knownToolNames = []) {
	const cfg = normalizeAssistantConfig(config);
	if (!cfg.enabled) return [];
	const known = [...new Set((Array.isArray(knownToolNames) ? knownToolNames : []).filter((n) => typeof n === "string" && n))];
	if (!known.length) return [];
	const permit = new Set(HOST_ALLOW_TOOLS);
	for (const [pkg, tools] of Object.entries(ASSISTANT_TOOL_MAP)) {
		if (!isMappedPackage(pkg)) continue;
		if (!cfg.allowed.includes(pkg)) continue;
		for (const tool of tools) permit.add(tool);
	}
	for (const group of deriveMcpGroups(known)) {
		if (!cfg.allowed.includes(group.id)) continue;
		for (const tool of group.tools) permit.add(tool);
	}
	return known.filter((name) => !permit.has(name)).sort();
}

/** 从 ctx.tools.restrict 的 unknown-name 错误里解析宿主当前 known 全局工具名（用于卸载后重试）。 */
function parseKnownFromRestrictError(message) {
	const idx = String(message || "").indexOf("known global tools: ");
	if (idx < 0) return null;
	const tail = String(message).slice(idx + "known global tools: ".length).trim();
	if (!tail || tail === "(none)") return [];
	return tail.split(",").map((s) => s.trim()).filter(Boolean);
}

/** 纯集合比较（顺序无关）。 */
function sameSet(a, b) {
	if (a.length !== b.length) return false;
	const set = new Set(a);
	for (const item of b) if (!set.has(item)) return false;
	return true;
}

function writeJson0600(file, value) {
	try {
		mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
		const tmp = `${file}.tmp-${process.pid}`;
		writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
		try { chmodSync(tmp, 0o600); } catch { /* 文件系统不支持 chmod ⇒ 忽略 */ }
		renameSync(tmp, file);
		try { chmodSync(file, 0o600); } catch { /* 同上 */ }
		return true;
	} catch {
		return false;
	}
}

/**
 * 装配限制器（永不 throw）：返回 runtime 供自测读取；生产由 preset 行调用 apply。
 * @param ctx preset scope 上下文（有 tools 服务与 scope 键）
 * @param options 可选注入：{ pollMs, file, logger }（自测用；生产不传）
 */
export function createGuard(ctx, options = {}) {
	const pollMs = Number.isFinite(options.pollMs) && options.pollMs > 0 ? options.pollMs : (Number(process.env.DSH_HOST_COMPAT_ASSISTANT_POLL_MS) || DEFAULT_POLL_MS);
	const cfgFile = options.file || uiFile();
	const logger = options.logger || (() => {});
	const state = {
		known: new Set(),        // 自挂载以来见过的全局工具名（restriction 后 definitions 不再返回被屏蔽者，故累计）
		appliedNames: [],        // 当前实际生效的 deny 列表
		appliedEnabled: null,    // 上次生效时的 master 状态（用于识别开关变化）
		dispose: null,           // ctx.tools.restrict 的 disposer
		errors: 0,
		lastError: null,
		reconciles: 0,
		applies: 0,
		lastWriteAt: 0
	};

	function logWarn(message) {
		try { logger.warn?.(`dsh-host-compat assistant-guard: ${message}`); } catch { /* 日志不可用 ⇒ 静默 */ }
	}

	/** 当前 preset scope 可见定义（restriction 后）；记录见过的工具名累计集。 */
	function visibleToolNames() {
		const names = [];
		try {
			const defs = ctx?.tools?.definitions ? ctx.tools.definitions() : [];
			for (const def of defs || []) if (def && typeof def.name === "string") names.push(def.name);
		} catch (err) {
			state.errors += 1;
			state.lastError = `definitions:${String(err?.message ?? err)}`;
		}
		for (const n of names) state.known.add(n);
		return names;
	}

	function writeState(cfg, desired, visible, visibleBefore) {
		const now = Date.now();
		const next = {
			schema: 1,
			version: GUARD_VERSION,
			preset: "assistant",
			at: new Date(now).toISOString(),
			master: cfg.enabled === true,
			allowed: cfg.allowed,
			appliedDeny: state.appliedNames,
			appliedCount: state.appliedNames.length,
			desiredDeny: desired,
			knownTools: [...state.known].sort(),
			knownCount: state.known.size,
			visibleTools: visible.slice().sort(),
			visibleCount: visible.length,
			visibleBefore: (visibleBefore || visible).slice().sort(),
			visibleBeforeCount: (visibleBefore || visible).length,
			errors: state.errors,
			lastError: state.lastError,
			reconciles: state.reconciles,
			applies: state.applies,
			mappedAt: ASSISTANT_TOOL_MAP_META.generatedAt,
			hostTools: (() => {
				try {
					const known = [...state.known];
					const allow = new Set(HOST_ALLOW_TOOLS);
					const hostOnly = known.filter((n) => !allow.has(n) && !/^mcp__/.test(n) && !HOST_ALLOW_TOOLS.includes(n));
					return { allow: [...HOST_ALLOW_TOOLS], knownCount: known.length, hostOnlyCount: hostOnly.length };
				} catch { return { allow: [], knownCount: 0, hostOnlyCount: 0 }; }
			})(),
			mcp: (() => {
				try {
					const groups = deriveMcpGroups([...state.known]).map((g) => ({
						id: g.id, title: g.title, toolCount: g.tools.length,
						blocked: cfg.enabled ? !cfg.allowed.includes(g.id) : false
					}));
					return { groups, blockedTools: cfg.enabled ? groups.filter((g) => g.blocked).reduce((n, g) => n + g.toolCount, 0) : 0 };
				} catch { return { groups: [], blockedTools: 0 }; }
			})(),
			files: { ui: cfgFile, state: guardFile() }
		};
		// 真源：SQLite KV（helper 缺失/坏库时退回旧 JSON）；兼容镜像仍写 assistant-guard.json。
		const w = writeStateDoc(STATE_KEYS.guard, next);
		if (!w.ok && w.mode === "sqlite") logWarn(`诊断写库失败（限制本身不受影响）: ${String(w.error ?? "未知原因")}`);
		if (!writeJson0600(guardFile(), next)) logWarn("诊断文件写盘失败（限制本身不受影响）");
		state.lastWriteAt = now;
	}

	/** 重算并应用限制；配置/工具集未变时只做轻量检查。返回是否做了 apply。 */
	function reconcile(force = false) {
		state.reconciles += 1;
		try {
			const visibleBefore = visibleToolNames();
			const cfg = readAssistantConfig(cfgFile);
			const desiredAll = computeDesiredDeny(cfg, [...state.known]);
			const desired = desiredAll.filter((n) => state.known.has(n));
			const changed = force || cfg.enabled !== state.appliedEnabled || !sameSet(desired, state.appliedNames);
			let applied = false;
			if (changed) {
				if (desired.length === 0) {
					if (state.dispose) {
						try { state.dispose(); } catch (err) { logWarn(`解除限制失败: ${String(err?.message ?? err)}`); }
						state.dispose = null;
					}
					state.appliedNames = [];
					state.appliedEnabled = cfg.enabled;
					applied = true;
				} else if (typeof ctx?.tools?.restrict === "function") {
					let disposer = null;
					let appliedSet = desired;
					try {
						// 先挂新限制再放旧限制：两枚 deny 集合的交集仍是并集子集，不会短暂放开已屏蔽工具。
						disposer = ctx.tools.restrict({ deny: desired });
					} catch (err) {
						// 工具可能已随插件卸载而消失（同名 deny 会报 unknown）；从错误信息的 known 清单重试一次，
						// 并把这次重算后的集合作为当前生效集合（避免一次失败后永久卡在旧限制）。
						const known = parseKnownFromRestrictError(String(err?.message ?? err));
						if (known && known.length) {
							const filtered = desired.filter((n) => known.includes(n));
							try { disposer = ctx.tools.restrict({ deny: filtered }); appliedSet = filtered; } catch (retryErr) {
								state.errors += 1;
								state.lastError = `restrict:${String(retryErr?.message ?? retryErr)}`;
								logWarn(`restrict 失败（保留上一次限制）: ${state.lastError}`);
								return applied;
							}
						} else {
							state.errors += 1;
							state.lastError = `restrict:${String(err?.message ?? err)}`;
							logWarn(`restrict 失败（保留上一次限制）: ${state.lastError}`);
							return applied;
						}
					}
					const old = state.dispose;
					state.dispose = disposer;
					state.appliedNames = appliedSet;
					state.appliedEnabled = cfg.enabled;
					state.applies += 1;
					applied = true;
					if (old) {
						try { old(); } catch (err) { logWarn(`旧限制释放失败: ${String(err?.message ?? err)}`); }
					}
				} else {
					state.errors += 1;
					state.lastError = "tools.restrict 不可用";
				}
			}
			// 诊断：变化时写；否则最多每 60s 心跳一次（evidence / 面板读 at 与当前工具面）
			// visibleTools 取应用后的可见面（= 模型工具面读数），visibleBefore 保留应用前对照。
			if (applied || Date.now() - state.lastWriteAt >= HEARTBEAT_MS) writeState(cfg, desired, applied ? visibleToolNames() : visibleBefore, visibleBefore);
			return applied;
		} catch (err) {
			state.errors += 1;
			state.lastError = `reconcile:${String(err?.message ?? err)}`;
			logWarn(`reconcile 异常（已吞）: ${state.lastError}`);
			return false;
		}
	}

	const timer = setInterval(() => reconcile(false), pollMs);
	try { timer.unref?.(); } catch { /* 无 unref 面 ⇒ 保持默认 */ }
	reconcile(true);

	return {
		reconcile,
		state,
		get: () => ({ appliedDeny: state.appliedNames.slice(), known: [...state.known].sort(), errors: state.errors, lastError: state.lastError }),
		dispose: () => {
			try { clearInterval(timer); } catch { /* 忽略 */ }
			if (state.dispose) { try { state.dispose(); } catch { /* 忽略 */ } state.dispose = null; }
		}
	};
}

/** Cordis 插件入口：preset 行挂载时调用。任何异常都吞掉（不能拖垮 preset 装配）。 */
export function apply(ctx) {
	try {
		const guard = createGuard(ctx, {});
		try { ctx.effect(() => () => guard.dispose()); } catch { /* 无 effect 面 ⇒ 进程退出时随 scope 释放 */ }
	} catch (err) {
		try { ctx?.logger?.warn?.(`dsh-host-compat assistant-guard: apply 异常已忽略: ${String(err?.message ?? err)}`); } catch { /* 忽略 */ }
	}
}

/** 离线自测钩子（仅供 evidence 探针使用；生产无消费者）。 */
export const __test = { normalizeAssistantConfig, computeDesiredDeny, createGuard, guardFile, uiFile, ASSISTANT_TOOL_MAP_META };
