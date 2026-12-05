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
