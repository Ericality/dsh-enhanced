/**
 * @ericality/dsh-host-compat/assistant-tools — 助手模式集中工具名映射表（唯一来源）
 *
 * 用途：助手 preset 的限制插件（assistant-guard）按「被屏蔽插件 → 工具名」关系，
 *   对宿主全局工具层调 `ctx.tools.restrict({ deny })`。插件本体不卸载，只让工具不进入
 *   助手会话的模型工具面；标准 preset 会话不在同一 scope 链上，不受影响。
 *
 * 取证与生成（2026-12-06，对本仓库各包 lib/index.js 逐条 grep）：
 *   取每处 tools.register( 后 40 行内第一条 name: "..."；
 *   命令原文与逐条命中行号见 evidence/2026-12-06-assistant-mode/artifacts/tool-map-grep.txt。
 *   复核口径：只认 tools.register(...) 实际注册（含 defineTool 包装）；commands.register
 *   注册的是斜杠命令、ctx.provides 与槽位不是模型工具，均不计入。
 *   命中分布：cost-ledger 1、fileserve 1、graceful-restart 1、memory-curator 2、taskqueue 6，
 *   其余插件包 0；映射表共 5 包 11 个工具名，其余包给空数组（仍算「已纳入」：可屏蔽，但无实际工具）。
 *
 * 维护口径：新增插件或改工具名时同批改本表并把新取证命令与日期追加到上面注释；
 *   不在表内的包（非 @ericality 或未来新包）一律按「未纳入（无工具清单）」处理，默认屏蔽且不可单独开启。
 */

/** 表：包名 → 该包在宿主全局工具层注册的模型工具名（@ericality 全量包，空数组 = 无宿主工具）。 */
export const ASSISTANT_TOOL_MAP = Object.freeze({
	"@ericality/dsh-auth-mfa": Object.freeze([]),
	"@ericality/dsh-balance": Object.freeze([]),
	"@ericality/dsh-banner-kit": Object.freeze([]),
	"@ericality/dsh-bg-image": Object.freeze([]),
	"@ericality/dsh-cost-guard": Object.freeze([]),
	"@ericality/dsh-cost-ledger": Object.freeze(["session_cost"]),
	"@ericality/dsh-cost-pricing": Object.freeze([]),
	"@ericality/dsh-cost-tier": Object.freeze([]),
	"@ericality/dsh-cost-tree": Object.freeze([]),
	"@ericality/dsh-fileserve": Object.freeze(["fileserve"]),
	"@ericality/dsh-finish": Object.freeze([]),
	"@ericality/dsh-graceful-restart": Object.freeze(["graceful_restart"]),
	"@ericality/dsh-handoff": Object.freeze([]),
	"@ericality/dsh-host-compat": Object.freeze([]),
	"@ericality/dsh-memory-curator": Object.freeze(["memory_curate", "memory_curate_bench"]),
	"@ericality/dsh-mesh-panel": Object.freeze([]),
	"@ericality/dsh-notice-banner": Object.freeze([]),
	"@ericality/dsh-notify": Object.freeze([]),
	"@ericality/dsh-pwa": Object.freeze([]),
	"@ericality/dsh-quick-insert": Object.freeze([]),
	"@ericality/dsh-reconcile": Object.freeze([]),
	"@ericality/dsh-sessions-cost": Object.freeze([]),
	"@ericality/dsh-taskqueue": Object.freeze(["queue_add", "queue_list", "queue_cancel", "queue_edit", "queue_runnow", "session_rename"])
});

/** 表元信息（面板与证据引用；只读）。 */
export const ASSISTANT_TOOL_MAP_META = Object.freeze({
	generatedAt: "2026-12-06",
	command: "for f in */lib/index.js; do for n in $(grep -n \"tools.register(\" \"$f\" | cut -d: -f1); do sed -n \"${n},$((n+40))p\" \"$f\" | grep -oE 'name: \"[^\"]+\"' | head -1; done; done",
	evidence: "evidence/2026-12-06-assistant-mode/artifacts/tool-map-grep.txt",
	knownPackages: Object.keys(ASSISTANT_TOOL_MAP).length,
	toolNames: Object.values(ASSISTANT_TOOL_MAP).reduce((n, list) => n + list.length, 0)
});

/** 包是否在集中映射表内（= 已纳入；未纳入的包默认整体屏蔽且不可单独开启）。 */
export function isMappedPackage(packageName) {
	return Object.prototype.hasOwnProperty.call(ASSISTANT_TOOL_MAP, String(packageName || ""));
}

/** 取一个包声明的工具名（未纳入返回 null，纳入但无工具返回 []）。 */
export function toolsOfPackage(packageName) {
	return isMappedPackage(packageName) ? ASSISTANT_TOOL_MAP[String(packageName)] : null;
}

/** 宿主内建 MCP 资源工具（非服务器前缀；助手 preset 一般不需要，默认屏蔽）。 */
export const MCP_RESOURCE_TOOLS = Object.freeze(["list_mcp_resources", "list_mcp_resource_templates", "read_mcp_resource"]);
/** MCP 服务器展示名（未列出的用 server id）。 */
export const MCP_SERVER_LABELS = Object.freeze({ memory: "记忆服务（MCP）" });
/** 资源组 id（内建 MCP 资源工具）。 */
export const MCP_RESOURCES_GROUP_ID = "mcp:resources";

/**
 * 从工具名集合推导 MCP 工具分组：`mcp__<server>__<tool>` ⇒ 每组 `{ id:"mcp:<server>", server, title, tools }`；
 * 内建资源工具（list/read mcp resources）归 `mcp:resources` 一组。返回按 id 排序的数组（纯函数）。
 * @param {string[]} toolNames 宿主全局工具名（如 assistant-guard 的 knownTools）
 */
export function deriveMcpGroups(toolNames) {
	const byServer = new Map();
	const resources = [];
	for (const raw of Array.isArray(toolNames) ? toolNames : []) {
		const name = String(raw || "");
		if (!name) continue;
		const m = /^mcp__([A-Za-z0-9_]+)__/.exec(name);
		if (m) {
			const server = m[1];
			if (!byServer.has(server)) byServer.set(server, []);
			byServer.get(server).push(name);
			continue;
		}
		if (MCP_RESOURCE_TOOLS.includes(name)) resources.push(name);
	}
	const groups = [];
	for (const [server, tools] of [...byServer.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
		groups.push(Object.freeze({
			id: `mcp:${server}`,
			server,
			title: MCP_SERVER_LABELS[server] || `MCP 服务（${server}）`,
			tools: Object.freeze(tools.slice().sort())
		}));
	}
	if (resources.length) {
		groups.push(Object.freeze({
			id: MCP_RESOURCES_GROUP_ID,
			server: "resources",
			title: "MCP 资源工具",
			tools: Object.freeze(resources.slice().sort())
		}));
	}
	return groups;
}

/** 是否为 MCP 分组 id（用于 allowed 白名单校验）。 */
export function isMcpGroupId(id) {
	return typeof id === "string" && id.startsWith("mcp:");
}

/** 问答助手保留的宿主/官方工具白名单：联网搜索/抓取/提问 + 文件读写（read/write/edit/apply_patch）+ 查找工作区（glob/grep）+ 看图片（read_image）+ 执行 python 或生成 SVG（bash）+ 展示文件（present）+ 改会话标题（session_rename）。其余宿主工具一律默认屏蔽；白名单外的新工具自动落入屏蔽。 */
export const HOST_ALLOW_TOOLS = Object.freeze([
	"web_search", "web_fetch", "ask_user_question",
	"read", "write", "edit", "apply_patch", "glob", "grep", "read_image", "bash", "present", "session_rename"
]);
