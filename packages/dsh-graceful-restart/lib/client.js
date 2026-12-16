window.__ModuleLoader__.load({
	id: "@ericality/dsh-graceful-restart",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// 插件详情页配置卡：注册 plugins.bundle.config（view page）。
		// 页面负责标题、图标与面包屑；本组件只画表单主体 + 自带保存与恢复默认。
		// 读写走自有 RPC /api/graceful-restart/config/get|set|reset，配置由宿主侧落
		// plugin-data/graceful-restart/settings.json（schemaVersion 1），下一次命令/回合现读生效。

		var NS = "ui-graceful-restart";
		var CHANNEL = "graceful-restart/config";
		var PKG = "@ericality/dsh-graceful-restart";

		var FIELDS = [ { "key": "quietWindowSec", "type": "number", "label": "静默窗口（秒）", "hint": "所有会话空闲后连续静默多少秒才退出，范围 3 到 120。", "default": 10, "min": 3, "max": 120, "step": 1 }, { "key": "timeoutMin", "type": "number", "label": "确认/等待超时（分钟）", "hint": "重启请求发出后多久未选择（或等待结束超时）自动取消，不会自动执行；范围 1 到 120。", "default": 15, "min": 1, "max": 120, "step": 1 }, { "key": "allowAgentTrigger", "type": "boolean", "label": "允许模型工具触发", "hint": "关闭后模型工具不能发起重启；用户 /graceful-restart 命令仍可用。", "default": true }, { "key": "continuationText", "type": "text", "label": "断点续跑文案", "hint": "重启后注入给被中断会话的续跑指令（默认：服务已按计划重启，请从当前进度继续；先核对已完成步骤，不要重复有副作用的操作）。清空并保存可恢复默认。", "default": "服务已按计划重启，请从当前进度继续；先核对已完成步骤，不要重复有副作用的操作。" } ];

		var dict = { "intro": "静默窗口、确认/等待超时、模型工具开关与断点续跑文案；下方另附「优雅安装（P1）」命令说明。确认卡超时会自动取消（不会自动执行），超时时长即本页「确认/等待超时」。保存后下一次排程即按新配置执行；已排程中的重启不因改配置取消。", "save": "保存", "saving": "保存中…", "saved": "✓ 已保存", "reset": "恢复默认", "resetDone": "✓ 已恢复默认", "loadError": "读取失败，请刷新重试", "saveError": "保存失败", "loading": "读取中…", "ready": "改动后点保存生效；下一次命令或回合即按新配置执行。", "on": "开", "off": "关", "installTitle": "优雅安装（P1）", "installBody": "命令：/graceful-install <package> [--target 已装名] [--version 版本] [--rollback 旧包] [--reason 原因]；/graceful-install status 查看进度，/graceful-install cancel 在安全点取消。", "installBody2": "一次性事务：两阶段 hold 停稳请求 → 卸载/安装并验证 → 失败自动回滚或移除新包 → 放行；不新增模型工具，graceful_restart 定义不变；GR 自身升级仍走重启。", "installBody3": "默认超时 drain 120s / 安装 300s / 总 600s；可用 --drain-timeout-ms / --install-timeout-ms / --total-timeout-ms 覆盖，或在 settings.json 配 installEnabled 与三个 install*TimeoutMs。" };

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
			".cfg-install-note{display:flex;flex-direction:column;gap:3px}",
			".cfg-install-note .cfg-install-title{font-weight:650;color:var(--pp-text-primary)}",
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

		function injectCss() {
			try {
				if (!document.getElementById("dsh-cfg-css-graceful-restart")) {
					var st = document.createElement("style");
					st.id = "dsh-cfg-css-graceful-restart";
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
			return {
				store: store,
				refresh: refresh,
				saveUi: function (ui) {
					return call("set", { ui: ui }).then(function (res) {
						if (res.ok && res.value) publish(res.value);
						return res;
					});
				},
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
				else if (f.type === "text") out[f.key] = typeof src[f.key] === "string" && src[f.key] ? src[f.key] : f["default"];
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
				else if (f.type === "text") out[f.key] = typeof draft[f.key] === "string" ? draft[f.key] : String(draft[f.key] == null ? "" : draft[f.key]);
				else out[f.key] = draft[f.key] === "" || draft[f.key] === undefined || draft[f.key] === null ? NaN : Number(draft[f.key]);
			}
			return out;
		}
		function sameDraft(a, b) {
			if (!a || !b) return a === b;
			for (var i = 0; i < FIELDS.length; i++) { if (a[FIELDS[i].key] !== b[FIELDS[i].key]) return false; }
			return true;
		}

		// ---------- 配置卡 ----------
		/* ---------- 横幅链路可用性（2026-12-07 · 任务 #391） ----------
		   改前只判 window.__DSH_NOTICE_CLIENT_VER__（横幅**装没装**）。装了但链路坏（host-compat 端点丢失 /
		   notice-banner store 缺 banner-kit / 服务未起）时卡片永不上屏、提醒恒空 ⇒ 降级方案无意义。
		   现口径：以渲染器发布的 window.__DSH_NOTICE_HEALTH__ 为准 —— ok:false 才判不可用（走文字降级）；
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
					React.createElement("span", { className: "cfg-dep-text", key: "x" }, missing ? " · 重启按钮改用文本确认，/graceful-restart confirm 可继续" : " · 重启按钮改用文本确认，/graceful-restart confirm 可继续（" + bannerReasonText(health) + "）")
				]),
				missing ? React.createElement("details", { className: "cfg-dep-more", key: "d" }, [
					React.createElement("summary", { className: "cfg-dep-summary", key: "s" }, "安装命令"),
					React.createElement("code", { className: "cfg-dep-code", key: "c" }, "dsh plugin add @ericality/dsh-notice-banner")
				]) : null
			]);
		}
		function depNotice() { return React.createElement(DepNotice); }
		function ConfigCard(props) {
			var t = props.t;
			var state = props.usePluginCfg(function (s) { return s; });
			var loaded = !!(state && state.loaded && state.settings);
			var [draft, setDraft] = React.useState(null);
			var [flash, setFlash] = React.useState("");
			var [busy, setBusy] = React.useState(false);
			React.useEffect(function () {
				if (state && state.settings && draft === null) setDraft(toDraft(state.settings));
			}, [state && state.settings, draft]);

			if (props.view === "summary") return null;

			var view = draft || toDraft(state && state.settings);
			var dirty = !!(draft && state && state.settings && !sameDraft(draft, toDraft(state.settings)));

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
				props.savePluginCfg(fromDraft(view)).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						setDraft(null);
						setFlash(t("saved"));
						setTimeout(function () { setFlash(""); }, 2400);
					} else {
						setFlash(t("saveError") + (res && res.error && res.error.message ? "：" + res.error.message : ""));
					}
				});
			}
			function reset() {
				if (busy) return;
				setBusy(true);
				props.resetPluginCfg().then(function (res) {
					setBusy(false);
					if (res && res.ok) { setDraft(null); setFlash(t("resetDone")); setTimeout(function () { setFlash(""); }, 2400); }
					else setFlash(t("saveError") + (res && res.error && res.error.message ? "：" + res.error.message : ""));
				});
			}

			var rows = FIELDS.map(function (f) {
				var isText = f.type === "text";
				var control = isText
					? null
					: f.type === "boolean"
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
						React.createElement("span", { key: "tx" }, view[f.key] === true ? t("on") : t("off"))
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
				return React.createElement("div", { className: "cfg-field", key: f.key }, [
					React.createElement("div", { className: "cfg-head", key: "h" }, [
						React.createElement("span", { className: "cfg-label", key: "l" }, f.label),
						control
					]),
					isText
						? React.createElement("textarea", {
							key: "ta",
							className: "cfg-textarea",
							"data-cfg-field": f.key,
							rows: 3,
							value: view[f.key],
							disabled: busy,
							onChange: function (e) { patch(f.key, e.target.value); }
						})
						: null,
					React.createElement("p", { className: "cfg-hint", key: "p" }, f.hint)
				]);
			});

			var status = null;
			if (state && state.status === "error") {
				status = React.createElement("span", { className: "cfg-status", "data-tone": "error", "data-cfg-status": "error" }, t("loadError"));
			} else if (flash) {
				status = React.createElement("span", { className: "cfg-status", "data-tone": flash === t("saved") || flash === t("resetDone") ? "ok" : "error", "data-cfg-status": "flash" }, flash);
			} else if (!loaded) {
				status = React.createElement("span", { className: "cfg-status", "data-tone": "muted", "data-cfg-status": "loading" }, t("loading"));
			} else {
				status = React.createElement("span", { className: "cfg-status", "data-tone": "muted", "data-cfg-status": "ready" }, t("ready"));
			}

			return React.createElement("div", { className: "cfg-card", "data-cfg-root": PKG }, [
				React.createElement("p", { className: "cfg-intro", key: "intro" }, t("intro")),
				React.createElement("p", { className: "cfg-note", key: "trigger-overlay", "data-gr-trigger-overlay": triggerState.ok === true ? "on" : triggerState.ok === false ? "off" : "pending", "data-tone": triggerState.ok === false ? "warn" : undefined },
					triggerState.ok === true ? "通知条专用文案：已启用（甲-2）——重启续跑消息显示「服务重启 · 断点续跑」" : triggerState.ok === false ? "通知条专用文案：已降级为默认「收到执行请求」（丙） · " + triggerState.reason : "通知条专用文案：等待宿主槽就位…"),
				depNotice(),
				React.createElement("div", { className: "cfg-fields", key: "fields" }, rows),
				React.createElement("div", { className: "cfg-actions", key: "actions" }, [
					status,
					React.createElement("button", {
						key: "reset",
						type: "button",
						className: "cfg-btn",
						"data-cfg-reset": "",
						disabled: !loaded || busy,
						onClick: reset
					}, t("reset")),
					React.createElement("button", {
						key: "save",
						type: "button",
						className: "cfg-btn cfg-btn-primary",
						"data-cfg-save": "",
						disabled: !loaded || busy || !dirty,
						onClick: save
					}, busy ? t("saving") : t("save"))
				]),
				React.createElement("div", { className: "cfg-note cfg-install-note", key: "install-note", "data-gr-install-note": "p1" }, [
					React.createElement("div", { className: "cfg-install-title", key: "t" }, t("installTitle")),
					React.createElement("div", { key: "b1" }, t("installBody")),
					React.createElement("div", { key: "b2" }, t("installBody2")),
					React.createElement("div", { key: "b3" }, t("installBody3"))
				])
			]);
		}

		var PANEL_ID = "graceful-restart";
		var PANEL_ORDER = 70;
		var PANEL_NS = NS + "-panel";
		var PANEL_DICT = {
			zh: { "page.title": "优雅重启", "page.sub": "等全部会话与子 agent 空闲后重启，不打断进行中的回合；并含优雅安装 P1（/graceful-install，说明见下）；本页与插件页本插件配置段同源", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "优雅重启 / 优雅安装" },
			en: { "page.title": "Graceful restart", "page.sub": "Restarts after every session and subagent goes idle; also includes graceful install P1 (/graceful-install, see below); same source as this plugin's config section", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section. Hidden entries move into the sidebar More menu", "entry.menu": "Graceful restart / install" }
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
			"[data-pp-page=\"@ericality/dsh-graceful-restart\"],[data-pp-entry=\"@ericality/dsh-graceful-restart\"],.cfg-card[data-cfg-root=\"@ericality/dsh-graceful-restart\"]{--pp-accent:light-dark(#ad36d8,#d262fe)}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-graceful-restart")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-graceful-restart";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}
		var GRACEFUL_RESTART_ICON_WHALE = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		var GRACEFUL_RESTART_ICON_GLYPH = [
			React.createElement("g", { fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round" }, [React.createElement("path", { d: "M 10.11 7.45 A 4.05 4.05 0 1 1 8.23 2.89" })]),
			React.createElement("path", { d: "M10.35 3.05 7.55 3.9 8.6 0.95z" }),
		];
		function GRACEFUL_RESTART_ICON(props) {
			var size = props && props.size ? props.size : 18;
			return React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#ad36d8,#d262fe)", "aria-hidden": "true" }, [
				React.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: GRACEFUL_RESTART_ICON_WHALE }),
				React.createElement("g", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)" }, GRACEFUL_RESTART_ICON_GLYPH)
			]);
		}
		function EntrySwitch(props) {
			var t = props.t;
			var on = props.on === true;
			return React.createElement("div", { className: "dsh-pp-entry", "data-pp-entry": PKG, "data-on": on ? "1" : "0" }, [
				React.createElement("div", { className: "dsh-pp-entry-main", key: "m" }, [
					React.createElement("div", { className: "dsh-pp-entry-title", key: "t" }, t("entry.label")),
					React.createElement("div", { className: "dsh-pp-entry-desc", key: "d" }, t("entry.desc"))
				]),
				React.createElement("button", {
					key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false",
					"aria-label": t("entry.label"), className: "dsh-pp-sw", "data-pp-switch": "sidebar-entry",
					disabled: props.busy === true, onClick: function () { props.onToggle(!on); }
				})
			]);
		}
		function ConfigCardWithEntry(props) {
			var t = props.entryT || props.t;
			var state = props.usePluginCfg(function (s) { return s; });
			var busyS = React.useState(false);
			var busy = busyS[0], setBusy = busyS[1];
			var on = !!(state && state.settings && state.settings.ui && state.settings.ui.sidebarEntry === true);
			function toggle(next) {
				if (busy) return;
				setBusy(true);
				Promise.resolve(props.savePluginUi({ sidebarEntry: next === true })).then(function () { setBusy(false); }, function () { setBusy(false); });
			}
			return React.createElement(React.Fragment, null, [
				React.createElement(EntrySwitch, { key: "entry", t: t, on: on, busy: busy, onToggle: toggle }),
				React.createElement(ConfigCard, Object.assign({}, props, { key: "card" }))
			]);
		}
		function PanelPage(props) {
			var t = props.pageT || props.t;
			return React.createElement("div", { className: "dsh-pp-page", "data-pp-page": PKG }, [
				React.createElement("div", { className: "dsh-pp-inner", key: "in" }, [
					React.createElement("div", { className: "dsh-pp-head", key: "h" }, [
						React.createElement("span", { className: "dsh-pp-ico", key: "i" }, React.createElement(GRACEFUL_RESTART_ICON, { size: 22 })),
						React.createElement("div", { className: "dsh-pp-headtext", key: "tx" }, [
							React.createElement("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
							React.createElement("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
						])
					]),
					React.createElement("div", { className: "dsh-pp-body", key: "b" }, React.createElement(ConfigCardWithEntry, props))
				])
			]);
		}
		/** 入口显隐同步：开 ⇒ 注册 panellist 行；关 ⇒ 注销侧栏行并在「更多」菜单注入一行（main 常驻）。 */
		function syncSidebarEntry(ctx, opts) {
			var offPanel = null, offMenu = null;
			function apply(state) {
				var on = !!(state && state.loaded && state.settings && state.settings.ui && state.settings.ui.sidebarEntry === true);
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
			ctx.effect(function () { return opts.store.subscribe(function () { apply(opts.store.getSnapshot()); }); }, "ui-graceful-restart: sidebar entry sync");
		}
		/** 「更多」菜单行：点开 ⇒ onOpen(panelId) 切到本插件页。 */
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
					return React.createElement(primitives.MenuItemButton, {
						icon: React.createElement(IconComp, { size: 16 }),
						onSelect: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} }
					}, t("entry.menu"));
				}
				return React.createElement("button", { type: "button", className: "dsh-pp-menu-row", onClick: function () { try { props.onDismiss && props.onDismiss(); } catch (e) {} if (openPanelViaLayout(ctx, props.panelId)) return; try { props.onOpen && props.onOpen(props.panelId); } catch (e) {} } }, [
					React.createElement("span", { key: "i", className: "dsh-pp-ico" }, React.createElement(IconComp, { size: 16 })),
					React.createElement("span", { key: "l" }, t("entry.menu"))
				]);
			};
		}
		// ── 左栏常驻入口与统一页壳结束 ──
		/* ==========================================================================================
		 * 通知条专用文案（甲-2）：按 slots keyed cell 契约覆盖 conversation.chat.node 的 turn-trigger 渲染。
		 * 2026-12-08 计划 p 节：甲-2 为主方案；丙（默认「收到执行请求」）为未适配/出错时的降级兜底，
		 * 降级必须在插件配置卡与 console 如实显示（不静默）。段0 E2 只做了文档契约，运行期由探针3验证。
		 * ========================================================================================== */
		var TRIGGER_NS = "ui-graceful-restart-trigger";
		var continuationTextCache = FIELDS[3] && FIELDS[3]["default"] ? FIELDS[3]["default"] : "";
		var triggerState = { ok: null, reason: "pending" };
		var TRIGGER_CSS = [
			".gr-tt-root{min-width:0;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-turn-trigger-bg,var(--dsw-alias-markdown-code-block));transition:background-color 100ms ease}",
			"@media (hover:hover){.gr-tt-root:hover{background:var(--dsw-alias-turn-trigger-bg-hover,var(--dsw-alias-interactive-bg-hover))}}",
			".gr-tt-header{display:flex;align-items:center;gap:10px;width:100%;padding:12px 16px;border:0;background:none;color:var(--dsw-alias-label-tertiary);transition:color 100ms ease;font:inherit;text-align:left;cursor:pointer}",
			"@media (hover:hover){.gr-tt-header:hover{color:var(--dsw-alias-label-secondary)}}",
			".gr-tt-icon{display:inline-flex;flex:none;color:inherit}",
			".gr-tt-continuation{display:flex;align-items:center;gap:6px;min-width:0;padding:2px 0;color:var(--dsw-alias-label-tertiary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px));overflow-wrap:anywhere}",
			".gr-tt-title{flex:1;min-width:0;overflow-wrap:anywhere;font-size:var(--dsh-content-font-size,14px)}",
			".gr-tt-time{flex:none;margin-left:auto;color:inherit;font:var(--dsw-font-xxs-12)}",
			".gr-tt-chev{flex:none;color:inherit}",
			".gr-tt-open{transform:rotate(180deg)}",
			".gr-tt-body{padding:0 16px 12px 40px}",
			".gr-tt-explain{margin:8px 0;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-12)}",
			".gr-tt-content{max-height:240px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:var(--dsw-font-xxs-12)}",
			".gr-tt-restart .gr-tt-header{color:var(--dsw-alias-label-secondary)}",
			".gr-tt-restart .gr-tt-title{color:var(--dsw-alias-label-primary);font-weight:600}",
			".gr-tt-badge{flex:none;font-size:10.5px;font-weight:700;padding:0 7px;border-radius:8px;line-height:16px;color:#14102e;background:#db88ff}"
		].join("");
		function injectTriggerCss() {
			try {
				if (!document.getElementById("dsh-gr-trigger-css")) {
					var st = document.createElement("style");
					st.id = "dsh-gr-trigger-css";
					st.textContent = TRIGGER_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式失败不影响功能 */ }
		}
		function triggerTextOf(data) {
			try {
				var parts = [];
				var content = data && data.content;
				if (Array.isArray(content)) for (var i = 0; i < content.length; i++) { var b = content[i]; if (b && b.type === "text" && typeof b.text === "string") parts.push(b.text); }
				if (!parts.length && typeof content === "string") parts.push(content);
				return parts.join("\n");
			} catch (e) { return ""; }
		}
		/** 是否为「重启续跑」来源：自有 source.kind，或子会话经 agent-message 投递的续跑正文（与设置文案对撞）。 */
		function isRestartContinuation(data) {
			try {
				var source = data && data.source ? data.source : {};
				var kind = String(source.kind || "");
				if (kind === "restart-continuation") return true;
				if (kind === "agent-message" && continuationTextCache) {
					return triggerTextOf(data).indexOf(continuationTextCache) >= 0;
				}
				return false;
			} catch (e) { return false; }
		}
		var triggerPrim = null;
		try { triggerPrim = require("@deepseek-ai/dsh-client-ui-primitives"); } catch (e) { triggerPrim = null; }
		function triggerIcon(name) {
			var map = { continue: "IconPlayOutlineRegular", request: "IconContextInjectionOutlineRegular", goal: "IconGoalOutlineRegular", agent: "IconPaperPlaneOutlineRegular", team: "IconAgentPresetOutlineRegular", subagent: "IconUsersOutlineRegular", webhook: "IconGlobeOutlineRegular", github: "IconBranchOutlineRegular", schedule: "IconClockOutlineRegular", job: "IconQueueOutlineRegular", plugin: "IconCordisPluginOutlineRegular" };
			var compName = map[name] || map.request;
			if (triggerPrim && triggerPrim[compName]) return React.createElement(triggerPrim[compName], { size: 14 });
			return React.createElement("span", { style: { fontSize: 12, lineHeight: 1 } }, name === "continue" ? "↻" : "•");
		}
		var TRIGGER_CHEV = (function () {
			if (triggerPrim && triggerPrim.IconChevronDownOutlineRegular) return triggerPrim.IconChevronDownOutlineRegular;
			return function () { return React.createElement("span", { style: { fontSize: 10 } }, "▾"); };
		})();
		function triggerDetails(kind, source, data) {
			if (isRestartContinuation(data)) return { title: "t.restart", icon: "continue", restart: true };
			switch (kind) {
			case "retry":
				if (!triggerTextOf(data)) return { title: "t.continuation", icon: "continue", compact: true };
				return { title: "t.request", icon: "request" };
			case "goal": return { title: "t.goal", icon: "goal" };
			case "agent-message": return { title: "t.agent", icon: "agent" };
			case "team-message": return { title: "t.team", icon: "team" };
			case "subagent-settled": {
				var r = String(source.stopReason || "");
				var key = r === "completed" ? "t.subagent.completed" : r === "aborted" ? "t.subagent.aborted" : r === "error" ? "t.subagent.error" : r === "max-tokens" ? "t.subagent.maxTokens" : r === "refusal" ? "t.subagent.refusal" : r ? "t.subagent.unknown" : "t.subagent";
				return { title: key, icon: "subagent" };
			}
			case "webhook": return { title: source.provider === "github" ? "t.github" : "t.webhook", icon: source.provider === "github" ? "webhook" : "webhook" };
			case "schedule": return { title: "t.schedule", icon: "schedule" };
			case "tool-jobs": return { title: "t.job", icon: "job" };
			case "cordis-host-runner": return { title: "t.plugin", icon: "plugin" };
			default: return { title: "t.request", icon: "request" };
			}
		}
		/** keyed 覆盖层：对其它来源逐字复刻宿主触发条（保证不破坏既有渲染），只对续跑来源换成专用文案。 */
		function TurnTriggerOverlay(props) {
			var t = props.t || function (k) { return k; };
			var node = props.node || {};
			var data = node.data || {};
			var source = data.source || {};
			var details = triggerDetails(String(source.kind || ""), source, data);
			var openState = React.useState(false);
			var open = openState[0], setOpen = openState[1];
			if (details.compact) {
				return React.createElement("div", { className: "gr-tt-continuation", "data-gr-trigger": "compact" },
					React.createElement("span", { className: "gr-tt-icon" }, triggerIcon(details.icon)),
					React.createElement("span", null, t(details.title)));
			}
			var date = new Date(typeof data.time === "number" ? data.time : Date.now());
			var hh = String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
			var bodyId = "gr-tt-body-" + String(node.key || Math.random());
			return React.createElement("section", { className: "gr-tt-root" + (details.restart ? " gr-tt-restart" : ""), "data-turn-trigger": "", "data-gr-trigger": details.restart ? "restart" : "native" },
				React.createElement("button", { className: "gr-tt-header", type: "button", "aria-expanded": open, "aria-controls": bodyId, onClick: function () { setOpen(!open); } },
					React.createElement("span", { className: "gr-tt-icon" }, triggerIcon(details.icon)),
					React.createElement("span", { className: "gr-tt-title" }, t(details.title)),
					details.restart ? React.createElement("span", { className: "gr-tt-badge" }, "断点续跑") : null,
					React.createElement("time", { className: "gr-tt-time", dateTime: date.toISOString() }, hh),
					React.createElement(TRIGGER_CHEV, { size: 12, className: open ? "gr-tt-open" : "gr-tt-chev" })),
				open ? React.createElement("div", { id: bodyId, className: "gr-tt-body" },
					React.createElement("p", { className: "gr-tt-explain" }, t("t.explanation")),
					React.createElement("div", { className: "gr-tt-content" }, triggerTextOf(data))) : null);
		}
		/** 注册覆盖层；失败/未适配 ⇒ 如实置降级态（丙），配置卡与 console 可查。 */
		function registerTriggerOverlay(ctx, controller) {
			injectTriggerCss();
			try {
				var snap = controller.store.getSnapshot && controller.store.getSnapshot();
				if (snap && snap.settings && typeof snap.settings.continuationText === "string" && snap.settings.continuationText) continuationTextCache = snap.settings.continuationText;
				if (controller.store.subscribe) controller.store.subscribe(function () {
					try { var s2 = controller.store.getSnapshot(); if (s2 && s2.settings && typeof s2.settings.continuationText === "string" && s2.settings.continuationText) continuationTextCache = s2.settings.continuationText; } catch (e2) { /* ignore */ }
				});
			} catch (e0) { /* 配置缓存失败 ⇒ 仍可用自有 source.kind 判定 */ }
			try {
				if (!ctx.slots || typeof ctx.slots.inject !== "function") { triggerState = { ok: false, reason: "slots 不可用（宿主未提供 slots 服务）" }; return; }
				ctx.slots.inject("conversation.chat.node", function () {
					try {
						var disposer = ctx.slots.register({ name: "conversation.chat.node", key: "turn-trigger", locale: TRIGGER_NS, priority: -1 }, TurnTriggerOverlay);
						triggerState = { ok: true, reason: "" };
						return disposer;
					} catch (eReg) {
						triggerState = { ok: false, reason: "注册失败：" + String((eReg && eReg.message) || eReg) };
						try { console.warn("[dsh-graceful-restart] 通知条专用文案降级为默认（丙）: " + triggerState.reason); } catch (e1) { /* ignore */ }
						return function () {};
					}
				});
			} catch (e) {
				triggerState = { ok: false, reason: "注入失败：" + String((e && e.message) || e) };
				try { console.warn("[dsh-graceful-restart] 通知条专用文案降级为默认（丙）: " + triggerState.reason); } catch (e1) { /* ignore */ }
			}
		}
		var TRIGGER_DICT = {
			zh: {
				"t.restart": "服务重启 · 断点续跑", "t.request": "收到执行请求", "t.goal": "继续执行目标",
				"t.agent": "收到任务消息", "t.team": "收到团队消息", "t.subagent": "子任务状态更新",
				"t.subagent.completed": "子智能体已完成任务", "t.subagent.aborted": "子智能体任务已停止",
				"t.subagent.error": "子智能体执行失败", "t.subagent.maxTokens": "子智能体已达 token 上限",
				"t.subagent.refusal": "子智能体拒绝执行", "t.subagent.unknown": "子智能体异常结束",
				"github": "收到 GitHub 事件", "t.webhook": "收到外部事件", "t.schedule": "自动化任务",
				"t.job": "后台任务状态更新", "t.plugin": "插件状态更新",
				"t.explanation": "这条通知触发了本轮回复。", "t.continuation": "已继续执行"
			},
			en: {
				"t.restart": "Service restarted · resumed", "t.request": "Execution requested", "t.goal": "Continuing goal",
				"t.agent": "Task message received", "t.team": "Team message received", "t.subagent": "Subtask status updated",
				"t.subagent.completed": "Subagent run completed", "t.subagent.aborted": "Subagent run stopped",
				"t.subagent.error": "Subagent run failed", "t.subagent.maxTokens": "Subagent reached the token limit",
				"t.subagent.refusal": "Subagent declined the task", "t.subagent.unknown": "Subagent run ended unexpectedly",
				"github": "GitHub event received", "t.webhook": "External event received", "t.schedule": "Scheduled task",
				"t.job": "Background task status", "t.plugin": "Plugin status update",
				"t.explanation": "This notice started this reply.", "t.continuation": "Resumed"
			}
		};

		// ---------- Desktop 手动重启：全局等待退出遮罩（shell.overlay，不可忽略） ----------
		var OVERLAY_NS = NS + "-manual-restart";
		var OVERLAY_DICT = {
			zh: {
				"title": "已停稳，等待退出重开",
				"desc": "所有会话已暂停，续跑清单已保存。请完全退出 DeepSeek Harness 后重新打开，重启后会自动继续。",
				"win": "请从系统托盘右键菜单点击「退出 DeepSeek Harness」；只关闭窗口不算退出。",
				"mac": "请使用菜单栏「退出 DeepSeek Harness」或 ⌘Q 完全退出，再重新打开应用。",
				"other": "请完全退出 DeepSeek Harness，再重新打开应用。",
				"instructionLabel": "退出方法：",
				"cancel": "取消重启准备",
				"cancelling": "正在取消…",
				"cancelError": "取消失败，请重试，或直接完全退出应用。",
				"reasonPrefix": "原因：",
				"savedRows": "已保存续跑清单的会话数：",
				"pendingQuestions": "重启后原样重问的提问数：",
				"stuckNote": "此提示不能在页内关闭、按 Esc 或点击遮罩忽略；退出应用后重新打开即恢复。"
			},
			en: {
				"title": "Stopped and waiting for you to reopen",
				"desc": "All sessions are paused and the continuation list is saved. Fully quit DeepSeek Harness, then open it again; work will continue automatically after the restart.",
				"win": "Use the system tray menu and choose \"Exit DeepSeek Harness\"; closing the window is not enough.",
				"mac": "Choose \"Quit DeepSeek Harness\" from the menu bar, or press ⌘Q, then open the app again.",
				"other": "Fully quit DeepSeek Harness, then open it again.",
				"instructionLabel": "How to quit:",
				"cancel": "Cancel restart preparation",
				"cancelling": "Cancelling…",
				"cancelError": "Could not cancel. Retry, or fully quit the app.",
				"reasonPrefix": "Reason: ",
				"savedRows": "Sessions saved for continuation: ",
				"pendingQuestions": "Questions to ask again after restart: ",
				"stuckNote": "This prompt cannot be dismissed in the page, with Esc, or by clicking the backdrop. Quit the app and open it again to resume."
			}
		};
		var OVERLAY_CSS = [
			".gr-await-root{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;font:inherit}",
			".gr-await-backdrop{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.45));backdrop-filter:var(--dsw-mask-blur,blur(6px));-webkit-backdrop-filter:var(--dsw-mask-blur,blur(6px))}",
			".gr-await-dialog{position:relative;width:min(560px,100%);max-height:calc(100vh - 40px);overflow:auto;box-sizing:border-box;padding:22px;border-radius:16px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-primary);box-shadow:0 18px 50px rgba(0,0,0,.35)}",
			".gr-await-eyebrow{font-size:11px;line-height:16px;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary);margin-bottom:6px}",
			".gr-await-title{margin:0 0 8px;font-size:18px;line-height:26px;font-weight:600}",
			".gr-await-desc{margin:0 0 14px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}",
			".gr-await-meta-box{margin:0 0 12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#f7f7f8) 72%,transparent);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}",
			".gr-await-meta{white-space:pre-wrap;word-break:break-word}",
			".gr-await-instruction{margin:0 0 12px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#f7f7f8) 82%,transparent);font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}",
			".gr-await-instruction-label{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin-bottom:4px}",
			".gr-await-error{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary)}",
			".gr-await-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}",
			".gr-await-btn{height:34px;padding:0 16px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}",
			".gr-await-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}",
			".gr-await-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}",
			".gr-await-btn:disabled{opacity:.6;cursor:default}",
			".gr-await-foot{margin:12px 0 0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}"
		].join("");
		function injectOverlayCss() {
			try {
				if (!document.getElementById("dsh-gr-await-css")) {
					var st = document.createElement("style");
					st.id = "dsh-gr-await-css";
					st.textContent = OVERLAY_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式失败不影响功能 */ }
		}
		function createStatusController(connection) {
			var store = createSnapshotStore({ loaded: false, ok: false, value: null, error: "" });
			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return Promise.resolve(rpc.call("/api", "graceful-restart/" + endpoint, payload || {})).then(function (result) {
					if (result && typeof result === "object") return result;
					return { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}, function (err) {
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			function refresh() {
				return call("status", {}).then(function (res) {
					if (res && res.ok === true) store.set({ loaded: true, ok: true, value: res.value || null, error: "" });
					else store.set({ loaded: true, ok: false, value: null, error: (res && res.error && res.error.message) || "status unavailable" });
					return res;
				});
			}
			var timer = null;
			var visibilityHandler = null;
			function tick() {
				try { if (typeof document !== "undefined" && document.visibilityState === "hidden") return; } catch (e) { /* ignore */ }
				void refresh();
			}
			function start() {
				if (timer) return;
				tick();
				timer = setInterval(tick, 1500);
				try {
					visibilityHandler = function () { if (document.visibilityState === "visible") tick(); };
					document.addEventListener("visibilitychange", visibilityHandler);
				} catch (e) { /* ignore */ }
			}
			function stop() {
				if (timer) { clearInterval(timer); timer = null; }
				try { if (visibilityHandler) document.removeEventListener("visibilitychange", visibilityHandler); } catch (e) { /* ignore */ }
				visibilityHandler = null;
			}
			function cancel() {
				return call("cancel", {}).then(function (res) {
					return refresh().then(function () { return res; });
				});
			}
			return { store: store, refresh: refresh, start: start, stop: stop, cancel: cancel };
		}
		var ReactDOM = null;
		try { ReactDOM = require("react-dom"); } catch (e) { ReactDOM = null; }
		function portalToBody(node) {
			try {
				if (ReactDOM && typeof ReactDOM.createPortal === "function" && typeof document !== "undefined" && document.body) {
					return ReactDOM.createPortal(node, document.body);
				}
			} catch (e) { /* ignore */ }
			return node;
		}
		function AwaitingRestartOverlay(props) {
			var t = props.t || function (k) { return k; };
			var st = typeof props.useRestartStatus === "function" ? props.useRestartStatus(function (s) { return s; }) : null;
			var value = st && st.ok ? st.value : null;
			var active = !!(value && value.phase === "awaiting-restart");
			var busyState = React.useState(false);
			var busy = busyState[0], setBusy = busyState[1];
			var errorState = React.useState("");
			var error = errorState[0], setError = errorState[1];
			var dialogRef = React.useRef(null);
			React.useEffect(function () {
				if (!active) return undefined;
				var dialog = dialogRef.current;
				var previous = typeof document !== "undefined" ? document.activeElement : null;
				function focusables() {
					if (!dialog) return [];
					var list = dialog.querySelectorAll("button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])");
					var out = [];
					for (var i = 0; i < list.length; i++) {
						try { if (list[i].getClientRects().length > 0) out.push(list[i]); } catch (e0) { out.push(list[i]); }
					}
					return out;
				}
				function onKeyDown(e) {
					if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return; }
					if (e.key !== "Tab") return;
					var items = focusables();
					if (!items.length) { e.preventDefault(); return; }
					var first = items[0], last = items[items.length - 1];
					if (e.shiftKey) {
						if (document.activeElement === first || !dialog || !dialog.contains(document.activeElement)) { e.preventDefault(); try { last.focus(); } catch (e1) { /* ignore */ } }
					} else if (document.activeElement === last || !dialog || !dialog.contains(document.activeElement)) {
						e.preventDefault(); try { first.focus(); } catch (e2) { /* ignore */ }
					}
				}
				document.addEventListener("keydown", onKeyDown, true);
				try {
					var initial = dialog && dialog.querySelector("[data-gr-await-focus]");
					(initial || dialog || {}).focus?.();
				} catch (e3) { /* ignore */ }
				return function () {
					try { document.removeEventListener("keydown", onKeyDown, true); } catch (e4) { /* ignore */ }
					try { if (previous && previous.focus) previous.focus(); } catch (e5) { /* ignore */ }
				};
			}, [active]);
			function onCancel() {
				if (busy) return;
				setBusy(true);
				setError("");
				var pending = props.cancelRestart ? props.cancelRestart() : Promise.resolve({ ok: false, error: { message: t("cancelError") } });
				Promise.resolve(pending).then(function (res) {
					setBusy(false);
					if (!res || res.ok !== true) setError((res && res.error && res.error.message) || t("cancelError"));
					else if (props.refreshRestartStatus) { try { void props.refreshRestartStatus(); } catch (e6) { /* ignore */ } }
				}, function (err) {
					setBusy(false);
					setError(String((err && err.message) || err) || t("cancelError"));
				});
			}
			if (!active) return null;
			var platform = value.platform || (typeof navigator !== "undefined" && /Mac/i.test(String(navigator.platform || "")) ? "darwin" : "win32");
			var instruction = platform === "darwin" ? t("mac") : (platform === "win32" ? t("win") : t("other"));
			var rows = [];
			if (value.reason) rows.push(React.createElement("div", { className: "gr-await-meta", key: "reason" }, t("reasonPrefix") + String(value.reason)));
			if (Number.isInteger(value.resumeCount) && value.resumeCount > 0) rows.push(React.createElement("div", { className: "gr-await-meta", key: "rows" }, t("savedRows") + String(value.resumeCount)));
			if (Number.isInteger(value.pendingQuestionCount) && value.pendingQuestionCount > 0) rows.push(React.createElement("div", { className: "gr-await-meta", key: "questions" }, t("pendingQuestions") + String(value.pendingQuestionCount)));
			var dialog = React.createElement("div", { className: "gr-await-root", "data-gr-await-overlay": "", key: "gr-await-root" },
				React.createElement("div", { className: "gr-await-backdrop", "aria-hidden": "true" }),
				React.createElement("div", { ref: dialogRef, className: "gr-await-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "gr-await-title", tabIndex: -1 },
					React.createElement("div", { className: "gr-await-eyebrow" }, "DeepSeek Harness"),
					React.createElement("h2", { id: "gr-await-title", className: "gr-await-title" }, t("title")),
					React.createElement("p", { className: "gr-await-desc" }, t("desc")),
					rows.length ? React.createElement("div", { className: "gr-await-meta-box" }, rows) : null,
					React.createElement("div", { className: "gr-await-instruction" },
						React.createElement("div", { className: "gr-await-instruction-label" }, t("instructionLabel")),
						React.createElement("div", null, instruction)
					),
					error ? React.createElement("p", { className: "gr-await-error", role: "alert" }, error) : null,
					React.createElement("div", { className: "gr-await-actions" },
						React.createElement("button", { type: "button", className: "gr-await-btn", "data-gr-await-focus": "", disabled: busy, onClick: onCancel }, busy ? t("cancelling") : t("cancel"))
					),
					React.createElement("p", { className: "gr-await-foot" }, t("stuckNote"))
				)
			);
			return portalToBody(dialog);
		}
		// ---------- 注册 ----------
		var inject = ["slots", "locale", "connection", "layout"];

		/* v0.4.18（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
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
			injectPageCss();
			ctx.effect(function () { return ctx.locale.register(NS, { zh: dict, en: dict }); }, "ui-graceful-restart: config card dictionaries");
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, { zh: Object.assign({}, dict, PANEL_DICT.zh), en: Object.assign({}, dict, PANEL_DICT.en) }); }, "ui-graceful-restart: panel dictionaries");
			ctx.effect(function () { return ctx.locale.register(TRIGGER_NS, TRIGGER_DICT); }, "ui-graceful-restart: trigger overlay dictionaries");
			ctx.effect(function () { return ctx.locale.register(OVERLAY_NS, OVERLAY_DICT); }, "ui-graceful-restart: manual restart dictionaries");
			injectOverlayCss();
			var controller = createController(ctx.get("connection"));
			registerTriggerOverlay(ctx, controller);
			var desktopBridge = false;
			try { desktopBridge = typeof window !== "undefined" && !!window.dshDesktop && typeof window.dshDesktop.deviceInfo === "function"; } catch (e0) { desktopBridge = false; }
			if (desktopBridge) {
				var statusController = createStatusController(ctx.get("connection"));
				ctx.effect(function () { statusController.start(); return function () { statusController.stop(); }; }, "ui-graceful-restart: manual restart status poll");
				try {
					ctx.slots.inject("shell.overlay", function () {
						return ctx.slots.register({
							name: "shell.overlay", id: "graceful-restart.awaiting", locale: OVERLAY_NS,
							inject: function () {
								return { hooks: { restartStatus: statusController.store }, cancelRestart: statusController.cancel, refreshRestartStatus: statusController.refresh };
							}
						}, AwaitingRestartOverlay);
					});
				} catch (eReg) {
					try { console.warn("[dsh-graceful-restart] 全局重启遮罩注册失败: " + String((eReg && eReg.message) || eReg)); } catch (e2) { /* ignore */ }
				}
			}
			var tPage = function (key) { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } };
			var cardInjected = function () {
				return {
					hooks: { pluginCfg: controller.store },
					savePluginCfg: controller.save,
					resetPluginCfg: controller.reset,
					savePluginUi: controller.saveUi,
					pageT: tPage,
					entryT: tPage
				};
			};
			syncSidebarEntry(ctx, { id: PANEL_ID, order: PANEL_ORDER, ns: PANEL_NS, store: controller.store, icon: GRACEFUL_RESTART_ICON, menuRow: makeEntryMenuRow(GRACEFUL_RESTART_ICON, ctx), t: tPage });
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-graceful-restart", label: "优雅重启", order: 70,
				get: function () { var st = controller.store.getSnapshot(); return st && st.loaded === true ? !!(st && st.settings && st.settings.ui && st.settings.ui.sidebarEntry === true) : undefined; },
				subscribe: function (cb) { return controller.store.subscribe(cb); },
				load: function () { return controller.refresh(); },
				set: function (on) { return controller.saveUi({ sidebarEntry: on === true }); }
			});
			ctx.slots.inject("main", function () {
				return ctx.slots.register({ name: "main", key: PANEL_ID, locale: PANEL_NS, inject: cardInjected }, PanelPage);
			});
			ctx.slots.inject("plugins.bundle.config", function () {
				return ctx.slots.register({
					name: "plugins.bundle.config",
					key: PKG,
					locale: NS,
					inject: cardInjected
				}, ConfigCardWithEntry);
			});
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
