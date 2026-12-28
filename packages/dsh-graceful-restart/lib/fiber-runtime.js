/**
 * Fiber 运行时适配（DSH 0.4+ `ctx.fiber.signal` / `ctx.fiber.task`；0.3 无 fiber 时回退旧行为）。
 *
 * - signal abort（卸载/重载开始）：清空本运行时登记的定时器，提前收口 wait，并执行 onAbort 回调。
 * - task(fn)：有 fiber.task 时登记为在飞任务，Cordis 卸载时先等待任务落定再执行 effect 清理；
 *   0.3/无 fiber.task 时直接执行；fiber 已停（INACTIVE_EFFECT）降级为 null，不抛错。
 * - 所有定时器与可中止等待都经本运行时登记，abort / dispose 后不再触发新回调。
 * 纯适配层：不读取业务状态、不写盘。
 */

const INACTIVE_EFFECT_RE = /INACTIVE_EFFECT/;

function isInactiveEffectError(err) {
	if (!err) return false;
	return INACTIVE_EFFECT_RE.test(`${err.code ?? ""} ${err.message ?? ""}`);
}

/** 安全读取 ctx.fiber（缺属性/异常返回 null）。 */
export function fiberOf(ctx) {
	try {
		return ctx && typeof ctx === "object" ? ctx.fiber ?? null : null;
	} catch {
		return null;
	}
}

/** 安全读取 AbortSignal；0.3/假 ctx 无 fiber 或无 signal 时返回 null。 */
export function fiberSignalOf(ctx) {
	const fiber = fiberOf(ctx);
	if (!fiber) return null;
	try {
		const signal = fiber.signal;
		if (signal && typeof signal === "object" && typeof signal.aborted === "boolean" && typeof signal.addEventListener === "function") return signal;
	} catch {
		/* 读取失败 ⇒ 按无 fiber 能力回退 */
	}
	return null;
}

export function createFiberRuntime(ctx) {
	const fiber = fiberOf(ctx);
	const signal = fiberSignalOf(ctx);
	const timers = new Set();
	const abortCallbacks = new Set();
	let disposed = false;
	let signalAborted = false;

	function isAborted() {
		return signalAborted || !!(signal && signal.aborted);
	}

	function isCancelled() {
		return disposed || isAborted();
	}

	function clearTimer(handle) {
		if (handle === null || handle === undefined) return;
		timers.delete(handle);
		try { clearTimeout(handle); } catch { /* ignore */ }
		try { clearInterval(handle); } catch { /* ignore */ }
	}

	function clearAllTimers() {
		for (const handle of [...timers]) clearTimer(handle);
	}

	function handleAbort() {
		if (signalAborted) return;
		signalAborted = true;
		clearAllTimers();
		for (const fn of [...abortCallbacks]) {
			try { fn(); } catch { /* 中止回调失败不影响其余清理 */ }
		}
		abortCallbacks.clear();
	}

	if (signal) {
		if (signal.aborted) handleAbort();
		else {
			try { signal.addEventListener("abort", handleAbort, { once: true }); } catch { /* ignore */ }
		}
	}

	/** 注册仅执行一次的中止回调；已取消时立即调用并返回空 disposer。 */
	function onAbort(fn) {
		if (typeof fn !== "function") return () => {};
		if (isCancelled()) {
			try { fn(); } catch { /* ignore */ }
			return () => {};
		}
		abortCallbacks.add(fn);
		return () => { abortCallbacks.delete(fn); };
	}

	/** 用 fiber.task 登记在飞任务；fiber 已停/取消/无 fiber 时按旧行为或 null 降级。 */
	function task(fn) {
		if (typeof fn !== "function") return Promise.resolve(null);
		if (isCancelled()) return Promise.resolve(null);
		if (fiber && typeof fiber.task === "function") {
			try {
				return Promise.resolve(fiber.task(fn));
			} catch (err) {
				if (isInactiveEffectError(err)) return Promise.resolve(null);
				return Promise.reject(err);
			}
		}
		return Promise.resolve().then(fn);
	}

	/** 登记定时器；已取消时不创建并返回 null。 */
	function setIntervalFn(fn, ms) {
		if (typeof fn !== "function" || isCancelled()) return null;
		const handle = setInterval(() => {
			if (isCancelled()) return;
			fn();
		}, ms);
		timers.add(handle);
		return handle;
	}

	function setTimeoutFn(fn, ms) {
		if (typeof fn !== "function" || isCancelled()) return null;
		let handle = null;
		handle = setTimeout(() => {
			timers.delete(handle);
			if (isCancelled()) return;
			fn();
		}, ms);
		timers.add(handle);
		return handle;
	}

	function clearIntervalFn(handle) {
		clearTimer(handle);
	}

	function clearTimeoutFn(handle) {
		clearTimer(handle);
	}

	/**
	 * 可中止等待：正常到点返回 "timeout"；卸载/重载/清理时提前返回 "aborted"。
	 * @param {number} ms 等待毫秒数。
	 * @returns {Promise<"timeout"|"aborted">}
	 */
	function wait(ms) {
		const delay = Number.isFinite(Number(ms)) && Number(ms) > 0 ? Number(ms) : 0;
		return new Promise((resolve) => {
			if (isCancelled()) {
				resolve("aborted");
				return;
			}
			let settled = false;
			let timer = null;
			let offAbort = null;
			const finish = (outcome) => {
				if (settled) return;
				settled = true;
				if (timer !== null) clearTimer(timer);
				if (offAbort) offAbort();
				resolve(outcome);
			};
			timer = setTimeoutFn(() => finish("timeout"), delay);
			offAbort = onAbort(() => finish("aborted"));
		});
	}

	/** 清空定时器与中止回调并移除 signal 监听；幂等（0.3 effect 清理也调用它）。 */
	function dispose() {
		if (disposed) return;
		disposed = true;
		clearAllTimers();
		abortCallbacks.clear();
		try { signal?.removeEventListener?.("abort", handleAbort); } catch { /* ignore */ }
	}

	return {
		fiber,
		signal,
		isAborted,
		isCancelled,
		onAbort,
		task,
		wait,
		setInterval: setIntervalFn,
		clearInterval: clearIntervalFn,
		setTimeout: setTimeoutFn,
		clearTimeout: clearTimeoutFn,
		clearAllTimers,
		dispose,
		timerCount: () => timers.size
	};
}
