/**
 * @ericality/dsh-host-compat/assistant-session-rename — 问答助手 preset 的「改会话标题」工具
 *
 * 挂载位置：host-compat 包 cordis.patch.yml 里 assistant preset 的 plugins 行
 *   name: '@ericality/dsh-host-compat/assistant-session-rename'
 * 作用：给问答助手一个 `session_rename` 模型工具（与 dsh-taskqueue 的同名工具行为一致：
 *   优先走 sessionTitle 服务做规范化 + 固定标题 + 取代在途自动生成，缺失时退回 append session/title）。
 * 与 dsh-taskqueue 的关系：任务队列插件也提供同名工具；助手 preset 不加载 taskqueue（避免把
 *   queue_* 工具带进助手工具面），因此这里提供等价实现。
 * 纪律：永不 throw（preset 行激活失败会让整个 assistant preset 不可用）。
 */
import { defineTool } from "@deepseek-ai/dsh-tools";

export const name = "host-compat-assistant-session-rename";
/** 只依赖工具注册表；执行期从 tool exec 上下文取当前会话。 */
export const inject = ["tools"];

export function apply(ctx) {
	try {
		ctx.tools.register(defineTool({
			name: "session_rename",
			description: "把当前会话的标题修改为指定的固定标题（不会被自动生成覆盖；适合给会话起一个贴切的名字）",
			parameters: {
				title: { type: "string", required: true, description: "新会话标题" }
			},
			output: {
				schema: { type: "object", additionalProperties: false, properties: { text: { type: "string", required: true } } },
				render: (_args, value) => [{ type: "text", text: value.text }]
			},
			presentCall: (args) => ({ card: "generic", title: "修改会话标题", kind: "other", rawInput: args }),
			execute: async (args, exec) => {
				const session = exec?.agent?.session;
				if (!session) throw new Error("无法获取当前会话");
				const normalized = String(args.title ?? "").trim();
				if (!normalized) throw new Error("标题不能为空");
				let titles = null;
				try { titles = ctx.get?.("sessionTitle") ?? null; } catch { titles = null; }
				if (titles && typeof titles.rename === "function") {
					const accepted = titles.rename(session, normalized);
					return { text: `会话标题已改为: ${String(accepted?.title ?? normalized)}` };
				}
				session.append("session/title", {
					title: normalized,
					messageSeqs: [],
					source: { kind: "user" }
				});
				return { text: `会话标题已改为: ${normalized}` };
			}
		}));
	} catch (err) {
		try { ctx?.logger?.warn?.(`dsh-host-compat assistant-session-rename: apply 异常已忽略: ${String(err?.message ?? err)}`); } catch { /* 忽略 */ }
	}
}
