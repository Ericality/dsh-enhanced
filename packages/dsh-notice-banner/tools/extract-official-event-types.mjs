#!/usr/bin/env node
/**
 * `#A76`：从官方宿主源码/安装包抽取「官方事件全集」，生成 `data/official-event-types.json`。
 * 2026-12-28（0.14.0）：支持 0.4 源码 TS（`packages/core/session/src/known-event-types.ts`）与编译 JS；
 *   版本号按源文件向上找 `@deepseek-ai/dsh-session` package.json；输出不写本机绝对路径（公开包）。
 * 用法：
 *   node tools/extract-official-event-types.mjs --from /workspace/tmp/dsh-src-040/packages/core/session/src/known-event-types.ts
 *   node tools/extract-official-event-types.mjs --check
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(HERE, 'data', 'official-event-types.json');
const CANDIDATES = [
	process.env.DSH_OFFICIAL_TYPES_SRC || '',
	'/usr/local/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-session/lib/types/known-event-types.js',
	'/usr/local/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-session/src/known-event-types.ts',
].filter(Boolean);
const args = process.argv.slice(2);
const fromIdx = args.indexOf('--from');
const CHECK = args.includes('--check');
const src = fromIdx >= 0 && args[fromIdx + 1] ? args[fromIdx + 1] : CANDIDATES.find((p) => existsSync(p));
if (!src || !existsSync(src)) { console.error(JSON.stringify({ ok: false, reason: 'source-not-found', tried: CANDIDATES }, null, 1)); process.exit(2); }
const text = readFileSync(src, 'utf8');
const m = text.match(/KNOWN_SESSION_EVENT_TYPES(?:\s*:[^=]+)?\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
if (!m) { console.error(JSON.stringify({ ok: false, reason: 'set-literal-not-found', src }, null, 1)); process.exit(2); }
const types = [...new Set([...m[1].matchAll(/'([^']+)'|"([^"]+)"/g)].map((x) => x[1] || x[2]))].sort();
let version = null;
for (let dir = dirname(src), i = 0; i < 8; i++, dir = dirname(dir)) {
	const p = join(dir, 'package.json');
	if (existsSync(p)) { try { const j = JSON.parse(readFileSync(p, 'utf8')); if (j.name === '@deepseek-ai/dsh-session') { version = j.version || null; break; } } catch { /* next */ } }
	if (dirname(dir) === dir) break;
}
const sha256 = createHash('sha256').update(text).digest('hex');
const next = { v: 1, version, source: '@deepseek-ai/dsh-session/lib/types/known-event-types.js', sourceSha256: sha256, generatedAt: new Date().toISOString(), count: types.length, types };
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
if (CHECK) {
	const same = !!prev && prev.sourceSha256 === sha256 && prev.count === types.length;
	console.log(JSON.stringify({ ok: same, prev: prev ? { version: prev.version, count: prev.count, sha: String(prev.sourceSha256).slice(0, 16) } : null, next: { version, count: types.length, sha: sha256.slice(0, 16) } }, null, 1));
	process.exit(same ? 0 : 1);
}
writeFileSync(OUT, `${JSON.stringify(next, null, 1)}\n`);
console.log(JSON.stringify({ ok: true, out: OUT, version, count: types.length, added: prev ? types.filter((t) => !prev.types.includes(t)) : null, removed: prev ? prev.types.filter((t) => !types.includes(t)) : null, sha256: sha256.slice(0, 16) }, null, 1));
