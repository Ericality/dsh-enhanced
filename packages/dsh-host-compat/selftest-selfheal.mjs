#!/usr/bin/env node
// =============================================================================
// selftest-selfheal.mjs — 「中间件热重载后消费方端点自动恢复」离线判据（遗留 196）
//
// 背景（2026-12-06 15:23 生产事故）：host-compat 被原地替换 ⇒ 模块级 endpointRegistry 随
//   旧模块丢弃，而消费方（notice-banner / bg-image）用动态 import 拿本包、不在静态依赖图上，
//   不被 HMR 连带重载 ⇒ /api/host-compat/* 全 404，直到重启。
//
// 判据（每条都是**可复现的机械读数**，不是注释）：
//   R1 就绪订阅跨模块代际存活：第 1 代订阅、第 2 代触发 → 回调仍被调用（旧版必红）。
//   B1 第 1 代 apply 后注册端点 → Fetch 路由存在；
//   B2 第 1 代 fiber 回收（路由 dispose）→ 路由消失（复现事故现场）；
//   B3 第 2 代 apply（同一进程、同一 globalThis）→ **收养**旧端点并**自动补挂**路由（旧版必红）；
//   B4 收养端点经新路由可真实调用（handler 链未断）；
//   B5 旧代 bus 对象的迟到注册仍能落到活 ctx（换代后的重试定时器不会静默失败）；
//   B6 unregisterEndpoint additive 面可注销；
//   B7 busStats 读数（代数/收养数/恢复路由数）可查。
//   B8 同模块 re-apply（entry 级关再开，模块未被 HMR 替换）：fetchRouteSet 必须重置并补挂路由（0.1.26 真机缺陷正控）。
//
// 用法: node packages/dsh-host-compat/selftest-selfheal.mjs
// 环境: 只写 /tmp；不碰 /data/dsh、不重启、零 token。
// 退出码: 0 = 全过；1 = 有失败。
// =============================================================================
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const LIB = new URL('./lib/', import.meta.url);
const TMP = mkdtempSync(join(tmpdir(), 'hc-selfheal-'));
process.env.DSH_COMPAT_DIR = join(TMP, 'compat');
process.env.DSH_HOME = join(TMP, 'home');
mkdirSync(process.env.DSH_COMPAT_DIR, { recursive: true });
mkdirSync(join(process.env.DSH_HOME, 'storages'), { recursive: true });

let pass = 0;
let fail = 0;
const failures = [];
function check(name, cond, detail = '') {
	if (cond) {
		pass += 1;
		console.log(`  PASS ${name}`);
	} else {
		fail += 1;
		failures.push(name + (detail ? ` — ${detail}` : ''));
		console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
	}
}

/** 桩宿主：只提供 host-compat apply/端点面所需的 services；路由表可观测、可 dispose（模拟 fiber 回收）。 */
function makeHost(label = 'host') {
	const routes = new Map();
	const disposers = [];
	const provided = new Map();
	const logs = [];
	const services = {
		connection: {
			rpc: { handle: () => ({ ok: false, reason: 'stub-rpc-disabled' }) },
			fetch: {
				register: (route) => {
					if (routes.has(route.path)) throw new Error(`connection: exact Fetch route ${JSON.stringify(route.path)} is already registered`);
					routes.set(route.path, route);
					const dispose = () => routes.delete(route.path);
					disposers.push(dispose);
					return dispose;
				}
			}
		},
		webServer: { register: () => ({ ok: true }), registerUpgrade: () => ({ ok: true }) },
		tools: { register: () => () => {}, definitions: () => [], schemas: () => [] },
		commands: { register: () => {} },
		agents: { get: () => null, list: () => [] },
		sessions: { get: () => null, list: () => [] },
		loader: undefined
	};
	const ctx = {
		logger: {
			info: (m) => logs.push(`info:${String(m)}`),
			warn: (m) => logs.push(`warn:${String(m)}`),
			error: (m) => logs.push(`error:${String(m)}`)
		},
		on: () => () => {},
		effect: (fn) => {
			const dispose = fn?.();
			return () => dispose?.();
		},
		get: (name) => services[name],
		provide: (name, value) => provided.set(name, value)
	};
	return {
		label,
		ctx,
		routes,
		logs,
		provided,
		/** 模拟旧 fiber 被回收：dispose 本代注册的全部路由（真实宿主里由 cordis effect 做）。 */
		disposeRoutes: () => disposers.splice(0).reverse().forEach((d) => d())
	};
}

/** 以带 query 的 URL 加载同一文件的新模块代（HMR 逐代替换的真实机制；globalThis 共享）。 */
const loadGen = (file, gen) => import(new URL(`${file}?selftest-gen=${gen}`, LIB).href);

/** 构造一条 client-request 信封并走路由的真实 fetch handler。 */
async function callEndpoint(route, endpoint, payload, prefix = 'host-compat') {
	const request = new Request(`http://127.0.0.1/api/host-compat/${endpoint}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ type: 'client-request', rpcId: 'rpc-1', method: `${prefix}/${endpoint}`, payload })
	});
	const response = await route.fetch(request);
	return response.json();
}

// ---------------------------------------------------------------- R1 就绪订阅跨代存活
console.log('\n=== R1 就绪订阅跨模块代际存活 ===');
{
	const seams1 = await loadGen('seams.js', 1);
	const seams2 = await loadGen('seams.js', 2);
	const noConn = { logger: {}, on: () => () => {}, get: (name) => (name === 'connection' ? undefined : {}) };
	const withConn = {
		logger: {},
		on: () => () => {},
		get: (name) =>
			name === 'connection'
				? { rpc: { handle: () => ({ ok: false }) }, fetch: { register: () => () => {} } }
				: undefined
	};
	// 先让第 1 代看到「未就绪」，把 lastRpcHandle 置为 false
	seams1.hostInfo(noConn);
	let fired = 0;
	const sub = seams1.onReadySubscribe(() => {
		fired += 1;
	});
	check('R1a 未就绪时订阅成功且未回调', sub.ok === true && sub.ready === false && fired === 0, JSON.stringify(sub));
	// 第 2 代模块观测到跃迁 → fireReady 必须遍历**全局**订阅集合（含第 1 代订阅的 cb）
	seams2.hostInfo(withConn);
	check('R1b 第 2 代触发的就绪回调命中第 1 代订阅（旧版必红）', fired === 1, `fired=${fired}`);
	const stats1 = seams1.readyStats();
	const stats2 = seams2.readyStats();
	check('R1c 两代 readyStats 同源（fired 一致）', stats1.fired === true && stats2.fired === true, JSON.stringify({ stats1, stats2 }));
}

// ---------------------------------------------------------------- B1–B7 总线端点自愈
console.log('\n=== B1–B7 总线端点收养与路由恢复 ===');
{
	const h1 = makeHost('gen1');
	const main1 = await loadGen('index.js', 1);
	await main1.apply(h1.ctx);
	const bus1 = h1.provided.get('compatBus');
	check('B0 第 1 代 provide compatBus（含 unregisterEndpoint/busStats additive 键）',
		!!bus1 && typeof bus1.registerEndpoint === 'function' && typeof bus1.listEndpoints === 'function'
		&& typeof bus1.unregisterEndpoint === 'function' && typeof bus1.busStats === 'function',
		JSON.stringify(bus1 && Object.keys(bus1)));

	const reg = bus1.registerEndpoint('notice-ui/get', (payload) => ({ ui: { got: payload?.x ?? null } }));
	check('B1a 消费方端点注册成功', reg?.ok === true, JSON.stringify(reg));
	check('B1b Fetch 路由已挂（/api/host-compat/notice-ui/get）', h1.routes.has('/api/host-compat/notice-ui/get'), [...h1.routes.keys()].join(','));
	const before = await callEndpoint(h1.routes.get('/api/host-compat/notice-ui/get'), 'notice-ui/get', { x: 42 });
	check('B1c 路由可真实调用（信封 → handler → 回包）',
		before?.result?.ok === true && before.result.value?.ui?.got === 42, JSON.stringify(before));

	// 复现事故现场：旧 fiber 回收 ⇒ 旧路由全部 dispose
	h1.disposeRoutes();
	check('B2 第 1 代路由回收后端点 404（复现热重载断链）', !h1.routes.has('/api/host-compat/notice-ui/get'), [...h1.routes.keys()].join(','));

	// 第 2 代：同一 globalThis、同一进程
	const h2 = makeHost('gen2');
	const main2 = await loadGen('index.js', 2);
	await main2.apply(h2.ctx);
	const bus2 = h2.provided.get('compatBus');
	const stats = bus2.busStats();
	check('B3a 第 2 代 listEndpoints 收养旧端点', bus2.listEndpoints().includes('notice-ui/get'), JSON.stringify(bus2.listEndpoints()));
	check('B3b 第 2 代 apply 自动补挂旧端点 Fetch 路由（旧版必红）', h2.routes.has('/api/host-compat/notice-ui/get'), [...h2.routes.keys()].join(','));
	check('B3c 自身端点（status/ui.get）同代照常注册', h2.routes.has('/api/host-compat/status') && h2.routes.has('/api/host-compat/ui.get'));
	check('B7 busStats 读数：第 2 代 / 收养 1 / 恢复路由 ≥1',
		stats.generation === 2 && stats.adoptedAtApply === 1 && stats.restoredRoutes >= 1 && stats.ctxBound === true,
		JSON.stringify(stats));

	const after = await callEndpoint(h2.routes.get('/api/host-compat/notice-ui/get'), 'notice-ui/get', { x: 7 });
	check('B4 收养端点经新代路由可真实调用（handler 链未断）',
		after?.result?.ok === true && after.result.value?.ui?.got === 7, JSON.stringify(after));

	// 旧代 bus 对象（消费方闭包里可能还持有）的迟到注册：必须落到活 ctx
	const late = bus1.registerEndpoint('late/ep', () => ({ late: true }));
	check('B5a 旧代 bus 迟到注册返回 ok', late?.ok === true, JSON.stringify(late));
	check('B5b 旧代 bus 迟到注册的路由挂到第 2 代连接服务', h2.routes.has('/api/host-compat/late/ep'), [...h2.routes.keys()].join(','));
	const lateCall = await callEndpoint(h2.routes.get('/api/host-compat/late/ep'), 'late/ep', {});
	check('B5c 迟到注册端点可调用', lateCall?.result?.ok === true && lateCall.result.value?.late === true, JSON.stringify(lateCall));

	// B8：模拟 Plugin Manager 对 entry 关再开（同一模块实例再次 apply；旧 routes 已随 fiber 回收）
	h2.disposeRoutes();
	check('B8a 关再开前路由已回收（复现真机 404 现场）', !h2.routes.has('/api/host-compat/notice-ui/get'));
	const h3 = makeHost('gen3-same-module');
	await main2.apply(h3.ctx);
	const bus3 = h3.provided.get('compatBus');
	check('B8b 同模块 re-apply 后路由重新补挂（0.1.26 正控；0.1.25 必红）',
		h3.routes.has('/api/host-compat/notice-ui/get') && h3.routes.has('/api/host-compat/status'),
		[...h3.routes.keys()].join(','));
	check('B8c 同模块 re-apply 代际与收养读数递增',
		bus3.busStats().generation === 3 && bus3.busStats().adoptedAtApply >= 1,
		JSON.stringify(bus3.busStats()));
	const after3 = await callEndpoint(h3.routes.get('/api/host-compat/notice-ui/get'), 'notice-ui/get', { x: 9 });
	check('B8d 关再开后端点可真实调用', after3?.result?.ok === true && after3.result.value?.ui?.got === 9, JSON.stringify(after3));

	const un = bus2.unregisterEndpoint('late/ep');
	check('B6 unregisterEndpoint additive 面可注销', un?.ok === true && un.removed === true && !bus2.listEndpoints().includes('late/ep'), JSON.stringify(un));
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\nRESULT pass=${pass} fail=${fail}`);
if (fail > 0) {
	console.log('FAILURES:');
	for (const f of failures) console.log(`  - ${f}`);
	process.exit(1);
}
process.exit(0);
