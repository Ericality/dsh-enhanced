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
			// v0.25.0（0.4 槽）：工作区动作与任务绑定/队列脉搏行
			"wsQueue.button": "向工作区排队", "wsQueue.title": "向工作区排队",
			"wsQueue.desc": "把任务排入所选工作区的新会话；等低谷时段自动派发。",
			"wsQueue.workspace": "目标工作区", "wsQueue.workspacePlaceholder": "请选择工作区",
			"wsQueue.content": "任务内容", "wsQueue.placeholder": "输入要排队的任务…",
			"wsQueue.submit": "加入队列", "wsQueue.cancel": "取消",
			"wsQueue.needWorkspace": "请选择工作区", "wsQueue.needContent": "请输入任务内容",
			"wsQueue.queued": "已入队 #%s", "wsQueue.empty": "当前没有可用工作区",
			"wsQueue.openQueue": "打开任务队列",
			"envRow.title": "任务队列", "envRow.bound": "本会话绑定 %s 条", "envRow.unbound": "本会话未绑定",
			"envRow.queuePulse": "排队 %s", "envRow.peak": "高峰", "envRow.offpeak": "平峰",
			"envRow.off": "错峰关闭", "envRow.paused": " · 暂停中", "envRow.openHint": "打开任务队列",
			"tasks.workspace": "工作区", "tasks.workspaceAuto": "自动（入队会话 / 唯一工作区）",
			"tasks.workspaceHint": "新建会话任务可显式选择目标工作区；同名或同目录工作区不自动猜测归属。",
			"tasks.workspaceUnbound": "未绑定工作区",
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
			// v0.23.0：高峰期前置提示（可配置文本；错峰开启 + 高峰 + 用户消息前）
			peakNoticeTitle: "高峰期前置提示",
			peakNoticeHint: "错峰出行开启且处于高峰时，在用户消息进入模型前插入一条提示；留空 = 不发送。",
			peakNoticeLabel: "提示文本",
			peakNoticePlaceholder: "留空 = 不发送。可用占位符 {steps}（取错峰步数 N，默认 10）",
			peakNoticeDetail: "触发：错峰出行开启 + 高峰 + 实际送达模型；本会话豁免/选择立即发送照常触发；错峰出行关闭不生效。{steps} 当前取 %s 步。",
			peakNoticeSave: "保存提示",
			peakNoticeClear: "清空",
			peakNoticeSaved: "✓ 提示已保存（下次高峰期生效）",
			// v0.16.7（任务 #400）：尾部重命名提示策略
			atPickerPlaceholder: "选择派发时间",
			atPickerPickDate: "点日期后自动选择时间（不用手动输入）",
			atPickerConfirm: "确定",
			atPickerCancel: "取消",
			renameHintTitle: "末尾重命名提示",
			renameHintOn: "开（任务新建/转正会话的第一条派发）",
			renameHintOff: "关（默认，不追加）",
			renameHintAria: "末尾重命名提示开关：开 = 任务新建的会话（含入队时新建/确认转正、专属会话、new_once/new_each 首次）第一条派发在末尾追加重命名提示；关（默认）= 任何派发都不追加",
			renameHintHint: "默认关：派发消息不追加全局结尾文案（默认即「请按会话内容更新会话标题」提示）。开启后：任务新建的会话——含入队时新建/确认转正、专属会话、new_once/new_each 首次——在第一条派发追加；已有用户会话、同会话后续派发/重复任务后续不追加。全局/类型级结尾文案统一受本开关控制；创建任务时手动覆写的任务级结尾文案优先级更高、照常派发。",
			// v0.19.x（#423 §4.2 入队明确反馈）：发送后立即 ack（零模型/零 token；自绘 toast）
			"ack.queuedTitle": "已入队 #%s · %s",
			"ack.queuedTitleNoId": "已入队 · %s",
			"ack.queuedWhenOffpeak": "等低谷时段派发",
			"ack.queuedWhenAt": "定时派发",
			"ack.queuedWhenRestart": "重启后派发",
			"ack.queuedDetail": "已保存，不是发送失败；到点自动派发，无需在对话里等回复",
			"ack.enqueueFailedTitle": "入队失败 · 已按正常发送（高峰价）",
			"ack.enqueueFailedDetail": "原因：%s；已改走普通发送，请等待回复",
			"ack.capabilityFailedTitle": "错峰状态不可用 · 已按正常发送",
			"ack.capabilityFailedDetail": "原因：%s；无法确认是否已入队，已按普通消息发送，请留意是否收到回复",
			"ack.attachFailedTitle": "附件未入队 · 已按正常发送（高峰价）",
			"ack.attachFailedDetail": "原因：%s；已改走普通发送，请等待回复",
			"ack.attachReasonSerialize": "图片序列化失败",
			"ack.attachReasonNonImage": "含非图片附件（文件不能随任务入队）",
			"ack.attachReasonNoSerialize": "宿主不支持附件序列化",
			"ack.attachReasonPromptLayer": "当前入口不支持附件入队",
			"ack.capabilityUnavailable": "错峰能力不可用",
			"ack.capabilityStatusUnavailable": "错峰状态读取失败",
			"ack.sendFailedTitle": "发送失败",
			"ack.sendFailedDetail": "原因：%s；消息未发送，请重试",
			"ack.unknownReason": "未知错误",
			"ack.closeLabel": "关闭提示",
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
			"wsQueue.button": "Queue to workspace", "wsQueue.title": "Queue to workspace",
			"wsQueue.desc": "Queue a task in a new session of the selected workspace; it dispatches in the next off-peak window.",
			"wsQueue.workspace": "Target workspace", "wsQueue.workspacePlaceholder": "Select a workspace",
			"wsQueue.content": "Task content", "wsQueue.placeholder": "Type the task to queue…",
			"wsQueue.submit": "Add to queue", "wsQueue.cancel": "Cancel",
			"wsQueue.needWorkspace": "Select a workspace", "wsQueue.needContent": "Enter task content",
			"wsQueue.queued": "Queued #%s", "wsQueue.empty": "No workspace available",
			"wsQueue.openQueue": "Open task queue",
			"envRow.title": "Task queue", "envRow.bound": "%s bound to this session", "envRow.unbound": "Not bound to this session",
			"envRow.queuePulse": "%s queued", "envRow.peak": "Peak", "envRow.offpeak": "Off-peak",
			"envRow.off": "Off-peak mode off", "envRow.paused": " · paused", "envRow.openHint": "Open task queue",
			"tasks.workspace": "Workspace", "tasks.workspaceAuto": "Auto (session workspace / only workspace)",
			"tasks.workspaceHint": "New-session tasks can select an explicit target workspace; workspaces sharing a directory or name are never guessed.",
			"tasks.workspaceUnbound": "No workspace binding",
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
			// v0.23.0: peak-hour leading notice (configurable text; off-peak enabled + peak + before user message)
			peakNoticeTitle: "Peak-hour leading notice",
			peakNoticeHint: "When off-peak mode is on and it is peak hours, insert a notice before the user message reaches the model; empty = do not send.",
			peakNoticeLabel: "Notice text",
			peakNoticePlaceholder: "Empty = do not send. Placeholder: {steps} (off-peak step budget N, default 10)",
			peakNoticeDetail: "Triggers: off-peak mode on + peak + actually delivered to the model; exempt sessions / Send now still trigger; off-peak mode off disables it. {steps} currently resolves to %s steps.",
			peakNoticeSave: "Save notice",
			peakNoticeClear: "Clear",
			peakNoticeSaved: "✓ Notice saved (applies next peak)",
			atPickerPlaceholder: "Pick a dispatch time",
			atPickerPickDate: "Pick a date, then the hour/minute wheels open automatically",
			atPickerConfirm: "OK",
			atPickerCancel: "Cancel",
			renameHintTitle: "Trailing rename hint",
			renameHintOn: "On (first dispatch of a task-created session)",
			renameHintOff: "Off (default, append nothing)",
			renameHintAria: "Trailing rename-hint switch: on = append the rename hint only to the first dispatch of a session created by a task (enqueue-time new/confirmed, dedicated sessions, first new_once/new_each); off (default) = never append",
			renameHintHint: "Off by default: dispatched messages do not append the global suffix (the \"update the session title from current content\" hint). When on, it is appended only to the first dispatch of a task-created session (enqueue-time new/confirmed sessions, dedicated sessions, first new_once/new_each dispatch). Existing user sessions and later dispatches/repeats in the same session are not affected. Global/type-level suffixes are governed by this switch; a per-task suffix override (written when the task is created) takes precedence and is always dispatched.",
			// v0.19.x (#423 §4.2): immediate queue ack (zero model / zero token, self-drawn toast)
			"ack.queuedTitle": "Queued #%s · %s",
			"ack.queuedTitleNoId": "Queued · %s",
			"ack.queuedWhenOffpeak": "dispatches off-peak",
			"ack.queuedWhenAt": "dispatches at the scheduled time",
			"ack.queuedWhenRestart": "dispatches after restart",
			"ack.queuedDetail": "Saved — not a send failure; it will dispatch automatically, no reply is coming here",
			"ack.enqueueFailedTitle": "Queue failed · sent normally (peak pricing)",
			"ack.enqueueFailedDetail": "Reason: %s; sent as a normal message, wait for the reply",
			"ack.capabilityFailedTitle": "Off-peak status unavailable · sent normally",
			"ack.capabilityFailedDetail": "Reason: %s; could not confirm whether it was queued, sent as a normal message — watch for a reply",
			"ack.attachFailedTitle": "Attachment not queued · sent normally (peak pricing)",
			"ack.attachFailedDetail": "Reason: %s; sent as a normal message, wait for the reply",
			"ack.attachReasonSerialize": "image serialization failed",
			"ack.attachReasonNonImage": "non-image attachment (files cannot be queued)",
			"ack.attachReasonNoSerialize": "host does not support attachment serialization",
			"ack.attachReasonPromptLayer": "this entry does not support queued attachments",
			"ack.capabilityUnavailable": "off-peak capability unavailable",
			"ack.capabilityStatusUnavailable": "failed to read off-peak status",
			"ack.sendFailedTitle": "Send failed",
			"ack.sendFailedDetail": "Reason: %s; message not sent, please retry",
			"ack.unknownReason": "unknown error",
			"ack.closeLabel": "Dismiss",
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
			// v0.18.1（附件支持增强）：拖拽落区高亮
			".dsh-tq-attach-drop{position:relative;border-radius:10px;transition:box-shadow .15s}",
			".dsh-tq-attach-drop[data-drag=\"on\"]{box-shadow:0 0 0 2px var(--lp-accent,#4176e6), inset 0 0 0 9999px rgba(65,118,230,.06)}",
			".dsh-tq-attach-drop[data-drag=\"on\"]:after{content:attr(data-drop-text);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border-radius:10px;background:rgba(65,118,230,.10);color:var(--dsw-alias-label-primary);font-size:13px;pointer-events:none}",
			// v0.19.x（#423 §4.2 入队明确反馈）：对话内即时 ack toast（自绘 DOM；0.2.2/0.3.0 同稳、零模型）
			".dsh-tq-ack{position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:3000;display:none;align-items:flex-start;gap:9px;max-width:min(560px,calc(100vw - 24px));box-sizing:border-box;background:rgba(17,23,34,.96);color:#eef2f8;border:1px solid rgba(255,255,255,.14);border-left:4px solid #34d399;border-radius:12px;padding:10px 12px;box-shadow:0 10px 34px rgba(0,0,0,.32);font-size:13px;line-height:1.5;text-align:left}",
			".dsh-tq-ack[data-tone=\"warn\"]{border-left-color:#f59e0b}",
			".dsh-tq-ack[data-tone=\"err\"]{border-left-color:#ef4444}",
			".dsh-tq-ack-icon{flex:none;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;background:#34d399;color:#052e1b;margin-top:1px}",
			".dsh-tq-ack[data-tone=\"warn\"] .dsh-tq-ack-icon{background:#f59e0b;color:#3b2200}",
			".dsh-tq-ack[data-tone=\"err\"] .dsh-tq-ack-icon{background:#ef4444;color:#fff}",
			".dsh-tq-ack-body{flex:1 1 auto;min-width:0}",
			".dsh-tq-ack-title{font-weight:700;font-size:13px;line-height:19px;word-break:break-word}",
			".dsh-tq-ack-detail{font-size:12px;line-height:17px;color:#cbd5e1;margin-top:2px;word-break:break-word}",
			".dsh-tq-ack-close{flex:none;border:0;background:transparent;color:#94a3b8;font-size:16px;line-height:1;cursor:pointer;padding:2px 4px;margin:-2px -2px 0 0;border-radius:6px}",
			".dsh-tq-ack-close:hover{color:#fff;background:rgba(255,255,255,.10)}",
			".dsh-tq-ack-close:focus-visible{outline:2px solid #7aaaff;outline-offset:1px}",
			"@media (max-width:480px){.dsh-tq-ack{top:56px;left:8px;right:8px;transform:none;max-width:none;padding:8px 10px;gap:7px}.dsh-tq-ack-title{font-size:12.5px;line-height:18px}.dsh-tq-ack-detail{font-size:11.5px;line-height:16px}}",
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
			var store = createSnapshotStore({ status: "loading", loaded: false, enabled: false, peak: false, windowSource: "", peakSource: "", debug: "auto", exempt: {}, pause: true, pauseManual: null, pauseExempt: {}, paused: { count: 0, sessions: [] }, pauseInstalled: true, autoPeakPause: true, stepBudgetEnabled: false, stepBudgetSteps: 10, stepBudget: { active: [], pending: [], installed: true, degradedReason: null }, ui: { sidebarEntry: false } });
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
					// v0.20.1 错峰步数宽限（与自动暂停互不依赖）：mode.get 的配置 + stepBudget 摘要
					stepBudgetEnabled: value.stepBudgetEnabled === true,
					stepBudgetSteps: (function () { var n = Number(value.stepBudgetSteps); return Number.isInteger(n) && n >= 1 && n <= 50 ? n : 10; })(),
					stepBudget: (value.stepBudget && typeof value.stepBudget === "object") ? {
						active: Array.isArray(value.stepBudget.active) ? value.stepBudget.active : [],
						pending: Array.isArray(value.stepBudget.pending) ? value.stepBudget.pending : [],
						installed: value.stepBudget.installed !== false,
						degradedReason: value.stepBudget.degradedReason ? String(value.stepBudget.degradedReason) : null
					} : { active: [], pending: [], installed: true, degradedReason: null },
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
					store.set({ status: "error", loaded: true, enabled: false, peak: false, windowSource: "", peakSource: "", debug: "auto", exempt: {}, pause: true, pauseManual: null, pauseExempt: {}, paused: { count: 0, sessions: [] }, pauseInstalled: true, autoPeakPause: true, stepBudgetEnabled: false, stepBudgetSteps: 10, stepBudget: { active: [], pending: [], installed: true, degradedReason: null }, costTier: null, ui: { sidebarEntry: false } });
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
				// v0.20.1 错峰步数宽限（与 pause 互不依赖；收窄写：只带对应键，不动其它字段）
				setStepBudgetEnabled: function (v) {
					return call("mode.set", { stepBudgetEnabled: v === true }).then(function (res) { return setter("mode.set", null, res); });
				},
				setStepBudgetSteps: function (n) {
					return call("mode.set", { stepBudgetSteps: n }).then(function (res) { return setter("mode.set", null, res); });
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
		// v0.19.x（#423 §4.2）：sendSession 入队失败回退 origSend 时登记 session ⇒ prompt 层不再二次拦截
		//   （避免 add 被发两次与双份失败 ack；回退结束即删除）。
		var fallbackSessions = new WeakSet();
		var fallbackIds = new Set();
		function markFallback(session) {
			try { if (session) fallbackSessions.add(session); } catch (e) { /* ignore */ }
			try { var sid = session && (session.sessionId || session.id); if (sid) fallbackIds.add(String(sid)); } catch (e2) { /* ignore */ }
		}
		function unmarkFallback(session) {
			try { if (session) fallbackSessions.delete(session); } catch (e) { /* ignore */ }
			try { var sid = session && (session.sessionId || session.id); if (sid) fallbackIds.delete(String(sid)); } catch (e2) { /* ignore */ }
		}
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
		// ---------- v0.19.x（#423 §4.2 入队明确反馈）：零模型/零 token 的自绘 ack ----------
		// 目标：发送后立刻让用户知道「已入队 / 入队失败已转普通发送 / 发送失败」；不依赖宿主 Toast primitives
		//   （0.2.2 与 0.3.0 两代都稳、不新增跨包契约），只改客户端 DOM + 注入样式。
		//   成功=绿（已入队 #N · 何时派发），失败=琥珀（入队失败，已按正常发送）/ 红（发送失败），标题与颜色都可区分。
		var ackT = null; // apply 里绑定 ctx.locale.bind(NS)；未绑定（离线 harness）时回落 zh 词典
		var ackState = { key: "", at: 0, timer: null };
		var ACK_DEDUPE_MS = 1500;
		function ackStr(key, a, b) {
			var s = "";
			try { if (typeof ackT === "function") s = ackT(key); } catch (e) { s = ""; }
			if (!s || s === key) { try { s = zh[key] || key; } catch (e2) { s = key; } }
			if (a !== undefined && a !== null) { s = s.replace("%s", String(a)); if (b !== undefined && b !== null) s = s.replace("%s", String(b)); }
			return s;
		}
		function ackReason(err) {
			try {
				if (!err) return ackStr("ack.unknownReason");
				var msg = typeof err === "string" ? err : (err.message || err.code || "");
				msg = String(msg || "").replace(/\s+/g, " ").trim();
				// 不把凭据/令牌写进用户可见 ack（error.message 一般不含；再兜一层）
				msg = msg.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer ***")
					.replace(/\bsk-[A-Za-z0-9_\-]{8,}\b/g, "sk-***")
					.replace(/((?:token|api[_-]?key|authorization|password|secret)\s*[:=]\s*)[^\s,;"']+/gi, "$1***");
				return msg ? msg.slice(0, 120) : ackStr("ack.unknownReason");
			} catch (e) { return ackStr("ack.unknownReason"); }
		}
		/** 上次已知状态是否处于「开 + 高峰」——只在此时 mode.get 偶发失败才提示状态不可用，避免非高峰误报 */
		function lastKnownInterceptOn(ctl) {
			try {
				var st = ctl && ctl.store && typeof ctl.store.getSnapshot === "function" ? ctl.store.getSnapshot() : null;
				return !!(st && st.enabled === true && st.peak === true);
			} catch (e) { return false; }
		}
		function ensureAckEl() {
			try {
				if (typeof document === "undefined" || !document.body) return null;
				var el = document.getElementById("dsh-taskqueue-ack");
				if (el) return el;
				el = document.createElement("div");
				el.id = "dsh-taskqueue-ack";
				el.className = "dsh-tq-ack";
				el.setAttribute("data-tq-ack", "ok");
				el.setAttribute("data-tone", "ok");
				el.setAttribute("role", "status");
				el.setAttribute("aria-live", "polite");
				el.setAttribute("aria-atomic", "true");
				var icon = document.createElement("span");
				icon.className = "dsh-tq-ack-icon";
				icon.setAttribute("aria-hidden", "true");
				var bodyEl = document.createElement("div");
				bodyEl.className = "dsh-tq-ack-body";
				var titleEl = document.createElement("div");
				titleEl.className = "dsh-tq-ack-title";
				var detailEl = document.createElement("div");
				detailEl.className = "dsh-tq-ack-detail";
				bodyEl.appendChild(titleEl);
				bodyEl.appendChild(detailEl);
				var closeBtn = document.createElement("button");
				closeBtn.type = "button";
				closeBtn.className = "dsh-tq-ack-close";
				closeBtn.setAttribute("aria-label", ackStr("ack.closeLabel"));
				closeBtn.textContent = "×";
				closeBtn.addEventListener("click", function () { hideAck(); });
				el.appendChild(icon);
				el.appendChild(bodyEl);
				el.appendChild(closeBtn);
				(document.body || document.documentElement).appendChild(el);
				return el;
			} catch (e) { return null; }
		}
		function hideAck() {
			try {
				if (ackState.timer) { clearTimeout(ackState.timer); ackState.timer = null; }
				var el = document.getElementById("dsh-taskqueue-ack");
				if (el) el.style.display = "none";
				ackState.key = "";
			} catch (e) { /* ignore */ }
		}
		/**
		 * @param {"ok"|"warn"|"err"} tone 成功/回退/发送失败（颜色 + 图标 + role 同时区分）
		 * @param {string} title 标题（必须以「已入队 / 入队失败 / 发送失败」等结论词开头）
		 * @param {string} detail 副行（原因/后续动作）
		 * @param {{ms?:number,taskId?:number}} [opts]
		 */
		function showAck(tone, title, detail, opts) {
			try {
				var t = tone === "warn" || tone === "err" ? tone : "ok";
				var key = t + "|" + title + "|" + (detail || "");
				var now = Date.now();
				if (ackState.key === key && now - ackState.at < ACK_DEDUPE_MS) return;
				ackState.key = key;
				ackState.at = now;
				// 先落诊断镜像（无 DOM 的离线 harness 也能读 lastAck 判据），再管 DOM 展示
				try { debugState.lastAck = { tone: t, title: title, detail: detail || "", at: now, taskId: (opts && opts.taskId) !== undefined ? opts.taskId : null }; } catch (e2) { /* ignore */ }
				var el = ensureAckEl();
				if (!el) return;
				el.setAttribute("data-tone", t);
				el.setAttribute("data-tq-ack", t);
				el.setAttribute("role", t === "ok" ? "status" : "alert");
				el.setAttribute("aria-live", t === "ok" ? "polite" : "assertive");
				var icon = el.querySelector(".dsh-tq-ack-icon");
				if (icon) icon.textContent = t === "ok" ? "✓" : t === "warn" ? "!" : "✕";
				var titleEl = el.querySelector(".dsh-tq-ack-title");
				if (titleEl) titleEl.textContent = title;
				var detailEl = el.querySelector(".dsh-tq-ack-detail");
				if (detailEl) { detailEl.textContent = detail || ""; detailEl.style.display = detail ? "" : "none"; }
				el.style.display = "flex";
				if (ackState.timer) clearTimeout(ackState.timer);
				ackState.timer = setTimeout(function () { hideAck(); }, (opts && opts.ms) || (t === "ok" ? 8000 : 12000));
			} catch (e) { /* ack 失败绝不影响发送 */ }
		}
		function ackQueued(value) {
			var id = value && value.id;
			var whenRaw = String((value && value.when) || "");
			var whenShort = /低谷/.test(whenRaw) ? ackStr("ack.queuedWhenOffpeak")
				: /重启/.test(whenRaw) ? ackStr("ack.queuedWhenRestart")
					: /于 |定时/.test(whenRaw) ? ackStr("ack.queuedWhenAt")
						: ackStr("ack.queuedWhenOffpeak");
			var title = (id === undefined || id === null)
				? ackStr("ack.queuedTitleNoId", whenShort)
				: ackStr("ack.queuedTitle", id, whenShort);
			showAck("ok", title, ackStr("ack.queuedDetail"), { ms: 8000, taskId: id });
		}
		function ackEnqueueFailed(reason) {
			showAck("warn", ackStr("ack.enqueueFailedTitle"), ackStr("ack.enqueueFailedDetail", reason || ackStr("ack.unknownReason")), { ms: 12000 });
		}
		function ackCapabilityFailed(reason) {
			showAck("warn", ackStr("ack.capabilityFailedTitle"), ackStr("ack.capabilityFailedDetail", reason || ackStr("ack.capabilityStatusUnavailable")), { ms: 12000 });
		}
		function ackAttachFailed(reason) {
			showAck("warn", ackStr("ack.attachFailedTitle"), ackStr("ack.attachFailedDetail", reason || ackStr("ack.attachReasonSerialize")), { ms: 12000 });
		}
		function ackSendFailed(reason) {
			showAck("err", ackStr("ack.sendFailedTitle"), ackStr("ack.sendFailedDetail", reason || ackStr("ack.unknownReason")), { ms: 12000 });
		}
		/** 回退正常发送前的统一失败 ack（按失败类型选标题/原因，不静默） */
		function notifyFallback(fb) {
			if (!fb) return;
			if (fb.kind === "attach") ackAttachFailed(fb.reason);
			else if (fb.kind === "capability") ackCapabilityFailed(fb.reason);
			else ackEnqueueFailed(fb.reason);
		}
		function attachSkipReason(why) {
			if (why === "non-image") return ackStr("ack.attachReasonNonImage");
			if (why === "no-serialize") return ackStr("ack.attachReasonNoSerialize");
			return ackStr("ack.attachReasonSerialize");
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
					// v0.19.x（#423 §4.2）：sendSession 入队失败回退 origSend 期间跳过拦截（防二次 add / 重复 ack）
					try {
						var fbSid = this && (this.sessionId || this.id);
						if (fallbackSessions.has(this) || (fbSid && fallbackIds.has(String(fbSid)))) return origPrompt.call(this, content, mode, signal, requestId);
					} catch (e0) { /* ignore */ }
					var ctl = this[CTL_KEY];
					var fallbackReason = null; // {kind:"enqueue"|"capability"|"attach", reason}
					var attemptIntercept = false; // 是否确实进入入队尝试（决定 catch 时是否报“入队失败”，避免非高峰误报）
					try {
						// 只拦截: 开关开 + 高峰 + 纯文本 (无图片) + 非空 + 本会话未豁免
						if (ctl) {
							var status = null;
							try { status = await ctl.getStatus(); } catch (eS) { status = null; }
							if (!status) {
								// v0.19.x：状态读不到时只有「上次已知为开+高峰」才提示中性“错峰状态不可用”；否则静默透传（不误报）
								if (lastKnownInterceptOn(ctl)) fallbackReason = { kind: "capability", reason: ackStr("ack.capabilityStatusUnavailable") };
							} else if (status.enabled === true && status.peak === true) {
								var parts = Array.isArray(content) ? content : [];
								// v0.18.0：任何非文本块（image/file）都不进"纯文本入队"，原样放行给宿主（避免附件被静默丢弃）
								var hasAttachment = parts.some(function (p) { return p && p.type !== "text"; });
								var text = parts.filter(function (p) { return p && p.type === "text" && typeof p.text === "string"; })
									.map(function (p) { return p.text; }).join("").trim();
								var sessionId = this && (this.sessionId || this.id);
								if (hasAttachment) {
									// v0.19.x：附件不能经 prompt 层入队 ⇒ 明确告知已按正常发送（不静默）
									fallbackReason = { kind: "attach", reason: ackStr("ack.attachReasonPromptLayer") };
								} else if (text !== "" && sessionId) {
									// v0.8.0: 豁免会话 (服务端持久化 exempt map) 高峰照常发送
									var exempt = !!(status.exempt && status.exempt[sessionId] === true);
									if (!exempt) {
										attemptIntercept = true;
										var res = await ctl.addTask(text, sessionId);
										if (res && res.ok) {
											// engaged = 服务端把该 blank 会话转正了 (发了确认 turn, 防 GUI 复用新会话导致串台)
											diag(ctl, "hit.queued", { sessionId: sessionId, chars: text.length, debug: status.debug, taskId: res.value && res.value.id, engaged: !!(res.value && res.value.engaged) });
											// v0.19.x：入队成功立即 ack（零模型；C1 后无确认回复时这是即时反馈）
											ackQueued(res.value);
											// 模拟 prompt 成功 (composer 清空输入框; 队列横幅由服务端注入, 消息不进 LLM)
											return { ok: true, value: { accepted: true } };
										}
										diag(ctl, "hit.add-failed", { sessionId: sessionId, error: (res && res.error) || null });
										fallbackReason = { kind: "enqueue", reason: ackReason(res && res.error) };
										// 入队失败 → 不静默吞消息, 回退正常发送（先给明确失败 ack）
									}
								}
							}
						}
					} catch (e) {
						diag(ctl, "hit.error", { error: String((e && e.message) || e) });
						if (attemptIntercept) fallbackReason = fallbackReason || { kind: "enqueue", reason: ackReason(e) };
					}
					if (fallbackReason) notifyFallback(fallbackReason);
					try {
						return await origPrompt.call(this, content, mode, signal, requestId);
					} catch (e) {
						ackSendFailed(ackReason(e));
						throw e;
					}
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
					var fallbackReason = null; // {kind:"enqueue"|"capability"|"attach", reason}
					var attemptIntercept = false; // 是否确实进入入队尝试（决定 catch 时是否报“入队失败”，避免非高峰误报）
					try {
						var ids = Array.isArray(imageIds) ? imageIds : [];
						var body = typeof text === "string" ? text.trim() : "";
						if (body !== "") {
							if (ctl) {
								var status = null;
								try { status = await ctl.getStatus(); } catch (eS) { status = null; }
								if (!status) {
									// v0.19.x：状态读不到时只有「上次已知为开+高峰」才提示中性“错峰状态不可用”；否则静默透传（不误报）
									if (lastKnownInterceptOn(ctl)) fallbackReason = { kind: "capability", reason: ackStr("ack.capabilityStatusUnavailable") };
								} else if (status.enabled === true && status.peak === true) {
									var sessionId = session && (session.sessionId || session.id);
									var exempt = !!(status.exempt && sessionId && status.exempt[sessionId] === true);
									if (sessionId && !exempt) {
										attemptIntercept = true;
										// v0.18.0（任务队列附件支持）：带附件也入队（仅图片；文件回执无法跨消息持久化 ⇒ 原样直发）
										var attachParts = [];
										var attachSkip = "";
										if (ids.length) {
											try {
												if (typeof this.serializeDraftAttachments !== "function") attachSkip = "no-serialize";
												else {
													var ser = await this.serializeDraftAttachments(ids);
													var parts = ser && Array.isArray(ser.attachments) ? ser.attachments : (Array.isArray(ser) ? ser : null);
													if (!parts) attachSkip = "bad-parts";
													else if (parts.some(function (p) { return !p || p.type !== "image" || typeof p.data !== "string" || !p.data; })) attachSkip = "non-image";
													else attachParts = parts.map(function (p) { return { type: "image", mediaType: p.mediaType, data: p.data, name: p.name }; });
												}
											} catch (e) { attachSkip = "serialize-failed"; }
										}
										if (!ids.length || attachSkip === "") {
											var payload = { content: body, sessionId: sessionId };
											if (attachParts.length) payload.attachments = attachParts;
											var res = await ctl.addTaskEx(payload);
											if (res && res.ok) {
												diag(ctl, "hit.queued", {
													sessionId: sessionId, chars: body.length, debug: status.debug,
													attachments: attachParts.length,
													taskId: res.value && res.value.id, engaged: !!(res.value && res.value.engaged),
													via: ids.length ? "sendSession-attachments" : "sendSession" // v0.8.5: 未建本地 echo (无幽灵消息)
												});
												// v0.19.x（#423 §4.2）：入队成功立即 ack（零模型；C1 后无确认回复时这是唯一即时反馈）
												ackQueued(res.value);
												return { kind: "success" }; // 官方 composer 只判 kind
											}
											diag(ctl, "hit.add-failed", { sessionId: sessionId, via: "sendSession", attachments: attachParts.length, error: (res && res.error) || null });
											fallbackReason = { kind: "enqueue", reason: ackReason(res && res.error) };
										} else {
											diag(ctl, "hit.attach-pass-through", { sessionId: sessionId, why: attachSkip, count: ids.length });
											// v0.19.x：附件不能入队 ⇒ 明确告知已按正常发送（不静默）
											fallbackReason = { kind: "attach", reason: attachSkipReason(attachSkip) };
										}
									}
								}
							}
						}
					} catch (e) {
						diag(ctl, "hit.error", { via: "sendSession", error: String((e && e.message) || e) });
						if (attemptIntercept) fallbackReason = fallbackReason || { kind: "enqueue", reason: ackReason(e) };
					}
					if (fallbackReason) notifyFallback(fallbackReason);
					// 回退正常发送：登记 session 让 prompt 层跳过二次拦截；origSend 失败则明确报发送失败再抛回宿主
					markFallback(session);
					try {
						return await origSend.call(this, session, text, imageIds, mode, signal, accept);
					} catch (e) {
						ackSendFailed(ackReason(e));
						throw e;
					} finally {
						unmarkFallback(session);
					}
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
			// v0.20.1 错峰步数宽限（与自动暂停互不依赖；始终可编辑，不再随 pause 关置灰/禁用）
			var stepBudgetBusy = React.useRef(false);
			var [stepBudgetFlash, setStepBudgetFlash] = React.useState(false);
			var stepBusy = React.useRef(false);
			var stepFocus = React.useRef(false);
			var [stepInput, setStepInput] = React.useState("10");
			var [stepErr, setStepErr] = React.useState("");
			var [stepFlash, setStepFlash] = React.useState(false);
			React.useEffect(function () {
				if (!stepFocus.current) setStepInput(String(state.stepBudgetSteps == null ? 10 : state.stepBudgetSteps));
			}, [state.stepBudgetSteps]);
			// ★批四: 派发文案（开头/结尾）本地编辑态；进入卡时从服务端 config.get 回填
			var [tpl, setTpl] = React.useState({ loaded: false, busy: false, prefix: "", suffix: "", defaults: null, limits: null, error: "", warnings: [], flash: false,
				// v0.16.0: 三类模板 + 全局派发默认模型（null = 跟随宿主）
				templates: { offpeak: { prefix: "", suffix: "" }, at: { prefix: "", suffix: "" }, restart: { prefix: "", suffix: "" } },
				// v0.16.7（任务 #400）：尾部重命名提示策略（off 默认 / newSessionFirst 仅新建会话第一条）
				renameHintPolicy: "off", renameHintBusy: false, renameHintFlash: false, renameHintError: "",
				// v0.23.0：高峰期前置提示（默认空 = 不发送）
				peakNotice: "", peakNoticeDefault: "", peakNoticeMax: 2000, peakNoticeBusy: false, peakNoticeFlash: false, peakNoticeError: "",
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
								peakNotice: typeof s.peakNotice === "string" ? s.peakNotice : "",
								peakNoticeDefault: typeof res.value.peakNoticeDefault === "string" ? res.value.peakNoticeDefault : "",
								peakNoticeMax: res.value.peakNoticeLimits && Number.isFinite(Number(res.value.peakNoticeLimits.max)) ? Number(res.value.peakNoticeLimits.max) : 2000,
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
			// v0.23.0：高峰期前置提示（独立保存；留空 = 不发送）
			function onPeakNoticeChange(value) {
				setTpl(function (prev) { var n = Object.assign({}, prev); n.peakNotice = String(value == null ? "" : value); n.peakNoticeFlash = false; n.peakNoticeError = ""; return n; });
			}
			function savePeakNotice() {
				if (tpl.peakNoticeBusy || typeof props.setDispatchConfig !== "function") return;
				setTpl(function (prev) { return Object.assign({}, prev, { peakNoticeBusy: true, peakNoticeError: "", peakNoticeFlash: false }); });
				props.setDispatchConfig({ peakNotice: tpl.peakNotice }).then(function (res) {
					if (res && res.ok && res.value) {
						var s = (res.value && res.value.settings) || {};
						setTpl(function (prev) { return Object.assign({}, prev, { peakNoticeBusy: false, peakNoticeFlash: true, peakNotice: typeof s.peakNotice === "string" ? s.peakNotice : prev.peakNotice, peakNoticeError: "" }); });
					} else {
						setTpl(function (prev) { return Object.assign({}, prev, { peakNoticeBusy: false, peakNoticeError: t("tplSaveFailed") + ": " + String((res && res.error && res.error.message) || "unknown") }); });
					}
				}, function (err) { setTpl(function (prev) { return Object.assign({}, prev, { peakNoticeBusy: false, peakNoticeError: t("tplSaveFailed") + ": " + String((err && err.message) || err) }); }); });
			}
			function clearPeakNotice() {
				setTpl(function (prev) { return Object.assign({}, prev, { peakNotice: "", peakNoticeFlash: false, peakNoticeError: "" }); });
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
				props.setDispatchConfig({ prefix: tpl.prefix, suffix: tpl.suffix, templates: tpl.templates, peakNotice: tpl.peakNotice }).then(function (res) {
					if (res && res.ok && res.value) {
						var s = (res.value && res.value.settings) || {};
						var tmpl2 = s.templates && typeof s.templates === "object" ? s.templates : {};
						var nt = function (v) { var o = v && typeof v === "object" ? v : {}; return { prefix: typeof o.prefix === "string" ? o.prefix : "", suffix: typeof o.suffix === "string" ? o.suffix : "" }; };
						setTpl(function (prev) { return Object.assign({}, prev, { busy: false, flash: true, prefix: typeof s.prefix === "string" ? s.prefix : prev.prefix, suffix: typeof s.suffix === "string" ? s.suffix : prev.suffix, templates: { offpeak: nt(tmpl2.offpeak), at: nt(tmpl2.at), restart: nt(tmpl2.restart) }, peakNotice: typeof s.peakNotice === "string" ? s.peakNotice : prev.peakNotice, warnings: Array.isArray(res.value.warnings) ? res.value.warnings : [], error: "" }); });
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
			function toggleStepBudget() {
				if (stepBudgetBusy.current || typeof props.setStepBudgetEnabled !== "function") return;
				stepBudgetBusy.current = true;
				// 同 togglePause 纪律: 先现读服务端真值再取反；与 pause 互不依赖，只窄写 stepBudgetEnabled
				var fresh = typeof props.refreshStatus === "function" ? props.refreshStatus() : Promise.resolve(null);
				fresh.then(function (v) {
					var cur = v && typeof v.stepBudgetEnabled === "boolean" ? v.stepBudgetEnabled : null;
					if (cur === null) { stepBudgetBusy.current = false; return null; }
					return props.setStepBudgetEnabled(cur !== true).then(function () {
						stepBudgetBusy.current = false;
						setStepBudgetFlash(true);
						setTimeout(function () { setStepBudgetFlash(false); }, 1200);
					}, function () { stepBudgetBusy.current = false; });
				}, function () { stepBudgetBusy.current = false; });
			}
			function commitStepInput() {
				if (stepBusy.current) return;
				var raw = String(stepInput == null ? "" : stepInput).trim();
				var n = Number(raw);
				var cur = state.stepBudgetSteps == null ? 10 : state.stepBudgetSteps;
				if (raw === "" || !isFinite(n) || Math.floor(n) !== n) {
					setStepErr(t("stepBudget.stepsInvalid"));
					setStepInput(String(cur));
					return;
				}
				n = Math.max(1, Math.min(50, n));
				setStepErr("");
				if (n === cur) { setStepInput(String(cur)); return; }
				if (typeof props.setStepBudgetSteps !== "function") return;
				stepBusy.current = true;
				props.setStepBudgetSteps(n).then(function (res) {
					stepBusy.current = false;
					if (res && res.ok) {
						setStepInput(String(n));
						setStepFlash(true);
						setTimeout(function () { setStepFlash(false); }, 1200);
					} else {
						setStepInput(String(cur));
						setStepErr(t("stepBudget.stepsSaveFailed") + (res && res.error && res.error.message ? "：" + String(res.error.message) : ""));
					}
				}, function (err) {
					stepBusy.current = false;
					setStepInput(String(cur));
					setStepErr(t("stepBudget.stepsSaveFailed") + (err && err.message ? "：" + String(err.message) : ""));
				});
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
			// v5（2026-12-11 插件 UI 重设计 P2）：设置卡拆为 错峰 / 文案 / 高级 3 Tab，行式化。
			//   · 插件详情页 plugins.bundle.config：用卡内 3 Tab；
			//   · 左栏「任务队列」页：由 PanelPage 页面级 4 Tab 分发，传 cardTab 固定当前区（不套第二层 Tab）。
			//   · Tab 记忆存 localStorage（dsh-pp-tab:taskqueue:card）。
			var settingsTabState = React.useState(function () {
				try { return localStorage.getItem("dsh-pp-tab:taskqueue:card") || "offpeak"; } catch (e) { return "offpeak"; }
			});
			var settingsTab = props.cardTab || settingsTabState[0];
			function switchSettingsTab(k) {
				settingsTabState[1](k);
				try { localStorage.setItem("dsh-pp-tab:taskqueue:card", k); } catch (e) { /* 忽略 */ }
			}
			function settingsTabPanel(key, children) {
				return settingsTab === key ? React.createElement("div", { className: "cfg-tabpanel", key: key, "data-tab": key }, children) : null;
			}
			// 3 处「已保存」闪烁合并为 1 处状态行；仍标出是哪个开关保存成功。
			var savedWhich = flash ? t("modeOn") : (pauseFlash ? t("pauseLabel") : (autoPeakFlash ? t("autoPeakLabel") : (stepBudgetFlash ? t("stepBudget.switchLabel") : (stepFlash ? t("stepBudget.stepsLabel") : ""))));
			// ---- 错峰 Tab：3 开关 + 时段口径 + 合并保存反馈 ----
			// v0.20.1 步数宽限状态：与「自动暂停」互不依赖（只开暂停=纯暂停；只开宽限=宽限；都开=宽限优先）
			var sb = (state.stepBudget && typeof state.stepBudget === "object") ? state.stepBudget : null;
			var sbActive = sb && Array.isArray(sb.active) ? sb.active.length : 0;
			var sbPending = sb && Array.isArray(sb.pending) ? sb.pending.length : 0;
			var sbInstalled = !sb || sb.installed !== false;
			var sbOn = state.stepBudgetEnabled === true;
			var sbSteps = state.stepBudgetSteps == null ? 10 : state.stepBudgetSteps;
			var sbTone = !sbInstalled ? "warn" : (sbOn ? "ok" : "muted");
			var sbStatus = !sbInstalled
				? (t("stepBudget.notInstalled") + (sb && sb.degradedReason ? " · " + String(sb.degradedReason) : ""))
				: !sbOn
					? (state.pause === false ? t("stepBudget.statusOffNoPause") : t("stepBudget.statusOff"))
					: (t("stepBudget.statusOn") + " · " + tqFmt(t("stepBudget.statusActive"), sbActive) + " · " + tqFmt(t("stepBudget.statusPending"), sbPending) + " · " + t("stepBudget.statusInstalled"));
			var offpeakSection = React.createElement("section", { className: "cfg-section", key: "offpeak", "data-section": "offpeak" }, [
				React.createElement("div", { className: "cfg-section-head", key: "h" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("offpeakTitle")),
					React.createElement("span", { className: "cfg-section-hint", key: "hint" }, t("offpeakHint"))
				]),
				React.createElement("div", { className: "cfg-group", key: "g" }, [
					React.createElement("div", { className: "cfg-row", key: "enabled" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("modeOn")),
							React.createElement("span", { className: "cfg-row-d dsh-tq-status", key: "d", "data-state": statusState }, statusText)
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("button", {
							type: "button",
							className: "cfg-switch",
							role: "switch",
							"aria-checked": state.enabled === true,
							"aria-label": t("ariaLabel"),
							"data-on": state.enabled === true ? "true" : "false",
							onClick: toggle
						}))
					]),
					React.createElement("div", { className: "cfg-row", key: "pause" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("pauseLabel") + "：" + (state.pauseManual === true ? t("autoManualOn") : state.pauseManual === false ? t("autoManualOff") : (state.pause !== false ? t("autoPeakOn") : t("autoOffpeakOff")))),
							React.createElement("span", { className: "cfg-row-d", key: "d", title: t("pauseShort") }, t("pauseShort"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("button", {
							type: "button",
							className: "cfg-switch",
							"data-tq": "pause-switch",
							role: "switch",
							"aria-checked": state.pause !== false,
							"aria-label": t("pauseAria"),
							"data-on": state.pause !== false ? "true" : "false",
							onClick: togglePause
						}))
					]),
					React.createElement("div", { className: "cfg-row", key: "autopeak" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("autoPeakLabel") + "：" + (state.autoPeakPause !== false ? t("autoPeakOn") : t("autoPeakOff"))),
							React.createElement("span", { className: "cfg-row-d", key: "d", title: t("autoPeakShort") }, t("autoPeakShort"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("button", {
							type: "button",
							className: "cfg-switch",
							"data-tq": "autopeak-switch",
							role: "switch",
							"aria-checked": state.autoPeakPause !== false,
							"aria-label": t("autoPeakAria"),
							"data-on": state.autoPeakPause !== false ? "true" : "false",
							onClick: toggleAutoPeak
						}))
					]),
					// v0.20.1 错峰步数宽限两行：开关 + 步数输入（始终可编辑；与自动暂停互不依赖）
					React.createElement("div", { className: "cfg-row", key: "stepbudget", "data-tq": "step-budget-row" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, tqFmt(t("stepBudget.label"), sbSteps)),
							React.createElement("span", { className: "cfg-row-d", key: "d", title: t("stepBudget.short") }, t("stepBudget.short"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("button", {
							type: "button",
							className: "cfg-switch",
							"data-tq": "step-budget-switch",
							role: "switch",
							"aria-checked": sbOn,
							"aria-label": tqFmt(t("stepBudget.label"), sbSteps),
							"data-on": sbOn ? "true" : "false",
							onClick: toggleStepBudget
						}))
					]),
					React.createElement("div", { className: "cfg-row", key: "stepsteps", "data-tq": "step-budget-steps-row" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("stepBudget.stepsLabel")),
							React.createElement("span", { className: "cfg-row-d", key: "d", title: t("stepBudget.stepsShort") }, t("stepBudget.stepsShort")),
							stepErr ? React.createElement("span", { className: "cfg-status", key: "err", "data-tone": "error", "data-tq": "step-budget-error" }, stepErr) : null
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, [
							React.createElement("input", {
								key: "in", type: "number", className: "cfg-input", "data-tq": "step-budget-steps",
								min: 1, max: 50, step: 1, inputMode: "numeric",
								"aria-label": t("stepBudget.stepsLabel"),
								value: stepInput,
								onFocus: function () { stepFocus.current = true; },
								onChange: function (ev) { setStepInput(String(ev.target.value)); if (stepErr) setStepErr(""); },
								onBlur: function () { stepFocus.current = false; commitStepInput(); },
								onKeyDown: function (ev) { if (ev.key === "Enter") { ev.preventDefault(); ev.target.blur(); } }
							}),
							React.createElement("span", { className: "cfg-hint", key: "u" }, t("stepBudget.stepsUnit"))
						])
					]),
					React.createElement("div", { className: "cfg-row", key: "stepdesc", "data-tq": "step-budget-desc-row" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("div", { className: "cfg-hint", key: "d1" }, tqFmt(tqFmt(t("stepBudget.desc1"), sbSteps), sbSteps)),
							React.createElement("div", { className: "cfg-hint", key: "d2" }, tqFmt(tqFmt(t("stepBudget.desc2"), sbSteps), sbSteps + 5)),
							React.createElement("div", { className: "cfg-hint", key: "d3" }, t("stepBudget.desc3"))
						])
					]),
					React.createElement("div", { className: "cfg-row", key: "stepstatus", "data-tq": "step-budget-status-row" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("stepBudget.statusLabel")),
							React.createElement("span", { className: "cfg-status", key: "s", "data-tone": sbTone, "data-tq": "step-budget-status" }, sbStatus)
						])
					]),
					(state.pause === false && sbOn && sbInstalled) ? React.createElement("div", { className: "cfg-row", key: "stepnote", "data-tq": "step-budget-pause-note-row" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("div", { className: "cfg-note", key: "n", "data-tq": "step-budget-pause-note" }, t("stepBudget.pauseOffNote"))
						])
					]) : null,
					// ★批4 ② T33 常显行：健康 ⇒ 「时段口径：正常 · …」；受限/未知 ⇒ 点名 + 「当前保守按高峰处理」
					React.createElement("div", {
						className: "cfg-row",
						key: "tier",
						"data-tq": "tier-mode",
						"data-state": tierState,
						"data-on": ctDegraded ? "true" : "false",
						"data-reason": tierReason || void 0
					}, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, tierText)
						])
					]),
					savedWhich ? React.createElement("div", { className: "cfg-row", key: "flash", "data-tq": "offpeak-flash" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-d", key: "d" }, savedWhich + " · " + t("saved"))
						])
					]) : null
				])
			]);
			// ---- 文案 Tab：派发文案（开头/结尾）+ 分类模板 3 折叠 + 末尾重命名提示 ----
			var typeFoldNodes = ["offpeak", "at", "restart"].map(function (type) {
				var cur = (tpl.templates && tpl.templates[type]) || { prefix: "", suffix: "" };
				return React.createElement("details", { className: "cfg-fold", key: "type-" + type, "data-tq": "type-tpl-" + type, "data-fold": "type-tpl-" + type }, [
					React.createElement("summary", { className: "cfg-row", key: "sum" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("tplType." + type)),
							React.createElement("span", { className: "cfg-row-d", key: "d", title: t("tplTypeHint") }, t("typeFoldHint"))
						])
					]),
					React.createElement("div", { className: "cfg-row", key: "prefix" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("tplPrefixLabel"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("textarea", {
							key: "ta", rows: 2, spellCheck: false, className: "cfg-textarea", "data-tq": "type-tpl-" + type + "-prefix",
							placeholder: tpl.prefix || (tpl.defaults && tpl.defaults.prefix) || "",
							value: cur.prefix,
							onChange: function (ev) { onTplTypeChange(type, "prefix", ev && ev.target ? ev.target.value : ""); }
						}))
					]),
					React.createElement("div", { className: "cfg-row", key: "suffix" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("tplSuffixLabel"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("textarea", {
							key: "ta", rows: 2, spellCheck: false, className: "cfg-textarea", "data-tq": "type-tpl-" + type + "-suffix",
							placeholder: tpl.suffix || (tpl.defaults && tpl.defaults.suffix) || "",
							value: cur.suffix,
							onChange: function (ev) { onTplTypeChange(type, "suffix", ev && ev.target ? ev.target.value : ""); }
						}))
					])
				]);
			});
			var tplPlaceholderFull = t("tplPlaceholderHint") + (tpl.limits ? ("（上限：开头 " + tpl.limits.prefix + " / 结尾 " + tpl.limits.suffix + " 字符）") : "");
			// v0.23.0：高峰期前置提示（独立一段；文案 Tab；默认空 = 不发送；占位符 {steps} 取错峰步数）
			var peakNoticeLen = typeof tpl.peakNotice === "string" ? tpl.peakNotice.length : 0;
			var peakNoticeMax = Number.isFinite(Number(tpl.peakNoticeMax)) && Number(tpl.peakNoticeMax) > 0 ? Number(tpl.peakNoticeMax) : 2000;
			var peakSection = React.createElement("section", { className: "cfg-section", key: "peak", "data-section": "peak" }, [
				React.createElement("div", { className: "cfg-section-head", key: "h" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("peakNoticeTitle")),
					React.createElement("span", { className: "cfg-section-hint", key: "hint" }, t("peakNoticeHint"))
				]),
				React.createElement("div", { className: "cfg-group", key: "g", "data-tq": "peak-notice-config" }, [
					React.createElement("div", { className: "cfg-row", key: "text" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("peakNoticeLabel")),
							React.createElement("span", { className: "cfg-row-d", key: "d", "data-tq": "peak-notice-count" }, peakNoticeLen + " / " + peakNoticeMax)
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("textarea", {
							key: "ta", rows: 4, spellCheck: false, className: "cfg-textarea", "data-tq": "peak-notice",
							maxLength: peakNoticeMax,
							placeholder: t("peakNoticePlaceholder"),
							value: tpl.loaded ? tpl.peakNotice : "",
							onChange: function (ev) { onPeakNoticeChange(ev && ev.target ? ev.target.value : ""); }
						}))
					]),
					React.createElement("div", { className: "cfg-row", key: "detail" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-d", key: "d", "data-tq": "peak-notice-detail" }, tqFmt(t("peakNoticeDetail"), sbSteps))
						])
					]),
					React.createElement("div", { className: "cfg-row", key: "actions" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("copyActionsRow"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c", style: { maxWidth: "none" } }, [
							React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "peak-notice-save", disabled: tpl.peakNoticeBusy || !tpl.loaded, onClick: savePeakNotice, key: "save" }, t("peakNoticeSave")),
							React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "peak-notice-clear", disabled: tpl.peakNoticeBusy || !tpl.loaded, onClick: clearPeakNotice, key: "clear" }, t("peakNoticeClear")),
							tpl.peakNoticeFlash ? React.createElement("span", { className: "cfg-status", "data-tq": "peak-notice-flash", "data-tone": "ok", key: "flash" }, t("peakNoticeSaved")) : null,
							tpl.peakNoticeError ? React.createElement("span", { className: "cfg-status", "data-tq": "peak-notice-error", "data-tone": "error", key: "err" }, tpl.peakNoticeError) : null
						])
					])
				])
			]);
			var copySection = React.createElement("section", { className: "cfg-section", key: "copy", "data-section": "copy" }, [
				React.createElement("div", { className: "cfg-section-head", key: "h" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("copyTitle")),
					React.createElement("span", { className: "cfg-section-hint", key: "hint" }, t("copyHint"))
				]),
				React.createElement("div", { className: "cfg-group", key: "g", "data-tq": "dispatch-template" }, [
					React.createElement("div", { className: "cfg-row", key: "prefix" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("tplPrefixLabel"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("textarea", {
							key: "ta", rows: 2, spellCheck: false, className: "cfg-textarea", "data-tq": "tpl-prefix",
							value: tpl.loaded ? tpl.prefix : "",
							placeholder: (tpl.defaults && tpl.defaults.prefix) || "",
							onChange: function (ev) { onTplChange("prefix", ev && ev.target ? ev.target.value : ""); }
						}))
					]),
					React.createElement("div", { className: "cfg-row", key: "suffix" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("tplSuffixLabel"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("textarea", {
							key: "ta", rows: 3, spellCheck: false, className: "cfg-textarea", "data-tq": "tpl-suffix",
							value: tpl.loaded ? tpl.suffix : "",
							placeholder: (tpl.defaults && tpl.defaults.suffix) || "",
							onChange: function (ev) { onTplChange("suffix", ev && ev.target ? ev.target.value : ""); }
						}))
					]),
					React.createElement("div", { className: "cfg-row", key: "hint" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("copyPlaceholderRow")),
							React.createElement("span", { className: "cfg-row-d", key: "d", title: tplPlaceholderFull }, tplPlaceholderFull)
						])
					]),
					React.createElement("div", { className: "cfg-row", key: "actions" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("copyActionsRow"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c", style: { maxWidth: "none" } }, [
							React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "tpl-save", disabled: tpl.busy || !tpl.loaded, onClick: saveTpl, key: "save" }, t("tplSave")),
							React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "tpl-reset", disabled: tpl.busy || !tpl.loaded, onClick: resetTpl, key: "reset" }, t("tplReset")),
							tpl.flash ? React.createElement("span", { className: "cfg-status", "data-tq": "tpl-flash", "data-tone": "ok", key: "flash" }, t("tplSaved")) : null,
							tpl.error ? React.createElement("span", { className: "cfg-status", "data-tq": "tpl-error", "data-tone": "error", key: "err" }, tpl.error) : null
						])
					]),
					(tpl.warnings && tpl.warnings.length) ? React.createElement("div", { className: "cfg-row", key: "warn" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, React.createElement("span", { className: "cfg-row-d", "data-tq": "tpl-warnings" }, tpl.warnings.join("；")))
					]) : null
				]),
				React.createElement("div", { className: "cfg-section-head", key: "h2" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("tplTypeTitle")),
					React.createElement("span", { className: "cfg-section-hint", key: "hint" }, t("tplTypeHint"))
				]),
				React.createElement("div", { className: "cfg-group", key: "types", "data-tq": "type-templates" }, typeFoldNodes.concat([
					React.createElement("div", { className: "cfg-row", key: "type-actions" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-d", key: "d" }, t("typeFoldHint"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "tpl-save", disabled: tpl.busy || !tpl.loaded, onClick: saveTpl, key: "save" }, t("tplSave")))
					])
				])),
				React.createElement("div", { className: "cfg-section-head", key: "h3" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("renameSectionTitle")),
					React.createElement("span", { className: "cfg-section-hint", key: "hint" }, t("renameHintHint"))
				]),
				React.createElement("div", { className: "cfg-group", key: "rename" }, [
					React.createElement("div", { className: "cfg-row", key: "switch", "data-tq": "rename-hint" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, tpl.renameHintPolicy === "newSessionFirst" ? t("renameHintOn") : t("renameHintOff")),
							React.createElement("span", { className: "cfg-row-d", key: "d", title: t("renameHintHint") }, t("renameHintHint"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, React.createElement("button", {
							type: "button",
							className: "cfg-switch",
							"data-tq": "rename-hint-switch",
							role: "switch",
							"aria-checked": tpl.renameHintPolicy === "newSessionFirst" ? "true" : "false",
							"aria-label": t("renameHintAria"),
							"data-on": tpl.renameHintPolicy === "newSessionFirst" ? "true" : "false",
							disabled: tpl.renameHintBusy === true || tpl.loaded !== true,
							onClick: toggleRenameHint
						}))
					]),
					tpl.renameHintFlash ? React.createElement("div", { className: "cfg-row", key: "flash" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, React.createElement("span", { className: "cfg-row-d", "data-tq": "rename-hint-flash" }, t("saved")))
					]) : null,
					tpl.renameHintError ? React.createElement("div", { className: "cfg-row", key: "err" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, React.createElement("span", { className: "cfg-status", "data-tq": "rename-hint-error", "data-tone": "error" }, tpl.renameHintError))
					]) : null
				])
			]);
			// ---- 高级 Tab：全局派发默认模型 + 页面入口 + 数据与边界说明 ----
			var hostDefaultText = (function () {
				var d = (cat && cat.value && cat.value.default) || tpl.hostDefault;
				if (!d || (!d.provider && !d.model)) return t("tasks.modelSource.none");
				return String(d.provider || "") + "/" + String(d.model || "") + (d.reasoningEffort ? " · " + d.reasoningEffort : "");
			})();
			var advancedSection = React.createElement("section", { className: "cfg-section", key: "adv", "data-section": "adv" }, [
				React.createElement("div", { className: "cfg-section-head", key: "h" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("modelTitle")),
					React.createElement("span", { className: "cfg-section-hint", key: "hint" }, t("modelFollowHostHint"))
				]),
				React.createElement("div", { className: "cfg-group", key: "model", "data-tq": "dispatch-model" }, [
					React.createElement("div", { className: "cfg-row", key: "host" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("modelHostRow")),
							React.createElement("span", { className: "cfg-row-d", key: "d", "data-tq": "model-host", title: hostDefaultText + " · " + (tpl.modelSource === "file" ? t("tasks.modelSource.global") : t("tasks.modelFollowHost")) }, hostDefaultText + " · " + (tpl.modelSource === "file" ? t("tasks.modelSource.global") : t("tasks.modelFollowHost")))
						])
					]),
					React.createElement("div", { className: "cfg-row", key: "model" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("modelSelectLabel"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, tqModelSelect({ t: t, catalog: cat && cat.value, provider: (tpl.model && tpl.model.provider) || "", model: (tpl.model && tpl.model.model) || "", noneLabel: t("modelHostFollow"), tag: "model-select", ariaLabel: t("modelSelectLabel"), onChange: function (p2, m2) { onModelChange("provider", p2); onModelChange("model", m2); onModelChange("reasoningEffort", ""); } }))
					]),
					React.createElement("div", { className: "cfg-row", key: "effort" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-t", key: "t" }, t("modelEffortRow"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c" }, tqEffortSelect({ t: t, efforts: tqCatalogEfforts(cat && cat.value, (tpl.model && tpl.model.provider) || "", (tpl.model && tpl.model.model) || ""), value: (tpl.model && tpl.model.reasoningEffort) || "", disabled: !(tpl.model && tpl.model.provider && tpl.model.model), tag: "model-effort-select", onChange: function (e) { onModelChange("reasoningEffort", e); } }))
					]),
					tqCatalogGroups(cat && cat.value).length ? null : React.createElement("div", { className: "cfg-row", key: "catalog", "data-empty": "1" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, tqCatalogStatus({ t: t, status: cat && cat.status, error: cat && cat.error, catalog: cat && cat.value, onRetry: loadCatalog }))
					]),
					React.createElement("div", { className: "cfg-row", key: "actions" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, [
							React.createElement("span", { className: "cfg-row-d", key: "d" }, tpl.modelSource === "file" ? t("tasks.modelSource.global") : t("tasks.modelFollowHost"))
						]),
						React.createElement("div", { className: "cfg-row-ctl", key: "c", style: { maxWidth: "none" } }, [
							React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "model-save", disabled: tpl.modelBusy || !tpl.loaded, onClick: saveModel, key: "save" }, t("modelSave")),
							React.createElement("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "model-follow-host", disabled: tpl.modelBusy || !tpl.loaded, onClick: followHostModel, key: "follow" }, t("modelFollowHost")),
							tpl.modelFlash ? React.createElement("span", { className: "cfg-status", "data-tq": "model-flash", "data-tone": "ok", key: "flash" }, t("modelSaved")) : null,
							tpl.modelError ? React.createElement("span", { className: "cfg-status", "data-tq": "model-error", "data-tone": "error", key: "err" }, tpl.modelError) : null
						])
					])
				]),
				props.hideEntryRow ? null : React.createElement("div", { className: "cfg-section-head", key: "h2" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("advEntryTitle"))
				]),
				props.hideEntryRow ? null : React.createElement("div", { className: "cfg-group", key: "entry" }, [
					React.createElement(EntryRow, { key: "entry", useTaskQueue: props.useTaskQueue, savePluginUi: props.savePluginUi, entryT: props.entryT || t, t: t })
				]),
				React.createElement("div", { className: "cfg-section-head", key: "h3" }, [
					React.createElement("h3", { className: "cfg-section-t", key: "t" }, t("advNotesTitle"))
				]),
				React.createElement("div", { className: "cfg-group", key: "notes" }, [
					React.createElement("div", { className: "cfg-row", key: "note" }, [
						React.createElement("div", { className: "cfg-row-main", key: "m" }, React.createElement("span", { className: "cfg-row-d", key: "d" }, t("advNote")))
					])
				])
			]);
			var settingsTabBar = React.createElement("div", { className: "cfg-tabs", role: "tablist", key: "tabs", "data-tq": "settings-tabs" }, [
				React.createElement("button", { type: "button", className: "cfg-tab", role: "tab", key: "offpeak", "aria-selected": String(settingsTab === "offpeak"), onClick: function () { switchSettingsTab("offpeak"); } }, t("tab.offpeak")),
				React.createElement("button", { type: "button", className: "cfg-tab", role: "tab", key: "copy", "aria-selected": String(settingsTab === "copy"), onClick: function () { switchSettingsTab("copy"); } }, t("tab.copy")),
				React.createElement("button", { type: "button", className: "cfg-tab", role: "tab", key: "adv", "aria-selected": String(settingsTab === "adv"), onClick: function () { switchSettingsTab("adv"); } }, t("tab.adv"))
			]);
			return React.createElement("div", { className: "dsh-tq-card" }, [
				props.cardTab ? null : settingsTabBar,
				settingsTabPanel("offpeak", [offpeakSection]),
				settingsTabPanel("copy", [peakSection, copySection]),
				settingsTabPanel("adv", [advancedSection])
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
			zh: { "page.title": "任务队列", "page.sub": "低谷时段自动派发、错峰入队与高峰暂停；任务列表、运行条件与会话绑定在本页管理", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "任务队列", "panel.title": "任务队列", "panel.pending": "排队等待", "panel.todo": "待办", "panel.sent": "已派发", "panel.history": "历史任务", "panel.rows": "{count} 条", "panel.detailPending": "低谷时段自动派发", "panel.detailTodo": "未设下发条件，不自动派发" },
			en: { "page.title": "Task queue", "page.sub": "Off-peak dispatch, departure-mode queueing and peak pause; manage tasks, conditions and session targets here", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section. Hidden entries move into the sidebar More menu", "entry.menu": "Task queue", "panel.title": "Task queue", "panel.pending": "Waiting", "panel.todo": "Todos", "panel.sent": "Dispatched", "panel.history": "History", "panel.rows": "{count}", "panel.detailPending": "Auto-dispatch off-peak", "panel.detailTodo": "No dispatch condition; never auto-runs" }
		};
		Object.assign(PANEL_DICT.zh, {
			"tab.tasks": "任务", "tab.settings": "设置",
			"tasks.loading": "队列读取中…", "tasks.error": "队列读取失败：",
			"tasks.new": "＋ 新建任务", "tasks.search": "搜索任务内容 / 会话标题 / 编号",
			"tasks.filter.all": "全部", "tasks.filter.pending": "排队中", "tasks.filter.todo": "待办", "tasks.filter.sent": "已派发", "tasks.filter.history": "历史",
			"tasks.empty": "没有符合条件的任务", "tasks.historyEmpty": "没有符合条件的历史记录",
			"tasks.historyCount": "历史记录", "tasks.loadMore": "加载更多", "tasks.sizeAll": "历史全部",
			"tasks.sizeLabel": "历史", "tasks.sizeUnit": "条",
			"tasks.edit": "编辑", "tasks.cancel": "取消任务", "tasks.run": "立即派发", "tasks.save": "保存", "tasks.cancelEdit": "取消编辑",
			"tasks.cond": "运行条件", "tasks.target": "目标会话", "tasks.created": "创建", "tasks.contentLabel": "任务内容",
			"tasks.editHint": "保存后按新条件重新排队（只对排队中的任务开放）",
			"tasks.cond.offpeak": "等低谷自动派发", "tasks.cond.at": "指定时间", "tasks.cond.restart": "容器重启后", "tasks.cond.none": "暂不下发（待办）",
			"tasks.newSession": "新建会话", "tasks.pickSession": "复用已有会话", "tasks.pendingCreated": "待创建（到点派发时建）",
			// v0.25.0（0.4 显式工作区）：面板词典（PANEL_NS）同步；表单在面板槽用 pageT，缺键会直显 key（VM 冒烟修正）
			"tasks.workspace": "工作区", "tasks.workspaceAuto": "自动（入队会话 / 唯一工作区）",
			"tasks.workspaceHint": "新建会话任务可显式选择目标工作区；同名或同目录工作区不自动猜测归属。",
			"tasks.workspaceUnbound": "未绑定工作区",
			"tasks.ownedSession": "队列会话", "tasks.waiting": "排队中", "tasks.offpeak": "等低谷", "tasks.sentQueue": "已派发 · 排队发送中",
			"new.title": "新建任务", "new.contentPlaceholder": "到点后作为一条用户消息派发给目标会话…",
			"new.triggerLabel": "运行条件", "new.targetLabel": "目标会话", "new.submit": "创建任务", "new.cancel": "取消新建",
			"new.targetNew": "新建会话（默认）", "new.targetPick": "复用已有会话", "new.pick": "选择会话",
			"new.triggerOffpeakDesc": "高峰期间不派发，进入低谷后派发", "new.triggerAtDesc": "到点派发，不受高低峰规则影响",
			"new.triggerRestartDesc": "下次容器重启后的首个低谷派发", "new.hint": "派发文案沿用「设置 · 派发消息文案」",
			"tasks.attachments": "图片附件", "tasks.attachAdd": "＋ 添加图片", "tasks.attachHint": "PNG/JPEG/WebP/GIF，单张 ≤10MB，最多 10 张",
			"tasks.attachEditHint": "可增删图片，保存后生效（最多 10 张）",
			"tasks.attachExisting": "已有",
			"tasks.attachDropHint": "松开即添加到附件（也可直接粘贴截图）",
			"toast.badAttachment": "有图片格式不支持或读取失败，已忽略", "toast.tooManyAttachments": "最多添加 10 张图片",
			"toast.attachUnavailable": "附件能力暂不可用（中间件缺能力）：已不创建任务，请直接发送或改用纯文字任务",
			"pick.title": "选择会话", "pick.searchPlaceholder": "按标题或短 id 过滤", "pick.empty": "没有匹配的会话",
			"pick.running": "运行中", "pick.ok": "确定", "pick.cancel": "取消",
			"cancel.title": "取消任务", "cancel.before": "未派发的任务取消后不会再执行。",
			"cancel.owned": "该任务的会话由队列创建：取消后会把会话标题改为「已取消：任务 #%s」（纯代码，不调模型，不改内容）。",
			"cancel.deferred": "该任务还没有创建会话（到点派发时才建）：取消后不会创建会话，也不需要改名。",
			"cancel.user": "目标是你自己的对话：取消只移除任务，不改会话标题、不删除会话。",
			"cancel.keep": "保留任务", "cancel.confirm": "确认取消任务",
			"toast.created": "已入队 #%s · 等待派发", "toast.saved": "任务 #%s 已保存", "toast.cancelled": "任务 #%s 已取消", "toast.ran": "任务 #%s 已立即派发",
			"toast.addFailed": "入队失败：",
			"toast.todoCreated": "待办已创建", "toast.todoSaved": "待办已保存", "toast.todoCancelled": "待办已移除",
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
			// v0.16.7（任务 #400）：圆盘选择器 4 键从主 NS 词典同步到面板词典（面板用 pageT=PANEL_NS，缺键会直显 key）
			"atPickerPlaceholder": "选择派发时间", "atPickerPickDate": "点日期后自动选择时间（不用手动输入）", "atPickerConfirm": "确定", "atPickerCancel": "取消",
			"modelTitle": "全局派发默认模型", "modelFollowHostHint": "全局默认当前跟随宿主新会话默认；固定后可一键恢复跟随。",
			"modelSave": "保存模型", "modelFollowHost": "恢复跟随宿主", "modelHostNow": "宿主当前默认：",
			"modelSaved": "✓ 模型设置已保存", "modelFollowed": "✓ 已恢复跟随宿主",
			"modelEffortDefault": "跟随模型默认",
			"modelSelectLabel": "模型", "modelInherit": "不覆盖（继承入队时模型）", "modelHostFollow": "跟随宿主新会话默认",
			"modelCatalogLoading": "模型目录加载中…", "modelCatalogError": "模型目录加载失败：", "modelCatalogRetry": "重试",
			"modelCatalogEmpty": "模型目录为空（宿主未返回可用模型）", "modelCatalogCurrent": "（当前值，目录中未找到）",
			// v5（2026-12-11 插件 UI 重设计 P2）：页面级 4 Tab（任务/错峰/文案/高级）与行式化所需文案
			"tab.offpeak": "错峰", "tab.copy": "文案", "tab.adv": "高级",
			"tasks.statusTitle": "状态",
			"tasks.statusTime": "当前时段", "tasks.statusTimePeak": "当前高峰", "tasks.statusTimeOffpeak": "当前平峰",
			"tasks.statusCounts": "队列计数",
			"tasks.countPending": "排队中", "tasks.countTodo": "待办", "tasks.countSent": "已派发", "tasks.countHistory": "历史",
			"tasks.statusFallback": "兜底会话",
			"tasks.toolsTitle": "工具",
			"tasks.searchLabel": "搜索",
			"tasks.sizeRowLabel": "历史条数",
			"tasks.filterLabel": "筛选",
			"tasks.pendingTitle": "排队任务",
			"tasks.todoTitle": "待办",
			"tasks.sentTitle": "已派发",
			"tasks.historyTitle": "历史记录",
			"offpeakTitle": "错峰调度",
			"offpeakHint": "各项开关相互独立；每次点击先现读服务端真值再取反，避免首点空转。",
			// v0.21.x 会话面板活动分栏「本会话任务」（A 方案；行文案/悬停卡/两击取消）
			"sessionTasks.title": "本会话任务",
			"sessionTasks.cancel": "取消",
			"sessionTasks.confirmCancel": "确认取消",
			"sessionTasks.cancelling": "取消中…",
			"sessionTasks.cancelFailed": "取消失败",
			"sessionTasks.ariaCancel": "取消任务：%s",
			"sessionTasks.ariaConfirm": "再次点击确认取消任务：%s",
			"sessionTasks.ariaBusy": "正在取消任务：%s",
			"sessionTasks.ariaFailed": "取消失败，可再点一次重试：%s",
			"sessionTasks.ariaOpenQueue": "打开任务队列",
			"sessionTasks.cancelled": "已取消：%s",
			"sessionTasks.cancelFailedToast": "取消失败：%s",
			"sessionTasks.loadFailedToast": "本会话任务读取失败，稍后自动重试（保留上次结果）",
			"sessionTasks.todoPrefix": "待办 · 未设条件",
			"sessionTasks.offpeakPrefix": "等低谷",
			"sessionTasks.scheduledPrefix": "定时",
			"sessionTasks.restartPrefix": "重启后",
			"sessionTasks.dispatchedPickup": "已派发 · 待接管",
			"sessionTasks.dispatchedInbox": "已派发 · 已入收件箱（不可取消）",
			"sessionTasks.runningPrefix": "运行中",
			"sessionTasks.attentionPrefix": "待签收",
			"sessionTasks.deferOffpeak": "推迟到低谷",
			"sessionTasks.timeJustNow": "刚刚",
			"sessionTasks.targetReuse": "复用会话",
			"sessionTasks.targetNewOnce": "新建并复用",
			"sessionTasks.targetNewEach": "每次新建",
			"sessionTasks.targetPending": "待创建",
			"sessionTasks.detailCond": "运行条件",
			"sessionTasks.detailType": "类型",
			"sessionTasks.detailTarget": "目标会话",
			"sessionTasks.detailTargetShort": "目标",
			"sessionTasks.detailCreated": "创建",
			"sessionTasks.condTodo": "未设下发条件（待办）",
			"sessionTasks.condDispatchedPickup": "已派发（消息在收件箱，待接管）",
			"sessionTasks.condDispatchedInbox": "已派发（消息已入收件箱，不可取消）",
			"sessionTasks.condRunning": "机械任务（running）",
			"sessionTasks.condAttention": "机械任务（waiting_human）",
			"sessionTasks.condRestart": "容器重启后",
			"sessionTasks.condScheduled": "指定时间",
			"sessionTasks.condOffpeak": "等低谷自动派发",
			// v0.20.1 错峰步数宽限（与自动暂停互不依赖）
			"stepBudget.label": "再允许 %s 步（错峰步数宽限）",
			"stepBudget.switchLabel": "错峰步数宽限",
			"stepBudget.short": "步数宽限 · 与自动暂停互不依赖",
			"stepBudget.stepsLabel": "宽限步数 N",
			"stepBudget.stepsShort": "1–50，默认 10；余量固定 +5 步（隐藏）",
			"stepBudget.stepsUnit": "步",
			"stepBudget.desc1": "高峰到达步骤边界时，不立即停，改为再允许 %s 步（含触发步）；请在 %s 步内完成当前任务，或交接并用 queue_add(target=\"new_once\") 布置一条错峰任务。",
			"stepBudget.desc2": "名义 %s 步用满后再给 5 步收尾余量，第 %s 步起强制中止本回合；若未布置错峰任务且未自行结束，低谷自动续跑本会话。",
			"stepBudget.desc3": "与「自动暂停」互不依赖：同时开启时本项优先（宽限优先）；只开自动暂停仍是纯暂停；关闭自动暂停不影响本项。",
			"stepBudget.statusLabel": "状态",
			"stepBudget.statusOn": "生效中",
			"stepBudget.statusOff": "未启用 · 高峰仍按自动暂停处理",
			"stepBudget.statusOffNoPause": "未启用 · 高峰不拦截（自动暂停已关闭）",
			"stepBudget.statusActive": "活跃 %s",
			"stepBudget.statusPending": "待续跑 %s",
			"stepBudget.statusInstalled": "已安装",
			"stepBudget.notInstalled": "步数宽限未安装（宿主不兼容）",
			"stepBudget.pauseOffNote": "自动暂停关闭，不影响本项（仍按步数宽限执行）。",
			"stepBudget.stepsInvalid": "步数须为 1–50 的整数（已回滚）",
			"stepBudget.stepsSaveFailed": "步数保存失败",
			// v0.20.1 行内胶囊短标签/短值（完整值仍走 tasks.cond/target/model… 进 title）
			"tasks.chip.cond": "条件", "tasks.chip.target": "目标", "tasks.chip.model": "模型", "tasks.chip.template": "模板", "tasks.chip.created": "创建",
			"tasks.chip.condOffpeak": "等低谷", "tasks.chip.condAt": "指定", "tasks.chip.condRestart": "重启后", "tasks.chip.condTodo": "待办",
			"tasks.chip.targetReuse": "复用", "tasks.chip.targetOnce": "新建并复用", "tasks.chip.targetEach": "每次新建", "tasks.chip.targetPending": "待创建",
			"tasks.chip.modelFollow": "跟随默认", "tasks.chip.templateOverride": "已覆盖", "tasks.chip.attachmentsVal": "附件 %s 张",
			"copyTitle": "派发消息文案",
			"copyHint": "占位符 {id}/{content}；开头不能为空且 {content} 必须出现；结尾留空 = 不追加。",
			// v0.23.0：高峰期前置提示（可配置文本；留空 = 不发送）
			"peakNoticeTitle": "高峰期前置提示",
			"peakNoticeHint": "错峰出行开启且处于高峰时，在用户消息进入模型前插入一条提示；留空 = 不发送。",
			"peakNoticeLabel": "提示文本",
			"peakNoticePlaceholder": "留空 = 不发送。可用占位符 {steps}（取错峰步数 N，默认 10）",
			"peakNoticeDetail": "触发：错峰出行开启 + 高峰 + 实际送达模型；本会话豁免/选择立即发送照常触发；错峰出行关闭不生效。{steps} 当前取 %s 步。",
			"peakNoticeSave": "保存提示",
			"peakNoticeClear": "清空",
			"peakNoticeSaved": "✓ 提示已保存（下次高峰期生效）",
			"copyPlaceholderRow": "占位符与上限",
			"copyActionsRow": "保存与恢复",
			"typeFoldHint": "留空即回落全局默认",
			"renameSectionTitle": "末尾重命名提示",
			"advTitle": "高级",
			"advEntryTitle": "页面入口",
			"advNotesTitle": "数据与边界",
			"advNote": "开关即存；文案保存后新任务生效；模型默认跟随宿主新会话默认。",
			"modelHostRow": "宿主当前默认",
			"modelEffortRow": "推理档位",
			"tplStatusRow": "保存状态"
		});
		Object.assign(PANEL_DICT.en, {
			"tab.tasks": "Tasks", "tab.settings": "Settings",
			"tasks.loading": "Loading queue…", "tasks.error": "Queue read failed: ",
			"tasks.new": "+ New task", "tasks.search": "Search content / session title / id",
			"tasks.filter.all": "All", "tasks.filter.pending": "Queued", "tasks.filter.todo": "Todos", "tasks.filter.sent": "Dispatched", "tasks.filter.history": "History",
			"tasks.empty": "No matching tasks", "tasks.historyEmpty": "No matching history",
			"tasks.historyCount": "History", "tasks.loadMore": "Load more", "tasks.sizeAll": "All history",
			"tasks.sizeLabel": "History", "tasks.sizeUnit": "rows",
			"tasks.edit": "Edit", "tasks.cancel": "Cancel task", "tasks.run": "Run now", "tasks.save": "Save", "tasks.cancelEdit": "Discard",
			"tasks.cond": "Condition", "tasks.target": "Target", "tasks.created": "Created", "tasks.contentLabel": "Task content",
			"tasks.editHint": "Saving re-queues the task with the new condition (pending tasks only)",
			"tasks.cond.offpeak": "Next off-peak", "tasks.cond.at": "Specific time", "tasks.cond.restart": "After container restart", "tasks.cond.none": "No condition (todo)",
			"tasks.newSession": "New session", "tasks.pickSession": "Existing session", "tasks.pendingCreated": "to be created at dispatch",
			"tasks.ownedSession": "queue session", "tasks.waiting": "Queued", "tasks.offpeak": "off-peak", "tasks.sentQueue": "Dispatched · in inbox",
			// v0.25.0 explicit workspace keys mirrored into the panel dictionary (form renders via pageT/PANEL_NS)
			"tasks.workspace": "Workspace", "tasks.workspaceAuto": "Auto (session workspace / only workspace)",
			"tasks.workspaceHint": "New-session tasks can select an explicit target workspace; workspaces sharing a directory or name are never guessed.",
			"tasks.workspaceUnbound": "No workspace binding",
			"new.title": "New task", "new.contentPlaceholder": "Delivered as a user message when due…",
			"new.triggerLabel": "Condition", "new.targetLabel": "Target", "new.submit": "Create", "new.cancel": "Cancel creation",
			"new.targetNew": "New session (default)", "new.targetPick": "Existing session", "new.pick": "Pick session",
			"new.triggerOffpeakDesc": "Hold during peak, dispatch after off-peak starts", "new.triggerAtDesc": "Dispatch at the specified time",
			"new.triggerRestartDesc": "First off-peak dispatch after the next container restart", "new.hint": "Dispatch text follows Settings · dispatch templates",
			"tasks.attachments": "Images", "tasks.attachAdd": "+ Add images", "tasks.attachHint": "PNG/JPEG/WebP/GIF, ≤10MB each, up to 10",
			"tasks.attachEditHint": "Add or remove images; changes apply on save (up to 10)",
			"tasks.attachExisting": "existing",
			"tasks.attachDropHint": "Drop to attach images (or paste a screenshot)",
			"toast.badAttachment": "Some images were unsupported or unreadable and were skipped", "toast.tooManyAttachments": "Up to 10 images",
			"toast.attachUnavailable": "Attachment capability is unavailable (middleware missing): task not created; send directly or use text-only",
			"pick.title": "Pick a session", "pick.searchPlaceholder": "Filter by title or short id", "pick.empty": "No matching session",
			"pick.running": "running", "pick.ok": "OK", "pick.cancel": "Cancel",
			"cancel.title": "Cancel task", "cancel.before": "A pending task will not run after cancellation.",
			"cancel.owned": "This session was created by the queue: its title will be changed to 「已取消：任务 #%s」 (code only, no model call, content untouched).",
			"cancel.deferred": "This task has no session yet (created at dispatch): canceling will not create one and needs no rename.",
			"cancel.user": "The target is your own conversation: canceling only removes the task; title and session are kept.",
			"cancel.keep": "Keep task", "cancel.confirm": "Confirm cancel",
			"toast.created": "Queued #%s · waiting for dispatch", "toast.saved": "Task #%s saved", "toast.cancelled": "Task #%s canceled", "toast.ran": "Task #%s dispatched",
			"toast.addFailed": "Enqueue failed: ",
			"toast.todoCreated": "Todo created", "toast.todoSaved": "Todo saved", "toast.todoCancelled": "Todo removed",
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
			"atPickerPlaceholder": "Pick a dispatch time", "atPickerPickDate": "Pick a date, then the hour/minute wheels open automatically", "atPickerConfirm": "OK", "atPickerCancel": "Cancel",
			"modelTitle": "Global dispatch default model", "modelFollowHostHint": "Currently following the host new-session default; pin it or restore with one click.",
			"modelSave": "Save model", "modelFollowHost": "Follow host", "modelHostNow": "Host default: ",
			"modelSaved": "✓ Model setting saved", "modelFollowed": "✓ Following host again",
			"modelEffortDefault": "model default",
			"modelSelectLabel": "Model", "modelInherit": "No override (inherit at enqueue)", "modelHostFollow": "Follow host new-session default",
			"modelCatalogLoading": "Loading model catalog…", "modelCatalogError": "Model catalog failed: ", "modelCatalogRetry": "Retry",
			"modelCatalogEmpty": "Model catalog is empty (host returned no models)", "modelCatalogCurrent": " (current value, not in catalog)",
			"tab.offpeak": "Off-peak", "tab.copy": "Texts", "tab.adv": "Advanced",
			"tasks.statusTitle": "Status",
			"tasks.statusTime": "Current window", "tasks.statusTimePeak": "peak now", "tasks.statusTimeOffpeak": "off-peak now",
			"tasks.statusCounts": "Queue counts",
			"tasks.countPending": "queued", "tasks.countTodo": "todos", "tasks.countSent": "dispatched", "tasks.countHistory": "history",
			"tasks.statusFallback": "Fallback session",
			"tasks.toolsTitle": "Tools",
			"tasks.searchLabel": "Search",
			"tasks.sizeRowLabel": "History rows",
			"tasks.filterLabel": "Filter",
			"tasks.pendingTitle": "Queued tasks",
			"tasks.todoTitle": "Todos",
			"tasks.sentTitle": "Dispatched",
			"tasks.historyTitle": "History",
			"offpeakTitle": "Off-peak scheduling",
			"offpeakHint": "Each switch is independent; each click re-reads the server truth before flipping to avoid a no-op first click.",
			"sessionTasks.title": "Session tasks",
			"sessionTasks.cancel": "Cancel",
			"sessionTasks.confirmCancel": "Confirm cancel",
			"sessionTasks.cancelling": "Cancelling…",
			"sessionTasks.cancelFailed": "Cancel failed",
			"sessionTasks.ariaCancel": "Cancel task: %s",
			"sessionTasks.ariaConfirm": "Click again to confirm cancel: %s",
			"sessionTasks.ariaBusy": "Cancelling task: %s",
			"sessionTasks.ariaFailed": "Cancel failed, click again to retry: %s",
			"sessionTasks.ariaOpenQueue": "Open task queue",
			"sessionTasks.cancelled": "Cancelled: %s",
			"sessionTasks.cancelFailedToast": "Cancel failed: %s",
			"sessionTasks.loadFailedToast": "Failed to read session tasks; retrying (keeping last result)",
			"sessionTasks.todoPrefix": "Todo · no condition",
			"sessionTasks.offpeakPrefix": "Off-peak",
			"sessionTasks.scheduledPrefix": "Scheduled",
			"sessionTasks.restartPrefix": "After restart",
			"sessionTasks.dispatchedPickup": "Dispatched · awaiting pickup",
			"sessionTasks.dispatchedInbox": "Dispatched · in inbox (not cancellable)",
			"sessionTasks.runningPrefix": "Running",
			"sessionTasks.attentionPrefix": "Awaiting sign-off",
			"sessionTasks.deferOffpeak": "defer to off-peak",
			"sessionTasks.timeJustNow": "now",
			"sessionTasks.targetReuse": "Reuse session",
			"sessionTasks.targetNewOnce": "Create & reuse",
			"sessionTasks.targetNewEach": "New each run",
			"sessionTasks.targetPending": "to be created",
			"sessionTasks.detailCond": "Condition",
			"sessionTasks.detailType": "Type",
			"sessionTasks.detailTarget": "Target session",
			"sessionTasks.detailTargetShort": "Target",
			"sessionTasks.detailCreated": "Created",
			"sessionTasks.condTodo": "no dispatch condition (todo)",
			"sessionTasks.condDispatchedPickup": "dispatched (message in inbox, awaiting pickup)",
			"sessionTasks.condDispatchedInbox": "dispatched (message in inbox, not cancellable)",
			"sessionTasks.condRunning": "mechanical task (running)",
			"sessionTasks.condAttention": "mechanical task (waiting_human)",
			"sessionTasks.condRestart": "after container restart",
			"sessionTasks.condScheduled": "scheduled time",
			"sessionTasks.condOffpeak": "auto-dispatch off-peak",
			"stepBudget.label": "Allow %s more steps (off-peak step grace)",
			"stepBudget.switchLabel": "Off-peak step grace",
			"stepBudget.short": "Step grace · independent of auto-pause",
			"stepBudget.stepsLabel": "Grace steps N",
			"stepBudget.stepsShort": "1–50, default 10; a hidden +5 step tail is always added",
			"stepBudget.stepsUnit": "steps",
			"stepBudget.desc1": "At a peak step boundary, do not stop immediately: allow %s more steps (including the triggering step). Finish the current task within %s steps, or hand off and queue an off-peak task via queue_add(target=\"new_once\").",
			"stepBudget.desc2": "After the nominal %s steps, 5 hidden cleanup steps are granted; at step %s the turn is force-stopped. If no off-peak task was queued and the turn did not end by itself, it auto-resumes in the next off-peak window.",
			"stepBudget.desc3": "Independent of Auto-pause: with both on, step grace takes priority; auto-pause alone stays a pure pause; turning auto-pause off does not affect this option.",
			"stepBudget.statusLabel": "Status",
			"stepBudget.statusOn": "Active",
			"stepBudget.statusOff": "Off · peak still uses auto-pause",
			"stepBudget.statusOffNoPause": "Off · peak passes through (auto-pause is off)",
			"stepBudget.statusActive": "active %s",
			"stepBudget.statusPending": "pending %s",
			"stepBudget.statusInstalled": "installed",
			"stepBudget.notInstalled": "Step grace NOT installed (host incompatible)",
			"stepBudget.pauseOffNote": "Auto-pause is off; this option is unaffected (step grace still applies).",
			"stepBudget.stepsInvalid": "Steps must be an integer 1–50 (rolled back)",
			"stepBudget.stepsSaveFailed": "Failed to save steps",
			"tasks.chip.cond": "Cond", "tasks.chip.target": "Target", "tasks.chip.model": "Model", "tasks.chip.template": "Template", "tasks.chip.created": "Created",
			"tasks.chip.condOffpeak": "off-peak", "tasks.chip.condAt": "at", "tasks.chip.condRestart": "after restart", "tasks.chip.condTodo": "todo",
			"tasks.chip.targetReuse": "reuse", "tasks.chip.targetOnce": "create & reuse", "tasks.chip.targetEach": "new each run", "tasks.chip.targetPending": "to be created",
			"tasks.chip.modelFollow": "follow default", "tasks.chip.templateOverride": "overridden", "tasks.chip.attachmentsVal": "%s files",
			"copyTitle": "Dispatch message text",
			"copyHint": "Placeholders {id}/{content}; prefix cannot be empty and {content} must appear; empty suffix appends nothing.",
			// v0.23.0: peak-hour leading notice (empty = do not send)
			"peakNoticeTitle": "Peak-hour leading notice",
			"peakNoticeHint": "When off-peak mode is on and it is peak hours, insert a notice before the user message reaches the model; empty = do not send.",
			"peakNoticeLabel": "Notice text",
			"peakNoticePlaceholder": "Empty = do not send. Placeholder: {steps} (off-peak step budget N, default 10)",
			"peakNoticeDetail": "Triggers: off-peak mode on + peak + actually delivered to the model; exempt sessions / Send now still trigger; off-peak mode off disables it. {steps} currently resolves to %s steps.",
			"peakNoticeSave": "Save notice",
			"peakNoticeClear": "Clear",
			"peakNoticeSaved": "✓ Notice saved (applies next peak)",
			"copyPlaceholderRow": "Placeholders & limits",
			"copyActionsRow": "Save & restore",
			"typeFoldHint": "Empty falls back to the global default",
			"renameSectionTitle": "Trailing rename hint",
			"advTitle": "Advanced",
			"advEntryTitle": "Sidebar entry",
			"advNotesTitle": "Data & boundaries",
			"advNote": "Switches save instantly; text applies to new tasks after save; the model follows the host new-session default by default.",
			"modelHostRow": "Host default now",
			"modelEffortRow": "Reasoning effort",
			"tplStatusRow": "Save status"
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
			".dsh-tq-panel .dsh-tq-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px}",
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
			".dsh-tq-searchrow .cfg-row-main{flex:0 0 auto}",
			".cfg-row .dsh-tq-searchctl{flex:1 1 auto;max-width:none;min-width:0}",
			".cfg-row-ctl.dsh-tq-searchctl .cfg-input.dsh-tq-search{flex:1 1 auto;width:100%;max-width:none;min-width:0}",
			".dsh-tq-sizerow .cfg-row-ctl .cfg-select{width:auto;min-width:150px}",
			".dsh-tq-chips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}",
			".dsh-tq-chip{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:transparent;color:var(--dsw-alias-label-secondary,#61666b);border-radius:999px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}",
			".dsh-tq-chip[aria-pressed=\"true\"]{border-color:color-mix(in srgb,light-dark(#007b98,#09a1c5) 55%,transparent);color:light-dark(#00657d,#8fe3f2);background:color-mix(in srgb,light-dark(#007b98,#09a1c5) 12%,transparent);font-weight:600}",
			".dsh-tq-list{display:flex;flex-direction:column;gap:8px}",
			".dsh-tq-row{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));border-radius:12px;background:var(--dsw-alias-bg-layer-1,#fff);padding:10px 12px;min-width:0}",
			"[data-tq-row]{display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px;padding:5px 10px}",
			".dsh-tq-row-main{display:flex;align-items:center;gap:6px;min-width:0;flex:1 1 0}",
			".dsh-tq-row-main .cfg-row-t{flex:1 1 auto;min-width:0;white-space:normal;word-break:break-word;line-height:16px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}",
			"[data-tq-row].editing .cfg-row-t{-webkit-line-clamp:unset;display:block;overflow:visible}",
			".dsh-tq-row-main .dsh-tq-rid{color:var(--pp-text-tertiary);font-variant-numeric:tabular-nums}",
			".dsh-tq-row-metarow{display:flex;align-items:center;gap:6px;min-width:0;flex:1 1 100%}",
			".dsh-tq-row-meta{display:flex;flex-wrap:nowrap;gap:4px;min-width:0;flex:1 1 100%;overflow:hidden}",
			".dsh-tq-row-meta .cfg-chip{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".dsh-tq-chip-more{flex:none !important;cursor:default;color:var(--pp-text-tertiary)}",
			".dsh-tq-row-acts{display:flex;gap:6px;align-items:center;flex:none;margin-left:auto}",
			".dsh-tq-edit-wrap{flex:1 1 100%;min-width:0}",
			".dsh-tq-row-acts{display:flex;gap:6px;align-items:center;margin-left:auto;flex:none}",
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
			".dsh-tq-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:rgba(17,23,34,.94);color:#e8edf5;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:8px 14px;font-size:12.5px;z-index:80;max-width:90vw;box-sizing:border-box}",
			// v0.19.x（#423 §4.2）：面板 toast 成功/失败同源不同色调（成功绿 / 失败红），与对话 ack 口径一致
			".dsh-tq-toast[data-tone=\"ok\"]{border-color:rgba(52,211,153,.55)}",
			".dsh-tq-toast[data-tone=\"err\"]{border-color:rgba(248,113,113,.7);background:rgba(48,17,20,.96)}",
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
			"@media (max-width:520px){.dsh-tq-panel .dsh-tq-row-top{flex-wrap:wrap}.dsh-tq-panel .dsh-tq-acts{width:100%;justify-content:flex-end;margin-top:6px}.dsh-tq-panel .dsh-tq-search{max-width:none;flex:1 1 100%}}",
			// v5b 窄屏：内核 .cfg-row{flex-wrap:nowrap} 会压扁三段式行 ⇒ 强制换行（内容行/胶囊行/操作行各占整行）
			"@media (max-width:480px){.dsh-pp-page .cfg-tabs{position:static !important}[data-tq-row]{flex-wrap:wrap !important}.dsh-tq-row-main{flex:1 1 100% !important;min-width:0}.dsh-tq-row-main .cfg-row-t{flex:1 1 auto !important;min-width:0 !important;white-space:normal !important;word-break:break-word !important}.dsh-tq-row-meta{flex:1 1 100% !important;flex-wrap:nowrap !important;overflow:hidden !important}.dsh-tq-row-meta .cfg-chip{flex:0 1 auto !important;min-width:0 !important;max-width:100% !important;white-space:nowrap !important;text-align:left}.dsh-tq-row-acts{flex:1 1 100% !important;margin-left:0 !important;justify-content:flex-end}}",
			// v0.18.2（2026-12-11 短信息行压缩）：状态单行条 + 工具单行栏；桌面 ≤38px/≤40px，窄屏换行仍矮于分行
			".dsh-tq-panel .dsh-tq-statusbar{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap;padding:6px 12px;min-height:34px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-row,30%),transparent)}",
			".dsh-tq-panel .dsh-tq-sb-item{display:inline-flex;align-items:center;gap:5px;font-size:12px;line-height:16px;color:var(--pp-text-tertiary);white-space:nowrap;min-width:0}",
			".dsh-tq-panel .dsh-tq-sb-item b{color:var(--dsw-alias-label-primary);font-weight:600;font-variant-numeric:tabular-nums}",
			".dsh-tq-panel .dsh-tq-sb-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:500;overflow:hidden;text-overflow:ellipsis;max-width:100%}",
			".dsh-tq-panel .dsh-tq-sb-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-success-primary,#22c55e)}",
			".dsh-tq-panel .dsh-tq-sb-dot[data-state=peak]{background:var(--dsw-alias-state-warning-primary,#e0a23a)}",
			".dsh-tq-panel .dsh-tq-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 12px;min-height:36px}",
			".dsh-tq-panel .dsh-tq-toolbar .dsh-tq-search{flex:1 1 220px;min-width:0;width:auto;max-width:none}",
			".dsh-tq-panel .dsh-tq-toolbar .cfg-select{flex:0 0 auto;width:auto;max-width:none;min-width:104px}",
			".dsh-tq-panel .dsh-tq-toolbar .cfg-btn{flex:0 0 auto;width:auto;margin-left:auto;min-height:28px}",
			".dsh-tq-panel .dsh-tq-toolhint{margin:2px 12px 0;font-size:11px;line-height:15px;color:var(--pp-text-tertiary)}",
			"@media (max-width:480px){.dsh-tq-panel .dsh-tq-toolhint{display:none}.dsh-tq-panel .dsh-tq-statusbar{gap:4px 12px;padding:5px 10px;min-height:32px}.dsh-tq-panel .dsh-tq-sb-item{font-size:11.5px}.dsh-tq-panel .dsh-tq-toolbar{gap:6px;padding:6px 10px}.dsh-tq-panel .dsh-tq-toolbar .dsh-tq-search{flex:1 1 100%;min-height:32px}.dsh-tq-panel .dsh-tq-toolbar .cfg-select{min-width:96px;min-height:32px}.dsh-tq-panel .dsh-tq-toolbar .cfg-btn{flex:1 1 auto;margin-left:0;min-height:32px}.dsh-tq-panel .dsh-tq-toolhint{margin:2px 10px 0}}",
			// v5b 手机紧凑化：状态只留当前时段、工具区去说明/搜索整行、区块间距收紧，给任务列表让出纵向空间
			"@media (max-width:480px){.dsh-tq-panel>.cfg-section{gap:2px;padding-top:8px;margin-top:8px}.dsh-tq-panel .cfg-section-head{margin-bottom:0}.dsh-tq-panel [data-section=task-status] .cfg-row{min-height:30px}.dsh-tq-panel [data-section=task-status] .cfg-row-d,.dsh-tq-panel [data-section=task-tools] .cfg-row-d{display:inline !important;white-space:normal !important;font-size:11px}.dsh-tq-panel [data-section=task-tools] .cfg-row:first-child .cfg-row-main{display:none}.dsh-tq-panel [data-section=task-tools] .cfg-row:first-child{min-height:30px}.dsh-tq-panel [data-section=task-tools] .cfg-row:first-child .cfg-row-ctl{margin-left:auto}.dsh-tq-panel [data-section=task-tools] .cfg-row:nth-child(2) .cfg-row-main{display:none}.dsh-tq-panel [data-section=task-tools] .cfg-row:nth-child(2) .cfg-row-ctl{flex:1 1 100%;max-width:none}.dsh-tq-panel .dsh-tq-search{width:100%;flex:1 1 auto}.dsh-tq-panel .cfg-section-t{font-size:12px}}",
			// v0.20.1（2026-12-16 用户验收）任务行 UI 修复 + 胶囊精简/手机优先换行（最终版；源：evidence/2026-12-16-错峰步数保护与队列卡片UI/artifacts/tq-row-fix.css）
			"/* ---------------------------------------------------------------------------\n * 任务队列面板 · 任务行修复预览补丁（候选，未改 client.js）\n * 目标文件：projects/dsh-plugins-publish/packages/dsh-taskqueue/lib/client.js\n * 落点：PP_CSS 末尾、第 2565 行 `].join(\"\")` 之前（追加为新的 CSS 字符串元素）\n *\n * 背景：其他插件的 client.js 会各自注入一份同源内核 CSS（如 notice-banner 的\n * #dsh-nt-kernel-css），若在 taskqueue 之后插入，`.cfg-road .cfg-row-t`(0,2,0)\n * 与 `.dsh-tq-row-main .cfg-row-t`(0,2,0) 同特异性但更靠后，会压掉\n * `white-space:normal`，编辑态 `[data-tq-row].editing .cfg-row-t` 只把\n * overflow 改回 visible，于是 nowrap 标题溢出到右侧操作按钮下面。\n *\n * 因此本补丁的面板规则统一加 `.dsh-pp-page .dsh-tq-panel` 前缀（0,4,0 起），\n * 不依赖注入顺序；不改 16 包共享内核，避免 kernel sync 扩散。\n * ------------------------------------------------------------------------- */\n\n/* 行容器：顺序无关的基准布局（压过 body .cfg-row / .cfg-road） */\n.dsh-pp-page .dsh-tq-panel [data-tq-row] {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: flex-start;\n  gap: 4px 8px;\n  padding: 4px 12px;\n  min-width: 0;\n}\n\n/* 标题区：给右侧操作区留出固定份额；空间不足时操作区整体换到下一行 */\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-main {\n  flex: 1 1 340px;\n  align-items: flex-start;\n  gap: 6px;\n  min-width: 0;\n}\n\n/* 普通行：标题最多 2 行，超出省略号（不再被内核 nowrap 压成单行） */\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-main .cfg-row-t {\n  flex: 1 1 auto;\n  min-width: 0;\n  white-space: normal;\n  overflow-wrap: anywhere;\n  word-break: break-word;\n  line-height: 16px;\n  display: -webkit-box;\n  -webkit-box-orient: vertical;\n  -webkit-line-clamp: 2;\n  overflow: hidden;\n}\n\n/* 编辑行：仍在自身列内换行，上限 3 行后省略（2 行基线 + 1 行编辑上下文；全文在\n   标题 title 与下方 textarea 里）。绝不 overflow:visible 溢出到操作区下面。 */\n.dsh-pp-page .dsh-tq-panel [data-tq-row].editing .cfg-row-t {\n  -webkit-line-clamp: 3;\n  display: -webkit-box;\n  -webkit-box-orient: vertical;\n  overflow: hidden;\n  white-space: normal;\n  overflow-wrap: anywhere;\n}\n\n/* 行操作区：按钮间距 8px；必要时自身换行/整组掉到下一行，永不被标题覆盖 */\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-acts {\n  display: flex;\n  flex-wrap: wrap;\n  justify-content: flex-end;\n  align-items: center;\n  gap: 6px 8px;\n  flex: 0 1 auto;\n  margin-left: auto;\n  min-width: 0;\n  max-width: 100%;\n}\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-acts .cfg-btn {\n  flex: 0 1 auto;\n  max-width: 100%;\n}\n\n/* 危险按钮描边修正：内核 body .cfg-btn{border-color:accent 45%}（0,1,1）压掉了\n   .cfg-btn-danger 的红边（0,1,0）→ 取消任务原先是蓝边红字。\n   用 --dsw-alias-state-error-primary（浅 red-600 / 深 red-400）保证深色也是红边，\n   --pp-state-error 在深色里被 15% 混到近白（#f8e4e4），做描边会太淡。 */\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-acts .cfg-btn.cfg-btn-danger {\n  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #f25a5a) 62%, var(--pp-row-line));\n}\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-acts .cfg-btn.cfg-btn-danger:hover:not(:disabled) {\n  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #f25a5a) 80%, var(--pp-row-line));\n  background: color-mix(in srgb, var(--pp-state-error, var(--dsw-alias-state-error-primary)) 10%, transparent);\n}\n\n/* ① 编辑选中态：强调色淡底 + 强调色整圈边框 + 3px 左强调条 + 1px 外圈光晕\n   浅色 14% accent 底 / 深色 36% accent 底；不与编辑器「保存」实色主按钮抢色 */\n.dsh-pp-page .dsh-tq-panel [data-tq-row].editing {\n  border: 1px solid color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 62%, var(--pp-row-line));\n  background: color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 14%, color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent));\n  box-shadow: inset 3px 0 0 var(--pp-accent, var(--dsw-alias-state-business-primary)), 0 0 0 1px color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 24%, transparent);\n}\nbody[data-ds-dark-theme] .dsh-pp-page .dsh-tq-panel [data-tq-row].editing {\n  border-color: color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 72%, var(--pp-row-line));\n  background: color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 36%, color-mix(in srgb, var(--dsw-alias-bg-layer-2) 76%, transparent));\n  box-shadow: inset 3px 0 0 var(--pp-accent, var(--dsw-alias-state-business-primary)), 0 0 0 1px color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 32%, transparent);\n}\n\n/* ④ 胶囊：缩短文案 + 允许自动换 2 行 + 合理 max-width + 省略号截断；描边与内核行/按钮同口径\n   （2026-12-16 第二次反馈：用户黄框圈住胶囊行——一排挤满不换行、单枚太长。\n    文案精简在 JS（见 ui-root-cause.md §三.D）；这里只管布局/截断/描边。\n    meta 改 flex-wrap:wrap 后 4 枚短胶囊在 1440/900 舒适单行、560/390 自动折 2 行；\n    不再用 overflow:hidden 裁掉换行内容。单枚上限桌面 190px（内容盒，外宽 206px）、手机 170px（外宽 186px）。 */\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-meta {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 4px;\n  flex: 1 1 100%;\n  min-width: 0;\n  overflow: visible;\n}\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-meta .cfg-chip {\n  /* 关键：内核 .cfg-chip 是 inline-flex，文本是匿名 flex item ⇒ text-overflow:ellipsis\n     在 Chromium 不出省略号（只是硬裁切）。此行里 chip 全是纯文本，改成 block 容器\n     （flex item 会被 blockify）后 ellipsis 才真正生效；高度仍由 min-height + padding 撑到 19px。 */\n  display: inline-block;\n  /* 手机优先换行：不 shrink（不够就折行，不把胶囊压扁）；上限 190 内容盒（外宽 206） */\n  flex: 0 0 auto;\n  min-width: 0;\n  max-width: min(190px, 100%);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  border-color: color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 30%, var(--pp-row-line));\n}\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-meta .cfg-chip[data-on=\"1\"] {\n  border-color: color-mix(in srgb, var(--pp-accent, var(--dsw-alias-state-business-primary)) 58%, var(--pp-row-line));\n}\n.dsh-pp-page .dsh-tq-panel .dsh-tq-row-meta .dsh-tq-chip-more {\n  flex: none;\n  max-width: none;\n  font-variant-numeric: tabular-nums;\n}\n\n/* 手机：原 0.17.23 规则给 meta 设了 flex-wrap:nowrap !important / overflow:hidden !important，\n   chip 设了 max-width:100% !important；这里用更高特异性 + !important 压回「可换行 + 170px 上限」 */\n@media (max-width: 480px) {\n  /* 手机：行内左右 padding 收到 8px、胶囊 padding 收到 5px，让 320 宽也能把 4 枚折成 2 行\n     （条件 69 + 目标 108 / 模型 172 + 创建 93，行宽 272 → 269 放下），不压扁胶囊、不横向溢出 */\n  .dsh-pp-page .dsh-tq-panel [data-tq-row] {\n    padding-left: 8px;\n    padding-right: 8px;\n  }\n  .dsh-pp-page .dsh-tq-panel .dsh-tq-row-meta {\n    flex-wrap: wrap !important;\n    overflow: visible !important;\n  }\n  .dsh-pp-page .dsh-tq-panel .dsh-tq-row-meta .cfg-chip {\n    max-width: min(160px, 100%) !important;\n    padding-left: 5px;\n    padding-right: 5px;\n  }\n}\n",
			// v0.21.x 会话面板活动分栏「本会话任务」行尾控件/提示条（A 方案；scoped 类）
			"\n/* v0.21.x 会话面板活动分栏「本会话任务」：A 方案行尾控件 + 操作 toast（scoped 到自有类；官方 actions 基础样式仍生效，这里覆盖尺寸/颜色） */\nbutton.dsh-tq-act-cancel{display:inline-flex;flex:none;align-items:center;justify-content:center;width:auto;min-width:0;height:22px;margin:0;padding:0 6px;border:0;border-radius:var(--dsw-radius-xs);background:transparent;color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxs-12);font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer}\nbutton.dsh-tq-act-cancel:hover,button.dsh-tq-act-cancel:focus-visible{color:var(--dsw-alias-state-error-primary)}\nbutton.dsh-tq-act-cancel:focus-visible{outline:2px solid var(--dsw-alias-state-error-primary);outline-offset:-2px}\nbutton.dsh-tq-act-cancel.is-armed{height:20px;border-radius:var(--dsw-radius-sm);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-state-error-primary)}\nbutton.dsh-tq-act-cancel.is-busy{color:var(--dsw-alias-state-error-primary);cursor:default}\nbutton.dsh-tq-act-cancel.is-failed{height:20px;border-radius:var(--dsw-radius-sm);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-state-error-primary)}\nbutton.dsh-tq-act-arrow{display:inline-flex;flex:none;align-items:center;justify-content:center;width:24px;height:24px;margin:-4px;padding:0;border:0;border-radius:var(--dsw-radius-xs);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}\nbutton.dsh-tq-act-arrow:hover,button.dsh-tq-act-arrow:focus-visible{color:var(--dsw-alias-label-primary)}\nbutton.dsh-tq-act-arrow:focus-visible{outline-offset:-2px}\nbutton.dsh-tq-act-arrow svg{display:block;width:14px;height:14px}\n.dsh-tq-act-toast{position:fixed;left:50%;bottom:24px;z-index:2147483000;max-width:min(520px,calc(100vw - 32px));padding:7px 12px;border-radius:10px;background:var(--dsw-alias-toast-bg,#303136);color:var(--dsw-alias-toast-label,#fff);font:var(--dsw-font-xs-13);font-size:12px;line-height:18px;box-shadow:var(--dsw-elevation-panel,0 4px 16px rgba(0,0,0,.18));opacity:0;pointer-events:none;transform:translateX(-50%) translateY(8px);transition:opacity .18s ease,transform .18s ease;text-align:center}\n.dsh-tq-act-toast.is-show{opacity:1;transform:translateX(-50%) translateY(0)}\n",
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
		/** v5（2026-12-11 P2）：页面入口行 —— 设置卡「高级」Tab 内的一行（data-pp-entry / data-pp-switch 锚点保留）。 */
		function EntryRow(props) {
			var t = props.entryT || props.t;
			var state = typeof props.useTaskQueue === "function" ? props.useTaskQueue(function (s) { return s; }) : null;
			var busyS = React.useState(false);
			var busy = busyS[0], setBusy = busyS[1];
			var on = !!(state && state.ui && state.ui.sidebarEntry === true);
			function toggle() {
				if (busy || typeof props.savePluginUi !== "function") return;
				setBusy(true);
				Promise.resolve(props.savePluginUi({ sidebarEntry: !on })).then(function () { setBusy(false); }, function () { setBusy(false); });
			}
			return h("div", { className: "cfg-row", "data-pp-entry": PKG, "data-on": on ? "1" : "0" }, [
				h("div", { className: "cfg-row-main", key: "m" }, [
					h("span", { className: "cfg-row-t", key: "t" }, t("entry.label")),
					h("span", { className: "cfg-row-d", key: "d", title: t("entry.desc") }, t("entry.desc"))
				]),
				h("div", { className: "cfg-row-ctl", key: "c" }, h("button", {
					key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false",
					"aria-label": t("entry.label"), className: "cfg-switch", "data-pp-switch": "sidebar-entry",
					disabled: busy === true, onClick: toggle
				}))
			]);
		}
		function TaskQueueCardWithEntry(props) {
			return h(React.Fragment, null, [
				depNotice(),
				h(TaskQueueCard, Object.assign({}, props, { key: "card" }))
			]);
		}
		// ═══════════════════════════════════════════════════════════════
		// v5（2026-12-11 P2）面板: 页面级 4 Tab（任务 / 错峰 / 文案 / 高级）
		//   任务 Tab = 状态/工具/筛选行 + 待办与历史 cfg-list 行式列表 + 新建/行内编辑/取消确认/分页;
		//   错峰/文案/高级 Tab = 同一份设置卡按 cardTab 分发（不套第二层 Tab）；依赖提示常驻页头。
		//   所有读写走 /queue RPC（零 token）; 任务列表 15s 轮询（UI_POLL_MS）；切 Tab 卸载时释放编辑态。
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
		/** v0.19.0（#423）：pending 且无下发条件即待办（待办不算排队任务）。兼容服务端 todo 字段与旧 trigger=none/负号草稿号口径。 */
		function tqIsTodo(task) {
			return !!task && task.status === "pending" && (task.todo === true || task.trigger === "none" || (typeof task.id === "number" && task.id < 0));
		}
		/** 附件字节人类可读（面板回显用）。 */
		function tqSizeText(n) {
			if (typeof n !== "number" || !isFinite(n) || n <= 0) return "";
			if (n >= 1048576) return (n / 1048576).toFixed(1) + "MB";
			return Math.max(1, Math.round(n / 1024)) + "KB";
		}
		function tqTagOf(task) {
			if (task.status === "pending") {
				if (tqIsTodo(task)) return { tone: "draft", text: "待办 · 未设条件" };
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
			if (tqIsTodo(task)) return "未设下发条件（待办）";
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
		// v0.20.1 行内胶囊短文案：标签短、值短；完整值仍由 tqCondText/tqTargetText/tqModelText 生成并放 title
		function tqChipCondShort(task, t) {
			if (tqIsTodo(task)) return t ? t("tasks.chip.condTodo") : "todo";
			if (task.trigger === "restart") return t ? t("tasks.chip.condRestart") : "after restart";
			if (task.scheduledAt) return (t ? t("tasks.chip.condAt") : "at") + " " + tqTime(task.scheduledAt);
			return t ? t("tasks.chip.condOffpeak") : "off-peak";
		}
		function tqChipTargetShort(task, sessMap, fallbackShort, t) {
			var mode = tqTargetModeOf(task);
			if (mode === "new_each") return (t ? t("tasks.chip.targetEach") : "new each run") + " #" + (task.sessionSerial || 1);
			if (mode === "new_once") return t ? t("tasks.chip.targetOnce") : "create & reuse";
			if (!task.sessionId) return t ? t("tasks.chip.targetPending") : "to be created";
			var title = sessMap && sessMap[task.sessionId] ? (sessMap[task.sessionId].displayTitle || sessMap[task.sessionId].title) : "";
			var name = "";
			if (title) {
				var raw = String(title).trim();
				if (raw.indexOf(" · ") >= 0) name = raw.split(" · ")[0].trim();
				else name = raw.length > 10 ? raw.slice(0, 10) + "…" : raw;
				if (!name) name = raw.slice(0, 10) + "…";
			} else {
				name = String(task.sessionId).slice(0, 8) + "…";
			}
			return (t ? t("tasks.chip.targetReuse") : "reuse") + " " + name;
		}
		function tqChipModelShort(task, t) {
			var m = task.effectiveModel || null;
			if (!m || (!m.provider && !m.model)) return t ? t("tasks.chip.modelFollow") : "follow default";
			return String(m.model || "") + (m.reasoningEffort ? " · " + m.reasoningEffort : "");
		}
		// ═══════════════════════════════════════════════════════════════════
		// v0.16.1: 宿主模型目录（与会话内模型菜单**同源**）
		//   `ctx.remote.models.catalog()`（0.3.0-rc.1）或回退 `ctx.remote.session.modelCatalog()`（0.2.2）→ { ok, value:{ default, groups:[{id,name,models:[{id,name,
		//   reasoning:{efforts:[{id,name,description?}],defaultEffort}}]}], failures? } }
		//   面板只按返回的 groups/models/efforts 渲染，不写死任何 provider/model 列表。
		//   加载中/失败给可读状态与「重试」，失败不回退成手填输入。
		// ═══════════════════════════════════════════════════════════════════
		var MODEL_CATALOG_TTL_MS = 60000;
		var modelCatalogState = { at: 0, value: null, error: null, inflight: null };
		// ★0.3.0-rc.1 兼容（官方 v0.2.3-alpha.3 models-remote）：模型目录调用从 `remote.session.modelCatalog()`
		//   迁到 `remote.models.catalog()`。双命名空间：0.3 优先 `models.catalog`，旧宿主回退 `session.modelCatalog`；
		//   返回形状不变（{ ok, value:{ default, groups, failures? } }），错误码前缀 session/ → models/ 只作展示透传。
		function modelCatalogCaller(ctx) {
			if (!ctx) return null;
			// 用 ctx.get(name) 取 remote 命名空间：cordis 对未声明 inject 的服务做属性访问会抛
			// “cannot get property ... without inject”；而 `remote.models` 在 0.2.2 不存在，
			// 不能写进静态 inject（否则旧宿主上整插件不激活）⇒ 运行时只读查找、两代兼容。
			var getSvc = function (name) {
				try { return typeof ctx.get === "function" ? ctx.get(name) : null; } catch (e) { return null; }
			};
			var models = getSvc("remote.models");
			if (models && typeof models.catalog === "function") {
				return { path: "models.catalog", call: function () { return models.catalog(); } };
			}
			var session = getSvc("remote.session");
			if (!session) {
				// 0.2.2 客户端的 ctx.get 若不可用 ⇒ 退回已声明 inject 的直连面（生产现行为）
				try { session = ctx.remote && ctx.remote.session; } catch (e) { session = null; }
			}
			if (session && typeof session.modelCatalog === "function") {
				return { path: "session.modelCatalog", call: function () { return session.modelCatalog(); } };
			}
			return null;
		}
		function modelCatalogLoad(ctx) {
			var caller = modelCatalogCaller(ctx);
			if (!caller) {
				return Promise.resolve({ ok: false, error: "宿主未提供模型目录（remote.models.catalog / remote.session.modelCatalog 均缺失）" });
			}
			var now = Date.now();
			if (modelCatalogState.value && now - modelCatalogState.at < MODEL_CATALOG_TTL_MS) return Promise.resolve({ ok: true, value: modelCatalogState.value });
			if (modelCatalogState.inflight) return modelCatalogState.inflight;
			var p = Promise.resolve().then(caller.call).then(function (res) {
				if (res && res.ok === true && res.value && Array.isArray(res.value.groups)) {
					modelCatalogState = { at: Date.now(), value: res.value, error: null, inflight: null };
					try {
						window.__dshTaskqueueDebug = window.__dshTaskqueueDebug || {};
						window.__dshTaskqueueDebug.modelCatalog = {
							at: Date.now(),
							source: caller.path,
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
		/** 0.4 工作区列表（由 cardInjected.getWorkspaces 提供；0.3 无服务时返回空数组）。 */
		function tqWorkspaceRows(props) {
			try {
				if (props && typeof props.getWorkspaces === "function") {
					var rows = props.getWorkspaces();
					return Array.isArray(rows) ? rows : [];
				}
			} catch (e) { /* 忽略：无工作区服务 */ }
			return [];
		}
		/** v0.18.5：面板新建会话目标的工作区线索 —— 取会话列表快照的当前会话 id（服务端按该会话 cwd 建任务会话并 attach 工作区）。
		 *  v0.25.0（0.4）：0.4 sessions.list 无 current 键，改取 retainedBy.mainView > 0 的主视图会话；旧版快照仍优先 current。 */
		function tqContextSessionId(props) {
			try {
				var snap = props && typeof props.getSessions === "function" ? props.getSessions() : null;
				if (!snap) return null;
				var cur = snap.current;
				if (typeof cur === "string" && cur) return cur;
				var byId = snap.byId && typeof snap.byId === "object" ? snap.byId : {};
				for (var id in byId) {
					if (!Object.prototype.hasOwnProperty.call(byId, id)) continue;
					var row = byId[id];
					if (row && row.retainedBy && (row.retainedBy.mainView || 0) > 0) return id;
				}
				return null;
			} catch (e) { return null; }
		}
		/** 0.4 工作区快照（workspaces.list.items）归一为选择器行；0.3 无服务 ⇒ 空数组（调用方静默跳过新槽）。 */
		function tqWorkspaceRowsFromSnap(snap) {
			var items = snap && Array.isArray(snap.items) ? snap.items : [];
			var out = [];
			for (var i = 0; i < items.length; i++) {
				var w = items[i];
				if (!w || typeof w !== "object") continue;
				var wid = w.workspaceId || w.id;
				if (!wid) continue;
				out.push({
					id: String(wid),
					title: String(w.title || w.displayTitle || wid),
					path: typeof w.path === "string" ? w.path : "",
					sessionIds: Array.isArray(w.sessionIds) ? w.sessionIds.map(String) : []
				});
			}
			return out;
		}
		/** 读 0.4 workspaces 服务快照；优先可选注入实例，其次 ctx.get（0.3 缺失均安全返回空数组）。 */
		function tqReadWorkspaces(ctx, injected) {
			var w = injected || null;
			if (!w) {
				try { w = ctx && typeof ctx.get === "function" ? ctx.get("workspaces") : null; } catch (e) { w = null; }
			}
			try {
				if (w && w.list && typeof w.list.getSnapshot === "function") return tqWorkspaceRowsFromSnap(w.list.getSnapshot());
			} catch (e) { /* 忽略 */ }
			return [];
		}
		/** 当前工作区 id：当前主视图会话所属工作区 > 唯一主目录匹配 > 仅唯一工作区；多工作区同目录/同名不猜。 */
		function tqPickCurrentWorkspaceId(rows, sessSnap) {
			rows = Array.isArray(rows) ? rows : [];
			var byId = sessSnap && sessSnap.byId && typeof sessSnap.byId === "object" ? sessSnap.byId : {};
			var current = sessSnap && typeof sessSnap.current === "string" && sessSnap.current ? sessSnap.current : null;
			if (!current) {
				for (var id in byId) {
					if (!Object.prototype.hasOwnProperty.call(byId, id)) continue;
					var r0 = byId[id];
					if (r0 && r0.retainedBy && (r0.retainedBy.mainView || 0) > 0) { current = id; break; }
				}
			}
			if (current) {
				for (var i = 0; i < rows.length; i++) {
					if (rows[i].sessionIds.indexOf(String(current)) >= 0) return rows[i].id;
				}
				var row = byId[current];
				if (row && typeof row.cwd === "string" && row.cwd) {
					var matches = rows.filter(function (w) { return w.path === row.cwd; });
					if (matches.length === 1) return matches[0].id;
				}
			}
			if (rows.length === 1) return rows[0].id;
			return null;
		}
		/** 工作区排队弹窗的 RPC 载荷（纯函数，显式 workspaceId 必须非空；与面板/RPC 同语义）。 */
		function tqWorkspaceQueuePayload(input) {
			var content = String(input && input.content || "").trim();
			var workspaceId = input && typeof input.workspaceId === "string" ? input.workspaceId.trim() : "";
			if (!content) return { error: "needContent" };
			if (!workspaceId) return { error: "needWorkspace" };
			return { payload: { content: content, trigger: "offpeak", target: { mode: "new_once" }, workspaceId: workspaceId } };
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
				// v0.25.0（0.4 显式工作区）：编辑回填任务已绑定的 workspaceId；新建默认空（自动）
				workspaceId: task && task.workspaceId ? String(task.workspaceId) : "",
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
				tplSuffix: typeof tpl.suffix === "string" ? tpl.suffix : "",
				// v0.19.0（#423 图片更新删除）：编辑表单回填原附件（keep=原下标），可增删后随 edit.attachments 全量提交；新建表单为空
				id: task && task.id !== undefined && task.id !== null ? task.id : undefined,
				attachments: (function () {
					var items = task && task.attachments && Array.isArray(task.attachments.items) ? task.attachments.items : [];
					var out = [];
					for (var ai = 0; ai < items.length; ai++) {
						var it = items[ai] || {};
						out.push({
							kind: "existing", keep: ai,
							type: it.type === "file" ? "file" : "image",
							name: typeof it.name === "string" ? it.name : "",
							bytes: Number.isFinite(it.bytes) ? it.bytes : null
						});
					}
					return out;
				})(),
				attachmentCount: task && task.attachments && Number.isFinite(task.attachments.count) ? task.attachments.count : 0
			};
		}
		function tqPayloadFromForm(f) {
			var out = { content: String(f.content || "").trim(), trigger: f.trigger };
			if (f.trigger === "none") { out.trigger = "none"; out.at = undefined; }
			if (f.trigger === "at") out.at = String(f.at || "").replace("T", " ");
			out.target = f.targetMode === "session" ? { mode: "session", sessionId: f.sessionId } : { mode: f.targetMode === "new_each" ? "new_each" : "new_once" };
			// v0.25.0（0.4 显式工作区）：新建会话目标显式带 workspaceId（空 = 服务端按入队会话/唯一工作区解析，不猜）
			if (f.targetMode !== "session") {
				var wsId = typeof f.workspaceId === "string" ? f.workspaceId.trim() : "";
				if (wsId) out.workspaceId = wsId;
			}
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
			// v0.19.0（#423 图片更新删除）：编辑提交附件全量列表（keep 保留 + 新图；[] 表示清空）；新建仅在非空时带 attachments
			var isEdit = f.id !== undefined && f.id !== null;
			var attPayload = tqAttachmentPayload(f.attachments || []);
			if (isEdit || attPayload.length) out.attachments = attPayload;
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

		/** v0.18.0（任务队列附件支持）：图片附件客户端规格（媒体类型与服务端/宿主同源）。 */
		var TQ_ATTACH_MEDIA = ["image/png", "image/jpeg", "image/webp", "image/gif"];
		var TQ_ATTACH_MAX = 10;
		var TQ_ATTACH_MAX_BYTES = 10 * 1024 * 1024;
		/** File → Promise<{ok:true,attachment:{name,mediaType,data,previewUrl}}|{ok:false,reason}>；base64 落 data，dataURL 作缩略图。 */
		function tqReadImageFile(file) {
			return new Promise(function (resolve) {
				try {
					var type = String((file && file.type) || "");
					if (TQ_ATTACH_MEDIA.indexOf(type) < 0) return resolve({ ok: false, reason: "type" });
					if (!(file.size > 0) || file.size > TQ_ATTACH_MAX_BYTES) return resolve({ ok: false, reason: "size" });
					var reader = new FileReader();
					reader.onerror = function () { resolve({ ok: false, reason: "read" }); };
					reader.onload = function () {
						var url = String(reader.result || "");
						var comma = url.indexOf(",");
						if (comma < 0) return resolve({ ok: false, reason: "read" });
						resolve({ ok: true, attachment: {
							name: String(file.name || "").slice(0, 200),
							mediaType: type,
							data: url.slice(comma + 1),
							previewUrl: url
						} });
					};
					reader.readAsDataURL(file);
				} catch (e) { resolve({ ok: false, reason: "read" }); }
			});
		}
		/** 表单附件列表 → RPC attachments：保留项 `{type,keep}`；新图 `{type:"image",mediaType,data,name?}`（空 data/非法媒体类型剔除）。 */
		function tqAttachmentPayload(list) {
			var out = [];
			if (!list || !list.length) return out;
			for (var i = 0; i < list.length; i++) {
				var a = list[i];
				if (!a) continue;
				var keep = a.keep;
				if (typeof keep === "number" && isFinite(keep) && keep >= 0 && Math.floor(keep) === keep) {
					out.push({ type: a.type === "file" ? "file" : "image", keep: keep });
					continue;
				}
				if (!a || typeof a.data !== "string" || a.data === "") continue;
				if (TQ_ATTACH_MEDIA.indexOf(String(a.mediaType || "")) < 0) continue;
				var item = { type: "image", mediaType: a.mediaType, data: a.data };
				if (a.name) item.name = String(a.name).slice(0, 200);
				out.push(item);
			}
			return out;
		}


		/** v0.18.1（附件支持增强）：剪贴板/拖拽图片提取（纯函数，便于离线判据）。 */
		function tqImageFilesFromDataList(list) {
			var out = [];
			if (!list || !list.length) return out;
			for (var i = 0; i < list.length; i++) {
				var it = list[i];
				if (!it) continue;
				if (it.kind === "file" && typeof it.type === "string" && it.type.indexOf("image/") === 0 && typeof it.getAsFile === "function") {
					var f = it.getAsFile();
					if (f) out.push(f);
				} else if (typeof File !== "undefined" && it instanceof File) {
					out.push(it);
				}
			}
			return out;
		}
		function tqImageFilesFromDataTransfer(dt) {
			if (!dt) return [];
			var byItems = tqImageFilesFromDataList(dt.items ? Array.prototype.slice.call(dt.items) : null);
			if (byItems.length) return byItems;
			var byFiles = dt.files ? Array.prototype.slice.call(dt.files) : [];
			return byFiles.filter(function (f) { return f && typeof f.type === "string" && f.type.indexOf("image/") === 0; });
		}
		function tqImageFilesFromPaste(e) {
			return tqImageFilesFromDataTransfer(e && e.clipboardData ? e.clipboardData : null);
		}
		/** v0.18.1：新建任务弹窗的拖拽/粘贴承接层（仅 new 模式挂载 ⇒ 粘贴监听只在弹窗打开期间存在） */
		function TqAttachDrop(props) {
			var dragging = React.useState(false);
			var isDragging = dragging[0];
			var setDragging = dragging[1];
			var depth = React.useRef(0);
			var addRef = React.useRef(props.onAdd);
			React.useEffect(function () { addRef.current = props.onAdd; });
			React.useEffect(function () {
				function onPaste(e) {
					try {
						var files = tqImageFilesFromPaste(e);
						if (!files.length) return; // 纯文本/其他粘贴一律放行
						e.preventDefault();
						e.stopPropagation();
						if (addRef.current) addRef.current(files);
					} catch (err) { /* 粘贴失败不影响正常输入 */ }
				}
				document.addEventListener("paste", onPaste, true);
				return function () { document.removeEventListener("paste", onPaste, true); };
			}, []);
			function onDragEnter(e) { e.preventDefault(); e.stopPropagation(); depth.current++; setDragging(true); }
			function onDragOver(e) { e.preventDefault(); e.stopPropagation(); try { if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; } catch (err) { /* ignore */ } if (!isDragging) setDragging(true); }
			function onDragLeave() { depth.current = Math.max(0, depth.current - 1); if (depth.current === 0) setDragging(false); }
			function onDrop(e) {
				e.preventDefault(); e.stopPropagation();
				depth.current = 0; setDragging(false);
				try {
					var files = tqImageFilesFromDataTransfer(e.dataTransfer);
					if (files.length && addRef.current) addRef.current(files);
				} catch (err) { /* ignore */ }
			}
			return h("div", {
				className: "dsh-tq-attach-drop",
				"data-tq": "attach-drop",
				"data-drag": isDragging ? "on" : "off",
				"data-drop-text": props.dropText || "",
				onDragEnter: onDragEnter, onDragOver: onDragOver, onDragLeave: onDragLeave, onDrop: onDrop
			}, props.children);
		}

		function TaskQueuePanel(props) {
			var t = props.pageT || props.t;
			var uiState = React.useState({ loading: true, error: null, value: null, query: "", filter: "all", size: 20, shown: 20, editing: null, modal: null, form: null, pick: null, cancel: null, busy: false, toast: "", toastTone: "ok", atPicker: null });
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
			function toast(text, tone) {
				// v0.19.x（#423 §4.2）：成功/失败 toast 同源但带色调（data-tone），失败文案以「入队失败：」开头
				upd({ toast: text, toastTone: tone === "err" ? "err" : "ok" });
				if (toastTimer.current) clearTimeout(toastTimer.current);
				toastTimer.current = setTimeout(function () { upd({ toast: "", toastTone: "ok" }); }, 3200);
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
			// v5（P2）：切 Tab 会卸载本面板 —— 卸载时释放正在编辑的任务（editEnd），避免服务端把任务锁在编辑态。
			//   editEnd 释放语义与 closeEdit(release) 同源；只对仍处编辑态的任务触发一次。
			var editingIdRef = React.useRef(null);
			React.useEffect(function () {
				editingIdRef.current = (ui.editing && ui.editing.id !== undefined) ? ui.editing.id : null;
			});
			React.useEffect(function () {
				return function () {
					var id = editingIdRef.current;
					if (id !== null && id !== undefined && typeof props.editEnd === "function") {
						try { props.editEnd(id); } catch (e) { /* 释放失败不打扰用户 */ }
					}
				};
			}, []);

			function failText(res) { return (t("toast.failed") || "") + ((res && res.error && res.error.message) || ""); }
			// v0.19.x：新建任务失败的专用前缀（与“已入队”成功文案可区分；编辑/取消/派发等仍用“操作失败：”）
			function addFailText(res) { return (t("toast.addFailed") || "入队失败：") + ((res && res.error && res.error.message) || ""); }
			function openNew() {
				var f = tqTaskForm(null);
				f.deferToOffpeak = true; // 新建表单默认开启（旧任务缺字段仍按关闭读取）
				upd({ modal: "new", form: f, pick: null });
			}
			function openEdit(task) {
				Promise.resolve(props.editStart ? props.editStart(task.id) : { ok: true }).then(function (res) {
					if (!res || res.ok !== true) { toast(failText(res), "err"); return; }
					var sess = tqSessions(props);
					var f = tqTaskForm(task);
					f.id = task.id;
					f.sessionTitle = task.sessionId && sess.map[task.sessionId] ? (sess.map[task.sessionId].displayTitle || "") : null;
					upd({ editing: f });
				}, function () { toast(failText(null), "err"); });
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
				// v0.18.5：新建会话目标带入队会话 id ⇒ 服务端按该会话 cwd 建任务会话并 attach 工作区
				if (patch.target && patch.target.mode !== "session") {
					var editContextSessionId = tqContextSessionId(props);
					if (editContextSessionId) patch.sessionId = editContextSessionId;
				}
				Promise.resolve(props.editTask ? props.editTask(patch) : null).then(function (res) {
					if (res && res.ok) { upd({ editing: null }); toast((typeof ed.id === "number" && ed.id < 0) ? t("toast.todoSaved") : tqFmt(t("toast.saved"), ed.id)); load(); }
					else if (res && res.error && res.error.code === "attachment-unavailable") toast(t("toast.attachUnavailable"), "err");
					else toast(failText(res), "err");
				}, function (err) { toast(failText(null) + String((err && err.message) || err), "err"); });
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
				// v0.18.5：新建会话目标带入队会话 id ⇒ 服务端按该会话 cwd 建任务会话并 attach 工作区
				if (payload.target && payload.target.mode !== "session") {
					var contextSessionId = tqContextSessionId(props);
					if (contextSessionId) payload.sessionId = contextSessionId;
				}
				upd({ busy: true });
				Promise.resolve(props.addTaskEx ? props.addTaskEx(payload) : null).then(function (res) {
					if (!aliveRef.current) return;
					upd({ busy: false });
					if (res && res.ok) { upd({ modal: null, form: null }); toast((res.value && res.value.draft === true) ? t("toast.todoCreated") : tqFmt(t("toast.created"), res.value && res.value.id)); load(); }
					else if (res && res.error && res.error.code === "attachment-unavailable") toast(t("toast.attachUnavailable"), "err");
					else toast(addFailText(res), "err");
				}, function (err) { if (!aliveRef.current) return; upd({ busy: false }); toast(addFailText(null) + String((err && err.message) || err), "err"); });
			}
			function doRun(task) {
				Promise.resolve(props.runTaskById ? props.runTaskById(task.id) : null).then(function (res) {
					if (res && res.ok) { toast(tqFmt(t("toast.ran"), task.id)); load(); } else toast(failText(res), "err");
				});
			}
			function doCancel() {
				var task = ui.cancel; if (!task) return;
				Promise.resolve(props.cancelTaskById ? props.cancelTaskById(task.id) : null).then(function (res) {
					if (res && res.ok) { upd({ cancel: null }); toast((typeof task.id === "number" && task.id < 0) ? t("toast.todoCancelled") : tqFmt(t("toast.cancelled"), task.id)); load(); } else toast(failText(res), "err");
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
			// v0.19.0（#423）：待办（无下发条件）不计入排队任务，单独计数/筛选/分区
			var pendingN = 0, todoN = 0, sentN = 0; var history = [];
			for (var ti = 0; ti < tasks.length; ti++) {
				var task = tasks[ti];
				if (task.status === "pending") { if (tqIsTodo(task)) todoN++; else pendingN++; }
				else if (task.status === "dispatched") sentN++;
				else history.push(task);
			}
			function visible(list, filter) {
				var out = [];
				for (var i = 0; i < list.length; i++) {
					var x = list[i];
					if (!tqMatches(x, ui.query, sess.map, fallbackShort, t)) continue;
					var isTodo = tqIsTodo(x);
					if (filter === "pending" && (x.status !== "pending" || isTodo)) continue;
					if (filter === "todo" && (x.status !== "pending" || !isTodo)) continue;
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
			var queuedRows = [], todoRows = [], sentRows = [];
			for (var ml = 0; ml < mainList.length; ml++) {
				var mx = mainList[ml];
				if (mx.status === "dispatched") sentRows.push(mx);
				else if (tqIsTodo(mx)) todoRows.push(mx);
				else queuedRows.push(mx);
			}
			var histAll = historyView();
			var histShown = ui.size === "all" ? histAll.length : Math.min(histAll.length, ui.shown);

			function renderRow(task, readonly) {
				var tag = tqTagOf(task);
				var acts = [];
				if (!readonly) {
					if (task.status === "pending") acts.push(h("button", { key: "e", type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "row-edit", onClick: function () { openEdit(task); } }, t("tasks.edit")));
					if (task.status === "pending") acts.push(h("button", { key: "r", type: "button", className: "cfg-btn cfg-btn-sm", "data-tq": "row-run", onClick: function () { doRun(task); } }, t("tasks.run")));
					if (task.status === "pending" || (task.status === "dispatched")) acts.push(h("button", { key: "c", type: "button", className: "cfg-btn cfg-btn-sm cfg-btn-danger", "data-tq": "row-cancel", onClick: function () { upd({ cancel: task }); } }, t("tasks.cancel")));
				}
				var editing = ui.editing && ui.editing.id === task.id;
				var content = String(task.content || "");
				var condText = tqCondText(task, t);
				var targetText = tqTargetText(task, sess.map, fallbackShort, t);
				var modelText = tqModelText(task, t);
				// v0.20.1（2026-12-16 用户验收）：胶囊短文案 + 常见 4 枚全显，其余折叠为 +N；完整值一律放 title
				var baseChips = [
					{ key: "c1", kind: "cond", full: t("tasks.cond") + "：" + condText, short: t("tasks.chip.cond") + " " + tqChipCondShort(task, t) },
					{ key: "c2", kind: "target", on: task.deferredSession, full: t("tasks.target") + "：" + targetText, short: t("tasks.chip.target") + " " + tqChipTargetShort(task, sess.map, fallbackShort, t) },
					{ key: "c3", kind: "model", tq: "row-model", full: t("tasks.model") + "：" + modelText, short: t("tasks.chip.model") + " " + tqChipModelShort(task, t) }
				];
				if (task.template) baseChips.push({ key: "c4", kind: "template", tq: "row-template", full: t("tasks.template") + "：" + t("tasks.templateOverride"), short: t("tasks.chip.template") + " " + t("tasks.chip.templateOverride") });
				if (task.attachments && task.attachments.count > 0) baseChips.push({ key: "c6", kind: "attachments", tq: "row-attachments", full: t("tasks.attachments") + "：" + task.attachments.count, short: tqFmt(t("tasks.chip.attachmentsVal"), task.attachments.count) });
				baseChips.push({ key: "c5", kind: "created", full: t("tasks.created") + "：" + tqTime(task.createdAt), short: t("tasks.chip.created") + " " + tqTime(task.createdAt) });
				var TQ_MAX_CHIPS = 4;
				var metaChipsShown = baseChips.slice(0, TQ_MAX_CHIPS).map(function (c) {
					return h("span", {
						className: "cfg-chip", key: c.key,
						"data-on": c.on ? "1" : void 0,
						"data-tq": c.tq || void 0,
						title: c.full
					}, c.short);
				});
				var metaChipsRest = baseChips.slice(TQ_MAX_CHIPS);
				if (metaChipsRest.length) {
					metaChipsShown = metaChipsShown.concat([h("span", {
						className: "cfg-chip dsh-tq-chip-more", key: "cmore",
						title: metaChipsRest.map(function (c) { return c.full; }).join(" · ")
					}, "+" + metaChipsRest.length)]);
				}
				var rowEl = h("div", {
					className: "cfg-row cfg-road" + (editing ? " editing" : ""),
					key: task.id,
					"data-task-id": task.id,
					"data-tq-row": readonly ? "history" : "task"
				}, [
					// 第一行：状态徽标 + 任务内容（独占整行，内容优先）
					h("div", { className: "dsh-tq-row-main", key: "main" }, [
						h("span", { className: "dsh-tq-tag dsh-tq-tag-" + tag.tone, key: "tag" }, tag.text),
						h("span", { className: "cfg-row-t", key: "ct", title: content }, [
							h("span", { className: "dsh-tq-rid", key: "id" }, tqIsTodo(task) ? "待办" : "#" + task.id),
							" ",
							content
						])
					]),
					// 第二行右侧：行内操作（编辑/立即派发/取消）——先于胶囊，才能与内容同排、胶囊单独一行
					acts.length ? h("div", { className: "dsh-tq-row-acts", key: "acts" }, acts) : null,
					// 第三行：胶囊（条件/目标/模型/模板/创建，单行最多 3 枚 + 折叠 +N）
					h("div", { className: "dsh-tq-row-meta", key: "meta" }, metaChipsShown),
					// v0.20.1：renderEditor 自身已返回 .dsh-tq-edit，不再套第二层（修复前 editLayers=2）
					editing ? h("div", { className: "dsh-tq-edit-wrap", key: "edit" }, renderEditor()) : null
				]);
				return rowEl;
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
				// v0.18.0（任务队列附件支持）：选图 → base64 存表单；提交时随 RPC add.attachments 入队
				// v0.19.0（#423 图片更新删除）：编辑表单同样可增删；已有项带 keep 下标，保存时全量提交
				function addImageFiles(files, cur, setForm) {
					if (!files || !files.length) return;
					var room = TQ_ATTACH_MAX - cur.length;
					if (room <= 0) { toast(t("toast.tooManyAttachments")); return; }
					Promise.all(files.slice(0, room).map(tqReadImageFile)).then(function (rs) {
						var next = cur.slice(), bad = 0;
						for (var i = 0; i < rs.length; i++) { if (rs[i] && rs[i].ok) next.push(Object.assign({ kind: "new" }, rs[i].attachment)); else bad++; }
						if (bad > 0) toast(t("toast.badAttachment"));
						setForm({ attachments: next });
					});
				}
				function onAttachPick(e, form, setForm, cur) {
					var files = [];
					try { files = e && e.target && e.target.files ? Array.prototype.slice.call(e.target.files) : []; } catch (err) { files = []; }
					try { if (e && e.target) e.target.value = ""; } catch (err) { /* ignore */ }
					addImageFiles(files, cur, setForm);
				}
				nodes.push(h("div", { className: "dsh-tq-field", key: "ct" }, [
					h("span", { key: "l" }, t("tasks.contentLabel")),
					h("textarea", { key: "ta", "data-tq": "task-content", placeholder: mode === "new" ? t("new.contentPlaceholder") : undefined, value: f.content || "", onChange: function (e) { setF({ content: e.target.value }); } })
				]));
				// v0.19.0（#423 图片更新删除）：新建与编辑共用附件区（已有项标「已有」、可移除；新图带缩略图；均可拖拽/粘贴）
				var atts = Array.isArray(f.attachments) ? f.attachments : [];
				nodes.push(h("div", { className: "dsh-tq-field", key: "att" }, [
					h("span", { key: "l" }, t("tasks.attachments")),
					h("div", { className: "dsh-tq-opts", key: "o" }, [
						h("label", { key: "add", className: "dsh-tq-opt", "data-tq": "attach-add", style: { cursor: "pointer" } }, [
							t("tasks.attachAdd"),
							h("input", { key: "fi", type: "file", accept: TQ_ATTACH_MEDIA.join(","), multiple: true, style: { display: "none" }, "data-tq": "attach-input", onChange: function (e) { onAttachPick(e, f, setF, atts); } })
						]),
						h("span", { key: "hint", className: "dsh-tq-hint", "data-tq": "attach-hint" }, (mode === "new" ? t("tasks.attachHint") : t("tasks.attachEditHint")) + "（" + atts.length + "/" + TQ_ATTACH_MAX + "）")
					]),
					atts.length ? h("div", { className: "dsh-tq-opts", key: "list", "data-tq": "attach-list" }, atts.map(function (a, idx) {
						var isExisting = (typeof a.keep === "number") || a.kind === "existing";
						var label = String(a.name || "").slice(0, 28) || (isExisting ? (a.type === "file" ? "原文件" : "原图片") + " " + (idx + 1) : (a.mediaType || "image"));
						var size = tqSizeText(a.bytes);
						return h("span", { key: "a" + idx, className: "dsh-tq-hint", "data-tq": "attach-item", "data-keep": isExisting ? String(a.keep) : void 0, "data-new": isExisting ? void 0 : "1", style: { display: "inline-flex", alignItems: "center", gap: "4px" } }, [
							a.previewUrl ? h("img", { key: "im", src: a.previewUrl, alt: a.name || "", style: { width: "22px", height: "22px", objectFit: "cover", borderRadius: "4px" } }) : null,
							isExisting ? h("span", { key: "tag", className: "cfg-chip", style: { fontSize: "10px" } }, t("tasks.attachExisting")) : null,
							h("span", { key: "nm", title: a.name || label }, label + (size ? " · " + size : "")),
							h("button", { key: "x", type: "button", className: "dsh-tq-x", "data-tq": "attach-remove", "aria-label": "移除 " + label, onClick: function () { setF({ attachments: atts.filter(function (_, i) { return i !== idx; }) }); } }, "✕")
						]);
					})) : null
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
				// v0.25.0（0.4 显式工作区）：新建会话目标可选显式 workspaceId；空 = 自动（服务端按入队会话/唯一工作区，不猜）
				if (f.targetMode !== "session") {
					var wsRows = tqWorkspaceRows(props);
					nodes.push(h("div", { className: "dsh-tq-field", key: "ws" }, [
						h("span", { key: "l" }, t("tasks.workspace")),
						h("select", {
							key: "s", className: "dsh-tq-input", "data-tq": "task-workspace",
							value: f.workspaceId || "",
							onChange: function (e) { setF({ workspaceId: e.target.value }); }
						}, [h("option", { key: "auto", value: "" }, t("tasks.workspaceAuto"))].concat(wsRows.map(function (w) {
							return h("option", { key: w.id, value: w.id }, w.title + (w.path ? " · " + w.path : ""));
						}))),
						h("p", { key: "h", className: "dsh-tq-hint" }, t("tasks.workspaceHint"))
					]));
				}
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
				// v0.18.1：整个表单作为拖拽落区；粘贴监听只在表单挂载期间存在（v0.19.0 起编辑同样支持）
				return [h(TqAttachDrop, {
					key: "drop",
					dropText: t("tasks.attachDropHint"),
					onAdd: function (files) { addImageFiles(files, Array.isArray(f.attachments) ? f.attachments : [], setF); }
				}, nodes)];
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
				return h("div", { className: "dsh-tq-mask", key: "new" }, h("div", { className: "dsh-tq-modal", role: "dialog", "data-tq": "new-modal" }, [
					h("div", { className: "dsh-tq-modal-h", key: "h" }, [h("span", { key: "t" }, t("new.title")), h("button", { key: "x", type: "button", className: "dsh-tq-x", onClick: function () { upd({ modal: null, form: null }); } }, "✕")]),
					h("div", { className: "dsh-tq-modal-b", key: "b" }, renderTaskFields(f, setForm, "new")),
					h("div", { className: "dsh-tq-modal-f", key: "f" }, [
						h("button", { key: "c", type: "button", className: "dsh-tq-act", onClick: function () { upd({ modal: null, form: null }); } }, t("new.cancel")),
						h("button", { key: "s", type: "button", className: "dsh-tq-pbtn", "data-tq": "task-submit", disabled: ui.busy, onClick: submitNew }, t("new.submit"))
					])
				]));
			}
			function renderCancelModal() {
				var task = ui.cancel; if (!task) return null;
				var owned = task.ownedSession === true;
				var deferred = task.deferredSession === true || ((task.targetMode === "new" || task.targetMode === "new_once" || task.targetMode === "new_each") && !task.sessionId);
				var note = owned ? t("cancel.owned") : (deferred ? t("cancel.deferred") : t("cancel.user"));
				var taskLabel = tqIsTodo(task) ? " 待办" : " #" + task.id;
				return h("div", { className: "dsh-tq-mask", key: "cancel" }, h("div", { className: "dsh-tq-modal", role: "dialog" }, [
					h("div", { className: "dsh-tq-modal-h", key: "h" }, [h("span", { key: "t" }, t("cancel.title") + taskLabel), h("button", { key: "x", type: "button", className: "dsh-tq-x", onClick: function () { upd({ cancel: null }); } }, "✕")]),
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
			// v5（P2）：筛选由平铺 chip 行改「行式分段控件」（data-tq="filter-*" 锚点新增，filter 语义不变）
			function renderChips() {
				var defs = [["all", t("tasks.filter.all")], ["pending", t("tasks.filter.pending")], ["todo", t("tasks.filter.todo")], ["sent", t("tasks.filter.sent")], ["history", t("tasks.filter.history")]];
				return h("div", { className: "cfg-row", key: "filter" }, [
					h("div", { className: "cfg-row-main", key: "m" }, [
						h("span", { className: "cfg-row-t", key: "t" }, t("tasks.filterLabel"))
					]),
					h("div", { className: "cfg-row-ctl", key: "c" }, h("div", { className: "cfg-seg", key: "seg" }, defs.map(function (d) {
						return h("button", { key: d[0], type: "button", className: "cfg-seg-btn", "data-tq": "filter-" + d[0], "aria-pressed": ui.filter === d[0] ? "true" : "false", onClick: function () { upd({ filter: d[0] }); } }, d[1]);
					})))
				]);
			}
			function renderSizeSelect() {
				var sizes = ["20", "50", "100", "all"];
				return h("select", { key: "size", className: "cfg-select", title: t("tasks.historyCount"), value: ui.size === "all" ? "all" : String(ui.size), onChange: function (e) {
					var v = e.target.value; upd({ size: v === "all" ? "all" : parseInt(v, 10), shown: v === "all" ? 100000 : parseInt(v, 10) });
				} }, sizes.map(function (s) {
					return h("option", { key: s, value: s }, s === "all" ? t("tasks.sizeAll") : s + " " + t("tasks.sizeUnit"));
				}));
			}
			var queuedNodes = queuedRows.map(function (x) { return renderRow(x, false); });
			var todoNodes = todoRows.map(function (x) { return renderRow(x, false); });
			var sentNodes = sentRows.map(function (x) { return renderRow(x, false); });
			var histNodes = histAll.slice(0, histShown).map(function (x) { return renderRow(x, true); });
			// v5（2026-12-11 P2）：任务 Tab 行式化 —— 状态 3 行 + 工具 3 行 + 筛选 1 行 + 待办/历史 cfg-list 行式列表
			// v0.18.2（2026-12-11 短信息行压缩）：状态 3 行 → 1 行状态条（≤38px）；窄屏自动换行但高度仍低于 3 行。
			var statusSection = h("section", { className: "cfg-section", key: "status", "data-section": "task-status" }, [
				h("div", { className: "cfg-section-head", key: "h" }, [
					h("h3", { className: "cfg-section-t", key: "t" }, t("tasks.statusTitle"))
				]),
				h("div", { className: "cfg-group dsh-tq-statusbar", key: "g", "data-tq": "statusbar" }, [
					h("span", { className: "dsh-tq-sb-item", key: "time" }, [
						h("i", { className: "dsh-tq-sb-dot", key: "dot", "data-state": peak ? "peak" : "offpeak" }),
						h("b", { key: "b", title: t("tasks.statusTime") }, peak ? t("tasks.statusTimePeak") : t("tasks.statusTimeOffpeak"))
					]),
					h("span", { className: "dsh-tq-sb-item", key: "counts" }, [
						(peak !== undefined ? null : null),
						t("tasks.countPending") + " ", h("b", { key: "p" }, String(pendingN)),
						" · " + t("tasks.countTodo") + " ", h("b", { key: "t" }, String(todoN)),
						" · " + t("tasks.countSent") + " ", h("b", { key: "s" }, String(sentN)),
						" · " + t("tasks.countHistory") + " ", h("b", { key: "h" }, String(histAll.length))
					]),
					h("span", { className: "dsh-tq-sb-item dsh-tq-sb-fallback", key: "fallback" }, [
						t("tasks.statusFallback") + " ",
						h("b", { key: "b", className: "dsh-tq-sb-mono", title: value && value.targetSessionShort ? String(value.targetSessionShort) : "—" }, value && value.targetSessionShort ? String(value.targetSessionShort) : "—")
					])
				])
			]);
			// v0.18.2：工具 3 行 → 1 行工具栏（搜索 + 历史条数 + 新建任务）；派发文案提示降为 12px 说明行。
			var toolsSection = h("section", { className: "cfg-section", key: "tools", "data-section": "task-tools" }, [
				h("div", { className: "cfg-section-head", key: "h" }, [
					h("h3", { className: "cfg-section-t", key: "t" }, t("tasks.toolsTitle"))
				]),
				h("div", { className: "cfg-group dsh-tq-toolbar", key: "g", "data-tq": "toolbar" }, [
					h("input", { key: "q", className: "cfg-input dsh-tq-search", type: "search", "aria-label": t("tasks.searchLabel"), placeholder: t("tasks.search"), value: ui.query, onChange: function (e) { upd({ query: e.target.value }); } }),
					renderSizeSelect(),
					h("button", { key: "new", type: "button", className: "cfg-btn cfg-btn-primary", onClick: openNew }, t("tasks.new"))
				]),
				h("p", { className: "dsh-tq-toolhint", key: "hint" }, t("new.hint"))
			]);
			var filterSection = h("section", { className: "cfg-section", key: "filter", "data-section": "task-filter" }, [renderChips()]);
			// v0.19.0（#423）：排队任务 / 待办 / 已派发分区（待办不算排队任务，已派发也不混在排队里）；all 时只显示非空分区，筛选态保留空态提示
			var showQueuedSection = ui.filter === "pending" || (ui.filter === "all" && (queuedRows.length > 0 || (todoRows.length === 0 && sentRows.length === 0)));
			var showTodoSection = ui.filter === "todo" || (ui.filter === "all" && todoRows.length > 0);
			var showSentSection = ui.filter === "sent" || (ui.filter === "all" && sentRows.length > 0);
			var queuedSection = showQueuedSection ? h("section", { className: "cfg-section", key: "pending", "data-section": "task-pending" }, [
				h("div", { className: "cfg-section-head", key: "h" }, [
					h("h3", { className: "cfg-section-t", key: "t" }, t("tasks.pendingTitle")),
					h("span", { className: "cfg-section-meta", key: "meta", "data-tq": "queued-count" }, String(queuedRows.length))
				]),
				queuedNodes.length
					? h("div", { className: "cfg-list", key: "list" }, queuedNodes)
					: h("div", { className: "cfg-empty", key: "em" }, t("tasks.empty"))
			]) : null;
			var todoSection = showTodoSection ? h("section", { className: "cfg-section", key: "todo", "data-section": "task-todo" }, [
				h("div", { className: "cfg-section-head", key: "h" }, [
					h("h3", { className: "cfg-section-t", key: "t" }, t("tasks.todoTitle")),
					h("span", { className: "cfg-section-meta", key: "meta", "data-tq": "todo-count" }, String(todoRows.length))
				]),
				todoNodes.length
					? h("div", { className: "cfg-list", key: "list" }, todoNodes)
					: h("div", { className: "cfg-empty", key: "em" }, t("tasks.empty"))
			]) : null;
			var sentSection = showSentSection ? h("section", { className: "cfg-section", key: "sent", "data-section": "task-sent" }, [
				h("div", { className: "cfg-section-head", key: "h" }, [
					h("h3", { className: "cfg-section-t", key: "t" }, t("tasks.sentTitle")),
					h("span", { className: "cfg-section-meta", key: "meta", "data-tq": "sent-count" }, String(sentRows.length))
				]),
				sentNodes.length
					? h("div", { className: "cfg-list", key: "list" }, sentNodes)
					: h("div", { className: "cfg-empty", key: "em" }, t("tasks.empty"))
			]) : null;
			var historySection = h("section", { className: "cfg-section", key: "history", "data-section": "task-history" }, [
				h("div", { className: "cfg-section-head", key: "h" }, [
					h("h3", { className: "cfg-section-t", key: "t" }, t("tasks.historyTitle")),
					h("span", { className: "cfg-section-meta", key: "meta", "data-tq": "history-count" }, t("tasks.historyCount") + " " + histShown + " / " + histAll.length + " " + t("tasks.sizeUnit"))
				]),
				histNodes.length
					? h("div", { className: "cfg-list", key: "list" }, histNodes)
					: h("div", { className: "cfg-empty", key: "em" }, t("tasks.historyEmpty")),
				(ui.size !== "all" && histShown < histAll.length)
					? h("div", { className: "cfg-row", key: "lm" }, h("div", { className: "cfg-row-ctl", key: "c" }, h("button", { type: "button", className: "cfg-btn cfg-btn-sm", onClick: function () { upd(function (prev) { return { shown: prev.shown + 50 }; }); toast(t("toast.loaded")); } }, t("tasks.loadMore"))))
					: null
			]);
			return h("div", { className: "dsh-tq-panel", "data-tq-panel": "1" }, [
				statusSection,
				toolsSection,
				filterSection,
				ui.loading && !value ? h("div", { key: "ld", className: "cfg-empty" }, t("tasks.loading")) : null,
				ui.error ? h("div", { key: "er", className: "cfg-note", "data-tone": "warn" }, String(t("tasks.error") || "") + String(ui.error)) : null,
				queuedSection,
				todoSection,
				sentSection,
				historySection,
				ui.toast ? h("div", { key: "toast", className: "dsh-tq-toast", "data-tone": ui.toastTone || "ok", role: "status", "aria-live": "polite" }, ui.toast) : null,
				ui.modal === "new" ? renderNewModal() : null,
				ui.pick ? renderPick() : null,
				ui.cancel ? renderCancelModal() : null
			]);
		}

		function PanelPage(props) {
			var t = props.pageT || props.t;
			// v5（2026-12-11 P2）：页面级 4 Tab —— 任务 / 错峰 / 文案 / 高级；Tab 记忆存 localStorage。
			//   兼容旧两 Tab 的 "settings" 值（映射到「高级」），避免旧值/桩值落到空面板。
			var tabState = React.useState(function () {
				try {
					var v = localStorage.getItem("dsh-pp-tab:taskqueue");
					if (v === "settings") v = "adv";
					return v || "tasks";
				} catch (e) { return "tasks"; }
			});
			var tab = tabState[0] === "settings" ? "adv" : tabState[0];
			function setTab(next) {
				tabState[1](next);
				try { localStorage.setItem("dsh-pp-tab:taskqueue", next); } catch (e) { /* 忽略 */ }
			}
			function tabPanel(key, children) {
				return tab === key ? h("div", { className: "cfg-tabpanel", key: key, "data-tab": key }, children) : null;
			}
			function settingsCard(key) {
				return h(TaskQueueCard, Object.assign({}, props, { key: "settings-" + key, cardTab: key, hideEntryRow: true }));
			}
			var tabBar = h("div", { className: "cfg-tabs", role: "tablist", key: "tabs", "data-tq": "page-tabs" }, [
				h("button", { key: "tasks", type: "button", role: "tab", className: "cfg-tab", "aria-selected": tab === "tasks" ? "true" : "false", onClick: function () { setTab("tasks"); } }, t("tab.tasks")),
				h("button", { key: "offpeak", type: "button", role: "tab", className: "cfg-tab", "aria-selected": tab === "offpeak" ? "true" : "false", onClick: function () { setTab("offpeak"); } }, t("tab.offpeak")),
				h("button", { key: "copy", type: "button", role: "tab", className: "cfg-tab", "aria-selected": tab === "copy" ? "true" : "false", onClick: function () { setTab("copy"); } }, t("tab.copy")),
				h("button", { key: "adv", type: "button", role: "tab", className: "cfg-tab", "aria-selected": tab === "adv" ? "true" : "false", onClick: function () { setTab("adv"); } }, t("tab.adv"))
			]);
			return h("div", { className: "dsh-pp-page", "data-pp-page": PKG }, [
				h("div", { className: "dsh-pp-inner", key: "in" }, [
					h("div", { className: "dsh-pp-head", key: "hh" }, [
						h("span", { className: "dsh-pp-ico", key: "i" }, h(TASKQUEUE_ICON, { size: 22 })),
						h("div", { className: "dsh-pp-headtext", key: "tx" }, [
							h("div", { className: "dsh-pp-title", key: "tt" }, t("page.title")),
							h("div", { className: "dsh-pp-sub", key: "s" }, t("page.sub"))
						])
					]),
					// 依赖提示常驻页头（不藏进 Tab）
					depNotice(),
					h(EntryRow, { key: "entry", useTaskQueue: props.useTaskQueue, savePluginUi: props.savePluginUi, entryT: t, t: t }),
					tabBar,
					h("div", { className: "dsh-pp-body", key: "b" }, [
						tabPanel("tasks", [h(TaskQueuePanel, Object.assign({}, props, { key: "panel" }))]),
						tabPanel("offpeak", [settingsCard("offpeak")]),
						tabPanel("copy", [settingsCard("copy")]),
						tabPanel("adv", [settingsCard("adv")])
					])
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
		/**
		 * 0.3.0 会话面板分栏（2026-12-14 面板分栏批）：把队列三行读数（排队/已派发/历史）放到右侧会话面板。
		 *   只读分栏，数据走既有队列自有 RPC（queue/list），不新增宿主接触点；
		 *   分栏仅在面板打开时挂载，挂载即取 + 30s 轮询；无任务时不渲染，分栏标题随宿主隐藏。
		 */
		// ═══════════════════════════════════════════════════════════════════
		// v0.21.x 会话面板活动分栏「本会话任务」（2026-12-16 用户验收方案 A；showOnIsland=false 只分栏）
		//   · id 不能叫 taskqueue（静态四行分栏已占用，官方 projectSections 按 id 去重）；用 taskqueue-session-tasks。
		//   · order=350（后台任务 300 之后）；标题「本会话任务 / Session tasks」；静态四行保留不动。
		//   · 数据只走既有 controller.listTasks()（/queue list）；共享 15s 轮询，首订阅立即拉、末退订停；
		//     失败保留上次结果 + 提示；不假绿；不新增宿主直连/RPC。
		//   · 取消只对 pending 全部 + dispatched&&queuedSending；A 方案 actions 槽自定义「取消」两击确认；
		//     不可取消行自绘 goto 箭头；取消走既有 controller.cancelTaskById（/queue cancel）。
		// ═══════════════════════════════════════════════════════════════════
		var TQ_ACTIVITY_ID = "taskqueue-session-tasks";
		var TQ_ACTIVITY_ORDER = 350;
		var TQ_ACTIVITY_POLL_MS = 15000;
		var TQ_ACTIVITY_CANCEL_FAIL_MS = 2600;
		var TQ_ACTIVITY_RECENT_CANCEL_MS = 20000; // 取消成功后短暂过滤旧列表（防 in-flight 轮询把已取消行“复活”）
		var TQ_ACTIVITY_TIER = { attention: 0, running: 1, waiting: 2 };
		function tqActivityT(t) { return typeof t === "function" ? t : function (k) { return k; }; }
		function tqActivityS(t, key, fallback) {
			try { var v = t(key); return v == null || v === key ? fallback : v; } catch (e) { return fallback; }
		}
		/** 任务态 → 活动状态；done/failed/cancelled 等终态返回 null（不进活动栏）。 */
		function tqActivityStatus(task) {
			if (!task || task.id == null) return null;
			if (task.status === "pending" || task.status === "dispatched") return "waiting";
			if (task.status === "running") return "running";
			if (task.status === "waiting_human") return "attention";
			return null;
		}
		/** 可取消判定：pending 全部 + dispatched 且消息仍在收件箱（queuedSending===true）。 */
		function tqActivityCancelable(task) {
			if (!task) return false;
			return task.status === "pending" || (task.status === "dispatched" && task.queuedSending === true);
		}
		/** 活动项权重：>10 项自动折叠时优先折等待类，保留 attention/running（官方按折叠项总权重低→高折）。 */
		function tqActivityWeight(status) {
			return status === "waiting" ? 1 : 2;
		}
		function tqActivityTaskId(itemId) {
			var s = String(itemId == null ? "" : itemId);
			return s.indexOf("tq-") === 0 ? Number(s.slice(3)) : Number(s);
		}
		function tqActivityContent(task) {
			var c = String(task && task.content != null ? task.content : "").trim();
			return c || ("#" + String(task && task.id != null ? task.id : "?"));
		}
		function tqActivityTargetFull(task, t) {
			var mode = task.targetMode === "new_each" ? "new_each" : (task.targetMode === "new_once" || task.targetMode === "new") ? "new_once" : "session";
			if (task.sessionId && (mode === "session" || mode === "new_once")) {
				var nm = task.sessionShort ? String(task.sessionShort) : String(task.sessionId);
				return tqActivityS(t, mode === "new_once" ? "sessionTasks.targetNewOnce" : "sessionTasks.targetReuse", mode === "new_once" ? "create & reuse" : "reuse session") + " · " + nm;
			}
			if (mode === "new_each") return tqActivityS(t, "sessionTasks.targetNewEach", "new each run") + " · " + tqActivityS(t, "sessionTasks.targetPending", "to be created");
			return tqActivityS(t, "sessionTasks.targetNewOnce", "create & reuse") + " · " + tqActivityS(t, "sessionTasks.targetPending", "to be created");
		}
		function tqActivityCondFull(task, t) {
			if (tqIsTodo(task)) return tqActivityS(t, "sessionTasks.condTodo", "no dispatch condition (todo)");
			if (task.status === "dispatched") return task.queuedSending === true
				? tqActivityS(t, "sessionTasks.condDispatchedPickup", "dispatched (message in inbox, awaiting pickup)")
				: tqActivityS(t, "sessionTasks.condDispatchedInbox", "dispatched (message in inbox, not cancellable)");
			if (task.status === "running") return tqActivityS(t, "sessionTasks.condRunning", "mechanical task (running)");
			if (task.status === "waiting_human") return tqActivityS(t, "sessionTasks.condAttention", "mechanical task (waiting_human)");
			if (task.trigger === "restart") return tqActivityS(t, "sessionTasks.condRestart", "after container restart");
			if (task.scheduledAt) return tqActivityS(t, "sessionTasks.condScheduled", "scheduled time") + " · " + (tqTime(task.scheduledAt) || "—") + (task.repeatText ? " · " + task.repeatText : "") + (task.deferToOffpeak === true ? " · " + tqActivityS(t, "sessionTasks.deferOffpeak", "defer to off-peak") : "");
			return tqActivityS(t, "sessionTasks.condOffpeak", "auto-dispatch off-peak");
		}
		function tqActivityText(task, status, t) {
			var content = tqActivityContent(task);
			if (status === "attention") return tqActivityS(t, "sessionTasks.attentionPrefix", "Awaiting sign-off") + " · " + content;
			if (status === "running") return tqActivityS(t, "sessionTasks.runningPrefix", "Running") + " · " + content;
			if (task.status === "dispatched") {
				return task.queuedSending === true
					? tqActivityS(t, "sessionTasks.dispatchedPickup", "Dispatched · awaiting pickup") + "：" + content
					: tqActivityS(t, "sessionTasks.dispatchedInbox", "Dispatched · in inbox (not cancellable)");
			}
			if (tqIsTodo(task)) return tqActivityS(t, "sessionTasks.todoPrefix", "Todo · no condition") + "：" + content;
			if (task.trigger === "restart") return tqActivityS(t, "sessionTasks.restartPrefix", "After restart") + " · " + content;
			if (task.scheduledAt) {
				var head = tqActivityS(t, "sessionTasks.scheduledPrefix", "Scheduled") + " " + (tqTime(task.scheduledAt) || "—");
				if (task.repeatText) head += " · " + task.repeatText;
				if (task.deferToOffpeak === true) head += " · " + tqActivityS(t, "sessionTasks.deferOffpeak", "defer to off-peak");
				return head + " · " + content;
			}
			return tqActivityS(t, "sessionTasks.offpeakPrefix", "Off-peak") + " · " + content;
		}
		function tqActivityTime(task, status, t) {
			if (status === "attention") return tqActivityS(t, "sessionTasks.timeJustNow", "now");
			var iso = status === "running" ? (task.acceptedAt || task.createdAt) : task.createdAt;
			var ms = Date.parse(iso);
			if (!isNaN(ms)) return ms; // running=官方计时；waiting 数值官方不显示，仅用于排序
			return undefined;
		}
		/** 纯映射：单个任务 → 官方 SessionPanelActivityItem（终态/非本会话→null）。 */
		function tqActivityItem(task, sessionId, t, openPanel) {
			t = tqActivityT(t);
			var status = tqActivityStatus(task);
			if (!status) return null;
			var content = tqActivityContent(task);
			var mech = status === "running" || status === "attention";
			var lines = [
				tqActivityS(t, mech ? "sessionTasks.detailType" : "sessionTasks.detailCond", mech ? "Type" : "Condition") + "：" + tqActivityCondFull(task, t),
				tqActivityS(t, mech ? "sessionTasks.detailTargetShort" : "sessionTasks.detailTarget", mech ? "Target" : "Target session") + "：" + tqActivityTargetFull(task, t),
				tqActivityS(t, "sessionTasks.detailCreated", "Created") + "：" + (tqTime(task.createdAt) || "—")
			];
			return {
				id: "tq-" + String(task.id),
				status: status,
				text: tqActivityText(task, status, t),
				title: content,
				time: tqActivityTime(task, status, t),
				weight: tqActivityWeight(status),
				details: { title: content, description: lines },
				action: { kind: "goto", onClick: function () { if (typeof openPanel === "function") openPanel(); } }
			};
		}
		/** 纯映射：任务列表 + 会话 id → 排序后的活动项（本会话相关、未终态、按 id 去重；空→[]）。 */
		function tqActivityItems(tasks, sessionId, t, openPanel) {
			t = tqActivityT(t);
			var sid = String(sessionId == null ? "" : sessionId);
			var list = Array.isArray(tasks) ? tasks : [];
			var seen = {};
			var out = [];
			for (var i = 0; i < list.length; i++) {
				var task = list[i];
				if (!task || task.id == null) continue;
				var key = "tq-" + String(task.id);
				if (seen[key]) continue;
				var related = (task.sessionId != null && String(task.sessionId) === sid) || (task.createdBySessionId != null && String(task.createdBySessionId) === sid);
				if (!related) continue;
				var item = tqActivityItem(task, sid, t, openPanel);
				if (!item) continue;
				seen[key] = true;
				out.push(item);
			}
			out.sort(function (a, b) {
				var d = (TQ_ACTIVITY_TIER[a.status] || 0) - (TQ_ACTIVITY_TIER[b.status] || 0);
				if (d !== 0) return d;
				var at = typeof a.time === "number" ? a.time : undefined;
				var bt = typeof b.time === "number" ? b.time : undefined;
				if (at === bt) return 0;
				if (at === undefined) return 1;
				if (bt === undefined) return -1;
				return bt - at;
			});
			return out;
		}
		/** 操作提示条（取消成功/失败/读取失败）；复用单节点；无宿主 toast 依赖。 */
		function tqActivityShowToast(msg) {
			try {
				if (typeof document === "undefined" || !document.body) return;
				var el = document.getElementById("dsh-tq-act-toast");
				if (!el) {
					el = document.createElement("div");
					el.id = "dsh-tq-act-toast";
					el.className = "dsh-tq-act-toast";
					el.setAttribute("role", "status");
					el.setAttribute("aria-live", "polite");
					document.body.appendChild(el);
				}
				el.textContent = String(msg == null ? "" : msg);
				el.classList.add("is-show");
				if (tqActivityShowToast._timer) clearTimeout(tqActivityShowToast._timer);
				tqActivityShowToast._timer = setTimeout(function () { try { el.classList.remove("is-show"); } catch (e) {} }, 2400);
			} catch (e) { /* 提示失败不影响取消 */ }
		}
		/**
		 * 创建「本会话任务」活动源：共享轮询 + 每会话稳定快照 + 取消状态机 + actions 组件。
		 * @param {{controller: object, t: Function, openPanel?: Function}} opts
		 */
		function tqCreateSessionTasksActivity(opts) {
			opts = opts || {};
			var controller = opts.controller || {};
			var t = tqActivityT(opts.t);
			var openPanel = typeof opts.openPanel === "function" ? opts.openPanel : function () {};
			var tasks = [];
			var tasksSig = "";
			var loaded = false;
			var error = null;
			var inflight = null;
			var timer = null;
			var disposed = false;
			var listeners = new Set();
			var snapshotCache = {};
			var cancelPhases = {};
			var cancelTimers = {};
			var recentlyCanceled = {};
			var rev = 0;
			var lastErrorToastAt = 0;
			var store = createSnapshotStore({ rev: 0, tasks: [], loaded: false, error: null, cancel: {} });
			function copyCancel() { var o = {}; for (var k in cancelPhases) if (Object.prototype.hasOwnProperty.call(cancelPhases, k)) o[k] = cancelPhases[k]; return o; }
			function publish() {
				rev += 1;
				store.set({ rev: rev, tasks: tasks, loaded: loaded, error: error, cancel: copyCancel() });
			}
			function notify() {
				publish();
				listeners.forEach(function (fn) { try { fn(); } catch (e) { /* 订阅者异常不影响其它 */ } });
			}
			function filterRecentCanceled(list) {
				var now = Date.now();
				var out = [];
				for (var i = 0; i < list.length; i++) {
					var t = list[i];
					if (!t || t.id == null) continue;
					var k = String(t.id);
					var ts = recentlyCanceled[k];
					if (ts != null && now - ts < TQ_ACTIVITY_RECENT_CANCEL_MS) continue; // 旧列表里的已取消任务先过滤
					if (ts != null) delete recentlyCanceled[k];
					out.push(t);
				}
				for (var key in recentlyCanceled) {
					if (Object.prototype.hasOwnProperty.call(recentlyCanceled, key) && now - recentlyCanceled[key] >= TQ_ACTIVITY_RECENT_CANCEL_MS) delete recentlyCanceled[key];
				}
				return out;
			}
			function snapshotFor(sid) {
				var cached = snapshotCache[sid];
				if (cached && cached.tasks === tasks) return cached.items;
				var items = tqActivityItems(tasks, sid, t, openPanel);
				snapshotCache[sid] = { tasks: tasks, items: items };
				return items;
			}
			function degrade(err) {
				error = String((err && err.message) || err || "list failed");
				var now = Date.now();
				if (now - lastErrorToastAt > 30000) { lastErrorToastAt = now; tqActivityShowToast(tqActivityS(t, "sessionTasks.loadFailedToast", "Failed to read session tasks; retrying (keeping last result)")); }
				notify();
			}
			function refreshNow() {
				if (inflight) return inflight;
				inflight = Promise.resolve().then(function () { return controller.listTasks(); }).then(function (res) {
					if (!(res && res.ok && res.value && Array.isArray(res.value.tasks))) {
						throw new Error(res && res.error && res.error.message ? String(res.error.message) : "list failed");
					}
					var next = filterRecentCanceled(res.value.tasks);
					var sig = JSON.stringify(next);
					loaded = true;
					if (sig !== tasksSig) {
						tasks = next; tasksSig = sig; error = null; snapshotCache = {};
						notify();
					} else if (error !== null) {
						error = null; notify();
					}
					return true;
				}, function (err) { degrade(err); return false; }).then(function (ok) { inflight = null; return ok; }, function (err) { inflight = null; degrade(err); return false; });
				return inflight;
			}
			function subscribe(listener) {
				if (typeof listener !== "function") return function () {};
				listeners.add(listener);
				if (listeners.size === 1 && !disposed) {
					if (!timer) timer = setInterval(function () { if (listeners.size > 0) refreshNow(); }, TQ_ACTIVITY_POLL_MS);
					refreshNow();
				}
				return function () {
					listeners.delete(listener);
					if (listeners.size === 0 && timer) { clearInterval(timer); timer = null; }
				};
			}
			function observe(sessionId) {
				var sid = String(sessionId == null ? "" : sessionId);
				return { getSnapshot: function () { return snapshotFor(sid); }, subscribe: subscribe };
			}
			function setCancelPhase(itemId, phase) {
				if (phase) cancelPhases[itemId] = phase; else delete cancelPhases[itemId];
				notify();
			}
			function failCancel(itemId, task, msg) {
				cancelPhases[itemId] = "failed";
				notify();
				var content = task && task.content ? String(task.content).trim() : "";
				var shortContent = content.length > 40 ? content.slice(0, 40) + "…" : content;
				tqActivityShowToast(tqFmt(tqActivityS(t, "sessionTasks.cancelFailedToast", "Cancel failed: %s"), shortContent || tqActivityS(t, "sessionTasks.cancel", "Cancel")));
				if (cancelTimers[itemId]) clearTimeout(cancelTimers[itemId]);
				cancelTimers[itemId] = setTimeout(function () {
					delete cancelTimers[itemId];
					if (cancelPhases[itemId] === "failed") { delete cancelPhases[itemId]; notify(); }
				}, TQ_ACTIVITY_CANCEL_FAIL_MS);
			}
			/** 两击确认：idle→armed（仅更新按钮态）；armed→busy→调 /queue cancel；失败 failed 2.6s 复位。 */
			function cancel(sessionId, itemId) {
				var id = String(itemId == null ? "" : itemId);
				var phase = cancelPhases[id];
				if (phase === "busy") return "busy";
				if (phase !== "armed") { cancelPhases[id] = "armed"; notify(); return "armed"; }
				var taskId = tqActivityTaskId(id);
				var task = null;
				for (var i = 0; i < tasks.length; i++) { if (tasks[i] && String(tasks[i].id) === String(taskId)) { task = tasks[i]; break; } }
				if (!task || !tqActivityCancelable(task)) { delete cancelPhases[id]; notify(); return "noop"; }
				cancelPhases[id] = "busy";
				notify();
				Promise.resolve().then(function () { return controller.cancelTaskById(taskId); }).then(function (res) {
					if (res && res.ok) {
						delete cancelPhases[id];
						if (cancelTimers[id]) { clearTimeout(cancelTimers[id]); delete cancelTimers[id]; }
						recentlyCanceled[String(taskId)] = Date.now(); // 防 in-flight 旧列表复活已取消行
						tasks = tasks.filter(function (x) { return !(x && String(x.id) === String(taskId)); });
						tasksSig = JSON.stringify(tasks);
						snapshotCache = {};
						notify();
						var content = task && task.content ? String(task.content).trim() : "";
						var shortContent = content.length > 40 ? content.slice(0, 40) + "…" : content;
						tqActivityShowToast(tqFmt(tqActivityS(t, "sessionTasks.cancelled", "Cancelled: %s"), shortContent || ("#" + String(taskId))));
						refreshNow();
					} else {
						failCancel(id, task, res && res.error && res.error.message);
					}
				}, function (err) { failCancel(id, task, err && err.message); });
				return "busy";
			}
			/** actions 槽组件（A 方案）：可取消→自定义「取消」按钮；不可取消→自绘 goto 箭头按钮。 */
			function SessionTasksActions(props) {
				props = props || {};
				var itemId = props.itemId != null ? String(props.itemId) : "";
				var snap = null;
				try { if (typeof props.useSessionTasks === "function") snap = props.useSessionTasks(function (s) { return s; }); } catch (e) { snap = null; }
				if (!snap) snap = store.getSnapshot();
				var taskId = tqActivityTaskId(itemId);
				var task = null;
				var list = (snap && snap.tasks) || [];
				for (var i = 0; i < list.length; i++) { if (list[i] && String(list[i].id) === String(taskId)) { task = list[i]; break; } }
				var phase = (snap && snap.cancel && snap.cancel[itemId]) || "idle";
				var content = task ? tqActivityContent(task) : "";
				var shortContent = content.length > 40 ? content.slice(0, 40) + "…" : content;
				function onCancelClick(ev) {
					try { ev.stopPropagation(); ev.preventDefault(); } catch (e) {}
					cancel(sessionIdOf(props), itemId);
				}
				function onOpenClick(ev) {
					try { ev.stopPropagation(); ev.preventDefault(); } catch (e) {}
					try { openPanel(); } catch (e) {}
					try { if (typeof props.dismissOverlay === "function") props.dismissOverlay(); } catch (e) {}
				}
				if (task && tqActivityCancelable(task)) {
					var label = phase === "busy" ? tqActivityS(t, "sessionTasks.cancelling", "Cancelling…")
						: phase === "failed" ? tqActivityS(t, "sessionTasks.cancelFailed", "Cancel failed")
							: phase === "armed" ? tqActivityS(t, "sessionTasks.confirmCancel", "Confirm cancel")
								: tqActivityS(t, "sessionTasks.cancel", "Cancel");
					var aria = phase === "busy" ? tqFmt(tqActivityS(t, "sessionTasks.ariaBusy", "Cancelling task: %s"), shortContent)
						: phase === "failed" ? tqFmt(tqActivityS(t, "sessionTasks.ariaFailed", "Cancel failed, click again to retry: %s"), shortContent)
							: phase === "armed" ? tqFmt(tqActivityS(t, "sessionTasks.ariaConfirm", "Click again to confirm cancel: %s"), shortContent)
								: tqFmt(tqActivityS(t, "sessionTasks.ariaCancel", "Cancel task: %s"), shortContent);
					return h("button", {
						type: "button",
						className: "dsh-tq-act-cancel" + (phase === "armed" ? " is-armed" : "") + (phase === "busy" ? " is-busy" : "") + (phase === "failed" ? " is-failed" : ""),
						"data-tq": "activity-cancel",
						"data-item-id": itemId,
						"data-phase": phase,
						"aria-label": aria,
						title: aria,
						disabled: phase === "busy",
						onClick: onCancelClick
					}, label);
				}
				var openLabel = tqActivityS(t, "sessionTasks.ariaOpenQueue", "Open task queue");
				return h("button", {
					type: "button",
					className: "dsh-tq-act-arrow",
					"data-tq": "activity-goto",
					"data-item-id": itemId,
					"aria-label": openLabel,
					title: openLabel,
					onClick: onOpenClick
				}, h("svg", { viewBox: "0 0 16 16", width: 14, height: 14, fill: "none", "aria-hidden": "true" }, h("path", { d: "M5 11L11 5M11 5H6M11 5V10", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" })));
			}
			function sessionIdOf(props) {
				if (props && props.sessionId != null) return String(props.sessionId);
				return "";
			}
			var definition = {
				id: TQ_ACTIVITY_ID,
				title: function () { return tqActivityS(t, "sessionTasks.title", "Session tasks"); },
				order: TQ_ACTIVITY_ORDER,
				showOnIsland: false,
				observe: observe
			};
			return {
				definition: definition,
				store: store,
				Actions: SessionTasksActions,
				observe: observe,
				cancel: cancel,
				refreshNow: refreshNow,
				snapshot: function (sessionId) { return snapshotFor(String(sessionId == null ? "" : sessionId)); },
				getState: function () { return store.getSnapshot(); },
				dispose: function () { disposed = true; if (timer) { clearInterval(timer); timer = null; } listeners.clear(); }
			};
		}
		/** 挂载：actions 槽（key=taskqueue-session-tasks）+ 可选注入 sessionPanelActivities 注册活动。 */
		function tqMountSessionTasksActivity(ctx, controller, t) {
			var activity = tqCreateSessionTasksActivity({ controller: controller, t: t, openPanel: function () { return openPanelViaLayout(ctx, PANEL_ID); } });
			var activityRegistered = false;
			var disposeActivity = null;
			try {
				if (ctx && ctx.slots && typeof ctx.slots.inject === "function" && typeof ctx.slots.register === "function") {
					ctx.slots.inject("conversation.session.panel.activity.item.actions", function () {
						return ctx.slots.register({
							name: "conversation.session.panel.activity.item.actions",
							key: TQ_ACTIVITY_ID,
							inject: function () { return { hooks: { sessionTasks: activity.store } }; }
						}, activity.Actions);
					});
				}
			} catch (e) {
				try { console.warn("[dsh-taskqueue] 本会话任务 actions 槽注册跳过: " + String((e && e.message) || e)); } catch (e2) { /* 忽略 */ }
			}
			function registerWith(service) {
				if (activityRegistered || !service || typeof service.register !== "function") return false;
				var off = service.register(activity.definition);
				activityRegistered = true;
				disposeActivity = typeof off === "function" ? off : null;
				return true;
			}
			function cleanup() {
				if (disposeActivity) { try { disposeActivity(); } catch (e) { /* 忽略 */ } disposeActivity = null; }
				activityRegistered = false;
			}
			try {
				if (ctx && typeof ctx.inject === "function") {
					ctx.inject(["sessionPanelActivities"], function (scope) {
						var svc = scope && scope.sessionPanelActivities;
						if (scope && typeof scope.effect === "function") {
							scope.effect(function () { registerWith(svc); return cleanup; }, "taskqueue: session tasks activity");
						} else {
							registerWith(svc);
						}
					});
				} else {
					var svc2 = null;
					try { svc2 = ctx && typeof ctx.get === "function" ? ctx.get("sessionPanelActivities", false) : null; } catch (e) { svc2 = null; }
					if (svc2 && ctx && typeof ctx.effect === "function") {
						ctx.effect(function () { registerWith(svc2); return cleanup; }, "taskqueue: session tasks activity");
					} else if (svc2) {
						registerWith(svc2);
					} else {
						try { console.warn("[dsh-taskqueue] sessionPanelActivities 不可用，本会话任务活动分栏跳过"); } catch (e) { /* 忽略 */ }
					}
				}
			} catch (e) {
				try { console.warn("[dsh-taskqueue] 本会话任务活动分栏注册跳过: " + String((e && e.message) || e)); } catch (e2) { /* 忽略 */ }
			}
			return activity;
		}
		function makePanelSection(controller, t) {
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
			return function TaskQueuePanelSection() {
				var stateS = React.useState(null);
				var state = stateS[0];
				var setState = stateS[1];
				React.useEffect(function () {
					var alive = true;
					var timer = null;
					function load() {
						Promise.resolve(controller.listTasks()).then(function (res) {
							if (!alive) return;
							var v = res && res.ok && res.value ? res.value : null;
							setState({ tasks: v && Array.isArray(v.tasks) ? v.tasks : [], at: Date.now() });
							timer = setTimeout(load, 30000);
						}, function () {
							if (!alive) return;
							timer = setTimeout(load, 30000);
						});
					}
					load();
					return function () { alive = false; if (timer) clearTimeout(timer); };
				}, []);
				var tasks = state && Array.isArray(state.tasks) ? state.tasks : [];
				if (!tasks.length) return null;
				// v0.19.0（#423）：待办不计入排队等待，单独一行显示
				var pending = 0, todo = 0, sent = 0, hist = 0;
				for (var i = 0; i < tasks.length; i++) {
					var tk = tasks[i];
					var st = tk && tk.status;
					if (st === "pending") { if (tqIsTodo(tk)) todo++; else pending++; }
					else if (st === "dispatched") sent++;
					else hist++;
				}
				return React.createElement("div", { style: { display: "flex", flexDirection: "column", padding: "0 2px" } },
					row("●", t("panel.pending"), t("panel.rows", { count: pending }), pending > 0 ? t("panel.detailPending") : ""),
					row("○", t("panel.todo"), t("panel.rows", { count: todo }), todo > 0 ? t("panel.detailTodo") : ""),
					row("→", t("panel.sent"), t("panel.rows", { count: sent }), ""),
					row("✓", t("panel.history"), t("panel.rows", { count: hist }), "")
				);
			};
		}

		// ================= v0.25.0（0.4 槽）：工作区动作与任务绑定/队列脉搏 =================
		// 0.4 真实槽契约：
		//   sidebar.workspaces.header.action（root 列表槽；owner props { busy, addWorkspace }；一个 16px 图标按钮 + Tooltip）
		//   conversation.session.panel.environment.row（session 列表槽；inject 收 sessionId；行渲染在 EnvironmentSection）
		// 0.3 无这两个槽（或槽未声明）⇒ slots.inject 不回调/抛错时静默跳过，绝不影响旧槽与既有功能。
		function tqLabel(t, key, fallback) {
			try {
				var v = typeof t === "function" ? t(key) : null;
				return typeof v === "string" && v && v !== key ? v : fallback;
			} catch (e) { return fallback; }
		}
		function tqPrimitives() {
			try { return require("@deepseek-ai/dsh-client-ui-primitives") || null; } catch (e) { return null; }
		}
		/** 安装两个 0.4 槽；返回注册结果（供 apply 与探针使用），任何失败都吞掉并如实记入结果。 */
		function tqInstallWorkspaceSlots(ctx, deps) {
			deps = deps || {};
			var result = { headerAction: false, environmentRow: false, skipped: [], errors: [] };
			function safeInject(name, registerFn) {
				try {
					if (!ctx || !ctx.slots || typeof ctx.slots.inject !== "function" || typeof ctx.slots.register !== "function") {
						result.skipped.push(name);
						result.errors.push("slots 不可用");
						return null;
					}
					return ctx.slots.inject(name, registerFn);
				} catch (e) {
					result.skipped.push(name);
					result.errors.push(String((e && e.message) || e));
					return null;
				}
			}
			safeInject("sidebar.workspaces.header.action", function () {
				var offA = ctx.slots.register({
					name: "sidebar.workspaces.header.action",
					id: "taskqueue-workspace-queue",
					order: 120,
					locale: NS,
					inject: function () {
						return {
							addTaskEx: deps.addTaskEx,
							openQueue: deps.openQueue,
							getWorkspaces: deps.getWorkspaces
						};
					}
				}, WorkspaceHeaderAction);
				result.headerAction = true;
				return offA;
			});
			safeInject("conversation.session.panel.environment.row", function () {
				var offB = ctx.slots.register({
					name: "conversation.session.panel.environment.row",
					id: "taskqueue-binding",
					order: 20,
					locale: NS,
					inject: function (sessionId) {
						return {
							hooks: { taskQueue: deps.taskQueueStore },
							loadTasks: deps.listTasks,
							openQueue: deps.openQueue,
							getWorkspaces: deps.getWorkspaces,
							rowSessionId: sessionId || null
						};
					}
				}, SessionQueueRow);
				result.environmentRow = true;
				return offB;
			});
			// 记录实际注册（inject 回调在槽声明后同步/延迟执行；至少在本轮或下一 tick 更新 result）
			try {
				if (typeof ctx.slots.entries === "function") {
					var hEntries = ctx.slots.entries("sidebar.workspaces.header.action") || [];
					var rEntries = ctx.slots.entries("conversation.session.panel.environment.row") || [];
					result.headerAction = hEntries.some(function (e) { return e && e.options && e.options.id === "taskqueue-workspace-queue"; });
					result.environmentRow = rEntries.some(function (e) { return e && e.options && e.options.id === "taskqueue-binding"; });
				}
			} catch (e) { /* entries 探针在旧宿主不存在 ⇒ 结果保持 false，不影响注册 */ }
			return result;
		}
		/** 0.4 header.action 占用：一个图标按钮 + 门户弹窗；显式选择工作区并带 workspaceId 调 /queue add。 */
		function WorkspaceHeaderAction(props) {
			var t = props.t;
			var prim = tqPrimitives();
			var openS = React.useState(false);
			var open = openS[0], setOpen = openS[1];
			var wsS = React.useState("");
			var wsId = wsS[0], setWsId = wsS[1];
			var contentS = React.useState("");
			var content = contentS[0], setContent = contentS[1];
			var msgS = React.useState("");
			var msg = msgS[0], setMsg = msgS[1];
			var busyS = React.useState(false);
			var busy = busyS[0], setBusy = busyS[1];
			var wsSnap = null, sessSnap = null;
			try {
				if (typeof props.useWorkspaces === "function") wsSnap = props.useWorkspaces(function (s) { return s; });
				if (typeof props.useSessions === "function") sessSnap = props.useSessions(function (s) { return s; });
			} catch (e) { /* 旧宿主无全局 hooks ⇒ 走注入 getters */ }
			var rows = tqWorkspaceRowsFromSnap(wsSnap);
			if (!rows.length && typeof props.getWorkspaces === "function") {
				try { rows = props.getWorkspaces() || []; } catch (e) { rows = []; }
			}
			var defaultWs = tqPickCurrentWorkspaceId(rows, sessSnap);
			var label = tqLabel(t, "wsQueue.button", "向工作区排队");
			function openDialog() {
				setWsId(defaultWs || "");
				setMsg("");
				setOpen(true);
			}
			function closeDialog() {
				if (busy) return;
				setOpen(false);
			}
			function submit() {
				if (busy) return;
				var built = tqWorkspaceQueuePayload({ workspaceId: wsId, content: content });
				if (built.error) {
					setMsg(built.error === "needWorkspace" ? tqLabel(t, "wsQueue.needWorkspace", "请选择工作区") : tqLabel(t, "wsQueue.needContent", "请输入任务内容"));
					return;
				}
				if (typeof props.addTaskEx !== "function") { setMsg("addTaskEx unavailable"); return; }
				setBusy(true);
				setMsg("");
				Promise.resolve(props.addTaskEx(built.payload)).then(function (res) {
					setBusy(false);
					if (res && res.ok === true) {
						var id = res.value && res.value.id;
						setContent("");
						setOpen(false);
						if (id !== undefined && id !== null) {
							try { if (typeof props.openQueue === "function") props.openQueue(); } catch (e0) { /* 忽略 */ }
						}
					} else {
						var err = res && res.error && res.error.message ? res.error.message : "入队失败";
						setMsg(String(err));
					}
				}, function (err) {
					setBusy(false);
					setMsg(String((err && err.message) || err || "入队失败"));
				});
			}
			var iconEl = prim && prim.QueueOutlineRegular
				? h(prim.QueueOutlineRegular, { size: 16, "aria-hidden": "true" })
				: h("svg", { viewBox: "0 0 16 16", width: 16, height: 16, fill: "none", "aria-hidden": "true" }, h("path", { d: "M3 4h10M3 8h10M3 12h6", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" }));
			var btnProps = { "aria-label": label, title: label, disabled: props.busy === true, onClick: openDialog };
			var buttonEl;
			if (prim && prim.Button && prim.Tooltip) {
				buttonEl = h(prim.Tooltip, { label: label, side: "bottom", delayMs: 500, portal: true },
					h(prim.Button, btnProps, iconEl));
			} else {
				buttonEl = h("button", Object.assign({ type: "button", className: "dsh-tq-ws-action" }, btnProps), iconEl);
			}
			var dialog = null;
			if (open) {
				var options = [h("option", { key: "__placeholder", value: "" }, tqLabel(t, "wsQueue.workspacePlaceholder", "请选择工作区"))].concat(rows.map(function (w) {
					return h("option", { key: w.id, value: w.id }, w.title + (w.path ? " · " + w.path : ""));
				}));
				var body = h("div", { className: "dsh-tq-ws-form", "data-tq": "ws-queue-form" }, [
					h("p", { key: "d", className: "dsh-tq-hint" }, tqLabel(t, "wsQueue.desc", "把任务排入所选工作区的新会话；等低谷时段自动派发。")),
					h("label", { key: "w", className: "dsh-tq-field" }, [
						h("span", { key: "l" }, tqLabel(t, "wsQueue.workspace", "目标工作区")),
						h("select", { key: "s", className: "dsh-tq-input", "data-tq": "ws-queue-workspace", value: wsId, onChange: function (e) { setWsId(e.target.value); } }, options),
						rows.length ? null : h("p", { key: "e", className: "dsh-tq-hint" }, tqLabel(t, "wsQueue.empty", "当前没有可用工作区"))
					]),
					h("label", { key: "c", className: "dsh-tq-field" }, [
						h("span", { key: "l" }, tqLabel(t, "wsQueue.content", "任务内容")),
						h("textarea", { key: "ta", className: "dsh-tq-input", rows: 4, "data-tq": "ws-queue-content", placeholder: tqLabel(t, "wsQueue.placeholder", "输入要排队的任务…"), value: content, onChange: function (e) { setContent(e.target.value); } })
					]),
					msg ? h("p", { key: "m", className: "dsh-tq-hint", "data-tq": "ws-queue-msg", role: "status" }, msg) : null
				]);
				var footer = h("div", { key: "f", className: "dsh-tq-ws-actions" }, [
					h("button", { key: "c", type: "button", className: "dsh-tq-act", onClick: closeDialog }, tqLabel(t, "wsQueue.cancel", "取消")),
					h("button", { key: "s", type: "button", className: "dsh-tq-act", "data-tq": "ws-queue-submit", disabled: busy || !rows.length, onClick: submit }, tqLabel(t, "wsQueue.submit", "加入队列"))
				]);
				if (prim && prim.Modal) {
					dialog = h(prim.Modal, { open: true, onClose: closeDialog, title: tqLabel(t, "wsQueue.title", "向工作区排队"), closeLabel: tqLabel(t, "wsQueue.cancel", "取消"), footer: footer }, body);
				} else {
					dialog = h("div", { className: "dsh-tq-mask", "data-tq": "ws-queue-dialog" }, h("div", { className: "dsh-tq-modal", role: "dialog", "aria-label": tqLabel(t, "wsQueue.title", "向工作区排队") }, [
						h("div", { key: "h", className: "dsh-tq-modal-h" }, tqLabel(t, "wsQueue.title", "向工作区排队")),
						h("div", { key: "b", className: "dsh-tq-modal-b" }, body),
						h("div", { key: "f", className: "dsh-tq-modal-f" }, footer)
					]));
				}
			}
			return h(React.Fragment, null, buttonEl, dialog);
		}
		/** 0.4 Environment 行：展示本会话任务绑定 + 全局队列脉搏；点击打开任务队列页并收起浮层。 */
		function SessionQueueRow(props) {
			var t = props.t;
			var sid = String(props.sessionId || props.rowSessionId || "");
			var stS = React.useState({ loaded: false, error: false, tasks: [] });
			var st = stS[0], setSt = stS[1];
			var qSnap = null;
			try { if (typeof props.useTaskQueue === "function") qSnap = props.useTaskQueue(function (s) { return s; }); } catch (e) { qSnap = null; }
			React.useEffect(function () {
				var alive = true;
				function load() {
					if (typeof props.loadTasks !== "function") { if (alive) setSt({ loaded: true, error: true, tasks: [] }); return; }
					Promise.resolve(props.loadTasks()).then(function (res) {
						if (!alive) return;
						if (res && res.ok === true && res.value && Array.isArray(res.value.tasks)) setSt({ loaded: true, error: false, tasks: res.value.tasks });
						else setSt({ loaded: true, error: true, tasks: [] });
					}, function () { if (alive) setSt({ loaded: true, error: true, tasks: [] }); });
				}
				load();
				var iv = setInterval(load, 15000);
				return function () { alive = false; clearInterval(iv); };
			}, [sid]);
			if (!st.loaded || st.error) return null;
			var tasks = Array.isArray(st.tasks) ? st.tasks : [];
			var bound = tasks.filter(function (tk) {
				if (!tk) return false;
				return String(tk.sessionId || "") === sid || String(tk.createdBySessionId || "") === sid;
			}).filter(function (tk) {
				return tk.status === "pending" || tk.status === "dispatched" || tk.status === "running" || tk.status === "waiting_human";
			});
			var queued = tasks.filter(function (tk) { return tk && tk.status === "pending" && tk.todo !== true; }).length;
			var boundText = bound.length
				? tqFmt(tqLabel(t, "envRow.bound", "本会话绑定 %s 条"), bound.length)
				: tqLabel(t, "envRow.unbound", "本会话未绑定");
			var pulse = "";
			if (qSnap && qSnap.loaded === true) {
				pulse = qSnap.peak === true ? tqLabel(t, "envRow.peak", "高峰") : tqLabel(t, "envRow.offpeak", "平峰");
				if (qSnap.enabled !== true) pulse = tqLabel(t, "envRow.off", "错峰关闭");
				else if (qSnap.peak === true && qSnap.pause === true) pulse += tqLabel(t, "envRow.paused", " · 暂停中");
			}
			var detail = boundText + " · " + tqFmt(tqLabel(t, "envRow.queuePulse", "排队 %s"), queued) + (pulse ? " · " + pulse : "");
			var hint = tqLabel(t, "envRow.openHint", "打开任务队列");
			function onOpen() {
				try { if (typeof props.dismissOverlay === "function") props.dismissOverlay(); } catch (e) { /* 忽略 */ }
				try { if (typeof props.openQueue === "function") props.openQueue(); } catch (e) { /* 忽略 */ }
			}
			return h("div", {
				"data-session-panel-row": "",
				"data-tq": "session-queue-row",
				role: "button",
				tabIndex: 0,
				title: hint,
				style: { cursor: "pointer" },
				onClick: onOpen,
				onKeyDown: function (ev) { if (ev && (ev.key === "Enter" || ev.key === " ")) { try { ev.preventDefault(); } catch (e) { /* 忽略 */ } onOpen(); } }
			},
				h("div", { "data-row-part": "body" }, [
					h("span", { key: "i", "data-row-part": "icon", "aria-hidden": "true", style: { color: "var(--dsw-alias-label-secondary)" } },
						h("svg", { viewBox: "0 0 16 16", width: 16, height: 16, fill: "none" }, h("path", { d: "M3 4h10M3 8h10M3 12h6", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" }))),
					h("span", { key: "c", "data-row-part": "content" },
						h("span", { key: "l", "data-row-part": "lines" }, [
							h("span", { key: "t" }, tqLabel(t, "envRow.title", "任务队列")),
							h("span", { key: "d", "data-row-part": "detail" }, detail)
						]))
				]),
				h("span", { key: "tr", "data-row-part": "trailing" }, pulse || "")
			);
		}

		// v0.25.0（0.4 R6）：关联服务键 `:` 规范化 —— 旧点号键 remote.session 清除；0.3 兼容保留 remote 基础注入与运行时回退。
		var inject = ["slots", "locale", "connection", "sessions", "layout", "remote", "remote:session"];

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

		/* v0.18.1（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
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
			// (D, 2026-09-10) 2026-09-09 的临时停用 return 已移除: 服务端已根治重放(E 熔断+终态+claim 驱动),
			// 客户端恢复"错峰拦截 + 队列面板 + 输入框状态条"。拦截器本身完全防御式(任何异常回退原发送)。
			pluginCtx = ctx; // v0.16.1: 面板/设置卡的模型目录读取用（0.3.0-rc.1 起 remote.models.catalog，旧宿主回退 remote.session.modelCatalog）
			injectCss();
			injectPageCss();
			ctx.effect(function () { return ctx.locale.register(NS, { zh: zh, en: en }); }, "ui-taskqueue: dictionaries");
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-taskqueue: panel dictionaries");
			var t = ctx.locale.bind(NS);
			ackT = t; // v0.19.x：入队 ack 文案跟随宿主语言（离线 harness 未走 apply 时回落 zh 词典）
			var controller = createController(ctx.get("connection"));
			// 0.4 工作区服务可选注入（不在静态 inject，避免 0.3 缺服务时不激活）；仅用于表单/弹窗工作区下拉与显式 workspaceId。
			var workspacesSvc = null;
			try {
				if (ctx && typeof ctx.inject === "function") {
					ctx.inject(["workspaces"], function (scope) { workspacesSvc = scope && scope.workspaces ? scope.workspaces : null; });
				}
			} catch (e) { workspacesSvc = null; }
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
					setStepBudgetEnabled: controller.setStepBudgetEnabled, // v0.20.1 错峰步数宽限（与自动暂停互不依赖）
					setStepBudgetSteps: controller.setStepBudgetSteps, // v0.20.1 宽限步数（窄写；1..50）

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
					// v0.25.0（0.4 显式工作区）：面板表单可选目标工作区；0.3 无 workspaces 服务 ⇒ 空数组（不猜）
					getWorkspaces: function () {
						return tqReadWorkspaces(ctx, workspacesSvc);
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
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-taskqueue", label: "任务队列", order: 45,
				get: function () { var st = controller.store.getSnapshot(); return st && st.loaded === true ? !!(st && st.ui && st.ui.sidebarEntry === true) : undefined; },
				subscribe: function (cb) { return controller.store.subscribe(cb); },
				load: function () { return controller.refresh(); },
				set: function (on) { return controller.saveUi({ sidebarEntry: on === true }); }
			});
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

			// v0.25.0（0.4 详情页配置项下线）：不再注册 plugins.bundle.config；配置读写保留在左栏任务队列页
			// （main 槽 PanelPage 的 错峰/文案/高级 Tab 内），入口开关与读/写逻辑不变。
			// 0.3.0 会话面板分栏（2026-12-14 面板分栏批）：官方右侧会话面板「任务队列」分栏。
			//   只读展示，折叠/排序/隐藏由宿主统一处理；数据走既有权队列自有 RPC，不新增宿主接触点。
			try {
				var panelSectionT = function (key, params) { try { return ctx.locale.bind(PANEL_NS)(key, params); } catch (e) { return key; } };
				ctx.slots.inject("conversation.session.panel.section", function () {
					return ctx.slots.register({
						name: "conversation.session.panel.section",
						id: "taskqueue",
						order: 130,
						label: function () { return panelSectionT("panel.title"); }
					}, makePanelSection(controller, panelSectionT));
				});
			} catch (e) {
				try { console.warn("[dsh-taskqueue] 会话面板分栏注册跳过: " + String((e && e.message) || e)); } catch (e2) { /* 忽略 */ }
			}
			// v0.21.x 会话面板活动分栏「本会话任务」（A 方案；showOnIsland=false 只分栏；不点岛/不注册图标槽）。
			//   静态四行 #taskqueue（order 130）保留不动；本活动 id=taskqueue-session-tasks、order=350（后台任务 300 之后）。
			//   数据走既有 controller.listTasks()；取消走既有 controller.cancelTaskById；跳转走 openPanelViaLayout(ctx, PANEL_ID)。
			try {
				var sessionTasksT = function (key, params) { try { return ctx.locale.bind(PANEL_NS)(key, params); } catch (e) { return key; } };
				tqMountSessionTasksActivity(ctx, controller, sessionTasksT);
			} catch (e) {
				try { console.warn("[dsh-taskqueue] 本会话任务活动分栏挂载跳过: " + String((e && e.message) || e)); } catch (e2) { /* 忽略 */ }
			}
			// v0.25.0（0.4 槽）：sidebar.workspaces.header.action（向工作区排队）与
			// conversation.session.panel.environment.row（任务绑定/队列脉搏）。0.3 无槽 ⇒ 静默跳过，不影响既有功能。
			try {
				var getWorkspacesForUi = function () {
					return tqReadWorkspaces(ctx, workspacesSvc);
				};
				var slotRes = tqInstallWorkspaceSlots(ctx, {
					addTaskEx: controller.addTaskEx,
					listTasks: controller.listTasks,
					taskQueueStore: controller.store,
					getWorkspaces: getWorkspacesForUi,
					openQueue: function () { return openPanelViaLayout(ctx, PANEL_ID); }
				});
				if (slotRes && slotRes.skipped && slotRes.skipped.length) {
					try { console.warn("[dsh-taskqueue] 0.4 槽注册跳过（旧宿主或槽未声明）: " + slotRes.skipped.join(", ")); } catch (e1) { /* 忽略 */ }
				}
			} catch (e) {
				try { console.warn("[dsh-taskqueue] 0.4 槽注册异常（已忽略，不影响既有功能）: " + String((e && e.message) || e)); } catch (e2) { /* 忽略 */ }
			}
		}

		exports.inject = inject;
		exports.apply = apply;
		// v0.8.6: 冒烟/对撞测试专用导出 (仅 window.__DSH_SMOKE__ 置位时; 生产浏览器不置位不启用)
		if (typeof window !== "undefined" && window.__DSH_SMOKE__) {
			exports.__test = {
				TaskQueuePill: TaskQueuePill,
				TaskQueueCard: TaskQueueCard,
				// v0.25.0（0.4 槽与显式工作区）：工作区选择/载荷纯函数与槽安装器（离线探针）
				WorkspaceHeaderAction: WorkspaceHeaderAction,
				SessionQueueRow: SessionQueueRow,
				tqInstallWorkspaceSlots: tqInstallWorkspaceSlots,
				tqWorkspaceRowsFromSnap: tqWorkspaceRowsFromSnap,
				tqPickCurrentWorkspaceId: tqPickCurrentWorkspaceId,
				tqWorkspaceQueuePayload: tqWorkspaceQueuePayload,
				// v0.15.0 面板 (零浏览器 harness: scripts/taskqueue-panel-ui-harness.mjs)
				PanelPage: PanelPage,
				TaskQueuePanel: TaskQueuePanel,
				tqTagOf: tqTagOf,
				tqIsTodo: tqIsTodo,
				tqCondText: tqCondText,
				tqTargetText: tqTargetText,
				panelDict: PANEL_DICT,
				dictZh: zh,
				dictEn: en,
				computePillView: computePillView,
				interceptorMissing: interceptorMissing,
				tqTaskForm: tqTaskForm,
				tqPayloadFromForm: tqPayloadFromForm,
				tqAttachmentPayload: tqAttachmentPayload,
				tqImageFilesFromDataList: tqImageFilesFromDataList,
				tqImageFilesFromDataTransfer: tqImageFilesFromDataTransfer,
				tqImageFilesFromPaste: tqImageFilesFromPaste,
				tqReadImageFile: tqReadImageFile,
				TQ_ATTACH_MEDIA: TQ_ATTACH_MEDIA,
				pageInterceptorOk: pageInterceptorOk,
				sessionInterceptorState: sessionInterceptorState,
				debugState: debugState,
				// v0.21.x 会话面板活动分栏「本会话任务」（映射纯函数 + 活动源/挂载；离线单测）
				TQ_ACTIVITY_ID: TQ_ACTIVITY_ID,
				TQ_ACTIVITY_ORDER: TQ_ACTIVITY_ORDER,
				tqActivityStatus: tqActivityStatus,
				tqActivityCancelable: tqActivityCancelable,
				tqActivityWeight: tqActivityWeight,
				tqActivityTaskId: tqActivityTaskId,
				tqActivityText: tqActivityText,
				tqActivityItems: tqActivityItems,
				tqCreateSessionTasksActivity: tqCreateSessionTasksActivity,
				tqMountSessionTasksActivity: tqMountSessionTasksActivity
			};
		}
		return module.exports;
	}
});
