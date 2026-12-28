window.__ModuleLoader__.load({
	id: "@ericality/dsh-host-compat",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var React = require("react");

		// =====================================================================
		// dsh-host-compat · 客户端（阶段 1 · B1 线）
		//
		// 落点（契约 §7 / RD-7）: 插件详情页适配状态段（plugins.detail.section）与本插件左栏页；
		//   旧「设置 > 本地插件」列（settings.localplugin.item/summary）已退役，本文件不再注册该列；
		//   入口开关只在本插件页渲染一次（S3：不再向非本插件详情页注入入口行）。
		//
		// 数据源（契约 §7）: RPC /host-compat/status —— 详情段挂载时拉一次；
		//   **不轮询、不定时器**（唯一二次入口 = 错误态的「重试」按钮）。
		//
		// 渲染字段（严格 §7 字段表，**禁止发明字段**）:
		//   每插件一行 id / version / 状态徽标 / missing 摘要 / note；
		//   顶部 host.version + probedAt（**按浏览器本地时区格式化的「探测于 HH:MM」**，RD-13）。
		//   状态色: OK #22c55e · DEGRADED #f59e0b · BLOCKED #ef4444（用户 D1 裁定）。
		//   §5 的 blocked[] **不渲染**（用户 D8 裁定；RD-12 ⇒ blocked ⊆ missing，语义由
		//   徽标 + missing 摘要 + note 三处承载）。
		//
		// 空/异常（§7 空/异常行）: 无状态文件（plugins 空 + probedAt 空）⇒「尚未探测」；
		//   RPC 失败 ⇒ 错误态块（含错误码 +「重试」）；两条路径都**不崩、不空白**。
		//
		// dismiss（契约 §8 语义 / RD-14）: 「本版本不再提示」→ RPC /host-compat/dismiss
		//   payload { hostVersion, capabilitySignature }；签名取 status 响应的 **追加字段**
		//   capabilitySignature（A 线已实现，落盘文件仍严格 §5 六键）；**该字段缺失 ⇒ 传空串**
		//   （服务端用当前签名兜底），UI 不报错、不抛。
		//
		// CSS 变量作用域（docs/UI改动流程.md §三；2026-09-12 事故后强制）:
		//   凡**间接引用 --dsw-alias-\* 的自定义属性**一律声明在 **body 之内的元素**上，消费端带兜底。
		//   本文件注入的 CSS 不声明自定义属性；规则只**消费** dsw 变量并逐处带兜底。**本文件不写 :root**。
		// =====================================================================

		var CARD_KEY = "host-compat";
		var NS = "ui-host-compat";
		var CHANNEL = "/host-compat";

		/** §7 状态色（逐值取自契约；BLOCKED = 错误红，用户 D1 裁定） */
		var STATE_COLOR = { OK: "#22c55e", DEGRADED: "#f59e0b", BLOCKED: "#ef4444" };
		/** §5: 全域 state = 最坏者 */
		var STATE_RANK = { OK: 0, DEGRADED: 1, BLOCKED: 2 };

		// ---------- 样式（hc-* 家族 = 预览 public/preview-host-compat.html 区块 4 逐值同款;
		// 预览里的 --pv-bd/--pv-bg-soft 属预览页壳变量, 此处换成宿主 dsw 语义变量 + 兜底） ----------
		// ---------- ★P1b：全局设置面板透明度（八层半透明表面；localStorage 记忆） ----------
		var SURFACE_ALPHA_KEY = "dsh-pp-surface-alpha";
		var SURFACE_ALPHA_DEFAULT = 35;
		var SURFACE_ALPHA_NAMES = ["page", "field", "panel", "list", "row", "entry", "solid", "chip"];
		var SURFACE_ALPHA_BASE = {
			light: { page: [255, 255, 255, 0.65], field: [255, 255, 255, 0.52], panel: [245, 246, 247, 0.50], list: [255, 255, 255, 0.50], row: [255, 255, 255, 0.30], entry: [255, 255, 255, 0.48], solid: [255, 255, 255, 0.84], chip: [255, 255, 255, 0.45] },
			dark: { page: [35, 35, 36, 0.72], field: [35, 35, 36, 0.55], panel: [44, 44, 46, 0.52], list: [35, 35, 36, 0.52], row: [44, 44, 46, 0.28], entry: [35, 35, 36, 0.50], solid: [53, 54, 56, 0.86], chip: [44, 44, 46, 0.48] }
		};
		var SURFACE_ALPHA_FLOOR = { light: { solid: 0.78 }, dark: { solid: 0.80 } };
		var surfaceAlphaState = { value: SURFACE_ALPHA_DEFAULT, listeners: [], started: false, observer: null };
		function surfaceAlphaClamp(t) { var n = Number(t); if (!isFinite(n)) n = SURFACE_ALPHA_DEFAULT; return Math.max(15, Math.min(90, Math.round(n))); }
		function surfaceAlphaTheme() { try { return document.body && document.body.hasAttribute("data-ds-dark-theme") ? "dark" : "light"; } catch (e) { return "light"; } }
		function surfaceAlphaOpacity(base, t) { var a = 1 - (1 - base) * (surfaceAlphaClamp(t) / SURFACE_ALPHA_DEFAULT); return Math.max(0.08, Math.min(0.98, a)); }
		function surfaceAlphaCompute(t) { var out = { light: {}, dark: {} }; ["light", "dark"].forEach(function (scheme) { var base = SURFACE_ALPHA_BASE[scheme]; SURFACE_ALPHA_NAMES.forEach(function (name) { var a = surfaceAlphaOpacity(base[name][3], t); if (SURFACE_ALPHA_FLOOR[scheme][name]) a = Math.max(a, SURFACE_ALPHA_FLOOR[scheme][name]); a = Math.round(a * 1000) / 1000; out[scheme][name] = String(Math.round(a * 100)) + "%"; }); }); return out; }
		function surfaceAlphaApply(theme) { try { var body = document.body; if (!body || !body.style) return; var set = surfaceAlphaCompute(surfaceAlphaState.value)[theme || surfaceAlphaTheme()]; SURFACE_ALPHA_NAMES.forEach(function (name) { body.style.setProperty("--pp-sf-" + name, set[name]); }); } catch (e) { /* 无 body（离线自测）⇒ 内核默认值兜底 */ } }
		function surfaceAlphaReadStored() { try { var raw = localStorage.getItem(SURFACE_ALPHA_KEY); if (raw !== null && raw !== "") { var n = Number(raw); if (isFinite(n)) return surfaceAlphaClamp(n); } } catch (e) { /* localStorage 不可用 ⇒ 默认值 */ } return SURFACE_ALPHA_DEFAULT; }
		function surfaceAlphaWriteStored(v) { try { localStorage.setItem(SURFACE_ALPHA_KEY, String(surfaceAlphaClamp(v))); } catch (e) { /* 忽略 */ } }
		function surfaceAlphaEmit() { surfaceAlphaState.listeners.slice().forEach(function (fn) { try { fn(surfaceAlphaState.value); } catch (e) { /* 忽略 */ } }); }
		function surfaceAlphaGet() { return surfaceAlphaState.value; }
		function surfaceAlphaSet(v) { surfaceAlphaState.value = surfaceAlphaClamp(v); surfaceAlphaWriteStored(surfaceAlphaState.value); surfaceAlphaApply(); surfaceAlphaEmit(); }
		function surfaceAlphaSubscribe(fn) { surfaceAlphaState.listeners.push(fn); return function () { var i = surfaceAlphaState.listeners.indexOf(fn); if (i >= 0) surfaceAlphaState.listeners.splice(i, 1); }; }
		function surfaceAlphaStart() { if (surfaceAlphaState.started) return; surfaceAlphaState.started = true; surfaceAlphaState.value = surfaceAlphaReadStored(); surfaceAlphaApply(); try { if (typeof MutationObserver === "function" && document.body) { surfaceAlphaState.observer = new MutationObserver(function () { surfaceAlphaApply(); }); surfaceAlphaState.observer.observe(document.body, { attributes: true, attributeFilter: ["data-ds-dark-theme"] }); } } catch (e) { /* 主题监听不可用 ⇒ 首屏值兜底 */ } }
		function surfaceAlphaParseRgb(str) { var s = String(str); var m = s.match(/rgba?\(([^)]+)\)/); if (m) { var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; } var c = s.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/); if (c) return { r: +c[1] * 255, g: +c[2] * 255, b: +c[3] * 255, a: c[4] ? +c[4] : 1 }; return null; }
		function surfaceAlphaLum(c) { function lin(x) { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); } return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
		function surfaceAlphaRatio(a, b) { var la = surfaceAlphaLum(a), lb = surfaceAlphaLum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
		function surfaceAlphaResolveColor(varName) { try { var d = document.createElement("span"); d.style.display = "none"; d.style.color = "var(" + varName + ")"; document.body.appendChild(d); var c = getComputedStyle(d).color; d.remove ? d.remove() : d.parentNode.removeChild(d); return surfaceAlphaParseRgb(c); } catch (e) { return null; } }
		function surfaceAlphaReading(t) { var theme = surfaceAlphaTheme(); var base = SURFACE_ALPHA_BASE[theme].page; var a = surfaceAlphaOpacity(base[3], t); var worst = theme === "light" ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 }; var surf = { r: base[0] * a + worst.r * (1 - a), g: base[1] * a + worst.g * (1 - a), b: base[2] * a + worst.b * (1 - a) }; var t1 = surfaceAlphaResolveColor("--pp-text-primary") || surfaceAlphaResolveColor("--dsw-alias-label-primary"); var t2 = surfaceAlphaResolveColor("--pp-text-secondary") || surfaceAlphaResolveColor("--dsw-alias-label-secondary"); if (!t1 || !t2) return { ratio: null, ok: true }; var v = Math.min(surfaceAlphaRatio(t1, surf), surfaceAlphaRatio(t2, surf)); return { ratio: Math.round(v * 100) / 100, ok: v >= 4.5 }; }
		/** 设置页「界面」组：全局透明度滑块（15-90，默认 35；本地记忆；缺 host-compat 时内核用默认值） */
		function SurfaceAlphaSection() {
			var stS = React.useState(surfaceAlphaGet());
			var val = stS[0], setVal = stS[1];
			React.useEffect(function () { surfaceAlphaStart(); setVal(surfaceAlphaGet()); return surfaceAlphaSubscribe(function (v) { setVal(v); }); }, []);
			var reading = null;
			try { reading = surfaceAlphaReading(val); } catch (e) { reading = null; }
			function onInput(ev) { surfaceAlphaSet(ev && ev.target ? ev.target.value : surfaceAlphaGet()); }
			var ratioText = reading && reading.ratio !== null ? "正文 " + reading.ratio.toFixed(2) + " : 1" : "正文 — : 1";
			var low = !!(reading && reading.ok === false);
			return pph("section", { className: "cfg-section", "data-hc-alpha-section": "1", key: "alpha" }, [
				pph("div", { className: "cfg-section-head", key: "sh" }, [
					pph("span", { className: "cfg-section-t", key: "t" }, "界面"),
					pph("span", { className: "cfg-section-meta", key: "m" }, "浏览器本地记忆 · 所有插件设置面共用")
				]),
				pph("div", { className: "cfg-fields", key: "fs" }, [
					pph("div", { className: "cfg-field", "data-hc-alpha": "1", key: "a" }, [
						pph("div", { className: "cfg-head", key: "h" }, [
							pph("span", { className: "cfg-label", key: "l" }, "设置面板透明度"),
							pph("span", { className: "cfg-switch-line", key: "r" }, [
								pph("input", { key: "rg", type: "range", min: "15", max: "90", step: "1", value: String(val), "aria-label": "设置面板透明度", className: "hc-alpha-range", "data-hc-alpha-range": "1", onInput: onInput, onChange: onInput }),
								pph("span", { className: "hc-alpha-val", key: "v", "data-hc-alpha-value": "1" }, String(val) + "%")
							])
						]),
						pph("p", { className: "cfg-hint", "data-hc-alpha-contrast": low ? "low" : "ok", key: "c" }, ratioText + (low ? "（低于 4.5，已低于可读下限，请调低透明度）" : "")),
						pph("p", { className: "cfg-hint", key: "cap" }, "拖动即时生效；未安装 host-compat 时各插件按默认 35% 渲染。滑到 35% 以上更透明，可读性随之下降。")
					])
				])
			]);
		}
		function surfaceAlphaApi() { return { key: SURFACE_ALPHA_KEY, default: SURFACE_ALPHA_DEFAULT, get: surfaceAlphaGet, set: surfaceAlphaSet, compute: surfaceAlphaCompute, apply: surfaceAlphaApply, readStored: surfaceAlphaReadStored, theme: surfaceAlphaTheme, start: surfaceAlphaStart, reading: surfaceAlphaReading }; }
				function injectCss() {
			if (typeof document === "undefined") return;
			if (document.getElementById("dsh-hc-card-css")) return;
			try {
				var st = document.createElement("style");
				st.id = "dsh-hc-card-css";
				st.textContent = [
					"/* @ui-kernel:settings:begin */",
					"body{--pp-text-primary:var(--dsw-alias-label-primary);--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 42%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 50%,var(--dsw-alias-label-primary))}",
					"body{--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 25%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-label-primary))}",
					"body{--pp-sf-page:65%;--pp-sf-field:52%;--pp-sf-panel:50%;--pp-sf-list:50%;--pp-sf-row:30%;--pp-sf-entry:48%;--pp-sf-solid:84%;--pp-sf-chip:45%}",
					"body{--pp-blur-page:10px;--pp-sat-page:1.7;--pp-blur-panel:10px;--pp-sat-panel:1.3;--pp-blur-field:8px;--pp-sat-field:1.2;--pp-blur-solid:2px;--pp-sat-solid:1.02;--pp-blur-row:6px;--pp-sat-row:1.15}",
					"body[data-ds-dark-theme]{--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 68%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 70%,var(--dsw-alias-label-primary));--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 15%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 15%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 15%,var(--dsw-alias-label-primary))}",
					"body[data-ds-dark-theme]{--pp-sf-page:72%;--pp-sf-field:55%;--pp-sf-panel:52%;--pp-sf-list:52%;--pp-sf-row:28%;--pp-sf-entry:50%;--pp-sf-solid:86%;--pp-sf-chip:48%}",
					"body[data-ds-dark-theme]{--pp-sat-page:1.6;--pp-sat-panel:1.35;--pp-sat-field:1.25;--pp-sat-solid:1.02;--pp-sat-row:1.15}",
					".dsh-pp-page,.cfg-card{--pp-line-accent:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 60%,var(--dsw-alias-label-primary));--pp-line-accent-soft:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 18%,transparent);--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 38%,var(--dsw-alias-label-primary))}",
					"body[data-ds-dark-theme] .dsh-pp-page,body[data-ds-dark-theme] .cfg-card{--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 10%,var(--dsw-alias-label-primary))}",
					".cfg-card{display:flex;flex-direction:column;gap:16px;color:var(--dsw-alias-label-primary)}",
					".cfg-intro{color:var(--pp-text-secondary);margin:0;font-size:13px;line-height:20px}",
					".cfg-section{display:flex;flex-direction:column;gap:12px}",
					".cfg-section-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}",
					".cfg-section-t{font-size:13px;font-weight:600;line-height:20px}",
					".cfg-section-meta{font-size:11.5px;line-height:16px;color:var(--pp-text-tertiary);margin-left:auto}",
					".cfg-fields{display:flex;flex-direction:column;gap:6px}",
					".cfg-field{border:1px solid var(--pp-line-accent);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);display:flex;flex-direction:column;gap:4px;padding:6px 10px;backdrop-filter:blur(var(--pp-blur-field,8px)) saturate(var(--pp-sat-field,1.2));-webkit-backdrop-filter:blur(var(--pp-blur-field,8px)) saturate(var(--pp-sat-field,1.2));box-shadow:0 0 0 1px var(--pp-line-accent-soft)}",
					".cfg-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px}",
					".cfg-label{color:var(--dsw-alias-label-primary);flex:1;min-width:0;font-size:13px;font-weight:500;line-height:20px}",
					".cfg-hint{color:var(--pp-text-tertiary);margin:0;font-size:12px;line-height:18px}",
					".cfg-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}",
					".cfg-switch-line{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;line-height:18px;color:var(--pp-text-secondary)}",
					".cfg-switch{position:relative;flex:none;width:38px;height:21px;border-radius:11px;border:1px solid var(--dsw-alias-border-l3);background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 32%,transparent);cursor:pointer;transition:background .15s,border-color .15s;padding:0}",
					".cfg-switch:after{content:\"\";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-secondary);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
					".cfg-switch[aria-checked=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 68%,transparent)}",
					".cfg-switch[aria-checked=\"true\"]:after{left:19px;background:var(--dsw-alias-label-primary-foreground)}",
					".cfg-switch:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px}",
					".cfg-switch:disabled{opacity:.55;cursor:default}",
					".cfg-check{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;line-height:18px;color:var(--pp-text-secondary);cursor:pointer}",
					".cfg-check input{width:16px;height:16px;margin:0;accent-color:var(--pp-accent,var(--dsw-alias-state-business-primary));cursor:pointer}",
					".cfg-input,.cfg-select,.cfg-textarea{box-sizing:border-box;border:1px solid var(--pp-line-accent-soft);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;height:32px;backdrop-filter:blur(var(--pp-blur-solid,2px)) saturate(var(--pp-sat-solid,1.02));-webkit-backdrop-filter:blur(var(--pp-blur-solid,2px)) saturate(var(--pp-sat-solid,1.02))}",
					".cfg-input{padding:0 10px;width:120px}",
					".cfg-input:focus,.cfg-select:focus,.cfg-textarea:focus{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 15%,transparent)}",
					".cfg-input:disabled,.cfg-select:disabled,.cfg-textarea:disabled{opacity:.55;cursor:default}",
					".cfg-select{padding:0 8px;width:100%}",
					".cfg-textarea{height:auto;min-height:72px;line-height:20px;padding:8px 10px;width:100%;resize:vertical}",
					".cfg-plain{font-size:12.5px;line-height:18px;color:var(--pp-text-secondary)}",
					".cfg-actions{display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--pp-line-accent-soft);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-panel,50%),transparent);backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));-webkit-backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3))}",
					".cfg-status{flex:1;min-width:0;font-size:12.5px;line-height:18px}",
					".cfg-status[data-tone=ok]{color:var(--pp-state-ok)}",
					".cfg-status[data-tone=warn]{color:var(--pp-state-warn)}",
					".cfg-status[data-tone=error]{color:var(--pp-state-error)}",
					".cfg-status[data-tone=muted]{color:var(--pp-text-tertiary)}",
					".cfg-btn{box-sizing:border-box;height:32px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer;padding:0 16px}",
					".cfg-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}",
					".cfg-btn:disabled{opacity:.75;cursor:default;color:var(--pp-text-secondary)}",
					".cfg-btn:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
					"body .cfg-btn-primary{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}",
					"body .cfg-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 86%,var(--dsw-alias-label-primary-foreground))}",
					".cfg-btn-danger{color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 62%,transparent)}",
					".cfg-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--pp-state-error) 10%,transparent)}",
					".cfg-btn-ghost{border-color:transparent;background:transparent;color:var(--pp-text-secondary)}",
					".cfg-btn-sm{box-sizing:border-box;height:26px;padding:0 12px;border-radius:999px;font-size:12px}",
					".cfg-btn-icon{box-sizing:border-box;width:26px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}",
					".cfg-btn-icon[data-tone=error]{color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 62%,transparent)}",
					".cfg-note{border:1px solid var(--pp-line-accent);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-panel,50%),transparent);padding:8px 10px;font-size:12px;line-height:18px;color:var(--pp-text-secondary)}",
					".cfg-note[data-tone=warn]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 42%,transparent);color:var(--pp-state-warn)}",
					".cfg-empty{padding:24px 12px;text-align:center;font-size:12.5px;line-height:18px;color:var(--pp-text-tertiary)}",
					".cfg-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent);border:1px solid var(--dsw-alias-border-l2);border-radius:5px;padding:0 5px;word-break:break-all}",
					".cfg-dep{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;font-size:12px;line-height:18px;color:var(--pp-text-tertiary);padding:1px 0;margin:0 0 6px}",
					".cfg-dep-ico{flex:none;width:13px;height:13px;border-radius:50%;border:1.3px solid var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);font-size:9.5px;line-height:10px;font-weight:700;text-align:center;box-sizing:border-box;align-self:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
					".cfg-dep-line{min-width:0}",
					".cfg-dep-title{color:var(--pp-state-warn);font-weight:650}",
					".cfg-dep-text{color:var(--pp-text-tertiary)}",
					".cfg-dep-more{flex:none}",
					".cfg-dep-summary{list-style:none;cursor:pointer;color:var(--pp-text-secondary);font-size:11.5px;text-decoration:underline dotted;text-underline-offset:3px;white-space:nowrap}",
					".cfg-dep-summary::-webkit-details-marker{display:none}",
					".cfg-dep-more[open]{flex-basis:100%;margin:2px 0 0 20px}",
					".cfg-dep-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent);border:1px solid var(--dsw-alias-border-l2);border-radius:5px;padding:1px 6px;word-break:break-all}",
					".cfg-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2);margin:0 0 12px;min-width:0;overflow-x:auto}",
					".cfg-tab{box-sizing:border-box;font:inherit;font-size:12.5px;font-weight:600;line-height:18px;height:30px;padding:0 12px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--pp-text-secondary);cursor:pointer;flex:none}",
					".cfg-tab:hover{color:var(--dsw-alias-label-primary)}",
					".cfg-tab[aria-selected=\"true\"]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--pp-accent,var(--dsw-alias-state-business-primary))}",
					".cfg-tab:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:4px}",
					".cfg-seg{display:inline-flex;gap:2px;padding:2px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-chip,45%),transparent);border:1px solid var(--pp-line-accent-soft)}",
					".cfg-seg-btn{box-sizing:border-box;height:26px;padding:0 10px;border:0;border-radius:999px;background:transparent;color:var(--pp-text-secondary);font:inherit;font-size:12px;cursor:pointer}",
					".cfg-seg-btn[aria-pressed=\"true\"]{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--pp-line-accent-soft)}",
					".cfg-options{display:flex;gap:10px;flex-wrap:wrap;min-width:0}",
					".cfg-option{box-sizing:border-box;min-width:0;flex:1 1 180px;border:1px solid var(--pp-line-accent-soft);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);display:flex;flex-direction:column;gap:4px;text-align:left;font:inherit;padding:10px 12px;color:var(--dsw-alias-label-primary);cursor:pointer}",
					".cfg-option[aria-pressed=\"true\"]{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));border-width:1.5px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 8%,color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent))}",
					".cfg-badge{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 7px;border-radius:999px;border:1px solid transparent;font-size:11px;line-height:16px;font-weight:600;flex:none}",
					".cfg-badge[data-tone=neutral]{background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-chip,45%),transparent);color:var(--pp-text-secondary);border-color:var(--dsw-alias-border-l2)}",
					".cfg-badge[data-tone=accent]{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 16%,transparent);color:var(--pp-accent-text);border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 42%,transparent)}",
					".cfg-badge[data-tone=ok]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--pp-state-ok);border-color:color-mix(in srgb,var(--pp-state-ok) 40%,transparent)}",
					".cfg-badge[data-tone=warn]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);color:var(--pp-state-warn);border-color:color-mix(in srgb,var(--pp-state-warn) 40%,transparent)}",
					".cfg-badge[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 38%,transparent)}",
					".cfg-list{display:flex;flex-direction:column;border:1px solid var(--pp-line-accent);border-radius:10px;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-list,50%),transparent);backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));-webkit-backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3))}",
					".cfg-row{display:flex;align-items:center;gap:8px;padding:8px 10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-row,30%),transparent);min-width:0}",
					".cfg-row+.cfg-row{border-top:1px solid var(--dsw-alias-border-l2)}",
					".cfg-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
					".cfg-row-t{font-size:12.5px;line-height:18px;font-weight:500}",
					".cfg-row-d{font-size:11.5px;line-height:16px;color:var(--pp-text-tertiary)}",
					".cfg-table-wrap{width:100%;overflow-x:auto;border:1px solid var(--pp-line-accent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent)}",
					".cfg-table{border-collapse:collapse;width:100%;font-size:12px;min-width:560px}",
					".cfg-table th,.cfg-table td{border-bottom:1px solid var(--dsw-alias-border-l2);padding:6px 9px;text-align:left;white-space:nowrap}",
					".cfg-table th{color:var(--pp-text-tertiary);font-weight:600}",
					".cfg-table tr:last-child td{border-bottom:0}",
					"@media (max-width:480px){.cfg-grid-2{grid-template-columns:1fr}}",
					"body{--pp-glass-bg:color-mix(in srgb,white 52%,transparent);--pp-glass-bg-hover:color-mix(in srgb,white 70%,transparent);--pp-glass-brd:color-mix(in srgb,white 62%,transparent);--pp-glass-blur:blur(8px) saturate(1.45);--pp-glass-sh:0 10px 24px color-mix(in srgb,black 10%,transparent);--pp-seg-bg:color-mix(in srgb,black 12%,transparent);--pp-seg-on:color-mix(in srgb,white 92%,transparent);--pp-group-bg:color-mix(in srgb,white 44%,transparent);--pp-group-brd:color-mix(in srgb,white 62%,transparent);--pp-row-line:color-mix(in srgb,black 8%,transparent);--pp-field-bg:color-mix(in srgb,white 58%,transparent);--pp-field-brd:color-mix(in srgb,black 10%,transparent);--pp-tabbar-bg:color-mix(in srgb,white 40%,transparent);--pp-tab-on:color-mix(in srgb,white 92%,transparent)}",
					"body[data-ds-dark-theme]{--pp-glass-bg:color-mix(in srgb,black 38%,transparent);--pp-glass-bg-hover:color-mix(in srgb,black 48%,transparent);--pp-glass-brd:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 24%,color-mix(in srgb,white 12%,transparent));--pp-glass-blur:blur(8px) saturate(1.55);--pp-glass-sh:0 10px 26px color-mix(in srgb,black 30%,transparent);--pp-seg-bg:color-mix(in srgb,white 6%,transparent);--pp-seg-on:color-mix(in srgb,white 16%,transparent);--pp-group-bg:color-mix(in srgb,black 34%,transparent);--pp-group-brd:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 24%,color-mix(in srgb,white 10%,transparent));--pp-row-line:color-mix(in srgb,white 7%,transparent);--pp-field-bg:color-mix(in srgb,black 26%,transparent);--pp-field-brd:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 16%,color-mix(in srgb,white 10%,transparent));--pp-tabbar-bg:color-mix(in srgb,black 46%,transparent);--pp-tab-on:color-mix(in srgb,white 14%,transparent)}",
					".cfg-section{display:flex;flex-direction:column;gap:10px;padding-top:14px;margin-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}",
					".cfg-card>.cfg-section:first-child{padding-top:0;margin-top:0;border-top:0}",
					".cfg-section-head{display:flex;align-items:center;gap:8px;margin-bottom:2px;flex-wrap:wrap}",
					".cfg-section-t{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:650;line-height:18px}",
					".cfg-section-t::before{content:\"\";width:2.5px;height:12px;border-radius:2px;background:var(--pp-accent,var(--dsw-alias-state-business-primary));flex:none}",
					".cfg-section-hint{font-size:11px;line-height:15px;color:var(--pp-text-tertiary);min-width:0}",
					".cfg-section-meta{margin-left:auto;font-size:11px;line-height:15px;color:var(--pp-text-tertiary);white-space:nowrap}",
					".cfg-group{border-radius:14px;border:1px solid var(--pp-group-brd);background:var(--pp-group-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 16%,transparent);overflow:hidden}",
					"body[data-ds-dark-theme] .cfg-group{box-shadow:inset 0 1px 0 color-mix(in srgb,white 30%,transparent),inset 1px 0 0 color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,transparent),inset -1px 0 0 color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 20%,transparent),inset 0 0 20px color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 8%,transparent)}",
					".cfg-group-hd{display:flex;align-items:center;gap:8px;padding:6px 12px;border-bottom:1px solid var(--pp-row-line);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 40%,transparent)}",
					".cfg-group-hd b{font-size:12px;font-weight:600}",
					".cfg-group-hd .meta{margin-left:auto;font-size:11px;color:var(--pp-text-tertiary)}",
					".cfg-row{display:flex;align-items:center;gap:10px;padding:4px 12px;min-height:36px}",
					".cfg-row+.cfg-row{border-top:1px solid var(--pp-row-line)}",
					".cfg-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:0}",
					".cfg-row-t{font-size:12.5px;font-weight:500;line-height:16px;color:var(--dsw-alias-label-primary)}",
					".cfg-row-d{font-size:10.5px;line-height:14px;color:var(--pp-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
					".cfg-row-ctl{flex:none;display:flex;align-items:center;gap:6px;max-width:58%}",
					".cfg-row-ctl .cfg-input{width:108px}",
					".cfg-row-ctl .cfg-select{width:auto;min-width:132px}",
					".cfg-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;box-sizing:border-box;min-height:28px;height:auto;padding:4px 13px;border-radius:999px;border:1px solid var(--pp-glass-brd);background:var(--pp-glass-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;font-weight:550;line-height:17px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;flex:none;backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 20%,transparent),var(--pp-glass-sh)}",
					".cfg-btn:hover{background:var(--pp-glass-bg-hover)}",
					".cfg-btn:disabled{opacity:.55;cursor:default}",
					".cfg-btn:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
					".cfg-btn-primary{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 74%,transparent);border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 52%,var(--pp-glass-brd));color:var(--dsw-alias-label-primary-foreground);font-weight:600;text-shadow:0 1px 2px color-mix(in srgb,black 22%,transparent)}",
					"body .cfg-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 86%,color-mix(in srgb,white 10%,transparent))}",
					".cfg-btn-danger{color:var(--pp-state-error);border-color:color-mix(in srgb,var(--pp-state-error) 42%,var(--pp-glass-brd))}",
					".cfg-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--pp-state-error) 10%,transparent)}",
					".cfg-btn-ghost{border-color:transparent;background:transparent;box-shadow:none;backdrop-filter:none;color:var(--pp-text-secondary)}",
					".cfg-btn-ghost:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);box-shadow:none}",
					".cfg-btn-sm{box-sizing:border-box;min-height:24px;padding:3px 10px;border-radius:999px;font-size:11.5px;line-height:15px}",
					".cfg-btn-icon{box-sizing:border-box;width:27px;height:27px;min-height:27px;padding:0;border-radius:9px;flex:none}",
					".cfg-btn-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:flex-end;min-width:0}",
					".cfg-input,.cfg-select,.cfg-textarea{box-sizing:border-box;border:1px solid var(--pp-field-brd);border-radius:9px;background:var(--pp-field-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;min-height:28px;height:28px;padding:0 9px;box-shadow:inset 0 1px 2px color-mix(in srgb,black 10%,transparent)}",
					".cfg-textarea{height:auto;min-height:64px;line-height:18px;padding:6px 9px;width:100%;resize:vertical}",
					".cfg-input{padding:0 9px;width:120px}",
					".cfg-input:focus,.cfg-select:focus,.cfg-textarea:focus{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 16%,transparent)}",
					".cfg-input:disabled,.cfg-select:disabled,.cfg-textarea:disabled{opacity:.55;cursor:default}",
					".cfg-select{padding:0 7px;width:100%}",
					".cfg-tabs{position:sticky;top:0;z-index:6;display:flex;gap:2px;padding:3px;margin:0 0 11px;border-radius:14px;border:1px solid var(--pp-glass-brd);background:var(--pp-tabbar-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 22%,transparent),var(--pp-glass-sh);overflow-x:auto;scrollbar-width:none;min-width:0}",
					".cfg-tabs::-webkit-scrollbar{display:none}",
					".cfg-tab{appearance:none;border:0;background:transparent;color:var(--pp-text-secondary);font:inherit;font-size:12.5px;font-weight:550;line-height:17px;min-height:29px;padding:5px 13px;border-radius:11px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex:none;transition:background .16s,color .16s,box-shadow .16s}",
					".cfg-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}",
					".cfg-tab[aria-selected=\"true\"]{color:var(--dsw-alias-label-primary);font-weight:600;background:var(--pp-tab-on);box-shadow:0 1px 4px color-mix(in srgb,black 18%,transparent),inset 0 1px 0 color-mix(in srgb,white 24%,transparent)}",
					".cfg-tab:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
					".cfg-tab .cnt{font-size:10px;font-weight:650;line-height:14px;padding:0 5px;border-radius:999px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 17%,transparent);color:var(--pp-accent-text)}",
					".cfg-tab:not([aria-selected=\"true\"]) .cnt{background:var(--dsw-alias-border-l1);color:var(--pp-text-tertiary)}",
					".cfg-seg{display:inline-flex;gap:1px;padding:2px;border-radius:999px;border:1px solid var(--pp-group-brd);background:var(--pp-seg-bg);flex:none;box-shadow:inset 0 1px 2px color-mix(in srgb,black 10%,transparent)}",
					".cfg-seg-btn{box-sizing:border-box;min-height:24px;padding:3px 10px;border:0;border-radius:999px;background:transparent;color:var(--pp-text-secondary);font:inherit;font-size:11.5px;line-height:15px;cursor:pointer;white-space:nowrap}",
					".cfg-seg-btn[aria-pressed=\"true\"]{background:var(--pp-seg-on);color:var(--dsw-alias-label-primary);font-weight:600;box-shadow:0 1px 3px color-mix(in srgb,black 16%,transparent),inset 0 1px 0 color-mix(in srgb,white 24%,transparent)}",
					".cfg-seg-btn:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
					".cfg-badge{max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
					".cfg-chip{display:inline-flex;align-items:center;gap:4px;min-height:19px;max-width:170px;padding:1px 7px;border-radius:7px;font-size:11px;line-height:15px;color:var(--pp-text-secondary);background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 13%,transparent);border:1px solid var(--pp-group-brd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
					".cfg-chip[data-on=\"1\"]{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 38%,transparent);color:var(--pp-accent-text);background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 12%,transparent)}",
					".cfg-savebar{position:sticky;bottom:6px;z-index:7;display:flex;align-items:center;gap:9px;margin:12px 0 2px;padding:6px 9px;border-radius:15px;border:1px solid var(--pp-glass-brd);background:var(--pp-glass-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur);box-shadow:inset 0 1px 0 color-mix(in srgb,white 22%,transparent),var(--pp-glass-sh)}",
					".cfg-savebar .cfg-status{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
					".cfg-actions{display:flex;align-items:center;gap:6px;flex:none}",
					".cfg-road{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;padding:5px 12px;min-height:44px}",
					".cfg-road:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}",
					".cfg-road+.cfg-road{border-top:1px solid var(--pp-row-line)}",
					".cfg-road-main{display:contents}",
					".cfg-road .cfg-row-t{order:1;flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
					".cfg-road-chips{order:3;flex:1 1 100%;display:flex;gap:4px;flex-wrap:wrap;min-width:0}",
					".cfg-road .cfg-row-ctl{order:2;flex:none;margin-left:auto;max-width:none}",
					".cfg-thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:10px}",
					".cfg-thumb{aspect-ratio:16/10;border-radius:9px;border:1px solid var(--pp-group-brd);overflow:hidden;position:relative;background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 12%,transparent)}",
					".cfg-thumb[data-sel=\"1\"]{box-shadow:0 0 0 2px var(--pp-accent,var(--dsw-alias-state-business-primary))}",
					".cfg-table-wrap{border-radius:13px;border:1px solid var(--pp-group-brd);background:var(--pp-group-bg);backdrop-filter:var(--pp-glass-blur);-webkit-backdrop-filter:var(--pp-glass-blur)}",
					".cfg-table{font-size:11.5px;min-width:0}",
					".cfg-table th,.cfg-table td{padding:6px 10px;white-space:nowrap}",
					".cfg-table th{font-size:11px;color:var(--pp-text-tertiary);font-weight:600;position:sticky;top:0;background:var(--pp-group-bg);z-index:1}",
					".cfg-empty,.cfg-note,.cfg-code{font-size:11.5px}",
					"textarea.cfg-textarea{width:100%}",
					".cfg-field{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);border:1px solid var(--pp-group-brd)}",
					".cfg-option{max-width:100%;min-width:0}",
					".cfg-option[aria-pressed=\"true\"]{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary));border-width:1.5px}",
					"@media (max-width:480px){.cfg-row{flex-wrap:nowrap}.cfg-row-d{display:none}.cfg-row-ctl{max-width:52%}.cfg-tab{padding:5px 11px}.cfg-thumbs{grid-template-columns:repeat(2,1fr)}}",
					".cfg-row-ctl .cfg-range{flex:1 1 0;min-width:0;max-width:220px}",
					".cfg-row-ctl .cfg-val{flex:none;min-width:30px}",
					".cfg-row-ctl .cfg-btn{max-width:100%}",
					"@media (max-width:480px){.cfg-row-ctl{max-width:64%}.cfg-seg-btn{padding:3px 7px;font-size:11px}.cfg-range{min-width:44px;max-width:180px}.cfg-val{min-width:26px}}",
					".cfg-group{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),var(--pp-group-bg))}",
					".cfg-tabs{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),var(--pp-tabbar-bg))}",
					".cfg-btn:not(.cfg-btn-primary):not(.cfg-btn-ghost){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l4,4%),var(--pp-glass-bg))}",
					".cfg-btn:hover{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l3,6%),var(--pp-glass-bg-hover))}",
					".cfg-chip,.cfg-badge{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l5,2%),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent))}",
					".cfg-input,.cfg-select,.cfg-textarea{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l4,4%),var(--pp-field-bg))}",
					".cfg-tab[aria-selected=\"true\"]{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l5,2%),var(--pp-tab-on))}",
					".cfg-seg{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l4,4%),var(--pp-seg-bg))}",
					".cfg-empty,.cfg-note{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l5,2%),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
					"body{--pp-l0:0%;--pp-l1:10%;--pp-l2:8%;--pp-l3:6%;--pp-l4:4%;--pp-l5:2%}",
					"body[data-ds-dark-theme]{--pp-l0:0%;--pp-l1:30%;--pp-l2:25%;--pp-l3:20%;--pp-l4:15%;--pp-l5:10%}",
					".cfg-note[data-tone=warn]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 48%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent));color:var(--pp-state-warn)}",
					".cfg-note[data-tone=error]{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent));color:var(--pp-state-error)}",
					".cfg-note[data-tone=ok]{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 13%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent));color:var(--pp-state-ok)}",
					"body[data-ds-dark-theme] .cfg-note[data-tone=warn]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 24%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
					"body[data-ds-dark-theme] .cfg-note[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
					"body[data-ds-dark-theme] .cfg-note[data-tone=ok]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 20%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent))}",
					".cfg-row{background:transparent}",
					".cfg-group{background:transparent;border-color:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}",
					".cfg-row{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),color-mix(in srgb,var(--pp-glass-bg) 72%,transparent));border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 20%,var(--pp-row-line));border-radius:12px;margin:4px 0;padding:5px 12px}",
					".cfg-row+.cfg-row{border-top:0}",
					"body[data-ds-dark-theme] .cfg-row{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,25%),color-mix(in srgb,var(--pp-glass-bg) 78%,transparent))}",
					".cfg-section,.cfg-list,.cfg-actions,.cfg-fields,.cfg-tabpanel,.cfg-table-wrap,.cfg-list-wrap{background:transparent;border-color:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}",
					".cfg-group,.cfg-group-hd{background:transparent;border-color:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}",
					".cfg-group-hd{border-bottom:0}",
					"body .cfg-btn-primary{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 52%,var(--pp-glass-brd))}",
					"body .cfg-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 88%,var(--dsw-alias-label-primary))}",
					"body .cfg-btn-primary:disabled{opacity:1;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 26%,var(--pp-glass-bg));color:color-mix(in srgb,var(--dsw-alias-label-primary) 82%,transparent);text-shadow:none}",
					"body .cfg-field{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
					"body .cfg-input,body .cfg-select,body .cfg-textarea{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
					"body .cfg-btn{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
					"body .cfg-savebar{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 45%,transparent)}",
					"body .cfg-row{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,var(--pp-row-line))}",
					".cfg-savebar[data-empty]{display:none}",
					"body{--pp-sec-gap:16px;--pp-row-h:34px;--pp-tab-gap:12px}",
					"body .cfg-card{display:flex;flex-direction:column;gap:var(--pp-tab-gap)}",
					"body .cfg-card>.cfg-section{margin:0;padding:0;border-top:0}",
					"body .cfg-section{display:flex;flex-direction:column;gap:8px}",
					"body .cfg-section+.cfg-section{margin-top:var(--pp-sec-gap);padding-top:12px;border-top:1px solid var(--pp-row-line)}",
					"body .cfg-section-head{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;margin-bottom:6px;min-width:0}",
					"body .cfg-section-t{flex:none;white-space:nowrap}",
					"body .cfg-section-hint{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
					"body .cfg-section-meta{flex:none}",
					"body .cfg-tabs{margin:0}",
					"body .cfg-tabpanel>.cfg-section:first-child{margin-top:0;padding-top:0;border-top:0}",
					"body .cfg-row{min-height:var(--pp-row-h);padding:4px 12px}",
					"body .cfg-row[data-empty],body .cfg-row:empty,body .cfg-group:empty,body .cfg-tabpanel:empty{display:none}",
					"body .cfg-grid-2c{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}",
					"body .cfg-grid-2c>.cfg-row,body .cfg-grid-2c>.cfg-tile{margin:0}",
					"body .cfg-tile{display:flex;align-items:center;gap:8px;min-height:var(--pp-row-h);padding:4px 12px;border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,var(--pp-row-line));border-radius:12px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),color-mix(in srgb,var(--pp-glass-bg) 72%,transparent));min-width:0}",
					"body .cfg-tile>.cfg-t{font-size:12.5px;font-weight:500;line-height:16px;color:var(--dsw-alias-label-primary);flex:none}",
					"body .cfg-tile>.cfg-ctl{margin-left:auto;display:flex;align-items:center;gap:6px;min-width:0}",
					"body .cfg-tile .cfg-input,body .cfg-tile .cfg-select{height:26px;min-height:26px}",
					"body .cfg-tile .cfg-d{font-size:10.5px;color:var(--pp-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
					"@media (max-width:720px){body .cfg-grid-2c{grid-template-columns:repeat(2,minmax(0,1fr))}}",
					"@media (max-width:480px){body .cfg-grid-2c{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}body .cfg-tile{padding:3px 8px;gap:4px}body .cfg-tile>.cfg-t{font-size:11.5px}body .cfg-tile .cfg-input{min-width:0;width:100%}}",
					"body [data-pp-entry]{min-height:28px!important;height:28px!important;box-sizing:border-box!important;padding:0 10px!important;margin:0 0 4px!important;border-radius:9px!important;gap:8px!important;display:flex!important;align-items:center!important;max-width:100%!important;flex:none!important}",
					"body [data-pp-entry] .cfg-row-main,body [data-pp-entry] .dsh-pp-entry-main{display:flex!important;flex-direction:row!important;align-items:center!important;gap:8px!important;flex:1 1 auto!important;min-width:0!important;overflow:hidden!important}",
					"body [data-pp-entry] .cfg-row-t,body [data-pp-entry] .dsh-pp-entry-title{flex:none!important;margin:0!important;font-size:12px!important;line-height:18px!important;font-weight:500!important;white-space:nowrap!important}",
					"body [data-pp-entry] .cfg-row-d,body [data-pp-entry] .dsh-pp-entry-desc{display:block!important;flex:1 1 auto!important;min-width:0!important;margin:0!important;font-size:10.5px!important;line-height:16px!important;color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary))!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}",
					"body [data-pp-entry] .cfg-row-ctl,body [data-pp-entry]>.dsh-pp-sw{flex:none!important;margin:0!important}",
					"@media (max-width:480px){body [data-pp-entry]{padding:0 8px!important}body [data-pp-entry] .cfg-row-d,body [data-pp-entry] .dsh-pp-entry-desc{display:none!important}}",
					"/* @ui-kernel:settings:end */",
					// 卡根不自绘胶囊外壳/标题行（UI改动流程 §二.2）: border/background/圆角/外层 padding 一律不写
					".hc-card{display:flex;flex-direction:column;gap:11px;min-width:0}",
					// 顶部元信息行（探测于 / 宿主版本 / 全域状态 / 计数）
					".hc-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--dsw-alias-label-secondary,#9aa3b2)}",
					".hc-meta .hc-k{color:var(--dsw-alias-label-tertiary,#9aa3b2)}",
					".hc-meta .hc-v{font-weight:600;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary,#eceff4)}",
					// 状态徽标（§7 状态色）
					".hc-agg{font-size:11px;font-weight:700;border-radius:999px;padding:0 9px;line-height:17px;border:1px solid transparent}",
					".hc-agg[data-state=\"OK\"]{color:#22c55e;background:color-mix(in srgb,#22c55e 15%,transparent);border-color:color-mix(in srgb,#22c55e 42%,transparent)}",
					".hc-agg[data-state=\"DEGRADED\"]{color:#f59e0b;background:color-mix(in srgb,#f59e0b 15%,transparent);border-color:color-mix(in srgb,#f59e0b 42%,transparent)}",
					".hc-agg[data-state=\"BLOCKED\"]{color:#ef4444;background:color-mix(in srgb,#ef4444 15%,transparent);border-color:color-mix(in srgb,#ef4444 42%,transparent)}",
					// 插件行（每插件一行: id / version / 状态徽标 / missing 摘要 / note）
					".hc-rows{display:flex;flex-direction:column;gap:1px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));border-radius:10px;overflow:hidden}",
					".hc-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.06))}",
					".hc-row+.hc-row{border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22))}",
					".hc-st{font-size:10.5px;font-weight:700;letter-spacing:.3px;border-radius:999px;padding:0 8px;line-height:17px;flex:none;border:1px solid transparent;font-variant-numeric:tabular-nums}",
					".hc-st[data-state=\"OK\"]{color:#22c55e;background:color-mix(in srgb,#22c55e 16%,transparent);border-color:color-mix(in srgb,#22c55e 45%,transparent)}",
					".hc-st[data-state=\"DEGRADED\"]{color:#f59e0b;background:color-mix(in srgb,#f59e0b 16%,transparent);border-color:color-mix(in srgb,#f59e0b 45%,transparent)}",
					".hc-st[data-state=\"BLOCKED\"]{color:#ef4444;background:color-mix(in srgb,#ef4444 16%,transparent);border-color:color-mix(in srgb,#ef4444 45%,transparent)}",
					// 0.1.28 三分类：无需适配(库, 蓝) / 未适配(插件, 灰青) / 未加载(not-loaded, 灰)
					".hc-st[data-state=\"NA\"]{color:#3b82f6;background:color-mix(in srgb,#3b82f6 14%,transparent);border-color:color-mix(in srgb,#3b82f6 40%,transparent)}",
					".hc-st[data-state=\"UNFIT\"]{color:#0e7490;background:color-mix(in srgb,#0e7490 15%,transparent);border-color:color-mix(in srgb,#0e7490 42%,transparent)}",
					".hc-st[data-state=\"not-loaded\"]{color:#6b7280;background:color-mix(in srgb,#6b7280 16%,transparent);border-color:color-mix(in srgb,#6b7280 40%,transparent)}",
					// 详情段徽标（cfg-badge，本包页内局部覆盖，不改共享内核；源序在 settings 标记段之后 ⇒ 同权重后者胜）
					".cfg-badge[data-state=\"NA\"]{background:color-mix(in srgb,#3b82f6 14%,transparent);color:#2563eb;border-color:color-mix(in srgb,#3b82f6 40%,transparent)}",
					".cfg-badge[data-state=\"UNFIT\"]{background:color-mix(in srgb,#0e7490 15%,transparent);color:#0f766e;border-color:color-mix(in srgb,#0e7490 42%,transparent)}",
					".cfg-badge[data-state=\"not-loaded\"]{background:color-mix(in srgb,#6b7280 16%,transparent);color:#4b5563;border-color:color-mix(in srgb,#6b7280 40%,transparent)}",
					"body[data-ds-dark-theme] .cfg-badge[data-state=\"NA\"]{color:#60a5fa}",
					"body[data-ds-dark-theme] .cfg-badge[data-state=\"UNFIT\"]{color:#22d3ee}",
					"body[data-ds-dark-theme] .cfg-badge[data-state=\"not-loaded\"]{color:#9ca3af}",
					".hc-id{font-size:12px;font-weight:700;font-family:ui-monospace,\"SF Mono\",Consolas,monospace;color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-ver{font-size:11px;color:var(--dsw-alias-label-secondary,#9aa3b2);font-variant-numeric:tabular-nums}",
					".hc-miss{font-size:11.5px;color:var(--dsw-alias-label-secondary,#9aa3b2);min-width:0}",
					".hc-miss code,.hc-state code{font-family:ui-monospace,\"SF Mono\",Consolas,monospace;font-size:10.5px;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.12));border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));border-radius:4px;padding:0 4px}",
					".hc-note{margin-left:auto;font-size:11.5px;color:var(--dsw-alias-label-tertiary,#9aa3b2);text-align:right;min-width:0}",
					// 浅色主题: 状态色**文字**压暗（用户 D9 裁定; 圆点/描边仍是契约原值）
					"body:not([data-ds-dark-theme]) .hc-st[data-state=\"OK\"],body:not([data-ds-dark-theme]) .hc-agg[data-state=\"OK\"]{color:#15803d}",
					"body:not([data-ds-dark-theme]) .hc-st[data-state=\"DEGRADED\"],body:not([data-ds-dark-theme]) .hc-agg[data-state=\"DEGRADED\"]{color:#b45309}",
					"body:not([data-ds-dark-theme]) .hc-st[data-state=\"NA\"]{color:#2563eb}",
					"body:not([data-ds-dark-theme]) .hc-st[data-state=\"UNFIT\"]{color:#0f766e}",
					"body:not([data-ds-dark-theme]) .hc-st[data-state=\"not-loaded\"]{color:#4b5563}",
					// 空态（轻量, 右下角一行）与错误态（整行块 + 重试）
					".hc-empty{align-self:flex-end;text-align:right;font-size:11.5px;line-height:1.7;color:var(--dsw-alias-label-tertiary,#9aa3b2)}",
					".hc-empty b{color:var(--dsw-alias-label-primary,#eceff4);font-weight:600}",
					".hc-err{border:1px solid color-mix(in srgb,#ef4444 45%,transparent);background:color-mix(in srgb,#ef4444 8%,transparent);border-radius:10px;padding:8px 11px;font-size:11.5px;line-height:1.7;color:var(--dsw-alias-label-secondary,#9aa3b2)}",
					".hc-err .hc-err-t{font-weight:700;font-size:12.5px;color:#ef4444;margin-bottom:2px}",
					".hc-err .hc-err-a{margin-top:6px}",
					".hc-act{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px dashed var(--dsw-alias-border-l2,rgba(128,128,128,.22));padding-top:9px}",
					".hc-btn{box-sizing:border-box;height:26px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;border:1px solid color-mix(in srgb,var(--lp-accent,#818cf8) 45%,transparent);border-radius:13px;color:var(--lp-accent,#818cf8);background:transparent;padding:0 12px;flex:none}",
					".hc-btn:hover:not(:disabled){background:color-mix(in srgb,var(--lp-accent,#818cf8) 14%,transparent)}",
					".hc-btn:disabled{opacity:.5;cursor:default}",
					".hc-hint{font-size:11px;line-height:1.7;color:var(--dsw-alias-label-tertiary,#9aa3b2);margin:0;min-width:0}",
					".hc-ok{color:var(--dsw-alias-state-success-primary,#22c55e);font-size:11px}",
					".hc-bad{color:var(--dsw-alias-state-danger-primary,#ef4444);font-size:11px}",
					// ---------- ★0.1.12「已接入插件」清单区（页内区块；不改卡与详情段） ----------
					".hc-list{display:flex;flex-direction:column;gap:10px;min-width:0;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));border-radius:12px;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.06));padding:12px 14px;margin:0 0 14px}",
					".hc-list-head{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap}",
					".hc-list-title{flex:1 1 auto;min-width:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-sums{display:flex;flex-wrap:wrap;gap:6px;min-width:0}",
					".hc-sum{display:inline-flex;align-items:center;gap:4px;font-size:11px;line-height:18px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));padding:0 8px;color:var(--dsw-alias-label-secondary,#9aa3b2);white-space:nowrap}",
					".hc-sum-v{font-weight:700;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-sum[data-hc-count=\"OK\"] .hc-sum-v{color:#22c55e}",
					".hc-sum[data-hc-count=\"DEGRADED\"] .hc-sum-v{color:#f59e0b}",
					".hc-sum[data-hc-count=\"BLOCKED\"] .hc-sum-v{color:#ef4444}",
					".hc-sum[data-hc-count=\"NA\"] .hc-sum-v{color:#3b82f6}",
					".hc-sum[data-hc-count=\"notAdapted\"] .hc-sum-v{color:#0e7490}",
					".hc-sum[data-hc-count=\"notLoaded\"] .hc-sum-v{color:#6b7280}",
					"body:not([data-ds-dark-theme]) .hc-sum[data-hc-count=\"OK\"] .hc-sum-v{color:#15803d}",
					"body:not([data-ds-dark-theme]) .hc-sum[data-hc-count=\"DEGRADED\"] .hc-sum-v{color:#b45309}",
					"body:not([data-ds-dark-theme]) .hc-sum[data-hc-count=\"BLOCKED\"] .hc-sum-v{color:#dc2626}",
					"body:not([data-ds-dark-theme]) .hc-sum[data-hc-count=\"NA\"] .hc-sum-v{color:#2563eb}",
					"body:not([data-ds-dark-theme]) .hc-sum[data-hc-count=\"notAdapted\"] .hc-sum-v{color:#0f766e}",
					"body:not([data-ds-dark-theme]) .hc-sum[data-hc-count=\"notLoaded\"] .hc-sum-v{color:#6b7280}",
					".hc-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}",
					".hc-filters{display:flex;gap:6px;flex-wrap:wrap;min-width:0}",
					".hc-fbtn{box-sizing:border-box;font:inherit;font-size:11.5px;height:26px;line-height:24px;padding:0 10px;border-radius:13px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));background:transparent;color:var(--dsw-alias-label-secondary,#9aa3b2);cursor:pointer;flex:none}",
					".hc-fbtn[aria-pressed=\"true\"]{border-color:color-mix(in srgb,var(--lp-accent,#818cf8) 55%,transparent);color:var(--lp-accent,#818cf8);background:color-mix(in srgb,var(--lp-accent,#818cf8) 12%,transparent)}",
					".hc-fbtn:hover:not([aria-pressed=\"true\"]){background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.12))}",
					".hc-search{box-sizing:border-box;flex:1 1 160px;min-width:0;height:28px;font:inherit;font-size:12px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-list-rows{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));border-radius:10px;overflow:hidden;min-width:0}",
					".hc-prow{display:flex;flex-direction:column;gap:3px;padding:8px 10px;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.06));min-width:0}",
					".hc-prow+.hc-prow{border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22))}",
					".hc-prow-l1{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}",
					".hc-prow-l2{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap;min-width:0}",
					".hc-kind{flex:none;font-size:10.5px;line-height:17px;border-radius:5px;padding:0 6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));color:var(--dsw-alias-label-secondary,#9aa3b2)}",
					".hc-time{flex:none;margin-left:auto;font-size:11px;color:var(--dsw-alias-label-tertiary,#9aa3b2);font-variant-numeric:tabular-nums}",
					".hc-st[data-state=\"MUTED\"]{color:var(--dsw-alias-label-secondary,#9aa3b2);background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.16));border-color:var(--dsw-alias-border-l2,rgba(128,128,128,.22))}",
					".hc-prow .hc-miss{min-width:0;overflow-wrap:anywhere}",
					".hc-prow-note{margin-left:0;text-align:left;flex:1 1 100%;min-width:0;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}",
					".hc-list-state{font-size:12px;line-height:1.8;color:var(--dsw-alias-label-secondary,#9aa3b2);overflow-wrap:anywhere}",
					".hc-list-state b{color:var(--dsw-alias-label-primary,#eceff4);font-weight:600}",
					".hc-list-foot{font-size:10.5px;line-height:16px;color:var(--dsw-alias-label-tertiary,#9aa3b2);margin:0;overflow-wrap:anywhere}",
					"@media (max-width:480px){.hc-time{margin-left:0}.hc-list{padding:10px 11px}.hc-tools{gap:6px}}",
					// ---------- ★0.1.13 适配开关区（旧内核弹层修复 / 团队默认开启） ----------
					".hc-opts{display:flex;flex-direction:column;gap:9px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.05));min-width:0}",
					".hc-opt{display:flex;align-items:flex-start;gap:10px;min-width:0}",
					".hc-opt-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}",
					".hc-opt-t{font-size:12.5px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-opt-d{font-size:11px;line-height:1.65;color:var(--dsw-alias-label-tertiary,#9aa3b2)}",
					".hc-opt-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:10.5px;line-height:16px;color:var(--dsw-alias-label-tertiary,#9aa3b2)}",
					".hc-opt-reset{box-sizing:border-box;font:inherit;font-size:10.5px;height:18px;line-height:16px;padding:0 7px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));background:transparent;color:var(--dsw-alias-label-secondary,#9aa3b2);cursor:pointer;flex:none}",
					".hc-opt-reset:hover{background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.12))}",
					".hc-sw{box-sizing:border-box;flex:none;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3,rgba(128,128,128,.35));cursor:pointer;transition:background .15s;position:relative}",
					".hc-sw[aria-checked=\"true\"]{background:var(--dsw-alias-brand-primary,#4d6bfe)}",
					".hc-sw:disabled{opacity:.5;cursor:default}",
					".hc-sw i{display:block;width:16px;height:16px;border-radius:999px;background:#fff;transform:translate(0,0);transition:transform .15s}",
					".hc-sw[aria-checked=\"true\"] i{transform:translate(16px,0)}",
					// ---------- ★0.1.17 助手模式（B 线）：总开关 + 非官方插件逐项屏蔽 ----------
					".hc-as{--hc-as-accent:var(--lp-accent,#818cf8);display:flex;flex-direction:column;gap:10px;min-width:0}",
					".hc-as-master{display:flex;align-items:flex-start;gap:10px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));border-radius:10px;padding:11px 12px;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.05));min-width:0}",
					".hc-as-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}",
					".hc-as-t{font-size:13px;font-weight:600;line-height:19px;color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-as-d{font-size:11.5px;line-height:1.7;color:var(--dsw-alias-label-tertiary,#9aa3b2)}",
					".hc-as-state{font-size:11px;line-height:17px;color:var(--dsw-alias-label-secondary,#9aa3b2);font-variant-numeric:tabular-nums}",
					".hc-as-state[data-on=\"1\"]{color:color-mix(in srgb,var(--hc-as-accent) 72%,var(--dsw-alias-label-secondary,#9aa3b2))}",
					".hc-as-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));border-radius:10px;overflow:hidden;min-width:0}",
					".hc-as-row{display:flex;align-items:flex-start;gap:10px;padding:9px 11px;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.05));min-width:0}",
					".hc-as-row+.hc-as-row{border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22))}",
					".hc-as-rowmain{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}",
					".hc-as-rowline{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}",
					".hc-as-name{font-size:12.5px;font-weight:600;line-height:18px;overflow-wrap:anywhere}",
					".hc-as-ver{flex:none;font-size:10.5px;line-height:16px;color:var(--dsw-alias-label-tertiary,#9aa3b2);font-variant-numeric:tabular-nums}",
					".hc-as-badge{flex:none;font-size:10px;line-height:16px;border-radius:5px;padding:0 6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));color:var(--dsw-alias-label-secondary,#9aa3b2);background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.14))}",
					".hc-as-badge[data-kind=\"tools\"]{border-color:color-mix(in srgb,var(--hc-as-accent) 40%,transparent);color:var(--hc-as-accent);background:color-mix(in srgb,var(--hc-as-accent) 10%,transparent)}",
					".hc-as-badge[data-kind=\"on\"]{border-color:color-mix(in srgb,var(--hc-as-accent) 45%,transparent);color:var(--hc-as-accent);background:color-mix(in srgb,var(--hc-as-accent) 12%,transparent)}",
					".hc-as-badge[data-kind=\"warn\"]{border-color:color-mix(in srgb,#f59e0b 45%,transparent);color:#b45309;background:color-mix(in srgb,#f59e0b 10%,transparent)}",
					".hc-as-desc{font-size:11px;line-height:1.65;color:var(--dsw-alias-label-tertiary,#9aa3b2);overflow-wrap:anywhere}",
					".hc-as-tools{font-size:10.5px;line-height:1.6;color:var(--dsw-alias-label-tertiary,#9aa3b2);overflow-wrap:anywhere}",
					".hc-as-foot{font-size:10.5px;line-height:1.7;color:var(--dsw-alias-label-tertiary,#9aa3b2);margin:0;overflow-wrap:anywhere}",
					".hc-as-err{font-size:11.5px;line-height:1.7;color:#b45309;overflow-wrap:anywhere}",
					/* 开关：qc-sw 式；未勾选=中性轨道+灰色滑块，勾选=本插件强调色轨道+白色滑块+白色勾；浅色主题下强调色略压深保证对比 */
					".hc-asw{box-sizing:border-box;flex:none;position:relative;width:44px;height:24px;padding:0;border-radius:999px;cursor:pointer;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.35));background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.16));transition:background .15s,border-color .15s}",
					".hc-asw:before{content:\"\";position:absolute;left:10px;top:50%;width:9px;height:5px;border-left:2px solid transparent;border-bottom:2px solid transparent;transform:translateY(-65%) rotate(-45deg);transition:border-color .15s}",
					".hc-asw i{display:block;position:absolute;left:2px;top:2px;width:18px;height:18px;border-radius:999px;background:var(--dsw-alias-label-tertiary,#8b97a8);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
					".hc-asw[aria-checked=\"true\"]{background:var(--hc-as-accent);border-color:var(--hc-as-accent)}",
					".hc-asw[aria-checked=\"true\"]:before{border-left-color:#fff;border-bottom-color:#fff}",
					".hc-asw[aria-checked=\"true\"] i{left:22px;background:#fff}",
					".hc-asw:disabled{opacity:.45;cursor:default}",
					".hc-asw:focus-visible{outline:2px solid var(--hc-as-accent);outline-offset:2px}",
					"body[data-ds-dark-theme] .hc-asw:not([aria-checked=\"true\"]){background:rgba(255,255,255,.16)}",
					"body:not([data-ds-dark-theme]) .hc-asw[aria-checked=\"true\"]{background:color-mix(in srgb,var(--hc-as-accent) 80%,#000);border-color:color-mix(in srgb,var(--hc-as-accent) 80%,#000)}",
					"@media (max-width:480px){.hc-as-rowline{gap:5px}.hc-as-state{font-size:10.5px}}",
					".hc-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.22));margin:0 0 12px;min-width:0}",
					".hc-tab{box-sizing:border-box;font:inherit;font-size:12.5px;font-weight:600;line-height:18px;height:30px;padding:0 12px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,#9aa3b2);cursor:pointer;flex:none}",
					".hc-tab:hover{color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-tab[aria-selected=\"true\"]{color:var(--lp-accent,#818cf8);border-bottom-color:var(--lp-accent,#818cf8)}",
					".hc-alpha-range{width:124px;max-width:100%;margin:0;accent-color:var(--pp-accent,var(--dsw-alias-state-business-primary))}",
					".hc-alpha-val{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;min-width:34px;text-align:right}",
					// v11（密集元素展示规范）：已接入插件列表压成单行胶囊（备注/缺失能力进 title）
					".hc-list{background:transparent;border:0;border-radius:0;padding:0;margin:0 0 16px}",
					".hc-list-head{display:flex;align-items:center;gap:8px;margin:0 0 6px}",
					".hc-list-title{flex:none;font:650 12.5px/18px inherit}",
					".hc-sums{gap:4px;margin:0 0 6px}",
					".hc-tools{gap:6px;margin:0 0 6px}",
					".hc-list-rows{display:flex;flex-direction:column;gap:4px;border:0;border-radius:0;overflow:visible}",
					".hc-prow{display:block;padding:4px 12px;min-height:34px;border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,var(--pp-row-line));border-radius:12px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),color-mix(in srgb,var(--pp-glass-bg) 72%,transparent))}",
					".hc-prow+.hc-prow{border-top:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,var(--pp-row-line))}",
					".hc-prow-l1{display:flex;align-items:center;gap:7px;flex-wrap:nowrap;min-width:0;min-height:25px}",
					".hc-prow-l2{display:none}",
					".hc-id{flex:none;font-weight:600;font-size:12px}",
					".hc-ver,.hc-kind,.hc-time{flex:none;font-size:10.5px;color:var(--pp-text-tertiary)}",
					".hc-miss{display:none}",
					".hc-list-state,.hc-list-foot{font-size:11px;color:var(--pp-text-tertiary)}",
					// v11：Tab 栏/行高对齐内核胶囊
					".hc-tabs{display:flex;gap:2px;padding:3px;margin:0 0 12px;border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,var(--pp-row-line));border-radius:14px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),color-mix(in srgb,var(--pp-glass-bg) 72%,transparent))}",
					".hc-tab{font:600 12.5px/18px inherit;height:28px;padding:0 12px;border:0;border-radius:9px;background:transparent;color:var(--pp-text-secondary);cursor:pointer}",
					".hc-tab[aria-selected=\"true\"]{background:var(--pp-glass-bg);color:var(--dsw-alias-label-primary);border-bottom-color:transparent}",
					".hc-prow{padding:3px 12px;min-height:32px}",
					".hc-prow-l1{min-height:24px}",
					// 0.1.55（0.4 原生槽）：详情徽标、详情设置段入口开关与清单行“详情”深链
					".hc-dbadge{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border-radius:999px;font-size:10.5px;font-weight:650;line-height:18px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.12));color:var(--dsw-alias-label-secondary,#9aa3b2);white-space:nowrap}",
					".hc-dbadge-dot{width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-label-tertiary,#8b97a8);flex:none}",
					".hc-dbadge[data-tone=\"ok\"]{color:#15803d;border-color:rgba(34,197,94,.45);background:rgba(34,197,94,.10)}",
					".hc-dbadge[data-tone=\"ok\"] .hc-dbadge-dot{background:#22c55e}",
					".hc-dbadge[data-tone=\"warn\"]{color:#b45309;border-color:rgba(245,158,11,.5);background:rgba(245,158,11,.12)}",
					".hc-dbadge[data-tone=\"warn\"] .hc-dbadge-dot{background:#f59e0b}",
					".hc-dbadge[data-tone=\"error\"]{color:#b91c1c;border-color:rgba(239,68,68,.5);background:rgba(239,68,68,.12)}",
					".hc-dbadge[data-tone=\"error\"] .hc-dbadge-dot{background:#ef4444}",
					"body[data-ds-dark-theme] .hc-dbadge[data-tone=\"ok\"]{color:#86efac}",
					"body[data-ds-dark-theme] .hc-dbadge[data-tone=\"warn\"]{color:#fcd34d}",
					"body[data-ds-dark-theme] .hc-dbadge[data-tone=\"error\"]{color:#fca5a5}",
					".hc-bs{padding:12px 14px;border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 26%,var(--dsw-alias-border-l2,rgba(128,128,128,.22)));border-radius:12px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 4%,transparent);margin:0 0 12px}",
					".hc-bs-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:28px}",
					".hc-bs-k{flex:none;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,#eceff4)}",
					".hc-bs-v{font-size:11.5px;color:var(--dsw-alias-label-secondary,#9aa3b2);overflow-wrap:anywhere}",
					".hc-bs-link{flex:none;margin-left:auto}",
					".hc-prow-open{flex:none;height:22px;padding:0 8px;font-size:10.5px;line-height:20px;margin-left:auto}",
				].join("");
				(document.head || document.documentElement).appendChild(st);
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		// ---------- 共享态（summary 槽与 body 槽是两个组件, 需要同一份数据; 模块级最小 store） ----------

		/** 唯一状态: phase = idle(未拉) | loading | ready | empty | error */
		var store = {
			phase: "idle",
			status: null,
			error: null,
			dismiss: "idle", // idle | busy | done | error（dismiss 动作态, 与数据态分离）
			dismissErr: null,
			started: false, // §7「打开卡片时拉一次」= 进程内只发一次（重试按钮显式 force）
			/* ★0.1.12：手动刷新态与数据态分离（旧数据在刷新期间保持可见；失败也不清空已读数据） */
			refreshing: false,
			refreshError: null,
			listeners: []
		};

		function emit() {
			var list = store.listeners.slice();
			for (var i = 0; i < list.length; i++) {
				try { list[i](); } catch (e) { /* 单个订阅者异常不影响其它 */ }
			}
		}
		function patch(next) {
			for (var k in next) if (Object.prototype.hasOwnProperty.call(next, k)) store[k] = next[k];
			emit();
		}
		function subscribe(fn) {
			store.listeners.push(fn);
			return function () {
				var i = store.listeners.indexOf(fn);
				if (i >= 0) store.listeners.splice(i, 1);
			};
		}

		/** React 侧订阅: 任一字段变化触发重渲染（无轮询/无定时器） */
		function useStore() {
			var s = React.useState(0);
			var bump = s[1];
			React.useEffect(function () {
				return subscribe(function () { bump(function (v) { return v + 1; }); });
			}, []);
			return store;
		}

		// ---------- RPC（浏览器端通用已认证通道; 失败一律归一为 { ok:false, error } —— 永不 throw） ----------

		/**
		 * 插件 ctx —— **真机唯一入口 = `apply(ctx)` 里的 `pluginCtx = ctx;`**（见文件末 apply()）。
		 * 组件内惰性取 `connection` 服务（与 notice-banner / cost-guard / taskqueue 同款写法）。
		 * ⚠️ 回归点（2026-09-13 E 线真浏览器真点击抓到）：曾漏掉 apply() 里的这行赋值 ⇒
		 * `hostCompatRpc()` 恒拿不到 connection ⇒ 卡片永远停在「读取失败 / connection 服务不可用」、
		 * dismiss 链路零请求（离线自测因走 `__test.setCtx` 旁路而全绿 ⇒ **旁路掩盖真入口**）。
		 * 处置：① apply() 首行补赋值；② **彻底删除 `__test.setCtx` 旁路** ⇒ 离线自测只能走 apply()，
		 * 结构上不可能再"只经旁路可达"。**新增状态一律不得绕过 apply()。**
		 */
		var pluginCtx = null;

		/* ★`#A55` 步2：0.2.2 起旧通道 `POST /host-compat/<ep>` 不再有路由（`connection.rpc.handle` 必失败），
		 * 官方面 = `/api/host-compat/<ep>`（宿主 `connection.fetch.register` 的精确 Fetch 路由，复用 /api cookie 门禁）。
		 * 策略：**先试新面、失败回落旧面**，结果缓存；诊断锚（只读、零副作用）：
		 *   `window.__DSH_HOSTCOMPAT_RPC_MODE__` = null|"api"|"legacy"；
		 *   `window.__DSH_HOSTCOMPAT_RPC_FAILS__` = 累计传输失败数；`__DSH_HOSTCOMPAT_RPC_LAST__` = 最近一次失败原因（禁静默）。 */
		var RPC_MODE = null;
		function setRpcMode(mode, note) {
			RPC_MODE = mode;
			try {
				window.__DSH_HOSTCOMPAT_RPC_MODE__ = mode;
				if (note) window.__DSH_HOSTCOMPAT_RPC_LAST__ = String(note);
			} catch (e) { /* 非浏览器环境：忽略 */ }
		}
		function noteRpcFailure(err) {
			try {
				window.__DSH_HOSTCOMPAT_RPC_FAILS__ = (window.__DSH_HOSTCOMPAT_RPC_FAILS__ || 0) + 1;
				window.__DSH_HOSTCOMPAT_RPC_LAST__ = String((err && err.message) || err);
			} catch (e) { /* 忽略 */ }
		}

		function hostCompatRpc(endpoint, payload) {
			var conn = pluginCtx && pluginCtx.get ? pluginCtx.get("connection") : null;
			var rpc = conn && conn.rpc;
			if (!rpc || typeof rpc.call !== "function") {
				noteRpcFailure(new Error("connection 服务不可用"));
				return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
			}
			/* ★`#A56`：宿主 `CHANNEL_PATTERN = /^\/[A-Za-z0-9._~-]+$/`（单段）⇒ `/api/host-compat` 不是合法 channel，
			 * `assertTarget` 会在**发请求前**抛 ⇒ 必须先 `rpc.call("/api", "host-compat/<endpoint>")`（endpoint 可多段）。 */
			var callApi = function () { return rpc.call("/api", CHANNEL.replace(/^\//, "") + "/" + endpoint, payload || {}); };
			var callLegacy = function () { return rpc.call(CHANNEL, endpoint, payload || {}); };
			var chosen;
			try {
				if (RPC_MODE === "api") chosen = callApi();
				else if (RPC_MODE === "legacy") chosen = callLegacy();
				else chosen = callApi().then(function (r) { setRpcMode("api", ""); return r; }, function (err) {
					setRpcMode("legacy", "api 面失败→回落旧通道: " + String((err && err.message) || err));
					return callLegacy();
				});
			} catch (err) {
				noteRpcFailure(err);
				return Promise.resolve({ ok: false, error: { code: "transport", message: String((err && err.message) || err) } });
			}
			return Promise.resolve(chosen).then(function (result) {
				return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
			}).catch(function (err) {
				noteRpcFailure(err);
				return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
			});
		}

		/** 归一 status 响应（成功/失败两态；成功再分 ready/empty，全部不 throw） */
		function interpretStatus(res) {
			if (res && res.ok === true && res.value && typeof res.value === "object") {
				var v = res.value;
				var plugins = Array.isArray(v.plugins) ? v.plugins : [];
				// §7 空态: 无状态文件（无任何分片 ⇒ plugins 空且无 probedAt）
				var empty = plugins.length === 0 && !v.probedAt;
				return { ok: true, status: v, phase: empty ? "empty" : "ready" };
			}
			var err = (res && res.error) || {};
			return { ok: false, error: { code: err.code || "unknown", message: err.message || "未知错误" } };
		}

		/** 拉一次状态（force=true 仅由「重试」触发; 普通路径受 store.started 幂等保护） */
		function loadStatus(force) {
			if (store.started && !force) return Promise.resolve(store);
			store.started = true;
			if (force) setRpcMode(null, "手动重试：重新尝试 /api 面"); // 重试同样先试新面、失败回落旧面
			patch({ phase: "loading", error: null, refreshError: null });
			return hostCompatRpc("status", {}).then(function (res) {
				var r = interpretStatus(res);
				if (r.ok) patch({ status: r.status, error: null, phase: r.phase, refreshError: null });
				else patch({ status: null, phase: "error", error: r.error });
				return store;
			});
		}

		/** ★0.1.12 手动刷新（清单区「刷新」）：保留旧数据不闪空；失败只置 refreshError，不清已读行 */
		function refreshStatus() {
			if (store.refreshing || (store.phase === "loading" && !store.status)) return Promise.resolve(store);
			setRpcMode(null, "手动刷新：重新尝试 /api 面"); // 每次刷新都先走 /api；失败由 hostCompatRpc 回落旧通道
			patch({ refreshing: true, refreshError: null });
			return hostCompatRpc("status", {}).then(function (res) {
				var r = interpretStatus(res);
				if (r.ok) {
					patch({ status: r.status, error: null, phase: r.phase, refreshing: false, refreshError: null, started: true });
				} else {
					patch({ refreshing: false, refreshError: r.error });
				}
				return store;
			});
		}

		/** §8 dismiss: payload { hostVersion, capabilitySignature }（签名缺失 ⇒ 空串, 不抛） */
		function dismissCurrent(status) {
			var st = status || {};
			var hostVersion = st.host && st.host.version ? String(st.host.version) : "";
			var sig = typeof st.capabilitySignature === "string" ? st.capabilitySignature : ""; // RD-14 追加字段
			return hostCompatRpc("dismiss", { hostVersion: hostVersion, capabilitySignature: sig }).then(function (res) {
				if (res && res.ok === true) {
					patch({ dismiss: "done", dismissErr: null });
				} else {
					var err = (res && res.error) || {};
					patch({ dismiss: "error", dismissErr: { code: err.code || "unknown", message: err.message || "取消失败" } });
				}
				return res;
			});
		}

		// ---------- 展示工具 ----------

		function p2(n) { return (n < 10 ? "0" : "") + n; }

		/**
		 * probedAt 展示（RD-13）: 状态文件存 ISO UTC（§5）, 客户端**按浏览器本地时区**格式化，
		 * 否则用户看到的「探测于」会差时区小时数。解析失败 ⇒ 原样返回（不崩）。
		 */
		function fmtProbedAt(iso) {
			if (!iso) return "—";
			var d = new Date(String(iso));
			if (isNaN(d.getTime())) return String(iso);
			return p2(d.getHours()) + ":" + p2(d.getMinutes());
		}

		/** §5 全域汇总 = 最坏者（客户端只做展示汇总; 服务端 status.state 仍以服务端值为准） */
		function worstState(plugins) {
			var worst = "OK";
			for (var i = 0; i < (plugins || []).length; i++) {
				var s = plugins[i] && plugins[i].state;
				if ((STATE_RANK[s] || 0) > (STATE_RANK[worst] || 0)) worst = s;
			}
			return worst;
		}

		function notOkCount(plugins) {
			var n = 0;
			for (var i = 0; i < (plugins || []).length; i++) if (plugins[i] && plugins[i].state !== "OK") n++;
			return n;
		}

		// ---------- ★0.1.12「已接入插件」清单：纯归一 / 筛选 / 搜索（只做展示层，不改载荷） ----------
		var KIND_LABEL = { plugin: "插件", lib: "库", "not-loaded": "未加载" };
		var LIST_FILTERS = [
			{ id: "all", label: "全部" },
			{ id: "nonok", label: "只看非 OK" },
			{ id: "plugin", label: "只看插件" },
			{ id: "lib", label: "只看库与未加载" }
		];
		/** 类型归一：旧数据缺 kind 按 plugin；未知值也按 plugin（不臆造新类型） */
		function kindOf(p) {
			var k = p && p.kind;
			return k === "lib" || k === "not-loaded" ? k : "plugin";
		}
		/* ★0.1.28 分类口径（用户 2026-12-08 裁定）：三态(OK/DEGRADED/BLOCKED)之外，
		 * 按 kind 拆三分类并各自配色 —— 无需适配(NA/纯共享库)=蓝、未适配(UNFIT 真实插件未参与探测)=灰青、未加载(not-loaded/被版本门停用)=灰。 */
		var CATEGORY_LABEL = { OK: "OK", DEGRADED: "DEGRADED", BLOCKED: "BLOCKED", NA: "无需适配", UNFIT: "未适配", "not-loaded": "未加载" };
		/** 派生每行分类：三态优先；其后 kind=lib→无需适配(NA)；kind=not-loaded 或 DISABLED-BY-PREFLIGHT→未加载；plugin→未适配(UNFIT) */
		function categoryOf(p) {
			if (!p) return "UNFIT";
			var st = String(p.state || "");
			if (st === "OK" || st === "DEGRADED" || st === "BLOCKED") return st;
			if (kindOf(p) === "lib") return "NA";
			if (st === "DISABLED-BY-PREFLIGHT" || kindOf(p) === "not-loaded") return "not-loaded";
			return "UNFIT";
		}
		/** 库与未加载（旧口径，筛选用）：kind=lib/not-loaded，或被版本门停用 */
		function isLibOrUnloaded(p) {
			if (!p) return false;
			if (kindOf(p) !== "plugin") return true;
			return p.state === "DISABLED-BY-PREFLIGHT";
		}
		/** 摘要计数：总数 / OK / DEGRADED / BLOCKED / 未适配 / 无需适配 / 未加载（与 hintText 同口径） */
		function listSummary(plugins) {
			var out = { total: 0, OK: 0, DEGRADED: 0, BLOCKED: 0, notAdapted: 0, NA: 0, notLoaded: 0, libUnloaded: 0 };
			for (var i = 0; i < (plugins || []).length; i++) {
				var p = plugins[i];
				if (!p) continue;
				out.total += 1;
				var c = categoryOf(p);
				if (c === "OK") out.OK += 1;
				else if (c === "DEGRADED") out.DEGRADED += 1;
				else if (c === "BLOCKED") out.BLOCKED += 1;
				else if (c === "NA") out.NA += 1;
				else if (c === "not-loaded") out.notLoaded += 1;
				else out.notAdapted += 1;
				if (isLibOrUnloaded(p)) out.libUnloaded += 1;
			}
			return out;
		}
		/** 关键词：匹配 id / version / note / missing（大小写不敏感；空串恒真） */
		function listMatches(p, query) {
			var q = String(query == null ? "" : query).trim().toLowerCase();
			if (!q) return true;
			if (!p) return false;
			var miss = Array.isArray(p.missing) ? p.missing.join(" ") : "";
			var hay = [p.id, p.version, p.note, miss].map(function (x) { return String(x == null ? "" : x); }).join("\n").toLowerCase();
			return hay.indexOf(q) >= 0;
		}
		/** 筛选 + 搜索后按 id 排序的新数组（不改原载荷） */
		function listFilter(plugins, filterId, query) {
			var arr = (plugins || []).filter(function (p) {
				if (!p) return false;
				if (filterId === "nonok") return p.state !== "OK";
				if (filterId === "plugin") return !isLibOrUnloaded(p);
				if (filterId === "lib") return isLibOrUnloaded(p);
				return true;
			}).filter(function (p) { return listMatches(p, query); });
			return arr.slice().sort(function (a, b) { return String(a && a.id).localeCompare(String(b && b.id)); });
		}

		/** 摘要槽文案（用户 D3 裁定；契约 r8：降级只算 DEGRADED/BLOCKED；0.1.28 未适配/无需适配/未加载三分列） */
		function hintText() {
			if (store.phase === "idle" || store.phase === "loading") return "读取中…";
			if (store.phase === "empty") return "尚未探测";
			if (store.phase === "error") return "读取失败";
			var v = store.status || {};
			var plugins = v.plugins || [];
			var real = plugins.filter(function (p) { return p && (p.state === "DEGRADED" || p.state === "BLOCKED"); }).length;
			var unknown = plugins.filter(function (p) { return categoryOf(p) === "UNFIT"; }).length;
			var na = plugins.filter(function (p) { return categoryOf(p) === "NA"; }).length;
			var notLoaded = plugins.filter(function (p) { return categoryOf(p) === "not-loaded"; }).length;
			return worstState(plugins) + " · 降级 " + real + " · 未适配 " + unknown + " · 无需适配 " + na + " · 未加载 " + notLoaded + " · 探测于 " + fmtProbedAt(v.probedAt);
		}

		function h() { return React.createElement.apply(React, arguments); }

		function stateBadge(state, cls) {
			var s = STATE_COLOR[state] ? state : "DEGRADED"; // 非法值 ⇒ 按降级展示（fail-safe, 与服务端 normalizeState 同向）
			return h("span", { className: cls, "data-state": s, key: "st" }, s);
		}

		function missingText(missing) {
			var arr = Array.isArray(missing) ? missing : [];
			if (arr.length === 0) return [h("span", { key: "m" }, "missing: —")];
			return [h("span", { key: "m" }, "缺 ")].concat(arr.map(function (k, i) {
				return h("code", { key: "c" + i }, String(k));
			}));
		}

		/** 每插件一行（§7 渲染字段: id / version / 状态徽标 / missing 摘要 / note；blocked[] 不渲染, D8）；P1b 改 cfg-* 基元，data-hc-* 锚点保留；0.1.28 徽标按 categoryOf 显示中文分类标签 */
		function pluginRow(p, i) {
			var st = String((p && p.state) || "");
			var cat = categoryOf(p);
			var tone = cat === "OK" ? "ok" : (cat === "DEGRADED" ? "warn" : (cat === "BLOCKED" ? "error" : "neutral"));
			return h("div", { className: "cfg-row", key: "r" + i, "data-hc-row": "1", "data-hc-id": String((p && p.id) || ""), "data-hc-state": st, "data-hc-kind": kindOf(p), "data-state": st }, [
				h("span", { className: "cfg-badge", "data-tone": tone, "data-state": cat, key: "st" }, CATEGORY_LABEL[cat] || cat),
				h("span", { className: "cfg-row-main", key: "m" }, [
					h("span", { className: "cfg-row-t", key: "t" }, String((p && p.id) || "(未命名)") + " · v" + String((p && p.version) || "—") + " · " + KIND_LABEL[kindOf(p)]),
					h("span", { className: "cfg-row-d", key: "d" }, [missingText(p && p.missing), h("span", { key: "n" }, " · " + (p && p.note ? String(p.note) : "—"))])
				]),
				h("span", { className: "cfg-hint", key: "probe", "data-hc-probed": "agg" }, "探测 " + fmtProbedAt((p && p.probedAt) || "") + "†")
			]);
		}
		/** ④ 版本对撞 ＋ 能力探测（**面板可见**）：宿主版本号 ＋ `data-conversation-scroll` 是否存在，**一起显示** */
		function hostScrollLine(v) {
			var pr = null;
			try { pr = hsProbe(); } catch (e) { pr = null; }
			if (!pr) return null;
			var hv = String((v && v.host && v.host.version) || pr.hostVersion || "—");
			return h("div", { className: "hc-meta", key: "hs", "data-hc-hostscroll": pr.ok ? "ok" : "missing" },
				h("span", { className: "hc-k" }, "滚动面 hostScroll"),
				h("span", { className: "hc-v" }, pr.ok ? "在位" : (pr.errors > 0 || pr.attachError ? "缺失（挂载异常）" : "待会话页挂载")),
				h("span", { className: "hc-k" }, "· 宿主"),
				h("span", { className: "hc-v" }, hv),
				h("span", { className: "hc-k" }, "·"),
				h("code", null, HOST_SCROLL_SEL),
				h("span", { className: "hc-k" }, "命中 " + (pr.ok ? "1" : "0")),
				h("span", { className: "hc-k" }, pr.ok ? "· 补滚可用" : (pr.errors > 0 || pr.attachError ? "· **补滚已停用**（挂载异常）" : "· 补滚待会话页（无卡可滚时不计降级）"))
				,
				h("span", { className: "hc-k", "data-hc-hs-errors": String(pr.errors || 0) }, (pr.errors || 0) > 0 ? ("· **挂载错误 " + pr.errors + "**" + (pr.attachError ? ("（" + String(pr.attachError).slice(0, 40) + "）") : "")) : "")
			);
		}
		/** `ENV §一.7④`"端点注册表可见可查" ⇒ 面板列出；服务端未回 ⇒ 如实"未提供" */
		function endpointsLine(v) {
			var eps = (v && Array.isArray(v.endpoints)) ? v.endpoints : null;
			return h("div", { className: "hc-meta", key: "eps", "data-hc-endpoints": eps ? String(eps.length) : "none" },
				h("span", { className: "hc-k" }, "已注册端点"),
				h("span", { className: "hc-v" }, eps && eps.length ? eps.join(", ") : (eps ? "（无）" : "未提供（旧版服务端）"))
			);
		}
		/** 自检异常如实点名（`ENV §一.6②` 禁"报 OK 而功能坏"）：如事件类型注册失败 ⇒ 横幅不注入 */
		function issuesLine(v) {
			var iss = (v && Array.isArray(v.issues)) ? v.issues : [];
			if (!iss.length) return null;
			return h("div", { className: "hc-err", key: "selfissues", "data-hc-issues": String(iss.length) },
				h("div", { className: "hc-err-t" }, "⚠ 本插件自检异常 " + iss.length + " 项（功能已降级，非静默）"),
				h("div", null, iss.map(function (x, i) { return h("code", { key: "i" + i }, String(x && x.code) + (x && x.reason ? ":" + String(x.reason) : "")); }))
			);
		}

		function bodyContent() {
			// ① 错误态（§7 空/异常行）: 含错误码 +「重试」; 不崩、不空白
			if (store.phase === "error") {
				var e = store.error || {};
				return [
					h("div", { className: "hc-err", key: "err" },
						h("div", { className: "hc-err-t" }, "⚠ 读取失败"),
						h("div", null,
							"RPC ", h("code", null, CHANNEL + "/status"), " 返回 ",
							h("code", null, "{ ok:false, error:{ code:\"" + String(e.code) + "\", message:\"" + String(e.message) + "\" } }")
						),
						h("div", { className: "hc-err-a" },
							h("button", {
								className: "hc-btn", type: "button", key: "retry",
								onClick: function () { loadStatus(true); }
							}, "重试")
						)
					)
				];
			}
			// ② 空态（§7）: 无状态文件 ⇒「尚未探测」（轻量, 右下角一行）
			if (store.phase === "empty") {
				return [
					h("div", { className: "hc-empty", key: "empty" },
						h("b", null, "尚未探测"),
						h("div", null, "无 ", h("code", null, "compat-status.json"), "（各插件尚未上报）；打开本卡时已向 ", h("code", null, CHANNEL + "/status"), " 拉取一次")
					)
				];
			}
			// ③ 读取中（不空白: 给一行状态）
			if (store.phase === "idle" || store.phase === "loading" || !store.status) {
				return [h("div", { className: "hc-empty", key: "loading" }, "读取中…")];
			}
			// ④ 正常态: 顶部元信息 + 逐插件行
			var v = store.status;
			var plugins = Array.isArray(v.plugins) ? v.plugins : [];
			var agg = worstState(plugins);
			var rows = plugins.slice().sort(function (a, b) {
				return String(a && a.id).localeCompare(String(b && b.id));
			});
			return [
				h("div", { className: "hc-meta", key: "meta" },
					h("span", { className: "hc-k" }, "探测于"),
					h("span", { className: "hc-v" }, fmtProbedAt(v.probedAt)),
					h("span", { className: "hc-k" }, "·"),
					h("span", { className: "hc-k" }, "宿主"),
					h("span", { className: "hc-v" }, String((v.host && v.host.version) || "—")),
					h("span", { className: "hc-k" }, "·"),
					stateBadge(agg, "hc-agg"),
					h("span", { className: "hc-k" }, notOkCount(plugins) + " 项非 OK")
				),
				// ★notice-scroll（硬约束 ②④）＋ `ENV §一.7④`：面板可见的**自检面**
				hostScrollLine(v),
				endpointsLine(v),
				issuesLine(v),
				h("div", { className: "hc-rows", key: "rows" }, rows.map(pluginRow))
			];
		}

		/** dismiss 行（§8 语义）: 记录 hostVersion + capabilitySignature ⇒ 此后不再注入 */
		function dismissRow() {
			if (store.phase !== "ready") return null;
			var v = store.status || {};
			var sig = typeof v.capabilitySignature === "string" ? v.capabilitySignature : "";
			if (store.dismiss === "done") {
				return h("div", { className: "hc-act", key: "act" },
					h("span", { className: "hc-ok" }, "✓ 已记录 · 本版本不再提示"),
					h("span", { className: "hc-hint" },
						"hostVersion ", String((v.host && v.host.version) || "—"), " + capabilitySignature ",
						h("code", null, sig || "(空)")
					)
				);
			}
			return h("div", { className: "hc-act", key: "act" },
				h("button", {
					className: "hc-btn", type: "button", key: "btn",
					disabled: store.dismiss === "busy",
					onClick: function () {
						if (store.dismiss === "busy") return;
						patch({ dismiss: "busy", dismissErr: null });
						dismissCurrent(v);
					}
				}, store.dismiss === "busy" ? "记录中…" : "本版本不再提示"),
				store.dismiss === "error" && store.dismissErr
					? h("span", { className: "hc-bad", key: "de" },
						"✗ 记录失败（", String(store.dismissErr.code), "：", String(store.dismissErr.message), "）")
					: h("span", { className: "hc-hint", key: "h" },
						"记录 hostVersion + capabilitySignature ⇒ 本版本不再注入；两者任一变化会重新提示"
					)
			);
		}

		/** ★0.1.13 适配开关区：两个开关，默认值按宿主版本（0.2.2-rc.5 / 0.3.0-rc.1 / 0.3.0-rc.2 / 0.4.0-rc.1）；P1b 起改用 cfg-* 基元（38x21 role=switch） */
		function FeaturesSection(props) {
			var runtime = props && props.runtime;
			if (!runtime) return null;
			var stS = React.useState(runtime.get());
			var st = stS[0], setSt = stS[1];
			var busyS = React.useState("");
			var busy = busyS[0], setBusy = busyS[1];
			React.useEffect(function () { return runtime.subscribe(function (next) { setSt(next); }); }, []);
			React.useEffect(function () { try { runtime.refresh(); } catch (e) {} }, []);
			var meta = st.meta || {};
			var ui = st.ui || {};
			var defaults = meta.defaults || {};
			var stored = meta.stored || {};
			function save(patch) {
				if (busy) return;
				setBusy("1");
				Promise.resolve(runtime.save(patch)).then(function () { setBusy(""); }, function () { setBusy(""); });
			}
			function toggle(key) { var p = {}; p[key] = !(ui[key] === true); save(p); }
			function reset(key) { var p = {}; p[key] = null; save(p); }
			function switchNode(key, on, label) {
				return pph("button", {
					key: "sw-" + key, type: "button", role: "switch", className: "cfg-switch",
					"aria-checked": on ? "true" : "false", "aria-label": label, "data-hc-switch": key,
					disabled: !!busy, onClick: function () { toggle(key); }
				});
			}
			function metaLine(key, defOn) {
				var kids = [pph("span", { key: "v" }, (meta.hostVersion ? "宿主 " + String(meta.hostVersion) : "宿主版本未知") + (meta.versionMatched ? "（已适配）" : "（未适配）") + " · 默认：" + (defOn ? "开" : "关"))];
				if (stored[key] !== null && stored[key] !== undefined) {
					kids.push(pph("button", { key: "r", type: "button", className: "cfg-btn cfg-btn-sm cfg-btn-ghost", "data-hc-reset": key, disabled: !!busy, onClick: function () { reset(key); } }, "恢复默认"));
				}
				return pph("p", { className: "cfg-hint", key: "m" + key }, kids);
			}
			function field(key, title, desc, label, defOn) {
				return pph("div", { className: "cfg-field", "data-hc-opt": key, key: key }, [
					pph("div", { className: "cfg-head", key: "h" }, [
						pph("span", { className: "cfg-label", key: "l" }, title),
						pph("span", { className: "cfg-switch-line", key: "sw" }, [switchNode(key, ui[key] === true, label), pph("span", { key: "tx" }, ui[key] === true ? "开" : "关")])
					]),
					pph("p", { className: "cfg-hint", key: "d" }, desc),
					metaLine(key, defOn)
				]);
			}
			return pph("section", { className: "cfg-section", "data-hc-opts": "1", key: "hc-opts" }, [
				pph("div", { className: "cfg-section-head", key: "sh" }, [
					pph("span", { className: "cfg-section-t", key: "t" }, "适配开关"),
					pph("span", { className: "cfg-section-meta", key: "m" }, "宿主 0.2.2-rc.5 / 0.3.0-rc.1 / 0.3.0-rc.2 / 0.4.0-rc.1 默认开启")
				]),
				pph("div", { className: "cfg-fields", key: "fs" }, [
					field("anchorFix", "旧内核弹层修复", "浏览器不支持 CSS 锚点定位时（如 macOS 15 / iOS 18 的 Safari），把菜单摆回触发元素旁。0.2.2-rc.5、0.3.0-rc.1、0.3.0-rc.2 与 0.4.0-rc.1 默认开启；其他版本默认关闭，需要可手动开。", "旧内核弹层修复", defaults.anchorFix === true),
					field("teamDefault", "新会话默认开启团队协作", "新建会话默认开启 Agent Teams；恢复旧会话、已有保存选择的会话不受影响。同样对 0.2.2-rc.5、0.3.0-rc.1、0.3.0-rc.2 与 0.4.0-rc.1 默认开启。", "新会话默认开启团队协作", defaults.teamDefault === true)
				])
			]);
		}
		/**
		 * 详情段 subject 判定（0.1.50 隔离）：只有本包自己的 bundle 详情页才渲染
		 * 「适配开关 / 适配状态」；官方插件、其它自研插件、row/item 详情与无 subject 一律不渲染。
		 */
		function isHostCompatSubject(subject) {
			return !!(subject && subject.kind === "bundle" && subject.pkg && subject.pkg.name === PKG);
		}
		/**
		 * 插件详情页的适配状态段（0.1.50 起仅本包详情页渲染）：
		 *   外层只做 subject 判定（零 hook）——非本包直接 return null，不挂载内层、不拉状态；
		 *   钩子与状态拉取全部下沉到 HostCompatDetailSectionInner，避免跨页请求与 hook 顺序问题。
		 *   本包详情页保留「适配开关 / 适配状态」两 tab（段自绘 chrome，data-hc-* 锚点不变）。
		 */
		function HostCompatDetailSection(props) {
			if (!isHostCompatSubject(props && props.subject)) return null;
			return h(HostCompatDetailSectionInner, props);
		}
		function HostCompatDetailSectionInner(props) {
			useStore();
			var subject = props && props.subject;
			React.useEffect(function () { loadStatus(false); }, []);
			var name = String((subject.pkg && subject.pkg.name) || "");
			var shortName = name.split("/").pop() || "";
			var row = (subject.pkg && subject.pkg.rows && subject.pkg.rows[0]) || null;
			var rowId = String((row && row.rowId) || shortName);
			var rt = props && props.runtime ? props.runtime : null;
			var tabS = React.useState("config");
			var tab = tabS[0], setTab = tabS[1];
			var tabBtn = function (key, label) {
				return h("button", {
					type: "button", role: "tab", key: "tab-" + key,
					className: "cfg-tab", "data-hc-tab": key,
					"aria-selected": tab === key ? "true" : "false",
					onClick: function () { setTab(key); }
				}, label);
			};
			var tabbar = h("div", { className: "cfg-tabs", role: "tablist", "data-hc-tabs": "1", key: "tabs" },
				[tabBtn("config", "适配开关"), tabBtn("status", "适配状态")]);
			if (tab === "config") {
				var cfg = rt ? [pph(FeaturesSection, { runtime: rt, key: "features" })] : [h("div", { className: "cfg-empty", key: "no-rt" }, "运行时不可用，无法读取适配开关（刷新页面重试）")];
				return h("section", { className: "cfg-card", "data-hc-detail": "1", "data-hc-pane": "config", key: "hc-detail" }, [tabbar].concat(cfg));
			}
			var plugins = (store.status && Array.isArray(store.status.plugins)) ? store.status.plugins : [];
			var mine = plugins.filter(function (p) {
				if (!p) return false;
				var id = String(p.id || "");
				return id === rowId || id === shortName || id === name || id.endsWith("-" + rowId);
			});
			var children = [tabbar];
			if (!mine.length) {
				children.push(h("div", { className: "cfg-empty", key: "empty" }, "尚未探测到本插件状态（打开本页时已拉取一次）"));
			} else {
				children.push(h("div", { className: "cfg-section-head", key: "t" }, [h("span", { className: "cfg-section-t", key: "st" }, "适配状态"), h("span", { className: "cfg-section-meta", key: "m" }, "共 " + mine.length + " 条")]));
				children.push(h("div", { className: "cfg-list", key: "list" }, mine.map(function (p, i) { return pluginRow(p, i); })));
			}
			var iss = issuesLine(store.status);
			if (iss) children.push(iss);
			return h("section", { className: "cfg-card", "data-hc-detail": "1", "data-hc-pane": "status", key: "hc-detail" }, children);
		}
		/* ═══════════════════════════════════════════════════════════════════════════
		   ★0.1.12 页内「已接入插件」清单区（批三；展示层）
		   —— 入口与页壳不变（左栏入口仍默认隐藏、「更多」菜单兜底不变）；
		      详情页适配状态段（HostCompatDetailSection）**一字不动**，本区只挂在 main 面板页。
		   数据源 = 现有 store.status.plugins（id/version/kind/state/missing/blocked/note），
		      **不新增字段、不改 RPC 载荷、不改状态文件结构**；逐行探测时间取聚合 probedAt
		      （载荷没有逐行值，用 † 标注，绝不伪造独立探测时间）。
		   三态：读取中 / 尚未探测（含筛选无匹配）/ 读取失败（含错误码与重试）；
		      刷新失败保留旧数据，只加一条可重试的错误条（不清已读行）。
		   ═══════════════════════════════════════════════════════════════════════════ */
		function listCountChip(key, label, n) {
			return h("span", { className: "hc-sum", "data-hc-count": key, key: "sum-" + key },
				h("span", { className: "hc-sum-k", key: "k" }, label),
				h("span", { className: "hc-sum-v", key: "v", "data-hc-count-value": String(n) }, String(n)));
		}
		/** 状态徽标（0.1.28 三态外按 categoryOf 配色并显示中文分类标签；不复用 raw state 串） */
		function listStateBadge(p) {
			var cat = categoryOf(p);
			return h("span", { className: "hc-st", "data-state": cat, key: "st" }, CATEGORY_LABEL[cat] || cat);
		}
		/** 一行：状态徽标 / 插件名 / 版本 / 类型 / 缺失能力 / 备注 / 探测时间 */
		function listRow(p, i, aggProbedAt) {
			var own = typeof (p && p.probedAt) === "string" && p.probedAt ? p.probedAt : null;
			var iso = own || aggProbedAt || "";
			var note = p && p.note ? String(p.note) : "—";
			return h("div", {
				className: "hc-prow", key: "r" + i, "data-hc-row": "1",
				"data-hc-id": String((p && p.id) || ""),
				"data-hc-state": String((p && p.state) || ""),
				"data-hc-kind": kindOf(p),
				title: String((p && p.id) || "") + " · " + missingText(p && p.missing) + (note && note !== "—" ? " · " + note : "") + " · 探测 " + fmtProbedAt(iso)
			},
				h("div", { className: "hc-prow-l1", key: "l1" },
					listStateBadge(p),
					h("span", { className: "hc-id", key: "id" }, String((p && p.id) || "(未命名)")),
					h("span", { className: "hc-ver", key: "v" }, "v" + String((p && p.version) || "—")),
					h("span", { className: "hc-kind", key: "k" }, KIND_LABEL[kindOf(p)]),
					h("span", {
						className: "hc-time", key: "t", "data-hc-probed": own ? "own" : "agg",
						title: own ? "该行探测时间" : "该行未下发独立 probedAt，取聚合探测时间（RPC 载荷无逐行值）"
					}, "探测 " + fmtProbedAt(iso) + (own ? "" : "†")),
					(kindOf(p) !== "lib" && navAvailable()) ? h("button", {
						className: "hc-btn hc-prow-open", type: "button", key: "open",
						"data-hc-open-bundle": String((p && p.id) || ""),
						title: "在插件管理页打开该包详情",
						onClick: function (ev) {
							try { if (ev && ev.stopPropagation) ev.stopPropagation(); } catch (e) {}
							openBundleFor(String((p && p.id) || ""));
						}
					}, "详情") : null
				),
				h("div", { className: "hc-prow-l2", key: "l2" },
					h("span", { className: "hc-miss", key: "m" }, missingText(p && p.missing)),
					h("span", { className: "hc-prow-note hc-note", key: "n", title: note }, note)
				)
			);
		}
		function listSection(phase, children) {
			return h("section", { className: "hc-list", "data-hc-list": "1", "data-hc-list-phase": phase, key: "hc-list" }, children);
		}

		/* ═══ 0.1.55（0.4 原生槽）═══
		   · plugins.bundle.settings：在 @ericality/ 与 @local/ bundle 的「设置」tab 原生渲染
		     入口开关 + 适配状态；0.3 无此槽 ⇒ 不注册、不报错、行为不变。
		   · plugins.detail.badge：详情页标题旁显示该包宿主适配状态徽标。
		   · pluginNavigation.openBundle：清单行「详情」与设置段「打开宿主适配层」深链；0.3 无此服务 ⇒ 按钮不显示。 */
		function selfPkgName(subject) {
			try {
				if (!subject || (subject.kind !== "bundle" && subject.kind !== "row")) return null;
				var name = subject.pkg && subject.pkg.name ? String(subject.pkg.name) : "";
				return /^@(ericality|local)\//.test(name) ? name : null;
			} catch (e) { return null; }
		}
		function navAvailable() {
			try {
				if (!pluginCtx || typeof pluginCtx.get !== "function") return false;
				var nav = pluginCtx.get("pluginNavigation");
				return !!(nav && typeof nav.openBundle === "function");
			} catch (e) { return false; }
		}
		function openBundleFor(id) {
			try {
				if (!pluginCtx || typeof pluginCtx.get !== "function") return false;
				var nav = pluginCtx.get("pluginNavigation");
				if (!nav || typeof nav.openBundle !== "function") return false;
				var pkg = String(id || "").trim();
				if (!pkg) return false;
				if (pkg.indexOf("@") !== 0) pkg = "@ericality/" + pkg;
				nav.openBundle(pkg);
				return true;
			} catch (e) { return false; }
		}
		function compatRowsFor(plugins, pkgName, rowId) {
			var name = String(pkgName || "");
			var shortName = name.slice(name.lastIndexOf("/") + 1);
			var rid = String(rowId || "");
			var ids = {};
			[name, shortName, rid, rid ? "@ericality/" + rid : "", rid ? "dsh-" + rid : ""].forEach(function (x) { if (x) ids[String(x)] = 1; });
			var out = [];
			for (var i = 0; i < (plugins || []).length; i++) {
				var p = plugins[i];
				if (!p || !p.id) continue;
				var pid = String(p.id);
				if (ids[pid] || pid.indexOf(name + "/") === 0 || pid === name + "#" + rid) out.push(p);
			}
			return out;
		}
		function compatSummary(rows) {
			var worst = "OK";
			var nonOk = 0;
			for (var i = 0; i < (rows || []).length; i++) {
				var cat = categoryOf(rows[i]);
				if (cat !== "OK") nonOk += 1;
				if (cat === "BLOCKED") worst = "BLOCKED";
				else if (cat === "DEGRADED" && worst !== "BLOCKED") worst = "DEGRADED";
				else if (cat !== "OK" && cat !== "DEGRADED" && cat !== "BLOCKED" && worst === "OK") worst = cat;
			}
			var tone = worst === "OK" ? "ok" : (worst === "DEGRADED" ? "warn" : (worst === "BLOCKED" ? "error" : "neutral"));
			return { cat: worst, label: CATEGORY_LABEL[worst] || worst, tone: tone, total: (rows || []).length, nonOk: nonOk };
		}
		function hcStateBadge(sum) {
			return h("span", { className: "hc-dbadge", "data-hc-state-badge": "1", "data-state": sum.cat, "data-tone": sum.tone },
				h("span", { className: "hc-dbadge-dot", "aria-hidden": "true" }),
				"宿主适配 " + sum.label);
		}
		function HostCompatDetailBadge(props) {
			var pkgName = selfPkgName(props && props.subject);
			if (!pkgName) return null;
			return h(HostCompatDetailBadgeInner, { subject: props.subject, pkgName: pkgName });
		}
		function HostCompatDetailBadgeInner(props) {
			useStore();
			React.useEffect(function () { loadStatus(false); }, []);
			var subject = props.subject || {};
			var rowId = subject.kind === "row" && subject.row ? String(subject.row.rowId || "") : "";
			var plugins = (store.status && Array.isArray(store.status.plugins)) ? store.status.plugins : [];
			var rows = compatRowsFor(plugins, props.pkgName, rowId);
			if (!rows.length) return null;
			var sum = compatSummary(rows);
			return h("span", {
				className: "hc-dbadge", "data-hc-detail-badge": "1", "data-state": sum.cat, "data-tone": sum.tone,
				title: "宿主适配层：" + sum.label + (sum.total > 1 ? "（" + sum.total + " 条，非 OK " + sum.nonOk + "）" : "")
			}, [
				h("span", { className: "hc-dbadge-dot", key: "d", "aria-hidden": "true" }),
				h("span", { key: "t" }, "适配 " + sum.label)
			]);
		}
		function HostCompatBundleSettings(props) {
			var pkgName = selfPkgName(props && props.subject);
			if (!pkgName) return null;
			return h(HostCompatBundleSettingsInner, { subject: props.subject, pkgName: pkgName, registry: props.registry, runtime: props.runtime });
		}
		function HostCompatBundleSettingsInner(props) {
			useStore();
			var tickState = React.useState(0); var tick = tickState[1];
			var busyState = React.useState(false); var busy = busyState[0], setBusy = busyState[1];
			var errState = React.useState(""); var err = errState[0], setErr = errState[1];
			React.useEffect(function () { loadStatus(false); }, []);
			React.useEffect(function () {
				var off = null;
				try { if (props.registry && typeof props.registry.subscribe === "function") off = props.registry.subscribe(function () { tick(function (n) { return n + 1; }); }); } catch (e) { off = null; }
				return function () { try { if (typeof off === "function") off(); } catch (e) {} };
			}, []);
			var subject = props.subject || {};
			var rowId = subject.kind === "row" && subject.row ? String(subject.row.rowId || "") : "";
			var plugins = (store.status && Array.isArray(store.status.plugins)) ? store.status.plugins : [];
			var rows = compatRowsFor(plugins, props.pkgName, rowId);
			var entry = null;
			try {
				var reg = props.registry || null;
				if (reg && typeof reg.get === "function") {
					entry = reg.get(props.pkgName) || null;
					// 宿主适配层 0.1.55：部分消费包登记 id 用短名（dsh-preset-studio / dsh-guard / dsh-line-guard），
					// 其余用完整包名（@ericality/dsh-*）⇒ 完整名查不到时按短名兜底（vm-ui 实测 D1）。
					if (!entry && String(props.pkgName || "").indexOf("/") >= 0) {
						var shortId = String(props.pkgName).slice(String(props.pkgName).indexOf("/") + 1);
						entry = reg.get(shortId) || null;
					}
				}
			} catch (e) { entry = null; }
			if (!entry && !rows.length) return null;
			var on = false; var unknown = true;
			if (entry) { try { var v = entry.get(); on = v === true; unknown = typeof v !== "boolean"; } catch (e) { unknown = true; } }
			function toggle() {
				if (!entry || busy || unknown) return;
				setBusy(true); setErr("");
				var applyTarget = !on;
				try {
					Promise.resolve(entry.set(applyTarget)).then(function (res) {
						setBusy(false);
						if (res && res.ok === false) setErr("保存失败：" + String((res.error && res.error.message) || (res.error && res.error.code) || "未知错误"));
						tick(function (n) { return n + 1; });
					}, function (e2) {
						setBusy(false); setErr("保存失败：" + String((e2 && e2.message) || e2));
					});
				} catch (e2) { setBusy(false); setErr("保存失败：" + String((e2 && e2.message) || e2)); }
			}
			var sum = rows.length ? compatSummary(rows) : null;
			var rowNodes = [];
			if (entry) {
				rowNodes.push(h("div", { className: "hc-bs-row", key: "entry" }, [
					h("span", { className: "hc-bs-k", key: "k" }, "左侧栏入口"),
					h("button", {
						key: "sw", type: "button", role: "switch", className: "cfg-switch",
						"aria-checked": on ? "true" : "false", "aria-label": "在左侧栏显示入口",
						"data-hc-bs-switch": props.pkgName, disabled: busy || unknown, onClick: toggle
					}),
					h("span", { className: "hc-bs-v", key: "v" }, unknown ? "读取中…" : (on ? "显示中（关闭后收进左侧栏「更多」菜单）" : "已收进左侧栏「更多」菜单"))
				]));
			}
			rowNodes.push(h("div", { className: "hc-bs-row", key: "state" }, sum ? [
				h("span", { className: "hc-bs-k", key: "k" }, "适配状态"),
				hcStateBadge(sum),
				h("span", { className: "hc-bs-v", key: "v" }, (rows[0] && rows[0].version ? "v" + String(rows[0].version) : "") + (rows[0] && rows[0].note ? " · " + String(rows[0].note) : ""))
			] : [
				h("span", { className: "hc-bs-k", key: "k" }, "适配状态"),
				h("span", { className: "hc-bs-v", key: "v" }, "尚未探测（宿主适配层页或刷新后显示）")
			]));
			if (navAvailable()) {
				rowNodes.push(h("div", { className: "hc-bs-row", key: "link" }, [
					h("button", {
						className: "hc-btn hc-bs-link", type: "button", key: "open",
						"data-hc-open-hostcompat": "1",
						onClick: function () { openBundleFor(PKG); }
					}, "打开宿主适配层")
				]));
			}
			if (err) rowNodes.push(h("div", { className: "hc-bs-row", key: "err", role: "alert" }, h("span", { className: "hc-bs-v", key: "v" }, err)));
			return h("section", { className: "hc-bs", "data-hc-bundle-settings": "1", "data-hc-pkg": props.pkgName, key: "hc-bs" }, [
				h("div", { className: "cfg-section-head", key: "head" }, [
					h("span", { className: "cfg-section-t", key: "t" }, "宿主适配层"),
					h("span", { className: "cfg-section-meta", key: "m" }, "入口开关与适配状态（宿主适配层统一管理）")
				]),
				rowNodes
			]);
		}
		function HostCompatListSection(_props) {
			useStore();
			var fS = React.useState("all"); var filter = fS[0], setFilter = fS[1];
			var qS = React.useState(""); var query = qS[0], setQuery = qS[1];
			React.useEffect(function () { loadStatus(false); }, []);
			var v = store.status;
			var plugins = (v && Array.isArray(v.plugins)) ? v.plugins : [];
			var counts = listSummary(plugins);
			var rows = listFilter(plugins, filter, query);
			var qText = String(query == null ? "" : query).trim();
			var activeFilterLabel = "全部";
			for (var fi = 0; fi < LIST_FILTERS.length; fi++) if (LIST_FILTERS[fi].id === filter) activeFilterLabel = LIST_FILTERS[fi].label;
			var children = [];
			// ① 区头：标题 + 刷新（任何状态都可用；刷新失败不清旧数据）
			children.push(h("div", { className: "hc-list-head", key: "head" },
				h("div", { className: "hc-list-title", key: "t" }, "已接入插件"),
				h("button", {
					className: "hc-btn hc-list-refresh", type: "button", key: "rf", "data-hc-refresh": "1",
					disabled: store.refreshing === true,
					onClick: function () { refreshStatus(); }
				}, store.refreshing === true ? "刷新中…" : "刷新")
			));
			if (store.refreshError) {
				var re = store.refreshError;
				children.push(h("div", { className: "hc-err", key: "rerr", "data-hc-refresh-error": String(re.code) },
					h("div", { className: "hc-err-t" }, "⚠ 刷新失败"),
					h("div", null, "错误码 ", h("code", null, String(re.code)), "：", String(re.message), "；下方为上一次成功读取的数据"),
					h("div", { className: "hc-err-a" },
						h("button", { className: "hc-btn", type: "button", key: "rr", onClick: function () { refreshStatus(); } }, "重试"))
				));
			}
			// ② 读取强失败（无旧数据）：错误码 + 重试
			if (store.phase === "error" && !v) {
				var e = store.error || {};
				children.push(h("div", { className: "hc-err", key: "err", "data-hc-list-state": "error" },
					h("div", { className: "hc-err-t" }, "⚠ 读取失败"),
					h("div", null, "RPC ", h("code", null, "/api/host-compat/status"), "（失败回落 ", h("code", null, CHANNEL + "/status"), "）返回 ",
						h("code", null, "{ code:\"" + String(e.code) + "\", message:\"" + String(e.message) + "\" }")),
					h("div", { className: "hc-err-a" },
						h("button", { className: "hc-btn", type: "button", key: "retry", onClick: function () { loadStatus(true); } }, "重试"))
				));
				return listSection("error", children);
			}
			// ③ 读取中（不空白）
			if (!v) {
				children.push(h("div", { className: "hc-list-state", key: "loading", "data-hc-list-state": "loading" },
					"读取中…（向 ", h("code", null, "/api/host-compat/status"), " 拉取，失败回落旧通道 ", h("code", null, CHANNEL + "/status"), "）"));
				return listSection("loading", children);
			}
			// ④ 摘要：总数 / OK / DEGRADED / BLOCKED / 未适配 / 无需适配 / 未加载（0.1.28 三分类）
			children.push(h("div", { className: "hc-sums", key: "sums", "data-hc-sums": "1" },
				listCountChip("total", "总数", counts.total),
				listCountChip("OK", "OK", counts.OK),
				listCountChip("DEGRADED", "DEGRADED", counts.DEGRADED),
				listCountChip("BLOCKED", "BLOCKED", counts.BLOCKED),
				listCountChip("notAdapted", "未适配", counts.notAdapted),
				listCountChip("NA", "无需适配", counts.NA),
				listCountChip("notLoaded", "未加载", counts.notLoaded)
			));
			// ⑤ 筛选 + 关键词（匹配 id / version / note / missing）
			children.push(h("div", { className: "hc-tools", key: "tools" },
				h("div", { className: "hc-filters", key: "f" }, LIST_FILTERS.map(function (x) {
					return h("button", {
						key: x.id, type: "button", className: "hc-fbtn", "data-hc-filter": x.id,
						"aria-pressed": filter === x.id ? "true" : "false",
						onClick: function () { setFilter(x.id); }
					}, x.label);
				})),
				h("input", {
					key: "q", type: "search", className: "hc-search", "data-hc-search": "1",
					placeholder: "搜索 id / 版本 / 备注 / 缺失能力", "aria-label": "搜索已接入插件",
					value: query,
					onChange: function (ev) { setQuery(String((ev && ev.target && ev.target.value) || "")); }
				})
			));
			children.push(h("div", { className: "hc-list-state", key: "rc", "data-hc-row-count": String(rows.length), "data-hc-row-total": String(plugins.length) },
				"显示 " + rows.length + " / " + plugins.length + " 行" +
				(filter !== "all" ? "（" + activeFilterLabel + "）" : "") +
				(qText ? "（关键词 " + qText + "）" : "")));
			if (!plugins.length) {
				children.push(h("div", { className: "hc-list-state", key: "none0", "data-hc-list-empty": "empty" },
					h("b", null, "尚未探测"), h("div", null, "无 ", h("code", null, "compat-status.json"), " 记录（各插件尚未上报）；点「刷新」可重试。")));
			} else if (!rows.length) {
				children.push(h("div", { className: "hc-list-state", key: "nonef", "data-hc-list-empty": "filtered" },
					h("b", null, "没有匹配的行"),
					h("div", null, "当前筛选「" + activeFilterLabel + "」" + (qText ? "与关键词「" + qText + "」" : "") + "下 0 行；清空搜索或切回「全部」可看 " + plugins.length + " 行。")));
			} else {
				children.push(h("div", { className: "hc-list-rows", key: "rows", "data-hc-rows": "1" },
					rows.map(function (p, i) { return listRow(p, i, v.probedAt); })));
				children.push(h("p", { className: "hc-list-foot", key: "foot" },
					"† 行内探测时间取状态聚合 probedAt（RPC 载荷只下发聚合值，未下发逐行 probedAt）；有独立值时显示自身。"));
			}
			return listSection(store.phase === "empty" ? "empty" : "ready", children);
		}

		/* ═══════════════════════════════════════════════════════════════════════════
		   ★客户端面服务 `hostScroll`（契约 §4.11；`notice-scroll` 件；2026-10-11）
		   —— **宿主面（`[data-conversation-scroll]` 的读 ＋ 写 ＋ 输入监听）的【唯一落点】**
		      （`ENV §一.7①` 单接触面）：消费侧（`dsh-notice-banner/lib/client.js`）该属性 **0 行**。
		   能力键：`available()` ／ `read()` ／ `toBottom({source})`（`intentGateMs` 0.1.11 起接受但不再生效，仅兼容旧消费方）；
		   错误码 `reason ∈ {no-scroll-host, service-missing, host-error, bad-argument}`。
		   **四条硬约束（用户 2026-10-11 签字「豁免（附四条硬约束）」）**：
		     ① 宿主面只在此一处；② 能力缺失 ⇒ **如实降级 ＋ 面板可见**（**只丢补滚、卡片照常渲染**、
		        禁 legacy 直连兜底）；③ **该面不得用作任何正确性判据**（只作"贴底位辅助"）；
		     ④ **版本对撞 ＋ 能力探测**：宿主版本号 ＋ 该属性是否存在，**一起写进面板**（`hsProbe()`）。
		   **加载期 inert**：本段只声明常量/函数/一个纯内存对象，**不在模块顶层碰宿主**；
		     监听在**首次读写时按需挂载**（`hsAttach`）。**中间件不持业务数据**：`source` 仅归因字符串。
		   ═══════════════════════════════════════════════════════════════════════════ */
		var HOST_SCROLL_SEL = "[data-conversation-scroll]";
		/* ★0.1.11（2026-12-03，scroll-exact；用户口径「只管卡片造成的移动」）：
		   旧 0.1.10 用「输入后 800ms 闸门 ＋ 突发合并 ＋ 25px 近底」推断读者意图 —— 用户上滚一点点(<240px)
		   停 2s 后，插卡/取数落地就把 scrollTop 写回底（0.11.56 同源症状）。
		   现改为**只记一个真实量**：`lastSlack` ＝ 上一次容器 scroll 后的 slack。申报到来时
		   `lastSlack ≤ HS_AT_BOTTOM_PX`（读者在卡片出现前真在底）才写一次；lastSlack 被任何滚动推大
		   ⇒ 本趟不补、不重试、无时间窗；读者自己滚回底 ⇒ lastSlack≈0，恢复跟随。
		   语义＝**只补卡片顶出来的那一段**，不是"到底"。 */
		var HS_REASON = { noHost: "no-scroll-host", attach: "attach-error", missing: "service-missing", err: "host-error", bad: "bad-argument" };
		var HS_AT_BOTTOM_PX = 1;   /* 真在底判据（px）；不是"近底阈值"，不随场景调 */
		/* ★监听面（2026-10-12 `#A575` ②：**能收窄就收窄**）——`localStorage["dsh-host-scroll-listen"]`：
		   缺省/`"both"` ＝ 容器 ＋ `document` capture；`"container"` ＝ **只挂容器**（用于收窄对比趟）。 */
		/* ★默认 ＝ **container（只挂容器）**（2026-10-13 `#A577` ② 收窄；该分支已在 VM 趟 `v-narrow-t1` 验证绿：
		   输入计数 `{"wheel":2}`／`top` 逐字不变；`document` 命中 = 0）。
		   逃生门：`localStorage["dsh-host-scroll-listen"] = "both"` ⇒ 回到"容器 ＋ `document` capture"。 */
		var HS_LISTEN_MODE = (function () { try { return String(localStorage.getItem("dsh-host-scroll-listen") || "") === "both" ? "both" : "container"; } catch (e) { return "container"; } })();
		var hsState = { attached: false, docAttached: false, docScrollAttached: false, attachError: null, lastSlack: null, lastInputAt: 0, lastScrollAt: 0, inputs: 0, scrolls: 0, containerScrolls: 0, documentScrolls: 0, userScrolls: 0, calls: 0, errors: 0, lastCall: null, submits: 0, submitAt: 0, selfSend: false, selfSendScrolls: 0, lastInputKind: null,
			/* ★诊断件（2026-10-12 `#A576`）：五环读数表 */ elRef: null, attachAt: 0, renders: 0, inputCounts: {}, lastInputAtBy: {}, scrollLog: [], callLog: [] };
		function hsScroller() {
			try {
				if (typeof document === "undefined" || !document.querySelector) return null;
				/* ★解析顺序＝**通用优先**（2026-10-12 仲裁 `#A575` ②）：**先从自有节点向上找"确实可滚"的祖先**；
				   `[data-conversation-scroll]` 降为**校验/兜底**（它是宿主自用属性，且实测当刻可能不可滚）。 */
				var n = document.querySelector("[data-notice-banner]");
				while (n && n.nodeType === 1) {
					var st = getComputedStyle(n);
					if (/(auto|scroll)/.test(String(st.overflowY)) && (n.scrollHeight - n.clientHeight) > 1) return n;
					n = n.parentElement;
				}
				return document.querySelector(HOST_SCROLL_SEL) || null;   /* 兜底（不可滚也返回，供 read() 如实报几何） */
			} catch (e) { hsState.errors += 1; return null; }
		}
		function hsSlack(el) { return el ? (el.scrollHeight - Math.round(el.scrollTop) - el.clientHeight) : null; }
		/** 输入面（5 名）——**只读**、`passive`、不 `preventDefault`；`document` 面**只挂一次** */
		var HS_INPUT_NAMES = ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"];
		/** ★修件（2026-10-13）：**输入身份面** —— 旧实现**只记事件类型计数**（`inputCounts[ty]++`、
		 *  `lastInputAtBy[ty]`）⇒ 「**自身提交**」这一信号**在本层不可得**（段1 §B-3 只读定位）。
		 *  现**只增记账**（**零新增监听**、仍 `passive`、仍**不 `preventDefault`**）：把
		 *  「**提交类输入**」（`keydown` ＋ `Enter`/`NumpadEnter`，非 `shiftKey`、非输入法组合中）与
		 *  「**非提交类输入**」分开 ⇒ 派生「**自身发送窗口**」＝**最近一次提交之后、尚未出现非提交类输入**
		 *  （用户自己一滚／一点 ⇒ **窗口关闭**、闸门恢复保护 ⇒ 「外来源仍受闸门保护」逐字成立）。 */
		function hsSubmitLike(ev) {
			try {
				if (!ev || String(ev.type || "") !== "keydown") return false;
				var k = String(ev.key == null ? "" : ev.key);
				if (k !== "Enter" && k !== "NumpadEnter") return false;
				if (ev.shiftKey === true) return false;
				if (ev.isComposing === true) return false;
				return true;
			} catch (e) { return false; }
		}
		function hsOnInput(ev) {
			try {
				var ty = String((ev && ev.type) || "?");
				hsState.lastInputAt = Date.now(); hsState.inputs += 1;
				hsState.inputCounts[ty] = (hsState.inputCounts[ty] || 0) + 1;
				hsState.lastInputAtBy[ty] = hsState.lastInputAt;
				hsState.lastInputKind = ty;
				if (hsSubmitLike(ev)) { hsState.submitAt = hsState.lastInputAt; hsState.submits += 1; hsState.selfSend = true; }
				else { hsState.selfSend = false; }   /* 非提交类输入 ⇒ **自身发送窗口关闭** */
			} catch (e) { /* 记账失败不影响主流程 */ }
		}
		/** ★0.1.11：容器滚动 ⇒ **只刷新 lastSlack**（不推断意图、不设时间窗、不做突发合并）。 */
		function hsOnScrollCore(ev, el) {
			var now = Date.now();
			hsState.scrolls += 1;
			hsState.userScrolls += 1;
			hsState.lastScrollAt = now;
			var t = (ev && ev.target && ev.target.nodeType === 1 && typeof ev.target.scrollHeight === "number") ? ev.target : el;
			var s = hsSlack(t);
			if (s != null) hsState.lastSlack = s;
			try {
				hsState.scrollLog.push({ t: now, gap: now - hsState.lastInputAt,
					tgt: (ev && ev.target && ev.target.tagName) ? String(ev.target.tagName) : "?",
					slack: s, atBottom: (s != null && s <= HS_AT_BOTTOM_PX) });
				if (hsState.scrollLog.length > 40) hsState.scrollLog.shift();
			} catch (eL) { /* 诊断记账失败不影响主流程 */ }
		}
		function hsOnScrollContainer(ev) { hsState.containerScrolls += 1; hsOnScrollCore(ev, hsState.elRef); }
		function hsOnScrollDocument(ev) { hsState.documentScrolls += 1; hsOnScrollCore(ev, hsState.elRef); }
		/** **摘旧监听**（`#A586` ①）：元素身份变化时**必须先摘再挂** —— **禁**依赖"旧节点离 DOM 即失效"
		   （旧节点可能**仍在 DOM**（"长会话 ⇒ 短会话 ⇒ 上溯外层"时内外两祖先并存）⇒ 不摘 ⇒ 同一次滚动**多次命中**
		   ＋ 旧元素仍能写 `intentBottom`（假写））。`document` 面**不摘**（只挂一次、语义全局）。 */
		function hsDetachOld(el) {
			if (!el) return;
			try {
				for (var i = 0; i < HS_INPUT_NAMES.length; i++) el.removeEventListener(HS_INPUT_NAMES[i], hsOnInput, { capture: true });
				el.removeEventListener("scroll", hsOnScrollContainer);
				el.removeEventListener("scroll", hsOnScrollDocument);
			} catch (e) { /* 摘除失败不阻断重挂 */ }
		}
		function hsAttach(el) {
			/* ★F10（`#A583`/`#A584`）＋★`#A586` ①：按**元素身份**幂等；元素变了 ⇒ **先摘旧监听**再挂新。 */
			if (!el) return el;
			if (hsState.attached && hsState.elRef === el) return el;
			try {
				hsDetachOld(hsState.elRef);
				var i;
				for (i = 0; i < HS_INPUT_NAMES.length; i++) el.addEventListener(HS_INPUT_NAMES[i], hsOnInput, { passive: true, capture: true });
				if (typeof document !== "undefined" && !hsState.docAttached) {
					for (i = 0; i < HS_INPUT_NAMES.length; i++) document.addEventListener(HS_INPUT_NAMES[i], hsOnInput, { passive: true, capture: true });
					hsState.docAttached = true;
				}
				el.addEventListener("scroll", hsOnScrollContainer, { passive: true });
				if (typeof document !== "undefined" && HS_LISTEN_MODE === "both" && !hsState.docScrollAttached) {
					document.addEventListener("scroll", hsOnScrollDocument, { passive: true, capture: true });
					hsState.docScrollAttached = true;
				}
				hsState.elRef = el; hsState.attachAt = Date.now(); hsState.attached = true; hsState.attachError = null;
				hsState.lastSlack = hsSlack(el);   /* ★0.1.11：挂载/换容器时取一次真实 slack 作初值（会话恢复在历史位 ⇒ 初值即大数，天然不跟随） */
			} catch (e) {
				/* ★`#A586` ④：**挂载失败不得吞** —— 记 `attachError`（`read()`/`available()` 如实反映 ⇒ 面板/分片可见） */
				hsState.errors += 1; hsState.attachError = String((e && e.message) || e);
			}
			return el;
		}
		function hsRec(r) { try { hsState.lastCall = { at: new Date().toISOString(), r: r };
			hsState.callLog.push({ t: Date.now(), r: r, lastSlack: hsState.lastSlack, inputs: hsState.inputs, scrolls: hsState.scrolls });
			if (hsState.callLog.length > 20) hsState.callLog.shift();
		} catch (e) { /* 记账失败不影响返回 */ } return r; }
		/** 能力探测读数（**面板可见**；硬约束 ④：**宿主版本号 ＋ 属性是否存在一起读**） */
		function hsProbe() {
			var el = null;
			try { el = hsScroller(); } catch (e) { el = null; }
			return {
				ok: !!el, hostFound: !!el, selector: HOST_SCROLL_SEL,
				hostVersion: (store && store.status && store.status.host && store.status.host.version) || null,
				atBottomPx: HS_AT_BOTTOM_PX, listenMode: HS_LISTEN_MODE, errors: hsState.errors, attachError: hsState.attachError, inputs: hsState.inputs, scrolls: hsState.scrolls, containerScrolls: hsState.containerScrolls, documentScrolls: hsState.documentScrolls, userScrolls: hsState.userScrolls, lastSlack: hsState.lastSlack, atBottom: (hsState.lastSlack != null && hsState.lastSlack <= HS_AT_BOTTOM_PX),
				/* ★修2(b)：**输入身份面**（`selfSend` ＝ 自身发送窗口状态；`submits` ＝ 提交类输入计数） */
				submits: hsState.submits || 0, selfSend: hsState.selfSend === true, selfSendScrolls: hsState.selfSendScrolls || 0,
				calls: hsState.calls, errors: hsState.errors,
				reason: el ? null : HS_REASON.noHost, probedAt: new Date().toISOString()
			};
		}
		/** ★诊断件（`#A576`）：五环读数表 —— 只读、自持内存，不写宿主（探针经 `window.__hsState()` 取） */
		function hsDiag() {
			try {
				var el = hsState.elRef, ov = null;
				if (el) { try { ov = getComputedStyle(el).overflowY; } catch (e2) { ov = null; } }
				return {
					attached: hsState.attached, listenMode: HS_LISTEN_MODE, atBottomPx: HS_AT_BOTTOM_PX, lastSlack: hsState.lastSlack,
					attachAt: hsState.attachAt, renders: hsState.renders,
					el: el ? { tag: String(el.tagName || ""), cls: String(el.className || "").slice(0, 80), overflowY: ov, sh: el.scrollHeight, ch: el.clientHeight, shMinusCh: el.scrollHeight - el.clientHeight, scrollable: (el.scrollHeight - el.clientHeight) > 1 } : null,
					scrolls: { total: hsState.scrolls, container: hsState.containerScrolls, document: hsState.documentScrolls, user: hsState.userScrolls },
					inputs: hsState.inputCounts, lastInputAtBy: hsState.lastInputAtBy, lastInputAt: hsState.lastInputAt,
					/* ★修2(b)：**输入身份面**读数（`selfSend` 窗口是否开着 ＝ 可观测判据锚点） */
					submits: hsState.submits || 0, submitAt: hsState.submitAt || 0, selfSend: hsState.selfSend === true, selfSendScrolls: hsState.selfSendScrolls || 0, lastInputKind: hsState.lastInputKind || null,
					atBottom: (hsState.lastSlack != null && hsState.lastSlack <= HS_AT_BOTTOM_PX), scrollLog: hsState.scrollLog.slice(-40), callLog: hsState.callLog.slice(-20)
				};
			} catch (e) { return null; }
		}
		try { if (typeof window !== "undefined" && (function () { try { return String(localStorage.getItem("dsh-host-scroll-debug") || "") === "1"; } catch (e) { return false; } })()) window.__hsState = hsDiag; } catch (e) { /* 忽略 */ }   /* ★调试面默认关闭（2026-10-13 #A577 ③）：仅 localStorage["dsh-host-scroll-debug"]==="1" 时暴露 */
		var hostScrollService = {
			available: function () {
				/* ★`#A586` ②：**宿主面在位**（有滚动容器）＋ **无挂载错误** —— 与卡行 `data-hc-hostscroll` **同一判据** */
				try {
					if (hsState.attachError) return { ok: false, reason: HS_REASON.attach, errors: hsState.errors };
					return hsScroller() ? { ok: true } : { ok: false, reason: HS_REASON.noHost };
				} catch (e) { return { ok: false, reason: HS_REASON.err }; }
			},
			read: function () {
				try {
					var el = hsAttach(hsScroller());
					if (!el) return { ok: false, reason: HS_REASON.noHost };
					/* ★`#A586` ④：挂载抛错 ⇒ **如实返回**（原实现只看 `el` ⇒ 挂载失败被吞成 ok） */
					if (hsState.attachError) return { ok: false, reason: HS_REASON.attach, errors: hsState.errors, hostFound: true };
					var s = hsSlack(el);
					if (s != null) hsState.lastSlack = s;
					return { ok: true, atBottom: s <= HS_AT_BOTTOM_PX, slackPx: s, lastSlack: s, hostFound: true, sampledAt: new Date().toISOString() };
				} catch (e) { hsState.errors += 1; return { ok: false, reason: HS_REASON.err }; }
			},
			toBottom: function (opts) {
				hsState.calls += 1;
				try {
					var o;
					if (opts === undefined || opts === null) o = {};
					else if (typeof opts === "object") o = opts;
					else return hsRec({ ok: false, reason: HS_REASON.bad });
					if (o.source !== undefined && typeof o.source !== "string") return hsRec({ ok: false, reason: HS_REASON.bad });
					if (o.selfSend !== undefined && typeof o.selfSend !== "boolean") return hsRec({ ok: false, reason: HS_REASON.bad });   /* ★修2(b)：新键只吃布尔；非法 ⇒ 照旧 `bad` */
					/* ★0.1.11：`intentGateMs` 只为旧消费方兼容而接受，**不再生效**（不写状态、不参与判定）。 */
					if (o.intentGateMs !== undefined && typeof o.intentGateMs !== "number") return hsRec({ ok: false, reason: HS_REASON.bad });
					var el = hsAttach(hsScroller());
					if (!el) return hsRec({ ok: false, reason: HS_REASON.noHost });
					var before = hsSlack(el);
					/* ═══ ★0.1.11（2026-12-03，用户口径「只管卡片造成的移动」）═══
					   判据只有一个真实量：**上一次容器滚动后的 slack**（`lastSlack`）。
					   `lastSlack ≤ HS_AT_BOTTOM_PX` ＝ 卡片出现前读者真在底 ⇒ 写一次、把卡片顶出的那一段补回；
					   否则（读者已上滚/会话恢复到历史位/宿主自己滚动过）⇒ did:false，不补、不重试、不设时间窗。
					   写后把 lastSlack 归零；用户再滚动会由 scroll 监听刷新它。 */
					var known = (hsState.lastSlack == null) ? before : hsState.lastSlack;
					var selfSend = (o.selfSend === true);
					if (selfSend) hsState.selfSendScrolls += 1;
					if (known == null || known > HS_AT_BOTTOM_PX) {
						return hsRec({ ok: true, did: false, gated: "reader-off-bottom", selfSend: selfSend, lastSlack: known, slackBefore: before, slackAfter: before });   /* 读者不在底 ⇒ 不补、不报错、不重试 */
					}
					el.scrollTop = el.scrollHeight;
					hsState.lastSlack = hsSlack(el);
					return hsRec({ ok: true, did: true, gated: null, selfSend: selfSend, lastSlack: hsState.lastSlack, slackBefore: before, slackAfter: hsState.lastSlack });
				} catch (e) { hsState.errors += 1; return hsRec({ ok: false, reason: HS_REASON.err }); }
			},
			/** ★修2(b)：**输入身份面**（只读、自持内存、绝不 throw）—— 消费方据此申报 `selfSend`
			 *  （契约 §4.11 载荷/返回键集）。**取不到本方法 ⇒ 消费方回落 `selfSend:false` ＝ 旧行为**。 */
			inputs: function () {
				try {
					return { ok: true, selfSend: hsState.selfSend === true, submitAt: hsState.submitAt || 0, submits: hsState.submits || 0, inputs: hsState.inputs || 0, lastKind: hsState.lastInputKind || null, selfSendScrolls: hsState.selfSendScrolls || 0 };
				} catch (e) { return { ok: false, reason: HS_REASON.err }; }
			},
			probe: hsProbe
		};

		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约；自持 ui 状态） ──
		var pph = React.createElement;
		var PKG = "@ericality/dsh-host-compat";
		var PANEL_ID = "host-compat";
		var PANEL_ORDER = 75;
		var PANEL_NS = "ui-host-compat-panel";
		var PANEL_DICT = {
			zh: { "page.title": "宿主适配层", "page.sub": "能力探测、三态降级与共享 seam；本页与插件页本插件详情段同源", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段或本页重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "宿主适配层" },
			en: { "page.title": "Host compatibility", "page.sub": "Capability probing, three-state degradation and shared seams; same source as this plugin's detail section", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section or this page. Hidden entries move into the sidebar More menu", "entry.menu": "Host compatibility" }
		};
		var PP_CSS = [
			"/* @ui-kernel:page:begin */",
			"body{--pp-text-primary:var(--dsw-alias-label-primary);--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 42%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 50%,var(--dsw-alias-label-primary))}",
			"body{--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 25%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-label-primary))}",
			"body{--pp-sf-page:65%;--pp-sf-field:52%;--pp-sf-panel:50%;--pp-sf-list:50%;--pp-sf-row:30%;--pp-sf-entry:48%;--pp-sf-solid:84%;--pp-sf-chip:45%}",
			"body{--pp-blur-page:10px;--pp-sat-page:1.7;--pp-blur-panel:10px;--pp-sat-panel:1.3;--pp-blur-field:8px;--pp-sat-field:1.2;--pp-blur-solid:2px;--pp-sat-solid:1.02;--pp-blur-row:6px;--pp-sat-row:1.15}",
			"body[data-ds-dark-theme]{--pp-text-secondary:color-mix(in srgb,var(--dsw-alias-label-secondary) 68%,var(--dsw-alias-label-primary));--pp-text-tertiary:color-mix(in srgb,var(--dsw-alias-label-tertiary) 70%,var(--dsw-alias-label-primary));--pp-state-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 15%,var(--dsw-alias-label-primary));--pp-state-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 15%,var(--dsw-alias-label-primary));--pp-state-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 15%,var(--dsw-alias-label-primary))}",
			"body[data-ds-dark-theme]{--pp-sf-page:72%;--pp-sf-field:55%;--pp-sf-panel:52%;--pp-sf-list:52%;--pp-sf-row:28%;--pp-sf-entry:50%;--pp-sf-solid:86%;--pp-sf-chip:48%}",
			"body[data-ds-dark-theme]{--pp-sat-page:1.6;--pp-sat-panel:1.35;--pp-sat-field:1.25;--pp-sat-solid:1.02;--pp-sat-row:1.15}",
			".dsh-pp-page{box-sizing:border-box;height:100%;overflow-y:auto;padding:28px clamp(20px,4vw,48px) 48px;color:var(--dsw-alias-label-primary,light-dark(#0f1115,#f9fafb))}",
			".dsh-pp-page,.cfg-card{--pp-line-accent:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 60%,var(--dsw-alias-label-primary));--pp-line-accent-soft:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 18%,transparent);--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 38%,var(--dsw-alias-label-primary))}",
			"body[data-ds-dark-theme] .dsh-pp-page,body[data-ds-dark-theme] .cfg-card{--pp-accent-text:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 10%,var(--dsw-alias-label-primary))}",
			".dsh-pp-inner{max-width:960px;margin:0 auto;min-width:0}",
			".dsh-pp-head{display:flex;align-items:center;gap:12px}",
			".dsh-pp-ico{width:22px;height:22px;flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-primary,light-dark(#0f1115,#f9fafb))}",
			".dsh-pp-headtext{min-width:0}",
			".dsh-pp-title{font-size:18px;font-weight:500;line-height:26px}",
			".dsh-pp-sub{color:var(--pp-text-secondary,var(--dsw-alias-label-secondary));font-size:12.5px;line-height:18px;margin-top:2px}",
			".dsh-pp-body{margin-top:16px;min-width:0}",
			".dsh-pp-entry{display:flex;align-items:center;gap:12px;border:1.5px solid var(--pp-line-accent);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-entry,48%),transparent);padding:12px 14px;margin:0 0 14px;backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));-webkit-backdrop-filter:blur(var(--pp-blur-panel,10px)) saturate(var(--pp-sat-panel,1.3));box-shadow:0 0 0 1px var(--pp-line-accent-soft)}",
			".dsh-pp-entry-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
			".dsh-pp-entry-title{font-size:13px;font-weight:500;line-height:20px}",
			".dsh-pp-entry-desc{color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary));font-size:12px;line-height:18px}",
			".dsh-pp-sw{position:relative;flex:none;width:38px;height:21px;border-radius:11px;border:1px solid var(--dsw-alias-border-l3,light-dark(#0000001f,#ffffff29));background:color-mix(in srgb,var(--dsw-alias-label-tertiary,light-dark(#81858c,#adb2b8)) 32%,transparent);cursor:pointer;transition:background .15s,border-color .15s;padding:0}",
			".dsh-pp-sw:after{content:\"\";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-secondary,light-dark(#61666b,#cfd3d6));box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
			".dsh-pp-sw[aria-checked=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff))) 68%,transparent)}",
			".dsh-pp-sw[aria-checked=\"true\"]:after{left:19px;background:var(--dsw-alias-label-primary-foreground)}",
			".dsh-pp-sw:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px}",
			".dsh-pp-sw:disabled{opacity:.55;cursor:default}",
			"@media (max-width:480px){.dsh-pp-page{padding:16px 14px 32px}}",
			".dsh-pp-entry{padding:6px 12px;border-radius:14px;margin:0 0 10px;border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 55%,transparent) !important;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),color-mix(in srgb,var(--dsw-alias-bg-layer-1) 26%,transparent)) !important}",
			".dsh-pp-entry-main{gap:0}",
			".dsh-pp-entry-title{font-size:12.5px;line-height:18px}",
			".dsh-pp-entry-desc{font-size:11px;line-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
			"@media (max-width:480px){.dsh-pp-entry{padding:5px 10px;margin-bottom:8px}.dsh-pp-entry-desc{display:none}}",
			".dsh-pp-page{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l0,0%),transparent)}",
			".cfg-card{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),transparent)}",
			".dsh-pp-page .cfg-card{background:transparent !important;border-color:transparent !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important}",
			".cfg-card.nt-root,.cfg-card.nt-page{background:transparent !important;border-color:transparent !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important}",
			".dsh-pp-entry{max-width:1100px;margin-left:auto !important;margin-right:auto !important;margin-top:10px !important;margin-bottom:10px !important}",
			"/* @ui-kernel:page:end */",
			/* ★v0.1.45 顶部「左侧栏入口」汇总条：紧凑药丸（26px，比记忆整理旧入口行 44px 矮 41%） */
			".hc-sbe{border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 26%,var(--pp-row-line,rgba(0,0,0,.10)));border-radius:14px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l2,8%),color-mix(in srgb,var(--pp-glass-bg,transparent) 72%,transparent));padding:7px 10px;margin:12px 0 12px;min-width:0}",
			".hc-sbe-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px;min-width:0}",
			".hc-sbe-t{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:650;color:var(--dsw-alias-label-primary);flex:none}",
			".hc-sbe-t::before{content:'';width:2.5px;height:11px;border-radius:2px;background:var(--pp-accent,var(--dsw-alias-state-business-primary));flex:none}",
			".hc-sbe-master{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 8px;border:1px solid color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 40%,transparent);border-radius:999px;background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 7%,transparent);cursor:pointer;font:inherit;flex:none}",
			".hc-sbe-master-l{font-size:11px;font-weight:600;color:var(--pp-accent,var(--dsw-alias-state-business-primary));white-space:nowrap}",
			".hc-sbe-master-sw{position:relative;width:26px;height:15px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 32%,transparent);flex:none;transition:background .15s}",
			".hc-sbe-master-sw:after{content:'';position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground);box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s,background .15s}",
			".hc-sbe-master[aria-checked=\"true\"] .hc-sbe-master-sw{background:var(--pp-accent,var(--dsw-alias-state-business-primary))}",
			".hc-sbe-master[aria-checked=\"true\"] .hc-sbe-master-sw:after{left:13px}",
			".hc-sbe-master.mixed .hc-sbe-master-sw{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 35%,transparent)}",
			".hc-sbe-master.mixed .hc-sbe-master-sw:after{left:7px}",
			".hc-sbe-master:disabled{opacity:.55;cursor:default}",
			".hc-sbe-master:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px}",
			".hc-sbe-hint{font-size:10.5px;color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary));flex:1 1 120px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".hc-sbe-meta{font-size:10.5px;color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary));white-space:nowrap;flex:none;margin-left:auto}",
			".hc-sbe-pills{display:flex;flex-wrap:wrap;gap:5px;min-width:0}",
			".hc-sbe-pill{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px 0 7px;border-radius:999px;border:1px solid var(--pp-row-line,rgba(0,0,0,.10));background:transparent;color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary));font:inherit;font-size:11.5px;cursor:pointer;white-space:nowrap;transition:background .12s,border-color .12s,color .12s}",
			".hc-sbe-pill:hover{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 6%,transparent)}",
			".hc-sbe-pill[data-on=\"1\"]{color:var(--dsw-alias-label-primary);border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 42%,transparent);background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 8%,transparent)}",
			".hc-sbe-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary);opacity:.5;flex:none}",
			".hc-sbe-pill[data-on=\"1\"] .hc-sbe-dot{background:var(--pp-accent,var(--dsw-alias-state-business-primary));opacity:1;box-shadow:0 0 0 2.5px color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 12%,transparent)}",
			".hc-sbe-pill:disabled{opacity:.5;cursor:default}",
			".hc-sbe-pill:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:2px}",
			".hc-sbe-empty{font-size:11.5px;color:var(--pp-text-tertiary,var(--dsw-alias-label-tertiary));padding:2px 0}",
			".hc-sbe-err{font-size:11px;color:var(--dsw-alias-state-error-primary);margin:4px 0 0}",
			"@media (max-width:480px){.hc-sbe{padding:6px 8px;margin:10px 0}.hc-sbe-hint{display:none}.hc-sbe-pill{height:26px}}",
			"html[data-hc-sidebar-entries=\"1\"] [data-pp-entry]{display:none !important}",
			/* 0.1.51（任务 #440）：自研插件详情页不再承载配置项——装了宿主适配层时隐藏其 plugins.bundle.config 配置段与宿主适配段；没装时无此样式，各插件自己的配置界面与开关照旧自管。只命中 @ericality/ 包的 bundle 详情页，不影响官方/第三方详情与左栏页。 */
			"html[data-hc-sidebar-entries=\"1\"] [data-plugin-detail^=\"@ericality/\"] [data-plugin-config],html[data-hc-sidebar-entries=\"1\"] [data-plugin-detail^=\"@ericality/\"] [data-hc-detail]{display:none !important}",
			"[data-pp-page=\"@ericality/dsh-host-compat\"],.cfg-card[data-hc-detail]{--pp-accent:light-dark(#5d7482,#7f97a6)}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-host-compat")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-host-compat";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}
		var HOST_COMPAT_ICON_WHALE = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		var HOST_COMPAT_ICON_GLYPH = [
			React.createElement("path", { d: "M3.0 3.7h2.1a1.7 1.45 0 0 1 3.4 0H10.5V5.5a1.45 1.7 0 0 1 0 3.4V10.5H8.4a1.55 1.15 0 0 0-3.1 0H3.0z" }),
		];
		function HOST_COMPAT_ICON(props) {
			var size = props && props.size ? props.size : 18;
			return React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#5d7482,#7f97a6)", "aria-hidden": "true" }, [
				React.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: HOST_COMPAT_ICON_WHALE }),
				React.createElement("g", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)" }, HOST_COMPAT_ICON_GLYPH)
			]);
		}
		/* ═══ v0.1.45/0.1.46（2026-12-11 入口开关归位）：左侧栏入口登记表 ═══
		   本包是共享底座，故由本包持有「每个插件自己的 sidebarEntry 开关」登记表：
		   · 各插件在自己的 apply 里登记 { id, label, order, get, subscribe, set }，写路径仍是各插件自己；
		   · 本页顶部汇总条按登记表渲染：一个汇总开关 + 每个插件一颗紧凑开关；
		   · 没装本包时会话里没有登记表，各插件页第一屏自己的开关照常工作（降级）。
		   登记表挂在 window 上（跨本包热更代际保留；名字带版本语义，改动需同步 15 个消费包）。 */
		var SIDEBAR_ENTRIES_KEY = "__DSH_HOST_COMPAT_SIDEBAR_ENTRIES__";
		var SIDEBAR_ENTRIES_PENDING_KEY = "__DSH_HOST_COMPAT_SIDEBAR_ENTRIES_PENDING__";
		function ensureSidebarEntryRegistry() {
			try {
				var g = typeof window !== "undefined" ? window : globalThis;
				if (g[SIDEBAR_ENTRIES_KEY]) return g[SIDEBAR_ENTRIES_KEY];
				var map = new Map();
				var subs = new Set();
				var seq = 0;
				function notify() {
					subs.forEach(function (fn) { try { fn(); } catch (e) { /* 单个订阅者异常不影响其它 */ } });
				}
				var reg = {
					version: 1,
					register: function (desc) {
						if (!desc || typeof desc.id !== "string" || !desc.id) return function () {};
						desc.__seq = ++seq;
						map.set(desc.id, desc);
						notify();
						return function () {
							if (map.get(desc.id) === desc) { map.delete(desc.id); notify(); }
						};
					},
					unregister: function (id) { if (map.delete(id)) notify(); },
					get: function (id) { return map.get(id) || null; },
					list: function () {
						var out = [];
						map.forEach(function (d) { out.push(d); });
						out.sort(function (a, b) { return ((a.order || 0) - (b.order || 0)) || String(a.label || a.id).localeCompare(String(b.label || b.id), "zh"); });
						return out;
					},
					subscribe: function (fn) { subs.add(fn); return function () { subs.delete(fn); }; },
					size: function () { return map.size; }
				};
				g[SIDEBAR_ENTRIES_KEY] = reg;
				return reg;
			} catch (e) { return null; }
		}
		/** 消费包登记入口：登记表还没就绪（本包客户端晚于消费包执行）⇒ 进待登记队列，本包 apply 时补登记。 */
		function registerSidebarEntryForHost(desc) {
			try {
				var g = typeof window !== "undefined" ? window : globalThis;
				var reg = g[SIDEBAR_ENTRIES_KEY];
				if (reg && typeof reg.register === "function") return reg.register(desc);
				(g[SIDEBAR_ENTRIES_PENDING_KEY] = g[SIDEBAR_ENTRIES_PENDING_KEY] || []).push(desc);
			} catch (e) { /* 登记表不可用 ⇒ 页面内自己的开关照常工作（降级） */ }
			return function () {};
		}
		/** 入口状态 runtime：只走本插件自有 channel 的 ui.get/ui.set（不耦合各包 store）。 */
		function createEntryRuntime(ctx, tPage) {
			var state = { ui: { sidebarEntry: false, anchorFix: false, teamDefault: false }, meta: { hostVersion: "", versionMatched: false, defaults: { anchorFix: false, teamDefault: false }, stored: { anchorFix: null, teamDefault: null } } };
			var subs = new Set();
			function emit() { subs.forEach(function (fn) { try { fn(state); } catch (e) {} }); }
			/** 把服务端 ui.get/ui.set 的返回归一化进本地态（0.1.13 起含适配开关与版本默认）。 */
			function applyValue(value) {
				var ui = value && value.ui && typeof value.ui === "object" ? value.ui : {};
				var defaults = value && value.defaults && typeof value.defaults === "object" ? value.defaults : {};
				var stored = value && value.stored && typeof value.stored === "object" ? value.stored : {};
				state = {
					ui: { sidebarEntry: ui.sidebarEntry === true, anchorFix: ui.anchorFix === true, teamDefault: ui.teamDefault === true },
					meta: {
						hostVersion: String((value && value.hostVersion) || ""),
						versionMatched: value && value.versionMatched === true,
						defaults: { anchorFix: defaults.anchorFix === true, teamDefault: defaults.teamDefault === true },
						stored: {
							anchorFix: typeof stored.anchorFix === "boolean" ? stored.anchorFix : null,
							teamDefault: typeof stored.teamDefault === "boolean" ? stored.teamDefault : null
						}
					}
				};
				emit();
			}
			function setUi(ui) { state = { ui: ui, meta: state.meta }; emit(); }
			function call(method, payload) {
				var conn = null;
				try { conn = ctx.get("connection"); } catch (e) { conn = null; }
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function") return Promise.resolve({ ok: false, error: { code: "unavailable" } });
				var callApi = function () { return rpc.call("/api", "host-compat" + "/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/host-compat", method, payload || {}); };
				return Promise.resolve().then(callApi).catch(function () { return callLegacy(); }).then(function (res) {
					return res && typeof res === "object" ? res : { ok: false, error: { code: "bad-response" } };
				}).catch(function (err) { return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } }; });
			}
			var runtime = {
				t: tPage,
				get: function () { return state; },
				subscribe: function (fn) { subs.add(fn); return function () { subs.delete(fn); }; },
				save: function (patch) {
					return call("ui.set", { ui: patch || {} }).then(function (res) {
						if (res && res.ok && res.value) applyValue(res.value);
						return res;
					});
				},
				refresh: function () {
					return call("ui.get", {}).then(function (res) {
						if (res && res.ok && res.value) applyValue(res.value);
						return res;
					});
				},
				applyValue: applyValue
			};
			runtime.refresh();
			return runtime;
		}
		/** ★0.1.13 旧内核弹层修复：开关生效且内核不支持锚点定位时才加载修复脚本（新浏览器零影响）。 */
		var anchorFixState = "idle"; // idle | injected | unsupported | off | error
		function installAnchorFix(runtime) {
			function sync() {
				try {
					var st = runtime.get();
					var on = !!(st && st.ui && st.ui.anchorFix === true);
					if (!on) { anchorFixState = "off"; return; }
					if (anchorFixState === "injected") return;
					if (document.getElementById("dsh-hc-anchor-fix")) { anchorFixState = "injected"; return; }
					var sup = true;
					try { sup = Boolean(window.CSS && CSS.supports && CSS.supports("position-anchor", "--x")); } catch (e) { sup = true; }
					if (sup) { anchorFixState = "unsupported"; return; }
					var base = (document.baseURI || (typeof location !== "undefined" ? location.href : "/"));
					var src = new URL("host-compat/assets/anchor-fix.js", base).href;
					var s = document.createElement("script");
					s.id = "dsh-hc-anchor-fix";
					s.src = src;
					s.async = false;
					(document.head || document.documentElement).appendChild(s);
					anchorFixState = "injected";
				} catch (e) { anchorFixState = "error"; }
			}
			try { runtime.subscribe(sync); } catch (e) { /* 无订阅面 ⇒ 只跑一次 */ }
			try { Promise.resolve(runtime.refresh()).then(sync, sync); } catch (e) { sync(); }
			sync();
		}

		function makeEntrySwitch(runtime) {
			return function EntrySwitch() {
				var uiS = React.useState(runtime.get().ui.sidebarEntry === true);
				var on = uiS[0], setOn = uiS[1];
				var busyS = React.useState(false);
				var busy = busyS[0], setBusy = busyS[1];
				React.useEffect(function () { return runtime.subscribe(function (state) { setOn(state.ui.sidebarEntry === true); }); }, []);
				var t = runtime.t;
				function toggle() {
					if (busy) return;
					setBusy(true);
					Promise.resolve(runtime.save({ sidebarEntry: !on })).then(function () { setBusy(false); }, function () { setBusy(false); });
				}
				return pph("div", { className: "dsh-pp-entry", "data-pp-entry": "@ericality/dsh-host-compat", "data-on": on ? "1" : "0" }, [
					pph("div", { className: "dsh-pp-entry-main", key: "m" }, [
						pph("div", { className: "dsh-pp-entry-title", key: "t" }, t("entry.label")),
						pph("div", { className: "dsh-pp-entry-desc", key: "d" }, t("entry.desc"))
					]),
					pph("button", { key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false", "aria-label": t("entry.label"), className: "dsh-pp-sw", "data-pp-switch": "sidebar-entry", disabled: busy, onClick: toggle })
				]);
			};
		}
		/* ═══ ★0.1.17 助手模式（B 线）：非官方插件屏蔽配置 runtime 与 pane ═══
		   数据源 = 本插件自有端点 assistant.get / assistant.set（/api/host-compat/*；失败回落旧通道）。
		   配置落 host-compat 的 ui.json 的 assistant 键（主入口写、preset 限制插件读同一文件）。
		   语义：总开关关闭 ⇒ 不做任何屏蔽；开启 ⇒ 默认屏蔽全部非官方插件工具，逐项可手动开启。 */
		function createAssistantRuntime(ctx) {
			var state = { phase: "idle", error: null, busy: false, data: null };
			var subs = new Set();
			function emit() { subs.forEach(function (fn) { try { fn(state); } catch (e) { /* 单个订阅者异常不影响其它 */ } }); }
			function call(method, payload) {
				var conn = null;
				try { conn = ctx.get("connection"); } catch (e) { conn = null; }
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function") return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				var callApi = function () { return rpc.call("/api", "host-compat/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/host-compat", method, payload || {}); };
				return Promise.resolve().then(callApi).catch(function () { return callLegacy(); }).then(function (res) {
					return res && typeof res === "object" ? res : { ok: false, error: { code: "bad-response" } };
				}).catch(function (err) { return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } }; });
			}
			function applyResult(res) {
				if (res && res.ok && res.value) state = { phase: "ready", error: null, busy: false, data: res.value };
				else {
					var err = (res && res.error) || { code: "unknown", message: "" };
					state = { phase: state.data ? "ready" : "error", error: { code: String(err.code || "unknown"), message: String(err.message || "") }, busy: false, data: state.data };
				}
				emit();
				return res;
			}
			function save(patch) {
				if (state.busy) return Promise.resolve({ ok: false, error: { code: "busy", message: "" } });
				state = { phase: state.phase, error: state.error, busy: true, data: state.data };
				emit();
				return call("assistant.set", { assistant: patch || {} }).then(applyResult, applyResult);
			}
			var runtime = {
				get: function () { return state; },
				subscribe: function (fn) { subs.add(fn); return function () { subs.delete(fn); }; },
				refresh: function () { return call("assistant.get", {}).then(applyResult, applyResult); },
				setEnabled: function (enabled) { return save({ enabled: enabled === true }); },
				setBlocked: function (id, blocked) {
					var cfg = (state.data && state.data.assistant) || { allowed: [] };
					var allowed = (cfg.allowed || []).slice();
					if (blocked === true) allowed = allowed.filter(function (x) { return x !== id; });
					else if (allowed.indexOf(id) < 0) allowed.push(id);
					return save({ allowed: allowed });
				}
			};
			runtime.refresh();
			return runtime;
		}

		/** 助手模式 pane：总开关 + 摘要 + 逐项插件屏蔽开关 + 生效读数 + 说明。 */
		function AssistantSection(props) {
			var runtime = props && props.runtime;
			if (!runtime) return pph("div", { className: "hc-empty", key: "no-rt" }, "运行时不可用，无法读取助手模式配置（刷新页面重试）");
			var stS = React.useState(runtime.get());
			var st = stS[0], setSt = stS[1];
			React.useEffect(function () { return runtime.subscribe(function (next) { setSt(next); }); }, []);
			React.useEffect(function () { try { runtime.refresh(); } catch (e) { /* 读取失败由状态行显示 */ } }, []);
			if (!st.data) {
				var msg = st.phase === "error"
					? "读取失败（" + String((st.error && st.error.code) || "unknown") + "）"
					: "读取中…";
				return pph("div", { className: "hc-as", "data-hc-as": "1", "data-hc-as-phase": st.phase, key: "hc-as" }, [pph("div", { className: "hc-empty", key: "m" }, msg)]);
			}
			var data = st.data;
			var cfg = data.assistant || { enabled: true, allowed: [] };
			var plugins = Array.isArray(data.plugins) ? data.plugins : [];
			var summary = data.summary || {};
			var mapping = data.mapping || {};
			var guard = data.guard || null;
			var on = cfg.enabled === true;
			var masterSwitch = pph("button", {
				key: "master", type: "button", role: "switch", className: "hc-asw", "data-hc-as-master": "1",
				"aria-checked": on ? "true" : "false", "aria-label": "助手模式总开关（关闭后不做任何屏蔽）",
				disabled: st.busy === true,
				onClick: function () { if (st.busy) return; runtime.setEnabled(!on); }
			}, pph("i", null));
			var summaryText = on
				? "已开启 · 插件默认屏蔽 " + String(summary.blocked || 0) + " 个（" + String(summary.toolsBlocked || 0) + " 工具）· 已启用 " + String(summary.allowed || 0) + " 个 · MCP 默认屏蔽 " + String((data.mcp && data.mcp.summary && data.mcp.summary.blocked) || 0) + " 组 · 宿主工具固定屏蔽 " + String((data.host && data.host.toolCount) || 0) + " 个"
				: "已关闭 · 不做任何屏蔽（与标准会话工具面一致）";
			var rows = plugins.map(function (p) {
				if (!p) return null;
				var blocked = p.blocked !== false;
				var enabled = !blocked;
				var unsupported = p.supported !== true;
				var badge = unsupported
					? pph("span", { className: "hc-as-badge", "data-kind": "warn", key: "badge" }, "未纳入（无工具清单）")
					: (p.toolCount ? pph("span", { className: "hc-as-badge", "data-kind": "tools", key: "badge" }, "工具 " + String(p.toolCount)) : pph("span", { className: "hc-as-badge", key: "badge" }, "无宿主工具"));
				var stateBadge = unsupported
					? pph("span", { className: "hc-as-badge", "data-kind": "warn", key: "state" }, "固定屏蔽")
					: (enabled ? pph("span", { className: "hc-as-badge", "data-kind": "on", key: "state" }, "已启用") : pph("span", { className: "hc-as-badge", key: "state" }, "默认屏蔽"));
				var toolsLine = unsupported
					? "无工具清单：固定屏蔽，开关不可开启"
					: (p.tools && p.tools.length ? "包含工具：" + p.tools.join("、") : "该插件未注册宿主工具，屏蔽无实际效果");
				return pph("div", {
					className: "hc-as-row", key: "row-" + p.id, "data-hc-as-row": p.id,
					"data-hc-as-unsupported": unsupported ? "1" : "0", "data-hc-as-blocked": blocked ? "1" : "0", "data-hc-as-enabled": enabled ? "1" : "0"
				}, [
					pph("div", { className: "hc-as-rowmain", key: "m" }, [
						pph("div", { className: "hc-as-rowline", key: "l1" }, [
							pph("span", { className: "hc-as-name", key: "n" }, String(p.title || p.id) + " · " + String(p.id)),
							p.version ? pph("span", { className: "hc-as-ver", key: "v" }, "v" + String(p.version)) : null,
							badge, stateBadge
						]),
						p.description ? pph("div", { className: "hc-as-desc", key: "d" }, String(p.description)) : null,
						pph("div", { className: "hc-as-tools", key: "t" }, toolsLine)
					]),
					pph("button", {
						key: "sw", type: "button", role: "switch", className: "hc-asw", "data-hc-as-plugin": p.id,
						"aria-checked": !unsupported && enabled ? "true" : "false",
						"aria-label": unsupported ? String(p.id) + "（未纳入，固定屏蔽，不可开启）" : String(p.id) + "（打开＝在问答助手中启用）",
						disabled: st.busy === true || !on || unsupported,
						onClick: function () { if (st.busy || !on || unsupported) return; runtime.setBlocked(p.id, !blocked); }
					}, pph("i", null))
				]);
			});
			var mcp = (data.mcp && Array.isArray(data.mcp.groups)) ? data.mcp : { groups: [], summary: {} };
			var mcpRows = (mcp.groups || []).map(function (g) {
				if (!g) return null;
				var mcpBlocked = g.blocked !== false;
				var mcpEnabled = !mcpBlocked;
				var mcpTools = Array.isArray(g.tools) ? g.tools : [];
				var mcpToolsLine = mcpTools.length
					? "包含工具：" + mcpTools.slice(0, 6).join("、") + (mcpTools.length > 6 ? " 等 " + String(mcpTools.length) + " 个" : "")
					: "该分组当前无已注册工具";
				return pph("div", {
					className: "hc-as-row", key: "mcp-" + g.id, "data-hc-mcp-group": g.id,
					"data-hc-mcp-blocked": mcpBlocked ? "1" : "0", "data-hc-mcp-enabled": mcpEnabled ? "1" : "0"
				}, [
					pph("div", { className: "hc-as-rowmain", key: "m" }, [
						pph("div", { className: "hc-as-rowline", key: "l1" }, [
							pph("span", { className: "hc-as-name", key: "n" }, String(g.title || g.id) + " · " + String(g.id)),
							pph("span", { className: "hc-as-badge", "data-kind": "tools", key: "badge" }, "工具 " + String(g.toolCount || mcpTools.length)),
							mcpEnabled
								? pph("span", { className: "hc-as-badge", "data-kind": "on", key: "state" }, "已启用")
								: pph("span", { className: "hc-as-badge", key: "state" }, "默认屏蔽")
						]),
						pph("div", { className: "hc-as-tools", key: "t" }, mcpToolsLine)
					]),
					pph("button", {
						key: "sw", type: "button", role: "switch", className: "hc-asw", "data-hc-mcp-switch": g.id,
						"aria-checked": mcpEnabled ? "true" : "false",
						"aria-label": String(g.id) + "（打开＝在问答助手中启用该组 MCP 工具）",
						disabled: st.busy === true || !on,
						onClick: function () { if (st.busy || !on) return; runtime.setBlocked(g.id, !mcpBlocked); }
					}, pph("i", null))
				]);
			});
			var host = data.host && typeof data.host === "object" ? data.host : null;
			var hostRow = (host && (host.toolCount || 0) > 0) ? pph("div", {
				className: "hc-as-row", key: "host", "data-hc-host-row": "1", "data-hc-host-blocked": "1"
			}, [
				pph("div", { className: "hc-as-rowmain", key: "m" }, [
					pph("div", { className: "hc-as-rowline", key: "l1" }, [
						pph("span", { className: "hc-as-name", key: "n" }, String(host.title || "宿主内建工具")),
						pph("span", { className: "hc-as-badge", "data-kind": "tools", key: "badge" }, "工具 " + String(host.toolCount)),
						pph("span", { className: "hc-as-badge", "data-kind": "warn", key: "state" }, "固定屏蔽")
					]),
					pph("div", { className: "hc-as-tools", key: "t" }, "团队任务板、子 agent、任务队列、定时任务、目标、插件管理等；问答助手保留联网搜索/抓取、文件读写、查工作区/看图、bash(python/SVG)、present、改会话标题。")
				]),
				pph("button", {
					key: "sw", type: "button", role: "switch", className: "hc-asw", "data-hc-host-switch": "1",
					"aria-checked": "false", "aria-label": "宿主内建工具（固定屏蔽，不可开启）", disabled: true
				}, pph("i", null))
			]) : null;
			var mcpSection = mcpRows.length ? pph("div", { key: "mcp-sec" }, [
				pph("div", { className: "hc-as-d", key: "h", style: { marginTop: "4px" } }, "MCP 工具（非官方工具面，默认屏蔽；打开＝在问答助手中启用该组）"),
				pph("div", { className: "hc-as-list", key: "list", role: "group", "aria-label": "MCP 工具分组开关" }, mcpRows)
			]) : null;
			var hostSection = hostRow ? pph("div", { key: "host-sec" }, [
				pph("div", { className: "hc-as-d", key: "h", style: { marginTop: "4px" } }, "宿主内建工具（固定屏蔽）"),
				pph("div", { className: "hc-as-list", key: "list" }, [hostRow])
			]) : null;
			var guardLine = null;
			if (guard && typeof guard === "object") {
				guardLine = pph("div", { className: "hc-as-tools", key: "gl", "data-hc-as-guard": "1" },
					"预设作用域限制插件：" + (on ? "已生效屏蔽 " + String(guard.appliedCount || 0) + " 个工具" : "总开关关闭，未生效")
					+ (guard.at ? " · 最近应用 " + String(guard.at) : "")
					+ (guard.errors ? " · 错误 " + String(guard.errors) : ""));
			}
			var footText = on
				? "开关含义：打开＝在问答助手中启用该插件/该组 MCP 工具（默认全部关闭＝全部屏蔽）。白名单内只保留联网搜索、抓取、提问三个宿主工具；未纳入（无工具清单）的三方插件与宿主内建工具固定屏蔽。配置保存在宿主适配层 ui.json 的 assistant 键；修改后限制插件 2 秒内重算并对新回合/新会话生效，无需重启。工具名映射表生成于 " + String(mapping.generatedAt || "—") + "。"
				: "总开关已关闭：助手 preset 会话不额外屏蔽任何插件工具；逐项开关停用，重新开启后恢复原配置。";
			return pph("div", { className: "hc-as", "data-hc-as": "1", "data-hc-as-phase": "ready", key: "hc-as" }, [
				pph("div", { className: "hc-as-master", key: "master" }, [
					pph("div", { className: "hc-as-main", key: "m" }, [
						pph("div", { className: "hc-as-t", key: "t" }, "助手模式"),
						pph("div", { className: "hc-as-d", key: "d" }, "总开关打开后，问答助手保留联网搜索/抓取、阅读理解文件与查找工作区（含 read_image）、执行 python 或生成 SVG（bash）、展示文件（present）、改会话标题（session_rename）；插件工具与 MCP 工具默认整体屏蔽（打开行开关＝启用该组），团队任务板/子 agent/任务队列/定时/目标等宿主工具固定屏蔽。插件本体不卸载，标准 preset 会话不受影响；关闭总开关后本功能完全不动作。"),
						pph("div", { className: "hc-as-state", key: "s", "data-hc-as-state": "1", "data-on": on ? "1" : "0" }, summaryText)
					]),
					masterSwitch
				]),
				pph("div", { className: "hc-as-list", key: "list", role: "group", "aria-label": "非官方插件屏蔽开关" }, rows.length ? rows : [pph("div", { className: "hc-empty", key: "empty" }, "没有发现非官方插件（清单来源：" + String((data.catalog && data.catalog.source) || "unknown") + "）")]),
				hostSection,
				mcpSection,
				guardLine,
				pph("p", { className: "hc-as-foot", key: "foot", "data-hc-as-foot": "1" }, footText),
				st.error ? pph("div", { className: "hc-as-err", key: "err" }, "读取/保存失败（" + String(st.error.code) + "：" + String(st.error.message) + "）") : null
			]);
		}

		/* ═══ v0.1.45：页面顶部「左侧栏入口」汇总条 ═══
		   数据源 = 各插件登记的 sidebarEntry 描述（get/subscribe/set），本组件不代写任何插件配置。 */
		function makeSidebarEntryStrip(registry) {
			return function SidebarEntryStrip() {
				var tickState = React.useState(0);
				var tick = tickState[1];
				var busyState = React.useState(false);
				var busy = busyState[0], setBusy = busyState[1];
				var errState = React.useState("");
				var err = errState[0], setErr = errState[1];
				React.useEffect(function () {
					var offs = new Map();
					/* 有些插件 store 只在页面打开时才拉 ui.get ⇒ 汇总条挂载后主动催载一次（最多三次），未知态不会一直停在「读取中」。 */
					var primeTimers = [];
					function prime() {
						var list = [];
						try { list = registry ? registry.list() : []; } catch (e) { list = []; }
						list.forEach(function (d) {
							var v;
							try { v = d.get(); } catch (e) { v = undefined; }
							if (typeof v === "boolean" || typeof d.load !== "function") return;
							try { Promise.resolve(d.load()).then(function () { tick(function (n) { return n + 1; }); }, function () {}); } catch (e) { /* 单个插件催载失败不影响其它 */ }
						});
					}
					function resub() {
						var list = [];
						try { list = registry ? registry.list() : []; } catch (e) { list = []; }
						var alive = new Set(list.map(function (d) { return d.id; }));
						offs.forEach(function (off, id) { if (!alive.has(id)) { try { off(); } catch (e) {} offs.delete(id); } });
						list.forEach(function (d) {
							if (offs.has(d.id) || typeof d.subscribe !== "function") return;
							try {
								var off = d.subscribe(function () { tick(function (n) { return n + 1; }); });
								if (typeof off === "function") offs.set(d.id, off);
							} catch (e) { /* 单个插件订阅失败不影响其它 */ }
						});
					}
					resub();
					prime();
					primeTimers.push(setTimeout(prime, 1200), setTimeout(prime, 3000));
					var offReg = registry && typeof registry.subscribe === "function" ? registry.subscribe(function () { resub(); prime(); tick(function (n) { return n + 1; }); }) : null;
					return function () {
						try { if (typeof offReg === "function") offReg(); } catch (e) {}
						primeTimers.forEach(function (t) { clearTimeout(t); });
						offs.forEach(function (off) { try { off(); } catch (e) {} });
					};
				}, []);
				var entries = [];
				try { entries = registry ? registry.list() : []; } catch (e) { entries = []; }
				var states = entries.map(function (d) { try { return d.get(); } catch (e) { return undefined; } });
				var known = states.filter(function (v) { return typeof v === "boolean"; });
				var onCount = known.filter(function (v) { return v === true; }).length;
				var total = entries.length;
				var allOn = total > 0 && known.length === total && onCount === total;
				var anyOn = onCount > 0;
				function applyOne(d, on) {
					try { return Promise.resolve(d.set(on)); } catch (e) { return Promise.reject(e); }
				}
				function toggleOne(d, cur) {
					if (busy) return;
					setBusy(true);
					setErr("");
					applyOne(d, !cur).then(function (res) {
						setBusy(false);
						if (res && res.ok === false) setErr("保存失败：" + String((res.error && res.error.message) || (res.error && res.error.code) || "未知错误"));
						tick(function (n) { return n + 1; });
					}, function (e2) {
						setBusy(false);
						setErr("保存失败：" + String((e2 && e2.message) || e2));
					});
				}
				function toggleAll() {
					if (busy) return;
					var target = !allOn;
					var list = entries.filter(function (d, i) { return typeof states[i] === "boolean"; });
					if (!list.length) return;
					setBusy(true);
					setErr("");
					var fails = 0;
					var chain = Promise.resolve();
					list.forEach(function (d) {
						chain = chain.then(function () {
							return applyOne(d, target).then(function (res) {
								if (res && res.ok === false) fails += 1;
							}, function () { fails += 1; });
						});
					});
					chain.then(function () {
						setBusy(false);
						if (fails) setErr("有 " + String(fails) + " 个插件保存失败，其余已" + (target ? "打开" : "关闭"));
						tick(function (n) { return n + 1; });
					});
				}
				var pills = entries.map(function (d, i) {
					var v = states[i];
					var on = v === true;
					var unknown = typeof v !== "boolean";
					return pph("button", {
						key: "pill-" + d.id,
						type: "button",
						role: "switch",
						className: "hc-sbe-pill",
						"aria-checked": on ? "true" : "false",
						"aria-label": (d.label || d.id) + "：在左侧栏显示入口",
						title: (d.label || d.id) + (unknown ? "：读取中…" : on ? "：显示中，点按收进「更多」菜单" : "：已收进「更多」菜单，点按显示"),
						"data-pp-host-entry": d.id,
						"data-on": on ? "1" : "0",
						"data-unknown": unknown ? "1" : "0",
						disabled: busy || unknown,
						onClick: function () { toggleOne(d, on); }
					}, [
						pph("span", { className: "hc-sbe-dot", key: "d", "aria-hidden": "true" }),
						pph("span", { key: "l" }, String(d.label || d.id))
					]);
				});
				var masterLabel = busy ? "保存中…" : allOn ? "全部隐藏" : "全部显示";
				return pph("div", { className: "hc-sbe", "data-hc-sidebar-entries": "1", key: "hc-sbe" }, [
					pph("div", { className: "hc-sbe-head", key: "h" }, [
						pph("span", { className: "hc-sbe-t", key: "t" }, "左侧栏入口"),
						pph("button", {
							key: "m", type: "button", role: "switch", className: "hc-sbe-master" + (anyOn && !allOn ? " mixed" : ""),
							"aria-checked": allOn ? "true" : "false",
							"aria-label": "汇总开关：一键" + (allOn ? "隐藏" : "显示") + "全部插件的左侧栏入口",
							title: "汇总开关直接改每个插件自己的设置：" + (allOn ? "全部隐藏" : "全部显示"),
							disabled: busy || !entries.length,
							"data-on": allOn ? "1" : "0",
							onClick: toggleAll
						}, [
							pph("span", { className: "hc-sbe-master-l", key: "l" }, masterLabel),
							pph("span", { className: "hc-sbe-master-sw", key: "s", "aria-hidden": "true" })
						]),
						pph("span", { className: "hc-sbe-hint", key: "x" }, "汇总开关一键改全部；单颗只改这一个插件（关掉的收进左侧栏「更多」菜单）"),
						pph("span", { className: "hc-sbe-meta", key: "n" }, "已显示 " + String(onCount) + " / " + String(total))
					]),
					pills.length ? pph("div", { className: "hc-sbe-pills", key: "p", role: "group", "aria-label": "插件左侧栏入口" }, pills)
						: pph("div", { className: "hc-sbe-empty", key: "e" }, "未发现已登记的插件入口开关（各插件客户端未加载，或本包版本早于各插件）"),
					err ? pph("div", { className: "hc-sbe-err", key: "err", role: "alert" }, err) : null
				]);
			};
		}
		function makePanelPage(runtime, EntryCard, EntrySwitch, Icon, assistantRuntime, sidebarEntryStrip) {
			return function PanelPage(props) {
				var t = runtime.t;
				var tabS = React.useState("config");
				var tab = tabS[0], setTab = tabS[1];
				var tabBtn = function (key, label) {
					return pph("button", {
						type: "button", role: "tab", key: "tab-" + key,
						className: "cfg-tab", "data-hc-page-tab": key,
						"aria-selected": tab === key ? "true" : "false",
						onClick: function () { setTab(key); }
					}, label);
				};
				var tabbar = pph("div", { className: "cfg-tabs", role: "tablist", "data-hc-page-tabs": "1", key: "tabs" }, [
					tabBtn("config", "适配开关"),
					tabBtn("list", "已接入插件")
				]);
				var body;
				if (tab === "config") {
					body = pph("div", { className: "dsh-pp-body hc-page-config", "data-hc-page-pane": "config", key: "b" }, [
						pph(FeaturesSection, { runtime: runtime, key: "features" }),
						pph(SurfaceAlphaSection, { key: "alpha" }),
						pph("p", { className: "cfg-hint hc-as-foot", key: "moved", "data-hc-tools-moved": "preset-studio" }, "工具与插件开关已移到「预设工作室」：选中预设 → 工具页，按标签开关（实时生效，无需重启）。宿主适配层不再提供助手模式。")
					]);
				} else {
					body = pph("div", { className: "dsh-pp-body", "data-hc-page-pane": "list", key: "b" }, [
						pph(HostCompatListSection, { key: "hc-list" })
					]);
				}
				return pph("div", { className: "dsh-pp-page", "data-pp-page": "@ericality/dsh-host-compat" }, [
					pph("div", { className: "dsh-pp-inner", key: "in" }, [
						pph("div", { className: "dsh-pp-head", key: "hh" }, [
							pph("span", { className: "dsh-pp-ico", key: "i" }, pph(Icon, { size: 22 })),
							pph("div", { className: "dsh-pp-headtext", key: "tx" }, [
								pph("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
								pph("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
							])
						]),
						sidebarEntryStrip ? pph(sidebarEntryStrip, { key: "hc-sbe" }) : null,
						tabbar,
						body
					])
				]);
			};
		}
		/** 入口显隐同步：开 ⇒ panellist 行；关 ⇒ 注销侧栏行并在「更多」菜单注入一行（main 常驻）。 */
		function syncSidebarEntry(ctx, runtime, opts) {
			var offPanel = null, offMenu = null;
			function apply() {
				var on = runtime.get().ui.sidebarEntry === true;
				if (on && !offPanel) {
					offPanel = ctx.slots.inject("sidebar.panellist", function () {
						return ctx.slots.register({ name: "sidebar.panellist", id: opts.id, order: opts.order, locale: opts.ns, label: function () { return runtime.t("page.title"); } }, opts.icon);
					});
				} else if (!on && offPanel) { offPanel(); offPanel = null; }
				if (!on && !offMenu) {
					offMenu = ctx.slots.inject("sidebar.panellist.actions", function () {
						return ctx.slots.register({ name: "sidebar.panellist.actions", id: opts.id, order: (opts.order || 0) - 100, locale: opts.ns, inject: function () { return { panelId: opts.id }; } }, opts.menuRow);
					});
				} else if (on && offMenu) { offMenu(); offMenu = null; }
			}
			apply();
			ctx.effect(function () { return runtime.subscribe(apply); }, "ui-host-compat: sidebar entry sync");
		}
		/** 「更多」菜单行：点开 ⇒ onOpen(panelId)。 */
				/** 隐藏入口收起在「更多」菜单时，宿主的 sidebar.onOpen 只认已注册 panellist 的 id（未注册 ⇒ 静默无操作）⇒ 直接走 layout 服务切换 main 面板。 */
		function openPanelViaLayout(ctx, id) {
			if (!id) return false;
			try {
				var layout = ctx && ctx.layout;
				if (!layout && ctx && typeof ctx.get === "function") { try { layout = ctx.get("layout", false); } catch (e) { layout = null; } }
				if (layout && typeof layout.selectPanel === "function") { layout.selectPanel(id); return true; }
			} catch (e) { /* 回落宿主 onOpen */ }
			return false;
		}
		function makeEntryMenuRow(IconComp, ctx) {
			return function EntryMenuRow(props) {
				var t = props.t;
				var primitives = null;
				try { primitives = require("@deepseek-ai/dsh-client-ui-primitives"); } catch (e) { primitives = null; }
				if (primitives && primitives.MenuItemButton) {
					return pph(primitives.MenuItemButton, {
						icon: pph(IconComp, { size: 16 }),
						onSelect: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} }
					}, t("entry.menu"));
				}
				return pph("button", { type: "button", className: "dsh-pp-menu-row", onClick: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} } }, [
					pph("span", { key: "i", className: "dsh-pp-ico" }, pph(IconComp, { size: 16 })),
					pph("span", { key: "l" }, t("entry.menu"))
				]);
			};
		}
		// ── 左栏常驻入口与统一页壳结束 ──
		// ---------- 注册 ----------

		/** 运行时服务注入（client 插件契约）: slots = 槽位注册; connection = 浏览器端通用已认证 RPC; locale = 卡文案命名空间 */
		var inject = ["slots", "connection", "locale", "layout"];

		function apply(ctx) {
			// ① **必须最先记录 ctx**：`hostCompatRpc()` 靠它惰性取 connection 服务
			//    （漏掉这行 ⇒ 卡片恒「读取失败」且 dismiss 零请求；2026-09-13 E 线真点击回归点）
			pluginCtx = ctx;
			// ★契约 §4.11：向宿主 ctx **提供**客户端面服务 `hostScroll`（消费方 `ctx.get("hostScroll", false)`；
			//   提供失败/不可用 ⇒ 消费方**如实降级**：只丢补滚、卡片照常渲染（禁 legacy 直连兜底）。
			try { ctx.provide && ctx.provide("hostScroll", hostScrollService); } catch (e) { /* 提供面不可用 ⇒ 消费方降级 */ }
			// 左栏常驻入口与页壳装配（2026-11-27 插件统一优化 d.3）
			var entryRuntime = createEntryRuntime(ctx, function (key) { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } });
			installAnchorFix(entryRuntime);
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-host-compat: panel dictionaries");
			injectPageCss();
			try { surfaceAlphaStart(); } catch (e) { /* 透明度运行时不可用 ⇒ 内核默认值兜底 */ }
			var EntrySwitchComp = makeEntrySwitch(entryRuntime);
			// ★0.1.17（B 线）：助手模式配置 runtime（只走本插件自有端点 assistant.get / assistant.set）
			var assistantRuntime = createAssistantRuntime(ctx);
			// ★v0.1.45 入口开关归位：汇总条数据源（登记表 + 各消费包已登记项）
			// ★v0.1.46：宿主层在线标记 —— 该属性存在时，各插件页/详情段自己的入口行由本包 CSS 统一隐藏（唯一配置面＝本页顶部汇总条）；没装本包则无此属性，各插件第一屏自己的开关照常显示（降级）。
			try { document.documentElement.setAttribute("data-hc-sidebar-entries", "1"); } catch (e) { /* 非浏览器环境忽略 */ }
			var sidebarEntryRegistry = ensureSidebarEntryRegistry();
			try {
				var pendingEntries = (typeof window !== "undefined" && Array.isArray(window[SIDEBAR_ENTRIES_PENDING_KEY])) ? window[SIDEBAR_ENTRIES_PENDING_KEY] : [];
				window[SIDEBAR_ENTRIES_PENDING_KEY] = [];
				pendingEntries.forEach(function (d) { try { if (sidebarEntryRegistry) sidebarEntryRegistry.register(d); } catch (e) {} });
			} catch (e) { /* 补登记失败 ⇒ 对应插件页自己的开关仍可用 */ }
			try {
				var offOwnEntry = sidebarEntryRegistry ? sidebarEntryRegistry.register({
					id: PKG, label: "宿主适配层", order: PANEL_ORDER,
					get: function () { return entryRuntime.get().ui.sidebarEntry === true; },
					subscribe: function (cb) { return entryRuntime.subscribe(cb); },
					set: function (on) { return entryRuntime.save({ sidebarEntry: on }); }
				}) : null;
				if (typeof offOwnEntry === "function") ctx.effect(function () { return offOwnEntry; }, "ui-host-compat: sidebar entry registry");
			} catch (e) { /* 登记失败 ⇒ 页面内自己的开关仍可用 */ }
			var sidebarEntryStrip = makeSidebarEntryStrip(sidebarEntryRegistry);
			var thisPage = makePanelPage(entryRuntime, null, EntrySwitchComp, HOST_COMPAT_ICON, assistantRuntime, sidebarEntryStrip);
			syncSidebarEntry(ctx, entryRuntime, { id: PANEL_ID, order: PANEL_ORDER, ns: PANEL_NS, icon: HOST_COMPAT_ICON, menuRow: makeEntryMenuRow(HOST_COMPAT_ICON, ctx) });
			ctx.slots.inject("main", function () {
				return ctx.slots.register({ name: "main", key: PANEL_ID, locale: PANEL_NS, 				inject: function () { return { pageT: entryRuntime.t, entryT: entryRuntime.t }; } }, thisPage);
			});
			injectCss();
			try {
				ctx.effect(function () { return ctx.locale.register(NS, { zh: {}, en: {} }); }, "ui-host-compat: settings card dictionaries");
			} catch (e) { /* locale 不可用: 卡文案为中文硬编码, 不影响功能 */ }

			// 1) 诊断信息挂到插件详情页（plugins.detail.section，取代旧「设置 > 本地插件」卡）
			try {
				ctx.slots.inject("plugins.detail.section", function () {
					return ctx.slots.register({
						name: "plugins.detail.section",
						id: "host-compat",
						locale: NS,
						inject: function () { return { runtime: entryRuntime }; }
					}, HostCompatDetailSection);
				});
			} catch (e) { /* 槽不可用: 静默降级（不崩不空白, 其它入口不受影响） */ }

			// 2) 0.4 原生槽：bundle 设置 tab 注入「宿主适配层」段（左侧栏入口开关 + 适配状态 + 打开宿主适配层）
			//    0.3 无此槽 ⇒ inject 抛错/未声明被 try 吞掉，行为不变；后端 bundle.settings 仅由 0.4 渲染。
			try {
				if (sidebarEntryRegistry) {
					ctx.slots.inject("plugins.bundle.settings", function () {
						return ctx.slots.register({
							name: "plugins.bundle.settings",
							id: "host-compat-settings",
							order: 80,
							inject: function () { return { registry: sidebarEntryRegistry, runtime: entryRuntime }; }
						}, HostCompatBundleSettings);
					});
				}
			} catch (e) { /* 0.3 无此槽: 静默跳过 */ }

			// 3) 0.4 原生槽：详情页标题旁适配状态徽标（0.3 无此槽 ⇒ 静默跳过）
			try {
				ctx.slots.inject("plugins.detail.badge", function () {
					return ctx.slots.register({
						name: "plugins.detail.badge",
						id: "host-compat-badge",
						order: 80,
						inject: function () { return {}; }
					}, HostCompatDetailBadge);
				});
			} catch (e) { /* 0.3 无此槽: 静默跳过 */ }
		}

		exports.inject = inject;
		exports.apply = apply;

		// 离线自测专用导出（仅 window.__DSH_SMOKE__ 置位时; 生产浏览器不置位不启用）
		if (typeof window !== "undefined" && window.__DSH_SMOKE__) {
			exports.__test = {
				/* ★0.1.12：清单区（渲染与纯函数；供离线 harness 真渲染对撞，不构成真机旁路） */
				HostCompatListSection: HostCompatListSection,
				/* ★0.1.50：详情段隔离（外层判定 + 内层渲染；离线 harness 真渲染对撞用，生产无旁路） */
				HostCompatDetailSection: HostCompatDetailSection,
				HostCompatDetailSectionInner: HostCompatDetailSectionInner,
				isHostCompatSubject: isHostCompatSubject,
				/* ★0.1.17（B 线）：助手模式 pane 与 runtime 桩（离线 harness 真渲染用；生产无旁路） */
				AssistantSection: AssistantSection,
				createAssistantRuntime: createAssistantRuntime,
				listSummary: listSummary,
				surfaceAlpha: surfaceAlphaApi(),
				listFilter: listFilter,
				listMatches: listMatches,
				kindOf: kindOf,
				LIST_FILTERS: LIST_FILTERS,
				refreshStatus: refreshStatus,
				interpretStatus: interpretStatus,
				fmtProbedAt: fmtProbedAt,
				hintText: hintText,
				hostScroll: function () { return hostScrollService; },
				hsProbe: hsProbe,
				worstState: worstState,
				stateOfStore: function () { return store; },
				/** 仅离线自测用: 复位共享态（生产路径不会调用） */
				resetStore: function () {
					patch({ phase: "idle", status: null, error: null, dismiss: "idle", dismissErr: null, started: false });
				},
				/** ⚠️ 已故意**不提供** `setCtx` 旁路：真机入口只有 `apply(ctx)`（2026-09-13 E 线回归点），
				 *  离线自测也必须先 `exports.apply(ctx)` ⇒ 不可能再出现"只经旁路可达"的断链。 */
				loadStatus: loadStatus,
				CARD_KEY: CARD_KEY,
				CHANNEL: CHANNEL
			};
		}
		return module.exports;
	}
});
