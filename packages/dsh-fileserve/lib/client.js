window.__ModuleLoader__.load({
	id: "@ericality/dsh-fileserve",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var React = require("react");
		var createSnapshotStore = require("@deepseek-ai/dsh-client-store").createSnapshotStore;
		var h = React.createElement;

		var NS = "ui-fileserve";
		var BUNDLE_ID = "@ericality/dsh-fileserve";
		var TOOL_NAME = "fileserve";

		// ─────────────────────────────────────────────────────────────
		// 样式（宿主主题变量 + 兜底；不写 :root 变量，避免 dsw 变量作用域坑）
		// ─────────────────────────────────────────────────────────────
		// 设置面内核（单一源 shared/ui/settings.css，经 sync-ui-kernel 写入标记段）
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
			"body{--pp-l0:20%;--pp-l1:10%;--pp-l2:8%;--pp-l3:6%;--pp-l4:4%;--pp-l5:2%}",
			"body[data-ds-dark-theme]{--pp-l0:40%;--pp-l1:30%;--pp-l2:25%;--pp-l3:20%;--pp-l4:15%;--pp-l5:10%}",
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
		];
		// owner 差异：仅聊天工具卡与动态文件选择器（非设置面，具名类例外）；设置面全部用 cfg-* 内核基元
		var OWNER_CSS = [
			// v0.7.22（逐页精修）：状态行值放行尾（单行）＋公开分享区索引按钮并入 section 头
			".dsh-fs-kvctl{gap:8px;flex-wrap:wrap;justify-content:flex-end;max-width:62%}",
			".dsh-fs-kvctl .cfg-badge{flex:none}",
			// v0.7.25 短信息行压缩：运行状态 7 条短 KV 双列网格；窄屏单列；长值省略并可 title 查看
			".cfg-list.dsh-fs-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}",
			".cfg-list.dsh-fs-facts .cfg-row{display:flex;align-items:center;gap:8px;padding:5px 12px;min-height:32px;background:transparent}",
			".cfg-list.dsh-fs-facts .cfg-row+.cfg-row{border-top:0}",
			".cfg-list.dsh-fs-facts .cfg-row:nth-child(n+3){border-top:1px solid var(--pp-row-line)}",
			".cfg-list.dsh-fs-facts .cfg-row:nth-child(odd){border-right:1px solid var(--pp-row-line)}",
			".cfg-list.dsh-fs-facts .cfg-row:last-child:nth-child(odd){grid-column:1/-1;border-right:0}",
			".cfg-list.dsh-fs-facts .cfg-row-main{flex:1 1 auto;min-width:0}",
			".cfg-list.dsh-fs-facts .cfg-row-ctl{margin-left:auto;flex:none;max-width:64%;overflow:hidden}",
			".cfg-list.dsh-fs-facts .cfg-row-ctl>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}",
			"@media (max-width:720px){.cfg-list.dsh-fs-facts{grid-template-columns:1fr}.cfg-list.dsh-fs-facts .cfg-row:nth-child(odd){border-right:0}.cfg-list.dsh-fs-facts .cfg-row:nth-child(n+2){border-top:1px solid var(--pp-row-line)}.cfg-list.dsh-fs-facts .cfg-row:last-child:nth-child(odd){grid-column:auto}}",
			".dsh-fs-pubindex{margin-left:4px;flex:none}",
			// accent（scheme-b fileserve）
			"[data-pp-page=\"@ericality/dsh-fileserve\"],[data-pp-entry=\"@ericality/dsh-fileserve\"],.cfg-card[data-fs-root]{--pp-accent:light-dark(#0577b4,#069be9)}",
			// 聊天工具卡（tool.call.toolview，不在设置面）
			".dsh-fs-tool{display:flex;align-items:center;gap:9px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));border-radius:10px;background:var(--dsw-alias-bg-base,#fff);font-size:12.5px;line-height:18px;max-width:100%}",
			".dsh-fs-tool .dsh-fs-tico{color:var(--dsw-alias-label-tertiary,#979da6);flex:none;display:inline-flex}",
			".dsh-fs-tool .dsh-fs-tmain{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}",
			".dsh-fs-tool .dsh-fs-tname{font-weight:500;color:var(--dsw-alias-label-primary,#0f1115);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".dsh-fs-tool .dsh-fs-tpath{color:var(--dsw-alias-label-tertiary,#979da6);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".dsh-fs-tool .dsh-fs-tacts{display:flex;gap:5px;flex:none;align-items:center}",
			".dsh-fs-btn{height:30px;padding:0 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-l4,rgba(0,0,0,.16));background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#0f1115);font-size:12.5px;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:5px;font-family:inherit}",
			".dsh-fs-btn:hover{background:var(--dsw-alias-interactive-bg-hover,#f1f3f5)}",
			".dsh-fs-btn.primary{background:var(--pp-accent,var(--dsw-alias-state-business-primary,#4176e6));border-color:var(--pp-accent,var(--dsw-alias-state-business-primary,#4176e6));color:#fff}",
			".dsh-fs-btn.primary:hover{filter:brightness(.96)}",
			".dsh-fs-btn.ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary,#61666b)}",
			".dsh-fs-btn.ghost:hover{background:var(--dsw-alias-interactive-bg-hover,#f1f3f5);color:var(--dsw-alias-label-primary,#0f1115)}",
			".dsh-fs-btn:disabled{opacity:.5;cursor:default}",
			".dsh-fs-pill{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.1));background:var(--dsw-alias-bg-module-platform,#f5f6f7);color:var(--dsw-alias-label-secondary,#61666b);font-size:11px;line-height:17px;white-space:nowrap}",
			".dsh-fs-pill.public{color:var(--dsw-alias-state-warn-primary,#b45309);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 38%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 8%,transparent)}",
			".dsh-fs-pill.private{color:var(--pp-accent,var(--dsw-alias-state-business-primary,#4176e6));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,#4176e6)) 32%,transparent);background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,#4176e6)) 7%,transparent)}",
			// 动态文件选择器（具名例外：目录浏览，不属于设置面；保持轻量 owner 样式）
			".dsh-fs-picker{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.1));border-radius:10px;background:var(--dsw-alias-bg-base,#fff);padding:10px;display:flex;flex-direction:column;gap:8px}",
			".dsh-fs-picker-head{display:flex;align-items:center;gap:8px}",
			".dsh-fs-picker-title{font-weight:500}",
			".dsh-fs-picker-path{flex:1;min-width:0;color:var(--dsw-alias-label-tertiary,#979da6);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".dsh-fs-picker-nav{display:flex;gap:6px}",
			".dsh-fs-picker-list{max-height:240px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.1));border-radius:8px;display:flex;flex-direction:column}",
			".dsh-fs-picker-row{display:flex;align-items:center;gap:8px;padding:6px 9px;border:0;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.08));background:transparent;color:var(--dsw-alias-label-primary,#0f1115);text-align:left;font-family:inherit;font-size:12.5px;cursor:pointer}",
			".dsh-fs-picker-row:last-child{border-bottom:0}",
			".dsh-fs-picker-row:hover{background:var(--dsw-alias-interactive-bg-hover,#f1f3f5)}",
			".dsh-fs-picker-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".dsh-fs-picker-meta{color:var(--dsw-alias-label-tertiary,#979da6);font-size:11px;white-space:nowrap}",
			".dsh-fs-picker-foot{display:flex;justify-content:flex-end}"
		];
		function injectSettingsKernelCss() {
			if (typeof document === "undefined") return;
			if (document.getElementById("dsh-fs-kernel-css")) return;
			var st = document.createElement("style");
			st.id = "dsh-fs-kernel-css";
			st.textContent = SETTINGS_KERNEL_CSS.join("\n");
			(document.head || document.documentElement).appendChild(st);
		}

		function injectCss() {
			if (typeof document === "undefined") return;
			if (document.getElementById("dsh-fileserve-css")) return;
			var style = document.createElement("style");
			style.id = "dsh-fileserve-css";
			style.textContent = OWNER_CSS.join("\n");
			document.head.appendChild(style);
		}

		// ─────────────────────────────────────────────────────────────
		// 小工具
		// ─────────────────────────────────────────────────────────────
		function pageOrigin() {
			try {
				if (typeof location !== "undefined" && (location.protocol === "http:" || location.protocol === "https:")) return location.origin;
			} catch { /* ignore */ }
			return "";
		}

		function fmtSize(bytes) {
			var n = Number(bytes) || 0;
			if (n < 1024) return n + " B";
			var units = ["KB", "MB", "GB", "TB"];
			var v = n / 1024;
			var i = 0;
			while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
			return v.toFixed(v >= 10 ? 0 : 1) + " " + units[i];
		}

		function fmtTime(ms) {
			var n = Number(ms);
			if (!n) return "—";
			try {
				var d = new Date(n);
				var p = function (x) { return String(x).padStart(2, "0"); };
				return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
			} catch { return "—"; }
		}

		function errText(res) {
			if (res && res.error) {
				if (typeof res.error === "string") return res.error;
				if (typeof res.error.message === "string") return res.error.message;
				if (typeof res.error.code === "string") return res.error.code;
			}
			return "请求失败";
		}

		function copyText(text) {
			if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
				return navigator.clipboard.writeText(String(text));
			}
			return new Promise(function (resolve, reject) {
				try {
					var ta = document.createElement("textarea");
					ta.value = String(text);
					ta.style.position = "fixed";
					ta.style.opacity = "0";
					document.body.appendChild(ta);
					ta.select();
					var ok = document.execCommand("copy");
					document.body.removeChild(ta);
					ok ? resolve() : reject(new Error("copy failed"));
				} catch (e) { reject(e); }
			});
		}

		function absUrl(url) {
			if (typeof url !== "string" || url === "") return "";
			if (/^https?:\/\//i.test(url)) return url;
			var origin = pageOrigin();
			if (!origin) return url;
			return origin + (url.charAt(0) === "/" ? url : "/" + url);
		}

		function openUrl(url) {
			var target = absUrl(url);
			if (!target || typeof window === "undefined") return;
			// 没有基址且页面不是 http(s)（如桌面壳 dsh-app://）时，相对链接无法确定去向，宁可不打开。
			if (!/^https?:\/\//i.test(target)) return;
			window.open(target, "_blank", "noopener,noreferrer");
		}

		// ─────────────────────────────────────────────────────────────
		// 外链基址：唯一全局真源（服务端 settings）＋ 渲染/点击时实时解析
		// 背景：0.4.4 及更早把「任意页面 location.origin」自动写成全局基址，且工具结果把绝对地址
		// 固化进会话日志 ⇒ 用 127.0.0.1 打开 GUI 时全局基址被写成回环地址、历史卡片永远旧地址。
		// 0.5.0：基址只在配置面显式同步；卡片与正文链接在「打开/复制/点击」时按最新基址解析。
		// ─────────────────────────────────────────────────────────────
		var LINK_SCHEME = "dsh-fileserve:";   // 与 server lib/index.js LINK_SCHEME 对应
		var FS_ORIGIN = { origin: "", source: "auto", loaded: false };
		var FS_ORIGIN_AT = 0;
		var FS_ORIGIN_REFRESH_MS = 3000;

		function setOriginCache(value) {
			if (value && typeof value.origin === "string") {
				FS_ORIGIN = { origin: value.origin, source: value.originSource === "manual" ? "manual" : "auto", loaded: true };
				FS_ORIGIN_AT = Date.now();
			}
			return FS_ORIGIN.origin;
		}

		function currentBase() {
			return FS_ORIGIN.origin || "";
		}

		function isLoopbackUrl(url) {
			try {
				var host = String(new URL(url).hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
				if (host === "localhost" || host.endsWith(".localhost")) return true;
				if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
				return host === "::1" || host === "0:0:0:0:0:0:0:1" || host === "0.0.0.0";
			} catch (e) { return false; }
		}

		/**
		 * 解析一个链接是否落在 fileserve 上；返回 { path, origin, scheme }，非 fileserve 链接返回 null。
		 * 支持三类：① 自有 scheme dsh-fileserve://files/...（0.6.0 起正文链接）；
		 * ② 历史绝对地址 http(s)://<旧基址>/files/...（0.5.x 及更早落盘）；③ 相对 /files/...。
		 */
		function parseFileserveHref(href) {
			if (typeof href !== "string" || href === "") return null;
			var raw = href.trim();
			if (raw === "" || raw.charAt(0) === "#") return null;
			// ① 自有 scheme：dsh-fileserve://files/a.md / dsh-fileserve://public/a.md（无任何地址）
			if (raw.slice(0, LINK_SCHEME.length).toLowerCase() === LINK_SCHEME) {
				var rest = raw.slice(LINK_SCHEME.length);
				if (rest.slice(0, 2) === "//") rest = rest.slice(2);
				if (rest.charAt(0) !== "/") rest = "/" + rest;
				if (!/^\/(files|public)(\/|$)/.test(rest.split(/[?#]/)[0])) return null;
				return { path: rest, origin: "", scheme: true };
			}
			var parsed = null;
			try { parsed = new URL(raw); } catch (e) { parsed = null; }
			if (parsed) {
				if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
				if (!/^\/(files|public)(\/|$)/.test(parsed.pathname)) return null;
				return { path: parsed.pathname + parsed.search + parsed.hash, origin: parsed.origin, scheme: false };
			}
			// ③ 相对链接（宿主把相对 markdown 渲染成纯文本，这里仍兜住插件自绘的锚点/按钮）
			var absPath = raw.charAt(0) === "/" ? raw : "/" + raw;
			if (!/^\/(files|public)(\/|$)/.test(absPath.split(/[?#]/)[0])) return null;
			return { path: absPath, origin: "", scheme: false };
		}

		/** 按「最新基址」解析 fileserve 链接；无基址返回空串（调用方自行回落）。 */
		function resolveFileserveHref(href) {
			var parsed = parseFileserveHref(href);
			if (!parsed) return "";
			var base = currentBase();
			if (!base) return "";
			return base + parsed.path;
		}

		/**
		 * 全局链接改写：正文里的历史绝对链接（旧域名/回环/旧基址）在点击、中键、右键复制时
		 * 一律解析到当前配置基址 —— 这样「改一次基址，所有会话（含历史）跟着变」。
		 * 只在「确需改写」时拦截；已经是当前基址的链接保留宿主原生行为（含侧栏打开等设置）。
		 */
		function installLinkInterceptor() {
			if (typeof document === "undefined" || document.__dshFileserveLinkHooked) return;
			try { document.__dshFileserveLinkHooked = true; } catch (e) { return; }
			function anchorOf(node) {
				var el = node;
				while (el && el !== document) {
					if (el.tagName && String(el.tagName).toUpperCase() === "A" && el.getAttribute && el.getAttribute("href")) return el;
					el = el.parentNode;
				}
				return null;
			}
			function rewrite(ev, mode) {
				try {
					var anchor = anchorOf(ev && ev.target);
					if (!anchor) return;
					var parsed = parseFileserveHref(anchor.getAttribute("href"));
					if (!parsed) return;
					var base = currentBase();
					var target = "";
					var needs = false;
					if (parsed.scheme) {
						// 自有 scheme：正文里没有任何地址，必须由插件解析后打开（当前基址优先，
						// 无基址回落当前页面地址；桌面壳 dsh-app:// 无 http(s) 地址时静默不打开）。
						var origin = base || pageOrigin();
						if (!origin) return;
						target = origin + parsed.path;
						needs = true;
					} else {
						if (!base) return;                   // 历史绝对链接：没配置基址 ⇒ 不干预宿主原生
						target = base + parsed.path;
						needs = parsed.origin !== base && !(parsed.origin === "" && pageOrigin() === base);
						// 已被本插件改写过 href 的锚点：宿主 React onClick 仍持有渲染时旧地址，必须继续接管
						// （否则「先右键复制、再左键打开」会绕回旧域名）。
						if (!needs && anchor.getAttribute("data-dsh-fs-rewritten") === "1") needs = true;
					}
					if (!needs) return;
					if (mode === "context") {                // 右键菜单前改 href：复制链接地址即新基址
						anchor.setAttribute("href", target);
						anchor.setAttribute("data-dsh-fs-rewritten", "1");
						return;
					}
					if (mode === "aux" && ev.button !== 1) return;
					if (ev.preventDefault) ev.preventDefault();
					if (ev.stopPropagation) ev.stopPropagation();
					if (typeof window !== "undefined") window.open(target, "_blank", "noopener,noreferrer");
				} catch (e) { /* 改写失败不阻断默认行为 */ }
			}
			try {
				document.addEventListener("click", function (ev) { rewrite(ev, "click"); }, true);
				document.addEventListener("auxclick", function (ev) { rewrite(ev, "aux"); }, true);
				document.addEventListener("contextmenu", function (ev) { rewrite(ev, "context"); }, true);
			} catch (e) { /* 无 DOM 环境（桩测试）忽略 */ }
		}


		/** 配置页/公开区按钮的链接目标：配置基址优先，无基址回落当前页面地址。 */
		function pageLinkTarget(href) {
			var live = resolveFileserveHref(href);
			if (live) return live;
			return absUrl(href);
		}

		/** 卡片/按钮的链接目标：当前基址优先（历史卡片也随最新基址走），无基址才回落历史绝对地址。 */
		function cardTarget(meta) {
			if (!meta || typeof meta !== "object") return "";
			var href = typeof meta.url === "string" && meta.url ? meta.url : (typeof meta.externalUrl === "string" ? meta.externalUrl : "");
			var live = resolveFileserveHref(href);
			if (live) return live;
			var parsed = parseFileserveHref(href);
			if (parsed && parsed.origin) return href;
			if (parsed) {
				var abs = absUrl(parsed.path);
				return /^https?:\/\//i.test(abs) ? abs : "";
			}
			return typeof meta.externalUrl === "string" ? meta.externalUrl : "";
		}

		// ─────────────────────────────────────────────────────────────
		// 控制器：/api/fileserve/*
		// ─────────────────────────────────────────────────────────────
		function createController(connection) {
			var store = createSnapshotStore({ status: "loading", loaded: false, data: null, error: "" });
			function call(method, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "no-connection", message: "connection 服务不可用" } });
				}
				return rpc.call("/api", "fileserve/" + method, payload || {}).then(function (result) {
					return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}).catch(function (err) {
					return { ok: false, error: { code: "rpc-failed", message: String((err && err.message) || err) } };
				});
			}
			function applyStatus(res) {
				if (res && res.ok && res.value && typeof res.value === "object") {
					store.set({ status: "ready", loaded: true, data: res.value, error: "" });
					return res.value;
				}
				store.set({ status: "error", loaded: false, data: null, error: errText(res) });
				return null;
			}
			function applyStatus(res) {
				if (res && res.ok && res.value && typeof res.value === "object") {
					setOriginCache(res.value);
					store.set({ status: "ready", loaded: true, data: res.value, error: "" });
					return res.value;
				}
				store.set({ status: "error", loaded: false, data: null, error: errText(res) });
				return null;
			}
			/** sync=false：只读拉取（任何页面装载/切回前台）；sync=true：仅配置面，允许自动采纳当前地址。 */
			function refresh(sync) {
				var payload = sync === true ? { origin: pageOrigin(), syncOrigin: true } : {};
				return call("status", payload).then(applyStatus);
			}
			function refreshQuiet() {
				var now = Date.now();
				if (now - FS_ORIGIN_AT < FS_ORIGIN_REFRESH_MS) return Promise.resolve(null);
				FS_ORIGIN_AT = now;
				return refresh(false);
			}
			function resolveLink(path, isPublic) {
				return call("resolve", { path: path, public: isPublic === true });
			}
			function setOrigin(origin, source) {
				return call("set", { origin: origin, source: source }).then(function (res) {
					if (res && res.ok) applyStatus(res);
					return res;
				});
			}
			function list(isPublic, path) {
				return call("list", { public: isPublic === true, path: path || "" });
			}
			refresh(false);
			// 切回前台/聚焦时只读刷新（别的设备改了基址，这里无需重启也能跟上）
			try {
				if (typeof window !== "undefined" && window.addEventListener) {
					window.addEventListener("focus", function () { refreshQuiet(); });
				}
				if (typeof document !== "undefined" && document.addEventListener) {
					document.addEventListener("visibilitychange", function () {
						try { if (document.visibilityState === "visible") refreshQuiet(); } catch (e) { /* ignore */ }
					});
				}
			} catch (e) { /* 无 DOM 环境忽略 */ }
			function saveUi(ui) {
				return call("set", { ui: ui }).then(function (res) {
					if (res && res.ok) applyStatus(res);
					return res;
				});
			}
			/** 保存 settings（如 maxInlineBytes）；与 ui 写入同一 RPC，成功后刷新状态快照。 */
			function saveSettings(payload) {
				return call("set", payload || {}).then(function (res) {
					if (res && res.ok) applyStatus(res);
					return res;
				});
			}
			return { store: store, refresh: refresh, refreshQuiet: refreshQuiet, resolve: resolveLink, setOrigin: setOrigin, list: list, saveUi: saveUi, saveSettings: saveSettings };
		}

		// ─────────────────────────────────────────────────────────────
		// 页面：plugins.bundle.config（bundle 详情页里的一整块）
		// ─────────────────────────────────────────────────────────────
		function FileservePage(props) {
			var snap = props.useFs(function (s) { return s; });
			var data = snap && snap.data && typeof snap.data === "object" ? snap.data : null;
			var loaded = !!(snap && snap.loaded);
			var pageError = snap && snap.status === "error" ? snap.error : "";

			var pathState = React.useState("docs/README.md");
			var path = pathState[0];
			var setPath = pathState[1];
			var modeState = React.useState("files");
			var mode = modeState[0];
			var setMode = modeState[1];
			var resultState = React.useState(null);
			var result = resultState[0];
			var setResult = resultState[1];
			var genErrorState = React.useState("");
			var genError = genErrorState[0];
			var setGenError = genErrorState[1];
			var busyState = React.useState(false);
			var busy = busyState[0];
			var setBusy = busyState[1];
			var copiedState = React.useState("");
			var copied = copiedState[0];
			var setCopied = copiedState[1];
			var pickerOpenState = React.useState(false);
			var pickerOpen = pickerOpenState[0];
			var setPickerOpen = pickerOpenState[1];
			var pickerDataState = React.useState(null);
			var pickerData = pickerDataState[0];
			var setPickerData = pickerDataState[1];
			var pickerErrorState = React.useState("");
			var pickerError = pickerErrorState[0];
			var setPickerError = pickerErrorState[1];
			var pickerBusyState = React.useState(false);
			var pickerBusy = pickerBusyState[0];
			var setPickerBusy = pickerBusyState[1];

			var originState = React.useState("");
			var origin = originState[0];
			var setOrigin = originState[1];
			var originDirtyState = React.useState(false);
			var originDirty = originDirtyState[0];
			var setOriginDirty = originDirtyState[1];
			var saveMsgState = React.useState("");
			var saveMsg = saveMsgState[0];
			var setSaveMsg = saveMsgState[1];
			var limitState = React.useState("");
			var limit = limitState[0];
			var setLimit = limitState[1];
			var limitDirtyState = React.useState(false);
			var limitDirty = limitDirtyState[0];
			var setLimitDirty = limitDirtyState[1];

			React.useEffect(function () {
				if (data && !originDirty) setOrigin(data.origin || "");
			}, [data && data.origin, originDirty]);
			React.useEffect(function () {
				if (data && !limitDirty && data.maxInlineBytes != null) setLimit(String(data.maxInlineBytes));
			}, [data && data.maxInlineBytes, limitDirty]);

			// 打开配置面时显式同步一次当前页面地址（服务端只接受非回环地址，且手动模式下不覆盖）。
			React.useEffect(function () {
				if (typeof props.refresh === "function") props.refresh(true);
			}, []);

			function flashCopy(key, text) {
				copyText(text).then(function () {
					setCopied(key);
					setTimeout(function () { setCopied(function (cur) { return cur === key ? "" : cur; }); }, 1200);
				}, function () { /* 忽略 */ });
			}

			function generate() {
				if (busy) return;
				setBusy(true);
				setGenError("");
				setResult(null);
				props.resolve(path, mode === "public").then(function (res) {
					setBusy(false);
					if (res && res.ok && res.value) { setResult(res.value); return; }
					setGenError(errText(res));
				}, function (err) {
					setBusy(false);
					setGenError(String((err && err.message) || err));
				});
			}

			function loadPicker(dir) {
				setPickerBusy(true);
				setPickerError("");
				props.list(mode === "public", dir || "").then(function (res) {
					setPickerBusy(false);
					if (res && res.ok && res.value) { setPickerData(res.value); return; }
					setPickerData(null);
					setPickerError(errText(res));
				}, function (err) {
					setPickerBusy(false);
					setPickerData(null);
					setPickerError(String((err && err.message) || err));
				});
			}

			function openPicker() {
				setPickerOpen(true);
				loadPicker(mode === "public" ? "public" : "");
			}

			function chooseEntry(entry) {
				if (entry && entry.directory) { loadPicker(entry.path); return; }
				if (!entry) return;
				setPath(entry.path);
				setPickerOpen(false);
				setResult(null);
				setGenError("");
			}

			function chooseCurrentDir() {
				if (!pickerData) return;
				setPath(pickerData.current);
				setPickerOpen(false);
				setResult(null);
				setGenError("");
			}

			function saveOrigin(source) {
				if (busy) return;
				var value = source === "auto" ? (pageOrigin() || "") : String(origin || "").trim();
				if (source === "manual" && !/^https?:\/\//i.test(value)) {
					setSaveMsg("基址必须以 http:// 或 https:// 开头");
					return;
				}
				setBusy(true);
				setSaveMsg("");
				props.setOrigin(value, source).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						setOriginDirty(false);
						var saved = res.value && typeof res.value.origin === "string" ? res.value.origin : "";
						if (res.value && res.value.originIgnored === "loopback") {
							setSaveMsg("当前页面是回环地址（本机端口），自动模式不采纳；如需本机用途请点「保存」（手动）");
						} else if (source === "auto") {
							setSaveMsg("已切回自动：跟随当前页面地址（回环地址会被忽略）");
						} else if (saved && isLoopbackUrl(saved)) {
							setSaveMsg("已保存（回环地址只在本机有效，外部设备打不开）");
						} else {
							setSaveMsg("已保存");
						}
						setOrigin(saved);
					} else {
						setSaveMsg(errText(res));
					}
				}, function (err) {
					setBusy(false);
					setSaveMsg(String((err && err.message) || err));
				});
			}

			function saveLimit() {
				if (busy) return;
				var raw = String(limit == null ? "" : limit).trim();
				var n = Number(raw);
				if (raw === "" || !isFinite(n) || Math.floor(n) !== n || n < 0) {
					setSaveMsg("内联上限必须是不小于 0 的整数（字节；0 = 不内联）");
					return;
				}
				if (typeof props.saveSettings !== "function") {
					setSaveMsg("当前页面不支持保存该设置");
					return;
				}
				setBusy(true);
				setSaveMsg("");
				props.saveSettings({ maxInlineBytes: n }).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						setLimitDirty(false);
						setLimit(String(res.value && res.value.maxInlineBytes != null ? res.value.maxInlineBytes : n));
						setSaveMsg("内联上限已保存");
					} else {
						setSaveMsg(errText(res));
					}
				}, function (err) {
					setBusy(false);
					setSaveMsg(String((err && err.message) || err));
				});
			}

			var originValue = originDirty ? origin : ((data && data.origin) || "");
			var testOrigin = String(originValue || "").trim().replace(/\/+$/, "");
			var testUrl = testOrigin ? testOrigin + "/public/" : "";
			var sourceLabel = originDirty ? "待保存" : (data && data.originSource === "manual" ? "手动" : "自动");
			var sourceCls = originDirty ? "" : (data && data.originSource === "manual" ? "" : "private");
			var syncInfo = data && data.originSync && typeof data.originSync === "object" ? data.originSync : null;
			var syncHint = "";
			if (syncInfo && syncInfo.ignored === "loopback") syncHint = "本次自动同步已忽略：当前页面是回环地址。";
			else if (syncInfo && syncInfo.ignored === "manual") syncHint = "手动模式：不会自动跟随页面地址。";
			else if (syncInfo && syncInfo.ignored === "private-downgrade") syncHint = "本次自动同步已忽略：不把公网基址降级成内网地址。";
			else if (syncInfo && (syncInfo.ignored === "empty" || syncInfo.ignored === "invalid")) syncHint = "当前页面不是 http(s) 地址（如桌面壳），无法自动同步；请手动填写基址。";
			else if (data && data.originSanitized) syncHint = String(data.originSanitized);
			var originHintText = (syncHint ? syncHint + " " : "") + "基址是全局唯一真源：配置面打开时按当前页面地址自动同步（回环地址与内网降级会被忽略）；手动保存后以手动值为准。改基址后所有会话（含历史）的卡片与正文链接都按最新基址打开；基址为空时工具返回相对链接。";

			var pickerPanel = null;
			if (pickerOpen) {
				var pdata = pickerData;
				var pcurrent = pdata && typeof pdata.current === "string" ? pdata.current : "";
				var proot = pdata && typeof pdata.root === "string" ? pdata.root : "";
				var pparent = pdata && typeof pdata.parent === "string" ? pdata.parent : "";
				var pentries = pdata && Array.isArray(pdata.entries) ? pdata.entries : [];
				var pnav = [
					h("button", { key: "root", type: "button", className: "dsh-fs-btn ghost", disabled: !pdata || pcurrent === proot, onClick: function () { loadPicker(proot); } }, "根目录"),
					h("button", { key: "up", type: "button", className: "dsh-fs-btn ghost", disabled: !pdata || pcurrent === proot || pparent === "", onClick: function () { loadPicker(pparent); } }, "上级")
				];
				pickerPanel = h("div", { className: "dsh-fs-picker" }, [
					h("div", { className: "dsh-fs-picker-head", key: "head" }, [
						h("span", { className: "dsh-fs-picker-title", key: "t" }, "选择文件"),
						h("span", { className: "dsh-fs-picker-path", key: "p" }, pcurrent || "/"),
						h("button", { key: "x", type: "button", className: "dsh-fs-btn ghost", onClick: function () { setPickerOpen(false); } }, "关闭")
					]),
					h("div", { className: "dsh-fs-picker-nav", key: "nav" }, pnav),
					pickerBusy ? h("div", { className: "dsh-fs-muted", key: "busy" }, "读取中…") : null,
					pickerError ? h("div", { className: "dsh-fs-err", key: "err" }, pickerError) : null,
					!pickerBusy && !pickerError && pentries.length === 0 ? h("div", { className: "dsh-fs-muted", key: "empty" }, "（空目录）") : null,
					!pickerBusy && !pickerError && pentries.length > 0 ? h("div", { className: "dsh-fs-picker-list", key: "list" }, pentries.map(function (entry) {
						return h("button", {
							key: entry.path || entry.name,
							type: "button",
							className: "dsh-fs-picker-row",
							onClick: function () { chooseEntry(entry); }
						}, [
							h("span", { className: "dsh-fs-picker-ico", key: "i" }, entry.directory ? "📁" : "📄"),
							h("span", { className: "dsh-fs-picker-name", key: "n" }, entry.name + (entry.directory ? "/" : "")),
							h("span", { className: "dsh-fs-picker-meta", key: "m" }, entry.directory ? "目录" : fmtSize(entry.size))
						]);
					})) : null,
					mode === "public" && pdata ? h("div", { className: "dsh-fs-picker-foot", key: "foot" }, [
						h("button", { key: "dir", type: "button", className: "dsh-fs-btn", onClick: chooseCurrentDir }, "选当前目录（索引页）")
					]) : null,
					h("div", { className: "dsh-fs-muted", key: "hint" }, "点击目录进入，点击文件选中并填入路径。")
				]);
			}

			// v0.7.22（逐页精修）：head 增加 extra 槽（section 头右侧放按钮，避免按钮单独占一行、左侧留空）
			var section = function (key, title, meta, children, extra) {
				return h("section", { className: "cfg-section", "data-fs-section": key, key: key }, [
					h("div", { className: "cfg-section-head", key: "h" }, [
						h("span", { className: "cfg-section-t", key: "t" }, title),
						meta ? h("span", { className: "cfg-section-meta", key: "m" }, meta) : null,
						extra || null
					])
				].concat((children || []).filter(Boolean)));
			};
			var statusBadge = function (ok, text, key) { return h("span", { className: "cfg-badge", "data-tone": ok ? "ok" : "error", key: key }, text); };
			// inline=true：值放行尾（单行状态行），默认两行式（结果/URL 行）
			var kvRow = function (key, label, value, inline) {
				return h("div", { className: "cfg-row", key: key }, [
					h("div", { className: "cfg-row-main", key: "m" }, [
						h("span", { className: "cfg-row-t", key: "t" }, label),
						inline ? null : h("span", { className: "cfg-row-d", key: "d" }, value)
					]),
					inline ? h("div", { className: "cfg-row-ctl dsh-fs-kvctl", key: "c" }, value) : null
				]);
			};
			// v0.7.25（2026-12-11 短信息行压缩）：7 条短 KV 改双列网格（桌面 ≥721px）；≤720px 回单列，行数不增。
			var factList = loaded && data ? h("div", { className: "cfg-list dsh-fs-facts", key: "facts" }, [
				kvRow("files", [h("span", { className: "cfg-code", key: "c" }, "/files"), " 需登录"], [statusBadge(!!(data.routes && data.routes.files), data.routes && data.routes.files ? "正常" : "未注册", "b"), data.root ? h("span", { className: "cfg-code", key: "r" }, data.root) : null], true),
				kvRow("public", [h("span", { className: "cfg-code", key: "c" }, "/public"), " 免登录"], [statusBadge(!!(data.routes && data.routes.public), data.routes && data.routes.public ? "正常" : "未注册", "b"), data.publicCount != null ? h("span", { key: "n" }, data.publicCount + " 项") : null], true),
				kvRow("tool", "agent 工具", [statusBadge(!!(data.tool && data.tool.registered), data.tool && data.tool.registered ? "已注册" : "未注册", "b"), data.tool && data.tool.registered ? h("span", { className: "cfg-code", key: "c" }, "fileserve") : null], true),
				kvRow("strict", "严格公开区", statusBadge(!!data.strictPublic, data.strictPublic ? "已开启 · 拒绝软链/硬链" : "未开启", "b"), true),
				kvRow("api", "页面 API", statusBadge(!!(data.api && data.api.registered), data.api && data.api.registered ? data.api.registered + " 个端点" : "不可用", "b"), true),
				kvRow("inline", "正文内联上限", data.maxInlineBytes === 0 ? "不内联（图片只给文件卡）" : (data.maxInlineBytes != null ? fmtSize(data.maxInlineBytes) : "—"), true),
				kvRow("ver", "版本", data.version || "—", true)
			]) : null;
			var statusSection = section("status", "运行状态", "服务端现读", [
				pageError ? h("div", { className: "cfg-status", "data-tone": "error", key: "err" }, "服务端 API 不可用：" + pageError) : null,
				!loaded && !pageError ? h("div", { className: "cfg-empty", key: "loading" }, "读取中…") : null,
				factList
			]);

			var generatorSection = section("generator", "取链接", "私链需登录，公链免登录", [
				h("div", { className: "cfg-fields", key: "fs" }, [
					h("div", { className: "cfg-field", key: "path" }, [
						h("div", { className: "cfg-head", key: "hd" }, [
							h("span", { className: "cfg-label", key: "l" }, "文件路径"),
							h("input", { key: "i", className: "cfg-input", type: "text", value: path, placeholder: "docs/README.md 或 public/demo.md", "aria-label": "文件路径", onChange: function (e) { setPath(e.target.value); }, onKeyDown: function (e) { if (e.key === "Enter") generate(); }, style: { flex: "1", minWidth: "220px" } }),
							h("button", { key: "browse", type: "button", className: "cfg-btn", onClick: openPicker }, "浏览")
						]),
						h("p", { className: "cfg-hint", key: "hint" }, "路径以服务工作区根为基准；/files 不提供目录页，/public 目录会打开索引页。")
					]),
					h("div", { className: "cfg-field", key: "mode" }, [
						h("div", { className: "cfg-head", key: "hd" }, [
							h("span", { className: "cfg-label", key: "l" }, "链接类型"),
							h("div", { className: "cfg-seg", key: "seg", role: "group", "aria-label": "链接类型" }, [
								h("button", { key: "f", type: "button", className: "cfg-seg-btn", "aria-pressed": mode === "files" ? "true" : "false", onClick: function () { setMode("files"); setPickerOpen(false); } }, "私链"),
								h("button", { key: "p", type: "button", className: "cfg-seg-btn", "aria-pressed": mode === "public" ? "true" : "false", onClick: function () { setMode("public"); setPickerOpen(false); } }, "公链")
							]),
							h("button", { key: "go", type: "button", className: "cfg-btn cfg-btn-primary", disabled: busy, onClick: generate }, busy ? "生成中…" : "生成链接")
						])
					])
				]),
				pickerPanel,
				result ? h("div", { className: "cfg-list", key: "result" }, [
					kvRow("badge", "链接类型", h("span", { className: "cfg-badge", "data-tone": result.mode === "public" ? "warn" : "accent", key: "p" }, result.mode === "public" ? "公链 · 免登录" : "私链 · 需登录")),
					kvRow("abs", "绝对链接", h("span", { className: "cfg-code", key: "u" }, pageLinkTarget(result.url))),
					kvRow("rel", "相对路径", h("span", { className: "cfg-code", key: "r" }, result.url)),
					kvRow("acts", "操作", h("span", { key: "a" }, [
						h("button", { key: "copy", type: "button", className: "cfg-btn cfg-btn-sm", onClick: function () { flashCopy("gen", pageLinkTarget(result.url)); } }, copied === "gen" ? "已复制" : "复制链接"),
						" ",
						h("button", { key: "open", type: "button", className: "cfg-btn cfg-btn-sm", onClick: function () { openUrl(pageLinkTarget(result.url)); } }, "打开")
					])),
					result.externalUrl ? null : h("p", { className: "cfg-hint", key: "noext" }, "未设置基址：以上为相对链接")
				]) : null,
				genError ? h("div", { className: "cfg-status", "data-tone": "error", key: "err" }, genError) : null
			]);

			var files = data && Array.isArray(data.publicRecent) ? data.publicRecent : [];
			// v0.7.22（逐页精修）：索引按钮并到 section 头右侧（标题同一行），不再单独占一行、左侧留空
			var publicSection = section("public", "公开分享区", "只显示最近 " + files.length + " 个 · " + (data && data.publicCount != null ? data.publicCount : 0) + " 个文件 · 免登录", [
				files.length === 0 ? h("div", { className: "cfg-empty", key: "empty" }, "公开区暂无文件。") : h("div", { className: "cfg-list", key: "list" }, files.map(function (f) {
					var url = "/public/" + encodeURIComponent(f.name) + (f.directory ? "/" : "");
					return h("div", { className: "cfg-row", key: f.path || f.name }, [
						h("div", { className: "cfg-row-main", key: "m" }, [
							h("span", { className: "cfg-row-t", key: "n" }, (f.directory ? "📁 " : "📄 ") + f.name + (f.directory ? "/" : "")),
							h("span", { className: "cfg-row-d", key: "d" }, (f.directory ? "目录" : fmtSize(f.size)) + " · " + fmtTime(f.mtime))
						]),
						h("div", { className: "cfg-actions", key: "a" }, [
							h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm", onClick: function () { flashCopy("f:" + f.name, pageLinkTarget(url)); } }, copied === "f:" + f.name ? "已复制" : "复制"),
							h("button", { key: "o", type: "button", className: "cfg-btn cfg-btn-sm", onClick: function () { openUrl(pageLinkTarget(url)); } }, "打开")
						])
					]);
				})),
				h("p", { className: "cfg-hint", key: "hint" }, "公链不要把敏感文件放进来；/public 下的软链、硬链会被拒绝。")
			], h("button", { key: "idx", type: "button", className: "cfg-btn cfg-btn-sm dsh-fs-pubindex", onClick: function () { openUrl((data && data.origin ? data.origin : pageOrigin()) + "/public/"); } }, "打开索引页"));

			var settingsSection = section("settings", "设置", "外链基址：全局唯一，改后所有会话生效", [
				h("div", { className: "cfg-fields", key: "fs" }, [
					h("div", { className: "cfg-field", key: "origin" }, [
						h("div", { className: "cfg-head", key: "hd" }, [
							h("span", { className: "cfg-label", key: "l" }, "外链基址"),
							h("span", { className: "cfg-badge", "data-tone": sourceCls === "private" ? "accent" : "neutral", key: "chip" }, sourceLabel),
							h("input", { key: "i", className: "cfg-input", type: "text", value: originValue, placeholder: "https://example.com", spellCheck: false, "aria-label": "外链基址", onChange: function (e) { setOrigin(e.target.value); setOriginDirty(true); setSaveMsg(""); } }),
							h("button", { key: "auto", type: "button", className: "cfg-btn", onClick: function () { setOrigin(pageOrigin()); setOriginDirty(true); setSaveMsg(""); } }, "使用当前页面地址"),
							h("button", { key: "save", type: "button", className: "cfg-btn cfg-btn-primary", disabled: busy, onClick: function () { saveOrigin("manual"); } }, "保存"),
							h("button", { key: "reset", type: "button", className: "cfg-btn cfg-btn-ghost", disabled: busy, onClick: function () { saveOrigin("auto"); } }, "恢复自动")
						]),
						h("p", { className: "cfg-hint", key: "hint" }, originHintText)
					]),
					h("div", { className: "cfg-field", key: "limit" }, [
						h("div", { className: "cfg-head", key: "hd" }, [
							h("span", { className: "cfg-label", key: "l" }, "正文内联图片上限"),
							h("input", { key: "i", className: "cfg-input", type: "number", min: "0", step: "1048576", value: limitDirty ? limit : (data && data.maxInlineBytes != null ? String(data.maxInlineBytes) : ""), "aria-label": "正文内联图片上限", onChange: function (e) { setLimit(e.target.value); setLimitDirty(true); setSaveMsg(""); }, style: { flex: "0 0 170px" } }),
							h("button", { key: "save", type: "button", className: "cfg-btn cfg-btn-primary", disabled: busy, onClick: saveLimit }, "保存上限")
						]),
						h("p", { className: "cfg-hint", key: "hint" }, "单位字节；0 表示一律不内联；超过上限的图片只给文件卡与外链。默认 52428800（50 MiB，与宿主 /api/file 上限对齐）。")
					]),
					h("div", { className: "cfg-field", key: "test" }, [
						h("div", { className: "cfg-head", key: "hd" }, [
							h("span", { className: "cfg-label", key: "l" }, "测试链接"),
							testUrl ? h("span", { className: "cfg-code", key: "u" }, testUrl) : h("span", { className: "cfg-hint", key: "n" }, "（基址为空，先自动获取或手动填写）"),
							testUrl ? h("button", { key: "tc", type: "button", className: "cfg-btn cfg-btn-sm", onClick: function () { flashCopy("test", testUrl); } }, copied === "test" ? "已复制" : "复制") : null,
							testUrl ? h("button", { key: "to", type: "button", className: "cfg-btn cfg-btn-sm", onClick: function () { openUrl(testUrl); } }, "试用") : null
						])
					]),
					saveMsg ? h("div", { className: "cfg-status", "data-tone": /已/.test(saveMsg) ? "ok" : "error", key: "msg" }, saveMsg) : null,
					h("p", { className: "cfg-note", key: "future" }, "预留：公开区开关、默认私链/公链等设置以后加在这里；状态文件按 key 扩展（0.7.0 已加正文内联上限）。")
				])
			]);

			var securitySection = section("security", "安全说明", "", [
				h("div", { className: "cfg-note", key: "note" }, [
					h("div", { key: "1" }, h("b", null, "只读"), "：两条路由只接受 GET/HEAD。"),
					h("div", { key: "2" }, h("b", null, "敏感黑名单"), "：ENV.md、dotfile、credentials*、.pem/.key/.pat/.token、SSH 私钥名；请求路径与 realpath 真实路径双查。"),
					h("div", { key: "3" }, h("b", null, "公链加严"), "：拒绝软链/硬链，目录索引隐藏；真实路径必须在 public 根内。"),
					h("div", { key: "4" }, h("b", null, "已知残留"), "：/files 下的硬链仍无法按路径识别；/files/*.html 目前按同源 HTML 执行脚本，是否加沙箱待定。")
				])
			]);

			return h("div", { className: "cfg-card", "data-fs-root": "1", "data-cfg-root": BUNDLE_ID }, [statusSection, generatorSection, publicSection, settingsSection, securitySection]);

		}

		// ─────────────────────────────────────────────────────────────
		// 聊天工具卡：tool.call.toolview key=fileserve
		// ─────────────────────────────────────────────────────────────
		function FileserveToolCard(props) {
			var phase = props.phase;
			var block = props.block;
			var copiedState = React.useState(false);
			var copied = copiedState[0];
			var setCopied = copiedState[1];

			if (phase !== "result") {
				return h("div", { className: "dsh-fs-tool" }, [
					h("span", { className: "dsh-fs-tico", key: "i" }, iconDoc()),
					h("span", { className: "dsh-fs-tmain", key: "m" }, [
						h("span", { className: "dsh-fs-tname", key: "n" }, "文件服务"),
						h("span", { className: "dsh-fs-tpath", key: "p" }, phase === "preparing" ? "准备中…" : "正在生成链接…")
					])
				]);
			}
			var meta = block && block.meta && typeof block.meta === "object" ? block.meta : null;
			if (!meta || !meta.url) {
				return h("div", { className: "dsh-fs-tool" }, [
					h("span", { className: "dsh-fs-tico", key: "i" }, iconDoc()),
					h("span", { className: "dsh-fs-tmain", key: "m" }, [h("span", { className: "dsh-fs-tname", key: "n" }, "文件服务"), h("span", { className: "dsh-fs-tpath", key: "p" }, "已生成链接")])
				]);
			}
			var target = cardTarget(meta);
			var isDir = meta.directory === true;
			return h("div", { className: "dsh-fs-tool" }, [
				h("span", { className: "dsh-fs-tico", key: "i" }, isDir ? iconFolder() : iconDoc()),
				h("span", { className: "dsh-fs-tmain", key: "m" }, [
					h("span", { className: "dsh-fs-tname", key: "n" }, (meta.name || "文件") + (isDir ? "/" : "")),
					h("span", { className: "dsh-fs-tpath", key: "p", title: target }, (meta.path || "") + (meta.size ? " · " + fmtSize(meta.size) : ""))
				]),
				h("span", { className: "dsh-fs-pill " + (meta.mode === "public" ? "public" : "private"), key: "b" }, meta.mode === "public" ? "公链" : "私链"),
				h("span", { className: "dsh-fs-tacts", key: "a" }, [
					h("button", { key: "o", type: "button", className: "dsh-fs-btn primary", disabled: !target, title: target, onClick: function () { openUrl(target); } }, "打开"),
					h("button", { key: "c", type: "button", className: "dsh-fs-btn ghost", disabled: !target, title: target, onClick: function () { copyText(target).then(function () { setCopied(true); setTimeout(function () { setCopied(false); }, 1200); }, function () { /* ignore */ }); } }, copied ? "已复制" : "复制"),
					!isDir && typeof props.openFile === "function" ? h("button", { key: "s", type: "button", className: "dsh-fs-btn ghost", onClick: function () { try { props.openFile(meta.absolutePath || meta.path); } catch (e) { /* ignore */ } } }, "侧栏") : null
				])
			]);
		}

		function iconDoc() {
			return h("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, [
				h("path", { key: "a", d: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" }),
				h("path", { key: "b", d: "M14 3v5h5" })
			]);
		}

		function iconFolder() {
			return h("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, [
				h("path", { key: "a", d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" })
			]);
		}

		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约） ──
		var PANEL_ID = "fileserve";
		var PANEL_ORDER = 65;
		var PANEL_NS = NS + "-panel";
		var PANEL_DICT = {
			zh: { "page.title": "文件服务", "page.sub": "只读文件服务与公开区；本页与插件页本插件配置段同源", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "文件服务" },
			en: { "page.title": "File server", "page.sub": "Read-only file service and public area; same source as this plugin's config section", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section. Hidden entries move into the sidebar More menu", "entry.menu": "File server" }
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
			".dsh-pp-page{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l0,20%),transparent)}",
			".cfg-card{background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) var(--pp-l1,10%),transparent)}",
			".dsh-pp-page .cfg-card{background:transparent !important;border-color:transparent !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important}",
			".cfg-card.nt-root,.cfg-card.nt-page{background:transparent !important;border-color:transparent !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important}",
			".dsh-pp-entry{max-width:1100px;margin-left:auto !important;margin-right:auto !important;margin-top:10px !important;margin-bottom:10px !important}",
			"/* @ui-kernel:page:end */",
			"[data-pp-page=\"@ericality/dsh-fileserve\"],[data-pp-entry=\"@ericality/dsh-fileserve\"],.dsh-fs{--pp-accent:light-dark(#0577b4,#069be9)}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-fileserve")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-fileserve";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}
		var FILESERVE_ICON_WHALE = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		var FILESERVE_ICON_GLYPH = [
			React.createElement("path", { d: "M0.55 2.6a1.15 1.15 0 0 1 1.15-1.15h3.15a1.15 1.15 0 0 1 1.15 1.15v.25h4.55a1.15 1.15 0 0 1 1.15 1.15v5.85a1.15 1.15 0 0 1-1.15 1.15H1.7a1.15 1.15 0 0 1-1.15-1.15z" }),
		];
		function FILESERVE_ICON(props) {
			var size = props && props.size ? props.size : 18;
			return React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#0577b4,#069be9)", "aria-hidden": "true" }, [
				React.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: FILESERVE_ICON_WHALE }),
				React.createElement("g", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)" }, FILESERVE_ICON_GLYPH)
			]);
		}
		function EntrySwitch(props) {
			var t = props.t;
			var on = props.on === true;
			return h("div", { className: "dsh-pp-entry", "data-pp-entry": BUNDLE_ID, "data-on": on ? "1" : "0" }, [
				h("div", { className: "dsh-pp-entry-main", key: "m" }, [
					h("div", { className: "dsh-pp-entry-title", key: "t" }, t("entry.label")),
					h("div", { className: "dsh-pp-entry-desc", key: "d" }, t("entry.desc"))
				]),
				h("button", {
					key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false",
					"aria-label": t("entry.label"), className: "dsh-pp-sw", "data-pp-switch": "sidebar-entry",
					disabled: props.busy === true, onClick: function () { props.onToggle(!on); }
				})
			]);
		}
		function FileservePageWithEntry(props) {
			var t = props.entryT || props.t;
			var snap = props.useFs(function (s) { return s; });
			var busyS = React.useState(false);
			var busy = busyS[0], setBusy = busyS[1];
			var on = !!(snap && snap.data && snap.data.ui && snap.data.ui.sidebarEntry === true);
			function toggle(next) {
				if (busy) return;
				setBusy(true);
				Promise.resolve(props.savePluginUi({ sidebarEntry: next === true })).then(function () { setBusy(false); }, function () { setBusy(false); });
			}
			return h(React.Fragment, null, [
				h(EntrySwitch, { key: "entry", t: t, on: on, busy: busy, onToggle: toggle }),
				h(FileservePage, Object.assign({}, props, { key: "card" }))
			]);
		}
		function PanelPage(props) {
			var t = props.pageT || props.t;
			return h("div", { className: "dsh-pp-page", "data-pp-page": BUNDLE_ID }, [
				h("div", { className: "dsh-pp-inner", key: "in" }, [
					h("div", { className: "dsh-pp-head", key: "hh" }, [
						h("span", { className: "dsh-pp-ico", key: "i" }, h(FILESERVE_ICON, { size: 22 })),
						h("div", { className: "dsh-pp-headtext", key: "tx" }, [
							h("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
							h("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
						])
					]),
					h("div", { className: "dsh-pp-body", key: "b" }, h(FileservePageWithEntry, props))
				])
			]);
		}
		/** 入口显隐同步：开 ⇒ panellist 行；关 ⇒ 注销侧栏行并在「更多」菜单注入一行（main 常驻）。 */
		function syncSidebarEntry(ctx, opts) {
			var offPanel = null, offMenu = null;
			function apply(state) {
				var on = !!(state && state.loaded && state.data && state.data.ui && state.data.ui.sidebarEntry === true);
				if (on && !offPanel) {
					offPanel = ctx.slots.inject("sidebar.panellist", function () {
						return ctx.slots.register({ name: "sidebar.panellist", id: opts.id, order: opts.order, locale: opts.ns, label: function () { return opts.t("page.title"); } }, opts.icon);
					});
				} else if (!on && offPanel) { offPanel(); offPanel = null; }
				if (!on && !offMenu) {
					offMenu = ctx.slots.inject("sidebar.panellist.actions", function () {
						return ctx.slots.register({ name: "sidebar.panellist.actions", id: opts.id, order: (opts.order || 0) - 100, locale: opts.ns, inject: function () { return { panelId: opts.id }; } }, opts.menuRow);
					});
				} else if (on && offMenu) { offMenu(); offMenu = null; }
			}
			apply(opts.store.getSnapshot());
			ctx.effect(function () { return opts.store.subscribe(function () { apply(opts.store.getSnapshot()); }); }, "ui-fileserve: sidebar entry sync");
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
					return h(primitives.MenuItemButton, {
						icon: h(IconComp, { size: 16 }),
						onSelect: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} }
					}, t("entry.menu"));
				}
				return h("button", { type: "button", className: "dsh-pp-menu-row", onClick: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} } }, [
					h("span", { key: "i", className: "dsh-pp-ico" }, h(IconComp, { size: 16 })),
					h("span", { key: "l" }, t("entry.menu"))
				]);
			};
		}
		// ── 左栏常驻入口与统一页壳结束 ──
		// ─────────────────────────────────────────────────────────────
		// 注册
		// ─────────────────────────────────────────────────────────────
		var inject = ["slots", "locale", "connection", "layout"];

		/* v0.7.24（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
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
			injectSettingsKernelCss();
			injectCss();
			injectPageCss();
			// 正文历史链接按最新基址解析（0.5.0 全局化；只作用于 /files、/public 路由）
			installLinkInterceptor();
			try {
				ctx.effect(function () {
					return ctx.locale.register(NS, { zh: {}, en: {} });
				}, "ui-fileserve: dictionaries");
			} catch { /* locale 不可用不阻塞 */ }
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-fileserve: panel dictionaries");

			var controller = createController(ctx.get("connection"));
			var tPage = function (key) { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } };
			var cardInjected = function () {
				return {
					hooks: { fs: controller.store },
					refresh: controller.refresh,
					resolve: controller.resolve,
					setOrigin: controller.setOrigin,
					list: controller.list,
					savePluginUi: controller.saveUi,
					saveSettings: controller.saveSettings,
					pageT: tPage,
					entryT: tPage
				};
			};
			syncSidebarEntry(ctx, { id: PANEL_ID, order: PANEL_ORDER, ns: PANEL_NS, store: controller.store, icon: FILESERVE_ICON, menuRow: makeEntryMenuRow(FILESERVE_ICON, ctx), t: tPage });
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-fileserve", label: "文件服务", order: 65,
				get: function () { var st = controller.store.getSnapshot(); return st && st.loaded === true ? !!(st && st.data && st.data.ui && st.data.ui.sidebarEntry === true) : undefined; },
				subscribe: function (cb) { return controller.store.subscribe(cb); },
				load: function () { return controller.refresh(); },
				set: function (on) { return controller.saveUi({ sidebarEntry: on === true }); }
			});
			ctx.slots.inject("main", function () {
				return ctx.slots.register({ name: "main", key: PANEL_ID, locale: PANEL_NS, inject: cardInjected }, PanelPage);
			});
			try {
				ctx.slots.inject("plugins.bundle.config", function () {
					return ctx.slots.register({
						name: "plugins.bundle.config",
						key: BUNDLE_ID,
						locale: NS,
						inject: cardInjected
					}, FileservePageWithEntry);
				});
			} catch { /* 插件页槽不可用 ⇒ 仅工具/路由可用 */ }

			try {
				ctx.slots.inject("tool.call.toolview", function () {
					return ctx.slots.register({
						name: "tool.call.toolview",
						key: TOOL_NAME,
						locale: NS
					}, FileserveToolCard);
				});
			} catch { /* 工具卡槽不可用 ⇒ 通用工具行 */ }
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
