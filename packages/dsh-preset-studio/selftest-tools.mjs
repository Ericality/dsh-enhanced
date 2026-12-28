#!/usr/bin/env node
// =============================================================================
// selftest-tools.mjs — 预设级工具策略（tag 分组 + guard + 旧配置迁移）离线判据
//
// 覆盖（全部为机械读数，不靠人工目测）：
//   P1  tag 归属：官方工具 / 插件工具 / MCP 前缀 / 裸 memory_* / 未知工具
//   P2  标签目录：count 之和 = 工具总数，顺序稳定
//   P3  策略计算：allow / deny / all / enabled=false / denyTools 最终否决
//   P4  严格校验：非法 mode/类型抛中文错误
//   P5  guard：按 preset.json 策略生效；策略变更→限制替换（旧 disposer 释放）；关闭→解除限制
//   P6  旧宿主配置迁移：host-compat ui.json 的 allowed 包/MCP 组 → allowTools/allowTags，且只迁一次
//   P7  buildDefinition 追加 tool-guard 行、并剔除 preset.json 里同名的旧行（防重复）
//   P8  tools.get 端点载荷：catalog（tools/tags）+ 各预设策略 + legacy 读数
//
// 用法: node packages/dsh-preset-studio/selftest-tools.mjs
// 环境: 只写 /tmp；不碰生产数据目录、不重启、零 token。
// =============================================================================
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PKG_SRC = new URL('.', import.meta.url).pathname;
const HOST_NM = '/usr/local/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai';
const TMP = join(tmpdir(), `studio-selftest-${process.pid}`);
const NM = join(TMP, 'node_modules');
const PKG = join(NM, '@ericality', 'dsh-preset-studio');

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

// 隔离副本：包 + 宿主依赖符号链接（测试不写仓库、不污染模块缓存）
rmSync(TMP, { recursive: true, force: true });
mkdirSync(join(NM, '@ericality'), { recursive: true });
symlinkSync(HOST_NM, join(NM, '@deepseek-ai'), 'dir');
cpSync(PKG_SRC, PKG, {
	recursive: true,
	filter: (src) => !src.includes(`${PKG_SRC}selftest-tools.mjs`) && !src.includes('node_modules')
});
const HOME = join(TMP, 'home');
const STUDIO = join(HOME, 'plugin-data', 'preset-studio');
const COMPAT = join(HOME, 'plugin-data', 'host-compat');
mkdirSync(STUDIO, { recursive: true });
mkdirSync(COMPAT, { recursive: true });
process.env.DSH_HOME = HOME;
process.env.DSH_PRESET_STUDIO_DIR = STUDIO;
process.env.DSH_COMPAT_DIR = COMPAT;

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const writeJson = (f, v) => {
	mkdirSync(join(f, '..'), { recursive: true });
	writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`);
};
const mode0600 = (f) => {
	try { return (statSync(f).mode & 0o777) === 0o600; } catch { return false; }
};

const tags = await import(pathToFileURL(join(PKG, 'lib', 'tool-tags.js')).href);
const def = await import(pathToFileURL(join(PKG, 'lib', 'definition.js')).href);
const guardMod = await import(pathToFileURL(join(PKG, 'lib', 'tool-guard.js')).href);
const studio = await import(pathToFileURL(join(PKG, 'lib', 'index.js')).href);

const KNOWN = [
	'web_search', 'web_fetch',
	'read', 'glob', 'grep', 'read_image',
	'write', 'edit', 'apply_patch',
	'bash',
	'ask_user_question', 'present', 'send_message', 'session_rename',
	'subagent', 'subagent_fork', 'create_goal', 'get_goal', 'update_goal',
	'todo_write', 'job_list', 'job_output', 'job_kill',
	'queue_add', 'queue_list', 'queue_cancel', 'queue_edit', 'queue_runnow',
	'session_cost', 'memory_curate', 'memory_curate_bench', 'fileserve', 'graceful_restart',
	'mcp__memory__memory_search', 'mcp__memory__memory_list', 'mystery_tool'
];

// ---------------------------------------------------------------- P1 tag 归属
console.log('\n=== P1 tag 归属 ===');
check('P1a 官方工具 → web', tags.tagOfTool('web_search') === 'web');
check('P1b 插件工具 → plugin:queue', tags.tagOfTool('queue_add') === 'plugin:queue');
check('P1c 插件工具 → plugin:cost', tags.tagOfTool('session_cost') === 'plugin:cost');
check('P1d MCP 前缀 → mcp:memory', tags.tagOfTool('mcp__memory__memory_search') === 'mcp:memory');
check('P1e 裸 memory_* → mcp:memory（实测部分部署去掉前缀）', tags.tagOfTool('memory_distill') === 'mcp:memory');
check('P1f 未登记工具 → other', tags.tagOfTool('mystery_tool') === 'other');
check('P1g 未知 MCP server 动态成组', tags.tagOfTool('mcp__foo__bar') === 'mcp:foo');
check('P1h 0.4 新增读取类工具归 read（lsp/list_workspace/list_session）', ['lsp', 'list_workspace', 'list_session'].every((name) => tags.tagOfTool(name) === 'read'));
check('P1i 已移除工具 workflow/ralph 不再归 jobs（落 other）', tags.tagOfTool('workflow') === 'other' && tags.tagOfTool('ralph') === 'other');
check('P1j 0.4 定时/团队工具归组（schedule_*/wait_agent/team_task_*）', tags.tagOfTool('schedule_create') === 'jobs' && tags.tagOfTool('wait_agent') === 'agent' && tags.tagOfTool('team_task_create') === 'agent');

// ---------------------------------------------------------------- P2 标签目录
console.log('\n=== P2 标签目录 ===');
const catalog = tags.buildTagCatalog(KNOWN);
check('P2a 工具总数一致', catalog.totalTools === KNOWN.length, JSON.stringify({ total: catalog.totalTools, expect: KNOWN.length }));
check('P2b 无空标签', catalog.tags.every((tag) => tag.count > 0));
check('P2c 标签顺序稳定（order 升序）', catalog.tags.every((tag, i) => i === 0 || catalog.tags[i - 1].order <= tag.order));
check('P2d mcp 标签动态出现', catalog.tags.some((tag) => tag.id === 'mcp:memory' && tag.count === 2));
check('P2e other 收未登记工具', catalog.tags.find((tag) => tag.id === 'other')?.tools.includes('mystery_tool') === true);

// ---------------------------------------------------------------- P3 策略计算
console.log('\n=== P3 策略计算 ===');
const denyAllow = tags.computeDeny({ mode: 'allow', allowTags: ['web'], allowTools: ['bash'] }, KNOWN);
check('P3a allow 模式：只放行 web 标签 + bash', denyAllow.includes('read') && denyAllow.includes('queue_add') && !denyAllow.includes('web_search') && !denyAllow.includes('bash'), JSON.stringify(denyAllow));
const denyMode = tags.computeDeny({ mode: 'deny', denyTags: ['plugin:queue'] }, KNOWN);
check('P3b deny 模式：只屏蔽 queue 族', JSON.stringify(denyMode) === JSON.stringify(['queue_add', 'queue_cancel', 'queue_edit', 'queue_list', 'queue_runnow']), JSON.stringify(denyMode));
check('P3c all 模式：不限制', tags.computeDeny({ mode: 'all' }, KNOWN).length === 0);
check('P3d enabled=false：不限制', tags.computeDeny({ enabled: false, mode: 'allow', allowTools: [] }, KNOWN).length === 0);
const denyFinal = tags.computeDeny({ mode: 'allow', allowTags: ['web'], denyTools: ['web_search'] }, KNOWN);
check('P3e denyTools 最终否决（白名单里也屏蔽）', denyFinal.includes('web_search'), JSON.stringify(denyFinal));
const allowTagState = tags.tagPolicyState({ mode: 'allow', allowTags: ['web'] }, 'web');
check('P3f tag 徽标状态可读', allowTagState === 'allow' && tags.tagPolicyState({ mode: 'allow' }, 'read') === 'default');

// ---------------------------------------------------------------- P4 严格校验
console.log('\n=== P4 严格校验 ===');
let threw = '';
try { tags.validateToolPolicy({ mode: 'nope' }, 'assistant'); } catch (err) { threw = String(err?.message ?? err); }
check('P4a 非法 mode 抛中文错误', threw.includes('all / allow / deny'), threw);
threw = '';
try { tags.validateToolPolicy({ allowTags: 'web' }, 'assistant'); } catch (err) { threw = String(err?.message ?? err); }
check('P4b 非数组 allowTags 抛错', threw.includes('字符串数组'), threw);
check('P4c 未知 tag 被规范化丢弃', tags.normalizeToolPolicy({ mode: 'allow', allowTags: ['web', 'not-a-tag'] }, 'assistant').allowTags.join() === 'web');

// ---------------------------------------------------------------- P5 guard
console.log('\n=== P5 tool-guard（preset scope 限制） ===');
const presetDir = join(STUDIO, 'presets', 'assistant');
mkdirSync(presetDir, { recursive: true });
function writePreset(tools, plugins = []) {
	writeJson(join(presetDir, 'preset.json'), {
		schema: 2,
		id: 'assistant',
		name: '问答助手',
		order: 5,
		budget: { mode: 'advisory', searchMax: 3, fetchMax: 6 },
		tools,
		plugins
	});
}
writePreset({ schema: 1, enabled: true, mode: 'allow', allowTags: ['web'], allowTools: ['bash'], denyTags: [], denyTools: [] });
const restrictCalls = [];
let activeRestriction = null;
const guardCtx = {
	logger: { info: () => {}, warn: () => {}, error: () => {} },
	tools: {
		definitions: () => KNOWN.map((name) => ({ name })),
		restrict: (filter) => {
			restrictCalls.push(filter);
			activeRestriction = filter;
			return () => { if (activeRestriction === filter) activeRestriction = null; };
		}
	}
};
const guard = guardMod.createGuard(guardCtx, { presetId: 'assistant', pollMs: 3600000 });
const deny1 = guard.state.appliedNames;
check('P5a 首次 reconcile 生效：allow web+bash', deny1.includes('read') && !deny1.includes('web_search') && !deny1.includes('bash'), JSON.stringify(deny1));
check('P5b restrict 收到同一 deny 集合', JSON.stringify(restrictCalls[0]?.deny) === JSON.stringify(deny1), JSON.stringify(restrictCalls[0]));
check('P5c 诊断文件已写 0600 且含 appliedCount', mode0600(guardMod.__test.guardFile('assistant')) && readJson(guardMod.__test.guardFile('assistant')).appliedCount === deny1.length);
// 策略切换：deny 模式只屏蔽 queue
writePreset({ schema: 1, enabled: true, mode: 'deny', denyTags: ['plugin:queue'], allowTags: [], allowTools: [], denyTools: [] });
guard.reconcile();
const deny2 = guard.state.appliedNames;
check('P5d 策略变更 → 替换限制（旧 disposer 释放后重新挂）', JSON.stringify(deny2) === JSON.stringify(['queue_add', 'queue_cancel', 'queue_edit', 'queue_list', 'queue_runnow']) && restrictCalls.length === 2, JSON.stringify({ deny2, calls: restrictCalls.length }));
check('P5e 旧限制已被替换（当前生效 = 新集合）', JSON.stringify(activeRestriction?.deny) === JSON.stringify(deny2));
// 关闭策略 → 解除限制
writePreset({ schema: 1, enabled: false, mode: 'allow', allowTags: [], allowTools: [], denyTags: [], denyTools: [] });
guard.reconcile();
check('P5f enabled=false → 解除全部限制', guard.state.appliedNames.length === 0 && activeRestriction === null, JSON.stringify(guard.state.appliedNames));
guard.dispose();

// ---------------------------------------------------------------- P6 旧配置迁移
console.log('\n=== P6 旧宿主配置迁移 ===');
writeJson(join(COMPAT, 'ui.json'), { assistant: { enabled: true, allowed: ['@ericality/dsh-taskqueue', 'mcp:memory'] } });
rmSync(join(STUDIO, 'presets', 'legacy'), { recursive: true, force: true });
mkdirSync(join(STUDIO, 'presets', 'legacy'), { recursive: true });
writeJson(join(STUDIO, 'presets', 'legacy', 'preset.json'), { schema: 2, id: 'legacy', name: 'Legacy', order: 9, plugins: [] });
const legacyMigrated = studio.__test.migratePreset('legacy', readJson(join(STUDIO, 'presets', 'legacy', 'preset.json')));
check('P6a 非 assistant 预设默认 mode=all（工具不限制）', legacyMigrated.tools.mode === 'all', JSON.stringify(legacyMigrated.tools));
// assistant：无 tools 键的旧数据 + legacy allowed → 迁移
rmSync(presetDir, { recursive: true, force: true });
mkdirSync(presetDir, { recursive: true });
writeJson(join(presetDir, 'preset.json'), { schema: 2, id: 'assistant', name: '问答助手', order: 5, budget: { mode: 'advisory', searchMax: 3, fetchMax: 6 }, plugins: [{ id: 'tool-web', name: '@deepseek-ai/dsh-tool-web' }] });
const migrated = studio.__test.migratePreset('assistant', readJson(join(presetDir, 'preset.json')));
check('P6b assistant 迁移出 tools 策略（allow 模式）', migrated.tools.mode === 'allow' && migrated.tools.enabled === true, JSON.stringify(migrated.tools));
check('P6c legacy 允许的插件工具并入 allowTools', ['queue_add', 'queue_list', 'session_rename'].every((n) => migrated.tools.allowTools.includes(n) || n === 'session_rename'), JSON.stringify(migrated.tools.allowTools));
check('P6d legacy MCP 组并入动态 allowTags', migrated.tools.allowTags.includes('mcp:memory'), JSON.stringify(migrated.tools.allowTags));
check('P6e 迁移已落盘（preset.json 出现 tools 键）', readJson(join(presetDir, 'preset.json')).tools?.mode === 'allow');
const twice = studio.__test.migratePreset('assistant', readJson(join(presetDir, 'preset.json')));
check('P6f 二次读取幂等（不重复合并/不丢用户选择）', JSON.stringify(twice.tools) === JSON.stringify(readJson(join(presetDir, 'preset.json')).tools));

// ---------------------------------------------------------------- P7 定义拼装
console.log('\n=== P7 buildDefinition 行拼装 ===');
const built = def.buildDefinition(
	{ id: 'assistant', name: 'A', description: '', order: 1, plugins: [{ id: 'x', name: '@x/y' }, { id: 'old-guard', name: '@ericality/dsh-host-compat/assistant-guard' }] },
	'规则文本'
);
const rowNames = built.plugins.map((row) => row.name);
check('P7a 追加 tool-guard 行（带 presetId）', rowNames.includes(def.TOOL_GUARD_PLUGIN) && built.plugins.find((row) => row.name === def.TOOL_GUARD_PLUGIN).config.presetId === 'assistant');
check('P7b 预算守卫行仍在', rowNames.includes(def.BUDGET_PLUGIN));
check('P7c 旧宿主 guard 行被剔除（防同 id 重复）', !rowNames.includes('@ericality/dsh-host-compat/assistant-guard'), rowNames.join(','));

// ---------------------------------------------------------------- P8 tools.get
console.log('\n=== P8 tools.get 端点 ===');
const fakeCtx = {
	logger: { info: () => {}, warn: () => {}, error: () => {} },
	tools: { definitions: () => KNOWN.map((name) => ({ name })) }
};
const payload = await studio.__test.handle(fakeCtx, 'tools.get', {});
check('P8a tools.get 返回 catalog/presets/legacy 三段', payload.ok === true && payload.value?.catalog?.tools?.length === KNOWN.length && Array.isArray(payload.value.presets), JSON.stringify(Object.keys(payload.value ?? {})));
check('P8b 每个工具带 tag/官方/插件归属', payload.value.catalog.tools.every((tool) => typeof tool.tag === 'string' && typeof tool.official === 'boolean'));
check('P8c legacy 读数可查', payload.value.legacy !== null && Array.isArray(payload.value.legacy.allowed));
check('P8d 预设策略随载荷下发', payload.value.presets.find((row) => row.id === 'assistant')?.tools?.mode === 'allow');

// ---------------------------------------------------------------- P9 apply 端到端（预设注册 + RPC 真实路由）
console.log('\n=== P9 apply 端到端 ===');
// 副本需要 host-compat 的 channelFace/seams（studio 用动态 import 取），把发布仓包链进副本 node_modules
symlinkSync(join(PKG_SRC, '..', 'dsh-host-compat'), join(NM, '@ericality', 'dsh-host-compat'), 'dir');
{
	// 干净数据目录，验证首启 seed + 注册
	rmSync(join(HOME, 'plugin-data', 'preset-studio'), { recursive: true, force: true });
	mkdirSync(join(HOME, 'plugin-data', 'preset-studio'), { recursive: true });
	const routes = new Map();
	const registered = new Map();
	const provided = new Map();
	const listeners = new Map();
	const services = {
		connection: {
			rpc: { handle: () => ({ ok: false, reason: 'stub-rpc-disabled' }) },
			fetch: {
				register: (route) => {
					if (routes.has(route.path)) throw new Error(`duplicate ${route.path}`);
					routes.set(route.path, route);
					return () => routes.delete(route.path);
				}
			}
		},
		sessions: { list: { subscribe: () => () => {} } },
		tools: { definitions: () => KNOWN.map((name) => ({ name })) }
	};
	const ctx = {
		logger: { info: () => {}, warn: () => {}, error: () => {} },
		on: (event, fn) => { listeners.set(event, [...(listeners.get(event) ?? []), fn]); return () => {}; },
		effect: (fn) => { const d = fn?.(); return () => d?.(); },
		get: (name) => services[name],
		provide: (name, value) => provided.set(name, value),
		agentPresets: {
			register: async (definition) => {
				registered.set(definition.id, definition);
				return async () => { registered.delete(definition.id); };
			},
			list: async () => [...registered.values()].map((definition) => ({ id: definition.id })),
			get defaultId() { return 'standard'; }
		}
	};
	await studio.apply(ctx);
	// registerChannel 是 fire-and-forget 动态 import ⇒ 等一个事件循环让 channelFace 注册完成
	await new Promise((resolve) => setTimeout(resolve, 100));
	check('P9a apply 成功并注册首发预设（问答助手）', registered.has('assistant'), [...registered.keys()].join(','));
	const defn = registered.get('assistant');
	const rowNames = (defn?.plugins ?? []).map((row) => row.name);
	check('P9b 注册定义含 tool-guard 行（带 presetId）', rowNames.includes('@ericality/dsh-preset-studio/tool-guard') && defn.plugins.find((row) => row.name.endsWith('/tool-guard'))?.config?.presetId === 'assistant', rowNames.join(','));
	check('P9c 注册定义无旧宿主 assistant-guard 行', !rowNames.includes('@ericality/dsh-host-compat/assistant-guard'));
	check('P9d RPC 路由已挂（/api/preset-studio/tools.get）', routes.has('/api/preset-studio/tools.get'), [...routes.keys()].join(','));
	const rpcRoute = routes.get('/api/preset-studio/tools.get');
	const request = new Request('http://127.0.0.1/api/preset-studio/tools.get', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ type: 'client-request', rpcId: 'rpc-1', method: 'preset-studio/tools.get', payload: {} })
	});
	const reply = await rpcRoute.fetch(request);
	const body = await reply.json();
	check('P9e tools.get 真实 RPC 往返成功', body?.result?.ok === true && body.result.value?.catalog?.totalTools === KNOWN.length, JSON.stringify({ ok: body?.result?.ok, total: body?.result?.value?.catalog?.totalTools }));
	const stateRequest = new Request('http://127.0.0.1/api/preset-studio/state', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ type: 'client-request', rpcId: 'rpc-2', method: 'preset-studio/state', payload: {} })
	});
	const stateBody = await (await routes.get('/api/preset-studio/state').fetch(stateRequest)).json();
	const assistantRow = stateBody?.result?.value?.presets?.find((row) => row.id === 'assistant');
	check('P9f state 载荷含 tools 策略与 toolsGuard 字段', assistantRow?.tools?.mode === 'allow' && 'toolsGuard' in assistantRow, JSON.stringify(assistantRow?.tools?.mode));
}

// ---------------------------------------------------------------- P10 BOM / CRLF（可编辑 JSON 与 file.import 去重）
console.log('\n=== P10 BOM/CRLF 可编辑 JSON 与 file.import 去重 ===');
let jsonRead = {};
try { jsonRead = await import(pathToFileURL(join(PKG, 'lib', 'json-read.js')).href); } catch { /* 旧码无 helper */ }
check('P10a stripBom/parseJsonText 去首 BOM', typeof jsonRead.stripBom === 'function' && jsonRead.stripBom('\uFEFF{"a":1}') === '{"a":1}' && jsonRead.parseJsonText('\uFEFF{"a":1}').a === 1);
const rulesCore = await import(pathToFileURL(join(PKG, 'lib', 'rules-core.js')).href);
const budgetMod = await import(pathToFileURL(join(PKG, 'lib', 'budget-guard.js')).href);
const asstDir = join(STUDIO, 'presets', 'assistant');
writeFileSync(join(asstDir, 'preset.json'), '\uFEFF' + JSON.stringify({ schema: 2, id: 'assistant', name: '问答助手', order: 5, budget: { mode: 'hard', searchMax: 1, fetchMax: 6 }, tools: { mode: 'deny', enabled: true, denyTools: ['web_search'] }, plugins: [] }, null, 2));
writeFileSync(join(asstDir, 'rules.json'), '\uFEFF' + JSON.stringify([{ id: 'r1', kind: 'text', title: '规则', text: '预算上限 {{budget.searchMax}}' }], null, 2));
let promptBom = '';
try { promptBom = rulesCore.buildRulesPrompt('assistant'); } catch (err) { promptBom = `ERR:${err?.message ?? err}`; }
check('P10b rules-core 读取带 BOM preset/rules 正常', promptBom.includes('预算上限 1'), promptBom.slice(0, 120));
const polBom = guardMod.readPresetPolicy('assistant');
check('P10c tool-guard 读取带 BOM preset 策略正常', polBom?.mode === 'deny' && polBom.denyTools?.includes('web_search'), JSON.stringify(polBom));
const bgListeners = new Map();
budgetMod.apply({ logger: { warn: () => {} }, on: (ev, fn) => { bgListeners.set(ev, fn); return () => {}; } }, { presetId: 'assistant' });
const preExec = bgListeners.get('tools/pre-execute');
let bg1, bg2;
const bgAgent = {};
if (preExec) { bg1 = await preExec({ name: 'web_search', agent: bgAgent }, async () => 'next'); bg2 = await preExec({ name: 'web_search', agent: bgAgent }, async () => 'next'); }
check('P10d budget-guard 带 BOM preset 的 hard 预算生效（第 2 次拒绝）', bg1 === 'next' && bg2?.kind === 'deny', JSON.stringify(bg2));
const bomCtx = { logger: { info: () => {}, warn: () => {}, error: () => {} }, agentPresets: { defaultId: 'standard', list: async () => [] }, tools: { definitions: () => KNOWN.map((name) => ({ name })) } };
const stateBom = await studio.__test.handle(bomCtx, 'state', {});
const rowBom = stateBom?.value?.presets?.find((r) => r.id === 'assistant');
check('P10e index state 读取带 BOM preset/rules 不报错', rowBom && !rowBom.error && !rowBom.rulesError && rowBom.budget?.mode === 'hard' && rowBom.tools?.mode === 'deny' && rowBom.rules?.length === 1, JSON.stringify({ error: rowBom?.error, rulesError: rowBom?.rulesError, rules: rowBom?.rules?.length }));
const impCtx = { logger: { info: () => {}, warn: () => {}, error: () => {} } };
const imp1 = await studio.__test.handle(impCtx, 'file.import', { id: 'assistant', filename: 'crlf.md', text: 'line1\r\nline2\r\n' });
const imp2 = await studio.__test.handle(impCtx, 'file.import', { id: 'assistant', filename: 'crlf.md', text: 'line1\nline2\n' });
check('P10f file.import 去重前统一换行（CRLF↔LF 复用同一文件）', imp1?.ok === true && imp2?.ok === true && imp2.value?.reused === true && imp2.value?.path === 'rules/crlf.md' && !existsSync(join(asstDir, 'rules', 'crlf-2.md')), JSON.stringify({ imp1: imp1?.value, imp2: imp2?.value }));

// ---------------------------------------------------------------- P11 R9 0.4 seed 对齐与 host-compat probe
console.log('\n=== P11 R9 0.4 seed 对齐与 host-compat probe ===');
const seedMod = await import(pathToFileURL(join(PKG, 'lib', 'seed.js')).href);
const seedAsst = seedMod.SEED_PRESETS.assistant.plugins;
const seedNames = seedAsst.flatMap((row) => Array.isArray(row.config) ? row.config.map((sub) => sub.name) : [row.name]);
check('P11a seed 含 0.4 新工具行', ['progress-updates', 'tool-jobs', 'tool-schedule', 'tool-goal', 'tool-subagent-control', 'tool-skill'].every((id) => seedAsst.some((row) => row.id === id || row.name === `@deepseek-ai/dsh-${id}`)), JSON.stringify(seedAsst.map((row) => row.id)));
check('P11b seed 含配套行（skill-filesystem/command-goal/agent-instructions/tool-todo）', ['@deepseek-ai/dsh-skill-filesystem', '@deepseek-ai/dsh-command-goal', '@deepseek-ai/dsh-agent-instructions', '@deepseek-ai/dsh-tool-todo'].every((name) => seedNames.includes(name)), JSON.stringify(seedNames));
const compSeed = seedAsst.find((row) => row.id === 'compaction');
check('P11c compaction 组含 tool-result-pruner 与 toolResultPruner isolate', compSeed?.config?.some((row) => row.name === '@deepseek-ai/dsh-compaction-tool-result-pruner') === true && compSeed?.isolate?.toolResultPruner === true);
const oldPlugins = [
	{ id: 'time-context', name: '@deepseek-ai/dsh-time-context' },
	{ id: 'tool-web', name: '@deepseek-ai/dsh-tool-web', config: { fetch: true, searchTimeoutMs: 1234 } },
	{ id: 'compaction', name: 'cordis:group', group: true, isolate: { compaction: true }, config: [{ id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' }, { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' }] }
];
const changed1 = studio.__test.ensureAssistantSeedRows('assistant', oldPlugins);
const addedNames = oldPlugins.map((row) => row.name);
check('P11d 存量 assistant 只补缺失行并保留用户行配置', changed1 === true && oldPlugins.find((row) => row.name === '@deepseek-ai/dsh-tool-web')?.config?.searchTimeoutMs === 1234 && ['@deepseek-ai/dsh-progress-updates', '@deepseek-ai/dsh-tool-jobs', '@deepseek-ai/dsh-tool-schedule', '@deepseek-ai/dsh-tool-goal', '@deepseek-ai/dsh-tool-subagent-control', '@deepseek-ai/dsh-tool-skill'].every((name) => addedNames.includes(name)), JSON.stringify(addedNames));
check('P11e compaction 组补入 tool-result-pruner', oldPlugins.find((row) => row.id === 'compaction')?.config?.some((row) => row.name === '@deepseek-ai/dsh-compaction-tool-result-pruner') === true);
const again = JSON.parse(JSON.stringify(oldPlugins));
check('P11f 第二次补齐幂等（无变更）', studio.__test.ensureAssistantSeedRows('assistant', again) === false && JSON.stringify(again) === JSON.stringify(oldPlugins));
const customPlugins = [{ id: 'x', name: '@x/y' }];
check('P11g 非 assistant 预设不补 0.4 行', studio.__test.ensureAssistantSeedRows('custom', customPlugins) === false && customPlugins.length === 1);
const okEntry = studio.__test.composeCompatEntry({ probe: { state: 'OK', missing: [], blocked: [] }, hasFace: true });
const degEntry = studio.__test.composeCompatEntry({ probe: { state: 'OK', missing: [], blocked: [] }, hasFace: false });
const missEntry = studio.__test.composeCompatEntry({ probe: { state: 'DEGRADED', missing: ['rpcHandle', 'unknownKey'], blocked: [] }, hasFace: true });
check('P11h probe 条目 id/version/state 与降级语义', okEntry.id === 'dsh-preset-studio' && okEntry.version === '0.2.0' && okEntry.state === 'OK' && degEntry.state === 'DEGRADED' && degEntry.note.includes('channelFace') && missEntry.missing.join() === 'rpcHandle' && missEntry.state === 'DEGRADED', JSON.stringify({ okEntry, degEntry, missEntry }));
const shardFile = join(COMPAT, 'compat-status.d', 'dsh-preset-studio.json');
const rep = await studio.__test.reportCompat({ logger: { warn: () => {} }, get: () => null });
check('P11i reportCompat 落 host-compat 分片（不再 NOT-INSTRUMENTED）', rep?.id === 'dsh-preset-studio' && existsSync(shardFile) && readJson(shardFile).version === '0.2.0', JSON.stringify({ rep, exists: existsSync(shardFile) }));

rmSync(TMP, { recursive: true, force: true });
console.log(`\nRESULT pass=${pass} fail=${fail}`);
if (fail > 0) {
	console.log('FAILURES:');
	for (const f of failures) console.log(`  - ${f}`);
	process.exit(1);
}
process.exit(0);
