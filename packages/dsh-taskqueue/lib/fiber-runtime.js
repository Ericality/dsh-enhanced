/**
 * Fiber 生命周期适配（dsh 0.4：ctx.fiber.signal / ctx.fiber.task）。
 *
 * 0.4 的 Fiber 在插件卸载/重载开始时先 abort signal，再等待已登记的 fiber.task
 * 落定，最后才执行 disposer。本模块把该能力封装为可离线测试的小工具：
 *   - createFiberRuntime(ctx)：取 signal/task，缺失（0.3/测试假 ctx）时如实回退；
 *   - createSingleFlight()：同一时刻只允许一个 tick 在飞（重复触发返回在飞 promise）；
 *   - createTickLoop()：统一接管定时器、单飞、abort 取消与 fiber.task 登记。
 *
 * 不使用 fiber 时回退旧行为：全局 setInterval/setTimeout 照旧，不登记 task，
 * 不依赖 abort signal；调用方仍可 stop() 清理定时器。
 */

/** 取 ctx.fiber 与 signal/task；任何缺失或异常都回退为 null/不可用，不抛。 */
export function createFiberRuntime(ctx) {
	let fiber = null;
	try { fiber = ctx && typeof ctx === "object" ? ctx.fiber : null; } catch { fiber = null; }
	let signal = null;
	try {
		if (fiber && typeof fiber === "object" && "signal" in fiber) signal = fiber.signal;
	} catch {
		signal = null;
	}
	const hasSignal = !!(signal && typeof signal.aborted === "boolean" && typeof signal.addEventListener === "function");
	const hasTask = !!(fiber && typeof fiber.task === "function");
	const enabled = hasSignal || hasTask;
	const isAborted = () => {
		if (!hasSignal) return false;
		try { return signal.aborted === true; } catch { return false; }
	};
	/** 登记为 fiber 任务（卸载时等待其落定）；INACTIVE_EFFECT 视为已卸载，返回 null。 */
	const task = (fn) => {
		if (hasTask) {
			try {
				return Promise.resolve(fiber.task(fn));
			} catch (err) {
				const code = String(err && (err.code || err.message) || "");
				if (/INACTIVE_EFFECT/.test(code)) return Promise.resolve(null);
				return Promise.reject(err);
			}
		}
		return Promise.resolve().then(fn);
	};
	/** 监听卸载 abort；已 abort 时立即回调；返回幂等退订函数。 */
	const onAbort = (listener) => {
		if (!hasSignal || typeof listener !== "function") return () => {};
		if (isAborted()) {
			try { listener(); } catch { /* 回调异常不影响调用方 */ }
			return () => {};
		}
		let done = false;
		const handler = () => {
			if (done) return;
			done = true;
			try { listener(); } catch { /* 回调异常不影响卸载 */ }
		};
		try { signal.addEventListener("abort", handler, { once: true }); } catch { return () => {}; }
		return () => {
			if (done) return;
			done = true;
			try { signal.removeEventListener("abort", handler); } catch { /* 忽略 */ }
		};
	};
	return { fiber, signal: hasSignal ? signal : null, hasSignal, hasTask, enabled, isAborted, task, onAbort };
}

/** 单飞器：在飞期间再次调用返回同一个 promise，不启动第二个任务。 */
export function createSingleFlight() {
	let current = null;
	function run(fn) {
		if (current) return current;
		const started = Promise.resolve().then(fn);
		const wrapped = started.finally(() => { if (current === wrapped) current = null; });
		current = wrapped;
		return wrapped;
	}
	return {
		run,
		get busy() { return current !== null; },
		get inFlight() { return current; },
	};
}

/**
 * 定时 tick 循环：单飞执行、fiber.task 登记、abort 自动停表，stop() 幂等清理。
 * @param {object} opts.run 本轮任务（返回 promise）
 * @param {object} opts.runtime createFiberRuntime() 返回值（可省略）
 * @param {number} opts.intervalMs 周期
 * @param {number} opts.initialDelayMs 首次延迟（<=0 不安排）
 * @param {boolean} opts.immediate 是否在 start() 时立即触发一次（测试用）
 */
export function createTickLoop(opts = {}) {
	const {
		runtime = createFiberRuntime(null),
		run,
		intervalMs = 60000,
		initialDelayMs = 3000,
		immediate = false,
		setIntervalFn = setInterval,
		clearIntervalFn = clearInterval,
		setTimeoutFn = setTimeout,
		clearTimeoutFn = clearTimeout,
	} = opts;
	const single = createSingleFlight();
	let stopped = false;
	let intervalTimer = null;
	let initialTimer = null;
	let offAbort = null;
	let runs = 0;
	let skipped = 0;
	const active = () => !stopped && !(runtime && runtime.isAborted && runtime.isAborted());
	const invoke = () => {
		if (!active()) return Promise.resolve(null);
		if (single.busy) {
			skipped++;
			return single.inFlight;
		}
		return single.run(async () => {
			if (!active()) return null;
			runs++;
			const body = async () => {
				if (!active()) return null;
				return await run();
			};
			try {
				if (runtime && runtime.enabled) return await runtime.task(body);
				return await body();
			} catch (err) {
				// 定时 tick 的异常不得外溢成未处理拒绝（与旧定时器 .catch(()=>{}) 同口径）
				return null;
			}
		});
	};
	const stop = () => {
		if (stopped) return;
		stopped = true;
		if (intervalTimer !== null) { try { clearIntervalFn(intervalTimer); } catch { /* 忽略 */ } intervalTimer = null; }
		if (initialTimer !== null) { try { clearTimeoutFn(initialTimer); } catch { /* 忽略 */ } initialTimer = null; }
		if (offAbort) { try { offAbort(); } catch { /* 忽略 */ } offAbort = null; }
	};
	const start = () => {
		if (stopped) return;
		if (runtime && runtime.isAborted && runtime.isAborted()) { stopped = true; return; }
		intervalTimer = setIntervalFn(invoke, intervalMs);
		try { intervalTimer?.unref?.(); } catch { /* 忽略 */ }
		if (initialDelayMs > 0 || immediate) {
			const delay = immediate ? 0 : initialDelayMs;
			initialTimer = setTimeoutFn(() => { initialTimer = null; void invoke(); }, delay);
			try { initialTimer?.unref?.(); } catch { /* 忽略 */ }
		}
		if (runtime && runtime.enabled && typeof runtime.onAbort === "function") {
			offAbort = runtime.onAbort(() => { stop(); });
		}
	};
	return {
		start,
		stop,
		invoke,
		drain: () => single.inFlight ?? Promise.resolve(null),
		get inFlight() { return single.inFlight; },
		get busy() { return single.busy; },
		get runs() { return runs; },
		get skipped() { return skipped; },
		get stopped() { return stopped; },
		get timerActive() { return intervalTimer !== null; },
		get initialPending() { return initialTimer !== null; },
	};
}
