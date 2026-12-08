// 恢复清单计数：只做纯数据归类，供卡片文案与单测共用。
// rows 元素形如 { sessionId, depth, action: "continue" | "silent" }。
export function countRestartRows(rows) {
	const list = Array.isArray(rows) ? rows : [];
	const continued = list.filter((r) => r?.action !== "silent").length;
	const silent = list.filter((r) => r?.action === "silent").length;
	return { continued, silent };
}

// 卡片顶部 stats 数组（banner-kit 已登记键 label/value/strong，不新增字段）。
export function restartStatsValues(counts) {
	const c = counts && typeof counts === "object" ? counts : { continued: 0, silent: 0 };
	return [
		{ label: "已继续", value: `${Number(c.continued) || 0} 个会话`, strong: true },
		{ label: "静默等待", value: `${Number(c.silent) || 0} 个父会话` }
	];
}
