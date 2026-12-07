window.__ModuleLoader__.load({
	id: "@ericality/dsh-quick-insert",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// ═══════════════════════════════════════════════════════════════════
		// dsh-quick-insert 客户端
		//
		// 1) 输入框上方"快速插入"按钮行 (conversation.input.dock, id quick-insert,
		//    order 15 = 待办条之后、任务队列条之前):
		//    - 青柠绿玻璃胶囊, 横向可滑动; 命令类 (label 以 / 开头) 等宽字体
		//    - 点击把按钮文本插入输入框**光标处** (经会话作用域 conversation 服务
		//      的 input shell 的 insertText, span CAS 防过期; 失败回退追加到末尾)
		//    - 队列/待办条的位置与附贴关系不动, 互不遮挡
		// 2) 设置菜单新列「本地插件」(settings.section id local-plugins, order 12,
		//    位于 模型 与 插件 之间) —— 以后所有自写插件配置卡都注册进这一列;
		//    首卡「快速插入」: 按钮列表 增删改 + 实时预览 + 保存/取消/重置默认
		// 3) 配置经服务端 /quick-insert RPC 通道读写 (get/set/reset),
		//    值由宿主官方 Config 保存 —— 远程浏览器保存同样生效
		//    (官方 settings.yaml 浏览器写入仅回环有效, 故不用)
		// ═══════════════════════════════════════════════════════════════════

		var NS = "ui-quick-insert";
		var CARD_KEY = "quick-insert";

		// ---------- 文案 ----------
		var zh = {
			nav: "本地插件",
			title: "本地插件",
			intro: "自写插件的配置集中地。每张卡 = 一个插件的配置入口。",
			empty: "暂无插件配置。",
			cardTitle: "快速插入按钮",
			cardHint: "显示在输入框上方的按钮列表 · 点击插入到光标处",
			labelField: "按钮显示名",
			textField: "点击插入的文本",
			delete: "删除",
			moveUp: "上移",
			moveDown: "下移",
			add: "＋ 添加按钮",
			save: "保存",
			saved: "✓ 已保存",
			cancel: "取消",
			reset: "重置默认",
			preview: "实时预览（输入框上方的按钮行效果）",
			pillTitle: "点击插入: {text}",
			ariaLabel: "快速插入按钮",
			noButtons: "暂无按钮，点「＋ 添加按钮」新建。"
		};
		var en = {
			nav: "Local Plugins",
			title: "Local Plugins",
			intro: "Config hub for self-written plugins. Each card is one plugin's entry.",
			empty: "No plugin config yet.",
			cardTitle: "Quick-insert buttons",
			cardHint: "The button row above the input · click to insert at cursor",
			labelField: "Button label",
			textField: "Text to insert",
			delete: "Delete",
			moveUp: "Move up",
			moveDown: "Move down",
			add: "＋ Add button",
			save: "Save",
			saved: "✓ Saved",
			cancel: "Cancel",
			reset: "Reset defaults",
			preview: "Live preview (the button row above the input)",
			pillTitle: "Click to insert: {text}",
			ariaLabel: "Quick-insert buttons",
			noButtons: "No buttons yet — add one with " + "\u201c＋ Add button\u201d."
		};

		// ---------- 样式 (青柠绿玻璃, 深浅主题都可读) ----------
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
			".cfg-fields{display:flex;flex-direction:column;gap:14px}",
			".cfg-field{border:1px solid var(--pp-line-accent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) var(--pp-sf-field,52%),transparent);display:flex;flex-direction:column;gap:6px;padding:12px 14px;backdrop-filter:blur(var(--pp-blur-field,8px)) saturate(var(--pp-sat-field,1.2));-webkit-backdrop-filter:blur(var(--pp-blur-field,8px)) saturate(var(--pp-sat-field,1.2));box-shadow:0 0 0 1px var(--pp-line-accent-soft)}",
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
			".cfg-btn:disabled{opacity:.55;cursor:default}",
			".cfg-btn:focus-visible{outline:2px solid var(--pp-accent,var(--dsw-alias-state-business-primary));outline-offset:1px}",
			".cfg-btn-primary{background:var(--pp-accent,var(--dsw-alias-state-business-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}",
			".cfg-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 86%,var(--dsw-alias-label-primary-foreground))}",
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
			"/* @ui-kernel:settings:end */",
			":root{--dsh-qi-pill-bg:rgba(132,204,22,.16);--dsh-qi-pill-hover:rgba(132,204,22,.26);--dsh-qi-pill-active:rgba(132,204,22,.32);--dsh-qi-pill-bd:rgba(163,230,53,.40);--dsh-qi-pill-tx:#d9f99d;--dsh-qi-cmd-tx:#e0f9b4;--dsh-qi-strip-bg:rgba(0,0,0,.16)}",
			"body:not([data-ds-dark-theme]){--dsh-qi-pill-bg:rgba(101,163,13,.11);--dsh-qi-pill-hover:rgba(101,163,13,.19);--dsh-qi-pill-active:rgba(101,163,13,.25);--dsh-qi-pill-bd:rgba(101,163,13,.36);--dsh-qi-pill-tx:#3f6212;--dsh-qi-cmd-tx:#41610f;--dsh-qi-strip-bg:rgba(255,255,255,.5)}",
			".dsh-qi-dock{width:calc(100% - var(--dsh-composer-side-clearance,16px)*2);max-width:calc(var(--dsh-composer-card-max-width,780px) - var(--dsh-composer-dock-inset,0px)*2);margin:0 auto;box-sizing:border-box}",
			".dsh-qi-strip{display:flex;flex-flow:row nowrap;align-items:center;gap:8px;overflow-x:auto;overflow-y:hidden;padding:6px 8px;border:1px solid var(--dsh-qi-pill-bd);border-radius:14px;background:var(--dsh-qi-strip-bg);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 2px 10px rgba(0,0,0,.10);scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsh-qi-pill-tx) 30%,transparent) transparent;-webkit-overflow-scrolling:touch}",
			".dsh-qi-strip::-webkit-scrollbar{height:3px}",
			".dsh-qi-strip::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsh-qi-pill-tx) 26%,transparent);border-radius:2px}",
			".dsh-qi-strip::-webkit-scrollbar-track{background:transparent}",
			".dsh-qi-pill{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 13px;border-radius:999px;white-space:nowrap;border:1px solid var(--dsh-qi-pill-bd);background:var(--dsh-qi-pill-bg);color:var(--dsh-qi-pill-tx);font-size:12.5px;font-family:inherit;cursor:pointer;user-select:none;box-shadow:0 1px 4px rgba(0,0,0,.08);transition:background .15s,transform .1s,box-shadow .15s}",
			".dsh-qi-pill:hover{background:var(--dsh-qi-pill-hover);box-shadow:0 2px 8px rgba(0,0,0,.14)}",
			".dsh-qi-pill:active{transform:scale(.96);background:var(--dsh-qi-pill-active)}",
			".dsh-qi-pill.dsh-qi-cmd{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsh-qi-cmd-tx)}",
			".dsh-qi-pill.dsh-qi-pill-static{cursor:default}",
			"[data-qi-config] .dsh-qi-rowacts{display:inline-flex;align-items:center;gap:4px;flex:none}",
			"[data-qi-config] .dsh-qi-rowinput{width:100%}",
			"[data-qi-config] .dsh-qi-add{height:32px;border-style:dashed;border-radius:10px;color:var(--pp-text-secondary)}",
			"[data-qi-config] .dsh-qi-preview{display:flex;flex-direction:column;gap:6px}",
			"[data-qi-config] .dsh-qi-preview-label{color:var(--pp-text-tertiary);font-size:11px}",
			"[data-qi-config] .dsh-qi-preview-strip{width:100%;max-width:none;box-sizing:border-box}"
		].join("");


		function injectCss() {
			try {
				if (!document.getElementById("dsh-quick-insert-css")) {
					var st = document.createElement("style");
					st.id = "dsh-quick-insert-css";
					st.textContent = INJECTED_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		// ---------- 控制器: /quick-insert RPC + store ----------
		/* ★`#A57`：通道面双路 —— 先打官方 Fetch 面 `/api/<channel>/<ep>`（0.2.2），
		   失败回落旧通道 `<channel>/<ep>`（0.1.2）；模式缓存 + 诊断锚（禁静默）。 */
		var _faceMode = null;
		function faceRpc(rpc, chName, endpoint, payload) {
			var callApi = function () { return rpc.call("/api", chName + "/" + endpoint, payload || {}); };
			var callLegacy = function () { return rpc.call("/" + chName, endpoint, payload || {}); };
			var p = _faceMode === "api" ? callApi()
				: _faceMode === "legacy" ? callLegacy()
				: callApi().then(function (r) { _faceMode = "api"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { [chName]: "api" }); } catch (e) {} return r; },
					function () { _faceMode = "legacy"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { [chName]: "legacy" }); } catch (e) {} return callLegacy(); });
			return Promise.resolve(p);
		}

		function createController(connection) {
			var store = createSnapshotStore({ status: "loading", loaded: false, buttons: [] });
			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, "quick-insert", endpoint, payload || {}).then(function (result) {
					return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}).catch(function (err) {
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			function publish(buttons) {
				store.set({
					status: "ready",
					loaded: true,
					buttons: Array.isArray(buttons) ? buttons.map(function (b) {
						return { label: String((b && b.label) || ""), text: String((b && b.text) || "") };
					}) : []
				});
			}
			function refresh() {
				call("get", {}).then(function (res) {
					if (res.ok) publish(res.value.buttons);
					else store.set({ status: "error", loaded: true, buttons: [] });
				});
			}
			refresh();
			return {
				store: store,
				refresh: refresh,
				save: function (buttons) {
					return call("set", { buttons: buttons }).then(function (res) {
						if (res.ok) publish(res.value.buttons);
						return res;
					});
				},
				reset: function () {
					return call("reset", {}).then(function (res) {
						if (res.ok) publish(res.value.buttons);
						return res;
					});
				}
			};
		}

		// ---------- 工具 ----------
		function findComposerTextarea() {
			try {
				return document.querySelector('[data-composer-card] textarea');
			} catch (e) {
				return null;
			}
		}

		// ---------- 输入框 dock: 快速插入按钮行 ----------
		function QuickInsertDock(props) {
			var t = props.t;
			var state = props.useQuickInsert(function (s) { return s; });
			var buttons = state && state.loaded ? state.buttons : [];
			if (!buttons || buttons.length === 0) return null;
			return React.createElement("div", { className: "dsh-qi-dock", "data-quick-insert-dock": "" },
				React.createElement("div", { className: "dsh-qi-strip", role: "toolbar", "aria-label": t("ariaLabel") },
					buttons.map(function (b, i) {
						var label = String(b.label || "");
						var text = String(b.text || "");
						var cmd = label.charAt(0) === "/";
						return React.createElement("button", {
							key: i,
							type: "button",
							className: "dsh-qi-pill" + (cmd ? " dsh-qi-cmd" : ""),
							title: t("pillTitle", { text: text }),
							onClick: function () { props.insertText(text); }
						}, label);
					})
				)
			);
		}

		// ---------- 折叠胶囊卡: 配色 / 折叠记忆 / 撞色检测 (契约 §3/§4, 一律静默降级) ----------
		var LP_OPEN_KEY = "dsh-lp-open";
		// 非红调色板 (契约 §3.3: 排除红色系/大红, 8 色)
		var LP_PALETTE = ["#4176e6", "#14b8a6", "#22c55e", "#84cc16", "#f59e0b", "#a78bfa", "#0ea5e9", "#818cf8"];

		function lpHash(key) {
			// FNV-1a 32bit: 同一 key 永远得同一色 (刷新不变, 非每次随机)
			var h = 2166136261;
			var s = String(key === null || key === undefined ? "" : key);
			for (var i = 0; i < s.length; i++) {
				h ^= s.charCodeAt(i);
				h = Math.imul(h, 16777619);
			}
			return h >>> 0;
		}

		function lpAutoColor(key) {
			return LP_PALETTE[lpHash(key) % LP_PALETTE.length];
		}

		// 列内顺序分配自动色: 与上一张自动色相同 ⇒ 顺延下一个色 (契约 §3.3)
		function lpAccentMap(keys) {
			var map = {};
			var prev = null;
			var list = keys || [];
			for (var i = 0; i < list.length; i++) {
				var k = list[i];
				if (map[k] !== undefined) continue;
				var color = lpAutoColor(k);
				if (prev !== null && color === prev) {
					var idx = LP_PALETTE.indexOf(color);
					color = LP_PALETTE[(idx + 1) % LP_PALETTE.length];
					if (color === prev) color = LP_PALETTE[(idx + 2) % LP_PALETTE.length];
				}
				map[k] = color;
				prev = color;
			}
			return map;
		}

		function lpReadOpen() {
			try {
				var raw = window.localStorage.getItem(LP_OPEN_KEY);
				if (!raw) return {};
				var map = JSON.parse(raw);
				return map && typeof map === "object" ? map : {};
			} catch (e) { return {}; }
		}

		function lpWriteOpen(map) {
			try { window.localStorage.setItem(LP_OPEN_KEY, JSON.stringify(map)); } catch (e) { /* 写失败静默 */ }
		}

		// 挂载后 best-effort 撞色检测: --lp-accent 与 --lp-accent-auto 相同 ⇒ 该卡吃的是自动色;
		// 与上一张撞色 ⇒ 后一张让位 (内联 --lp-accent 顺延调色板)。任何异常静默降级 (契约 §3.4)
		function lpDedupeAccents(root) {
			try {
				if (!root || typeof window.getComputedStyle !== "function") return;
				var cards = root.querySelectorAll(".dsh-lp-card, .dsh-lp-flat");
				var prev = null;
				for (var i = 0; i < cards.length; i++) {
					var el = cards[i];
					var accent = String(window.getComputedStyle(el).getPropertyValue("--lp-accent") || "").trim();
					if (accent === "") continue;
					if (prev !== null && accent === prev) {
						var base = LP_PALETTE.indexOf(accent);
						if (base < 0) base = lpHash(el.getAttribute("data-lp-key")) % LP_PALETTE.length;
						for (var step = 1; step <= LP_PALETTE.length; step++) {
							var cand = LP_PALETTE[(base + step) % LP_PALETTE.length];
							if (cand !== prev) {
								el.style.setProperty("--lp-accent", cand);
								accent = cand;
								break;
							}
						}
					}
					prev = accent;
				}
			} catch (e) { /* 检测失败: 保持原色 */ }
		}


		// ---------- 快速插入配置卡 ----------
		function QuickInsertCard(props) {
			var t = props.t;
			var state = props.useQuickInsert(function (s) { return s; });
			var loaded = !!state.loaded;
			var [draft, setDraft] = React.useState(null); // null = 未编辑 (跟随 store)
			var [flash, setFlash] = React.useState(false);
			React.useEffect(function () {
				if (draft === null && loaded) {
					setDraft(state.buttons.map(function (b) { return { label: b.label, text: b.text }; }));
				}
			}, [loaded, state.buttons, draft]);
			var rows = draft === null ? [] : draft;
			function update(i, patch) {
				setDraft(function (cur) { return cur.map(function (b, j) { return j === i ? Object.assign({}, b, patch) : b; }); });
			}
			function remove(i) {
				setDraft(function (cur) { return cur.filter(function (b, j) { return j !== i; }); });
			}
			function move(i, dir) {
				setDraft(function (cur) {
					var j = i + dir;
					if (j < 0 || j >= cur.length) return cur;
					var next = cur.slice();
					var tmp = next[i];
					next[i] = next[j];
					next[j] = tmp;
					return next;
				});
			}
			function add() {
				setDraft(function (cur) { return cur.concat([{ label: "新按钮", text: "新按钮" }]); });
			}
			function flashSaved() {
				setFlash(true);
				setTimeout(function () { setFlash(false); }, 1200);
			}
			function save() {
				if (draft === null) return;
				props.saveButtons(draft).then(function (res) {
					if (res && res.ok) { setDraft(null); flashSaved(); }
				});
			}
			function cancel() {
				setDraft(loaded ? state.buttons.map(function (b) { return { label: b.label, text: b.text }; }) : null);
			}
			function reset() {
				props.resetButtons().then(function (res) {
					if (res && res.ok) { setDraft(null); flashSaved(); }
				});
			}
			return React.createElement("div", { className: "cfg-card", "data-qi-config": "" }, [
				loaded && rows.length === 0
					? React.createElement("p", { className: "cfg-empty", "data-qi-empty": "" }, t("noButtons"))
					: null,
				rows.length ? React.createElement("div", { className: "cfg-list", "data-qi-list": "" }, rows.map(function (b, i) {
					return React.createElement("div", { className: "cfg-row", key: i }, [
						React.createElement("div", { className: "cfg-row-main" }, [
							React.createElement("div", { className: "cfg-grid-2" }, [
								React.createElement("div", { className: "cfg-field" }, [
									React.createElement("label", { className: "cfg-label" }, t("labelField")),
									React.createElement("input", {
										className: "cfg-input dsh-qi-rowinput",
										value: b.label,
										onChange: function (e) { update(i, { label: e.target.value }); }
									})
								]),
								React.createElement("div", { className: "cfg-field" }, [
									React.createElement("label", { className: "cfg-label" }, t("textField")),
									React.createElement("input", {
										className: "cfg-input dsh-qi-rowinput",
										value: b.text,
										onChange: function (e) { update(i, { text: e.target.value }); }
									})
								])
							])
						]),
						React.createElement("div", { className: "dsh-qi-rowacts" }, [
							React.createElement("button", {
								type: "button",
								className: "cfg-btn-icon",
								title: t("moveUp"),
								disabled: i === 0,
								onClick: function () { move(i, -1); }
							}, "↑"),
							React.createElement("button", {
								type: "button",
								className: "cfg-btn-icon",
								title: t("moveDown"),
								disabled: i === rows.length - 1,
								onClick: function () { move(i, 1); }
							}, "↓"),
							React.createElement("button", {
								type: "button",
								className: "cfg-btn-icon",
								"data-tone": "error",
								title: t("delete"),
								onClick: function () { remove(i); }
							}, "✕")
						])
					]);
				})) : null,
				React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-ghost dsh-qi-add", onClick: add }, t("add")),
				React.createElement("div", { className: "cfg-note dsh-qi-preview", "data-qi-preview": "" }, [
					React.createElement("span", { className: "dsh-qi-preview-label" }, t("preview")),
					React.createElement("div", { className: "dsh-qi-strip dsh-qi-preview-strip" },
						rows.map(function (b, i) {
							var label = String(b.label || "");
							var cmd = label.charAt(0) === "/";
							return React.createElement("span", {
								key: i,
								className: "dsh-qi-pill dsh-qi-pill-static" + (cmd ? " dsh-qi-cmd" : "")
							}, label);
						})
					)
				]),
				React.createElement("div", { className: "cfg-actions" }, [
					React.createElement("button", { type: "button", className: "cfg-btn", onClick: reset }, t("reset")),
					React.createElement("button", { type: "button", className: "cfg-btn", onClick: cancel }, t("cancel")),
					React.createElement("button", {
						type: "button",
						className: "cfg-btn cfg-btn-primary",
						onClick: save
					}, flash ? t("saved") : t("save"))
				])
			]);
		}

		// ---------- 快速插入卡 · summary (折叠标题行: 图标 + 标题 + 徽标 + 实时摘要, 契约 §5.1) ----------
		// 与 item 卡共用同一个 inject 返回值 ⇒ props 面一致 (hooks.quickInsert 实时订阅 ⇒ 摘要天然响应式)
		function QuickInsertSummary(props) {
			var state = props.useQuickInsert(function (s) { return s; });
			var loaded = !!(state && state.loaded);
			var n = loaded && Array.isArray(state.buttons) ? state.buttons.length : 0;
			return React.createElement(React.Fragment, null, [
				React.createElement("span", { className: "lp-ico", key: "ico" }, "⚡"),
				React.createElement("span", { className: "lp-title", key: "title" }, "快速插入按钮"),
				React.createElement("span", { className: "lp-badge", key: "badge" }, "本地插件"),
				React.createElement("span", { className: "lp-hint", key: "hint" }, loaded ? n + " 个按钮" : "读取中…")
			]);
		}

		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约；自持 ui 状态） ──
		var pph = React.createElement;
		var PANEL_ID = "quick-insert";
		var PANEL_ORDER = 85;
		var PANEL_NS = "ui-quick-insert-panel";
		var PANEL_DICT = {
			zh: { "page.title": "输入框快捷插入", "page.sub": "输入框上方的快捷按钮行；本页与插件页本插件配置段同源", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段或本页重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "输入框快捷插入" },
			en: { "page.title": "Quick insert", "page.sub": "Quick-insert buttons above the composer; same source as this plugin's config section", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section or this page. Hidden entries move into the sidebar More menu", "entry.menu": "Quick insert" }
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
			"/* @ui-kernel:page:end */",
			"[data-pp-page=\"@ericality/dsh-quick-insert\"],[data-pp-entry=\"@ericality/dsh-quick-insert\"],.cfg-card[data-qi-config]{--pp-accent:light-dark(#b34a91,#db6eb6)}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-quick-insert")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-quick-insert";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}
		var QUICK_INSERT_ICON_WHALE = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		var QUICK_INSERT_ICON_GLYPH = [
			React.createElement("path", { d: "M8 0.95 4.2 7.1h1.55L5 11.15 9.55 5.3H8z" }),
		];
		function QUICK_INSERT_ICON(props) {
			var size = props && props.size ? props.size : 18;
			return React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#b34a91,#db6eb6)", "aria-hidden": "true" }, [
				React.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: QUICK_INSERT_ICON_WHALE }),
				React.createElement("g", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)" }, QUICK_INSERT_ICON_GLYPH)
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
				var callApi = function () { return rpc.call("/api", "quick-insert" + "/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/quick-insert", method, payload || {}); };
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
				return pph("div", { className: "dsh-pp-entry", "data-pp-entry": "@ericality/dsh-quick-insert", "data-on": on ? "1" : "0" }, [
					pph("div", { className: "dsh-pp-entry-main", key: "m" }, [
						pph("div", { className: "dsh-pp-entry-title", key: "t" }, t("entry.label")),
						pph("div", { className: "dsh-pp-entry-desc", key: "d" }, t("entry.desc"))
					]),
					pph("button", { key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false", "aria-label": t("entry.label"), className: "dsh-pp-sw", "data-pp-switch": "sidebar-entry", disabled: busy, onClick: toggle })
				]);
			};
		}
		function makeEntryCard(runtime, Card, SwitchComp) {
			return function EntryCard(props) { return pph(React.Fragment, null, [pph(SwitchComp, { key: "entry" }), pph(Card, Object.assign({}, props, { key: "card" }))]); };
		}
		function makePanelPage(runtime, EntryCard, Icon) {
			return function PanelPage(props) {
				var t = runtime.t;
				return pph("div", { className: "dsh-pp-page", "data-pp-page": "@ericality/dsh-quick-insert" }, [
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
			ctx.effect(function () { return runtime.subscribe(apply); }, "ui-quick-insert: sidebar entry sync");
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
		var inject = ["slots", "locale", "connection", "sessions", "layout"];

		function apply(ctx) {
			injectCss();
			ctx.effect(function () { return ctx.locale.register(NS, { zh: zh, en: en }); }, "ui-quick-insert: dictionaries");
			var t = ctx.locale.bind(NS);
			var controller = createController(ctx.get("connection"));

			// 1) 输入框上方按钮行 (待办条后 / 队列条前, 不与现有 dock 冲突)
			ctx.slots.inject("conversation.input.dock", function () {
				return ctx.slots.register({
					name: "conversation.input.dock",
					id: "quick-insert",
					order: 15,
					locale: NS,
					inject: function (sessionId) {
						// 会话作用域服务暂不可用时安全降级 (不抛错, 避免拖垮整个 dock 列表)
						var actx = null;
						try { actx = ctx.sessions.scope(sessionId); } catch (e) { actx = null; }
						var conversation = null;
						if (actx !== null) {
							try { conversation = actx.get("conversation"); } catch (e) { conversation = null; }
						}
						var insertText = function (text) { /* 服务不可用: 静默忽略 */ };
						if (conversation !== null) {
							insertText = function (text) {
								try {
									var shell = conversation.input.for(actx);
									var snap = shell.snapshot;
									var ta = findComposerTextarea();
									var caret = ta !== null && typeof ta.selectionStart === "number"
										? ta.selectionStart
										: snap.draft.length;
									var ok = shell.insertText(text, { start: caret, end: caret, draftRev: snap.draftRev });
									if (!ok) {
										var snap2 = shell.snapshot;
										shell.insertText(text, { start: snap2.draft.length, end: snap2.draft.length, draftRev: snap2.draftRev });
									}
									if (ta !== null) {
										ta.focus();
										var pos = caret + text.length;
										requestAnimationFrame(function () {
											try { ta.setSelectionRange(pos, pos); } catch (e) { /* 忽略 */ }
										});
									}
								} catch (e) { /* 插入失败不打扰用户 */ }
							};
						}
						return {
							hooks: { quickInsert: controller.store },
							insertText: insertText
						};
					}
				}, QuickInsertDock);
			});

			// 2) 配置卡迁到插件详情页（plugins.bundle.config，key = 包名）；旧「设置 > 本地插件」列已退役
			var cardInjected = function () {
				return {
					hooks: { quickInsert: controller.store },
					saveButtons: controller.save,
					resetButtons: controller.reset
				};
			};
			// 左栏常驻入口与页壳装配（2026-11-27 插件统一优化 d.3）
			var entryRuntime = createEntryRuntime(ctx, function (key) { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } });
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-quick-insert: panel dictionaries");
			injectPageCss();
			var EntrySwitchComp = makeEntrySwitch(entryRuntime);
			var EntryCardComp = makeEntryCard(entryRuntime, QuickInsertCard, EntrySwitchComp);
			var thisPage = makePanelPage(entryRuntime, EntryCardComp, QUICK_INSERT_ICON);
			syncSidebarEntry(ctx, entryRuntime, { id: PANEL_ID, order: PANEL_ORDER, ns: PANEL_NS, icon: QUICK_INSERT_ICON, menuRow: makeEntryMenuRow(QUICK_INSERT_ICON, ctx) });
			ctx.slots.inject("main", function () {
				return ctx.slots.register({ name: "main", key: PANEL_ID, locale: PANEL_NS, 				inject: function () { var o = cardInjected(); o.pageT = entryRuntime.t; o.entryT = entryRuntime.t; return o; } }, thisPage);
			});
			ctx.slots.inject("plugins.bundle.config", function () {
				return ctx.slots.register({
					name: "plugins.bundle.config",
					key: "@ericality/dsh-quick-insert",
					locale: NS,
					inject: cardInjected
				}, EntryCardComp);
			});
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
