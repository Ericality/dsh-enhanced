/**
 * @ericality/dsh-preset-studio/preset-rules — 预设规则注入行（快照式，不支持热更新）。
 *
 * 挂进某个 agent preset 的插件清单后：把工作室在「保存时」编译好的规则快照
 * 注册为该预设的完整系统提示词段落。
 *
 * 为什么是快照：
 *   - 会话的模型路由是 leading-only（系统提示词是第 0 条消息），任何文本变化都会让
 *     整段前缀缓存失效；冻结快照保证进行中的会话提示词逐字节不变。
 *   - 规则文字与预算守卫的数字必须同源同版本，否则会出现「规则说 1 次、守卫按 3 次」。
 *   因此所有修改只对新会话生效；运行中的会话保持启动时的修订。
 */
import z from "@deepseek-ai/schemastery";

export const name = "preset-rules";
export const inject = ["systemPrompt"];

export const Config = z.object({
	/** 所属预设 id（用于段落名与错误信息）。 */
	presetId: z.string().required(),
	/** 保存时编译好的规则快照（必填；空快照让预设加载失败）。 */
	text: z.string().required(),
	/** 是否保留宿主可选的运行时上下文快照。缺省 false（与问答助手原 persona 行一致）。 */
	includeRuntimeContext: z.boolean().default(false)
});

export function apply(ctx, config) {
	const presetId = config.presetId;
	const text = String(config.text ?? "");
	if (text.trim().length === 0) {
		throw new Error(`预设 ${presetId} 的规则快照为空：请在预设工作室里保存一次规则`);
	}

	ctx.effect(() => ctx.systemPrompt.section({
		name: `preset:${presetId}:rules`,
		order: ctx.systemPrompt.getSectionOrder("DEPLOYMENT_PERSONA_PREFIX"),
		text,
		complete: true
	}), `preset-rules(${presetId}).section`);

	if (config.includeRuntimeContext !== true) {
		ctx.systemPrompt.suppressRuntimeContext();
	}
}
