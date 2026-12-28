/**
 * @ericality/dsh-preset-studio/tool-tags — 工具标签与预设工具策略（纯函数，无宿主依赖）
 *
 * 背景（2026-12-07 用户要求「宿主层的工具禁用移动到预设工作室，建立 tag」）：
 *   工具禁用原先在「宿主适配层」（host-compat）面板里按插件逐项开关，属宿主层配置；
 *   现改为**预设级工具策略**：每个预设各自选择允许/屏蔽的工具面，并按 **tag（工具分组）**
 *   批量选择。本模块是标签表与策略计算的唯一真源：宿主侧 guard、RPC、客户端展示数据都从这里来。
 *
 * 语义（与 chat 前缀缓存的取舍）：
 *   · mode = "all"   不限制（默认；deny 恒为空）；
 *   · mode = "allow" 白名单：除 allowTags 下的工具与 allowTools 单点外全部屏蔽；
 *   · mode = "deny"  黑名单：只屏蔽 denyTags 下的工具与 denyTools；
 *   · enabled = false 总开关关闭 ⇒ 不产生任何限制（等价 mode all）；
 *   · denyTools 恒为最终否决（两种模式都生效）。
 *   guard 在 preset scope 对**宿主全局工具层**调 ctx.tools.restrict({deny})；预设自带的
 *   preset 行工具仍由 preset 的 plugins 行决定（不在本策略范围内，避免误伤）。
 *
 * 维护口径：新增插件工具或改工具名时同批更新 PLUGIN_TOOL_MAP 与 OFFICIAL_TOOL_TAGS；
 *   未登记的工具自动落入「其它」标签，仍可逐个开关（不会静默消失）。
 */

/** 策略默认值（新预设 / 缺键时的回落）。assistant 由 seed 提供更具体的默认。 */
export const TOOL_POLICY_SCHEMA = 1;

/** 宿主全局层工具（base 组合自带，官方工具）→ tag。未列出的官方工具落 other。 */
export const OFFICIAL_TOOL_TAGS = Object.freeze({
	web_search: "web",
	web_fetch: "web",
	read: "read",
	glob: "read",
	grep: "read",
	read_image: "read",
	lsp: "read",
	list_workspace: "read",
	list_session: "read",
	write: "write",
	edit: "write",
	apply_patch: "write",
	str_replace_editor: "write",
	bash: "exec",
	pwsh: "exec",
	shell: "exec",
	ask_user_question: "interact",
	present: "interact",
	send_message: "interact",
	session_rename: "interact",
	session_send_message: "interact",
	subagent: "agent",
	subagent_fork: "agent",
	list_agents: "agent",
	interrupt_agent: "agent",
	wait_agent: "agent",
	list_subagent_models: "agent",
	create_goal: "agent",
	get_goal: "agent",
	update_goal: "agent",
	exit_plan_mode: "agent",
	team_task_create: "agent",
	team_task_get: "agent",
	team_task_list: "agent",
	team_task_update: "agent",
	todo_write: "jobs",
	job_list: "jobs",
	job_output: "jobs",
	job_kill: "jobs",
	schedule_create: "jobs",
	schedule_list: "jobs",
	schedule_view: "jobs",
	schedule_edit: "jobs",
	skill: "jobs"
});

/** 自家插件注册的宿主全局工具 → tag（tag id 用 plugin:<族>，标签面按族聚合）。 */
export const PLUGIN_TOOL_TAGS = Object.freeze({
	"@ericality/dsh-taskqueue": ["queue_add", "queue_list", "queue_cancel", "queue_edit", "queue_runnow"],
	"@ericality/dsh-cost-ledger": ["session_cost"],
	"@ericality/dsh-memory-curator": ["memory_curate", "memory_curate_bench"],
	"@ericality/dsh-fileserve": ["fileserve"],
	"@ericality/dsh-graceful-restart": ["graceful_restart"]
});

/** 工具 → 插件包（反查表；由 PLUGIN_TOOL_TAGS 生成，避免两处维护）。 */
export const TOOL_TO_PLUGIN = Object.freeze(
	Object.fromEntries(
		Object.entries(PLUGIN_TOOL_TAGS).flatMap(([pkg, tools]) => tools.map((tool) => [tool, pkg]))
	)
);

/**
 * 标签定义（顺序即界面顺序）。`family` 用于同族插件聚合；`tools` 为空表示动态分组：
 *   · mcp:<server> 按工具名前缀 `mcp__<server>__` 动态归属；
 *   · other 收一切未登记工具。
 */
export const TAG_DEFS = Object.freeze([
	{ id: "web", label: "联网", en: "Web", order: 10, tools: ["web_search", "web_fetch"] },
	{ id: "read", label: "读取", en: "Read", order: 20, tools: ["read", "glob", "grep", "read_image", "lsp", "list_workspace", "list_session"] },
	{ id: "write", label: "写入", en: "Write", order: 30, tools: ["write", "edit", "apply_patch", "str_replace_editor"] },
	{ id: "exec", label: "执行", en: "Execute", order: 40, tools: ["bash", "pwsh", "shell"] },
	{ id: "interact", label: "交互与展示", en: "Interact", order: 50, tools: ["ask_user_question", "present", "send_message", "session_rename", "session_send_message"] },
	{ id: "agent", label: "团队与子代理", en: "Agents", order: 60, tools: ["subagent", "subagent_fork", "list_agents", "interrupt_agent", "wait_agent", "list_subagent_models", "create_goal", "get_goal", "update_goal", "exit_plan_mode", "team_task_create", "team_task_get", "team_task_list", "team_task_update"] },
	{ id: "jobs", label: "任务与作业", en: "Jobs", order: 70, tools: ["todo_write", "job_list", "job_output", "job_kill", "schedule_create", "schedule_list", "schedule_view", "schedule_edit", "skill"] },
	{ id: "plugin:queue", label: "插件 · 任务队列", en: "Plugin · Queue", order: 100, tools: PLUGIN_TOOL_TAGS["@ericality/dsh-taskqueue"], family: "@ericality/dsh-taskqueue" },
	{ id: "plugin:cost", label: "插件 · 费用账本", en: "Plugin · Cost", order: 110, tools: PLUGIN_TOOL_TAGS["@ericality/dsh-cost-ledger"], family: "@ericality/dsh-cost-ledger" },
	{ id: "plugin:memory", label: "插件 · 记忆整理", en: "Plugin · Memory", order: 120, tools: PLUGIN_TOOL_TAGS["@ericality/dsh-memory-curator"], family: "@ericality/dsh-memory-curator" },
	{ id: "plugin:files", label: "插件 · 文件服务", en: "Plugin · Files", order: 130, tools: PLUGIN_TOOL_TAGS["@ericality/dsh-fileserve"], family: "@ericality/dsh-fileserve" },
	{ id: "plugin:ops", label: "插件 · 运维", en: "Plugin · Ops", order: 140, tools: PLUGIN_TOOL_TAGS["@ericality/dsh-graceful-restart"], family: "@ericality/dsh-graceful-restart" },
	{ id: "other", label: "其它", en: "Other", order: 900, tools: [] }
]);

const TAG_BY_ID = new Map(TAG_DEFS.map((tag) => [tag.id, tag]));

/** 工具名 → tag id（MCP 动态前缀优先，其次显式表，未知落 other）。 */
export function tagOfTool(name) {
	const tool = String(name ?? "");
	if (!tool) return "other";
	const mcp = /^mcp__([A-Za-z0-9_-]+)__/.exec(tool);
	if (mcp) return `mcp:${mcp[1]}`;
	if (Object.prototype.hasOwnProperty.call(OFFICIAL_TOOL_TAGS, tool)) return OFFICIAL_TOOL_TAGS[tool];
	if (Object.prototype.hasOwnProperty.call(TOOL_TO_PLUGIN, tool)) {
		const pkg = TOOL_TO_PLUGIN[tool];
		const found = TAG_DEFS.find((tag) => tag.family === pkg);
		if (found) return found.id;
		return "other";
	}
	// 兼容 MCP 服务以裸名注册的情况（实测部分部署把 server 前缀去掉了）：memory_* 归 MCP 记忆组
	if (/^memory_/.test(tool)) return "mcp:memory";
	return "other";
}

/** 工具是否官方宿主工具（非插件、非 MCP）。 */
export function isOfficialTool(name) {
	return Object.prototype.hasOwnProperty.call(OFFICIAL_TOOL_TAGS, String(name ?? ""));
}

/**
 * 把一组已知工具名编成标签目录：`{ tags:[{id,label,en,order,tools:[…],count}], otherCount }`。
 * 只返回 count>0 的标签（other 也只在有未分类工具时出现）。
 */
export function buildTagCatalog(knownNames = []) {
	const byTag = new Map();
	for (const raw of Array.isArray(knownNames) ? knownNames : []) {
		const name = String(raw ?? "");
		if (!name) continue;
		const tag = tagOfTool(name);
		if (!byTag.has(tag)) byTag.set(tag, []);
		byTag.get(tag).push(name);
	}
	const tags = [];
	for (const [tagId, tools] of byTag) {
		const def = TAG_BY_ID.get(tagId) ?? {
			id: tagId,
			label: tagId.startsWith("mcp:") ? `MCP · ${tagId.slice(4)}` : tagId,
			en: tagId,
			order: tagId.startsWith("mcp:") ? 200 : 800,
			tools: []
		};
		const sorted = [...new Set(tools)].sort();
		tags.push({
			id: tagId,
			label: def.label,
			en: def.en ?? def.label,
			order: def.order,
			family: def.family ?? null,
			tools: sorted,
			count: sorted.length
		});
	}
	tags.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
	return { tags, totalTools: tags.reduce((sum, tag) => sum + tag.count, 0) };
}

/** 单条 tag 的工具全集（含 mcp:<server> 动态组）。 */
export function toolsOfTag(tagId, knownNames = []) {
	const known = [...new Set((Array.isArray(knownNames) ? knownNames : []).map(String))];
	return known.filter((name) => tagOfTool(name) === tagId).sort();
}

/* ---------------- 预设工具策略：规范化 / 校验 / 计算 ---------------- */

const asStringArray = (raw) => [
	...new Set((Array.isArray(raw) ? raw : []).map((v) => String(v ?? "").trim()).filter((v) => v.length > 0))
];

/** 策略缺省：除 assistant 走 seed 外，新预设默认不限制。 */
export function defaultToolPolicy(presetId) {
	return {
		schema: TOOL_POLICY_SCHEMA,
		enabled: true,
		mode: String(presetId ?? "") === "assistant" ? "allow" : "all",
		allowTags: [],
		allowTools: [],
		denyTags: [],
		denyTools: []
	};
}

/** 规范化（永不 throw；未知字段丢弃；非法值回落默认）。 */
export function normalizeToolPolicy(raw, presetId) {
	const base = defaultToolPolicy(presetId);
	const src = raw && typeof raw === "object" ? raw : {};
	const mode = src.mode === "allow" || src.mode === "deny" || src.mode === "all" ? src.mode : base.mode;
	const knownTags = new Set(TAG_DEFS.map((tag) => tag.id));
	const filterTags = (list) => asStringArray(list).filter((id) => knownTags.has(id) || /^mcp:[A-Za-z0-9_-]+$/.test(id));
	return {
		schema: TOOL_POLICY_SCHEMA,
		enabled: src.enabled !== false,
		mode,
		// 非 allow 模式保留用户勾选（切回 allow 不丢），但不参与计算
		allowTags: filterTags(src.allowTags),
		allowTools: asStringArray(src.allowTools),
		denyTags: filterTags(src.denyTags),
		denyTools: asStringArray(src.denyTools)
	};
}

/** 严格校验（save 用；非法抛错给客户端中文提示）。 */
export function validateToolPolicy(raw, presetId) {
	const src = raw && typeof raw === "object" ? raw : {};
	if (src.enabled !== undefined && typeof src.enabled !== "boolean") throw new Error("工具策略 enabled 必须是布尔值");
	if (src.mode !== undefined && !["all", "allow", "deny"].includes(src.mode)) throw new Error("工具策略 mode 只能是 all / allow / deny");
	for (const key of ["allowTags", "allowTools", "denyTags", "denyTools"]) {
		if (src[key] === undefined) continue;
		if (!Array.isArray(src[key]) || src[key].some((v) => typeof v !== "string")) throw new Error(`工具策略 ${key} 必须是字符串数组`);
	}
	if (asStringArray(src.allowTags).length > 200 || asStringArray(src.denyTags).length > 200) throw new Error("标签选择过多");
	if (asStringArray(src.allowTools).length > 300 || asStringArray(src.denyTools).length > 300) throw new Error("工具选择过多");
	return normalizeToolPolicy(src, presetId);
}

/**
 * 计算「应屏蔽工具名」（未按当前已注册工具裁剪的闭集；调用方再与 known 取交集）。
 *
 * @param policy 规范化后的策略
 * @param knownNames 当前宿主全局工具名
 * @returns {string[]} 排序后的 deny 列表
 */
export function computeDeny(policy, knownNames = []) {
	const cfg = normalizeToolPolicy(policy, "");
	if (cfg.enabled === false || cfg.mode === "all") return [];
	const known = [...new Set((Array.isArray(knownNames) ? knownNames : []).map(String).filter(Boolean))];
	if (known.length === 0) return [];
	const deny = new Set();
	if (cfg.mode === "allow") {
		const permit = new Set(cfg.allowTools);
		for (const tag of cfg.allowTags) for (const tool of toolsOfTag(tag, known)) permit.add(tool);
		for (const name of known) if (!permit.has(name)) deny.add(name);
	} else if (cfg.mode === "deny") {
		for (const tag of cfg.denyTags) for (const tool of toolsOfTag(tag, known)) deny.add(tool);
	}
	for (const name of cfg.denyTools) if (known.includes(name)) deny.add(name);
	return [...deny].sort();
}

/** 给定 tag 在策略下的显式状态：`allow` | `deny` | `default`（供界面显示徽标）。 */
export function tagPolicyState(policy, tagId) {
	const cfg = normalizeToolPolicy(policy, "");
	if (cfg.allowTags.includes(tagId)) return "allow";
	if (cfg.denyTags.includes(tagId)) return "deny";
	return "default";
}

/** 工具在策略下的显式状态：`allow` | `deny` | `default`。 */
export function toolPolicyState(policy, toolName) {
	const cfg = normalizeToolPolicy(policy, "");
	const name = String(toolName ?? "");
	if (cfg.denyTools.includes(name)) return "deny";
	if (cfg.allowTools.includes(name)) return "allow";
	return "default";
}

/**
 * 旧宿主适配层（host-compat ui.json 的 assistant 配置）→ 新预设工具策略的迁移映射。
 *   legacy = `{ enabled, allowed: ["@ericality/dsh-taskqueue", "mcp:memory", …] }`
 *   · allowed 里的包名 → 该包在宿主全局层注册的工具名（allowTools）；
 *   · allowed 里的 `mcp:<server>` → 该 server 前缀下的工具名（allowTools）。
 * 只做纯映射；不读写文件（读 legacy 由 index.js 负责）。
 */
export function migrateLegacyAssistantPolicy(legacy, knownNames, presetId = "assistant", basePolicy) {
	const base = normalizeToolPolicy(basePolicy ?? defaultToolPolicy(presetId), presetId);
	if (legacy === null || typeof legacy !== "object") return base;
	const known = [...new Set((Array.isArray(knownNames) ? knownNames : []).map(String).filter(Boolean))];
	const allowTools = new Set(base.allowTools);
	const allowTags = new Set(base.allowTags);
	for (const id of asStringArray(legacy.allowed)) {
		if (id.startsWith("mcp:")) {
			// MCP 分组：静态迁移无法枚举客户端版本下的工具名 ⇒ 记为动态 tag（guard 每轮按前缀解析）
			allowTags.add(id);
			for (const name of known) if (tagOfTool(name) === id) allowTools.add(name);
			continue;
		}
		const tools = PLUGIN_TOOL_TAGS[id];
		if (Array.isArray(tools)) for (const tool of tools) if (known.length === 0 || known.includes(tool)) allowTools.add(tool);
	}
	return normalizeToolPolicy(
		{ ...base, enabled: legacy.enabled !== false, allowTools: [...allowTools].sort(), allowTags: [...allowTags].sort() },
		presetId
	);
}
