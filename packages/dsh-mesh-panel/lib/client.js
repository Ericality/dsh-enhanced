window.__ModuleLoader__.load({
	id: "@ericality/dsh-mesh-panel",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var h = React.createElement;

		// 构建时写入的客户端版本（服务端版本在 view.version 里；两者一起显示，升级没落地时一眼可见）。
		var CLIENT_VERSION = "0.6.0";
		var PANEL_ID = "mesh-panel";
		var EMPTY_FORM = { host: "", port: "", protocol: "auto", label: "", peerId: "", controlBase: "", viewUrl: "", advanced: false };
		var ERR_TEXT = { "fingerprint-mismatch": "证书指纹不符，已拒绝连接（不降级明文）", "no-pin": "未钉住对端证书指纹，请先点“生成配对码”并核对指纹", "pin-corrupt": "本机保存的指纹与证书不一致，请重新配对", "insecure-transport": "对端已钉住 https 指纹，拒绝明文连接", "rate-limited": "配对尝试过于频繁，请 1 分钟后再试", "code-locked": "该配对码错误次数过多，已作废，请重新生成", "unknown-code": "配对码不存在", "code-used": "配对码已使用", "code-expired": "配对码已过期", "busy": "请求过多，请稍后再试", "token-rejected": "对端不认旧 token（401），已拒绝强制信任；请重新配对", "no-old-pin": "本机没有旧指纹，强制信任不适用；请重新配对", "not-https": "明文 http 节点没有证书可信任", "authorization-invalid": "授权无效（401），需重新配对", "address-unavailable": "对端地址不可用，请补地址" };
		var DEFAULT_PORT = "8470";

		function MeshIcon(props) {
			var size = props && props.size ? props.size : 18;
			return h(
				"svg",
				{ width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#0a7d86,#0ca3af)", "aria-hidden": "true" },
				h("path", { transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z" }),
				h("g", { transform: "translate(11.35 1.15) scale(0.88)" }, [
					h("circle", { key: "c", cx: "6.3", cy: "6.2", r: "1.72" }),
					h("path", { key: "a1", d: "M 3.7 7.7 A 3 3 0 1 1 8.9 7.7", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" }),
					h("path", { key: "a2", d: "M 1.8 8.59 A 5.1 5.1 0 1 1 10.8 8.59", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" })
				])
			);
		}

		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约；自持 ui 状态） ──
		var ppr = (typeof react !== "undefined" ? react : React);
		var pph = ppr.createElement;
		var PP_PANEL_ID = "mesh-panel";
		var PP_PANEL_ORDER = 25;
		var PANEL_NS = "ui-mesh-panel";
		var PANEL_DICT = {
			zh: { "page.title": "多端互联", "page.sub": "多台设备配对成只读互联面板", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段或本页重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "多端互联" },
			en: { "page.title": "Mesh panel", "page.sub": "Pair devices into a read-only mesh panel", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section or this page. Hidden entries move into the sidebar More menu", "entry.menu": "Mesh panel" }
		};
		var PP_CSS = [
			".dsh-pp-page{box-sizing:border-box;height:100%;overflow-y:auto;padding:28px clamp(20px,4vw,48px) 48px;color:var(--dsw-alias-label-primary)}",
			"[data-pp-page=\"@ericality/dsh-mesh-panel\"],[data-pp-entry=\"@ericality/dsh-mesh-panel\"]{--pp-accent:light-dark(#0a7d86,#0ca3af)}",
			".dsh-pp-inner{max-width:960px;margin:0 auto;min-width:0}",
			".dsh-pp-head{display:flex;align-items:center;gap:12px}",
			".dsh-pp-ico{width:22px;height:22px;flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-primary)}",
			".dsh-pp-headtext{min-width:0}",
			".dsh-pp-title{font-size:18px;font-weight:500;line-height:26px}",
			".dsh-pp-sub{color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:18px;margin-top:2px}",
			".dsh-pp-body{margin-top:16px;min-width:0}",
			".dsh-pp-entry{display:flex;align-items:center;gap:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:12px 14px;margin:0 0 14px}",
			".dsh-pp-entry-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
			".dsh-pp-entry-title{font-size:13px;font-weight:500;line-height:20px}",
			".dsh-pp-entry-desc{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}",
			".dsh-pp-sw{position:relative;flex:none;width:38px;height:21px;border-radius:11px;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.16));background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#81858c) 32%,transparent);cursor:pointer;transition:background .15s,border-color .15s;padding:0}",
			".dsh-pp-sw:after{content:\"\";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-secondary,#61666b);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
			".dsh-pp-sw[aria-checked=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff))) 68%,transparent)}",
			".dsh-pp-sw[aria-checked=\"true\"]:after{left:19px;background:light-dark(#fff,#151517)}",
			".dsh-pp-sw:disabled{opacity:.55;cursor:default}",
			"@media (max-width:480px){.dsh-pp-page{padding:16px 14px 32px}}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-mesh-panel")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-mesh-panel";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		/** 入口状态 runtime：只走本插件自有 channel 的 ui.get/ui.set（不耦合各包 store）。 */
		function createEntryRuntime(ctx, tPage) {
			var state = { ui: { sidebarEntry: true } };
			var subs = new Set();
			function emit() { subs.forEach(function (fn) { try { fn(state); } catch (e) {} }); }
			function setUi(ui) { state = { ui: ui }; emit(); }
			function call(method, payload) {
				var conn = null;
				try { conn = ctx.get("connection"); } catch (e) { conn = null; }
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function") return Promise.resolve({ ok: false, error: { code: "unavailable" } });
				var callApi = function () { return rpc.call("/api", "mesh-panel" + "/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/mesh-panel", method, payload || {}); };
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
						if (res && res.ok && res.value && res.value.ui) setUi({ sidebarEntry: res.value.ui.sidebarEntry === true });
						return res;
					});
				},
				refresh: function () {
					return call("ui.get", {}).then(function (res) {
						if (res && res.ok && res.value && res.value.ui) setUi({ sidebarEntry: res.value.ui.sidebarEntry === true });
						return res;
					});
				}
			};
			runtime.refresh();
			return runtime;
		}
		function makeEntrySwitch(runtime) {
			return function EntrySwitch() {
				var uiS = ppr.useState(runtime.get().ui.sidebarEntry === true);
				var on = uiS[0], setOn = uiS[1];
				var busyS = ppr.useState(false);
				var busy = busyS[0], setBusy = busyS[1];
				ppr.useEffect(function () { return runtime.subscribe(function (state) { setOn(state.ui.sidebarEntry === true); }); }, []);
				var t = runtime.t;
				function toggle() {
					if (busy) return;
					setBusy(true);
					Promise.resolve(runtime.save({ sidebarEntry: !on })).then(function () { setBusy(false); }, function () { setBusy(false); });
				}
				return pph("div", { className: "dsh-pp-entry", "data-pp-entry": "@ericality/dsh-mesh-panel", "data-on": on ? "1" : "0" }, [
					pph("div", { className: "dsh-pp-entry-main", key: "m" }, [
						pph("div", { className: "dsh-pp-entry-title", key: "t" }, t("entry.label")),
						pph("div", { className: "dsh-pp-entry-desc", key: "d" }, t("entry.desc"))
					]),
					pph("button", { key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false", "aria-label": t("entry.label"), className: "dsh-pp-sw", "data-pp-switch": "sidebar-entry", disabled: busy, onClick: toggle })
				]);
			};
		}
		function makeSwitchWrap(Comp, SwitchComp) {
			return function SwitchWrapped(props) { return [pph(SwitchComp, { key: "entry" }), pph(Comp, Object.assign({}, props, { key: "body" }))]; };
		}
		function makeEntryCard(runtime, Card, SwitchComp) {
			return function EntryCard(props) { return [pph(SwitchComp, { key: "entry" }), pph(Card, Object.assign({}, props, { key: "card" }))]; };
		}
		function makePanelPage(runtime, EntryCard, Icon) {
			return function PanelPage(props) {
				var t = runtime.t;
				return pph("div", { className: "dsh-pp-page", "data-pp-page": "@ericality/dsh-mesh-panel" }, [
					pph("div", { className: "dsh-pp-inner", key: "in" }, [
						pph("div", { className: "dsh-pp-head", key: "hh" }, [
							pph("span", { className: "dsh-pp-ico", key: "i" }, pph(Icon, { size: 22 })),
							pph("div", { className: "dsh-pp-headtext", key: "tx" }, [
								pph("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
								pph("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
							])
						]),
						pph("div", { className: "dsh-pp-body", key: "b" }, pph(EntryCard, props))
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
			ctx.effect(function () { return runtime.subscribe(apply); }, "ui-mesh: sidebar entry sync");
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
				var t = function (key) { try { var v = typeof props.t === "function" ? props.t(key) : null; if (v && v !== key) return v; } catch (e) { /* 回落 */ } return (PANEL_DICT.zh && PANEL_DICT.zh[key]) || key; };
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
		function apply(ctx) {
			var connection = ctx.get("connection");

			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, status: 0, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				try {
					return Promise.resolve(rpc.call("/api", "mesh-panel/" + endpoint, payload || {})).then(function (res) {
						if (res && res.ok) return { ok: true, value: res.value || {} };
						var err = (res && res.error) || { code: "transport", message: "no response" };
						var status = (err.details && err.details.status) || 0;
						return { ok: false, status: status, error: err };
					}).catch(function (err) {
						return { ok: false, status: 0, error: { code: "transport", message: String((err && err.message) || err) } };
					});
				} catch (err) {
					return Promise.resolve({ ok: false, status: 0, error: { code: "transport", message: String((err && err.message) || err) } });
				}
			}

			function errText(res) {
				if (!res) return "no-response";
				if (res.error && res.error.code && ERR_TEXT[res.error.code]) {
					var extra = res.error.details && res.error.details.actual ? "（实际前缀 " + String(res.error.details.actual).slice(0, 11).toUpperCase() + "…）" : "";
					return ERR_TEXT[res.error.code] + extra;
				}
				if (res.error && (res.error.message || res.error.code)) return String(res.error.message || res.error.code);
				return "HTTP " + String(res.status || "?");
			}
			function copyObject(prev) {
				var next = {};
				for (var k in prev) if (Object.prototype.hasOwnProperty.call(prev, k)) next[k] = prev[k];
				return next;
			}

			function MeshPanel() {
				var viewS = ppr.useState(null);
				var view = viewS[0];
				var setView = viewS[1];
				var errS = ppr.useState("");
				var err = errS[0];
				var setErr = errS[1];
				var msgS = ppr.useState("");
				var msg = msgS[0];
				var setMsg = msgS[1];
				var busyS = ppr.useState(false);
				var busy = busyS[0];
				var setBusy = busyS[1];
				var addS = ppr.useState(false);
				var showAdd = addS[0];
				var setShowAdd = addS[1];
				var formS = ppr.useState(EMPTY_FORM);
				var form = formS[0];
				var setForm = formS[1];
				var codesS = ppr.useState({});
				var codes = codesS[0];
				var setCodes = codesS[1];
				var inputsS = ppr.useState({});
				var inputs = inputsS[0];
				var setInputs = inputsS[1];
				var searchS = ppr.useState("");
				var search = searchS[0];
				var setSearch = searchS[1];
				var sortS = ppr.useState("name");
				var sort = sortS[0];
				var setSort = sortS[1];
				var selS = ppr.useState({});
				var sel = selS[0];
				var setSel = selS[1];
				var renameS = ppr.useState("");
				var renameId = renameS[0];
				var setRenameId = renameS[1];
				var renameDraftS = ppr.useState("");
				var renameDraft = renameDraftS[0];
				var setRenameDraft = renameDraftS[1];
				var cfgS = ppr.useState({ port: "", bind: "127.0.0.1", protocol: "https", maxConcurrency: "32", autoApprove: false, guiPort: "0", publicBase: "" });
				var cfg = cfgS[0];
				var setCfg = cfgS[1];
				var dirtyRef = React.useRef(false);
				var lanCfgS = ppr.useState({ enabled: false, qrTtlSec: "60", sessionTtlSec: "28800", neverExpire: false, maxSessions: "5", hostOverride: "" });
				var lanCfg = lanCfgS[0], setLanCfg = lanCfgS[1];
				var lanDirty = React.useRef(false);
				var lanQrS = ppr.useState(null);
				var lanQr = lanQrS[0], setLanQr = lanQrS[1];
				var lanBusyS = ppr.useState(false);
				var lanBusy = lanBusyS[0], setLanBusy = lanBusyS[1];
				var lanMsgS = ppr.useState("");
				var lanMsg = lanMsgS[0], setLanMsg = lanMsgS[1];
				var lanQrShown = React.useRef(false);
				var trustS = ppr.useState({});
				var trust = trustS[0];
				var setTrust = trustS[1];
				var trustTried = React.useRef({});
				var addrS = ppr.useState({ id: "", host: "", port: "", protocol: "https", source: "manual" });
				var addrEdit = addrS[0];
				var setAddrEdit = addrS[1];
				var logsS = ppr.useState({});
				var logs = logsS[0];
				var setLogs = logsS[1];
				var logsBusyS = ppr.useState({});
				var logsBusy = logsBusyS[0];
				var setLogsBusy = logsBusyS[1];
				var fallbackS = ppr.useState(null);
				var fallbackState = fallbackS[0];
				var setFallbackState = fallbackS[1];
				var openStateS = ppr.useState("");
				var openState = openStateS[0];
				var setOpenState = openStateS[1];
				var embedS = ppr.useState(null);
				var embedState = embedS[0];
				var setEmbedState = embedS[1];

				var refresh = React.useCallback(function () {
					return call("get", {}).then(function (res) {
						if (res && res.ok) setView(res.value || {});
						else setErr("插件未就绪（" + errText(res) + "）");
					});
				}, []);

				ppr.useEffect(function () { refresh(); }, [refresh]);
				ppr.useEffect(function () {
					var timer = setInterval(function () { refresh(); }, 5000);
					return function () { clearInterval(timer); };
				}, [refresh]);
				var savedSig = view && view.settings && view.settings.saved ? JSON.stringify(view.settings.saved) : "";
				ppr.useEffect(function () {
					if (view && view.settings && view.settings.saved && !dirtyRef.current) {
						setCfg({ port: String(view.settings.saved.port), bind: view.settings.saved.bind, protocol: view.settings.saved.protocol, maxConcurrency: String(view.settings.saved.maxConcurrency || 32), autoApprove: Boolean(view.settings.saved.autoApprove), guiPort: String(view.settings.saved.guiPort || 0), publicBase: String(view.settings.saved.publicBase || "") });
					}
				}, [savedSig]);
				var lanSig = view && view.lan && view.lan.settings ? JSON.stringify(view.lan.settings) + "|" + String(view.lan.enabled) : "";
				ppr.useEffect(function () {
					if (view && view.lan && view.lan.settings && !lanDirty.current) {
						var s2 = view.lan.settings;
						setLanCfg({ enabled: Boolean(view.lan.enabled), qrTtlSec: String(s2.qrTtlSec), sessionTtlSec: String(s2.sessionTtlSec), neverExpire: Boolean(s2.neverExpire), maxSessions: String(s2.maxSessions), hostOverride: String(s2.hostOverride || "") });
					}
				}, [lanSig]);
				ppr.useEffect(function () {
					var enabled = Boolean(view && view.lan && view.lan.enabled);
					if (!enabled) return undefined;
					var timer = setInterval(function () {
						if (!lanQrShown.current) return;
						call("lan.qr", {}).then(function (res) { if (res && res.ok && res.value) setLanQr(res.value); }, function () {});
					}, 55000);
					return function () { clearInterval(timer); };
				}, [Boolean(view && view.lan && view.lan.enabled)]);
				ppr.useEffect(function () {
					var id = "mesh-panel-responsive";
					if (document.getElementById(id)) return;
					var tag = document.createElement("style");
					tag.id = id;
					tag.textContent = "@media (max-width:480px){[data-mesh-panel]{padding:10px 12px!important}[data-mesh-node]{min-width:0!important;flex:1 1 100%!important}[data-mesh-card-grid]{display:block!important}[data-mesh-toolbar] input,[data-mesh-toolbar] select{flex:1 1 100%!important;min-width:0!important;width:100%!important;box-sizing:border-box}[data-mesh-toolbar] button{flex:1 1 auto}[data-mesh-settings] input,[data-mesh-settings] select{width:100%!important;box-sizing:border-box}[data-mesh-node] input,[data-mesh-node] button{max-width:100%}}";
					try { document.head.appendChild(tag); } catch (e) {}
				}, []);

				var nodes = (view && view.nodes) || [];
				var pending = (view && view.pending) || [];
				var selfInfo = view && view.self;
				var listener = view && view.listener;
				var compat = view && view.compat;

				var pollPending = React.useCallback(function () {
					var waiting = nodes.filter(function (n) { return n.pending; });
					if (!waiting.length) return;
					waiting.forEach(function (n) {
						call("pair-status", { nodeId: n.id }).then(function (res) {
							if (res && res.ok) {
								var st = res.value && res.value.status;
								if (st === "approved") { setMsg("对方已确认，配对成功"); refresh(); }
								else if (st === "rejected") { setErr("对方拒绝了配对请求"); refresh(); }
							}
						});
					});
				}, [nodes, refresh]);
				ppr.useEffect(function () {
					var t = setInterval(pollPending, 3000);
					return function () { clearInterval(t); };
				}, [pollPending]);
				// 件23：指纹不符时自动取一次新旧前缀（只读）；按钮是否可用取决于旧 token 是否仍被接受。
				ppr.useEffect(function () {
					nodes.forEach(function (n) {
						if (n.status !== "fingerprint-mismatch") return;
						var key = n.id + "|" + String(n.certFingerprint || "");
						if (trustTried.current[key]) return;
						trustTried.current[key] = true;
						call("trust-check", { nodeId: n.id }).then(function (res) {
							if (!res || !res.ok) return;
							var next = copyObject(trust); next[n.id] = res.value || {}; setTrust(next);
						});
					});
				}, [nodes]);

				function onForm(key, value) {
					var next = copyObject(form);
					next[key] = value;
					setForm(next);
				}
				function derived() {
					var host = String(form.host || "").trim();
					if (!host) return null;
					var port = String(form.port || "").trim() || DEFAULT_PORT;
					if (form.protocol === "auto") return { origin: "自动探测 https → http", viewUrl: "添加时探测", controlBase: "添加时探测" };
					var scheme = form.protocol === "https" ? "https" : "http";
					var origin = scheme + "://" + host + ":" + port;
					return { origin: origin, viewUrl: origin + "/", controlBase: origin + "/ctl" };
				}
				function onAdd() {
					if (busy) return;
					if (!derived()) { setErr("请填写主机"); return; }
					var payload = { host: form.host, port: String(form.port || "").trim(), protocol: form.protocol, label: form.label };
					if (form.advanced) {
						if (String(form.peerId || "").trim()) payload.peerId = form.peerId;
						if (String(form.controlBase || "").trim()) payload.controlBase = form.controlBase;
						if (String(form.viewUrl || "").trim()) payload.viewUrl = form.viewUrl;
					}
					setBusy(true); setErr(""); setMsg("");
					call("add", payload).then(function (res) {
						setBusy(false);
						if (res && res.ok) {
							var v = res.value || {};
							var tip = "节点已添加，请配对";
							if (v.detection) tip = "探测结果：" + String(v.detection.protocol) + " 可达" + (v.detection.version ? "（对端 v" + String(v.detection.version) + "）" : "") + " · " + String(v.detection.latencyMs || 0) + "ms · 证书 " + String(v.detection.certFingerprintPrefix || "未取到") + "… · 已按 " + String(v.detection.protocol) + " 添加";
							else if (v.warning) tip = "节点已添加；" + String(v.warning);
							setMsg(tip);
							setShowAdd(false); setForm(EMPTY_FORM); refresh();
						}
						else setErr("添加失败（" + errText(res) + "）");
					});
				}
				function onCode(id) {
					setBusy(true); setErr(""); setMsg("");
					call("code", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (res && res.ok) {
							var v = res.value || {};
							var nc = copyObject(codes); nc[id] = v; setCodes(nc);
							var ni = copyObject(inputs); ni[id] = v.code || ""; setInputs(ni);
							setMsg("配对码已生成（对端 " + String(v.host || "?") + ":" + String(v.port || "?") + "）");
						} else setErr("生成失败（" + errText(res) + "）");
					});
				}
				function onPair(id) {
					var code = String(inputs[id] || "").trim();
					if (!code) { setErr("请先输入配对码"); return; }
					setBusy(true); setErr(""); setMsg("");
					call("pair", { nodeId: id, code: code }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("配对成功（双向已建立）"); refresh(); }
						else setErr("配对失败（" + errText(res) + "）");
					});
				}
				function onRequest(id) {
					setBusy(true); setErr(""); setMsg("");
					call("request", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("已发送配对请求，等待对方在面板确认"); refresh(); }
						else setErr("请求失败（" + errText(res) + "）");
					});
				}
				function onApprove(requestId) {
					setBusy(true); setErr(""); setMsg("");
					call("approve", { requestId: requestId }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("已确认配对"); refresh(); }
						else setErr("确认失败（" + errText(res) + "）");
					});
				}
				function onReject(requestId) {
					setBusy(true); setErr(""); setMsg("");
					call("reject", { requestId: requestId }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("已拒绝配对请求"); refresh(); }
						else setErr("拒绝失败（" + errText(res) + "）");
					});
				}
				function isHttpOrigin() {
					try { return window.location.protocol === "http:" || window.location.protocol === "https:"; } catch (e) { return false; }
				}
				/** 同步预开：必须在点击事件里第一行调用，浏览器才认为这是用户手势。返回句柄，失败返回 null。 */
				function preOpenTab() {
					try {
						var w = window.open("about:blank", "_blank");
						return w || null;
					} catch (e) { return null; }
				}
				/** 把已经预开的句柄导航到目标地址；句柄不可用返回 false（不拿返回值判断“被拦截”）。 */
				function navigateTab(handle, url) {
					if (!handle || !url) return false;
					try { handle.location.replace(url); return true; } catch (e) {
						try { handle.location.href = url; return true; } catch (e2) { return false; }
					}
				}
				function showFallback(url, reason) {
					setFallbackState({ url: url || "", reason: reason || "打开失败" });
					setErr(reason || "打开失败");
					setMsg("");
				}
				function onCopyUrl() {
					var url = (fallbackState && fallbackState.url) || "";
					if (!url) return;
					if (navigator.clipboard && navigator.clipboard.writeText) {
						navigator.clipboard.writeText(url).then(function () { setMsg("链接已复制"); }, function () { setMsg("复制失败，请手动选中链接复制"); });
					} else setMsg("当前环境不支持自动复制，请手动选中链接复制");
				}
				function onOpenHere() {
					var url = (fallbackState && fallbackState.url) || "";
					if (!url) return;
					try { window.location.assign(url); } catch (e) { setErr("本页跳转失败：" + url); }
				}
				function tryExternalOpen(url) {
					if (typeof window.open !== "function") return "unsupported";
					try { var w = window.open(url, "_blank"); return w ? "handle" : "called"; } catch (e) { return "unsupported"; }
				}
				function privateHintOf(node) {
					return node && node.privateAddress ? "；对端地址是内网 IP，仅内网可达：跨公网请改用公网地址重加，或在本机设置里填对外地址" : "";
				}
				function onOpenEmbed() {
					var url = (fallbackState && fallbackState.url) || "";
					if (!url) return;
					setEmbedState({ url: url });
				}
				function onOpen(id) {
					// 件26：① 外部打开优先（浏览器同步预开；桌面端把地址交给宿主/系统浏览器），② 外部失败/无窗口能力才内嵌 iframe。
					var httpOrigin0 = isHttpOrigin();
					var tab = httpOrigin0 ? preOpenTab() : null;
					setBusy(true); setErr(""); setMsg(""); setFallbackState(null); setOpenState(""); setEmbedState(null);
					var node = null;
					for (var i = 0; i < nodes.length; i++) if (nodes[i].id === id) node = nodes[i];
					var target = (node && node.viewUrl) || "";
					call("open", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (!res || !res.ok) {
							if (tab) { try { tab.close(); } catch (e) {} }
							var why = (res && res.error && res.error.code === "authorization-invalid") ? "授权无效，需重新配对" : ("打开被拒（" + String((res && res.status) || "?") + " " + errText(res) + "）");
							showFallback(target, why + (target ? "" : "；该节点没有可用地址") + privateHintOf(node));
							return;
						}
						var url = (res.value && res.value.url) || target;
						var protocol = (res.value && res.value.protocol) || (node && node.protocol) || "";
						var relayReady = Boolean(res.value && res.value.relayReady);
						var pub = String((selfInfo && selfInfo.publicBase) || (settings && settings.saved && settings.saved.publicBase) || "").replace(/\/$/, "");
						var localRelayPort = Number((view && view.relay && view.relay.localPort) || (res.value && res.value.relayLocalPort) || 0);
						var localRelayBase = localRelayPort > 0 ? ("http://127.0.0.1:" + localRelayPort) : "";
						var loopbackRelay = listener && Number(listener.guiPort) > 0 ? ("http://127.0.0.1:" + Number(listener.guiPort)) : "";
						var relayBase = pub || (httpOrigin0 ? window.location.origin : (localRelayBase || loopbackRelay));
						var useRelay = protocol === "https" && relayReady && Boolean(relayBase);
						var relayPath = (res.value && res.value.relayPath) || ("/mesh/" + encodeURIComponent(id) + "/");
						var finalUrl;
						if (useRelay) finalUrl = relayBase + relayPath;
						else finalUrl = url;
						if (httpOrigin0) {
							var navigated = tab ? navigateTab(tab, finalUrl) : false;
							if (!navigated) {
								if (tab) { try { tab.close(); } catch (e) {} }
								var ext = tryExternalOpen(finalUrl);
								if (ext === "handle") navigated = true;
							}
							if (!navigated) {
								showFallback(finalUrl, "外部窗口打不开（浏览器可能拦截）；已在面板内嵌打开" + privateHintOf(node));
								setEmbedState({ url: finalUrl });
								return;
							}
							if (useRelay) { setOpenState("relay"); setMsg("已用同源中继打开（" + finalUrl + "，服务端已校验证书指纹）"); }
							else if (protocol === "https" && relayReady && !relayBase) { setOpenState("direct"); setMsg("拿不到本机 GUI 端口，无法走本机代理，已直连 " + finalUrl + "；可在设置里填“GUI 端口（反代）”或对外地址"); }
							else if (protocol === "https" && !relayReady) { var rr = (res.value && res.value.relayReason) || ""; setOpenState("direct"); setMsg("中继不可用" + (rr ? "（" + rr + "）" : "（对方或本机缺凭据）") + "，已直连 " + finalUrl + "；自签证书可能需在浏览器点“继续”。"); }
							else { setOpenState("direct"); setMsg("已打开 " + finalUrl); }
							return;
						}
						// 桌面端：外部打开优先，把直连/中继地址交给宿主（返回值不可靠，不作为“被拦截”判据）。
						var ext2 = tryExternalOpen(finalUrl);
						if (ext2 === "unsupported") {
							setOpenState("embed");
							setMsg("桌面端外部打开不可用，已在面板内嵌打开" + (pub ? "" : "；可先在设置里填“本机对外地址”"));
							setFallbackState({ url: finalUrl, reason: "外部窗口不可用，已内嵌；也可复制链接或在当前页打开" + privateHintOf(node) });
							setEmbedState({ url: finalUrl });
							return;
						}
						setOpenState("desktop-direct");
						setMsg((useRelay ? (pub ? "已用对外地址代理打开 " : "已用本机回环代理打开 ") : "中继不可用，已直连 ") + finalUrl + "（代理优先；若没弹出，可用下面的复制链接、在当前页打开或在本页内嵌打开）");
						setFallbackState({ url: finalUrl, reason: "桌面端直连：已请求系统浏览器打开；若没弹出，可复制链接、在当前页打开或点“在本页内嵌打开”" + privateHintOf(node) });
					}, function (err) {
						setBusy(false);
						if (tab) { try { tab.close(); } catch (e) {} }
						showFallback(target, "打开失败：" + String((err && err.message) || err) + privateHintOf(node));
					}).catch(function (err) {
						setBusy(false);
						if (tab) { try { tab.close(); } catch (e) {} }
						showFallback(target, "打开异常：" + String((err && err.message) || err) + privateHintOf(node));
					});
				}
				function onRename(id, name) {
					setBusy(true); setErr("");
					call("rename", { nodeId: id, label: name }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("已改名"); setRenameId(""); refresh(); }
						else setErr("改名失败（" + errText(res) + "）");
					});
				}
				function onBatchDelete() {
					var ids = [];
					for (var k in sel) if (sel[k] && Object.prototype.hasOwnProperty.call(sel, k)) ids.push(k);
					if (!ids.length) { setErr("请先勾选要删除的节点"); return; }
					setBusy(true); setErr(""); setMsg("");
					var idx = 0; var unsynced = 0; var failed = 0;
					function next() {
						if (idx >= ids.length) {
							setBusy(false);
							setSel({});
							setMsg("已删除 " + ids.length + " 个" + (unsynced ? "（其中 " + unsynced + " 个远端未撤销）" : "") + (failed ? "，失败 " + failed + " 个" : ""));
							refresh();
							return;
						}
						call("delete", { nodeId: ids[idx++] }).then(function (res) {
							if (!res || !res.ok) failed++;
							else if (res.value && res.value.remote === "unreachable") unsynced++;
							next();
						});
					}
					next();
				}
				function onSaveSettings() {
					setBusy(true); setErr(""); setMsg("");
					call("set-settings", { port: cfg.port, bind: cfg.bind, protocol: cfg.protocol, maxConcurrency: cfg.maxConcurrency, autoApprove: cfg.autoApprove, guiPort: cfg.guiPort, publicBase: cfg.publicBase }).then(function (res) {
						setBusy(false);
						if (res && res.ok) {
							dirtyRef.current = false;
							var l = res.value && res.value.listener;
							setMsg("设置已生效" + (l ? "（监听 " + String(l.protocol) + "://" + String(l.bind) + ":" + String(l.port) + "，无需重启）" : ""));
							refresh();
						} else {
							dirtyRef.current = false;
							setErr(errText(res));
							refresh();
						}
					});
				}
				function onLanPatch(key, value) {
					var n2 = copyObject(lanCfg);
					n2[key] = value;
					lanDirty.current = true;
					setLanCfg(n2);
				}
				function onSaveLan() {
					setLanBusy(true); setErr(""); setLanMsg("");
					call("lan.set-settings", { enabled: Boolean(lanCfg.enabled), qrTtlSec: Number(lanCfg.qrTtlSec), sessionTtlSec: Number(lanCfg.sessionTtlSec), neverExpire: Boolean(lanCfg.neverExpire), maxSessions: Number(lanCfg.maxSessions), hostOverride: String(lanCfg.hostOverride || "") }).then(function (res) {
						setLanBusy(false);
						if (res && res.ok) { lanDirty.current = false; setLanMsg("手机访问设置已保存"); refresh(); }
						else setErr(errText(res));
					});
				}
				function onToggleLan() {
					var next = !Boolean(lanCfg.enabled);
					onLanPatch("enabled", next);
					setLanBusy(true); setErr(""); setLanMsg("");
					call("lan.set-settings", { enabled: next }).then(function (res) {
						setLanBusy(false);
						if (res && res.ok) { lanDirty.current = false; lanQrShown.current = false; setLanQr(null); setLanMsg(next ? "手机访问已开启" : "手机访问已关闭，全部手机授权已失效"); refresh(); }
						else setErr(errText(res));
					});
				}
				function onLanQr() {
					setLanBusy(true); setErr("");
					call("lan.qr", {}).then(function (res) {
						setLanBusy(false);
						if (res && res.ok && res.value) { lanQrShown.current = true; setLanQr(res.value); }
						else setErr(errText(res));
					});
				}
				function onLanRevoke(id) {
					setLanBusy(true);
					call("lan.revoke", { id: id }).then(function (res) {
						setLanBusy(false);
						if (res && res.ok) { setLanMsg(id === "all" ? "已撤销全部手机" : "已撤销该手机"); refresh(); }
						else setErr(errText(res));
					});
				}
				function lanPanel() {
					if (!view || !view.lan) return null;
					var L = view.lan;
					var sessions = L.sessions || [];
					var qr = lanQr;
					var box = { border: "1px solid var(--dsw-alias-border-l2, #ddd)", borderRadius: 10, padding: "10px 12px", marginBottom: 12, background: "var(--dsw-alias-bg-layer-1)" };
					var addr = L.base && L.base.url ? L.base.url + "（" + (L.base.source === "override" ? "手填" : "自动探测") + "）" : "未探测到局域网地址，请在高级设置填写对外地址";
					return h("div", { "data-mesh-lan": "1", "data-mesh-lan-enabled": L.enabled ? "1" : "0", style: box }, [
						h("div", { key: "h", style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 6 } }, [
							h("div", { key: "t", style: { fontSize: 13, fontWeight: 600 } }, "手机局域网访问"),
							h("label", { key: "sw", style: { marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, fontSize: 12 } }, [
								h("input", { key: "c", type: "checkbox", "data-mesh-lan-set": "enabled", checked: Boolean(lanCfg.enabled), disabled: lanBusy, onChange: function () { onToggleLan(); } }),
								h("span", { key: "s" }, lanCfg.enabled ? "已开启" : "未开启"),
							]),
						]),
						h("div", { key: "d", style: { fontSize: 11.5, opacity: 0.7, marginBottom: 6 } }, "同一局域网内扫码打开本机完整界面；二维码一次性且每分钟刷新，换到 cookie 后免扫，来源 IP 变化会失效。"),
						(L.warnings || []).map(function (w, i) { return h("div", { key: "w" + i, "data-mesh-lan-warn": "1", style: { fontSize: 11.5, color: "#8a6d1f", background: "#fff8e1", border: "1px solid #f0e0a8", borderRadius: 8, padding: "5px 8px", marginBottom: 6 } }, String(w)); }),
						h("div", { key: "addr", style: { fontSize: 12, marginBottom: 8, wordBreak: "break-all" } }, "访问地址：" + addr),
						L.enabled ? h("div", { key: "qrzone", style: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" } }, [
							qr && qr.svg
								? h("div", { key: "qr", "data-mesh-lan-qr": "1", style: { flex: "none", width: 170, height: 170, background: "#fff", padding: 8, borderRadius: 10, boxSizing: "border-box" }, dangerouslySetInnerHTML: { __html: qr.svg } })
								: h("div", { key: "noqr", style: { flex: "none", width: 170, height: 170, border: "1px dashed var(--dsw-alias-border-l2, #ccc)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, opacity: 0.6, textAlign: "center", padding: 10, boxSizing: "border-box" } }, "点右侧按钮生成二维码"),
							h("div", { key: "side", style: { flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 8 } }, [
								h("div", { key: "u", "data-mesh-lan-url": qr ? qr.url : "", style: { fontSize: 11, wordBreak: "break-all", opacity: 0.75 } }, qr ? qr.url : "二维码每 60 秒自动刷新，旧码立即作废"),
								h("div", { key: "act", style: { display: "flex", gap: 8, flexWrap: "wrap" } }, [
									h("button", { key: "g", type: "button", "data-mesh-lan-act": "qr", disabled: lanBusy, onClick: onLanQr }, qr ? "刷新二维码" : "生成二维码"),
									h("button", { key: "r", type: "button", "data-mesh-lan-act": "revoke-all", disabled: lanBusy || !sessions.length, onClick: function () { onLanRevoke("all"); } }, "撤销全部手机"),
								]),
								h("div", { key: "n", style: { fontSize: 11, opacity: 0.6 } }, "手机拿到的是完整 owner 权限；仅限可信局域网，换网络或 IP 后需重新扫码。"),
							]),
						]) : null,
						sessions.length ? h("div", { key: "sess", style: { marginTop: 10, borderTop: "1px solid var(--dsw-alias-border-l2, #eee)", paddingTop: 8 } }, [
							h("div", { key: "t", style: { fontSize: 12, fontWeight: 600, marginBottom: 6 } }, "已授权手机（" + sessions.length + "）"),
							sessions.map(function (s) {
								return h("div", { key: "s" + s.id, "data-mesh-lan-session": s.id, style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 11, opacity: 0.85, marginBottom: 4 } }, [
									h("span", { key: "a", style: { fontWeight: 600 } }, "手机 " + String(s.id)),
									h("span", { key: "b" }, "IP " + String(s.ip)),
									h("span", { key: "c" }, "有效期至 " + (s.expiresAt ? new Date(s.expiresAt).toLocaleString() : "永久")),
									h("button", { key: "d", type: "button", "data-mesh-lan-act": "revoke", disabled: lanBusy, onClick: function () { onLanRevoke(s.fullId); }, style: { marginLeft: "auto" } }, "撤销"),
								]);
							}),
						]) : null,
						h("details", { key: "adv", style: { marginTop: 10, fontSize: 11.5 } }, [
							h("summary", { key: "s", style: { cursor: "pointer" } }, "高级设置"),
							h("div", { key: "g", style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 8 } }, [
								h("label", { key: "h", style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5 } }, "对外地址", h("input", { key: "i", "data-mesh-lan-set": "hostOverride", value: lanCfg.hostOverride, placeholder: "https://mesh.example.com:8470", onChange: function (e) { onLanPatch("hostOverride", e.target.value); }, style: { width: 220, padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6 } })),
								h("label", { key: "q", style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5 } }, "二维码刷新", h("select", { key: "i", "data-mesh-lan-set": "qrTtlSec", value: lanCfg.qrTtlSec, onChange: function (e) { onLanPatch("qrTtlSec", e.target.value); }, style: { padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6 } }, h("option", { value: "30" }, "30 秒"), h("option", { value: "60" }, "60 秒（推荐）"), h("option", { value: "120" }, "2 分钟"))),
								h("label", { key: "t", style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5 } }, "会话有效期", h("select", { key: "i", "data-mesh-lan-set": "sessionTtlSec", value: lanCfg.sessionTtlSec, onChange: function (e) { onLanPatch("sessionTtlSec", e.target.value); }, style: { padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6 } }, h("option", { value: "3600" }, "1 小时"), h("option", { value: "28800" }, "8 小时（推荐）"), h("option", { value: "86400" }, "24 小时"), h("option", { value: "604800" }, "7 天"))),
								h("label", { key: "m", style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5 } }, "最大授权数", h("input", { key: "i", "data-mesh-lan-set": "maxSessions", value: lanCfg.maxSessions, inputMode: "numeric", onChange: function (e) { onLanPatch("maxSessions", e.target.value); }, style: { width: 64, padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6 } })),
								h("label", { key: "n", style: { display: "flex", alignItems: "center", gap: 6, fontSize: 11.5 } }, h("input", { key: "i", type: "checkbox", "data-mesh-lan-set": "neverExpire", checked: Boolean(lanCfg.neverExpire), onChange: function (e) { onLanPatch("neverExpire", e.target.checked); } }), "永不过期"),
								h("button", { key: "b", type: "button", "data-mesh-lan-act": "save", disabled: lanBusy, onClick: onSaveLan }, "保存高级设置"),
							]),
						]),
						lanMsg ? h("div", { key: "msg", "data-mesh-lan-msg": "1", style: { marginTop: 8, fontSize: 12, color: "#2e7d32" } }, lanMsg) : null,
					]);
				}
				function onProbe(id) {
					setBusy(true); setErr(""); setMsg("");
					call("probe", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (res && res.ok) {
							var v = res.value || {};
							var auth = v.authorized === "authorized" ? "已连接 · 授权有效" : (v.authorized === "unauthorized" ? "已连接 · 未授权（需重新配对）" : (v.authorized === "error" ? "可达 · 授权检查异常" : "可达 · 未配对"));
							setMsg("连通性：" + auth + " · " + String(v.latencyMs || 0) + "ms · 对端 v" + String(v.version || "?") + " · " + String(v.protocol || ""));
							refresh();
						} else setErr("连通性测试失败：" + errText(res));
					});
				}
				function onDelete(id) {
					setBusy(true); setErr(""); setMsg("");
					call("delete", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (res && res.ok) {
							var remote = res.value && res.value.remote;
							setMsg(remote === "unreachable" ? "已本地移除，远端未撤销（对端不可达）" : "节点已删除");
							refresh();
						} else setErr("删除失败（" + errText(res) + "）");
					});
				}
				function onReconnect(id) {
					setBusy(true); setErr("");
					call("reconnect", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("连接正常"); refresh(); }
						else if (res && res.error && res.error.code === "authorization-invalid") setErr("授权无效，需重新配对");
						else setErr("重连失败（" + String((res && res.status) || "?") + " " + errText(res) + "）");
					});
				}
				function hintOf(node) {
					var st = node.revoked ? "revoked" : node.status || "unpaired";
					if (st === "online") return "在线：可打开界面、测试连通、拉取对端只读日志；不再信任时点删除（会同时撤销对端授权）。";
					if (st === "invalid") return "授权无效：对端已撤销或 token 失效；请重新配对，或删除节点。";
					if (st === "needs-pin") return "待钉住指纹：点“生成配对码”记录指纹，并与对端本机证书前缀核对后再配对。";
					if (st === "fingerprint-mismatch") return "指纹不符：先看下方新旧指纹前缀；只有对端仍认旧 token 时才能“信任新证书并连接”，否则必须重新配对。";
					if (st === "pending") return "待对方确认：已提交，等对方面板同意后自动完成；拒绝则不建立。";
					if (st === "address-unavailable") return "地址不可用：对端自报的是容器/回环地址，不能当可达地址；请点“改地址”填对端 IP/域名（手动值不会被自动覆盖）。";
					if (st === "unpaired") return node.pending ? "已提交配对码：等待对方在本机面板确认；确认前双方都显示未配对。" : "未配对：生成配对码，或让对方发请求确认；可先点“测试连通”。";
					if (st === "revoked") return "已删除：只剩本地记录，可删除或重新添加。";
					return "不可达：检查对方是否开机、端口与防火墙；点“测试连通”重试；可改名或删除。";
				}
				function syncText(s) {
					if (!s) return "";
					var map = { manual: "手动地址，不改", throttled: "节流中", unchanged: "无变化", "token-rejected": "旧 token 被拒（401），未写回", "auth-failed": "token 校验失败，未写回", "health-failed": "取 /health 失败，未写回", "no-candidate": "无可信候选地址", transport: "传输不可用", downgrade: "拒绝降级明文", "manual-set": "手动改地址" };
					return map[s.skipped] || map[s.result] || String(s.skipped || s.result || "");
				}
				function fmtBytes(n) { var v = Number(n) || 0; if (v < 1024) return v + "B"; if (v < 1048576) return (v / 1024).toFixed(1) + "KB"; return (v / 1048576).toFixed(1) + "MB"; }
				function onRetryListen() {
					setBusy(true); setErr(""); setMsg("");
					call("retry-listen", {}).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("监听已恢复"); refresh(); }
						else { setErr("监听仍未恢复（" + errText(res) + "）；若为“上一实例占用”，请重启 DSH 完成切换"); refresh(); }
					});
				}
				function onTrustCheck(id) {
					setBusy(true); setErr("");
					call("trust-check", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (res && res.ok) {
							var v = res.value || {};
							var next = copyObject(trust); next[id] = v; setTrust(next);
							if (!v.changed) setMsg("证书未变化");
						} else setErr("证书检查失败（" + errText(res) + "）");
					});
				}
				function onTrustCert(id) {
					setBusy(true); setErr(""); setMsg("");
					call("trust-cert", { nodeId: id }).then(function (res) {
						setBusy(false);
						if (res && res.ok) {
							var v = res.value || {};
							setMsg(v.changed ? ("已信任新证书并连接（" + String(v.oldPrefix || "") + "… → " + String(v.newPrefix || "") + "…）") : "证书未变化");
							var next = copyObject(trust); next[id] = { changed: false, canTrust: false, tokenAccepted: false }; setTrust(next);
							refresh();
						} else {
							setErr("强制信任被拒（" + errText(res) + "）");
							refresh();
						}
					});
				}
				function startAddrEdit(node) { setAddrEdit({ id: node.id, host: node.host || "", port: String(node.port || DEFAULT_PORT), protocol: node.protocol || "https", source: node.addressSource === "observed" ? "observed" : "manual" }); setErr(""); }
				function onAddrSave(id) {
					if (!String(addrEdit.host || "").trim()) { setErr("请填写主机"); return; }
					setBusy(true); setErr(""); setMsg("");
					call("set-address", { nodeId: id, host: addrEdit.host, port: String(addrEdit.port || ""), protocol: addrEdit.protocol, addressSource: addrEdit.source }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg(addrEdit.source === "observed" ? "地址已保存；来源=自动（旧 token 有效时会被对端 /health/连接来源更新）" : "地址已保存为手动（自动更新不会再覆盖）"); setAddrEdit({ id: "", host: "", port: "", protocol: "https", source: "manual" }); refresh(); }
						else setErr("改地址失败（" + errText(res) + "）");
					});
				}
				function onAutoAddress(id) {
					setBusy(true); setErr(""); setMsg("");
					call("set-address", { nodeId: id, addressSource: "observed" }).then(function (res) {
						setBusy(false);
						if (res && res.ok) { setMsg("已交给自动：旧 token 仍被对端接受时按 /health 更新地址"); refresh(); }
						else setErr("切换失败（" + errText(res) + "）");
					});
				}
				function onLogs(id, since) {
					var nb = copyObject(logsBusy); nb[id] = true; setLogsBusy(nb); setErr("");
					call("logs", { nodeId: id, since: since || "" }).then(function (res) {
						var nb2 = copyObject(logsBusy); nb2[id] = false; setLogsBusy(nb2);
						if (res && res.ok) { var next = copyObject(logs); next[id] = res.value || {}; setLogs(next); }
						else setErr("拉取对端日志失败（" + errText(res) + "）");
					});
				}
				function statusOf(node) {
					var st = node.revoked ? "revoked" : node.status || "unpaired";
					if (st === "online") return { text: "在线", color: "var(--dsw-alias-state-success-primary, #2e7d32)" };
					if (st === "invalid") return { text: "授权无效", color: "var(--dsw-alias-state-error-primary, #b3261e)" };
					if (st === "pending") return { text: "未配对", color: "var(--dsw-alias-state-warn-primary, #8a6d1f)" };
					if (st === "unreachable") return { text: "不可达", color: "var(--dsw-alias-state-error-primary, #b3261e)" };
					if (st === "address-unavailable") return { text: "地址不可用", color: "var(--dsw-alias-state-error-primary, #b3261e)" };
					if (st === "revoked") return { text: "已删除", color: "var(--dsw-alias-state-error-primary, #b3261e)" };
					if (st === "unpaired") return { text: "未配对", color: "var(--dsw-alias-state-warn-primary, #8a6d1f)" };
					if (st === "needs-pin") return { text: "待钉住指纹", color: "var(--dsw-alias-state-warn-primary, #8a6d1f)" };
					if (st === "fingerprint-mismatch") return { text: "指纹不符", color: "var(--dsw-alias-state-error-primary, #b3261e)" };
					if (st === "insecure") return { text: "被拒（明文）", color: "var(--dsw-alias-state-error-primary, #b3261e)" };
					return { text: "离线", color: "var(--dsw-alias-label-tertiary, #8a8a8a)" };
				}
				function field(labelText, key, placeholder, extra) {
					return h("label", { style: { display: "flex", flexDirection: "column", gap: 4, minWidth: 150, flex: "1 1 150px" } },
						h("span", { style: { fontSize: 12, opacity: 0.7 } }, labelText),
						h("input", Object.assign({ "data-mesh-field": key, value: form[key], placeholder: placeholder, onChange: function (e) { onForm(key, e.target.value); }, style: { padding: "6px 8px", border: "1px solid #ccc", borderRadius: 6, fontSize: 13 } }, extra || {})),
					);
				}
				function addForm() {
					var d = derived();
					var ro = { padding: "6px 8px", border: "1px solid var(--dsw-alias-border-l2, #e2e2e2)", borderRadius: 6, fontSize: 12, background: "var(--dsw-alias-bg-layer-2, #f6f6f6)", color: "var(--dsw-alias-label-secondary, #555)", wordBreak: "break-all" };
					return h("form", { "data-mesh-form": "add", onSubmit: function (e) { e.preventDefault(); onAdd(); }, style: { border: "1px solid var(--dsw-alias-border-l2, #ddd)", borderRadius: 10, padding: "14px 16px", marginTop: 14, background: "var(--dsw-alias-bg-layer-1)" } },
						h("div", { style: { fontWeight: 600, marginBottom: 10 } }, "添加对端节点"),
						h("div", { style: { display: "flex", gap: 10, flexWrap: "wrap" } },
							field("主机", "host", "如 peer.example.com 或对端 IP", { "data-mesh-required": "1" }),
							field("端口", "port", DEFAULT_PORT, { inputMode: "numeric" }),
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, minWidth: 110 } },
								h("span", { style: { fontSize: 12, opacity: 0.7 } }, "协议"),
								h("select", { "data-mesh-field": "protocol", value: form.protocol, onChange: function (e) { onForm("protocol", e.target.value); }, style: { padding: "6px 8px", border: "1px solid #ccc", borderRadius: 6, fontSize: 13 } },
									h("option", { value: "auto" }, "自动（先 https 后 http）"),
									h("option", { value: "https" }, "https"),
									h("option", { value: "http" }, "http（明文）"),
								),
							),
							field("名称", "label", "留空自动"),
						),
						/^(127\.|localhost$|\[::1\])/i.test(String(form.host || "").trim())
							? h("div", { "data-mesh-loopback-hint": "1", style: { marginTop: 8, fontSize: 12, color: "var(--dsw-alias-state-warn-primary, #8a6d1f)" } }, "仅本机有效：回环地址只在本机可达，其他浏览器打不开；对端请填对方主机名或 IP。")
							: null,
						h("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 10px", marginTop: 10, alignItems: "center" } },
							h("span", { style: { fontSize: 12, opacity: 0.7 } }, "控制地址"),
							h("div", { "data-mesh-derived": "controlBase", style: ro }, d ? d.controlBase : "填写主机后自动生成"),
							h("span", { style: { fontSize: 12, opacity: 0.7 } }, "界面地址"),
							h("div", { "data-mesh-derived": "viewUrl", style: ro }, d ? d.viewUrl : "填写主机后自动生成"),
						),
						h("button", { type: "button", "data-mesh-act": "toggle-advanced", onClick: function () { onForm("advanced", !form.advanced); }, style: { marginTop: 10, fontSize: 12 } }, form.advanced ? "收起高级" : "高级选项"),
						form.advanced
							? h("div", { "data-mesh-advanced": "1", style: { display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 } },
								field("对端标识", "peerId", "留空自动生成"),
								field("自定义控制地址", "controlBase", "留空用推导值"),
								field("自定义界面地址", "viewUrl", "留空用推导值"),
							)
							: null,
						h("div", { style: { display: "flex", gap: 8, marginTop: 12 } },
							h("button", { type: "submit", "data-mesh-act": "add-submit", disabled: busy }, busy ? "提交中…" : "添加"),
							h("button", { type: "button", "data-mesh-act": "add-cancel", onClick: function () { setShowAdd(false); setErr(""); } }, "取消"),
						),
					);
				}
				function card(node) {
					var id = node.id;
					var status = statusOf(node);
					var codeInfo = codes[id];
					var invalid = node.status === "invalid";
					return h("div", { "data-mesh-node": id, style: { border: "1px solid var(--dsw-alias-border-l2, #ddd)", borderRadius: 10, padding: "12px 14px", minWidth: 320, flex: "1 1 320px", background: "var(--dsw-alias-bg-layer-1)" } },
						h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
							h("input", { type: "checkbox", "data-mesh-select": id, checked: Boolean(sel[id]), onChange: function (e) { var n = copyObject(sel); n[id] = e.target.checked; setSel(n); } }),
							h("span", { style: { width: 9, height: 9, borderRadius: "50%", background: status.color, display: "inline-block" } }),
							renameId === id
								? h("input", { "data-mesh-rename-input": id, value: renameDraft, onChange: function (e) { setRenameDraft(e.target.value); }, style: { padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6, fontSize: 13, width: 130 } })
								: h("b", null, node.label),
							renameId === id
								? h("button", { type: "button", "data-mesh-act": "rename-save:" + id, disabled: busy || !renameDraft.trim(), onClick: function () { onRename(id, renameDraft); } }, "保存")
								: h("button", { type: "button", "data-mesh-act": "rename:" + id, disabled: busy, onClick: function () { setRenameId(id); setRenameDraft(node.label); } }, "改名"),
							h("span", { "data-mesh-status": id, style: { marginLeft: "auto", fontSize: 12, color: status.color } }, status.text),
						),
						h("div", { style: { fontSize: 12, opacity: 0.65, marginTop: 6, wordBreak: "break-all" } }, node.viewUrl || ("地址不可用" + (node.reportedAddress ? "（对端自报 " + node.reportedAddress + "，仅供参考）" : "")),
							node.privateAddress ? h("span", { "data-mesh-private": "1", style: { marginLeft: 8, fontSize: 11, color: "var(--dsw-alias-state-warn-primary, #8a6d1f)" } }, "仅内网可达") : null,
						),
						h("div", { style: { fontSize: 11, opacity: 0.45, marginTop: 2, wordBreak: "break-all" } }, "控制 " + node.controlBase + " · 标识 " + node.peerId),
						invalid ? h("div", { "data-mesh-invalid": "1", style: { marginTop: 6, fontSize: 12, color: "var(--dsw-alias-state-error-primary, #b3261e)" } }, "授权无效，需重新配对") : null,
						h("div", { "data-mesh-hint": id, style: { marginTop: 6, fontSize: 11, opacity: 0.7 } }, hintOf(node)),
						node.lastProbe
							? h("div", { "data-mesh-probe": id, "data-mesh-probe-state": node.lastProbe.reachable ? String(node.lastProbe.authorized || "unpaired") : "unreachable", style: { marginTop: 6, fontSize: 11, color: node.lastProbe.reachable && node.lastProbe.authorized === "authorized" ? "#2e7d32" : "#8a6d1f" } }, "最近测试：" + (node.lastProbe.reachable ? (node.lastProbe.authorized === "authorized" ? "已连接 · 授权有效" : node.lastProbe.authorized === "unauthorized" ? "已连接 · 未授权" : "可达 · 未配对") + " · " + String(node.lastProbe.latencyMs || 0) + "ms" : "不可达 · " + String(node.lastProbe.error || "")) + " · " + String(node.lastProbe.at || "").slice(11, 19) + "Z")
							: null,
						node.certFingerprint
							? h("div", { "data-mesh-pin": id, "data-mesh-pin-state": node.pinned ? "pinned" : "unpinned", style: { marginTop: 6, fontSize: 11, opacity: 0.7, wordBreak: "break-all" } }, "证书指纹 " + String(node.certFingerprintPrefix || "") + " …" + (node.pinned ? "（已钉住）" : "（未钉住，请重新生成配对码）"))
							: h("div", { "data-mesh-pin": id, "data-mesh-pin-state": "none", style: { marginTop: 6, fontSize: 11, opacity: 0.55 } }, String(node.protocol) === "https" ? "未记录证书指纹：点“生成配对码”时记录并与对端核对" : "明文 http：建议改用 https"),
						h("div", { "data-mesh-address-source": node.addressSource || "legacy", style: { marginTop: 6, fontSize: 11, opacity: 0.72, wordBreak: "break-all" } },
							(node.addressSource === "manual" ? "地址来源：手动（自动更新不会覆盖）" : node.addressSource === "observed" ? "地址来源：自动（对端 /health + 连接来源；旧 token 有效才写回）" : "地址来源：旧记录（按手动对待）")
								+ (node.addressUpdatedAt ? " · 更新于 " + String(node.addressUpdatedAt).slice(0, 19).replace("T", " ") : "")
								+ (node.lastAddressSync && (node.lastAddressSync.skipped || node.lastAddressSync.result) ? " · 最近同步：" + syncText(node.lastAddressSync) : ""),
						),
						addrEdit.id === id
							? h("div", { "data-mesh-addr-edit": id, style: { marginTop: 8, border: "1px dashed var(--dsw-alias-border-l2, #ccc)", borderRadius: 8, padding: "8px 10px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" } },
								h("label", { style: { display: "flex", flexDirection: "column", gap: 3, fontSize: 11 } }, "主机", h("input", { "data-mesh-addr-field": "host", value: addrEdit.host, onChange: function (e) { var n = copyObject(addrEdit); n.host = e.target.value; setAddrEdit(n); }, style: { padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6, width: 150 } })),
								h("label", { style: { display: "flex", flexDirection: "column", gap: 3, fontSize: 11 } }, "端口", h("input", { "data-mesh-addr-field": "port", value: addrEdit.port, inputMode: "numeric", onChange: function (e) { var n = copyObject(addrEdit); n.port = e.target.value; setAddrEdit(n); }, style: { padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6, width: 80 } })),
								h("label", { style: { display: "flex", flexDirection: "column", gap: 3, fontSize: 11 } }, "协议", h("select", { "data-mesh-addr-field": "protocol", value: addrEdit.protocol, onChange: function (e) { var n = copyObject(addrEdit); n.protocol = e.target.value; setAddrEdit(n); }, style: { padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6 } }, h("option", { value: "https" }, "https"), h("option", { value: "http" }, "http（明文）"))),
								h("label", { style: { display: "flex", flexDirection: "column", gap: 3, fontSize: 11 } }, "来源", h("select", { "data-mesh-addr-field": "source", value: addrEdit.source, onChange: function (e) { var n = copyObject(addrEdit); n.source = e.target.value; setAddrEdit(n); }, style: { padding: "4px 6px", border: "1px solid #ccc", borderRadius: 6 } }, h("option", { value: "manual" }, "手动（不被覆盖）"), h("option", { value: "observed" }, "自动（可被更新）"))),
								h("button", { type: "button", "data-mesh-act": "addr-save:" + id, disabled: busy, onClick: function () { onAddrSave(id); } }, "保存地址"),
								h("button", { type: "button", "data-mesh-act": "addr-cancel:" + id, onClick: function () { setAddrEdit({ id: "", host: "", port: "", protocol: "https", source: "manual" }); } }, "取消"),
							)
							: null,
						trust[id] && (trust[id].changed || node.status === "fingerprint-mismatch")
							? h("div", { "data-mesh-trust": id, "data-mesh-trust-state": trust[id].changed ? (trust[id].tokenAccepted ? "can-trust" : "token-rejected") : "unchanged", "data-mesh-trust-old": String(trust[id].oldPrefix || ""), "data-mesh-trust-new": String(trust[id].newPrefix || ""), style: { marginTop: 8, border: "1px solid var(--dsw-alias-state-warn-primary, #f0e0a8)", background: "var(--dsw-alias-bg-layer-2, #fff8e1)", borderRadius: 8, padding: "8px 10px", fontSize: 11 } },
								h("div", { style: { fontWeight: 600 } }, trust[id].changed ? "对端证书已变化（旧 → 新）" : "证书未变化"),
								h("div", { "data-mesh-trust-fp": "1", style: { marginTop: 3, wordBreak: "break-all", fontFamily: "monospace" } }, "旧 " + String(trust[id].oldPrefix || "-") + "…　新 " + String(trust[id].newPrefix || "-") + "…"),
								h("div", { style: { marginTop: 3, opacity: 0.8 } }, trust[id].changed
									? (trust[id].tokenAccepted ? "旧 token 仍被对端接受（200）：可显式信任新证书。" : "对端不认旧 token（" + String(trust[id].check || "401") + "）：强制信任被禁止，必须重新配对。")
									: ""),
								h("div", { style: { display: "flex", gap: 8, marginTop: 6 } },
									h("button", { type: "button", "data-mesh-act": "trust-check:" + id, disabled: busy, onClick: function () { onTrustCheck(id); } }, "重新检查"),
									h("button", { type: "button", "data-mesh-act": "trust-cert:" + id, disabled: busy || !(trust[id].changed && trust[id].tokenAccepted), onClick: function () { onTrustCert(id); } }, "信任新证书并连接"),
								),
							)
							: null,
						logs[id]
							? h("div", { "data-mesh-logs": id, "data-mesh-logs-path": logs[id].path || "", "data-mesh-logs-size": String(logs[id].sizeBytes || 0), style: { marginTop: 8, border: "1px solid var(--dsw-alias-border-l2, #ddd)", borderRadius: 8, padding: "8px 10px", background: "var(--dsw-alias-bg-layer-2, #f6f6f6)", fontSize: 11 } },
								h("div", { style: { opacity: 0.78, wordBreak: "break-all" } }, "对端日志 " + String(logs[id].path || "?") + " · " + fmtBytes(logs[id].sizeBytes) + " · 返回 " + String(logs[id].returned || 0) + " 行 · 只读 / 已脱敏 / 无命令面"),
								h("div", { "data-mesh-logs-body": "1", style: { marginTop: 4, maxHeight: 200, overflow: "auto" } },
									(logs[id].lines || []).slice(-60).map(function (l, i) { return h("div", { key: String(l.at || "") + i, style: { fontFamily: "monospace", fontSize: 10, lineHeight: 1.5, wordBreak: "break-all" } }, String(l.at || "").slice(11, 19) + " " + String(l.level || "") + " " + String(l.message || "")); }),
									(logs[id].lines || []).length ? null : h("div", { style: { opacity: 0.6 } }, "（对端日志为空）"),
								),
								h("div", { style: { display: "flex", gap: 8, marginTop: 6 } },
									h("button", { type: "button", "data-mesh-act": "logs-refresh:" + id, disabled: busy || logsBusy[id], onClick: function () { onLogs(id, logs[id].nextSince || ""); } }, "只拉新行"),
									h("button", { type: "button", "data-mesh-act": "logs-close:" + id, onClick: function () { var n = copyObject(logs); delete n[id]; setLogs(n); } }, "关闭"),
								),
							)
							: null,
						h("div", { style: { display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" } },
							h("button", { type: "button", "data-mesh-act": "open:" + id, disabled: busy, onClick: function () { onOpen(id); } }, "打开"),
							h("button", { type: "button", "data-mesh-act": "probe:" + id, disabled: busy, onClick: function () { onProbe(id); } }, "测试连通"),
							h("button", { type: "button", "data-mesh-act": "addr:" + id, disabled: busy, onClick: function () { startAddrEdit(node); } }, "改地址"),
							node.addressSource === "manual" && node.peerId
								? h("button", { type: "button", "data-mesh-act": "auto-addr:" + id, disabled: busy, onClick: function () { onAutoAddress(id); } }, "交给自动")
								: null,
							h("button", { type: "button", "data-mesh-act": "logs:" + id, disabled: busy || logsBusy[id], onClick: function () { onLogs(id, ""); } }, logsBusy[id] ? "拉取中…" : "对端日志"),
							h("button", { type: "button", "data-mesh-act": "code:" + id, disabled: busy, onClick: function () { onCode(id); } }, "生成配对码"),
							h("button", { type: "button", "data-mesh-act": "request:" + id, disabled: busy, onClick: function () { onRequest(id); } }, "请求对方确认"),
							h("button", { type: "button", "data-mesh-act": "reconnect:" + id, disabled: busy, onClick: function () { onReconnect(id); } }, "重连"),
							h("button", { type: "button", "data-mesh-act": "delete:" + id, disabled: busy, style: { marginLeft: "auto", color: "var(--dsw-alias-state-error-primary, #b3261e)" }, onClick: function () { onDelete(id); } }, "删除"),
						),
						codeInfo ? h("div", { "data-mesh-code-box": id, style: { marginTop: 8, fontSize: 13 } },
							"配对码 ", h("code", { "data-mesh-code": id, style: { fontSize: 15, letterSpacing: 1 } }, codeInfo.code),
							h("span", { style: { marginLeft: 8, fontSize: 11, opacity: 0.6 } }, String(codeInfo.displayAddress || ((codeInfo.host || "?") + ":" + (codeInfo.port || "?"))) + " · " + String(codeInfo.protocol || "")),
							h("div", { "data-mesh-code-fp": id, style: { marginTop: 4, fontSize: 11, opacity: 0.75, wordBreak: "break-all" } }, "对端证书指纹 " + String(codeInfo.certFingerprintPrefix || "（无）") + " …（与对端“本机证书”前缀核对一致再提交）"),
						) : null,
						h("div", { style: { display: "flex", gap: 8, marginTop: 10 } },
							h("input", { "data-mesh-input": id, value: inputs[id] || "", placeholder: "输入配对码", onChange: function (e) { var next = copyObject(inputs); next[id] = e.target.value; setInputs(next); }, style: { padding: "6px 8px", border: "1px solid #ccc", borderRadius: 6, width: 160 } }),
							h("button", { type: "button", "data-mesh-act": "pair:" + id, disabled: busy || !String(inputs[id] || "").trim(), onClick: function () { onPair(id); } }, "提交配对"),
						),
					);
				}
				function pendingCard(p) {
					return h("div", { "data-mesh-pending": p.id, style: { border: "1px solid var(--dsw-alias-state-warn-primary, #f0e0a8)", background: "var(--dsw-alias-bg-layer-2, #fff8e1)", borderRadius: 10, padding: "10px 14px", marginBottom: 8 } },
						h("div", { style: { fontWeight: 600 } }, "配对请求（等待你确认）：" + String(p.label || "?")),
						h("div", { style: { fontSize: 11, opacity: 0.7, marginTop: 4, wordBreak: "break-all" } }, "证书指纹 " + String(p.certFingerprintPrefix || "（未提供）") + " …"),
						h("div", { style: { fontSize: 11, opacity: 0.6, marginTop: 2, wordBreak: "break-all" } }, "地址 " + (p.addressUnreliable ? "不可用（对端自报 " + String(p.reportedAddress || "-") + "，仅供参考）" : String(p.address || "-")) + " · 实例 " + String(p.fingerprint || "-")),
						h("div", { style: { fontSize: 11, opacity: 0.6, marginTop: 4 } }, "确认前双方都显示未配对；拒绝则不会建立。同意前请核对上面的证书指纹前缀与对方本机证书一致。"),
						h("div", { style: { display: "flex", gap: 8, marginTop: 8 } },
							h("button", { type: "button", "data-mesh-act": "approve:" + p.id, disabled: busy, onClick: function () { onApprove(p.id); } }, "同意并建立"),
							h("button", { type: "button", "data-mesh-act": "reject:" + p.id, disabled: busy, onClick: function () { onReject(p.id); } }, "拒绝"),
						),
					);
				}

				var q = String(search || "").trim().toLowerCase();
				var visible = nodes.filter(function (n) {
					if (!q) return true;
					return (String(n.label || "") + " " + String(n.viewUrl || "") + " " + String(n.controlBase || "")).toLowerCase().indexOf(q) >= 0;
				});
				visible = visible.slice().sort(function (a, b) {
					if (sort === "status") {
						var order = { invalid: 0, unreachable: 0, offline: 1, pending: 2, unpaired: 3, online: 4 };
						return (order[a.status] || 9) - (order[b.status] || 9);
					}
					return String(a.label || "").localeCompare(String(b.label || ""));
				});
				var selCount = Object.keys(sel).filter(function (k) { return sel[k]; }).length;
				var settings = view && view.settings;
				var empty = view !== null && nodes.length === 0;
				return h("div", { "data-mesh-panel": "1", style: { padding: "18px 22px", height: "100%", overflow: "auto", boxSizing: "border-box", background: "transparent" } },
					h("div", { style: { display: "flex", alignItems: "baseline", gap: 12 } },
						h("div", { style: { fontSize: 20, fontWeight: 600 } }, "多端互联"),
						h("button", { type: "button", "data-mesh-act": "add", disabled: busy, onClick: function () { setShowAdd(!showAdd); setErr(""); }, style: { marginLeft: "auto" } }, showAdd ? "收起" : "添加节点"),
					),
					h("div", { style: { fontSize: 12, opacity: 0.65, margin: "4px 0 10px" } }, "双向配对 · 双方各显对方 · 打开为新标签页" + (selfInfo ? " · 本机 " + String(selfInfo.label || "") + "（" + String(selfInfo.instanceId || "") + "）" : "")),
					listener
						? h("div", { "data-mesh-listener": listener.ok ? "ok" : "error", "data-mesh-listener-code": listener.errorCode || "", style: { fontSize: 12, marginBottom: 6, color: listener.ok ? "#2e7d32" : "#b3261e" } },
							listener.ok
								? "本机监听 " + String(listener.protocol || "") + "://" + String(listener.bind) + ":" + String(listener.port) + " · 就绪" + (listener.certFingerprintPrefix ? " · 本机证书 " + String(listener.certFingerprintPrefix) + " …" : "") + (listener.hasLaunchToken ? "" : "（无 launch token，使用 .credentials.yaml 签名 cookie 反代）")
								: h("span", null,
									"本机监听 " + String(listener.protocol || "") + "://" + String(listener.bind) + ":" + String(listener.port) + " 失败：" + String(listener.error || "未知错误"),
									h("button", { type: "button", "data-mesh-act": "retry-listen", disabled: busy, onClick: onRetryListen, style: { marginLeft: 8 } }, "重试监听"),
								))
						: null,
					listener && listener.certFingerprint && String(listener.protocol) === "https"
						? h("div", { "data-mesh-cert": listener.certFingerprintPrefix, style: { fontSize: 11, opacity: 0.6, marginBottom: 8, wordBreak: "break-all" } }, "本机证书指纹 " + String(listener.certFingerprintPrefix) + " …（自签，对端配对时按此钉住）"
							+ (listener.certNotAfter ? " · 有效期至 " + String(listener.certNotAfter) : ""))
						: null,
					listener && String(listener.bind) === "0.0.0.0"
						? h("div", { "data-mesh-risk": "1", style: { fontSize: 12, color: "#8a6d1f", background: "#fff8e1", border: "1px solid #f0e0a8", borderRadius: 8, padding: "6px 10px", marginBottom: 8 } }, "风险提示：监听 0.0.0.0 表示对局域网/所有网卡开放；请确认防火墙边界，并用 https + 指纹钉住，不要改回明文。")
						: null,
					listener && String(listener.protocol) === "http"
						? h("div", { "data-mesh-insecure": "1", style: { fontSize: 12, color: "#b3261e", background: "#fdecea", border: "1px solid #f3c2bd", borderRadius: 8, padding: "6px 10px", marginBottom: 8 } }, "明文 http 已显式开启：配对码与 token 会以明文过网；默认应为 https（自签 + 指纹钉住）。")
						: null,
					view && view.limits
						? h("div", { "data-mesh-limits": "1", style: { fontSize: 11, opacity: 0.65, marginBottom: 10 } }, "配对限流：同 IP 每分钟最多 " + String(view.limits.ipLimit) + " 次 · 同一配对码错 " + String(view.limits.codeMaxFails) + " 次作废 · 本分钟最高 " + String((view.limits.ipAttempts && view.limits.ipAttempts[0] && view.limits.ipAttempts[0].attempts) || 0) + " 次 · 已作废码 " + String(view.limits.lockedCodes) + " 个")
						: null,
					pending.length ? h("div", { "data-mesh-pending-list": "1", style: { marginBottom: 12 } }, pending.map(pendingCard)) : null,
					h("div", { "data-mesh-settings": "1", style: { border: "1px solid var(--dsw-alias-border-l2, #ddd)", borderRadius: 10, padding: "10px 12px", marginBottom: 12, background: "var(--dsw-alias-bg-layer-1)" } },
						h("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 8 } }, "本机设置", settings && settings.pending ? h("span", { "data-mesh-settings-pending": "1", style: { marginLeft: 8, fontSize: 11, color: "var(--dsw-alias-state-warn-primary, #8a6d1f)" } }, "未生效（当前 " + String(settings.active.protocol) + "://" + String(settings.active.bind) + ":" + String(settings.active.port) + "，见下方状态文件）") : null),
						view && view.listener && !view.listener.canProxyGui
							? h("div", { "data-mesh-token-missing": "1", style: { fontSize: 11, color: "#8a6d1f", marginBottom: 8, wordBreak: "break-all" } }, "既无 launch token 也无 browser-session 密钥：打开对端将直连（中继不可用）。已查 token 路径：" + ((view.listener.launchTokenSearched || []).join("；") || "无候选路径"))
							: view && view.listener && !view.listener.hasLaunchToken
								? h("div", { "data-mesh-token-missing": "0", style: { fontSize: 11, opacity: 0.6, marginBottom: 8 } }, "无 launch token：反代使用 .credentials.yaml 的签名 cookie（自动，不落盘、不入日志）")
								: null,
						view && view.state
							? h("div", { "data-mesh-state-file": view.state.file || "", "data-mesh-state-writable": view.state.writable ? "1" : "0", style: { fontSize: 11, opacity: 0.7, marginBottom: 8, wordBreak: "break-all", color: view.state.writable ? "inherit" : "var(--dsw-alias-state-error-primary, #b3261e)" } },
								"状态文件 " + String(view.state.file || "（无路径）") + " · " + (view.state.writable ? "可写" : "不可写：" + String(view.state.writeError || "未知")) + (view.state.homeSource === "homedir-fallback" ? "（未设 DSH_HOME，已用家目录兜底）" : "") + (view.state.lastSaveError ? " · 上次保存失败：" + String(view.state.lastSaveError) : ""))
							: null,
						h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" } },
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } }, "监听端口", h("input", { "data-mesh-set": "port", value: cfg.port, inputMode: "numeric", onChange: function (e) { var n = copyObject(cfg); n.port = e.target.value; dirtyRef.current = true; setCfg(n); }, style: { width: 90, padding: "5px 6px", border: "1px solid #ccc", borderRadius: 6 } })),
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } }, "bind", h("select", { "data-mesh-set": "bind", value: cfg.bind, onChange: function (e) { var n = copyObject(cfg); n.bind = e.target.value; dirtyRef.current = true; setCfg(n); }, style: { padding: "5px 6px", border: "1px solid #ccc", borderRadius: 6 } }, h("option", { value: "0.0.0.0" }, "0.0.0.0（对外）"), h("option", { value: "127.0.0.1" }, "127.0.0.1（仅本机）"))),
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } }, "默认协议", h("select", { "data-mesh-set": "protocol", value: cfg.protocol, onChange: function (e) { var n = copyObject(cfg); n.protocol = e.target.value; dirtyRef.current = true; setCfg(n); }, style: { padding: "5px 6px", border: "1px solid #ccc", borderRadius: 6 } }, h("option", { value: "https" }, "https（自签，推荐）"), h("option", { value: "http" }, "http（明文，不推荐）"))),
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } }, "并发上限", h("input", { "data-mesh-set": "maxConcurrency", value: cfg.maxConcurrency, inputMode: "numeric", onChange: function (e) { var n = copyObject(cfg); n.maxConcurrency = e.target.value; dirtyRef.current = true; setCfg(n); }, style: { width: 80, padding: "5px 6px", border: "1px solid #ccc", borderRadius: 6 } })),
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12 } }, "GUI 端口（反代）", h("input", { "data-mesh-set": "guiPort", value: cfg.guiPort, inputMode: "numeric", placeholder: "0=自动", onChange: function (e) { var n = copyObject(cfg); n.guiPort = e.target.value; dirtyRef.current = true; setCfg(n); }, style: { width: 80, padding: "5px 6px", border: "1px solid #ccc", borderRadius: 6 } })),
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, flex: "1 1 220px" } }, "本机对外地址（publicBase）", h("input", { "data-mesh-set": "publicBase", value: cfg.publicBase || "", placeholder: "https://mesh.example.com（留空=不配置）", onChange: function (e) { var n = copyObject(cfg); n.publicBase = e.target.value; dirtyRef.current = true; setCfg(n); }, style: { padding: "5px 6px", border: "1px solid #ccc", borderRadius: 6 } })),
							h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, flex: "1 1 100%" } },
								h("span", null, "配对确认"),
								h("label", { style: { display: "flex", alignItems: "center", gap: 6, fontWeight: 400 } },
									h("input", { type: "checkbox", "data-mesh-set": "autoApprove", checked: Boolean(cfg.autoApprove), onChange: function (e) { var n = copyObject(cfg); n.autoApprove = e.target.checked; dirtyRef.current = true; setCfg(n); } }),
									"配对码直接通过（跳过对方确认，默认关）",
								),
							),
							h("button", { type: "button", "data-mesh-act": "save-settings", disabled: busy, onClick: onSaveSettings }, "保存设置"),
						),
						String(cfg.bind) === "0.0.0.0"
							? h("div", { "data-mesh-bind-warn": "1", style: { marginTop: 8, fontSize: 12, color: "#8a6d1f" } }, "将监听所有网卡：确认只在可信网络暴露，并保持 https。")
							: null,
						String(cfg.protocol) === "http"
							? h("div", { "data-mesh-proto-warn": "1", style: { marginTop: 6, fontSize: 12, color: "#b3261e" } }, "将关闭 TLS：配对码与 token 明文传输，仅用于排障并尽快改回 https。")
							: null,
					),
					lanPanel(),
					h("div", { "data-mesh-toolbar": "1", style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 } },
						h("input", { "data-mesh-search": "1", value: search, placeholder: "搜索名称或地址", onChange: function (e) { setSearch(e.target.value); }, style: { padding: "6px 8px", border: "1px solid #ccc", borderRadius: 6, width: 180 } }),
						h("select", { "data-mesh-sort": "1", value: sort, onChange: function (e) { setSort(e.target.value); }, style: { padding: "6px 8px", border: "1px solid #ccc", borderRadius: 6 } }, h("option", { value: "name" }, "按名称"), h("option", { value: "status" }, "按状态")),
						h("button", { type: "button", "data-mesh-act": "refresh", disabled: busy, onClick: function () { refresh(); } }, "刷新"),
						selCount ? h("button", { type: "button", "data-mesh-act": "delete-selected", disabled: busy, style: { color: "var(--dsw-alias-state-error-primary, #b3261e)" }, onClick: onBatchDelete }, "删除所选（" + selCount + "）") : null,
					),
					err ? h("div", { "data-mesh-error": "1", style: { background: "var(--dsw-alias-bg-layer-2, #fdecea)", color: "var(--dsw-alias-state-error-primary, #b3261e)", border: "1px solid var(--dsw-alias-state-error-primary, #f3c2bd)", borderRadius: 8, padding: "8px 10px", marginBottom: 12, fontSize: 13 } }, err) : null,
					msg ? h("div", { "data-mesh-msg": "1", "data-mesh-open-state": openState || "", style: { background: "var(--dsw-alias-bg-layer-2, #e8f5e9)", color: "var(--dsw-alias-state-success-primary, #2e7d32)", border: "1px solid var(--dsw-alias-state-success-primary, #c8e6c9)", borderRadius: 8, padding: "8px 10px", marginBottom: 12, fontSize: 13 } }, msg) : null,
					fallbackState
						? h("div", { "data-mesh-fallback": "1", "data-mesh-fallback-url": fallbackState.url || "", "data-mesh-fallback-reason": fallbackState.reason || "", style: { background: "var(--dsw-alias-bg-layer-2, #fff8e1)", border: "1px solid var(--dsw-alias-state-warn-primary, #f0e0a8)", borderRadius: 8, padding: "8px 10px", marginBottom: 12, fontSize: 12 } },
							h("div", { style: { fontWeight: 600 } }, "目标地址"),
							h("div", { "data-mesh-fallback-link": "1", style: { marginTop: 3, wordBreak: "break-all", fontFamily: "monospace", fontSize: 11 } }, fallbackState.url || "（无可用地址）"),
							h("div", { style: { marginTop: 3, opacity: 0.8 } }, fallbackState.reason || ""),
							h("div", { style: { display: "flex", gap: 8, marginTop: 6 } },
								h("button", { type: "button", "data-mesh-act": "copy-url", disabled: !fallbackState.url, onClick: onCopyUrl }, "复制链接"),
								h("button", { type: "button", "data-mesh-act": "open-here", disabled: !fallbackState.url, onClick: onOpenHere }, "在当前页打开"),
								h("button", { type: "button", "data-mesh-act": "open-embed", disabled: !fallbackState.url, onClick: onOpenEmbed }, "在本页内嵌打开"),
							),
						)
						: null,
					view === null
						? h("div", { style: { opacity: 0.6, fontSize: 13 } }, "加载中…")
						: empty
							? h("div", { "data-mesh-empty": "1", style: { display: "flex", alignItems: "center", gap: 12, border: "1px dashed var(--dsw-alias-border-l2, #ccc)", borderRadius: 10, padding: "18px 20px", background: "var(--dsw-alias-bg-layer-1)" } },
								h("div", { style: { fontSize: 13, opacity: 0.8 } }, "尚未添加对端节点。"),
								h("button", { type: "button", "data-mesh-act": "add-empty", onClick: function () { setShowAdd(true); setErr(""); } }, "添加节点"),
							)
							: h("div", { "data-mesh-card-grid": "1", style: { display: "flex", gap: 12, flexWrap: "wrap" } }, visible.length ? visible.map(card) : h("div", { "data-mesh-nomatch": "1", style: { fontSize: 13, opacity: 0.7 } }, "没有匹配的节点")),
					showAdd ? addForm() : null,
					embedState
						? h("div", { "data-mesh-embed": "1", "data-mesh-embed-url": embedState.url || "", style: { marginTop: 12, border: "1px solid var(--dsw-alias-border-l2, #ddd)", borderRadius: 10, padding: 10, background: "var(--dsw-alias-bg-layer-1)" } },
							h("div", { style: { display: "flex", gap: 8, alignItems: "center", marginBottom: 8, fontSize: 12 } },
								h("span", null, "内嵌打开（外部窗口不可用）：" + String(embedState.url || "")),
								h("button", { type: "button", "data-mesh-act": "embed-close", onClick: function () { setEmbedState(null); }, style: { marginLeft: "auto" } }, "关闭内嵌"),
							),
							h("iframe", { "data-mesh-embed-frame": "1", src: embedState.url || "about:blank", title: "mesh-embed", style: { width: "100%", height: "72vh", border: "0", borderRadius: 8, background: "#fff" } }),
						)
						: null,
					h("details", { "data-mesh-diag": "1", style: { marginTop: 10, fontSize: 11, opacity: 0.8 } },
						h("summary", { style: { cursor: "pointer" } }, "诊断（中继/凭据）"),
						h("div", { style: { marginTop: 6, wordBreak: "break-all", fontFamily: "monospace", fontSize: 10, lineHeight: 1.5 } },
							"client=" + CLIENT_VERSION + " guiPort=" + String(listener && listener.guiPort || "?") + " canProxy=" + String(listener && listener.canProxyGui) + " hasToken=" + String(listener && listener.hasLaunchToken) + " hasSecret=" + String(listener && listener.hasBrowserSecret) + " relay=" + String(view && view.relay && view.relay.ok) + "/" + String(view && view.relay && view.relay.localPort ? ("local:" + view.relay.localPort) : (view && view.relay && view.relay.reason || "-")) + (view && view.relay && view.relay.stale ? "（旧实例路由，需停用/启用或重启）" : ""),
							h("div", { "data-mesh-diag-log": "1", style: { maxHeight: 160, overflowY: "auto", marginTop: 4, paddingRight: 4 } },
								(view && view.relay && view.relay.log ? view.relay.log.slice(-20).map(function (l) { return h("div", { key: l.at + l.message }, String(l.at).slice(11, 19) + " " + String(l.level) + " " + String(l.message)); }) : h("div", null, "（暂无中继日志）")),
							),
						),
					),
					h("div", { "data-mesh-version": "1", "data-mesh-server-version": String((view && view.version) || ""), "data-mesh-client-version": CLIENT_VERSION, style: { marginTop: 14, fontSize: 11, opacity: 0.55 } }, "服务端 v" + String((view && view.version) || "?") + " / 客户端 v" + CLIENT_VERSION + " · compat=" + String((compat && compat.state) || "-")),
				);
			}

			injectPageCss();
			// mesh 的 inject 面不含 locale ⇒ 字典注册与文案绑定都做存在性守卫，缺基本面用内置中文兜底
			var MESH_PANEL_TEXT = { "page.title": "多端互联", "page.sub": "多台设备配对成只读互联面板", "entry.label": "在左侧栏显示入口", "entry.menu": "多端互联", "entry.desc": "关闭后左栏不显示本页入口；关闭的入口收进左侧栏「更多」菜单" };
			try { if (ctx.locale && typeof ctx.locale.register === "function") ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-mesh: panel dictionaries"); } catch (e) { /* 无 locale 基本面 ⇒ 中文兜底 */ }
			var entryRuntime = createEntryRuntime(ctx, function (key) { try { if (ctx.locale && typeof ctx.locale.bind === "function") return ctx.locale.bind(PANEL_NS)(key); } catch (e) { /* 回落 */ } return MESH_PANEL_TEXT[key] || key; });
			var MeshEntrySwitch = makeEntrySwitch(entryRuntime);
			var MeshPageWrapped = makeSwitchWrap(MeshPanel, MeshEntrySwitch);
			syncSidebarEntry(ctx, entryRuntime, { id: PP_PANEL_ID, order: PP_PANEL_ORDER, ns: PANEL_NS, icon: MeshIcon, menuRow: makeEntryMenuRow(MeshIcon, ctx) });
			ctx.slots.inject("main", function () { return ctx.slots.register({ name: "main", key: PP_PANEL_ID, inject: function () { return { pageT: entryRuntime.t, entryT: entryRuntime.t }; } }, MeshPageWrapped); });
			// panellist 注册改由 syncSidebarEntry 按 ui.sidebarEntry 运行期注册/注销（2026-11-27 插件统一优化）
		}

		exports.inject = ["slots", "connection", "layout"];
		exports.apply = apply;
		return module.exports;
	},
});
