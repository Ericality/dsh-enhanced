/**
 * 重启相位与按钮授权（纯函数；`lib/index.js` 与离线判据共用同一来源）。
 *
 * 口径来源：`docs/协作任务/重启卡选项/计划.md#e.`（用户 2026-12-08 21:2x 口述）：
 *   · 发起重启默认＝正常重启；卡面始终提供「取消」+「立即重启」；
 *   · 用户主动发起多一个「确认（等待重启）」⇒ 三选一；
 *   · agent 发起（已确认）＝「取消 / 立即重启」两选；
 *   · 直接发起强制重启（agent 显式 mode=immediate / 用户 force）⇒「确认（执行强制重启）/ 选择等待重启 / 取消」；
 *   · 已排程/观察中 force 必须可用（服务端放开并平滑切到 draining）。
 *
 * 旧客户端兼容（notice-banner 0.11.82 及更早不认识 confirm/draining/resumed）：
 *   卡 payload 的 `phase` 写旧客户端可读的**兼容别名**（`COMPAT_PHASE`），真实相位另写 `panelPhase`；
 *   别名 = invalid 的相位由 `compatView()` 补一段说明行（旧客户端会显示 statusNote，含刷新提示），
 *   旧客户端因此「可读、可点或明确提示刷新」，不再出现原始相位串 / 缺按钮。
 */

export const PHASE = Object.freeze({
	/** 用户主动发起：正常重启待确认（确认（等待重启）/ 立即重启 / 取消） */
	CONFIRM: "confirm",
	/** 直接发起强制重启：待确认（确认（执行强制重启）/ 选择等待重启 / 取消） */
	CONFIRM_FORCE: "confirm-force",
	SCHEDULED: "scheduled",
	READY: "ready",
	OBSERVING: "observing",
	DRAINING: "draining",
	/** Desktop 手动重启交接：已停稳、已落恢复清单，抑制全部会话，等用户完全退出重开。 */
	AWAITING_RESTART: "awaiting-restart",
	EXITING: "exiting",
	RESUMED: "resumed",
	CANCELLED: "cancelled",
	TIMEDOUT: "timedout",
	ERROR: "error",
	INVALID: "invalid",
	NONE: "none"
});

/** 旧客户端（notice-banner ≤0.11.82 的 RestartPanel）认识的相位集合。 */
export const LEGACY_CLIENT_PHASES = Object.freeze([
	"scheduled", "ready", "observing", "exiting", "cancelled", "timedout", "error", "invalid", "none"
]);

/** 兼容别名：新相位 → 旧客户端可读相位（未列出的相位逐字同名）。 */
export const COMPAT_PHASE = Object.freeze({
	[PHASE.CONFIRM]: PHASE.INVALID,
	[PHASE.CONFIRM_FORCE]: PHASE.INVALID,
	[PHASE.DRAINING]: PHASE.EXITING,
	[PHASE.AWAITING_RESTART]: PHASE.EXITING,
	[PHASE.RESUMED]: PHASE.INVALID
});

/** 确认相位的说明行（新客户端与旧客户端共用；旧客户端靠它显示「请刷新页面」）。 */
export const CONFIRM_NOTE = Object.freeze({
	[PHASE.CONFIRM]: "请选择重启方式：确认（等待重启）／立即重启／取消。超时自动取消、不会自动执行；如界面显示不完整请刷新页面（也可用 /graceful-restart cancel 取消）。",
	[PHASE.CONFIRM_FORCE]: "强制重启待确认：确认（执行强制重启）／选择等待重启／取消。不确认不会执行、超时自动取消；如界面显示不完整请刷新页面（也可用 /graceful-restart cancel 取消）。"
});

/** 相位 → 卡面标题（沿用现役 restart 家族文案风格）。 */
export function titleOf(phase, mode = null) {
	switch (phase) {
	case PHASE.CONFIRM: return "优雅重启 · 待确认";
	case PHASE.CONFIRM_FORCE: return "优雅重启 · 待确认强制重启";
	case PHASE.SCHEDULED: return mode === "wait" ? "优雅重启 · 等待结束" : "优雅重启 · 已排程";
	case PHASE.READY: return "优雅重启 · 等待结束";
	case PHASE.OBSERVING: return "优雅重启 · 等待结束";
	case PHASE.DRAINING: return "优雅重启 · 正在停稳";
	case PHASE.AWAITING_RESTART: return "优雅重启 · 等待退出重开";
	case PHASE.EXITING: return "优雅重启 · 正在重启";
	case PHASE.RESUMED: return "优雅重启 · 已重启";
	case PHASE.CANCELLED: return "优雅重启 · 已取消";
	case PHASE.TIMEDOUT: return "优雅重启 · 已超时自动取消";
	case PHASE.ERROR: return "优雅重启 · 退出失败";
	case PHASE.INVALID: return "优雅重启 · 已失效";
	default: return "优雅重启";
	}
}

/**
 * 按钮授权（服务端唯一判据；卡面按钮必须 ⊆ 本表，避免「卡上有按钮、点了报错」）。
 * @returns {{wait:boolean, force:boolean, cancel:boolean}}
 */
export function actionAuth(phase) {
	const confirmLike = phase === PHASE.CONFIRM || phase === PHASE.CONFIRM_FORCE;
	const waiting = phase === PHASE.SCHEDULED || phase === PHASE.READY || phase === PHASE.OBSERVING;
	return {
		wait: confirmLike,
		// 已排程/观察中 force 可用（计划 e 节）：平滑切到 draining。
		force: confirmLike || waiting,
		cancel: confirmLike || waiting || phase === PHASE.DRAINING || phase === PHASE.AWAITING_RESTART
	};
}

/** 相位 → 文本命令/工具回报里的短名（面向用户，与卡面标题同口径）。 */
export function phaseText(phase) {
	switch (phase) {
	case PHASE.CONFIRM: return "待确认";
	case PHASE.CONFIRM_FORCE: return "强制重启待确认";
	case PHASE.SCHEDULED: return "等待重启";
	case PHASE.READY: return "等待重启";
	case PHASE.OBSERVING: return "等待重启";
	case PHASE.DRAINING: return "正在停稳";
	case PHASE.AWAITING_RESTART: return "等待退出重开";
	case PHASE.EXITING: return "正在重启";
	case PHASE.RESUMED: return "已重启";
	case PHASE.CANCELLED: return "已取消";
	case PHASE.TIMEDOUT: return "已超时自动取消";
	case PHASE.ERROR: return "退出失败";
	case PHASE.INVALID: return "已失效";
	default: return "无排程";
	}
}

/**
 * 旧客户端兼容视图：payload.phase 写兼容别名、真实相位写 panelPhase。
 * @param {string} realPhase 真实相位
 * @param {string} note 真实说明行（可为空）
 * @returns {{phase:string, panelPhase:string, statusNote:string}}
 */
export function compatView(realPhase, note = "") {
	const phase = COMPAT_PHASE[realPhase] ?? realPhase;
	let statusNote = typeof note === "string" ? note : "";
	// 新相位被降级成 invalid 时，旧客户端只会显示 statusNote ⇒ 必须让它可读并提示刷新。
	if (realPhase === PHASE.CONFIRM || realPhase === PHASE.CONFIRM_FORCE) {
		statusNote = CONFIRM_NOTE[realPhase];
	} else if (realPhase === PHASE.RESUMED) {
		statusNote = statusNote ? `${statusNote}（如显示不完整请刷新页面）` : "已重启完成，正在从断点续跑（如显示不完整请刷新页面）。";
	}
	return { phase, panelPhase: realPhase, statusNote };
}

/**
 * 优雅安装 P1 相位（与重启相位分表，不进入 PHASE / COMPAT_PHASE，避免影响重启卡与旧客户端兼容）。
 * preflight → draining → quiescing → quiesced → applying → verifying → rolling-back → releasing → done/failed/cancelled。
 */
export const INSTALL_PHASE = Object.freeze({
	PREFLIGHT: "preflight",
	DRAINING: "draining",
	QUIESCING: "quiescing",
	QUIESCED: "quiesced",
	APPLYING: "applying",
	VERIFYING: "verifying",
	ROLLING_BACK: "rolling-back",
	RELEASING: "releasing",
	DONE: "done",
	FAILED: "failed",
	CANCELLED: "cancelled"
});

/** 安装相位 → 面向用户/状态的短名。 */
export function installPhaseText(phase) {
	switch (phase) {
	case INSTALL_PHASE.PREFLIGHT: return "施工前检查";
	case INSTALL_PHASE.DRAINING: return "等待步骤收口";
	case INSTALL_PHASE.QUIESCING: return "等待辅助请求收口";
	case INSTALL_PHASE.QUIESCED: return "已静默";
	case INSTALL_PHASE.APPLYING: return "安装中";
	case INSTALL_PHASE.VERIFYING: return "验证中";
	case INSTALL_PHASE.ROLLING_BACK: return "回滚中";
	case INSTALL_PHASE.RELEASING: return "放行中";
	case INSTALL_PHASE.DONE: return "已完成";
	case INSTALL_PHASE.FAILED: return "已失败";
	case INSTALL_PHASE.CANCELLED: return "已取消";
	default: return "空闲";
	}
}
