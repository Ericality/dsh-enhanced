window.__ModuleLoader__.load({
	id: "@ericality/dsh-mesh-panel",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var h = React.createElement;

		// 构建时写入的客户端版本（服务端版本在 view.version 里；两者一起显示，升级没落地时一眼可见）。
		var CLIENT_VERSION = "0.7.3";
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
			"[data-pp-page=\"@ericality/dsh-mesh-panel\"],[data-pp-entry=\"@ericality/dsh-mesh-panel\"],.cfg-card[data-mesh-root]{--pp-accent:light-dark(#0a7d86,#0ca3af)}",
			// v11（密集元素展示规范）：节点卡 = 摘要行 + 折叠详情；详情内字段桌面 2 列
			".mesh-node{display:flex;flex-direction:column;gap:6px}",
			".mesh-node>.cfg-row{min-height:44px}",
			".mesh-node-detail{display:flex;flex-direction:column;gap:8px;padding-top:2px}",
			".mesh-node-detail .cfg-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-items:start}",
			".mesh-node-detail .cfg-fields>.cfg-field{min-width:0}",
			"@media (max-width:720px){.mesh-node-detail .cfg-fields{grid-template-columns:1fr}}",
			"/* ── owner 差异（P4 路线 B）：二维码 / 状态点 / 只读对端日志行 / 内嵌框 / 工具栏与长输入宽度；全部带包根前缀，不进内核标记段 ── */",
			".cfg-card[data-mesh-root] .mesh-qr{display:flex;flex:none;width:170px;min-height:170px;align-items:flex-start;justify-content:center}",
			".cfg-card[data-mesh-root] .mesh-qr svg{display:block;width:170px;height:170px;border-radius:6px}",
			".cfg-card[data-mesh-root] .mesh-dot{width:9px;height:9px;border-radius:50%;flex:none;background:var(--pp-text-tertiary)}",
			".cfg-card[data-mesh-root] .mesh-dot[data-tone=ok]{background:var(--pp-state-ok)}",
			".cfg-card[data-mesh-root] .mesh-dot[data-tone=warn]{background:var(--pp-state-warn)}",
			".cfg-card[data-mesh-root] .mesh-dot[data-tone=error]{background:var(--pp-state-error)}",
			".cfg-card[data-mesh-root] .mesh-dot[data-tone=muted]{background:var(--pp-text-tertiary)}",
			".cfg-card[data-mesh-root] .mesh-log-body{max-height:200px;overflow:auto}",
			".cfg-card[data-mesh-root] .mesh-log-body .cfg-row{padding:4px 10px}",
			".cfg-card[data-mesh-root] .mesh-log-line{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;line-height:16px;word-break:break-all}",
			".cfg-card[data-mesh-root] .mesh-embed-frame{display:block;width:100%;height:72vh;border:0;border-radius:8px;background:var(--dsw-alias-bg-layer-3)}",
			".cfg-card[data-mesh-root] .mesh-wide{width:100%}",
			".cfg-card[data-mesh-root] .mesh-search{width:180px}",
			".cfg-card[data-mesh-root] .mesh-select{width:auto;min-width:120px}",
			".cfg-card[data-mesh-root] .mesh-code{font-size:15px;letter-spacing:1px}",
			".cfg-card[data-mesh-root] .mesh-toolbar .cfg-head{width:100%}",
			"@media (max-width:480px){.cfg-card[data-mesh-root] .mesh-qr,.cfg-card[data-mesh-root] .mesh-qr svg{width:150px;min-height:150px}.cfg-card[data-mesh-root] .mesh-search{width:100%}.cfg-card[data-mesh-root] .mesh-embed-frame{height:56vh}}",
			// v5b：字段行式化（同类型设置合并成一组行，不再每字段一个气泡）
			".cfg-card[data-mesh-root] .cfg-fields{display:flex;flex-direction:column;gap:0;border:1px solid var(--pp-group-brd,var(--dsw-alias-border-l2));border-radius:14px;background:var(--pp-group-bg,transparent);overflow:hidden}",
			".cfg-card[data-mesh-root] .cfg-field{display:flex;flex-direction:column;gap:2px;padding:4px 12px;border:0;border-bottom:1px solid var(--pp-row-line,var(--dsw-alias-border-l1));border-radius:0;background:transparent;backdrop-filter:none;box-shadow:none;min-width:0}",
			".cfg-card[data-mesh-root] .cfg-field:last-child{border-bottom:0}",
			".cfg-card[data-mesh-root] .cfg-field > .cfg-head{display:flex;align-items:center;gap:10px;min-height:28px;margin:0;padding:0;border:0;background:none;flex-wrap:nowrap;min-width:0}",
			".cfg-card[data-mesh-root] .cfg-field > .cfg-head > .cfg-label{flex:0 0 auto;min-width:96px;font-size:12.5px;font-weight:500;line-height:16px}",
			".cfg-card[data-mesh-root] .cfg-field > .cfg-head > .cfg-input,.cfg-card[data-mesh-root] .cfg-field > .cfg-head > .cfg-select{flex:1 1 auto;width:auto;min-width:0}",
			".cfg-card[data-mesh-root] .cfg-field > .cfg-head > .cfg-switch-line{margin-left:auto}",
			".cfg-card[data-mesh-root] .cfg-field > .cfg-hint{margin:0;font-size:10.5px;line-height:14px;padding-left:106px}",
			".cfg-card[data-mesh-root] .cfg-section > .cfg-fields{margin-top:2px}",
			// v5b 强调色强化：卡片描边/标题竖条/Tab 选中/主按钮统一用本包 accent（青）
			".cfg-card[data-mesh-root] .cfg-group{border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 30%,transparent)}",
			".cfg-card[data-mesh-root] .cfg-section-t::before{background:var(--pp-accent,var(--dsw-alias-state-business-primary))}",
			".cfg-card[data-mesh-root] .cfg-tab[aria-selected=\"true\"]{color:var(--pp-accent,var(--dsw-alias-state-business-primary));box-shadow:inset 0 -2px 0 var(--pp-accent,var(--dsw-alias-state-business-primary))}",
			".cfg-card[data-mesh-root] .cfg-btn-primary{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:transparent}",
			// v5b 手机压缩：隐藏次要说明与详情行、收紧行高，节点卡不再一屏放不下
			"@media (max-width:480px){.cfg-card[data-mesh-root] .cfg-field > .cfg-hint{display:none}.cfg-card[data-mesh-root] .cfg-row-d{display:none}.cfg-card[data-mesh-root] .cfg-field{padding:2px 12px;min-height:30px}.cfg-card[data-mesh-root] .cfg-section{padding-top:8px;margin-top:8px}.cfg-card[data-mesh-root] .cfg-section-head{margin-bottom:2px}.cfg-card[data-mesh-root] .cfg-actions{flex-wrap:wrap;justify-content:flex-end;gap:6px}}",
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

		// ═══════════════════════════════════════════════════════════════════
		//  设置面统一内核（P4 路线 B；单一源 shared/ui/settings.css）
		//  · 静态 98 条内核单独注入（独立 style id dsh-mesh-kernel-css，幂等），与 page 内核分离；
		//  · 标记段内文本由 scripts/sync-ui-kernel.mjs 写入，禁手改；本包不登记 migrated.settings（P3c freeze 期预备段）；
		//  · owner 差异（二维码/状态点/只读日志行/内嵌框等）在 PP_CSS 标记段之外，每条带 .cfg-card[data-mesh-root] 前缀。
		// ═══════════════════════════════════════════════════════════════════
		var SETTINGS_KERNEL_CSS = [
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
			"/* @ui-kernel:settings:end */"
		].join("");
		function injectSettingsKernelCss() {
			try {
				if (!document.getElementById("dsh-mesh-kernel-css")) {
					var st = document.createElement("style");
					st.id = "dsh-mesh-kernel-css";
					st.textContent = SETTINGS_KERNEL_CSS;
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
		/* v0.6.24（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
		   没装宿主层时该函数静默降级，本页第一屏自己的开关照常工作。 */
		function registerSidebarEntryForHost(ctx, desc) {
			try {
				var g = typeof window !== "undefined" ? window : globalThis;
				var reg = g.__DSH_HOST_COMPAT_SIDEBAR_ENTRIES__;
				if (reg && typeof reg.register === "function") {
					var off = reg.register(desc);
					if (ctx && ctx.effect) ctx.effect(function () { return off; }, "sidebar-entry registry");
					return;
				}
				(g.__DSH_HOST_COMPAT_SIDEBAR_ENTRIES_PENDING__ = g.__DSH_HOST_COMPAT_SIDEBAR_ENTRIES_PENDING__ || []).push(desc);
			} catch (e) { /* 宿主适配层不可用 ⇒ 降级为页面内自己的开关 */ }
		}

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
				// v5b：配置卡按功能分 Tab（概览 / 对端 / 局域网 / 高级），localStorage 记忆
				var meshTabS = ppr.useState(function () { try { return localStorage.getItem("dsh-pp-tab:dsh-mesh-panel") || "overview"; } catch (e) { return "overview"; } });
				var meshTab = meshTabS[0];
				var setMeshTab = meshTabS[1];
				function switchMeshTab(k) { setMeshTab(k); try { localStorage.setItem("dsh-pp-tab:dsh-mesh-panel", k); } catch (e) {} }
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
				// v11（密集元素展示规范）：节点详情折叠（一个节点 = 一张摘要卡）
				var expandedNodesS = ppr.useState({});
				var expandedNodes = expandedNodesS[0];
				var setExpandedNodes = expandedNodesS[1];
				function toggleNodeDetail(id) { var nx = copyObject(expandedNodes); nx[id] = !expandedNodes[id]; setExpandedNodes(nx); }
				var cfgS = ppr.useState({ port: "", bind: "127.0.0.1", protocol: "https", maxConcurrency: "32", autoApprove: false, guiPort: "0", publicBase: "", publicAccess: "phone-only", phoneBindRealIp: true, trustProxyHeaders: true });
				var cfg = cfgS[0];
				var setCfg = cfgS[1];
				var dirtyRef = React.useRef(false);
				var lanCfgS = ppr.useState({ enabled: false, qrTtlSec: "60", sessionTtlSec: "28800", neverExpire: false, maxSessions: "5", hostOverride: "" });
				var lanCfg = lanCfgS[0], setLanCfg = lanCfgS[1];
				var lanRenameS = ppr.useState({ id: "", value: "" });
				var lanRename = lanRenameS[0], setLanRename = lanRenameS[1];
				var pendingOkS = ppr.useState({});
				var pendingOk = pendingOkS[0], setPendingOk = pendingOkS[1];
				var lanDirty = React.useRef(false);
				var lanQrS = ppr.useState(null);
				var lanQr = lanQrS[0], setLanQr = lanQrS[1];
				var lanBusyS = ppr.useState(false);
				var lanBusy = lanBusyS[0], setLanBusy = lanBusyS[1];
				var lanMsgS = ppr.useState("");
				var lanMsg = lanMsgS[0], setLanMsg = lanMsgS[1];
				var lanQrShown = React.useRef(false);
				// 0.7.1 唤醒对端：唤醒设置（token 只进不出，服务端只回 hasToken）+ 每节点唤醒中状态。
				var wakeDirty = React.useRef(false);
				var wakeCfgS = ppr.useState({ url: "", token: "", entity: "script.pc_wake", hasToken: false });
				var wakeCfg = wakeCfgS[0], setWakeCfg = wakeCfgS[1];
				var wakeBusyS = ppr.useState(false);
				var wakeBusy = wakeBusyS[0], setWakeBusy = wakeBusyS[1];
				var wakeMsgS = ppr.useState("");
				var wakeMsg = wakeMsgS[0], setWakeMsg = wakeMsgS[1];
				var wakingS = ppr.useState({});
				var waking = wakingS[0], setWaking = wakingS[1];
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
						setCfg({ port: String(view.settings.saved.port), bind: view.settings.saved.bind, protocol: view.settings.saved.protocol, maxConcurrency: String(view.settings.saved.maxConcurrency || 32), autoApprove: Boolean(view.settings.saved.autoApprove), guiPort: String(view.settings.saved.guiPort || 0), publicBase: String(view.settings.saved.publicBase || ""), publicAccess: view.settings.saved.publicAccess === "full" ? "full" : "phone-only", phoneBindRealIp: view.settings.saved.phoneBindRealIp !== false, trustProxyHeaders: view.settings.saved.trustProxyHeaders !== false });
					}
				}, [savedSig]);
				var lanSig = view && view.lan && view.lan.settings ? JSON.stringify(view.lan.settings) + "|" + String(view.lan.enabled) : "";
				ppr.useEffect(function () {
					if (view && view.lan && view.lan.settings && !lanDirty.current) {
						var s2 = view.lan.settings;
						setLanCfg({ enabled: Boolean(view.lan.enabled), qrTtlSec: String(s2.qrTtlSec), sessionTtlSec: String(s2.sessionTtlSec), neverExpire: Boolean(s2.neverExpire), maxSessions: String(s2.maxSessions), hostOverride: String(s2.hostOverride || "") });
					}
				}, [lanSig]);
				var wakeSig = view && view.settings && view.settings.wake ? JSON.stringify(view.settings.wake) : "";
				ppr.useEffect(function () {
					if (view && view.settings && view.settings.wake && !wakeDirty.current) {
						var w = view.settings.wake;
						setWakeCfg({ url: String(w.url || ""), token: "", entity: String(w.entity || "script.pc_wake"), hasToken: Boolean(w.hasToken) });
					}
				}, [wakeSig]);
				ppr.useEffect(function () {
					var enabled = Boolean(view && view.lan && view.lan.enabled);
					if (!enabled) return undefined;
					var timer = setInterval(function () {
						if (!lanQrShown.current) return;
						call("lan.qr", {}).then(function (res) { if (res && res.ok && res.value) setLanQr(res.value); }, function () {});
					}, 55000);
					return function () { clearInterval(timer); };
				}, [Boolean(view && view.lan && view.lan.enabled)]);
				// P4 路线 B：旧自绘响应式覆盖（mesh-panel-responsive 动态 style 标签）已删除，
				// 移动端由 page 内核 media 与 owner 前缀规则承接。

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
					// 路线 B：高级选项常驻可见（取消折叠），仍只在非空时提交；载荷键与 RPC 端点不变。
					if (String(form.peerId || "").trim()) payload.peerId = form.peerId;
					if (String(form.controlBase || "").trim()) payload.controlBase = form.controlBase;
					if (String(form.viewUrl || "").trim()) payload.viewUrl = form.viewUrl;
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
				function onApprove(requestId, confirmed) {
					setBusy(true); setErr(""); setMsg("");
					call("approve", { requestId: requestId, confirmed: Boolean(confirmed) }).then(function (res) {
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
					call("set-settings", { port: cfg.port, bind: cfg.bind, protocol: cfg.protocol, maxConcurrency: cfg.maxConcurrency, autoApprove: cfg.autoApprove, guiPort: cfg.guiPort, publicBase: cfg.publicBase, publicAccess: cfg.publicAccess, phoneBindRealIp: Boolean(cfg.phoneBindRealIp), trustProxyHeaders: Boolean(cfg.trustProxyHeaders) }).then(function (res) {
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
				function onWakeField(key, value) {
					var n = copyObject(wakeCfg);
					n[key] = value;
					wakeDirty.current = true;
					setWakeCfg(n);
				}
				// 唤醒设置单独保存：只发 wake 子键（服务端识别为独立保存，不重建监听、不动其他设置）。
				// 令牌框留空=不发送 token（保持已存令牌）；非空才写入。
				function onSaveWake() {
					setWakeBusy(true); setErr(""); setWakeMsg("");
					var patch = { url: String(wakeCfg.url || ""), entity: String(wakeCfg.entity || "") };
					var tok = String(wakeCfg.token || "").trim();
					if (tok) patch.token = tok;
					call("set-settings", { wake: patch }).then(function (res) {
						setWakeBusy(false);
						if (res && res.ok) {
							wakeDirty.current = false;
							var w = res.value && res.value.wake;
							setWakeCfg({ url: String((w && w.url) || ""), token: "", entity: String((w && w.entity) || "script.pc_wake"), hasToken: Boolean(w && w.hasToken) });
							setWakeMsg("唤醒设置已保存");
							refresh();
						} else setErr("唤醒设置保存失败（" + errText(res) + "）");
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
				function startLanRename(s) {
					setLanRename({ id: s.fullId, value: String(s.name || "") });
				}
				function saveLanRename() {
					if (!lanRename.id) return;
					setLanBusy(true); setErr(""); setLanMsg("");
					call("lan.rename", { id: lanRename.id, name: String(lanRename.value || "") }).then(function (res) {
						setLanBusy(false);
						if (res && res.ok) { setLanRename({ id: "", value: "" }); setLanMsg("备注名已保存"); refresh(); }
						else setErr("备注名保存失败（" + errText(res) + "）");
					});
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
				// 0.7.1：唤醒对端（只发本机 HA 脚本请求；按钮仅非在线节点显示）。
				function onWake(id) {
					setErr(""); setMsg("");
					setWaking(function (prev) { var n = copyObject(prev); n[id] = true; return n; });
					call("wake", { nodeId: id }).then(function (res) {
						setWaking(function (prev) { var n = copyObject(prev); n[id] = false; return n; });
						if (res && res.ok) {
							var v = res.value || {};
							setMsg("已发送唤醒指令（" + String(v.entity || "script.pc_wake") + "）：对端开机需要几十秒，稍后可点“测试连通”");
						} else setErr("唤醒失败（" + errText(res) + "）");
						refresh();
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

				// ── 路线 B 基元助手：纵向表单卡唯一布局（cfg-section / cfg-fields / cfg-field / cfg-row）──
				// 布尔一律 role=switch 的 cfg-switch（38x21，内核），不再用原生 checkbox；状态用 cfg-badge/cfg-status。
				function cfgSection(key, attrs, children) {
					return h("div", Object.assign({ className: "cfg-section", key: key }, attrs || {}), children);
				}
				function cfgField(key, attrs, children) {
					return h("div", Object.assign({ className: "cfg-field", key: key }, attrs || {}), children);
				}
				function cfgHead(key, label, right) {
					return h("div", { className: "cfg-head", key: key }, [
						h("span", { className: "cfg-label", key: "l" }, label),
						right || null
					]);
				}
				function cfgSwitch(key, checked, onToggle, label, attrs) {
					return h("button", Object.assign({
						key: key, type: "button", role: "switch",
						"aria-checked": checked ? "true" : "false",
						"aria-label": label, className: "cfg-switch",
						onClick: onToggle
					}, attrs || {}));
				}
				function cfgBtn(key, act, text, opts) {
					var o = opts || {};
					var cls = "cfg-btn cfg-btn-sm" + (o.variant ? " " + o.variant : "");
					return h("button", Object.assign({
						key: key, type: "button", "data-mesh-act": act, className: cls,
						disabled: o.disabled !== undefined ? o.disabled : busy,
						onClick: o.onClick
					}, o.attrs || {}), text);
				}
				function statusOf(node) {
					var st = node.revoked ? "revoked" : node.status || "unpaired";
					if (st === "online") return { text: "在线", tone: "ok" };
					if (st === "invalid") return { text: "授权无效", tone: "error" };
					if (st === "pending") return { text: "未配对", tone: "warn" };
					if (st === "unreachable") return { text: "不可达", tone: "error" };
					if (st === "address-unavailable") return { text: "地址不可用", tone: "error" };
					if (st === "revoked") return { text: "已删除", tone: "error" };
					if (st === "unpaired") return { text: "未配对", tone: "warn" };
					if (st === "needs-pin") return { text: "待钉住指纹", tone: "warn" };
					if (st === "fingerprint-mismatch") return { text: "指纹不符", tone: "error" };
					if (st === "insecure") return { text: "被拒（明文）", tone: "error" };
					return { text: "离线", tone: "muted" };
				}

				/** 本机监听：状态行 cfg-row（状态点 + 监听地址 + 证书/失败原因），异常时行内重试。 */
				function listenerSection() {
					if (!listener) return null;
					var okL = Boolean(listener.ok);
					var certLine = listener.certFingerprint && String(listener.protocol) === "https"
						? h("div", { className: "cfg-row-d", key: "cert", "data-mesh-cert": listener.certFingerprintPrefix }, "本机证书指纹 " + String(listener.certFingerprintPrefix) + " …（自签，对端配对时按此钉住）" + (listener.certNotAfter ? " · 有效期至 " + String(listener.certNotAfter) : ""))
						: null;
					return cfgSection("listener", null, [
						h("div", { className: "cfg-section-head", key: "head" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "本机监听"),
							h("span", {
								className: "cfg-badge", key: "b",
								"data-tone": okL ? "ok" : "error",
								"data-mesh-listener": okL ? "ok" : "error",
								"data-mesh-listener-code": listener.errorCode || ""
							}, okL ? "就绪" : "异常")
						]),
						h("div", { className: "cfg-row", key: "row" }, [
							h("span", { className: "mesh-dot", key: "dot", "data-tone": okL ? "ok" : "error", "aria-hidden": "true" }),
							h("div", { className: "cfg-row-main", key: "main" }, [
								h("div", { className: "cfg-row-t", key: "t" }, okL
									? "本机监听 " + String(listener.protocol || "") + "://" + String(listener.bind) + ":" + String(listener.port) + " · 就绪" + (listener.hasLaunchToken ? "" : "（无 launch token，使用 .credentials.yaml 签名 cookie 反代）")
									: "本机监听 " + String(listener.protocol || "") + "://" + String(listener.bind) + ":" + String(listener.port) + " 失败：" + String(listener.error || "未知错误")),
								certLine
							]),
							okL ? null : h("button", { key: "retry", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "retry-listen", disabled: busy, onClick: onRetryListen }, "重试监听")
						]),
						listener && String(listener.bind) === "0.0.0.0"
							? h("div", { className: "cfg-note", "data-tone": "warn", key: "risk", "data-mesh-risk": "1" }, "风险提示：监听 0.0.0.0 表示对局域网/所有网卡开放；请确认防火墙边界，并用 https + 指纹钉住，不要改回明文。")
							: null,
						listener && String(listener.protocol) === "http"
							? h("div", { className: "cfg-note", "data-tone": "warn", key: "insecure", "data-mesh-insecure": "1" }, "明文 http 已显式开启：配对码与 token 会以明文过网；默认应为 https（自签 + 指纹钉住）。")
							: null,
						view && view.limits
							? h("p", { className: "cfg-hint", key: "limits", "data-mesh-limits": "1" }, "配对限流：同 IP 每分钟最多 " + String(view.limits.ipLimit) + " 次 · 同一配对码错 " + String(view.limits.codeMaxFails) + " 次作废 · 本分钟最高 " + String((view.limits.ipAttempts && view.limits.ipAttempts[0] && view.limits.ipAttempts[0].attempts) || 0) + " 次 · 已作废码 " + String(view.limits.lockedCodes) + " 个")
							: null
					]);
				}

				/** 配对请求：纵向常驻（路线 B 不折叠），每条 = cfg-field + 同意/拒绝按钮。 */
				function pendingCard(p) {
					return cfgField("p" + p.id, { "data-mesh-pending": p.id }, [
						h("div", { className: "cfg-head", key: "h" }, [
							h("span", { className: "cfg-label", key: "l" }, "配对请求（等待你确认）：" + String(p.label || "?")),
							h("span", { className: "cfg-badge", "data-tone": "warn", key: "b" }, "待确认")
						]),
						h("p", { className: "cfg-hint", key: "fp" }, "证书指纹 " + String(p.certFingerprintPrefix || "（未提供）") + " …"),
						h("p", { className: "cfg-hint", key: "addr" }, "地址 " + (p.addressUnreliable ? "不可用（对端自报 " + String(p.reportedAddress || "-") + "，仅供参考）" : String(p.address || "-")) + " · 实例 " + String(p.fingerprint || "-")),
						p.src
							? h("p", { className: "cfg-hint", key: "src", "data-tone": p.src.public ? "error" : "muted" }, "来源 IP " + String(p.src.ip || "-") + (p.src.viaProxy ? "（经反向代理/隧道）" : "") + (p.src.public ? " · 公网来源" : " · 局域网来源"))
							: null,
						h("p", { className: "cfg-hint", key: "note" }, "确认前双方都显示未配对；拒绝则不会建立。同意前请核对上面的证书指纹前缀与对方本机证书一致。"),
						p.src && p.src.public
							? h("label", { className: "cfg-hint", key: "ok", "data-mesh-pending-confirm": p.id }, [
								h("input", { key: "i", type: "checkbox", checked: Boolean(pendingOk[p.id]), onChange: function () { var nx = copyObject(pendingOk); nx[p.id] = !pendingOk[p.id]; setPendingOk(nx); } }, " "),
								"我已核对对端证书指纹前缀，确认这不是陌生人发起的配对请求"
							])
							: null,
						h("div", { className: "cfg-head", key: "act" }, [
							h("button", { key: "a", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-act": "approve:" + p.id, disabled: busy || Boolean(p.src && p.src.public && !pendingOk[p.id]), onClick: function () { onApprove(p.id, p.src && p.src.public ? Boolean(pendingOk[p.id]) : true); } }, "同意并建立"),
							h("button", { key: "r", type: "button", className: "cfg-btn cfg-btn-danger", "data-mesh-act": "reject:" + p.id, disabled: busy, onClick: function () { onReject(p.id); } }, "拒绝")
						])
					]);
				}

				function pendingSection() {
					if (!pending.length) return null;
					return cfgSection("pending", { "data-mesh-pending-list": "1" }, [
						h("div", { className: "cfg-section-head", key: "head" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "配对请求"),
							h("span", { className: "cfg-section-meta", key: "m" }, "等待你确认 " + String(pending.length) + " 条")
						]),
						h("div", { className: "cfg-fields", key: "f" }, pending.map(pendingCard))
					]);
				}

				/** 本机设置：监听端口/bind/协议/并发/GUI 端口/对外地址 + 配对确认（cfg-switch），底部动作条保存。 */
				function settingsSection() {
					var stPending = settings && settings.pending;
					return cfgSection("settings", { "data-mesh-settings": "1" }, [
						h("div", { className: "cfg-section-head", key: "head" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "本机设置"),
							stPending
								? h("span", { className: "cfg-section-meta", key: "meta", "data-mesh-settings-pending": "1" }, "未生效（当前 " + String(settings.active.protocol) + "://" + String(settings.active.bind) + ":" + String(settings.active.port) + "，见下方状态文件）")
								: null
						]),
						view && view.listener && !view.listener.canProxyGui
							? h("p", { className: "cfg-hint", key: "tok0", "data-mesh-token-missing": "1" }, "既无 launch token 也无 browser-session 密钥：打开对端将直连（中继不可用）。已查 token 路径：" + ((view.listener.launchTokenSearched || []).join("；") || "无候选路径"))
							: view && view.listener && !view.listener.hasLaunchToken
								? h("p", { className: "cfg-hint", key: "tok1", "data-mesh-token-missing": "0" }, "无 launch token：反代使用 .credentials.yaml 的签名 cookie（自动，不落盘、不入日志）")
								: null,
						view && view.state
							? h("p", {
								className: "cfg-hint", key: "state",
								"data-mesh-state-file": view.state.file || "",
								"data-mesh-state-writable": view.state.writable ? "1" : "0",
								"data-tone": view.state.writable ? "muted" : "error"
							}, "状态文件 " + String(view.state.file || "（无路径）") + " · " + (view.state.writable ? "可写" : "不可写：" + String(view.state.writeError || "未知")) + (view.state.homeSource === "homedir-fallback" ? "（未设 DSH_HOME，已用家目录兜底）" : "") + (view.state.lastSaveError ? " · 上次保存失败：" + String(view.state.lastSaveError) : ""))
							: null,
						h("div", { className: "cfg-fields", key: "fields" }, [
							cfgField("port", null, [
								cfgHead("h", "监听端口", h("input", {
									key: "i", className: "cfg-input", "data-mesh-set": "port", value: cfg.port, inputMode: "numeric",
									onChange: function (e) { var n = copyObject(cfg); n.port = e.target.value; dirtyRef.current = true; setCfg(n); }
								}))
							]),
							cfgField("bind", null, [
								cfgHead("h", "bind", h("select", {
									key: "i", className: "cfg-select mesh-select", "data-mesh-set": "bind", value: cfg.bind,
									onChange: function (e) { var n = copyObject(cfg); n.bind = e.target.value; dirtyRef.current = true; setCfg(n); }
								}, [h("option", { key: "a", value: "0.0.0.0" }, "0.0.0.0（对外）"), h("option", { key: "b", value: "127.0.0.1" }, "127.0.0.1（仅本机）")]))
							]),
							cfgField("protocol", null, [
								cfgHead("h", "默认协议", h("select", {
									key: "i", className: "cfg-select mesh-select", "data-mesh-set": "protocol", value: cfg.protocol,
									onChange: function (e) { var n = copyObject(cfg); n.protocol = e.target.value; dirtyRef.current = true; setCfg(n); }
								}, [h("option", { key: "a", value: "https" }, "https（自签，推荐）"), h("option", { key: "b", value: "http" }, "http（明文，不推荐）")]))
							]),
							cfgField("maxConcurrency", null, [
								cfgHead("h", "并发上限", h("input", {
									key: "i", className: "cfg-input", "data-mesh-set": "maxConcurrency", value: cfg.maxConcurrency, inputMode: "numeric",
									onChange: function (e) { var n = copyObject(cfg); n.maxConcurrency = e.target.value; dirtyRef.current = true; setCfg(n); }
								}))
							]),
							cfgField("guiPort", null, [
								cfgHead("h", "GUI 端口（反代）", h("input", {
									key: "i", className: "cfg-input", "data-mesh-set": "guiPort", value: cfg.guiPort, inputMode: "numeric", placeholder: "0=自动",
									onChange: function (e) { var n = copyObject(cfg); n.guiPort = e.target.value; dirtyRef.current = true; setCfg(n); }
								}))
							]),
							cfgField("publicBase", null, [
								cfgHead("h", "本机对外地址（publicBase）", h("input", {
									key: "i", className: "cfg-input mesh-wide", "data-mesh-set": "publicBase", value: cfg.publicBase || "", placeholder: "https://mesh.example.com（留空=不配置）",
									onChange: function (e) { var n = copyObject(cfg); n.publicBase = e.target.value; dirtyRef.current = true; setCfg(n); }
								}))
							]),
							cfgField("autoApprove", null, [
								h("div", { className: "cfg-head", key: "h" }, [
									h("span", { className: "cfg-label", key: "l" }, "配对确认"),
									h("span", { className: "cfg-switch-line", key: "s" }, [
										cfgSwitch("sw", Boolean(cfg.autoApprove), function () { var n = copyObject(cfg); n.autoApprove = !cfg.autoApprove; dirtyRef.current = true; setCfg(n); }, "配对码直接通过（跳过对方确认，默认关）", { "data-mesh-set": "autoApprove" }),
										h("span", { key: "x" }, cfg.autoApprove ? "开" : "关")
									])
								]),
								h("p", { className: "cfg-hint", key: "d" }, "配对码直接通过（跳过对方确认，默认关）")
							]),
							cfgField("publicAccess", null, [
								cfgHead("h", "公开入口", h("select", {
									key: "i", className: "cfg-select mesh-select", "data-mesh-set": "publicAccess", value: cfg.publicAccess,
									onChange: function (e) { var n = copyObject(cfg); n.publicAccess = e.target.value; dirtyRef.current = true; setCfg(n); }
								}, [h("option", { key: "a", value: "phone-only" }, "手机专用（推荐：公网只开手机访问）"), h("option", { key: "b", value: "full" }, "完整（保留配对/控制面入口，不推荐）")]))
							]),
							cfg.publicAccess === "full"
								? h("div", { className: "cfg-note", "data-tone": "error", key: "pa-warn", "data-mesh-public-full": "1" }, "已选完整公开入口：/health、配对与控制面对公网可达，请只使用自有反代/隧道并保持配对确认开启；反代终结 TLS 时的对端配对仍不支持（本版未做反代节点模式）。")
								: h("p", { className: "cfg-hint", key: "pa-hint" }, "手机专用：公网来源只允许手机二维码票据与已授权界面；/health、配对与控制面一律 403。"),
							cfgField("phoneBindRealIp", null, [
								h("div", { className: "cfg-head", key: "h" }, [
									h("span", { className: "cfg-label", key: "l" }, "手机绑定真实 IP"),
									h("span", { className: "cfg-switch-line", key: "s" }, [
										cfgSwitch("sw2", Boolean(cfg.phoneBindRealIp), function () { var n = copyObject(cfg); n.phoneBindRealIp = !cfg.phoneBindRealIp; dirtyRef.current = true; setCfg(n); }, "经反代时用真实客户端 IP 绑定手机会话", { "data-mesh-set": "phoneBindRealIp" }),
										h("span", { key: "x" }, cfg.phoneBindRealIp ? "开" : "关")
									])
								]),
								h("p", { className: "cfg-hint", key: "d2" }, "开启后从 X-Forwarded-For / CF-Connecting-IP 取真实客户端 IP，换 IP 即失效；关闭则退回按 TCP 来源绑定（旧行为）。")
							]),
							cfgField("trustProxyHeaders", null, [
								h("div", { className: "cfg-head", key: "h" }, [
									h("span", { className: "cfg-label", key: "l" }, "信任反代头"),
									h("span", { className: "cfg-switch-line", key: "s" }, [
										cfgSwitch("sw3", Boolean(cfg.trustProxyHeaders), function () { var n = copyObject(cfg); n.trustProxyHeaders = !cfg.trustProxyHeaders; dirtyRef.current = true; setCfg(n); }, "从私有来源采信 X-Forwarded-For / CF-Connecting-IP", { "data-mesh-set": "trustProxyHeaders" }),
										h("span", { key: "x" }, cfg.trustProxyHeaders ? "开" : "关")
									])
								]),
								h("p", { className: "cfg-hint", key: "d3" }, "只在 TCP 来源是私有/回环地址时采信透传头；公网直连一律按 socket 地址判定，防伪造。")
							])
						]),
						h("div", { className: "cfg-actions", key: "actions" }, [
							cfg.bind === "0.0.0.0"
								? h("span", { className: "cfg-status", "data-tone": "warn", "data-mesh-bind-warn": "1", key: "bw" }, "将监听所有网卡：确认只在可信网络暴露，并保持 https。")
								: null,
							cfg.protocol === "http"
								? h("span", { className: "cfg-status", "data-tone": "error", "data-mesh-proto-warn": "1", key: "pw" }, "将关闭 TLS：配对码与 token 明文传输，仅用于排障并尽快改回 https。")
								: null,
							h("button", { key: "save", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-act": "save-settings", disabled: busy, onClick: onSaveSettings }, "保存设置")
						])
					]);
				}

				/** 唤醒设置（0.7.1）：本机 Home Assistant 脚本；对端离线时由节点动作条“唤醒对端”触发。 */
				function wakeSection() {
					return cfgSection("wake", { "data-mesh-wake": "1" }, [
						h("div", { className: "cfg-section-head", key: "head" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "唤醒设置"),
							h("span", { className: "cfg-badge", key: "b", "data-tone": wakeCfg.hasToken ? "ok" : "warn", "data-mesh-wake-state": wakeCfg.hasToken ? "configured" : "unconfigured" }, wakeCfg.hasToken ? "令牌已保存" : "未配置")
						]),
						h("p", { className: "cfg-hint", key: "desc" }, "通过本机 Home Assistant 的脚本唤醒睡眠中的对端电脑：对端离线时，对端卡片动作条会出现「唤醒对端」。"),
						h("div", { className: "cfg-fields", key: "fields" }, [
							cfgField("url", null, [
								cfgHead("h", "HA 地址", h("input", {
									key: "i", className: "cfg-input mesh-wide", "data-mesh-wake-set": "url", value: wakeCfg.url, placeholder: "如 http://homeassistant.local:8123",
									onChange: function (e) { onWakeField("url", e.target.value); }
								})),
								h("p", { className: "cfg-hint", key: "d" }, "Home Assistant 根地址（不要带 /api）；不写协议时按 http 补全。")
							]),
							cfgField("token", null, [
								cfgHead("h", "长期令牌", h("input", {
									key: "i", type: "password", className: "cfg-input mesh-wide", "data-mesh-wake-set": "token", autoComplete: "new-password",
									value: wakeCfg.token, placeholder: wakeCfg.hasToken ? "已保存，留空不改" : "HA 长期访问令牌",
									onChange: function (e) { onWakeField("token", e.target.value); }
								})),
								h("p", { className: "cfg-hint", key: "d" }, wakeCfg.hasToken ? "已保存令牌（不回显）：留空保存表示不修改。" : "在 HA「用户资料 → 长期访问令牌」里创建。")
							]),
							cfgField("entity", null, [
								cfgHead("h", "脚本实体", h("input", {
									key: "i", className: "cfg-input mesh-wide", "data-mesh-wake-set": "entity", value: wakeCfg.entity, placeholder: "script.pc_wake",
									onChange: function (e) { onWakeField("entity", e.target.value); }
								})),
								h("p", { className: "cfg-hint", key: "d" }, "调用 script.turn_on 时传入的 entity_id，默认 script.pc_wake。")
							])
						]),
						h("div", { className: "cfg-actions", key: "actions" }, [
							wakeMsg ? h("span", { className: "cfg-status", "data-tone": "ok", "data-mesh-wake-msg": "1", key: "msg" }, wakeMsg) : null,
							h("button", { key: "save", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-wake-act": "save", disabled: wakeBusy, onClick: onSaveWake }, wakeBusy ? "保存中…" : "保存唤醒设置")
						])
					]);
				}

				/** 手机局域网访问：开关（cfg-switch）、地址、二维码（.mesh-qr 保留既有自绘 SVG）、只读手机会话列表（cfg-list/cfg-row）、高级设置常驻。 */
				function lanSection() {
					if (!view || !view.lan) return null;
					var L = view.lan;
					var sessions = L.sessions || [];
					var qr = lanQr;
					var addr = L.base && L.base.url ? L.base.url + "（" + (L.base.source === "override" ? "手填" : "自动探测") + "）" : "未探测到局域网地址，请在高级设置填写对外地址";
					return cfgSection("lan", { "data-mesh-lan": "1", "data-mesh-lan-enabled": L.enabled ? "1" : "0" }, [
						h("div", { className: "cfg-section-head", key: "head" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "手机局域网访问"),
							h("span", { className: "cfg-switch-line", key: "sw" }, [
								cfgSwitch("sw", Boolean(lanCfg.enabled), onToggleLan, "手机局域网访问", { "data-mesh-lan-set": "enabled", disabled: lanBusy }),
								h("span", { key: "x" }, lanCfg.enabled ? "已开启" : "未开启")
							])
						]),
						h("p", { className: "cfg-hint", key: "desc" }, "同一局域网内扫码打开本机完整界面；二维码一次性且每分钟刷新，换到 cookie 后免扫，来源 IP 变化会失效。"),
						(L.warnings || []).map(function (w, i) {
							return h("div", { key: "w" + i, className: "cfg-note", "data-tone": "warn", "data-mesh-lan-warn": "1" }, String(w));
						}),
						h("p", { className: "cfg-plain", key: "addr" }, "访问地址：" + addr),
						L.enabled
							? h("div", { className: "cfg-head", key: "qrzone" }, [
								// 二维码：保留既有自绘 SVG（服务端 qrcode-generator 生成后整段注入，本包不引第三方 QR 库）。
								// 具名类 .mesh-qr 供 owner 规则（尺寸 170x170 / 去白底容器）使用；二维码样式不进内核标记段。
								qr && qr.svg
									? h("div", { className: "mesh-qr", key: "qr", "data-mesh-lan-qr": "1", dangerouslySetInnerHTML: { __html: qr.svg } })
									: h("div", { className: "mesh-qr cfg-empty", key: "noqr", "aria-hidden": "true" }, "点右侧按钮生成二维码"),
								h("div", { className: "cfg-row-main", key: "side" }, [
									h("p", { className: "cfg-hint", key: "u", "data-mesh-lan-url": qr ? qr.url : "" }, qr ? qr.url : "二维码每 60 秒自动刷新，旧码立即作废"),
									h("div", { className: "cfg-head", key: "act" }, [
										h("button", { key: "g", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-lan-act": "qr", disabled: lanBusy, onClick: onLanQr }, qr ? "刷新二维码" : "生成二维码"),
										h("button", { key: "r", type: "button", className: "cfg-btn", "data-mesh-lan-act": "revoke-all", disabled: lanBusy || !sessions.length, onClick: function () { onLanRevoke("all"); } }, "撤销全部手机")
									]),
									h("p", { className: "cfg-hint", key: "n" }, "手机拿到的是完整 owner 权限；仅限可信局域网，换网络或 IP 后需重新扫码。")
								])
							])
							: null,
						sessions.length
							? cfgField("sessions", null, [
								h("span", { className: "cfg-label", key: "l" }, "已授权手机（" + sessions.length + "）"),
								h("div", { className: "cfg-list", key: "list" }, sessions.map(function (s) {
									return h("div", { key: "s" + s.id, className: "cfg-row", "data-mesh-lan-session": s.id }, [
										h("div", { className: "cfg-row-main", key: "m" }, [
											lanRename.id === s.fullId
												? h("div", { className: "cfg-head", key: "e" }, [
													h("input", {
														key: "i", className: "cfg-input", "data-mesh-lan-rename": s.id, value: lanRename.value, maxLength: 24, placeholder: "设备备注名，如 我的 iPhone",
														onChange: function (e) { setLanRename({ id: lanRename.id, value: e.target.value }); }
													}),
													h("button", { key: "s", type: "button", className: "cfg-btn cfg-btn-sm cfg-btn-primary", "data-mesh-lan-act": "rename-save", disabled: lanBusy, onClick: saveLanRename }, "保存"),
													h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-lan-act": "rename-cancel", disabled: lanBusy, onClick: function () { setLanRename({ id: "", value: "" }); } }, "取消")
												])
												: h("div", { className: "cfg-row-t", key: "a" }, (s.name ? String(s.name) : "手机 " + String(s.id)) + " · IP " + String(s.ip)),
											h("div", { className: "cfg-row-d", key: "b" }, "有效期至 " + (s.expiresAt ? new Date(s.expiresAt).toLocaleString() : "永久"))
										]),
										h("div", { className: "cfg-head", key: "act" }, [
											lanRename.id === s.fullId ? null : h("button", { key: "n", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-lan-act": "rename", disabled: lanBusy, onClick: function () { startLanRename(s); } }, "改名"),
											h("button", { key: "d", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-lan-act": "revoke", disabled: lanBusy, onClick: function () { onLanRevoke(s.fullId); } }, "撤销")
										])
									]);
								}))
							])
							: null,
						h("div", { className: "cfg-fields", key: "adv" }, [
							h("div", { className: "cfg-section-head", key: "ah" }, [
								h("span", { className: "cfg-section-t", key: "t" }, "高级设置"),
								h("span", { className: "cfg-section-meta", key: "m" }, "保存后即时生效")
							]),
							cfgField("hostOverride", null, [
								cfgHead("h", "对外地址", h("input", {
									key: "i", className: "cfg-input mesh-wide", "data-mesh-lan-set": "hostOverride", value: lanCfg.hostOverride, placeholder: "https://域名（443 反代/隧道）或 https://IP:8470",
									onChange: function (e) { onLanPatch("hostOverride", e.target.value); }
								})),
								h("p", { className: "cfg-hint", key: "d" }, "域名不写端口按标准 443（反向代理或 Cloudflare Tunnel）；IP 不写端口按监听端口补全；要指定端口就显式写 :端口。")
							]),
							cfgField("qrTtlSec", null, [
								cfgHead("h", "二维码刷新", h("select", {
									key: "i", className: "cfg-select mesh-select", "data-mesh-lan-set": "qrTtlSec", value: lanCfg.qrTtlSec,
									onChange: function (e) { onLanPatch("qrTtlSec", e.target.value); }
								}, [h("option", { key: "a", value: "30" }, "30 秒"), h("option", { key: "b", value: "60" }, "60 秒（推荐）"), h("option", { key: "c", value: "120" }, "2 分钟")]))
							]),
							cfgField("sessionTtlSec", null, [
								cfgHead("h", "会话有效期", h("select", {
									key: "i", className: "cfg-select mesh-select", "data-mesh-lan-set": "sessionTtlSec", value: lanCfg.sessionTtlSec,
									onChange: function (e) { onLanPatch("sessionTtlSec", e.target.value); }
								}, [h("option", { key: "a", value: "3600" }, "1 小时"), h("option", { key: "b", value: "28800" }, "8 小时（推荐）"), h("option", { key: "c", value: "86400" }, "24 小时"), h("option", { key: "d", value: "604800" }, "7 天")]))
							]),
							cfgField("maxSessions", null, [
								cfgHead("h", "最大授权数", h("input", {
									key: "i", className: "cfg-input", "data-mesh-lan-set": "maxSessions", value: lanCfg.maxSessions, inputMode: "numeric",
									onChange: function (e) { onLanPatch("maxSessions", e.target.value); }
								}))
							]),
							cfgField("neverExpire", null, [
								h("div", { className: "cfg-head", key: "h" }, [
									h("span", { className: "cfg-label", key: "l" }, "永不过期"),
									h("span", { className: "cfg-switch-line", key: "s" }, [
										cfgSwitch("sw", Boolean(lanCfg.neverExpire), function () { onLanPatch("neverExpire", !lanCfg.neverExpire); }, "永不过期", { "data-mesh-lan-set": "neverExpire", disabled: lanBusy }),
										h("span", { key: "x" }, lanCfg.neverExpire ? "开" : "关")
									])
								])
							]),
							h("div", { className: "cfg-actions", key: "save" }, [
								lanMsg ? h("span", { className: "cfg-status", "data-tone": "ok", "data-mesh-lan-msg": "1", key: "msg" }, lanMsg) : null,
								h("button", { key: "b", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-lan-act": "save", disabled: lanBusy, onClick: onSaveLan }, "保存高级设置")
							])
						])
					]);
				}

				/** 添加对端节点：纵向 cfg-fields（高级选项常驻可见，取消原折叠）。 */
				function addForm() {
					var d = derived();
					return h("form", {
						key: "add", className: "cfg-section", "data-mesh-form": "add",
						onSubmit: function (e) { e.preventDefault(); onAdd(); }
					}, [
						h("div", { className: "cfg-section-head", key: "head" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "添加对端节点")
						]),
						h("div", { className: "cfg-fields", key: "fields" }, [
							cfgField("host", null, [
								cfgHead("h", "主机", h("input", {
									key: "i", className: "cfg-input mesh-wide", "data-mesh-field": "host", "data-mesh-required": "1", value: form.host, placeholder: "如 peer.example.com 或对端 IP",
									onChange: function (e) { onForm("host", e.target.value); }
								}))
							]),
							cfgField("port", null, [
								cfgHead("h", "端口", h("input", {
									key: "i", className: "cfg-input", "data-mesh-field": "port", value: form.port, placeholder: DEFAULT_PORT, inputMode: "numeric",
									onChange: function (e) { onForm("port", e.target.value); }
								}))
							]),
							cfgField("protocol", null, [
								cfgHead("h", "协议", h("select", {
									key: "i", className: "cfg-select mesh-select", "data-mesh-field": "protocol", value: form.protocol,
									onChange: function (e) { onForm("protocol", e.target.value); }
								}, [h("option", { key: "a", value: "auto" }, "自动（先 https 后 http）"), h("option", { key: "b", value: "https" }, "https"), h("option", { key: "c", value: "http" }, "http（明文）")]))
							]),
							cfgField("label", null, [
								cfgHead("h", "名称", h("input", {
									key: "i", className: "cfg-input mesh-wide", "data-mesh-field": "label", value: form.label, placeholder: "留空自动",
									onChange: function (e) { onForm("label", e.target.value); }
								}))
							]),
							/^(127\.|localhost$|\[::1\])/i.test(String(form.host || "").trim())
								? h("div", { className: "cfg-note", "data-tone": "warn", key: "loop", "data-mesh-loopback-hint": "1" }, "仅本机有效：回环地址只在本机可达，其他浏览器打不开；对端请填对方主机名或 IP。")
								: null,
							cfgField("derived", null, [
								h("div", { className: "cfg-head", key: "ctrl" }, [
									h("span", { className: "cfg-label", key: "l" }, "控制地址"),
									h("span", { className: "cfg-plain", "data-mesh-derived": "controlBase", key: "v" }, d ? d.controlBase : "填写主机后自动生成")
								]),
								h("div", { className: "cfg-head", key: "view" }, [
									h("span", { className: "cfg-label", key: "l" }, "界面地址"),
									h("span", { className: "cfg-plain", "data-mesh-derived": "viewUrl", key: "v" }, d ? d.viewUrl : "填写主机后自动生成")
								])
							]),
							// 高级选项：路线 B 取消折叠，常驻可见；载荷键仅在填写时提交（语义不变）。
							cfgField("advanced", { "data-mesh-advanced": "1" }, [
								h("span", { className: "cfg-label", key: "l" }, "高级选项"),
								h("div", { className: "cfg-head", key: "peer" }, [
									h("span", { className: "cfg-label", key: "l" }, "对端标识"),
									h("input", { key: "i", className: "cfg-input mesh-wide", "data-mesh-field": "peerId", value: form.peerId, placeholder: "留空自动生成", onChange: function (e) { onForm("peerId", e.target.value); } })
								]),
								h("div", { className: "cfg-head", key: "cb" }, [
									h("span", { className: "cfg-label", key: "l" }, "自定义控制地址"),
									h("input", { key: "i", className: "cfg-input mesh-wide", "data-mesh-field": "controlBase", value: form.controlBase, placeholder: "留空用推导值", onChange: function (e) { onForm("controlBase", e.target.value); } })
								]),
								h("div", { className: "cfg-head", key: "vu" }, [
									h("span", { className: "cfg-label", key: "l" }, "自定义界面地址"),
									h("input", { key: "i", className: "cfg-input mesh-wide", "data-mesh-field": "viewUrl", value: form.viewUrl, placeholder: "留空用推导值", onChange: function (e) { onForm("viewUrl", e.target.value); } })
								])
							])
						]),
						h("div", { className: "cfg-actions", key: "acts" }, [
							h("button", { key: "s", type: "submit", className: "cfg-btn cfg-btn-primary", "data-mesh-act": "add-submit", disabled: busy }, busy ? "提交中…" : "添加"),
							h("button", { key: "c", type: "button", className: "cfg-btn", "data-mesh-act": "add-cancel", onClick: function () { setShowAdd(false); setErr(""); } }, "取消")
						])
					]);
				}

				/** 单台对端 = 纵向配对卡：状态行 cfg-row（状态点/设备名/连接态/最近心跳）+ 字段卡 + 配对码输入 + 动作条。 */
				function card(node) {
					var id = node.id;
					var status = statusOf(node);
					var codeInfo = codes[id];
					var invalid = node.status === "invalid";
					var probe = node.lastProbe;
					var lastBeat = probe && probe.at ? String(probe.at).slice(11, 19) + "Z" : "";
					var trustInfo = trust[id];
					var nodeExpanded = expandedNodes[id] === true;
					return h("div", { className: "cfg-section mesh-node", key: "node-" + id, "data-mesh-node": id }, [
						// 状态行：状态点 + 设备名 + 连接态（cfg-badge）+ 最近心跳
						h("div", { className: "cfg-row", key: "status" }, [
							h("span", { className: "mesh-dot", key: "dot", "data-tone": status.tone, "aria-hidden": "true" }),
							h("div", { className: "cfg-row-main", key: "main" }, [
								renameId === id
									? h("input", { key: "rn", className: "cfg-input", "data-mesh-rename-input": id, value: renameDraft, "aria-label": "节点名称", onChange: function (e) { setRenameDraft(e.target.value); } })
									: h("div", { className: "cfg-row-t", key: "t" }, node.label),
								h("div", { className: "cfg-row-d", key: "d", title: "控制 " + String(node.controlBase) + " · 标识 " + String(node.peerId) }, [
									h("span", { className: "cfg-badge", key: "b", "data-tone": status.tone, "data-mesh-status": id }, status.text),
									h("span", { key: "hb" }, " · 心跳 " + (lastBeat || "—") + " · " + String(node.controlBase).replace(/^https?:\/\//, "")),
									node.pinned ? h("span", { key: "pin" }, " · 指纹已钉") : null
								])
							]),
							renameId === id
								? h("button", { key: "rs", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "rename-save:" + id, disabled: busy || !renameDraft.trim(), onClick: function () { onRename(id, renameDraft); } }, "保存")
								: h("button", { key: "r", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "rename:" + id, disabled: busy, onClick: function () { setRenameId(id); setRenameDraft(node.label); } }, "改名"),
							h("button", { key: "open", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "open:" + id, onClick: function () { onOpen(id); } }, "打开"),
							h("button", { key: "exp", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-expand": id, "aria-expanded": nodeExpanded ? "true" : "false", onClick: function () { toggleNodeDetail(id); } }, nodeExpanded ? "收起" : "详情"),
							h("span", { className: "cfg-switch-line", key: "sel" }, [
								cfgSwitch("s", Boolean(sel[id]), function () { var n = copyObject(sel); n[id] = !sel[id]; setSel(n); }, "选择此节点", { "data-mesh-select": id }),
								h("span", { key: "x" }, "选择")
							])
						]),
						nodeExpanded ? h("div", { className: "mesh-node-detail", key: "detail" }, [
						h("div", { className: "cfg-fields", key: "fields" }, [
							cfgField("url", null, [
								h("div", { className: "cfg-head", key: "h" }, [
									h("span", { className: "cfg-label", key: "l" }, "界面地址"),
									node.privateAddress ? h("span", { className: "cfg-badge", "data-tone": "warn", key: "p", "data-mesh-private": "1" }, "仅内网可达") : null
								]),
								h("div", { className: "cfg-plain", key: "v" }, (node.viewUrl || ("地址不可用" + (node.reportedAddress ? "（对端自报 " + node.reportedAddress + "，仅供参考）" : ""))))
							]),
							cfgField("hint", null, [
								h("p", { className: "cfg-hint", "data-mesh-hint": id }, hintOf(node))
							]),
							invalid ? h("div", { className: "cfg-note", "data-tone": "warn", key: "inv", "data-mesh-invalid": "1" }, "授权无效，需重新配对") : null,
							probe
								? cfgField("probe", { "data-mesh-probe": id, "data-mesh-probe-state": probe.reachable ? String(probe.authorized || "unpaired") : "unreachable" }, [
									h("div", { className: "cfg-head", key: "h" }, [
										h("span", { className: "cfg-label", key: "l" }, "最近测试"),
										h("span", { className: "cfg-badge", key: "b", "data-tone": probe.reachable && probe.authorized === "authorized" ? "ok" : "warn" }, probe.reachable ? (probe.authorized === "authorized" ? "已连接 · 授权有效" : probe.authorized === "unauthorized" ? "已连接 · 未授权" : "可达 · 未配对") : "不可达")
									]),
									h("p", { className: "cfg-hint", key: "d" }, (probe.reachable ? "" : "错误 " + String(probe.error || "") + " · ") + "延迟 " + String(probe.latencyMs || 0) + "ms · " + String(probe.at || "").slice(11, 19) + "Z")
								])
								: null,
							node.certFingerprint
								? cfgField("pin", { "data-mesh-pin": id, "data-mesh-pin-state": node.pinned ? "pinned" : "unpinned" }, [
									h("div", { className: "cfg-head", key: "h" }, [
										h("span", { className: "cfg-label", key: "l" }, "证书指纹"),
										h("span", { className: "cfg-badge", key: "b", "data-tone": node.pinned ? "ok" : "warn" }, node.pinned ? "已钉住" : "未钉住")
									]),
									h("span", { className: "cfg-code", key: "fp" }, String(node.certFingerprintPrefix || "") + " …"),
									h("p", { className: "cfg-hint", key: "d" }, node.pinned ? "已钉住对端证书指纹；指纹变化需重新确认。" : "未钉住，请重新生成配对码并与对端核对指纹。")
								])
								: cfgField("pin", { "data-mesh-pin": id, "data-mesh-pin-state": "none" }, [
									h("p", { className: "cfg-hint" }, String(node.protocol) === "https" ? "未记录证书指纹：点“生成配对码”时记录并与对端核对" : "明文 http：建议改用 https")
								]),
							cfgField("src", null, [
								h("p", { className: "cfg-hint", "data-mesh-address-source": node.addressSource || "legacy" },
									(node.addressSource === "manual" ? "地址来源：手动（自动更新不会覆盖）" : node.addressSource === "observed" ? "地址来源：自动（对端 /health + 连接来源；旧 token 有效才写回）" : "地址来源：旧记录（按手动对待）")
										+ (node.addressUpdatedAt ? " · 更新于 " + String(node.addressUpdatedAt).slice(0, 19).replace("T", " ") : "")
										+ (node.lastAddressSync && (node.lastAddressSync.skipped || node.lastAddressSync.result) ? " · 最近同步：" + syncText(node.lastAddressSync) : ""))
							]),
							addrEdit.id === id
								? cfgField("addr", { "data-mesh-addr-edit": id }, [
									h("span", { className: "cfg-label", key: "l" }, "改地址"),
									cfgHead("host", "主机", h("input", { key: "i", className: "cfg-input mesh-wide", "data-mesh-addr-field": "host", value: addrEdit.host, onChange: function (e) { var n = copyObject(addrEdit); n.host = e.target.value; setAddrEdit(n); } })),
									cfgHead("port", "端口", h("input", { key: "i", className: "cfg-input", "data-mesh-addr-field": "port", value: addrEdit.port, inputMode: "numeric", onChange: function (e) { var n = copyObject(addrEdit); n.port = e.target.value; setAddrEdit(n); } })),
									cfgHead("protocol", "协议", h("select", { key: "i", className: "cfg-select mesh-select", "data-mesh-addr-field": "protocol", value: addrEdit.protocol, onChange: function (e) { var n = copyObject(addrEdit); n.protocol = e.target.value; setAddrEdit(n); } }, [h("option", { key: "a", value: "https" }, "https"), h("option", { key: "b", value: "http" }, "http（明文）")])),
									cfgHead("source", "来源", h("select", { key: "i", className: "cfg-select mesh-select", "data-mesh-addr-field": "source", value: addrEdit.source, onChange: function (e) { var n = copyObject(addrEdit); n.source = e.target.value; setAddrEdit(n); } }, [h("option", { key: "a", value: "manual" }, "手动（不被覆盖）"), h("option", { key: "b", value: "observed" }, "自动（可被更新）")])),
									h("div", { className: "cfg-head", key: "act" }, [
										h("button", { key: "s", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-act": "addr-save:" + id, disabled: busy, onClick: function () { onAddrSave(id); } }, "保存地址"),
										h("button", { key: "c", type: "button", className: "cfg-btn", "data-mesh-act": "addr-cancel:" + id, onClick: function () { setAddrEdit({ id: "", host: "", port: "", protocol: "https", source: "manual" }); } }, "取消")
									])
								])
								: null,
							trustInfo && (trustInfo.changed || node.status === "fingerprint-mismatch")
								? h("div", {
									className: "cfg-note", "data-tone": "warn", key: "trust",
									"data-mesh-trust": id,
									"data-mesh-trust-state": trustInfo.changed ? (trustInfo.tokenAccepted ? "can-trust" : "token-rejected") : "unchanged",
									"data-mesh-trust-old": String(trustInfo.oldPrefix || ""),
									"data-mesh-trust-new": String(trustInfo.newPrefix || "")
								}, [
									h("div", { key: "t" }, trustInfo.changed ? "对端证书已变化（旧 → 新）" : "证书未变化"),
									h("div", { className: "cfg-code", key: "fp", "data-mesh-trust-fp": "1" }, "旧 " + String(trustInfo.oldPrefix || "-") + "…　新 " + String(trustInfo.newPrefix || "-") + "…"),
									h("div", { key: "d" }, trustInfo.changed
										? (trustInfo.tokenAccepted ? "旧 token 仍被对端接受（200）：可显式信任新证书。" : "对端不认旧 token（" + String(trustInfo.check || "401") + "）：强制信任被禁止，必须重新配对。")
										: ""),
									h("div", { className: "cfg-head", key: "act" }, [
										h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "trust-check:" + id, disabled: busy, onClick: function () { onTrustCheck(id); } }, "重新检查"),
										h("button", { key: "s", type: "button", className: "cfg-btn cfg-btn-sm cfg-btn-primary", "data-mesh-act": "trust-cert:" + id, disabled: busy || !(trustInfo.changed && trustInfo.tokenAccepted), onClick: function () { onTrustCert(id); } }, "信任新证书并连接")
									])
								])
								: null,
							logs[id]
								? cfgField("logs", { "data-mesh-logs": id, "data-mesh-logs-path": logs[id].path || "", "data-mesh-logs-size": String(logs[id].sizeBytes || 0) }, [
									h("div", { className: "cfg-head", key: "h" }, [
										h("span", { className: "cfg-label", key: "l" }, "对端日志"),
										h("span", { className: "cfg-badge", "data-tone": "neutral", key: "b" }, "只读 · 已脱敏")
									]),
									h("p", { className: "cfg-hint", key: "p" }, "对端日志 " + String(logs[id].path || "?") + " · " + fmtBytes(logs[id].sizeBytes) + " · 返回 " + String(logs[id].returned || 0) + " 行 · 只读 / 已脱敏 / 无命令面"),
									// 只读对端日志列表：cfg-list/cfg-row（保留只读语义与 data-mesh-logs-body 锚点，行内不加交互）
									h("div", { className: "cfg-list mesh-log-body", key: "list", "data-mesh-logs-body": "1" },
										(logs[id].lines || []).slice(-60).map(function (l, i) {
											return h("div", { key: String(l.at || "") + i, className: "cfg-row" },
												h("div", { className: "cfg-row-main mesh-log-line" }, String(l.at || "").slice(11, 19) + " " + String(l.level || "") + " " + String(l.message || "")));
										}).concat((logs[id].lines || []).length ? [] : [h("div", { key: "empty", className: "cfg-row" }, h("div", { className: "cfg-row-main cfg-row-d" }, "（对端日志为空）"))])
									),
									h("div", { className: "cfg-head", key: "act" }, [
										h("button", { key: "r", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "logs-refresh:" + id, disabled: busy || logsBusy[id], onClick: function () { onLogs(id, logs[id].nextSince || ""); } }, "只拉新行"),
										h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "logs-close:" + id, onClick: function () { var n = copyObject(logs); delete n[id]; setLogs(n); } }, "关闭")
									])
								])
								: null
						]),
						// 配对卡：配对码展示 + 配对码输入（cfg-input）+ 提交配对（主操作）
						h("div", { className: "cfg-fields", key: "pair" }, [
							cfgField("pairbox", null, [
								h("div", { className: "cfg-head", key: "h" }, [
									h("span", { className: "cfg-label", key: "l" }, "配对码"),
									h("span", { className: "cfg-badge", "data-tone": "accent", key: "b" }, "双向配对")
								]),
								codeInfo
									? h("div", { key: "code", "data-mesh-code-box": id }, [
										h("div", { className: "cfg-head", key: "c" }, [
											h("span", { className: "cfg-label", key: "l" }, "本端配对码"),
											h("code", { key: "v", className: "cfg-code mesh-code", "data-mesh-code": id }, codeInfo.code)
										]),
										h("p", { className: "cfg-plain", key: "a" }, String(codeInfo.displayAddress || ((codeInfo.host || "?") + ":" + (codeInfo.port || "?"))) + " · " + String(codeInfo.protocol || "")),
										h("p", { className: "cfg-hint", key: "fp", "data-mesh-code-fp": id }, "对端证书指纹 " + String(codeInfo.certFingerprintPrefix || "（无）") + " …（与对端“本机证书”前缀核对一致再提交）")
									])
									: h("p", { className: "cfg-hint", key: "nocode" }, "尚未生成配对码；点下方“生成配对码”，与对端核对证书指纹后再输入对方配对码提交。"),
								h("div", { className: "cfg-head", key: "input" }, [
									h("input", {
										key: "i", className: "cfg-input", "data-mesh-input": id, value: inputs[id] || "", placeholder: "输入配对码",
										onChange: function (e) { var next = copyObject(inputs); next[id] = e.target.value; setInputs(next); }
									}),
									h("button", { key: "p", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-act": "pair:" + id, disabled: busy || !String(inputs[id] || "").trim(), onClick: function () { onPair(id); } }, "提交配对")
								])
							])
						]),
						// 动作条：打开/测试连通/改地址/对端日志/生成配对码/请求确认/重连 + 删除（危险）
						h("div", { className: "cfg-actions", key: "acts" }, [
							cfgBtn("open", "open:" + id, "打开", { onClick: function () { onOpen(id); } }),
							cfgBtn("probe", "probe:" + id, "测试连通", { onClick: function () { onProbe(id); } }),
							cfgBtn("addr", "addr:" + id, "改地址", { onClick: function () { startAddrEdit(node); } }),
							node.addressSource === "manual" && node.peerId
								? cfgBtn("auto", "auto-addr:" + id, "交给自动", { onClick: function () { onAutoAddress(id); } })
								: null,
							cfgBtn("logs", "logs:" + id, logsBusy[id] ? "拉取中…" : "对端日志", { onClick: function () { onLogs(id, ""); }, disabled: busy || logsBusy[id] }),
							cfgBtn("code", "code:" + id, "生成配对码", { onClick: function () { onCode(id); } }),
							cfgBtn("request", "request:" + id, "请求对方确认", { onClick: function () { onRequest(id); } }),
							cfgBtn("reconnect", "reconnect:" + id, "重连", { onClick: function () { onReconnect(id); } }),
							// 0.7.1：仅非在线节点显示唤醒入口；危险操作“删除”保持在动作条最后。
							String(node.status || "") !== "online" && !node.revoked
								? cfgBtn("wake", "wake:" + id, waking[id] ? "唤醒中…" : "唤醒对端", { onClick: function () { onWake(id); }, disabled: busy || Boolean(waking[id]) })
								: null,
							cfgBtn("delete", "delete:" + id, "删除", { variant: "cfg-btn-danger", onClick: function () { onDelete(id); } })
						])
						]) : null
					]);
				}

				var meshTabBar = h("div", { className: "cfg-tabs", role: "tablist", key: "tabs", "data-mesh-tabs": "1" }, [
					h("button", { type: "button", className: "cfg-tab", role: "tab", key: "overview", "aria-selected": String(meshTab === "overview"), onClick: function () { switchMeshTab("overview"); } }, "概览"),
					h("button", { type: "button", className: "cfg-tab", role: "tab", key: "peers", "aria-selected": String(meshTab === "peers"), onClick: function () { switchMeshTab("peers"); } }, ["对端", nodes.length ? h("span", { className: "cnt", key: "c" }, String(nodes.length)) : null]),
					h("button", { type: "button", className: "cfg-tab", role: "tab", key: "lan", "aria-selected": String(meshTab === "lan"), onClick: function () { switchMeshTab("lan"); } }, "局域网"),
					h("button", { type: "button", className: "cfg-tab", role: "tab", key: "advanced", "aria-selected": String(meshTab === "advanced"), onClick: function () { switchMeshTab("advanced"); } }, "高级")
				]);
				function meshPanel(key, children) { return meshTab === key ? h("div", { className: "cfg-tabpanel", key: key, "data-mesh-tab": key }, children) : null; }
				return h("div", {
					className: "cfg-card", key: "card",
					"data-mesh-panel": "1", "data-mesh-root": "1", "data-cfg-root": "@ericality/dsh-mesh-panel"
				}, [
					h("p", { className: "cfg-intro", key: "intro" }, "双向配对 · 双方各显对方 · 打开为新标签页" + (selfInfo ? " · 本机 " + String(selfInfo.label || "") + "（" + String(selfInfo.instanceId || "") + "）" : "")),
					err ? h("p", { className: "cfg-status", "data-tone": "error", key: "err", "data-mesh-error": "1" }, err) : null,
					msg ? h("p", { className: "cfg-status", "data-tone": "ok", key: "msg", "data-mesh-msg": "1", "data-mesh-open-state": openState || "" }, msg) : null,
					fallbackState
						? h("div", { className: "cfg-note", "data-tone": "warn", key: "fallback", "data-mesh-fallback": "1", "data-mesh-fallback-url": fallbackState.url || "", "data-mesh-fallback-reason": fallbackState.reason || "" }, [
							h("div", { key: "t" }, "目标地址"),
							h("div", { className: "cfg-code", key: "link", "data-mesh-fallback-link": "1" }, fallbackState.url || "（无可用地址）"),
							h("div", { key: "r" }, fallbackState.reason || ""),
							h("div", { className: "cfg-head", key: "act" }, [
								h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "copy-url", disabled: !fallbackState.url, onClick: onCopyUrl }, "复制链接"),
								h("button", { key: "o", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "open-here", disabled: !fallbackState.url, onClick: onOpenHere }, "在当前页打开"),
								h("button", { key: "e", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "open-embed", disabled: !fallbackState.url, onClick: onOpenEmbed }, "在本页内嵌打开")
							])
						])
						: null,
					meshTabBar,
					meshPanel("overview", [listenerSection(), pendingSection(), settingsSection(), wakeSection()]),
					meshPanel("lan", [lanSection()]),
					meshPanel("peers", [cfgSection("nodes", null, [
						h("div", { className: "cfg-section-head", key: "head" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "对端节点"),
							h("span", { className: "cfg-section-meta", key: "m" }, view === null ? "读取中…" : "共 " + nodes.length + " 台" + (selCount ? " · 已选 " + selCount : "")),
							h("button", { key: "add", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "add", disabled: busy, onClick: function () { setShowAdd(!showAdd); setErr(""); } }, showAdd ? "收起" : "添加节点")
						]),
						h("div", { className: "cfg-field mesh-toolbar", key: "tb", "data-mesh-toolbar": "1" }, [
							h("div", { className: "cfg-head", key: "row" }, [
								h("input", { key: "s", className: "cfg-input mesh-search", "data-mesh-search": "1", value: search, placeholder: "搜索名称或地址", onChange: function (e) { setSearch(e.target.value); } }),
								h("select", { key: "o", className: "cfg-select mesh-select", "data-mesh-sort": "1", value: sort, onChange: function (e) { setSort(e.target.value); } }, [h("option", { key: "a", value: "name" }, "按名称"), h("option", { key: "b", value: "status" }, "按状态")]),
								h("button", { key: "r", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "refresh", disabled: busy, onClick: function () { refresh(); } }, "刷新"),
								selCount ? h("button", { key: "d", type: "button", className: "cfg-btn cfg-btn-sm cfg-btn-danger", "data-mesh-act": "delete-selected", disabled: busy, onClick: onBatchDelete }, "删除所选（" + selCount + "）") : null
							])
						]),
						view === null
							? h("p", { className: "cfg-empty", key: "load" }, "加载中…")
							: empty
								? h("div", { className: "cfg-empty", key: "empty", "data-mesh-empty": "1" }, [
									h("span", { key: "t" }, "尚未添加对端节点。"),
									h("button", { key: "a", type: "button", className: "cfg-btn cfg-btn-primary", "data-mesh-act": "add-empty", onClick: function () { setShowAdd(true); setErr(""); } }, "添加节点")
								])
								: null
					]),
					!empty && view !== null
						? h("div", { className: "cfg-fields", key: "grid", "data-mesh-card-grid": "1" },
							visible.length
								? visible.map(card)
								: [h("p", { key: "nomatch", className: "cfg-empty", "data-mesh-nomatch": "1" }, "没有匹配的节点")])
						: null,
					showAdd ? addForm() : null]),
					meshPanel("advanced", [embedState
						? cfgSection("embed", { "data-mesh-embed": "1", "data-mesh-embed-url": embedState.url || "" }, [
							h("div", { className: "cfg-section-head", key: "h" }, [
								h("span", { className: "cfg-section-t", key: "t" }, "内嵌打开"),
								h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm", "data-mesh-act": "embed-close", onClick: function () { setEmbedState(null); } }, "关闭内嵌")
							]),
							h("p", { className: "cfg-hint", key: "u" }, "外部窗口不可用，已在面板内嵌打开：" + String(embedState.url || "")),
							h("iframe", { key: "f", className: "mesh-embed-frame", "data-mesh-embed-frame": "1", src: embedState.url || "about:blank", title: "mesh-embed" })
						])
						: null,
					cfgSection("diag", { "data-mesh-diag": "1" }, [
						h("div", { className: "cfg-section-head", key: "h" }, [
							h("span", { className: "cfg-section-t", key: "t" }, "诊断（中继/凭据）")
						]),
						h("p", { className: "cfg-code", key: "line" },
							"client=" + CLIENT_VERSION + " guiPort=" + String((listener && listener.guiPort) || "?") + " canProxy=" + String(listener && listener.canProxyGui) + " hasToken=" + String(listener && listener.hasLaunchToken) + " hasSecret=" + String(listener && listener.hasBrowserSecret) + " relay=" + String(view && view.relay && view.relay.ok) + "/" + String(view && view.relay && view.relay.localPort ? ("local:" + view.relay.localPort) : ((view && view.relay && view.relay.reason) || "-")) + (view && view.relay && view.relay.stale ? "（旧实例路由，需停用/启用或重启）" : "")),
						h("div", { className: "cfg-list mesh-log-body", key: "log", "data-mesh-diag-log": "1" },
							view && view.relay && view.relay.log
								? view.relay.log.slice(-20).map(function (l) { return h("div", { key: l.at + l.message, className: "cfg-row" }, h("div", { className: "cfg-row-main mesh-log-line" }, String(l.at).slice(11, 19) + " " + String(l.level) + " " + String(l.message))); })
								: h("div", { className: "cfg-row" }, h("div", { className: "cfg-row-main cfg-row-d" }, "（暂无中继日志）")))
					]),
					]),
					h("p", {
						className: "cfg-hint", key: "ver",
						"data-mesh-version": "1",
						"data-mesh-server-version": String((view && view.version) || ""),
						"data-mesh-client-version": CLIENT_VERSION
					}, "服务端 v" + String((view && view.version) || "?") + " / 客户端 v" + CLIENT_VERSION + " · compat=" + String((compat && compat.state) || "-"))
				]);
			}

			injectPageCss();
			injectSettingsKernelCss();
			// mesh 的 inject 面不含 locale ⇒ 字典注册与文案绑定都做存在性守卫，缺基本面用内置中文兜底
			var MESH_PANEL_TEXT = { "page.title": "多端互联", "page.sub": "多台设备配对成只读互联面板", "entry.label": "在左侧栏显示入口", "entry.menu": "多端互联", "entry.desc": "关闭后左栏不显示本页入口；关闭的入口收进左侧栏「更多」菜单" };
			try { if (ctx.locale && typeof ctx.locale.register === "function") ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-mesh: panel dictionaries"); } catch (e) { /* 无 locale 基本面 ⇒ 中文兜底 */ }
			var entryRuntime = createEntryRuntime(ctx, function (key) { try { if (ctx.locale && typeof ctx.locale.bind === "function") return ctx.locale.bind(PANEL_NS)(key); } catch (e) { /* 回落 */ } return MESH_PANEL_TEXT[key] || key; });
			var MeshEntrySwitch = makeEntrySwitch(entryRuntime);
			var MeshPageBody = makeSwitchWrap(MeshPanel, MeshEntrySwitch);
			// P4 路线 B：启用 P1 页壳（dsh-pp-page/dsh-pp-head），设置面主体在 dsh-pp-body 内。
			var MeshPage = makePanelPage(entryRuntime, MeshPageBody, MeshIcon);
			syncSidebarEntry(ctx, entryRuntime, { id: PP_PANEL_ID, order: PP_PANEL_ORDER, ns: PANEL_NS, icon: MeshIcon, menuRow: makeEntryMenuRow(MeshIcon, ctx) });
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-mesh-panel", label: "多端互联", order: 25,
				get: function () { var st = entryRuntime.get(); return !!(st && st.ui && st.ui.sidebarEntry === true); },
				subscribe: function (cb) { return entryRuntime.subscribe(cb); },
				load: function () { return entryRuntime.refresh(); },
				set: function (on) { return entryRuntime.save({ sidebarEntry: on === true }); }
			});
			ctx.slots.inject("main", function () { return ctx.slots.register({ name: "main", key: PP_PANEL_ID, inject: function () { return { pageT: entryRuntime.t, entryT: entryRuntime.t }; } }, MeshPage); });
			// panellist 注册改由 syncSidebarEntry 按 ui.sidebarEntry 运行期注册/注销（2026-11-27 插件统一优化）
		}

		exports.inject = ["slots", "connection", "layout"];
		exports.apply = apply;
		return module.exports;
	},
});
