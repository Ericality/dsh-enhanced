window.__ModuleLoader__.load({
	id: "@ericality/dsh-taskqueue",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");
		var { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// ═══════════════════════════════════════════════════════════════════
		// dsh-taskqueue 客户端 (v0.7.0 新增 / v0.8.0 提示换位 + 单会话豁免 / v0.8.2 折叠图标+弹层 /
		//                        v0.8.3 0.1.2 槽契约修复 + 诊断上报)
		//
		// 1) 错峰出行模式 (offpeak mode):
		//    - 插件页本插件配置段「任务队列」卡: 开关 + 当前状态显示（旧「本地插件」列已退役）
		//    - 开启后高峰期间: 所有消息 (已有/新会话) 默认入队 —— 包装会话对象的
		//      prompt(content, mode, signal, requestId) (0.1.2 真实发送入口), 当
		//      开关开 + 当前高峰 + 纯文本时 不发给 LLM, 改调 /queue RPC add 入队
		//      (绑当前会话, 服务端注入蓝色队列横幅), 并向 composer 返回模拟成功
		//      (accepted: true) 清空输入框。
		//      平峰期间或关闭状态: 原样放行 (正常发送)。
		//    - 斜杠命令不走 session.prompt (走 commands.execute), 天然不受拦截。
		//    - v0.8.0 单会话豁免: 服务端持久化 exempt map (offpeak-mode.json),
		//      豁免会话高峰照常发送; 拦截器命中条件加 !exempt[sessionId]。
		//    - v0.8.5 (2026-09-12): 拦截点**前移**到 conversation.sendSession —— 只在 prompt 层拦截时,
		//      composer 的本地乐观 echo 已经建好且永不 retire, 表现为"会话里出现一条消息, 刷新后消失"
		//      (幽灵消息)。前移后命中即返回 {kind:"success"}, 根本不进 beginSubmission:
		//      会话里只剩「给 agent 的固定提示(转正确认)」+「任务 #N 已入队」横幅。
		//    - v0.8.3 修复 (2026-09-12): 0.1.2 的会话作用域槽 (conversation.input.left)
		//      只给 props.sessionId + useSession hook (旧代码读 props.session → 药丸 return null,
		//      且拦截器唯一兜底捕获一起失效 → 拦截器其实从未安装)。改为「sessions.list 订阅 +
		//      useSession/槽参捕获 + 短时重试」三路捕获, 并加诊断上报 (window.__dshTaskqueueDebug
		//      + /queue RPC diag → 服务端 log/taskqueue/offpeak-debug.log)。
		//      强制时段 (调试): 服务端 debug=peak|offpeak 时状态文案标注 [强制 …·debug]。
		// 2) 提示位置 (v0.8.0→v0.8.2): conversation.input.left 槽 (Full access 选择器右侧):
		//    - v0.8.2 触发器: 宽屏=完整文案药丸(button); 窄屏(≤640px)=26×26 小图标
		//      (同左边 access 收缩, 解决手机端药丸/状态词仍与左右元素重叠的问题);
		//      点击药丸/图标 → 弹层 (fixed + JS 摆位): 状态圆点+完整文案+说明 +
		//      高峰「本会话立即发送」豁免开关 (开关自 v0.8.2 起统一收进弹层);
		//    - 输入框边框随状态着色 (:has() 纯 CSS, 高峰琥珀 / 豁免绿; 平峰不着色);
		//      模式关闭不渲染任何触发器。
		// ═══════════════════════════════════════════════════════════════════

		var NS = "ui-taskqueue";
		var PKG = "@ericality/dsh-taskqueue"; // bundle 页配置卡 key = 包名
		var pluginCtx = null; // v0.16.1: apply 时捕获（模型目录读取用）

		// ---------- 文案 ----------
		var zh = {
			cardTitle: "任务队列",
			modeOn: "错峰出行模式",
			modeOnShort: "开: 高峰消息自动入队",
			on: "已开启",
			off: "已关闭",
			statusPeak: "当前高峰：消息先排队，低谷自动发送",
			statusOffpeak: "当前平峰：消息直接发送，不排队",
			statusLoading: "状态读取中…",
			statusError: "状态读取失败, 请刷新重试",
			// v0.8.6: 拦截器未安装 (宿主升级导致挂点变更等) —— "宁愿报错也不静默直发"；v0.12.0 文案精简
			statusMissing: "未安装 · 消息将直发",
			descErr: "拦截器未安装：高峰消息会直发（按高峰价），请强刷页面。",
			saved: "✓ 已保存",
			// v0.16.1: 宿主模型目录（下拉选择，与会话内模型菜单同源）
			modelSelectLabel: "模型", modelInherit: "不覆盖（继承入队时模型）", modelHostFollow: "跟随宿主新会话默认",
			modelCatalogLoading: "模型目录加载中…", modelCatalogError: "模型目录加载失败：", modelCatalogRetry: "重试",
			modelCatalogEmpty: "模型目录为空（宿主未返回可用模型）", modelCatalogCurrent: "（当前值，目录中未找到）",
			// ★v0.12.0 胶囊「七段文字」(用户 #A273 定案；配色见 --dsh-tq-c-* 与 [data-tq-text] 分支)
			//   · 「暂停中」逐字沿用 pillPaused「⏸ 暂停中」(用户令保留)；`data-tq-text` 键 = 不带符号的七段文字
			//   · 「未启用」附说明句 offHint；时段信息(高峰/平峰)不进胶囊(用户裁: 文字照预览稿)
			pillOff: "未启用",
			pillQueue: "会入队",
			pillPause: "会暂停",
			pillBoth: "入队+暂停",
			pillSend: "立即发送",
			pillErr: "拦截器未安装",
			pillPaused: "⏸ 正在停",
			offHint: "全局未开错峰与暂停（点击查看说明与开启方式）",
			// ★批二 c.1（用户 2026-11-24 最终口径）：颜色=「此刻这条消息会怎样」；不加第 8 色；
			//   时段未知时文字后加「?」；debug 强制在弹层/title 加额外文字；全关可点开只读引导。
			unknownSuffix: "?",
			descOff: "全局未开启错峰与暂停。到插件页「任务队列」配置段或左侧栏任务队列页开启。",
			descUnknown: "时段未知，暂按高峰处理。",
			debugForced: "当前为 debug 强制 %s",
			whyLabel: "为什么这样显示：",
			// v0.8.2 弹层 (点击药丸/图标弹出的小菜单)；v0.12.0 文案精简: 每态只留一句
			descQueue: "高峰消息会先入队，到低谷价时段再执行。",
			descPause: "回合会在步骤边界停住，到低谷价时段继续。",
			descBoth: "高峰消息会入队，且回合会在步骤边界停住。",
			// ★批6 件A（`#A339` 用户令「把胶囊说明改正确，要能分清非高峰与已豁免」）：**说明按真实状态三分支**
			//   (i) 非高峰·未豁免 ⇒ `descSendOffpeak`（**严禁**再说"本会话已豁免错峰" —— 旧实现两种真实状态共用 `descSend` ⇒ 误述配置态）
			//   (ii) 高峰·已豁免 ⇒ `descSend`　(iii) 高峰·未豁免 ⇒ `descQueue`/`descPause`/`descBoth`（现状不动）
			//   ★**主文字（`pillSend`「立即发送」）与圆点一字不动** —— 本件只修"配置态被如实表述"（状态层），
			//     不动 `#A273` 的主文字口径（依据层）⇒ 两层不冲突（`#A339` 开头更正）。
			descSend: "此刻不会拦你：消息直接发送、不入队、不暂停。",
			descSendOffpeak: "此刻不会拦你：消息直接发送、不入队、不暂停。",
			descHold: "回合已停在步骤边界；到低谷或你操作后继续。",
			popRowLabel: "本会话立即发送",
			// v0.9.0: 高峰暂停 (全局子开关 + 本会话暂停态)
			pauseLabel: "自动暂停",
			pauseShort: "在步骤边界停住回合, 高峰停到低谷",
			autoPeakOn: "开（高峰默认）", autoOffpeakOff: "关（平峰默认）", autoManualOn: "开（手动）", autoManualOff: "关（手动）",
			pauseExemptRowLabel: "本会话暂停豁免",
			globalOffHint: "全局未开启，本豁免暂不生效",
			pausedWaiting: "⏸ 已暂停 · 等待你确认",
			pauseRowLabel: "高峰暂停 (全局)",
			autoPeakLabel: "高峰自动开启暂停",
			autoPeakOn: "开",
			autoPeakOff: "关（高峰不再自动开）",
			autoPeakAria: "高峰自动开启暂停开关：开 = 进高峰自动开启暂停并清手动值；关 = 高峰不再自动开启暂停，手动关掉的暂停保持关闭",
			autoPeakShort: "开启（默认）：进高峰边界自动打开暂停并清掉手动值；关闭：高峰不再自动打开暂停，你手动关掉的暂停保持关闭。",
			pauseAria: "高峰暂停开关 (全局): 高峰期把正在跑的 agent 回合停在步骤边界",
			pauseBroken: "暂停闸门未安装（本版本宿主不兼容）",
			// ★批四（2026-11-24 用户要求）：派发消息开头/结尾可配置
			tplTitle: "派发消息文案",
			tplPrefixLabel: "开头",
			tplSuffixLabel: "结尾",
			tplPlaceholderHint: "可用占位符：{id} 任务编号、{content} 任务内容；未知占位符原样保留。开头不能为空，且 {content} 必须出现在开头或结尾至少一处；结尾留空 = 不追加。",
			tplSave: "保存文案",
			tplReset: "恢复默认",
			tplSaved: "✓ 文案已保存（下次派发生效）",
			// ★任务 #400 批：补进主 NS 词典 —— 插件配置卡（cardT=NS）此前缺这些键，设置面板直显原始键名（用户截图）。
			tplTypeTitle: "分类模板",
			tplTypeHint: "留空 = 该字段回落到全局默认；三类模板只覆盖各自触发方式。",
			"tplType.offpeak": "等低谷", "tplType.at": "指定时间", "tplType.restart": "重启后",
			tplLoadFailed: "文案读取失败",
			tplSaveFailed: "文案保存失败",
			// v0.16.7（任务 #400）：尾部重命名提示策略
			atPickerPlaceholder: "选择派发时间",
			atPickerPickDate: "点日期后自动选择时间（不用手动输入）",
			atPickerConfirm: "确定",
			atPickerCancel: "取消",
			renameHintTitle: "末尾重命名提示",
			renameHintOn: "开（仅新建会话的第一条派发）",
			renameHintOff: "关（默认，不追加）",
			renameHintAria: "末尾重命名提示开关：开 = 只有新建会话的第一条派发在末尾追加重命名提示；关（默认）= 任何派发都不追加",
			renameHintHint: "默认关：派发消息不追加全局结尾文案（默认即「请用 session_rename 重命名会话」提示）。开启后仅当任务新建了会话、且是该会话的第一条派发时追加；绑定已有会话、对话中入队的任务不追加。全局/类型级结尾文案统一受本开关控制；只有创建任务时手动覆写的任务级结尾文案优先级更高、照常派发。",
			// ★批4 ②（`#A294` 用户裁「可以常显 放到设置里面」）：时段口径行**常显** —— 健康时也显示，
			//   受限/未知时点名受限项 ＋「当前保守按高峰处理」（禁静默、禁"报 OK 而功能坏"）。
			tierOk: "时段口径：正常 · %s",
			tierDegraded: "时段未知，暂按高峰处理（受限：%s）",
			tierMissing: "时段未知，暂按高峰处理（时段判定库未接入：%s）",
			tierUnknown: "时段未知，暂按高峰处理（服务端未上报时段口径）",
			tierDetailPeak: "高峰 %s ⇒ 按当前配置拦截",
			tierDetailOffpeak: "平峰 ⇒ 此刻不会拦你",
			tierTableCovered: "%s 表已覆盖",
			// v0.12.0: 旧键 statusPaused 已删；同一句短文案按定案预览稿保留为 holdEta（见 docs/plugins/dsh-taskqueue.md）
			holdEta: "已暂停 · 预计 %s 继续",
			triggerAria: "错峰状态：%s（点击查看/操作）",
			ariaLabel: "错峰出行模式开关",
			switchAria: "本会话立即发送 (豁免错峰, 高峰照常发送)",
			switchAriaOn: "本会话已豁免错峰, 高峰照常发送 (点击恢复自动入队)"
		};
		var en = {
			cardTitle: "Task Queue",
			modeOn: "Off-peak travel mode",
			modeOnShort: "On: peak-hour messages auto-queue",
			on: "On",
			off: "Off",
			statusPeak: "Peak hours: messages queue first, auto-send off-peak",
			statusOffpeak: "Off-peak: messages send right away",
			statusLoading: "Loading status…",
			statusError: "Failed to load status, please refresh",
			// v0.8.6: interceptor not installed → fail loud instead of silently sending at peak price
			statusMissing: "Not installed · messages send directly",
			descErr: "Interceptor missing: peak-hour messages are sent directly (at peak price). Hard-reload the page.",
			saved: "✓ Saved",
			pillOff: "Disabled",
			pillQueue: "Will queue",
			pillPause: "Will pause",
			pillBoth: "Queue + pause",
			pillSend: "Send now",
			pillErr: "Interceptor missing",
			offHint: "Off-peak & auto-pause are both off (click for help)",
			unknownSuffix: "?",
			descOff: "Both global switches are off. Enable them in Settings → Local plugins → Task Queue.",
			descUnknown: "Hours unknown; treated as peak for now.",
			debugForced: "debug forced %s",
			whyLabel: "Why shown: ",
			descQueue: "Peak-hour messages are queued and run in the next off-peak window.",
			descPause: "The turn parks at the step boundary until the off-peak window.",
			descBoth: "Peak-hour messages are queued and the turn parks at the step boundary.",
			descSend: "Nothing will block you now: messages send directly (no queue, no pause).",
			descSendOffpeak: "Nothing will block you now: messages send directly (no queue, no pause).",
			descHold: "The turn is holding at the step boundary; it resumes at off-peak or on your action.",
			popRowLabel: "Send now in this session",
			// v0.9.0: peak-pause (global sub-switch + per-session paused state)
			pauseLabel: "Auto-pause",
			pauseShort: "Parks the turn at the step boundary during peak",
			autoPeakOn: "on (peak default)", autoOffpeakOff: "off (off-peak default)", autoManualOn: "on (manual)", autoManualOff: "off (manual)",
			pauseExemptRowLabel: "Skip pausing in this session",
			globalOffHint: "Global switch is off — this exemption has no effect yet",
			pausedWaiting: "⏸ Paused · waiting for you",
			pauseRowLabel: "Peak pause (global)",
			autoPeakLabel: "Auto-enable peak pause",
			autoPeakOn: "On",
			autoPeakOff: "Off (no auto-enable)",
			autoPeakAria: "Auto-enable peak pause: on = enable pause at each peak boundary and clear manual override; off = peak no longer auto-enables pause",
			autoPeakShort: "On (default): at each peak boundary pause turns on and the manual override is cleared. Off: peak no longer auto-enables pause; a manually-disabled pause stays off.",
			pauseAria: "Peak pause switch (global): park running agent turns at the step boundary during peak hours",
			pauseBroken: "Pause gate NOT installed (host incompatible)",
			tplTitle: "Dispatch message text",
			tplPrefixLabel: "Prefix",
			tplSuffixLabel: "Suffix",
			tplPlaceholderHint: "Placeholders: {id} task id, {content} task content; unknown placeholders are kept as-is. Prefix cannot be empty; {content} must appear in prefix or suffix; empty suffix = append nothing.",
			tplSave: "Save text",
			tplReset: "Restore defaults",
			tplSaved: "✓ Saved (applies on next dispatch)",
			tplTypeTitle: "Per-type templates",
			tplTypeHint: "Empty = fall back to the global default; each type template only overrides its own trigger.",
			"tplType.offpeak": "Off-peak", "tplType.at": "Specific time", "tplType.restart": "After restart",
			tplLoadFailed: "Failed to load text",
			tplSaveFailed: "Failed to save text",
			atPickerPlaceholder: "Pick a dispatch time",
			atPickerPickDate: "Pick a date, then the hour/minute wheels open automatically",
			atPickerConfirm: "OK",
			atPickerCancel: "Cancel",
			renameHintTitle: "Trailing rename hint",
			renameHintOn: "On (first dispatch of a new session only)",
			renameHintOff: "Off (default, append nothing)",
			renameHintAria: "Trailing rename-hint switch: on = append the rename hint only to the first dispatch of a newly created session; off (default) = never append",
			renameHintHint: "Off by default: dispatched messages do not append the global suffix (by default the \"use session_rename to rename this session\" hint). When on, it is appended only when the task created the session and this is that session\'s first dispatch. Tasks bound to existing sessions and tasks queued during a conversation are not affected. Global/type-level suffixes are governed by this switch; only a per-task suffix override (written when the task is created) takes precedence and is always dispatched.",
			tierOk: "Hours: normal · %s",
			tierDegraded: "Hours unknown; treated as peak for now (limited: %s)",
			tierMissing: "Hours unknown; treated as peak for now (cost-tier not loaded: %s)",
			tierUnknown: "Hours unknown; treated as peak for now (server reported nothing)",
			tierDetailPeak: "peak %s ⇒ blocked per current config",
			tierDetailOffpeak: "off-peak ⇒ nothing will block you now",
			tierTableCovered: "%s holiday table covers this year",
			pillPaused: "⏸ Holding",
			holdEta: "Paused · resumes ~%s",
			triggerAria: "Off-peak status: %s (click to view / act)",
			ariaLabel: "Off-peak travel mode toggle",
			switchAria: "Send immediately in this session (bypass peak queue)",
			switchAriaOn: "This session bypasses peak queue (click to restore auto-queue)"
		};

		// ---------- 样式 (沿用主题变量, 深浅主题均可读) ----------
		var INJECTED_CSS = [
			// 卡根不再自绘胶囊外壳 (契约 §5.1: border/background/border-radius/外层 padding 全部去掉;
			// 外壳与折叠由容器 quick-insert 的 .dsh-lp-card 提供, 卡内元素样式自主)
			".dsh-tq-card{flex-direction:column;gap:12px;display:flex;min-width:0}",
			// 本卡主题色 (business 蓝); 契约 §3.1/§5.4: 卡侧显式声明, 不依赖容器按 key 哈希分配
			".dsh-lp-card[data-lp-key=\"taskqueue\"]{--lp-accent:#4176e6}",
			".dsh-tq-mode{flex-direction:column;gap:6px;display:flex}",
			".dsh-tq-mode-row{align-items:center;gap:10px;display:flex}",
			".dsh-tq-mode-row b{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;flex:1}",
			".dsh-tq-switch{box-sizing:border-box;flex:none;width:44px;height:24px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.16));background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#81858c) 32%,transparent);cursor:pointer;padding:2px;transition:background .15s,border-color .15s}",
			".dsh-tq-switch[data-on=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff))) 68%,transparent)}",
			".dsh-tq-switch::after{content:\"\";display:block;width:18px;height:18px;border-radius:50%;background:var(--dsw-alias-label-secondary,#61666b);transition:transform .15s,background .15s}",
			".dsh-tq-switch[data-on=\"true\"]::after{transform:translateX(20px);background:light-dark(#fff,#151517)}",
			".dsh-tq-status{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}",
			// 2026-12-04 用户实测「高峰黄字看不清楚」：浅色主题把 warn 琥珀加深（#b45309 AA 可读）并加粗；
			// 深色主题保持亮琥珀 #fbbf24（原 #f59e0b 在深底也偏暗）
			".dsh-tq-status[data-state=\"peak\"]{color:#b45309;font-weight:600}",
			"body[data-ds-dark-theme] .dsh-tq-status[data-state=\"peak\"]{color:#fbbf24}",
			".dsh-tq-status[data-state=\"offpeak\"]{color:var(--dsw-alias-state-success-primary,#22c55e)}",
			// v0.8.6: 拦截器未安装 = 红字告警 (不再伪装成"平峰正常发送")
			".dsh-tq-status[data-state=\"broken\"]{color:var(--dsw-alias-state-error-primary,#ef4444);font-weight:600}",
			".dsh-tq-hint{font-size:12px;color:var(--dsw-alias-label-tertiary);margin:0}",
			// ★批四：派发文案编辑区（沿用卡内风格：无自绘外壳、只用主题 token）
			".dsh-tq-tpl{display:flex;flex-direction:column;gap:6px;min-width:0}",
			".dsh-tq-tpl-row{display:flex;flex-direction:column;gap:4px;min-width:0}",
			".dsh-tq-tpl-row>span{font-size:12px;color:var(--dsw-alias-label-secondary)}",
			".dsh-tq-tpl textarea{box-sizing:border-box;width:100%;min-height:54px;resize:vertical;padding:6px 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:1.5}",
			".dsh-tq-tpl-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
			".dsh-tq-tpl-btn{box-sizing:border-box;height:26px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;cursor:pointer}",
			".dsh-tq-tpl-btn[disabled]{opacity:.6;cursor:not-allowed}",
			".dsh-tq-tpl-msg{font-size:12px;margin:0}",
			".dsh-tq-tpl-msg[data-state=\"ok\"]{color:var(--dsw-alias-state-success-primary,#22c55e)}",
			".dsh-tq-tpl-msg[data-state=\"err\"]{color:var(--dsw-alias-state-error-primary,#ef4444)}",
			".dsh-tq-tpl-msg[data-state=\"warn\"]{color:var(--dsw-alias-state-warn-primary,#f59e0b)}",
			// v0.8.2 触发器 (Full access 行右侧, conversation.input.left):
			// 宽屏=完整文案药丸(.dsh-tq-pill, button) / 窄屏(≤640px)=26×26 图标(.dsh-tq-icon, 同 access 收缩);
			// 点击任一 → 弹层 .dsh-tq-pop (fixed, JS 摆位): 状态点+完整文案+说明 + 高峰豁免开关
			".dsh-tq-wrap{position:relative;display:inline-flex;align-items:center;flex:none;min-width:0;line-height:1}",
			".dsh-tq-pill{display:inline-flex;align-items:center;gap:5px;box-sizing:border-box;height:26px;margin:0;padding:0 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:11.5px;line-height:1;white-space:nowrap;cursor:pointer;user-select:none;flex:none;min-width:0;max-width:100%;overflow:hidden}",
			".dsh-tq-pill .dsh-tq-dot,.dsh-tq-icon .dsh-tq-dot,.dsh-tq-pop .dsh-tq-dot{width:7px;height:7px;border-radius:50%;flex:none;background:currentColor}",
			".dsh-tq-pill .dsh-tq-txt{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			// ★v0.12.0 七色变量 (用户 #A273 定案; 每处 color-mix 前都有纯 hex(含 alpha) 兜底 ⇒ 改色时两处同步)
			":root{--dsh-tq-c-off:#8b9199;--dsh-tq-c-queue:#f59e0b;--dsh-tq-c-pause:#06b6d4;--dsh-tq-c-both:#ec4899;--dsh-tq-c-send:#22c55e;--dsh-tq-c-hold:#eab308;--dsh-tq-c-err:#ef4444}",
			// ★v0.12.0 胶囊/图标: 按「**七段文字**」(`data-tq-text`) 着色 —— 七段文字 ↔ 七色**一一对应** (与预览稿 §0 表逐字一致)
			".dsh-tq-pill[data-tq-text=\"未启用\"],.dsh-tq-icon[data-tq-text=\"未启用\"]{color:#8b9199;border-color:#8b919973;background:#8b91991f;color:var(--dsh-tq-c-off);border-color:color-mix(in srgb,var(--dsh-tq-c-off) 45%,transparent);background:color-mix(in srgb,var(--dsh-tq-c-off) 12%,transparent)}",
			".dsh-tq-pill[data-tq-text=\"会入队\"],.dsh-tq-icon[data-tq-text=\"会入队\"]{color:#f59e0b;border-color:#f59e0b73;background:#f59e0b1f;color:var(--dsh-tq-c-queue);border-color:color-mix(in srgb,var(--dsh-tq-c-queue) 45%,transparent);background:color-mix(in srgb,var(--dsh-tq-c-queue) 12%,transparent)}",
			".dsh-tq-pill[data-tq-text=\"会暂停\"],.dsh-tq-icon[data-tq-text=\"会暂停\"]{color:#06b6d4;border-color:#06b6d473;background:#06b6d41f;color:var(--dsh-tq-c-pause);border-color:color-mix(in srgb,var(--dsh-tq-c-pause) 45%,transparent);background:color-mix(in srgb,var(--dsh-tq-c-pause) 12%,transparent)}",
			".dsh-tq-pill[data-tq-text=\"入队+暂停\"],.dsh-tq-icon[data-tq-text=\"入队+暂停\"]{color:#ec4899;border-color:#ec489973;background:#ec48991f;color:var(--dsh-tq-c-both);border-color:color-mix(in srgb,var(--dsh-tq-c-both) 45%,transparent);background:color-mix(in srgb,var(--dsh-tq-c-both) 12%,transparent)}",
			".dsh-tq-pill[data-tq-text=\"立即发送\"],.dsh-tq-icon[data-tq-text=\"立即发送\"]{color:#22c55e;border-color:#22c55e73;background:#22c55e1f;color:var(--dsh-tq-c-send);border-color:color-mix(in srgb,var(--dsh-tq-c-send) 45%,transparent);background:color-mix(in srgb,var(--dsh-tq-c-send) 12%,transparent)}",
			".dsh-tq-pill[data-tq-text=\"正在停\"],.dsh-tq-icon[data-tq-text=\"正在停\"]{color:#eab308;border-color:#eab30873;background:#eab3081f;color:var(--dsh-tq-c-hold);border-color:color-mix(in srgb,var(--dsh-tq-c-hold) 45%,transparent);background:color-mix(in srgb,var(--dsh-tq-c-hold) 12%,transparent)}",
			".dsh-tq-pill[data-tq-text=\"拦截器未安装\"],.dsh-tq-icon[data-tq-text=\"拦截器未安装\"]{color:#ef4444;border-color:#ef444473;background:#ef44441f;color:var(--dsh-tq-c-err);border-color:color-mix(in srgb,var(--dsh-tq-c-err) 45%,transparent);background:color-mix(in srgb,var(--dsh-tq-c-err) 12%,transparent)}",
			// 「未启用」不可点 (也不弹层) —— 光标/透明度不给"可点"暗示
			".dsh-tq-pill[aria-disabled=\"true\"],.dsh-tq-icon[aria-disabled=\"true\"]{cursor:not-allowed;opacity:.9}",
			".dsh-tq-icon{display:none;align-items:center;justify-content:center;box-sizing:border-box;width:26px;height:26px;margin:0;padding:0;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);font-family:inherit;cursor:pointer;flex:none}",
			"@media (max-width:640px){.dsh-tq-pill{display:none}.dsh-tq-icon{display:inline-flex}}",
			// 弹层内开关 (v0.8.2 起豁免开关统一收进弹层; 28×16 同 v0.8.0 药丸内小开关)
			".dsh-tq-sw{position:relative;flex:none;width:28px;height:16px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.16));background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#81858c) 32%,transparent);cursor:pointer;padding:0;transition:background .15s,border-color .15s}",
			".dsh-tq-sw::after{content:\"\";position:absolute;top:1.5px;left:2px;width:11px;height:11px;border-radius:50%;background:var(--dsw-alias-label-secondary,#61666b);transition:transform .15s,background .15s;box-shadow:0 1px 2px rgba(0,0,0,.3)}",
			".dsh-tq-sw[data-on=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff))) 68%,transparent)}",
			".dsh-tq-sw[data-on=\"true\"]::after{transform:translateX(12px);background:light-dark(#fff,#151517)}",
			// 弹层 (fixed + JS 摆位; 点外/Esc 关闭)
			".dsh-tq-pop{display:none;box-sizing:border-box;position:fixed;z-index:9999;width:240px;padding:10px 12px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform);box-shadow:0 8px 32px rgba(0,0,0,.35);text-align:left}",
			".dsh-tq-pop.dsh-tq-pop-open{display:block}",
			".dsh-tq-pop-title{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;line-height:1.4;color:var(--dsw-alias-label-primary)}",
			// ★v0.12.0 弹层标题同色 (按七段文字)
			".dsh-tq-pop[data-tq-text=\"未启用\"] .dsh-tq-pop-title{color:#8b9199;color:var(--dsh-tq-c-off)}",
			".dsh-tq-pop[data-tq-text=\"会入队\"] .dsh-tq-pop-title{color:#f59e0b;color:var(--dsh-tq-c-queue)}",
			".dsh-tq-pop[data-tq-text=\"会暂停\"] .dsh-tq-pop-title{color:#06b6d4;color:var(--dsh-tq-c-pause)}",
			".dsh-tq-pop[data-tq-text=\"入队+暂停\"] .dsh-tq-pop-title{color:#ec4899;color:var(--dsh-tq-c-both)}",
			".dsh-tq-pop[data-tq-text=\"立即发送\"] .dsh-tq-pop-title{color:#22c55e;color:var(--dsh-tq-c-send)}",
			".dsh-tq-pop[data-tq-text=\"正在停\"] .dsh-tq-pop-title{color:#eab308;color:var(--dsh-tq-c-hold)}",
			".dsh-tq-pop[data-tq-text=\"拦截器未安装\"] .dsh-tq-pop-title{color:#ef4444;color:var(--dsh-tq-c-err)}",
			".dsh-tq-pop-desc{margin-top:6px;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}",
			".dsh-tq-pop-why{margin-top:6px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#6b7280);word-break:break-word}",
			".dsh-tq-pop-dbg{margin-top:6px;font-size:11px;line-height:1.5;color:var(--dsw-alias-state-warn-primary,#f59e0b)}",
			".dsh-tq-pop-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding-top:9px;border-top:1px dashed var(--dsw-alias-border-l2);font-size:12px;color:var(--dsw-alias-label-primary)}",
			// ★v0.12.0 输入框边框: **6 条分支**(按新键 `data-tq-text`) —— 橙/绿/红原样搬现役 55%/50%/55%(含 !important),
			//   新增 自动暂停/自动入队+暂停/暂停中 一律 55%; 「未启用」**不写分支 ⇒ 不染色**(用户 #A269/#A273 定案)。
			//   每条 color-mix 前都有纯 hex(含 alpha) 兜底。
			"[data-composer-card]:has(.dsh-tq-pill[data-tq-text=\"会入队\"],.dsh-tq-icon[data-tq-text=\"会入队\"]){border-color:#f59e0b8c !important;border-color:color-mix(in srgb,var(--dsh-tq-c-queue) 55%,transparent) !important}",
			"[data-composer-card]:has(.dsh-tq-pill[data-tq-text=\"会暂停\"],.dsh-tq-icon[data-tq-text=\"会暂停\"]){border-color:#06b6d48c !important;border-color:color-mix(in srgb,var(--dsh-tq-c-pause) 55%,transparent) !important}",
			"[data-composer-card]:has(.dsh-tq-pill[data-tq-text=\"入队+暂停\"],.dsh-tq-icon[data-tq-text=\"入队+暂停\"]){border-color:#ec48998c !important;border-color:color-mix(in srgb,var(--dsh-tq-c-both) 55%,transparent) !important}",
			"[data-composer-card]:has(.dsh-tq-pill[data-tq-text=\"立即发送\"],.dsh-tq-icon[data-tq-text=\"立即发送\"]){border-color:#22c55e80 !important;border-color:color-mix(in srgb,var(--dsh-tq-c-send) 50%,transparent) !important}",
			"[data-composer-card]:has(.dsh-tq-pill[data-tq-text=\"正在停\"],.dsh-tq-icon[data-tq-text=\"正在停\"]){border-color:#eab3088c !important;border-color:color-mix(in srgb,var(--dsh-tq-c-hold) 55%,transparent) !important}",
			"[data-composer-card]:has(.dsh-tq-pill[data-tq-text=\"拦截器未安装\"],.dsh-tq-icon[data-tq-text=\"拦截器未安装\"]){border-color:#ef44448c !important;border-color:color-mix(in srgb,var(--dsh-tq-c-err) 55%,transparent) !important}",
			// ★`#A277`：**不写** `data-tq-prop` 兜底（不接受往宿主自有元素写属性）；已知降级 = Firefox <121 边框不上色
		].join("");

		function injectCss() {
			try {
				if (document.getElementById("dsh-taskqueue-css")) return;
				var st = document.createElement("style");
				st.id = "dsh-taskqueue-css";
				st.textContent = INJECTED_CSS;
				(document.head || document.documentElement).appendChild(st);
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		// ---------- 控制器: /queue RPC (mode.get/mode.set/mode.exempt/mode.debug/diag) + store ----------
		// 状态缓存: 高峰判定服务端 30min 缓存窗口, 客户端 UI 侧缓存 60s 足够 (时段边界最多延迟 1 分钟)。
		// v0.8.3: 拦截判定单独用更短的 TTL (PROMPT_TTL_MS) —— 强制时段/豁免开关切换后要在几秒内生效,
		//   否则"刚 /queue debug peak 就发消息"会按旧的平峰状态直发 (用户以为没生效)。
		//   UI 侧 15s 轮询刷新, 让药丸/设置卡也能较快跟随强制状态。
		var STATUS_TTL_MS = 60 * 1000;
		var PROMPT_TTL_MS = 5 * 1000;
		var UI_POLL_MS = 15 * 1000;

		/* ★`#A59`：通道双路 —— 先 `/api/queue/<ep>`（0.2.2），失败回落 `/queue/<ep>`；模式缓存＋诊断锚。 */
		var _queueFaceMode = null;
		function faceRpc(rpc, chName, endpoint, payload) {
			var callApi = function () { return rpc.call("/api", chName + "/" + endpoint, payload || {}); };
			var callLegacy = function () { return rpc.call("/" + chName, endpoint, payload || {}); };
			var p = _queueFaceMode === "api" ? callApi() : _queueFaceMode === "legacy" ? callLegacy()
				: callApi().then(function (r) { _queueFaceMode = "api"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { queue: "api" }); } catch (e) {} return r; },
					function () { _queueFaceMode = "legacy"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { queue: "legacy" }); } catch (e) {} return callLegacy(); });
			return Promise.resolve(p);
		}

		function createController(connection) {
			var store = createSnapshotStore({ status: "loading", loaded: false, enabled: false, peak: false, windowSource: "", peakSource: "", debug: "auto", exempt: {}, pause: true, pauseManual: null, pauseExempt: {}, paused: { count: 0, sessions: [] }, pauseInstalled: true, autoPeakPause: true, ui: { sidebarEntry: false } });
			var cached = null; // { at, value }
			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, "queue", endpoint, payload || {}).then(function (result) {
					return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}).catch(function (err) {
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			/** v0.8.3 诊断上报: 拦截器/药丸在浏览器里, 静默失效时只能靠它远程取证 (服务端落 log/taskqueue/) */
			function report(event, detail) {
				try {
					return void call("diag", { event: event, detail: detail || {} });
				} catch (e) { /* 诊断失败绝不影响功能 */ }
			}
			/** v0.9.0: paused 摘要归一 (服务端 mode.get 新增字段; 老服务端没有 ⇒ 空摘要) */
			function pausedOf(value) {
				var p = value && value.paused;
				if (!p || typeof p !== "object" || !Array.isArray(p.sessions)) return { count: 0, sessions: [] };
				return { count: typeof p.count === "number" ? p.count : p.sessions.length, sessions: p.sessions };
			}
			function publish(value) {
				store.set({
					status: "ready",
					loaded: true,
					enabled: value.enabled === true,
					peak: value.peak === true,
					windowSource: String(value.windowSource || ""),
					peakSource: String(value.peakSource || value.windowSource || ""),
					debug: String(value.debug || "auto"),
					exempt: (value.exempt && typeof value.exempt === "object") ? value.exempt : {},
					pause: value.pause !== false,
					pauseManual: (value.pauseManual === true || value.pauseManual === false) ? value.pauseManual : null,
					autoPeakPause: value.autoPeakPause !== false,
					pauseExempt: (value.pauseExempt && typeof value.pauseExempt === "object") ? value.pauseExempt : {},
					pauseInstalled: value.pauseInstalled !== false, // v0.9.0: 闸门自检失败 ⇒ 设置卡加一句可见提示
					paused: pausedOf(value),
					// ★批4 T33: 读 `costTier`（服务端 `modeValue()` 自 v0.11.0 已给）⇒ 设置卡如实显示降级
					costTier: (value.costTier && typeof value.costTier === "object") ? value.costTier : null,
					ui: (value.ui && typeof value.ui === "object" && value.ui.sidebarEntry === true) ? { sidebarEntry: true } : { sidebarEntry: false }
				});
			}
			function refresh(force, ttlMs) {
				var ttl = typeof ttlMs === "number" ? ttlMs : STATUS_TTL_MS;
				if (!force && cached && Date.now() - cached.at < ttl) return Promise.resolve(cached.value);
				return Promise.all([call("mode.get", {}), call("ui.get", {})]).then(function (pair) {
					var res = pair[0], uiRes = pair[1];
					if (res.ok) {
						var value = res.value;
						if (uiRes && uiRes.ok && uiRes.value && uiRes.value.ui && typeof uiRes.value.ui === "object") value = Object.assign({}, value, { ui: uiRes.value.ui });
						cached = { at: Date.now(), value: value };
						publish(value);
						return value;
					}
					store.set({ status: "error", loaded: true, enabled: false, peak: false, windowSource: "", peakSource: "", debug: "auto", exempt: {}, pause: true, pauseManual: null, pauseExempt: {}, paused: { count: 0, sessions: [] }, pauseInstalled: true, autoPeakPause: true, costTier: null, ui: { sidebarEntry: false } });
					return null;
				});
			}
			refresh(true);
			// 周期性兜底刷新 (开关状态变化/时段切换/强制时段切换), 不阻塞任何操作
			// ★批6 件B（`#A339` 用户令「开关滞后可以修」）：**轮询的缓存 TTL 必须 ≤ 间隔的一半**
			//   病根（批5 VM 实测）：原传 `UI_POLL_MS`（**与间隔同值 15s**）⇒ tick 到达时缓存"还差几十 ms 才算过期"
			//   ⇒ 该次**直接吃缓存、不发请求** ⇒ 实际约每 2 tick 才真取数 ⇒ **静置显示滞后 ≈30s**。
			//   现改为 `UI_POLL_MS / 2` ⇒ 每 tick 必过期必取数 ⇒ **静置滞后上界 = 1 个 tick（15s）**。
			//   （如实登记代价：RPC 频次由"实际约 30s 一次"回到**设计值 15s 一次**；单次 `mode.get` 载荷极小。）
			setInterval(function () { void refresh(false, UI_POLL_MS / 2); }, UI_POLL_MS);
			/** v0.9.0 降级: RPC 失败 ⇒ 回退 UI 到服务端真实状态 (不以乐观值骗用户) */
			function resync() {
				return refresh(true).then(function () { return null; }, function () { return null; });
			}
			function setter(endpoint, payload, res) {
				if (res && res.ok) {
					cached = { at: Date.now(), value: res.value };
					publish(res.value);
					return res;
				}
				return resync().then(function () { return res; }); // 失败 ⇒ 回退到服务端真实状态
			}
			return {
				store: store,
				report: report,
				refresh: refresh,
				// 拦截判定用短 TTL (v0.8.3): 强制时段/豁免切换 ≤5s 生效, 避免"以为没生效"
				getStatus: function () { return refresh(false, PROMPT_TTL_MS); },
				setEnabled: function (enabled) {
					return call("mode.set", { enabled: enabled === true }).then(function (res) { return setter("mode.set", null, res); });
				},
				// v0.9.0 高峰暂停子开关 (全局): mode.set 只带 pause ⇒ 服务端不动其它字段
				setPause: function (pause) {
					return call("mode.set", { pause: pause === true }).then(function (res) { return setter("mode.set", null, res); });
				},
				// v0.13.2（d.4）: 高峰自动开启暂停开关（同一 RPC；只写 autoPeakPause，不动 pause/pauseManual）
				setAutoPeakPause: function (v) {
					return call("mode.set", { autoPeakPause: v === true }).then(function (res) { return setter("mode.set", null, res); });
				},
				// v0.10.0 S2: 本会话暂停豁免 (同端点 mode.exempt 的 pauseExempt 载荷)
				setPauseExempt: function (sessionId, pauseExempt) {
					return call("mode.exempt", { sessionId: sessionId, pauseExempt: pauseExempt === true }).then(function (res) { return setter("mode.exempt", null, res); });
				},
				setExempt: function (sessionId, exempt) {
					return call("mode.exempt", { sessionId: sessionId, exempt: exempt === true }).then(function (res) { return setter("mode.exempt", null, res); });
				},
				addTask: function (content, sessionId) {
					return call("add", { content: content, sessionId: sessionId });
				},
				// v0.15.0 面板: 列表 / 新建(带运行条件与目标) / 编辑 / 取消 / 立即派发 / 编辑锁
				listTasks: function () { return call("list", {}); },
				addTaskEx: function (payload) { return call("add", payload || {}); },
				editTask: function (payload) { return call("edit", payload || {}); },
				cancelTaskById: function (id) { return call("cancel", { id: id }); },
				runTaskById: function (id) { return call("runnow", { id: id }); },
				editStart: function (id) { return call("editstart", { id: id }); },
				editEnd: function (id) { return call("editend", { id: id }); },
				// ★批四：派发消息文案配置（服务端 /queue config.get|config.set；走既有 fetch 面，无需重启）
				saveUi: function (ui) {
					return call("ui.set", { ui: ui || {} }).then(function (res) {
						if (res && res.ok) return refresh(true).then(function () { return res; }, function () { return res; });
						return resync().then(function () { return res; });
					});
				},
				getDispatchConfig: function () { return call("config.get", {}); },
				setDispatchConfig: function (patch) { return call("config.set", patch || {}); }
			};
		}

		// ---------- 拦截: 0.1.2 Session.prompt (2026-09-11 P3 适配 / 2026-09-12 修复) ----------
		// 0.1.2 起 connection 服务只剩 { isLoopback, generation, state, rpc, reconnect,
		// registerGenerationSource } —— **`connection.api` 已不存在**，旧代码
		// `connection.api.sessions.prompt` 包装恒不执行 (guard 直接 return) → 错峰拦截静默失效。
		// 真实发送链路: composer → 会话对象 `prompt(content, mode, signal, requestId)`
		//   (content = [{type:"text",text}]|[{type:"image",...}]; 返回 { ok, value:{accepted} } 或 { ok:false, error })。
		// 类本身未导出 ⇒ 用「已捕获实例的 prototype」包装 (WeakSet 去重, 一次包装覆盖所有会话)。
		//
		// ⚠️ 2026-09-12 修复: P3 的两条捕获路径在 0.1.2 下**都拿不到会话**, 拦截器从未安装且完全静默:
		//   ① apply 发生在页面启动早期, `sessions.list` 快照的 current 仍是 undefined (seed 落空);
		//   ② 唯一兜底 = 药丸槽 props.session —— 但 0.1.2 的 session 作用域槽只给
		//      `props.sessionId` + `useSession` hook (源码: renderSlot("conversation.input.left", {})),
		//      老代码读 props.session 恒 undefined → 药丸 return null → 兜底也没了。
		//   现在三条并行捕获路径 (任一成功即完成原型包装), 且每一步都上报诊断:
		//     a) 订阅 `sessions.list` (列表就绪/切换会话时补挂, 解决页面早期 current 为空);
		//     b) 药丸渲染时用 useSession hook / 槽 inject 工厂第一参(会话 id) 捕获实例;
		//     c) `window.__dshTaskqueueDebug` + /queue RPC diag (无浏览器控制台也能远程确认是否装上)。
		var patchedPromptProtos = new WeakSet();
		// controller 绑定键: 放在被包装原型的标记属性上 (每次 apply 重新指向当前 controller,
		// 避免插件热重载/重复 apply 后旧 controller 的 60s 状态缓存残留)
		var CTL_KEY = "__dshTaskqueueOffpeakCtl";
		var captureSessionFn = null; // 由 installPromptInterceptor 赋值; 药丸/槽位渲染时把会话实例喂进来
		var lastPillDiagKey = "";
		// 诊断状态 (供 CDP/E2E 与用户自查: window.__dshTaskqueueDebug)
		// ★批二 c.2：**会话级** installed 如实上报（页面级 installed 不再掩盖单会话失败）：
		//   `sessions[sid] === true` = 该会话的 prompt 层拦截已挂上；`=== false` = 拿到 live Session 但没有 prompt（宿主不兼容）；
		//   缺失 = 未知（尚未拿到该会话实例），UI 不得据此报"未安装"。
		var debugState = { version: "0.12.0", installed: false, sendPatched: false, sessionId: null, lastEvent: null, lastAt: 0, sessions: Object.create(null) };
		try { window.__dshTaskqueueDebug = debugState; } catch (e) { /* 非浏览器环境忽略 */ }
		/** v0.8.6: 错峰拦截是否"确定未安装" —— 渲染期读取 (不缓存: 拦截器是异步补挂的)。
		 *  fail-loud 语义: 未安装 = 高峰消息会直发 (按高峰价), UI 必须显示红字告警,
		 *  绝不伪装成"平峰 · 正常发送" (历史三次静默失效: 坑 14/16/22)。 */
		function interceptorMissing() {
			try { return debugState.installed !== true; } catch (e) { return false; }
		}
		/** 页面级主拦截是否可用（sendSession 是 composer 主路径；prompt 层是其兜底） */
		function pageInterceptorOk() {
			try { return debugState.sendPatched === true || debugState.installed === true; } catch (e) { return false; }
		}
		/** 会话级 installed：true/false=已定案；null=未知（尚未捕获到该会话 live 实例，如实标未知，不冒充失败） */
		function sessionInterceptorState(sessionId) {
			try {
				if (!sessionId) return null;
				var k = String(sessionId);
				return Object.prototype.hasOwnProperty.call(debugState.sessions, k) ? debugState.sessions[k] === true : null;
			} catch (e) { return null; }
		}
		/** c.4 诊断去噪：patch.no-prompt 同一原型只记首条 + 每 200 条记一次计数汇总；session.captured 每会话 60s 限流 */
		var PATCH_FAIL = { protos: new WeakMap() };
		function noteNoPrompt(controller, why, proto) {
			var pname = proto ? String((proto.constructor && proto.constructor.name) || "?") : "null";
			var n = 0;
			try { n = (proto && PATCH_FAIL.protos.get(proto)) || 0; } catch (e) { n = 0; }
			n += 1;
			try { if (proto) PATCH_FAIL.protos.set(proto, n); } catch (e) { /* ignore */ }
			if (n === 1) diag(controller, "patch.no-prompt", { why: why, proto: pname, first: true });
			else if (n % 200 === 0) diag(controller, "patch.no-prompt.suppressed", { why: why, proto: pname, count: n });
		}
		var CAPTURE_DIAG = { at: Object.create(null), last: Object.create(null) };
		var CAPTURE_DIAG_TTL_MS = 60 * 1000;
		function noteSessionCaptured(controller, sessionId, installed) {
			try {
				var sid = String(sessionId || "");
				if (!sid) return;
				var now = Date.now();
				var changed = CAPTURE_DIAG.last[sid] !== installed;
				var stale = now - (CAPTURE_DIAG.at[sid] || 0) >= CAPTURE_DIAG_TTL_MS;
				if (!changed && !stale) return;
				CAPTURE_DIAG.at[sid] = now;
				CAPTURE_DIAG.last[sid] = installed;
				diag(controller, "session.captured", { sessionId: sid, installed: installed === true });
			} catch (e) { /* ignore */ }
		}
		function diag(controller, event, detail) {
			debugState.lastEvent = event;
			debugState.lastAt = Date.now();
			debugState.detail = detail || {};
			try {
				if (typeof controller === "function") controller(event, detail || {});
				else if (controller && typeof controller.report === "function") controller.report(event, detail || {});
			} catch (e) { /* 诊断不影响功能 */ }
		}
		/** 取会话实例: sessions 服务优先 (不依赖是否已渲染), 兜底用槽位捕获到的实例 */
		function acquireSession(ctx, sessionId, fallback) {
			var sessions = ctx.get("sessions");
			if (sessions && typeof sessions.binding === "function" && sessionId) {
				try {
					var binding = sessions.binding(sessionId);
					if (binding && binding.session) return binding.session;
				} catch (e) { /* 未 scoped/未列出 → 走兜底 */ }
			}
			return fallback || null;
		}
		/** ★批二 c.2: 是否 live Session 对象（自身或原型带 prompt 方法；快照对象不算） */
		function isLiveSessionObject(obj) {
			try {
				if (!obj || typeof obj !== "object") return false;
				if (typeof obj.prompt === "function") return true;
				var proto = Object.getPrototypeOf(obj);
				return !!(proto && typeof proto.prompt === "function");
			} catch (e) { return false; }
		}
		/**
		 * 包装会话实例原型上的 prompt。返回 true 表示本次成功包装 (或已包装)。
		 * 原方法签名 (0.1.2): (content, mode, signal, requestId)，用 variadic 转发保证不过期。
		 */
		function patchSessionPrompt(controller, session, why) {
			if (!session) return false;
			var proto = Object.getPrototypeOf(session);
			// ★批二 c.2：**只接受 live Session 实例**（原型上有 prompt）；快照/合成对象（useSession 返回值、
			//   seed 的 `{id}` 兜底）一律不包装、不冒充失败。
			if (!proto || typeof proto.prompt !== "function") {
				// c.4: 同原型只记首条（meta: 快照对象 proto=Object.prototype；宿主缺陷实例另计）
				noteNoPrompt(controller, why, proto);
				// c.2: 只有"看起来确为会话对象"（有 sessionId/id 且原型不是 Object.prototype）才判定为会话级失败；
				//   快照对象无法判定 ⇒ 保持未知，不冒充失败。
				var sidLike = (session && (session.sessionId || session.id)) || null;
				if (sidLike && proto && proto !== Object.prototype) {
					debugState.sessions[String(sidLike)] = false;
					noteSessionCaptured(controller, sidLike, false);
				}
				return false;
			}
			// 同一原型只包装一次; controller 绑定放在原型标记属性上, 每次 apply 重新指向
			// (插件热重载/重复 apply 时旧 controller 的 60s 状态缓存不会残留)
			if (!patchedPromptProtos.has(proto)) {
				var origPrompt = proto.prompt;
				proto.prompt = async function (content, mode, signal, requestId) {
					var ctl = this[CTL_KEY];
					try {
						// 只拦截: 开关开 + 高峰 + 纯文本 (无图片) + 非空 + 本会话未豁免
						var status = ctl ? await ctl.getStatus() : null;
						if (status && status.enabled === true && status.peak === true) {
							var parts = Array.isArray(content) ? content : [];
							var hasImage = parts.some(function (p) { return p && p.type === "image"; });
							var text = parts.filter(function (p) { return p && p.type === "text" && typeof p.text === "string"; })
								.map(function (p) { return p.text; }).join("").trim();
							var sessionId = this && (this.sessionId || this.id);
							if (!hasImage && text !== "" && sessionId) {
								// v0.8.0: 豁免会话 (服务端持久化 exempt map) 高峰照常发送
								var exempt = !!(status.exempt && status.exempt[sessionId] === true);
								if (!exempt) {
									var res = await ctl.addTask(text, sessionId);
									if (res && res.ok) {
										// engaged = 服务端把该 blank 会话转正了 (发了确认 turn, 防 GUI 复用新会话导致串台)
										diag(ctl, "hit.queued", { sessionId: sessionId, chars: text.length, debug: status.debug, taskId: res.value && res.value.id, engaged: !!(res.value && res.value.engaged) });
										// 模拟 prompt 成功 (composer 清空输入框; 队列横幅由服务端注入, 消息不进 LLM)
										return { ok: true, value: { accepted: true } };
									}
									diag(ctl, "hit.add-failed", { sessionId: sessionId, error: (res && res.error) || null });
									// 入队失败 → 不静默吞消息, 回退正常发送
								}
							}
						}
					} catch (e) { diag(ctl, "hit.error", { error: String((e && e.message) || e) }); }
					return origPrompt.call(this, content, mode, signal, requestId);
				};
				patchedPromptProtos.add(proto);
				diag(controller, "interceptor.installed", { why: why });
			}
			try { proto[CTL_KEY] = controller; } catch (e) { return false; }
			var sid = (session && (session.sessionId || session.id)) || null;
			if (sid) debugState.sessions[String(sid)] = true;
			return true;
		}
		/**
		 * v0.8.5: 在 **conversation.sendSession** 上再加一层拦截, 目的是"根本别建本地乐观 echo"。
		 * 背景: composer 提交 = sink → `conversation.sendSession(session, text, imageIds, mode, signal)`
		 *   → `session.beginSubmission(...)`(同步插入一条**本地 submitted echo**, 即 GUI 里"发出去了"的
		 *   那条消息) → `session.prompt(...)`。只在 prompt 层拦截时, echo 已经建好了: 我们返回模拟成功,
		 *   而这条消息永远不会被宿主回执 → echo **永不 retire**, 表现为"聊天里出现一条消息, 刷新后消失"
		 *   (用户实测反馈)。
		 * 这里前移到 sendSession: 命中错峰 → 调 RPC 入队 + 直接返回 `{kind:"success"}`(composer 清空
		 *   输入框、草稿/图片按成功处理), **完全不进入 beginSubmission** ⇒ 不产生任何幽灵消息;
		 *   会话里只剩「给 agent 的固定提示(转正确认 turn)」+「任务 #N 已入队」横幅。
		 * 兼容性: 只在"开关开 + 高峰 + 无图片 + 文本非空 + 本会话未豁免"时短路, 其余情况**原样转发**
		 *   给官方实现 (含图片序列化/回执 retirement 逻辑一行未动); session.prompt 那层包装保留作兜底
		 *   (programmatic `conversation.send()`、子会话等路径仍走 prompt)。
		 */
		var patchedSendProtos = new WeakSet();
		function patchConversationSendSession(controller, conversation) {
			if (!conversation) return false;
			var proto = Object.getPrototypeOf(conversation);
			if (!proto) return false;
			if (!patchedSendProtos.has(proto)) {
				var origSend = proto.sendSession;
				if (typeof origSend !== "function") {
					diag(controller, "patch.no-sendSession", { proto: String((proto.constructor && proto.constructor.name) || "?") });
					return false;
				}
				// ★批二 c.3：第六参 `accept` 属宿主 composer 合同的一部分 —— 包装后必须**逐参透传**，
				//   否则宿主升级依赖第 6 参的路径（如附件/回执）会静默丢参。
				proto.sendSession = async function (session, text, imageIds, mode, signal, accept) {
					var ctl = this[CTL_KEY] || controller;
					try {
						var ids = Array.isArray(imageIds) ? imageIds : [];
						var body = typeof text === "string" ? text.trim() : "";
						if (ids.length === 0 && body !== "") {
							var status = ctl ? await ctl.getStatus() : null;
							if (status && status.enabled === true && status.peak === true) {
								var sessionId = session && (session.sessionId || session.id);
								var exempt = !!(status.exempt && sessionId && status.exempt[sessionId] === true);
								if (sessionId && !exempt) {
									var res = await ctl.addTask(body, sessionId);
									if (res && res.ok) {
										diag(ctl, "hit.queued", {
											sessionId: sessionId, chars: body.length, debug: status.debug,
											taskId: res.value && res.value.id, engaged: !!(res.value && res.value.engaged),
											via: "sendSession" // v0.8.5: 未建本地 echo (无幽灵消息)
										});
										return { kind: "success" }; // 官方 composer 只判 kind
									}
									diag(ctl, "hit.add-failed", { sessionId: sessionId, via: "sendSession", error: (res && res.error) || null });
								}
							}
						}
					} catch (e) { diag(ctl, "hit.error", { via: "sendSession", error: String((e && e.message) || e) }); }
					return origSend.call(this, session, text, imageIds, mode, signal, accept);
				};
				patchedSendProtos.add(proto);
				try { debugState.conversationRef = conversation; } catch (e) { /* 调试引用失败忽略 */ }
				diag(controller, "interceptor.sendSession", { why: "patched" });
			}
			try { proto[CTL_KEY] = controller; } catch (e) { return false; }
			return true;
		}

		function installPromptInterceptor(ctx, controller) {
			// v0.8.5: 第一优先 —— 包装 conversation.sendSession (composer 的真实入口, 在建本地 echo 之前)
			try {
				var conversation = ctx.get("conversation");
				// 调试/E2E 引用: 无论包装成败都暴露 (便于真浏览器测试直接走官方 composer 入口)
				try { if (conversation) debugState.conversationRef = conversation; } catch (e) { /* ignore */ }
				var okSend = patchConversationSendSession(controller, conversation);
				debugState.sendPatched = okSend === true;
				diag(controller, "apply.conversation", { hasConversation: !!conversation, sendSessionPatched: debugState.sendPatched });
			} catch (e) { diag(controller, "patch.sendSession-error", { error: String((e && e.message) || e) }); }
			// 供药丸/槽位在渲染时把会话实例喂进来 (渲染必然早于发送)
			captureSessionFn = function (s) {
				if (!s) return false;
				var sid = s.sessionId || s.id || null;
				// ★批二 c.2：优先 sessions.binding 反查 live 实例；反查不到时**只有对象本身确为 live Session**
				//   （自身/原型带 prompt）才接受；快照对象直接丢弃（不再当兜底包装）。
				var inst = acquireSession(ctx, sid, null);
				if (!inst && isLiveSessionObject(s)) inst = s;
				if (!inst) {
					// 未知 ≠ 失败：不写 sessions[sid]=false；但按 c.4 对"非 live 对象"记首条+计数（不再每次刷屏）
					var snapProto = null;
					try { snapProto = s && typeof s === "object" ? Object.getPrototypeOf(s) : null; } catch (e) { snapProto = null; }
					noteNoPrompt(controller, "capture-non-live", snapProto);
					if (sid && debugState.sessionId !== sid) debugState.sessionId = sid;
					return false;
				}
				var ok = patchSessionPrompt(controller, inst, "capture");
				if (ok) { debugState.installed = true; debugState.sessionRef = inst; }
				if (sid) {
					debugState.sessionId = sid;
					noteSessionCaptured(controller, sid, ok);
				}
				return ok;
			};
			var sessions = null;
			try { sessions = ctx.get("sessions"); } catch (e) { sessions = null; }
			diag(controller, "apply", {
				hasSessions: !!sessions,
				hasList: !!(sessions && sessions.list),
				hasBinding: !!(sessions && typeof sessions.binding === "function")
			});
			// a) 立即尝试 seed + 订阅会话列表 (current 出现/切换会话时补挂)
			function seed() {
				try {
					var snap = sessions && sessions.list && sessions.list.getSnapshot && sessions.list.getSnapshot();
					var id = snap && (snap.current || (snap.ids && snap.ids[0]));
					if (!id) return;
					// ★批二 c.2：seed 只用 live 实例（sessions.binding 反查），不再喂 `{id}` 合成对象
					var live = acquireSession(ctx, id, null);
					if (live) captureSessionFn(live);
				} catch (e) { diag(controller, "seed.error", { error: String((e && e.message) || e) }); }
			}
			seed();
			if (sessions && sessions.list && typeof sessions.list.subscribe === "function") {
				try {
					var unsub = sessions.list.subscribe(seed);
					ctx.effect(function () {
						return function () { try { unsub(); } catch (e) { /* 卸载失败忽略 */ } };
					}, "ui-taskqueue: 错峰拦截器补挂 (sessions.list 订阅)");
				} catch (e) { diag(controller, "subscribe.error", { error: String((e && e.message) || e) }); }
			}
			// c) 兜底: 订阅也没拿到时, 短时重试 (会话列表/作用域就绪有延迟)
			//    v0.8.5: 同时重试 conversation.sendSession 包装 (该服务若在本插件 apply 时尚未就绪)
			//    整段 try/catch: 定时器不可用/异常绝不能让 apply 中断 (否则药丸与设置卡都不注册)
			try {
				// ⚠️ 实测: `conversation` 服务在 apply 时**通常还没就绪** (cordis 只按 exports.inject
				//    ["slots","locale","connection","sessions"] 门控 apply), sendSession 包装实际是靠这里
				//    的补挂完成的 —— 因此窗口给足 2 分钟 (60 次), 只在两者都完成时提前退出。
				var tries = 0;
				var timer = setInterval(function () {
					tries += 1;
					if (debugState.installed && debugState.sendPatched) { clearInterval(timer); return; }
					if (tries > 60) {
						clearInterval(timer);
						if (!debugState.sendPatched) diag(controller, "sendSession.give-up", { tries: tries - 1 });
						return;
					}
					seed();
					try {
						var convNow = ctx.get("conversation");
						if (convNow) {
							try { debugState.conversationRef = convNow; } catch (e) { /* ignore */ }
							if (!debugState.sendPatched) debugState.sendPatched = patchConversationSendSession(controller, convNow);
						}
					} catch (e) { /* 下轮再试 */ }
				}, 2000);
				ctx.effect(function () { return function () { clearInterval(timer); }; }, "ui-taskqueue: 错峰拦截器安装重试");
			} catch (e) { diag(controller, "retry.unavailable", { error: String((e && e.message) || e) }); }
		}

		// ---------- ★批二 c.1 胶囊状态机（纯函数；用户 2026-11-24 最终口径） ----------
		// 颜色语义 = 「此刻这条消息会怎样」：会入队=橙 / 会暂停=青 / 两者=玫红 / 不会拦=绿 / 正在停=黄 / 拦截器未安装=红 / 未启用=灰。
		// 不加第 8 色：时段未知（costTier 未就绪/降级）时**沿用保守高峰的行为色**，文字后加「?」，弹层写「时段未知，暂按高峰处理」。
		// 全关（未启用）可点开只读弹层（引导去设置）；debug 强制时段在弹层与 title 加额外文字。
		// 优先级：未安装 > 正在停 > 全关(未启用) > 行为色（会入队/会暂停/两者/立即发送），未知只作行为文字后缀。
		var PILL_DATA_TEXT = { off: "未启用", queue: "会入队", pause: "会暂停", both: "入队+暂停", send: "立即发送", hold: "正在停", err: "拦截器未安装" };
		var PILL_LABEL_KEY = { off: "pillOff", queue: "pillQueue", pause: "pillPause", both: "pillBoth", send: "pillSend", hold: "pillPaused", err: "pillErr" };
		var PILL_DESC_KEY = { off: "descOff", queue: "descQueue", pause: "descPause", both: "descBoth", send: "descSend", hold: "descHold", err: "descErr" };
		var PILL_DATA_STATE = { err: "broken", hold: "paused", send: "exempt", queue: "peak", pause: "peak", both: "peak", off: "offpeak" };
		/**
		 * @param {{state:object, sessionId:string|null, sessionInstalled:boolean|null, pageInstalled:boolean}} input
		 * @param {function(string):string} t 词典
		 * @returns 视图模型（组件/判据共用；render=false ⇒ 胶囊不渲染）
		 */
		function computePillView(input, t) {
			var state = (input && input.state) || {};
			var sessionId = (input && input.sessionId) || null;
			var ready = !!(state.loaded && state.status === "ready");
			var g1 = state.enabled === true;
			var g2 = state.pause !== false;
			var peak = state.peak === true;
			var debug = String(state.debug || "auto");
			var debugForced = debug !== "auto";
			var tierOk = !!(state.costTier && state.costTier.loaded === true && state.costTier.degraded !== true);
			var unknown = !tierOk; // 时段未知 ⇒ 服务端已按保守高峰给 peak=true；文字加 ?，不新增颜色
			var s1 = !!(sessionId && state.exempt && state.exempt[sessionId] === true);
			var s2 = !!(sessionId && state.pauseExempt && state.pauseExempt[sessionId] === true);
			var pausedRec = null;
			if (ready && sessionId && state.paused && Array.isArray(state.paused.sessions)) {
				for (var i = 0; i < state.paused.sessions.length; i++) { var rec = state.paused.sessions[i]; if (rec && rec.sessionId === sessionId) { pausedRec = rec; break; } }
			}
			var paused = !!pausedRec;
			var sessionInstalled = (input && input.sessionInstalled);
			var pageInstalled = !(input && input.pageInstalled === false);
			// 拦截器缺失：页面级主路径不可用，或**本会话** prompt 层已定案为失败；未知不冒充失败（c.2）
			var interceptorBad = g1 && (sessionInstalled === false || (sessionInstalled === null && !pageInstalled));
			var willQueue = g1 && peak && !s1;   // 与批一服务端/客户端拦截器同口径（enabled && peak && !exempt）
			var willPause = g2 && !s1 && !s2;    // 与批一 pauseGate 同口径（S1/S2 均 skip）
			var view = {
				render: false, key: "off", dataText: PILL_DATA_TEXT.off, dataState: "offpeak",
				text: "", suffix: "", textKey: "pillOff", descKey: "descOff", descText: "",
				clickable: true, readOnly: false, debugText: null, whyText: "",
				pausedText: null, pausedRec: pausedRec,
				s1: { on: s1, disabled: !g1, hint: g1 ? null : "globalOffHint" },
				s2: { on: s2, disabled: !g2, hint: g2 ? null : "globalOffHint" },
				titleText: "", ariaText: ""
			};
			if (!ready || !sessionId) return view;
			view.render = true;
			var behaviorKey = (willQueue && willPause) ? "both" : willQueue ? "queue" : willPause ? "pause" : "send";
			if (interceptorBad) view.key = "err";
			else if (paused) view.key = "hold";
			else if (!g1 && !g2) view.key = "off";
			else view.key = behaviorKey;
			view.dataText = PILL_DATA_TEXT[view.key];
			view.dataState = PILL_DATA_STATE[view.key];
			view.textKey = PILL_LABEL_KEY[view.key];
			view.descKey = PILL_DESC_KEY[view.key];
			view.readOnly = view.key === "off";
			if (view.key !== "off" && view.key !== "hold" && view.key !== "err" && unknown) view.suffix = t("unknownSuffix");
			var baseText = t(view.textKey);
			view.text = baseText + view.suffix;
			view.labelText = view.key === "hold" ? t("pillPaused") : view.text;
			view.descText = t(view.descKey) + (view.key !== "off" && view.key !== "hold" && view.key !== "err" && unknown ? " " + t("descUnknown") : "");
			if (debugForced) view.debugText = t("debugForced").replace("%s", debug === "peak" ? "peak" : debug === "offpeak" ? "offpeak" : debug);
			if (pausedRec) {
				var hm = "";
				try { if (pausedRec.nextOffpeakAt) { var d = new Date(pausedRec.nextOffpeakAt); if (!isNaN(d.getTime())) hm = new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(11, 16); } } catch (e) { hm = ""; }
				view.pausedText = pausedRec.mode === "offpeak" ? t("pausedWaiting") : (hm ? t("holdEta").replace("%s", hm) : t("pausedWaiting"));
			}
			var why = t("whyLabel") + "G1 " + (g1 ? "开" : "关") + " · G2 " + (g2 ? "开" : "关")
				+ " ｜ 时段 " + (peak ? "高峰" : "非高峰") + (debugForced ? "（debug 强制 " + debug + "）" : "")
				+ (unknown ? "（时段未知，暂按高峰处理）" : "")
				+ " ｜ 本会话 S1 " + (s1 ? "开" : "关") + " · S2 " + (s2 ? "开" : "关");
			view.whyText = why;
			view.titleText = view.labelText + (debugForced ? " · " + view.debugText : "") + " · " + why;
			view.ariaText = view.readOnly ? view.labelText + " · " + t("offHint") : t("triggerAria").replace("%s", view.labelText);
			return view;
		}

		// ---------- 设置卡: 错峰出行模式开关 + 状态 ----------
		function TaskQueueCard(props) {
			// ★2026-11-28 修复（左栏「任务队列」页文案回落成键 + 开关全失效）：
			//   卡片在**两个宿主位置**渲染 —— ① 插件详情页 plugins.bundle.config（注册 locale: NS ⇒ 宿主 t 是 NS 词典）；
			//   ② 左栏「任务队列」独立页 main 槽（注册 locale: PANEL_NS ⇒ 宿主 t 只认页壳词典 entry/page.*，
			//   卡片键全部回落成键；且该槽 inject 只给 pageT/entryT/savePluginUi ⇒ setEnabled/setPause/
			//   setAutoPeakPause/getDispatchConfig/setDispatchConfig/refreshStatus 全缺 ⇒ 点开关抛 TypeError「无声失效」）。
			//   修法：两处注入面都显式给 `cardT`（= 绑定 NS 的词典）与同一份卡片动作面；卡内优先用 cardT。
			var t = props.cardT || props.t;
			var state = props.useTaskQueue(function (s) { return s; });
			var loaded = !!state.loaded;
			var busy = React.useRef(false);
			var [flash, setFlash] = React.useState(false);
			// v0.9.0: 高峰暂停子开关 (全局, 与胶囊弹层同一个 RPC mode.set {pause})
			var pauseBusy = React.useRef(false);
			var [pauseFlash, setPauseFlash] = React.useState(false);
			// v0.13.2（d.4）: 高峰自动开启暂停开关（默认开 = 现行行为）
			var autoPeakBusy = React.useRef(false);
			var [autoPeakFlash, setAutoPeakFlash] = React.useState(false);
			// ★批四: 派发文案（开头/结尾）本地编辑态；进入卡时从服务端 config.get 回填
			var [tpl, setTpl] = React.useState({ loaded: false, busy: false, prefix: "", suffix: "", defaults: null, limits: null, error: "", warnings: [], flash: false,
				// v0.16.0: 三类模板 + 全局派发默认模型（null = 跟随宿主）
				templates: { offpeak: { prefix: "", suffix: "" }, at: { prefix: "", suffix: "" }, restart: { prefix: "", suffix: "" } },
				// v0.16.7（任务 #400）：尾部重命名提示策略（off 默认 / newSessionFirst 仅新建会话第一条）
				renameHintPolicy: "off", renameHintBusy: false, renameHintFlash: false, renameHintError: "",
				model: null, hostDefault: null, efforts: [], modelSource: "host", modelBusy: false, modelFlash: false, modelError: "" });
			// v0.16.1: 全局派发默认模型的目录（与会话内模型菜单同源）
			var catState = React.useState({ status: "idle", value: null, error: null });
			var cat = catState[0];
			function loadCatalog() {
				if (typeof props.getModelCatalog !== "function") { catState[1]({ status: "error", value: null, error: "未注入模型目录（宿主未提供）" }); return; }
				catState[1]({ status: "loading", value: cat && cat.value ? cat.value : null, error: null });
				Promise.resolve(props.getModelCatalog()).then(function (res) {
					if (res && res.ok === true) catState[1]({ status: "ready", value: res.value, error: null });
					else catState[1]({ status: "error", value: null, error: String((res && res.error) || "unknown") });
				}, function (err) { catState[1]({ status: "error", value: null, error: String((err && err.message) || err) }); });
			}
			React.useEffect(function () { loadCatalog(); }, []);
			var tplMounted = React.useRef(true);
			React.useEffect(function () {
				tplMounted.current = true;
				var alive = true;
				if (typeof props.getDispatchConfig !== "function") { setTpl(function (prev) { return Object.assign({}, prev, { loaded: true }); }); return function () { alive = false; }; }
				props.getDispatchConfig().then(function (res) {
					if (!alive) return;
					if (res && res.ok && res.value) {
						var s = res.value.settings || {};
						var tmpl = s.templates && typeof s.templates === "object" ? s.templates : {};
						var normType = function (v) { var o = v && typeof v === "object" ? v : {}; return { prefix: typeof o.prefix === "string" ? o.prefix : "", suffix: typeof o.suffix === "string" ? o.suffix : "" }; };
						var mdl = s.model && typeof s.model === "object" ? s.model : null;
						setTpl(function (prev) {
							return Object.assign({}, prev, {
								loaded: true,
								prefix: typeof s.prefix === "string" ? s.prefix : "",
								suffix: typeof s.suffix === "string" ? s.suffix : "",
								defaults: res.value.defaults || null,
								limits: res.value.limits || null,
								templates: { offpeak: normType(tmpl.offpeak), at: normType(tmpl.at), restart: normType(tmpl.restart) },
								model: mdl,
								renameHintPolicy: s.renameHintPolicy === "newSessionFirst" ? "newSessionFirst" : "off",
								hostDefault: res.value.hostDefault || null,
								efforts: Array.isArray(res.value.efforts) ? res.value.efforts : ["off", "minimal", "low", "medium", "high", "xhigh", "max"],
								modelSource: res.value.modelSource || (mdl ? "file" : "host"),
								warnings: Array.isArray(res.value.warnings) ? res.value.warnings : [],
								error: res.value.invalid ? t("tplLoadFailed") + ": " + String(res.value.invalid) : ""
							});
						});
					} else {
						setTpl(function (prev) { return Object.assign({}, prev, { loaded: true, error: t("tplLoadFailed") + ": " + String((res && res.error && res.error.message) || "unknown") }); });
					}
				}, function (err) { if (alive && tplMounted.current) setTpl(function (prev) { return Object.assign({}, prev, { loaded: true, error: t("tplLoadFailed") + ": " + String((err && err.message) || err) }); }); });
				return function () { alive = false; };
			}, []);
			function onTplChange(field, value) {
				setTpl(function (prev) { var n = Object.assign({}, prev); n[field] = String(value == null ? "" : value); n.flash = false; return n; });
			}
			function onTplTypeChange(type, field, value) {
				setTpl(function (prev) {
					var n = Object.assign({}, prev);
					var tpls = Object.assign({}, n.templates);
					var one = Object.assign({}, tpls[type] || { prefix: "", suffix: "" });
					one[field] = String(value == null ? "" : value);
					tpls[type] = one;
					n.templates = tpls;
					n.flash = false;
					return n;
				});
			}
			function onModelChange(field, value) {
				setTpl(function (prev) {
					var n = Object.assign({}, prev);
					n.model = Object.assign({ provider: "", model: "", reasoningEffort: "" }, n.model || {});
					n.model[field] = String(value == null ? "" : value);
					n.modelFlash = false; n.modelError = "";
					return n;
				});
			}
			function saveModel() {
				if (tpl.modelBusy || typeof props.setDispatchConfig !== "function") return;
				var m = Object.assign({}, tpl.model || {});
				var provider = String(m.provider || "").trim();
				var model = String(m.model || "").trim();
				var effort = String(m.reasoningEffort || "").trim();
				if (!provider || !model) { setTpl(function (prev) { return Object.assign({}, prev, { modelError: t("toast.needModel"), modelFlash: false }); }); return; }
				var payload = { provider: provider, model: model };
				if (effort) payload.reasoningEffort = effort;
				setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: true, modelError: "", modelFlash: false }); });
				props.setDispatchConfig({ model: payload }).then(function (res) {
					if (res && res.ok && res.value) {
						var s2 = (res.value && res.value.settings) || {};
						setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: false, modelFlash: true, model: s2.model || payload, modelSource: res.value.modelSource || "file", hostDefault: res.value.hostDefault || prev.hostDefault }); });
					} else {
						setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: false, modelError: t("tplSaveFailed") + ": " + String((res && res.error && res.error.message) || "unknown") }); });
					}
				}, function (err) { setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: false, modelError: t("tplSaveFailed") + ": " + String((err && err.message) || err) }); }); });
			}
			function followHostModel() {
				if (tpl.modelBusy || typeof props.setDispatchConfig !== "function") return;
				setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: true, modelError: "", modelFlash: false }); });
				props.setDispatchConfig({ model: null }).then(function (res) {
					if (res && res.ok && res.value) {
						setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: false, modelFlash: true, model: null, modelSource: "host", hostDefault: res.value.hostDefault || prev.hostDefault }); });
					} else {
						setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: false, modelError: t("tplSaveFailed") + ": " + String((res && res.error && res.error.message) || "unknown") }); });
					}
				}, function (err) { setTpl(function (prev) { return Object.assign({}, prev, { modelBusy: false, modelError: t("tplSaveFailed") + ": " + String((err && err.message) || err) }); }); });
			}
			/** v0.16.7（任务 #400）：尾部重命名提示策略开关 —— 立即保存（off 默认 / newSessionFirst 仅新建会话第一条）。 */
			function toggleRenameHint() {
				if (tpl.renameHintBusy || tpl.renameHintPolicy === undefined || typeof props.setDispatchConfig !== "function") return;
				var next = tpl.renameHintPolicy === "newSessionFirst" ? "off" : "newSessionFirst";
				setTpl(function (prev) { return Object.assign({}, prev, { renameHintBusy: true, renameHintError: "", renameHintFlash: false }); });
				props.setDispatchConfig({ renameHintPolicy: next }).then(function (res) {
					if (res && res.ok && res.value) {
						var sv = (res.value && res.value.settings) || {};
						setTpl(function (prev) { return Object.assign({}, prev, { renameHintBusy: false, renameHintFlash: true, renameHintPolicy: sv.renameHintPolicy === "newSessionFirst" ? "newSessionFirst" : "off" }); });
					} else {
						setTpl(function (prev) { return Object.assign({}, prev, { renameHintBusy: false, renameHintError: t("tplSaveFailed") + ": " + String((res && res.error && res.error.message) || "unknown") }); });
					}
				}, function (err) { setTpl(function (prev) { return Object.assign({}, prev, { renameHintBusy: false, renameHintError: t("tplSaveFailed") + ": " + String((err && err.message) || err) }); }); });
			}
			function saveTpl() {
				if (tpl.busy || typeof props.setDispatchConfig !== "function") return;
				setTpl(function (prev) { return Object.assign({}, prev, { busy: true, error: "", flash: false }); });
				props.setDispatchConfig({ prefix: tpl.prefix, suffix: tpl.suffix, templates: tpl.templates }).then(function (res) {
					if (res && res.ok && res.value) {
						var s = (res.value && res.value.settings) || {};
						var tmpl2 = s.templates && typeof s.templates === "object" ? s.templates : {};
						var nt = function (v) { var o = v && typeof v === "object" ? v : {}; return { prefix: typeof o.prefix === "string" ? o.prefix : "", suffix: typeof o.suffix === "string" ? o.suffix : "" }; };
						setTpl(function (prev) { return Object.assign({}, prev, { busy: false, flash: true, prefix: typeof s.prefix === "string" ? s.prefix : prev.prefix, suffix: typeof s.suffix === "string" ? s.suffix : prev.suffix, templates: { offpeak: nt(tmpl2.offpeak), at: nt(tmpl2.at), restart: nt(tmpl2.restart) }, warnings: Array.isArray(res.value.warnings) ? res.value.warnings : [], error: "" }); });
					} else {
						setTpl(function (prev) { return Object.assign({}, prev, { busy: false, error: t("tplSaveFailed") + ": " + String((res && res.error && res.error.message) || "unknown") }); });
					}
				}, function (err) { setTpl(function (prev) { return Object.assign({}, prev, { busy: false, error: t("tplSaveFailed") + ": " + String((err && err.message) || err) }); }); });
			}
			function resetTpl() {
				var d = tpl.defaults || {};
				setTpl(function (prev) {
					var n = Object.assign({}, prev);
					if (typeof d.prefix === "string") n.prefix = d.prefix;
					if (typeof d.suffix === "string") n.suffix = d.suffix;
					n.flash = false; n.error = ""; n.warnings = [];
					return n;
				});
			}
			function toggle() {
				// ★2026-11-28：与 T38 同一纪律 —— 目标值取**现读服务端真值**的取反，而不是陈旧 store。
				//   病根同 T38：`mode.set {enabled}` 由 slash/工具/RPC 改动后不通知本 store（只有 15s 轮询），
				//   陈旧值与文件现值相同时服务端判「无变化」整条跳过 ⇒ 首点空转（独立页上又叠加 props 缺失 ⇒ 全失效）。
				if (busy.current || typeof props.setEnabled !== "function") return;
				busy.current = true;
				var fresh = typeof props.refreshStatus === "function" ? props.refreshStatus() : Promise.resolve(null);
				fresh.then(function (v) {
					var cur = v && typeof v.enabled === "boolean" ? v.enabled : null;
					if (cur === null) { busy.current = false; return null; } // 现读失败 ⇒ 不猜目标、不写、不闪「已保存」
					return props.setEnabled(cur !== true).then(function () {
						busy.current = false;
						setFlash(true);
						setTimeout(function () { setFlash(false); }, 1200);
					}, function () { busy.current = false; });
				}, function () { busy.current = false; });
			}
			function togglePause() {
				if (pauseBusy.current || typeof props.setPause !== "function") return;
				pauseBusy.current = true;
				// ★批5 `T38`（`#A335` 用户批「1 2修」）：**先现读服务端真值，再按"真值取反"定目标** —— 治「首点空转」。
				//   病根（`#A332` 件② 已定因）：`/queue pause off` 是 **out-of-band 写**、**不通知 store**
				//   （store 无推送通道、只有 `UI_POLL_MS=15s` 轮询）⇒ 开关显示旧值；旧实现目标值取自**陈旧 store**
				//   （`state.pause === false`）恰等于文件现值 ⇒ 服务端 `patchModeLocked` 判「无变化」**整条跳过写入**
				//   ⇒ 首点空转、文件不变（探针两条断言据此变红）。
				//   现读失败（`refresh(true)` ⇒ null）⇒ **不猜目标、不写、不闪「已切换」**（如实失败；`ENV §一.6②`）。
				var fresh = typeof props.refreshStatus === "function" ? props.refreshStatus() : Promise.resolve(null);
				fresh.then(function (v) {
					var cur = v && typeof v.pause === "boolean" ? v.pause : null;
					if (cur === null) { pauseBusy.current = false; return null; }
					return props.setPause(cur !== true).then(function () {
						pauseBusy.current = false;
						setPauseFlash(true);
						setTimeout(function () { setPauseFlash(false); }, 1200);
					}, function () { pauseBusy.current = false; });
				}, function () { pauseBusy.current = false; });
			}
			function toggleAutoPeak() {
				if (autoPeakBusy.current || typeof props.setAutoPeakPause !== "function") return;
				autoPeakBusy.current = true;
				// 同 togglePause 纪律: 先现读服务端真值再取反，避免陈旧 store 判「无变化」空转
				var fresh = typeof props.refreshStatus === "function" ? props.refreshStatus() : Promise.resolve(null);
				fresh.then(function (v) {
					var cur = v && typeof v.autoPeakPause === "boolean" ? v.autoPeakPause : null;
					if (cur === null) { autoPeakBusy.current = false; return null; }
					return props.setAutoPeakPause(cur !== true).then(function () {
						autoPeakBusy.current = false;
						setAutoPeakFlash(true);
						setTimeout(function () { setAutoPeakFlash(false); }, 1200);
					}, function () { autoPeakBusy.current = false; });
				}, function () { autoPeakBusy.current = false; });
			}
			var statusState = !loaded ? "loading" : state.status === "error" ? "error" : (state.enabled ? (state.peak ? "peak" : "offpeak") : "off");
			// v0.8.6: 模式开着但拦截器没装上 ⇒ 红字告警 (否则会显示"平峰·正常发送"误导用户)
			var broken = state.enabled === true && loaded && state.status !== "error" && interceptorMissing();
			if (broken) statusState = "broken";
			// v0.8.3 debug: 强制时段时在状态文案后明确标注 (只读显示; 防"忘记关")
			var forced = state.debug && state.debug !== "auto" ? " [强制 " + state.debug + " · debug]" : "";
			// v0.9.0: 闸门自检失败 ⇒ 状态文案追加一句 (可见性; 服务端仍照常工作, 只是不暂停)
			var statusText = statusState === "loading" ? t("statusLoading")
				: statusState === "error" ? t("statusError")
					: statusState === "broken" ? t("statusMissing")
						: statusState === "peak" ? t("statusPeak") + forced
							: statusState === "offpeak" ? t("statusOffpeak") + forced
								: "";
			if (loaded && state.pauseInstalled === false) {
				statusText = (statusText ? statusText + " · " : "") + t("pauseBroken");
			}
			// ★批4 ② **T33 常显**（2026-09-26 用户裁「可以常显 放到设置里面」＋`#A294`）：时段口径行**常显**；
			//   健康 ⇒ 「时段口径：正常 · …」；受限/未接入/未知 ⇒ **点名受限项** ＋「当前保守按高峰处理」。
			//   「为什么算高峰」的文字说明**只在这里**（胶囊只改颜色/状态，不加字）。
			var ct = (loaded && state.costTier && typeof state.costTier === "object") ? state.costTier : null;
			var tierState = !ct ? "unknown" : (ct.loaded !== true ? "missing" : (ct.degraded === true ? "degraded" : "ok"));
			var tierYears = (ct && Array.isArray(ct.years) && ct.years.length) ? ct.years.join("/") : "";
			var tierReason = ct ? String((Array.isArray(ct.reasons) && ct.reasons.length ? ct.reasons[0] : ct.reason) || "unknown") : "";
			var tierText = "";
			if (tierState === "ok") {
				var tierDetail = state.peak === true
					? t("tierDetailPeak").replace("%s", String(state.peakSource || state.windowSource || ""))
					: t("tierDetailOffpeak");
				if (tierYears) tierDetail += " · " + t("tierTableCovered").replace("%s", tierYears);
				tierText = t("tierOk").replace("%s", tierDetail);
			} else if (tierState === "degraded") tierText = t("tierDegraded").replace("%s", tierReason);
			else if (tierState === "missing") tierText = t("tierMissing").replace("%s", tierReason);
			else tierText = t("tierUnknown");
			var ctDegraded = tierState !== "ok"; // 机读位：非"正常" ⇒ true（受限/未接入/未知一律如实标）
			// 标题行/徽标行已交给容器折叠胶囊的 summary 槽 (TaskQueueSummary), 卡内不再自绘 (契约 §5.2)
			return React.createElement("div", { className: "dsh-tq-card" }, [
				React.createElement("div", { className: "dsh-tq-mode" }, [
					React.createElement("div", { className: "dsh-tq-mode-row" }, [
						React.createElement("b", null, t("modeOn")),
						React.createElement("button", {
							type: "button",
							className: "dsh-tq-switch",
							role: "switch",
							"aria-checked": state.enabled === true,
							"aria-label": t("ariaLabel"),
							"data-on": state.enabled === true ? "true" : "false",
							onClick: toggle
						})
					]),
					React.createElement("span", { className: "dsh-tq-status", "data-state": statusState }, statusText),
					React.createElement("p", { className: "dsh-tq-hint" }, t("modeOnShort")),
					// v0.9.0/v0.10.0: 全局「自动暂停」开关 (G2) —— 与错峰出行模式 (G1) 真并列, 各自独立
					React.createElement("div", { className: "dsh-tq-mode-row" }, [
						React.createElement("b", null, t("pauseLabel") + "：" + (state.pauseManual === true ? t("autoManualOn") : state.pauseManual === false ? t("autoManualOff") : (state.pause !== false ? t("autoPeakOn") : t("autoOffpeakOff")))),
						React.createElement("button", {
							type: "button",
							className: "dsh-tq-switch",
							"data-tq": "pause-switch",
							role: "switch",
							"aria-checked": state.pause !== false,
							"aria-label": t("pauseAria"),
							"data-on": state.pause !== false ? "true" : "false",
							onClick: togglePause
						})
					]),
					React.createElement("p", { className: "dsh-tq-hint" }, t("pauseShort")),
					// v0.13.2（d.4）: 第三个开关 —— 高峰自动开启暂停（默认开 = 现行行为）
					React.createElement("div", { className: "dsh-tq-mode-row" }, [
						React.createElement("b", null, t("autoPeakLabel") + "：" + (state.autoPeakPause !== false ? t("autoPeakOn") : t("autoPeakOff"))),
						React.createElement("button", {
							type: "button",
							className: "dsh-tq-switch",
							"data-tq": "autopeak-switch",
							role: "switch",
							"aria-checked": state.autoPeakPause !== false,
							"aria-label": t("autoPeakAria"),
							"data-on": state.autoPeakPause !== false ? "true" : "false",
							onClick: toggleAutoPeak
						})
					]),
					React.createElement("p", { className: "dsh-tq-hint" }, t("autoPeakShort")),
					// ★批4 ② T33 常显行：健康 ⇒ 「时段口径：正常 · …」；受限/未知 ⇒ 点名 + 「当前保守按高峰处理」
					React.createElement("p", {
						className: "dsh-tq-hint dsh-tq-tier",
						"data-tq": "tier-mode",
						"data-state": tierState,
						"data-on": ctDegraded ? "true" : "false",
						"data-reason": tierReason || void 0
					}, tierText),
					React.createElement("p", { className: "dsh-tq-hint" }, flash ? t("saved") : ""),
					React.createElement("p", { className: "dsh-tq-hint" }, pauseFlash ? t("saved") : ""),
					React.createElement("p", { className: "dsh-tq-hint" }, autoPeakFlash ? t("saved") : ""),
					// ★批四：派发消息文案（开头/结尾）——两项可编辑 + 占位符说明 + 默认值回填/恢复默认 + 保存反馈
					React.createElement("div", { className: "dsh-tq-tpl", "data-tq": "dispatch-template" }, [
						React.createElement("b", { key: "tpl-title", style: { fontSize: "13px", fontWeight: 500 } }, t("tplTitle")),
						React.createElement("div", { className: "dsh-tq-tpl-row", key: "tpl-prefix" }, [
							React.createElement("span", null, t("tplPrefixLabel")),
							React.createElement("textarea", {
								"data-tq": "tpl-prefix", rows: 2, spellCheck: false,
								value: tpl.loaded ? tpl.prefix : "",
								placeholder: (tpl.defaults && tpl.defaults.prefix) || "",
								onChange: function (ev) { onTplChange("prefix", ev && ev.target ? ev.target.value : ""); }
							})
						]),
						React.createElement("div", { className: "dsh-tq-tpl-row", key: "tpl-suffix" }, [
							React.createElement("span", null, t("tplSuffixLabel")),
							React.createElement("textarea", {
								"data-tq": "tpl-suffix", rows: 3, spellCheck: false,
								value: tpl.loaded ? tpl.suffix : "",
								placeholder: (tpl.defaults && tpl.defaults.suffix) || "",
								onChange: function (ev) { onTplChange("suffix", ev && ev.target ? ev.target.value : ""); }
							})
						]),
						React.createElement("p", { className: "dsh-tq-hint", key: "tpl-hint" }, t("tplPlaceholderHint") + (tpl.limits ? ("（上限：开头 " + tpl.limits.prefix + " / 结尾 " + tpl.limits.suffix + " 字符）") : "")),
						React.createElement("div", { className: "dsh-tq-tpl-actions", key: "tpl-actions" }, [
							React.createElement("button", { type: "button", className: "dsh-tq-tpl-btn", "data-tq": "tpl-save", disabled: tpl.busy || !tpl.loaded, onClick: saveTpl, key: "save" }, t("tplSave")),
							React.createElement("button", { type: "button", className: "dsh-tq-tpl-btn", "data-tq": "tpl-reset", disabled: tpl.busy || !tpl.loaded, onClick: resetTpl, key: "reset" }, t("tplReset")),
							tpl.flash ? React.createElement("span", { className: "dsh-tq-tpl-msg", "data-tq": "tpl-flash", "data-state": "ok", key: "flash" }, t("tplSaved")) : null,
							tpl.error ? React.createElement("span", { className: "dsh-tq-tpl-msg", "data-tq": "tpl-error", "data-state": "err", key: "err" }, tpl.error) : null
						]),
						(tpl.warnings && tpl.warnings.length) ? React.createElement("p", { className: "dsh-tq-tpl-msg", "data-tq": "tpl-warnings", "data-state": "warn", key: "warn" }, tpl.warnings.join("；")) : null
					]),
					// v0.16.0: 三类模板（留空 = 该字段回落全局默认）
					React.createElement("div", { className: "dsh-tq-tpl", "data-tq": "type-templates", key: "type-templates" }, [
						React.createElement("b", { key: "tt", style: { fontSize: "13px", fontWeight: 500 } }, t("tplTypeTitle")),
						React.createElement("p", { className: "dsh-tq-hint", key: "th" }, t("tplTypeHint")),
						["offpeak", "at", "restart"].map(function (type) {
							var cur = (tpl.templates && tpl.templates[type]) || { prefix: "", suffix: "" };
							return React.createElement("div", { className: "dsh-tq-tpl-row", key: "type-" + type, "data-tq": "type-tpl-" + type }, [
								React.createElement("span", { key: "l" }, t("tplType." + type)),
								React.createElement("textarea", {
									key: "p", rows: 2, spellCheck: false, "data-tq": "type-tpl-" + type + "-prefix",
									placeholder: tpl.prefix || (tpl.defaults && tpl.defaults.prefix) || "",
									value: cur.prefix,
									onChange: function (ev) { onTplTypeChange(type, "prefix", ev && ev.target ? ev.target.value : ""); }
								}),
								React.createElement("textarea", {
									key: "s", rows: 2, spellCheck: false, "data-tq": "type-tpl-" + type + "-suffix",
									placeholder: tpl.suffix || (tpl.defaults && tpl.defaults.suffix) || "",
									value: cur.suffix,
									onChange: function (ev) { onTplTypeChange(type, "suffix", ev && ev.target ? ev.target.value : ""); }
								})
							]);
						}),
						React.createElement("div", { className: "dsh-tq-tpl-actions", key: "type-actions" }, [
							React.createElement("button", { type: "button", className: "dsh-tq-tpl-btn", "data-tq": "tpl-save", disabled: tpl.busy || !tpl.loaded, onClick: saveTpl, key: "save" }, t("tplSave"))
						])
					]),
					// v0.16.7（任务 #400）: 末尾重命名提示策略（默认关；开 = 仅新建会话的第一条派发追加）
					React.createElement("div", { className: "dsh-tq-tpl", "data-tq": "rename-hint", key: "rename-hint" }, [
						React.createElement("b", { key: "rh-t", style: { fontSize: "13px", fontWeight: 500 } }, t("renameHintTitle")),
						React.createElement("div", { className: "dsh-tq-mode-row", key: "rh-row" }, [
							React.createElement("b", null, (tpl.renameHintPolicy === "newSessionFirst" ? t("renameHintOn") : t("renameHintOff"))),
							React.createElement("button", {
								type: "button",
								className: "dsh-tq-switch",
								"data-tq": "rename-hint-switch",
								role: "switch",
								"aria-checked": tpl.renameHintPolicy === "newSessionFirst" ? "true" : "false",
								"aria-label": t("renameHintAria"),
								"data-on": tpl.renameHintPolicy === "newSessionFirst" ? "true" : "false",
								disabled: tpl.renameHintBusy === true || tpl.loaded !== true,
								onClick: toggleRenameHint
							})
						]),
						React.createElement("p", { className: "dsh-tq-hint", key: "rh-h" }, t("renameHintHint")),
						tpl.renameHintFlash ? React.createElement("p", { className: "dsh-tq-hint", "data-tq": "rename-hint-flash", key: "rh-ok" }, t("saved")) : null,
						tpl.renameHintError ? React.createElement("p", { className: "dsh-tq-tpl-msg", "data-tq": "rename-hint-error", "data-state": "err", key: "rh-err" }, tpl.renameHintError) : null
					]),
					// v0.16.0: 全局派发默认模型（默认跟随宿主新会话默认，可固定，可一键恢复跟随）
					React.createElement("div", { className: "dsh-tq-tpl", "data-tq": "dispatch-model", key: "dispatch-model" }, [
						React.createElement("b", { key: "t", style: { fontSize: "13px", fontWeight: 500 } }, t("modelTitle")),
						React.createElement("p", { className: "dsh-tq-hint", "data-tq": "model-host", key: "h" }, t("modelHostNow") + (function () {
							var d = (cat && cat.value && cat.value.default) || tpl.hostDefault;
							if (!d || (!d.provider && !d.model)) return t("tasks.modelSource.none");
							return String(d.provider || "") + "/" + String(d.model || "") + (d.reasoningEffort ? " · " + d.reasoningEffort : "");
						})() + " · " + (tpl.modelSource === "file" ? t("tasks.modelSource.global") : t("tasks.modelFollowHost")) + " · " + t("modelFollowHostHint")),
						React.createElement("div", { className: "dsh-tq-tpl-row", key: "fields" }, [
							React.createElement("span", { key: "l" }, t("modelSelectLabel")),
							tqModelSelect({ t: t, catalog: cat && cat.value, provider: (tpl.model && tpl.model.provider) || "", model: (tpl.model && tpl.model.model) || "", noneLabel: t("modelHostFollow"), tag: "model-select", ariaLabel: t("modelSelectLabel"), onChange: function (p2, m2) { onModelChange("provider", p2); onModelChange("model", m2); onModelChange("reasoningEffort", ""); } }),
							tqEffortSelect({ t: t, efforts: tqCatalogEfforts(cat && cat.value, (tpl.model && tpl.model.provider) || "", (tpl.model && tpl.model.model) || ""), value: (tpl.model && tpl.model.reasoningEffort) || "", disabled: !(tpl.model && tpl.model.provider && tpl.model.model), tag: "model-effort-select", onChange: function (e) { onModelChange("reasoningEffort", e); } })
						]),
						tqCatalogStatus({ t: t, status: cat && cat.status, error: cat && cat.error, catalog: cat && cat.value, onRetry: loadCatalog }),
						React.createElement("div", { className: "dsh-tq-tpl-actions", key: "actions" }, [
							React.createElement("button", { type: "button", className: "dsh-tq-tpl-btn", "data-tq": "model-save", disabled: tpl.modelBusy || !tpl.loaded, onClick: saveModel, key: "save" }, t("modelSave")),
							React.createElement("button", { type: "button", className: "dsh-tq-tpl-btn", "data-tq": "model-follow-host", disabled: tpl.modelBusy || !tpl.loaded, onClick: followHostModel, key: "follow" }, t("modelFollowHost")),
							tpl.modelFlash ? React.createElement("span", { className: "dsh-tq-tpl-msg", "data-tq": "model-flash", "data-state": "ok", key: "flash" }, t("modelSaved")) : null,
							tpl.modelError ? React.createElement("span", { className: "dsh-tq-tpl-msg", "data-tq": "model-error", "data-state": "err", key: "err" }, tpl.modelError) : null
						])
					])
				])
			]);
		}

		// ---------- 输入框触发器 (v0.8.2, conversation.input.left: Full access 行右侧) ----------
		// 宽屏: 完整文案药丸 (.dsh-tq-pill, button); 窄屏(≤640px): 26×26 图标 (.dsh-tq-icon,
		// 同左边 access 收缩, 不挤占工具行 → 不再与左右元素重叠);
		// 点击药丸/图标 → 弹层 .dsh-tq-pop (fixed + JS 摆位): 状态圆点+完整文案+说明 +
		// 高峰时「本会话立即发送」豁免开关 (v0.8.2 起豁免开关统一收进弹层, 药丸内不再内嵌开关);
		// 点外/Esc 关闭; 模式关闭/未加载: 不渲染。豁免切换仍走服务端 mode.exempt 持久化。
		var POP_W = 240;
		// task-19 (2026-11-24): 弹层 pre-portal 挂载目标。react-dom 是宿主 web shell 的平台 seed 模块
		//   (dsh-web-frontend dist 现读 seed 表含 react-dom / react-dom/client ⇒ 客户端 factory 的 require 可直接取),
		//   官方 client 包亦用 require("react-dom").createPortal; 取不到 ⇒ 退回原地挂载 (既有行为, 降级不崩)。
		var ReactDOMLite = null;
		try { ReactDOMLite = require("react-dom"); } catch (e) { ReactDOMLite = null; }
		function TaskQueuePill(props) {
			var t = props.t;
			var state = props.useTaskQueue(function (s) { return s; });
			// hooks 必须无条件调用 (Rules of Hooks): 全部置于 early return 之前
			var busy = React.useRef(false);
			var triggerRef = React.useRef(null);
			var popRef = React.useRef(null);
			// task-19: 同一物理点击的 pointerdown/click 双通道去重时间戳 (防双翻 = 开了又被合成 click 关上)
			var lastPointerToggle = React.useRef(0);
			var [open, setOpen] = React.useState(false);
			// 0.1.2 会话作用域槽契约: 只提供 props.sessionId + useSession hook（hook > props.session > props.sessionId）
			var sessionFromHook = null;
			if (typeof props.useSession === "function") {
				try { sessionFromHook = props.useSession(function (s) { return s; }); } catch (e) { sessionFromHook = null; }
			}
			var session = sessionFromHook || props.session || null;
			var sessionId = props.sessionId || (session && (session.id || session.sessionId)) || null;
			// ★批二 c.1: 视图全部由纯函数 computePillView 派生（颜色=此刻行为；文字+颜色并存；窄屏圆点）
			var view = computePillView({
				state: state,
				sessionId: sessionId,
				sessionInstalled: sessionInterceptorState(sessionId),
				pageInstalled: pageInterceptorOk()
			}, t);
			function toggleExempt() {
				if (busy.current || !props.setExempt || !sessionId) return;
				busy.current = true;
				props.setExempt(sessionId, !view.s1.on).then(function () { busy.current = false; }, function () { busy.current = false; });
			}
			function togglePauseExempt() {
				if (busy.current || typeof props.setPauseExempt !== "function" || !sessionId) return;
				busy.current = true;
				props.setPauseExempt(sessionId, !view.s2.on).then(function () { busy.current = false; }, function () { busy.current = false; });
			}
			// ★批二 c.1: 所有状态（含全关「未启用」）都可点开弹层（只读说明＋引导去设置）
			function toggleOpen() {
				if (!view.render) return;
				setOpen(function (v) { return !v; });
			}
			// task-19 (2026-11-24, 用户 console 实测): 程序化 .click() 可开、真实鼠标点无反应
			//   ⇒ 本次点击被宿主 composer 侧消费 (捕获/拦截导致 click 未到按钮)。修法 = 双通道:
			//   ① pointerdown 先 stopPropagation/preventDefault 再 toggle (真实鼠标路径, 不受 click 被吞影响);
			//   ② click 保留 (键盘 Enter/Space、程序化 .click()、指针事件不可用时的兜底),
			//      若同一击 pointerdown 已 toggle 过 (600ms 内) ⇒ 只吞不翻, 防双翻成"开了又关"。
			function onTriggerPointerDown(ev) {
				if (!view.render) return;
				try { if (ev && typeof ev.button === "number" && ev.button !== 0) return; } catch (e) { /* 非标准事件继续 */ }
				try { ev.stopPropagation(); } catch (e) { /* 忽略 */ }
				try { ev.preventDefault(); } catch (e) { /* 忽略 */ }
				lastPointerToggle.current = Date.now();
				toggleOpen();
			}
			function onTriggerClick(ev) {
				try { ev.stopPropagation(); } catch (e) { /* 忽略 */ }
				if (lastPointerToggle.current && Date.now() - lastPointerToggle.current < 600) {
					lastPointerToggle.current = 0; // 同一物理点击的合成 click ⇒ 不重复翻转
					return;
				}
				try { ev.preventDefault(); } catch (e) { /* 忽略 */ }
				toggleOpen();
			}
			// 0.1.2 适配: 渲染即把会话喂给拦截器；captureSessionFn 内部只接受 live Session（c.2），快照会被丢弃
			React.useEffect(function () {
				if (captureSessionFn && session) { try { captureSessionFn(session); } catch (e) { /* 捕获失败不影响渲染 */ } }
				if (sessionId && lastPillDiagKey !== sessionId) {
					lastPillDiagKey = sessionId;
					diag(props.report, "pill.session", {
						sessionId: sessionId,
						from: sessionFromHook ? "useSession" : (props.session ? "props.session" : "props.sessionId"),
						hasInstance: !!session
					});
				}
			}, [session, sessionId]);
			// 点外/Esc 关闭（capture 确保弹层内开关先于关闭判定）
			React.useEffect(function () {
				if (!open) return;
				function onDocDown(ev) {
					var trig = triggerRef.current;
					var pop = popRef.current;
					var node = ev && ev.target;
					if ((trig && node && trig.contains(node)) || (pop && node && pop.contains(node))) return;
					setOpen(false);
				}
				function onKey(ev) { if (ev && ev.key === "Escape") setOpen(false); }
				document.addEventListener("pointerdown", onDocDown, true);
				document.addEventListener("keydown", onKey, true);
				return function () {
					document.removeEventListener("pointerdown", onDocDown, true);
					document.removeEventListener("keydown", onKey, true);
				};
			}, [open]);
			// 摆位: fixed, 触发器上方水平居中（越界收敛；顶部放不下改下方；滚动/缩放重摆）
			React.useLayoutEffect(function () {
				if (!open) return;
				function place() {
					var pop = popRef.current;
					var trig = triggerRef.current;
					if (!pop || !trig) return;
					var r = trig.getBoundingClientRect();
					var ph = pop.getBoundingClientRect().height || 120;
					var vw = window.innerWidth || document.documentElement.clientWidth || 320;
					var left = Math.max(8, Math.min(r.left + r.width / 2 - POP_W / 2, vw - POP_W - 8));
					var top = r.top - ph - 8;
					if (top < 8) top = r.bottom + 8;
					pop.style.left = Math.round(left) + "px";
					pop.style.top = Math.round(top) + "px";
					pop.style.width = POP_W + "px";
				}
				place();
				window.addEventListener("resize", place);
				window.addEventListener("scroll", place, true);
				return function () {
					window.removeEventListener("resize", place);
					window.removeEventListener("scroll", place, true);
				};
			}, [open, view.key, view.s1.on, view.s2.on, view.suffix]);
			if (!view.render) return null;
			var popEl = null;
			if (open) {
				var rows = [];
				if (!view.readOnly) {
					rows.push(React.createElement("div", { className: "dsh-tq-pop-row", key: "sw-s1" }, [
						React.createElement("span", null, t("popRowLabel") + (view.s1.hint ? " · " + t(view.s1.hint) : "")),
						React.createElement("button", {
							type: "button", className: "dsh-tq-sw", "data-tq": "exempt-switch", role: "switch",
							"aria-checked": view.s1.on, "aria-label": view.s1.on ? t("switchAriaOn") : t("switchAria"),
							"data-on": view.s1.on ? "true" : "false", disabled: view.s1.disabled, onClick: toggleExempt
						})
					]));
					rows.push(React.createElement("div", { className: "dsh-tq-pop-row", key: "sw-s2" }, [
						React.createElement("span", null, t("pauseExemptRowLabel") + (view.s2.hint ? " · " + t(view.s2.hint) : "")),
						React.createElement("button", {
							type: "button", className: "dsh-tq-sw", "data-tq": "pause-exempt-switch", role: "switch",
							"aria-checked": view.s2.on, "aria-label": t("pauseExemptRowLabel"),
							"data-on": view.s2.on ? "true" : "false", disabled: view.s2.disabled, onClick: togglePauseExempt
						})
					]));
				} else {
					// 全关：只读说明 + 去设置引导（不加按钮/管理入口，与批一 b.2 纪律一致）
					rows.push(React.createElement("div", { className: "dsh-tq-pop-row", key: "ro-off" }, React.createElement("span", { "data-tq": "off-guide" }, t("descOff"))));
				}
				popEl = React.createElement("div", {
					ref: popRef,
					className: "dsh-tq-pop dsh-tq-pop-open",
					"data-state": view.dataState,
					"data-tq-text": view.dataText,
					role: "dialog",
					"aria-label": view.labelText
				}, [
					React.createElement("div", { className: "dsh-tq-pop-title" }, [
						React.createElement("span", { className: "dsh-tq-dot" }),
						React.createElement("span", null, view.labelText)
					]),
					React.createElement("div", { className: "dsh-tq-pop-desc", "data-tq": "desc" }, view.descText),
					view.debugText ? React.createElement("div", { className: "dsh-tq-pop-dbg", "data-tq": "debug-note" }, view.debugText) : null,
					view.pausedText ? React.createElement("div", { className: "dsh-tq-pop-desc", "data-tq": "paused-line" }, view.pausedText) : null,
					React.createElement("div", { className: "dsh-tq-pop-why", "data-tq": "why-line" }, view.whyText),
					rows
				]);
			}
			// task-19: 弹层挂 document.body (React portal) —— 宿主 composer 祖先若有 transform/filter/perspective/
			//   contain/will-change/backdrop-filter, position:fixed 会被当作相对该祖先定位且可能被 overflow 裁剪,
			//   "点击有反应但看不到弹层"即此形态。portal 后 containing block = 视口, 既有 JS 摆位 (视口坐标) 直接可用;
			//   取不到 react-dom / 无 document.body ⇒ 退回原地挂载 (既有行为, 不崩)。
			var popNode = popEl;
			if (popEl && ReactDOMLite && typeof ReactDOMLite.createPortal === "function" && typeof document !== "undefined" && document.body) {
				try { popNode = ReactDOMLite.createPortal(popEl, document.body); } catch (e) { popNode = popEl; }
			}
			return React.createElement("span", { className: "dsh-tq-wrap", ref: triggerRef }, [
				React.createElement("button", {
					key: "pill", type: "button", className: "dsh-tq-pill",
					"data-state": view.dataState, "data-tq-text": view.dataText,
					"aria-label": view.ariaText, "aria-disabled": "false",
					"aria-expanded": open ? "true" : "false", title: view.titleText,
					onPointerDown: onTriggerPointerDown, onClick: onTriggerClick
				}, [
					React.createElement("span", { className: "dsh-tq-dot" }),
					React.createElement("span", { className: "dsh-tq-txt" }, view.labelText)
				]),
				// 窄屏（界面空间不够）⇒ 只显示颜色圆点、不显示文字；点击圆点打开弹层，悬浮 title 给完整说明
				React.createElement("button", {
					key: "icon", type: "button", className: "dsh-tq-icon",
					"data-state": view.dataState, "data-tq-text": view.dataText,
					"aria-label": view.ariaText, "aria-disabled": "false",
					"aria-expanded": open ? "true" : "false", title: view.titleText,
					onPointerDown: onTriggerPointerDown, onClick: onTriggerClick
				}, React.createElement("span", { className: "dsh-tq-dot" })),
				popNode
			]);
		}

		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约） ──
		var h = React.createElement;
		var PANEL_ID = "taskqueue";
		var PANEL_ORDER = 45;
		var PANEL_NS = NS + "-panel";
		var PANEL_DICT = {
			zh: { "page.title": "任务队列", "page.sub": "低谷时段自动派发、错峰入队与高峰暂停；任务列表、运行条件与会话绑定在本页管理", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "任务队列" },
			en: { "page.title": "Task queue", "page.sub": "Off-peak dispatch, departure-mode queueing and peak pause; manage tasks, conditions and session targets here", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section. Hidden entries move into the sidebar More menu", "entry.menu": "Task queue" }
		};
		Object.assign(PANEL_DICT.zh, {
			"tab.tasks": "任务", "tab.settings": "设置",
			"tasks.loading": "队列读取中…", "tasks.error": "队列读取失败：",
			"tasks.new": "＋ 新建任务", "tasks.search": "搜索任务内容 / 会话标题 / 编号",
			"tasks.filter.all": "全部", "tasks.filter.pending": "排队中", "tasks.filter.sent": "已派发", "tasks.filter.history": "历史",
			"tasks.empty": "没有符合条件的任务", "tasks.historyEmpty": "没有符合条件的历史记录",
			"tasks.historyCount": "历史记录", "tasks.loadMore": "加载更多", "tasks.sizeAll": "历史全部",
			"tasks.sizeLabel": "历史", "tasks.sizeUnit": "条",
			"tasks.edit": "编辑", "tasks.cancel": "取消", "tasks.run": "立即派发", "tasks.save": "保存", "tasks.cancelEdit": "取消编辑",
			"tasks.cond": "运行条件", "tasks.target": "目标会话", "tasks.created": "创建", "tasks.contentLabel": "任务内容",
			"tasks.editHint": "保存后按新条件重新排队（只对排队中的任务开放）",
			"tasks.cond.offpeak": "等低谷自动派发", "tasks.cond.at": "指定时间", "tasks.cond.restart": "容器重启后", "tasks.cond.none": "暂不下发（待办）",
			"tasks.newSession": "新建会话", "tasks.pickSession": "复用已有会话", "tasks.pendingCreated": "待创建（到点派发时建）",
			"tasks.ownedSession": "队列会话", "tasks.waiting": "排队中", "tasks.offpeak": "等低谷", "tasks.sentQueue": "已派发 · 排队发送中",
			"new.title": "新建任务", "new.contentPlaceholder": "到点后作为一条用户消息派发给目标会话…",
			"new.triggerLabel": "运行条件", "new.targetLabel": "目标会话", "new.submit": "创建任务", "new.cancel": "取消",
			"new.targetNew": "新建会话（默认）", "new.targetPick": "复用已有会话", "new.pick": "选择会话",
			"new.triggerOffpeakDesc": "高峰期间不派发，进入低谷后派发", "new.triggerAtDesc": "到点派发，不受高低峰规则影响",
			"new.triggerRestartDesc": "下次容器重启后的首个低谷派发", "new.hint": "派发文案沿用「设置 · 派发消息文案」",
			"pick.title": "选择会话", "pick.searchPlaceholder": "按标题或短 id 过滤", "pick.empty": "没有匹配的会话",
			"pick.running": "运行中", "pick.ok": "确定", "pick.cancel": "取消",
			"cancel.title": "取消任务", "cancel.before": "未派发的任务取消后不会再执行。",
			"cancel.owned": "该任务的会话由队列创建：取消后会把会话标题改为「已取消：任务 #%s」（纯代码，不调模型，不改内容）。",
			"cancel.deferred": "该任务还没有创建会话（到点派发时才建）：取消后不会创建会话，也不需要改名。",
			"cancel.user": "目标是你自己的对话：取消只移除任务，不改会话标题、不删除会话。",
			"cancel.keep": "保留任务", "cancel.confirm": "确认取消",
			"toast.created": "任务 #%s 已创建", "toast.saved": "任务 #%s 已保存", "toast.cancelled": "任务 #%s 已取消", "toast.ran": "任务 #%s 已立即派发",
			"toast.needContent": "先填任务内容", "toast.needTime": "先选时间", "toast.needSession": "先选择会话",
			"toast.failed": "操作失败：", "toast.loaded": "已加载更多",
			// v0.16.0: 目标三态 / 重复与推迟 / 模型与模板
			"toast.needModel": "模型覆盖需同时填 provider 与 model（只填一个无法保存）",
			"toast.needRepeat": "重复间隔与次数需为正数",
			"new.targetNewOnce": "新建并复用", "new.targetNewEach": "每次派发新建", "new.targetPick": "指定会话",
			"tasks.targetOnce": "新建并复用", "tasks.targetEach": "每次派发新建", "tasks.targetSession": "指定会话",
			"tasks.targetPending": "待创建（到点派发时建）", "tasks.targetEachNth": "第 %s 次新建",
			"tasks.repeat": "重复", "tasks.repeatOn": "开启重复", "tasks.repeatOff": "不重复（只执行一次）",
			"tasks.repeatEvery": "间隔", "tasks.repeatTimes": "次数", "tasks.repeatAlways": "始终重复", "tasks.repeatCount": "次",
			"tasks.unit.minute": "分钟", "tasks.unit.hour": "小时", "tasks.unit.day": "天", "tasks.unit.week": "周",
			"tasks.defer": "推迟到低谷", "tasks.repeatSkipped": "已跳过", "tasks.deferOn": "开：高峰等到下一个低谷再发", "tasks.deferOff": "关：到点即发（可能按高峰价）",
			"tasks.deferHint": "开启后：到点若为高峰，等到下一个低谷再派发；等待期间更密的发生点只保留最近一次，其余记为已跳过（也消耗次数）；关闭则到点即发，可能按高峰价执行。",
			"tasks.model": "派发模型", "tasks.modelFollowHost": "跟随模型默认", "tasks.modelProvider": "provider", "tasks.modelName": "model", "tasks.modelEffort": "档位",
			"tasks.modelSource.task": "任务覆盖", "tasks.modelSource.global": "队列全局默认", "tasks.modelSource.inherited": "入队继承", "tasks.modelSource.host": "宿主默认", "tasks.modelSource.none": "未取到",
			"tasks.modelHint": "只覆盖本任务：新建会话会用它建会话，已有会话在派发前切换并保持（官方模型选择在会话内可见）。",
			"tasks.template": "派发模板", "tasks.templatePrefix": "开头（留空 = 不覆盖）", "tasks.templateSuffix": "结尾（留空 = 不覆盖）",
			"tasks.templateHint": "留空 = 按「任务 > 类型（等低谷/指定时间/重启后）> 全局默认」逐字段回落；占位符 {id} {content}。",
			"tasks.templateOverride": "任务覆盖", "tasks.templateInherit": "按类型/全局",
			"tplTypeTitle": "分类模板", "tplTypeHint": "留空 = 该字段回落到全局默认；三类模板只覆盖各自触发方式。",
			"tplType.offpeak": "等低谷", "tplType.at": "指定时间", "tplType.restart": "重启后",
			"modelTitle": "全局派发默认模型", "modelFollowHostHint": "全局默认当前跟随宿主新会话默认；固定后可一键恢复跟随。",
			"modelSave": "保存模型", "modelFollowHost": "恢复跟随宿主", "modelHostNow": "宿主当前默认：",
			"modelSaved": "✓ 模型设置已保存", "modelFollowed": "✓ 已恢复跟随宿主",
			"modelEffortDefault": "跟随模型默认",
			"modelSelectLabel": "模型", "modelInherit": "不覆盖（继承入队时模型）", "modelHostFollow": "跟随宿主新会话默认",
			"modelCatalogLoading": "模型目录加载中…", "modelCatalogError": "模型目录加载失败：", "modelCatalogRetry": "重试",
			"modelCatalogEmpty": "模型目录为空（宿主未返回可用模型）", "modelCatalogCurrent": "（当前值，目录中未找到）"
		});
		Object.assign(PANEL_DICT.en, {
			"tab.tasks": "Tasks", "tab.settings": "Settings",
			"tasks.loading": "Loading queue…", "tasks.error": "Queue read failed: ",
			"tasks.new": "+ New task", "tasks.search": "Search content / session title / id",
			"tasks.filter.all": "All", "tasks.filter.pending": "Queued", "tasks.filter.sent": "Dispatched", "tasks.filter.history": "History",
			"tasks.empty": "No matching tasks", "tasks.historyEmpty": "No matching history",
			"tasks.historyCount": "History", "tasks.loadMore": "Load more", "tasks.sizeAll": "All history",
			"tasks.sizeLabel": "History", "tasks.sizeUnit": "rows",
			"tasks.edit": "Edit", "tasks.cancel": "Cancel", "tasks.run": "Run now", "tasks.save": "Save", "tasks.cancelEdit": "Discard",
			"tasks.cond": "Condition", "tasks.target": "Target", "tasks.created": "Created", "tasks.contentLabel": "Task content",
			"tasks.editHint": "Saving re-queues the task with the new condition (pending tasks only)",
			"tasks.cond.offpeak": "Next off-peak", "tasks.cond.at": "Specific time", "tasks.cond.restart": "After container restart", "tasks.cond.none": "No condition (todo)",
			"tasks.newSession": "New session", "tasks.pickSession": "Existing session", "tasks.pendingCreated": "to be created at dispatch",
			"tasks.ownedSession": "queue session", "tasks.waiting": "Queued", "tasks.offpeak": "off-peak", "tasks.sentQueue": "Dispatched · in inbox",
			"new.title": "New task", "new.contentPlaceholder": "Delivered as a user message when due…",
			"new.triggerLabel": "Condition", "new.targetLabel": "Target", "new.submit": "Create", "new.cancel": "Cancel",
			"new.targetNew": "New session (default)", "new.targetPick": "Existing session", "new.pick": "Pick session",
			"new.triggerOffpeakDesc": "Hold during peak, dispatch after off-peak starts", "new.triggerAtDesc": "Dispatch at the specified time",
			"new.triggerRestartDesc": "First off-peak dispatch after the next container restart", "new.hint": "Dispatch text follows Settings · dispatch templates",
			"pick.title": "Pick a session", "pick.searchPlaceholder": "Filter by title or short id", "pick.empty": "No matching session",
			"pick.running": "running", "pick.ok": "OK", "pick.cancel": "Cancel",
			"cancel.title": "Cancel task", "cancel.before": "A pending task will not run after cancellation.",
			"cancel.owned": "This session was created by the queue: its title will be changed to 「已取消：任务 #%s」 (code only, no model call, content untouched).",
			"cancel.deferred": "This task has no session yet (created at dispatch): canceling will not create one and needs no rename.",
			"cancel.user": "The target is your own conversation: canceling only removes the task; title and session are kept.",
			"cancel.keep": "Keep task", "cancel.confirm": "Cancel task",
			"toast.created": "Task #%s created", "toast.saved": "Task #%s saved", "toast.cancelled": "Task #%s canceled", "toast.ran": "Task #%s dispatched",
			"toast.needContent": "Enter task content first", "toast.needTime": "Pick a time first", "toast.needSession": "Pick a session first",
			"toast.failed": "Action failed: ", "toast.loaded": "Loaded more",
			"toast.needModel": "Model override needs both provider and model",
			"toast.needRepeat": "Repeat interval and count must be positive",
			"new.targetNewOnce": "Create once & reuse", "new.targetNewEach": "New session each run", "new.targetPick": "Specific session",
			"tasks.targetOnce": "Create once & reuse", "tasks.targetEach": "New session each run", "tasks.targetSession": "Specific session",
			"tasks.targetPending": "to be created at dispatch", "tasks.targetEachNth": "created on run %s",
			"tasks.repeat": "Repeat", "tasks.repeatOn": "Repeat", "tasks.repeatOff": "Once",
			"tasks.repeatEvery": "Every", "tasks.repeatTimes": "Times", "tasks.repeatAlways": "Always", "tasks.repeatCount": "",
			"tasks.unit.minute": "min", "tasks.unit.hour": "hour", "tasks.unit.day": "day", "tasks.unit.week": "week",
			"tasks.defer": "Defer to off-peak", "tasks.repeatSkipped": "skipped", "tasks.deferOn": "On: wait for next off-peak", "tasks.deferOff": "Off: dispatch on time (peak price possible)",
			"tasks.deferHint": "When on: if it is peak time, wait for the next off-peak window; denser occurrences during the wait keep only the latest one and the rest count as skipped (they also consume the count); when off, dispatch on time at peak price.",
			"tasks.model": "Dispatch model", "tasks.modelFollowHost": "model default", "tasks.modelProvider": "provider", "tasks.modelName": "model", "tasks.modelEffort": "effort",
			"tasks.modelSource.task": "task override", "tasks.modelSource.global": "queue global", "tasks.modelSource.inherited": "inherited at enqueue", "tasks.modelSource.host": "host default", "tasks.modelSource.none": "unknown",
			"tasks.modelHint": "Applies to this task only: new sessions are created with it; existing sessions switch before dispatch and keep it.",
			"tasks.template": "Dispatch template", "tasks.templatePrefix": "Prefix (empty = no override)", "tasks.templateSuffix": "Suffix (empty = no override)",
			"tasks.templateHint": "Empty fields fall back per field: task > type (off-peak / at / restart) > global. Placeholders {id} {content}.",
			"tasks.templateOverride": "task override", "tasks.templateInherit": "type/global",
			"tplTypeTitle": "Per-type templates", "tplTypeHint": "Empty falls back to the global default; each type only overrides its own trigger.",
			"tplType.offpeak": "Off-peak", "tplType.at": "Specific time", "tplType.restart": "After restart",
			"modelTitle": "Global dispatch default model", "modelFollowHostHint": "Currently following the host new-session default; pin it or restore with one click.",
			"modelSave": "Save model", "modelFollowHost": "Follow host", "modelHostNow": "Host default: ",
			"modelSaved": "✓ Model setting saved", "modelFollowed": "✓ Following host again",
			"modelEffortDefault": "model default",
			"modelSelectLabel": "Model", "modelInherit": "No override (inherit at enqueue)", "modelHostFollow": "Follow host new-session default",
			"modelCatalogLoading": "Loading model catalog…", "modelCatalogError": "Model catalog failed: ", "modelCatalogRetry": "Retry",
			"modelCatalogEmpty": "Model catalog is empty (host returned no models)", "modelCatalogCurrent": " (current value, not in catalog)"
		});
		var PP_CSS = [
			".dsh-pp-page{box-sizing:border-box;height:100%;overflow-y:auto;padding:28px clamp(20px,4vw,48px) 48px;color:var(--dsw-alias-label-primary,#0f1115)}",
			"[data-pp-page=\"@ericality/dsh-taskqueue\"],[data-pp-entry=\"@ericality/dsh-taskqueue\"],.dsh-tq-card{--pp-accent:light-dark(#007b98,#09a1c5)}",
			".dsh-pp-inner{max-width:960px;margin:0 auto;min-width:0}",
			".dsh-pp-head{display:flex;align-items:center;gap:12px}",
			".dsh-pp-ico{width:22px;height:22px;flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-primary,#0f1115)}",
			".dsh-pp-headtext{min-width:0}",
			".dsh-pp-title{font-size:18px;font-weight:500;line-height:26px}",
			".dsh-pp-sub{color:var(--dsw-alias-label-secondary,#61666b);font-size:12.5px;line-height:18px;margin-top:2px}",
			".dsh-pp-body{margin-top:16px;min-width:0}",
			".dsh-pp-entry{display:flex;align-items:center;gap:12px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.1));border-radius:12px;background:var(--dsw-alias-bg-layer-1,#fff);padding:12px 14px;margin:0 0 14px}",
			".dsh-pp-entry-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
			".dsh-pp-entry-title{font-size:13px;font-weight:500;line-height:20px}",
			".dsh-pp-entry-desc{color:var(--dsw-alias-label-tertiary,#979da6);font-size:12px;line-height:18px}",
			".dsh-pp-sw{position:relative;flex:none;width:38px;height:21px;border-radius:11px;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.16));background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#81858c) 32%,transparent);cursor:pointer;transition:background .15s,border-color .15s;padding:0}",
			".dsh-pp-sw:after{content:\"\";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-secondary,#61666b);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
			".dsh-pp-sw[aria-checked=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff))) 68%,transparent)}",
			".dsh-pp-sw[aria-checked=\"true\"]:after{left:19px;background:light-dark(#fff,#151517)}",
			".dsh-pp-sw:disabled{opacity:.55;cursor:default}",
			"@media (max-width:480px){.dsh-pp-page{padding:16px 14px 32px}}"
		].join("");
PP_CSS += [
			".cfg-dep{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#7d838f);padding:1px 0;margin:0 0 6px}",
			".cfg-dep-ico{flex:none;width:13px;height:13px;border-radius:50%;border:1.3px solid var(--dsw-alias-state-warn-primary,#d97706);color:var(--dsw-alias-state-warn-primary,#d97706);font-size:9.5px;line-height:10px;font-weight:700;text-align:center;box-sizing:border-box;align-self:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
			".cfg-dep-line{min-width:0}",
			".cfg-dep-title{color:var(--dsw-alias-state-warn-primary,#d97706);font-weight:650}",
			".cfg-dep-text{color:var(--dsw-alias-label-tertiary,#7d838f)}",
			".cfg-dep-more{flex:none}",
			".cfg-dep-summary{list-style:none;cursor:pointer;color:var(--dsw-alias-label-secondary,#61666b);font-size:11.5px;text-decoration:underline dotted;text-underline-offset:3px;white-space:nowrap}",
			".cfg-dep-summary::-webkit-details-marker{display:none}",
			".cfg-dep-more[open]{flex-basis:100%;margin:2px 0 0 20px}",
			".cfg-dep-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;background:var(--dsw-alias-bg-layer-2,#f5f6f7);border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.1));border-radius:5px;padding:1px 6px;word-break:break-all}",
		].join("");
		// v0.15.0 面板样式（两 Tab / 列表 / 新建与编辑 / 会话选择 / 取消确认 / 轻提示）
		PP_CSS += [
			".dsh-tq-tabs{display:flex;gap:4px;margin:18px 0 14px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08))}",
			".dsh-tq-tab{position:relative;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#61666b);font:inherit;font-size:13.5px;padding:8px 14px 10px;cursor:pointer;border-radius:8px 8px 0 0}",
			".dsh-tq-tab[aria-selected=\"true\"]{color:var(--dsw-alias-label-primary,#0f1115);font-weight:600}",
			".dsh-tq-tab[aria-selected=\"true\"]:after{content:\"\";position:absolute;left:12px;right:12px;bottom:-1px;height:2px;border-radius:2px;background:light-dark(#007b98,#09a1c5)}",
			".dsh-tq-band{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;font-size:12px;color:var(--dsw-alias-label-secondary,#61666b);margin:0 0 12px}",
			".dsh-tq-dot{width:7px;height:7px;border-radius:50%;display:inline-block;background:var(--dsw-alias-state-success-primary,#22c55e);margin-right:5px}",
			".dsh-tq-dot.peak{background:var(--dsw-alias-state-warn-primary,#f59e0b)}",
			".dsh-tq-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px}",
			".dsh-tq-pbtn{box-sizing:border-box;height:30px;padding:0 12px;border-radius:8px;border:1px solid color-mix(in srgb,light-dark(#007b98,#09a1c5) 55%,transparent);background:color-mix(in srgb,light-dark(#007b98,#09a1c5) 16%,transparent);color:light-dark(#00657d,#8fe3f2);font:inherit;font-size:12.5px;cursor:pointer}",
			".dsh-tq-input{box-sizing:border-box;height:30px;padding:0 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:var(--dsw-alias-bg-module-platform,#fff);color:var(--dsw-alias-label-primary,#0f1115);font:inherit;font-size:12.5px;min-width:0}",
			// v0.16.7（任务 #400）：派发时间圆盘选择器（月历 + 时/分滚轮）
			".dsh-tq-dtp{position:relative;display:inline-flex;min-width:0}",
			".dsh-tq-dtp-btn{cursor:pointer;text-align:left;min-width:158px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
			".dsh-tq-dtp-pop{box-sizing:border-box;width:292px;max-width:calc(100vw - 16px);padding:10px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:var(--dsw-alias-bg-module-platform,#fff);box-shadow:0 8px 28px rgba(0,0,0,.18);color:var(--dsw-alias-label-primary,#0f1115);font-size:13px}",
			".dsh-tq-dtp-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px}",
			".dsh-tq-dtp-nav{appearance:none;border:0;background:transparent;color:inherit;font-size:18px;line-height:1;width:30px;height:30px;border-radius:8px;cursor:pointer}",
			".dsh-tq-dtp-nav:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}",
			".dsh-tq-dtp-nav.ghost{visibility:hidden}",
			".dsh-tq-dtp-title{font-weight:600;font-variant-numeric:tabular-nums}",
			".dsh-tq-dtp-week{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:11px;text-align:center;margin-bottom:2px}",
			".dsh-tq-dtp-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}",
			".dsh-tq-dtp-cell{appearance:none;border:0;background:transparent;color:inherit;font:inherit;font-variant-numeric:tabular-nums;height:30px;border-radius:8px;cursor:pointer}",
			".dsh-tq-dtp-cell:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}",
			".dsh-tq-dtp-cell.empty{pointer-events:none}",
			".dsh-tq-dtp-cell.sel{background:var(--dsh-tq-accent,#4f46e5);color:#fff}",
			".dsh-tq-dtp-wheels{display:flex;gap:6px;height:196px}",
			".dsh-tq-dtp-col{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:2px;padding:2px;border-radius:10px;background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.04))}",
			".dsh-tq-dtp-time-item{appearance:none;border:0;background:transparent;color:inherit;font:inherit;font-variant-numeric:tabular-nums;flex:none;height:30px;border-radius:8px;cursor:pointer;text-align:center}",
			".dsh-tq-dtp-time-item:hover{background:var(--dsw-alias-interactive-bg-hover-solid,rgba(0,0,0,.08))}",
			".dsh-tq-dtp-time-item.sel{background:var(--dsh-tq-accent,#4f46e5);color:#fff}",
			".dsh-tq-dtp-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}",
			".dsh-tq-search{flex:1 1 180px;max-width:300px}",
			".dsh-tq-chips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}",
			".dsh-tq-chip{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:transparent;color:var(--dsw-alias-label-secondary,#61666b);border-radius:999px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}",
			".dsh-tq-chip[aria-pressed=\"true\"]{border-color:color-mix(in srgb,light-dark(#007b98,#09a1c5) 55%,transparent);color:light-dark(#00657d,#8fe3f2);background:color-mix(in srgb,light-dark(#007b98,#09a1c5) 12%,transparent);font-weight:600}",
			".dsh-tq-list{display:flex;flex-direction:column;gap:8px}",
			".dsh-tq-row{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));border-radius:12px;background:var(--dsw-alias-bg-layer-1,#fff);padding:10px 12px;min-width:0}",
			".dsh-tq-row-top{display:flex;align-items:flex-start;gap:8px;min-width:0}",
			".dsh-tq-tag{flex:none;border-radius:7px;padding:1px 8px;font-size:11.5px;line-height:19px;white-space:nowrap;border:1px solid transparent;margin-top:1px}",
			".dsh-tq-tag-wait{color:#2f5fd0;border-color:rgba(65,118,230,.4);background:rgba(65,118,230,.12)}",
			".dsh-tq-tag-time{color:#0f766e;border-color:rgba(45,212,191,.4);background:rgba(45,212,191,.12)}",
			".dsh-tq-tag-restart{color:#4f46e5;border-color:rgba(139,143,240,.45);background:rgba(139,143,240,.13)}",
			".dsh-tq-tag-sent{color:#047857;border-color:rgba(52,211,153,.45);background:rgba(52,211,153,.12)}",
			".dsh-tq-tag-done,.dsh-tq-tag-cancel{color:var(--dsw-alias-label-tertiary,#6b7280);border-color:rgba(139,147,163,.35);background:rgba(139,147,163,.12)}",
			".dsh-tq-tag-fail{color:#dc2626;border-color:rgba(248,113,113,.45);background:rgba(248,113,113,.12)}",
			".dsh-tq-rid{flex:none;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px;font-variant-numeric:tabular-nums;margin-top:2px}",
			".dsh-tq-content{flex:1 1 auto;min-width:0;font-size:13.5px;line-height:1.5;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word;margin-top:1px}",
			".dsh-tq-content.hide{display:none}",
			".dsh-tq-acts{flex:none;display:flex;gap:6px;align-items:center}",
			".dsh-tq-act{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:transparent;color:var(--dsw-alias-label-secondary,#61666b);border-radius:7px;padding:2px 8px;font:inherit;font-size:11.5px;cursor:pointer;white-space:nowrap}",
			".dsh-tq-act:hover{color:var(--dsw-alias-label-primary,#0f1115)}",
			".dsh-tq-act.danger{color:#dc2626;border-color:rgba(248,113,113,.4)}",
			".dsh-tq-meta{display:flex;flex-wrap:wrap;gap:4px 14px;margin:7px 0 0;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:11.5px;line-height:1.6}",
			".dsh-tq-meta b{color:var(--dsw-alias-label-secondary,#61666b);font-weight:500}",
			".dsh-tq-meta .warn{color:var(--dsw-alias-state-warn-primary,#f59e0b)}",
			".dsh-tq-edit{margin:10px 0 2px;border-top:1px dashed var(--dsw-alias-border-l1,rgba(0,0,0,.08));padding-top:10px}",
			".dsh-tq-field{display:flex;flex-direction:column;gap:4px;margin:0 0 10px}",
			".dsh-tq-field>span{font-size:12px;color:var(--dsw-alias-label-secondary,#61666b)}",
			".dsh-tq-field textarea{box-sizing:border-box;width:100%;min-height:64px;resize:vertical;padding:7px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:var(--dsw-alias-bg-module-platform,#fff);color:var(--dsw-alias-label-primary,#0f1115);font:inherit;font-size:12.5px;line-height:1.5}",
			".dsh-tq-opts{display:flex;gap:6px;flex-wrap:wrap}",
			".dsh-tq-opt{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));border-radius:8px;padding:4px 10px;font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary,#61666b);background:transparent;cursor:pointer}",
			".dsh-tq-opt[aria-pressed=\"true\"]{border-color:color-mix(in srgb,light-dark(#007b98,#09a1c5) 55%,transparent);color:light-dark(#00657d,#8fe3f2);background:color-mix(in srgb,light-dark(#007b98,#09a1c5) 12%,transparent);font-weight:600}",
			".dsh-tq-edit-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
			".dsh-tq-hint{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#6b7280)}",
			".dsh-tq-secttl{display:flex;align-items:center;gap:8px;margin:16px 0 8px;font-size:12.5px;color:var(--dsw-alias-label-secondary,#61666b)}",
			".dsh-tq-secttl:before{content:\"\";flex:1 1 auto;height:1px;background:var(--dsw-alias-border-l1,rgba(0,0,0,.08))}",
			".dsh-tq-secttl span{flex:none}",
			".dsh-tq-empty{border:1px dashed var(--dsw-alias-border-l2,rgba(0,0,0,.12));border-radius:12px;padding:26px 16px;text-align:center;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12.5px}",
			".dsh-tq-err{border:1px solid rgba(248,113,113,.35);background:rgba(248,113,113,.08);border-radius:9px;padding:8px 11px;font-size:12.5px;color:#dc2626;margin:0 0 10px}",
			".dsh-tq-loadmore{display:flex;justify-content:center;margin:10px 0 0}",
			".dsh-tq-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:rgba(17,23,34,.94);color:#e8edf5;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:8px 14px;font-size:12.5px;z-index:80;max-width:90vw}",
			".dsh-tq-mask{position:fixed;inset:0;background:rgba(5,9,15,.55);display:flex;align-items:center;justify-content:center;padding:18px;z-index:70}",
			".dsh-tq-modal{width:min(560px,96vw);max-height:86vh;overflow:auto;background:var(--dsw-alias-bg-base,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));border-radius:14px;box-shadow:0 18px 60px rgba(0,0,0,.35);color:var(--dsw-alias-label-primary,#0f1115)}",
			".dsh-tq-modal-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));font-size:14px;font-weight:600}",
			".dsh-tq-modal-b{padding:14px 16px}",
			".dsh-tq-modal-f{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08))}",
			".dsh-tq-x{border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:16px;cursor:pointer;line-height:1}",
			".dsh-tq-sesslist{display:flex;flex-direction:column;max-height:300px;overflow:auto;margin-top:8px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));border-radius:10px}",
			".dsh-tq-sessrow{display:flex;align-items:center;gap:10px;padding:8px 10px;cursor:pointer;border:0;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));background:transparent;text-align:left;font:inherit;color:inherit}",
			".dsh-tq-sessrow:last-child{border-bottom:0}",
			".dsh-tq-sessrow.on{background:color-mix(in srgb,light-dark(#007b98,#09a1c5) 12%,transparent)}",
			".dsh-tq-sesstitle{font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1 1 auto}",
			".dsh-tq-sessmeta{font-size:11px;color:var(--dsw-alias-label-tertiary,#6b7280);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
			".dsh-tq-run{flex:none;font-size:10.5px;color:#047857;border:1px solid rgba(52,211,153,.4);border-radius:6px;padding:0 5px}",
			".dsh-tq-warnbox{border:1px solid rgba(245,158,11,.35);background:rgba(245,158,11,.10);border-radius:9px;padding:9px 11px;font-size:12.5px;line-height:1.6;margin:0 0 10px}",
			".dsh-tq-okbox{border:1px solid rgba(52,211,153,.3);background:rgba(52,211,153,.08);border-radius:9px;padding:9px 11px;font-size:12.5px;line-height:1.6;margin:0 0 10px}",
			"@media (max-width:520px){.dsh-tq-panel .dsh-tq-row-top{flex-wrap:wrap}.dsh-tq-panel .dsh-tq-acts{width:100%;justify-content:flex-end;margin-top:6px}.dsh-tq-panel .dsh-tq-search{max-width:none;flex:1 1 100%}}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-taskqueue")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-taskqueue";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}
		var TASKQUEUE_ICON_WHALE = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		var TASKQUEUE_ICON_GLYPH = [
			React.createElement("path", { d: "M2.1 1.5H10.3V2.95L6.8 6.2l3.5 3.25v1.45H2.1V9.45L5.6 6.2 2.1 2.95z" }),
		];
		function TASKQUEUE_ICON(props) {
			var size = props && props.size ? props.size : 18;
			return React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#007b98,#09a1c5)", "aria-hidden": "true" }, [
				React.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: TASKQUEUE_ICON_WHALE }),
				React.createElement("g", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)" }, TASKQUEUE_ICON_GLYPH)
			]);
		}
		function EntrySwitch(props) {
			var t = props.t;
			var on = props.on === true;
			return h("div", { className: "dsh-pp-entry", "data-pp-entry": PKG, "data-on": on ? "1" : "0" }, [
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
		function TaskQueueCardWithEntry(props) {
			var t = props.entryT || props.t;
			var state = props.useTaskQueue(function (s) { return s; });
			var busyS = React.useState(false);
			var busy = busyS[0], setBusy = busyS[1];
			var on = !!(state && state.ui && state.ui.sidebarEntry === true);
			function toggle(next) {
				if (busy) return;
				setBusy(true);
				Promise.resolve(props.savePluginUi({ sidebarEntry: next === true })).then(function () { setBusy(false); }, function () { setBusy(false); });
			}
			return h(React.Fragment, null, [
				depNotice(),
				h(EntrySwitch, { key: "entry", t: t, on: on, busy: busy, onToggle: toggle }),
				h(TaskQueueCard, Object.assign({}, props, { key: "card" }))
			]);
		}
		// ═══════════════════════════════════════════════════════════════
		// v0.15.0 面板: 两 Tab（任务 / 设置）
		//   任务 Tab = 列表 + 新建任务 + 内联编辑运行条件/目标 + 取消确认 + 历史搜索分页;
		//   设置 Tab = 原有设置卡（EntrySwitch + TaskQueueCard，原样复用）。
		//   所有读写走 /queue RPC（零 token）; 列表 15s 轮询（UI_POLL_MS）。
		// ═══════════════════════════════════════════════════════════════
		function tqFmt(template, arg) {
			return String(template == null ? "" : template).replace("%s", String(arg == null ? "" : arg));
		}
		function tqPad2(n) { return (n < 10 ? "0" : "") + n; }
		function tqTime(iso) {
			if (!iso) return "";
			var d = new Date(iso);
			if (isNaN(d.getTime())) return String(iso).slice(0, 16).replace("T", " ");
			return tqPad2(d.getMonth() + 1) + "-" + tqPad2(d.getDate()) + " " + tqPad2(d.getHours()) + ":" + tqPad2(d.getMinutes());
		}
		function tqLocalInput(iso) {
			if (!iso) return "";
			var d = new Date(iso);
			if (isNaN(d.getTime())) return "";
			return d.getFullYear() + "-" + tqPad2(d.getMonth() + 1) + "-" + tqPad2(d.getDate()) + "T" + tqPad2(d.getHours()) + ":" + tqPad2(d.getMinutes());
		}
		function tqTagOf(task) {
			if (task.status === "pending") {
				if (task.trigger === "none" || (typeof task.id === "number" && task.id < 0)) return { tone: "draft", text: "待办 · 未设条件" };
				if (task.trigger === "restart") return { tone: "restart", text: task.whenText === "重启后 · 待派发" ? "待派发 · 重启后" : "等待容器重启" };
				if (task.scheduledAt) return { tone: "time", text: "等待指定时间" };
				return { tone: "wait", text: "排队中 · 等低谷" };
			}
			if (task.status === "dispatched") return { tone: "sent", text: task.queuedSending ? "已派发 · 排队发送中" : "已派发" };
			if (task.status === "failed") return { tone: "fail", text: "已失败" };
			if (task.status === "done") return { tone: "done", text: "已完成" };
			return { tone: "cancel", text: "已取消" };
		}
		// v0.16.0: 重复参数按"数值 + 四档单位"展示（内部只存 intervalMs）
		var TQ_UNIT_MS = { minute: 60000, hour: 3600000, day: 86400000, week: 604800000 };
		function tqRepeatParts(repeat) {
			var ms = repeat && Number(repeat.intervalMs);
			if (!ms || ms <= 0) return null;
			var units = ["week", "day", "hour", "minute"];
			for (var i = 0; i < units.length; i++) {
				var size = TQ_UNIT_MS[units[i]];
				if (ms % size === 0) return { value: ms / size, unit: units[i] };
			}
			return { value: ms / 60000, unit: "minute" };
		}
		function tqRepeatText(repeat, t) {
			var p = tqRepeatParts(repeat);
			if (!p) return "";
			var unit = t ? t("tasks.unit." + p.unit) : p.unit;
			var every = t ? t("tasks.repeatEvery") : "Every";
			var text = every + " " + p.value + " " + unit;
			if (repeat.count === null || repeat.count === undefined) text += " · " + (t ? t("tasks.repeatAlways") : "always");
			else text += " · " + repeat.count + (t ? t("tasks.repeatCount") : "");
			return text;
		}
		function tqCondText(task, t) {
			if (task.trigger === "none" || (typeof task.id === "number" && task.id < 0)) return "未设下发条件（待办）";
			if (task.trigger === "restart") return "容器重启后";
			if (task.scheduledAt) {
				var text = "指定时间 · " + tqTime(task.scheduledAt);
				if (task.repeat) {
					text += " · " + (task.repeatText || tqRepeatText(task.repeat, t));
					if (typeof task.occurrence === "number") text += " · #" + task.occurrence;
					if (task.skipped) text += " · " + (t ? t("tasks.repeatSkipped") : "skipped") + " " + task.skipped;
					if (task.deferToOffpeak === true) text += " · " + (t ? t("tasks.defer") : "defer");
				}
				return text;
			}
			return "等低谷自动派发";
		}
		function tqTargetModeOf(task) {
			if (task.targetMode === "new_each") return "new_each";
			if (task.targetMode === "new_once" || task.targetMode === "new") return "new_once";
			if (task.targetMode === "session") return "session";
			return task.sessionId ? "session" : "new_once";
		}
		function tqTargetText(task, sessMap, fallbackShort, t) {
			var mode = tqTargetModeOf(task);
			if (mode === "new_each") {
				var n = task.sessionSerial || 1;
				var tail = task.sessionId ? (tqFmt(t ? t("tasks.targetEachNth") : "run %s", n) + " · " + String(task.sessionId)) : (t ? t("tasks.targetPending") : "to be created at dispatch");
				return (t ? t("tasks.targetEach") : "new session each run") + " · " + tail;
			}
			if (mode === "new_once") {
				return (t ? t("tasks.targetOnce") : "new once") + " · " + (task.sessionId ? String(task.sessionId) : (t ? t("tasks.targetPending") : "pending"));
			}
			if (!task.sessionId) return "兜底会话 · " + String(fallbackShort || "—");
			var title = sessMap && sessMap[task.sessionId] ? (sessMap[task.sessionId].displayTitle || sessMap[task.sessionId].title) : "";
			return "复用会话 · " + (title ? title + " · " : "") + String(task.sessionId);
		}
		function tqModelText(task, t) {
			var m = task.effectiveModel || null;
			var label = { task: "任务覆盖", global: "队列全局默认", inherited: "入队继承", host: "宿主默认", none: "未取到" };
			var text = m && (m.provider || m.model)
				? (String(m.provider) + "/" + String(m.model) + (m.reasoningEffort ? " · " + m.reasoningEffort : ""))
				: "跟随模型默认";
			var src = m && m.source ? (label[m.source] || m.source) : "—";
			return text + "（" + src + "）";
		}
		// ═══════════════════════════════════════════════════════════════════
		// v0.16.1: 宿主模型目录（与会话内模型菜单**同源**）
		//   `ctx.remote.session.modelCatalog()` → { ok, value:{ default, groups:[{id,name,models:[{id,name,
		//   reasoning:{efforts:[{id,name,description?}],defaultEffort}}]}], failures? } }
		//   面板只按返回的 groups/models/efforts 渲染，不写死任何 provider/model 列表。
		//   加载中/失败给可读状态与「重试」，失败不回退成手填输入。
		// ═══════════════════════════════════════════════════════════════════
		var MODEL_CATALOG_TTL_MS = 60000;
		var modelCatalogState = { at: 0, value: null, error: null, inflight: null };
		function modelCatalogLoad(ctx) {
			if (!ctx || !ctx.remote || !ctx.remote.session || typeof ctx.remote.session.modelCatalog !== "function") {
				return Promise.resolve({ ok: false, error: "宿主未提供模型目录（remote.session.modelCatalog）" });
			}
			var now = Date.now();
			if (modelCatalogState.value && now - modelCatalogState.at < MODEL_CATALOG_TTL_MS) return Promise.resolve({ ok: true, value: modelCatalogState.value });
			if (modelCatalogState.inflight) return modelCatalogState.inflight;
			var p = Promise.resolve().then(function () { return ctx.remote.session.modelCatalog(); }).then(function (res) {
				if (res && res.ok === true && res.value && Array.isArray(res.value.groups)) {
					modelCatalogState = { at: Date.now(), value: res.value, error: null, inflight: null };
					try {
						window.__dshTaskqueueDebug = window.__dshTaskqueueDebug || {};
						window.__dshTaskqueueDebug.modelCatalog = {
							at: Date.now(),
							default: res.value.default || null,
							groups: res.value.groups.map(function (g) {
								return { id: g.id, name: g.name || g.id, models: (g.models || []).map(function (m) {
									return {
										id: m.id,
										efforts: (m.reasoning && Array.isArray(m.reasoning.efforts) ? m.reasoning.efforts : []).map(function (e) { return e.id; }),
										defaultEffort: m.reasoning ? (m.reasoning.defaultEffort === undefined ? null : m.reasoning.defaultEffort) : null
									};
								}) };
							})
						};
					} catch (e) { /* 诊断镜像失败不影响功能 */ }
					return { ok: true, value: res.value };
				}
				var msg = res && res.error ? (String(res.error.code || "error") + ": " + String(res.error.message || "")) : "模型目录返回形状异常";
				modelCatalogState = { at: 0, value: null, error: msg, inflight: null };
				return { ok: false, error: msg };
			}, function (err) {
				var msg = String((err && err.message) || err);
				modelCatalogState = { at: 0, value: null, error: msg, inflight: null };
				return { ok: false, error: msg };
			});
			modelCatalogState.inflight = p;
			return p;
		}
		function tqCatalogGroups(cat) { return cat && Array.isArray(cat.groups) ? cat.groups : []; }
		function tqCatalogFind(cat, provider, model) {
			var groups = tqCatalogGroups(cat);
			for (var i = 0; i < groups.length; i++) {
				if (groups[i].id !== provider) continue;
				var models = groups[i].models || [];
				for (var j = 0; j < models.length; j++) if (models[j].id === model) return { group: groups[i], model: models[j] };
			}
			return null;
		}
		function tqCatalogEfforts(cat, provider, model) {
			var hit = tqCatalogFind(cat, provider, model);
			return hit && hit.model.reasoning && Array.isArray(hit.model.reasoning.efforts) ? hit.model.reasoning.efforts : [];
		}
		/** 模型下拉：首项由调用方给（不覆盖/跟随宿主），其余按目录 provider 分组；当前值不在目录 ⇒ 追加一项防丢。 */
		function tqModelSelect(props) {
			var t = props.t;
			var cat = props.catalog;
			var provider = props.provider || "";
			var model = props.model || "";
			var value = provider && model ? provider + "/" + model : "";
			var nodes = [h("option", { key: "__none", value: "" }, props.noneLabel)];
			var groups = tqCatalogGroups(cat);
			for (var i = 0; i < groups.length; i++) {
				var g = groups[i];
				var models = g.models || [];
				if (!models.length) continue;
				nodes.push(h("optgroup", { key: "g-" + g.id, label: (g.name || g.id) + "（" + g.id + "）" }, models.map(function (m) {
					return h("option", { key: g.id + "/" + m.id, value: g.id + "/" + m.id }, m.name || m.id);
				})));
			}
			if (value && !tqCatalogFind(cat, provider, model)) {
				nodes.push(h("option", { key: "__cur", value: value }, value + t("modelCatalogCurrent")));
			}
			return h("select", {
				className: "dsh-tq-input",
				"data-tq": props.tag || "model-select",
				"aria-label": props.ariaLabel || props.noneLabel,
				value: value,
				onChange: function (ev) {
					var v = String((ev && ev.target && ev.target.value) || "");
					if (!v) { props.onChange("", ""); return; }
					var at = v.indexOf("/");
					if (at < 0) { props.onChange("", ""); return; }
					props.onChange(v.slice(0, at), v.slice(at + 1));
				}
			}, nodes);
		}
		/** 档位下拉：只列该模型 reasoning.efforts；首项跟随模型默认；当前值不在列表 ⇒ 追加一项防丢。 */
		function tqEffortSelect(props) {
			var t = props.t;
			var efforts = props.efforts || [];
			var value = props.value || "";
			var nodes = [h("option", { key: "__none", value: "" }, t("modelEffortDefault"))];
			for (var i = 0; i < efforts.length; i++) nodes.push(h("option", { key: efforts[i].id, value: efforts[i].id }, efforts[i].name || efforts[i].id));
			if (value && !efforts.some(function (e) { return e.id === value; })) nodes.push(h("option", { key: "__cur", value: value }, value + t("modelCatalogCurrent")));
			return h("select", {
				className: "dsh-tq-input",
				"data-tq": props.tag || "model-effort-select",
				"aria-label": props.ariaLabel || t("modelEffortDefault"),
				disabled: props.disabled === true,
				value: value,
				onChange: function (ev) { props.onChange(String((ev && ev.target && ev.target.value) || "")); }
			}, nodes);
		}
		/** 目录状态行（加载中 / 失败 + 重试 / 空目录）；失败**不**回退成手填输入。 */
		function tqCatalogStatus(props) {
			var t = props.t;
			var st = props.status || "idle";
			if (st === "loading" || st === "idle") return h("p", { className: "dsh-tq-hint", "data-tq": "model-catalog-status", "data-state": "loading", key: "cat-st" }, t("modelCatalogLoading"));
			if (st === "error") {
				return h("p", { className: "dsh-tq-hint", "data-tq": "model-catalog-status", "data-state": "error", key: "cat-st" }, [
					h("span", { key: "e" }, t("modelCatalogError") + String(props.error || "") + " "),
					h("button", { key: "r", type: "button", className: "dsh-tq-act", "data-tq": "model-catalog-retry", onClick: props.onRetry }, t("modelCatalogRetry"))
				]);
			}
			if (!tqCatalogGroups(props.catalog).length) return h("p", { className: "dsh-tq-hint", "data-tq": "model-catalog-status", "data-state": "empty", key: "cat-st" }, t("modelCatalogEmpty"));
			return null;
		}
		function tqSessions(props) {
			var snap = null;
			try { snap = props && props.getSessions ? props.getSessions() : null; } catch (e) { snap = null; }
			if (!snap || !Array.isArray(snap.ids)) return { list: [], map: {} };
			var list = [];
			for (var i = 0; i < snap.ids.length; i++) {
				var id = snap.ids[i];
				var row = snap.byId ? snap.byId[id] : null;
				if (!row || row.origin === "subagent") continue;
				list.push({ id: id, title: row.displayTitle || row.title || id, running: row.running === true });
			}
			return { list: list, map: snap.byId || {} };
		}
		function tqMatches(task, query, sessMap, fallbackShort, t) {
			if (!query) return true;
			var hay = String(task.id) + " " + String(task.content || "") + " " + String(task.statusText || "") + " " + String(task.whenText || "") + " " + String(task.sessionShort || "") + " " + String(task.sessionId || "") + " " + tqTargetText(task, sessMap, fallbackShort, t) + " " + tqCondText(task, t) + " " + tqModelText(task, t);
			return hay.toLowerCase().indexOf(query.toLowerCase()) >= 0;
		}

		// v0.16.0: 任务表单（新建/编辑共用）—— 三态目标 / 重复 / 推迟 / 模型 / 模板
		// ═════════════════════════════════════════════════════════════════════════
		// v0.16.7（任务 #400）：派发时间「圆盘」选择器
		//   用户口径：设置派发时间时要有时间圆盘，点完日期后自动进入时间选择，不要手动输入时间。
		//   交互：按钮显示当前值 → 点开弹出「月历」；点日期 ⇒ 自动切到「时/分滚轮」；
		//   点分钟即确认回填（也可点「确定」）；Esc/点外关闭。值格式 `YYYY-MM-DDTHH:mm`（同 datetime-local）。
		// ═════════════════════════════════════════════════════════════════════════
		function tqAtParts(value) {
			var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value || ""));
			if (!m) return null;
			return { y: Number(m[1]), mon: Number(m[2]) - 1, day: Number(m[3]), hh: Number(m[4]), mm: Number(m[5]) };
		}
		function tqPad2n(n) { return (n < 10 ? "0" : "") + n; }
		function tqAtFmt(p) { return p.y + "-" + tqPad2n(p.mon + 1) + "-" + tqPad2n(p.day) + "T" + tqPad2n(p.hh) + ":" + tqPad2n(p.mm); }
		function tqAtText(value) { var p = tqAtParts(value); return p ? (p.y + "-" + tqPad2n(p.mon + 1) + "-" + tqPad2n(p.day) + " " + tqPad2n(p.hh) + ":" + tqPad2n(p.mm)) : ""; }
		function tqAtDefaultParts() {
			var d = new Date(Date.now() + 60 * 60 * 1000);
			d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
			return { y: d.getFullYear(), mon: d.getMonth(), day: d.getDate(), hh: d.getHours(), mm: d.getMinutes() };
		}
		/** v0.16.7：圆盘选择器的状态（纯数据；由 TaskQueuePanel 的 ui 持有，避免嵌套组件 hooks 依赖） */
		function tqAtPickerState(value) {
			var p = tqAtParts(value) || tqAtDefaultParts();
			return { open: false, mode: "date", draft: p, view: { y: p.y, mon: p.mon } };
		}
		function tqAtDaysInMonth(y, mon) { return new Date(y, mon + 1, 0).getDate(); }
		function tqAtFirstWeekday(y, mon) { return new Date(y, mon, 1).getDay(); }
		/** v0.16.7：渲染「圆盘」选择器（**纯函数**，返回元素树；状态由调用方持有 —— 离线 harness 也能真渲染）。
		 *  pk = tqAtPickerState(...)；act = { open, month, day, hour, minute, back, cancel, confirm } 回调。 */
		function tqAtPickerView(pk, value, t, act) {
			var draft = pk.draft;
			var tree = [];
			if (pk.mode === "date") {
				var dim = tqAtDaysInMonth(pk.view.y, pk.view.mon);
				var startWd = tqAtFirstWeekday(pk.view.y, pk.view.mon);
				var cells = [];
				for (var i = 0; i < startWd; i++) cells.push(h("span", { key: "sp" + i, className: "dsh-tq-dtp-cell empty" }));
				for (var day = 1; day <= dim; day++) {
					(function (dayNum) {
						var sel = draft.y === pk.view.y && draft.mon === pk.view.mon && draft.day === dayNum;
						cells.push(h("button", { key: "d" + dayNum, type: "button", className: "dsh-tq-dtp-cell" + (sel ? " sel" : ""), "data-tq": "at-day-" + dayNum, onClick: function () { act.day(dayNum); } }, String(dayNum)));
					})(day);
				}
				tree = [
					h("div", { className: "dsh-tq-dtp-head", key: "hd" }, [
						h("button", { key: "p", type: "button", className: "dsh-tq-dtp-nav", "data-tq": "at-prev-month", onClick: function () { act.month(-1); } }, "‹"),
						h("span", { key: "tt", className: "dsh-tq-dtp-title" }, pk.view.y + " 年 " + tqPad2n(pk.view.mon + 1) + " 月"),
						h("button", { key: "n", type: "button", className: "dsh-tq-dtp-nav", "data-tq": "at-next-month", onClick: function () { act.month(1); } }, "›")
					]),
					h("div", { className: "dsh-tq-dtp-week", key: "wk" }, ["日", "一", "二", "三", "四", "五", "六"].map(function (w, wi) { return h("span", { key: "w" + wi }, w); })),
					h("div", { className: "dsh-tq-dtp-grid", key: "gd", "data-tq": "at-calendar" }, cells),
					h("p", { className: "dsh-tq-hint", key: "hint" }, t ? t("atPickerPickDate") : "点日期后自动选择时间")
				];
			} else {
				var hours = [], mins = [];
				for (var hh = 0; hh < 24; hh++) {
					(function (hv) { hours.push(h("button", { key: "h" + hv, type: "button", className: "dsh-tq-dtp-time-item" + (draft.hh === hv ? " sel" : ""), "data-tq": "at-hour-" + hv, onClick: function () { act.hour(hv); } }, tqPad2n(hv) + ":")); })(hh);
				}
				for (var mm = 0; mm < 60; mm++) {
					(function (mv) { mins.push(h("button", { key: "m" + mv, type: "button", className: "dsh-tq-dtp-time-item" + (draft.mm === mv ? " sel" : ""), "data-tq": "at-minute-" + mv, onClick: function () { act.minute(mv); } }, ":" + tqPad2n(mv))); })(mm);
				}
				tree = [
					h("div", { className: "dsh-tq-dtp-head", key: "hd2" }, [
						h("button", { key: "b", type: "button", className: "dsh-tq-dtp-nav", "data-tq": "at-back-date", onClick: function () { act.back(); } }, "‹"),
						h("span", { key: "tt2", className: "dsh-tq-dtp-title" }, tqPad2n(draft.mon + 1) + "-" + tqPad2n(draft.day) + " " + tqPad2n(draft.hh) + ":" + tqPad2n(draft.mm)),
						h("button", { key: "c", type: "button", className: "dsh-tq-dtp-nav ghost", "data-tq": "at-cancel", onClick: function () { act.cancel(); } }, "×")
					]),
					h("div", { className: "dsh-tq-dtp-wheels", key: "wh", "data-tq": "at-wheel" }, [
						h("div", { key: "hcol", className: "dsh-tq-dtp-col", "data-tq": "at-hour-col" }, hours),
						h("div", { key: "mcol", className: "dsh-tq-dtp-col", "data-tq": "at-minute-col" }, mins)
					]),
					h("div", { className: "dsh-tq-dtp-actions", key: "ac" }, [
						h("button", { key: "ok", type: "button", className: "dsh-tq-pbtn", "data-tq": "at-confirm", onClick: function () { act.confirm(); } }, t ? t("atPickerConfirm") : "确定"),
						h("button", { key: "c2", type: "button", className: "dsh-tq-act", "data-tq": "at-cancel2", onClick: function () { act.cancel(); } }, t ? t("atPickerCancel") : "取消")
					])
				];
			}
			return h("div", { className: "dsh-tq-dtp", "data-tq": "at-picker" }, [
				h("button", { key: "btn", type: "button", className: "dsh-tq-input dsh-tq-dtp-btn", "data-tq": "at-input", "aria-haspopup": "dialog", "aria-expanded": pk.open ? "true" : "false", onClick: function () { act.open(); } }, tqAtText(value) || (t ? t("atPickerPlaceholder") : "选择派发时间")),
				pk.open ? h("div", { key: "pop", className: "dsh-tq-dtp-pop", role: "dialog", "data-tq": "at-picker-pop", "data-tq-mode": pk.mode, style: { position: "fixed", left: "12px", top: "80px", zIndex: 1200 } }, tree) : null
			]);
		}
		function tqTaskForm(task) {
			var rep = tqRepeatParts(task && task.repeat);
			var tpl = (task && task.template) || {};
			var model = (task && task.model) || {};
			return {
				content: (task && task.content) || "",
				// v0.16.7（任务 #400）：trigger=none = 待办（无下发条件）
				trigger: task && task.trigger === "none" ? "none" : (task && task.trigger === "restart" ? "restart" : (task && task.scheduledAt ? "at" : "offpeak")),
				at: tqLocalInput(task && task.scheduledAt),
				targetMode: task ? tqTargetModeOf(task) : "new_once",
				sessionId: (task && task.sessionId) || null,
				sessionTitle: null,
				repeatOn: !!(task && task.repeat),
				repeatValue: rep ? String(rep.value) : "1",
				repeatUnit: rep ? rep.unit : "hour",
				repeatCountMode: task && task.repeat && (task.repeat.count === null || task.repeat.count === undefined) ? "always" : "count",
				repeatCount: task && task.repeat && task.repeat.count !== null && task.repeat.count !== undefined ? String(task.repeat.count) : "3",
				// 推迟开关：新表单默认开；旧任务缺该字段 ⇒ 关（保持 0.15.1 行为）
				deferToOffpeak: !!(task && task.deferToOffpeak === true),
				modelProvider: model.provider || "",
				modelModel: model.model || "",
				modelEffort: model.reasoningEffort || "",
				tplPrefix: typeof tpl.prefix === "string" ? tpl.prefix : "",
				tplSuffix: typeof tpl.suffix === "string" ? tpl.suffix : ""
			};
		}
		function tqPayloadFromForm(f) {
			var out = { content: String(f.content || "").trim(), trigger: f.trigger };
			if (f.trigger === "none") { out.trigger = "none"; out.at = undefined; }
			if (f.trigger === "at") out.at = String(f.at || "").replace("T", " ");
			out.target = f.targetMode === "session" ? { mode: "session", sessionId: f.sessionId } : { mode: f.targetMode === "new_each" ? "new_each" : "new_once" };
			var provider = String(f.modelProvider || "").trim();
			var modelName = String(f.modelModel || "").trim();
			var effort = String(f.modelEffort || "").trim();
			if (provider || modelName || effort) {
				if (!provider || !modelName) return { error: "needModel" };
				out.model = { provider: provider, model: modelName };
				if (effort) out.model.reasoningEffort = effort;
			} else out.model = null;
			var prefix = String(f.tplPrefix || "");
			var suffix = String(f.tplSuffix || "");
			if (prefix !== "" || suffix !== "") {
				out.template = {};
				if (prefix !== "") out.template.prefix = prefix;
				if (suffix !== "") out.template.suffix = suffix;
			} else out.template = null;
			if (f.trigger === "at") {
				if (f.repeatOn) {
					var v = Number(f.repeatValue);
					var cnt = f.repeatCountMode === "always" ? null : Number(f.repeatCount);
					if (!isFinite(v) || v <= 0) return { error: "needRepeat" };
					if (cnt !== null && (!isFinite(cnt) || cnt < 1 || Math.floor(cnt) !== cnt)) return { error: "needRepeat" };
					out.repeat = { intervalMs: Math.round(v * (TQ_UNIT_MS[f.repeatUnit] || TQ_UNIT_MS.hour)), count: cnt };
				} else out.repeat = null;
				out.deferToOffpeak = f.deferToOffpeak === true;
			}
			return { payload: out };
		}

		function TaskQueuePanel(props) {
			var t = props.pageT || props.t;
			var uiState = React.useState({ loading: true, error: null, value: null, query: "", filter: "all", size: 20, shown: 20, editing: null, modal: null, form: null, pick: null, cancel: null, busy: false, toast: "", atPicker: null });
			var ui = uiState[0];
			function upd(patch) {
				uiState[1](function (prev) { return Object.assign({}, prev, typeof patch === "function" ? patch(prev) : patch); });
			}
			// v0.16.1: 宿主模型目录（与会话内模型菜单同源；按返回的 groups/models/efforts 渲染）
			var catState = React.useState({ status: "idle", value: null, error: null });
			var cat = catState[0];
			function loadCatalog() {
				if (typeof props.getModelCatalog !== "function") { catState[1]({ status: "error", value: null, error: "未注入模型目录（宿主未提供）" }); return; }
				catState[1]({ status: "loading", value: cat && cat.value ? cat.value : null, error: null });
				Promise.resolve(props.getModelCatalog()).then(function (res) {
					if (res && res.ok === true) catState[1]({ status: "ready", value: res.value, error: null });
					else catState[1]({ status: "error", value: null, error: String((res && res.error) || "unknown") });
				}, function (err) { catState[1]({ status: "error", value: null, error: String((err && err.message) || err) }); });
			}
			React.useEffect(function () { loadCatalog(); }, []);
			var aliveRef = React.useRef(true);
			var toastTimer = React.useRef(null);
			React.useEffect(function () {
				aliveRef.current = true;
				return function () { aliveRef.current = false; if (toastTimer.current) clearTimeout(toastTimer.current); };
			}, []);
			function toast(text) {
				upd({ toast: text });
				if (toastTimer.current) clearTimeout(toastTimer.current);
				toastTimer.current = setTimeout(function () { upd({ toast: "" }); }, 2200);
			}
			function load() {
				return Promise.resolve().then(function () { return props.listTasks ? props.listTasks() : null; }).then(function (res) {
					if (!aliveRef.current) return null;
					if (res && res.ok) { upd({ loading: false, error: null, value: res.value }); return res.value; }
					upd(function (prev) { return { loading: false, error: (res && res.error && res.error.message) || "读取失败", value: prev.value }; });
					return null;
				}, function (err) {
					if (!aliveRef.current) return null;
					upd(function (prev) { return { loading: false, error: String((err && err.message) || err), value: prev.value }; });
					return null;
				});
			}
			React.useEffect(function () {
				load();
				var iv = setInterval(function () { load(); }, UI_POLL_MS);
				return function () { clearInterval(iv); };
			}, []);

			function failText(res) { return (t("toast.failed") || "") + ((res && res.error && res.error.message) || ""); }
			function openNew() {
				var f = tqTaskForm(null);
				f.deferToOffpeak = true; // 新建表单默认开启（旧任务缺字段仍按关闭读取）
				upd({ modal: "new", form: f, pick: null });
			}
			function openEdit(task) {
				Promise.resolve(props.editStart ? props.editStart(task.id) : { ok: true }).then(function (res) {
					if (!res || res.ok !== true) { toast(failText(res)); return; }
					var sess = tqSessions(props);
					var f = tqTaskForm(task);
					f.id = task.id;
					f.sessionTitle = task.sessionId && sess.map[task.sessionId] ? (sess.map[task.sessionId].displayTitle || "") : null;
					upd({ editing: f });
				}, function () { toast(failText(null)); });
			}
			function closeEdit(release) {
				if (ui.editing && release && props.editEnd) { try { props.editEnd(ui.editing.id); } catch (e) { /* ignore */ } }
				upd({ editing: null });
			}
			function setEd(patch) { upd(function (prev) { return { editing: Object.assign({}, prev.editing, patch) }; }); }
			function saveEdit() {
				var ed = ui.editing; if (!ed) return;
				if (!String(ed.content || "").trim()) { toast(t("toast.needContent")); return; }
				if (ed.trigger === "at" && !ed.at) { toast(t("toast.needTime")); return; }
				if (ed.targetMode === "session" && !ed.sessionId) { toast(t("toast.needSession")); return; }
				var built = tqPayloadFromForm(ed);
				if (built.error) { toast(t(built.error === "needModel" ? "toast.needModel" : "toast.needRepeat")); return; }
				var patch = Object.assign({ id: ed.id }, built.payload);
				Promise.resolve(props.editTask ? props.editTask(patch) : null).then(function (res) {
					if (res && res.ok) { upd({ editing: null }); toast(tqFmt(t("toast.saved"), ed.id)); load(); }
					else toast(failText(res));
				}, function (err) { toast(failText(null) + String((err && err.message) || err)); });
			}
			function setForm(patch) { upd(function (prev) { return { form: Object.assign({}, prev.form, patch) }; }); }
			function submitNew() {
				var f = ui.form; if (!f || ui.busy) return;
				if (!String(f.content || "").trim()) { toast(t("toast.needContent")); return; }
				if (f.trigger === "at" && !f.at) { toast(t("toast.needTime")); return; }
				if (f.targetMode === "session" && !f.sessionId) { toast(t("toast.needSession")); return; }
				var built = tqPayloadFromForm(f);
				if (built.error) { toast(t(built.error === "needModel" ? "toast.needModel" : "toast.needRepeat")); return; }
				var payload = built.payload;
				upd({ busy: true });
				Promise.resolve(props.addTaskEx ? props.addTaskEx(payload) : null).then(function (res) {
					if (!aliveRef.current) return;
					upd({ busy: false });
					if (res && res.ok) { upd({ modal: null, form: null }); toast(tqFmt(t("toast.created"), res.value && res.value.id)); load(); }
					else toast(failText(res));
				}, function (err) { if (!aliveRef.current) return; upd({ busy: false }); toast(failText(null) + String((err && err.message) || err)); });
			}
			function doRun(task) {
				Promise.resolve(props.runTaskById ? props.runTaskById(task.id) : null).then(function (res) {
					if (res && res.ok) { toast(tqFmt(t("toast.ran"), task.id)); load(); } else toast(failText(res));
				});
			}
			function doCancel() {
				var task = ui.cancel; if (!task) return;
				Promise.resolve(props.cancelTaskById ? props.cancelTaskById(task.id) : null).then(function (res) {
					if (res && res.ok) { upd({ cancel: null }); toast(tqFmt(t("toast.cancelled"), task.id)); load(); } else toast(failText(res));
				});
			}
			function openPick(target) {
				var sess = tqSessions(props);
				upd({ pick: { q: "", temp: null, target: target, list: sess.list } });
			}
			function pickOk() {
				var p = ui.pick; if (!p || !p.temp) { toast(t("toast.needSession")); return; }
				var chosen = null;
				for (var i = 0; i < p.list.length; i++) if (p.list[i].id === p.temp) { chosen = p.list[i]; break; }
				if (!chosen) { toast(t("toast.needSession")); return; }
				if (p.target === "new") upd(function (prev) { return { pick: null, form: Object.assign({}, prev.form, { targetMode: "session", sessionId: chosen.id, sessionTitle: chosen.title }) }; });
				else upd(function (prev) { return { pick: null, editing: Object.assign({}, prev.editing, { targetMode: "session", sessionId: chosen.id, sessionTitle: chosen.title }) }; });
			}

			var value = ui.value;
			var tasks = value && Array.isArray(value.tasks) ? value.tasks : [];
			var sess = tqSessions(props);
			var fallbackShort = value && value.targetSessionShort ? value.targetSessionShort : "";
			var peak = value && value.peak === true;
			var pendingN = 0, sentN = 0; var history = [];
			for (var ti = 0; ti < tasks.length; ti++) {
				var task = tasks[ti];
				if (task.status === "pending") pendingN++;
				else if (task.status === "dispatched") sentN++;
				else history.push(task);
			}
			function visible(list, filter) {
				var out = [];
				for (var i = 0; i < list.length; i++) {
					var x = list[i];
					if (!tqMatches(x, ui.query, sess.map, fallbackShort, t)) continue;
					if (filter === "pending" && x.status !== "pending") continue;
					if (filter === "sent" && x.status !== "dispatched") continue;
					if (x.status !== "pending" && x.status !== "dispatched") continue;
					out.push(x);
				}
				return out;
			}
			function historyView() {
				var out = [];
				for (var i = 0; i < history.length; i++) {
					if (tqMatches(history[i], ui.query, sess.map, fallbackShort, t)) out.push(history[i]);
				}
				return out;
			}
			var mainList = visible(tasks, ui.filter);
			var histAll = historyView();
			var histShown = ui.size === "all" ? histAll.length : Math.min(histAll.length, ui.shown);

			function renderRow(task, readonly) {
				var tag = tqTagOf(task);
				var acts = [];
				if (!readonly) {
					if (task.status === "pending") acts.push(h("button", { key: "e", type: "button", className: "dsh-tq-act", onClick: function () { openEdit(task); } }, t("tasks.edit")));
					if (task.status === "pending") acts.push(h("button", { key: "r", type: "button", className: "dsh-tq-act", onClick: function () { doRun(task); } }, t("tasks.run")));
					if (task.status === "pending" || (task.status === "dispatched")) acts.push(h("button", { key: "c", type: "button", className: "dsh-tq-act danger", onClick: function () { upd({ cancel: task }); } }, t("tasks.cancel")));
				}
				var editing = ui.editing && ui.editing.id === task.id;
				return h("div", { className: "dsh-tq-row" + (editing ? " editing" : ""), key: task.id, "data-task-id": task.id }, [
					h("div", { className: "dsh-tq-row-top", key: "top" }, [
						h("span", { className: "dsh-tq-tag dsh-tq-tag-" + tag.tone, key: "tag" }, tag.text),
						h("span", { className: "dsh-tq-rid", key: "id" }, (typeof task.id === "number" && task.id < 0) ? "待办" : "#" + task.id),
						h("div", { className: "dsh-tq-content" + (editing ? " hide" : ""), key: "ct" }, String(task.content || "")),
						acts.length ? h("div", { className: "dsh-tq-acts", key: "acts" }, acts) : null
					]),
					h("div", { className: "dsh-tq-meta", key: "meta" }, [
						h("span", { key: "c1" }, t("tasks.cond") + "：" + tqCondText(task, t)),
						h("span", { key: "c2", className: task.deferredSession ? "warn" : "" }, t("tasks.target") + "：" + tqTargetText(task, sess.map, fallbackShort, t)),
						h("span", { key: "c3", "data-tq": "row-model" }, t("tasks.model") + "：" + tqModelText(task, t)),
						task.template ? h("span", { key: "c4", "data-tq": "row-template" }, t("tasks.template") + "：" + t("tasks.templateOverride") + "（" + (typeof task.template.prefix === "string" && task.template.prefix !== "" ? "开头" : "") + (typeof task.template.suffix === "string" && task.template.suffix !== "" ? (typeof task.template.prefix === "string" && task.template.prefix !== "" ? " · " : "") + "结尾" : "") + "）") : null,
						h("span", { key: "c5" }, t("tasks.created") + "：" + tqTime(task.createdAt))
					]),
					editing ? renderEditor() : null
				]);
			}
			/** v0.16.7（任务 #400）：圆盘选择器视图 + 交互（状态放 ui.atPicker，纯视图见 tqAtPickerView） */
			function renderAtPicker(f, setF, mode) {
				var pk = (ui.atPicker && ui.atPicker.owner === mode) ? ui.atPicker : tqAtPickerState(f.at);
				function put(next) { upd({ atPicker: Object.assign({ owner: mode }, next) }); }
				function close() { upd({ atPicker: null }); }
				function commit(p) { setF({ at: tqAtFmt(p || pk.draft) }); close(); }
				var act = {
					open: function () { put(Object.assign({}, tqAtPickerState(f.at), { open: true })); },
					month: function (delta) {
						var m = pk.view.mon + delta, y = pk.view.y;
						if (m < 0) { m = 11; y -= 1; } else if (m > 11) { m = 0; y += 1; }
						put(Object.assign({}, pk, { view: { y: y, mon: m } }));
					},
					day: function (dayNum) {
						// 点完日期 ⇒ 自动进入时间圆盘
						put(Object.assign({}, pk, { draft: { y: pk.view.y, mon: pk.view.mon, day: dayNum, hh: pk.draft.hh, mm: pk.draft.mm }, mode: "time" }));
					},
					back: function () { put(Object.assign({}, pk, { mode: "date" })); },
					hour: function (hv) { put(Object.assign({}, pk, { draft: { y: pk.draft.y, mon: pk.draft.mon, day: pk.draft.day, hh: hv, mm: pk.draft.mm } })); },
					minute: function (mv) {
						var next = { y: pk.draft.y, mon: pk.draft.mon, day: pk.draft.day, hh: pk.draft.hh, mm: mv };
						put(Object.assign({}, pk, { draft: next }));
						commit(next);
					},
					confirm: function () { commit(pk.draft); },
					cancel: close
				};
				return tqAtPickerView(pk, f.at, t, act);
			}
			/** v0.16.0: 新建/编辑共用字段（三态目标 / 重复 / 推迟 / 模型 / 模板） */
			function renderTaskFields(f, setF, mode) {
				var nodes = [];
				nodes.push(h("div", { className: "dsh-tq-field", key: "ct" }, [
					h("span", { key: "l" }, t("tasks.contentLabel")),
					h("textarea", { key: "ta", placeholder: mode === "new" ? t("new.contentPlaceholder") : undefined, value: f.content || "", onChange: function (e) { setF({ content: e.target.value }); } })
				]));
				// v0.16.7（任务 #400）：第四种条件 = 暂不下发（待办，不占序列号，可稍后指定条件或立即派发）
				var optDefs = [["offpeak", t("tasks.cond.offpeak")], ["at", t("tasks.cond.at")], ["restart", t("tasks.cond.restart")], ["none", t("tasks.cond.none")]];
				nodes.push(h("div", { className: "dsh-tq-field", key: "tr" }, [
					h("span", { key: "l" }, mode === "new" ? t("new.triggerLabel") : t("tasks.cond")),
					h("div", { className: "dsh-tq-opts", key: "o" }, optDefs.map(function (d) {
						return h("button", { key: d[0], type: "button", className: "dsh-tq-opt", "data-tq": "trigger-" + d[0], title: d[0] === "at" ? t("new.triggerAtDesc") : undefined, "aria-pressed": f.trigger === d[0] ? "true" : "false", onClick: function () { setF({ trigger: d[0] }); } }, d[1]);
					})),
					// v0.16.7（任务 #400）：时间改用「圆盘」选择器（点日期后自动进入时/分滚轮，不手输）
					f.trigger === "at" ? renderAtPicker(f, setF, mode) : null
				]));
				// 重复（只对指定时间开放）+ 推迟开关与后果说明（常显）
				if (f.trigger === "at") {
					var repOn = f.repeatOn === true;
					var always = f.repeatCountMode === "always";
					nodes.push(h("div", { className: "dsh-tq-field", key: "rp" }, [
						h("span", { key: "l" }, t("tasks.repeat")),
						h("div", { className: "dsh-tq-opts", key: "sw" }, [
							h("span", { key: "txt", className: "dsh-tq-hint" }, repOn ? t("tasks.repeatOn") : t("tasks.repeatOff")),
							h("button", {
								key: "btn", type: "button", className: "dsh-pp-sw", role: "switch", "data-tq": "repeat-toggle",
								"aria-checked": repOn ? "true" : "false", "aria-label": t("tasks.repeatOn"),
								onClick: function () { setF({ repeatOn: !repOn }); }
							})
						]),
						repOn ? h("div", { className: "dsh-tq-opts", key: "iv" }, [
							h("span", { key: "l2" }, t("tasks.repeatEvery")),
							h("input", { key: "v", type: "number", min: "1", step: "1", className: "dsh-tq-input", style: { width: "84px" }, "data-tq": "repeat-value", value: f.repeatValue, onChange: function (e) { setF({ repeatValue: e.target.value }); } }),
							h("select", { key: "u", className: "dsh-tq-input", "data-tq": "repeat-unit", value: f.repeatUnit, onChange: function (e) { setF({ repeatUnit: e.target.value }); } }, ["minute", "hour", "day", "week"].map(function (u) {
								return h("option", { key: u, value: u }, t("tasks.unit." + u));
							})),
							h("span", { key: "l3" }, t("tasks.repeatTimes")),
							h("select", { key: "cm", className: "dsh-tq-input", "data-tq": "repeat-count-mode", value: f.repeatCountMode, onChange: function (e) { setF({ repeatCountMode: e.target.value }); } }, [
								h("option", { key: "c", value: "count" }, t("tasks.repeatCount") + " N"),
								h("option", { key: "a", value: "always" }, t("tasks.repeatAlways"))
							]),
							always ? null : h("input", { key: "n", type: "number", min: "1", step: "1", className: "dsh-tq-input", style: { width: "84px" }, "data-tq": "repeat-count", value: f.repeatCount, onChange: function (e) { setF({ repeatCount: e.target.value }); } }),
							always ? h("span", { key: "al", className: "dsh-tq-hint" }, t("tasks.repeatAlways")) : null
						]) : null,
						h("div", { className: "dsh-tq-opts", key: "df" }, [
							h("span", { key: "txt", className: "dsh-tq-hint" }, t("tasks.defer") + "：" + (f.deferToOffpeak === true ? t("tasks.deferOn") : t("tasks.deferOff"))),
							h("button", {
								key: "btn", type: "button", className: "dsh-pp-sw", role: "switch", "data-tq": "defer-switch",
								"aria-checked": f.deferToOffpeak === true ? "true" : "false", "aria-label": t("tasks.defer"),
								onClick: function () { setF({ deferToOffpeak: f.deferToOffpeak !== true }); }
							})
						]),
						h("p", { className: "dsh-tq-hint", key: "dh", "data-tq": "defer-hint" }, t("tasks.deferHint"))
					]));
				}
				// 目标三态
				nodes.push(h("div", { className: "dsh-tq-field", key: "tg" }, [
					h("span", { key: "l" }, mode === "new" ? t("new.targetLabel") : t("tasks.target")),
					h("div", { className: "dsh-tq-opts", key: "o" }, [
						h("button", { key: "once", type: "button", className: "dsh-tq-opt", "data-tq": "target-new_once", "aria-pressed": f.targetMode === "new_once" ? "true" : "false", onClick: function () { setF({ targetMode: "new_once", sessionId: null, sessionTitle: null }); } }, t("new.targetNewOnce")),
						h("button", { key: "each", type: "button", className: "dsh-tq-opt", "data-tq": "target-new_each", "aria-pressed": f.targetMode === "new_each" ? "true" : "false", onClick: function () { setF({ targetMode: "new_each", sessionId: null, sessionTitle: null }); } }, t("new.targetNewEach")),
						h("button", { key: "pick", type: "button", className: "dsh-tq-opt", "data-tq": "target-session", "aria-pressed": f.targetMode === "session" ? "true" : "false", onClick: function () { openPick(mode); } }, t("new.targetPick") + (f.targetMode === "session" && f.sessionId ? "：" + (f.sessionTitle || String(f.sessionId).slice(0, 18) + "…") : ""))
					])
				]));
				// 派发模型（下拉选择，选项来自宿主模型目录；首项 = 不覆盖，继承入队时模型）
				nodes.push(h("div", { className: "dsh-tq-field", key: "md" }, [
					h("span", { key: "l" }, t("tasks.model")),
					h("div", { className: "dsh-tq-opts", key: "o" }, [
						tqModelSelect({ t: t, catalog: cat && cat.value, provider: f.modelProvider, model: f.modelModel, noneLabel: t("modelInherit"), tag: "model-select", ariaLabel: t("modelSelectLabel"), onChange: function (p2, m2) { setF({ modelProvider: p2, modelModel: m2, modelEffort: "" }); } }),
						tqEffortSelect({ t: t, efforts: tqCatalogEfforts(cat && cat.value, f.modelProvider, f.modelModel), value: f.modelEffort, disabled: !f.modelProvider || !f.modelModel, tag: "model-effort-select", onChange: function (e) { setF({ modelEffort: e }); } })
					]),
					tqCatalogStatus({ t: t, status: cat && cat.status, error: cat && cat.error, catalog: cat && cat.value, onRetry: loadCatalog }),
					h("p", { className: "dsh-tq-hint", key: "h" }, t("tasks.modelHint"))
				]));
				// 任务级模板覆盖（留空 = 不覆盖）
				nodes.push(h("div", { className: "dsh-tq-field", key: "tp" }, [
					h("span", { key: "l" }, t("tasks.template")),
					h("textarea", { key: "p", rows: 2, spellCheck: false, placeholder: t("tasks.templatePrefix"), "data-tq": "task-tpl-prefix", value: f.tplPrefix || "", onChange: function (e) { setF({ tplPrefix: e.target.value }); } }),
					h("textarea", { key: "s", rows: 2, spellCheck: false, placeholder: t("tasks.templateSuffix"), "data-tq": "task-tpl-suffix", value: f.tplSuffix || "", onChange: function (e) { setF({ tplSuffix: e.target.value }); } }),
					h("p", { className: "dsh-tq-hint", key: "h" }, t("tasks.templateHint"))
				]));
				return nodes;
			}
			function renderEditor() {
				var ed = ui.editing;
				return h("div", { className: "dsh-tq-edit", key: "edit" }, renderTaskFields(ed, setEd, "edit").concat([
					h("div", { className: "dsh-tq-edit-actions", key: "ac" }, [
						h("button", { key: "s", type: "button", className: "dsh-tq-pbtn", onClick: saveEdit }, t("tasks.save")),
						h("button", { key: "c", type: "button", className: "dsh-tq-act", onClick: function () { closeEdit(true); } }, t("tasks.cancelEdit")),
						h("span", { key: "h", className: "dsh-tq-hint" }, t("tasks.editHint"))
					])
				]));
			}
			function renderPick() {
				var p = ui.pick; if (!p) return null;
				var q = String(p.q || "").toLowerCase();
				var list = [];
				for (var i = 0; i < p.list.length; i++) {
					var s = p.list[i];
					if (q && String(s.title).toLowerCase().indexOf(q) < 0 && String(s.id).toLowerCase().indexOf(q) < 0) continue;
					list.push(s);
				}
				return h("div", { className: "dsh-tq-mask", key: "pick" }, h("div", { className: "dsh-tq-modal", role: "dialog" }, [
					h("div", { className: "dsh-tq-modal-h", key: "h" }, [h("span", { key: "t" }, t("pick.title")), h("button", { key: "x", type: "button", className: "dsh-tq-x", onClick: function () { upd({ pick: null }); } }, "✕")]),
					h("div", { className: "dsh-tq-modal-b", key: "b" }, [
						h("input", { key: "q", className: "dsh-tq-input", style: { width: "100%" }, placeholder: t("pick.searchPlaceholder"), value: p.q, onChange: function (e) { upd(function (prev) { return { pick: Object.assign({}, prev.pick, { q: e.target.value }) }; }); } }),
						h("div", { className: "dsh-tq-sesslist", key: "l" }, list.length ? list.map(function (s) {
							return h("button", { key: s.id, type: "button", "data-sid": s.id, className: "dsh-tq-sessrow" + (p.temp === s.id ? " on" : ""), onClick: function () { upd(function (prev) { return { pick: Object.assign({}, prev.pick, { temp: s.id }) }; }); } }, [
								h("span", { key: "t", className: "dsh-tq-sesstitle" }, s.title),
								s.running ? h("span", { key: "r", className: "dsh-tq-run" }, t("pick.running")) : null,
								h("span", { key: "m", className: "dsh-tq-sessmeta" }, s.id)
							]);
						}) : h("div", { key: "e", className: "dsh-tq-empty", style: { border: 0 } }, t("pick.empty")))
					]),
					h("div", { className: "dsh-tq-modal-f", key: "f" }, [
						h("button", { key: "c", type: "button", className: "dsh-tq-act", onClick: function () { upd({ pick: null }); } }, t("pick.cancel")),
						h("button", { key: "o", type: "button", className: "dsh-tq-pbtn", onClick: pickOk }, t("pick.ok"))
					])
				]));
			}
			function renderNewModal() {
				var f = ui.form; if (!f) return null;
				return h("div", { className: "dsh-tq-mask", key: "new" }, h("div", { className: "dsh-tq-modal", role: "dialog" }, [
					h("div", { className: "dsh-tq-modal-h", key: "h" }, [h("span", { key: "t" }, t("new.title")), h("button", { key: "x", type: "button", className: "dsh-tq-x", onClick: function () { upd({ modal: null, form: null }); } }, "✕")]),
					h("div", { className: "dsh-tq-modal-b", key: "b" }, renderTaskFields(f, setForm, "new")),
					h("div", { className: "dsh-tq-modal-f", key: "f" }, [
						h("button", { key: "c", type: "button", className: "dsh-tq-act", onClick: function () { upd({ modal: null, form: null }); } }, t("new.cancel")),
						h("button", { key: "s", type: "button", className: "dsh-tq-pbtn", disabled: ui.busy, onClick: submitNew }, t("new.submit"))
					])
				]));
			}
			function renderCancelModal() {
				var task = ui.cancel; if (!task) return null;
				var owned = task.ownedSession === true;
				var deferred = task.targetMode === "new" && !task.sessionId;
				var note = owned ? t("cancel.owned") : (deferred ? t("cancel.deferred") : t("cancel.user"));
				return h("div", { className: "dsh-tq-mask", key: "cancel" }, h("div", { className: "dsh-tq-modal", role: "dialog" }, [
					h("div", { className: "dsh-tq-modal-h", key: "h" }, [h("span", { key: "t" }, t("cancel.title") + " #" + task.id), h("button", { key: "x", type: "button", className: "dsh-tq-x", onClick: function () { upd({ cancel: null }); } }, "✕")]),
					h("div", { className: "dsh-tq-modal-b", key: "b" }, [
						h("div", { key: "b1", className: "dsh-tq-okbox" }, t("cancel.before")),
						h("div", { key: "b2", className: "dsh-tq-warnbox" }, tqFmt(note, task.id))
					]),
					h("div", { className: "dsh-tq-modal-f", key: "f" }, [
						h("button", { key: "k", type: "button", className: "dsh-tq-act", onClick: function () { upd({ cancel: null }); } }, t("cancel.keep")),
						h("button", { key: "c", type: "button", className: "dsh-tq-pbtn", style: { borderColor: "rgba(248,113,113,.6)", color: "#dc2626" }, onClick: doCancel }, t("cancel.confirm"))
					])
				]));
			}
			function renderChips() {
				var defs = [["all", t("tasks.filter.all")], ["pending", t("tasks.filter.pending")], ["sent", t("tasks.filter.sent")], ["history", t("tasks.filter.history")]];
				return h("div", { className: "dsh-tq-chips", key: "chips" }, defs.map(function (d) {
					return h("button", { key: d[0], type: "button", className: "dsh-tq-chip", "aria-pressed": ui.filter === d[0] ? "true" : "false", onClick: function () { upd({ filter: d[0] }); } }, d[1]);
				}));
			}
			function renderSizeSelect() {
				var sizes = ["20", "50", "100", "all"];
				return h("select", { key: "size", className: "dsh-tq-input", title: t("tasks.historyCount"), value: ui.size === "all" ? "all" : String(ui.size), onChange: function (e) {
					var v = e.target.value; upd({ size: v === "all" ? "all" : parseInt(v, 10), shown: v === "all" ? 100000 : parseInt(v, 10) });
				} }, sizes.map(function (s) {
					return h("option", { key: s, value: s }, s === "all" ? t("tasks.sizeAll") : s + " " + t("tasks.sizeUnit"));
				}));
			}
			var mainNodes = mainList.map(function (x) { return renderRow(x, false); });
			var histNodes = histAll.slice(0, histShown).map(function (x) { return renderRow(x, true); });
			return h("div", { className: "dsh-tq-panel", "data-tq-panel": "1" }, [
				h("div", { className: "dsh-tq-band", key: "band" }, [
					h("span", { key: "s" }, [h("span", { className: "dsh-tq-dot" + (peak ? " peak" : ""), key: "d" }), peak ? "当前高峰" : "当前平峰"]),
					h("span", { key: "c" }, "排队中 " + pendingN + " · 已派发 " + sentN + " · 历史 " + histAll.length),
					value && value.targetSessionShort ? h("span", { key: "t" }, "兜底会话 " + value.targetSessionShort) : null
				]),
				h("div", { className: "dsh-tq-toolbar", key: "toolbar" }, [
					h("button", { key: "n", type: "button", className: "dsh-tq-pbtn", onClick: openNew }, t("tasks.new")),
					h("input", { key: "q", className: "dsh-tq-input dsh-tq-search", type: "search", placeholder: t("tasks.search"), value: ui.query, onChange: function (e) { upd({ query: e.target.value }); } }),
					renderSizeSelect()
				]),
				renderChips(),
				ui.loading && !value ? h("div", { key: "ld", className: "dsh-tq-empty" }, t("tasks.loading")) : null,
				ui.error ? h("div", { key: "er", className: "dsh-tq-err" }, String(t("tasks.error") || "") + String(ui.error)) : null,
				h("div", { key: "list", className: "dsh-tq-list" }, mainNodes.length ? mainNodes : h("div", { key: "em", className: "dsh-tq-empty" }, t("tasks.empty"))),
				h("div", { key: "histtl", className: "dsh-tq-secttl" }, h("span", { key: "s" }, t("tasks.historyCount") + " " + histShown + " / " + histAll.length + " " + t("tasks.sizeUnit"))),
				h("div", { key: "hist", className: "dsh-tq-list" }, histNodes.length ? histNodes : h("div", { key: "em", className: "dsh-tq-empty" }, t("tasks.historyEmpty"))),
				(ui.size !== "all" && histShown < histAll.length) ? h("div", { key: "lm", className: "dsh-tq-loadmore" }, h("button", { type: "button", className: "dsh-tq-act", onClick: function () { upd(function (prev) { return { shown: prev.shown + 50 }; }); toast(t("toast.loaded")); } }, t("tasks.loadMore"))) : null,
				ui.toast ? h("div", { key: "toast", className: "dsh-tq-toast" }, ui.toast) : null,
				ui.modal === "new" ? renderNewModal() : null,
				ui.pick ? renderPick() : null,
				ui.cancel ? renderCancelModal() : null
			]);
		}

		function PanelPage(props) {
			var t = props.pageT || props.t;
			var tabState = React.useState("tasks");
			var tab = tabState[0];
			function setTab(next) { tabState[1](next); }
			return h("div", { className: "dsh-pp-page", "data-pp-page": PKG }, [
				h("div", { className: "dsh-pp-inner", key: "in" }, [
					h("div", { className: "dsh-pp-head", key: "hh" }, [
						h("span", { className: "dsh-pp-ico", key: "i" }, h(TASKQUEUE_ICON, { size: 22 })),
						h("div", { className: "dsh-pp-headtext", key: "tx" }, [
							h("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
							h("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
						])
					]),
					depNotice(),
					h("div", { className: "dsh-tq-tabs", key: "tabs", role: "tablist" }, [
						h("button", { key: "tasks", type: "button", role: "tab", className: "dsh-tq-tab", "aria-selected": tab === "tasks" ? "true" : "false", onClick: function () { setTab("tasks"); } }, t("tab.tasks")),
						h("button", { key: "settings", type: "button", role: "tab", className: "dsh-tq-tab", "aria-selected": tab === "settings" ? "true" : "false", onClick: function () { setTab("settings"); } }, t("tab.settings"))
					]),
					h("div", { className: "dsh-pp-body", key: "b" }, tab === "tasks"
						? h(TaskQueuePanel, Object.assign({}, props, { key: "panel" }))
						: h(TaskQueueCardWithEntry, Object.assign({}, props, { key: "settings" })))
				])
			]);
		}
		/** 入口显隐同步：开 ⇒ panellist 行；关 ⇒ 注销侧栏行并在「更多」菜单注入一行（main 常驻）。 */
		function syncSidebarEntry(ctx, opts) {
			var offPanel = null, offMenu = null;
			function apply(state) {
				var on = !!(state && state.ui && state.ui.sidebarEntry === true);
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
			ctx.effect(function () { return opts.store.subscribe(function () { apply(opts.store.getSnapshot()); }); }, "ui-taskqueue: sidebar entry sync");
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
		// ---------- 注册 ----------
		var inject = ["slots", "locale", "connection", "sessions", "layout", "remote", "remote.session"];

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
					React.createElement("span", { className: "cfg-dep-text", key: "x" }, missing ? " · 会话内任务卡暂不显示，队列照常运行" : " · 会话内任务卡暂不显示，队列照常运行（" + bannerReasonText(health) + "）")
				]),
				missing ? React.createElement("details", { className: "cfg-dep-more", key: "d" }, [
					React.createElement("summary", { className: "cfg-dep-summary", key: "s" }, "安装命令"),
					React.createElement("code", { className: "cfg-dep-code", key: "c" }, "dsh plugin add @ericality/dsh-notice-banner")
				]) : null
			]);
		}
		function depNotice() { return React.createElement(DepNotice); }

		function apply(ctx) {
			// (D, 2026-09-10) 2026-09-09 的临时停用 return 已移除: 服务端已根治重放(E 熔断+终态+claim 驱动),
			// 客户端恢复"错峰拦截 + 队列面板 + 输入框状态条"。拦截器本身完全防御式(任何异常回退原发送)。
			pluginCtx = ctx; // v0.16.1: 面板/设置卡的模型目录（remote.session.modelCatalog）读取用
			injectCss();
			injectPageCss();
			ctx.effect(function () { return ctx.locale.register(NS, { zh: zh, en: en }); }, "ui-taskqueue: dictionaries");
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-taskqueue: panel dictionaries");
			var t = ctx.locale.bind(NS);
			var controller = createController(ctx.get("connection"));
			var tPage = function (key) { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } };
			// ★2026-11-28：卡片注入面单点定义 —— **两处宿主位置共用**（插件详情页 plugins.bundle.config
			//   ＋ 左栏「任务队列」独立页 main 槽）。此前 main 槽只注入 pageT/entryT/savePluginUi，
			//   卡片动作（setEnabled/setPause/setAutoPeakPause/getDispatchConfig/setDispatchConfig/refreshStatus）全缺
			//   ⇒ 独立页上三个开关点了抛 TypeError（无声失效）、派发文案输入框空白。
			//   `cardT` = 绑定完整 NS 词典的翻译；卡片注册的槽 locale 在独立页是 PANEL_NS（只有页壳键）⇒ 卡内必须用 cardT。
			// ★任务 #400 批（用户现场）：插件配置卡（cardT=主 NS 词典）此前缺 PANEL 词典里的键（model*/tplType* 直显键名）。
			//   改为**组合回退**：NS 查不到 ⇒ 回退 PANEL_NS，一次性覆盖所有共享键，避免逐个补漏。
			var tCard = function (key) {
				try { var v = t(key); if (v !== key) return v; } catch (e0) { /* 忽略 */ }
				try { var v2 = ctx.locale.bind(PANEL_NS)(key); if (v2 !== key) return v2; } catch (e1) { /* 忽略 */ }
				return key;
			};
			var cardInjected = function () {
				return {
					hooks: { taskQueue: controller.store },
					cardT: tCard, // 完整 NS 词典（zh/en）＋ PANEL 词典回退
					setEnabled: controller.setEnabled,
					setPause: controller.setPause, // v0.9.0: 设置卡里的高峰暂停开关 (同一 RPC)
					setAutoPeakPause: controller.setAutoPeakPause, // v0.13.2 (d.4)
					// ★批四：派发文案读写（设置卡两项可编辑）
					getDispatchConfig: controller.getDispatchConfig,
					setDispatchConfig: controller.setDispatchConfig,
					// v0.15.0 面板（任务 Tab 数据面；session 快照供"复用已有会话"选择器）
					listTasks: controller.listTasks,
					addTaskEx: controller.addTaskEx,
					editTask: controller.editTask,
					cancelTaskById: controller.cancelTaskById,
					runTaskById: controller.runTaskById,
					editStart: controller.editStart,
					editEnd: controller.editEnd,
					getSessions: function () {
						try {
							var sessions = ctx.get("sessions");
							return sessions && sessions.list && sessions.list.getSnapshot ? sessions.list.getSnapshot() : null;
						} catch (e) { return null; }
					},
					// ★批5 `T38`（`#A335`）：点击前**现读服务端真值**用（`refresh(true)` 强制不吃 TTL 缓存；幂等、只读）
					refreshStatus: function () { return controller.refresh(true); },
					// v0.16.1: 宿主模型目录（与会话内模型菜单同源；失败返回 {ok:false,error}，由面板显示可读状态与重试）
					getModelCatalog: function () { return modelCatalogLoad(pluginCtx); },
					savePluginUi: controller.saveUi,
					pageT: tPage,
					entryT: tPage
				};
			};
			syncSidebarEntry(ctx, { id: PANEL_ID, order: PANEL_ORDER, ns: PANEL_NS, store: controller.store, icon: TASKQUEUE_ICON, menuRow: makeEntryMenuRow(TASKQUEUE_ICON, ctx), t: tPage });
			// ★2026-11-28：main 槽改用与 plugins.bundle.config **同一份** cardInjected（原有动作面 + cardT），
			//   否则独立页上的开关/派发文案区全部因缺 props 而无声失效（见 TaskQueueCard 头注释）。
			ctx.slots.inject("main", function () {
				return ctx.slots.register({ name: "main", key: PANEL_ID, locale: PANEL_NS, inject: cardInjected }, PanelPage);
			});

			// 0) 错峰出行模式拦截 (session.prompt)
			//    整段防御: 拦截器安装异常绝不能让下面的药丸/设置卡注册中断 (否则整个客户端半边失效)
			try { installPromptInterceptor(ctx, controller); } catch (e) { diag(controller, "install.failed", { error: String((e && e.message) || e) }); }

			// 1) 触发器 (v0.8.2): conversation.input.left —— 渲染在输入框底部工具行
			//    Full access 选择器右侧 (原 v0.7.0 conversation.input.dock 悬浮状态条已移除)
			ctx.slots.inject("conversation.input.left", function () {
				return ctx.slots.register({
					name: "conversation.input.left",
					id: "taskqueue-offpeak-pill",
					order: 10,
					locale: NS,
					inject: function () {
						return {
							hooks: { taskQueue: controller.store },
							setExempt: controller.setExempt,
							setPauseExempt: controller.setPauseExempt, // v0.10.0: 本会话暂停豁免 (S2)
							report: controller.report
						};
					}
				}, TaskQueuePill);
			});

			// 2) 插件页配置卡 (v0.12.2): 注册 plugins.bundle.config (view=page, key=包名)
			//    bundle 形态下旧槽 settings.localplugin.item/summary 已无容器消费（设置 > 本地插件列退役），
			//    设置卡迁到插件详情页配置段；卡片本体与注入的服务端动作不变（错峰开关/暂停/派发文案/状态行）。

			ctx.slots.inject("plugins.bundle.config", function () {
				return ctx.slots.register({
					name: "plugins.bundle.config",
					key: PKG,
					locale: NS,
					inject: cardInjected
				}, TaskQueueCardWithEntry);
			});
		}

		exports.inject = inject;
		exports.apply = apply;
		// v0.8.6: 冒烟/对撞测试专用导出 (仅 window.__DSH_SMOKE__ 置位时; 生产浏览器不置位不启用)
		if (typeof window !== "undefined" && window.__DSH_SMOKE__) {
			exports.__test = {
				TaskQueuePill: TaskQueuePill,
				TaskQueueCard: TaskQueueCard,
				// v0.15.0 面板 (零浏览器 harness: scripts/taskqueue-panel-ui-harness.mjs)
				PanelPage: PanelPage,
				TaskQueuePanel: TaskQueuePanel,
				tqTagOf: tqTagOf,
				tqCondText: tqCondText,
				tqTargetText: tqTargetText,
				panelDict: PANEL_DICT,
				dictZh: zh,
				dictEn: en,
				computePillView: computePillView,
				interceptorMissing: interceptorMissing,
				pageInterceptorOk: pageInterceptorOk,
				sessionInterceptorState: sessionInterceptorState,
				debugState: debugState
			};
		}
		return module.exports;
	}
});
