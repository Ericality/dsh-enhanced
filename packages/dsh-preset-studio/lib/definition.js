/**
 * 预设定义拼装（纯函数，不依赖宿主服务）：
 *   preset.json 数据 + 保存时编译好的规则快照 → 注册进 agentPresets 的定义
 *   （规则注入行 + 固定插件行 + 预算守卫行）。
 *
 * 冻结与实时的分工：
 *   - 规则快照随预设修订冻结（进提示词，改文字会撞前缀缓存）；
 *   - 预算守卫行始终挂载，但只带 presetId、不带数字：执行时实时读 preset.json 的预算，
 *     因此对话中临时放大/缩小上限或切换模式都能立刻生效，不影响提示词。
 */

export const RULES_PLUGIN = "@ericality/dsh-preset-studio/preset-rules";
export const BUDGET_PLUGIN = "@ericality/dsh-preset-studio/budget-guard";
export const DEFAULT_BUDGET = Object.freeze({ mode: "advisory", searchMax: 3, fetchMax: 6 });

/** 预算字段规范化（非法/缺省回落默认值）。 */
export function normalizeBudget(raw) {
	const budget = raw && typeof raw === "object" ? raw : {};
	const mode = budget.mode === "hard" ? "hard" : "advisory";
	const searchMax = Number(budget.searchMax);
	const fetchMax = Number(budget.fetchMax);
	return {
		mode,
		searchMax: Number.isInteger(searchMax) && searchMax >= 0 && searchMax <= 50 ? searchMax : DEFAULT_BUDGET.searchMax,
		fetchMax: Number.isInteger(fetchMax) && fetchMax >= 0 && fetchMax <= 50 ? fetchMax : DEFAULT_BUDGET.fetchMax
	};
}

/** 剔除由工作室动态生成的行（规则注入行、预算守卫行），防止 preset.json 里重复。 */
export function stripManagedRows(plugins) {
	return (Array.isArray(plugins) ? plugins : []).filter((row) => {
		const rowName = String(row?.name ?? "");
		return rowName !== RULES_PLUGIN && rowName !== BUDGET_PLUGIN;
	});
}

/**
 * 按预设数据与规则快照生成注册用定义：规则注入行 + 固定插件行 + 预算守卫行。
 * @param preset preset.json 数据
 * @param compiledPrompt 保存时编译好的规则快照（空则抛错，让预设带 reason 显示加载失败）
 */
export function buildDefinition(preset, compiledPrompt) {
	const id = String(preset?.id ?? "");
	if (id.length === 0) throw new Error("预设缺少 id");
	const text = String(compiledPrompt ?? "");
	if (text.trim().length === 0) throw new Error(`预设 ${id} 的规则快照为空`);
	const plugins = [
		{
			id: "preset-rules",
			name: RULES_PLUGIN,
			config: { presetId: id, text, includeRuntimeContext: false }
		},
		...JSON.parse(JSON.stringify(stripManagedRows(preset?.plugins))),
		{
			id: "budget-guard",
			name: BUDGET_PLUGIN,
			config: { presetId: id }
		}
	];
	return {
		id,
		name: preset.name,
		description: preset.description,
		order: preset.order,
		plugins
	};
}
