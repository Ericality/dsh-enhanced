window.__ModuleLoader__.load({
	id: "@ericality/dsh-cost-ledger",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// 插件详情页配置卡：注册 plugins.bundle.config（view page）。
		// 页面负责标题、图标与面包屑；本组件只画表单主体 + 自带保存与恢复默认。
		// 读写走自有 RPC /api/cost-ledger/config/get|set|reset，配置由宿主侧落
		// plugin-data/cost-ledger/settings.json（schemaVersion 1），下一次命令/回合现读生效。

		var NS = "ui-cost-ledger";
		var CHANNEL = "cost-ledger/config";
		var PKG = "@ericality/dsh-cost-ledger";

		var FIELDS = [ { "key": "maxEntriesPerSession", "type": "number", "label": "每会话历史上限", "hint": "写入新记录后按此上限裁剪最旧的记录，范围 5 到 500；只影响新写入，不追删旧文件。", "default": 50, "min": 5, "max": 500, "step": 1 }, { "key": "defaultCollapsed", "type": "boolean", "label": "回合卡默认折叠", "hint": "回合费用卡的折叠族资格随此开关（折叠默认展收由 dsh-notice-banner 渲染，见 README）。", "default": true }, { "key": "injectTurnCard", "type": "boolean", "label": "注入回合卡", "hint": "关闭后不再往会话注入回合费用卡，但仍照常记账。", "default": true } ];

		var dict = { "intro": "每会话历史上限、回合卡折叠与注入开关；手动额度来源。保存后下一回合记账即按新配置执行。", "save": "保存", "saving": "保存中…", "saved": "✓ 已保存", "reset": "恢复默认", "resetDone": "✓ 已恢复默认", "loadError": "读取失败，请刷新重试", "saveError": "保存失败", "loading": "读取中…", "ready": "改动后点保存生效；下一次命令或回合即按新配置执行。", "on": "开", "off": "关",
			"q.title": "额度来源（折叠行「额度快照」）",
			"q.hint": "自动匹配：opencode-go[-N] 取订阅额度（滚动/周/月取最高）；deepseek-official 取官方余额；其余显示「额度未适配」。手动指定优先于自动，provider id 优先、显示名兜底；手动指定失败显示「额度获取失败」，自动匹配失败显示「额度未取到」。",
			"q.id": "provider id", "q.name": "显示名（可选）", "q.kind": "来源", "q.ref": "凭据 ref（可选，默认自动）",
			"q.auto": "自动", "q.opencode": "OpenCode 订阅", "q.deepseek": "DeepSeek 余额", "q.none": "不取额度",
			"q.add": "添加 provider", "q.del": "删除", "q.test": "测试取数", "q.testing": "测试中…",
			"q.last": "最近取数", "q.never": "尚未取数", "q.autoTitle": "自动识别的 provider（最近取数明细）",
			"q.refOk": "凭据存在", "q.refMissing": "凭据缺失", "q.empty": "未配置：当前全部按自动匹配。", "q.testOk": "成功", "q.testFail": "失败" };

		var INJECTED_CSS = [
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
			"/* @ui-kernel:settings:end */",
			".cfg-quota{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);flex-direction:column;gap:8px;padding:12px 14px;display:flex}",
			".cfg-qtitle{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:20px}",
			".cfg-qhint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;margin:0}",
			".cfg-qrow{display:grid;grid-template-columns:1.2fr 1fr 110px 1.2fr auto auto;gap:8px;align-items:center}",
			".cfg-qinput{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);height:30px;font:inherit;padding:0 8px;font-size:12.5px;min-width:0}",
			".cfg-qinput:focus{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));outline:none}",
			".cfg-qsel{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);height:30px;font:inherit;padding:0 6px;font-size:12.5px}",
			".cfg-qbtn{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;height:28px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;padding:0 10px;font-size:12px;white-space:nowrap}",
			".cfg-qbtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}",
			".cfg-qbtn:disabled{opacity:.55;cursor:default}",
			".cfg-qdetail{white-space:pre-wrap;word-break:break-word;font-size:11.5px;line-height:16px;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-2);border-radius:8px;padding:6px 8px;margin:0}",
			".cfg-qdetail[data-tone=error]{color:var(--dsw-alias-state-error-primary)}",
			".cfg-qdetail[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}",
			".dsh-ledger-fb{display:flex;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;align-self:flex-start;margin:7px 0 0 2px;padding:2px 9px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:17px;font-variant-numeric:tabular-nums;white-space:nowrap}",
			".dsh-ledger-fb-dot{flex:none;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-warn-primary,#d97706);opacity:.85}",
			".dsh-ledger-fb-main{min-width:0;overflow:hidden;text-overflow:ellipsis}",
			".dsh-ledger-fb-main b,.dsh-ledger-fb-amt{font-weight:650;color:var(--dsw-alias-label-secondary)}",
			".dsh-ledger-fb-sep{color:var(--dsw-alias-label-tertiary);opacity:.55}",
			".dsh-ledger-fb-tag{flex:none;color:var(--dsw-alias-state-warn-primary,#d97706);font-weight:650;font-size:10px;line-height:14px;padding:0 5px;border-radius:999px;border:1px solid var(--dsw-alias-state-warn-primary,#d97706);opacity:.85}",
			".dsh-ledger-fb[data-fallback=\"1\"]{border:0}",
			"@media (max-width:720px){.cfg-qrow{grid-template-columns:1fr 1fr;gap:6px}}"
		].join("");

		function injectCss() {
			try {
				if (!document.getElementById("dsh-cfg-css-cost-ledger")) {
					var st = document.createElement("style");
					st.id = "dsh-cfg-css-cost-ledger";
					st.textContent = INJECTED_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		// ---------- 控制器：get / set / reset ----------
		function createController(connection) {
			var store = createSnapshotStore({ status: "loading", loaded: false, settings: null, defaults: null });
			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return Promise.resolve(rpc.call("/api", CHANNEL + "/" + endpoint, payload || {}))
					.then(function (result) {
						if (result && typeof result === "object") return result;
						return { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
					}, function (err) {
						return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
					});
			}
			function publish(value) {
				var settings = value && value.settings ? value.settings : null;
				store.set({ status: "ready", loaded: true, settings: settings, defaults: (value && value.defaults) || null });
			}
			function refresh() {
				return call("get", {}).then(function (res) {
					if (res.ok && res.value) publish(res.value);
					else store.set({ status: "error", loaded: true, settings: null, defaults: null });
					return res;
				});
			}
			refresh();
			/** 公共模型 provider 列表（宿主 llm/listProviders；只用 id/name，用于手动来源自动带出）。 */
			function listProviders() {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") return Promise.resolve({ ok: false, value: [] });
				return Promise.resolve(rpc.call("/api", "llm/listProviders", { args: {} })).then(function (res) {
					var v = res && res.result ? res.result : res;
					var value = v && v.value !== undefined ? v.value : null;
					var arr = Array.isArray(value) ? value : (Array.isArray(v) ? v : []);
					return { ok: !!(v && v.ok) || arr.length > 0, value: arr.filter(function (x) { return x && typeof x.id === "string"; }).map(function (x) { return { id: String(x.id), name: String(x.name || x.label || x.id) }; }) };
				}, function () { return { ok: false, value: [] }; });
			}
			return {
				store: store,
				refresh: refresh,
				listProviders: listProviders,
				save: function (settings) {
					return call("set", { settings: settings }).then(function (res) {
						if (res.ok && res.value) publish(res.value);
						return res;
					});
				},
				reset: function () {
					return call("reset", {}).then(function (res) {
						if (res.ok && res.value) publish(res.value);
						return res;
					});
				}
			};
		}

		// ---------- 工具 ----------
		function normalize(settings) {
			var src = settings && typeof settings === "object" ? settings : {};
			var out = {};
			for (var i = 0; i < FIELDS.length; i++) {
				var f = FIELDS[i];
				if (f.type === "boolean") out[f.key] = typeof src[f.key] === "boolean" ? src[f.key] : f["default"];
				else out[f.key] = typeof src[f.key] === "number" ? src[f.key] : f["default"];
			}
			return out;
		}
		function toDraft(settings) {
			var n = normalize(settings);
			var out = {};
			for (var i = 0; i < FIELDS.length; i++) {
				var f = FIELDS[i];
				out[f.key] = f.type === "boolean" ? n[f.key] : String(n[f.key]);
			}
			return out;
		}
		function fromDraft(draft) {
			var out = {};
			for (var i = 0; i < FIELDS.length; i++) {
				var f = FIELDS[i];
				if (f.type === "boolean") out[f.key] = draft[f.key] === true;
				else out[f.key] = draft[f.key] === "" || draft[f.key] === undefined || draft[f.key] === null ? NaN : Number(draft[f.key]);
			}
			return out;
		}
		function sameDraft(a, b) {
			if (!a || !b) return a === b;
			for (var i = 0; i < FIELDS.length; i++) { if (a[FIELDS[i].key] !== b[FIELDS[i].key]) return false; }
			return true;
		}
		// ---------- 手动额度来源（2026-11-27 追加；设置卡与成本账本页共用本组件） ----------
		var QUOTA_KIND_OPTIONS = ["auto", "opencode", "deepseek", "none"];
		function normalizeQuotaSources(raw, keepEmpty) {
			var out = [];
			if (!Array.isArray(raw)) return out;
			for (var i = 0; i < raw.length && out.length < 20; i++) {
				var e = raw[i] && typeof raw[i] === "object" ? raw[i] : null;
				if (!e) continue;
				var id = String(e.id || "").trim().slice(0, 80);
				// keepEmpty=true 供编辑器：刚点「添加 provider」的空行必须留下，否则按钮看起来无效（用户 2026-11-27 报）
				if (!id && !String(e.name || "").trim() && !keepEmpty) continue;
				out.push({
					id: id,
					name: String(e.name || "").trim().slice(0, 80),
					kind: QUOTA_KIND_OPTIONS.indexOf(e.kind) >= 0 ? e.kind : "auto",
					ref: String(e.ref || "").trim().slice(0, 64)
				});
			}
			return out;
		}
		function sameQuotaSources(a, b) {
			return JSON.stringify(normalizeQuotaSources(a)) === JSON.stringify(normalizeQuotaSources(b));
		}
		function quotaKindLabel(t, kind) {
			return kind === "opencode" ? t("q.opencode") : kind === "deepseek" ? t("q.deepseek") : kind === "none" ? t("q.none") : t("q.auto");
		}

		// ---------- 配置卡 ----------
		function ConfigCard(props) {
			var t = props.t;
			// 卡片在插件页（NS 字典）与成本账本页（PANEL 字典）两处渲染 ⇒ 缺键回退到本卡中文字典，避免页面露出 intro/q.title 等键名
			var tr = function (key) {
				var v = null;
				try { v = typeof t === "function" ? t(key) : null; } catch (e) { v = null; }
				if (typeof v === "string" && v && v !== key) return v;
				return dict[key] || key;
			};
			var state = props.usePluginCfg(function (s) { return s; });
			var loaded = !!(state && state.loaded && state.settings);
			var [draft, setDraft] = React.useState(null);
			var tabState = React.useState(function () { try { return localStorage.getItem("dsh-pp-tab:dsh-cost-ledger") || "ledger"; } catch (e) { return "ledger"; } });
			var activeTab = tabState[0];
			var setActiveTab = tabState[1];
			function switchTab(k) { setActiveTab(k); try { localStorage.setItem("dsh-pp-tab:dsh-cost-ledger", k); } catch (e) {} }
			var tabPanel = function (key, children) { return activeTab === key ? React.createElement("div", { className: "cfg-tabpanel", key: key, "data-tab": key }, children) : null; };
			var [flash, setFlash] = React.useState("");
			var [busy, setBusy] = React.useState(false);
			var [qSrc, setQSrc] = React.useState(null);
			var [qInfo, setQInfo] = React.useState(null);
			var [qTest, setQTest] = React.useState({});
			var [qProviders, setQProviders] = React.useState([]);
			var qLoadedRef = React.useRef(false);
			React.useEffect(function () {
				if (state && state.settings && draft === null) setDraft(toDraft(state.settings));
			}, [state && state.settings, draft]);
			React.useEffect(function () {
				if (state && state.settings && qSrc === null) setQSrc(normalizeQuotaSources(state.settings.quotaSources, true));
			}, [state && state.settings, qSrc]);
			React.useEffect(function () {
				if (qLoadedRef.current) return;
				qLoadedRef.current = true;
				refreshQuotaInfo();
				if (typeof props.quotaListProviders === "function") {
					props.quotaListProviders().then(function (r) {
						if (r && r.ok) setQProviders(Array.isArray(r.value) ? r.value : []);
					}, function () { /* 列表失败不阻塞手动填 */ });
				}
			}, []);
			function refreshQuotaInfo() {
				if (typeof props.quotaCall !== "function") return;
				props.quotaCall("quota/state", {}).then(function (res) {
					if (res && res.ok && res.value) {
						setQInfo(res.value);
						if (Array.isArray(res.value.providers) && res.value.providers.length) {
							setQProviders(res.value.providers.filter(function (p) { return p && typeof p.id === "string"; }).map(function (p) { return { id: String(p.id), name: String(p.name || p.id) }; }));
						}
					}
				}, function () { /* 状态读取失败不阻塞编辑 */ });
			}
			function patchQSrc(index, field, value) {
				setQSrc(function (cur) {
					var arr = normalizeQuotaSources(cur, true).slice();
					arr[index] = Object.assign({}, arr[index] || { id: "", name: "", kind: "auto", ref: "" });
					arr[index][field] = value;
					return arr;
				});
				setFlash("");
			}
			function addQSrc() {
				setQSrc(function (cur) { return normalizeQuotaSources(cur, true).concat([{ id: "", name: "", kind: "auto", ref: "" }]); });
				setFlash("");
			}
			function delQSrc(index) {
				setQSrc(function (cur) { return normalizeQuotaSources(cur, true).filter(function (x, i) { return i !== index; }); });
				setFlash("");
			}
			function testQSrc(index, entry) {
				var key = String(index);
				setQTest(function (cur) { var n = Object.assign({}, cur); n[key] = { busy: true, text: tr("q.testing") }; return n; });
				if (typeof props.quotaCall !== "function") return;
				props.quotaCall("quota/test", { entry: entry }).then(function (res) {
					var v = res && res.ok && res.value ? res.value : null;
					var r = v && v.result ? v.result : null;
					setQTest(function (cur) {
						var n = Object.assign({}, cur);
						n[key] = r
							? { busy: false, ok: v.ok === true, text: String(r.text || ""), detail: String(r.detail || "") }
							: { busy: false, ok: false, text: tr("q.testFail"), detail: String((res && res.error && res.error.message) || "") };
						return n;
					});
				}, function (err) {
					setQTest(function (cur) { var n = Object.assign({}, cur); n[key] = { busy: false, ok: false, text: tr("q.testFail"), detail: String((err && err.message) || err) }; return n; });
				});
			}
			if (props.view === "summary") return null;

			var view = draft || toDraft(state && state.settings);
			var qDirty = !!(qSrc !== null && state && state.settings && !sameQuotaSources(qSrc, state.settings.quotaSources));
			var dirty = !!(draft && state && state.settings && !sameDraft(draft, toDraft(state.settings))) || qDirty;

			function patch(key, value) {
				setDraft(function (cur) {
					var next = Object.assign({}, cur || toDraft(state && state.settings));
					next[key] = value;
					return next;
				});
				setFlash("");
			}
			function save() {
				if (busy) return;
				setBusy(true);
				var payload = Object.assign({}, fromDraft(view), { quotaSources: normalizeQuotaSources(qSrc, false) });
				props.savePluginCfg(payload).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						setDraft(null);
						setFlash(tr("saved"));
						setTimeout(function () { setFlash(""); }, 2400);
						setQTest({});
						setQSrc(null);
						refreshQuotaInfo();
					} else {
						setFlash(tr("saveError") + (res && res.error && res.error.message ? "：" + res.error.message : ""));
					}
				});
			}
			function reset() {
				if (busy) return;
				setBusy(true);
				props.resetPluginCfg().then(function (res) {
					setBusy(false);
					if (res && res.ok) { setDraft(null); setQSrc(null); setQTest({}); refreshQuotaInfo(); setFlash(tr("resetDone")); setTimeout(function () { setFlash(""); }, 2400); }
					else setFlash(tr("saveError") + (res && res.error && res.error.message ? "：" + res.error.message : ""));
				});
			}

			var fieldEls = FIELDS.map(function (f) {
				var control = f.type === "boolean"
					? React.createElement("span", { className: "cfg-switch-line", key: "ctl" }, [
						React.createElement("button", {
							key: "sw",
							type: "button",
							role: "switch",
							className: "cfg-switch",
							"aria-checked": view[f.key] === true ? "true" : "false",
							"aria-label": f.label,
							"data-cfg-field": f.key,
							disabled: busy,
							onClick: function () { patch(f.key, !(view[f.key] === true)); }
						}),
						React.createElement("span", { key: "tx" }, view[f.key] === true ? tr("on") : tr("off"))
					])
					: React.createElement("input", {
						className: "cfg-input",
						type: "number",
						"data-cfg-field": f.key,
						value: view[f.key],
						min: f.min,
						max: f.max,
						step: f.step,
						onChange: function (e) { patch(f.key, e.target.value); }
					});
				return React.createElement("div", { className: "cfg-row", key: f.key, "data-cfg-field": f.key }, [
					React.createElement("div", { className: "cfg-row-main", key: "m" }, [
						React.createElement("span", { className: "cfg-row-t", key: "l" }, f.label),
						React.createElement("span", { className: "cfg-row-d", key: "p" }, f.hint)
					]),
					React.createElement("div", { className: "cfg-row-ctl", key: "h" }, control)
				]);
			});
			var rowsLedger = fieldEls.filter(function (el) { return el && el.props && el.props["data-cfg-field"] === "maxEntriesPerSession"; });
			var rowsTurnCard = fieldEls.filter(function (el) { return el && el.props && (el.props["data-cfg-field"] === "defaultCollapsed" || el.props["data-cfg-field"] === "injectTurnCard"); });

			var status = null;
			if (state && state.status === "error") {
				status = React.createElement("span", { className: "cfg-status", "data-tone": "error", "data-cfg-status": "error" }, tr("loadError"));
			} else if (flash) {
				status = React.createElement("span", { className: "cfg-status", "data-tone": flash === tr("saved") || flash === tr("resetDone") ? "ok" : "error", "data-cfg-status": "flash" }, flash);
			} else if (!loaded) {
				status = React.createElement("span", { className: "cfg-status", "data-tone": "muted", "data-cfg-status": "loading" }, tr("loading"));
			} else {
				status = React.createElement("span", { className: "cfg-status", "data-tone": "muted", "data-cfg-status": "ready" }, tr("ready"));
			}

			// 手动额度来源（设置卡与成本账本页共用；两处都通过本卡渲染）
			var qRows = normalizeQuotaSources(qSrc, true).map(function (entry, i) {
				var info = qInfo && Array.isArray(qInfo.entries) ? qInfo.entries[i] : null;
				var last = info && info.last ? info.last : null;
				var tested = qTest[String(i)] || null;
				var detail = tested && tested.detail ? tested.detail : (last && last.detail ? last.detail : "");
				var detailTone = tested ? (tested.ok ? "ok" : "error") : (last ? (last.ok ? "ok" : "error") : undefined);
				var bits = [tr("q.last") + ": " + (last ? (String(last.text || "") + " · " + (last.ok ? tr("q.testOk") : tr("q.testFail"))) : tr("q.never"))];
				if (info && info.refResolved) bits.push(info.refAvailable ? (tr("q.refOk") + " (" + info.refResolved + ")") : (tr("q.refMissing") + " (" + info.refResolved + ")"));
				if (tested && !tested.busy && tested.text) bits.push("测试: " + tested.text);
				return React.createElement("div", { className: "cfg-field", key: "q" + i, "data-cfg-q-row": String(i) }, [
					React.createElement("div", { className: "cfg-qrow", key: "r" }, [
						React.createElement("input", { className: "cfg-qinput", key: "id", "data-cfg-q-id": String(i), list: "dsh-quota-provider-list", placeholder: tr("q.id"), value: entry.id, onChange: function (e) {
							var v = e.target.value;
							patchQSrc(i, "id", v);
							// 公共 provider 列表自动带出显示名（用户只填/选 id 即可）
							for (var pi = 0; pi < qProviders.length; pi++) {
								if (qProviders[pi].id === v) { if (!entry.name) patchQSrc(i, "name", qProviders[pi].name); break; }
							}
						} }),
						React.createElement("input", { className: "cfg-qinput", key: "name", "data-cfg-q-name": String(i), placeholder: tr("q.name"), value: entry.name, onChange: function (e) { patchQSrc(i, "name", e.target.value); } }),
						React.createElement("select", { className: "cfg-qsel", key: "kind", "data-cfg-q-kind": String(i), value: entry.kind, onChange: function (e) { patchQSrc(i, "kind", e.target.value); } },
							QUOTA_KIND_OPTIONS.map(function (k) { return React.createElement("option", { key: k, value: k }, quotaKindLabel(tr, k)); })),
						React.createElement("input", { className: "cfg-qinput", key: "ref", "data-cfg-q-ref": String(i), placeholder: tr("q.ref"), value: entry.ref, onChange: function (e) { patchQSrc(i, "ref", e.target.value); } }),
						React.createElement("button", { className: "cfg-qbtn", key: "test", type: "button", "data-cfg-q-test": String(i), disabled: (!entry.id && !entry.name) || !!(tested && tested.busy), onClick: function () { testQSrc(i, entry); } }, tested && tested.busy ? tr("q.testing") : tr("q.test")),
						React.createElement("button", { className: "cfg-qbtn", key: "del", type: "button", "data-cfg-q-del": String(i), onClick: function () { delQSrc(i); } }, tr("q.del"))
					]),
					React.createElement("p", { className: "cfg-qhint", key: "meta" }, bits.join(" · ")),
					detail ? React.createElement("p", { className: "cfg-qdetail", key: "detail", "data-tone": detailTone }, detail) : null
				]);
			});
			var quotaDatalist = React.createElement("datalist", { id: "dsh-quota-provider-list", key: "dl" }, qProviders.map(function (p2) {
				return React.createElement("option", { key: p2.id, value: p2.id }, p2.name !== p2.id ? (p2.name + "（" + p2.id + "）") : p2.id);
			}));
			var quotaBlock = React.createElement("div", { className: "cfg-quota", key: "quota", "data-cfg-quota": "1" }, [
				quotaDatalist,
				React.createElement("div", { className: "cfg-qtitle", key: "t" }, tr("q.title")),
				React.createElement("p", { className: "cfg-qhint", key: "h" }, tr("q.hint")),
				qProviders.length ? React.createElement("p", { className: "cfg-qhint", key: "ph", "data-cfg-q-providers": String(qProviders.length) }, "provider id 可直接从公共列表选（已载入 " + qProviders.length + " 个，选中后自动带出显示名）") : null,
				React.createElement("div", { className: "cfg-fields", key: "rows" }, qRows),
				React.createElement("div", { key: "add", style: { display: "flex" } }, React.createElement("button", { className: "cfg-qbtn", type: "button", "data-cfg-q-add": "", disabled: normalizeQuotaSources(qSrc, true).length >= 20, onClick: addQSrc }, tr("q.add"))),
				(qInfo && Array.isArray(qInfo.auto) && qInfo.auto.length)
					? React.createElement("div", { className: "cfg-quota", key: "auto" }, [
						React.createElement("div", { className: "cfg-qtitle", key: "at" }, tr("q.autoTitle")),
						qInfo.auto.slice(0, 12).map(function (a, i) {
							return React.createElement("div", { key: "a" + i }, [
								React.createElement("p", { className: "cfg-qhint", key: "l" }, String(a.provider || "") + " · " + String(a.text || "") + " · " + (a.ok ? tr("q.testOk") : tr("q.testFail"))),
								a.detail ? React.createElement("p", { className: "cfg-qdetail", key: "d", "data-tone": a.ok ? "ok" : "error" }, String(a.detail)) : null
							]);
						})
					])
					: null
			]);

			var tabBar = React.createElement("div", { className: "cfg-tabs", role: "tablist", key: "tabs", "data-cl-tabs": "1" }, [
				React.createElement("button", { key: "ledger", type: "button", className: "cfg-tab", role: "tab", "aria-selected": String(activeTab === "ledger"), onClick: function () { switchTab("ledger"); } }, "记账"),
				React.createElement("button", { key: "turn", type: "button", className: "cfg-tab", role: "tab", "aria-selected": String(activeTab === "turn"), onClick: function () { switchTab("turn"); } }, "回合卡"),
				React.createElement("button", { key: "quota", type: "button", className: "cfg-tab", role: "tab", "aria-selected": String(activeTab === "quota"), onClick: function () { switchTab("quota"); } }, "额度")
			]);
			return React.createElement("div", { className: "cfg-card", "data-cfg-root": PKG }, [
				React.createElement("p", { className: "cfg-intro", key: "intro" }, tr("intro")),
				depNotice(tr),
				tabBar,
				tabPanel("ledger", [React.createElement("div", { className: "cfg-group", key: "g" }, rowsLedger)]),
				tabPanel("turn", [React.createElement("div", { className: "cfg-group", key: "g" }, rowsTurnCard)]),
				tabPanel("quota", [quotaBlock]),
				React.createElement("div", { className: "cfg-savebar", key: "actions" }, [
					status,
					React.createElement("button", {
						key: "reset",
						type: "button",
						className: "cfg-btn",
						"data-cfg-reset": "",
						disabled: !loaded || busy,
						onClick: reset
					}, tr("reset")),
					React.createElement("button", {
						key: "save",
						type: "button",
						className: "cfg-btn cfg-btn-primary",
						"data-cfg-save": "",
						disabled: !loaded || busy || !dirty,
						onClick: save
					}, busy ? tr("saving") : tr("save"))
				])
			]);
		}

		// ---------- 依赖缺失：设置卡提示 + 回合尾简版气泡（2026-12-05） ----------
		// 背景（用户 2026-12-05 报）：卡片真实渲染方是 dsh-notice-banner —— 它提供 noticeState store
		//   与 conversation 节点渲染。只装本插件不装它时，banner-kit.emit 经 host-compat.appendNotice
		//   解析不到 sink ⇒ 返回 {ok:false,reason:"noticeState"} ⇒ 卡片既不落库也不上屏（静默失效）。
		// 口径：可降级、不得静默 ⇒ ① 设置卡一行依赖告警；② 回合尾一行灰色简版气泡（本回合与累计金额），
		//   数据走本插件自有 RPC /api/cost-ledger/history，不读宿主会话日志、不依赖横幅。
		var NOTICE_BANNER_PKG = "@ericality/dsh-notice-banner";
		/* ---------- 横幅链路可用性（2026-12-07 · 任务 #391） ----------
		   改前只判 window.__DSH_NOTICE_CLIENT_VER__（横幅**装没装**）。装了但链路坏（host-compat 端点丢失 /
		   notice-banner store 缺 banner-kit / 服务未起）时卡片永不上屏、降级气泡恒空 ⇒ 降级方案无意义。
		   现口径：以渲染器发布的 window.__DSH_NOTICE_HEALTH__ 为准 —— ok:false 才判不可用（出降级气泡）；
		   ok:true / null / 缺键 ⇒ 按在位可用处理（旧渲染器无该面 ⇒ 保持旧行为，不误报）。 */
		function bannerRendererPresent() {
			try { return typeof window !== "undefined" && !!window.__DSH_NOTICE_CLIENT_VER__; } catch (e) { return false; }
		}
		function bannerHealthNow() {
			try { var h = typeof window !== "undefined" ? window.__DSH_NOTICE_HEALTH__ : null; return h && typeof h === "object" ? h : null; } catch (e) { return null; }
		}
		function bannerReasonText(h) {
			var r = h && typeof h.reason === "string" ? h.reason : "";
			if (!r) return "运行状态异常";
			if (r.indexOf("degraded:banner-kit") === 0) return "横幅共享库缺失";
			if (r.indexOf("degraded:") === 0) return "横幅服务降级";
			if (r === "fetch-failed") return "取数通道不可用";
			if (r.indexOf("capability:") === 0) return "事件类型未就绪";
			if (r === "connection") return "连接服务不可用";
			return "运行状态异常";
		}
		function bannerUsable(h) {
			if (!bannerRendererPresent()) return false;
			var hh = h === undefined ? bannerHealthNow() : h;
			return !(hh && hh.ok === false);
		}
		/** 挂载期订阅健康面变化，并在未知/过期/故障时请渲染器按需复探（旧渲染器无事件/钩子 ⇒ 保持旧行为）。 */
		function useBannerHealth() {
			var hs = React.useState(bannerHealthNow);
			var health = hs[0], setHealth = hs[1];
			React.useEffect(function () {
				var alive = true;
				function onHealth(ev) { if (alive) setHealth((ev && ev.detail) || bannerHealthNow()); }
				try { if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("dsh-notice-health", onHealth); } catch (e0) { /* 忽略 */ }
				try {
					var cur = bannerHealthNow();
					if ((!cur || !cur.at || Date.now() - cur.at > 15000 || cur.ok === false) && typeof window !== "undefined" && typeof window.__DSH_NOTICE_HEALTH_REFETCH__ === "function") {
						window.__DSH_NOTICE_HEALTH_REFETCH__();
					}
				} catch (e1) { /* 忽略 */ }
				return function () {
					alive = false;
					try { if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("dsh-notice-health", onHealth); } catch (e2) { /* 忽略 */ }
				};
			}, []);
			return health;
		}
		function DepNotice() {
			var health = useBannerHealth();
			if (bannerUsable(health)) return null;
			var missing = !bannerRendererPresent();
			return React.createElement("div", { className: "cfg-dep", "data-cfg-dep": "dsh-notice-banner", "data-cfg-dep-state": missing ? "missing" : "unavailable", role: "note" }, [
				React.createElement("span", { className: "cfg-dep-ico", key: "i" }, "!"),
				React.createElement("span", { className: "cfg-dep-line", key: "l" }, [
					React.createElement("b", { className: "cfg-dep-title", key: "t" }, missing ? "未安装横幅插件" : "横幅插件不可用"),
					React.createElement("span", { className: "cfg-dep-text", key: "x" }, missing ? " · 回合卡降级为一行简版，记账与命令不受影响" : " · 回合卡降级为一行简版，记账与命令不受影响（" + bannerReasonText(health) + "）")
				]),
				missing ? React.createElement("details", { className: "cfg-dep-more", key: "d" }, [
					React.createElement("summary", { className: "cfg-dep-summary", key: "s" }, "安装命令"),
					React.createElement("code", { className: "cfg-dep-code", key: "c" }, "dsh plugin add @ericality/dsh-notice-banner")
				]) : null
			]);
		}
		function depNotice() { return React.createElement(DepNotice); }
		/** 简版气泡取数：会话账本自有 RPC（最新在前），模块级短缓存 + 单飞。 */
		var FB_CACHE = { sid: "", at: 0, entries: null, inflight: null };
		function fetchLedgerEntries(connection, sessionId, force) {
			var now = Date.now();
			if (!force && FB_CACHE.sid === sessionId && FB_CACHE.entries && (now - FB_CACHE.at) < 5000) return Promise.resolve(FB_CACHE.entries);
			if (!force && FB_CACHE.sid === sessionId && FB_CACHE.inflight) return FB_CACHE.inflight;
			var rpc = connection && connection.rpc;
			if (!rpc || typeof rpc.call !== "function") return Promise.resolve(null);
			var p = Promise.resolve(rpc.call("/api", "cost-ledger/history", { sessionId: sessionId })).then(function (res) {
				var v = res && res.ok && res.value ? res.value : null;
				var arr = v && Array.isArray(v.entries) ? v.entries : null;
				FB_CACHE.sid = sessionId; FB_CACHE.at = Date.now(); FB_CACHE.entries = arr; FB_CACHE.inflight = null;
				return arr;
			}, function () { FB_CACHE.inflight = null; return null; });
			FB_CACHE.sid = sessionId; FB_CACHE.inflight = p;
			return p;
		}
		function EntryForTurn(arr, turnNo) {
			if (!arr) return null;
			for (var i = 0; i < arr.length; i++) { if (arr[i] && arr[i].t === turnNo) return arr[i]; }
			return null;
		}
		/** 回合尾简版小胶囊：仅在横幅渲染方缺失/链路不可用且有该回合账本条目时出现；横幅可用时恒空。 */
		function LedgerFallbackTail(props) {
			var sid = props && typeof props.sessionId === "string" ? props.sessionId : "";
			var turnNo = props && props.turn && typeof props.turn.turn === "number" ? props.turn.turn : null;
			var entryS = React.useState(null);
			var entry = entryS[0], setEntry = entryS[1];
			var health = useBannerHealth();   // ★#391：横幅链路健康态（未取证/旧渲染器 ⇒ 按可用处理）
			React.useEffect(function () {
				if (turnNo === null || !sid) return undefined;
				var alive = true;
				var tries = 0;
				var timer = null;
				function attempt() {
					if (!alive) return;
					fetchLedgerEntries(props.connection, sid, tries > 0).then(function (arr) {
						if (!alive) return;
						var hit = EntryForTurn(arr, turnNo);
						if (hit) { setEntry(hit); return; }
						// 账本写入晚于回合收尾（含额度快照 2.5s 自超时）⇒ 有限次重试，最多约 8s
						tries += 1;
						if (tries <= 5) timer = setTimeout(attempt, [300, 700, 1200, 2000, 3000][tries - 1] || 3000);
					});
				}
				attempt();
				return function () { alive = false; if (timer) clearTimeout(timer); };
			}, [sid, turnNo]);
			if (entry === null || bannerUsable(health)) return null;
			var total = entry.total ? String(entry.total) : "";
			var delta = entry.delta ? String(entry.delta) : "";
			var clock = entry.clock ? String(entry.clock) : "";
			return React.createElement("div", { className: "dsh-ledger-fb", "data-fallback": "1", "data-ledger-turn": String(turnNo), title: bannerRendererPresent() ? "横幅卡片插件当前不可用（" + bannerReasonText(health) + "）；当前为降级简版" : "完整回合卡需要横幅卡片插件（" + NOTICE_BANNER_PKG + "）；当前为降级简版" }, [
				React.createElement("span", { className: "dsh-ledger-fb-dot", key: "d" }),
				React.createElement("span", { className: "dsh-ledger-fb-tag", key: "g" }, "简版"),
				React.createElement("span", { className: "dsh-ledger-fb-main", key: "m" }, ["本回合 ", React.createElement("b", { key: "b1" }, delta || total)]),
				React.createElement("span", { className: "dsh-ledger-fb-sep", key: "s" }, "·"),
				React.createElement("span", { className: "dsh-ledger-fb-amt", key: "a" }, "累计 " + total)
			]);

		}

		/**
		 * 0.3.0 会话面板分栏（2026-12-14 面板分栏批）：
		 *   注册到官方 conversation.session.panel.section，把本会话账本摘要（合计/本回合增量/记录数）放到右侧会话面板。
		 *   数据复用回合卡同一 RPC（cost-ledger/history），不新增宿主接触点；无记录时不渲染，分栏标题随宿主隐藏。
		 *   刷新：挂载即取 + 20s 轮询（分栏仅在面板打开时挂载，开销与一次只读 RPC 同级）。
		 */
		function makePanelSection(ctx, t) {
			function row(icon, text, trailing, detail) {
				return React.createElement("div", { "data-session-panel-row": "", key: String(text) },
					React.createElement("div", { "data-row-part": "body" },
						React.createElement("span", { "data-row-part": "icon", style: { color: "var(--dsw-alias-label-secondary)" } }, icon),
						React.createElement("span", { "data-row-part": "content" },
							React.createElement("span", { "data-row-part": "lines" },
								React.createElement("span", {}, text),
								detail ? React.createElement("span", { "data-row-part": "detail" }, detail) : null
							)
						)
					),
					trailing ? React.createElement("span", { "data-row-part": "trailing" }, trailing) : null
				);
			}
			return function CostLedgerPanelSection(props) {
				var sid = String((props && props.sessionId) || "");
				var stateS = React.useState(null);
				var state = stateS[0];
				var setState = stateS[1];
				React.useEffect(function () {
					if (!sid) return undefined;
					var alive = true;
					var timer = null;
					var conn = null;
					try { conn = ctx.get("connection"); } catch (e) { conn = null; }
					function load(first) {
						fetchLedgerEntries(conn, sid, first !== true).then(function (arr) {
							if (!alive) return;
							setState({ arr: Array.isArray(arr) ? arr : [], at: Date.now() });
							timer = setTimeout(function () { load(false); }, 20000);
						}, function () {
							if (!alive) return;
							timer = setTimeout(function () { load(false); }, 30000);
						});
					}
					load(true);
					return function () { alive = false; if (timer) clearTimeout(timer); };
				}, [sid]);
				var arr = state && Array.isArray(state.arr) ? state.arr : [];
				if (!arr.length) return null;
				var last = arr[0] || {};
				var turn = Number.isInteger(last.t) ? last.t : null;
				var totalDetail = turn !== null ? t("panel.turn", { turn: turn }) : "";
				var countDetail = last.clock ? t("panel.latest", { clock: String(last.clock) }) : "";
				return React.createElement("div", { style: { display: "flex", flexDirection: "column", padding: "0 2px" } },
					row("¥", t("panel.total"), last.total ? String(last.total) : "—", totalDetail),
					row("↑", t("panel.delta"), last.delta ? String(last.delta) : "—", ""),
					row("≡", t("panel.count"), t("panel.rows", { count: arr.length }), countDetail)
				);
			};
		}

		// ---------- 注册 ----------
		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约；自持 ui 状态） ──
		var ppr = (typeof react !== "undefined" ? react : React);
		var pph = ppr.createElement;
		var PANEL_ID = "cost-ledger";
		var PANEL_ORDER = 55;
		var PANEL_NS = "ui-cost-ledger-panel";
		var PANEL_DICT = {
			zh: { "page.title": "会话费用账本", "page.sub": "逐回合费用明细与峰谷拆分；本页与插件页本插件配置段同源", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段或本页重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "会话费用账本", "panel.title": "费用账本", "panel.total": "本会话合计", "panel.delta": "本回合增量", "panel.count": "账本记录", "panel.rows": "{count} 条", "panel.turn": "第 {turn} 回合", "panel.latest": "最近 {clock}" },
			en: { "page.title": "Cost ledger", "page.sub": "Per-turn cost details and peak/off-peak split; same source as this plugin's config section", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section or this page. Hidden entries move into the sidebar More menu", "entry.menu": "Cost ledger", "panel.title": "Cost ledger", "panel.total": "Session total", "panel.delta": "This turn", "panel.count": "Records", "panel.rows": "{count}", "panel.turn": "turn {turn}", "panel.latest": "latest {clock}" }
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
			"[data-pp-page=\"@ericality/dsh-cost-ledger\"],[data-pp-entry=\"@ericality/dsh-cost-ledger\"],.cfg-card[data-cfg-root=\"@ericality/dsh-cost-ledger\"]{--pp-accent:light-dark(#7a4efa,#9582fe)}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-cost-ledger")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-cost-ledger";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}
		var COST_LEDGER_ICON_WHALE = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		var COST_LEDGER_ICON_GLYPH = [
			React.createElement("path", { fillRule: "evenodd", d: "M2.35 0.75h5.4l2.5 2.5v8.05a1.3 1.3 0 0 1-1.3 1.3H2.35a1.3 1.3 0 0 1-1.3-1.3V2.05a1.3 1.3 0 0 1 1.3-1.3zM3.05 5.15h5.1v.9H3.05zM3.05 7.05h5.1v.9H3.05zM3.05 8.95h3.2v.9H3.05z" }),
			React.createElement("path", { d: "M7.75 0.75 10.25 3.25H8.55a.8.8 0 0 1-.8-.8z" }),
		];
		function COST_LEDGER_ICON(props) {
			var size = props && props.size ? props.size : 18;
			return React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#7a4efa,#9582fe)", "aria-hidden": "true" }, [
				React.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: COST_LEDGER_ICON_WHALE }),
				React.createElement("g", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)" }, COST_LEDGER_ICON_GLYPH)
			]);
		}
		/** 入口状态 runtime：只走本插件自有 channel 的 ui.get/ui.set（不耦合各包 store）。 */
		function createEntryRuntime(ctx, tPage) {
			var state = { ui: { sidebarEntry: false } };
			var subs = new Set();
			function emit() { subs.forEach(function (fn) { try { fn(state); } catch (e) {} }); }
			function setUi(ui) { state = { ui: ui }; emit(); }
			function call(method, payload) {
				var conn = null;
				try { conn = ctx.get("connection"); } catch (e) { conn = null; }
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function") return Promise.resolve({ ok: false, error: { code: "unavailable" } });
				var callApi = function () { return rpc.call("/api", "cost-ledger/config" + "/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/cost-ledger", method, payload || {}); };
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
				return pph("div", { className: "dsh-pp-entry", "data-pp-entry": "@ericality/dsh-cost-ledger", "data-on": on ? "1" : "0" }, [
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
				return pph("div", { className: "dsh-pp-page", "data-pp-page": "@ericality/dsh-cost-ledger" }, [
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
			ctx.effect(function () { return runtime.subscribe(apply); }, "ui-cost-ledger: sidebar entry sync");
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
		var inject = ["slots", "locale", "connection", "layout"];

		/* v0.6.27（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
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
			injectCss();
			ctx.effect(function () { return ctx.locale.register(NS, { zh: dict, en: dict }); }, "ui-cost-ledger: config card dictionaries");
			var controller = createController(ctx.get("connection"));
			injectPageCss();
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-cost-ledger: panel dictionaries");
			var entryRuntime = createEntryRuntime(ctx, function (key) { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } });
			var EntrySwitchComp = makeEntrySwitch(entryRuntime);
			var cardInjected = function () {
				return {
					hooks: { pluginCfg: controller.store },
					savePluginCfg: controller.save,
					resetPluginCfg: controller.reset,
					pageT: entryRuntime.t,
					entryT: entryRuntime.t,
					quotaCall: controller.call,
					quotaListProviders: controller.listProviders
				};
			};
			var EntryCardComp = makeEntryCard(entryRuntime, ConfigCard, EntrySwitchComp);
			var thisPage = makePanelPage(entryRuntime, EntryCardComp, COST_LEDGER_ICON);
			syncSidebarEntry(ctx, entryRuntime, { id: PANEL_ID, order: PANEL_ORDER, ns: PANEL_NS, icon: COST_LEDGER_ICON, menuRow: makeEntryMenuRow(COST_LEDGER_ICON, ctx) });
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-cost-ledger", label: "会话费用账本", order: 55,
				get: function () { var st = entryRuntime.get(); return !!(st && st.ui && st.ui.sidebarEntry === true); },
				subscribe: function (cb) { return entryRuntime.subscribe(cb); },
				load: function () { return entryRuntime.refresh(); },
				set: function (on) { return entryRuntime.save({ sidebarEntry: on === true }); }
			});
			ctx.slots.inject("main", function () {
				return ctx.slots.register({ name: "main", key: PANEL_ID, locale: PANEL_NS, inject: cardInjected }, thisPage);
			});
			ctx.slots.inject("plugins.bundle.config", function () {
				return ctx.slots.register({
					name: "plugins.bundle.config",
					key: PKG,
					locale: NS,
					inject: cardInjected
				}, EntryCardComp);
			});
			// 回合尾简版气泡（缺横幅渲染方时的降级显示；有横幅时该组件恒返回 null）。
			// 槽不存在/更旧 ⇒ try/catch 静默跳过，只留设置卡告警，不崩槽。
			try {
				ctx.slots.inject("conversation.chat.turnTail", function () {
					return ctx.slots.register({
						name: "conversation.chat.turnTail",
						id: "dsh-cost-ledger/fallback",
						inject: function (sessionId) { return { sessionId: String(sessionId || ""), connection: ctx.get("connection") }; }
					}, LedgerFallbackTail);
				});
			} catch (e) {
				try { console.warn("[dsh-cost-ledger] turnTail 降级气泡注册跳过: " + String((e && e.message) || e)); } catch (e2) { /* 忽略 */ }
			}
			// 0.3.0 会话面板分栏（2026-12-14 面板分栏批）：官方右侧会话面板「费用账本」分栏。
			//   只读展示，折叠/排序/隐藏由宿主统一处理；数据面复用回合卡同一 RPC，不新增宿主接触点。
			try {
				var panelSectionT = function (key, params) { try { return ctx.locale.bind(PANEL_NS)(key, params); } catch (e) { return key; } };
				ctx.slots.inject("conversation.session.panel.section", function () {
					return ctx.slots.register({
						name: "conversation.session.panel.section",
						id: "cost-ledger",
						order: 120,
						label: function () { return panelSectionT("panel.title"); }
					}, makePanelSection(ctx, panelSectionT));
				});
			} catch (e) {
				try { console.warn("[dsh-cost-ledger] 会话面板分栏注册跳过: " + String((e && e.message) || e)); } catch (e2) { /* 忽略 */ }
			}
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
