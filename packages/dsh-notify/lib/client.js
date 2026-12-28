window.__ModuleLoader__.load({
	id: "@ericality/dsh-notify",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		let react = require("react");
		let { createSnapshotStore } = require("@deepseek-ai/dsh-client-store");

		// ═══════════════════════════════════════════════════════════════════
		//  「通知（Bark / 群晖）」设置卡 —— 通知设置整改 v0.7.0（客户端 B 侧）
		//  位置: 插件详情页配置段（plugins.bundle.config key=@ericality/dsh-notify）
		//  契约(唯一来源): docs/任务记录/2026-09-12-通知设置整改-契约v0.7.0.md §4(RPC 形状)/§5(卡片规则)
		//                 + docs/任务记录/2026-09-12-本地插件折叠卡-契约.md（外壳/标题行由容器提供）
		//  视觉/文案权威: public/preview-notify-settings.html（用户已确认"按此实施"）
		//  数据面: 已认证 RPC /notify-hub (同 /model-console、/costguard-cfg 先例)
		//          get / saveDevice / deleteDevice / setRoutes / setOptions / test —— 逐字按 §4, 不自创字段
		//  安全: 明文 URL 只上行(saveDevice); 列表/响应/日志只回 urlTail(「…尾4位」),
		//        响应与日志永不出现完整 URL / key; 本组件不做任何明文缓存或回显。
		//  样式: 零新增色相 —— 全部 dsw 语义变量(business/success/warn/danger)+ color-mix,
		//        chrome 取值与预览 public/preview-notify-settings.html 的 nt-* 家族同款;
		//        卡内**分组级**折叠保留(预留类型 / 高级), 整卡折叠由容器 dsh-quick-insert 提供。
		//  旧 host 兼容(契约 §5 补充 · 协调人裁决): 本文件先于 host 重启上线, 因此在旧 RPC 下必须优雅降级 ——
		//        ① hasProducer 缺失 ⇒ 当 true(不丢进"预留"折叠区) ② effective 缺失 ⇒ 本地回退解析
		//        ③ setOptions 不存在 ⇒ 不判整次保存失败, 改为提示 OPTIONS_RPC_HINT
		//        ④ 旧 host 会把 routes[type]=[] 删键 ⇒ 三态读回变"默认", 由同一提示覆盖
		// ═══════════════════════════════════════════════════════════════════
		const ROW_ID = "notify";
		/** v0.9.0：左栏面板 id（sidebar.panellist 的 id 与 main 的 key 必须相同）。 */
		const PANEL_ID = "notify";
		const NS = "ui-notify";
		const CHANNEL = "/notify-hub";

		/** kind 枚举 (沿用; 设备区本次不改)。 */
		const KINDS = [
			{ id: "bark", label: "bark · Bark" },
			{ id: "synology", label: "synology · 群晖" }
		];
		const KIND_LABEL = { bark: "Bark", synology: "群晖" };
		const URL_RE = /^https?:\/\//i;

		/**
		 * 契约 §2 冻结 type 表的**兜底**副本（服务端 get 未回 types 时用于渲染项目行; 含 hasProducer）。
		 * 权威源始终是服务端返回的 types[{ type, label, group, level, hasProducer }]。
		 */
		const TYPES_FALLBACK = [
			{ type: "auth.login_failed", label: "登录失败（密码/验证码错误）", group: "DSH-安全", level: "timeSensitive", hasProducer: true },
			{ type: "auth.locked", label: "触发锁定（含全站闸）", group: "DSH-安全", level: "timeSensitive", hasProducer: true },
			{ type: "auth.unlocked", label: "锁定期满 / 手动解除", group: "DSH-安全", level: "active", hasProducer: true },
			{ type: "auth.new_device", label: "新设备通过 TOTP 验证", group: "DSH-安全", level: "timeSensitive", hasProducer: true },
			{ type: "auth.mfa_changed", label: "MFA 启用 / 停用 / 重生成", group: "DSH-安全", level: "timeSensitive", hasProducer: true },
			{ type: "auth.otp", label: "登录一次性码（发到手机）", group: "DSH-安全", level: "timeSensitive", hasProducer: true },
			{ type: "task.done", label: "对话完成（回合结束汇总）", group: "DSH-任务", level: "active", hasProducer: true },
			{ type: "task.asking", label: "需要你回应（agent 提问）", group: "DSH-任务", level: "active", hasProducer: true },
			{ type: "task.interrupted", label: "回合被中断（重启后补推）", group: "DSH-任务", level: "active", hasProducer: true },
			// 2026-12-08（通知中断状态 v0.12.0）：reason 分流新增两类型（服务端 NOTIFY_TYPES 同批逐字一致）
			{ type: "task.aborted", label: "回合被中止（重启/手动打断等）", group: "DSH-任务", level: "active", hasProducer: true },
			{ type: "task.failed", label: "回合出错（未正常结束）", group: "DSH-任务", level: "active", hasProducer: true },
			// 2026-10-02（`#A424`）第 15 项：子 agent 会话的回合结束走本 type（与 task.done 同组同档，仅"选渠道"独立）
			{ type: "subagent.done", label: "子 agent 完成（回合结束汇总）", group: "DSH-任务", level: "active", hasProducer: true },
			{ type: "team.member.done", label: "智能体团队成员完成", group: "DSH-任务", level: "active", hasProducer: true },
			{ type: "cost.alert", label: "费用提醒", group: "DSH-费用", level: "active", hasProducer: true },
			{ type: "queue.dispatched", label: "队列派发", group: "DSH-队列", level: "passive", hasProducer: true },
			{ type: "queue.cancelled", label: "队列取消", group: "DSH-队列", level: "passive", hasProducer: true },
			{ type: "queue.failed", label: "队列失败", group: "DSH-队列", level: "timeSensitive", hasProducer: true },
			{ type: "test", label: "测试推送（设置卡逐台）", group: "DSH-测试", level: "active", hasProducer: true }
		];

		/**
		 * 契约 §5 emoji 映射（客户端常量, 冻结; 未列出的 type ⇒ 空串）。
		 * 2026-09-12 协调人裁决①落实: 补 queue.dispatched/queue.cancelled="⛰"、cost.alert="💰"
		 * —— 与用户已确认预览 public/preview-notify-settings.html 的"预留类型"行 1:1（契约 §5 已同步此项）。
		 */
		const TYPE_EMOJI = {
			"task.done": "✅",
			"task.asking": "⁉️",
			"task.interrupted": "❌",
			"task.aborted": "⏹",
			"task.failed": "⚠️",
			"subagent.done": "🤖",
			"team.member.done": "👥",
			"auth.login_failed": "🔒",
			"auth.locked": "🔒",
			"auth.unlocked": "🔓",
			"auth.new_device": "✅",
			"auth.mfa_changed": "🔐",
			"test": "🔔",
			"queue.dispatched": "⛰",
			"queue.cancelled": "⛰",
			"cost.alert": "💰"
		};

		/** 行内补充说明 —— 逐字取自已确认预览 public/preview-notify-settings.html（仅这 3 行有 note）。 */
		const ROW_NOTES = {
			"team.member.done": "Agent Teams 团队成员会话回合结束；默认不推送，需在此单独选渠道开启",
			"task.done": "回合耗时 ≥ 阈值时推送完整问答（原来和下面两项共用一个 type）",
			"task.asking": "agent 调用提问工具时立即推，不受阈值限制",
			"task.interrupted": "容器重启致回合中断时补一条，含去重标记",
			"task.aborted": "重启计划取消／手动打断／父子或会话释放时触发；默认不推送，需在此单独选渠道开启",
			"task.failed": "回合出错／超限截断／被阻断时触发；默认跟随下方默认渠道，文案不再写「任务完成」"
		};

		/** 契约 §5 客户端分组（组内保持服务端顺序; hasProducer===false 一律进预留折叠区, 不在这里匹配）。 */
		const GROUPS = [
			{ title: "对话（回合级）", match: function (t) { return t === "task.done" || t === "task.asking" || t === "task.interrupted" || t === "task.aborted" || t === "task.failed" || t === "subagent.done" || t === "team.member.done"; } },
			{ title: "登录安全（由 auth-proxy 发送）", match: function (t) { return t.indexOf("auth.") === 0; } },
			{ title: "其它", match: function (t) { return t === "test"; } }
		];
		/** 「其它」组下标 —— 服务端将来新增的 type(有生产者)兜底归到这里, 避免静默消失。 */
		const OTHER_GROUP = 2;

		/** 契约 §3 options 默认值（服务端未回 options 时用; 与 host 侧 `config.minTurnMs ?? 60000` 一致）。
		 *  ★ 2026-10-02（`#A428` 件①）`bannerSummary: true → false`（用户令「默认关的就行」）——
		 *  **必须与服务端 `lib/index.js` `optionsDefaults.bannerSummary` 同值**（同批改，防"界面显示开、实际关"假象）。 */
		const DEFAULT_OPTIONS = { minTurnMs: 60000, bannerSummary: false, reconcile: true,
			// ★件G（2026-10-06）：全局公共参数 —— **必须与服务端 `optionsDefaults` 同值**（否则"界面显示 X、实际 Y"）；★件J-乙 起为 6 键
			// ★件J-乙（2026-10-08）：＋ `synologyConcurrency`（第 6 键）；bark 三默认值按 `T51` ⇒ 20000／1／2。
			//   ★这里只是"服务端没回该键时的兜底显示值"；**真正的显式值来自服务端回读**（现网 hub 显式
			//   `barkRetries=5`／`barkConcurrency=5` ⇒ 界面显示 5／5，**不显示兜底 1／2**）。
			barkTimeoutMs: 20000, barkRetries: 1, barkConcurrency: 2, synologyTimeoutMs: 10000, synologyRetries: 0,
			// ★v0.11.9：Bark 单条载荷上限（字节；0＝不截断）—— **必须与服务端 `optionsDefaults` 同值（1800）**
			barkMaxPayloadBytes: 1800,
			synologyConcurrency: 1 };
		/** ★件G：全局参数夹取边界（与服务端常量同口径）；★件J-乙 起 6 键；★v0.11.9 ＋ `barkMaxPayloadBytes` */
		const TIMEOUT_MIN_MS = 1000, TIMEOUT_MAX_MS = 120000, RETRIES_MAX = 5, CONC_MIN = 1, CONC_MAX = 8;
		/** ★v0.11.9：Bark 单条载荷上限合法域（与服务端同口径）：0＝不截断，或 [512,3900] */
		const BARK_LIMIT_MIN = 512, BARK_LIMIT_MAX = 3900, BARK_LIMIT_DEFAULT = 1800;
		const MIN_TURN_MS_MAX = 3600000;
		const MIN_SEC_MAX = 3600;

		/** 旧 host（host 侧插件未更新）提示 —— 契约 §5 补充 ③/④。 */
		const OPTIONS_RPC_HINT = "host 插件未更新：本次改动里的『触发条件』与『关闭』要等 dsh web 重启后生效";
		const SAVED_STALE_TEXT = "✓ 已保存（触发条件/关闭需重启 dsh web 后生效）";

		// ---- ★件B（`#A449`）：载荷分隔符 7 项（**按出现位置**，逐台设备可配）----------------
		/** 客户端兜底表（旧 host 未回 `sepMeta` 时用）；**必须与服务端 `lib/index.js` `SEP_SPECS` 逐字一致**。 */
		const SEP_META_FALLBACK = [
			{ key: "sepHead", label: "消息开头", pos: "每条消息的第 1 行", def: "=*34" },
			{ key: "sepTail", label: "消息结尾", pos: "每条消息的最后 1 行", def: "=*34" },
			{ key: "sepTitleQ", label: "标题与问题之间", pos: "标题行下面（切开标题与正文/问题）", def: "─*30" },
			{ key: "sepQa", label: "问题与回答之间", pos: "「👀 问题」之后、「💡 回复」之前", def: "\\n*2" },
			{ key: "sepReplyFooter", label: "回答与页脚之间", pos: "回答之后、页脚行之前（单页消息）", def: "\\n*2" },
			{ key: "sepBodyFooter", label: "正文与页脚之间（多页最后一条）", pos: "多页时最后一条：正文之后、页脚行之前", def: "\\n*2" },
			{ key: "sepPageJoin", label: "分页消息之间的连接", pos: "仅 Bark：多页拼成一条时、页与页之间", def: "\\n*2" }
		];
		// ---- ★件C（`#A462`）：「内容段」三开关（逐台设备各一份；默认全开 ＝ 现状）＋「简洁」预设 ----
		/** 客户端兜底表（旧 host 未回 `segMeta` 时用）；**必须与服务端 `lib/index.js` `SEG_SPECS` 逐字一致**。 */
		const SEG_META_FALLBACK = [
			{ key: "segTitle", label: "会话标题", def: true, pos: "标题行（含状态前缀，如「✅ 任务完成 · 」）；相邻分隔符 P3" },
			{ key: "segQuestion", label: "问题", def: true, pos: "「👀 问题」块；相邻分隔符 P3／P4" },
			{ key: "segAnswer", label: "回答", def: true, pos: "「💡 回复」块 ＋ **随附页脚**；相邻分隔符 P4／P5／P6" }
		];
		/** ★「简洁」预设 ＝ 把三开关填成「标题开／问题关／回答关」⇒ 输出只含「标题＋状态」。**只填值**，不做双向联动锁定。 */
		const SEG_PRESET_SIMPLE = { segTitle: true, segQuestion: false, segAnswer: false };
		/** 空段就地标注（不得静默：哪个类型本就没有哪一段）。 */
		const SEG_EMPTY_NOTE = "空段标注：「问题」＝仅「需要你回应」类（task.asking）有该段；task.done／task.interrupted／subagent.done 本就无该段 ⇒ 该开关对其无效，关掉 ⇒ 输出逐字不变（不多出空行、不多出／少掉分隔符）｜「回答」＝同理，且关「回答」⇒ 随附页脚一并省略（＝「只发标题和状态」口径）。";
		const SEP_COUNT_MIN = 1;
		const SEP_COUNT_MAX = 60;
		const SEP_BODY_MAX = 32;

		// ---- v0.9.0：模板（{{占位符}}）与渠道参数 ----
		/** 旧 host 未回 `tplMeta` 时的兜底（**只列键/标签**；样本与服务端权威表同源，不在此重复长文案）。 */
		const TPL_PLACEHOLDERS_FALLBACK = [
			{ key: "title", label: "标题（纯）" }, { key: "titleFull", label: "完整标题" }, { key: "status", label: "状态文字" }, { key: "emoji", label: "状态 emoji" },
			{ key: "session", label: "会话标题" }, { key: "sid", label: "会话短 id" }, { key: "turn", label: "回合号" },
			{ key: "elapsed", label: "用时（可读）" }, { key: "elapsedMs", label: "用时（毫秒）" }, { key: "reason", label: "结束原因" },
			{ key: "question", label: "问题" }, { key: "answer", label: "回答" }, { key: "summary", label: "总结段落" },
			{ key: "footer", label: "页脚" }, { key: "body", label: "旧版正文" }, { key: "time", label: "当前时间" },
			{ key: "date", label: "当前日期" }, { key: "iso", label: "ISO 时间" }, { key: "type", label: "通知类型" },
			{ key: "typeLabel", label: "类型中文名" }, { key: "group", label: "Bark group" }, { key: "level", label: "Bark level" },
			{ key: "device", label: "设备 id" }, { key: "deviceName", label: "设备名称" }, { key: "kind", label: "渠道类型" },
			{ key: "sepHead", label: "分隔符：消息开头" }, { key: "sepTail", label: "分隔符：消息结尾" },
			{ key: "sepTitleQ", label: "分隔符：标题与问题之间" }, { key: "sepQa", label: "分隔符：问题与回答之间" },
			{ key: "sepReplyFooter", label: "分隔符：回答与页脚之间" }, { key: "sepBodyFooter", label: "分隔符：正文与页脚之间" },
			{ key: "sepPageJoin", label: "分隔符：分页连接" }
		];
		const TPL_EXAMPLES_FALLBACK = {
			bark: { title: "{{emoji}} {{status}} · {{session}}", body: "{{status}}｜回合 #{{turn}}（{{elapsed}}）\n{{answer}}" },
			synology: { title: "", body: "{{sepHead}}\n{{title}}\n{{sepTitleQ}}\n👀 问题\n{{question}}\n💡 回复\n{{answer}}\n{{sepReplyFooter}}{{footer}}\n{{sepTail}}" }
		};
		const TPL_LIMITS_FALLBACK = { title: 300, body: 4000, name: 64, emoji: 16 };
		const TPL_DEFAULTS_FALLBACK = [
			{ id: "bark-default", name: "Bark 默认", emoji: "", title: "{{titleFull}}", body: "{{body}}", builtin: true },
			{ id: "synology-default", name: "群晖 默认", emoji: "", title: "", body: "{{body}}", builtin: true }
		];
		/** 类型 → [emoji, status] 兜底（服务端 tplMeta.typeStatus 未回时用）。 */
		const TYPE_STATUS_FALLBACK = {
			"task.done": ["✅", "任务完成"], "task.asking": ["⁉️", "需要你回应"], "task.interrupted": ["❌", "回合被中断"],
			"task.aborted": ["⏹", "回合已中止"], "task.failed": ["⚠️", "回合出错"],
			"subagent.done": ["🤖", "子 agent 完成"], "test": ["🔔", "测试推送"], "cost.alert": ["💰", "费用提醒"],
			"queue.dispatched": ["⛰", "队列派发"], "queue.cancelled": ["⛰", "队列取消"], "queue.failed": ["⛰", "队列失败"],
			"auth.login_failed": ["🔒", "登录失败"], "auth.locked": ["🔒", "触发锁定"], "auth.unlocked": ["🔓", "锁定期满"],
			"auth.new_device": ["✅", "新设备验证"], "auth.mfa_changed": ["🔐", "MFA 变更"], "auth.otp": ["🔢", "登录一次性码"]
		};
		const BARK_LEVELS_FALLBACK = [
			{ id: "active", label: "active（默认）" },
			{ id: "timeSensitive", label: "timeSensitive（时效性，穿透免打扰）" },
			{ id: "passive", label: "passive（静默）" },
			{ id: "critical", label: "critical（关键）" }
		];
		const BARK_LEVEL_LABEL = { active: "active", timeSensitive: "timeSensitive", passive: "passive", critical: "critical" };
		/** v0.9.0: Bark 通知图标默认值（与服务端 `DEFAULT_BARK_ICON` 同源）。v0.11.0 现读：为空 ⇒ 默认不带 icon 字段（历史沿革见服务端 DEFAULT_BARK_ICON 注释）。 */
		const DEFAULT_BARK_ICON_FALLBACK = "";
		function tplMetaOf(data) {
			var m = data && data.tplMeta && typeof data.tplMeta === "object" ? data.tplMeta : null;
			return {
				placeholders: (m && Array.isArray(m.placeholders) && m.placeholders.length) ? m.placeholders : TPL_PLACEHOLDERS_FALLBACK,
				examples: (m && m.examples && typeof m.examples === "object") ? m.examples : TPL_EXAMPLES_FALLBACK,
				limits: (m && m.limits && typeof m.limits === "object") ? m.limits : TPL_LIMITS_FALLBACK,
				barkLevels: (m && Array.isArray(m.barkLevels) && m.barkLevels.length) ? m.barkLevels : ["active", "timeSensitive", "passive", "critical"],
				defaultBarkIcon: (m && typeof m.defaultBarkIcon === "string" && m.defaultBarkIcon) ? m.defaultBarkIcon : DEFAULT_BARK_ICON_FALLBACK,
				defaultTemplates: (m && Array.isArray(m.defaultTemplates) && m.defaultTemplates.length) ? m.defaultTemplates : TPL_DEFAULTS_FALLBACK,
				typeStatus: (m && m.typeStatus && typeof m.typeStatus === "object") ? m.typeStatus : TYPE_STATUS_FALLBACK,
				unavailablePreview: (m && Array.isArray(m.unavailablePreview)) ? m.unavailablePreview : ["title","titleFull","body","session","sid","turn","elapsed","elapsedMs","reason","question","answer","summary","footer"]
			};
		}
		/** v0.9.1：模板库数组（服务端 `get.templates` 权威；旧 host/未加载 ⇒ 两条内置兜底）。 */
		function templatesOf(data) {
			var list = data && Array.isArray(data.templates) ? data.templates : [];
			if (!list.length) return TPL_DEFAULTS_FALLBACK.map(function (t) { return Object.assign({}, t, { usedBy: [] }); });
			return list.map(function (t) {
				return {
					id: String(t && t.id || ""), name: String(t && t.name || (t && t.id) || ""),
					emoji: String(t && t.emoji || ""),
					title: String(t && t.title || ""), body: String(t && t.body || ""),
					builtin: !!(t && t.builtin), usedBy: Array.isArray(t && t.usedBy) ? t.usedBy : []
				};
			}).filter(function (t) { return t.id; });
		}
		function sepUnescape(s) { return String(s).replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\\\/g, "\\"); }
		function sepExpand(spec) {
			var t = String(spec == null ? "" : spec);
			var i = t.lastIndexOf("*");
			if (i <= 0) return { text: t };
			var body = sepUnescape(t.slice(0, i));
			var n = parseInt(t.slice(i + 1), 10);
			return { text: body.repeat(isFinite(n) ? Math.max(0, n) : 1) };
		}
		/** **与服务端 `parseSepNotation` 同口径**（仅用于即时预览；落盘值以服务端回包为权威）。 */
		function sepParse(raw, defSpec) {
			var def = sepExpand(defSpec);
			var raw0 = raw === undefined || raw === null ? null : String(raw);
			if (raw0 === null) return { spec: defSpec, text: def.text, note: null, configured: false };
			var t = raw0.trim();
			var bad = function (why) { return { spec: defSpec, text: def.text, note: why + " ⇒ 回退默认 " + defSpec + "，已按 " + defSpec + " 处理", configured: true }; };
			if (!t) return bad("配置为空");
			var i = t.lastIndexOf("*");
			if (i <= 0) return bad("记法不合语法（须写「字符或短串*次数」）");
			var body = sepUnescape(t.slice(0, i));
			var cntRaw = t.slice(i + 1).trim();
			if (!/^-?\d+$/.test(cntRaw)) return bad("次数非法（" + JSON.stringify(cntRaw) + "）");
			if (!body) return bad("字符部分为空");
			var cnt = parseInt(cntRaw, 10);
			var use = cnt, clipped = false, cut = false;
			if (cnt < SEP_COUNT_MIN) { use = SEP_COUNT_MIN; clipped = true; }
			else if (cnt > SEP_COUNT_MAX) { use = SEP_COUNT_MAX; clipped = true; }
			if (body.length > SEP_BODY_MAX) { body = body.slice(0, SEP_BODY_MAX); cut = true; }
			var spec = body + "*" + use;
			var note = null;
			if (clipped) note = "次数越界（" + cnt + " 不在 [" + SEP_COUNT_MIN + "," + SEP_COUNT_MAX + "]）⇒ 夹取到边界，已按 " + spec + " 处理";
			else if (cut) note = "字符部分超长（>" + SEP_BODY_MAX + "）⇒ 截断并报，已按 " + spec + " 处理";
			return { spec: spec, text: body.repeat(use), note: note, configured: true };
		}

		/** 空表单。 */
		function emptyForm() {
			return { name: "", kind: "bark", url: "" };
		}
		function kindLabel(kind) {
			return KIND_LABEL[kind] || String(kind || "");
		}
		/** hasProducer 缺失(旧 host) ⇒ 视为 true（不得因此丢进"预留"折叠区）。 */
		function hasProducerOf(ty) {
			return !(ty && ty.hasProducer === false);
		}
		function emojiOf(type) {
			return TYPE_EMOJI[type] || "";
		}

		// ---------- 三态 / 路由语义 (契约 §1 三步 + §5 三态推导, 纯函数便于校验) ----------
		/** 契约 §5: 键存在且非空 ⇒ custom; 键存在且为空数组 ⇒ off; 无键(或非数组) ⇒ default。 */
		function modeFromRoutes(routes, type) {
			if (!routes || !Object.prototype.hasOwnProperty.call(routes, type)) return "default";
			var v = routes[type];
			if (!Array.isArray(v)) return "default";
			return v.length ? "custom" : "off";
		}
		function enabledIdsOf(devices) {
			return (devices || []).filter(function (d) { return d && d.enabled !== false; }).map(function (d) { return d.id; });
		}
		function filterEnabled(ids, devices) {
			var en = enabledIdsOf(devices);
			return (ids || []).filter(function (id) { return en.indexOf(id) >= 0; });
		}
		/** 默认路由解析结果（为空 ⇒ 发全部启用设备）—— "关闭 → 自选"的起点用它(不得变空)。 */
		function defaultResolvedIds(routeDefault, devices) {
			var list = (routeDefault && routeDefault.length) ? routeDefault : enabledIdsOf(devices);
			return filterEnabled(list, devices);
		}
		/** 契约 §1 三步语义的本地副本 —— 仅用于 ① 服务端未回 effective ② 默认路由草稿已改动。 */
		function resolveIdsLocal(routes, routeDefault, devices, type) {
			if (routes && Object.prototype.hasOwnProperty.call(routes, type) && Array.isArray(routes[type])) {
				return filterEnabled(routes[type], devices);
			}
			return defaultResolvedIds(routeDefault, devices);
		}
		function deviceNameOf(devices, id) {
			var hit = (devices || []).filter(function (d) { return d && d.id === id; })[0];
			return hit ? (hit.name || hit.id) : id;
		}
		function deviceNamesOf(devices, ids) {
			if (!ids || !ids.length) return "无";
			return ids.map(function (id) { return deviceNameOf(devices, id); }).join(" + ");
		}
		/** 契约 §3 规整: 越界/非法 ⇒ 夹到 [0,3600000] 整数; 非布尔 ⇒ 默认 true。 */
		function normalizeOptions(raw) {
			var src = (raw && typeof raw === "object") ? raw : {};
			var ms = src.minTurnMs;
			if (typeof ms !== "number" || !isFinite(ms)) ms = DEFAULT_OPTIONS.minTurnMs;
			ms = Math.round(ms);
			if (ms < 0) ms = 0;
			if (ms > MIN_TURN_MS_MAX) ms = MIN_TURN_MS_MAX;
			return {
				minTurnMs: ms,
				bannerSummary: typeof src.bannerSummary === "boolean" ? src.bannerSummary : DEFAULT_OPTIONS.bannerSummary,
				reconcile: typeof src.reconcile === "boolean" ? src.reconcile : DEFAULT_OPTIONS.reconcile,
				// ★件G：5 键（越界夹取 / 非法回落默认；与服务端同口径）；★件J-乙：＋ `synologyConcurrency`（共 6 键）
				barkTimeoutMs: clampNum(src.barkTimeoutMs, TIMEOUT_MIN_MS, TIMEOUT_MAX_MS, DEFAULT_OPTIONS.barkTimeoutMs),
				barkRetries: clampNum(src.barkRetries, 0, RETRIES_MAX, DEFAULT_OPTIONS.barkRetries),
				barkConcurrency: clampNum(src.barkConcurrency, CONC_MIN, CONC_MAX, DEFAULT_OPTIONS.barkConcurrency),
				synologyTimeoutMs: clampNum(src.synologyTimeoutMs, TIMEOUT_MIN_MS, TIMEOUT_MAX_MS, DEFAULT_OPTIONS.synologyTimeoutMs),
				synologyRetries: clampNum(src.synologyRetries, 0, RETRIES_MAX, DEFAULT_OPTIONS.synologyRetries),
				synologyConcurrency: clampNum(src.synologyConcurrency, CONC_MIN, CONC_MAX, DEFAULT_OPTIONS.synologyConcurrency),
				// ★v0.11.9：Bark 单条载荷上限（0＝不截断；否则夹到 [512,3900]；非法回落默认 1800）
				barkMaxPayloadBytes: clampBarkLimit(src.barkMaxPayloadBytes)
			};
		}
		/** ★v0.11.9：Bark 单条载荷上限夹取（与服务端 `clampBarkMaxPayloadBytes` 同口径）。 */
		function clampBarkLimit(v) {
			if (typeof v !== "number" || !isFinite(v)) return DEFAULT_OPTIONS.barkMaxPayloadBytes;
			var n = Math.round(v);
			if (n <= 0) return 0;
			return Math.min(BARK_LIMIT_MAX, Math.max(BARK_LIMIT_MIN, n));
		}
		/** ★件G：数值夹取（非 number/NaN ⇒ fallback；否则四舍五入并夹到 [lo,hi]） */
		function clampNum(v, lo, hi, fallback) {
			if (typeof v !== "number" || !isFinite(v)) return fallback;
			return Math.min(hi, Math.max(lo, Math.round(v)));
		}
		/** 阈值输入(秒) 解析: 0…3600 整数, 否则 null(调用方给错误文案)。 */
		function parseSeconds(text) {
			var s = String(text === undefined || text === null ? "" : text).trim();
			if (!/^[0-9]+$/.test(s)) return null;
			var n = parseInt(s, 10);
			if (!(n >= 0 && n <= MIN_SEC_MAX)) return null;
			return n;
		}
		/**
		 * 契约 §5 保存语义: routes 用**完整映射** —— custom 行给 ids、off 行给 []、default 行不给键。
		 * 未知 type 不下发（host 侧 setRoutes 对未知 type 返回 bad-request, 会把整次保存打挂）。
		 */
		function buildRoutesPayload(routesMap, known) {
			var out = {};
			Object.keys(routesMap || {}).forEach(function (t) {
				if (known && !known[t]) return;
				var v = routesMap[t];
				if (!Array.isArray(v)) return;
				out[t] = v.slice();
			});
			return out;
		}

		// ---------- 设置面样式：共享内核（单一源 shared/ui/settings.css）＋ 本包 owner 差异 ----------
		// 内核：SETTINGS_KERNEL_CSS 的标记段由 scripts/sync-ui-kernel.mjs 从 shared/ui/settings.css
		//   逐字同步（98 条；禁止手改段内）。独立 style id = dsh-nt-kernel-css，幂等注入。
		// owner：只保留内核无法表达的本包差异（渠道品牌色点/设备表行内编辑/模板库两栏/占位符面板/
		//   实时预览 pre 容器/保存点串），全部挂 .cfg-card[data-nt-root] 前缀，防加载顺序覆盖内核（P2 口径）。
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
		];

var UI_V2_CSS = `/* ===== dsh-notify owner（内核外差异；作用域 = 设置卡根 .cfg-card[data-nt-root]） ===== */
.cfg-card[data-nt-root]{--pp-accent:light-dark(#038250,#09a96a)}
.cfg-card[data-nt-root] .nt-group,.cfg-card[data-nt-root] .nt-adv-group{display:flex;flex-direction:column;gap:10px;min-width:0}
.cfg-card[data-nt-root] .nt-groups{display:flex;flex-direction:column;gap:14px;min-width:0}
.cfg-card[data-nt-root] .nt-example-select{width:150px}
.cfg-card[data-nt-root] .nt-status-table{min-width:820px}
.cfg-card[data-nt-root] .nt-kind-dot{width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.45;flex:none;display:inline-block}
.cfg-card[data-nt-root] .cfg-seg-btn[data-on="true"] .nt-kind-dot{opacity:1}
.cfg-card[data-nt-root] .nt-route-type{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;font-weight:500}
.cfg-card[data-nt-root] .nt-dev-table{min-width:720px}
.cfg-card[data-nt-root] .nt-dev-table td{vertical-align:middle}
.cfg-card[data-nt-root] .nt-dev-table th:last-child,.cfg-card[data-nt-root] .nt-dev-table td:last-child{text-align:right}
.cfg-card[data-nt-root] .nt-dev-name{display:flex;align-items:center;gap:6px;min-width:0}
.cfg-card[data-nt-root] .nt-dev-name-text{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cfg-card[data-nt-root] .nt-dev-name .cfg-code{flex:none}
.cfg-card[data-nt-root] .nt-drag{display:inline-flex;align-items:center;gap:1px;flex:none;color:var(--pp-text-tertiary);cursor:grab}
.cfg-card[data-nt-root] .nt-drag .cfg-btn-icon{width:20px;height:20px;border-radius:5px;color:var(--pp-text-secondary)}
.cfg-card[data-nt-root] .nt-drag .nt-grip{opacity:.45;display:inline-flex}
.cfg-card[data-nt-root] .nt-drag:hover .nt-grip{opacity:1}
.cfg-card[data-nt-root] .nt-pen{width:22px;height:22px;color:var(--pp-text-tertiary)}
.cfg-card[data-nt-root] .nt-acts{display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end}
.cfg-card[data-nt-root] .nt-row-result{display:flex;justify-content:flex-end;padding-top:4px}
.cfg-card[data-nt-root] .nt-rename{width:140px}
.cfg-card[data-nt-root] .nt-dev-table tr[data-off="true"] .nt-dev-name-text{color:var(--pp-text-tertiary)}
.cfg-card[data-nt-root] .nt-edit-row>td{padding:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-row,30%),transparent)}
.cfg-card[data-nt-root] .nt-dev-extra{margin-top:14px}
.cfg-card[data-nt-root] button.cfg-row{width:100%;font:inherit;text-align:left;border:0;background:inherit;color:inherit;cursor:pointer;appearance:none}
.cfg-card[data-nt-root] button.cfg-row[data-on="true"]{box-shadow:inset 3px 0 0 var(--pp-accent,var(--dsw-alias-state-business-primary));background:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary)) 10%,color-mix(in srgb,var(--dsw-alias-bg-layer-2) var(--pp-sf-row,30%),transparent))}
.cfg-card[data-nt-root] .nt-tpl-split{display:grid;grid-template-columns:minmax(200px,240px) minmax(0,1fr);gap:14px;align-items:start}
.cfg-card[data-nt-root] .nt-tpl-main{display:flex;flex-direction:column;gap:14px;min-width:0}
.cfg-card[data-nt-root] .nt-pre{display:block;margin:0;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3) var(--pp-sf-solid,84%),transparent);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.6;white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto}
.cfg-card[data-nt-root] .nt-switch-row{display:flex;flex-wrap:wrap;gap:10px 14px}
.cfg-card[data-nt-root] .nt-secondary-summary{cursor:pointer;color:var(--pp-text-secondary);font-size:12.5px;font-weight:500;line-height:20px;padding:2px 0}
.cfg-card[data-nt-root] .nt-route-devices{flex-wrap:wrap}
.cfg-card[data-nt-root] .nt-ph-panel{display:flex;flex-direction:column;gap:9px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:10px 12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent)}
.cfg-card[data-nt-root] .nt-ph-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.cfg-card[data-nt-root] .nt-ph-search{flex:1 1 200px;min-width:0;width:auto}
.cfg-card[data-nt-root] .nt-ph-cats{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}
.cfg-card[data-nt-root] .nt-ph-list{display:grid;grid-template-columns:1fr;gap:6px;max-height:300px;overflow:auto}
.cfg-card[data-nt-root] .nt-ph-row{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 10px;text-align:left;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 40%,transparent);color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer}
.cfg-card[data-nt-root] .nt-ph-row:hover{border-color:var(--pp-accent,var(--dsw-alias-state-business-primary))}
.cfg-card[data-nt-root] .nt-ph-key{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;color:var(--pp-accent-text);white-space:nowrap}
.cfg-card[data-nt-root] .nt-ph-label{font-size:12.5px;color:var(--dsw-alias-label-primary);align-self:center;font-weight:600}
.cfg-card[data-nt-root] .nt-ph-desc,.cfg-card[data-nt-root] .nt-ph-maps{grid-column:1/-1;font-size:11.5px;line-height:17px;color:var(--pp-text-secondary)}
.cfg-card[data-nt-root] .nt-ph-sample{grid-column:1/-1;font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent);border-radius:6px;padding:4px 7px;white-space:pre-wrap;word-break:break-all;max-height:86px;overflow:auto}
.cfg-card[data-nt-root] .nt-save-dots{display:inline-grid;grid-template-columns:repeat(3,max-content);gap:4px;align-items:center;margin-left:2px}
.cfg-card[data-nt-root] .nt-save-dot{width:4px;height:4px;border-radius:999px;background:currentColor;opacity:.22}
.cfg-card[data-nt-root] .nt-save-dot-a{opacity:1}
.cfg-card[data-nt-root] .nt-save-dot-b{animation:nt-save-dot-b 1.5s steps(1,end) infinite}
.cfg-card[data-nt-root] .nt-save-dot-c{animation:nt-save-dot-c 1.5s steps(1,end) infinite}
@keyframes nt-save-dot-b{0%,33.32%{opacity:.22}33.33%,100%{opacity:1}}
@keyframes nt-save-dot-c{0%,66.65%{opacity:.22}66.66%,100%{opacity:1}}
@media (prefers-reduced-motion:reduce){.cfg-card[data-nt-root] .nt-save-dot-b,.cfg-card[data-nt-root] .nt-save-dot-c{animation:none;opacity:1}}
@media (max-width:720px){.cfg-card[data-nt-root] .nt-tpl-split{grid-template-columns:minmax(0,1fr)}.cfg-card[data-nt-root] .nt-dev-table{min-width:560px}}
`;

		// 左栏「通知」页壳 owner（P1a 页壳标记段之外）：全部挂 [data-pp-page] 前缀，避免影响其它插件。
var PAGE_OWNER_CSS = `/* ===== dsh-notify owner：左栏页壳（页壳标记段之外） ===== */
[data-pp-entry="@ericality/dsh-notify"]{margin:0 0 12px !important}
[data-nt-root] .cfg-tile>.cfg-ctl,[data-pp-page="@ericality/dsh-notify"] .cfg-tile>.cfg-ctl{margin-left:6px;flex:1 1 auto;min-width:0;justify-content:flex-end}
[data-nt-root] .cfg-tile .cfg-input,[data-pp-page="@ericality/dsh-notify"] .cfg-tile .cfg-input{width:100%;min-width:0}
[data-nt-root] .cfg-tile .cfg-select,[data-pp-page="@ericality/dsh-notify"] .cfg-tile .cfg-select{width:100%;min-width:0}
[data-nt-root] .cfg-tile>.cfg-t,[data-pp-page="@ericality/dsh-notify"] .cfg-tile>.cfg-t{flex:0 0 auto}
[data-nt-root] .cfg-tile .cfg-d,[data-pp-page="@ericality/dsh-notify"] .cfg-tile .cfg-d{flex:none;white-space:nowrap;overflow:visible}
[data-nt-root] .nt-adv-group,[data-pp-page="@ericality/dsh-notify"] .nt-adv-group{gap:4px}
[data-nt-root] .nt-adv-group .cfg-section-head,[data-pp-page="@ericality/dsh-notify"] .nt-adv-group .cfg-section-head{margin:2px 0}
[data-nt-root] .cfg-section-head+.cfg-group,[data-pp-page="@ericality/dsh-notify"] .cfg-section-head+.cfg-group{margin-top:0}
[data-pp-page="@ericality/dsh-notify"].nt-page{height:100%;overflow:auto;box-sizing:border-box;padding:18px 22px;background:transparent}
[data-pp-page="@ericality/dsh-notify"] .nt-page-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:0 0 12px;border-bottom:1px solid var(--dsw-alias-border-l2);margin-bottom:12px;max-width:1100px;margin-left:auto;margin-right:auto}
[data-pp-page="@ericality/dsh-notify"] .nt-page-ico{font-size:20px;line-height:1;display:inline-flex}
[data-pp-page="@ericality/dsh-notify"] .nt-page-t{min-width:0}
[data-pp-page="@ericality/dsh-notify"] .nt-page-title{font-size:16px;font-weight:700;color:var(--dsw-alias-label-primary)}
[data-pp-page="@ericality/dsh-notify"] .nt-page-sub{font-size:11.5px;color:var(--pp-text-tertiary);margin-top:2px}
[data-pp-page="@ericality/dsh-notify"] .nt-page-stat{margin-left:auto;font-size:11.5px;color:var(--pp-text-secondary)}
[data-pp-page="@ericality/dsh-notify"] .nt-page-body{max-width:1100px;margin:0 auto;display:flex;flex-direction:column;gap:9px;min-width:0}
@media (max-width:720px){[data-pp-page="@ericality/dsh-notify"].nt-page{padding:12px}}
`;

		/** 幂等注入：内核 style（dsh-nt-kernel-css）＋ owner style（dsh-nt-card-css）；两 id 各自唯一。 */
		function injectCss() {
			if (typeof document === "undefined") return;
			try {
				if (!document.getElementById("dsh-nt-kernel-css")) {
					var stK = document.createElement("style");
					stK.id = "dsh-nt-kernel-css";
					stK.textContent = SETTINGS_KERNEL_CSS.join("\n");
					(document.head || document.documentElement).appendChild(stK);
				}
			} catch (e) { /* 样式失败不影响功能 */ }
			try {
				if (!document.getElementById("dsh-nt-card-css")) {
					var stO = document.createElement("style");
					stO.id = "dsh-nt-card-css";
					stO.textContent = UI_V2_CSS;
					(document.head || document.documentElement).appendChild(stO);
				}
			} catch (e) { /* 样式失败不影响功能 */ }
		}
		// ---------- 控制器: /notify-hub RPC + snapshot store (仿「模型与密钥」卡) ----------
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
			var store = createSnapshotStore({ status: "loading", loaded: false, data: null, error: "" });
			var lastValue = null;
			function call(endpoint, payload) {
				var rpc = connection && connection.rpc;
				if (!rpc || typeof rpc.call !== "function") {
					return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
				}
				return faceRpc(rpc, CHANNEL.replace(/^\//, ""), endpoint, payload || {}).then(function (result) {
					return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
				}).catch(function (err) {
					return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
				});
			}
			function publish(value) {
				lastValue = value;
				store.set({ status: "ready", loaded: true, data: value, error: "" });
				return value;
			}
			function fail(message) {
				store.set({ status: "error", loaded: lastValue !== null, data: lastValue, error: message || "读取失败" });
			}
			/** get: 卡加载即拉取 (服务端为权威源; 只回 urlTail, 无明文; 回 types/effective/options)。 */
			function refresh() {
				return call("get", {}).then(function (res) {
					var value = res && res.ok ? res.value : null;
					if (value && typeof value === "object") { publish(value); return value; }
					fail(res && res.error && res.error.message);
					return null;
				});
			}
			refresh();
			return {
				store: store,
				refresh: refresh,
				/** payload: { id?, name, kind, url?, enabled? } —— url 缺省/空串 = 保留原 url (§4)。 */
				saveDevice: function (payload) {
					return call("saveDevice", payload).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				deleteDevice: function (id) {
					return call("deleteDevice", { id: id }).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				/**
				 * ★件F（2026-10-05，用户令「可以 order也加 签卡吧」）：**渠道排序**（**仅同类型组内**，不跨组）。
				 * payload: `{ kind, ids }` —— `ids` 必须是**该 kind 组现有设备的全集**的一个不重复排列；
				 * 服务端非法输入一律 `bad-request` 且盘上逐字不变（**不静默**）。
				 */
				reorderDevices: function (payload) {
					return call("reorderDevices", payload).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				/** payload: { routeDefault?, routes? } —— routes 为完整映射: custom ⇒ ids, off ⇒ [] (显式零请求)。 */
				setRoutes: function (payload) {
					return call("setRoutes", payload).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				/**
				 * payload: { minTurnMs?, bannerSummary?, reconcile? } —— 契约 §4 新增端点。
				 * 旧 host 无此端点 ⇒ 返回 { ok:false }, 调用方按"只提示不判整次失败"降级(契约 §5 补充 ③)。
				 */
				setOptions: function (payload) {
					return call("setOptions", payload).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				/** 只打被点的那一台; value = { id, status:"ok"|"fail", error? }。 */
				test: function (id) {
					return call("test", { id: id });
				},
				/** v0.9.1: 模板库新增/编辑 `{id?, name, title?, body?}`。 */
				saveTemplate: function (payload) {
					return call("saveTemplate", payload).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				/** v0.9.1: 删除模板 `{id}`（内置不可删；仍被设备使用 ⇒ 服务端拒绝）。 */
				deleteTemplate: function (payload) {
					return call("deleteTemplate", payload).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				/** v0.9.0 兼容别名：按 kind 编辑内置默认模板。 */
				setTemplates: function (payload) {
					return call("setTemplates", payload).then(function (res) {
						if (res && res.ok) refresh();
						return res;
					});
				},
				/** v0.9.0: 模板预览（零网络/零写盘）。payload `{deviceId?,kind?,type?,...}`。 */
				preview: function (payload) {
					return call("preview", payload || {});
				}
			};
		}

		// ---------- v0.9.3：占位符选择器（分组 + 搜索 + 始终可见说明，触屏友好） ----------
		const PH_GROUPS = [
			{ id: "common", label: "常用" },
			{ id: "basic", label: "标题与状态" },
			{ id: "content", label: "内容" },
			{ id: "context", label: "时间 / 设备" },
			{ id: "sep", label: "分隔符" },
			{ id: "all", label: "全部" }
		];
		function phGroupOf(key) {
			if (key.indexOf("sep") === 0) return "sep";
			if (["question", "answer", "summary", "footer", "body"].indexOf(key) >= 0) return "content";
			if (["time", "date", "iso", "type", "typeLabel", "group", "level", "device", "deviceName", "kind"].indexOf(key) >= 0) return "context";
			return "basic";
		}
		const PH_COMMON_KEYS = ["title", "titleFull", "emoji", "status", "answer", "body", "time", "deviceName"];
		function normalizePhList(list) {
			return (Array.isArray(list) ? list : []).map(function (p) {
				return {
					key: String(p.key || ""), label: String(p.label || p.key || ""), desc: String(p.desc || ""),
					// v0.11.0：服务端 tplMeta.placeholders 增 maps（映射到通知哪一部分）+ sample（具体例子）
					maps: String(p.maps || ""), sample: String(p.sample == null ? "" : p.sample),
					group: p.group || phGroupOf(String(p.key || "")),
					common: p.common !== undefined ? !!p.common : PH_COMMON_KEYS.indexOf(String(p.key || "")) >= 0
				};
			}).filter(function (p) { return p.key; });
		}
		function PlaceholderPicker(props) {
			var h = react.createElement;
			var placeholders = normalizePhList(props.placeholders);
			var [open, setOpen] = react.useState(false);
			var [search, setSearch] = react.useState("");
			var [group, setGroup] = react.useState("common");
			var [target, setTarget] = react.useState("body");
			var [msg, setMsg] = react.useState("");
			var q = search.trim().toLowerCase();
			var rows = placeholders.filter(function (p) {
				if (group === "common" && !p.common) return false;
				if (group !== "all" && group !== "common" && p.group !== group) return false;
				if (!q) return true;
				return (p.key + " " + p.label + " " + p.desc + " " + p.maps + " " + p.sample).toLowerCase().indexOf(q) >= 0;
			});
			function insert(p) {
				if (typeof props.onInsert === "function") props.onInsert(p.key, target);
				setMsg("已插入 {{" + p.key + "}} 到「" + (target === "title" ? "标题" : "正文") + "」");
			}
			return h("div", { className: "cfg-field", "data-ph-picker": "1" }, [
				h("div", { className: "cfg-head" }, [
					h("span", { className: "cfg-label" }, "插入占位符（" + placeholders.length + " 个）"),
					h("button", {
						type: "button", className: "cfg-btn cfg-btn-sm", "data-ph-toggle": "1",
						"aria-expanded": open ? "true" : "false", disabled: props.busy,
						onClick: function () { setOpen(!open); setMsg(""); }
					}, open ? "收起占位符面板" : "展开占位符面板")
				]),
				open ? h("div", { className: "nt-ph-panel", "data-ph-open": "1" }, [
					h("div", { className: "nt-ph-top", key: "top" }, [
						h("input", {
							className: "cfg-input nt-ph-search", "data-ph-search": "1", value: search,
							placeholder: "搜索占位符 / 中文说明",
							onChange: function (e) { setSearch(e.target.value); }
						}),
						h("span", { className: "cfg-hint" }, "插入到"),
						h("span", { className: "cfg-seg", "data-ph-target": target }, [
							h("button", {
								type: "button", key: "body", className: "cfg-seg-btn", "data-v": "body",
								"aria-pressed": target === "body" ? "true" : "false", "data-on": target === "body" ? "true" : "false",
								onClick: function () { setTarget("body"); }
							}, "正文"),
							h("button", {
								type: "button", key: "title", className: "cfg-seg-btn", "data-v": "title",
								"aria-pressed": target === "title" ? "true" : "false", "data-on": target === "title" ? "true" : "false",
								onClick: function () { setTarget("title"); }
							}, "标题")
						]),
						h("button", { type: "button", className: "cfg-btn cfg-btn-sm", "data-ph-close": "1", onClick: function () { setOpen(false); } }, "完成")
					]),
					h("div", { className: "nt-ph-cats", key: "cats" }, PH_GROUPS.map(function (g) {
						return h("button", {
							type: "button", key: g.id, className: "cfg-seg-btn", "data-ph-group": g.id,
							"aria-pressed": group === g.id ? "true" : "false",
							"data-on": group === g.id ? "true" : "false", onClick: function () { setGroup(g.id); }
						}, g.label);
					})),
					h("div", { className: "nt-ph-list", key: "list", "data-ph-list": "1" }, rows.length ? rows.map(function (p) {
						return h("button", {
							type: "button", key: p.key, className: "nt-ph-row", "data-ph-key": p.key,
							title: "", onClick: function () { insert(p); }
						}, [
							h("code", { className: "nt-ph-key", key: "k" }, "{{" + p.key + "}}"),
							h("span", { className: "nt-ph-label", key: "l" }, p.label),
							h("span", { className: "nt-ph-desc", key: "d" }, p.desc || "（无说明）"),
							// v0.11.0：把「这个占位符会出现在通知的哪一部分」写清楚（用户：我之前都不知道）
							p.maps ? h("span", { className: "nt-ph-maps", key: "m", "data-ph-maps": p.key }, "→ " + p.maps) : null,
							// v0.11.0：具体例子（不是“实例”二字；预览/测试推送用的是同一套例子）
							p.sample ? h("span", { className: "nt-ph-sample", key: "s", "data-ph-sample": p.key }, "例：" + p.sample) : null
						]);
					}) : h("div", { className: "cfg-empty" }, "没有匹配的占位符")),
					msg ? h("div", { className: "cfg-status", key: "msg", "data-tone": "ok", "data-ph-msg": "1" }, msg) : null
				]) : null
			]);
		}

		// ---------- 「通知（Bark / 群晖）」设置卡 ----------
		function NotifyCard(props) {
			var state = props.useNotifyHub(function (s) { return s; });
			var h = react.createElement;
			var data = state && state.data;
			var loaded = !!(state && state.loaded);
			var devices = data && Array.isArray(data.devices) ? data.devices : [];
			var types = data && Array.isArray(data.types) && data.types.length ? data.types : TYPES_FALLBACK;
			var enabledCount = devices.filter(function (d) { return d && d.enabled !== false; }).length;
			var serverRoutes = (data && data.routes && typeof data.routes === "object") ? data.routes : {};
			var serverDefault = (data && Array.isArray(data.routeDefault)) ? data.routeDefault : [];
			var serverEffective = (data && data.effective && typeof data.effective === "object") ? data.effective : {};
			var serverOptions = normalizeOptions(data && data.options);
			// 旧 host 探测(契约 §5 补充): 新 host 的 get 必回 options ⇒ 缺失 = host 侧插件未更新
			var staleHost = !(data && data.options && typeof data.options === "object");
			// ★件B: 分隔符元数据（**服务端为准**；旧 host 未回 ⇒ 用与真源逐字一致的兜底表）
			var sepMeta = (data && Array.isArray(data.sepMeta) && data.sepMeta.length) ? data.sepMeta : SEP_META_FALLBACK;
			// ★件C: 内容段元数据（同样服务端为准；旧 host 未回 ⇒ 用与真源逐字一致的兜底表）
			var segMeta = (data && Array.isArray(data.segMeta) && data.segMeta.length) ? data.segMeta : SEG_META_FALLBACK;
			// v0.9.0: 模板/渠道参数元数据（服务端 `tplMeta` 为准；旧 host 未回 ⇒ 兜底）
			var tplMeta = tplMetaOf(data);
			var serverTemplates = templatesOf(data);
			var defaultsView = (data && data.defaults && typeof data.defaults === "object") ? data.defaults : null;

			var [editing, setEditing] = react.useState(null);          // { id, form } —— 行内编辑
			var [addForm, setAddForm] = react.useState(emptyForm());   // 添加设备表单
			// P4 路线 B：取消五 Tab 与抽屉；addOpen = 行内新增表单展开，editing = 行内编辑展开。
			var [addOpen, setAddOpen] = react.useState(false);         // 行内新增表单是否展开
			var [renameId, setRenameId] = react.useState(null);        // 行内改名中的设备 id
			var renameRef = react.useRef(null);                        // 改名输入节点
			var renameCancelRef = react.useRef(false);                 // Esc 取消 ⇒ blur 守卫（防"取消却提交"）
			var [draftRoutes, setDraftRoutes] = react.useState({});    // 通知项目路由草稿 (routes 完整映射)
			var [draftDefault, setDraftDefault] = react.useState([]);  // 默认路由草稿
			var [draftSec, setDraftSec] = react.useState(String(Math.round(serverOptions.minTurnMs / 1000))); // 阈值(秒)草稿
			// ★T52（2026-10-08，`#A544` ③「甲′」）：阈值框也改为**离开输入框（blur）才提交**。
			//   与 5 键框**同构**（非受控 ＋ 键入期零 setState／零定时器／零 DOM 回写 ＋ 回读聚焦守卫），
			//   但 **`draftSec` 仍是 state** —— 因为它是 `curSnap`/`isDirty`/撤销按钮的**真值来源**，
			//   撤销语义（`#A413`）**一行不改**：`ref` 只在"键入期"承载文本，**提交点**才 `setDraftSec`。
			var secDraftRef = react.useRef(String(Math.round(serverOptions.minTurnMs / 1000))); // 键入中的文本（**永不据此渲染**）
			var secNodeRef = react.useRef(null);                      // 阈值 input 节点（回读时按需写回）
			var secFocusedRef = react.useRef(false);                  // 该框此刻是否聚焦（**回读不得覆盖正在输入的框**）
			var [draftBanner, setDraftBanner] = react.useState(serverOptions.bannerSummary);
			var [draftReconcile, setDraftReconcile] = react.useState(serverOptions.reconcile);
			var [staleOpts, setStaleOpts] = react.useState(false);     // setOptions 失败(旧 host) ⇒ 只提示不判失败
			// ★件J-甲（2026-10-07）：全局参数的**输入界面**（★件J-乙 起 6 键）—— **离开输入框（blur）才保存**。
			//   用户硬口径：「只要没离开这个输入框 就不要打断」⇒ 键入期 **零 setState／零定时器／零 DOM 回写**。
			var [optMsg5, setOptMsg5] = react.useState(null);         // { kind:"ok"|"clamp"|"err", text }
			var optDraft5 = react.useRef({});                         // key -> 输入中的文本（**只进 ref，永不据此渲染**）
			var optNodes5 = react.useRef({});                         // key -> input 节点（服务端回读时按需写回）
			var optFocus5 = react.useRef(null);                       // 当前聚焦的键（**服务端回读不得覆盖正在输入的框**）
			var [activeTab, setActiveTab] = react.useState(function () { try { return localStorage.getItem("dsh-pp-tab:notify") || "base"; } catch (e) { return "base"; } });
			function switchTab(k) { setActiveTab(k); try { localStorage.setItem("dsh-pp-tab:notify", k); } catch (e) {} }
			var [busy, setBusy] = react.useState(false);
			var [error, setError] = react.useState("");                // 卡的全局错误/负向反馈
			var [editErrs, setEditErrs] = react.useState({});        // 编辑表单字段错误
			var [addErrs, setAddErrs] = react.useState({});           // 添加表单字段错误
			var [tests, setTests] = react.useState({});                // id -> { pending } | { status, error }
			var [payDraft, setPayDraft] = react.useState({});          // ★件B: devId -> { mode:"default"|"custom", specs }
			var [payNotes, setPayNotes] = react.useState({});          // ★件B: devId -> [降级/结果说明]（就地可见，不静默）
			// v0.9.0: 设备级模板（{{占位符}}）草稿/预览/说明 + 渠道级默认模板草稿
			var [tplDraft, setTplDraft] = react.useState({});          // devId -> { title, body }
			var [tplNotes, setTplNotes] = react.useState({});          // devId -> [说明/降级]
			var [tplPrev, setTplPrev] = react.useState({});            // devId -> { pending } | { mode,title,body,pages,notes,error }
			var [tplExampleSel, setTplExampleSel] = react.useState({}); // devId -> "full"|"simple"
			var tplFocus = react.useRef({});                            // devId -> "title"|"body"（插入占位符的目标）
			var tplNodes = react.useRef({});                            // devId -> { title:node, body:node }
			// v0.9.1: 模板库编辑器（新增/编辑同一条表单）
			var [tplEdit, setTplEdit] = react.useState(null);          // null | { id?, name, title, body }
			var [tplEditNotes, setTplEditNotes] = react.useState([]);   // [说明/错误]
			var [tplEditPrev, setTplEditPrev] = react.useState(null);   // 编辑中的模板预览
			var [tplLibPrev, setTplLibPrev] = react.useState(null);     // 兼容旧服务端预览（新 UI 用实时预览）
			var [prevDeviceId, setPrevDeviceId] = react.useState("");   // 实时预览设备
			var [prevType, setPrevType] = react.useState("task.done");  // 实时预览通知类型
			var [prevSample, setPrevSample] = react.useState(true);     // 实时预览：用示例内容（标题/正文真实运行时为空）
			var tplEditFocus = react.useRef("body");                    // 插入占位符目标
			var tplEditNodes = react.useRef({});                        // { title:node, body:node }
			/** ★件F：拖拽提示行（跨组拖放被拒时如实提示；不改数据）。 */
			var [dragMsg, setDragMsg] = react.useState("");
			var [savedAt, setSavedAt] = react.useState(null);
			var [savedStale, setSavedStale] = react.useState(false);   // 本次"已保存"是否为降级提示文案
			var flashTimer = react.useRef(null);
			// ★ 即改即存 ＋ 一键撤销（`#A413` 件1；用户 2026-10-02 批「按你的推荐来」）
			var [baseline, setBaseline] = react.useState(null);   // **打开面板那一刻**的服务端快照（**内存**，不落 localStorage）；关闭即清
			var [armed, setArmed] = react.useState(false);        // 是否处于"本次打开"中（撤销可用性前置）
			var lastWritten = react.useRef(null);                 // 最近一次**写盘成功**的快照（＝推送判据；防"与 baseline 比对"造成写循环）
			/** ★T52（`#A544` ③(v)）：`armed` 的**同步镜像** —— 收起/卸载要**立即**失效（state 是异步的，
			 *  用它挡不住"收起后已排队的写"）；`writeSnap` 的 `armed` 校验读这个 ref。 */
			var armedRef = react.useRef(false);
			/** ★`#A547` (a) 二次（VM 实测 `after=1` ⇒ 一次去重不够）：**在飞快照签名** ——
			 *  `lastWritten` 只在"写成功"后才更新，而一次 `writeSnap` 是**两条 RPC 串行**，
			 *  窗口内第二条同快照调用会**双双通过**（`writing.current` 已提前清、`lastWritten` 还是旧值）。 */
			var inFlightSig = react.useRef(null);
			var cardRoot = react.useRef(null);                    // 卡内首个节点：用于 `closest("details")` 判定面板开/关
			var pushTimer = react.useRef(null);
			var writing = react.useRef(false);
			react.useEffect(function () {
				return function () { if (flashTimer.current) clearTimeout(flashTimer.current); };
			}, []);
			/** 服务端快照变化 → 重置草稿 (服务端为权威源; 「重新加载」也走这里)。 */
			react.useEffect(function () {
				if (!data) return;
				setDraftRoutes(serverRoutes);
				setDraftDefault(serverDefault);
				setDraftSec(String(Math.round(serverOptions.minTurnMs / 1000)));
				// ★T52：服务端快照为权威源 ⇒ **同步重置 `secDraftRef`**（但**不覆盖正在输入的框**：聚焦守卫见下）
				secDraftRef.current = String(Math.round(serverOptions.minTurnMs / 1000));
				setDraftBanner(serverOptions.bannerSummary);
				setDraftReconcile(serverOptions.reconcile);
				lastWritten.current = SNAP(serverRoutes, serverDefault, serverOptions.minTurnMs, serverOptions.bannerSummary, serverOptions.reconcile);
				setPayDraft({}); // ★件B: 载荷草稿随服务端快照复位（服务端为权威源；就地说明 payNotes 保留）
				// v0.9.1: 设备高级覆盖草稿随服务端快照复位（服务端为权威源）；模板库编辑器保留用户正在编辑的内容
				setTplDraft({});
				if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; }
			}, [data]);

			function flashSaved(stale) {
				setSavedStale(!!stale);
				setSavedAt(Date.now());
				if (flashTimer.current) clearTimeout(flashTimer.current);
				// ★ 2026-10-02（`#A432` 件B，默认候选）：**已保存驻留 2s 后静默**（原 1800ms）
				flashTimer.current = setTimeout(function () { setSavedAt(null); }, 2000);
			}
			function errText(res, fallback) {
				return (res && res.error && res.error.message) || fallback;
			}
			/** 客户端即时校验 (服务端仍强制; 这里只为省一次往返)。 */
			function validate(form, requireUrl) {
				var errs = {};
				var name = String(form.name || "").trim();
				if (!name) errs.name = "名称不能为空";
				else if (name.length > 32) errs.name = "不能超过 32 个字符";
				var url = String(form.url || "").trim();
				if (url && !URL_RE.test(url)) errs.url = "必须以 http(s):// 开头";
				else if (!url && requireUrl) errs.url = "URL 不能为空";
				return errs;
			}

			/** P4 路线 B：行内新增/编辑展开（原抽屉已删）；两态互斥 —— 编辑态 ＝ editing 非空；新增态 ＝ addOpen。 */
			function openAdd(kind) {
				setError("");
				setEditing(null);
				setAddErrs({});
				setAddForm(Object.assign({}, emptyForm(), kind ? { kind: kind } : {}));
				setAddOpen(true);
			}
			function closeAddForms() {
				setEditing(null);
				setAddOpen(false);
				setEditErrs({});
				setAddErrs({});
			}
			/**
			 * v0.9.3：**行内改名**（v0.9.2 只能进编辑表单改；用户「设备名称要能自定义吧?」）。
			 * 服务端 `saveDevice` 对未传键是 additive 保留（url / enabled / 模板 / bark 参数 / 分隔符都不动）
			 * ⇒ 只发 id + kind + name 是安全的（已核 index.js:1252 起的合并逻辑）。
			 */
			function commitRename(dev, rawName) {
				var name = String(rawName == null ? "" : rawName).trim();
				setRenameId(null);
				if (!name || name === (dev.name || dev.id)) return;
				if (name.length > 32) { setError("设备名称不能超过 32 个字符（未改名）"); return; }
				setError("");
				setBusy(true);
				props.saveDevice({ id: dev.id, kind: dev.kind, name: name }).then(function (res) {
					setBusy(false);
					if (res && res.ok) { setError(""); flashSaved(false); }
					else setError(errText(res, "改名失败"));
				}, function () { setBusy(false); setError("改名失败（请求被拒/断链）"); });
			}
						function startEdit(dev) {
				setError("");
				setEditErrs({});
				var b = dev.bark || {};
				setEditing({ id: dev.id, form: {
					name: dev.name || dev.id, kind: dev.kind || "bark", url: "",
					// v0.9.1: 设备选择的模板（空 ⇒ 按渠道内置默认）
					templateId: (dev.tpl && dev.tpl.templateId) || "",
					// v0.9.0: Bark 渠道参数（默认空 ⇒ 按 type 冻结表；v0.11.0 现读：图标空 ⇒ 不带 icon 字段）
					barkGroup: b.group || "", barkLevel: b.level || "", barkSound: b.sound || "", barkIcon: b.icon || "",
					barkIsArchive: b.isArchive === 0 ? 0 : 1,
					// ★v0.11.9：Bark 单条载荷上限设备级覆盖（空 = 继承全局；0 = 本设备不截断）
					barkMaxPayloadBytes: (b.maxPayloadBytes === null || b.maxPayloadBytes === undefined) ? "" : String(b.maxPayloadBytes)
				} });
			}
			function patchEdit(next) { setEditing(Object.assign({}, editing, { form: Object.assign({}, editing.form, next) })); }
			function submitEdit() {
				if (!editing) return;
				var errs = validate(editing.form, false);
				if (Object.keys(errs).length) { setEditErrs(errs); return; }
				setEditErrs({});
				setError("");
				setBusy(true);
				var payload = { id: editing.id, name: editing.form.name.trim(), kind: editing.form.kind };
				payload.templateId = String(editing.form.templateId || "");   // 空串 ⇒ 服务端删键（按渠道内置默认）
				var url = String(editing.form.url || "").trim();
				if (url) payload.url = url;            // 留空 = 不修改 (不下发 url 字段)
				if (editing.form.kind === "bark") {
					payload.barkGroup = String(editing.form.barkGroup || "").trim();
					payload.barkLevel = String(editing.form.barkLevel || "").trim();
					payload.barkSound = String(editing.form.barkSound || "").trim();
					payload.barkIcon = String(editing.form.barkIcon || "").trim();
					payload.barkIsArchive = editing.form.barkIsArchive === 0 ? 0 : 1;
					// ★v0.11.9：留空串 ⇒ 服务端删键（继承全局）；"0" ⇒ 本设备不截断；正整数 ⇒ 覆盖
					payload.barkMaxPayloadBytes = String(editing.form.barkMaxPayloadBytes == null ? "" : editing.form.barkMaxPayloadBytes).trim();
				}
				props.saveDevice(payload).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						// ★v0.11.9：服务端夹取/降级说明**就地可见**（不静默）；有说明 ⇒ 保持抽屉打开让人看到
						var limNotes = (res.value && Array.isArray(res.value.barkLimitInfo) ? res.value.barkLimitInfo : [])
							.filter(function (x) { return x && x.note; }).map(function (x) { return x.note; });
						if (limNotes.length) setEditErrs({ barkMaxPayloadBytes: limNotes.join("；") });
						else { setEditing(null); setError(""); }
						flashSaved(false);
					} else setError(errText(res, "保存设备失败"));
				}, function () { setBusy(false); setError("保存设备失败"); });
			}
			function submitAdd() {
				var errs = validate(addForm, true);
				if (Object.keys(errs).length) { setAddErrs(errs); return; }
				setAddErrs({});
				setError("");
				setBusy(true);
				props.saveDevice({ name: addForm.name.trim(), kind: addForm.kind, url: String(addForm.url).trim() }).then(function (res) {
					setBusy(false);
					if (res && res.ok) { setAddForm(emptyForm()); setAddOpen(false); setError(""); flashSaved(false); }
					else setError(errText(res, "添加设备失败"));
				}, function () { setBusy(false); setError("添加设备失败"); });
			}
			function toggleDevice(dev) {
				setError("");
				setBusy(true);
				props.saveDevice({ id: dev.id, name: dev.name, kind: dev.kind, enabled: dev.enabled === false }).then(function (res) {
					setBusy(false);
					if (res && res.ok) { setError(""); flashSaved(false); }
					else setError(errText(res, "切换启用状态失败"));
				}, function () { setBusy(false); setError("切换启用状态失败"); });
			}
			function removeDevice(dev) {
				setError("");
				setBusy(true);
				props.deleteDevice(dev.id).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						if (editing && editing.id === dev.id) setEditing(null);
						// deleteDevice 同时从 routeDefault 与所有 routes 剔除该 id (服务端行为)
						setError("");
						flashSaved(false);
					} else setError(errText(res, "删除设备失败"));
				}, function () { setBusy(false); setError("删除设备失败"); });
			}
			function runTest(dev) {
				setError("");
				setTests(function (prev) { return Object.assign({}, prev, { [dev.id]: { pending: true } }); });
				props.test(dev.id).then(function (res) {
					// §4: value = { id, status: "ok"|"fail", error? }
					var v = res && res.ok && res.value ? res.value : null;
					var next = v
						? (v.status === "ok" ? { status: "ok" } : { status: "fail", error: v.error || "发送失败" })
						: { status: "fail", error: errText(res, "发送失败") };
					setTests(function (prev) { return Object.assign({}, prev, { [dev.id]: next }); });
				}, function (err) {
					setTests(function (prev) {
						return Object.assign({}, prev, { [dev.id]: { status: "fail", error: String((err && err.message) || err) } });
					});
				});
			}

			// ---- 通知项目 (契约 §5): 三态推导 = routes 键判定; 胶囊显示"实际发往谁" ----
			/** 行内胶囊显示的设备集: off ⇒ 空; custom ⇒ 草稿; default ⇒ 服务端 effective(权威)或本地回退解析。 */
			function rowEffIds(type, mode) {
				if (mode === "off") return [];
				if (mode === "custom") return filterEnabled(draftRoutes[type], devices);
				var defaultDirty = JSON.stringify(draftDefault) !== JSON.stringify(serverDefault);
				if (!defaultDirty && Array.isArray(serverEffective[type])) return filterEnabled(serverEffective[type], devices);
				return defaultResolvedIds(draftDefault, devices);
			}
			/** 分段控件: 切 custom ⇒ 以当前 effective 为起点(原为 off ⇒ 默认路由解析结果, 不得变空); off ⇒ []; default ⇒ 删键。 */
			function setRowMode(type, v) {
				setDraftRoutes(function (prev) {
					var mode = modeFromRoutes(prev, type);
					if (v === mode) return prev;
					var next = Object.assign({}, prev);
					if (v === "custom") {
						var startIds = (mode === "off" ? defaultResolvedIds(draftDefault, devices) : rowEffIds(type, "default")).slice();
						// 2026-12-28（0.13.0）：默认不推类型（defaultOff，如 team.member.done / task.aborted / line-guard.hardline）
						// 在「默认」态的 effective 为空且不回落 routeDefault，直接点「自选」会落成 off（无可选设备）；
						// 回退到默认路由解析结果，与「关闭 → 自选」同起点，保证逐 type 自选可达。
						if (!startIds.length) startIds = defaultResolvedIds(draftDefault, devices).slice();
						next[type] = startIds;
					} else if (v === "off") {
						next[type] = [];
					} else {
						delete next[type];
					}
					return next;
				});
			}
			/** 默认态只读(胶囊 no-op); off 态不可点; 只有 custom 态可勾/去勾。 */
			function toggleRowChip(type, id) {
				setDraftRoutes(function (prev) {
					if (modeFromRoutes(prev, type) !== "custom") return prev;
					var arr = (prev[type] || []).slice();
					var i = arr.indexOf(id);
					if (i >= 0) arr.splice(i, 1); else arr.push(id);
					var next = Object.assign({}, prev);
					next[type] = arr;
					return next;
				});
			}
			function toggleDefault(id) {
				setDraftDefault(function (prev) {
					var arr = prev.slice();
					var i = arr.indexOf(id);
					if (i >= 0) arr.splice(i, 1); else arr.push(id);
					return arr;
				});
			}
			/* ================= ★ 即改即存 ＋ 一键撤销（`#A413` 件1） =================
			 * ① **改动即写**：**开关类立即**；**阈值框 ⇒ ★T52 起「离开输入框（blur）才提交」**（含"收起面板兜底提交"）
			 *   —— **不再是"键入停顿 600ms 防抖"**（旧写法会在打字中途写盘并 `busy` 夺焦）② 卡底「↩ 撤销本次改动」
			 *   ＝把**打开面板那一刻**的值写回（**本次打开以来全部改动一起还原**，不是"只撤最后一次"）
			 * ③ **关闭面板（卡体 `<details>` 收起）⇒ 丢弃 baseline** ⇒ 撤销失效 ④ `baseline` ＝ **内存**（**不新增 `localStorage` 键**）
			 * ⑤ **失败 ⇒ 显示值回滚到"写盘成功的值" ＋ 卡内红字点名原因**（`props.refresh()` 重拉真值 ⇒ 草稿随服务端快照重置，**不静默**）
			 * ⑥ **RPC 形状一字不改**（仍 `setRoutes` / `setOptions`）；**平铺态**（`.dsh-lp-flat`，容器无折叠）**无"关闭"语义**
			 *   ⇒ baseline 寿命 ＝ **组件挂载期**（如实，不假装有）。 */
			function SNAP(routes, def, minTurnMs, bannerSummary, reconcile) {
				return { routes: JSON.parse(JSON.stringify(routes || {})), def: (def || []).slice(), minTurnMs: minTurnMs, bannerSummary: !!bannerSummary, reconcile: !!reconcile };
			}
			function serverSnap() {
				return SNAP(serverRoutes, serverDefault, serverOptions.minTurnMs, serverOptions.bannerSummary, serverOptions.reconcile);
			}
			function curSnap() {
				var sec = parseSeconds(draftSec);
				return SNAP(draftRoutes, draftDefault, sec === null ? serverOptions.minTurnMs : sec * 1000, draftBanner, draftReconcile);
			}
			function sameSnap(x, y) { return !!x && !!y && JSON.stringify(x) === JSON.stringify(y); }
			function knownTypes() {
				var known = {};
				types.forEach(function (t) { if (t && t.type) known[t.type] = true; });
				return known;
			}
			function writeFail(msg) {
				writing.current = false;
				setSavedStale(false);
				setError(msg + " —— 已回滚为服务端现值");
				if (props.refresh) props.refresh();      // 重拉真值 ⇒ 草稿随服务端快照重置 ＝ 显示值回滚
			}
			/** 写一次（routes ＋ options；**两条 RPC 形状逐字未改**）。
			 *  ★T52（`#A544` ③(v)）：增 `armed` 校验 —— 「已收起/已卸载」时**不得再写盘**（丢弃已排队的自动写）。
			 *  `bypassArmed` **只给"收起兜底提交"用**：那一路是**先把 `armed` 置 false 再把最后一批草稿提交掉**
			 *  （顺序不可换：否则收起后 ≥1s 仍可能有迟到写 —— 正是本件要修的时序缺陷）。 */
			function writeSnap(sv, okMsg, bypassArmed) {
				if (!sv) return;
				if (!bypassArmed && !armedRef.current) return;   // 收起/卸载后 ⇒ 拒绝写（不静默、不报错、不写盘）
				if (writing.current) return;
				// ★`#A547` (a)：**同一快照不重复写**去重 —— `writing.current` 只防"同时在写"，
				//   防不住"前一次已回来、后一次又发同一份"（VM 真浏览器臂实测：收起兜底**直调**本函数
				//   ＋ 自动写 effect **排队** ⇒ 同一份 `26000` 被写两次，**迟到的第二条把用户"恢复 10000"的
				//   已接受写入盖掉** ＝ 数据正确性问题）。⇒ 与 `lastWritten` 逐字比对（同一序列化串即同快照）。
				var _sig = JSON.stringify(sv);
				if ((lastWritten.current && _sig === JSON.stringify(lastWritten.current))
					|| (inFlightSig.current && _sig === inFlightSig.current)) {
					if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; }
					return;
				}
				inFlightSig.current = _sig;                                      // ★登记"在飞"（写毕清）
				writing.current = true;
				setBusy(true);
				var known = knownTypes();
				props.setRoutes({ routeDefault: sv.def.slice(), routes: buildRoutesPayload(sv.routes, known) }).then(function (res) {
					if (!(res && res.ok)) { writing.current = false; inFlightSig.current = null; setBusy(false); writeFail(errText(res, "保存路由失败")); return null; }
					return props.setOptions({ minTurnMs: sv.minTurnMs, bannerSummary: sv.bannerSummary, reconcile: sv.reconcile });
				}).then(function (res2) {
					if (res2 === null) return;           // 路由臂已失败并处理
					writing.current = false;
					inFlightSig.current = null;                                   // ★写毕 ⇒ 允许后续真改动再写
					setBusy(false);
					lastWritten.current = sv;
					setError("");
					if (res2 && res2.ok) { setStaleOpts(false); flashSaved(false); }
					else { setStaleOpts(true); flashSaved(true); }   // 旧 host：路由已存、选项待重启（既有降级语义，逐字保留）
				}, function () { writing.current = false; inFlightSig.current = null; setBusy(false); writeFail("保存失败（网络/服务端异常）"); });
			}
			/** 改动即写：**只剩"开关类"走这里**（阈值已改为 blur 提交 ⇒ 本 effect 不再依赖 `draftSec`）。
			 *  ★T52（`#A544` ③(v)）三处时序修正：① **`armed` 早退前先清 `pushTimer`**（否则收起后定时器仍会触发）
			 *  ② **effect 带 cleanup**（卸载/依赖变化即取消已排队的写）③ 真正写盘前经 `writeSnap` 的 `armed` 校验。 */
			react.useEffect(function () {
				if (!loaded || !armed) {
					if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; }   // ★修正①
					return;
				}
				var cur = curSnap();
				if (sameSnap(cur, lastWritten.current)) return;
				if (pushTimer.current) clearTimeout(pushTimer.current);
				pushTimer.current = setTimeout(function () {
					pushTimer.current = null;
					writeSnap(cur);
				}, 0);
				return function () { if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; } };   // ★修正②
			}, [draftRoutes, draftDefault, draftSec, draftBanner, draftReconcile, armed, loaded]);
			/** ★T52：「**武装**」面板（＝开始"本次打开"）—— **与既有面板开合逻辑逐字同款**：
			 *  `baseline` ＝ **此刻的服务端快照**（撤销的还原目标）＋ `lastWritten` 同步 ＋ `armed=1`。
			 *  为什么提交路径也要武装：`toggle` 事件是**容器（`<details class="dsh-lp-card">`）冒泡**上来的，
			 *  实测**不保证在"展开后立刻键入并失焦"这一串里先于 blur 到达**（VM 场单跑实测：`armed` 仍为 0
			 *  ⇒ 新加的第 ③ 道 `armed` 校验会把这次提交挡掉 ⇒ 用户"打了字、离开框、却没保存"）。
			 *  ⇒ 提交路径**自保**：未武装则当场武装（**此刻服务端值就是"打开那一刻"的值**，语义与既有 `toggle` 分支一致）。 */
			function armNow() {
				if (armedRef.current) return;
				var sv = serverSnap();
				setBaseline(sv);
				lastWritten.current = sv;
				armedRef.current = true;
				setArmed(true);
			}
			/** ★T52：**阈值框的提交点 ＝ 离开输入框（blur）／收起面板（兜底）**。
			 *  **撤销逻辑一行不改**：提交 = 把 `ref` 里的文本 `setDraftSec(...)` ⇒ 之后走的仍是既有
			 *  `curSnap`/`writeSnap`/`lastWritten`/`baseline` 那条路（`#A413` 语义逐字保留）。 */
			function commitSecNow(force) {
				var text = secDraftRef.current;
				var sec = parseSeconds(text);
				if (sec === null) {
					// 非法/空：**不写坏值**（不静默）——把 DOM 拉回服务端现值
					var node0 = secNodeRef.current;
					if (node0) node0.value = String(Math.round(serverOptions.minTurnMs / 1000));
					return;
				}
				if (sec * 1000 === serverOptions.minTurnMs) return;      // 与当前服务端值一致 ⇒ 不动就不写
				armNow();                                                // ★未武装则当场武装（baseline＝此刻服务端值）
				setDraftSec(String(sec));
				var cur = SNAP(draftRoutes, draftDefault, sec * 1000, draftBanner, draftReconcile);
				writeSnap(cur, undefined, !!force);
			}
			/** 撤销：把**打开面板那一刻**的 baseline **原样写回**（同一批 RPC），随后重拉真值 */
			function undoAll() {
				if (!isDirty) return;
				setError("");
				writeSnap(baseline);
			}
			var isDirty = armed && !!baseline && !sameSnap(curSnap(), baseline);
			/** 面板开/关：卡体由容器包在 `<details class="dsh-lp-card">` 里（折叠记忆 `dsh-lp-open`）。
			 *  收起 ⇒ **先兜底提交阈值草稿**（★T52；顺序：**提交 → 再清 baseline/armed**，否则 `writeSnap` 会被 `armed` 挡掉）
			 *  ⇒ **清 baseline**（撤销失效）；再展开 ⇒ **用当前服务端真值重新起 baseline**（＝新一次"打开"）。 */
			react.useEffect(function () {
				var el = cardRoot.current;
				var d = el && typeof el.closest === "function" ? el.closest("details") : null;
				if (!d) return;                          // 平铺态：无"关闭"语义（baseline 寿命＝挂载期）
				var onToggle = function () {
					if (d.open) { armNow(); }
					else {
						if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; }   // ★取消已排队的自动写
						commitSecNow(true);                                                                    // ★兜底提交（bypassArmed）
						armedRef.current = false;
						setBaseline(null); setArmed(false);
					}
				};
				d.addEventListener("toggle", onToggle);
				return function () { d.removeEventListener("toggle", onToggle); };
			}, [serverRoutes, serverDefault, serverOptions, loaded]);
			/** P4 路线 B：**平铺态武装** —— 设置卡现在渲染在 plugins.bundle.config 的平铺 section 里（无 `<details>` 折叠容器），
			 *  没有 `toggle` 事件可等；若不武装，`armedRef` 恒 false ⇒ 路由/开关的「改动即存」会被 writeSnap 的 armed 校验全部挡掉
			 *  （保存态语义失效）。口径与旧注释「平铺态 baseline 寿命 ＝ 挂载期」一致：挂载即武装一次。 */
			react.useEffect(function () {
				if (!loaded) return;
				var el = cardRoot.current;
				var d = el && typeof el.closest === "function" ? el.closest("details") : null;
				if (!d) armNow();
			}, [loaded]);
			/** ★T52（`#A544` ③(v)）：**卸载（关掉卡 / 切走）时**取消已排队的写并失效 `armed`
			 *  —— 卸载分支**不提交**（无法安全更新 state，且服务端可能已不可达）；只保证"不再迟到写盘"。 */
			react.useEffect(function () {
				return function () {
					if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null; }
					armedRef.current = false;
				};
			}, []);
			/** ★T52：**服务端回读的聚焦守卫**（同 5 键框 `optFocus5` 口径）—— 只在该框**未聚焦**时写回 DOM；
			 *  正在输入时**一律不碰**（否则服务端值会把用户正在打的字顶掉）。 */
			react.useEffect(function () {
				var node = secNodeRef.current;
				if (!node || secFocusedRef.current) return;
				var want = String(Math.round(serverOptions.minTurnMs / 1000));
				secDraftRef.current = want;
				if (node.value !== want) node.value = want;
			}, [serverOptions.minTurnMs]);

			// ---- 页面说明（原折叠标题行已移交容器；路线 B：全部纵向表单卡，无 Tab / 无抽屉） ----
			var note = h("p", { className: "cfg-intro" }, [
				h("b", { key: "a" }, "逐项可配："),
				"每行选「默认 / 自选 / 关闭」，行尾写明",
				h("b", { key: "b" }, "实际发往谁"),
				"；",
				h("b", { key: "c" }, "关闭"),
				" = 写显式空路由（旧版空值会回落默认路由 ⇒ 关不掉）。",
				h("br", { key: "br" }),
				h("b", { key: "d" }, "明文只上行："),
				"完整 URL（Bark key / 群晖 webhook）只在保存时上行，列表、响应与日志只回尾号。"
			]);

			// 路线 B：卡根 = 统一设置卡（cfg-card）；页面与插件详情页共用同一组件。
			var ROOT_PROPS = {
				className: "cfg-card nt-root", ref: cardRoot,
				"data-cfg-root": "@ericality/dsh-notify", "data-nt-root": "1", "data-notify-root": "1"
			};

			if (!loaded) {
				return h("div", ROOT_PROPS, [
					note,
					h("div", { className: "cfg-note", key: "loading" }, state && state.status === "error"
						? "读取失败：" + (state.error || "") + "（RPC /notify-hub 未注册？）"
						: "加载中…")
				]);
			}

			// ---- ① 渠道 / 设备（cfg-table；编辑改行内展开表单，取消抽屉） ----
			function kindBadge(kind) {
				return h("span", { className: "cfg-badge", "data-tone": kind === "bark" ? "accent" : "neutral" }, kindLabel(kind));
			}
			function resultEl(dev) {
				var r = tests[dev.id];
				if (!r) return null;
				if (r.pending) return h("span", { className: "cfg-status", "data-tone": "warn" }, "发送中…（只打这一台）");
				if (r.status === "ok") return h("span", { className: "cfg-status", "data-tone": "ok" }, "✓ 已发送");
				return h("span", { className: "cfg-status", "data-tone": "error" }, "✗ 失败：" + (r.error || "发送失败"));
			}
			/** 行内编辑表单（原抽屉主体）：cfg-fields 纵向字段卡。 */
			function editFormEl(dev) {
				if (!editing || editing.id !== dev.id) return null;
				var f = editing.form;
				var fields = [];
				fields.push(h("div", { className: "cfg-field", key: "name" }, [
					h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "名称")]),
					h("input", { className: "cfg-input", value: f.name, disabled: busy, onChange: function (e) { patchEdit({ name: e.target.value }); } }),
					editErrs.name ? h("span", { className: "cfg-status", "data-tone": "error" }, editErrs.name) : null
				]));
				fields.push(h("div", { className: "cfg-field", key: "kind" }, [
					h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "类型 kind")]),
					h("select", { className: "cfg-select", value: f.kind, disabled: busy, onChange: function (e) { patchEdit({ kind: e.target.value }); } },
						KINDS.map(function (k) { return h("option", { key: k.id, value: k.id }, k.label); }))
				]));
				fields.push(h("div", { className: "cfg-field", key: "tpl" }, [
					h("div", { className: "cfg-head" }, [
						h("span", { className: "cfg-label" }, "通知模板"),
						h("span", { className: "cfg-hint" }, "每台设备选一个；一个模板可被多台共用，设备类型不限")
					]),
					h("select", {
						className: "cfg-select", "data-dev-template": dev.id, value: f.templateId || "", disabled: busy,
						onChange: function (e) { patchEdit({ templateId: e.target.value }); }
					}, [
						h("option", { key: "__default", value: "" }, "按渠道内置默认（" + (f.kind === "bark" ? "Bark 默认" : "群晖 默认") + "）")
					].concat(serverTemplates.map(function (t) {
						return h("option", { key: t.id, value: t.id }, t.name + "（" + t.id + "）");
					}))),
					h("span", { className: "cfg-hint" }, "当前生效：" + ((dev.tpl && dev.tpl.effectiveName) || "—") + (dev.tpl && dev.tpl.missing ? "（所选模板不存在，已回落内置默认）" : "") + "；下方「高级覆盖」可再覆盖标题/正文")
				]));
				fields.push(h("div", { className: "cfg-field", key: "url" }, [
					h("div", { className: "cfg-head" }, [
						h("span", { className: "cfg-label" }, "完整 URL（含 key / webhook）"),
						h("code", { className: "cfg-code" }, "只上行")
					]),
					h("input", {
						className: "cfg-input", type: "password", value: f.url, disabled: busy,
						placeholder: "留空 = 不修改（当前 " + (dev.urlTail || "—") + "）",
						onChange: function (e) { patchEdit({ url: e.target.value }); }
					}),
					editErrs.url ? h("span", { className: "cfg-status", "data-tone": "error" }, editErrs.url) : null
				]));
				if (f.kind === "bark") {
					fields.push(h("div", { className: "cfg-section-head", key: "bark-head" }, [
						h("span", { className: "cfg-section-t" }, "Bark 渠道参数"),
						h("span", { className: "cfg-section-meta" }, "留空 = 按类型默认 / 不发送")
					]));
					fields.push(h("div", { className: "cfg-grid-2", key: "bark-grid" }, [

							h("div", { className: "cfg-field", key: "bg" }, [
								h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "Bark group"), h("span", { className: "cfg-hint" }, "留空 ⇒ 按通知类型默认")]),
								h("input", { className: "cfg-input", value: f.barkGroup, disabled: busy, placeholder: "DSH-任务", onChange: function (e) { patchEdit({ barkGroup: e.target.value }); } })
							]),
							h("div", { className: "cfg-field", key: "bl" }, [
								h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "Bark level"), h("span", { className: "cfg-hint" }, "留空 ⇒ 按通知类型默认")]),
								h("select", { className: "cfg-select", value: f.barkLevel, disabled: busy, onChange: function (e) { patchEdit({ barkLevel: e.target.value }); } },
									[h("option", { key: "auto", value: "" }, "默认（按类型）")].concat(tplMeta.barkLevels.map(function (lv) {
										return h("option", { key: lv, value: lv }, BARK_LEVEL_LABEL[lv] || lv);
									})))
							]),
							h("div", { className: "cfg-field", key: "bs" }, [
								h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "Bark 提示音"), h("span", { className: "cfg-hint" }, "留空 ⇒ 系统默认")]),
								h("input", { className: "cfg-input", value: f.barkSound, disabled: busy, placeholder: "如 alarm / bell", onChange: function (e) { patchEdit({ barkSound: e.target.value }); } })
							]),
							h("div", { className: "cfg-field", key: "bi" }, [
								h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "通知图标 URL"), h("code", { className: "cfg-code" }, "可选")]),
								h("input", { className: "cfg-input", value: f.barkIcon, disabled: busy, placeholder: "留空 = 不发送 icon 字段", onChange: function (e) { patchEdit({ barkIcon: e.target.value }); } }),
								h("span", { className: "cfg-hint" }, "v0.11.0 现读：留空 ⇒ 不带 icon 字段（默认无图）；填 http(s) 图片 URL 自定义；填 none 或 - 同不带图标。手机通知栏图标本轮为遗留项，未改")
							])
					]));
					fields.push(h("div", { className: "cfg-field", key: "bm" }, [
						h("div", { className: "cfg-head" }, [
							h("span", { className: "cfg-label" }, "载荷上限覆盖"),
							h("code", { className: "cfg-code" }, "字节"),
							h("span", { className: "cfg-hint" }, "留空 = 继承全局")
						]),
						h("input", {
							className: "cfg-input", type: "number", min: 0, max: BARK_LIMIT_MAX, step: 100,
							"data-bark-max-payload": dev.id,
							value: f.barkMaxPayloadBytes, disabled: busy,
							placeholder: "留空 = 继承全局（当前 " + String(serverOptions.barkMaxPayloadBytes) + " 字节）",
							onChange: function (e) { patchEdit({ barkMaxPayloadBytes: e.target.value }); }
						}),
						h("span", { className: "cfg-hint" }, "0 = 本设备不截断；正整数 = 覆盖（" + BARK_LIMIT_MIN + "–" + BARK_LIMIT_MAX + "）。超限时正文按 UTF-8 字节截断并追加「…（已截断）」，标题优先保留"),
						editErrs.barkMaxPayloadBytes ? h("span", { className: "cfg-hint", "data-bark-limit-note": dev.id }, editErrs.barkMaxPayloadBytes) : null
					]));
					fields.push(h("div", { className: "cfg-field", key: "sw" }, [
						h("div", { className: "cfg-head" }, [
							h("span", { className: "cfg-label" }, "归档到 Bark 历史"),
							h("span", { className: "cfg-hint" }, "isArchive：推送同时写入 Bark 的历史列表")
						]),
						h("button", {
							type: "button", role: "switch", className: "cfg-switch", disabled: busy,
							"aria-checked": f.barkIsArchive === 1 ? "true" : "false",
							"data-on": f.barkIsArchive === 1 ? "true" : "false",
							"aria-label": "归档到 Bark 历史",
							onClick: function () { patchEdit({ barkIsArchive: f.barkIsArchive === 1 ? 0 : 1 }); }
						})
					]));
				}
				fields.push(h("div", { className: "cfg-actions", key: "acts" }, [
					h("span", { className: "cfg-hint" }, "服务端只回 urlTail，不回明文"),
					h("button", { type: "button", className: "cfg-btn cfg-btn-primary", disabled: busy, onClick: submitEdit }, "保存设备"),
					h("button", { type: "button", className: "cfg-btn", disabled: busy, onClick: function () { setEditing(null); setEditErrs({}); } }, "取消")
				]));
				return h("div", { className: "cfg-fields", "data-dev-edit": dev.id }, fields);
			}

			// ---- ★件B（`#A449`）：载荷（分隔符）行 —— 两态「默认｜自定义」＋ 7 项 by 位置 ＋ 重置 ----
			/** 当前生效草稿：有草稿用草稿；否则由服务端快照反推（任一键已配置 ⇒ 自定义态）。 */
			function payOf(dev) {
				if (payDraft[dev.id]) return payDraft[dev.id];
				var specs = {};
				var anyCustom = false;
				sepMeta.forEach(function (m) {
					var s = dev.seps && dev.seps[m.key] ? dev.seps[m.key] : null;
					specs[m.key] = s ? s.spec : m.def;
					if (s && s.configured) anyCustom = true;
				});
				// ★件C: 三开关（服务端透出的 value／configured 为准；旧 host 无 `segs` ⇒ 全开＝现状）
				var segs = {};
				var anySegCustom = false;
				segMeta.forEach(function (m) {
					var v = dev.segs && dev.segs[m.key] ? dev.segs[m.key] : null;
					segs[m.key] = v && v.value === false ? false : true;
					if (v && v.configured) anySegCustom = true;
				});
				// v0.11.0：第 4 态「关闭」（服务端 dev.payloadOff／payloadMode 透出；旧 host 无该键 ⇒ 不出现）。
				//   关闭 = 不插入任何分隔符/内容段/👀💡 标签，{{body}} 为空，模板里写什么就发什么（预览=发送）。
				if (dev.payloadOff === true || dev.payloadMode === "off") return { mode: "off", specs: specs, segs: segs };
				// ★件C-补（用户裁定「简介和默认 自定义是并列的」）：三态并列 —— 默认｜简洁｜自定义
				//   「简洁」＝三开关值**恰为** 标题开／问题关／回答关（值等价判定 ⇒ 手改到该组合也如实显示「简洁」）
				return { mode: (anyCustom || anySegCustom) ? (segIsSimple(segs) ? "simple" : "custom") : "default", specs: specs, segs: segs };
			}
			/** 「简洁」＝三开关值恰为 标题开／问题关／回答关（**值等价判定**，与预设常量同源）。 */
			function segIsSimple(segs) {
				return !!(segs && segs.segTitle !== false && segs.segQuestion === false && segs.segAnswer === false);
			}
			function segStateTxt(cur) {
				if (cur.mode === "off") return "内容段：不参与（载荷已关闭 · 不插入任何符号）";
				return "内容段：" + segMeta.map(function (m) { return m.label + "＝" + (cur.segs[m.key] === false ? "关" : "开"); }).join("／")
					+ (cur.mode === "default" ? "（默认＝现状 · 三开关锁定为「开」；切「自定义」后可逐台单独设置）"
						: (cur.mode === "simple" ? "（简洁 · 只发标题＋状态）" : "（本设备自定义）"));
			}
			/** 扳动一个开关（**只改草稿，不写盘**；默认态锁定 ⇒ 直接返回，零副作用）。 */
			function toggleSeg(dev, key, on) {
				var cur = payOf(dev);
				if (cur.mode !== "custom") return;
				var next = Object.assign({}, cur.segs);
				next[key] = on === undefined ? !(cur.segs[key] !== false) : on === true;
				setPay(dev, { segs: next });
				setPayNote(dev.id, []);
			}
			function setPay(dev, patch) {
				var next = Object.assign({}, payOf(dev), patch);
				setPayDraft(Object.assign({}, payDraft, { [dev.id]: next }));
			}
			function setPayNote(id, msgs) { setPayNotes(Object.assign({}, payNotes, { [id]: msgs })); }
			/** 四态并列开关（默认｜简洁｜自定义｜关闭）。**「简洁」「关闭」选中即自动写盘**（不需点「保存载荷」）。 */
			function paySegEl(dev, v, text, cur) {
				var tip = v === "simple" ? "简洁（＝只发标题＋状态）：选中即**自动写盘**（扁平三键 标题开／问题关／回答关）；已是简洁态时再点仍会写一次（幂等，不静默跳过）"
					: (v === "default" ? "默认（＝现状）：删本设备 7 项分隔符 ＋ 内容段三开关（范围严格限本设备）"
						: (v === "off" ? "关闭：**不插入任何分隔符 / 内容段 / 👀💡 标签**，{{body}} 为空；模板预览＝最终发送样式（选中即自动写盘）"
							: "自定义：展开 3 个内容段开关 ＋ 7 项分隔符，改完点「保存载荷」生效"));
				return h("button", {
					type: "button", key: v, id: dev.id + "-paystate-" + v, "data-v": v, "data-pay": dev.id,
					className: "cfg-seg-btn", "aria-pressed": cur.mode === v ? "true" : "false",
					"data-on": cur.mode === v ? "true" : "false", disabled: busy, title: tip,
					onClick: function () {
						if (v === "simple") {
							// ★件C-补：选中即自动写盘（载荷＝扁平 segTitle/segQuestion/segAnswer，不引入 segs 嵌套）
							var next = Object.assign({}, payOf(dev).segs);
							Object.keys(SEG_PRESET_SIMPLE).forEach(function (k) { next[k] = SEG_PRESET_SIMPLE[k]; });
							setPay(dev, { mode: "simple", segs: next });
							setPayNote(dev.id, []);
							savePayload(dev, { mode: "simple" });
							return;
						}
						if (v === "off") {
							// v0.11.0：关闭态＝不插入任何符号（服务端落 payloadOff:true；分隔符/内容段配置保留，重开即恢复）
							setPay(dev, { mode: "off" });
							setPayNote(dev.id, []);
							savePayload(dev, { mode: "off" });
							return;
						}
						setPay(dev, { mode: v });
						setPayNote(dev.id, []);
						if (v === "default") savePayload(dev, { mode: "default" });
					}
				}, text);
			}
			/** 三开关之一（自定义态：可扳动；默认态：**灰显锁定** ＋ 不产生任何写盘）。 */
			function segSwitchEl(dev, m, cur, locked) {
				var on = cur.segs[m.key] !== false;
				return h("div", { className: "cfg-field", key: m.key }, [
					h("div", { className: "cfg-head" }, [
						h("span", { className: "cfg-label" }, "内容段「" + m.label + "」"),
						h("code", { className: "cfg-code" }, m.key),
						h("span", { className: "cfg-hint" }, "默认 " + (m.def === false ? "关" : "开"))
					]),
					h("span", { className: "cfg-hint" }, "位置：" + m.pos),
					h("div", { className: "cfg-head" }, [
						h("button", {
							type: "button", role: "switch", className: "cfg-switch", id: dev.id + "-sw-" + m.key, "data-seg": m.key, "data-dev": dev.id,
							"aria-checked": on ? "true" : "false", "data-on": on ? "true" : "false", "data-locked": locked ? "true" : "false", disabled: busy || locked,
							title: locked ? "默认＝现状：三开关锁定为「开」（切「自定义」后可逐台单独设置）" : "点一下扳动本设备的「" + m.label + "」段",
							"aria-label": "内容段 " + m.label,
							onClick: function () { toggleSeg(dev, m.key); }
						}),
						h("span", { className: "cfg-hint", "data-seg-state": m.key },
							on ? "开（该段会出现在输出里）" : "关（该段与其相邻分隔符一并省略；本类型若本就无该段 ⇒ 输出逐字不变）")
					])
				]);
			}
			/** 非自定义态（默认／简洁／关闭）的三开关：**灰显锁定**（只读回显，不挂 onClick ⇒ 无写盘可能）。 */
			function segLockedEl(dev, cur) {
				var isSimple = cur.mode === "simple";
				var isOff = cur.mode === "off";
				return h("div", { className: "cfg-field", "data-seg-locked-row": dev.id, "data-lock-mode": cur.mode }, [
					h("div", { className: "cfg-head" }, [
						h("span", { className: "cfg-label" }, isOff ? "内容段（载荷已关闭）" : (isSimple ? "内容段（简洁态）" : "内容段（默认＝现状）")),
						h("span", { className: "cfg-hint" }, isOff ? "载荷关闭：不插入任何符号，三开关不参与组稿（{{body}} 为空）" : (isSimple ? "锁定为：标题开／问题关／回答关（只发标题＋状态）" : "锁定为全开（＝现状）"))
					]),
					h("div", { className: "nt-switch-row" }, segMeta.map(function (m) {
						var on = cur.segs[m.key] !== false;
						return h("span", { className: "cfg-switch-line", key: m.key }, [
							h("button", {
								type: "button", role: "switch", className: "cfg-switch", "data-seg": m.key, "data-dev": dev.id,
								"aria-checked": on ? "true" : "false", "data-on": on ? "true" : "false", "data-locked": "true", disabled: true, tabIndex: -1,
								title: (isOff ? "载荷关闭：" : (isSimple ? "简洁态锁定：" : "默认态锁定：")) + "本设备「" + m.label + "」＝" + (on ? "开" : "关") + "；切「自定义」后可单独设置"
							}),
							h("span", { className: "cfg-hint" }, m.label)
						]);
					}))
				]);
			}
			/** 载荷（分隔符/内容段）配置：编辑展开区内的一整组 cfg-fields。 */
			function payloadRowEl(dev) {
				var cur = payOf(dev);
				var notes = payNotes[dev.id] || [];
				var n = dev.lastSend && dev.lastSend.pages ? dev.lastSend.pages : null;
				var effTxt = cur.mode === "default"
					? "默认 ＝ 逐字现状（7 项均走内置默认）"
					: (cur.mode === "off" ? "关闭 ＝ 不插入任何符号（{{body}} 为空；模板写什么就是最终发送样式）"
						: (cur.mode === "simple" ? "简洁 ＝ 只发标题＋状态（问题/回答段关闭）"
							: "自定义：" + sepMeta.map(function (m) { return sepParse(cur.specs[m.key], m.def).spec; }).join(" · ")));
				var fields = [];
				fields.push(h("div", { className: "cfg-field", key: "mode" }, [
					h("div", { className: "cfg-head" }, [
						h("span", { className: "cfg-label" }, "载荷（分隔符 / 内容段）"),
						h("code", { className: "cfg-code" }, "默认｜简洁｜自定义｜关闭"),
						h("span", { className: "cfg-seg", "data-seg-states": dev.id }, [
							paySegEl(dev, "default", "默认", cur),
							paySegEl(dev, "simple", "简洁", cur),
							paySegEl(dev, "custom", "自定义", cur),
							paySegEl(dev, "off", "关闭", cur)
						])
					]),
					h("span", { className: "cfg-hint", "data-pay-eff": dev.id }, [
						"生效面：对话（回合级）四项；其余类型不受影响",
						"｜" + segStateTxt(cur),
						n ? "｜上次推送 " + n + " 条" : "",
						(dev.lastSend && Array.isArray(dev.lastSend.adjusted) && dev.lastSend.adjusted.length)
							? "｜⚠ 上次推送时已按 X 处理：" + dev.lastSend.adjusted.join("；") : "",
						"｜" + effTxt,
						staleHost ? "｜⚠ host 插件未更新：需重启 dsh web 后生效" : ""
					]),
					h("div", { className: "cfg-head" }, [
						h("button", { type: "button", className: "cfg-btn cfg-btn-sm", id: dev.id + "-pay-reset", "data-pay-reset": dev.id, disabled: busy, title: "把本设备 7 项分隔符 ＋ 内容段三开关恢复为默认（范围严格限本设备）", onClick: function () { setPayNote(dev.id, []); savePayload(dev, { mode: "reset" }); } }, "恢复默认（本设备）")
					])
				]));
				if (cur.mode !== "custom") {
					fields.push(segLockedEl(dev, cur));
				} else {
					var detail = [];
					detail.push(h("div", { className: "cfg-head", key: "h" }, [
						h("span", { className: "cfg-label" }, "分隔符细节（7 项 · 逐项标注出现在哪）")
					]));
					detail.push(h("div", { className: "cfg-fields", key: "segs" }, segMeta.map(function (m) { return segSwitchEl(dev, m, cur, false); })));
					detail.push(h("div", { className: "cfg-hint", key: "empty" }, SEG_EMPTY_NOTE));
					detail.push(h("div", { className: "cfg-fields", key: "seps" }, sepMeta.map(function (m) {
						var r = sepParse(cur.specs[m.key], m.def);
						return h("div", { className: "cfg-field", key: m.key }, [
							h("div", { className: "cfg-head" }, [
								h("span", { className: "cfg-label" }, m.label),
								h("code", { className: "cfg-code" }, m.key),
								h("span", { className: "cfg-hint" }, "默认 " + m.def)
							]),
							h("span", { className: "cfg-hint" }, "位置：" + m.pos + "｜记法：字符或短串*次数（1–60）"),
							h("input", {
								className: "cfg-input", id: dev.id + "-" + m.key, "data-sep": m.key, "data-dev": dev.id,
								value: cur.specs[m.key], disabled: busy, placeholder: m.def,
								onChange: function (e) { var sp = Object.assign({}, cur.specs); sp[m.key] = e.target.value; setPay(dev, { specs: sp }); }
							}),
							r.note
								? h("span", { className: "cfg-status", "data-tone": "warn" }, "已按 " + r.spec + " 处理：" + r.note)
								: h("span", { className: "cfg-hint" }, "解析 ⇒ " + r.spec + "｜" + r.text.length + " 字符")
						]);
					})));
					detail.push(h("div", { className: "cfg-actions", key: "acts" }, [
						h("span", { className: "cfg-hint" }, "服务端为准：越界夹取 / 语法非法回退默认，保存后就地报出（不静默）"),
						h("button", { type: "button", className: "cfg-btn cfg-btn-primary", id: dev.id + "-pay-save", "data-pay-save": dev.id, disabled: busy, onClick: function () { savePayload(dev); } }, "保存载荷")
					]));
					fields.push(h("div", { className: "cfg-fields", key: "detail", id: dev.id + "-pay-det", "data-pay-det": dev.id }, detail));
				}
				if (notes.length) {
					fields.push(h("div", { className: "cfg-note", key: "notes", "data-pay-notes": dev.id }, notes.join("；")));
				}
				return h("div", { className: "cfg-fields", "data-pay-fields": dev.id }, fields);
			}
			/** mode: "default"(=删键回默认) | "reset"(=恢复默认) | "simple"(=简洁：扁平三键自动写盘) | undefined(=提交 3 开关 ＋ 7 项)。 */
			function savePayload(dev, opt) {
				var cur = payOf(dev);
				var mode = opt && opt.mode ? opt.mode : cur.mode;
				var payload = { id: dev.id, name: dev.name || dev.id, kind: dev.kind || "bark" };
				// v0.11.0：四态互斥 —— 「关闭」落 payloadOff:true；其余三态显式 payloadOff:false（清关闭键）。
				payload.payloadOff = (mode === "off");
				if (mode === "default" || mode === "reset") payload.sepReset = true;
				else if (mode === "simple") {
					// ★件C-补：简洁态载荷 ＝ **扁平三键**（segTitle:true／segQuestion:false／segAnswer:false）
					//   **不带** 7 项 sep 键、**不带** sepReset（不新增键、不改 saveDevice 契约；不引入 segs 嵌套）
					segMeta.forEach(function (m) { payload[m.key] = SEG_PRESET_SIMPLE[m.key] === false ? false : true; });
				} else if (mode !== "off") {
					sepMeta.forEach(function (m) { payload[m.key] = String(cur.specs[m.key] == null ? "" : cur.specs[m.key]).trim() || m.def; });
					// ★件C: 三开关随同一次保存下发（开 ⇒ 服务端不建键；关 ⇒ 落盘 false）
					segMeta.forEach(function (m) { payload[m.key] = cur.segs[m.key] === false ? false : true; });
				}
				setError("");
				setBusy(true);
				props.saveDevice(payload).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						var info = (res.value && Array.isArray(res.value.sepInfo)) ? res.value.sepInfo : [];
						var sinfo = (res.value && Array.isArray(res.value.segInfo)) ? res.value.segInfo : [];
						var pinfo = (res.value && Array.isArray(res.value.payloadInfo)) ? res.value.payloadInfo : [];
						// ★件C-补：成功／降级都上屏（降级＝服务端回包里的 note，逐条列出；不静默）
						var msgs = [];
						if (mode === "off") msgs.push("✓ 已写盘「关闭」＝不再插入任何分隔符/内容段/👀💡 标签；{{body}} 为空，模板预览＝最终发送样式（已存的分隔符配置保留，切回即恢复）");
						else if (mode === "simple") msgs.push("✓ 已写盘「简洁」＝只发标题＋状态（会话标题 开／问题 关／回答 关；页脚随「回答」一并省略）");
						else if (mode === "default" || mode === "reset") msgs.push("✓ 已恢复本设备的 7 项分隔符 ＋ 内容段三开关（全开）默认（范围严格限本设备）");
						msgs = msgs.concat(info.concat(sinfo).concat(pinfo).filter(function (x) { return x && x.note; }).map(function (x) { return (x.label || x.key) + "：" + x.note; }));
						if (!msgs.length) msgs = ["✓ 已保存（服务端未报降级）"];
						setPayNote(dev.id, msgs);
						flashSaved(false);
					} else { setPayNote(dev.id, ["✗ 写盘失败（未生效）：" + errText(res, "保存载荷失败")]); setError(errText(res, "保存载荷失败")); }
				}, function () { setBusy(false); setPayNote(dev.id, ["✗ 写盘失败（请求被拒/断链，未生效）"]); setError("保存载荷失败"); });
			}

			// ---- v0.9.0：自定义模板（{{占位符}}）—— 每台设备 override / 渠道级默认 ----
			function kindLabelOf(kind) { return kind === "bark" ? "Bark" : (kind === "synology" ? "群晖" : String(kind)); }
			function tplOf(dev) {
				if (tplDraft[dev.id]) return tplDraft[dev.id];
				var t = dev.tpl || {};
				return { title: t.title || "", body: t.body || "" };
			}
			function setTplField(dev, field, value) {
				setTplDraft(Object.assign({}, tplDraft, { [dev.id]: Object.assign({}, tplOf(dev), { [field]: value }) }));
			}
			function tplNode(dev, field) {
				var m = tplNodes.current[dev.id] || (tplNodes.current[dev.id] = {});
				return m[field];
			}
			function tplInsert(dev, key, fieldIn) {
				var field = fieldIn || tplFocus.current[dev.id] || "body";
				var cur = tplOf(dev);
				var token = "{{" + key + "}}";
				var node = tplNode(dev, field);
				var text = cur[field] || "";
				if (node && typeof node.selectionStart === "number") {
					var s = node.selectionStart, e = node.selectionEnd;
					setTplField(dev, field, text.slice(0, s) + token + text.slice(e));
					var pos = s + token.length;
					setTimeout(function () { try { node.focus(); node.setSelectionRange(pos, pos); } catch (err) {} }, 0);
				} else {
					setTplField(dev, field, text + token);
				}
				setTplNotes(Object.assign({}, tplNotes, { [dev.id]: [] }));
			}
			function tplApplyExample(dev) {
				var which = tplExampleSel[dev.id] || "full";
				var ex = (tplMeta.examples && (tplMeta.examples[dev.kind] || tplMeta.examples[which])) || { title: "", body: "" };
				setTplDraft(Object.assign({}, tplDraft, { [dev.id]: { title: ex.title || "", body: ex.body || "" } }));
				setTplNotes(Object.assign({}, tplNotes, { [dev.id]: ["✓ 已填入示例模板（**只是草稿**；点「保存格式」才写盘）"] }));
			}
			function tplSave(dev) {
				var cur = tplOf(dev);
				setBusy(true);
				props.saveDevice({ id: dev.id, name: dev.name || dev.id, kind: dev.kind || "bark", tplTitle: cur.title, tplBody: cur.body }).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						var info = (res.value && Array.isArray(res.value.tplInfo)) ? res.value.tplInfo : [];
						var msgs = info.filter(function (x) { return x && x.note; }).map(function (x) { return x.note; });
						if (!msgs.length) msgs = ["✓ 已保存设备模板（空 = 继承渠道默认）"];
						setTplNotes(Object.assign({}, tplNotes, { [dev.id]: msgs }));
						flashSaved(false);
					} else {
						setTplNotes(Object.assign({}, tplNotes, { [dev.id]: ["✗ 写盘失败（未生效）：" + errText(res, "保存模板失败")] }));
						setError(errText(res, "保存模板失败"));
					}
				}, function () { setBusy(false); setTplNotes(Object.assign({}, tplNotes, { [dev.id]: ["✗ 写盘失败（请求被拒/断链，未生效）"] })); });
			}
			function tplReset(dev) {
				setBusy(true);
				props.saveDevice({ id: dev.id, name: dev.name || dev.id, kind: dev.kind || "bark", tplReset: true }).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						setTplDraft(Object.assign({}, tplDraft, { [dev.id]: { title: "", body: "" } }));
						setTplNotes(Object.assign({}, tplNotes, { [dev.id]: ["✓ 已删除本设备模板 ⇒ 继承渠道默认 / 旧版格式"] }));
						flashSaved(false);
					} else setTplNotes(Object.assign({}, tplNotes, { [dev.id]: ["✗ 恢复失败：" + errText(res, "恢复默认模板失败")] }));
				}, function () { setBusy(false); setTplNotes(Object.assign({}, tplNotes, { [dev.id]: ["✗ 恢复失败（请求被拒/断链）"] })); });
			}
			function tplPreview(dev) {
				setTplPrev(Object.assign({}, tplPrev, { [dev.id]: { pending: true } }));
				props.preview({ deviceId: dev.id, type: "task.done" }).then(function (res) {
					if (res && res.ok && res.value) setTplPrev(Object.assign({}, tplPrev, { [dev.id]: res.value }));
					else setTplPrev(Object.assign({}, tplPrev, { [dev.id]: { error: errText(res, "预览失败") } }));
				}, function () { setTplPrev(Object.assign({}, tplPrev, { [dev.id]: { error: "预览失败（请求被拒/断链）" } })); });
			}
			// ---- v0.9.1: 模板库编辑器（新增/编辑共用一张表单） ----
			/** 预览设备跟着编辑对象走：优先「正在用这条模板」的设备，其次同 kind 的第一台 */
			function pickPreviewDeviceFor(tpl) {
				if (!tpl) return;
				var used = (tpl.usedBy || []).filter(function (id) { return devices.some(function (d) { return d.id === id; }); });
				if (used.length) { setPrevDeviceId(used[0]); return; }
				var kind = tpl.id === "synology-default" ? "synology" : (tpl.id === "bark-default" ? "bark" : null);
				if (kind) {
					var same = devices.filter(function (d) { return d.kind === kind; })[0];
					if (same) setPrevDeviceId(same.id);
				}
			}
			function startNewTemplate() {
				setPrevDeviceId("");
				setTplEdit({ name: "新模板", emoji: "", title: "{{titleFull}}", body: "{{body}}" });
				setTplEditNotes([]);
				setTplEditPrev(null);
				setTplLibPrev(null);
			}
			function startEditTemplate(t) {
				pickPreviewDeviceFor(t);
				setTplEdit({ id: t.id, name: t.name, emoji: t.emoji || "", title: t.title || "", body: t.body || "" });
				setTplEditNotes(t.builtin ? ["内置模板可编辑内容，但不可删除"] : []);
				setTplEditPrev(null);
				setTplLibPrev(null);
			}
			function cancelTplEdit() {
				setTplEdit(null);
				setTplEditNotes([]);
				setTplEditPrev(null);
			}
			function setTplEditField(field, value) {
				setTplEdit(Object.assign({}, tplEdit || {}, { [field]: value }));
				setTplEditNotes([]);
			}
			function tplEditInsert(key, fieldIn) {
				var field = fieldIn || tplEditFocus.current || "body";
				var cur = tplEdit || { title: "", body: "" };
				var token = "{{" + key + "}}";
				var node = (tplEditNodes.current || {})[field];
				var text = cur[field] || "";
				if (node && typeof node.selectionStart === "number") {
					var s = node.selectionStart, e = node.selectionEnd;
					setTplEditField(field, text.slice(0, s) + token + text.slice(e));
					var pos = s + token.length;
					setTimeout(function () { try { node.focus(); node.setSelectionRange(pos, pos); } catch (err) {} }, 0);
				} else setTplEditField(field, text + token);
			}
			function saveTplEdit() {
				if (!tplEdit) return;
				var name = String(tplEdit.name || "").trim();
				if (!name) { setTplEditNotes(["模板名称不能为空"]); return; }
				setBusy(true);
				props.saveTemplate({ ...(tplEdit.id ? { id: tplEdit.id } : {}), name: name, emoji: tplEdit.emoji || "", title: tplEdit.title || "", body: tplEdit.body || "" }).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						var info = (res.value && Array.isArray(res.value.info)) ? res.value.info : [];
						var msgs = info.filter(function (x) { return x && x.note; }).map(function (x) { return x.note; });
						if (!msgs.length) msgs = ["✓ 已保存模板" + (tplEdit && tplEdit.id ? "：" + tplEdit.id : "")];
						setTplEditNotes(msgs);
						setTplEdit(null);
						flashSaved(false);
					} else {
						setTplEditNotes(["✗ 写盘失败：" + errText(res, "保存模板失败")]);
						setError(errText(res, "保存模板失败"));
					}
				}, function () { setBusy(false); setTplEditNotes(["✗ 写盘失败（请求被拒/断链）"]); });
			}
			function deleteTpl(t) {
				setBusy(true);
				props.deleteTemplate({ id: t.id }).then(function (res) {
					setBusy(false);
					if (res && res.ok) {
						setTplEditNotes([]); setTplLibPrev(null);
						if (tplEdit && tplEdit.id === t.id) setTplEdit(null);
						flashSaved(false);
					} else {
						setTplEditNotes(["✗ 删除失败：" + errText(res, "删除模板失败")]);
						setError(errText(res, "删除模板失败"));
					}
				}, function () { setBusy(false); setTplEditNotes(["✗ 删除失败（请求被拒/断链）"]); });
			}
			function previewTplEdit() {
				if (!tplEdit || !tplEdit.id) { setTplEditNotes(["新增模板先保存，再预览（预览读服务端已保存的模板）"]); return; }
				setTplEditPrev({ pending: true });
				props.preview({ deviceId: previewDeviceIdArg(), templateId: tplEdit.id, type: "task.done" }).then(function (res) {
					if (res && res.ok && res.value) setTplEditPrev(res.value);
					else setTplEditPrev({ error: errText(res, "预览失败") });
				}, function () { setTplEditPrev({ error: "预览失败（请求被拒/断链）" }); });
			}
			function previewTplById(t) {
				setTplLibPrev({ pending: true });
				props.preview({ deviceId: previewDeviceIdArg(), templateId: t.id, type: "task.done" }).then(function (res) {
					if (res && res.ok && res.value) setTplLibPrev(res.value);
					else setTplLibPrev({ error: errText(res, "预览失败") });
				}, function () { setTplLibPrev({ error: "预览失败（请求被拒/断链）" }); });
			}
			function tplPreviewBox(pr) {
				if (!pr) return null;
				if (pr.pending) return h("div", { className: "cfg-hint" }, "预览中…（零网络、零写盘）");
				if (pr.error) return h("div", { className: "cfg-status", "data-tone": "error" }, "✗ " + pr.error);
				// 2026-11-24（task-17）：预览与发送同源 ⇒ 直接展示「按渠道最终发送」字段（含分页/seps/segs/模板覆盖）
				var dv = pr.delivery || null;
				var titleSupported = pr.titleSupported !== false;
				var head = [
					"实际发送（与服务端发送同源）",
					"｜渠道 " + String(pr.kind || "?"),
					"｜共 " + (Array.isArray(pr.pages) ? pr.pages.length : 1) + " 条",
					pr.source ? "｜标题来源 " + String(pr.source.title || "legacy") + " · 正文来源 " + String(pr.source.body || "legacy") : ""
				].join("");
				var titleLine = titleSupported
					? ("标题：" + String((dv && dv.title) || pr.title || "") + "\n")
					: "标题：（群晖 Chat 无独立标题字段 ⇒ 不参与发送；如需标题请写入正文模板的 {{title}}）\n";
				var bodyText = dv
					? (dv.kind === "bark" ? String(dv.body || "") : (Array.isArray(dv.pages) ? dv.pages.join("\n\n---- 分页 ----\n\n") : String(pr.body || "")))
					: String(pr.body || "");
				var warns = (Array.isArray(pr.warnings) && pr.warnings.length)
					? h("div", { className: "cfg-status", "data-tone": "warn", "data-tpl-warnings": "1" }, "模板警告：" + pr.warnings.map(function (w) { return String(w.message || w.code || ""); }).join("；"))
					: null;
				return h("div", { className: "cfg-fields" }, [
					h("span", { className: "cfg-hint", key: "h" }, head),
					h("pre", { className: "nt-pre", key: "pre", "data-tpl-preview": "1" }, titleLine + bodyText),
					warns,
					(Array.isArray(pr.notes) && pr.notes.length) ? h("span", { className: "cfg-hint", key: "n" }, pr.notes.join("；")) : null
				]);
			}
			function tplTextarea(dev, field, label, placeholder) {
				return h("div", { className: "cfg-field", key: field }, [
					h("div", { className: "cfg-head" }, [
						h("span", { className: "cfg-label" }, label),
						h("span", { className: "cfg-hint" }, "最大 " + (field === "title" ? tplMeta.limits.title : tplMeta.limits.body) + " 字符")
					]),
					h("textarea", {
						className: "cfg-textarea", "data-tpl": field, "data-tpl-dev": dev.id, value: tplOf(dev)[field], disabled: busy,
						placeholder: placeholder || "", ref: function (n) { if (n) { var m = tplNodes.current[dev.id] || (tplNodes.current[dev.id] = {}); m[field] = n; } },
						onFocus: function () { tplFocus.current[dev.id] = field; },
						onChange: function (e) { setTplField(dev, field, e.target.value); setTplNotes(Object.assign({}, tplNotes, { [dev.id]: [] })); }
					})
				]);
			}
			/** 设备级「高级覆盖」：编辑展开区内的一整组 cfg-fields。 */
			function templateRowEl(dev) {
				var cur = tplOf(dev);
				var notes = tplNotes[dev.id] || [];
				var t = dev.tpl || {};
				var sel = serverTemplates.find(function (x) { return x.id === (t.effectiveId || ""); }) || serverTemplates[0] || { emoji: "", title: "", body: "" };
				var merged = { emoji: sel.emoji || "", title: cur.title || sel.title || "", body: cur.body || sel.body || "" };
				return h("div", { className: "cfg-fields", "data-tpl-row": dev.id }, [
					h("div", { className: "cfg-section-head", key: "head" }, [
						h("span", { className: "cfg-section-t" }, "高级覆盖（可选）"),
						h("span", { className: "cfg-badge", "data-tone": "neutral" }, "优先于所选模板"),
						h("span", { className: "cfg-section-meta" }, "空 = 用所选模板。标题仅 Bark 生效；正文渲染后仍按渠道上限分页。")
					]),
					h("span", { className: "cfg-hint", key: "src" }, "生效来源：标题 " + (t.titleSource || "legacy") + " · 正文 " + (t.bodySource || "legacy")),
					h("div", { className: "cfg-grid-2", key: "grid" }, [
						dev.kind === "bark" ? tplTextarea(dev, "title", "标题模板", "{{emoji}} {{status}} · {{session}}") :
							h("div", { className: "cfg-field", key: "title" }, [h("span", { className: "cfg-label" }, "标题模板"), h("span", { className: "cfg-hint" }, "群晖 Chat 没有独立标题字段：请在正文里用 {{title}} 自行嵌入（此框对群晖不生效）")]),
						tplTextarea(dev, "body", "正文模板", dev.kind === "bark" ? "{{status}}｜{{answer}}" : "{{body}}")
					]),
					react.createElement(PlaceholderPicker, { key: "ph", placeholders: tplMeta.placeholders, busy: busy, onInsert: function (key, field) { tplInsert(dev, key, field); } }),
					h("div", { className: "cfg-actions", key: "acts" }, [
						h("span", { className: "cfg-hint" }, "示例模板只是草稿；点「保存格式」才写盘"),
						h("select", { className: "cfg-select nt-example-select", value: tplExampleSel[dev.id] || "full", disabled: busy, onChange: function (e) { setTplExampleSel(Object.assign({}, tplExampleSel, { [dev.id]: e.target.value })); } }, [
							h("option", { key: "full", value: "full" }, "完整示例"), h("option", { key: "simple", value: "simple" }, "简洁示例")
						]),
						h("button", { type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy, onClick: function () { tplApplyExample(dev); } }, "填入示例"),
						h("button", { type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy, "data-tpl-preview": dev.id, onClick: function () { tplPreview(dev); } }, "预览实际发送"),
						h("button", { type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy, "data-tpl-reset": dev.id, onClick: function () { tplReset(dev); } }, "清除本设备覆盖"),
						h("button", { type: "button", className: "cfg-btn cfg-btn-primary cfg-btn-sm", disabled: busy, "data-tpl-save": dev.id, onClick: function () { tplSave(dev); } }, "保存格式")
					]),
					liveToolbarEl(),
					tplPreviewBox(tplPrev[dev.id]),
					livePreviewEl(merged, dev, "编辑示意（非最终；最终以上方服务端预览为准）", prevSample),
					notes.length ? h("div", { className: "cfg-note", key: "notes" }, notes.join("；")) : null
				]);
			}
			/** 实时预览：只填**真实可获取**的字段；标题/正文/问答等留空（发送时才有）。 */
			function previewDeviceOf() {
				return devices.find(function (d) { return d.id === prevDeviceId; }) || devices[0] || { id: "preview", name: "（无设备）", kind: "bark", seps: {}, segs: {}, bark: null };
			}
			/** v0.11.0：请求服务端 preview 时只传**真实设备 id**（无设备 ⇒ undefined；避免把占位 id "preview" 传过去报 not-found）。 */
			function previewDeviceIdArg() {
				var d = previewDeviceOf();
				return d && d.id && d.id !== "preview" ? d.id : undefined;
			}
			function sepTextOf(dev, m) {
				var s = dev && dev.seps && dev.seps[m.key];
				if (s && typeof s.text === "string") return s.text;
				return sepParse(m.def, m.def).text;
			}
			function buildLiveVars(dev, type, tplEmoji) {
				var trec = types.find(function (t) { return t.type === type; }) || { type: type, label: type, group: "", level: "" };
				var st = (tplMeta.typeStatus && tplMeta.typeStatus[type]) || (TYPE_STATUS_FALLBACK[type] ? { emoji: TYPE_STATUS_FALLBACK[type][0], status: TYPE_STATUS_FALLBACK[type][1] } : { emoji: "", status: trec.label });
				var now = new Date();
				var seps = {};
				// v0.11.0：载荷「关闭」⇒ 分隔符占位符一律空串（不插入任何符号；与服务端 buildTemplateVars 同口径）
				var off = dev && (dev.payloadOff === true || dev.payloadMode === "off");
				sepMeta.forEach(function (m) { seps[m.key] = off ? "" : sepTextOf(dev, m); });
				var pad = function (n) { return String(n).padStart(2, "0"); };
				return Object.assign({
					// v0.9.5：{{prefix}} = 标题前缀（Bark 且该设备 titlePrefix 开 ⇒ "[DSH] "）
					prefix: (dev.kind === "bark" && (!dev.bark || dev.bark.titlePrefix !== false)) ? "[DSH] " : "",
					title: "", titleFull: "", body: "", status: st.status || "", emoji: tplEmoji || st.emoji || "",
					session: "", sid: "", turn: "", elapsed: "", elapsedMs: "", reason: "", question: "", answer: "", summary: "", footer: "",
					time: pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds()),
					date: now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()),
					iso: now.toISOString(),
					type: type, typeLabel: trec.label || type,
					group: (dev && dev.bark && dev.bark.group) || trec.group || "",
					level: (dev && dev.bark && dev.bark.level) || trec.level || "",
					device: dev.id || "", deviceName: dev.name || "", kind: dev.kind || ""
				}, seps);
			}
			function renderTplLocal(text, vars) {
				var used = [], unknown = [];
				var out = String(text == null ? "" : text).replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, function (m, name) {
					if (Object.prototype.hasOwnProperty.call(vars, name)) { used.push(name); return vars[name] == null ? "" : String(vars[name]); }
					unknown.push(name); return m;
				});
				return { text: out, used: used, unknown: unknown };
			}
			function liveToolbarEl() {
				var dev = previewDeviceOf();
				var typeRec = types.find(function (t) { return t.type === prevType; }) || types[0] || { type: "task.done", label: "对话完成" };
				return h(react.Fragment, null, [
					h("div", { className: "cfg-section-head", key: "bar-h", "data-live-bar": "1" }, [
						h("span", { className: "cfg-section-t" }, "实时预览"),
						h("span", { className: "cfg-section-meta" }, "设备名/时间/类型/emoji/分隔符为真实值；标题/正文/问答为空（发送时才有）")
					]),
					h("div", { className: "cfg-grid-2" }, [
						h("div", { className: "cfg-field", key: "dev" }, [
							h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "预览设备")]),
							h("select", {
								className: "cfg-select", "data-prev-device": "1", value: dev.id === "preview" ? "" : dev.id,
								onChange: function (e) { setPrevDeviceId(e.target.value); }
							}, [h("option", { key: "__none", value: "" }, "（无设备 / 按 Bark）")].concat(devices.map(function (d) {
								return h("option", { key: d.id, value: d.id }, (d.name || d.id) + " · " + d.kind);
							})))
						]),
						h("div", { className: "cfg-field", key: "type" }, [
							h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "通知类型")]),
							h("select", {
								className: "cfg-select", "data-prev-type": "1", value: prevType,
								onChange: function (e) { setPrevType(e.target.value); }
							}, types.map(function (t) { return h("option", { key: t.type, value: t.type }, t.label || t.type); }))
						])
					])
				]);
			}
			/** 预览/测试推送共用的示例内容（v0.11.0 用户口径：「示例和通知测试的文案好好写 我之前都不知道」）——
			 *  与服务端 TPL_EXAMPLE/TPL_SAMPLE_VARS **同一套故事**（标题=模板标题、正文=回复、页脚=回合信息），
			 *  让「用示例内容预览」直接看到成品长什么样，而不是一句空泛的测试消息。 */
			var SAMPLE_VARS = {
				title: "修复通知插件的模板与图标",
				titleFull: "✅ 任务完成 · 修复通知插件的模板与图标",
				body: "==================================\n✅ 任务完成 · 修复通知插件的模板与图标\n──────────────────────────────\n👀 问题\n通知模板现在长什么样？\n\n💡 回复\n标题来自标题模板，正文来自正文模板里的占位符；这条就是按你当前配置渲染出来的。\n\n回合 #7 完成 (用时 2分18秒) · 原因: done · 会话 a1b2c3d4\n==================================",
				question: "通知模板现在长什么样？",
				answer: "标题来自标题模板，正文来自正文模板里的占位符；这条就是按你当前配置渲染出来的。",
				summary: "本次改动：载荷关闭态、占位符例子、家族图标。",
				reason: "done",
				session: "修复通知插件的模板与图标",
				sid: "a1b2c3d4",
				turn: "7",
				elapsed: "2分18秒",
				elapsedMs: "138000",
				footer: "回合 #7 完成 (用时 2分18秒) · 原因: done · 会话 a1b2c3d4"
			};
			/** 服务端 tplMeta.placeholders 的 sample（占位符面板上展示的具体例子）——预览优先用它，
			 *  保证「面板上的例子 = 预览里渲染出来的那段」。旧 host 无该字段 ⇒ 回落 SAMPLE_VARS。 */
			function placeholderSamples() {
				var out = {};
				(tplMeta && Array.isArray(tplMeta.placeholders) ? tplMeta.placeholders : []).forEach(function (p) {
					if (p && p.key && p.sample != null && String(p.sample) !== "") out[String(p.key)] = String(p.sample);
				});
				return out;
			}
			/** 实时预览：标题/正文两个独立预览框（群晖标题不发送，仅作模板参考）。sample=true ⇒ 填示例内容 */
			function livePreviewEl(tpl, dev, label, sample) {
				var kind = dev.kind || "bark";
				var vars = buildLiveVars(dev, prevType, tpl.emoji || "");
				if (sample) {
					// v0.11.0：用占位符面板同一套「具体例子」填空白值（设备名/时间/分隔符等真实值保留）
					var phs = placeholderSamples();
					Object.keys(phs).forEach(function (k) {
						if (vars[k] === "" || vars[k] == null) vars[k] = phs[k];
					});
					Object.keys(SAMPLE_VARS).forEach(function (k) {
						if (vars[k] === "" || vars[k] == null) vars[k] = SAMPLE_VARS[k];
					});
					// {{body}} 是旧版整段，需要完整的示例；{{legacyBody}} 不在本版（body 语义未改）
					if (!vars.body) vars.body = SAMPLE_VARS.body;
				}
				var tr = renderTplLocal(tpl.title, vars);
				var br = renderTplLocal(tpl.body, vars);
				var typeRec = types.find(function (t) { return t.type === prevType; });
				// v0.9.6：标题前缀已下线 —— 标题就是模板渲染出来的原文（{{prefix}} 恒空）
				var autoPrefix = "";
				var titleText = kind === "bark" ? (autoPrefix + tr.text) : tr.text;
				var used = Array.from(new Set(tr.used.concat(br.used)));
				var unavailable = sample ? [] : (tplMeta.unavailablePreview || []).filter(function (k) { return used.indexOf(k) >= 0; });
				var unknown = Array.from(new Set(tr.unknown.concat(br.unknown)));
				var notes = [];
				if (unavailable.length) notes.push("预览无真实值、按空串渲染：" + unavailable.map(function (k) { return "{{" + k + "}}"; }).join("、") + "（真实发送时才有）");
				if (unknown.length) notes.push("未知占位符：" + unknown.map(function (k) { return "{{" + k + "}}"; }).join("、") + "（原样保留）");
				if (kind !== "bark") notes.push("群晖 Chat 没有独立标题字段：标题框仅作模板参考，实际不发送");
				if (dev && (dev.payloadOff === true || dev.payloadMode === "off")) notes.push("载荷已关闭：不插入任何分隔符/内容段/👀💡 标签，{{body}} 与 {{sep*}} 为空；模板写什么就是最终发送样式");
				return h("div", { className: "cfg-fields", "data-live-preview": label }, [
					h("div", { className: "cfg-section-head", key: "h" }, [
						h("span", { className: "cfg-section-t" }, "实时预览"),
						h("span", { className: "cfg-badge", "data-tone": "neutral" }, label),
						h("span", { className: "cfg-section-meta" }, "设备 " + (dev.name || "—") + " · 类型 " + ((typeRec && typeRec.label) || prevType))
					]),
					h("div", { className: "cfg-grid-2", key: "g" }, [
						h("div", { key: "title" }, [
							h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "标题" + (kind === "bark" ? "（Bark 实际发送）" : "（群晖不单独发送，仅参考）"))]),
							h("pre", { className: "nt-pre", "data-live-title": "1" }, titleText || "（空 — 真实发送时才有）")
						]),
						h("div", { key: "body" }, [
							h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "正文")]),
							h("pre", { className: "nt-pre", "data-live-body": "1" }, br.text || "（空 — 真实发送时才有）")
						])
					]),
					notes.length ? h("span", { className: "cfg-hint", key: "n" }, notes.join("；")) : null
				]);
			}

			function templateEditorEl() {
				if (!tplEdit) return null;
				var isNew = !tplEdit.id;
				return h("div", { className: "cfg-fields", "data-tpl-edit": tplEdit.id || "new", key: "tpl-edit" }, [
					h("div", { className: "cfg-field", key: "head" }, [
						h("div", { className: "cfg-head" }, [
							h("span", { className: "cfg-label" }, isNew ? "新增模板" : "编辑模板"),
							tplEdit.id ? h("code", { className: "cfg-code" }, tplEdit.id) : h("span", { className: "cfg-badge", "data-tone": "neutral" }, "未保存"),
							h("span", { className: "cfg-hint" }, "一个模板可被多台设备共用；设备类型不限（Bark/群晖都可选）")
						])
					]),
					h("div", { className: "cfg-field", key: "name" }, [
						h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "模板名称"), h("span", { className: "cfg-hint" }, "最多 " + tplMeta.limits.name + " 字符")]),
						h("input", {
							className: "cfg-input", "data-tpl-edit-name": "1", value: tplEdit.name || "", disabled: busy,
							placeholder: "例如：简洁 / 安全告警",
							onChange: function (e) { setTplEditField("name", e.target.value); }
						})
					]),
					h("div", { className: "cfg-field", key: "emoji" }, [
						h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "emoji（独立维度）"), h("span", { className: "cfg-hint" }, "留空 ⇒ 按通知类型自动（✅/⁉️/…）；填了就强制用这个")]),
						h("input", {
							className: "cfg-input", "data-tpl-edit-emoji": "1", value: tplEdit.emoji || "", disabled: busy,
							placeholder: "留空 = 按类型", maxLength: tplMeta.limits.emoji,
							onChange: function (e) { setTplEditField("emoji", e.target.value); }
						})
					]),
					h("div", { className: "cfg-grid-2", key: "grid" }, [
						h("div", { className: "cfg-field", key: "title" }, [
							h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "标题模板"), h("span", { className: "cfg-hint" }, "仅 Bark 使用；群晖无独立标题字段")]),
							h("textarea", {
								className: "cfg-textarea", "data-tpl-edit-title": "1", value: tplEdit.title || "", disabled: busy,
								placeholder: "{{emoji}} {{status}} · {{session}}",
								ref: function (n) { if (n) tplEditNodes.current.title = n; },
								onFocus: function () { tplEditFocus.current = "title"; },
								onChange: function (e) { setTplEditField("title", e.target.value); }
							})
						]),
						h("div", { className: "cfg-field", key: "body" }, [
							h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "正文模板"), h("span", { className: "cfg-hint" }, "最大 " + tplMeta.limits.body + " 字符；可用 {{body}} 嵌旧版完整正文")]),
							h("textarea", {
								className: "cfg-textarea", "data-tpl-edit-body": "1", value: tplEdit.body || "", disabled: busy,
								placeholder: "{{body}}",
								ref: function (n) { if (n) tplEditNodes.current.body = n; },
								onFocus: function () { tplEditFocus.current = "body"; },
								onChange: function (e) { setTplEditField("body", e.target.value); }
							})
						])
					]),
					react.createElement(PlaceholderPicker, { key: "ph", placeholders: tplMeta.placeholders, busy: busy, onInsert: function (key, field) { tplEditInsert(key, field); } }),
					h("div", { className: "cfg-actions", key: "acts" }, [
						h("span", { className: "cfg-hint" }, isNew ? "新模板保存后出现在列表，可分配给设备" : "内置模板可编辑内容；不可删除"),
						h("button", { type: "button", className: "cfg-btn", disabled: busy, "data-tpl-edit-cancel": "1", onClick: cancelTplEdit }, "取消"),
						h("button", { type: "button", className: "cfg-btn cfg-btn-primary", disabled: busy, "data-tpl-edit-save": "1", onClick: saveTplEdit }, "保存模板")
					]),
					tplEditNotes.length ? h("div", { className: "cfg-note", key: "notes" }, tplEditNotes.join("；")) : null
				]);
			}
			/** 模板库（路线 B）：左 cfg-list 选择 + 右 cfg-fields 编辑/预览；窄屏单列（owner CSS 回单列）。 */
			function templateLibEl() {
				var pick = tplEdit || serverTemplates[0] || null;
				var list = h("div", { className: "cfg-list", key: "list", "data-tpl-list": "1" }, serverTemplates.map(function (t) {
					var on = !!(tplEdit && tplEdit.id === t.id);
					return h("button", {
						type: "button", className: "cfg-row", key: t.id, "data-template-edit": t.id, "data-template": t.id,
						"data-on": on ? "true" : "false", "aria-pressed": on ? "true" : "false", disabled: busy,
						title: on ? "再点一下收起编辑" : "编辑这条模板",
						onClick: function () { if (on) cancelTplEdit(); else startEditTemplate(t); }
					}, [
						h("span", { className: "cfg-row-main", key: "m" }, [
							h("span", { className: "cfg-row-t", key: "t" }, [
								h("span", { key: "n" }, (t.emoji ? t.emoji + " " : "") + t.name),
								h("span", { className: "cfg-badge", "data-tone": "neutral", key: "b" }, t.builtin ? "内置" : "自定义")
							]),
							h("span", { className: "cfg-row-d", key: "d" }, [
								h("span", { key: "u" }, (t.usedBy || []).length + " 台在用"),
								h("code", { className: "cfg-code", key: "id" }, t.id)
							])
						])
					]);
				}).concat([
					h("div", { className: "cfg-row", key: "foot" }, h("span", { className: "cfg-hint" }, "内置两条始终存在，不可删；一个模板可被多台共用"))
				]));
				return h("section", { className: "cfg-section", key: "tpl", "data-section": "templates" }, [
					h("div", { className: "cfg-section-head" }, [
						h("h3", { className: "cfg-section-t" }, "模板库"),
						h("span", { className: "cfg-section-meta" }, serverTemplates.length + " 条"),
						h("button", {
							type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy || !!tplEdit,
							"data-template-add": "1", onClick: startNewTemplate
						}, "＋ 新增模板")
					]),
					h("div", { className: "nt-tpl-split" }, [
						list,
						h("div", { className: "nt-tpl-main", key: "main" }, [
							tplEdit ? templateEditorEl() : h("div", { className: "cfg-empty", key: "empty" }, [
								h("span", { key: "t" }, "选一条模板开始编辑"),
								h("br", { key: "br" }),
								h("span", { className: "cfg-hint", key: "h" }, "点左侧模板名即可编辑，右侧是它的实时预览；也可以点「＋ 新增模板」建一条自己的")
							]),
							h("div", { className: "cfg-fields", key: "pv" }, [
								h("div", { className: "cfg-field" }, [
									h("div", { className: "cfg-head" }, [
										h("span", { className: "cfg-label" }, "预览"),
										h("span", { className: "cfg-hint" }, tplEdit ? "编辑中" : "所选模板"),
										h("span", { className: "cfg-badge", "data-tone": "neutral" }, "服务端预览与发送同源")
									]),
									h("div", { className: "cfg-head" }, [
										h("button", {
											type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy, "data-tpl-lib-preview": "1",
											onClick: function () {
												setTplLibPrev({ pending: true });
												props.preview({ deviceId: previewDeviceIdArg(), templateId: pick ? pick.id : undefined, type: "task.done" }).then(function (res) {
													if (res && res.ok && res.value) setTplLibPrev(res.value); else setTplLibPrev({ error: errText(res, "预览失败") });
												}, function () { setTplLibPrev({ error: "预览失败（请求被拒/断链）" }); });
											}
										}, "预览实际发送（与发送同源）"),
										h("span", { className: "cfg-hint" }, "用示例内容预览（真实运行时标题/正文为空）"),
										h("button", {
											type: "button", role: "switch", className: "cfg-switch", disabled: busy,
											"aria-checked": prevSample ? "true" : "false", "data-on": prevSample ? "true" : "false",
											"aria-label": "用示例内容预览",
											onClick: function () { setPrevSample(!prevSample); }
										})
									]),
									tplPreviewBox(tplLibPrev),
									pick ? livePreviewEl(pick, previewDeviceOf(), "编辑示意（非最终；最终以上方服务端预览为准）", prevSample) : h("span", { className: "cfg-hint" }, "还没有模板")
								])
							])
						])
					])
				]);
			}

			// ---- 设备列表（按大类型分组 ＋ 组内拖动 / ↑↓ 排序） ----
			//   口径：**仅同类型组内**（不跨组，跨组拖放**拒绝并提示**）；排序真值 ＝ 服务端 `order`（组内 1..N）
			//   ⇒ 显示按（组序, order）；拖动结束 ⇒ 调 RPC `reorderDevices({kind, ids})`（服务端校验"该组全集的不重复排列"）。
			var KIND_ORDER = ["bark", "synology"];
			var KIND_LABEL = { bark: "BARK", synology: "群晖" };
			var groupKinds = KIND_ORDER.slice();
			devices.forEach(function (d) { if (groupKinds.indexOf(d.kind) < 0) groupKinds.push(d.kind); }); // 未知 kind 兜底成组（不静默丢）
			var rankOf = function (k) { var i = KIND_ORDER.indexOf(k); return i < 0 ? 9 : i; };
			var orderedDevices = devices.slice().sort(function (a, b) {
				var ra = rankOf(a.kind), rb = rankOf(b.kind);
				if (ra !== rb) return ra - rb;
				var oa = typeof a.order === "number" && a.order >= 1 ? a.order : 9999;
				var ob = typeof b.order === "number" && b.order >= 1 ? b.order : 9999;
				return oa - ob;
			});
			var draggedId = null, draggedKind = null;   // 本轮拖拽手势内（不跨渲染；不额外加 hook）
			var doReorder = function (kind, ids) {
				setDragMsg("");
				props.reorderDevices({ kind: kind, ids: ids }).then(function (res) {
					if (!(res && res.ok)) setError(errText(res, "排序保存失败"));
				}, function () { setError("排序保存失败（请求被拒/断链，未生效）"); });
			};
			var dropOn = function (targetKind, targetId, e) {
				if (e && e.preventDefault) e.preventDefault();
				if (!draggedId) return;
				if (targetId && targetId === draggedId) return;   // ★落到自己身上 ⇒ **no-op**（不得空发 RPC / 不得把自己挪到尾）
				if (draggedKind !== targetKind) {   // ★跨组 ⇒ 拒绝（用户口径），如实提示、不改数据
					setDragMsg("✗ 排序只允许在同一类型组内（" + (KIND_LABEL[draggedKind] || draggedKind) + " → " + (KIND_LABEL[targetKind] || targetKind) + " 已拒绝）");
					setTimeout(function () { setDragMsg(""); }, 2500);
					return;
				}
				var ids = orderedDevices.filter(function (x) { return x.kind === targetKind; }).map(function (x) { return x.id; });
				var from = ids.indexOf(draggedId);
				if (from < 0) return;
				ids.splice(from, 1);
				var to = targetId ? ids.indexOf(targetId) : ids.length;
				if (to < 0) to = ids.length;
				ids.splice(to, 0, draggedId);
				doReorder(targetKind, ids);
			};
			/**
			 * ★件G（2026-10-06 用户令「按照甲做」）：**手机端 ↑↓ 按钮路径** ——
			 *   与拖动路径**共用同一个 `doReorder(...)`**（同一 RPC `reorderDevices`、同一 `order` 真值，**禁两套实现**）；
			 *   只做**组内相邻交换**；到组首/组尾 ⇒ 按钮 `disabled`（不触发，不静默 no-op）。
			 */
			var idsOf = function (kind) { return orderedDevices.filter(function (x) { return x.kind === kind; }).map(function (x) { return x.id; }); };
			var moveBy = function (kind, id, delta) {
				var ids = idsOf(kind);
				var i = ids.indexOf(id), j = i + delta;
				if (i < 0 || j < 0 || j >= ids.length) return;
				var tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp;
				doReorder(kind, ids);
			};
			/** 该行在**本组内**的下标 / 组长度（供 ↑↓ 边界置灰） */
			var groupIdx = function (kind, id) { return idsOf(kind).indexOf(id); };
			var groupLen = function (kind) { return idsOf(kind).length; };
			/**
			 * ★件G：组头「当前生效配置」摘要（**真值来自服务端 `options`**，不是占位）——
			 *   bark ⇒ `超时 {h}s · 重试 {n} · 并发 {c}`。
			 * ★件J-乙（2026-10-08）：群晖 ⇒ `超时 {h}s · 重试 {n} · 并发 {c} · 逐页 1.5s`
			 *   —— 与 bark **同构**（前 3 段），**并保留既有已上线的「逐页 1.5s」信息**（并发只作用于多台之间，
			 *   每台内部仍逐页 1500ms ⇒ 该信息仍然为真，**不得静默删**）。
			 */
			var effTextOf = function (kind) {
				var o = (typeof serverOptions === "object" && serverOptions) ? serverOptions : DEFAULT_OPTIONS;
				var hh = Math.round((kind === "bark" ? o.barkTimeoutMs : o.synologyTimeoutMs) / 1000);
				var r = kind === "bark" ? o.barkRetries : o.synologyRetries;
				if (kind === "bark") return "超时 " + hh + "s · 重试 " + r + " · 并发 " + o.barkConcurrency;
				return "超时 " + hh + "s · 重试 " + r + " · 并发 " + o.synologyConcurrency + " · 逐页 1.5s";
			};
			/** v0.9.3 → P4 路线 B：设备表一行（cfg-table 行）；编辑/载荷/模板覆盖改**行内展开**（取消抽屉）。 */
			var deviceRowEl = function (dev) {
				var on = dev.enabled !== false;
				var gi = groupIdx(dev.kind, dev.id), gl = groupLen(dev.kind);
				var tplName = (dev.tpl && dev.tpl.effectiveName) || "默认";
				var renaming = renameId === dev.id;
				var editOpen = !!(editing && editing.id === dev.id);
				return h(react.Fragment, { key: dev.id }, [
					h("tr", {
						"data-off": on ? "false" : "true", "data-dev-row": dev.id, "data-dev": dev.id,
						onDragOver: function (e) { if (e && e.preventDefault) e.preventDefault(); },
						onDrop: function (e) { if (e && e.stopPropagation) e.stopPropagation(); dropOn(dev.kind, dev.id, e); }
					}, [
						h("td", null, [h("div", { className: "nt-dev-name" }, [
							h("span", {
								className: "nt-drag", "data-sort": dev.id, "data-ord-row": dev.id, draggable: "true", title: "拖动排序（仅本类型组内；跨组会被拒绝）",
								onDragStart: function () { draggedId = dev.id; draggedKind = dev.kind; },
								onDragEnd: function () { draggedId = null; draggedKind = null; }
							}, [
								h("span", { className: "nt-grip", "data-grip": dev.id, "aria-hidden": "true" }, h("svg", { key: "g", viewBox: "0 0 10 16", width: 9, height: 14, fill: "currentColor" }, [
									h("circle", { key: "1", cx: 3, cy: 3, r: 1.2 }), h("circle", { key: "2", cx: 7, cy: 3, r: 1.2 }),
									h("circle", { key: "3", cx: 3, cy: 8, r: 1.2 }), h("circle", { key: "4", cx: 7, cy: 8, r: 1.2 }),
									h("circle", { key: "5", cx: 3, cy: 13, r: 1.2 }), h("circle", { key: "6", cx: 7, cy: 13, r: 1.2 })
								])),
								h("button", {
									type: "button", className: "cfg-btn-icon", "data-ord": "up", disabled: busy || gi <= 0,
									title: "上移（仅本类型组内）", "aria-label": "上移 " + (dev.name || dev.id),
									onClick: function () { moveBy(dev.kind, dev.id, -1); }
								}, "↑"),
								h("button", {
									type: "button", className: "cfg-btn-icon", "data-ord": "down", disabled: busy || gi < 0 || gi >= gl - 1,
									title: "下移（仅本类型组内）", "aria-label": "下移 " + (dev.name || dev.id),
									onClick: function () { moveBy(dev.kind, dev.id, 1); }
								}, "↓")
							]),
							renaming
								? h("input", {
									className: "cfg-input nt-rename", defaultValue: dev.name || dev.id, disabled: busy,
									"data-rename-input": dev.id, "aria-label": "设备名称",
									ref: function (n) {
										if (!n) return;
										renameRef.current = n;
										setTimeout(function () { try { n.focus(); n.select(); } catch (e) {} }, 0);
									},
									onKeyDown: function (e) {
										if (e.key === "Enter") { e.preventDefault(); if (e.target.blur) e.target.blur(); }
										else if (e.key === "Escape") { e.preventDefault(); renameCancelRef.current = true; setRenameId(null); }
									},
									onBlur: function (e) {
										if (renameCancelRef.current) { renameCancelRef.current = false; return; }
										commitRename(dev, e.target.value);
									}
								})
								: h("span", {
									className: "nt-dev-name-text", title: "双击改名",
									onDoubleClick: function () { if (!busy) setRenameId(dev.id); }
								}, dev.name || dev.id),
							h("code", { className: "cfg-code" }, dev.id),
							renaming ? null : h("button", {
								type: "button", className: "cfg-btn-icon nt-pen", "data-rename": dev.id, disabled: busy,
								title: "改名（也可双击名称）", "aria-label": "改名 " + (dev.name || dev.id),
								onClick: function () { setRenameId(dev.id); }
							}, h("svg", { key: "i", viewBox: "0 0 24 24", width: 12, height: 12, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, [
								h("path", { key: "p", d: "M4 20h4L19 9a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5z" })
							]))
						])]),
						h("td", null, kindBadge(dev.kind)),
						h("td", null, h("span", { "data-dev-template-name": dev.id, title: "本设备实际生效的模板" }, tplName + (dev.tpl && dev.tpl.missing ? "（回落）" : ""))),
						h("td", null, h("code", { className: "cfg-code", title: "只回显尾号，明文永不下发" }, dev.urlTail || "—")),
						h("td", null, h("button", {
							type: "button", role: "switch", className: "cfg-switch", disabled: busy,
							"aria-checked": on ? "true" : "false", "data-on": on ? "true" : "false",
							title: on ? "点击停用该设备" : "点击启用该设备",
							"aria-label": "启用 " + (dev.name || dev.id),
							onClick: function () { toggleDevice(dev); }
						})),
						h("td", null, [
							h("div", { className: "nt-acts", key: "acts" }, [
								h("button", { type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy, "data-test": dev.id, onClick: function () { runTest(dev); } }, "测试"),
								h("button", {
									type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy, "data-edit-dev": dev.id,
									"aria-expanded": editOpen ? "true" : "false",
									onClick: function () { if (editOpen) { setEditing(null); setEditErrs({}); } else { setAddOpen(false); startEdit(dev); } }
								}, editOpen ? "收起" : "编辑"),
								h("button", { type: "button", className: "cfg-btn cfg-btn-sm cfg-btn-danger", disabled: busy, "data-del-dev": dev.id, onClick: function () { removeDevice(dev); } }, "删除")
							]),
							tests[dev.id] ? h("div", { className: "nt-row-result", key: "r" }, resultEl(dev)) : null
						])
					]),
					editOpen ? h("tr", { className: "nt-edit-row", key: "edit" }, h("td", { colSpan: 6, className: "nt-edit-td" }, [
						editFormEl(dev),
						h("div", { className: "nt-dev-extra", key: "pay", "data-pay-wrap": dev.id }, payloadRowEl(dev)),
						h("div", { className: "nt-dev-extra", key: "tpl", "data-tpl-wrap": dev.id }, templateRowEl(dev))
					])) : null
				]);
			};
			/** 组块：组头（类型胶囊 ＋ 规模 ＋ 生效摘要 ＋ 添加）→ cfg-table（表头/行） */
			var TABLE_HEAD = ["名称", "类型", "当前模板", "URL", "启用", "操作"];
			var groupBlock = function (kind) {
				var g = orderedDevices.filter(function (d) { return d.kind === kind; });
				var onN = g.filter(function (d) { return d.enabled !== false; }).length;
				return h("div", {
					className: "nt-group", key: "grp-" + kind, "data-group": kind,
					onDragOver: function (e) { if (e && e.preventDefault) e.preventDefault(); },
					onDrop: function (e) { dropOn(kind, null, e); }
				}, [
					h("div", { className: "cfg-section-head" }, [
						kindBadge(kind),
						h("span", { className: "cfg-section-meta", key: "n" }, g.length + " 台 · 启用 " + onN),
						h("span", { className: "cfg-hint", "data-eff": kind, title: "全局参数在「高级 › 全局参数」里改" }, effTextOf(kind)),
						h("button", {
							type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy,
							"data-add-kind": kind, title: "在「" + kindLabel(kind) + "」组新增渠道",
							onClick: function () { openAdd(kind); }
						}, "＋ 添加设备")
					]),
					g.length
						? h("div", { className: "cfg-table-wrap" }, h("table", { className: "cfg-table nt-dev-table" }, [
							h("thead", { key: "thead" }, h("tr", null, TABLE_HEAD.map(function (t) {
								return h("th", { key: t }, t);
							}))),
							h("tbody", { key: "tbody" }, g.map(deviceRowEl))
						]))
						: h("div", { className: "cfg-empty" }, "（本类型暂无渠道）")
				]);
			};
			var deviceRows = devices.length ? groupKinds.map(groupBlock) : [];

			// ---- ② 添加设备（行内表单；取消抽屉） ----
			var addEl = h("div", { className: "cfg-fields", key: "add", "data-add-form": "1" }, [
				h("div", { className: "cfg-field", key: "name" }, [
					h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "新增设备名称")]),
					h("input", {
						className: "cfg-input", value: addForm.name, disabled: busy, placeholder: "例如：我的手机",
						onChange: function (e) { setAddForm(Object.assign({}, addForm, { name: e.target.value })); }
					}),
					addErrs.name ? h("span", { className: "cfg-status", "data-tone": "error" }, addErrs.name) : null
				]),
				h("div", { className: "cfg-field", key: "kind" }, [
					h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "类型 kind")]),
					h("select", {
						className: "cfg-select", value: addForm.kind, disabled: busy,
						onChange: function (e) { setAddForm(Object.assign({}, addForm, { kind: e.target.value })); }
					}, KINDS.map(function (k) { return h("option", { key: k.id, value: k.id }, k.label); }))
				]),
				h("div", { className: "cfg-field", key: "url" }, [
					h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "完整 URL（含 key / webhook，仅上行）")]),
					h("input", {
						className: "cfg-input", type: "password", value: addForm.url, disabled: busy,
						placeholder: "https://api.day.app/…（Bark）或群晖 webhook URL",
						onChange: function (e) { setAddForm(Object.assign({}, addForm, { url: e.target.value })); }
					}),
					addErrs.url ? h("span", { className: "cfg-status", "data-tone": "error" }, addErrs.url) : null
				]),
				h("div", { className: "cfg-actions", key: "acts" }, [
					h("span", { className: "cfg-hint" }, "id 由服务端自动生成（bark1… / chat…）、enabled 默认 true；保存后列表只显示尾号"),
					h("button", { type: "button", className: "cfg-btn", disabled: busy, onClick: closeAddForms }, "取消"),
					h("button", { type: "button", className: "cfg-btn cfg-btn-primary", disabled: busy, onClick: submitAdd }, "+ 添加设备")
				])
			]);

			// ---- ③ 通知项目路由（cfg-table：type 行 + 目标渠道 + 行内操作） ----
			function segEl(type, v, text, mode) {
				return h("button", {
					type: "button", key: v, className: "cfg-seg-btn", "data-v": v, "data-seg": type,
					"aria-pressed": mode === v ? "true" : "false",
					"data-on": mode === v ? "true" : "false", disabled: busy,
					onClick: function () { setRowMode(type, v); }
				}, text);
			}
			function rowEl(ty) {
				var type = ty.type;
				var mode = modeFromRoutes(draftRoutes, type);
				var eff = rowEffIds(type, mode);
				var emoji = emojiOf(type);
				var label = ty.label || type;
				var effTxt = mode === "off"
					? "不推送（该类型已关闭）"
					: deviceNamesOf(devices, eff) + "（" + eff.length + " 台" + (mode === "default" ? " · 继承默认路由" : "") + "）";
				var rowNote = ROW_NOTES[type];
				var chipList = mode === "custom"
					? devices.map(function (dev) {
						var on = eff.indexOf(dev.id) >= 0;
						var dead = dev.enabled === false;
						return h("button", {
							type: "button", key: dev.id, className: "cfg-chip",
							disabled: busy || dead,
							"data-on": on ? "1" : "0",
							"data-dead": dead ? "true" : undefined,
							"data-v": dev.id, "data-t": type, "data-d": dev.id,
							title: dead ? "该设备已停用" : "",
							onClick: function () { toggleRowChip(type, dev.id); }
						}, (on ? "● " : "○ ") + (dev.name || dev.id));
					})
					: [h("span", { className: "cfg-hint", key: "h" }, mode === "off" ? "—（已关闭）" : "按默认路由（只读）")];
				return h("div", { className: "cfg-road", key: type, "data-mode": mode, "data-route-row": type }, [
					h("div", { className: "cfg-road-main" }, [
						h("span", { className: "cfg-row-t", key: "t" }, [(emoji ? emoji + " " : "") + label, " ", h("code", { className: "cfg-code", key: "c" }, type)]),
						h("div", { className: "cfg-road-chips", key: "ch" }, chipList.concat([
							h("span", { className: "cfg-hint", key: "e" }, "· 实际发往：" + effTxt + (rowNote ? " · " + rowNote : ""))
						]))
					]),
					h("div", { className: "cfg-row-ctl", key: "ctl" }, h("div", { className: "cfg-seg" }, [
						segEl(type, "default", "默认", mode),
						segEl(type, "custom", "自选", mode),
						segEl(type, "off", "关闭", mode)
					]))
				]);
			}
			/** 预留类型行 (hasProducer===false): 只标注, 不可交互。 */
			function reservedRowEl(ty) {
				var emoji = emojiOf(ty.type);
				var label = ty.label || ty.type;
				return h("div", { className: "cfg-row", key: ty.type, "data-mode": "off" }, [
					h("span", { className: "cfg-row-main" }, [
						h("span", { className: "cfg-row-t" }, (emoji ? emoji + " " : "") + label),
						h("span", { className: "cfg-row-d" }, [
							h("code", { className: "cfg-code" }, ty.type),
							h("span", { className: "cfg-badge", "data-tone": "warn", key: "m" }, "暂无来源")
						])
					]),
					h("span", { className: "cfg-hint" }, "代码里查不到调用方（Stage 1 预留），本次只做标注，不删 key 以免将来接线时丢配置")
				]);
			}
			var activeTypes = types.filter(function (t) { return t && t.type && hasProducerOf(t); });
			var reservedTypes = types.filter(function (t) { return t && t.type && t.hasProducer === false; });
			var usedType = {};
			var grouped = GROUPS.map(function (g) {
				var rows = activeTypes.filter(function (t) {
					if (usedType[t.type] || !g.match(t.type)) return false;
					usedType[t.type] = true;
					return true;
				});
				return { title: g.title, rows: rows };
			});
			// 未知但有生产者的 type ⇒ 兜底归「其它」, 避免服务端新增 type 时静默消失
			var leftovers = activeTypes.filter(function (t) { return !usedType[t.type]; });
			if (leftovers.length) grouped[OTHER_GROUP].rows = grouped[OTHER_GROUP].rows.concat(leftovers);
			var typeSection = h("div", null, grouped.map(function (g) {
				if (!g.rows.length) return null;
				return h("div", { className: "cfg-section", key: g.title, "data-route-group": g.title }, [
					h("div", { className: "cfg-section-head", key: "h" }, [
						h("span", { className: "cfg-section-t" }, g.title),
						h("span", { className: "cfg-section-meta" }, g.rows.length + " 项")
					]),
					h("div", { className: "cfg-group", key: "g" }, g.rows.map(rowEl))
				]);
			}).concat(reservedTypes.length ? [
				h("div", { className: "cfg-section", key: "reserved", "data-route-group": "reserved" }, [
					h("div", { className: "cfg-section-head", key: "h" }, [
						h("span", { className: "cfg-section-t" }, "预留类型"),
						h("span", { className: "cfg-section-meta" }, "当前无生产者 · 只读标注")
					]),
					h("div", { className: "cfg-group", key: "g" }, reservedTypes.map(reservedRowEl))
				])
			] : []));

			// ---- ④ 触发条件 (options) + 全局参数 ----
			var stale = staleOpts || staleHost;
			// ★件I/J-甲：全局参数折叠区（★件J-乙 起 6 键）（**离开输入框才保存** · 键入期零定时器 · 夹取如实报）
			// 范围（用户口径）：bark＝超时/重试/并发；群晖＝超时/重试/并发（**★件J-乙 2026-10-08 起开并发**；
			//   用户原口径「同一类型共享参数」⇒ 与 bark 同构）；同类型共享一份、两组各自全局。
			var GLOBAL_OPTS_META = [
				{ group: "bark", label: "Bark", keys: [
					{ key: "barkTimeoutMs", label: "超时", unit: "ms", min: TIMEOUT_MIN_MS, max: TIMEOUT_MAX_MS, step: 1000 },
					{ key: "barkRetries", label: "重试次数", unit: "次", min: 0, max: RETRIES_MAX, step: 1 },
					{ key: "barkConcurrency", label: "并发数", unit: "路", min: CONC_MIN, max: CONC_MAX, step: 1 },
					// ★v0.11.9：Bark 单条载荷上限（字节）；**0＝不截断**（zeroOff ⇒ 0 合法、其余夹到 [512,3900]）
					{ key: "barkMaxPayloadBytes", label: "单条载荷上限", unit: "字节", min: 0, max: BARK_LIMIT_MAX, step: 100, zeroOff: true }
				] },
				{ group: "synology", label: "群晖", keys: [
					{ key: "synologyTimeoutMs", label: "超时", unit: "ms", min: TIMEOUT_MIN_MS, max: TIMEOUT_MAX_MS, step: 1000 },
					{ key: "synologyRetries", label: "重试次数", unit: "次", min: 0, max: RETRIES_MAX, step: 1 },
					// ★件J-乙（2026-10-08）：群晖**开并发**（默认 1 ＝ 逐台串行）；**并发只作用于多台之间，每台内部仍逐页 1.5s**
					{ key: "synologyConcurrency", label: "并发数", unit: "路", min: CONC_MIN, max: CONC_MAX, step: 1 }
				] }
			];
			/** 单键数字的生效夹取（与服务端同口径；★v0.11.9：`zeroOff` 键 0 合法、否则 [512,3900]）。 */
			function clampGlobalOpt(meta, num) {
				var n = Math.round(num);
				if (meta.zeroOff) {
					if (n <= 0) return 0;
					return Math.min(meta.max, Math.max(BARK_LIMIT_MIN, n));
				}
				return Math.min(meta.max, Math.max(meta.min, n));
			}
			function optMetaOf(key) {
				for (var gi = 0; gi < GLOBAL_OPTS_META.length; gi++) {
					var m = GLOBAL_OPTS_META[gi].keys.filter(function (x) { return x.key === key; })[0];
					if (m) return m;
				}
				return null;
			}
			/** 提交**单个键**（服务端 `setOptions` 逐键透传、其余保持原值 ⇒ **不动就不写**）。**只由 blur 触发**。
			 *  ★`#A547` (b)：补**"不动就不写"守卫** —— 原来只有"注释说不动就不写、代码里没有守卫"：
			 *  **只要焦点经过该框（Tab 路过 / 点别的框导致它 blur）就会把它"当前原值"再写一遍盘**
			 *  （VM 真浏览器臂实测：一趟里同型写了 2 次，载荷逐字 `{"barkRetries":1}` ＝ 未改动键）。
			 *  与 `commitSecNow` 的 `sec*1000 === serverOptions.minTurnMs` 守卫**同口径**；
			 *  **夹取后与原值相同 ⇒ 不写也不报"已保存"**（本来就是原值，报"已保存"是噪声）。 */
			function commitOpt5(key, text) {
				var meta = optMetaOf(key);
				var label = meta ? meta.label : key;
				var num = Number(String(text).trim());
				if (String(text).trim() === "" || !isFinite(num)) {
					setOptMsg5({ kind: "err", text: "「" + label + "」请输入数字（未提交，服务端未改动）" });
					return;
				}
				// ★`#A547` (b)：**不动就不写** —— 与"当前服务端生效值"比对（夹取后比对，越界但夹回原值也算不动）
				var _cur = (typeof serverOptions === "object" && serverOptions) ? serverOptions[key] : undefined;
				var _eff = meta ? clampGlobalOpt(meta, num) : num;
				if (typeof _cur === "number" && _eff === _cur) {
					optDraft5.current[key] = String(_cur);
					var _n0 = optNodes5.current[key];
					if (_n0 && String(_n0.value) !== String(_cur)) _n0.value = String(_cur);
					return;
				}
				setBusy(true);
				var payload = {};
				payload[key] = num;
				props.setOptions(payload).then(function (res) {
					setBusy(false);
					if (!(res && res.ok)) {
						setStaleOpts(true);
						setOptMsg5({ kind: "err", text: "保存失败：host 插件未更新或端点不可用（服务端未改动）" });
						return;
					}
					var got = (res.value && res.value.options) ? normalizeOptions(res.value.options) : null;
					var clamped = got ? got[key] : null;
					delete optDraft5.current[key];
					// ★件J-甲：服务端回读**只**在"该框此刻未聚焦"时写回 DOM；**正在输入的框一律不碰**。
					if (clamped !== null) {
						optDraft5.current[key] = String(clamped);
						if (optFocus5.current !== key) {
							var node = optNodes5.current[key];
							if (node && String(node.value) !== String(clamped)) node.value = String(clamped);
						}
					}
					if (clamped !== null && clamped !== num) {
						setOptMsg5({ kind: "clamp", text: "已夹取：「" + label + "」" + num + " → " + clamped + (meta ? "（允许 " + (meta.zeroOff ? "0 或 " + BARK_LIMIT_MIN + "–" + meta.max : meta.min + "–" + meta.max) + "）" : "") });
					} else {
						setOptMsg5({ kind: "ok", text: "✓ 已保存：" + label + " = " + num + (meta && meta.zeroOff && num === 0 ? "（不截断）" : "") + "（即时生效）" });
					}
				}, function () {
					setBusy(false);
					setOptMsg5({ kind: "err", text: "保存失败（网络/服务端异常，服务端未改动）" });
				});
			}
			/** 键入期：**只把文本记进 ref**（零 setState／零定时器／零 DOM 回写 ⇒ 不打断输入）。 */
			function onOptInput5(key) {
				return function (e) { optDraft5.current[key] = e.target.value; };
			}
			/** **离开输入框（blur）⇒ 此刻才提交该键**（用户硬口径：没离开输入框就不打断）。 */
			function onOptBlur5(key) {
				return function (e) {
					if (optFocus5.current === key) optFocus5.current = null;
					var text = (e && e.target) ? e.target.value : undefined;
					if (text === undefined) text = optDraft5.current[key];
					commitOpt5(key, text);
				};
			}
			var globalsSection = h("div", { "data-opts-globals": "1" }, GLOBAL_OPTS_META.map(function (g) {
				return h("div", { className: "nt-optgroup", key: g.group, "data-optgroup-host": g.group }, [
					h("div", { className: "cfg-section-head", key: "hd" }, [
						h("span", { className: "cfg-section-t" }, g.label),
						h("span", { className: "cfg-section-hint" }, "同类型共享一份 · 离开输入框即保存")
					]),
					h("div", { className: "cfg-grid-2c", key: "grid" }, g.keys.map(function (m) {
						return h("div", { className: "cfg-tile", key: m.key, "data-optgroup": g.group, title: m.zeroOff
							? "0 = 不截断；否则 " + BARK_LIMIT_MIN + "–" + m.max + "（Bark 单条载荷按 UTF-8 字节计）"
							: "允许 " + m.min + "–" + m.max }, [
							h("span", { className: "cfg-t" }, m.label),
							h("div", { className: "cfg-ctl" }, [
								h("input", {
									className: "cfg-input", type: "number", min: m.min, max: m.max, step: m.step,
									"data-opt": m.key, "aria-label": g.label + " " + m.label,
									defaultValue: String(serverOptions[m.key] === undefined || serverOptions[m.key] === null ? "" : serverOptions[m.key]),
									ref: function (n) { if (n) optNodes5.current[m.key] = n; },
									onChange: onOptInput5(m.key),
									onFocus: function () { optFocus5.current = m.key; },
									onBlur: onOptBlur5(m.key)
								}),
								h("span", { className: "cfg-d" }, m.unit)
							])
						]);
					}))
				]);
			}).concat([
				optMsg5 ? h("div", { className: "cfg-status", key: "m", "data-tone": optMsg5.kind === "err" ? "error" : "ok", "data-optmsg": optMsg5.kind }, optMsg5.text) : null
			]));

			var optionsGroup = h("div", { className: "cfg-group" }, [
				h("div", { className: "cfg-row", key: "sec" }, [
					h("div", { className: "cfg-row-main" }, [
						h("span", { className: "cfg-row-t" }, "回合耗时阈值"),
						h("span", { className: "cfg-row-d" }, "秒 · 短于该时长的回合不推「对话完成」（提问推送不受限制）· 离开输入框即保存")
					]),
					h("div", { className: "cfg-row-ctl" }, [
						h("input", {
							className: "cfg-input", type: "number", min: 0, max: MIN_SEC_MAX, step: 1,
							defaultValue: String(Math.round(serverOptions.minTurnMs / 1000)),
							ref: function (n) { if (n) secNodeRef.current = n; },
							onChange: function (e) { secDraftRef.current = e.target.value; },
							onFocus: function () { secFocusedRef.current = true; },
							onBlur: function () { secFocusedRef.current = false; commitSecNow(); }
						}),
						h("span", { className: "cfg-hint" }, "秒")
					])
				]),
				h("div", { className: "cfg-row", key: "banner" }, [
					h("div", { className: "cfg-row-main" }, [
						h("span", { className: "cfg-row-t" }, "回复含「总结」段落时，在会话内注入横幅（本地提醒，不推送）")
					]),
					h("div", { className: "cfg-row-ctl" }, h("button", {
						type: "button", role: "switch", className: "cfg-switch", disabled: busy,
						"aria-checked": draftBanner ? "true" : "false", "data-on": draftBanner ? "true" : "false",
						"data-cfg-switch": "bannerSummary", "aria-label": "会话内注入横幅",
						onClick: function () { setDraftBanner(!draftBanner); }
					}))
				]),
				h("div", { className: "cfg-row", key: "reconcile" }, [
					h("div", { className: "cfg-row-main" }, [
						h("span", { className: "cfg-row-t" }, "容器重启后补推被中断的回合（去重，不重复打扰）")
					]),
					h("div", { className: "cfg-row-ctl" }, h("button", {
						type: "button", role: "switch", className: "cfg-switch", disabled: busy,
						"aria-checked": draftReconcile ? "true" : "false", "data-on": draftReconcile ? "true" : "false",
						"data-cfg-switch": "reconcile", "aria-label": "重启后补推中断回合",
						onClick: function () { setDraftReconcile(!draftReconcile); }
					}))
				])
			]);
			var optionsSection = h(react.Fragment, null, [
				optionsGroup,
				stale ? h("div", { className: "cfg-note", key: "w", "data-tone": "warn" }, OPTIONS_RPC_HINT) : null
			]);

			// ---- v0.9.1: 「内部默认配置」只读区（在高级段内） ----
			var internalDefaultsSection = defaultsView ? h("div", { className: "cfg-fields", key: "defs" }, [
				h("div", { className: "cfg-note", key: "n" }, [
					h("b", null, "只读："),
					"以下是当前运行态的内部默认值（用户要求「把内部 Bark/群晖 配置当默认配置暴露出来」）。密钥不会出现在这里 —— 设备只显示尾号。"
				]),
				h("div", { className: "cfg-list", key: "d", "data-defaults-view": "1" }, [
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "Bark 默认图标"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, String((defaultsView.bark && defaultsView.bark.icon) || tplMeta.defaultBarkIcon) || "（空 = 不带 icon 字段；设备级可填自定义 URL）"))])]),
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "Bark 默认前缀 / isArchive"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, "前缀 " + String((defaultsView.bark && defaultsView.bark.titlePrefix) || "[DSH] ") + " · isArchive " + String((defaultsView.bark && defaultsView.bark.isArchive) ?? 1)))])]),
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "超时/重试/并发"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, "Bark " + String((defaultsView.delivery && defaultsView.delivery.barkTimeoutMs) || "?") + "ms / " + String((defaultsView.delivery && defaultsView.delivery.barkRetries) ?? "?") + " / " + String((defaultsView.delivery && defaultsView.delivery.barkConcurrency) ?? "?") + " · 群晖 " + String((defaultsView.delivery && defaultsView.delivery.synologyTimeoutMs) || "?") + "ms / " + String((defaultsView.delivery && defaultsView.delivery.synologyRetries) ?? "?") + " / " + String((defaultsView.delivery && defaultsView.delivery.synologyConcurrency) ?? "?")))])]),
					// ★v0.11.9：Bark 单条载荷上限（生效值/默认值/合法域/截断标记；设备级可覆盖）
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "Bark 单条载荷上限"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, String((defaultsView.delivery && defaultsView.delivery.barkMaxPayloadBytes) ?? "1800") + " 字节" + "（默认 " + String((defaultsView.delivery && defaultsView.delivery.barkMaxPayloadBytesDefault) ?? 1800) + "；0 = 不截断；允许 0 或 " + String((defaultsView.delivery && Array.isArray(defaultsView.delivery.barkMaxPayloadBytesRange) ? defaultsView.delivery.barkMaxPayloadBytesRange.join("–") : "512–3900")) + "）；超限追加 " + String((defaultsView.delivery && defaultsView.delivery.barkTruncateMark) || "…（已截断）") + "；设备级 barkMaxPayloadBytes 可覆盖"))])]),
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "群晖分页"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, String((defaultsView.delivery && defaultsView.delivery.synologyPageLimit) || 2000) + " 字符/条 · 页间隔 " + String((defaultsView.delivery && defaultsView.delivery.synologyPageIntervalMs) || 1500) + "ms"))])]),
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "设备预设结构"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, (Array.isArray(defaultsView.devices) ? defaultsView.devices : []).map(function (x) { return (x.name || x.id) + "(" + x.kind + ")"; }).join("、") || "（无）"))])]),
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "默认路由"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, (Array.isArray(defaultsView.routeDefault) && defaultsView.routeDefault.length ? defaultsView.routeDefault.join(", ") : "（空 = 全部启用设备）")))])]),
					h("div", { className: "cfg-row" }, [h("span", { className: "cfg-row-main" }, [h("span", { className: "cfg-row-t" }, "写盘位置"), h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, String(defaultsView.source || "插件数据目录下的 notify-hub.json")))])])
				])
			]) : h("div", { className: "cfg-note" }, "旧 host 未返回 defaults（重启 dsh web 后可见）");
			// ---- ⑤ 高级：全局参数 / 触发条件 / 默认路由 / 内部默认值（全部纵向展开，无 Tab） ----
			var advancedSection = h("section", { className: "cfg-section", key: "advanced", "data-section": "advanced" }, [
				h("div", { className: "cfg-section-head" }, [
					h("h3", { className: "cfg-section-t" }, "高级"),
					h("span", { className: "cfg-section-meta" }, "平时不用看；全局参数 / 触发条件 / 默认路由 / 内部默认值")
				]),
				h("div", { className: "nt-adv-group", "data-fold": "globals" }, [
					h("div", { className: "cfg-section-head" }, [
						h("h4", { className: "cfg-section-t" }, "全局参数"),
						h("span", { className: "cfg-badge", "data-tone": "neutral" }, GLOBAL_OPTS_META.reduce(function (n, g) { return n + g.keys.length; }, 0) + " 键"),
						h("span", { className: "cfg-section-meta" }, "bark／群晖 各自一份；离开输入框即保存")
					]),
					globalsSection
				]),
				h("div", { className: "nt-adv-group", "data-fold": "options" }, [
					h("div", { className: "cfg-section-head" }, [
						h("h4", { className: "cfg-section-t" }, "触发条件"),
						h("span", { className: "cfg-badge", "data-tone": "neutral" }, "options"),
						h("span", { className: "cfg-section-meta" }, "原来只写在 cordis.patch.yml 的项；改完即时生效")
					]),
					optionsSection
				]),
				h("div", { className: "nt-adv-group", "data-fold": "route-default" }, [
					h("div", { className: "cfg-section-head" }, [
						h("h4", { className: "cfg-section-t" }, "默认路由"),
						h("code", { className: "cfg-code" }, "routeDefault"),
						h("span", { className: "cfg-badge", "data-tone": "ok" }, "已勾 " + draftDefault.length + " 台"),
						h("span", { className: "cfg-section-meta" }, "「默认」态的行走到这里；为空则 = 发全部启用设备")
					]),
					h("div", { className: "cfg-fields" }, [
						h("div", { className: "cfg-field", key: "devs" }, [
							h("div", { className: "cfg-head" }, [h("span", { className: "cfg-label" }, "默认路由设备（逐台开关）")]),
							devices.length ? h("div", { className: "nt-switch-row" }, devices.map(function (dev) {
								var on = draftDefault.indexOf(dev.id) >= 0;
								return h("span", { className: "cfg-switch-line", key: dev.id }, [
									h("button", {
										type: "button", role: "switch", className: "cfg-switch", disabled: busy,
										"aria-checked": on ? "true" : "false", "data-on": on ? "true" : "false",
										"data-default-dev": dev.id, "aria-label": "默认路由： " + (dev.name || dev.id),
										onClick: function () { toggleDefault(dev.id); }
									}),
									h("span", { className: "cfg-hint" }, dev.name || dev.id)
								]);
							})) : h("span", { className: "cfg-hint" }, "还没有设备"),
							h("span", { className: "cfg-hint" }, [
								"当前默认路由：",
								h("b", { key: "b" }, deviceNamesOf(devices, draftDefault)),
								"（为空则 = 发全部启用设备）"
							])
						]),
						h("div", { className: "cfg-note", key: "where" }, [
							"写盘位置 ",
							h("code", { className: "cfg-code" }, "插件数据目录下的 notify-hub.json"),
							"（0600，dsh-notify 写 / auth-proxy 读）；本卡改动",
							h("b", null, "无需重启"),
							"即时生效。"
						])
					])
				]),
				h("details", { className: "cfg-fold", key: "internal-defaults", "data-fold": "internal-defaults" }, [
					h("summary", null, ["默认配置（内部值）· 只读"]),
					internalDefaultsSection
				])
			]);

			// ---- ⑥ 当前配置与状态（只读） ----
			var HEALTH_CLASS_CN = {
				timeout: "超时", connect: "连接失败", tls: "TLS/证书",
				// ★v0.11.9：Bark 超限（HTTP 500 PayloadTooLarge / 中间层 413）统一归「内容过大」
				http_413: "内容过大", http_4xx: "HTTP 4xx", http_5xx: "HTTP 5xx",
				protocol: "协议拒绝", unknown: "未知"
			};
			function fmtWhen(iso) {
				try { return new Date(iso).toLocaleString("zh-CN", { hour12: false }); } catch (e) { return String(iso || "—"); }
			}
			function statusSectionEl() {
				var d0 = data || {};
				var health = d0.health && typeof d0.health === "object" ? d0.health : null;
				var cfg = d0.config && typeof d0.config === "object" ? d0.config : null;
				var hmap = {};
				if (health && Array.isArray(health.devices)) health.devices.forEach(function (x) { if (x && x.deviceId) hmap[x.deviceId] = x; });
				var errLabel = function (cls) { return cls ? (HEALTH_CLASS_CN[cls] || String(cls)) : "—"; };
				var head = h("div", { className: "cfg-section-head", key: "bar" }, [
					h("h3", { className: "cfg-section-t", key: "t" }, "当前配置与状态"),
					h("span", { className: "cfg-section-meta", key: "h" }, "只读；密钥只显示尾号；错误分类来自最近一次真实发送记录"),
					h("button", {
						type: "button", className: "cfg-btn cfg-btn-sm", key: "refresh", "data-status-refresh": "1",
						disabled: busy, onClick: function () { try { props.refresh(); } catch (e) { /* 刷新失败保持只读 */ } }
					}, "刷新")
				]);
				var body = [];
				if (!health && !cfg) {
					body.push(h("div", { className: "cfg-note", key: "old" }, "当前 host 未返回 health/config 字段（重启 dsh web 加载新版插件后可见）。"));
					return h("section", { className: "cfg-section", "data-notify-status": "1" }, [head].concat(body));
				}
				// ① 配置元信息
				if (cfg) {
					var meta = [
						["配置文件", cfg.file || "—"],
						["最后修改", cfg.mtime ? fmtWhen(cfg.mtime) : "—"],
						["hub 版本 / 插件版本", String(cfg.hubVersion ?? "?") + " / " + String(cfg.pluginVersion ?? "?")],
						["迁移标记", cfg.migratedAt ? fmtWhen(cfg.migratedAt) : "（无）"],
						["设备", String(cfg.deviceCount ?? 0) + " 台（启用 " + String(cfg.enabledCount ?? 0) + "）"],
						["模板", String(cfg.templateCount ?? 0) + " 个（自定义 " + String(cfg.customTemplateCount ?? 0) + "）"],
						["默认路由", (Array.isArray(cfg.routeDefault) && cfg.routeDefault.length) ? cfg.routeDefault.join(", ") : "（空 = 全部启用设备）"],
						["与默认差异", (function () {
							var dd = cfg.defaultsDiff || {}; var parts = [];
							if (Array.isArray(dd.options) && dd.options.length) parts.push("全局参数 " + dd.options.length + " 项已改");
							if (dd.routeDefaultIsDefault === false) parts.push("默认路由已改");
							if (Array.isArray(dd.templatesEdited) && dd.templatesEdited.length) parts.push("内置模板已改");
							if (dd.devicesWithCustomSeps) parts.push("自定义分隔符 " + dd.devicesWithCustomSeps + " 台");
							if (dd.devicesWithCustomSegs) parts.push("自定义内容段 " + dd.devicesWithCustomSegs + " 台");
							if (dd.devicesWithOverrides) parts.push("模板覆盖 " + dd.devicesWithOverrides + " 台");
							return parts.length ? parts.join(" · ") : "（全部为默认值）";
						})()],
						["健康记录", String(health && health.file || cfg.healthFile || "—") +
							(health && health.updatedAt ? " · 更新 " + fmtWhen(health.updatedAt) : "") +
							(health && health.writeError ? " · 写盘失败: " + health.writeError : "")]
					];
					body.push(h("div", { className: "cfg-list", key: "meta", "data-status-meta": "1" }, meta.map(function (pair, i) {
						return h("div", { className: "cfg-row", key: "m" + i }, [
							h("span", { className: "cfg-row-main" }, [
								h("span", { className: "cfg-row-t" }, pair[0]),
								h("span", { className: "cfg-row-d" }, h("code", { className: "cfg-code" }, String(pair[1])))
							])
						]);
					})));
				}
				// ② 设备表
				body.push(h("div", { className: "cfg-section-head", key: "dev-h" }, [
					h("h4", { className: "cfg-section-t" }, "设备"),
					h("span", { className: "cfg-section-meta" }, devices.length + " 台")
				]));
				body.push(h("div", { className: "cfg-table-wrap", key: "dev-wrap" }, h("table", { className: "cfg-table nt-status-table", "data-status-devices": "1" }, [
					h("thead", { key: "thead" }, h("tr", null, [
						h("th", { key: "n" }, "名称"), h("th", { key: "k" }, "类型"), h("th", { key: "e" }, "启用"),
						h("th", { key: "u" }, "地址尾号"), h("th", { key: "ok" }, "最近成功"), h("th", { key: "f" }, "最近失败"),
						h("th", { key: "c" }, "错误分类"), h("th", { key: "x" }, "连续失败"), h("th", { key: "t" }, "最近截断")
					])),
					h("tbody", { key: "tbody" }, devices.map(function (dev) {
						var st = hmap[dev.id] || null;
						var cls = st && st.lastErrorClass ? st.lastErrorClass : null;
						var tr = st && st.lastTruncated ? st.lastTruncated : null;
						return h("tr", { key: "d:" + dev.id, "data-status-device": dev.id }, [
							h("td", { key: "n" }, String(dev.name || dev.id)),
							h("td", { key: "k" }, kindLabel(dev.kind)),
							h("td", { key: "e" }, dev.enabled === false ? "停用" : "启用"),
							h("td", { key: "u" }, h("code", { className: "cfg-code" }, String(dev.urlTail || "—"))),
							h("td", { key: "ok" }, st && st.lastOkAt ? fmtWhen(st.lastOkAt) : "—"),
							h("td", { key: "f" }, st && st.lastFailAt ? fmtWhen(st.lastFailAt) : "—"),
							h("td", { key: "c" }, cls ? (errLabel(cls) + (st.lastErrorDetail ? "（" + st.lastErrorDetail + "）" : "")) : "—"),
							h("td", { key: "x" }, st && st.consecutiveFails ? String(st.consecutiveFails) : "0"),
							// ★v0.11.9：最近一次 Bark 载荷截断（时间 + 原始→发送字节 + 上限）；无记录 ⇒ —
							h("td", { key: "t", "data-truncated": dev.id }, tr
								? (fmtWhen(tr.at) + "（" + String(tr.originalBytes) + "→" + String(tr.sentBytes) + "B，上限 " + String(tr.limitBytes) + "）")
								: "—")
						]);
					}))
				])));
				// ③ 路由摘要（按 type：配置值 / 生效值）
				if (cfg && Array.isArray(cfg.routes)) {
					var devName = {};
					devices.forEach(function (dv) { devName[dv.id] = dv.name || dv.id; });
					var cfgLabel = { inherit: "默认（继承）", custom: "自选", off: "关闭（显式空）" };
					body.push(h("div", { className: "cfg-section-head", key: "route-h" }, [
						h("h4", { className: "cfg-section-t" }, "路由摘要")
					]));
					body.push(h("div", { className: "cfg-table-wrap", key: "route-wrap" }, h("table", { className: "cfg-table", "data-status-routes": "1" }, [
						h("thead", { key: "thead" }, h("tr", null, [h("th", { key: "t" }, "通知类型"), h("th", { key: "c" }, "配置"), h("th", { key: "e" }, "生效设备")])),
						h("tbody", { key: "tbody" }, cfg.routes.map(function (r) {
							return h("tr", { key: "r:" + r.type }, [
								h("td", { key: "t" }, h("code", { className: "cfg-code" }, String(r.type))),
								h("td", { key: "c" }, cfgLabel[r.configured] || String(r.configured || "—")),
								h("td", { key: "e" }, (Array.isArray(r.effective) ? r.effective : []).map(function (id) { return devName[id] || id; }).join(", ") || "（无）")
							]);
						}))
					])));
				}
				// ④ 模板摘要（每设备当前模板与来源）
				if (cfg && cfg.templates && Array.isArray(cfg.templates.byDevice)) {
					var srcLabel = { device: "设备覆盖", template: "所选模板", kind: "渠道默认", legacy: "旧版组稿" };
					body.push(h("div", { className: "cfg-section-head", key: "tpl-h" }, [
						h("h4", { className: "cfg-section-t" }, "模板摘要")
					]));
					body.push(h("div", { className: "cfg-table-wrap", key: "tpl-wrap" }, h("table", { className: "cfg-table", "data-status-templates": "1" }, [
						h("thead", { key: "thead" }, h("tr", null, [h("th", { key: "d" }, "设备"), h("th", { key: "t" }, "模板"), h("th", { key: "s" }, "正文来源"), h("th", { key: "ti" }, "标题来源")])),
						h("tbody", { key: "tbody" }, cfg.templates.byDevice.map(function (t) {
							return h("tr", { key: "t:" + t.deviceId }, [
								h("td", { key: "d" }, String(t.deviceName || t.deviceId)),
								h("td", { key: "t" }, String(t.templateName || t.templateId || "—")),
								h("td", { key: "s" }, srcLabel[t.bodySource] || String(t.bodySource || "—")),
								h("td", { key: "ti" }, srcLabel[t.titleSource] || String(t.titleSource || "—"))
							]);
						}))
					])));
				}
				return h("section", { className: "cfg-section", "data-notify-status": "1" }, [head].concat(body));
			}

			// 优先级: 失败 > 保存中 > 已保存 > 静止提示 (避免「已保存」闪烁遮住随后的失败信息)
			var live = error
				? h("span", { className: "cfg-status", "data-tone": "error" }, "✗ " + error)
				: busy
					? h("span", { className: "cfg-status", "data-tone": "warn" }, [
						// ★ `#A432` 件B：保存中 ＝ **点串每 500ms 进一点**（自有 `nt-save-*`，零官方类名）
						h("span", { key: "l" }, "保存中"),
						h("span", { className: "nt-save-dots", key: "d", "aria-hidden": "true" }, [
							// 三个点＝三个 span（第 1 点亮、第 2/3 点按 1.5s steps 循环依次亮起 ⇒ 每 500ms 前进一点）
							h("span", { className: "nt-save-dot nt-save-dot-a", key: "1" }),
							h("span", { className: "nt-save-dot nt-save-dot-b", key: "2" }),
							h("span", { className: "nt-save-dot nt-save-dot-c", key: "3" })
						])
					])
					: savedAt !== null
						? h("span", { className: "cfg-status", "data-tone": "ok" }, savedStale ? SAVED_STALE_TEXT : "✓ 已保存")
						: h("span", { className: "cfg-hint" }, "改动即存（开关立即生效；阈值＝离开输入框即保存）；关掉本卡后不能再撤销");
			var actionsBar = h("div", { className: "cfg-savebar", key: "actions", "data-nt-actions": "1" }, [
				live,
				h("button", {
					type: "button", className: "cfg-btn", disabled: busy || !isDirty,
					title: isDirty ? "把本次打开以来的全部改动还原为打开时的值" : "本次打开后尚未改动",
					onClick: undoAll
				}, "撤销本次改动"),
				h("button", {
					type: "button", className: "cfg-btn", disabled: busy,
					onClick: function () { setError(""); setSavedStale(false); setStaleOpts(false); props.refresh(); }
				}, "重新加载")
			]);

			// ---- ⑦ 纵向分区（渠道/设备 → 模板库 → 路由 → 状态 → 高级；唯一布局，无 Tab/无抽屉） ----
			var channelsSection = h("section", { className: "cfg-section", key: "channels", "data-section": "channels" }, [
				h("div", { className: "cfg-section-head" }, [
					h("h3", { className: "cfg-section-t" }, "渠道与设备"),
					h("span", { className: "cfg-section-hint" }, devices.length + " 台 · 启用 " + enabledCount + " · 编辑、载荷与模板在行内展开"),
					h("button", {
						type: "button", className: "cfg-btn cfg-btn-sm", disabled: busy, "data-add": "1",
						onClick: function () { openAdd(groupKinds[0] || "bark"); }
					}, "＋ 添加设备")
				]),
				addOpen ? addEl : null,
				dragMsg ? h("div", { className: "cfg-note", key: "dm", "data-tone": "warn", "data-dragmsg": "1" }, dragMsg) : null,
				deviceRows.length ? h("div", { className: "nt-groups", key: "g" }, deviceRows) : h("div", { className: "cfg-empty", key: "g0" }, "尚未配置任何设备")
			]);

			var routesSection = h("section", { className: "cfg-section", key: "routes", "data-section": "routes" }, [
				h("div", { className: "cfg-section-head" }, [
					h("h3", { className: "cfg-section-t" }, "事件路由"),
					h("span", { className: "cfg-section-hint" }, "逐项独立：关闭 = 写显式空路由（不再回落默认）；选「自选」后可点设备"),
					h("span", { className: "cfg-badge", "data-tone": "ok" }, "改动即存")
				]),
				typeSection
			]);

			// v5（2026-12-11 插件 UI 重设计）：页面级 4 Tab —— 基础 / 模板 / 事件路由 / 高级。
			//   Tab 记忆存 localStorage（dsh-pp-tab:<pkg>:<page>）；保存条 sticky 放 Tab 外；状态诊断并入高级尾部。
			var routesCount = serverRoutes && typeof serverRoutes === "object" ? Object.keys(serverRoutes).length : 0;
			var tabBar = h("div", { className: "cfg-tabs", role: "tablist", key: "tabs", "data-nt-tabs": "1" }, [
				h("button", { type: "button", className: "cfg-tab", role: "tab", key: "base", "aria-selected": String(activeTab === "base"), onClick: function () { switchTab("base"); } }, "基础"),
				h("button", { type: "button", className: "cfg-tab", role: "tab", key: "tpl", "aria-selected": String(activeTab === "tpl"), onClick: function () { switchTab("tpl"); } }, "模板"),
				h("button", { type: "button", className: "cfg-tab", role: "tab", key: "route", "aria-selected": String(activeTab === "route"), onClick: function () { switchTab("route"); } }, [
					"事件路由",
					routesCount ? h("span", { className: "cnt", key: "c" }, String(routesCount)) : null
				]),
				h("button", { type: "button", className: "cfg-tab", role: "tab", key: "adv", "aria-selected": String(activeTab === "adv"), onClick: function () { switchTab("adv"); } }, "高级")
			]);
			function tabPanel(key, children) {
				return activeTab === key ? h("div", { className: "cfg-tabpanel", key: key, "data-tab": key }, children) : null;
			}
			return h("div", ROOT_PROPS, [
				note,
				tabBar,
				tabPanel("base", [channelsSection]),
				tabPanel("tpl", [templateLibEl()]),
				tabPanel("route", [routesSection]),
				tabPanel("adv", [advancedSection,
					h("details", { className: "cfg-fold", key: "status-fold", "data-fold": "status" }, [
						h("summary", null, ["当前配置与状态 · 诊断，只读"]),
						statusSectionEl()
					])
				]),
				actionsBar
			]);

		}


		// ---------- v0.9.0：左栏「通知」页（sidebar.panellist + main 成对注册） ----------
		// v0.11.0（用户 2026-11-27「通知的图标不对 应该是 project icon family 里面的那个专属图标 注意几个位置都要替换」）：
		//   图标改用现成资产 projects/deepseek-icon/family/notify.svg（鲸鱼 + 对话气泡，双 path currentColor），
		//   **侧栏 / 通知页页头 / 侧栏摘要**三处共用本组件（同一函数），包根 icon.svg（插件列表卡片）同源；
		//   不再用 /dsh-icon-512.png（与默认 DSH logo 相同、非通知专属），也不再需要 <img> 加载失败兜底。
		const FAMILY_ICON_D = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		const FAMILY_ICON_GLYPH = "M3.2 0.2h6.2a3 3 0 0 1 3 3v3.2a3 3 0 0 1-3 3H6.1L3.2 12.3a.56.56 0 0 1-.9-.46V9.6A3 3 0 0 1 0.2 6.6V3.2A3 3 0 0 1 3.2 0.2z";
		function NotifyPanelIcon(props) {
			var size = props && props.size ? props.size : 18;
			return react.createElement("span", { style: { display: "inline-flex", alignItems: "center", justifyContent: "center" } },
				react.createElement("svg", {
					key: "i", width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#038250,#09a96a)",
					role: "img", "aria-label": "通知", style: { display: "block" }
				}, [
					react.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: FAMILY_ICON_D }),
					react.createElement("path", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)", fillRule: "evenodd", d: FAMILY_ICON_GLYPH })
				])
			);
		}
		function NotifyPage(props) {
			var state = props.useNotifyHub(function (s) { return s; });
			var d = state && state.data;
			var devices = d && Array.isArray(d.devices) ? d.devices : [];
			var enabled = devices.filter(function (x) { return x && x.enabled !== false; }).length;
			// v0.9.3：显式挂 `data-bgimg-surface` —— 页面底＝壁纸插件那套（不透明度可全局调、与其它页一致）；
			//   不自己写死颜色（用户 2026-11-23：「磨砂就用壁纸那个，可以自己调节，也能维持全局统一」）
			return react.createElement("div", { className: "nt-page", "data-notify-page": "1", "data-pp-page": "@ericality/dsh-notify" }, [
				react.createElement("div", { className: "nt-page-h", key: "h" }, [
					react.createElement("span", { className: "nt-page-ico", key: "i" }, react.createElement(NotifyPanelIcon, { size: 22 })),
					react.createElement("div", { className: "nt-page-t", key: "t" }, [
						react.createElement("div", { className: "nt-page-title", key: "title" }, "通知中心"),
						react.createElement("div", { className: "nt-page-sub", key: "sub" }, "渠道 / 模板库 / 路由 / 高级 · Bark + 群晖 Chat · 与插件页本插件配置段同一份数据")
					]),
					react.createElement("span", { className: "cfg-badge", "data-tone": "neutral", key: "b" }, "本地插件"),
					react.createElement("span", { className: "nt-page-stat", key: "s" }, devices.length + " 台设备 · " + enabled + " 台启用")
				]),
				react.createElement("div", { className: "nt-page-body", key: "body" }, react.createElement(NotifyCard, props))
			]);
		}

		// ---------- 注册 ----------
		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约；自持 ui 状态） ──
		var ppr = (typeof react !== "undefined" ? react : React);
		var pph = ppr.createElement;
		var PP_PANEL_ID = "notify";
		var PP_PANEL_ORDER = 30;
		var PANEL_NS = "ui-notify-panel";
		var PANEL_DICT = {
			zh: { "page.title": "通知", "page.sub": "通知中枢（既有左栏页）", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段或本页重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "通知" },
			en: { "page.title": "Notifications", "page.sub": "Notification hub (existing sidebar page)", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section or this page. Hidden entries move into the sidebar More menu", "entry.menu": "Notifications" }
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
			// owner：本包强调色（scheme-b notify 绿；页壳/入口/设置卡三处同源）。
			"[data-pp-page=\"@ericality/dsh-notify\"],[data-pp-entry=\"@ericality/dsh-notify\"],.cfg-card[data-nt-root],.nt-root{--pp-accent:light-dark(#038250,#09a96a)}"		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-notify")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-notify";
					st.textContent = PP_CSS + "\n" + PAGE_OWNER_CSS;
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
				var callApi = function () { return rpc.call("/api", "notify-hub" + "/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/notify-hub", method, payload || {}); };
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
				return pph("div", { className: "cfg-row dsh-nt-entryrow", "data-pp-entry": "@ericality/dsh-notify", "data-on": on ? "1" : "0" }, [
					pph("div", { className: "cfg-row-main", key: "m" }, [
						pph("span", { className: "cfg-row-t", key: "t" }, t("entry.label")),
						pph("span", { className: "cfg-row-d", key: "d", title: t("entry.desc") }, t("entry.desc"))
					]),
					pph("div", { className: "cfg-row-ctl", key: "c" }, pph("button", { key: "sw", type: "button", role: "switch", "aria-checked": on ? "true" : "false", "aria-label": t("entry.label"), className: "cfg-switch", "data-pp-switch": "sidebar-entry", disabled: busy, onClick: toggle }))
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
				return pph("div", { className: "dsh-pp-page", "data-pp-page": "@ericality/dsh-notify" }, [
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
			ctx.effect(function () { return runtime.subscribe(apply); }, "ui-notify: sidebar entry sync");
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
		var inject = ["slots", "locale", "connection", "layout"];
		// 中文卡 (zh 即 en, 免英文回退缺失)
		var dict = {};
		/** 控制器实例 (apply 内赋值; 两个槽的 inject 共用)。 */
		var controller = null;
		// item / summary 两个槽共用同一 inject 返回值 (契约 §1: summary props 契约 = item 卡)
		function cardInjected() {
			return {
				hooks: { notifyHub: controller.store },
				refresh: controller.refresh,
				saveDevice: controller.saveDevice,
				deleteDevice: controller.deleteDevice,
				setRoutes: controller.setRoutes,
				setOptions: controller.setOptions,
				// ★件F：**props 白名单必须同改**（`cardInjected()` 是显式映射；漏一行 ⇒ 点击时 `props.reorderDevices is not a function`
				//   ＝手册记的 2026-09-13「props 断链」事故形态；fold-smoke 的件F 真拖放臂即为此设）
				reorderDevices: controller.reorderDevices,
				saveTemplate: controller.saveTemplate,
				deleteTemplate: controller.deleteTemplate,
				setTemplates: controller.setTemplates,
				preview: controller.preview,
				test: controller.test
			};
		}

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
			var hs = react.useState(bannerHealthNow);
			var health = hs[0], setHealth = hs[1];
			react.useEffect(function () {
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
			return react.createElement("div", { className: "cfg-dep", "data-cfg-dep": "dsh-notice-banner", "data-cfg-dep-state": missing ? "missing" : "unavailable", role: "note" }, [
				react.createElement("span", { className: "cfg-dep-ico", key: "i" }, "!"),
				react.createElement("span", { className: "cfg-dep-line", key: "l" }, [
					react.createElement("b", { className: "cfg-dep-title", key: "t" }, missing ? "未安装横幅插件" : "横幅插件不可用"),
					react.createElement("span", { className: "cfg-dep-text", key: "x" }, missing ? " · 会话内通知卡暂不显示，推送与日志照常" : " · 会话内通知卡暂不显示，推送与日志照常（" + bannerReasonText(health) + "）")
				]),
				missing ? react.createElement("details", { className: "cfg-dep-more", key: "d" }, [
					react.createElement("summary", { className: "cfg-dep-summary", key: "s" }, "安装命令"),
					react.createElement("code", { className: "cfg-dep-code", key: "c" }, "dsh plugin add @ericality/dsh-notice-banner")
				]) : null
			]);
		}
		function depNotice() { return react.createElement(DepNotice); }

		/** 在卡片/页面前插入依赖告警（缺横幅时）；在位时原样。 */
		function withDepNotice(Comp) {
			return function WithDepNotice(props) { return [depNotice(), react.createElement(Comp, props)]; };
		}
		/* v0.12.20（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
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
			ctx.effect(function () { return ctx.locale.register(NS, { zh: dict, en: dict }); }, "ui-notify: settings card dictionaries");
			controller = createController(ctx.get("connection"));
			injectPageCss();
			ctx.effect(function () { return ctx.locale.register(PANEL_NS, { zh: Object.assign({}, dict, PANEL_DICT.zh), en: Object.assign({}, dict, PANEL_DICT.en) }); }, "ui-notify: panel dictionaries");
			var entryRuntime = createEntryRuntime(ctx, function (key) { try { return ctx.locale.bind(PANEL_NS)(key); } catch (e) { return key; } });
			var NotifyEntrySwitch = makeEntrySwitch(entryRuntime);
			var NotifyCardWrapped = makeSwitchWrap(withDepNotice(NotifyCard), NotifyEntrySwitch);
			var NotifyPageWrapped = makeSwitchWrap(withDepNotice(NotifyPage), NotifyEntrySwitch);
			syncSidebarEntry(ctx, entryRuntime, { id: PP_PANEL_ID, order: PP_PANEL_ORDER, ns: PANEL_NS, icon: NotifyPanelIcon, menuRow: makeEntryMenuRow(NotifyPanelIcon, ctx) });
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-notify", label: "通知", order: 30,
				get: function () { var st = entryRuntime.get(); return !!(st && st.ui && st.ui.sidebarEntry === true); },
				subscribe: function (cb) { return entryRuntime.subscribe(cb); },
				load: function () { return entryRuntime.refresh(); },
				set: function (on) { return entryRuntime.save({ sidebarEntry: on === true }); }
			});

			// 2026-12-28（0.13.0）详情页配置项下线：不再注册 plugins.bundle.config；左栏页与入口开关原分工不变。

			// v0.9.0: 左栏「通知」页（成对注册：main 的 key ≡ panellist 的 id）。
			// 槽不存在（旧宿主 / 无 layout）⇒ 静默降级：设置卡仍可用，不影响任何通知发送。
			try {
				ctx.slots.inject("main", function () {
					return ctx.slots.register({ name: "main", key: PP_PANEL_ID, inject: cardInjected }, NotifyPageWrapped);
				});
			} catch (e) { /* 左栏页不可用: 静默降级 */ }
			// panellist 注册改由 syncSidebarEntry 按 ui.sidebarEntry 运行期注册/注销（2026-11-27 插件统一优化）
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
