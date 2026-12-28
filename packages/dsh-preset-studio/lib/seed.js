/**
 * 首发预设与默认规则（只在数据目录里没有该预设时写入，绝不覆盖用户编辑）。
 *
 * 问答助手的工具行 = @ericality/dsh-host-compat 0.1.23 中 preset-assistant 的原清单：
 *   persona 行替换为 preset-rules 行；tool-web / tool-ask-user / tool-fs / tool-fs-search /
 *   tool-bash / tool-present / assistant-session-rename / compaction 组原样保留。
 * 0.4 对齐（2026-12-28，R9）：0.4 web-app 把多数工具行从全局层移进各 preset，故 assistant
 *   补 progress-updates、agent-instructions、tool-jobs、tool-schedule、skill-filesystem、tool-skill、
 *   command-goal、tool-goal、tool-subagent-control、tool-todo 与 compaction 组的 tool-result-pruner；
 *   存量 preset.json 由 index.js 的 ensureAssistantSeedRows 只补缺失行（不覆盖用户编辑）。
 * 工具策略守卫行（tool-guard）与预算守卫行（budget-guard）由工作室在注册时追加，不写进 preset.json。
 * 宿主适配层 0.1.24 起删除该 preset 声明，避免同 id 重复注册；0.1.25 起工具禁用迁到本工作室。
 */

export const SEED_VERSION = 3;

/** 预算默认值：3 次检索 / 6 次抓取；默认「仅规则提示」（不拦截工具）。 */
export const DEFAULT_BUDGET = Object.freeze({
	mode: "advisory",
	searchMax: 3,
	fetchMax: 6
});

/** 规则占位符：注入时按预算配置替换。 */
export const PLACEHOLDER_KEYS = Object.freeze(["budget.searchMax", "budget.fetchMax", "budget.mode"]);

/** 问答助手默认规则（规则列表项；文字项可直接编辑，文件项可在界面选择文件）。 */
export const DEFAULT_RULES = Object.freeze([
	{
		id: "identity",
		kind: "text",
		title: "身份",
		text: "你是部署在 DeepSeek Harness 里的中文问答助手。回答直接、准确、简洁，先给结论，再给必要的细节。"
	},
	{
		id: "budget",
		kind: "text",
		title: "预算",
		text: "预算：先判断这个问题需要多少证据。一般问题最多检索 {{budget.searchMax}} 次（web_search 最多 {{budget.searchMax}} 次调用、web_fetch 最多 {{budget.fetchMax}} 次调用）；证据足够支撑结论就停止检索、直接作答。证据不足时在回答里写明不确定的部分和还缺什么，不追求百分百证实。"
	},
	{
		id: "readonly",
		kind: "text",
		title: "默认只读",
		text: "默认只读：不要写文件、改配置、执行会改变环境的命令；用户明确要求修改时，先说明将改什么、为什么，得到同意再动。"
	},
	{
		id: "citation",
		kind: "text",
		title: "引用",
		text: "引用：使用外部事实时给出链接；不要编造来源。"
	},
	{
		id: "ask",
		kind: "text",
		title: "提问",
		text: "提问：需要用户选择或补充信息时，用 ask_user_question 一次问清，不连续追问。"
	},
	{
		id: "scope",
		kind: "text",
		title: "范围",
		text: "范围：只回答用户问的；不主动扩展任务，不做未被要求的操作。"
	},
	{
		id: "tools",
		kind: "text",
		title: "工具",
		text: "工具：能用已有知识回答就不检索；能一次检索解决就不拆成多次。"
	}
]);

/** 快速插入句模板（客户端按钮用；含占位符，数字随预算配置变化）。 */
export const INSERT_TEMPLATES = Object.freeze([
	{
		id: "budget",
		label: "预算句",
		text: "一般问题最多检索 {{budget.searchMax}} 次（web_search 最多 {{budget.searchMax}} 次调用、web_fetch 最多 {{budget.fetchMax}} 次调用）；证据足够支撑结论就停止检索、直接作答。"
	},
	{
		id: "readonly",
		label: "只读句",
		text: "默认只读：不要写文件、改配置、执行会改变环境的命令；用户明确要求修改时，先说明将改什么、为什么，得到同意再动。"
	},
	{
		id: "citation",
		label: "引用句",
		text: "使用外部事实时给出链接；不要编造来源。"
	},
	{
		id: "ask",
		label: "提问句",
		text: "需要用户选择或补充信息时，用 ask_user_question 一次问清，不连续追问。"
	}
]);

/** 预设固定插件行（不含规则注入行与预算守卫行，二者由注册时按配置生成）。 */
export const ASSISTANT_BASE_ROWS = Object.freeze([
	// 日期上下文（2026-12-14 加）：官方 clock 行，按需在步骤上注入当前时间、浏览器时区与经过时长；
	// 0.2.2 与 0.3.0 宿主都带 @deepseek-ai/dsh-time-context，双版本可用（latest-reminder 仅 0.3.0 有，故不用）。
	{ id: "time-context", name: "@deepseek-ai/dsh-time-context" },
	// 0.4 起 official standard/ptc/cordis 默认带 progress-updates；assistant 对齐（2026-12-28 R9）。
	{ id: "progress-updates", name: "@deepseek-ai/dsh-progress-updates" },
	// 0.4 web-app 把 agent-instructions 从全局层移进 preset；assistant 保留工作区指令注入。
	{ id: "agent-instructions", name: "@deepseek-ai/dsh-agent-instructions", config: { maxBytes: 65536 } },
	{ id: "tool-web", name: "@deepseek-ai/dsh-tool-web", config: { fetch: true, searchTimeoutMs: 60000 } },
	{ id: "tool-ask-user", name: "@deepseek-ai/dsh-tool-ask-user" },
	{ id: "tool-fs", name: "@deepseek-ai/dsh-tool-fs", config: { applyPatch: false } },
	{ id: "tool-fs-search", name: "@deepseek-ai/dsh-tool-fs-search", config: { sampleOverCapGlobResults: false } },
	{ id: "tool-bash", name: "@deepseek-ai/dsh-tool-bash" },
	// 0.4 对齐（R9）：后台作业、定时任务、技能目录、目标、子代理协调与待办；均为 0.3/0.4 均存在的官方行，
	// progress-updates 仅 0.4 有（assistant 0.2.0 起以 0.4 为目标宿主）。
	{ id: "tool-jobs", name: "@deepseek-ai/dsh-tool-jobs" },
	{ id: "tool-schedule", name: "@deepseek-ai/dsh-tool-schedule" },
	{ id: "skill-filesystem", name: "@deepseek-ai/dsh-skill-filesystem" },
	{ id: "tool-skill", name: "@deepseek-ai/dsh-tool-skill" },
	{ id: "command-goal", name: "@deepseek-ai/dsh-command-goal" },
	{ id: "tool-goal", name: "@deepseek-ai/dsh-tool-goal" },
	{ id: "tool-subagent-control", name: "@deepseek-ai/dsh-tool-subagent-control", config: { interrupt: false } },
	{ id: "tool-todo", name: "@deepseek-ai/dsh-tool-todo", config: { allowParallelInProgress: true } },
	{ id: "tool-present", name: "@deepseek-ai/dsh-tool-present" },
	{ id: "assistant-session-rename", name: "@ericality/dsh-host-compat/assistant-session-rename" },
	{
		id: "compaction",
		name: "cordis:group",
		group: true,
		isolate: { compaction: true, toolResultPruner: true },
		config: [
			{ id: "compaction-basic", name: "@deepseek-ai/dsh-compaction-basic" },
			{ id: "command-compact", name: "@deepseek-ai/dsh-command-compact" },
			{ id: "tool-result-pruner", name: "@deepseek-ai/dsh-compaction-tool-result-pruner", config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 } }
		]
	}
]);

/**
 * 问答助手迁移前的宿主全局工具白名单（= host-compat 0.1.24 HOST_ALLOW_TOOLS 原清单）。
 * 迁到「预设级工具策略」后作为 assistant 的出厂 allowTools：行为与旧版一致，
 * 用户在工作室里可按 tag 批量开/关。preset 行自带的工具会遮蔽同名全局工具，此表只为不改旧语义。
 */
const ASSISTANT_LEGACY_ALLOW_TOOLS = Object.freeze([
	"ask_user_question",
	"apply_patch",
	"bash",
	"edit",
	"glob",
	"grep",
	"present",
	"read",
	"read_image",
	"session_rename",
	"web_fetch",
	"web_search",
	"write"
]);

/** 预设定义（运行态由 host 插件注册进 agentPresets）。 */
export const SEED_PRESETS = Object.freeze({
	assistant: {
		schema: 2,
		id: "assistant",
		name: "问答助手",
		description: "问答型助手：结论先行、按预算取证、默认不改环境；规则与预算可在「预设工作室」里编辑。",
		order: 5,
		budget: { ...DEFAULT_BUDGET },
		tools: {
			schema: 1,
			enabled: true,
			mode: "allow",
			allowTags: [],
			allowTools: [...ASSISTANT_LEGACY_ALLOW_TOOLS],
			denyTags: [],
			denyTools: []
		},
		plugins: JSON.parse(JSON.stringify(ASSISTANT_BASE_ROWS))
	}
});
