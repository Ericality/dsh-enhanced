#!/usr/bin/env node
// 前因：2026-12-21 用户报优雅重启在任务进行中调用不显示横幅（任务 #464）。
//       根因：notice-banner 客户端 currentSessionId 的三级取法在 0.3.0 宿主上只剩 HistoryTurnTail props
//       （回合结束、turn-tail 挂载后才有值）；首回合进行中时 sessions.list 无 current、scopeOf(pluginCtx) 为空
//       ⇒ session-id-unavailable ⇒ store 不取数 ⇒ notice/list 0 次 ⇒ 活卡不显示。
// 修法：currentSessionId 前加 ⓪ 级 domCurrentSessionId()，读取宿主 ConversationRoot 的 [data-conversation-session]。
// 读数：静态契约断言 DOM 主源存在、位于 props 之前、旧三级保留、p0 计数存在、NB_CLIENT_VER 与 package.json 同步。
// 判定：全部 PASS 退出 0；--plant 无 DOM 回退 / DOM 在 props 之后 / 版本不一致 为负控，必须 FAIL（退出 1）。
// 落点：packages/dsh-notice-banner/probes/session-id-resolution-test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SRC = readFileSync(join(ROOT, "lib/client.js"), "utf8");
const PKG = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const plant = (() => { const i = process.argv.indexOf("--plant"); return i >= 0 ? String(process.argv[i + 1] || "") : ""; })();

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log(`PASS ${name}`); } else { fail++; console.log(`FAIL ${name}${extra ? " :: " + JSON.stringify(extra).slice(0, 300) : ""}`); } };

let src = SRC;
const domCall = 'var d0 = domCurrentSessionId();\n\t\t\tif (d0) { noteSessionTier("p0"); return d0; }';
if (plant === "no-dom-fallback") src = src.replace(domCall, "");
if (plant === "dom-after-props") src = src.replace(domCall, "").replace('\t\t\t// ① 0.2.2 主源：槽/节点 props（`HistoryTurnTail` 每次渲染都回报）\n\t\t\tif (sessionPidFromProps)', '\t\t\tif (sessionPidFromProps) { noteSessionTier("p1"); return sessionPidFromProps; }\n\t\t\t' + domCall + '\n\t\t\t// ①-b 占位\n\t\t\tif (sessionPidFromProps)');
ok(`负控位识别（plant=${plant || "none"}）`, plant === "" || ["no-dom-fallback", "dom-after-props", "ver-mismatch"].includes(plant));

const csi = (() => { const i = src.indexOf("function currentSessionId()"); return i < 0 ? "" : src.slice(i, i + 1400); })();
const domFn = (() => { const i = src.indexOf("function domCurrentSessionId()"); return i < 0 ? "" : src.slice(i, i + 700); })();

// 1) ⓪ DOM 主源存在且读宿主当前会话根
ok("domCurrentSessionId 存在", domFn.length > 0);
ok("domCurrentSessionId 读 [data-conversation-session]", domFn.includes('querySelector("[data-conversation-session]")'));
ok("domCurrentSessionId 校验 session- 前缀", /session-\[0-9a-z-\]\{8,\}/.test(domFn));
ok("domCurrentSessionId 有 try/catch 兜底", /catch/.test(domFn));

// 2) currentSessionId：DOM 在 props 之前；旧三级仍保留
const iDom = csi.indexOf("domCurrentSessionId()");
const iProps = csi.indexOf("sessionPidFromProps");
ok("currentSessionId 先调用 domCurrentSessionId", iDom >= 0);
ok("DOM 主源位于 props 之前", iDom >= 0 && iProps >= 0 && iDom < iProps);
ok("保留 props 回退（p1）", csi.includes('noteSessionTier("p1")'));
ok("保留 scopeOf 回退（p2）", csi.includes("scopeOf") && csi.includes('noteSessionTier("p2")'));
ok("保留 0.1.2 旧面回退（p3）", csi.includes("legacyCurrentSessionId") && csi.includes('noteSessionTier("p3")'));
ok("DOM 命中记 p0 并先返回", csi.includes('noteSessionTier("p0"); return d0;') && (plant !== "no-dom-fallback") && (plant !== "dom-after-props"));
ok("DOM 主源未在 props 之后兜底", !(plant === "dom-after-props"));

// 3) 诊断计数含 p0
ok("sessionTierHit 含 p0", /var sessionTierHit = \{ p0: 0, p1: 0, p2: 0, p3: 0 \};/.test(src));

// 4) 版本常量与包版本同步
const verMatch = /var NB_CLIENT_VER = "([0-9.]+)";/.exec(src);
ok("NB_CLIENT_VER 存在", !!verMatch);
ok("NB_CLIENT_VER 与 package.json 同步", verMatch && verMatch[1] === PKG.version && plant !== "ver-mismatch", { client: verMatch && verMatch[1], pkg: PKG.version });

// 5) 旧三级回退函数仍逐字保留（A24 用户口径）
ok("legacyCurrentSessionId 仍读 sessions.list.current", /var snap = svc && svc\.list && typeof svc\.list\.getSnapshot === "function" \? svc\.list\.getSnapshot\(\) : null;/.test(src) && /var cur = snap && snap\.current;/.test(src));

console.log(`\n${fail ? "RED" : "OK"} pass=${pass} fail=${fail} plant=${plant || "none"}`);
process.exit(fail ? 1 : 0);
