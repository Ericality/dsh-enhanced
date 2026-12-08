/**
 * 件C 纯函数：用户提问的「先打断、后原样重问」数据转换与合并（供 lib/index.js 与离线判据共用）。
 *
 * 口径来源：用户 2026-12-08 23:5x 口述——
 *   ① ask_user_question 属活跃的阻塞等待，立即重启停稳时应先打断；
 *   ② 恢复时按原提问与原选项原样重问（不改写 questions 载荷）；
 *   ③ 打断后的恢复状态落盘，跨重启/连续重启/取消重启都不丢；
 *   ④ 取消重启时被打断的回合要恢复，不许不管。
 *
 * 本文件只做纯数据转换：不读文件、不碰宿主（供 node 直跑判据）。
 */

/** 宿主工具参数（snake_case，来自 tool/call 的 arguments）→ user-questions 服务请求（multiSelect）。
 *  题目与选项原样保留；缺 question 的条目丢弃。 */
export function toServiceQuestions(list) {
	const out = [];
	for (const q of Array.isArray(list) ? list : []) {
		if (!q || typeof q.question !== "string" || !q.question) continue;
		const item = { id: String(q.id ?? ""), question: q.question };
		if (typeof q.header === "string" && q.header) item.header = q.header;
		if (Array.isArray(q.options)) {
			item.options = q.options
				.filter((o) => o && typeof o.label === "string" && o.label)
				.map((o) => ({ label: o.label, ...(typeof o.description === "string" && o.description ? { description: o.description } : {}) }));
		}
		if (q.multi_select === true) item.multiSelect = true;
		out.push(item);
	}
	return out;
}

/** 恢复清单条目校验（坏条目丢弃；questions 必须是非空数组）。 */
export function isValidPendingQuestion(record) {
	return !!record && typeof record.sessionId === "string" && record.sessionId.length > 0
		&& Array.isArray(record.questions) && record.questions.length > 0;
}

/** 合并待恢复提问：同 sessionId+callId 覆盖，其余保留（纯函数，返回新表）。 */
export function mergePendingQuestions(list, records, now = Date.now()) {
	const out = (Array.isArray(list) ? list : []).filter(isValidPendingQuestion);
	for (const rec of Array.isArray(records) ? records : []) {
		if (!isValidPendingQuestion(rec)) continue;
		const idx = out.findIndex((e) => e.sessionId === rec.sessionId && String(e.callId ?? "") === String(rec.callId ?? ""));
		if (idx >= 0) out[idx] = { ...out[idx], ...rec };
		else out.push({ ...rec, at: Number.isFinite(rec.at) ? rec.at : now });
	}
	return out;
}

/** 移除一条待恢复提问（纯函数，返回新表）。 */
export function dropPendingQuestion(list, sessionId, callId) {
	return (Array.isArray(list) ? list : []).filter((e) => !(e.sessionId === sessionId && String(e.callId ?? "") === String(callId ?? "")));
}

/** 回答注入文案：把原提问与用户回答一起交给模型，让被打断的任务接着做。 */
export function questionAnswerText(record, answers) {
	const rows = [];
	for (const q of Array.isArray(record?.questions) ? record.questions : []) {
		const a = (Array.isArray(answers) ? answers : []).find((x) => String(x?.id ?? "") === String(q.id ?? ""));
		const picked = Array.isArray(a?.selected) ? a.selected.map((x) => String(x)) : [];
		const custom = typeof a?.custom === "string" ? a.custom.trim() : "";
		const value = [...picked, custom].filter(Boolean).join(" / ") || "（跳过）";
		rows.push(`- ${q.header ? `${q.header}：` : ""}${q.question}\n  你的回答：${value}`);
	}
	return [
		"服务重启前你在等我回答下面的问题；重启后已按原提问与原选项重新提问，收到你的回答：",
		...rows,
		"请据此继续原任务；先核对已完成步骤，不要重复有副作用的操作。",
	].join("\n");
}
