// ============================================================================
// lib/gates.js — 公共判据运行器 (段 2)
//
// 前因: 计划书 b.2 要求判据必须是 scripts/gates 下已登记公共脚本; 队列只跑白名单,
//       运行前校验 sha256; 判据接口 exit 0/1 + JSON 输出; 基线必须红, 有 L1 正控;
//       判据被改即失效并停住告警。
// 做法: 本模块是纯 Node 实现 (不接触宿主 ctx), 负责:
//       ① 读取/校验登记表 (registry.json): 白名单、路径包含、文件哈希、级别、接口版本;
//       ② 校验夹具清单哈希 (fixturesSha256);
//       ③ 以 child_process 跑判据, 强制超时、解析 JSON、校验接口契约 (exit 与 ok 一致);
//       ④ 运行前后校验判据文件哈希 (被改即失效) ;
//       ⑤ L1 正控: 基线必须红、正控必须绿;
//       ⑥ 审计记录 (JSONL) 可追加到指定路径。
// 边界: 只读判据文件与夹具; 不写工作区; 不依赖宿主能力。
// ============================================================================
import { readFileSync, existsSync, readdirSync, statSync, appendFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { join, resolve, dirname, isAbsolute, relative, sep } from "node:path";
import { tmpdir } from "node:os";

export const GATE_RUNNER_VERSION = 1;
export const GATE_LEVELS = new Set(["A", "B", "C"]);
export const GATE_INTERFACE_SUPPORTED = 1;
export const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_BUFFER = 16 * 1024 * 1024;

export function sha256File(p) {
  return createHash("sha256").update(readFileSync(p)).digest("hex");
}

/** 目录清单哈希: 排序后的 "相对路径\0文件sha256\n" 串接再 sha256; 目录不存在返回 null。 */
export function manifestSha(dir) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return null;
  const files = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) files.push(p);
    }
  };
  walk(dir);
  files.sort();
  const h = createHash("sha256");
  for (const f of files) h.update(`${relative(dir, f).split(sep).join("/")}\0${sha256File(f)}\n`);
  return h.digest("hex");
}

/** 相对路径必须落在 base 内 (防目录穿越); 返回 {ok, path, reason}。 */
export function resolveInside(base, rel) {
  const abs = isAbsolute(rel) ? resolve(rel) : resolve(base, rel);
  const rel2 = relative(resolve(base), abs);
  if (rel2 === "" || rel2.startsWith("..") || isAbsolute(rel2)) return { ok: false, path: abs, reason: `路径越界: ${rel} 不在 ${base} 内` };
  return { ok: true, path: abs, reason: null };
}

/** 读登记表; 返回 {ok, registryPath, gatesDir, registry, errors}。 */
export function loadRegistry(registryPath) {
  const out = { ok: false, registryPath, gatesDir: registryPath ? dirname(resolve(registryPath)) : null, registry: null, errors: [] };
  if (!registryPath) { out.errors.push("未提供登记表路径"); return out; }
  if (!existsSync(registryPath)) { out.errors.push(`登记表不存在: ${registryPath}`); return out; }
  let raw = null;
  try { raw = JSON.parse(readFileSync(registryPath, "utf8")); } catch (e) { out.errors.push(`登记表不是合法 JSON: ${String(e?.message ?? e).slice(0, 160)}`); return out; }
  const gates = Array.isArray(raw?.gates) ? raw.gates : null;
  if (!gates) { out.errors.push("登记表缺 gates 数组"); return out; }
  if (raw?.interface !== undefined && raw.interface !== GATE_INTERFACE_SUPPORTED) out.errors.push(`登记表接口版本不支持: ${raw.interface}`);
  out.registry = raw;
  out.ok = out.errors.length === 0;
  return out;
}

/** 校验单条登记项; 返回 {ok, reasons[], sha256Actual} */
export function validateEntry(entry, gatesDir) {
  const reasons = [];
  if (!entry || typeof entry !== "object") return { ok: false, reasons: ["登记项不是对象"], sha256Actual: null };
  if (typeof entry.id !== "string" || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(entry.id)) reasons.push(`id 非法: ${entry.id}`);
  if (typeof entry.path !== "string" || !entry.path) reasons.push("缺 path");
  if (typeof entry.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(entry.sha256)) reasons.push("sha256 缺失或非法");
  if (!GATE_LEVELS.has(entry.level)) reasons.push(`level 非法: ${entry.level}`);
  if (typeof entry.owner !== "string" || !entry.owner) reasons.push("缺 owner");
  if (!entry.protocol || entry.protocol.interface !== GATE_INTERFACE_SUPPORTED) reasons.push(`protocol.interface 不是 ${GATE_INTERFACE_SUPPORTED}`);
  if (!entry.controls?.baseline || !entry.controls?.positive) reasons.push("缺 controls.baseline/positive");
  for (const k of ["baseline", "positive"]) {
    const c = entry.controls?.[k];
    if (c && (!Array.isArray(c.args) || !["pass", "fail"].includes(c.expect))) reasons.push(`controls.${k} 需 args 数组与 expect=pass|fail`);
  }
  if (entry.controls?.fixturesSha256 !== undefined && !/^[0-9a-f]{64}$/.test(String(entry.controls.fixturesSha256))) reasons.push("fixturesSha256 非法");
  let sha256Actual = null;
  if (entry.path && gatesDir) {
    const r = resolveInside(gatesDir, entry.path);
    if (!r.ok) reasons.push(r.reason);
    else if (!existsSync(r.path)) reasons.push(`判据文件不存在: ${entry.path}`);
    else {
      sha256Actual = sha256File(r.path);
      if (entry.sha256 && sha256Actual !== entry.sha256) reasons.push(`判据哈希漂移: 登记 ${String(entry.sha256).slice(0, 12)}… 实际 ${sha256Actual.slice(0, 12)}…`);
    }
  }
  return { ok: reasons.length === 0, reasons, sha256Actual };
}

/** 校验整个登记表 (白名单完整性 + 夹具清单); 返回 {ok, gates[], errors[]} */
export function verifyRegistry(registryPath, { checkFixtures = true } = {}) {
  const reg = loadRegistry(registryPath);
  if (!reg.ok) return { ok: false, gates: [], errors: reg.errors, registryPath, gatesDir: reg.gatesDir };
  const errors = [];
  const ids = new Set();
  const gates = [];
  for (const entry of reg.registry.gates) {
    const v = validateEntry(entry, reg.gatesDir);
    if (ids.has(entry?.id)) errors.push(`重复登记 id: ${entry?.id}`);
    ids.add(entry?.id);
    let fixturesOk = null;
    if (checkFixtures && entry?.controls?.fixturesSha256) {
      const fixturesRoot = join(reg.gatesDir, "fixtures");
      const actual = manifestSha(fixturesRoot);
      fixturesOk = actual === entry.controls.fixturesSha256;
      if (!fixturesOk) errors.push(`${entry.id}: 夹具清单哈希不符 (登记 ${String(entry.controls.fixturesSha256).slice(0, 12)}… 实际 ${String(actual).slice(0, 12)}…)`);
    }
    gates.push({ id: entry?.id ?? null, ok: v.ok, reasons: v.reasons, sha256Actual: v.sha256Actual, fixturesOk, level: entry?.level ?? null });
    for (const r of v.reasons) errors.push(`${entry?.id ?? "?"}: ${r}`);
  }
  return { ok: errors.length === 0, gates, errors, registryPath, gatesDir: reg.gatesDir, registry: reg.registry };
}

function parseJsonLoose(text) {
  if (!text) return null;
  const t = text.trim();
  try { return JSON.parse(t); } catch { /* fallthrough */ }
  const lines = t.split("\n").reverse();
  for (const line of lines) {
    const s = line.trim();
    if (!s.startsWith("{") || !s.endsWith("}")) continue;
    try { return JSON.parse(s); } catch { /* ignore */ }
  }
  const i = t.indexOf("{");
  const j = t.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(t.slice(i, j + 1)); } catch { /* ignore */ } }
  return null;
}

/** 起一个判据子进程; 返回 {exitCode, timedOut, stdout, stderr, durationMs, spawnError} */
export function runGateProcess(gatePath, args, { cwd = null, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolvePromise) => {
    const started = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let spawnError = null;
    let child = null;
    try {
      child = spawn(process.execPath, [gatePath, ...args], { cwd: cwd ?? undefined, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      resolvePromise({ exitCode: null, timedOut: false, stdout: "", stderr: "", durationMs: 0, spawnError: String(e?.message ?? e) });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
    }, Math.max(1000, timeoutMs));
    child.stdout.on("data", (d) => { if (stdout.length < MAX_BUFFER) stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { if (stderr.length < MAX_BUFFER) stderr += d.toString("utf8"); });
    child.on("error", (e) => { spawnError = String(e?.message ?? e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ exitCode: code, timedOut, stdout, stderr, durationMs: Date.now() - started, spawnError });
    });
  });
}

/** 判据结果契约: {ok:boolean, gate:string, interface:number, counts:{checks:number,failed:number}, failed:[], artifacts:object} */
export function validateResultShape(json, expectedGateId = null) {
  const reasons = [];
  if (!json || typeof json !== "object") return { ok: false, reasons: ["无 JSON 输出"] };
  if (typeof json.ok !== "boolean") reasons.push("缺 ok 布尔");
  if (typeof json.gate !== "string" || !json.gate) reasons.push("缺 gate id");
  if (expectedGateId && json.gate && json.gate !== expectedGateId) reasons.push(`gate id 不符: 输出 ${json.gate} 期望 ${expectedGateId}`);
  if (json.interface !== GATE_INTERFACE_SUPPORTED) reasons.push(`interface 不是 ${GATE_INTERFACE_SUPPORTED}: ${json.interface}`);
  if (!json.counts || typeof json.counts.checks !== "number" || typeof json.counts.failed !== "number") reasons.push("缺 counts.checks/failed");
  if (!Array.isArray(json.failed)) reasons.push("缺 failed 数组");
  if (!json.artifacts || typeof json.artifacts !== "object") reasons.push("缺 artifacts 对象");
  if (typeof json.ok === "boolean" && json.ok === true && Array.isArray(json.failed) && json.failed.length > 0) reasons.push("ok=true 但 failed 非空");
  return { ok: reasons.length === 0, reasons };
}

/** exit 与 ok 一致性 + 期望值判定 */
export function classifyRun(proc, json, expect) {
  const reasons = [];
  if (proc.timedOut) reasons.push("超时");
  if (proc.spawnError) reasons.push(`spawn 失败: ${proc.spawnError}`);
  if (!json) reasons.push("判据无 JSON 输出");
  else {
    const shape = validateResultShape(json);
    if (!shape.ok) reasons.push(...shape.reasons);
    if (proc.exitCode === 0 && json.ok !== true) reasons.push("exit 0 但 ok!==true (协议不一致)");
    if (proc.exitCode === 1 && json.ok !== false) reasons.push("exit 1 但 ok!==false (协议不一致)");
    if (proc.exitCode !== 0 && proc.exitCode !== 1) reasons.push(`exit 非 0/1: ${proc.exitCode}`);
    if (expect === "pass" && (proc.exitCode !== 0 || json.ok !== true)) reasons.push("期望 PASS 实为 FAIL");
    if (expect === "fail" && (proc.exitCode !== 1 || json.ok !== false)) reasons.push("期望 FAIL 实为 PASS");
  }
  return { ok: reasons.length === 0, reasons };
}

export function appendAudit(auditPath, record) {
  if (!auditPath) return { ok: false, reason: "no-audit-path" };
  try {
    mkdirSync(dirname(auditPath), { recursive: true });
    appendFileSync(auditPath, JSON.stringify({ at: new Date().toISOString(), ...record }) + "\n", "utf8");
    return { ok: true };
  } catch (e) { return { ok: false, reason: String(e?.message ?? e) }; }
}

/** 跑一个已登记判据 (白名单 + 运行前后哈希 + 契约 + 审计)。 */
export async function runGate(registryPath, { gateId, args = [], cwd = null, timeoutMs = DEFAULT_TIMEOUT_MS, auditPath = null, expect = "pass", root = null } = {}) {
  const reg = loadRegistry(registryPath);
  const record = { kind: "gate-run", gateId, registryPath, args, cwd, root, expect };
  if (!reg.ok) {
    const r = { ok: false, reason: "registry-invalid", reasons: reg.errors };
    appendAudit(auditPath, { ...record, ...r });
    return r;
  }
  const entry = reg.registry.gates.find((g) => g.id === gateId);
  if (!entry) { const r = { ok: false, reason: "gate-not-whitelisted", gateId }; appendAudit(auditPath, { ...record, ...r }); return r; }
  const v = validateEntry(entry, reg.gatesDir);
  if (!v.ok) { const r = { ok: false, reason: "gate-invalid", gateId, reasons: v.reasons }; appendAudit(auditPath, { ...record, gateSha256: v.sha256Actual, ...r }); return r; }
  const gatePath = resolve(reg.gatesDir, entry.path);
  const shaBefore = sha256File(gatePath);
  const jsonOut = auditPath ? join(dirname(auditPath), `.gate-${gateId}-${Date.now()}.json`) : join(tmpdir(), `tq-gate-${gateId}-${Date.now()}.json`);
  const fullArgs = [...args, "--json-out", jsonOut];
  let proc;
  try {
    proc = await runGateProcess(gatePath, fullArgs, { cwd, timeoutMs });
  } finally { /* noop */ }
  let json = null;
  try { json = JSON.parse(readFileSync(jsonOut, "utf8")); } catch { /* fallback below */ }
  if (!json) json = parseJsonLoose(proc.stdout);
  try { if (existsSync(jsonOut)) { const { unlinkSync } = await import("node:fs"); unlinkSync(jsonOut); } } catch { /* ignore */ }
  const shaAfter = sha256File(gatePath);
  const cls = classifyRun(proc, json, expect);
  const reasons = [...cls.reasons];
  if (shaBefore !== shaAfter) reasons.push("判据文件在运行期间被改动");
  if (shaBefore !== entry.sha256) reasons.push("运行前判据哈希与登记表不符");
  const out = {
    ok: reasons.length === 0,
    gateId,
    gateSha256: shaBefore,
    reasons,
    exitCode: proc.exitCode,
    timedOut: proc.timedOut,
    durationMs: proc.durationMs,
    result: json,
  };
  appendAudit(auditPath, { ...record, ok: out.ok, gateSha256: shaBefore, exitCode: proc.exitCode, timedOut: proc.timedOut, durationMs: proc.durationMs, reasons, counts: json?.counts ?? null, failedIds: (json?.failed ?? []).map((f) => f?.id).slice(0, 20) });
  return out;
}

/** L1 正控: 每个判据的基线必须红、正控必须绿 (夹具哈希先校验)。 */
export async function runControls(registryPath, { timeoutMs = DEFAULT_TIMEOUT_MS, auditPath = null } = {}) {
  const verified = verifyRegistry(registryPath, { checkFixtures: true });
  if (!verified.ok) {
    appendAudit(auditPath, { kind: "gate-controls", ok: false, reasons: verified.errors });
    return { ok: false, reason: "registry-invalid", reasons: verified.errors, gates: [] };
  }
  const results = [];
  for (const entry of verified.registry.gates) {
    const gatesDir = verified.gatesDir;
    const runControl = async (kind) => {
      const c = entry.controls[kind];
      const resolvedArgs = c.args.map((a, i) => {
        if (typeof a !== "string") return a;
        const prev = c.args[i - 1];
        if (prev !== "--root" && prev !== "--cards-dir") return a; // 只解析路径参数, 不动 --upto 的数字等
        const r = resolveInside(gatesDir, a);
        return r.ok ? r.path : a;
      });
      const jsonOut = auditPath ? join(dirname(auditPath), `.gate-${entry.id}-${kind}-${Date.now()}.json`) : join(tmpdir(), `tq-gate-ctl-${entry.id}-${kind}-${Date.now()}.json`);
      const gatePath = resolve(gatesDir, entry.path);
      const shaBefore = sha256File(gatePath);
      const proc = await runGateProcess(gatePath, [...resolvedArgs, "--json-out", jsonOut], { cwd: gatesDir, timeoutMs });
      const shaAfter = sha256File(gatePath);
      let json = null;
      try { json = JSON.parse(readFileSync(jsonOut, "utf8")); } catch { /* fallback */ }
      if (!json) json = parseJsonLoose(proc.stdout);
      try { if (existsSync(jsonOut)) { const { unlinkSync } = await import("node:fs"); unlinkSync(jsonOut); } } catch { /* ignore */ }
      const cls = classifyRun(proc, json, c.expect);
      const reasons = [...cls.reasons];
      if (shaBefore !== entry.sha256) reasons.push("判据哈希与登记表不符");
      if (shaBefore !== shaAfter) reasons.push("判据运行期间被改动");
      return { kind, expect: c.expect, ok: reasons.length === 0, reasons, exitCode: proc.exitCode, durationMs: proc.durationMs, counts: json?.counts ?? null, failedIds: (json?.failed ?? []).map((f) => f?.id).slice(0, 10) };
    };
    const baseline = await runControl("baseline");
    const positive = await runControl("positive");
    const ok = baseline.ok && positive.ok;
    results.push({ gateId: entry.id, level: entry.level, ok, baseline, positive });
    appendAudit(auditPath, { kind: "gate-controls", gateId: entry.id, ok, baseline: { ok: baseline.ok, expect: baseline.expect, counts: baseline.counts }, positive: { ok: positive.ok, expect: positive.expect, counts: positive.counts } });
  }
  return { ok: results.every((r) => r.ok), gates: results };
}
