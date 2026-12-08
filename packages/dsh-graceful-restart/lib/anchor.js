/**
 * 纯锚点工具（无宿主依赖）：A90 自扫锚点判定，导出供夹具对撞/离线单测。
 */

/** ★A90：自扫用锚点判定（纯函数）。
 *  规则：记账里的 `anchorSeq` 只是**提示**；必须在该会话行事实（`index.slots[].seq`）里命中才带，
 *  否则返回 null（宁可退回无锚，也不让写入闸门以 `gate-anchor-mismatch` 整卡拒收）。
 *  @param {{anchorSeq?:number}} entry 记账条目
 *  @param {(sid:string)=>{ok?:boolean,index?:{slots?:Array<{seq?:number}>}}|null} readIndex 注入的读索引函数（`noticeState.readIndex`）
 *  @returns {number|null}
 */
export function pickAnchorFromIndex(entry, readIndex) {
	const seq = Number.isInteger(entry?.anchorSeq) && entry.anchorSeq > 0 ? entry.anchorSeq : null;
	if (!seq || typeof readIndex !== "function") return null;
	try {
		const r = readIndex(entry?.sessionId);
		const slots = r && r.ok === true && r.index && Array.isArray(r.index.slots) ? r.index.slots : null;
		return slots && slots.some((x) => x && x.seq === seq) ? seq : null;
	} catch { return null; }
}
