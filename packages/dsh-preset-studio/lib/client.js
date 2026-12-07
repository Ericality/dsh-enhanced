window.__ModuleLoader__.load({
	id: "@ericality/dsh-preset-studio",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var h = React.createElement;

		// ═══════════════════════════════════════════════════════════════════
		// dsh-preset-studio 客户端
		//
		// 1) 左栏常驻页「预设工作室」(sidebar.panellist + main)：
		//    预设列表 / 基本信息 / 预算（守卫实时生效）/ 多条规则（文字或文件）/
		//    工具策略（按 tag 分组开关，守卫实时生效）/ 占位符快速插入 / 文件缺失告警 /
		//    快照提示词查看 / 「仅新会话生效」提示 / 手机窄屏自适应（≤640px 单列）。
		// 2) 插件页配置卡 (plugins.bundle.config, key = 包名)：
		//    左栏入口开关、待生效状态、打开工作室。
		// 3) 左栏入口开关：ui.sidebarEntry 持久化；关闭时入口收起进「更多」菜单。
		// 4) 所有读写经 /preset-studio RPC 通道（host-compat channelFace，Fetch 面）。
		// ═══════════════════════════════════════════════════════════════════

		var NS = "ui-preset-studio";
		var PANEL_ID = "preset-studio";
		var PANEL_ORDER = 32;
		var ACCENT = "#8b47f3";
		var ACCENT_DARK = "#a67bfe";

		// ---------- 文案 ----------
		var zh = {
			nav: "预设工作室",
			pageTitle: "预设工作室",
			pageSub: "改规则、预算与工具策略。规则与提示词只对新会话生效；预算与工具守卫实时生效。",
			refresh: "刷新",
			empty: "还没有托管的预设。",
			managed: "托管的预设",
			broken: "加载失败",
			builtin: "出厂",
			custom: "自定义",
			officialHint: "官方内置预设（标准模式等）不在工作室里改。",
			save: "保存",
			saving: "保存中…",
			create: "新建",
			del: "删除",
			reset: "重置出厂",
			confirmDelete: "删除预设「{name}」？已打开的会话不受影响，新会话将无法再选。",
			confirmReset: "把「{name}」恢复为出厂规则与预算？",
			name: "名称",
			order: "排序",
			desc: "一句话描述",
			budget: "预算",
			budgetHint: "守卫实时生效（改数字/切模式立即影响工具拦截）；规则文案里的数字按快照，新会话才更新。",
			modeAdvisory: "仅规则提示",
			modeAdvisoryDesc: "不拦工具；只把预算写进规则文本，模型自觉遵守。",
			modeHard: "强制拦截",
			modeHardDesc: "超过上限的工具调用会被拒绝，并提示模型基于已有证据作答。",
			searchMax: "每轮 web_search 上限",
			fetchMax: "每轮 web_fetch 上限",
			placeholder: "占位符",
			rules: "规则",
			rulesCount: "共 {n} 条 · 改动仅对新会话生效",
			addText: "＋ 文字规则",
			addFile: "＋ 文件规则",
			insert: "快速插入",
			ruleTitle: "规则标题",
			ruleTextPh: "规则内容（支持 {{budget.searchMax}} / {{budget.fetchMax}} / {{budget.mode}} 占位符）",
			rulePathPh: "文件路径（相对预设目录或绝对路径），例如 rules/style.md",
			chooseFile: "选择文件",
			fileOk: "已读取",
			fileMissing: "缺失",
			fileUnknown: "保存后检查",
			up: "上移",
			down: "下移",
			delRule: "删除",
			warnTitle: "有 {n} 条规则文件缺失",
			warnFoot: "保存不会静默通过；注入时会在提示词里标注，并要求模型在回答前告知用户。",
			pendingTitle: "有提示词改动尚未生效",
			pendingBody: "规则文案等提示词内容只对新会话生效；工具守卫已按最新预算实时生效。发起一个新会话后这条提示自动消失。",
			pendingMeta: "（{time} 保存「{name}」）",
			promptSnapshot: "查看该预设已注册的提示词快照（含规则文件清单；编辑中的内容保存后才会进入新会话）",
			error: "保存失败：{msg}",
			saved: "已保存 · 规则文案等新会话生效；工具守卫已实时生效。",
			drift: "守卫已按新预算实时拦截；规则文案将在新会话更新。",
			dirty: "有未保存的修改。",
			cfgTitle: "预设工作室",
			cfgDesc: "可视化编辑预设规则与预算。",
			sidebarOn: "在左侧插件栏显示「预设工作室」",
			sidebarHint: "关闭后仍可从本卡打开；设置随插件保存。",
			openStudio: "打开预设工作室",
			accentNote: "强调色沿用插件家族色 #4d6bfe，与其它插件一致。",
			menuEntry: "预设工作室",
			loadFailed: "加载失败：{msg}",
			badId: "预设 id 只能用小写字母、数字和连字符",
			tabRules: "规则与预算",
			tabTools: "工具",
			toolsTitle: "工具策略",
			toolsHint: "控制该预设会话能看到哪些宿主工具。插件本体不卸载，其它预设不受影响；守卫实时生效。",
			toolsEnabled: "启用工具策略",
			toolsMode: "模式",
			modeAll: "不限制",
			modeAllDesc: "所有宿主工具都可见（默认）。",
			modeAllow: "仅勾选",
			modeAllowDesc: "白名单：只放行勾选的标签与工具，其余屏蔽。",
			modeDeny: "屏蔽勾选",
			modeDenyDesc: "黑名单：只屏蔽勾选的标签与工具，其余放行。",
			toolsAllow: "允许",
			toolsDeny: "屏蔽",
			toolsDefault: "默认",
			tagAllowHint: "开关含义：打开＝允许该组工具",
			tagDenyHint: "开关含义：打开＝屏蔽该组工具",
			toolsAllModeHint: "当前为「不限制」：工具全部可见，标签开关不生效；切到「仅勾选」或「屏蔽勾选」后可逐组开关。",
			toolsSelectAll: "全部允许",
			toolsClear: "全部屏蔽",
			toolsExpand: "展开工具",
			toolsCollapse: "收起工具",
			toolsCount: "{n} 个工具",
			toolsGuardOk: "守卫已生效：屏蔽 {deny} 项 · 可见 {visible} 项",
			toolsGuardNone: "守卫尚未上报读数（≤2 秒内刷新）",
			toolsGuardError: "守卫报错：{msg}",
			toolsLegacy: "已从宿主适配层迁移旧开关（{n} 项）；旧面板不再生效。",
			toolsSavedNote: "工具策略由守卫实时生效（≤2 秒）；规则文案仍只对新会话生效。",
			toolsEmpty: "宿主当前没有可管理的全局工具。",
			toolsTagCount: "{n} 项",
			toolsOther: "其它",
			toolsBlockedByTag: "标签已屏蔽",
			toolsNeedCatalog: "正在读取工具目录…",
		};
		var en = {
			nav: "Preset Studio",
			pageTitle: "Preset Studio",
			pageSub: "Edit rules and budget. Rules and prompts apply to new sessions only; the budget guard applies immediately.",
			refresh: "Refresh",
			empty: "No managed presets yet.",
			managed: "Managed presets",
			broken: "Failed to load",
			builtin: "Built-in",
			custom: "Custom",
			officialHint: "Official built-in presets are not edited here.",
			save: "Save",
			saving: "Saving…",
			create: "New",
			del: "Delete",
			reset: "Reset",
			confirmDelete: "Delete preset \"{name}\"? Running sessions are unaffected; new sessions can no longer select it.",
			confirmReset: "Reset \"{name}\" to factory rules and budget?",
			name: "Name",
			order: "Order",
			desc: "Description",
			budget: "Budget",
			budgetHint: "The guard applies immediately; numbers in rule text follow the snapshot and update on new sessions.",
			modeAdvisory: "Rules only",
			modeAdvisoryDesc: "No tool blocking; the budget is only written into rule text.",
			modeHard: "Enforce",
			modeHardDesc: "Calls above the limit are rejected with a message to answer from existing evidence.",
			searchMax: "web_search per turn",
			fetchMax: "web_fetch per turn",
			placeholder: "Placeholders",
			rules: "Rules",
			rulesCount: "{n} rule(s) · changes apply to new sessions",
			addText: "+ Text rule",
			addFile: "+ File rule",
			insert: "Quick insert",
			ruleTitle: "Rule title",
			ruleTextPh: "Rule text (supports {{budget.searchMax}} / {{budget.fetchMax}} / {{budget.mode}})",
			rulePathPh: "File path (relative to preset dir or absolute), e.g. rules/style.md",
			chooseFile: "Choose file",
			fileOk: "Loaded",
			fileMissing: "Missing",
			fileUnknown: "Checked on save",
			up: "Up",
			down: "Down",
			delRule: "Delete",
			warnTitle: "{n} rule file(s) missing",
			warnFoot: "Saving is not blocked silently; injection marks the failure and asks the model to tell the user.",
			pendingTitle: "Prompt changes not yet in effect",
			pendingBody: "Rule text and other prompt content apply to new sessions only; the budget guard already uses latest numbers. This notice clears when a new session starts.",
			pendingMeta: " (saved {time} for \"{name}\")",
			promptSnapshot: "View the registered prompt snapshot (with rule-file manifest)",
			error: "Save failed: {msg}",
			saved: "Saved · prompt content applies to new sessions; the budget guard is already live.",
			drift: "The guard already enforces the new budget; rule text updates on new sessions.",
			dirty: "Unsaved changes.",
			cfgTitle: "Preset Studio",
			cfgDesc: "Edit preset rules and budget visually.",
			sidebarOn: "Show \"Preset Studio\" in the left plugin rail",
			sidebarHint: "When off, open it from this card; the setting is saved with the plugin.",
			openStudio: "Open Preset Studio",
			accentNote: "Accent follows the plugin family color #4d6bfe, consistent with other plugins.",
			menuEntry: "Preset Studio",
			loadFailed: "Load failed: {msg}",
			badId: "Preset ids use lowercase letters, digits and hyphens only",
			tabRules: "Rules & budget",
			tabTools: "Tools",
			toolsTitle: "Tool policy",
			toolsHint: "Choose which host tools sessions of this preset can see. Plugins stay loaded and other presets are unaffected; the guard applies live.",
			toolsEnabled: "Enable tool policy",
			toolsMode: "Mode",
			modeAll: "Unrestricted",
			modeAllDesc: "Every host tool is visible (default).",
			modeAllow: "Only selected",
			modeAllowDesc: "Allowlist: only selected tags/tools, the rest are blocked.",
			modeDeny: "Block selected",
			modeDenyDesc: "Denylist: only selected tags/tools are blocked, the rest stay.",
			toolsAllow: "Allowed",
			toolsDeny: "Blocked",
			toolsDefault: "Default",
			tagAllowHint: "On = allow this group",
			tagDenyHint: "On = block this group",
			toolsAllModeHint: "Mode is Unrestricted: all tools are visible and tag switches do nothing. Switch to Only selected or Block selected to use tags.",
			toolsSelectAll: "Allow all",
			toolsClear: "Block all",
			toolsExpand: "Show tools",
			toolsCollapse: "Hide tools",
			toolsCount: "{n} tools",
			toolsGuardOk: "Guard active: {deny} blocked, {visible} visible",
			toolsGuardNone: "No guard reading yet (refreshes within 2s)",
			toolsGuardError: "Guard error: {msg}",
			toolsLegacy: "Legacy switches migrated from the host adaptation layer ({n}); the old panel no longer applies.",
			toolsSavedNote: "Tool policy applies live via the guard (within 2s); rule text still applies to new sessions only.",
			toolsEmpty: "No host-global tools available.",
			toolsTagCount: "{n}",
			toolsOther: "Other",
			toolsBlockedByTag: "Tag blocked",
			toolsNeedCatalog: "Loading tool catalog…",
		};

		// ---------- CSS ----------
		var CSS = ''
			+ '.ps-page{--ps-accent:light-dark(' + ACCENT + ',' + ACCENT_DARK + ');display:flex;flex-direction:column;height:100%;min-height:0;color:var(--dsw-alias-label-primary);font:14px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",system-ui,sans-serif}'
			// ★手机适配根因：宿主全局样式不保证 box-sizing，输入框/按钮用 content-box 时 100%+内边距会撑破容器
			//   ⇒ 页面内统一 border-box（2026-12-07 真机 390 宽实测：.ps-inner 430/390、.ps-row2 354/332）。
			+ '.ps-page,.ps-page *,.ps-page *::before,.ps-page *::after,.ps-cfg,.ps-cfg *{box-sizing:border-box}'
			+ '.ps-inner{box-sizing:border-box;max-width:1080px;width:100%;margin:0 auto;padding:22px 20px 40px;display:flex;flex-direction:column;min-height:0;flex:1;overflow:auto}'
			+ '.ps-head{display:flex;align-items:center;gap:10px;margin-bottom:4px}'
			+ '.ps-ico{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:var(--ps-accent);background:color-mix(in srgb,var(--ps-accent) 14%,transparent);flex:none}'
			+ '.ps-title{font-size:18px;font-weight:600}'
			+ '.ps-sub{color:var(--dsw-alias-label-secondary);font-size:13px;margin:0 0 14px}'
			+ '.ps-head .ps-actions{margin-left:auto;display:flex;gap:8px}'
			+ '.ps-btn{appearance:none;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer}'
			+ '.ps-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}'
			+ '.ps-btn.primary{background:var(--ps-accent);border-color:var(--ps-accent);color:#fff}'
			+ '.ps-btn.primary:hover{filter:brightness(1.06)}'
			+ '.ps-btn.danger{color:var(--dsw-alias-state-error-primary)}'
			+ '.ps-btn.small{padding:2px 8px;font-size:12px;border-radius:6px}'
			+ '.ps-btn[disabled]{opacity:.55;cursor:default}'
			+ '.ps-pending{border:1px solid color-mix(in srgb,var(--ps-accent) 55%,transparent);background:color-mix(in srgb,var(--ps-accent) 10%,transparent);border-radius:10px;padding:9px 12px;margin:0 0 12px;font-size:12.5px;line-height:1.6}'
			+ '.ps-pending b{color:var(--ps-accent)}'
			+ '.ps-grid{display:grid;grid-template-columns:250px minmax(0,1fr);gap:14px;align-items:start}'
			+ '.ps-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:12px}'
			+ '.ps-list{padding:8px}'
			+ '.ps-listhead{display:flex;justify-content:space-between;color:var(--dsw-alias-label-tertiary);font-size:12px;padding:6px 8px 8px}'
			+ '.ps-preset{width:100%;text-align:left;appearance:none;border:1px solid transparent;background:transparent;color:inherit;border-radius:9px;padding:8px 10px;cursor:pointer;display:flex;flex-direction:column;gap:2px}'
			+ '.ps-preset:hover{background:var(--dsw-alias-interactive-bg-hover)}'
			+ '.ps-preset[aria-selected="true"]{background:color-mix(in srgb,var(--ps-accent) 14%,transparent);border-color:var(--ps-accent)}'
			+ '.ps-preset .nm{display:flex;align-items:center;gap:6px;font-weight:600;font-size:13.5px}'
			// 2026-12-07 用户现场：预设卡描述原先 nowrap+ellipsis 在窄卡/真机字体下被卡片直接裁字（无省略号）⇒ 改两行折行 + 行尾省略
			+ '.ps-preset{width:100%;min-width:0;text-align:left}'
			+ '.ps-preset .ds{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;white-space:normal;overflow-wrap:anywhere;overflow:hidden}'
			+ '.ps-preset .id{color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px}'
			+ '.ps-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary);flex:none}'
			+ '.ps-dot.bad{background:var(--dsw-alias-state-error-primary)}'
			+ '.ps-tag{font-size:10.5px;border-radius:5px;padding:0 5px;border:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-tertiary);line-height:16px;white-space:nowrap}'
			+ '.ps-tag.bad{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent)}'
			+ '.ps-tag.ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 40%,transparent)}'
			+ '.ps-editor{padding:16px}'
			+ '.ps-ehead{display:flex;align-items:flex-start;gap:12px;margin-bottom:12px;flex-wrap:wrap}'
			+ '.ps-ehead .t{font-size:16px;font-weight:600}'
			+ '.ps-ehead .m{color:var(--dsw-alias-label-tertiary);font-size:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}'
			+ '.ps-eactions{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}'
			+ '.ps-field{margin-bottom:12px}'
			+ '.ps-field label{display:block;font-size:12.5px;color:var(--dsw-alias-label-secondary);margin-bottom:5px}'
			+ '.ps-field input,.ps-field textarea,.ps-field select{width:100%;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border-radius:8px;padding:8px 10px;font:inherit}'
			+ '.ps-field input:focus,.ps-field textarea:focus{outline:none;border-color:var(--ps-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--ps-accent) 18%,transparent)}'
			+ '.ps-row2{display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:12px}'
			+ '.ps-row3{display:grid;grid-template-columns:minmax(0,1fr) minmax(96px,120px) minmax(96px,120px);gap:12px;align-items:end}'
			+ '.ps-row3 .ps-field{min-width:0;margin-bottom:0}'
			+ '.ps-field-wide{grid-column:1/-1}'
			+ '.ps-ph{border:1px dashed var(--dsw-alias-border-l3);border-radius:8px;padding:8px 10px;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere;word-break:break-word}'
			+ '.ps-block{border-top:1px dashed var(--dsw-alias-border-l2);margin-top:14px;padding-top:12px}'
			+ '.ps-blockhead{display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}'
			+ '.ps-blockhead .bt{font-size:13.5px;font-weight:600}'
			+ '.ps-hint{color:var(--dsw-alias-label-tertiary);font-size:12px;margin:4px 0 0}'
			+ '.ps-blockhead .ps-hint{margin-left:auto;min-width:0;flex:1 1 220px;text-align:right;white-space:normal;overflow-wrap:anywhere}'
			+ '.ps-modecards{display:grid;grid-template-columns:1fr 1fr;gap:10px}'
			+ '.ps-mode{border:1px solid var(--dsw-alias-border-l3);border-radius:10px;padding:10px 12px;cursor:pointer;background:var(--dsw-alias-bg-layer-2)}'
			+ '.ps-mode[aria-checked="true"]{border-color:var(--ps-accent);background:color-mix(in srgb,var(--ps-accent) 12%,transparent)}'
			+ '.ps-mode .mt{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600}'
			+ '.ps-mode .md{color:var(--dsw-alias-label-tertiary);font-size:12px;margin-top:3px;line-height:1.5}'
			+ '.ps-accent{width:8px;height:8px;border-radius:2px;background:var(--ps-accent);display:inline-block;flex:none}'
			+ '.ps-rule{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:10px;margin-bottom:8px;background:var(--dsw-alias-bg-layer-2)}'
			+ '.ps-rulehead{display:flex;align-items:center;gap:8px;margin-bottom:8px}'
			+ '.ps-rulehead input.title{flex:1;min-width:0;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border-radius:7px;padding:5px 8px;font:inherit;font-size:12.5px}'
			+ '.ps-ruleact{display:flex;gap:4px;margin-left:auto}'
			+ '.ps-rule textarea{width:100%;min-height:74px;resize:vertical;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border-radius:8px;padding:8px 10px;font:inherit;font-size:12.5px;line-height:1.6}'
			+ '.ps-pathrow{display:flex;gap:8px;align-items:center}'
			+ '.ps-pathrow input{flex:1;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border-radius:7px;padding:6px 9px;font:inherit;font-size:12.5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}'
			+ '.ps-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0}'
			+ '.ps-chip{appearance:none;border:1px dashed var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-secondary);border-radius:999px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}'
			+ '.ps-chip:hover{border-color:var(--ps-accent);color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--ps-accent) 10%,transparent)}'
			+ '.ps-warn{border:1px solid color-mix(in srgb,var(--dsw-alias-state-warning-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warning-primary) 10%,transparent);border-radius:10px;padding:9px 12px;font-size:12.5px;margin:10px 0;line-height:1.6}'
			+ '.ps-warn b{color:var(--dsw-alias-state-warning-primary)}'
			+ '.ps-err{color:var(--dsw-alias-state-error-primary);font-size:12.5px;margin:6px 0 0}'
			+ '.ps-ok{color:var(--dsw-alias-state-success-primary);font-size:12.5px;margin:6px 0 0}'
			+ '.ps-details{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);padding:8px 10px;margin-top:10px}'
			+ '.ps-details summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:12.5px}'
			+ '.ps-details pre{white-space:pre-wrap;word-break:break-word;margin:8px 0 0;font:12px/1.65 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-label-secondary);max-height:260px;overflow:auto}'
			+ '.ps-note{margin-top:14px;border-top:1px dashed var(--dsw-alias-border-l2);padding-top:10px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.7}'
			+ '.ps-empty{color:var(--dsw-alias-label-tertiary);font-size:13px;padding:16px}'
			+ '.ps-cfg{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:12px 14px}'
			+ '.ps-cfg .cfghead{display:flex;align-items:center;gap:8px;margin-bottom:8px}'
			+ '.ps-cfg .cfgitle{font-weight:600;font-size:14px}'
			+ '.ps-cfgrow{display:flex;align-items:center;gap:10px;padding:6px 0}'
			+ '.ps-cfgrow .ct{font-size:13px}'
			+ '.ps-cfgrow .cd{color:var(--dsw-alias-label-tertiary);font-size:12px}'
			+ '.ps-sw{appearance:none;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);border-radius:999px;width:38px;height:22px;padding:2px;cursor:pointer;position:relative;flex:none}'
			+ '.ps-sw i{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-tertiary);transition:.15s}'
			+ '.ps-sw[aria-checked="true"]{background:color-mix(in srgb,var(--ps-accent) 18%,transparent);border-color:var(--ps-accent)}'
			+ '.ps-sw[aria-checked="true"] i{margin-left:16px;background:var(--ps-accent)}'
			+ '.ps-menurow{display:flex;align-items:center;gap:8px;width:100%;appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-primary);padding:6px 8px;border-radius:6px;cursor:pointer;font:inherit}'
			+ '.ps-menurow:hover{background:var(--dsw-alias-interactive-bg-hover)}'
			+ '.ps-toastline{font-size:12px;color:var(--dsw-alias-label-tertiary)}'
			// 900 断点：单列轨道必须 minmax(0,1fr)（纯 1fr 的 min=auto 会被卡片 min-content 撑到 360+，2026-12-07 真机 360 宽实测）
			+ '.ps-grid>*,.ps-card{min-width:0}'
			+ '@media(max-width:900px){.ps-grid{grid-template-columns:minmax(0,1fr)}.ps-modecards{grid-template-columns:1fr}.ps-row3{grid-template-columns:1fr}}'
			// —— 工具策略页（0.1.3）——
			+ '.ps-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2);margin:0 0 12px;min-width:0}'
			+ '.ps-tab{box-sizing:border-box;font:inherit;font-size:12.5px;font-weight:600;line-height:18px;height:30px;padding:0 12px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}'
			+ '.ps-tab[aria-selected="true"]{color:var(--ps-accent);border-bottom-color:var(--ps-accent)}'
			+ '.ps-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:2px 0 10px;min-width:0}'
			+ '.ps-seg{display:inline-flex;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;overflow:hidden;flex:none;max-width:100%}'
			+ '.ps-seg button{box-sizing:border-box;font:inherit;font-size:12px;line-height:16px;padding:5px 9px;border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;min-width:0}'
			+ '.ps-seg button[aria-checked="true"]{background:color-mix(in srgb,var(--ps-accent) 16%,transparent);color:var(--dsw-alias-label-primary);font-weight:600}'
			+ '.ps-tagbox{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;margin-top:10px;overflow:hidden;min-width:0}'
			+ '.ps-tagrow{display:flex;align-items:center;gap:8px;padding:8px 10px;min-width:0;flex-wrap:wrap}'
			+ '.ps-tagrow .nm{flex:1;min-width:0;font-weight:600;font-size:13px;overflow-wrap:anywhere}'
			+ '.ps-tagrow .cnt{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums}'
			+ '.ps-tagrow .st{flex:none;font-size:10.5px;font-weight:700;border-radius:999px;padding:0 7px;line-height:17px;border:1px solid transparent}'
			+ '.ps-tagrow .st.allow{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 40%,transparent)}'
			+ '.ps-tagrow .st.deny{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent)}'
			+ '.ps-tagrow .st.def{color:var(--dsw-alias-label-tertiary);border-color:var(--dsw-alias-border-l2)}'
			+ '.ps-toolrows{padding:2px 10px 8px 14px;display:flex;flex-direction:column;gap:5px;min-width:0}'
			+ '.ps-toolrow{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}'
			+ '.ps-toolrow .nm{flex:1;min-width:0;font-size:12.5px;overflow-wrap:anywhere;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}'
			+ '.ps-toolrow .src{flex:none;font-size:10.5px;color:var(--dsw-alias-label-tertiary)}'
			+ '.ps-toolrow .st{flex:none;font-size:10.5px;font-weight:700;border-radius:999px;padding:0 6px;line-height:16px}'
			+ '.ps-toolrow .st.allow{color:var(--dsw-alias-state-success-primary)}'
			+ '.ps-toolrow .st.deny{color:var(--dsw-alias-state-error-primary)}'
			+ '.ps-toolrow .st.def{color:var(--dsw-alias-label-tertiary)}'
			+ '.ps-sw.sm{width:32px;height:18px}'
			+ '.ps-sw.sm i{width:12px;height:12px}'
			+ '.ps-sw.sm[aria-checked="true"] i{margin-left:14px}'
			+ '.ps-guardline{display:flex;flex-wrap:wrap;gap:6px 12px;color:var(--dsw-alias-label-tertiary);font-size:11.5px;margin:6px 0 0;min-width:0}'
			+ '.ps-legacy{color:var(--dsw-alias-label-tertiary);font-size:11.5px;margin:4px 0 0}'
			+ '.ps-tools-note{color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:1.6;margin-top:10px}'
			+ '.ps-warnline{color:var(--dsw-alias-state-error-primary);font-size:12px;margin-top:6px}'
			+ '@media(max-width:640px){.ps-inner{padding:14px 12px 28px}.ps-head{flex-wrap:wrap}.ps-title{font-size:16px}.ps-sub{font-size:12px}.ps-actions{flex-wrap:wrap;width:100%;justify-content:flex-end}.ps-ehead{flex-direction:column;align-items:stretch}.ps-eactions{margin-left:0;justify-content:flex-end}.ps-row2{grid-template-columns:1fr}.ps-toolbar{gap:6px}.ps-tagrow{padding:8px}.ps-toolrows{padding:0 8px 8px 10px}.ps-rulehead{flex-wrap:wrap}.ps-rulehead input.title{flex-basis:100%;order:3}.ps-ruleact{margin-left:auto}}';

		var styleTagId = "@ericality/dsh-preset-studio/studio.css";
		function injectCss() {
			if (typeof document === "undefined") return;
			if (document.querySelector('style[data-plugin-css="' + styleTagId + '"]') !== null) return;
			var tag = document.createElement("style");
			tag.dataset.plugin = "@ericality/dsh-preset-studio";
			tag.dataset.pluginCss = styleTagId;
			tag.textContent = CSS;
			document.head.appendChild(tag);
		}

		// ---------- 图标 ----------
		function PsIcon(props) {
			var size = (props && props.size) || 18;
			return React.createElement("svg", {
				xmlns: "http://www.w3.org/2000/svg",
				style: { color: "light-dark(#8b47f3, #a67bfe)" },
				viewBox: "0 0 24 24",
				width: size,
				height: size,
				fill: "currentColor",
				"aria-hidden": "true",
				dangerouslySetInnerHTML: { __html: "<path transform=\"translate(0.46 12.05) scale(0.13158)\" fill-rule=\"evenodd\" d=\"M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z\"/>\n  <g transform=\"translate(11.35 1.15) scale(0.88)\"><path d=\"M6.3 0.6 12.2 3.7 6.3 6.8 0.4 3.7z\"/>\n    <path d=\"M1.9 5.6 0.4 6.4 6.3 9.5 12.2 6.4 10.7 5.6 6.3 7.9z\"/>\n    <path d=\"M1.9 8.6 0.4 9.4 6.3 12.5 12.2 9.4 10.7 8.6 6.3 10.9z\"/></g>" }
			});
		}
		var faceMode = null;
		/** 通道能力探测：Fetch 面不存在/响应非法时回落旧通道（rc.1 旧宿主）。业务错误不回落。 */
		function isChannelMissing(result) {
			if (!result || result.ok !== false) return false;
			var code = String((result.error && result.error.code) || "");
			var msg = String((result.error && result.error.message) || "");
			return /^(connection|gateway)\//.test(code)
				|| /invalid server-response|not found|unavailable|unknown route|no such channel/i.test(msg);
		}
		function faceRpc(rpc, endpoint, payload) {
			var callApi = function () { return rpc.call("/api", "preset-studio/" + endpoint, payload || {}); };
			var callLegacy = function () { return rpc.call("/preset-studio", endpoint, payload || {}); };
			if (faceMode === "api") return Promise.resolve(callApi());
			if (faceMode === "legacy") return Promise.resolve(callLegacy());
			return Promise.resolve(callApi()).then(function (r) {
				if (isChannelMissing(r)) { faceMode = "legacy"; return callLegacy(); }
				faceMode = "api"; return r;
			}, function () { faceMode = "legacy"; return callLegacy(); });
		}

		function createController(connection) {
			var state = { status: "idle", error: null, data: null };
			var subs = new Set();
			function set(patch) {
				state = Object.assign({}, state, patch);
				subs.forEach(function (fn) { try { fn(state); } catch (e) { /* 订阅方异常不影响其它 */ } });
			}
			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, endpoint, payload || {}).then(function (result) {
					return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}, function (err) {
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			var controller = {
				get: function () { return state; },
				subscribe: function (fn) { subs.add(fn); return function () { subs.delete(fn); }; },
				call: call,
				load: function () {
					set({ status: state.status === "idle" ? "loading" : state.status });
					return call("state", {}).then(function (res) {
						if (res && res.ok && res.value) { set({ status: "ready", error: null, data: res.value }); return res.value; }
						set({ status: "error", error: (res && res.error && res.error.message) || "load-failed" });
						return undefined;
					});
				}
			};
			return controller;
		}

		// ---------- 工具函数 ----------
		function substitute(text, budget) {
			return String(text == null ? "" : text).replace(/\{\{\s*budget\.(searchMax|fetchMax|mode)\s*\}\}/g, function (_m, k) {
				return budget && budget[k] !== undefined ? String(budget[k]) : "{{budget." + k + "}}";
			});
		}
		function timeLabel(iso) {
			try {
				var d = new Date(iso);
				return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
			} catch (e) { return ""; }
		}
		function deepCopy(value) { return JSON.parse(JSON.stringify(value)); }
		function friendlyFileError(err) {
			var code = String(err || "");
			if (code.indexOf("EACCES") !== -1 || code.indexOf("EPERM") !== -1) return "无读取权限";
			if (code.indexOf("ENOENT") !== -1) return "文件不存在";
			if (code.indexOf("EISDIR") !== -1) return "路径是目录";
			if (code.indexOf("空") !== -1) return "文件内容为空";
			return code || "读取失败";
		}
		function findPreset(data, id) {
			if (!data || !Array.isArray(data.presets)) return undefined;
			return data.presets.find(function (p) { return p.id === id; });
		}

		// ---------- 组件：挂起提示 ----------
		function PendingBox(props) {
			var pending = props.pending;
			var t = props.t;
			if (!pending) return null;
			return h("div", { className: "ps-pending", role: "status" }, [
				h("div", { key: "l" }, [
					h("b", { key: "t" }, t("pendingTitle")),
					h("br", { key: "br" }),
					t("pendingBody"),
					h("span", { key: "m", style: { color: "var(--dsw-alias-label-tertiary)" }, "data-ps-pending-meta": "1" },
						t("pendingMeta", { time: timeLabel(pending.at), name: props.name || pending.presetId || "" }))
				])
			]);
		}

		// ---------- 组件：页面 ----------
		function StudioPage(props) {
			var t = props.t;
			var controller = props.controller;
			var versionS = React.useState(0);
			var version = versionS[0], bump = versionS[1];
			var selectedS = React.useState("");
			var selected = selectedS[0], setSelected = selectedS[1];
			var draftS = React.useState(null);
			var draft = draftS[0], setDraft = draftS[1];
			var dirtyS = React.useState(false);
			var dirty = dirtyS[0], setDirty = dirtyS[1];
			var msgS = React.useState(null);
			var msg = msgS[0], setMsg = msgS[1];
			var errS = React.useState(null);
			var err = errS[0], setErr = errS[1];
			var busyS = React.useState(false);
			var busy = busyS[0], setBusy = busyS[1];
			var focused = React.useRef(null);
			var fileInputRef = React.useRef(null);
			var pendingRuleRef = React.useRef(null);
			// 0.1.3：编辑区分「规则与预算」/「工具」两页；工具目录按需拉取（tools.get）。
			var tabS = React.useState("rules");
			var tab = tabS[0], setTab = tabS[1];
			var toolsSnapS = React.useState(null);
			var toolsSnap = toolsSnapS[0], setToolsSnap = toolsSnapS[1];
			var toolsErrS = React.useState(null);
			var toolsErr = toolsErrS[0], setToolsErr = toolsErrS[1];
			var expandedS = React.useState({});
			var expandedMap = expandedS[0], setExpandedMap = expandedS[1];
			function loadTools() {
				setToolsErr(null);
				controller.call("tools.get", {}).then(function (res) {
					if (res && res.ok && res.value) setToolsSnap(res.value);
					else setToolsErr((res && res.error && res.error.message) || "tools-load-failed");
				});
			}
			function toggleExpand(tagId) {
				setExpandedMap(function (prev) {
					var next = Object.assign({}, prev);
					next[tagId] = !next[tagId];
					return next;
				});
			}

			React.useEffect(function () {
				var off = controller.subscribe(function () { bump(function (n) { return n + 1; }); });
				if (controller.get().status === "idle") controller.load();
				return off;
			}, []);
			React.useEffect(function () { if (tab === "tools") loadTools(); }, [tab, version]);

			var data = controller.get().data;
			React.useEffect(function () {
				if (!data) return;
				var ids = (data.presets || []).map(function (p) { return p.id; });
				if (ids.length === 0) { setDraft(null); return; }
				if (!selected || ids.indexOf(selected) === -1) { setSelected(ids[0]); return; }
				if (!dirty) setDraft(deepCopy(findPreset(data, selected)));
			}, [version, selected, dirty]);
			var data = controller.get().data;
			var preset = data && draft ? findPreset(data, draft.id) : undefined;
			function t2(key, sub) { return t(key, sub || {}); }

			// ---------- 工具策略（预设级；与 guard 的服务端口径一致） ----------
			function toolsPolicyOf(presetObj) {
				var raw = presetObj && presetObj.tools && typeof presetObj.tools === "object" ? presetObj.tools : {};
				var mode = raw.mode === "allow" || raw.mode === "deny" ? raw.mode : "all";
				function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : []; }
				return {
					schema: 1,
					enabled: raw.enabled !== false,
					mode: mode,
					allowTags: arr(raw.allowTags),
					allowTools: arr(raw.allowTools),
					denyTags: arr(raw.denyTags),
					denyTools: arr(raw.denyTools)
				};
			}
			function uniq(list) { var out = []; for (var i = 0; i < list.length; i += 1) if (out.indexOf(list[i]) < 0) out.push(list[i]); return out; }
			function tagStateOf(policy, tagId) {
				if (policy.allowTags.indexOf(tagId) >= 0) return "allow";
				if (policy.denyTags.indexOf(tagId) >= 0) return "deny";
				return "default";
			}
			function tagToolNames(tagId, catalog) {
				if (!catalog) return [];
				for (var i = 0; i < catalog.tags.length; i += 1) if (catalog.tags[i].id === tagId) return catalog.tags[i].tools || [];
				return [];
			}
			function toolAllowedByPolicy(policy, toolName, tagId) {
				if (policy.enabled === false || policy.mode === "all") return true;
				if (policy.denyTools.indexOf(toolName) >= 0) return false;
				if (policy.mode === "allow") return policy.allowTools.indexOf(toolName) >= 0 || policy.allowTags.indexOf(tagId) >= 0;
				// deny：标签或单工具被屏蔽即不可见
				return !(policy.denyTags.indexOf(tagId) >= 0);
			}
			function mutateTools(mutator) {
				edit(function (p) {
					var policy = toolsPolicyOf(p);
					mutator(policy);
					p.tools = policy;
				});
			}
			function setToolsEnabled(next) { mutateTools(function (policy) { policy.enabled = next; }); }
			function setToolsMode(mode) { mutateTools(function (policy) { policy.mode = mode; }); }
			function toggleTag(tagId) {
				mutateTools(function (policy) {
					if (policy.mode === "all") return;
					var key = policy.mode === "allow" ? "allowTags" : "denyTags";
					var other = policy.mode === "allow" ? "denyTags" : "allowTags";
					var at = policy[key].indexOf(tagId);
					if (at >= 0) policy[key].splice(at, 1);
					else policy[key].push(tagId);
					// 同一条标签不允许同时出现在 allow/deny
					var ot = policy[other].indexOf(tagId);
					if (ot >= 0) policy[other].splice(ot, 1);
				});
			}
			function toggleTool(toolName, tagId) {
				mutateTools(function (policy) {
					if (policy.mode === "all") return;
					var allowed = toolAllowedByPolicy(policy, toolName, tagId);
					if (policy.mode === "allow") {
						if (allowed) {
							if (policy.allowTags.indexOf(tagId) >= 0) policy.denyTools = uniq(policy.denyTools.concat([toolName]));
							else policy.allowTools = policy.allowTools.filter(function (n) { return n !== toolName; });
						} else {
							policy.denyTools = policy.denyTools.filter(function (n) { return n !== toolName; });
							policy.allowTools = uniq(policy.allowTools.concat([toolName]));
						}
					} else {
						if (allowed) policy.denyTools = uniq(policy.denyTools.concat([toolName]));
						else policy.denyTools = policy.denyTools.filter(function (n) { return n !== toolName; });
					}
				});
			}
			function toolsAllowAll(catalog) {
				mutateTools(function (policy) {
					policy.mode = "allow";
					policy.allowTags = catalog ? catalog.tags.map(function (tag) { return tag.id; }) : policy.allowTags.slice();
					policy.allowTools = [];
					policy.denyTags = [];
					policy.denyTools = [];
				});
			}
			function toolsBlockAll() {
				mutateTools(function (policy) {
					policy.mode = "allow";
					policy.allowTags = [];
					policy.allowTools = [];
					policy.denyTags = [];
					policy.denyTools = [];
				});
			}

			function pick(id) {
				if (dirty && !window.confirm(t("dirty"))) return;
				setSelected(id);
				setDirty(false);
				setMsg(null);
				setErr(null);
			}
			function edit(mutator) {
				if (!draft) return;
				var next = deepCopy(draft);
				mutator(next);
				setDraft(next);
				setDirty(true);
				setMsg(null);
			}
			function doSave() {
				if (!draft || busy) return;
				setBusy(true); setErr(null); setMsg(null);
				controller.call("save", {
					id: draft.id,
					name: draft.name,
					description: draft.description,
					order: draft.order,
					budget: draft.budget,
					tools: toolsPolicyOf(draft),
					rules: draft.rules
				}).then(function (res) {
					setBusy(false);
					if (res && res.ok && res.value) {
						controller.load();
						setDirty(false);
						setMsg(t("saved"));
					} else {
						setErr(t("error", { msg: (res && res.error && res.error.message) || "unknown" }));
					}
				});
			}
			function doCreate() {
				var id = "preset-" + Date.now().toString(36);
				controller.call("create", { from: draft ? draft.id : "assistant", id: id, name: "新预设" }).then(function (res) {
					if (res && res.ok) {
						setDirty(false);
						controller.load().then(function () { setSelected(id); });
					} else setErr(t("error", { msg: (res && res.error && res.error.message) || "unknown" }));
				});
			}
			function doDelete() {
				if (!draft) return;
				if (!window.confirm(t("confirmDelete", { name: draft.name }))) return;
				controller.call("delete", { id: draft.id }).then(function (res) {
					if (res && res.ok) { controller.load(); }
					else setErr(t("error", { msg: (res && res.error && res.error.message) || "unknown" }));
				});
			}
			function doReset() {
				if (!draft) return;
				if (!window.confirm(t("confirmReset", { name: draft.name }))) return;
				controller.call("reset", { id: draft.id }).then(function (res) {
					if (res && res.ok) { controller.load(); setDirty(false); }
					else setErr(t("error", { msg: (res && res.error && res.error.message) || "unknown" }));
				});
			}
			function addRule(kind) {
				edit(function (p) {
					p.rules = Array.isArray(p.rules) ? p.rules : [];
					p.rules.push(kind === "file"
						? { id: "rule-" + Date.now().toString(36), kind: "file", title: "文件规则", path: "" }
						: { id: "rule-" + Date.now().toString(36), kind: "text", title: "新规则", text: "" });
				});
			}
			function moveRule(index, delta) {
				edit(function (p) {
					var next = index + delta;
					if (next < 0 || next >= p.rules.length) return;
					var tmp = p.rules[index]; p.rules[index] = p.rules[next]; p.rules[next] = tmp;
				});
			}
			function insertSentence(tpl) {
				if (!tpl) return;
				var target = focused.current;
				if (!target || !target.isConnected) {
					var first = document.querySelector('.ps-rule textarea[data-ps-rule-text]');
					target = first || null;
				}
				if (!target) { setErr("请先添加一条文字规则"); return; }
				var start = target.selectionStart == null ? target.value.length : target.selectionStart;
				var end = target.selectionEnd == null ? target.value.length : target.selectionEnd;
				var before = target.value.slice(0, start);
				var after = target.value.slice(end);
				var glue = before && !/\s$/.test(before) ? "\n" : "";
				target.value = before + glue + tpl.text + after;
				var id = target.getAttribute("data-ps-rule");
				var value = target.value;
				edit(function (p) {
					for (var i = 0; i < p.rules.length; i += 1) if (p.rules[i].id === id) p.rules[i].text = value;
				});
			}
			function chooseFile(ruleId) {
				pendingRuleRef.current = ruleId;
				if (fileInputRef.current) { fileInputRef.current.value = ""; fileInputRef.current.click(); }
			}
			function onFilePicked(event) {
				var file = event.target.files && event.target.files[0];
				var ruleId = pendingRuleRef.current;
				if (!file || !draft || !ruleId) return;
				if (file.size > 200000) { setErr("文件超过 200000 字节上限"); return; }
				var reader = new FileReader();
				reader.onload = function () {
					controller.call("file.import", { id: draft.id, filename: file.name, text: String(reader.result || "") }).then(function (res) {
						if (res && res.ok && res.value && res.value.path) {
							edit(function (p) {
								for (var i = 0; i < p.rules.length; i += 1) if (p.rules[i].id === ruleId) p.rules[i].path = res.value.path;
							});
							if (res.value.renamed) setMsg("同名文件已自动改名并导入：" + res.value.path);
							else if (res.value.reused) setMsg("内容相同，已复用已有文件：" + res.value.path);
						} else setErr("导入文件失败：" + ((res && res.error && res.error.message) || "未知错误"));
					});
				};
				reader.onerror = function () { setErr("读取文件失败"); };
				reader.readAsText(file);
			}

			var pending = data && data.ui ? data.ui.pendingApply : null;
				var presets = data && Array.isArray(data.presets) ? data.presets : [];
			var warnings = preset && Array.isArray(preset.warnings) ? preset.warnings : [];
			// 工具策略页数据（按需拉取；未拉到时展示加载/失败态）
			var toolsPolicy = toolsPolicyOf(draft);
			var toolsCatalog = toolsSnap && toolsSnap.catalog ? toolsSnap.catalog : null;
			var toolsPresetRow = toolsSnap && Array.isArray(toolsSnap.presets) && draft
				? toolsSnap.presets.filter(function (row) { return row.id === draft.id; })[0]
				: null;
			var toolsGuard = toolsPresetRow && toolsPresetRow.guard ? toolsPresetRow.guard : null;
			var toolsLegacy = toolsSnap && toolsSnap.legacy ? toolsSnap.legacy : null;
			var templates = data && Array.isArray(data.insertTemplates) ? data.insertTemplates : [];
			var drift = preset && preset.budgetDrift === true;

			// ---------- 列表 ----------
			var list = h("div", { key: "list", className: "ps-card ps-list", role: "tablist", "aria-label": t("nav") }, [
				h("div", { key: "head", className: "ps-listhead" }, [h("span", { key: "a" }, t("managed")), h("span", { key: "b" }, presets.length + " 个")]),
				presets.length === 0
					? h("div", { key: "empty", className: "ps-empty" }, t("empty"))
					: presets.map(function (p) {
						var bad = p.broken || p.error || p.rulesError || p.registrationError;
						return h("button", {
							key: p.id, type: "button", role: "tab", className: "ps-preset", "data-preset": p.id,
							"aria-selected": draft && draft.id === p.id ? "true" : "false",
							onClick: function () { pick(p.id); }
						}, [
							h("span", { key: "nm", className: "nm" }, [
								h("i", { key: "d", className: "ps-dot" + (bad ? " bad" : "") }),
								p.name || p.id,
								h("span", { key: "t", className: "ps-tag" + (bad ? " bad" : "") }, bad ? t("broken") : (p.builtin ? t("builtin") : t("custom")))
							]),
							h("span", { key: "ds", className: "ds" }, p.description || ""),
							h("span", { key: "id", className: "id" }, p.id + " · " + t("order") + " " + p.order)
						]);
					}),
				h("div", { key: "hint", className: "ps-hint", style: { padding: "8px 10px 2px" } }, t("officialHint"))
			]);

			// ---------- 编辑器 ----------
			var editor = draft === null
				? h("div", { key: "editor", className: "ps-card ps-editor" }, h("div", { className: "ps-empty" }, t("empty")))
				: h("div", { key: "editor", className: "ps-card ps-editor" }, [
					h("div", { key: "head", className: "ps-ehead" }, [
						h("div", { key: "id" }, [
							h("div", { key: "t", className: "t" }, draft.name || draft.id),
							h("div", { key: "m", className: "m" }, draft.id)
						]),
						h("div", { key: "acts", className: "ps-eactions" }, [
							h("button", { key: "create", type: "button", className: "ps-btn", onClick: doCreate }, t("create")),
							h("button", { key: "reset", type: "button", className: "ps-btn", onClick: doReset, disabled: !preset || !preset.builtin }, t("reset")),
							h("button", { key: "del", type: "button", className: "ps-btn danger", onClick: doDelete }, t("del")),
							h("button", { key: "save", type: "button", className: "ps-btn primary", onClick: doSave, disabled: busy }, busy ? t("saving") : t("save"))
						])
					]),
					h("div", { key: "tabs", className: "ps-tabs", role: "tablist", "data-ps-tabs": "1" }, [
						h("button", { key: "r", type: "button", role: "tab", className: "ps-tab", "data-ps-tab": "rules", "aria-selected": tab === "rules" ? "true" : "false", onClick: function () { setTab("rules"); } }, t("tabRules")),
						h("button", { key: "t", type: "button", role: "tab", className: "ps-tab", "data-ps-tab": "tools", "aria-selected": tab === "tools" ? "true" : "false", onClick: function () { setTab("tools"); loadTools(); } }, t("tabTools"))
					]),
					h("div", { key: "meta", className: "ps-row2" }, [
						h("div", { key: "name", className: "ps-field" }, [h("label", { key: "l" }, t("name")), h("input", { key: "i", type: "text", maxLength: 60, value: draft.name, onChange: function (e) { edit(function (p) { p.name = e.target.value; }); } })]),
						h("div", { key: "order", className: "ps-field" }, [h("label", { key: "l" }, t("order")), h("input", { key: "i", type: "number", step: 1, value: draft.order, onChange: function (e) { edit(function (p) { p.order = Number(e.target.value); }); } })])
					]),
					h("div", { key: "desc", className: "ps-field" }, [h("label", { key: "l" }, t("desc")), h("input", { key: "i", type: "text", maxLength: 200, value: draft.description || "", onChange: function (e) { edit(function (p) { p.description = e.target.value; }); } })]),

					h("div", { key: "budget", className: "ps-block", style: { display: tab === "rules" ? "block" : "none" } }, [
						h("div", { key: "bh", className: "ps-blockhead" }, [h("span", { key: "t", className: "bt" }, t("budget")), h("span", { key: "h", className: "ps-hint" }, t("budgetHint"))]),
						h("div", { key: "modes", className: "ps-modecards", role: "radiogroup", "aria-label": t("budget") }, [
							h("div", { key: "advisory", className: "ps-mode", role: "radio", tabIndex: 0, "data-ps-mode": "advisory", "aria-checked": draft.budget.mode === "advisory" ? "true" : "false", onClick: function () { edit(function (p) { p.budget.mode = "advisory"; }); } }, [
								h("div", { key: "mt", className: "mt" }, [h("span", { key: "a", className: "ps-accent" }), t("modeAdvisory")]),
								h("div", { key: "md", className: "md" }, t("modeAdvisoryDesc"))
							]),
							h("div", { key: "hard", className: "ps-mode", role: "radio", tabIndex: 0, "data-ps-mode": "hard", "aria-checked": draft.budget.mode === "hard" ? "true" : "false", onClick: function () { edit(function (p) { p.budget.mode = "hard"; }); } }, [
								h("div", { key: "mt", className: "mt" }, [h("span", { key: "a", className: "ps-accent" }), t("modeHard")]),
								h("div", { key: "md", className: "md" }, t("modeHardDesc"))
							])
						]),
						h("div", { key: "nums", className: "ps-row3", style: { marginTop: "12px" } }, [
							h("div", { key: "s", className: "ps-field" }, [h("label", { key: "l" }, t("searchMax")), h("input", { key: "i", type: "number", min: 0, max: 50, step: 1, value: draft.budget.searchMax, onChange: function (e) { edit(function (p) { p.budget.searchMax = Number(e.target.value); }); } })]),
							h("div", { key: "f", className: "ps-field" }, [h("label", { key: "l" }, t("fetchMax")), h("input", { key: "i", type: "number", min: 0, max: 50, step: 1, value: draft.budget.fetchMax, onChange: function (e) { edit(function (p) { p.budget.fetchMax = Number(e.target.value); }); } })]),
							h("div", { key: "p", className: "ps-field ps-field-wide" }, [h("label", { key: "l" }, t("placeholder")), h("div", { key: "v", className: "ps-ph", "data-ps-ph": "1" }, "{{budget.searchMax}} / {{budget.fetchMax}}")])
						]),
						drift ? h("p", { key: "drift", className: "ps-hint", "data-ps-drift": "1" }, t("drift")) : null
					]),

					h("div", { key: "rules", className: "ps-block", style: { display: tab === "rules" ? "block" : "none" } }, [
						h("div", { key: "rh", className: "ps-blockhead" }, [
							h("span", { key: "t", className: "bt" }, t("rules")),
							h("span", { key: "h", className: "ps-hint" }, t("rulesCount", { n: draft.rules ? draft.rules.length : 0 }))
						]),
						h("div", { key: "add", style: { display: "flex", gap: "6px", marginBottom: "8px" } }, [
							h("button", { key: "at", type: "button", className: "ps-btn small", onClick: function () { addRule("text"); } }, t("addText")),
							h("button", { key: "af", type: "button", className: "ps-btn small", onClick: function () { addRule("file"); } }, t("addFile"))
						]),
						h("div", { key: "chips", className: "ps-chips" }, templates.map(function (tpl) {
							return h("button", { key: tpl.id, type: "button", className: "ps-chip", onClick: function () { insertSentence(tpl); } }, t("insert") + "：" + tpl.label);
						})),
						h("div", { key: "list" }, (draft.rules || []).map(function (rule, index) {
							var status = rule.status;
							return h("div", { key: rule.id, className: "ps-rule", "data-ps-rule-id": rule.id }, [
								h("div", { key: "h", className: "ps-rulehead" }, [
									h("span", { key: "tag", className: "ps-tag" + (rule.kind === "file" ? " ok" : "") }, rule.kind === "file" ? "文件" : "文字"),
									h("input", { key: "title", className: "title", type: "text", maxLength: 60, placeholder: t("ruleTitle"), value: rule.title || "", onChange: function (e) { var id = rule.id; edit(function (p) { for (var i = 0; i < p.rules.length; i += 1) if (p.rules[i].id === id) p.rules[i].title = e.target.value; }); } }),
									h("span", { key: "acts", className: "ps-ruleact" }, [
										h("button", { key: "u", type: "button", className: "ps-btn small", title: t("up"), onClick: function () { moveRule(index, -1); } }, "↑"),
										h("button", { key: "d", type: "button", className: "ps-btn small", title: t("down"), onClick: function () { moveRule(index, 1); } }, "↓"),
										h("button", { key: "x", type: "button", className: "ps-btn small danger", onClick: function () { var id = rule.id; edit(function (p) { p.rules = p.rules.filter(function (r) { return r.id !== id; }); }); } }, t("delRule"))
									])
								]),
								rule.kind === "file"
									? h("div", { key: "path", className: "ps-pathrow" }, [
										h("input", { key: "i", type: "text", placeholder: t("rulePathPh"), value: rule.path || "", onChange: function (e) { var id = rule.id; edit(function (p) { for (var i = 0; i < p.rules.length; i += 1) if (p.rules[i].id === id) { p.rules[i].path = e.target.value; delete p.rules[i].status; delete p.rules[i].resolvedPath; } }); } }),
										h("span", { key: "s", className: "ps-tag" + (status ? (status.ok ? " ok" : " bad") : "") }, status ? (status.ok ? t("fileOk") : friendlyFileError(status.error)) : t("fileUnknown")),
										h("button", { key: "b", type: "button", className: "ps-btn small", onClick: function () { chooseFile(rule.id); } }, t("chooseFile"))
									])
									: h("textarea", { key: "ta", "data-ps-rule": rule.id, "data-ps-rule-text": "1", placeholder: t("ruleTextPh"), value: rule.text || "", onFocus: function (e) { focused.current = e.target; }, onChange: function (e) { var id = rule.id; var value = e.target.value; edit(function (p) { for (var i = 0; i < p.rules.length; i += 1) if (p.rules[i].id === id) p.rules[i].text = value; }); } })
							]);
						}))
					]),

					h("div", { key: "tools", className: "ps-block", "data-ps-tools": "1", style: { display: tab === "tools" ? "block" : "none" } }, [
						h("div", { key: "bh", className: "ps-blockhead" }, [
							h("span", { key: "t", className: "bt" }, t("toolsTitle")),
							h("span", { key: "h", className: "ps-hint" }, t("toolsHint"))
						]),
						h("div", { key: "enable", className: "ps-cfgrow" }, [
							h("div", { key: "l", style: { flex: 1, minWidth: 0 } }, [
								h("div", { key: "a", className: "ct" }, t("toolsEnabled")),
								h("div", { key: "b", className: "cd" }, toolsPolicy.mode === "allow" ? t("modeAllowDesc") : toolsPolicy.mode === "deny" ? t("modeDenyDesc") : t("modeAllDesc"))
							]),
							h("button", { key: "sw", type: "button", role: "switch", className: "ps-sw", "data-ps-tools-enabled": "1", "aria-checked": toolsPolicy.enabled ? "true" : "false", "aria-label": t("toolsEnabled"), onClick: function () { setToolsEnabled(!toolsPolicy.enabled); } }, h("i", null))
						]),
						h("div", { key: "mode", className: "ps-toolbar" }, [
							h("span", { key: "l", className: "ps-hint" }, t("toolsMode")),
							h("div", { key: "seg", className: "ps-seg", role: "radiogroup", "aria-label": t("toolsMode"), "data-ps-tools-mode": toolsPolicy.mode }, [
								h("button", { key: "all", type: "button", role: "radio", "data-ps-mode-all": "1", "aria-checked": toolsPolicy.mode === "all" ? "true" : "false", onClick: function () { setToolsMode("all"); } }, t("modeAll")),
								h("button", { key: "allow", type: "button", role: "radio", "data-ps-mode-allow": "1", "aria-checked": toolsPolicy.mode === "allow" ? "true" : "false", onClick: function () { setToolsMode("allow"); } }, t("modeAllow")),
								h("button", { key: "deny", type: "button", role: "radio", "data-ps-mode-deny": "1", "aria-checked": toolsPolicy.mode === "deny" ? "true" : "false", onClick: function () { setToolsMode("deny"); } }, t("modeDeny"))
							])
						]),
						toolsPolicy.mode === "all" || toolsPolicy.enabled === false
							? h("p", { key: "allhint", className: "ps-hint", "data-ps-tools-hint": "1" }, toolsPolicy.enabled === false ? t("toolsEnabled") + "：off" : t("toolsAllModeHint"))
							: null,
						toolsGuard
							? h("div", { key: "guard", className: "ps-guardline", "data-ps-guard": "1" }, [
								h("span", { key: "a" }, t("toolsGuardOk", { deny: String(toolsGuard.appliedCount || 0), visible: String(toolsGuard.visibleCount == null ? "—" : toolsGuard.visibleCount) })),
								toolsGuard.errors > 0 || toolsGuard.lastError
									? h("span", { key: "b", className: "ps-warnline" }, t("toolsGuardError", { msg: String(toolsGuard.lastError || "") }))
									: null
							])
							: h("div", { key: "guard", className: "ps-guardline" }, t("toolsGuardNone")),
						toolsLegacy && Array.isArray(toolsLegacy.allowed) && toolsLegacy.allowed.length > 0
							? h("p", { key: "legacy", className: "ps-legacy" }, t("toolsLegacy", { n: String(toolsLegacy.allowed.length) }))
							: null,
						h("div", { key: "acts", className: "ps-toolbar" }, [
							h("button", { key: "a", type: "button", className: "ps-btn small", disabled: toolsPolicy.mode === "all" || toolsPolicy.enabled === false, onClick: function () { toolsAllowAll(toolsCatalog); } }, t("toolsSelectAll")),
							h("button", { key: "b", type: "button", className: "ps-btn small", disabled: toolsPolicy.mode === "all" || toolsPolicy.enabled === false, onClick: function () { toolsBlockAll(); } }, t("toolsClear"))
						]),
						toolsErr
							? h("p", { key: "terr", className: "ps-warnline", role: "alert" }, t("loadFailed", { msg: toolsErr }))
							: (toolsCatalog === null
								? h("p", { key: "tload", className: "ps-hint" }, t("toolsNeedCatalog"))
								: (toolsCatalog.tags.length === 0
									? h("p", { key: "tempty", className: "ps-hint" }, t("toolsEmpty"))
									: h("div", { key: "tagbox", className: "ps-tagbox", "data-ps-tagbox": "1" }, toolsCatalog.tags.map(function (tag) {
										var state = tagStateOf(toolsPolicy, tag.id);
										var tagChecked = toolsPolicy.mode === "deny" ? state === "deny" : state === "allow";
										var tagDisabled = toolsPolicy.enabled === false || toolsPolicy.mode === "all";
										var open = expandedMap[tag.id] === true;
										var tagHint = toolsPolicy.mode === "deny" ? t("tagDenyHint") : t("tagAllowHint");
										return h("div", { key: "tag-" + tag.id, "data-ps-tag": tag.id }, [
											h("div", { key: "h", className: "ps-tagrow" }, [
												h("button", { key: "x", type: "button", className: "ps-btn small", "aria-expanded": open ? "true" : "false", onClick: function () { toggleExpand(tag.id); } }, open ? t("toolsCollapse") : t("toolsExpand")),
												h("span", { key: "n", className: "nm" }, tag.label || tag.id),
												h("span", { key: "c", className: "cnt" }, t("toolsTagCount", { n: String(tag.count) })),
												h("span", { key: "s", className: "st " + (state === "allow" ? "allow" : state === "deny" ? "deny" : "def") }, state === "allow" ? t("toolsAllow") : state === "deny" ? t("toolsDeny") : t("toolsDefault")),
												h("button", {
													key: "sw", type: "button", role: "switch", className: "ps-sw sm",
													"data-ps-tag-switch": tag.id, "aria-label": tag.label + "：" + tagHint,
													"aria-checked": tagChecked ? "true" : "false", disabled: tagDisabled,
													onClick: function () { if (!tagDisabled) toggleTag(tag.id); }
												}, h("i", null))
											]),
											open
												? h("div", { key: "tools", className: "ps-toolrows", "data-ps-tag-tools": tag.id }, (tag.tools || []).map(function (toolName) {
													var meta = null;
													for (var ti = 0; ti < toolsCatalog.tools.length; ti += 1) if (toolsCatalog.tools[ti].name === toolName) { meta = toolsCatalog.tools[ti]; break; }
													var toolAllowed = toolAllowedByPolicy(toolsPolicy, toolName, tag.id);
													var toolDisabled = tagDisabled || (toolsPolicy.mode === "deny" && toolsPolicy.denyTags.indexOf(tag.id) >= 0);
													var source = meta && meta.official ? "宿主" : meta && meta.plugin ? String(meta.plugin).split("/").pop() : tag.id.indexOf("mcp:") === 0 ? "MCP" : "";
													return h("div", { key: "tool-" + tag.id + "-" + toolName, className: "ps-toolrow", "data-ps-tool": toolName }, [
														h("span", { key: "n", className: "nm" }, toolName),
														source ? h("span", { key: "src", className: "src" }, source) : null,
														h("span", { key: "s", className: "st " + (toolAllowed ? "allow" : "deny") }, toolAllowed ? t("toolsAllow") : t("toolsDeny")),
														h("button", {
															key: "sw", type: "button", role: "switch", className: "ps-sw sm",
															"data-ps-tool-switch": toolName, "aria-label": toolName,
															"aria-checked": toolAllowed ? "true" : "false", disabled: toolDisabled,
															onClick: function () { if (!toolDisabled) toggleTool(toolName, tag.id); }
														}, h("i", null))
													]);
												}))
												: null
										]);
									})))
						),
						h("p", { key: "tnote", className: "ps-tools-note" }, t("toolsSavedNote"))
					]),
					warnings.length > 0 ? h("div", { key: "warn", className: "ps-warn", role: "alert" }, [
						h("b", { key: "t" }, t("warnTitle", { n: warnings.length })),
						h("div", { key: "l" }, warnings.map(function (w) { return h("div", { key: w.id || w.path }, "- " + (w.path || "") + "（" + (w.error || "") + "）"); })),
						h("div", { key: "f" }, t("warnFoot"))
					]) : null,
					err ? h("p", { key: "err", className: "ps-err", role: "alert" }, err) : null,
					msg ? h("p", { key: "msg", className: "ps-ok" }, msg) : null,
					dirty ? h("p", { key: "dirty", className: "ps-hint" }, t("dirty")) : null,

					h("details", { key: "prompt", className: "ps-details" }, [
						h("summary", { key: "s" }, t("promptSnapshot")),
						h("pre", { key: "p" }, (preset && preset.prompt) || "")
					]),
					h("div", { key: "note", className: "ps-note" }, [
						h("div", { key: "a" }, "生效边界：规则文案、名称、描述、排序、插件清单只对新会话生效；预算守卫实时生效，改数字或切模式立刻影响工具拦截。"),
						h("div", { key: "b" }, "数据位置：$DSH_HOME/plugin-data/preset-studio/presets/<id>/（preset.json + rules.json）。")
					])
				]);

			return h("div", { className: "ps-page", "data-ps-page": PANEL_ID }, [
				h("div", { key: "inner", className: "ps-inner" }, [
					h("div", { key: "head", className: "ps-head" }, [
						h("span", { key: "i", className: "ps-ico" }, h(PsIcon, { size: 18 })),
						h("span", { key: "t", className: "ps-title" }, t("pageTitle")),
						h("div", { key: "a", className: "ps-actions" }, [
							h("button", { key: "r", type: "button", className: "ps-btn", onClick: function () { controller.load(); } }, t("refresh"))
						])
					]),
					h("p", { key: "sub", className: "ps-sub" }, t("pageSub")),
					data && data.startupError ? h("div", { key: "startup", className: "ps-warn", role: "alert" }, [h("b", { key: "st" }, "工作室数据目录异常"), h("div", { key: "sm" }, data.startupError)]) : null,
					pending ? h(PendingBox, { key: "pending", pending: pending, t: t, name: ((pending && findPreset(data, pending.presetId)) || {}).name || (pending && pending.presetId) || "" }) : null,
					data === null
						? (controller.get().status === "error" ? h("p", { key: "e", className: "ps-err" }, t("loadFailed", { msg: controller.get().error })) : h("p", { key: "l", className: "ps-hint" }, "…"))
						: h("div", { key: "grid", className: "ps-grid" }, [list, editor]),
					h("input", { key: "file", ref: fileInputRef, type: "file", accept: ".md,.txt,.json,.yaml,.yml", style: { display: "none" }, onChange: onFilePicked })
				])
			]);
		}

		// ---------- 组件：插件页配置卡 ----------
		function ConfigCard(props) {
			var t = props.t;
			var controller = props.controller;
			var snapS = React.useState(controller.get());
			var snap = snapS[0], setSnap = snapS[1];
			var busyS = React.useState(false);
			var busy = busyS[0], setBusy = busyS[1];
			React.useEffect(function () {
				var off = controller.subscribe(function (s) { setSnap(s); });
				controller.load();
				return off;
			}, []);
			var data = snap.data;
			var ui = data && data.ui ? data.ui : { sidebarEntry: true, pendingApply: null };
			function toggle() {
				if (busy) return;
				setBusy(true);
				controller.call("ui.set", { ui: { sidebarEntry: ui.sidebarEntry !== true } }).then(function () { setBusy(false); controller.load(); });
			}
			function open() {
				try {
					var layout = controller && controller.layout;
					if (layout && typeof layout.selectPanel === "function") { layout.selectPanel(PANEL_ID); return; }
				} catch (e) { /* 回退 */ }
				try { if (props.openPanel) props.openPanel(PANEL_ID); } catch (e) { /* 回退 */ }
			}
			return h("div", { className: "ps-cfg", "data-ps-config-card": "1" }, [
				h("div", { key: "h", className: "cfghead" }, [h("span", { key: "i", className: "ps-ico", style: { width: "24px", height: "24px", borderRadius: "7px" } }, h(PsIcon, { size: 15 })), h("span", { key: "t", className: "cfgitle" }, t("cfgTitle"))]),
				h("p", { key: "d", className: "ps-hint" }, t("cfgDesc")),
				h("div", { key: "sw", className: "ps-cfgrow" }, [
					h("div", { key: "l", style: { flex: 1 } }, [h("div", { key: "a", className: "ct" }, t("sidebarOn")), h("div", { key: "b", className: "cd" }, t("sidebarHint"))]),
					h("button", { key: "b", type: "button", className: "ps-sw", role: "switch", "aria-checked": ui.sidebarEntry !== false ? "true" : "false", "aria-label": t("sidebarOn"), disabled: busy, onClick: toggle }, h("i", null))
				]),
				h("div", { key: "open", className: "ps-cfgrow" }, [
					h("div", { key: "l", style: { flex: 1 } }, [h("div", { key: "a", className: "ct" }, t("openStudio"))]),
					h("button", { key: "b", type: "button", className: "ps-btn", onClick: open }, t("openStudio"))
				]),
				ui.pendingApply ? h("div", { key: "p", className: "ps-pending", style: { margin: "8px 0 0" } }, [h("b", { key: "t" }, t("pendingTitle")), " ", t("pendingMeta", { time: timeLabel(ui.pendingApply.at), name: ui.pendingApply.presetId || "" })]) : null,
				h("p", { key: "a", className: "ps-hint", style: { marginTop: "8px" } }, [h("span", { key: "i", className: "ps-accent", style: { marginRight: "6px" } }), t("accentNote")])
			]);
		}

		// ---------- 组件：更多菜单行 ----------
		function MoreMenuRow(props) {
			var t = props.t;
			return h("button", { type: "button", className: "ps-menurow", onClick: function () {
				try { props.onDismiss && props.onDismiss(); } catch (e) { /* 忽略 */ }
				try {
					var layout = props.layout;
					if (layout && typeof layout.selectPanel === "function") { layout.selectPanel(PANEL_ID); return; }
				} catch (e) { /* 回退 */ }
				try { props.onOpen && props.onOpen(PANEL_ID); } catch (e) { /* 忽略 */ }
			} }, [h("span", { key: "i", className: "ps-ico", style: { width: "22px", height: "22px", borderRadius: "6px" } }, h(PsIcon, { size: 14 })), h("span", { key: "l" }, t("menuEntry"))]);
		}

		// ---------- 注册 ----------
		var inject = ["slots", "locale", "connection", "sessions", "layout"];

		function apply(ctx) {
			injectCss();
			ctx.effect(function () { return ctx.locale.register(NS, { zh: zh, en: en }); }, "ui-preset-studio: dictionaries");
			var t = ctx.locale.bind(NS);
			var controller = createController(ctx.get("connection"));

			// 左栏入口开关：开 ⇒ panellist 行；关 ⇒ 收起进「更多」菜单
			var offPanel = null;
			var offMenu = null;
			function syncSidebar() {
				var data = controller.get().data;
				var on = !data || !data.ui || data.ui.sidebarEntry !== false;
				if (on && offPanel === null) {
					offPanel = ctx.slots.inject("sidebar.panellist", function () {
						return ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: PANEL_ORDER, locale: NS, label: function () { return t("pageTitle"); } }, PsIcon);
					});
				} else if (!on && offPanel !== null) { offPanel(); offPanel = null; }
				if (!on && offMenu === null) {
					offMenu = ctx.slots.inject("sidebar.panellist.actions", function () {
						return ctx.slots.register({ name: "sidebar.panellist.actions", id: PANEL_ID + "-more", order: PANEL_ORDER - 100, locale: NS, inject: function () { return { panelId: PANEL_ID, layout: ctx.layout }; } }, MoreMenuRow);
					});
				} else if (on && offMenu !== null) { offMenu(); offMenu = null; }
			}
			ctx.effect(function () { return controller.subscribe(syncSidebar); }, "ui-preset-studio: sidebar sync");
			syncSidebar();
			controller.load();

			// 新会话出现时刷新一次（清除「仅新会话生效」提示）
			var refreshTimer = null;
			ctx.effect(function () {
				var off = ctx.sessions.list.subscribe(function () {
					if (refreshTimer !== null) return;
					refreshTimer = setTimeout(function () { refreshTimer = null; controller.load(); }, 300);
				});
				return function () { if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; } off(); };
			}, "ui-preset-studio: session refresh");
			ctx.effect(function () { return function () { if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; } }; }, "ui-preset-studio: timer cleanup");

			// 主页面
			ctx.slots.inject("main", function () {
				return ctx.slots.register({ name: "main", key: PANEL_ID, locale: NS, inject: function () { return { controller: controller, t: t }; } }, StudioPage);
			});

			// 插件页配置卡
			ctx.slots.inject("plugins.bundle.config", function () {
				return ctx.slots.register({ name: "plugins.bundle.config", key: "@ericality/dsh-preset-studio", locale: NS, inject: function () { return { controller: controller, t: t, layout: ctx.layout }; } }, ConfigCard);
			});
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
