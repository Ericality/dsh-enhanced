/**
 * @ericality/dsh-preset-studio/tool-guard — 预设作用域工具策略守卫
 *
 * 挂载位置：预设定义里由 studio 动态生成的行（buildDefinition 追加）
 *   `{ id: "tool-guard", name: "@ericality/dsh-preset-studio/tool-guard", config: { presetId } }`
 *   ⇒ 该行只在对应预设的 scope 链上生效；标准/其它预设不在同一条链上，工具面不受影响。
 *
 * 职责（2026-12-07 用户要求「宿主层的工具禁用移动到预设工作室，建立 tag」）：
 *   每 <轮询> 读一次本预设 preset.json 的 `tools` 策略（mode/enabled/allowTags/allowTools/…），
 *   与 `ctx.tools.definitions()` 的宿主全局工具面求差，对 preset scope 调
 *   `ctx.tools.restrict({ deny })`。工具**本体不卸载**，只让被屏蔽项不进入该预设会话的模型工具面；
 *   改动在 ≤1 个轮询周期内对新会话与进行中会话的下一步生效（无需重启）。
 *
 * 纪律：
 *   · 永不 throw（preset 行激活失败会让整个预设不可用）；
 *   · 缺 tools 服务 / 读不到 preset.json ⇒ 如实记诊断并空转，不阻断 preset；
 *   · 只读预设数据，只写自有诊断文件（plugin-data/preset-studio/tool-guard/<presetId>.json，0600）。
 */
import { chmodSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { presetFile, studioRoot } from "./paths.js";
import { readJsonFile } from "./json-read.js";
import { computeDeny, normalizeToolPolicy, tagOfTool } from "./tool-tags.js";

export const name = "preset-studio-tool-guard";
/** 只依赖工具注册表：restrict 必须在有 scope 的 preset 上下文里调用。 */
export const inject = ["tools"];

const GUARD_VERSION = "0.1.3";
const DEFAULT_POLL_MS = 2000;
const HEARTBEAT_MS = 60000;

function envPollMs() {
	const v = Number(process.env.DSH_PRESET_STUDIO_TOOL_POLL_MS);
	return Number.isFinite(v) && v > 0 ? v : DEFAULT_POLL_MS;
}

function guardDir() {
	return join(studioRoot(), "tool-guard");
}
function guardFile(presetId) {
	return join(guardDir(), `${String(presetId || "unknown")}.json`);
}

function readJsonSafe(file) {
	try {
		return readJsonFile(file);
	} catch {
		return null;
	}
}

function writeJson0600(file, value) {
	try {
		mkdirSync(guardDir(), { recursive: true, mode: 0o700 });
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

/** 从 restrict 的 unknown-name 错误里解析宿主当前 known 全局工具名（工具卸载后重试一次）。 */
function parseKnownFromRestrictError(message) {
	const idx = String(message || "").indexOf("known global tools: ");
	if (idx < 0) return null;
	const tail = String(message).slice(idx + "known global tools: ".length).trim();
	if (!tail || tail === "(none)") return [];
	return tail.split(",").map((s) => s.trim()).filter(Boolean);
}

function sameSet(a, b) {
	if (a.length !== b.length) return false;
	const set = new Set(a);
	for (const item of b) if (!set.has(item)) return false;
	return true;
}

/** 读预设工具策略（缺键 ⇒ 默认；读失败 ⇒ null 表示本轮回落到「不动作」）。 */
export function readPresetPolicy(presetId) {
	const raw = readJsonSafe(presetFile(presetId));
	if (raw === null || typeof raw !== "object") return null;
	return normalizeToolPolicy(raw.tools, presetId);
}

/**
 * 装配守卫（永不 throw）。返回 runtime 供自测读取；生产由 preset 行调用 apply。
 * @param ctx preset scope 上下文（有 tools 服务与 scope 键）
 * @param options 可选注入：{ presetId, pollMs, logger, policyReader, definitions }
 */
export function createGuard(ctx, options = {}) {
	const presetId = String(options.presetId ?? options.preset ?? "").trim();
	const pollMs = Number.isFinite(options.pollMs) && options.pollMs > 0 ? options.pollMs : envPollMs();
	const logger = options.logger || ((level, message) => { try { ctx?.logger?.[level]?.(`dsh-preset-studio tool-guard[${presetId || "?"}]: ${message}`); } catch { /* 日志不可用 ⇒ 静默 */ } });
	const policyReader = typeof options.policyReader === "function" ? options.policyReader : () => readPresetPolicy(presetId);
	const definitions = typeof options.definitions === "function" ? options.definitions : () => {
		try { return ctx?.tools?.definitions ? ctx.tools.definitions() : []; } catch { return []; }
	};

	const state = {
		presetId,
		known: new Set(),        // 自挂载以来见过的宿主全局工具名（restriction 可能改变可见面 ⇒ 累计）
		appliedNames: [],        // 当前实际生效的 deny 列表
		appliedKey: null,        // 上次生效时的策略指纹（用于识别策略变化）
		dispose: null,           // ctx.tools.restrict 的 disposer
		mode: "unknown",
		enabled: null,
		errors: 0,
		lastError: null,
		reconciles: 0,
		applies: 0,
		lastWriteAt: 0
	};

	function currentKnownNames() {
		const names = [];
		try {
			for (const def of definitions() || []) if (def && typeof def.name === "string" && def.name) names.push(def.name);
		} catch (err) {
			state.errors += 1;
			state.lastError = `definitions:${String(err?.message ?? err)}`;
		}
		for (const name of names) state.known.add(name);
		return [...state.known].sort();
	}

	function writeState(policy, known, visibleAfter, visibleBefore) {
		const next = {
			schema: 1,
			version: GUARD_VERSION,
			presetId,
			at: new Date().toISOString(),
			enabled: policy?.enabled !== false,
			mode: policy?.mode ?? "unknown",
			allowTags: policy?.allowTags ?? [],
			allowTools: policy?.allowTools ?? [],
			denyTags: policy?.denyTags ?? [],
			denyTools: policy?.denyTools ?? [],
			appliedDeny: state.appliedNames,
			appliedCount: state.appliedNames.length,
			knownTools: known,
			knownCount: known.length,
			visibleTools: visibleAfter.slice().sort(),
			visibleCount: visibleAfter.length,
			visibleBefore: (visibleBefore || visibleAfter).slice().sort(),
			visibleBeforeCount: (visibleBefore || visibleAfter).length,
			tagged: (() => {
				try {
					return Object.fromEntries([...new Set(known.map((n) => tagOfTool(n)))].sort().map((tag) => [tag, known.filter((n) => tagOfTool(n) === tag).length]));
				} catch { return {}; }
			})(),
			errors: state.errors,
			lastError: state.lastError,
			reconciles: state.reconciles,
			applies: state.applies,
			files: { preset: presetFile(presetId), state: guardFile(presetId) }
		};
		if (!writeJson0600(guardFile(presetId), next)) logger("warn", "诊断文件写盘失败（限制本身不受影响）");
		state.lastWriteAt = Date.now();
	}

	function visibleToolNames() {
		const names = [];
		try {
			for (const def of definitions() || []) if (def && typeof def.name === "string") names.push(def.name);
		} catch { /* 读取失败 ⇒ 空集 */ }
		return names;
	}

	/** 重算并应用限制；返回是否真的 apply 了一次。 */
	function reconcile(force = false) {
		state.reconciles += 1;
		try {
			const visibleBefore = visibleToolNames();
			const known = currentKnownNames();
			const policy = policyReader() ?? null;
			if (policy === null) {
				state.errors += 1;
				state.lastError = `preset.json 不可读或格式错误: ${presetFile(presetId)}`;
				if (force || Date.now() - state.lastWriteAt >= HEARTBEAT_MS) writeState(null, known, visibleBefore, visibleBefore);
				return false;
			}
			state.mode = policy.mode;
			state.enabled = policy.enabled;
			const key = JSON.stringify([policy.enabled, policy.mode, policy.allowTags, policy.allowTools, policy.denyTags, policy.denyTools]);
			const desired = computeDeny(policy, known);
			const changed = force || key !== state.appliedKey || !sameSet(desired, state.appliedNames);
			let applied = false;
			if (changed) {
				if (desired.length === 0) {
					if (state.dispose) {
						try { state.dispose(); } catch (err) { logger("warn", `解除限制失败: ${String(err?.message ?? err)}`); }
						state.dispose = null;
					}
					state.appliedNames = [];
					state.appliedKey = key;
					applied = true;
				} else if (typeof ctx?.tools?.restrict === "function") {
					let disposer = null;
					let appliedSet = desired;
					try {
						// 先挂新限制再放旧限制：两枚 deny 的交集不会短暂放开已屏蔽工具。
						disposer = ctx.tools.restrict({ deny: desired });
					} catch (err) {
						// 工具可能刚随插件卸载而消失（同名 deny 会报 unknown）：从错误里的 known 清单重试一次。
						const knownNow = parseKnownFromRestrictError(String(err?.message ?? err));
						if (knownNow && knownNow.length) {
							const filtered = desired.filter((n) => knownNow.includes(n));
							try { disposer = ctx.tools.restrict({ deny: filtered }); appliedSet = filtered; } catch (retryErr) {
								state.errors += 1;
								state.lastError = `restrict:${String(retryErr?.message ?? retryErr)}`;
								logger("warn", `restrict 失败（保留上一次限制）: ${state.lastError}`);
								return applied;
							}
						} else {
							state.errors += 1;
							state.lastError = `restrict:${String(err?.message ?? err)}`;
							logger("warn", `restrict 失败（保留上一次限制）: ${state.lastError}`);
							return applied;
						}
					}
					const old = state.dispose;
					state.dispose = disposer;
					state.appliedNames = appliedSet;
					state.appliedKey = key;
					state.applies += 1;
					applied = true;
					if (old) {
						try { old(); } catch (err) { logger("warn", `旧限制释放失败: ${String(err?.message ?? err)}`); }
					}
				} else {
					state.errors += 1;
					state.lastError = "tools.restrict 不可用";
				}
			}
			if (applied || Date.now() - state.lastWriteAt >= HEARTBEAT_MS) writeState(policy, known, applied ? visibleToolNames() : visibleBefore, visibleBefore);
			return applied;
		} catch (err) {
			state.errors += 1;
			state.lastError = `reconcile:${String(err?.message ?? err)}`;
			logger("warn", `reconcile 异常（已吞）: ${state.lastError}`);
			return false;
		}
	}

	const timer = setInterval(() => reconcile(false), pollMs);
	try { timer.unref?.(); } catch { /* 无 unref 面 ⇒ 保持默认 */ }
	reconcile(true);

	return {
		reconcile,
		state,
		get: () => ({
			presetId,
			mode: state.mode,
			enabled: state.enabled,
			appliedDeny: state.appliedNames.slice(),
			known: [...state.known].sort(),
			errors: state.errors,
			lastError: state.lastError
		}),
		dispose: () => {
			try { clearInterval(timer); } catch { /* 忽略 */ }
			if (state.dispose) { try { state.dispose(); } catch { /* 忽略 */ } state.dispose = null; }
		}
	};
}

/** Cordis 插件入口：preset 行挂载时调用。任何异常都吞掉（不能拖垮 preset 装配）。 */
export function apply(ctx, config) {
	try {
		const presetId = String(config?.presetId ?? "").trim();
		if (!presetId) {
			try { ctx?.logger?.warn?.("dsh-preset-studio tool-guard: 缺少 presetId ⇒ 空转（不限制）"); } catch { /* 忽略 */ }
			return;
		}
		const guard = createGuard(ctx, { presetId });
		try { ctx.effect(() => () => guard.dispose()); } catch { /* 无 effect 面 ⇒ 随 scope 释放 */ }
	} catch (err) {
		try { ctx?.logger?.warn?.(`dsh-preset-studio tool-guard: apply 异常已忽略: ${String(err?.message ?? err)}`); } catch { /* 忽略 */ }
	}
}

/** 离线自测钩子（仅供 evidence 探针使用；生产无消费者）。 */
export const __test = { readPresetPolicy, createGuard, guardFile, guardDir };
