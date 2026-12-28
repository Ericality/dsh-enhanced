window.__ModuleLoader__.load({
	id: "@ericality/dsh-graceful-restart",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// 0.7.2（dsh 0.4 适配）：插件详情页配置卡下线 —— 不再注册 plugins.bundle.config；
		// 配置表单只由左侧栏「优雅重启」页（sidebar.panellist + main）承载，入口开关留在页内。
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
			/* 本包 owner 区（必须在内核标记段外；2026-12-21 0.6.0 从标记段内移出，修内核门禁）： */
			".cfg-install-note{display:flex;flex-direction:column;gap:3px}",
			".cfg-install-note .cfg-install-title{font-weight:650;color:var(--pp-text-primary)}"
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
					React.createElement("span", { className: "cfg-dep-text", key: "x" }, missing ? " · 会话内已启用简版回退横幅；/graceful-restart confirm 仍可继续" : " · 会话内已启用简版回退横幅；/graceful-restart confirm 仍可继续（" + bannerReasonText(health) + "）")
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
			zh: { "page.title": "优雅重启", "page.sub": "等全部会话与子 agent 空闲后重启，不打断进行中的回合；并含优雅安装 P1（/graceful-install，说明见下）", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，入口收进左侧栏「更多」菜单，可从那里重新打开", "entry.menu": "优雅重启 / 优雅安装" },
			en: { "page.title": "Graceful restart", "page.sub": "Restarts after every session and subagent goes idle; also includes graceful install P1 (/graceful-install, see below)", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry and moves it into the sidebar More menu; reopen it there", "entry.menu": "Graceful restart / install" }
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
		// 0.7.2：图标表对齐 0.4 宿主 TurnTriggerNodeView.TRIGGER_ICONS（team/subagent→Agents、job→Terminal、github→Branch、webhook→Globe）。
		var TRIGGER_ICON_MAP = { continue: "IconPlayOutlineRegular", request: "IconContextInjectionOutlineRegular", goal: "IconGoalOutlineRegular", agent: "IconPaperPlaneOutlineRegular", team: "IconAgentsOutlineRegular", subagent: "IconAgentsOutlineRegular", webhook: "IconGlobeOutlineRegular", github: "IconBranchOutlineRegular", schedule: "IconClockOutlineRegular", job: "IconTerminalOutlineRegular", plugin: "IconCordisPluginOutlineRegular" };
		function triggerIconName(name) { return TRIGGER_ICON_MAP[name] || TRIGGER_ICON_MAP.request; }
		function triggerIcon(name) {
			var compName = triggerIconName(name);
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
			case "webhook": return { title: source.provider === "github" ? "t.github" : "t.webhook", icon: source.provider === "github" ? "github" : "webhook" };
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
				return React.createElement("div", { className: "gr-tt-continuation", "data-gr-trigger": "compact", "data-generation-continuation": "" },
					React.createElement("span", { className: "gr-tt-icon" }, triggerIcon(details.icon)),
					React.createElement("span", null, t(details.title)));
			}
			var date = new Date(typeof data.time === "number" ? data.time : Date.now());
			var now = new Date();
			var hh = String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
			// 与宿主 formatMessageClock 同口径：同日 HH:mm；跨日补日期（GR 无 clock 字典，取中性 ISO 日期）。
			var sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
			var timeText = sameDay ? hh : (date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0") + " " + hh);
			var bodyId = "gr-tt-body-" + String(node.key || Math.random());
			return React.createElement("section", { className: "gr-tt-root" + (details.restart ? " gr-tt-restart" : ""), "data-turn-trigger": "", "data-gr-trigger": details.restart ? "restart" : "native" },
				React.createElement("button", { className: "gr-tt-header", type: "button", "aria-expanded": open, "aria-controls": bodyId, onClick: function () { setOpen(!open); } },
					React.createElement("span", { className: "gr-tt-icon" }, triggerIcon(details.icon)),
					React.createElement("span", { className: "gr-tt-title" }, t(details.title)),
					details.restart ? React.createElement("span", { className: "gr-tt-badge" }, "断点续跑") : null,
					React.createElement("time", { className: "gr-tt-time", dateTime: date.toISOString() }, timeText),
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
				"t.github": "收到 GitHub 事件", "t.webhook": "收到外部事件", "t.schedule": "自动化任务",
				"t.job": "后台任务状态更新", "t.plugin": "插件状态更新",
				"t.explanation": "这条通知触发了本轮回复。", "t.continuation": "已请求继续生成"
			},
			en: {
				"t.restart": "Service restarted · resumed", "t.request": "Execution requested", "t.goal": "Continuing goal",
				"t.agent": "Task message received", "t.team": "Team message received", "t.subagent": "Subtask status updated",
				"t.subagent.completed": "Subagent run completed", "t.subagent.aborted": "Subagent run stopped",
				"t.subagent.error": "Subagent run failed", "t.subagent.maxTokens": "Subagent reached the token limit",
				"t.subagent.refusal": "Subagent declined the task", "t.subagent.unknown": "Subagent run ended unexpectedly",
				"t.github": "GitHub event received", "t.webhook": "External event received", "t.schedule": "Automation task",
				"t.job": "Background task updated", "t.plugin": "Plugin status updated",
				"t.explanation": "This notification triggered this response.", "t.continuation": "Requested to continue generation"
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
		// ---------- 0.6.0 会话内简版回退横幅（notice-banner 缺席/不可用时的自绘 56px 紧凑横幅） ----------
		var FB_NS = NS + "-fallback";
		var FB_DICT = {
			zh: {
				"name": "优雅重启",
				"field.title": "标题", "field.reason": "原因", "field.status": "状态",
				"title.confirm": "优雅重启 · 待确认",
				"title.confirm-force": "优雅重启 · 待确认强制重启",
				"title.scheduled": "优雅重启 · 已排程",
				"title.ready": "优雅重启 · 等待结束",
				"title.observing": "优雅重启 · 等待结束",
				"title.draining": "优雅重启 · 正在停稳",
				"title.awaiting-restart": "优雅重启 · 等待退出重开",
				"title.exiting": "优雅重启 · 正在重启",
				"title.cancelled": "优雅重启 · 已取消",
				"title.timedout": "优雅重启 · 已超时自动取消",
				"title.error": "优雅重启 · 退出失败",
				"title.invalid": "优雅重启 · 已失效",
				"badge.confirm": "待确认", "badge.confirm-force": "强制确认",
				"badge.scheduled": "等待重启", "badge.ready": "等待重启", "badge.observing": "等待重启",
				"badge.draining": "正在停稳", "badge.awaiting-restart": "等待重开",
				"badge.exiting": "正在重启", "badge.cancelled": "已取消", "badge.timedout": "已超时",
				"badge.error": "退出失败", "badge.invalid": "已失效",
				"status.confirm": "请选择重启方式（未选择不会自动重启）",
				"status.confirm-force": "强制重启待确认（不确认不会执行）",
				"status.scheduled": "等待所有会话/子agent空闲…",
				"status.ready": "环境已空闲，等待确认",
				"status.observing": "已确认，正在等待环境静默",
				"status.draining": "正在停稳并重启…",
				"status.awaiting-restart": "已停稳；请完全退出 DeepSeek Harness 后重新打开应用（只关窗口不算退出）",
				"status.exiting": "正在优雅重启…",
				"status.cancelled": "已取消",
				"status.timedout": "已超时自动取消（未选择；超时不会自动执行）",
				"status.error": "退出失败（appExit 不可用），请手动重启",
				"status.invalid": "已失效（容器已重启，排程作废）",
				"desc.confirm": "取消＝放弃本次重启；确认（等待重启）＝等所有会话与后台任务自然结束再重启，不打断回合；立即重启＝打断活跃的阻塞等待与后台 bash 作业并保留状态，其余会话停在请求边界后重启。超时自动取消、不会自动执行；超时时长可在优雅重启插件设置里配置。",
				"desc.confirm-force": "确认（执行强制重启）＝立即停在请求边界并打断活跃等待与后台作业，重启后从断点续跑；选择等待重启＝改为等所有会话与后台任务自然结束后再重启；取消＝放弃本次重启。不确认不会执行、超时自动取消。",
				"desc.scheduled": "正常重启进行中：等所有会话与后台任务自然结束后再重启，不打断回合；也可立即重启（强制，打断活跃等待与后台作业并保留状态，重启后从断点续跑）。",
				"desc.ready": "正常重启进行中：等所有会话与后台任务自然结束后再重启，不打断回合；也可立即重启（强制）。",
				"desc.observing": "正常重启进行中：静默窗口通过后自动重启，不打断回合；也可立即重启（强制，打断活跃等待与后台作业并保留状态）。",
				"desc.draining": "新请求已停在请求边界；重启后按清单有序恢复，被中断的会话从断点续跑。",
				"desc.awaiting-restart": "已停稳并保存恢复清单；请完全退出 DeepSeek Harness 后重新打开应用（只关窗口不算退出），重启后按清单从断点续跑。",
				"desc.exiting": "正在优雅重启；界面会短暂断开（约 10–30 秒）后自动恢复。",
				"desc.cancelled": "没有执行重启；被停稳打断的回合会收到「重启已取消」续跑消息。",
				"desc.timedout": "重启确认只有在明确选择后才会执行；超时仅自动取消。超时时长可在优雅重启插件的设置卡里配置（1 到 120 分钟）。",
				"desc.error": "宿主未能自动退出；请手动重启容器或应用。",
				"desc.invalid": "该排程在重启前未执行，已随进程重启作废；如仍需重启请重新发起。",
				"jobs.summary": "立即重启将打断 {total} 个运行中作业（attached {attached} / detached {detached}）；选择等待重启会等其自然结束。",
				"jobs.item": "[{mode}] {kind} {id}{label}（{status}{owner}）",
				"jobs.label": "：{label}", "jobs.owner": "；会话 {id}",
				"jobs.more": "另有 {rest} 个作业未列出",
				"facts.confirm": "请选择重启方式 · 未选择不会重启 · 剩余 {time} 自动取消",
				"facts.confirm-force": "强制重启待确认 · 不确认不执行 · 剩余 {time} 自动取消",
				"facts.scheduled": "等待所有会话空闲 · {n} 个会话活跃 · 剩余 {time}",
				"facts.scheduledNoCount": "等待所有会话空闲 · 剩余 {time}",
				"facts.ready": "环境已空闲 · 剩余 {time} 自动取消",
				"facts.observing": "已确认，等待静默窗口 · {sec}s 后自动重启",
				"facts.observingWait": "已确认，等待所有会话空闲",
				"facts.observingDone": "静默窗口已到 · 正在进入重启",
				"facts.draining": "正在停稳 · 已拦截 {held} 个请求 · 后台作业 {jobs}",
				"facts.awaiting-restart": "已停稳 · 待续跑 {n} 个会话 · 等待完全退出重开",
				"facts.exiting": "正在优雅重启…（界面可能短暂断开）",
				"facts.cancelled": "已取消，没有执行重启",
				"facts.timedout": "已超时自动取消（未选择；超时不会自动执行）",
				"facts.error": "退出失败（appExit 不可用），请手动重启",
				"facts.invalid": "已失效（进程已重启，排程作废）",
				"when.remain": "剩余 {time}", "when.quiet": "{sec}s", "when.restarting": "重启中…", "when.waiting": "等待中",
				"act.cancel": "取消", "act.wait": "确认（等待重启）", "act.waitForce": "选择等待重启",
				"act.force": "立即重启", "act.forceConfirm": "确认（执行强制重启）",
				"note": "文本兜底命令仍可用：/graceful-restart confirm | force | cancel",
				"msg.cancelled": "已取消重启排程",
				"msg.wait": "已确认：等所有会话与后台任务自然结束后再重启…",
				"msg.waitForce": "已改为等待重启：等所有会话与后台任务自然结束后再重启…",
				"msg.force": "正在停稳：新请求停在请求边界，随后退出重启…",
				"act.error": "操作失败，请重试或使用 /graceful-restart cancel"
			},
			en: {
				"name": "Graceful restart",
				"field.title": "Title", "field.reason": "Reason", "field.status": "Status",
				"title.confirm": "Graceful restart · Needs confirmation",
				"title.confirm-force": "Graceful restart · Force confirmation",
				"title.scheduled": "Graceful restart · Scheduled",
				"title.ready": "Graceful restart · Waiting",
				"title.observing": "Graceful restart · Waiting",
				"title.draining": "Graceful restart · Draining",
				"title.awaiting-restart": "Graceful restart · Ready to relaunch",
				"title.exiting": "Graceful restart · Restarting",
				"title.cancelled": "Graceful restart · Cancelled",
				"title.timedout": "Graceful restart · Timed out",
				"title.error": "Graceful restart · Exit failed",
				"title.invalid": "Graceful restart · Expired",
				"badge.confirm": "Confirm", "badge.confirm-force": "Force confirm",
				"badge.scheduled": "Waiting", "badge.ready": "Waiting", "badge.observing": "Waiting",
				"badge.draining": "Draining", "badge.awaiting-restart": "Relaunch",
				"badge.exiting": "Restarting", "badge.cancelled": "Cancelled", "badge.timedout": "Timed out",
				"badge.error": "Exit failed", "badge.invalid": "Expired",
				"status.confirm": "Choose how to restart (nothing runs without your choice)",
				"status.confirm-force": "Force restart needs confirmation (nothing runs without it)",
				"status.scheduled": "Waiting for all sessions/subagents to become idle…",
				"status.ready": "All idle; waiting for confirmation",
				"status.observing": "Confirmed; waiting for the environment to go quiet",
				"status.draining": "Draining and restarting…",
				"status.awaiting-restart": "Stopped; fully quit DeepSeek Harness and open it again (closing the window is not enough)",
				"status.exiting": "Restarting gracefully…",
				"status.cancelled": "Cancelled",
				"status.timedout": "Timed out and cancelled (no choice was made; it never auto-executes)",
				"status.error": "Exit failed (appExit unavailable); restart manually",
				"status.invalid": "Expired (the process restarted and the schedule is void)",
				"desc.confirm": "Cancel abandons this restart. Confirm (wait) restarts after every session and background task finishes naturally, without interrupting a turn. Restart now interrupts blocking waits and background bash jobs, keeps state, and holds the remaining sessions at request boundaries. It times out and cancels without a choice; the timeout is configurable in the plugin settings.",
				"desc.confirm-force": "Confirm (force restart) immediately stops at request boundaries, interrupts active waits and background jobs, and resumes from checkpoints after restart. Choose wait to instead wait for every session and background task to finish naturally; cancel abandons the restart. Nothing runs without confirmation; it times out and cancels.",
				"desc.scheduled": "A normal restart is pending: it runs after every session and background task finishes naturally, without interrupting a turn. You can also restart now (force, interrupting active waits and background jobs while keeping state and resuming from checkpoints).",
				"desc.ready": "A normal restart is pending: it runs after every session and background task finishes naturally, without interrupting a turn. You can also restart now (force).",
				"desc.observing": "A normal restart is pending: it runs when the quiet window passes, without interrupting a turn. You can also restart now (force, interrupting active waits and background jobs while keeping state).",
				"desc.draining": "New requests are held at request boundaries; after restart, sessions are restored from the list and interrupted ones resume from checkpoints.",
				"desc.awaiting-restart": "Stopped and the resume list is saved. Fully quit DeepSeek Harness and open it again (closing the window is not enough); sessions resume from the list after restart.",
				"desc.exiting": "Restarting gracefully; the UI disconnects briefly (about 10–30s) and recovers automatically.",
				"desc.cancelled": "No restart was performed; turns interrupted during draining receive a \"restart cancelled\" continuation message.",
				"desc.timedout": "A restart only runs after an explicit choice; timeout only cancels. The timeout is configurable in the plugin settings card (1–120 minutes).",
				"desc.error": "The host failed to exit automatically; restart the container or app manually.",
				"desc.invalid": "This schedule never ran and is void after the process restart; start a new restart if still needed.",
				"jobs.summary": "Restart now interrupts {total} running jobs (attached {attached} / detached {detached}); Wait lets them finish first.",
				"jobs.item": "[{mode}] {kind} {id}{label} ({status}{owner})",
				"jobs.label": ": {label}", "jobs.owner": "; session {id}",
				"jobs.more": "{rest} more jobs not listed",
				"facts.confirm": "Choose how to restart · nothing runs without a choice · auto-cancels in {time}",
				"facts.confirm-force": "Force restart needs confirmation · nothing runs without it · auto-cancels in {time}",
				"facts.scheduled": "Waiting for all sessions · {n} active · {time} left",
				"facts.scheduledNoCount": "Waiting for all sessions · {time} left",
				"facts.ready": "All idle · auto-cancels in {time}",
				"facts.observing": "Confirmed · quiet window ends in {sec}s",
				"facts.observingWait": "Confirmed · waiting for all sessions to be idle",
				"facts.observingDone": "Quiet window reached · entering restart",
				"facts.draining": "Draining · {held} requests held · {jobs} background jobs",
				"facts.awaiting-restart": "Stopped · {n} sessions to resume · waiting for full quit",
				"facts.exiting": "Restarting gracefully… (the UI may disconnect briefly)",
				"facts.cancelled": "Cancelled; no restart was performed",
				"facts.timedout": "Timed out and cancelled (no choice; never auto-executes)",
				"facts.error": "Exit failed (appExit unavailable); restart manually",
				"facts.invalid": "Expired (process restarted; schedule void)",
				"when.remain": "{time} left", "when.quiet": "{sec}s", "when.restarting": "Restarting…", "when.waiting": "Waiting",
				"act.cancel": "Cancel", "act.wait": "Confirm (wait)", "act.waitForce": "Choose wait",
				"act.force": "Restart now", "act.forceConfirm": "Confirm (force restart)",
				"note": "Text fallback still works: /graceful-restart confirm | force | cancel",
				"msg.cancelled": "Restart schedule cancelled",
				"msg.wait": "Confirmed: restarting after all sessions and background tasks finish…",
				"msg.waitForce": "Switched to waiting: restarting after all sessions and background tasks finish…",
				"msg.force": "Draining: new requests are held at request boundaries, then the host restarts…",
				"act.error": "Action failed; retry or use /graceful-restart cancel"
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
		// 0.6.0 简版回退横幅样式（56px 折叠态；按钮在卡内另起一行；不写会话事件）
		var FB_CSS = [
			".gr-fb-pos{position:fixed;z-index:40;pointer-events:none}",
			".gr-fb-card{pointer-events:auto;box-sizing:border-box;width:100%;min-width:0;border:1px solid var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33));border-radius:12px;background:var(--dsw-alias-bg-layer-1,light-dark(#ffffff,#1b1d21));padding:0;display:flex;flex-direction:column;color:var(--dsw-alias-label-primary,light-dark(#0f1115,#f9fafb));position:relative;overflow:hidden;text-align:left;box-shadow:0 10px 30px rgba(0,0,0,.16);font:inherit}",
			".gr-fb-card::before{content:\"\";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--gr-fb-tone,#ad36d8);opacity:.9;pointer-events:none}",
			".gr-fb-card[data-tone=\"accent\"]{--gr-fb-tone:light-dark(#ad36d8,#d262fe);border-color:color-mix(in srgb,var(--gr-fb-tone) 42%,var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33)))}",
			".gr-fb-card[data-tone=\"info\"]{--gr-fb-tone:var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff));border-color:color-mix(in srgb,var(--gr-fb-tone) 38%,var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33)))}",
			".gr-fb-card[data-tone=\"warn\"]{--gr-fb-tone:var(--dsw-alias-state-warn-primary,light-dark(#c27a09,#fbbf24));border-color:color-mix(in srgb,var(--gr-fb-tone) 42%,var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33)))}",
			".gr-fb-card[data-tone=\"err\"]{--gr-fb-tone:var(--dsw-alias-state-error-primary,light-dark(#d64545,#f87171));border-color:color-mix(in srgb,var(--gr-fb-tone) 44%,var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33)))}",
			".gr-fb-toggle{box-sizing:border-box;width:100%;height:54px;min-height:54px;max-height:54px;border:0;background:transparent;padding:6px 10px 6px 13px;display:flex;flex-direction:column;justify-content:center;gap:2px;cursor:pointer;text-align:left;color:inherit;font:inherit;appearance:none;-webkit-appearance:none}",
			".gr-fb-toggle:hover{background:var(--dsw-alias-interactive-bg-hover,light-dark(#0000000a,#ffffff12))}",
			".gr-fb-toggle:focus-visible{outline:2px solid var(--gr-fb-tone,#ad36d8);outline-offset:-2px;border-radius:11px}",
			".gr-fb-head{display:flex;align-items:center;gap:7px;min-width:0;width:100%}",
			".gr-fb-ico{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;color:var(--gr-fb-tone,light-dark(#ad36d8,#d262fe))}",
			".gr-fb-name{font-size:12.5px;font-weight:700;line-height:20px;flex:none;white-space:nowrap}",
			".gr-fb-badge{font-size:11px;line-height:18px;border-radius:999px;padding:0 8px;flex:none;border:1px solid var(--gr-fb-tone,#ad36d8);color:var(--gr-fb-tone,#ad36d8);background:color-mix(in srgb,var(--gr-fb-tone,#ad36d8) 12%,transparent);white-space:nowrap}",
			".gr-fb-when{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-tertiary,light-dark(#8b9096,#9aa0a6));flex:none;white-space:nowrap;font-variant-numeric:tabular-nums}",
			".gr-fb-arrow{flex:none;box-sizing:border-box;width:20px;height:20px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33));background:var(--dsw-alias-bg-layer-2,light-dark(#f7f8fa,#202329));display:inline-flex;align-items:center;justify-content:center;font-size:11px;line-height:1;color:var(--dsw-alias-label-secondary,light-dark(#61666b,#cfd3d6));transition:transform .15s}",
			".gr-fb-card[data-open=\"1\"] .gr-fb-arrow{transform:rotate(180deg)}",
			".gr-fb-facts{font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-secondary,light-dark(#61666b,#cfd3d6));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;padding-left:23px;font-variant-numeric:tabular-nums;box-sizing:border-box;display:block}",
			".gr-fb-body{display:none;padding:8px 10px 10px 13px;border-top:1px dashed var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33));font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary,light-dark(#61666b,#cfd3d6));background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,light-dark(#f7f8fa,#202329)) 72%,transparent);min-width:0;overflow-wrap:anywhere;box-sizing:border-box}",
			".gr-fb-card[data-open=\"1\"] .gr-fb-body{display:block}",
			".gr-fb-body b{color:var(--dsw-alias-label-primary,light-dark(#0f1115,#f9fafb));font-weight:600}",
			".gr-fb-kv{display:block;margin:0 0 3px}",
			".gr-fb-kv em{font-style:normal;color:var(--dsw-alias-label-tertiary,light-dark(#8b9096,#9aa0a6));margin-right:5px}",
			".gr-fb-desc{margin:4px 0 0}",
			".gr-fb-jobs{margin:5px 0 0;padding:5px 7px;border:1px solid var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33));border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,light-dark(#ffffff,#1b1d21)) 60%,transparent);font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary,light-dark(#61666b,#cfd3d6));overflow-wrap:anywhere}",
			".gr-fb-job{display:block}",
			".gr-fb-note{margin:5px 0 0;font-size:11.5px;color:var(--dsw-alias-label-tertiary,light-dark(#8b9096,#9aa0a6))}",
			".gr-fb-err{margin:6px 0 0;font-size:11.5px;color:var(--dsw-alias-state-error-primary,light-dark(#d64545,#f87171))}",
			".gr-fb-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33));min-width:0}",
			".gr-fb-btn{box-sizing:border-box;height:26px;border:1px solid var(--dsw-alias-border-l2,light-dark(#e5e7eb,#2a2d33));border-radius:13px;background:transparent;color:var(--dsw-alias-label-primary,light-dark(#0f1115,#f9fafb));font:inherit;font-size:11.5px;line-height:24px;padding:0 10px;cursor:pointer;flex:none;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
			".gr-fb-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,light-dark(#0000000a,#ffffff12))}",
			".gr-fb-btn:disabled{opacity:.5;cursor:default}",
			".gr-fb-btn:focus-visible{outline:2px solid var(--gr-fb-tone,#ad36d8);outline-offset:1px}",
			".gr-fb-btn.gr-fb-primary{background:var(--gr-fb-tone,#ad36d8);border-color:var(--gr-fb-tone,#ad36d8);color:#fff;font-weight:600}",
			".gr-fb-btn.gr-fb-primary:hover:not(:disabled){filter:brightness(1.08);background:var(--gr-fb-tone,#ad36d8)}",
			".gr-fb-btn.gr-fb-danger{color:var(--dsw-alias-state-error-primary,light-dark(#d64545,#f87171));border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,light-dark(#d64545,#f87171)) 55%,transparent)}",
			".gr-fb-btn.gr-fb-danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary,light-dark(#d64545,#f87171)) 10%,transparent)}",
			".gr-fb-msg{margin:6px 0 0;font-size:11.5px;color:var(--dsw-alias-state-success-primary,light-dark(#15803d,#4ade80))}",
			"@media (max-width:480px){.gr-fb-body{padding-left:11px}.gr-fb-toggle{padding-left:11px}}"
		].join("");
		function injectFallbackCss() {
			try {
				if (!document.getElementById("dsh-gr-fallback-css")) {
					var st = document.createElement("style");
					st.id = "dsh-gr-fallback-css";
					st.textContent = FB_CSS;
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
			/** 0.6.0 回退横幅动作：wait / force / cancel（restart 侧授权仍由服务端 actionAuth 判）。 */
			function act(endpoint) {
				return call(endpoint, {}).then(function (res) {
					return refresh().then(function () { return res; });
				});
			}
			return { store: store, refresh: refresh, start: start, stop: stop, cancel: cancel, act: act };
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
		// ---------- 0.6.0 会话内简版回退横幅（notice-banner 缺席/不可用时的自绘 56px 紧凑横幅） ----------
		function fbSessionGeo() {
			try {
				var list = document.querySelectorAll("[data-conversation-session]");
				for (var i = 0; i < list.length; i++) {
					var el = list[i];
					var r = el.getBoundingClientRect();
					if (!(r.width > 0 && r.height > 0)) continue;
					var sid = el.getAttribute("data-conversation-session") || "";
					if (!sid) continue;
					var scrollEl = null;
					try { scrollEl = el.querySelector("[data-conversation-scroll]"); } catch (e1) { /* ignore */ }
					// 0.6.0：会话根 body 会延伸到右侧会话面板下方；横幅按输入区卡（聊天列）对齐，避免压住右侧面板。
					var alignLeft = r.left, alignWidth = r.width;
					try {
						var comp = el.querySelector("[data-composer-card]");
						var cr = comp ? comp.getBoundingClientRect() : null;
						if (cr && cr.width > 0) { alignLeft = cr.left; alignWidth = cr.width; }
					} catch (e2) { /* 取不到 ⇒ 回退 body */ }
					return { sid: sid, top: r.top, left: r.left, width: r.width, height: r.height, alignLeft: alignLeft, alignWidth: alignWidth, scrollEl: scrollEl };
				}
			} catch (e0) { /* ignore */ }
			return null;
		}
		function fbSameGeo(a, b) {
			if (!a && !b) return true;
			if (!a || !b) return false;
			return a.sid === b.sid && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5 && Math.abs((a.alignLeft || 0) - (b.alignLeft || 0)) < 0.5 && Math.abs((a.alignWidth || 0) - (b.alignWidth || 0)) < 0.5 && a.scrollEl === b.scrollEl;
		}
		function fbFmtTime(sec) {
			sec = Math.max(0, Math.floor(Number(sec) || 0));
			var m = Math.floor(sec / 60), s = sec % 60;
			return m + ":" + (s < 10 ? "0" : "") + s;
		}
		function fbFill(tpl, vars) {
			var out = String(tpl == null ? "" : tpl);
			if (vars) Object.keys(vars).forEach(function (k) { out = out.split("{" + k + "}").join(String(vars[k])); });
			return out;
		}
		function fbClip(value, max) {
			var s = String(value == null ? "" : value);
			return s.length > max ? s.slice(0, Math.max(0, max - 1)) + "…" : s;
		}

		function FallbackBanner(props) {
			var t = props && typeof props.t === "function" ? props.t : function (k) { return k; };
			var health = useBannerHealth();
			var usable = bannerUsable(health);
			var fb = props && typeof props.useRestartStatus === "function" ? props.useRestartStatus(function (s) { return s; }) : null;
			var geoState = React.useState(fbSessionGeo);
			var geo = geoState[0], setGeo = geoState[1];
			var nowState = React.useState(function () { return Date.now(); });
			var now = nowState[0], setNow = nowState[1];
			var openState = React.useState(false);
			var open = openState[0], setOpen = openState[1];
			var busyState = React.useState("");
			var busy = busyState[0], setBusy = busyState[1];
			var errState = React.useState("");
			var err = errState[0], setErr = errState[1];
			var msgState = React.useState("");
			var msg = msgState[0], setMsg = msgState[1];
			var anchorsRef = React.useRef({});
			var phaseRef = React.useRef("none");
			var cardRef = React.useRef(null);

			var value = fb && fb.ok ? fb.value : null;
			var phase = value && typeof value.phase === "string" ? value.phase : "none";
			var sid = geo && geo.sid ? geo.sid : "";
			var member = false;
			var lastUsed = null;
			if (value && sid) {
				var ids = Array.isArray(value.sessionIds) ? value.sessionIds : [];
				if (value.sessionId === sid || ids.indexOf(sid) >= 0) member = true;
			}
			if (!usable && phase === "none" && value && value.last && sid) {
				var last = value.last;
				var lids = Array.isArray(last.sessionIds) ? last.sessionIds : [];
				var ts = typeof last.at === "number" ? last.at : 0;
				if ((last.sessionId === sid || lids.indexOf(sid) >= 0) && ts > 0 && now - ts <= 8000 && typeof last.phase === "string" && last.phase && last.phase !== "none") {
					phase = last.phase;
					member = true;
					lastUsed = last;
				}
			}
			var visible = !usable && member && !!phase && phase !== "none";
			var src = lastUsed || value || null;

			React.useEffect(function () {
				var alive = true;
				function sync() {
					if (!alive) return;
					var next = fbSessionGeo();
					setGeo(function (prev) { return fbSameGeo(prev, next) ? prev : next; });
				}
				sync();
				var timer = setInterval(sync, 800);
				var onResize = function () { sync(); };
				try { window.addEventListener("resize", onResize); } catch (e0) { /* ignore */ }
				return function () {
					alive = false;
					clearInterval(timer);
					try { window.removeEventListener("resize", onResize); } catch (e1) { /* ignore */ }
				};
			}, []);

			React.useEffect(function () {
				if (usable) return undefined;
				if (props && typeof props.startStatus === "function") props.startStatus();
				return function () {
					if (!(props && props.keepStatus) && props && typeof props.stopStatus === "function") props.stopStatus();
				};
			}, [usable]);

			React.useEffect(function () {
				if (usable) return undefined;
				setNow(Date.now());
				var iv = setInterval(function () { setNow(Date.now()); }, 1000);
				return function () { clearInterval(iv); };
			}, [usable]);

			React.useEffect(function () {
				if (phaseRef.current !== phase) {
					phaseRef.current = phase;
					setOpen(phase === "confirm" || phase === "confirm-force");
					// 新排程/相位切换：清掉上一轮的操作提示与错误，避免旧消息串到新卡（如上次「已取消」）。
					setMsg("");
					setErr("");
				}
			}, [phase]);

			// 顶部留白：横幅悬浮在会话内容区顶部；折叠 64px，展开按卡高动态加高（ResizeObserver），不遮正文；卸载/隐藏即恢复原值。
			React.useEffect(function () {
				if (!visible || !geo || !geo.scrollEl) return undefined;
				var el = geo.scrollEl;
				var prevPad = el.style.paddingTop;
				var prevAttr = el.getAttribute("data-gr-fallback-pad");
				function applyPad() {
					var h = 56;
					try { if (cardRef.current && cardRef.current.getBoundingClientRect) h = Math.round(cardRef.current.getBoundingClientRect().height); } catch (eM) { /* ignore */ }
					el.style.paddingTop = Math.max(64, h + 8) + "px";
				}
				applyPad();
				el.setAttribute("data-gr-fallback-pad", "1");
				var ro = null;
				try { if (typeof window !== "undefined" && window.ResizeObserver && cardRef.current) { ro = new window.ResizeObserver(applyPad); ro.observe(cardRef.current); } } catch (eR) { /* ignore */ }
				var raf = null;
				try { if (typeof requestAnimationFrame === "function") raf = requestAnimationFrame(applyPad); } catch (eF) { /* ignore */ }
				return function () {
					try { if (raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf); } catch (eF2) { /* ignore */ }
					try { if (ro) ro.disconnect(); } catch (eR2) { /* ignore */ }
					try {
						el.style.paddingTop = prevPad;
						if (prevAttr === null) el.removeAttribute("data-gr-fallback-pad");
						else el.setAttribute("data-gr-fallback-pad", prevAttr);
					} catch (e0) { /* ignore */ }
				};
			}, [visible, geo && geo.scrollEl]);

			// 始终只在能定位到会话内容区时渲染（拿不到 DOM 几何 ⇒ 不显示，避免未定位的悬浮卡乱飞）。
			if (!visible || !geo || !(geo.width > 0)) return null;

			function smooth(key, sec) {
				if (sec === null || sec === undefined || !isFinite(Number(sec))) { try { delete anchorsRef.current[key]; } catch (e0) { /* ignore */ } return null; }
				var target = Math.max(0, Math.round(Number(sec)));
				var a = anchorsRef.current[key];
				if (!a || Math.abs((a.base - Math.floor((now - a.at) / 1000)) - target) > 2) { a = { base: target, at: now }; anchorsRef.current[key] = a; }
				return Math.max(0, a.base - Math.floor((now - a.at) / 1000));
			}
			var remain = (src && typeof src.remainSec === "number") ? smooth("remain:" + phase, src.remainSec) : null;
			var quiet = (src && typeof src.quietRemainSec === "number") ? smooth("quiet:" + phase, src.quietRemainSec) : null;
			var actions = (!lastUsed && src && src.actions) ? src.actions : {};
			var actionList = [];
			if (actions.cancel) actionList.push("cancel");
			if (actions.wait) actionList.push("wait");
			if (actions.force) actionList.push("force");

			function factsText() {
				var busyCount = src && typeof src.busyCount === "number" ? src.busyCount : null;
				switch (phase) {
				case "confirm": return fbFill(t("facts.confirm"), { time: fbFmtTime(remain == null ? 0 : remain) });
				case "confirm-force": return fbFill(t("facts.confirm-force"), { time: fbFmtTime(remain == null ? 0 : remain) });
				case "scheduled":
					return busyCount != null
						? fbFill(t("facts.scheduled"), { n: busyCount, time: fbFmtTime(remain == null ? 0 : remain) })
						: fbFill(t("facts.scheduledNoCount"), { time: fbFmtTime(remain == null ? 0 : remain) });
				case "ready": return fbFill(t("facts.ready"), { time: fbFmtTime(remain == null ? 0 : remain) });
				case "observing":
					if (quiet == null) return t("facts.observingWait");
					return quiet > 0 ? fbFill(t("facts.observing"), { sec: quiet }) : t("facts.observingDone");
				case "draining": return fbFill(t("facts.draining"), { held: src && src.heldCount != null ? src.heldCount : 0, jobs: src && src.liveJobs != null ? src.liveJobs : 0 });
				case "awaiting-restart": return fbFill(t("facts.awaiting-restart"), { n: src && src.resumeCount != null ? src.resumeCount : 0 });
				case "exiting": return t("facts.exiting");
				case "cancelled": return t("facts.cancelled");
				case "timedout": return t("facts.timedout");
				case "error": return t("facts.error");
				case "invalid": return t("facts.invalid");
				default: return "";
				}
			}
			function whenText() {
				if (phase === "confirm" || phase === "confirm-force" || phase === "scheduled" || phase === "ready") return remain == null ? "" : fbFill(t("when.remain"), { time: fbFmtTime(remain) });
				if (phase === "observing") return quiet == null ? t("when.waiting") : fbFill(t("when.quiet"), { sec: quiet });
				if (phase === "exiting") return t("when.restarting");
				return "";
			}
			function actLabel(kind) {
				if (kind === "cancel") return t("act.cancel");
				if (kind === "wait") return phase === "confirm-force" ? t("act.waitForce") : t("act.wait");
				if (kind === "force") return phase === "confirm-force" ? t("act.forceConfirm") : t("act.force");
				return kind;
			}
			function actClass(kind) {
				if (kind === "wait") return phase === "confirm" ? "gr-fb-btn gr-fb-primary" : "gr-fb-btn";
				if (kind === "force") return (phase === "confirm" || phase === "confirm-force") ? "gr-fb-btn gr-fb-danger" : (phase === "scheduled" || phase === "ready" || phase === "observing") ? "gr-fb-btn gr-fb-primary" : "gr-fb-btn";
				return "gr-fb-btn";
			}
			function doAct(kind) {
				if (busy || lastUsed || !props || typeof props.restartAct !== "function") return;
				setBusy(kind);
				setErr("");
				setMsg("");
				var pending;
				try { pending = props.restartAct(kind); } catch (e0) { pending = Promise.resolve({ ok: false, error: { message: String((e0 && e0.message) || e0) } }); }
				Promise.resolve(pending).then(function (res) {
					setBusy("");
					if (res && res.ok === true) {
						if (kind === "cancel") setMsg(t("msg.cancelled"));
						else if (kind === "wait") setMsg(phase === "confirm-force" ? t("msg.waitForce") : t("msg.wait"));
						else setMsg(t("msg.force"));
					} else {
						setErr((res && res.error && res.error.message) || t("act.error"));
					}
				}, function (e1) {
					setBusy("");
					setErr(String((e1 && e1.message) || e1) || t("act.error"));
				});
			}
			var tone = (phase === "confirm" || phase === "confirm-force") ? "accent"
				: (phase === "scheduled" || phase === "ready" || phase === "observing") ? "info"
					: (phase === "draining" || phase === "awaiting-restart" || phase === "exiting") ? "warn"
						: "err";
			var geoStyle;
			if (geo && geo.width > 0) {
				var baseLeft = typeof geo.alignLeft === "number" ? geo.alignLeft : geo.left;
				var baseWidth = typeof geo.alignWidth === "number" && geo.alignWidth > 0 ? geo.alignWidth : geo.width;
				var w = Math.min(860, Math.max(240, baseWidth));
				var left = baseLeft + Math.max(0, (baseWidth - w) / 2);
				geoStyle = { top: Math.round(geo.top + 8) + "px", left: Math.round(left) + "px", width: Math.round(w) + "px" };
			}
			var reason = src && src.reason ? String(src.reason) : "";
			// 0.4 jobs 清单：仅确认/强制确认卡且 status.interruptedJobs 非空时展示；无作业/旧服务端不产出空块（负控）。
			var jobLines = [];
			var jobRoster = (!lastUsed && value && value.interruptedJobs && typeof value.interruptedJobs === "object") ? value.interruptedJobs : null;
			if (jobRoster && (phase === "confirm" || phase === "confirm-force")) {
				var jAttached = Array.isArray(jobRoster.attached) ? jobRoster.attached : [];
				var jDetached = Array.isArray(jobRoster.detached) ? jobRoster.detached : [];
				var jAll = jAttached.concat(jDetached);
				if (jAll.length > 0) {
					jobLines.push(fbFill(t("jobs.summary"), { total: jAll.length, attached: jAttached.length, detached: jDetached.length }));
					for (var ji = 0; ji < jAll.length && ji < 5; ji++) {
						var jj = jAll[ji] && typeof jAll[ji] === "object" ? jAll[ji] : {};
						var jLabel = jj.label ? fbFill(t("jobs.label"), { label: fbClip(jj.label, 64) }) : "";
						var jOwner = jj.owner ? fbFill(t("jobs.owner"), { id: fbClip(jj.owner, 12) }) : "";
						jobLines.push(fbFill(t("jobs.item"), { mode: jj.attached === true ? "attached" : "detached", kind: fbClip(jj.kind || "job", 24), id: fbClip(jj.id || "?", 32), label: jLabel, status: fbClip(jj.status || "running", 16), owner: jOwner }));
					}
					if (jAll.length > 5) jobLines.push(fbFill(t("jobs.more"), { rest: jAll.length - 5 }));
				}
			}
			var remainAttr = remain != null ? String(remain) : (quiet != null ? String(quiet) : "");
			return React.createElement("div", {
				className: "gr-fb-pos", style: geoStyle, "data-gr-fb": "1", "data-gr-fb-phase": phase,
				"data-gr-fb-session": sid, "data-gr-fb-open": open ? "1" : "0", "data-gr-fb-remaining": remainAttr, "data-gr-fb-tone": tone
			}, [
				React.createElement("div", { className: "gr-fb-card", ref: cardRef, "data-tone": tone, "data-open": open ? "1" : "0", key: "card" }, [
					React.createElement("button", { type: "button", className: "gr-fb-toggle", "data-gr-fb-toggle": "1", "aria-expanded": open ? "true" : "false", onClick: function () { setOpen(!open); } }, [
						React.createElement("span", { className: "gr-fb-head", key: "head" }, [
							React.createElement("span", { className: "gr-fb-ico", key: "ico" }, React.createElement(GRACEFUL_RESTART_ICON, { size: 16 })),
							React.createElement("span", { className: "gr-fb-name", key: "name" }, t("name")),
							React.createElement("span", { className: "gr-fb-badge", key: "badge" }, t("badge." + phase)),
							whenText() ? React.createElement("span", { className: "gr-fb-when", key: "when" }, whenText()) : null,
							React.createElement("span", { className: "gr-fb-arrow", "aria-hidden": "true", key: "arrow" }, "⌄")
						]),
						React.createElement("span", { className: "gr-fb-facts", key: "facts" }, factsText())
					]),
					React.createElement("div", { className: "gr-fb-body", "data-gr-fb-body": "1", key: "body" }, [
						React.createElement("div", { className: "gr-fb-kv", key: "t" }, [React.createElement("em", { key: "l" }, t("field.title")), React.createElement("b", { key: "v" }, t("title." + phase))]),
						reason ? React.createElement("div", { className: "gr-fb-kv", key: "r" }, [React.createElement("em", { key: "l" }, t("field.reason")), React.createElement("span", { key: "v" }, reason)]) : null,
						React.createElement("div", { className: "gr-fb-kv", key: "s" }, [React.createElement("em", { key: "l" }, t("field.status")), React.createElement("span", { key: "v" }, t("status." + phase))]),
						React.createElement("div", { className: "gr-fb-desc", key: "d" }, t("desc." + phase)),
						jobLines.length ? React.createElement("div", { className: "gr-fb-jobs", "data-gr-fb-jobs": "1", key: "j" }, jobLines.map(function (line, i) { return React.createElement("div", { key: i, className: "gr-fb-job" }, line); })) : null,
						React.createElement("div", { className: "gr-fb-note", key: "n" }, t("note")),
						err ? React.createElement("div", { className: "gr-fb-err", role: "alert", key: "e" }, err) : null,
						actionList.length ? React.createElement("div", { className: "gr-fb-actions", "data-gr-fb-actions": "1", key: "a" }, actionList.map(function (kind) {
							return React.createElement("button", { key: kind, type: "button", className: actClass(kind), "data-gr-fb-act": kind, disabled: !!busy, onClick: function () { doAct(kind); } }, actLabel(kind));
						})) : null,
						msg ? React.createElement("div", { className: "gr-fb-msg", role: "status", key: "m" }, msg) : null
					])
				])
			]);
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
			ctx.effect(function () { return ctx.locale.register(FB_NS, FB_DICT); }, "ui-graceful-restart: fallback banner dictionaries");
			injectOverlayCss();
			injectFallbackCss();
			var controller = createController(ctx.get("connection"));
			registerTriggerOverlay(ctx, controller);
			var desktopBridge = false;
			try { desktopBridge = typeof window !== "undefined" && !!window.dshDesktop && typeof window.dshDesktop.deviceInfo === "function"; } catch (e0) { desktopBridge = false; }
			var statusController = createStatusController(ctx.get("connection"));
			if (desktopBridge) {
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
			// 0.6.0：notice-banner 缺席/不可用时的会话内简版回退横幅（自绘；与共享横幅互斥，见 FallbackBanner 的 bannerUsable 判定）。
			try {
				ctx.slots.inject("shell.overlay", function () {
					return ctx.slots.register({
						name: "shell.overlay", id: "graceful-restart.fallback", locale: FB_NS,
						inject: function () {
							return {
								hooks: { restartStatus: statusController.store },
								restartAct: statusController.act,
								startStatus: statusController.start,
								stopStatus: statusController.stop,
								keepStatus: desktopBridge,
								refreshRestartStatus: statusController.refresh
							};
						}
					}, FallbackBanner);
				});
			} catch (eFb) {
				try { console.warn("[dsh-graceful-restart] 简版回退横幅注册失败: " + String((eFb && eFb.message) || eFb)); } catch (eFb2) { /* ignore */ }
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
			// 0.7.2：插件详情页配置卡已下线（不再注册 plugins.bundle.config）；配置只在左栏本页与「更多」菜单入口。
		}

		exports.inject = inject;
		exports.apply = apply;
		// 0.6.0 冒烟专用导出（仅 window.__DSH_GR_SMOKE__ 置位时；生产浏览器不置位不启用）
		if (typeof window !== "undefined" && window.__DSH_GR_SMOKE__) {
			exports.__test = { FallbackBanner: FallbackBanner, FB_DICT: FB_DICT, FB_NS: FB_NS, triggerDetails: triggerDetails, triggerIconName: triggerIconName, TRIGGER_DICT: TRIGGER_DICT };
		}
		return module.exports;
	}
});
