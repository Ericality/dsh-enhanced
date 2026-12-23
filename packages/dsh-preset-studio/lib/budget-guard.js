/**
 * @ericality/dsh-preset-studio/budget-guard — 预算守卫行（始终挂载，数字实时读）。
 *
 * 它不产生任何模型可见工具、也不进提示词，所以可以随时改：执行时实时读
 * presets/<presetId>/preset.json 的 budget，对话中临时放大/缩小上限、或切到
 * 「仅规则提示」都会立刻生效，不需要新会话、不影响提示词缓存。
 *
 * 行为：
 *   - 每用户回合统计 web_search / web_fetch 次数（新用户消息清零）；
 *   - budget.mode === "hard" 时超限拒绝，并返回收口提示；
 *   - budget.mode === "advisory" 时不拦截（只由规则文案提示）；
 *   - 读取失败沿用上次成功值，再失败用默认值并记日志。
 */
import { statSync } from "node:fs";
import z from "@deepseek-ai/schemastery";
import { DEFAULT_BUDGET, normalizeBudget } from "./definition.js";
import { presetFile } from "./paths.js";
import { readJsonFile } from "./json-read.js";

export const name = "budget-guard";
export const inject = ["tools"];

export const Config = z.object({
	/** 所属预设 id（实时读该预设的 budget）。 */
	presetId: z.string().required()
});

export function apply(ctx, config) {
	const presetId = config.presetId;
	let lastGood = { ...DEFAULT_BUDGET };
	let lastMtime = -1;
	const counters = new WeakMap();

	/** 实时读取预算；文件未变时复用上次结果（stat 一次，成本可忽略）。 */
	const readBudget = () => {
		try {
			const info = statSync(presetFile(presetId));
			if (info.mtimeMs !== lastMtime) {
				const preset = readJsonFile(presetFile(presetId));
				lastGood = normalizeBudget(preset?.budget);
				lastMtime = info.mtimeMs;
			}
			return lastGood;
		} catch (err) {
			try {
				ctx.logger?.warn?.(`budget-guard(${presetId}): 预算读取失败，沿用上次值: ${String(err?.message ?? err)}`);
			} catch { /* 日志失败不影响守卫 */ }
			return lastGood;
		}
	};

	ctx.on("agent/pre-step", async ({ agent, messages }, next) => {
		if (Array.isArray(messages) && messages.some((message) => message?.source?.kind === "user")) counters.delete(agent);
		return next();
	});

	ctx.on("tools/pre-execute", async (exec, next) => {
		const budget = readBudget();
		if (budget.mode !== "hard") return next();
		const caps = { web_search: budget.searchMax, web_fetch: budget.fetchMax };
		const cap = caps[exec?.name];
		if (cap === undefined) return next();
		const agent = exec?.agent;
		if (agent === null || agent === undefined) return next();
		const counts = counters.get(agent) ?? {};
		const used = (counts[exec.name] ?? 0) + 1;
		counts[exec.name] = used;
		counters.set(agent, counts);
		if (used <= cap) return next();
		return {
			kind: "deny",
			reason: `本轮 ${exec.name} 调用已达上限 ${cap} 次（预设预算，可在预设工作室实时调整）。请停止继续取证，基于已有证据直接作答；如关键事实仍缺失，请在回答中标注不确定并说明还缺什么。`
		};
	});
}
