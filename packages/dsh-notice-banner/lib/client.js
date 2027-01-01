window.__ModuleLoader__.load({
	id: "@ericality/dsh-notice-banner",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		var React = require("react");

		/* ★0.11.68（2026-12-07，任务 #391）：**发布横幅链路可用性健康面** —— 兄弟插件此前只按
		   `__DSH_NOTICE_CLIENT_VER__`（装没装）决定走不走文字降级；装了但读通道坏（host-compat 端点丢失 /
		   store 缺 banner-kit / 服务未起）时卡片永不上屏、降级恒空。本版按真实取数结果发布
		   `window.__DSH_NOTICE_HEALTH__`（ok:true|false|null + reason + checks）并在变化时派发
		   `dsh-notice-health` 事件、暴露 `__DSH_NOTICE_HEALTH_REFETCH__()` 按需复探。
		   判据：服务端 degraded 立即判不可用；传输/形状失败连续 3 次才判；确证后每 15s 复探自动恢复。
		   服务端 `notice/list` 的 want 响应追加 `capability`（事件类型注册能力态），供健康面判 capability 降级。
		   ★0.11.65（2026-12-03，scroll-exact；用户口径「补滚只跟卡片出现绑定，用户自己动了就不补」）：
		   **把"补滚"收敛为"只补卡片顶出来的那一段"** —— 插件侧不再有"取数落地/尾锚增长"两种主动申报
		   （它们会让"用户上滚一点点 + 停 2s + 后续 store 落地"重新把位置拉回底）；只保留**卡挂载**与**卡高度增长**
		   两个来源，判断权全在中间件：中间件按"上一次滚动后的真实 slack ≤1px"决定补不补（host-compat 0.1.11），
		   插件侧 `intentGateMs`、preSlack 240 预过滤、自建阈值/时间窗全部删除。读者滚回底部由 scroll 监听自然恢复。
		   行为：卡片出现前读者在底 ⇒ 补一次；读者在卡片出现前后自己动过（哪怕 1px）⇒ 不补、不重试。
		   0.11.64（历史，2026-12-02，scroll 收敛）：**补滚权收回中间件 hostScroll（契约 §4.11）** —— 本插件 0.11.23 起
		   自建的整套底部补滚（overlay 留白 + mount/RO/复检 + 近底阈值 + 用户意图窗 + 直接写 scrollTop）整体退役，
		   与 0.11.19 之前"贴底交中间件"的原始设计合流。插件侧只保留：① 声明式底部空间（只维护自有 spacer）；
		   ② 唯一申报口 nbRequestFollow(reason)（卡挂载/卡高增长/取数落地/尾锚增长 ⇒ rAF×2 合并一次 ⇒
		   hostScroll.toBottom({intentGateMs:800,selfSend})）；滚不滚、能不能滚全由中间件 intentBottom 决定
		   （用户离底持续态 + 惯性突发合并 + selfSend，本插件不再自建判据）。0.11.63 的 240→25 与 away 态补丁
		   随之删除（其效果由中间件原生提供）。diagnostics: window.__DSH_NOTICE_BOTTOM__（mode:"seam"）。
		   0.11.63（历史，已被 0.11.64 取代）：**向上滑动总是被拽回底部修复** —— 取数落地补滚（store-landing）
		   设计口径本是「落地前贴底 ≤25」，0.11.24 起实现误用近底阈值 NB_NEAR_BOTTOM=240，且用户意图窗只有 2s：
		   用户上滑 100~240px 后停 2s，下一趟 store 落地就写 scrollTop=底（活跃回合 store 落地频繁 ⇒ 总是被拽回）。
		   修：① store-landing 两处阈值改 NB_STORE_AT_BOTTOM=25（真在底才补）；② 新增持续"用户已离开底部"态
		   NB_USER_AWAY（意图后按真实 slack 判定，离开期间所有 nudge 一律跳过，直到用户回到底部 slack≤24 或切会话）；
		   ③ 诊断键 userAway。resize/mount/room 补滚口的 240 阈值与 2s 窗保留，但同样受 away 态阻断。
		   0.11.62（2026-12-02，P4e-fix）：**队列卡展开任务/编辑框溢出 banner 修复** —— 0.11.46 的固定高度 H3=405
		   effect 依赖数组引用了在 effect 之后才 var 赋值的 queueTotalNow/historyCount（求值恒 undefined）⇒ 数据到达
		   不触发重跑 ⇒ 卡根被首帧 405px 锁死，展开单个任务/点「编辑」时手风琴内容与 textarea 溢出卡底（现场 bug）。
		   修：① effect 移到 pendingCount/historyCount/queueTotalNow 计算之后（依赖取真值，数据到达即重算高度）；
		   ② 固定高度条件加 expandedId===null（展开手风琴时一律自然高度）；③ 编辑 textarea 补 box-sizing:border-box
		   （原 content-box 使文字框右越界 +7px）。取数节奏 / 56px 折叠壳 / 家族配色均未动。
		   0.11.26（P3k）：**客户端版本**（交互卡底部标记与 window 诊断共用一处；只改版本号一处即可）。
		   0.11.25 的“新卡稳定门”已按仲裁口径整段移除（回到 0.11.24 渲染路径），版本标记能力保留。
		   0.11.27（P3l）：校准 QueuePanel 固定高度（92→120 / 380→408），见 QueuePanel 高度常量注释。
		   0.11.28（P3l2）：openPanel（队列列表态）骨架阶段按就绪高度渲染（短常量 +28），修 393→421 台阶。
		   0.11.29（P3m）：活动触发改“立即取数 + 短突发（+200/+500/+1000/+1800，最多 4 次）”，首帧不再等 400ms 去抖。
		   0.11.30（P3n）：队列面板去掉内层滚动（滚动统一交页面）+ 分页“再显示 20 条”+ 骨架自然高度 + ROOM 诊断。
		   0.11.31（P3o）：骨架可见化（主题自适应底色+1.2s pulse+“加载中…”）+ RENDER 重叠遥测 __DSH_NOTICE_OVERLAP__。
		   0.11.32（P3p）：overlap 改嵌进已白名单的 payload.bottom.overlap（顶层新键会被端点丢弃）；窗口直读同源保留。
		   0.11.34（P3r）：overlap 自限 ≤600B（bottom 约 260B ⇒ 合计 ≤900B），超长按 stack、host、pairs 顺序裁剪；
		   版本常量/卡底标记/window 版本统一 0.11.34。
		   0.11.35（P3s）：生产遥测实证两张卡回落同一 fallback 锚 ⇒ 渲染后 rect 相交时推进 marginTop（overlapNudge）；
		   队列卡全框架首帧（QUEUE_FRAME_H=419 占位 + 禁用态按钮）+ reload 队列缓存（5s）。
		   0.11.36（P3t）：QUEUE_FRAME_H=419 改作**整卡目标高度**（面板只填满剩余空间，数据到达 ±4 不跳）；
		   缓存同步进 useState 初值（首帧即完整面板）；__DSH_NOTICE_OVERLAP_CHECK__ 供 VM 注入后手触发护栏。
		   0.11.56（cost-kv，2026-11-28）：用户口述「这个卡片在手机上换行有问题 不好看」（/cost 卡子 agent 行金额逐字折行）——
		   ① renderKvRows：值是纯金额的 kv 行改两列（标签可换行、金额 nowrap 右对齐 600），非金额行逐字不变；
		   ② cost v2 卡头：去整行 nowrap；标题 flex:1 1 auto 可换行；trigger 去 maxWidth:42%+nowrap 随标题换行（旧写法 390/430 下溢出卡外 41–113px、箭头被推出卡外且关键信息被截断）。
		   真 Chromium 读数：319/359 金额折行 9/7→0 行、标签越界 +159/+119→0px、卡高 1272/1112→752/692px；680 宽与旧版逐项相等。
		   0.11.55（P4n）：用户口径“删掉横幅最上面那个按钮，只保留横幅展开后队列任务旁的二合一按钮；不要再看 20 条” ——
		   删除头部 22px 胶囊与 dsh-qbtn 收起/队列按钮；右侧箭头(▸/▾)为唯一折叠开关（折叠=56px 紧凑条、无展开按钮/facts/面板）；
		   展开面板按钮行 [刷新]+一个二合一（收起=默认3条 ⇄ 展开=23 条）；删除“再显示 20 条”分页入口。
		   0.11.54（P4m）：用户口径“收起后整张队列卡不要再显示（不要 56px 折叠条）；展开后卡片上队列旁的收起/展开二合一” ——
		   队列卡手动收起 ⇒ 只保留 22px 胶囊按钮（data-notice-q-toggle="collapsed"，文案“队列”），点击恢复整卡 405；
		   展开态头部只有一个切换（data-notice-q-toggle="expanded"，title“收起任务队列”）；面板与分页的 [展开][收起] 按钮删除。
		   会话级内存 Map 按 cardId 记录（刷新重置）。
		   0.11.53（P4l）：P4l 结论 —— 算法对但真实 turntail 路径 rootRef 无 DOM 锚 ⇒ closest 为 null ⇒ unknown/no-row，
		   且 TLDBG.fold 没写。修：兜底查询 document.querySelector('[data-chat-node-key$="turn-tail'+turnNo+'"]') 并缓存；
		   ref callback 挂载后强制重算；每次 compute 无条件写 TLDBG.fold（含 no-row/unknown/anchored）；queue:folded 记 skipped。
		   0.11.52（P4k）：P4k 真机给出 unknown 原因 —— turn-tail 尾号是**回合号**（9:turn-tail8 ⇒ 8），process 行
		   flowKey 里 202 是全局 anchor seq（两套编号）；改为**回合边界法**：turnNo=turn-tail(\d+)$；向前遍历
		   previousElementSibling ≤40，遇 turn-process<turnNo> 结尾即回合边界停止；收集有 [aria-expanded]/[data-step-process-body]
		   的候选；无边界 ⇒ unknown/no-boundary（fail-open）；folded=全部候选有隐藏体且无 aria-expanded=true；
		   折叠结果写入 __DSH_NOTICE_TLDBG__[turnNo].fold 供 VM 直读。
		   0.11.51（P4j）：折叠判定遥测落库 —— 所有 queue 卡（turntail+node 路径）判定快照最近 ≤3 条写进
		   RENDER 的 bottom.fold（每项 ≤80B：cardId前8/routed/turn/seq/state/reason/rowKey前24）；node 路径也尝试判定，
		   fail-open 但必记 reason；store.js bottom 白名单放行 fold（保留优先级最高）。
		   0.11.50（P4i）：P4i 实测 DOM —— turn-tail 行向上 6 层是整列 .EvIC1a_column（含全列 process body）⇒ 必 unknown；
		   改为**列内兄弟行**判定：row.parentElement 向前遍历 previousElementSibling（≤8，跳过 h=0），按
		   data-chat-node-key 尾号 seq 与候选 data-chat-flow-key 的 turn-tail<seq>/anchor-<seq> 匹配同回合；
		   folded = 命中行有 [data-step-process-body][hidden] 且无 [aria-expanded="true"]；尾号缺失/不匹配 fail-open。
		   0.11.49（P4h）：用户“任务折叠的时候不要显示队列，展开再显示” —— HistoryTurnTail 用 useTurnFolded(turnNo)
		   判定回合折叠（[data-step-process-body][hidden] / aria-expanded，fail-open unknown 不藏），folded 时只藏 queue 卡；
		   MutationObserver（150ms 节流）+ resize 重算，卸载清理；诊断 window.__DSH_NOTICE_FOLD__。
		   0.11.48（P4g）：用户“数据可以是加载中，不一定是要缓存数据，毕竟不是实时的不太好” —— 队列面板**不再用缓存
		   数据当最终渲染**：首帧即使 QUEUE_CACHE 命中也不渲染旧数据，显示“加载中…”并立即发新请求，新数据回来再替换；
		   卡壳（头/facts/加载中骨架）首帧即渲染，H3=405 高度不变。
		   0.11.47（P4f）：用户“queue 还是有点延迟”（已定位链路延迟非性能）—— notice/banner 事件到达即触发取数
		   （1 秒内合并、已有突发在排只 merged）；轮询 2000→1500ms；命令活动突发 [0,80,200,450]；
		   诊断 window.__DSH_NOTICE_LAT__；不改 store/index/taskqueue。
		   0.11.45（P4c）：用户反馈“卡片太高/空白多、出现太慢” —— 彻底去掉展开态固定高度（QUEUE_PANEL_H 删除，
		   面板/骨架按内容自然高度，骨架 3 行占位行高与真实行一致）；取数突发改 [0,100,300,700]ms + 轮询 2000ms；
		   卡片壳（头/facts/骨架）随 store 条目当帧渲染，不等队列数据。
		   0.11.44（P4b）：**队列取数改模块级单例 store**（不绑定组件生命周期）—— 0.11.43 的 alive/代际守卫把结果静默丢弃
		   （fetchStart=1、fetchOk/fetchFail 全空、29 卡全骨架）：单飞结果无条件写 QUEUE_STORE 缓存 + notify 所有订阅者；
		   fetchFail 时所有无数据面板显示错误态；诊断计数在缓存写入成功/失败时都更新。
		   0.11.43（P3z-fix）：**紧急回归修** —— 0.11.42 在 QueuePanel 内裸用 `panelOpen`（该变量只在卡外层组件定义）⇒
		   QueuePanel 渲染时 ReferenceError，React 卡片树整体崩溃 ⇒ “卡片一个都出不来”（生产已回滚 0.11.41）。
		   修法：openPanel 由卡渲染处经 props 传入 QueuePanel（openPanelMode），effect 依赖用布尔值。
		   0.11.42（P3z）：用户验收两点 —— ① 骨架高度=就绪高度（固定 QUEUE_PANEL_H 常量，数据到达不跳）；
		   ② 重开 PWA 卡“加载中”：!data 时每 2s 自动重拉（最多 3 次）、收起→展开立即重拉、alive/generation 防旧 promise 覆盖、
		   缓存优先渲染。版本 0.11.42。
		   0.11.41（P3y）：修**僵尸骨架卡**（fetch 未回/未发出 ⇒ 骨架无限挂）—— QueuePanel 挂载无条件取数、单飞 + 3s 超时
		   （失败 1.5s 重试一次）、再失败显示“队列加载失败 · 点击重试”错误态；诊断 window.__DSH_NOTICE_QUEUE_DIAG__。
		   0.11.40（P3x）：折叠态 queue 卡不再套 419（折叠壳 height:56 !important 与 inline minHeight:419 打架 ⇒ 大空卡）——
		   卡根 minHeight/flex、面板 flex:1、骨架占位**只在展开态 + queue + panelOpen** 生效；折叠态回折叠壳 56px。
		   0.11.39（P3w）：生产实证 node 轨两条宿主行本身叠 84px（不是同栈兄弟）；兜底去重叠改**相邻卡对推进 wrapper marginTop**：
		   need=(a.top+a.height+8)−b.top、持久 Map 重放、同一对只推一次、≤5 轮/2s 收敛、data-notice-overlap-push 标记。
		   0.11.38（P3v）：**结构修复** —— turntail/shared-parent 同父多卡改输出单个 data-notice-stack 纵向栈容器
		   （flex column gap8），不再多个独立 sibling；护栏 marginTop 持久化（重渲染不丢）；queue 卡根 border-box；
		   缓存命中诊断无条件写（no-cache/sid-mismatch/expired）。
		   0.11.37（P3u）：版本标记改绝对定位（不占流高度 ⇒ 整卡首帧=就绪=419±4）；缓存命中诊断
		   __DSH_NOTICE_QUEUE_CACHE_HIT__（sid 不匹配/过期/空）；护栏全量按 top 排序邻卡 ±2 扫描、CHECK 返 enforce 前快照。
		   ★0.13.0（2026-12-22，方案 B · 遗留 307）：**条幅类型注册消费 + pinned 置顶表面** ——
		   · 类型表由服务端 `notice/list` 的 `want.types` 回包下发（`res.types`）；客户端在 applyStoreEntries 之前
		     `nbSetTypes` 存入模块态；卡片配色/图标/徽章/浅色底/`data-notice-palette` 改由 descriptor 派生。
		   · `restart` 族（含 `kind=install` 变体）`surface:"pinned"`，`lifecycle.mode:"active"`：
		     活跃卡脱离会话流由 `PinnedLayer`（`shell.overlay`）置顶渲染；终态（resumed/cancelled/timedout/invalid/
		     done/failed）立即隐藏；`error` 按用户裁定例外保留（RestartPanel pinned 下核对服务端 last 自洁）。
		   · 路由剔除：`applyStoreEntries` 把 pinned 条目从 `storeState.keys` 折出到 `pinnedKeys`（`byKey`/`entries`
		     仍全量），锚点对齐/回合桶/历史尾锚都不再渲染它们 ⇒ 不双卡；`odDeclaredRebuild` 只吃 flow 条目。
		   · 兼容回落：`NB_TYPES === null`（旧服务端 / 回退位 `dsh-notice-legacy-render=1` 不请求 types）⇒
		     全部旧行为（旧硬编码 PALETTE/ICONS/BADGES、无 pinned、无 `data-notice-palette`、浅色降级用 inline bg）；
		     旧卡无 `family` ⇒ 按 `kind` 找族回落；`dsh-notice-legacy-render=1` 回退位**保持旧请求形状**（不带 want）。
		   · `install` 按用户裁定不新增色板/图标变体：variant 仅 label+renderer，palette/icon 继承认 `restart` 族。 */
		var NB_CLIENT_VER = "0.15.0";
		try { if (typeof window !== "undefined") window.__DSH_NOTICE_CLIENT_VER__ = NB_CLIENT_VER; } catch (eNBV) { /* 无 window ⇒ 只留模块态 */ }
		/** 2026-12-08（重启卡选项线）：服务端版本（`notice/list` 的 `want.version` 回包 `serverVersion`）。
		 *  与 NB_CLIENT_VER 不一致 ⇒ 页面跑的是旧客户端 bundle（浏览器缓存/未刷新）⇒ 重启卡面板内提示刷新。
		 *  旧客户端（≤0.11.82）不认识新相位，由 dsh-graceful-restart 的服务端兼容别名兜底（可读 + 刷新提示）。 */
		var NB_SERVER_VER = "";
		function nbServerVerCapture(v) {
			try {
				var sv = v && typeof v.serverVersion === "string" ? v.serverVersion : "";
				if (!sv) return;
				NB_SERVER_VER = sv;
				try { if (typeof window !== "undefined") window.__DSH_NOTICE_SERVER_VER__ = sv; } catch (eSV) { /* 非浏览器 ⇒ 只留模块态 */ }
			} catch (eSV2) { /* 版本面绝不影响渲染 */ }
		}

		// =====================================================================
		// DSH 通知横幅 (dsh-notice-banner)
		//
		// 渲染服务端注入的 notice/banner 会话事件 (由 dsh-notify / dsh-cost-guard
		// / dsh-taskqueue / dsh-balance append, 非 surface 事件 → 不进入模型历史):
		//   { kind, title, lines, stats, kv, metaText, advice, time, ... }
		// 家族色板 (同家族同色同款, v0.3.0 起):
		//   费用提醒(kind=cost)    → 琥珀 💰  dsh-cost-guard
		//   任务完成(kind=notify)  → 绿色 ✅  dsh-notify
		//   队列入队(kind=queue)   → 蓝色 📋  dsh-taskqueue
		//   余额费用(kind=balance) → 紫色 💳  dsh-balance (/balance /balance-detail /cost)
		//   错误提示(kind=error)   → 红色 ⚠️  各命令失败/无数据
		//   会话账本(kind=ledger)  → 青绿 🧾  dsh-cost-ledger (v0.6.0)
		//   多会话费用(kind=costs) → 天蓝 📊  dsh-sessions-cost (/sessions-cost, v0.6.2 起; v0.8.0 玫红→天蓝)
		//   适配状态(kind=compat)  → 琥珀 🧩 / 红 ⛔  @ericality/dsh-host-compat (v0.11.4, 阶段 1 · B1;
		//     两档 severity: degraded=复用 cost 琥珀 / blocked=复用 error 红; payload 见契约 §8)
		// balance 家族额外渲染 stats 统计格 + kv 键值行 (结构化运算结果)。
		//
		// v0.11.0 (期乙, 2026-09-06): 多 agent 树聚合 GUI —
		//   · ledger 卡展开态新增可折叠「委托树」区 (LedgerTree, 历史区上方, 仿 LedgerHistory 交互):
		//     经 /cost-ledger RPC history { sessionId, includeDescendants:true } 实时拉取 (零 token),
		//     行级明细 = 服务端 subtree.rows (label/短sid/¥/占子树%, 分支合计, 孙行二级 dim「计入父行」),
		//     客户端零计算; RPC 失败/无 subtree → 区块不渲染 (旧服务端兼容)
		//   · costs 卡树形分组渲染 (SessionTreeList): 父会话行展开 = 自身明细 + 缩进子树折叠块
		//     (子 agent 徽标 + 标题 + 短 sid + 金额, 子行可再展开自身明细, 递归孙行);
		//     数据 = /sessions-cost 服务端 sessions[] 附 treeGroup/windowTreeTotal; 无 → 平铺不变
		//   样式 = 家族变量体系 + 「子 agent」徽标青绿深浅两态 (--dsh-ct-*, 不新增家族色), 见预览 A2/costsTree
		//
		// v0.11.1 (⑭, 2026-09-06): ledger 折叠行 = 「含树合计」+ 差值 + 精简 (用户实测确认样式A) —
		//   · 折叠态去副题小字 (会话id/档位/命中率, 展开态恢复);
		//   · 主数字 = 第1格本会话合计 + 第4格「含子 agent」子树合计 (账本口径, 不双计), 有树套淡青绿
		//     胶囊底 (无文字标识, --dsh-lk-* 深浅两态), 无子会话 = 仅本会话合计 (无胶囊, 观感同旧);
		//   · 差值 = 第2格「本回合」较上次 (自身口径, 次级色弱化); 数据 = payload stats 已含, 服务端零改动,
		//     解析失败降级叶子形态。预览: public/banner-styles.html 区块 6d / 变更点⑭
		//
		// v0.6.0: ledger 会话账本家族 — 回合结束自动记账, 每回合一张新卡
		// (独立 context ledger-<seq>, 不替换), 默认折叠 (折叠行 = 合计+差值);
		// 展开时经 /cost-ledger RPC 实时拉取共享账本 (零 token), 任何旧卡片
		// 点开都与最新卡片一致; 历史区默认 3 条 + 展开全部。
		//
		// v0.4.0: kind=queue 横幅新增"队列"按钮 → 内嵌可编辑任务队列面板
		// (QueuePanel): 经 ctx.connection.rpc 调服务端 /queue RPC 通道 (dsh-taskqueue
		// v0.4.0, 零 token) 实时拉列表, 排队任务可 编辑(textarea)/保存/取消/立即派发,
		// 已派发/已取消只读 —— "派发前可编辑, 下发了一切方休"。
		//
		// v0.5.0: 面板改手风琴卡片式 —— 默认只露约 3 行 (120px，0.11.27 起), 点任务行展开该任务
		// 完整卡片 (完整内容+全部控件, 每次一条), 面板可整体放大滚动; 状态色
		// 排队中=蓝 / 已派发=绿 / 已取消=琥珀橙; 已派发/已取消弱化+划线只读。
		//
		// v0.5.2: 编辑锁 —— startEdit 经 RPC editstart 锁定任务 (防低谷自动派发把
		// 正在编辑的任务发出去), 保存(服务端释放)/取消编辑/组件卸载 editend 释放;
		// 锁定任务行显示"✎ 编辑中"标记; 服务端对同会话后续任务同样暂停派发。
		//
		// v0.6.1 (已回退): 曾尝试给横幅叠加主题底色 + 投影以适配浅色壁纸, 后因
		// 消息列加高斯模糊 liquid 图层 (dsh-bg-image v5.5) 从根上解决文字可读性,
		// 横幅恢复原版纯 liquid 渐变样式 (无底色层/无投影/边框原档)。
		//
		// v0.8.0 (液态玻璃 v2, 2026-08-27): 全家族配色按"液态玻璃 v2"方案定稿 —
		//   · costs 玫红 #ec4899 → 天蓝 #0ea5e9 (soft #38bdf8, 与 queue 蓝区分)
		//   · balance soft #c4b5fd→#8b5cf6, ledger soft #5eead4→#0d9488 (浅色主题对比度)
		//   · 边框家族色 50%→25% alpha (玻璃感), 圆角 10→12, 内边距 10px 14px→12px 16px
		//   · 玻璃拟态: backdrop-filter blur(12px) + 柔和投影 (hover 加深)
		//   · 浅色主题 (body:not([data-ds-dark-theme])): 横幅白色渐变 + data-family 家族顶部着色
		//   · 已取消状态标签改灰色系; 折叠关键值/面板金额/模式 strong 改家族色 (统计格 strong 仍主题蓝)
		//   · 按钮引入 primary(蓝)/success(绿)/danger(红) 变体
		//   · 实现: 内联样式保持深色液态渐变; 注入 INJECTED_CSS (style 元素) 承载
		//     主题翻转/CSS 变量/hover/浅色家族着色 (client bundle 磁盘直读, 强刷生效)
		// =====================================================================

		var PALETTE = {
			cost: {
				accent: "#ff8964",
				accentSoft: "#ff622c",
				bg: "linear-gradient(180deg, rgba(255,137,100,0.15), rgba(255,137,100,0.05))",
				border: "rgba(255,137,100,0.25)",
				badgeText: "#241a02",
				body: "var(--dsw-alias-label-primary, #e8d9b8)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			notify: {
				accent: "#0cc27a",
				accentSoft: "#02aa6b",
				bg: "linear-gradient(180deg, rgba(12,194,122,0.15), rgba(12,194,122,0.05))",
				border: "rgba(12,194,122,0.25)",
				badgeText: "#0c1f14",
				body: "var(--dsw-alias-label-primary, #d9f0e2)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			queue: {
				accent: "#03b8e3",
				accentSoft: "#00a2c7",
				bg: "linear-gradient(180deg, rgba(3,184,227,0.15), rgba(3,184,227,0.05))",
				border: "rgba(3,184,227,0.25)",
				badgeText: "#0d1a33",
				body: "var(--dsw-alias-label-primary, #dbe6f7)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			balance: {
				accent: "#f89002",
				accentSoft: "#db7e02",
				bg: "linear-gradient(180deg, rgba(248,144,2,0.15), rgba(248,144,2,0.05))",
				border: "rgba(248,144,2,0.25)",
				badgeText: "#1b1033",
				body: "var(--dsw-alias-label-primary, #e9e0fb)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			error: {
				accent: "#ef4444",
				accentSoft: "#f87171",
				bg: "linear-gradient(180deg, rgba(239,68,68,0.15), rgba(239,68,68,0.05))",
				border: "rgba(239,68,68,0.25)",
				badgeText: "#2a0a0a",
				body: "var(--dsw-alias-label-primary, #f3d3d3)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			ledger: {
				accent: "#a99eff",
				accentSoft: "#9683fe",
				bg: "linear-gradient(180deg, rgba(169,158,255,0.15), rgba(169,158,255,0.05))",
				border: "rgba(169,158,255,0.25)",
				badgeText: "#052e2b",
				body: "var(--dsw-alias-label-primary, #d6efe9)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			costs: {
				accent: "#d2a306",
				accentSoft: "#b88f06",
				bg: "linear-gradient(180deg, rgba(210,163,6,0.15), rgba(210,163,6,0.05))",
				border: "rgba(210,163,6,0.25)",
				badgeText: "#082f49",
				body: "var(--dsw-alias-label-primary, #d9ecf7)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			// v0.8.1: 状态迷你行 (kind=status, cost-guard "费用计算中…" 气泡) — 仿 think/bash 灰色小字, 无卡片样式
			status: {
				accent: "#9aa3b2",
				accentSoft: "#aab3c0",
				bg: "transparent",
				border: "transparent",
				badgeText: "#ffffff",
				body: "var(--dsw-alias-label-tertiary, #9aa3b2)",
				meta: "var(--dsw-alias-label-tertiary, #9aa3b2)"
			},
			// v0.9.0: 优雅重启 (kind=restart, dsh-graceful-restart) — 靛蓝家族, 内嵌状态+确认/取消按钮面板 (经 /graceful-restart RPC, 零 token)
			restart: {
				accent: "#db88ff",
				accentSoft: "#d264ff",
				bg: "linear-gradient(180deg, rgba(219,136,255,0.15), rgba(219,136,255,0.05))",
				border: "rgba(219,136,255,0.25)",
				badgeText: "#14102e",
				body: "var(--dsw-alias-label-primary, #e4e2f7)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			// v0.11.4 (2026-09-13, 插件共享底座 阶段 1 · B1): 适配状态 (kind=compat, @ericality/dsh-host-compat)
			//   契约 §8 两档 severity 各一套家族色 —— **零新增色值**: degraded 直接复用 cost 家族琥珀
			//   (#f59e0b/#f7ad31), blocked 直接复用 error 家族红 (#ef4444/#f87171), 徽标文字同这两家。
			compatDegraded: {
				accent: "#f59e0b",
				accentSoft: "#f7ad31",
				bg: "linear-gradient(180deg, rgba(245,158,11,0.15), rgba(245,158,11,0.05))",
				border: "rgba(245,158,11,0.25)",
				badgeText: "#241a02",
				body: "var(--dsw-alias-label-primary, #e8d9b8)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			},
			compatBlocked: {
				accent: "#ef4444",
				accentSoft: "#f87171",
				bg: "linear-gradient(180deg, rgba(239,68,68,0.15), rgba(239,68,68,0.05))",
				border: "rgba(239,68,68,0.25)",
				badgeText: "#2a0a0a",
				body: "var(--dsw-alias-label-primary, #f3d3d3)",
				meta: "var(--dsw-alias-label-secondary, #9aa3b2)"
			}
		};

		/** 家族图标 (emoji, 与家族色板一一对应); compat 按 severity 细分 (degraded 🧩 / blocked ⛔, 用户 D5 裁定) */
		var ICONS = { cost: "💰", notify: "✅", queue: "📋", balance: "💳", error: "⚠️", ledger: "🧾", costs: "📊", restart: "🔄", compat: "🧩" };

		/** 家族徽章文字; balance 按 mode 细分 (overview=余额 / detail=余额明细 / session=会话费用 / stats=参数统计 / test=计算验证); status=状态 (迷你行不显示徽章); restart=优雅重启; compat=适配状态 (两档同徽标, 用户 D5 裁定) */
		var BADGES = { cost: "费用提醒", notify: "任务完成", queue: "任务队列", balance: "余额", error: "错误", ledger: "会话账本", costs: "多会话费用", status: "状态", restart: "优雅重启", compat: "适配状态" };

		/* ═══ ★0.13.0（2026-12-22，方案 B · 遗留 307）：**条幅类型注册表消费** ═══════════════════════════════
		 *  真源 = banner-kit `listBannerTypes()`，由服务端 `notice/list` 的 `want.types` 回包下发为 `res.types`；
		 *  客户端在 `applyStoreEntries` 之前 `nbSetTypes(v.types)` 存入 `NB_TYPES`。
		 *  · `NB_TYPES === null`（旧服务端 / 回退位不请求 types）⇒ 所有 descriptor 路径返回 null，
		 *    渲染回落到本文件既有的 `PALETTE`/`ICONS`/`BADGES` 旧表与旧行为（flow、无 pinned、无 palette 属性、浅色 inline bg）。
		 *  · 有注册表时：`nbTypeOfEntry(entry)` 返回 `{type,variant,palette,paletteKey,label,icon,renderer,surface,lifecycle}`；
		 *    variant 覆盖 label/icon/renderer/palette/surface/lifecycle；palette = variant.palette || type.palette；
		 *    paletteKey = `<family>:<kind>`（variant）/ `compat:<degraded|blocked>` / `<family>`。
		 *    按用户 2026-12-22 裁定：install 不新增色板/图标变体（variant 只给 label+renderer）⇒ palette/icon 继承 restart 族。
		 *  · `nbTypesCss` 按 descriptor 生成浅色主题 `data-notice-palette` 规则（替代 INJECTED_CSS 里逐族 data-family 硬编码，
		 *    后者已删）；`syncTypesCss()` 幂等维护 `<style id="dsh-notice-banner-types-css">`；NB_TYPES null 时移除该 style。
		 *  · pinned：`nbPinnedEntry(e)` = descriptor 存在且 surface==="pinned"；`nbPinnedActive(e)` = pinned 且
		 *    lifecycle.mode!=="active" 或 相位（panelPhase||phase）不在 terminalPhases。终态过滤同时适用于 flow 渲染器
		 *    （pinned 条目已从 keys 折出，仅 PinnedLayer 消费）。 */
		var NB_TYPES = null;
		var NB_TYPES_STYLE_ID = "dsh-notice-banner-types-css";
		/** 浅色底值最小转义（值来自注册表 palette.lightBg；只防破坏规则块的分号/花括号/换行/双引号）。 */
		function nbCssVal(v) {
			return String(v == null ? "" : v).replace(/[;{}\r\n]/g, "").replace(/"/g, "'");
		}
		/** 按注册表生成浅色主题规则（`data-notice-palette`）；NB_TYPES 为 null ⇒ 返回 ""（旧服务端不生成）。 */
		function nbTypesCss(list) {
			try {
				if (!Array.isArray(NB_TYPES)) return "";
				var arr = Array.isArray(list) ? list : NB_TYPES;
				if (!arr.length) return "";
				var out = [], seen = {};
				var addRule = function (key, lightBg) {
					if (!key || typeof lightBg !== "string" || !lightBg || lightBg === "transparent") return;
					if (seen[key]) return;
					seen[key] = 1;
					out.push("body:not([data-ds-dark-theme]) .dsh-banner[data-notice-palette=\"" + String(key).replace(/["\\]/g, "") + "\"]{background:" + nbCssVal(lightBg) + " !important}");
				};
				for (var i = 0; i < arr.length; i++) {
					var def = arr[i];
					if (!def || typeof def !== "object") continue;
					var family = String(def.family || "");
					if (!family) continue;
					var basePal = def.palette && typeof def.palette === "object" ? def.palette : {};
					addRule(family, basePal.lightBg);
					// compat 两档 severity：paletteKey = family:degraded|blocked（与 nbTypeOfEntry 同源口径）
					if (def.severityPalettes && typeof def.severityPalettes === "object") {
						var sevKeys = Object.keys(def.severityPalettes).sort();
						for (var si = 0; si < sevKeys.length; si++) {
							var sp = def.severityPalettes[sevKeys[si]];
							if (sp && typeof sp === "object") addRule(family + ":" + sevKeys[si], sp.lightBg);
						}
					}
					// variants（如 restart:install）：有自有 palette 用自有 lightBg，否则继承 type.palette
					if (def.variants && typeof def.variants === "object") {
						var vk = Object.keys(def.variants).sort();
						for (var vi = 0; vi < vk.length; vi++) {
							var vd = def.variants[vk[vi]];
							if (!vd || typeof vd !== "object") continue;
							var vp = vd.palette && typeof vd.palette === "object" ? vd.palette : basePal;
							addRule(family + ":" + vk[vi], vp.lightBg);
						}
					}
				}
				return out.join("");
			} catch (e) { return ""; }
		}
		/** 幂等同步 `<style id="dsh-notice-banner-types-css">`（NB_TYPES null ⇒ 移除；失败不抛）。 */
		function syncTypesCss() {
			try {
				if (typeof document === "undefined") return false;
				var old = typeof document.getElementById === "function" ? document.getElementById(NB_TYPES_STYLE_ID) : null;
				var css = nbTypesCss();
				if (!css) {
					if (old && old.parentNode) old.parentNode.removeChild(old);
					else if (old && typeof old.remove === "function") old.remove();
					return false;
				}
				if (old) {
					if (old.textContent !== css) old.textContent = css;
					return true;
				}
				var st = document.createElement("style");
				st.id = NB_TYPES_STYLE_ID;
				st.textContent = css;
				(document.head || document.documentElement).appendChild(st);
				return true;
			} catch (e) { return false; }
		}
		/** 收取类型注册表（仅接受数组；null/undefined ⇒ 清空回落旧表；其它值忽略；收到即存并同步 CSS）。 */
		function nbSetTypes(list) {
			if (Array.isArray(list)) NB_TYPES = list;
			else if (list === null || list === undefined) NB_TYPES = null;
			else return NB_TYPES;
			try { syncTypesCss(); } catch (e) { /* 样式同步失败不影响数据面 */ }
			return NB_TYPES;
		}
		/** 条目 ⇒ descriptor（NB_TYPES null 或无匹配族 ⇒ null，调用方回落旧表）。 */
		function nbTypeOfEntry(entry) {
			try {
				if (!Array.isArray(NB_TYPES) || !entry || typeof entry !== "object") return null;
				var kind = String(entry.kind || "");
				var fam = String(entry.family || entry.kind || "");
				if (!fam) return null;
				var type = null, i;
				for (i = 0; i < NB_TYPES.length; i++) {
					var d = NB_TYPES[i];
					if (d && String(d.family || "") === fam) { type = d; break; }
				}
				// 旧卡无 family / install 变体缺 family：按 kind 找带该 variant 的族（不猜未知 kind）
				if (!type && !entry.family && kind) {
					for (i = 0; i < NB_TYPES.length; i++) {
						var d2 = NB_TYPES[i];
						if (d2 && d2.variants && typeof d2.variants === "object" && Object.prototype.hasOwnProperty.call(d2.variants, kind)) { type = d2; fam = String(d2.family || fam); break; }
					}
				}
				if (!type) return null;
				var variant = (type.variants && kind && Object.prototype.hasOwnProperty.call(type.variants, kind)) ? type.variants[kind] : null;
				var sev = String(entry.severity || "");
				var compatSev = sev === "blocked" ? "blocked" : "degraded";
				var paletteKey;
				if (variant) paletteKey = fam + ":" + kind;
				else if (fam === "compat") paletteKey = "compat:" + compatSev;
				else paletteKey = fam;
				var palette = null;
				if (variant && variant.palette && typeof variant.palette === "object") palette = variant.palette;
				else if (fam === "compat" && type.severityPalettes && type.severityPalettes[compatSev]) palette = type.severityPalettes[compatSev];
				else palette = type.palette || null;
				if (!palette && type.severityPalettes) palette = type.severityPalettes.degraded || null;
				if (!palette) palette = {};
				var icon = (variant && variant.icon) || null;
				if (!icon && fam === "compat" && type.severityIcons && type.severityIcons[compatSev]) icon = type.severityIcons[compatSev];
				if (!icon) icon = type.icon || "";
				var label = (variant && variant.label) || type.label || kind || fam;
				var renderer = (variant && variant.renderer) || type.renderer || kind || fam;
				var surface = (variant && variant.surface) || type.surface || "flow";
				var lifecycle = (variant && variant.lifecycle) || type.lifecycle || { mode: "normal" };
				return { type: type, variant: variant, family: fam, kind: kind, palette: palette, paletteKey: paletteKey, label: label, icon: icon, renderer: renderer, surface: surface, lifecycle: lifecycle };
			} catch (e) { return null; }
		}
		function nbPinnedEntry(e) {
			try { var d = nbTypeOfEntry(e); return !!(d && d.surface === "pinned"); } catch (err) { return false; }
		}
		/** pinned 生命周期：lifecycle.mode!=="active" ⇒ 恒挂；否则相位（panelPhase||phase）命中 terminalPhases 即不挂。 */
		function nbPinnedActive(e) {
			try {
				if (!nbPinnedEntry(e)) return false;
				var d = nbTypeOfEntry(e);
				var lc = d && d.lifecycle ? d.lifecycle : null;
				if (!lc || lc.mode !== "active") return true;
				var ph = String((e && (e.panelPhase || e.phase)) || "");
				var tp = Array.isArray(lc.terminalPhases) ? lc.terminalPhases : [];
				return tp.indexOf(ph) < 0;
			} catch (err) { return false; }
		}
		/** 路由剔除（纯函数，不改入参）：keys 拆为 flowKeys / pinnedKeys；byKey 保留全量。 */
		function nbFilterFlowKeys(byKey, keys) {
			var flowKeys = [], pinnedKeys = [];
			try {
				var arr = Array.isArray(keys) ? keys : [];
				var map = byKey && typeof byKey === "object" ? byKey : {};
				for (var i = 0; i < arr.length; i++) {
					var k = arr[i];
					var e = Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null;
					if (nbPinnedEntry(e)) pinnedKeys.push(k);
					else flowKeys.push(k);
				}
			} catch (e) { return { flowKeys: Array.isArray(keys) ? keys.slice() : [], pinnedKeys: [] }; }
			return { flowKeys: flowKeys, pinnedKeys: pinnedKeys };
		}
		/** pinned 失效隐藏面（key = cardId || scheduleId）：面板探测到 stale 写入 ⇒ PinnedLayer 过滤掉；
		 *  切会话清空（`nbResetPinnedStale`），避免跨会话残留。 */
		var NB_PINNED_STALE = {};
		function nbPinnedMarkStale(key) {
			var k = String(key == null ? "" : key);
			if (!k) return false;
			NB_PINNED_STALE[k] = 1;
			try { notifyStore(); } catch (e) { /* 通知失败不影响写入 */ }
			return true;
		}
		function nbPinnedIsStale(key) { return !!(key && Object.prototype.hasOwnProperty.call(NB_PINNED_STALE, String(key))); }
		function nbResetPinnedStale() {
			try { for (var k in NB_PINNED_STALE) { if (Object.prototype.hasOwnProperty.call(NB_PINNED_STALE, k)) delete NB_PINNED_STALE[k]; } } catch (e) { /* 忽略 */ }
		}
		/** 条目是否已标记失效（cardId / scheduleId / store key 任一命中）。 */
		function nbPinnedEntryStale(entry, storeKey) {
			try {
				if (!entry || typeof entry !== "object") return false;
				if (entry.cardId && nbPinnedIsStale(entry.cardId)) return true;
				if (entry.scheduleId && nbPinnedIsStale(entry.scheduleId)) return true;
				if (storeKey && nbPinnedIsStale(storeKey)) return true;
			} catch (e) { /* 忽略 */ }
			return false;
		}

		/**
		 * ★ W10j 0.11.8：ledger 卡显示兼容映射（**display-only，不改 payload / 历史卡数据**）。
		 *   背景：cost-ledger 0.3.4-0.3.7 把旧标签（合计预估/本回合/计算次数/含子 agent）改成
		 *   「合计预估（团队）/本会话明细/本回合（本会话）/团队成员」，0.11.7 客户端折叠行只认「含子 agent」
		 *   ⇒ 无胶囊，且差值回退 stats[1]（本会话明细）误显示。此处把本期新标签**还原为旧展示行**：
		 *   · 折叠行：主数字=团队总量（stats[0]=合计预估），有树套胶囊；差值取「本回合（本会话）」；
		 *   · 展开行序（旧）：合计预估 / 本回合 / 计算次数 / 含子 agent（树合计=团队总量-本会话明细，不双计）；
		 *     「团队成员提醒」属 0.3.4 起新增格、旧卡没有 ⇒ **不映射**，保证展开严格为旧卡 4 行；
		 *   · 团队/明细/次数取不到 ⇒ 如实缺失不伪造（旧叶子形态）；
		 *   · 0.3.8 与 ≤0.3.3 的旧格式（含「含子 agent」标签）与其它家族**一律不映射**，行为逐字不变。
		 * 返回 {stats, ...} 供渲染层使用；原始 banner.stats 永不修改。
		 */
		// [W10j-COMPAT-BEGIN]
		function ledgerMoneyNum(text) {
			if (typeof text === "number" && isFinite(text)) return text;
			var m = String(text == null ? "" : text).replace(/,/g, "").match(/([0-9]+(?:\.[0-9]+)?)/);
			return m ? parseFloat(m[1]) : NaN;
		}
		function ledgerYuan(n) { return "¥" + (Math.round(n * 100) / 100).toFixed(2); }
		function ledgerStatByLabel(stats, label) {
			for (var i = 0; i < stats.length; i++) {
				var st = stats[i];
				if (st && typeof st === "object" && typeof st.label === "string" && st.label === label) return st;
			}
			return null;
		}
		function ledgerLegacyTeamCompat(stats) {
			try {
				if (!Array.isArray(stats) || stats.length === 0) return null;
				// 旧格式哨兵：0.3.8 与 ≤0.3.3 都带「含子 agent」统计格 ⇒ 不映射（逐字不变）
				if (ledgerStatByLabel(stats, "含子 agent")) return null;
				var ownStat = ledgerStatByLabel(stats, "本会话明细") || ledgerStatByLabel(stats, "合计预估（本会话）");
				var teamStat = ledgerStatByLabel(stats, "合计预估（团队）");
				var memberStat = ledgerStatByLabel(stats, "团队成员");
				var deltaStat = ledgerStatByLabel(stats, "本回合（本会话）") || ledgerStatByLabel(stats, "本回合");
				var calcStat = ledgerStatByLabel(stats, "计算次数");
				if (!ownStat && !teamStat && !memberStat) return null; // 无任何本期新标签 ⇒ 不是 0.3.4-0.3.7 形态
				var own = ownStat ? ledgerMoneyNum(ownStat.value) : NaN;
				var team = teamStat ? ledgerMoneyNum(teamStat.value) : NaN;
				var count = "";
				if (teamStat && typeof teamStat.note === "string") {
					var nm = teamStat.note.match(/([0-9]+)\s*个团队成员/);
					if (nm) count = nm[1];
				}
				if (memberStat) {
					var mv = String(memberStat.value == null ? "" : memberStat.value);
					if (!count) { var mc = mv.match(/([0-9]+)\s*个/); if (mc) count = mc[1]; }
					if (!isFinite(team)) { var mt = mv.match(/团队累计\s*[+＋]?\s*¥?\s*([0-9,]+(?:\.[0-9]+)?)/); if (mt) team = parseFloat(String(mt[1]).replace(/,/g, "")); }
				}
				var tree = NaN;
				if (isFinite(own) && isFinite(team) && team - own > 0.004) tree = team - own;
				var out = [];
				if (isFinite(own)) out.push({ label: "合计预估", value: ledgerYuan(own), strong: true, note: "本会话累计" });
				else if (isFinite(team)) out.push({ label: "合计预估", value: ledgerYuan(team), strong: true, note: "团队口径（本会话明细缺失）" });
				if (deltaStat && deltaStat.value != null && String(deltaStat.value) !== "") {
					var dnote = typeof deltaStat.note === "string" ? deltaStat.note.replace(/^本会话口径\s*·?\s*/, "") : "";
					out.push({ label: "本回合", value: String(deltaStat.value), note: dnote });
				}
				if (calcStat) out.push({ label: "计算次数", value: String(calcStat.value == null ? "" : calcStat.value), note: calcStat.note || "每回合自动" });
				if (isFinite(tree)) out.push({ label: "含子 agent", value: (count || "N") + " 个 · 树合计 +" + ledgerYuan(tree), note: "账本口径 · 截至当前已结算" });
				if (out.length === 0) return null;
				return { stats: out, legacyNewLabel: true, own: isFinite(own) ? own : null, team: isFinite(team) ? team : null, tree: isFinite(tree) ? tree : null, count: count || null };
			} catch (e) { return null; }
		}
		// [W10j-COMPAT-END]

		/**
		 * v0.8.0 液态玻璃 v2: 注入的样式 (style 元素, 幂等)。
		 * 主题判定: 深色 = body[data-ds-dark-theme] 存在; 浅色 = body:not([data-ds-dark-theme])。
		 * 浅色横幅背景用 !important 压过内联家族渐变 (与预览方案一致); 小组件用 CSS 变量翻转
		 * (--dsh-*, 定义在 :root + body:not([data-ds-dark-theme]) 上, 内联样式 var() 引用自动随主题切换)。
		 */
		var INJECTED_CSS = [
			":root{",
			"--dsh-glass-bd:rgba(255,255,255,.08);",
			"--dsh-btn-bg:rgba(255,255,255,.06);--dsh-btn-hover:rgba(255,255,255,.12);",
			"--dsh-code-bg:rgba(0,0,0,.35);",
			"--dsh-stat-bg:rgba(0,0,0,.15);--dsh-mode-bg:rgba(0,0,0,.12);",
			"--dsh-qcard-bg:rgba(0,0,0,.18);--dsh-sc-bg:rgba(0,0,0,.18);",
			"--dsh-rp-bg:rgba(0,0,0,.18);",
			"--dsh-st-pending-tx:#5b8bf0;--dsh-st-pending-bd:rgba(65,118,230,.25);",
			"--dsh-st-dispatch-tx:#4ed17e;--dsh-st-dispatch-bd:rgba(34,197,94,.25);",
			"--dsh-st-qs-tx:#f7ad31;--dsh-st-qs-bd:rgba(245,158,11,.25);",
			"--dsh-st-cancel-tx:#9ca3af;--dsh-st-cancel-bg:rgba(156,163,175,.10);--dsh-st-cancel-bd:rgba(156,163,175,.20);",
			/* v0.11.5: 终态「已完成」(中性灰, 与已取消同族只差亮度) / 系统熔断「失败」(红) / 未适配 (灰虚线) */
			"--dsh-st-done-tx:#8b93a3;--dsh-st-done-bg:rgba(139,147,163,.10);--dsh-st-done-bd:rgba(139,147,163,.22);",
			"--dsh-st-fail-tx:#f87171;--dsh-st-fail-bg:rgba(239,68,68,.10);--dsh-st-fail-bd:rgba(239,68,68,.28);",
			"--dsh-st-unknown-tx:#9aa3b2;--dsh-st-unknown-bg:rgba(154,163,178,.06);--dsh-st-unknown-bd:rgba(154,163,178,.35);",
			"--dsh-st-warn-tx:#fbbf24;",
			/* v0.11.6: 「重启丢弃」(意外重启导致未执行) —— 红系但比熔断失败柔和, 与灰「已取消」明显不同 */
			"--dsh-st-restartdrop-tx:#fb923c;--dsh-st-restartdrop-bg:rgba(251,146,60,.10);--dsh-st-restartdrop-bd:rgba(251,146,60,.30);",
			"--dsh-st-edit-tx:#f7ad31;--dsh-st-edit-bd:rgba(245,158,11,.25);",
			"--dsh-btn-primary-bg:rgba(65,118,230,.15);--dsh-btn-primary-bd:rgba(65,118,230,.4);--dsh-btn-primary-tx:#5b8bf0;",
			"--dsh-btn-success-bg:rgba(34,197,94,.15);--dsh-btn-success-bd:rgba(34,197,94,.4);--dsh-btn-success-tx:#4ed17e;",
			"--dsh-btn-danger-bg:rgba(239,68,68,.15);--dsh-btn-danger-bd:rgba(239,68,68,.4);--dsh-btn-danger-tx:#f87171;",
			/* v0.11.0 (期乙): 「子 agent」徽标 / 树形线 — 青绿系深浅两态 (不新增家族色, 预览 §8b) */
			"--dsh-ct-ag-bg:rgba(20,184,166,.14);--dsh-ct-ag-bd:rgba(20,184,166,.42);--dsh-ct-ag-tx:#5eead4;",
			"--dsh-ct-line:rgba(20,184,166,.45);",
			/* v0.11.1 (⑭): ledger 折叠行「含树合计」胶囊底 (深色 = 家族 accent 字, 无文字标识) */
			"--dsh-lk-bg:rgba(20,184,166,.14);--dsh-lk-bd:rgba(20,184,166,.35);--dsh-lk-tx:#14b8a6;",
			"}",
			"body:not([data-ds-dark-theme]){",
			"--dsh-glass-bd:rgba(255,255,255,.35);",
			"--dsh-btn-bg:rgba(255,255,255,.35);--dsh-btn-hover:rgba(255,255,255,.55);",
			"--dsh-code-bg:rgba(0,0,0,.06);",
			"--dsh-stat-bg:rgba(255,255,255,.3);--dsh-mode-bg:rgba(255,255,255,.25);",
			"--dsh-qcard-bg:linear-gradient(180deg,rgba(255,255,255,.95) 0%,rgba(255,255,255,.08) 100%);",
			"--dsh-sc-bg:linear-gradient(180deg,rgba(255,255,255,.95) 0%,rgba(255,255,255,.08) 100%);",
			"--dsh-rp-bg:linear-gradient(180deg,rgba(255,255,255,.95) 0%,rgba(255,255,255,.08) 100%);",
			"--dsh-st-pending-tx:#2563eb;--dsh-st-pending-bd:rgba(65,118,230,.35);",
			"--dsh-st-dispatch-tx:#16a34a;--dsh-st-dispatch-bd:rgba(34,197,94,.35);",
			"--dsh-st-qs-tx:#b45309;--dsh-st-qs-bd:rgba(245,158,11,.35);",
			"--dsh-st-cancel-tx:#6b7280;--dsh-st-cancel-bg:rgba(107,114,128,.10);--dsh-st-cancel-bd:rgba(107,114,128,.30);",
			/* v0.11.5 浅色主题: 已完成 (灰) / 失败 (红) / 未适配 (灰虚线) */
			"--dsh-st-done-tx:#5b6472;--dsh-st-done-bg:rgba(107,114,128,.10);--dsh-st-done-bd:rgba(107,114,128,.28);",
			"--dsh-st-fail-tx:#dc2626;--dsh-st-fail-bg:rgba(220,38,38,.08);--dsh-st-fail-bd:rgba(220,38,38,.32);",
			"--dsh-st-unknown-tx:#6b7280;--dsh-st-unknown-bg:rgba(107,114,128,.06);--dsh-st-unknown-bd:rgba(107,114,128,.45);",
			"--dsh-st-warn-tx:#b45309;",
			"--dsh-st-restartdrop-tx:#c2410c;--dsh-st-restartdrop-bg:rgba(194,65,12,.08);--dsh-st-restartdrop-bd:rgba(194,65,12,.30);",
			"--dsh-st-edit-tx:#b45309;--dsh-st-edit-bd:rgba(245,158,11,.35);",
			"--dsh-btn-primary-bg:rgba(65,118,230,.20);--dsh-btn-primary-bd:rgba(65,118,230,.5);",
			"--dsh-btn-success-bg:rgba(34,197,94,.20);--dsh-btn-success-bd:rgba(34,197,94,.5);",
			"--dsh-btn-danger-bg:rgba(239,68,68,.20);--dsh-btn-danger-bd:rgba(239,68,68,.5);",
			/* v0.11.0 (期乙): 浅色主题徽标/树形线 (青绿加深) */
			"--dsh-ct-ag-bg:rgba(20,184,166,.10);--dsh-ct-ag-bd:rgba(13,148,136,.50);--dsh-ct-ag-tx:#0f766e;",
			"--dsh-ct-line:rgba(13,148,136,.60);",
			/* v0.11.1 (⑭): 浅色主题胶囊 (青绿加深, 深字) */
			"--dsh-lk-bg:rgba(13,148,136,.12);--dsh-lk-bd:rgba(13,148,136,.45);--dsh-lk-tx:#0d9488;",
			"}",
			/* 玻璃基座 + hover */
			".dsh-banner{backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 2px 12px rgba(0,0,0,.08);transition:box-shadow .3s ease,border-color .3s ease}",
			".dsh-banner:hover{box-shadow:0 4px 20px rgba(0,0,0,.12);border-color:rgba(255,255,255,.15)}",
			/* 浅色主题: 白色渐变 + 家族顶部着色 (压内联深色渐变) */
			"body:not([data-ds-dark-theme]) .dsh-banner{background:linear-gradient(180deg,rgba(255,255,255,.95) 0%,rgba(255,255,255,.05) 100%) !important;box-shadow:0 8px 32px rgba(0,0,0,.12);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}",
			"body:not([data-ds-dark-theme]) .dsh-banner:hover{box-shadow:0 12px 40px rgba(0,0,0,.14)}",
			/* ★0.13.0（方案 B）：原 10 条逐族 `data-family=...` 浅色硬编码规则**已删** —— 改由 `nbTypesCss()` 按服务端下发的
			   类型注册表生成 `data-notice-palette` 规则并注入独立 types style（见 `syncTypesCss`）。
			   旧服务端（NB_TYPES null）不生成该 style ⇒ 浅色降级为 inline bg（如实降级；深色/内联不受影响）。 */
			/* 小组件 hover */
			".dsh-arr:hover,.dsh-qbtn:hover,.dsh-lbtn:hover{background:rgba(255,255,255,.12)}",
			".dsh-hbtn:hover,.dsh-sbtn:hover{transform:scale(1.02)}",
			".dsh-qrow:hover{background:rgba(255,255,255,.04)}",
			".dsh-sch:hover{background:rgba(255,255,255,.03)}",
			/* ★批4 `T29` 设置项卡体的自绘样式（dsh-nb-fk-*）已在 P4 路线 B 迁出：开关/字段/列表改共享内核
			   shared/ui/settings.css（SETTINGS_KERNEL_CSS）＋ 本包 owner 区（SETTINGS_OWNER_CSS，
			   作用域 .cfg-card[data-nb-root]）；本数组不再保留设置面规则。 */
			/* v0.11.0 (期乙): 委托树/树分组小组件 — 「子 agent」徽标 + 树行文字基线 (细节内联样式) */
			".dsh-ct-ag{display:inline-flex;align-items:center;gap:2px;flex:none;font-size:10.5px;font-weight:700;line-height:16px;padding:0 7px;border-radius:8px;background:var(--dsh-ct-ag-bg);border:1px solid var(--dsh-ct-ag-bd);color:var(--dsh-ct-ag-tx);letter-spacing:.3px;white-space:nowrap}",
			".dsh-ct-g{flex:none;color:var(--dsh-ct-line);font-family:ui-monospace,\"SF Mono\",Consolas,monospace;font-size:11.5px;white-space:pre}",
			".dsh-ct-row{display:flex;align-items:baseline;gap:6px;font-size:12px;line-height:1.9;color:var(--dsw-alias-label-primary,#eceff4);font-variant-numeric:tabular-nums;white-space:nowrap;min-width:0}",
			".dsh-ct-row .dsh-ct-lb{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}",
			".dsh-ct-row .dsh-ct-sid{flex:none;color:var(--dsw-alias-label-secondary,#9aa3b2);font-size:10.5px;font-family:ui-monospace,\"SF Mono\",Consolas,monospace;font-weight:400}",
			".dsh-ct-row .dsh-ct-tag{flex:none;font-size:10.5px;color:var(--dsw-alias-label-secondary,#9aa3b2);font-weight:400}",
			".dsh-ct-toggle:hover{background:var(--dsh-btn-hover)}",
			/* v0.8.1: 状态迷你行 — running 扫光动画 (仿工具行 sweep) + 图标旋转 */
			".dsh-status{overflow:hidden;position:relative;border-radius:6px}",
			".dsh-status[data-state=\"running\"]:after{content:\"\";position:absolute;inset-block:0;left:0;width:300px;background:linear-gradient(90deg,transparent 0%,color-mix(in srgb,var(--dsw-alias-bg-base) 55%,transparent) 50%,transparent 100%);pointer-events:none;animation:2.6s ease-out infinite dsh-status-sweep}",
			"@keyframes dsh-status-sweep{0%{left:-300px}90%,to{left:100%}}",
			"@keyframes dsh-status-spin{to{transform:rotate(360deg)}}",
			/* ★0.11.31（P3o）：队列面板加载骨架**可见化**（浅色主题白底白条不可见）—— 主题自适应底色 + 1.2s pulse + 文案。 */
			"@keyframes dsh-qsk-pulse{0%,100%{opacity:.55}50%{opacity:1}}",
			".dsh-qsk{background:var(--dsw-alias-fill-secondary, rgba(0,0,0,0.06));border-radius:4px;animation:1.2s ease-in-out infinite dsh-qsk-pulse}",
			".dsh-qsk-tx{font-size:11px;line-height:14px;color:var(--dsw-alias-label-tertiary,#9aa3b2);opacity:.9;font-weight:500;white-space:nowrap}",
			"@media (prefers-color-scheme: dark){.dsh-qsk{background:var(--dsw-alias-fill-secondary, rgba(255,255,255,0.10))}}",
			/* v0.11.3 (2026-09-12) 折叠回合内保留关键家族横幅 —
			   背景: dsh 0.1.2-rc.1「对话 Compact 模式」在回合结束(turn/end)后自动折叠"过程组", 判定写死在核心
			   (@deepseek-ai/dsh-client-ui-chat: 节点 kind 不在 TURN_PROCESS_INDEPENDENT_KINDS[system-prompt/user/
			   steering/turn-process/turn-error/turn-max-tokens/turn-tail] 且 anchorSeq 落在本回合过程区间 ⇒ 折叠隐藏)。
			   本插件节点 kind="notice-banner" 落在该区间 ⇒ 包裹层被加 hidden="until-found" ⇒ 回合中发出的
			   📋 任务队列 / 🔄 优雅重启 / ⚠️ 错误 横幅随折叠一起消失 (用户实测, 2026-09-12)。
			   方案: **纯 CSS 把这三类家族"提出来"** — 覆盖 UA [hidden]{display:none} 的 display/content-visibility,
			   仅对 hidden 的 notice-banner 包裹层生效; 其余家族(ledger/cost/costs/balance/notify/status)与所有步骤行
			   **一律不动**(不加任何隐藏规则 ⇒ 维持现状, 零误伤; 它们本身多在回合收尾后发射, 不受折叠影响)。
			   间距: 保留的横幅包裹层仍带 hidden 属性 ⇒ 核心 .column>:not([hidden])~:not([hidden]) 规则不生效,
			   故自带 margin-top(非首个子元素时), 与 16px 列间距一致。
			   风险: 依赖核心 DOM 属性名 data-chat-flow-kind / data-turn-process-hidden 与卡片 data-family;
			   核心升级改名 ⇒ 选择器失配静默回退为"被折叠"(不报错不崩溃)。踩坑复盘见 docs/任务记录/2026-09-12-折叠回合横幅可见.md */
			/* ★批4 `T29`（2026-09-26 用户裁 `#A297`/`#A299`）：v0.11.3 的两条「折叠回合保留关键家族横幅」CSS
			   **已从本常量移出** ⇒ 改为**受开关门控、按开关条件注入**（见下方 `FOLDKEEP_CSS` / `syncFoldKeepCss()`）。
			   默认【关】⇒ **不注入** ⇒ 折叠时三类卡继承官方 `hidden="until-found"` ⇒ **不显示**（＝本批期望）；
			   开关【开】⇒ 注入 ⇒ 与 v0.11.3 行为**逐字一致**（旧行为回归）。 */
			/* ═══ v0.11.11（2026-11-27 账本卡重设计）折叠壳统一 56px ＋ 事实行 ＋ 宽屏单行 ＋ 展开态两列 ═══
			   契约单一来源 docs/UI改动流程.md 第五节；判据见 docs/协作任务/账本卡重设计/计划.md#g.
			   实现口径：卡片在折叠态加 `data-notice-fold="1"`，高度固定 56px、内边距收紧、内容垂直居中；
			   事实行 `.dsh-nb-facts`（窄屏第二行）与宽屏内联副本 `.dsh-nb-ifact` 同一份数据（二者互斥显示）。
			   ⚠️ 只用 !important 覆盖 React 内联样式（折叠态高度/布局必须压过旧内联 padding）。 */
			".dsh-banner{container-type:inline-size}",
			".dsh-banner[data-notice-fold=\"1\"]{height:56px !important;padding:6px 12px !important;display:flex !important;flex-direction:column !important;justify-content:center !important;gap:2px !important;overflow:hidden !important;box-sizing:border-box !important;position:relative !important}",
			// v0.11.14 方案3：图标垂直居中跨两行；头行与事实行都缩进到标题列左缘（13+18+7=38px）
			".dsh-banner[data-notice-fold=\"1\"] > div[role=\"button\"]{padding-left:25px !important}",
			".dsh-banner[data-notice-fold=\"1\"] .dsh-nb-facts{padding-left:25px}",
			".dsh-banner[data-notice-fold=\"1\"] [data-notice-fold-icon=\"1\"]{position:absolute !important;left:13px !important;top:50% !important;transform:translateY(-50%) !important;margin:0 !important}",
			".dsh-banner[data-notice-fold=\"1\"] .dsh-nb-head{flex:0 0 auto;min-height:22px !important;margin-bottom:0 !important;gap:7px !important}",
			".dsh-nb-facts{display:flex;flex-wrap:nowrap;align-items:baseline;gap:5px;margin-top:1px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary,#9aa3b2);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;min-width:0}",
			".dsh-nb-facts .m{flex:none;min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-secondary,#9aa3b2)}",
			".dsh-nb-facts .m b{font-weight:600;color:var(--dsw-alias-label-primary,#eceff4)}",
			".dsh-nb-facts .m.p{color:#14b8a6}",
			".dsh-nb-facts .m.p b{color:inherit}",
			".dsh-nb-facts .dot{flex:none;opacity:.5}",
			".dsh-nb-ifact{display:none}",
			"@container (min-width:560px){.dsh-nb-facts{display:none !important}.dsh-nb-ifact{display:inline-flex !important;align-items:baseline;gap:4px;margin-left:6px;font-size:10.5px;color:var(--dsw-alias-label-secondary,#9aa3b2);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}.dsh-nb-ifact .m{flex:none;color:var(--dsw-alias-label-secondary,#9aa3b2)}.dsh-nb-ifact .m b{font-weight:600;color:var(--dsw-alias-label-primary,#eceff4)}.dsh-nb-ifact .m.p{color:#14b8a6}.dsh-nb-ifact .m.p b{color:inherit}.dsh-nb-ifact .dot{opacity:.5}}",
			".dsh-nb-exp{display:flex;flex-direction:column;gap:10px;margin-top:2px}",
			"@container (min-width:560px){.dsh-nb-exp{display:grid;grid-template-columns:1fr 1fr;gap:14px}}",
			".dsh-nb-col{display:flex;flex-direction:column;gap:6px;min-width:0}",
			".dsh-nb-inc{font-size:12px;color:var(--dsw-alias-label-primary,#eceff4);font-variant-numeric:tabular-nums;margin-top:2px}",
			".dsh-nb-inc .k{color:var(--dsw-alias-label-secondary,#9aa3b2);margin-right:6px}",
			".dsh-nb-disc{display:flex;align-items:center;gap:6px;width:100%;cursor:pointer;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#9aa3b2);font-size:12px;padding:2px 0;text-align:left;font-weight:600}",
			".dsh-nb-disc .car{margin-left:auto;flex:none;width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5.5px solid currentColor;transform:rotate(-90deg);transition:transform .15s}",
			".dsh-nb-disc[aria-expanded=\"true\"] .car{transform:rotate(0)}",
			".dsh-nb-detail{margin:2px 0 0 2px;display:flex;flex-direction:column;gap:6px}",
			".dsh-nb-hist-title{font-size:12px;color:var(--dsw-alias-label-secondary,#9aa3b2);padding:2px 0}",
			/* 2026-12-08（重启卡选项线）：**活跃重启卡（待确认/等待/停稳）在回合折叠时保持可见** ——
			   交互卡（有按钮可点）必须可操作；仅在卡带 `data-restart-active="1"` 时命中（终态卡不受影响），
			   与甲-0 折叠保留（用户开关 foldKeep）无关。选择器同样依赖官方 hidden/content-visibility 行为
			   （与 FOLDKEEP 同一风险面，已知边界如实登记）。
			   ★0.11.85（2026-12-09 用户现场「会话结尾卡只显示部份 / 取消后重叠」）：**强显的同时必须还原行高/contain** ——
			   0.11.84 只改 display/content-visibility，行本身仍是 hidden 行（布局高 0/contain），卡内容会外溢盖住后续行
			   且 scrollHeight 不含卡 ⇒ 卡只露一部分；与 ROW_CSS 同口径补 height/max-height/contain/overflow 四件。 */
			"[data-chat-flow-kind=\"notice-banner\"][data-turn-process-hidden]:has([data-family=\"restart\"][data-restart-active=\"1\"]){display:block !important;content-visibility:visible !important;height:auto !important;max-height:none !important;contain:none !important;overflow:visible !important}"
		].join("");

		/** 2026-12-08（重启卡选项线）：重启卡「活跃（可交互）」相位集合 —— 单一来源：
		 *  · 消费方①：banner 根 `data-restart-active` 属性（供上方常驻 CSS 折叠时保活）；
		 *  · 与 dsh-graceful-restart/lib/phases.js#actionAuth 的按钮相位同源（confirm/confirm-force/等待中/draining）。 */
		var NOTICE_RESTART_ACTIVE_PHASES = ["confirm", "confirm-force", "scheduled", "ready", "observing", "draining"];

		/** 甲-0 受控面：**只在开关【开】时**注入的两条 CSS（白名单 `queue/restart/error`，不多放不漏放）。
		 *  ⚠️ 如实登记（不销项）：本路径仍**依赖官方 `hidden` / `content-visibility` 行为**（核心改名/改行为
		 *  ⇒ 选择器失配或重新可见 ＝ **静默回退**）—— 承自 2026-09-12 已知项，**本批未治**。 */
		var FOLDKEEP_STYLE_ID = "dsh-notice-banner-foldkeep";
		/** ★ 批4 `#37`（范围「乙」）：**「三家族」kind 白名单 —— 单一来源**（`ENV §一.6②` 禁静默 / 禁两处各写一份）。
		 *   · 消费方 ①：下方 `FOLDKEEP_CSS`（甲-0 折叠保留，`#A299`）—— 选择器**由本常量拼出**（结果串逐字等价）。
		 *   · 消费方 ②：`storeReportRender` 段的 `kindPanel`／`kindFolded`／`kindUnshown` 分桶（**只观测**）。
		 *   · ⇒ **撤/加本集合的任一项都会同时改变两个消费方** ⇒ 这正是判据 A1／A2「撤白名单新项 ⇒ 必红」的可达路径。 */
		var NOTICE_FAMILY_KINDS = ["queue", "restart", "error"];
		/** 由白名单拼出的 `data-family` 选择器串（**逐字结果** ＝ 改前硬编码串 `[data-family="queue"],[data-family="restart"],[data-family="error"]`；见判据 A7-F 对撞）。 */
		var NOTICE_FAMILY_SELECTOR = NOTICE_FAMILY_KINDS.map(function (k) { return "[data-family=\"" + k + "\"]"; }).join(",");
		var FOLDKEEP_CSS = [
			"[data-chat-flow-kind=\"notice-banner\"][data-turn-process-hidden]:has(" + NOTICE_FAMILY_SELECTOR + "){display:block !important;content-visibility:visible !important;height:auto !important;max-height:none !important;contain:none !important;overflow:visible !important}",
			"[data-chat-flow-kind=\"notice-banner\"][data-turn-process-hidden]:not(:first-child):has(" + NOTICE_FAMILY_SELECTOR + "){margin-top:var(--dsh-chat-flow-gap,16px)}"
		].join("");

		/* ★0.11.40（P3x 第 2 项，CSS 级兜底）：用户截图 IMG_7030 显示卡片盖在命令行/其它对话行上（行高≈0 或
		   content-visibility 隐藏时内容溢出、盖住后续行，同时 scrollHeight 不含卡 ⇒ 滑动异常）。**仅作用于我们自己的
		   flow 行 kind**（data-chat-flow-kind="notice-banner"），不动其它行；优先保证不叠/可滚。风险：宿主若用行高做
		   虚拟化，强 auto 可能让滚动变重 —— 可在 localStorage 关：dsh-notice-row-css="0"（默认开；可随时回滚）。 */
		var ROW_CSS_STYLE_ID = "dsh-notice-banner-rowflow";
		var ROW_CSS_KEY = "dsh-notice-row-css";
		var ROW_CSS = [
			// ★任务 #400 批（2026-12-07 用户现场「空白位置会变」）：**只保护未被宿主隐藏的 notice 行** ——
			//   实测会话流里存在 hidden 的 notice-banner 空壳行（h=425/344/274），旧规则强制 height:auto/content-visibility:visible
			//   把它们重新撑开 ⇒ 卡与正文之间出现随渲染变化的假空白。加 :not([hidden]):not([data-turn-process-hidden]) 后，
			//   宿主折叠隐藏的行保持隐藏（不占位），可见行仍受原保护（防卡盖命令行/不可滚）。
			"[data-chat-flow-kind=\"notice-banner\"]:not([hidden]):not([data-turn-process-hidden]){height:auto !important;max-height:none !important;content-visibility:visible !important;contain:none !important;overflow:visible !important;}",
			"[data-chat-flow-kind=\"notice-banner\"]:not([hidden]):not([data-turn-process-hidden]) [data-notice-stack]{height:auto !important;}"
		].join("");
		/** ★0.11.85（2026-12-09）：**恢复默认开**（回滚 0.11.74 的临时 A/B 位）。前因：0.11.74「ROW_CSS 默认关，A/B 用」
		 *  是诊断开关，0.11.76 诊断结束回退生产依赖到 0.11.74 时**未把默认值改回**，此后 0.11.77–0.11.84 一直默认关。
		 *  后果（用户 2026-12-09 现场截图，两个会话）：会话结尾命令发起的 restart 卡「只显示部份」「取消后卡盖在命令行上」
		 *  —— 即 ROW_CSS 原本专治的「行高≈0 / content-visibility / contain 导致内容外溢、scrollHeight 不含卡」。
		 *  0.11.73 已把规则收窄为 `:not([hidden]):not([data-turn-process-hidden])`（不再撑开隐藏空壳行 ⇒ #400 假空白的
		 *  根因已排除），故恢复默认开不会再引入假空白。逃生/回滚：localStorage `dsh-notice-row-css="0"` 即关（刷新页面生效）。 */
		function rowCssOn() {
			try { return window.localStorage ? window.localStorage.getItem(ROW_CSS_KEY) !== "0" : true; } catch (e) { return true; }
		}
		/** ★任务 #400 诊断位（0.11.76）：临时禁用本插件的两处会话行/卡 CSS 注入，用于 A/B 判断「过程组折叠残留高度」归属。 */
		var NB_DIAG_NOCSS = false; // 诊断结束：恢复 CSS 注入（0.11.77 正式）
		function syncRowCss() {
			if (NB_DIAG_NOCSS) { try { var _e = document.getElementById(ROW_CSS_STYLE_ID); if (_e && _e.parentNode) _e.parentNode.removeChild(_e); } catch (eNS) { /* 忽略 */ } return; }
			try {
				var old = document.getElementById(ROW_CSS_STYLE_ID);
				if (!rowCssOn()) { if (old && old.parentNode) old.parentNode.removeChild(old); return false; }
				if (old) return true;
				var st = document.createElement("style");
				st.id = ROW_CSS_STYLE_ID;
				st.setAttribute("data-notice-row-css", "1");
				st.textContent = ROW_CSS;
				(document.head || document.documentElement).appendChild(st);
				return true;
			} catch (e) { return false; }
		}

		/* ═══ ★0.11.81（2026-12-08，任务 #400 现场）「假空白」会话行自愈 ═══════════════════════════════════
		   现象（用户手机 iOS PWA，任务 #400 线 2026-12-07 23:23 现场）：执行 `/queue list` 后「稍等一会」，
		   助手回复块与回合尾（费用卡 + 队列卡）之间出现一段 ~420px 的**纯背景空白**；刷新页面后消失。
		   判定：不是持久数据、不是卡片间距（实测卡间距 8px、卡与正文 4px 正常），而是**运行时残留的占位**：
		     A. 宿主折叠动效残留：`dsh-client-ui-chat` 的 collapse()/reveal() 用**内联 style.height/marginTop/opacity**
		        做动画，靠 `transitionend` + 240ms 定时器收尾（`clearMotion()`）；命令插入/重排打断收尾时，
		        元素会保留内联高度（通常 opacity 0）但仍占布局 ⇒ 纯背景空白、reload 消失。
		     B. 本插件空壳行：历史实测存在 hidden 的 notice-banner 空壳行（h=425/344/274），行有高度但无任何可见卡。
		   本修复（**纯自愈**：不写数据、不改位置轴/锚面、只动「已确定卡死」的样式；默认开，可关）：
		     A. `[data-chat-motion]` 元素内联高度连续 ≥1.8s 无变化（宿主正常 ≤240ms 收尾）⇒ 按宿主 clearMotion()
		        同一口径复位内联样式，并把这次自愈记进诊断。
		     B. `[data-chat-flow-kind="notice-banner"]` 行有高度但连续 2 次采样**无任何可见卡**（卡不存在/零高/
		        隐藏/透明度 0）⇒ 打 `data-notice-empty-row="1"`，由本模块样式 `display:none!important` 归零。
		   开关：localStorage `dsh-notice-gap-heal="0"` 关闭；诊断：window.__DSH_NOTICE_GAPHEAL__
		        （on/runs/healed/emptied/rows/last/lastRows/t）。采样 1.2s/次、页面隐藏时跳过（零可见性开销）。 */
		var GAPHEAL_KEY = "dsh-notice-gap-heal";
		var GAPHEAL_STYLE_ID = "dsh-notice-banner-gapheal";
		var GAPHEAL_STALE_MS = 1800;      /* ≫ 宿主 240ms 收尾窗，防误伤在途动画 */
		var GAPHEAL_EMPTY_STREAK = 2;     /* 连续 2 次采样都"有高无卡"才归零，防首帧误收 */
		var GAPHEAL_CSS = [
			"[data-chat-flow-kind=\"notice-banner\"][data-notice-empty-row=\"1\"]{display:none !important;height:0 !important;min-height:0 !important;max-height:0 !important;margin:0 !important;padding:0 !important;border:0 !important;overflow:hidden !important;content-visibility:hidden !important}"
		].join("");
		var GAPHEAL = { ver: "0.11.81", on: true, runs: 0, healed: 0, emptied: 0, rows: 0, last: null, lastRows: [], overlapCleared: 0, t: 0 };
		var GAPHEAL_MOTION = (typeof WeakMap === "function") ? new WeakMap() : null;
		var GAPHEAL_ROWSTATE = (typeof WeakMap === "function") ? new WeakMap() : null;
		function gapHealOn() {
			try { return window.localStorage ? window.localStorage.getItem(GAPHEAL_KEY) !== "0" : true; } catch (e) { return true; }
		}
		/** 宿主 clearMotion() 同一口径（只作用于已判卡死的元素；不动 data 属性以外内容） */
		function gapHealClearMotion(el) {
			try {
				var st = el.style;
				st.height = ""; st.marginTop = ""; st.opacity = ""; st.overflow = ""; st.transition = ""; st.translate = "";
				try { delete el.dataset.chatMotion; } catch (eD) { try { el.removeAttribute("data-chat-motion"); } catch (eD2) { /* 忽略 */ } }
				GAPHEAL.healed += 1;
				GAPHEAL.last = { when: Date.now(), h: Math.round(el.getBoundingClientRect().height), cls: String(el.className || "").slice(0, 40) };
			} catch (e) { /* 自愈失败绝不影响渲染 */ }
		}
		/** 行内是否存在"看得见"的卡：有盒、非 display/visibility/opacity 隐藏、且不在 hidden 祖先下 */
		function gapHealRowHasVisibleCard(row) {
			try {
				var cards = row.querySelectorAll("[data-notice-banner]");
				for (var i = 0; i < cards.length; i++) {
					var c = cards[i];
					var r = c.getBoundingClientRect();
					if (r.height < 8 || r.width < 8) continue;
					var cs = window.getComputedStyle ? window.getComputedStyle(c) : null;
					if (cs && (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0")) continue;
					/* 卡到滚动容器之间若有 hidden 祖先 ⇒ 宿主已隐藏，卡不参与绘制 */
					var hiddenAnc = false;
					var p = c.parentElement;
					for (var d = 0; p && d < 8; d++) {
						if (p.hasAttribute && p.hasAttribute("hidden")) { hiddenAnc = true; break; }
						if (p.getAttribute && p.getAttribute("data-chat-flow-kind")) break;
						p = p.parentElement;
					}
					if (hiddenAnc) continue;
					return true;
				}
			} catch (e) { return true; } /* 判定失败 ⇒ 当作有卡（宁可不收，不误收） */
			return false;
		}
		function gapHealTick() {
			GAPHEAL.on = gapHealOn();
			if (!GAPHEAL.on) return;
			try { if (typeof document !== "undefined" && document.hidden) return; } catch (eH) { /* 忽略 */ }
			var col = null;
			try { col = document.querySelector("[data-conversation-scroll]"); } catch (eQ) { col = null; }
			if (!col) return;
			GAPHEAL.runs += 1;
			GAPHEAL.t = Date.now();
			var now = GAPHEAL.t;
			/* A. 宿主折叠动效残留 */
			if (GAPHEAL_MOTION) {
				var mot = [];
				try { mot = col.querySelectorAll("[data-chat-motion]"); } catch (eM) { mot = []; }
				for (var i = 0; i < mot.length; i++) {
					var el = mot[i];
					var styleStr = el.getAttribute("style") || "";
					var mm = /height:\s*([0-9.]+)px/.exec(styleStr);
					var inlineH = mm ? parseFloat(mm[1]) : 0;
					var curH = 0;
					try { curH = el.getBoundingClientRect().height; } catch (e1) { curH = 0; }
					var rec = GAPHEAL_MOTION.get(el);
					if (!rec || Math.abs(rec.h - inlineH) > 0.5 || Math.abs(rec.cur - curH) > 0.5) {
						GAPHEAL_MOTION.set(el, { h: inlineH, cur: curH, since: now });
						continue;
					}
					if (now - rec.since < GAPHEAL_STALE_MS) continue;
					if (inlineH <= 0.5 && curH <= 0.5) continue; /* 已收干净 ⇒ 交回宿主/下次 GC */
					gapHealClearMotion(el);
					if (GAPHEAL.last) GAPHEAL.last.stuckMs = now - rec.since;
				}
			}
			/* C. 重叠护栏误推残留（0.11.81 现场根因）：卡被 inline marginTop 推开放大出纯背景空白。
			   判据：同一 flex 堆叠容器内多卡（本就有 gap 排版、不需要推）却被推 → 清；或推距 > 120（合理上限外）→ 清。 */
			try {
				var pushed = col.querySelectorAll("[data-notice-overlap-push]");
				for (var pi = 0; pi < pushed.length && pi < 60; pi++) {
					var pe = pushed[pi];
					try {
						var pmt = parseFloat(pe.style && pe.style.marginTop);
						if (!isFinite(pmt)) pmt = 0;
						if (pmt <= 0.5) { pe.removeAttribute("data-notice-overlap-push"); continue; }
						var samePile = false;
						try {
							var par = pe.parentElement;
							if (par && par.querySelectorAll("[data-notice-card-id]").length > 1) samePile = true;
						} catch (ePP) { /* 忽略 */ }
						if (samePile || pmt > 120) {
							pe.style.marginTop = "";
							pe.removeAttribute("data-notice-overlap-push");
							GAPHEAL.overlapCleared += 1;
						}
					} catch (e2) { /* 忽略 */ }
				}
			} catch (eC) { /* 忽略 */ }
			/* B. 本插件空壳行：有高无卡 ⇒ 归零（连续 2 次采样才动手） */
			if (GAPHEAL_ROWSTATE) {
				var rows = [];
				try { rows = col.querySelectorAll("[data-chat-flow-kind=\"notice-banner\"]"); } catch (eR) { rows = []; }
				var live = 0;
				for (var j = 0; j < rows.length; j++) {
					var row = rows[j];
					var rr = null;
					try { rr = row.getBoundingClientRect(); } catch (e2) { continue; }
					var has = rr.height > 30 ? gapHealRowHasVisibleCard(row) : true; /* 矮行不判（隐藏行正常 0 高） */
					var st2 = GAPHEAL_ROWSTATE.get(row) || { streak: 0, flagged: false };
					if (has) { st2.streak = 0; }
					else { st2.streak += 1; }
					if (!has && st2.streak >= GAPHEAL_EMPTY_STREAK && !st2.flagged) {
						try { row.setAttribute("data-notice-empty-row", "1"); } catch (e3) { /* 忽略 */ }
						st2.flagged = true; GAPHEAL.emptied += 1;
						GAPHEAL.lastRows.push({ when: now, h: Math.round(rr.height), yn: Math.round(rr.top) });
						if (GAPHEAL.lastRows.length > 5) GAPHEAL.lastRows.shift();
					} else if (has && st2.flagged) {
						try { row.removeAttribute("data-notice-empty-row"); } catch (e4) { /* 忽略 */ }
						st2.flagged = false;
					}
					if (st2.flagged) live += 1;
					GAPHEAL_ROWSTATE.set(row, st2);
				}
				GAPHEAL.rows = live;
			}
		}
		function gapHealStyleInject() {
			if (NB_DIAG_NOCSS) return;
			try {
				if (document.getElementById(GAPHEAL_STYLE_ID)) return true;
				var st = document.createElement("style");
				st.id = GAPHEAL_STYLE_ID;
				st.setAttribute("data-notice-gap-heal", "1");
				st.textContent = GAPHEAL_CSS;
				(document.head || document.documentElement).appendChild(st);
				return true;
			} catch (e) { return false; }
		}
		function startGapHeal() {
			try {
				GAPHEAL.on = gapHealOn();
				gapHealStyleInject();
				/* 幂等：热重载/多次 apply 不得叠多个采样定时器（0.11.81 实现自检项） */
				try {
					if (window.__DSH_NOTICE_GAPHEAL_STARTED__ === true) { window.__DSH_NOTICE_GAPHEAL__ = GAPHEAL; return; }
					window.__DSH_NOTICE_GAPHEAL_STARTED__ = true;
				} catch (eDup) { /* 无 window（测试）⇒ 照常启动 */ }
				try { window.__DSH_NOTICE_GAPHEAL__ = GAPHEAL; } catch (eG) { /* 忽略 */ }
				try { setTimeout(function () { void gapHealTick(); }, 800); } catch (eT) { /* 忽略 */ }
				try { setInterval(function () { void gapHealTick(); }, 1200); } catch (eI) { /* 无定时器环境（测试）⇒ 只靠首帧一次 */ }
				try {
					document.addEventListener("visibilitychange", function () {
						try { if (!document.hidden) void gapHealTick(); } catch (eV) { /* 忽略 */ }
					});
				} catch (eL) { /* 忽略 */ }
			} catch (e) { /* 自愈启动失败绝不影响渲染 */ }
		}

		/* ★批4 `T29` 开关（`#A299` 用户裁，文案逐字照小预览）：折叠回合仍显示队列 / 重启 / 错误卡。
		 *   · 持久化：`localStorage["dsh-notice-foldkeep"]`；`"1"` = 开；**缺键 / 非 `"1"` ⇒ 默认关**。
		 *   · **缺键与显式 `"0"` 行为等价**（都关），**原始值可区分**（`getItem()` ⇒ `null` vs `"0"`，
		 *     判据分别断言 ⇒ 防静默失效）。
		 *   · 门控面**只有** `FOLDKEEP_CSS` 的注入与否（甲-0）：不新增宿主接触点、不写宿主 DOM 属性、
		 *     不动位置轴/锚面（折叠时节点仍挂载、`anchorMounted`/`pendingNoNode` 记账一字不变）。 */
		var FOLDKEEP_KEY = "dsh-notice-foldkeep";
		/** 原始值（判据用：区分"缺键 `null`"与"显式 `"0"`"） */
		function foldKeepRaw() {
			try { return window.localStorage ? window.localStorage.getItem(FOLDKEEP_KEY) : null; } catch (e) { return null; }
		}
		/** 官方 Config 布尔字段（订阅宿主配置快照；表单不可用 ⇒ 回落本地值）。 */
		function useConfigBool(form, key, fallback) {
			var st = React.useState(function () { try { var sn = form ? form.getSnapshot() : null; return sn && sn.value && typeof sn.value[key] === "boolean" ? sn.value[key] : fallback; } catch (e) { return fallback; } });
			React.useEffect(function () {
				if (!form || typeof form.subscribe !== "function") return undefined;
				return form.subscribe(function () { try { var sn = form.getSnapshot(); if (sn && sn.value && typeof sn.value[key] === "boolean") st[1](sn.value[key]); } catch (e) { /* 忽略 */ } });
			}, []);
			return st[0];
		}

		/** 开关是否【开】（缺键 / 非 `"1"` ⇒ 关） */
		function foldKeepOn() { return foldKeepRaw() === "1"; }
		/** 写开关（`"1"` / `"0"`）＋ 立即同步 CSS 注入（无需刷新页面） */
		function setFoldKeep(on) {
			try { if (window.localStorage) window.localStorage.setItem(FOLDKEEP_KEY, on === true ? "1" : "0"); } catch (e) { /* 存储不可用 ⇒ 保持默认(关) */ }
			syncFoldKeepCss();
			return foldKeepOn();
		}
		/** 甲-0：按开关增/删 `<style id="dsh-notice-banner-foldkeep">`（幂等；失败不抛、不影响功能） */
		function syncFoldKeepCss() {
			if (NB_DIAG_NOCSS) { try { var _s = document.getElementById("dsh-notice-banner-foldkeep"); if (_s && _s.parentNode) _s.parentNode.removeChild(_s); } catch (eNS2) { /* 忽略 */ } return; }
			try {
				var old = document.getElementById(FOLDKEEP_STYLE_ID);
				if (!foldKeepOn()) {
					if (old && old.parentNode) old.parentNode.removeChild(old);
					return false;
				}
				if (old) return true;
				var st = document.createElement("style");
				st.id = FOLDKEEP_STYLE_ID;
				st.textContent = FOLDKEEP_CSS;
				(document.head || document.documentElement).appendChild(st);
				return true;
			} catch (e) { return false; }
		}

		/** v0.8.0: 注入玻璃样式 (幂等, style 元素) */
		function injectGlassCss() {
			try {
				if (document.getElementById("dsh-notice-banner-glass")) return;
				var st = document.createElement("style");
				st.id = "dsh-notice-banner-glass";
				st.textContent = INJECTED_CSS;
				(document.head || document.documentElement).appendChild(st);
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}

		function fmtElapsed(ms) {
			if (typeof ms !== "number" || !isFinite(ms)) return "";
			var s = Math.round(ms / 1000);
			return s < 60 ? s + " 秒" : Math.floor(s / 60) + " 分 " + (s % 60) + " 秒";
		}

		function metaOf(banner) {
			if (banner.kind === "cost") {
				var tier = banner.tier === "peak" ? "高峰价" : banner.tier === "offpeak" ? "低谷价" : "";
				var parts = [];
				if (tier) parts.push(tier);
				if (banner.sessionShort) parts.push("会话 " + banner.sessionShort);
				return {
					text: parts.join(" · "),
					// 生产者可给动态建议 (按结论: 切换/继续/差异不大); 缺省回退原固定文案 (兼容旧横幅)
					advice: typeof banner.advice === "string" ? banner.advice : "建议完成当前任务后新建会话继续, 可显著降低上下文缓存费用"
				};
			}
			// balance / error 家族: host 直接给 metaText / advice 纯文本
			if (typeof banner.metaText === "string") {
				return { text: banner.metaText, advice: typeof banner.advice === "string" ? banner.advice : "" };
			}
			var parts = [];
			if (typeof banner.turn === "number") parts.push("回合 #" + banner.turn);
			var elapsed = fmtElapsed(banner.elapsedMs);
			if (elapsed) parts.push("用时 " + elapsed);
			if (typeof banner.reason === "string" && banner.reason) parts.push("原因: " + banner.reason);
			if (banner.sessionShort) parts.push("会话 " + banner.sessionShort);
			return { text: parts.join(" · "), advice: "" };
		}

		/** 插件 ctx (apply 时记录), 组件内惰性取 connection 服务 (浏览器端通用 RPC) */
		var pluginCtx = null;
		/** 冒烟专用: /queue RPC 覆盖 (仅 __DSH_SMOKE__ 下由 __test 注入; 生产恒为 null) */
		var __smokeQueueRpc = null;
		/** 冒烟专用: 重启/安装 RPC 覆盖（仅 __DSH_SMOKE__ 下由 __test 注入；生产恒为 null） */
		var __smokeRestartRpc = null;
		var __smokeInstallRpc = null;

		/** ★`#A70`：**通道面双路**（本文件内的队列/重启面板此前直连旧通道 `/queue`、`/graceful-restart`，
		 *  而 0.2.2 起这两条已迁官方 Fetch 面（`/api/<ch>/<ep>`）⇒ 旧路 **HTTP 405**
		 *  （用户现场：`transport failure for /queue/list: HTTP 405`）。
		 *  这里按通道缓存"哪一面可用"（与各插件 `faceRpc` 的 `_faceMode` 同法）：先 `/api`，失败回落旧面并记住。 */
		var _chFace = {};
		function channelRpc(chName, endpoint, payload) {
			var conn = pluginCtx && pluginCtx.get ? pluginCtx.get("connection") : null;
			var rpc = conn && conn.rpc;
			if (!rpc || typeof rpc.call !== "function") {
				return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
			}
			var callApi = function () { return rpc.call("/api", chName + "/" + endpoint, payload || {}); };
			var callLegacy = function () { return rpc.call("/" + chName, endpoint, payload || {}); };
			var mode = _chFace[chName];
			var p = mode === "api" ? callApi()
				: mode === "legacy" ? callLegacy()
				: callApi().then(function (r) { _chFace[chName] = "api"; return r; },
					function () { _chFace[chName] = "legacy"; return callLegacy(); });
			return Promise.resolve(p).then(function (result) {
				return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
			}).catch(function (err) {
				return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
			});
		}

		/** 调用服务端 queue 通道（`/api/queue/<ep>`，旧 `/queue` 仅回落），失败归一为 { ok:false, error } */
		function queueRpc(endpoint, payload) {
			if (__smokeQueueRpc) return __smokeQueueRpc(endpoint, payload);
			return channelRpc("queue", endpoint, payload);
		}

		/** 调用服务端 /graceful-restart RPC 通道 (dsh-graceful-restart v0.1.0), 失败归一为 { ok:false, error } */
		function restartRpc(endpoint, payload) {
			if (__smokeRestartRpc) return __smokeRestartRpc(endpoint, payload);
			var conn = pluginCtx && pluginCtx.get ? pluginCtx.get("connection") : null;
			var rpc = conn && conn.rpc;
			if (!rpc || typeof rpc.call !== "function") {
				return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
			}
			return channelRpc("graceful-restart", endpoint, payload || {}).then(function (result) {
				return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
			}).catch(function (err) {
				return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
			});
		}

		/** ★0.13.0（方案 B）：调用服务端 `/api/graceful-install/<ep>`（优雅安装 RPC；失败归一为 { ok:false, error }）
		 *  与 `restartRpc` 同法走 `channelRpc`（先 `/api`，失败回落旧通道并缓存）；冒烟下可被 `setInstallRpcForTest` 覆盖。 */
		function installRpc(endpoint, payload) {
			if (__smokeInstallRpc) return __smokeInstallRpc(endpoint, payload);
			return channelRpc("graceful-install", endpoint, payload || {}).then(function (result) {
				return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
			}).catch(function (err) {
				return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
			});
		}

		/** v0.11.4 (2026-09-13, 阶段 1 · B1): 调用 /host-compat RPC 通道 (dsh-host-compat 契约 §6),
		 *  失败归一为 { ok:false, error }（永不 throw）—— 用作适配状态横幅 (kind=compat) 的
		 *  「本版本不再提示」按钮: ① status 取当前 hostVersion + capabilitySignature（RD-14 追加字段,
		 *  缺失 ⇒ 空串, 服务端用当前签名兜底）② dismiss 写回 §5 的 dismiss 记录。 */
		/* ★`#A55` 步2：0.2.2 起旧通道 `POST /host-compat/<ep>` 无路由（`connection.rpc.handle` 必失败），
		 * 官方面 = `/api/host-compat/<ep>`（宿主 `connection.fetch.register` 精确 Fetch 路由；复用 /api cookie 门禁）。
		 * 策略：先试新面、失败回落旧面并缓存；失败**可见**（禁静默）——诊断锚：
		 *   `window.__DSH_HOSTCOMPAT_RPC_MODE__` / `__DSH_HOSTCOMPAT_RPC_FAILS__` / `__DSH_HOSTCOMPAT_RPC_LAST__`。 */
		var COMPAT_RPC_MODE = null;
		function compatRpcMode(mode, note) {
			COMPAT_RPC_MODE = mode;
			try {
				window.__DSH_HOSTCOMPAT_RPC_MODE__ = mode;
				if (note) window.__DSH_HOSTCOMPAT_RPC_LAST__ = String(note);
			} catch (e) { /* 非浏览器环境忽略 */ }
		}
		function compatRpcFailure(err) {
			try {
				window.__DSH_HOSTCOMPAT_RPC_FAILS__ = (window.__DSH_HOSTCOMPAT_RPC_FAILS__ || 0) + 1;
				window.__DSH_HOSTCOMPAT_RPC_LAST__ = String((err && err.message) || err);
			} catch (e) { /* 忽略 */ }
		}

		/* ★`#A59`：`/cost-ledger` 通道双路（先 `/api/cost-ledger/history`，失败回落旧路径；模式缓存） */
		var _ledgerFaceMode = null;
		function ledgerRpc(rpc, payload) {
			var callApi = function () { return rpc.call("/api", "cost-ledger/history", payload); };
			var callLegacy = function () { return rpc.call("/cost-ledger", "history", payload); };
			var p = _ledgerFaceMode === "api" ? callApi() : _ledgerFaceMode === "legacy" ? callLegacy()
				: callApi().then(function (r) { _ledgerFaceMode = "api"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { "cost-ledger": "api" }); } catch (e) {} return r; },
					function () { _ledgerFaceMode = "legacy"; try { window.__DSH_CHANNEL_FACE__ = Object.assign({}, window.__DSH_CHANNEL_FACE__ || {}, { "cost-ledger": "legacy" }); } catch (e) {} return callLegacy(); });
			return Promise.resolve(p);
		}

		function compatRpc(endpoint, payload) {
			var conn = pluginCtx && pluginCtx.get ? pluginCtx.get("connection") : null;
			var rpc = conn && conn.rpc;
			if (!rpc || typeof rpc.call !== "function") {
				compatRpcFailure(new Error("connection 服务不可用"));
				return Promise.resolve({ ok: false, error: { code: "unavailable", message: "connection 服务不可用" } });
			}
			/* ★`#A56`：宿主 CHANNEL_PATTERN 单段限制 ⇒ channel 只能是 "/api"，端点前缀走 endpoint 段。 */
			var callApi = function () { return rpc.call("/api", "host-compat/" + endpoint, payload || {}); };
			var callLegacy = function () { return rpc.call("/host-compat", endpoint, payload || {}); };
			var chosen;
			try {
				if (COMPAT_RPC_MODE === "api") chosen = callApi();
				else if (COMPAT_RPC_MODE === "legacy") chosen = callLegacy();
				else chosen = callApi().then(function (r) { compatRpcMode("api", ""); return r; }, function (err) {
					compatRpcMode("legacy", "api 面失败→回落旧通道: " + String((err && err.message) || err));
					return callLegacy();
				});
			} catch (err) {
				compatRpcFailure(err);
				return Promise.resolve({ ok: false, error: { code: "transport", message: String((err && err.message) || err) } });
			}
			return Promise.resolve(chosen).then(function (result) {
				return result && typeof result === "object" ? result : { ok: false, error: { code: "bad-response", message: "响应格式异常" } };
			}).catch(function (err) {
				compatRpcFailure(err);
				return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } };
			});
		}


		/* ==========================================================================================
		 * ★W7（2026-11-12）「历史条幅按轮展示」—— 归档事件当**插件自有数据**，经**既有** `/host-compat`
		 *   RPC 路由取 `notice/history`（服务端只读 `lib/history.js`），渲到宿主 `conversation.chat.turnTail` 槽。
		 *   §g 目的与背景（要解决或预防的问题）：0.2.2 的 v0→v1 迁移链把自定义事件 `notice/banner*` 从会话日志里
		 *   清洗掉（「改名冒充已收录类型」已被用户判死 —— `仲裁档案 A-018`）⇒ 用户「**历史记录不能丢**」的落地形态
		 *   只剩「**归档 ＋ 可显**」；没有本段，W2 归档就只是死文件，用户看不见任何历史横幅。
		 *   边界（写死）：**不新增宿主直连接触点**（只用既有 rpc 通道 ＋ 槽位注册，`ENV §一.7①`）、不改宿主 bundle、
		 *   不碰 projections、不写任何宿主数据（只显示）。
		 *   0.2.2 把该槽声明为 `kind:"list"`（强制 `options.id`、且 list 渲染**不调用** `options.select(owner)`）——
		 *   W1b 已证「只补 id 不够」⇒ 本组件**只用 owner props 里的 `turn`**，不依赖任何 select 选举结果。
		 * ========================================================================================== */
		var HIST_ENDPOINT = "notice/history";
		var HIST_TTL_MS = 30000;
		/* ★`#A60` 步4：**首开性能打点**（只写 `localStorage["dsh-perf-boot"]`，最近 20 条；
		   不碰宿主/官方件、不上报服务端、失败绝不影响渲染）。
		   字段：{at, navStart, dcl, rowsFirst, clickAt, firstCardAt, longTasks:[{d}], sessionId} */
		(function initPerfTap() {
			try {
				if (typeof window === "undefined" || typeof document === "undefined") return;
				var PERF_KEY = "dsh-perf-boot";
				var rec = null, lts = [], rowsAt = null;
				try {
					new PerformanceObserver(function (list) {
						try { var es = list.getEntries(); for (var i = 0; i < es.length; i++) lts.push({ d: Math.round(es[i].duration) }); } catch (e) {}
					}).observe({ entryTypes: ["longtask"] });
				} catch (e) { /* 无 longtask 支持 ⇒ 空数组 */ }
				var writeRecord = function () {
					if (!rec || rec.done) return;
					rec.done = true;
					try { rec.navStart = Math.round(performance.timeOrigin || 0); } catch (e) { rec.navStart = 0; }
					try { var nav = performance.getEntriesByType("navigation")[0]; rec.dcl = nav ? Math.round(nav.domContentLoadedEventEnd) : 0; } catch (e) { rec.dcl = 0; }
					rec.at = Date.now();
					rec.longTasks = lts.slice(0, 20);
					try {
						var arr = JSON.parse(localStorage.getItem(PERF_KEY) || "[]");
						if (!Array.isArray(arr)) arr = [];
						arr.push(rec);
						localStorage.setItem(PERF_KEY, JSON.stringify(arr.slice(-20)));
					} catch (e) { /* 配额/隐私模式 ⇒ 放弃本条 */ }
				};
				try {
					var ivRows = setInterval(function () {
						try {
							if (document.querySelectorAll("[data-row-key]").length > 0) { rowsAt = Math.round(performance.now()); clearInterval(ivRows); }
						} catch (e) { clearInterval(ivRows); }
					}, 30);
					setTimeout(function () { clearInterval(ivRows); }, 60000);
				} catch (e) {}
				document.addEventListener("click", function (ev) {
					try {
						var el = ev.target && ev.target.closest ? ev.target.closest("[data-row-key]") : null;
						if (!el) return;
						var k = String(el.getAttribute("data-row-key") || "");
						if (k.indexOf("session:") !== 0) return;
						rec = { sessionId: k.slice(8), rowsFirst: rowsAt, clickAt: Math.round(performance.now()), firstCardAt: null, done: false };
					} catch (e) {}
				}, true);
				var ivCard = setInterval(function () {
					try {
						if (!rec || rec.done) return;
						var el = document.querySelector('[data-notice-banner][data-notice-routed="turntail"]');
						if (!el) return;
						var r = el.getBoundingClientRect(), cs = getComputedStyle(el);
						if (!(r.width > 0 && r.height > 0 && cs.display !== "none" && cs.opacity !== "0")) return;
						rec.firstCardAt = Math.round(performance.now());
						writeRecord();
					} catch (e) {}
				}, 200);
				setTimeout(function () { clearInterval(ivCard); }, 180000);
			} catch (e) { /* 打点失败绝不影响渲染 */ }
		})();
		var histCache = { sid: null, at: 0, data: null, promise: null, seq: 0, failures: 0, reason: "" };
		/** 会话级闩：`turn===null` 组与「无归档／归档不可用」提示只在**该会话第一个渲染到的**回合尾行出一次
		 *  （`turn===null` 的事件与任何回合无隶属 ⇒ 禁并入某回合；但也不能在每个尾行重复刷屏）。会话变即复位。 */
		var histLatch = { sid: null, done: false };

		/* ★`#A74`（2026-11-19）：**告警/状态块的常驻宿主登记** —— `conversation.chat.turnTail` 槽每个回合一个实例，
		   只让**当前最大回合**那个实例渲染常驻块（同 `histLatch` 的"每会话一次"思路，但按**已挂载回合**取最大）
		   ⇒ 回合进行中/刚完成/静置/切会话回来 **都在**。
		   为什么不挂锚点尾：`#A72` 证明尾锚点会随宿主换代、且可能无 banner 载体 ⇒ 块整块消失（用户现场主诉）。 */
		var residentTurns = {};
		function residentAdd(t) { try { if (t !== null && Number.isFinite(Number(t))) residentTurns[String(t)] = (residentTurns[String(t)] || 0) + 1; } catch (e) { /* 忽略 */ } }
		function residentDel(t) { try { if (t === null) return; var k = String(t); var n = (residentTurns[k] || 0) - 1; if (n > 0) residentTurns[k] = n; else delete residentTurns[k]; } catch (e) { /* 忽略 */ } }
		function residentMaxTurn() { try { var mx = null; for (var k in residentTurns) { if (!Object.prototype.hasOwnProperty.call(residentTurns, k)) continue; if (!(residentTurns[k] > 0)) continue; var v = Number(k); if (Number.isFinite(v) && (mx === null || v > mx)) mx = v; } return mx; } catch (e) { return null; } }
		function residentAny() { try { for (var k in residentTurns) { if (Object.prototype.hasOwnProperty.call(residentTurns, k) && residentTurns[k] > 0) return true; } return false; } catch (e) { return false; } }
		/* ★`#A31` 步3（**家族色唯一值源 = `PALETTE`**）：原 `HIST_KIND_COLOR`（九色硬编码，与 `PALETTE` 并存
		   ＝**两个值源**）**整表删除**；历史卡改取 `PALETTE`，`compat` 两档与横幅卡同式（degraded/blocked）。
		   `PALETTE` 无对应家族（`status` 已存在；未知 kind）⇒ 回落 `PALETTE.status`（**不新造家族色**）。
		   §g 目的与背景：两套色表将来必然漂移（历史卡与横幅卡同 kind 却不同色）⇒ 用户口径「和现在一致的」
		   （`#A31` 逐字）在色面无法保证；单值源才能机械对齐。 */
		function histPalOf(kind, sev) {
			try {
				var k = String(kind || "");
				if (k === "compat") return PALETTE[String(sev || "") === "blocked" ? "compatBlocked" : "compatDegraded"];
				return PALETTE[k] || PALETTE.status || PALETTE.notify;
			} catch (e) { return PALETTE.notify; }
		}

		/** RPC 信封拆包：0.2.2 的 `/host-compat` 通道**双层包裹**（现读原文
		 *  `{"ok":true,"value":{"ok":true,"value":{…本端点响应…}}}`）⇒ 不拆则 `hasArchive` 恒 undefined（实测：界面恒「无归档」）。
		 *  拆包判据只看**结构**（外层缺本端点的 `sid`/`hasArchive` 且 `value` 是对象）⇒ 单层、三层、零层都安全。 */
		function histUnwrap(res) {
			var r = res, guard = 0;
			while (r && typeof r === "object" && guard < 4) {
				if (typeof r.sid === "string" || typeof r.hasArchive !== "undefined") break;
				if (r.value && typeof r.value === "object") { r = r.value; guard += 1; continue; }
				break;
			}
			return r;
		}

		/** 取历史（TTL 内复用；失败/降级也缓存 → 提示可见；永不 throw） */
		function histFetch(sid, force) {
			var now = Date.now();
			if (!sid) return Promise.resolve(null);
			if (histCache.sid !== sid) {
				histCache.sid = sid; histCache.at = 0; histCache.data = null;
				// ★`#A35`：会话切换 ⇒ 档位统计**复位**（否则跨会话累加，"当前页真值"失真）
				histRungStat.exact = 0; histRungStat.turn = 0; histRungStat.tail = 0; histRungStat.cards = 0; histRungStat.merged = 0;
			}
			if (!force && histCache.data && (now - histCache.at) < HIST_TTL_MS) return Promise.resolve(histCache.data);
			// ★同一会话的多个回合尾行会**并发**调用本函数 ⇒ 必须共享同一个 promise；
			//   旧实现「在飞即返回缓存值（此刻还是 null）」会让后到者永远停在 loading（实测 4/5 个尾行白屏）。
			if (histCache.promise) return histCache.promise;
			var mine = ++histCache.seq;
			var settle = function (raw) {
				histCache.promise = null;
				var res = histUnwrap(raw);
				if (mine !== histCache.seq) return histCache.data; // 有更新的请求 ⇒ 丢弃旧结果
				if (!res || typeof res !== "object") {
					histCache.failures += 1;
					histCache.reason = "empty-response";
					return histCache.data;
				}
				histCache.data = res;
				histCache.at = Date.now();
				histCache.failures = res.ok === true ? 0 : histCache.failures + 1;
				histCache.reason = res.ok === true ? "" : String(res.reason || (res.error && res.error.message) || "rpc");
				return res;
			};
			NS_PERF.hist += 1;
			var __th = (typeof performance !== "undefined" && performance.now) ? performance.now() : 0;
			histCache.promise = compatRpc(HIST_ENDPOINT, { sid: sid }).then(function (raw) {
				if (__th) { NS_PERF.histMs += performance.now() - __th; nsPerfFlush(); }
				return settle(raw);
			}, function (err) {
				histCache.promise = null;
				histCache.failures += 1;
				histCache.reason = String((err && err.message) || err);
				return histCache.data;
			});
			return histCache.promise;
		}

		function histClock(ms) {
			var n = Number(ms);
			if (!isFinite(n) || n <= 0) return "";
			try {
				var d = new Date(n);
				var p = function (x) { return (x < 10 ? "0" : "") + x; };
				return (d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
			} catch (e) { return ""; }
		}

		/* ═══ ★`#A31`（2026-11-14）历史卡「外壳复用 ＋ 折叠复用」═══════════════════════════════════════
		   用户逐字（`§h5`）：「和现在一致的 如果是我们的插件在新的上面渲染的不一致 那就去定位问题 除非给出
		   代码上的证据 他渲染出来就是不一致 此外他们本身也不应该堆在一起」＋「折叠是已有功能吧？」
		   ⇒ ① 历史卡**改用横幅卡壳**（`className:"dsh-banner"` ＋ 壳对象单值源 `histShellFace()`）
		      ② 同回合 ≥2 张**走既有 `NoticeMergedCard`**（`nsFoldPlan` 判定，**禁新造第三种观感**）。
		   ⚠️ 禁：改 `NoticeBannerView` 本体／新造家族色／重造折叠。
		   ═══════════════════════════════════════════════════════════════════════════════════════════ */

		/** ★步1：**横幅卡壳的唯一出处** —— 圆角／内边距／字号／行高／阴影／边框／毛玻璃**逐项抄自**
		 *  `NoticeBannerView` 的卡壳内联对象（现读 `client.js:4559` 起），历史卡与横幅卡因此**同一观感**。
		 *  **本常量不反向改横幅卡**（禁改 `NoticeBannerView` 本体）⇒ 二者一致性由**真点击 computed-style
		 *  逐项对撞**看住（判据③：圆角/内边距/字号/阴影/边框差集为空）。 */
		function histShellFace(p) {
			var c = p || {};
			return {
				border: "1px solid " + c.border,
				background: c.bg,
				borderRadius: 12,
				padding: "12px 16px",
				fontSize: 13,
				lineHeight: 1.6,
				maxWidth: "100%",
				wordBreak: "break-word",
				boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
				backdropFilter: "blur(12px)",
				WebkitBackdropFilter: "blur(12px)",
				transition: "box-shadow .3s ease, border-color .3s ease"
			};
		}
		/** ★步1：徽章胶囊（样式逐项抄自横幅卡 badge，现读 `client.js:4600` 邻域） */
		function histBadgeFace(p) {
			return { background: (p || {}).accent, color: (p || {}).badgeText, fontSize: 10.5, fontWeight: 700, padding: "0 10px", borderRadius: 10, letterSpacing: 0.4, flex: "none", lineHeight: "18px" };
		}
		/** ★步1：展开钮 —— 复用既有 `.dsh-arr` 类（CSS 见 `client.js:273`），内联样式与横幅卡 arr 逐项相同 */
		function histArrFace() {
			return { marginLeft: "auto", flex: "none", fontSize: 14, lineHeight: "22px", width: 22, height: 22, textAlign: "center", borderRadius: 11, background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)", color: "var(--dsw-alias-label-secondary, #9aa3b2)", transition: "all .25s ease" };
		}
		/** 历史卡的展开态（**模块级 Map ＋ 本地 tick**，与 `nsFoldExpandedMap` 同机制；**不落 localStorage**） */
		var histOpenMap = {};
		function histOpenGet(k) { try { return histOpenMap[String(k)] === true; } catch (e) { return false; } }
		function histOpenSet(k, v) { try { histOpenMap[String(k)] = !!v; } catch (e) { /* 忽略 */ } }

		/* ═══ ★`#A40`（2026-11-15）：**回合级卡迁 `conversation.chat.turnTail`（可见性门禁）** ════════════
		   依据 `#A39` K1-2 决定性读数：我方在 `conversation.chat.node` 注入的锚点行 **124/124 全部**落在宿主
		   `["process", …]` 折叠组内 ⇒ 活卡**一律不可见**（四会话基线 `visible 0`），而历史卡走 `turnTail` 槽
		   在同一页面 **15/15 可见** ⇒ 用户口径「回合尾部的卡不能折叠 该显示」只能靠**换渲染槽**满足。
		   **机械分级（只按锚点行族，不看 kind 语义）**：行族 ∈ {`turn-tail`, `turn-process`} ⇒ **回合级**（迁槽）；
		   `command` ⇒ 命令级（保留原锚点）；`tool-call` 等 ⇒ 过程级（跟随层级）；其余不变。
		   ═══════════════════════════════════════════════════════════════════════════════════════════ */
		/** 从 `slotId`（契约形态 `<len>:<kind><id>`）反解**行族**；形态非法 ⇒ `null`（不猜） */
		function slotKindLocal(slotId) {
			try {
				if (typeof slotId !== "string" || !slotId) return null;
				var m = /^(\d+):/.exec(slotId);
				if (!m) return null;
				var n = Number(m[1]);
				if (!isFinite(n) || n <= 0) return null;
				return slotId.slice(String(n).length + 1, String(n).length + 1 + n) || null;
			} catch (e) { return null; }
		}
		/** 从 `slotId` 反解行 id（用于 `turn-tail<turn>` 的 turn 兜底） */
		function slotIdTailLocal(slotId) {
			try {
				var k = slotKindLocal(slotId);
				if (!k) return null;
				return slotId.slice(String(k.length).length + 1 + k.length) || null;
			} catch (e) { return null; }
		}
		/** **回合级判定**（纯函数）：`{on, turn, rowKind}`。
		 *  · `on=true` ⇔ 行族 ∈ {`turn-tail`,`turn-process`}（＝该卡的宿主行在**回合尾行/回合容器行**）；
		 *  · `cost` 且有 `anchorSeq` 但**取不到行**（`anchorSeq` 未被 ② 解析）⇒ 亦归回合级（`#A39` K2：150 条该族）；
		 *  · turn 优先取条目 `turn`，缺失则从 `turn-tail<turn>` / `turn-process<turn>` 的行 id 解析。 */
		function storeTurnLevelOf(e) {
			try {
				var rowKind = slotKindLocal(e && e.slotId);
				var turn = (e && e.turn != null && isFinite(Number(e.turn))) ? Number(e.turn) : null;
				var resolvedViaSeq = false;
				/* ★`#A66` 步3 **消费侧兜底（旧卡）**：发射侧当年没写 `turn` 的卡（`restart`/`queue` 等只带
				 *  `anchorSeq`）⇒ 用已知的回合边界 `storeState.turnAnchor`（回合 → 锚点 seq）**反查所属回合**：
				 *  取「锚点 seq ≥ 该卡 anchorSeq」的**最小回合**（seq 单调，回合末锚点必 ≥ 其内任一 seq）；
				 *  若该卡比所有已知锚点都新 ⇒ 归**最后一个已知回合**。取到即当回合级卡渲染（回各自回合）。
				 *  仍取不到 ⇒ 保持 null（下面走 `?` 桶＝尾兜底，且带可诊断标记）。 */
				if (turn == null && e && isFinite(Number(e.anchorSeq))) {
					var _ck2 = String((e && e.cardId) || (e && e.ctxKey) || "");
					if (_ck2 && seqTurnCache[_ck2] != null) { turn = seqTurnCache[_ck2]; resolvedViaSeq = true; }
					else try {
						var ta = storeState.turnAnchor || {};
						var best = null;
						for (var tk in ta) {
							if (!Object.prototype.hasOwnProperty.call(ta, tk)) continue;
							var av = Number(ta[tk]); var tv = Number(tk);
							if (!isFinite(av) || !isFinite(tv)) continue;
							if (av >= Number(e.anchorSeq) && (best === null || tv < best)) best = tv;
						}
						if (best === null) {
							var mx = null;
							for (var tk2 in ta) { var tv2 = Number(tk2); if (isFinite(tv2) && (mx === null || tv2 > mx)) mx = tv2; }
							best = mx;
						}
						if (best !== null) { turn = best; resolvedViaSeq = true; if (_ck2) seqTurnCache[_ck2] = best; try { e.__anchorSource = "seq"; } catch (eAS) {} }
					} catch (eTA) { /* 取不到 ⇒ 走尾兜底 */ }
				}
				/* ★`#A66`：**反查成功即视为"回合级卡"**（`on=true`）⇒ 由该回合的尾行渲染
				 *  （＝回到它自己那一个回合，而不是堆在最后）；反查失败才落 `?` 桶（尾兜底，可诊断）。 */
				if (resolvedViaSeq && turn != null) return { on: true, turn: turn, rowKind: "turn-tail" };
				if (turn == null && (rowKind === "turn-tail" || rowKind === "turn-process")) {
					var tail = slotIdTailLocal(e.slotId);
					if (tail != null && /^\d+$/.test(tail)) turn = Number(tail);
				}
				// ★任务 #400 批：用户主动/派发类队列卡（queueOrigin）强制走回合级通道（豁免 node 通道与折叠）
				if (e && typeof e.queueOrigin === "string" && e.queueOrigin && String(e.kind || "") === "queue") return { on: true, turn: (typeof e.turn === "number" ? e.turn : null), rowKind: "turn-tail" };
				var on = (rowKind === "turn-tail" || rowKind === "turn-process");
				if (!on && String((e && e.kind) || "") === "cost" && typeof (e && e.anchorSeq) === "number" && !e.slotId) on = true;
				return { on: on, turn: turn, rowKind: rowKind };
			} catch (err) { return { on: false, turn: null, rowKind: null }; }
		}
		/** ★`#A42`：**store 快照版本号**（每次 `applyStoreEntries` 落库 +1；切会话也 +1）——
		 *  回合级映射的缓存键**只吃它**，不再吃 `spatial.at`/`anchorList.length` 这类易变字段。 */
		var storeRev = 0;
		/* ★`#A43` 步2：**只读性能计数**（定位"切会话慢"的真实瓶颈；零行为影响） */
		var NS_PERF = { aligns: 0, alignMs: 0, tl: 0, tlMs: 0, hist: 0, histMs: 0, turns: 0 };
		function nsPerfFlush() { try { window.__DSH_NOTICE_PERF__ = { aligns: NS_PERF.aligns, alignMs: Math.round(NS_PERF.alignMs), tl: NS_PERF.tl, tlMs: Math.round(NS_PERF.tlMs), hist: NS_PERF.hist, histMs: Math.round(NS_PERF.histMs), turns: NS_PERF.turns }; } catch (e) { /* 忽略 */ } }
		/** ★`#A40` **代际门**：只有 0.2.2 的 `turnTail` **list 面**（`HistoryTurnTail` 收到字符串 `props.sessionId`）才启用
		 *  "回合级迁槽"。0.1.2 的 turnTail 是 select 面、list 渲染语义不同 ⇒ 迁过去会**丢卡**（实测 104/167/1949 → 103/98/1587）
		 *  ⇒ 该代际**保持原 node 注入路径**（逐项零变化）。 */
		var histTurnSlotMode = false;
		/** 回合级条目键（按 turn 分桶；供 `HistoryTurnTail` 取数）。
		 *  ★`#A42` **根因修复**：本映射**直接从 store 条目集合算**，**不再调用 `storeAlignAll()`** ——
		 *  后者在"锚点宇宙为空"时**提前返回空 res**，而切会话时 `storeRefreshCurrent()` 会**清空 `anchorList`**
		 *  ⇒ 旧实现会算出空 `turnLevel` 并**缓存住**；此后锚点由宿主回放补齐但**不会通知 store 订阅者**
		 *  ⇒ 回合级卡**永不出现**（只有刷新页面才恢复）。实测：切到 `a8d2cf3f` 时 `notice/list` 已按新 sid 取到数据
		 *  且 `data-nb-hist-phase` 正常，但 `data-nb-hist-tl` 缺失 ⇒ 可见卡 0。
		 *  缓存键＝`storeRev`（`applyStoreEntries` 每落库 +1）⇒ 数据一到即重算，与锚点时序无关。 */
		var storeTurnLevelCache = { rev: -1, map: null, lastTurn: null };
		/* ★`#A66`：**反查结果按卡缓存**（`cardId/键 → turn`）—— 反查依赖"回合边界 seq"，而边界随会话增长
		 *  会变化（实测同一张旧卡曾从回合 6 漂到 8）⇒ 一次定案、本会话内不再改判；切会话即清空。 */
		var seqTurnCache = {};
		function storeTurnLevelAll() {
			var __t1 = (typeof performance !== "undefined" && performance.now) ? performance.now() : 0;
			NS_PERF.tl += 1;
			try {
				if (storeTurnLevelCache.rev === storeRev && storeTurnLevelCache.map) return storeTurnLevelCache.map;
				var map = {}, lastTurn = null, n = 0;
				var keys = storeState.keys || [];
				for (var i = 0; i < keys.length; i++) {
					var e = storeState.byKey[keys[i]];
					if (!e) continue;
					if (typeof e.turn === "number" && isFinite(e.turn) && (lastTurn == null || e.turn > lastTurn)) lastTurn = e.turn;
					var tl = storeTurnLevelOf(e);
					var noTurnNoRow = (e.turn == null && !e.slotId);
					/* ★`#A65` 修（用户现场「重启卡折叠/展开都不显示」）：会话级命令卡（`queue`/`restart`/`error`/`compat`）
					 *   在 0.2.2 会带一个**非回合行**的 `slotId`（宿主 node 面）⇒ 旧判据 `!e.slotId` 为假
					 *   ⇒ `tl.on !== true` 时被 `continue` **整条丢掉**（既不进 `"?"` 桶、也不在可见槽渲染；
					 *   node 面那份又落在宿主折叠容器里 ⇒ 界面彻底看不到）。
					 *   现读实测（`#A65`）：`apply in18/out18` 但回合级桶只有 12 条，`restart`×3／`queue`×3 **一条都不在桶里**。
					 *   ⇒ 这类卡**一律归 `"?"` 桶**（＝会话尾、`turnTail` 可见槽，最后一个回合的尾行渲染）。 */
					/* ★`#A66` 撤销 `#A65` 的"会话级卡一律归 `?` 桶"兜底 —— 那正是「多回合重启卡全堆结尾」的真因。
					 *   正解＝**先给卡定回合**（发射侧由 host-compat 的 `appendNotice` 用 `turn/end` 边界补齐，
					 *   见 `seams.js resolveTurnForEvent`），再由下方 `storeTurnLevelOf` 按回合分桶；
					 *   只有"回合确实取不到"才允许进 `?`（＝尾兜底），且必须可诊断（渲染面标 `tail-fallback`）。 */
					if (tl.on !== true && !noTurnNoRow) continue;
					var tk = (tl.on === true) ? ((tl.turn == null) ? "?" : String(tl.turn)) : "?";
					if (!map[tk]) map[tk] = [];
					map[tk].push(keys[i]);
					n += 1;
				}
				storeTurnLevelCache = { rev: storeRev, map: map, lastTurn: lastTurn };
				try { window.__DSH_NOTICE_TL__ = { rev: storeRev, n: n, turns: Object.keys(map) }; } catch (eT) { /* 忽略 */ }
				try {
					/* ★`#A65` 诊断面：桶 → 条目摘要（只读）。用于定位「turn=null 的 restart/queue 是否进 "?" 桶」。 */
					var __tlsum = {};
					for (var __k in map) { if (!Object.prototype.hasOwnProperty.call(map, __k)) continue; __tlsum[__k] = (map[__k] || []).map(function (kk) { var ee = storeState.byKey[kk] || {}; return String(ee.kind || "?") + "@" + String(ee.at || 0) + "/t" + String(ee.turn) + "/s" + String(ee.slotId || "-"); }); }
					window.__DSH_NOTICE_TLMAP__ = { rev: storeRev, lastTurn: lastTurn, map: __tlsum };
				} catch (eT2) { /* 忽略 */ }
				return map;
			} catch (e) { return {}; } finally { if (__t1) { NS_PERF.tlMs += performance.now() - __t1; nsPerfFlush(); } }
		}

		function storeTurnLevelKeys(turn) {
			try {
				var map = storeTurnLevelAll();
				var k = (turn == null) ? "?" : String(turn);
				var out = Array.isArray(map[k]) ? map[k].slice() : [];
				// 三空族（桶 "?"）只在**最后一个已建回合**渲染一次（＝"回合末尾"语义；否则每个尾行都重复）
				var lt = storeTurnLevelCache.lastTurn;
				if (k !== "?" && turn != null && lt != null && Number(turn) === Number(lt) && Array.isArray(map["?"])) out = out.concat(map["?"]);
				if (k === "?" && Array.isArray(map["?"])) out = map["?"].slice();
				return out;
			} catch (e) { return []; }
		}

		/* ═══ ★`#A35` 批二（2026-11-14 `#A35`）：**替换归约（甲口径）＋ 位置反推三档** ═══════════════════
		   用户逐字：「选择甲 先做到一样的 优化什么的后面再说 这个又不是bug」／
		             「对于以前的历史数据 首先追求的是全显示 然后再反推显示位置看能不能还原」
		   ⇒ ① **只显示最终态**：同一替换链只留最后一条（替换史**不上屏**，属优化、用户已排除）；
		      ② **先保不丢卡**：`merged + kept == total`、每条链只留 1 条、链键互斥（禁跨链吞并）；
		      ③ **位置尽最大努力反推**，并把**实际档位**如实写在 `data-nb-hist-anchor`（`exact|turn|tail`）——
		         **禁把兜底当原位**。
		   ═══════════════════════════════════════════════════════════════════════════════════════════ */

		/** **替换链键**（甲口径；纯函数、无状态）。
		 *  · `restart`：以 `scheduleId` 为链（**`phase` 是变化字段**，不作链键 —— 否则「已排程/观察中/取消」各留一张 = 替换仍失效）；
		 *    无 `scheduleId` ⇒ 退 `(kind,title,turn)` 兜底。
		 *  · `cost`/`ledger`/`costs`/`queue`：链键 `(kind,turn)`；**`data.rev` 是修订号 ⇒ 只作排序**（取最大 rev ＝ 最终态）。
		 *  · `status`：链键 `(kind,turn)`。
		 *  · 其它 kind：**兜底 `(kind,title,turn)`**（具名列表见证据件 §1；`kind` 为空也走此支）。
		 *  ⚠️ 链键互斥：不同 `scheduleId` / 不同 `turn` / 不同 `title` **永不合并**（禁跨链吞并）。 */
		function histChainKey(ev) {
			try {
				var b = (ev && ev.data) || {};
				var kind = String(b.kind || "");
				var turn = (ev && ev.turn != null) ? String(ev.turn) : "null";
				if (kind === "restart") {
					var sch = String(b.scheduleId || "");
					return sch ? ("restart|" + sch) : ("restart|" + String(b.title || "") + "|" + turn);
				}
				if (kind === "cost" || kind === "ledger" || kind === "costs" || kind === "queue") return kind + "|" + turn;
				if (kind === "status") return "status|" + turn;
				return "other|" + kind + "|" + String(b.title || b.metaText || b.text || "") + "|" + turn;
			} catch (e) { return "err"; }
		}
		/** **甲口径归约**（纯函数）：同链只留**最后一条**（`seq` 最大；`rev` 大者天然在后）。
		 *  @returns `{kept:[{ev,key,merged}], merged, total, chains}`；**不丢卡自检**：`kept.length + merged === total`。 */
		function histReduce(list) {
			var arr = Array.isArray(list) ? list : [];
			var order = [], byKey = {}, i;
			for (i = 0; i < arr.length; i++) {
				var ev = arr[i]; if (!ev) continue;
				var k = histChainKey(ev);
				if (!byKey[k]) { byKey[k] = { key: k, ev: ev, merged: 0 }; order.push(k); }
				else {
					var cur = byKey[k];
					cur.merged += 1;
					var a = (typeof ev.seq === "number") ? ev.seq : 0;
					var bq = (typeof cur.ev.seq === "number") ? cur.ev.seq : 0;
					if (a >= bq) cur.ev = ev;   /* 最终态 */
				}
			}
			var kept = [];
			for (i = 0; i < order.length; i++) kept.push(byKey[order[i]]);
			var merged = 0;
			for (i = 0; i < kept.length; i++) merged += kept[i].merged;
			return { kept: kept, merged: merged, total: kept.length + merged, chains: kept.length };
		}
		/** **位置反推三档**（纯读：只读 `storeState.spatial.slots` 行事实，不猜）。
		 *  ① `exact` ＝ 存在 seq < 该归档事件的行，且该行 `turn` 与事件 `turn` **相同**（＝ 归档事件原本紧跟的那一行）；
		 *  ② `turn`  ＝ 该回合在本页行事实里有行（现架构即在回合尾行渲染）；
		 *  ③ `tail`  ＝ 无行事实可用（该会话没有 `slots/`）⇒ 回合末尾兜底。
		 *  ⚠️ 档位**如实返回**，调用方写进 `data-nb-hist-anchor`；**禁把 `tail` 标成 `exact`**。 */
		function histRungOf(ev) {
			try {
				var sp = storeState.spatial;
				var rows = (sp && sp.on === true && Array.isArray(sp.slots)) ? sp.slots : [];
				var evSeq = (ev && typeof ev.seq === "number") ? ev.seq : null;
				var turn = (ev && ev.turn != null) ? ev.turn : null;
				if (rows.length && evSeq != null) {
					var best = null, i;
					for (i = 0; i < rows.length; i++) {
						var r = rows[i]; if (!r || typeof r.seq !== "number") continue;
						if (r.seq >= evSeq) continue;
						if (best == null || r.seq > best.seq) best = r;
					}
					if (best && turn != null && best.turn === turn) return { rung: "exact", seq: best.seq };
				}
				if (rows.length && turn != null) {
					for (var j = 0; j < rows.length; j++) if (rows[j] && rows[j].turn === turn) return { rung: "turn", seq: null };
				}
				return { rung: "tail", seq: null };
			} catch (e) { return { rung: "tail", seq: null }; }
		}
		/** 档位计数（**面板点名用**；每次历史渲染重置 ⇒ 反映"当前页"真值） */
		var histRungStat = { exact: 0, turn: 0, tail: 0, cards: 0, merged: 0, at: 0 };

		/** 一张历史条幅卡 ＝ 一条归档事件（DOM 身份 = `data-nb-hist-card=<seq>`，判据按它计数）
		 *  ★`#A31` 步1：**壳**换成横幅卡壳（`dsh-banner` ＋ `histShellFace`），卡头四件（图标＋徽章＋标题＋金额）
		 *  照 `NoticeBannerView`，展开钮用既有 `.dsh-arr`；`data-nb-hist-*` 属性**一字未改**（判据锚点不动）。 */
		function HistoryCard(props) {
			var rung = (props && props.rung) || null;      /* ★`#A35`：`{rung:"exact|turn|tail", seq}` */
			var mergedN = (props && typeof props.mergedN === "number") ? props.mergedN : 0;
			var e = (props && props.event) || {};
			var b = e.data && typeof e.data === "object" ? e.data : {};
			var kind = String(b.kind || "");
			var fam = nsFamOf(b);
			// ★0.13.0（方案 B）：有类型注册表时历史卡同样走 descriptor（install/restart 历史归档拿到正确配色/徽章/图标）；
			//   NB_TYPES null（旧服务端）⇒ 逐字回落旧表与 `histPalOf`；历史卡**不参与 pinned 过滤**（归档保留）。
			var hdesc = nbTypeOfEntry(b);
			var pal = hdesc ? (hdesc.palette || histPalOf(fam, b.severity) || PALETTE.notify) : (histPalOf(fam, b.severity) || PALETTE.notify);
			var icon = hdesc ? (hdesc.icon || "") : (kind === "compat" ? (String(b.severity || "") === "blocked" ? "⛔" : "🧩") : (ICONS[fam] || ""));
			var badge = hdesc ? (hdesc.label || "通知") : (BADGES[fam] || "通知");
			var title = String(b.title || b.metaText || b.text || "");
			var subtitle = String(b.subtitle || "");
			// ★★ `#A34` 步1（G1；用户逐字「他不应该渲染成横幅 应该是气泡形式……类似于图二的风格」）：
			//   **`status` 归档事件走既有「气泡 vs 卡片」判定** —— 判据单一出处仍是 `nsFormOf:3844`
			//   （`kind==="status"` ⇒ `"bubble"`），本处**只消费、不另写判定**；
			//   迷你行样式与 `NoticeBannerView` 的气泡分支（现读 `:4640`–`:4660`）**逐项同源**（`dsh-status`／22px／无边框）。
			//   ⚠️ **三个判据锚点必须保留**：`data-nb-hist-card`／`-turn`／`-kind`（判据①按它们计数）。
			if (nsFormOf(b) === "bubble") {
				var bRunning = String(b.state || "") === "running";
				return React.createElement("div", {
					"data-nb-hist-card": String(e.seq),
					"data-nb-hist-turn": (e.turn === null || e.turn === undefined) ? "null" : String(e.turn),
					"data-nb-hist-kind": kind || "unknown",
					"data-nb-hist-type": String(e.type || ""),
					"data-nb-hist-seq": String(e.seq),
					"data-nb-hist-clock": histClock(e.time) || undefined,
					"data-family": "status",
					"data-nb-hist-bubble": "1",
					"data-nb-hist-anchor": rung ? rung.rung : "tail",
					"data-nb-hist-anchor-seq": (rung && typeof rung.seq === "number") ? String(rung.seq) : undefined,
					"data-nb-hist-merged": mergedN ? String(mergedN) : undefined,
					"data-state": bRunning ? "running" : "ok",
					className: "dsh-status",
					style: {
						display: "flex",
						alignItems: "center",
						gap: 6,
						fontSize: 12,
						lineHeight: "22px",
						color: "var(--dsw-alias-label-tertiary, #9aa3b2)",
						padding: "2px 0"
					}
				}, [
					React.createElement("span", { key: "ic", style: { flex: "none", fontSize: 12, lineHeight: 1 } }, bRunning ? "⟳" : "✓"),
					React.createElement("span", { key: "tx", style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, String(b.text || title || ""))
				]);
			}
			var stats = Array.isArray(b.stats) ? b.stats : [];
			var kv = Array.isArray(b.kv) ? b.kv : [];
			var lines = Array.isArray(b.lines) ? b.lines : [];
			// **金额（关键值）**：口径与横幅卡折叠摘要**同源**（首个带 `key` 的统计格 → 首个 `strong` → `costYuan`）
			var amount = "";
			for (var s1 = 0; s1 < stats.length; s1++) { if (stats[s1] && stats[s1].key && stats[s1].value != null) { amount = String(stats[s1].value); break; } }
			if (!amount) for (var s2 = 0; s2 < stats.length; s2++) { if (stats[s2] && stats[s2].strong && stats[s2].value != null) { amount = String(stats[s2].value); break; } }
			if (!amount && typeof b.costYuan === "number" && isFinite(b.costYuan)) amount = "¥" + b.costYuan.toFixed(2);
			var openKey = "hist#" + String(e.seq);
			var ring = React.useState(0);
			var open = histOpenGet(openKey);
			var toggle = function () { histOpenSet(openKey, !open); ring[1](function (v) { return v + 1; }); };
			// ★`#A43` 步1：**可见调试行已删** —— 原 `metaLine`（「归档 seq X · type · 时间 · 回合 N」）
			//   不再渲染（用户 2026-11-16 逐字：「这个卡的样式不对」）。同一信息**全部转为属性**：
			//   `data-nb-hist-seq`／`-type`／`-turn`／`-clock`（＋既有 `-card`＝seq、`-kind`、`-anchor` 等）。
			//   判据：卡片可见文本不含「归档 seq」；`data-nb-hist-*` 锚点只增不减。
			//   `title` 悬停串里也含「归档 seq」⇒ 同批去掉（否则 hover 仍能看到调试串）。
			var clock = histClock(e.time);
			var detailRows = [];
			for (var d1 = 0; d1 < kv.length; d1++) {
				var kvIt = kv[d1] || {};
				detailRows.push(React.createElement("div", { key: "kv" + d1, style: { fontSize: 12, color: pal.meta } }, String(kvIt.k || "") + "：" + String(kvIt.v == null ? "" : kvIt.v)));
			}
			for (var d2 = 0; d2 < lines.length; d2++) {
				detailRows.push(React.createElement("div", { key: "ln" + d2, style: { fontSize: 12, color: pal.body } }, String(lines[d2] == null ? "" : lines[d2])));
			}
			if (subtitle) detailRows.unshift(React.createElement("div", { key: "sub", style: { fontSize: 12, color: pal.meta } }, subtitle));
			return React.createElement("div", {
				"data-nb-hist-card": String(e.seq),
				"data-nb-hist-seq": String(e.seq),
				"data-nb-hist-turn": (e.turn === null || e.turn === undefined) ? "null" : String(e.turn),
				"data-nb-hist-kind": kind || "unknown",
				"data-nb-hist-type": String(e.type || ""),
				"data-nb-hist-clock": clock || undefined,
				"data-family": fam || kind || "unknown",
				"data-notice-palette": hdesc ? hdesc.paletteKey : undefined,
				"data-nb-hist-anchor": rung ? rung.rung : "tail",
				"data-nb-hist-anchor-seq": (rung && typeof rung.seq === "number") ? String(rung.seq) : undefined,
				"data-nb-hist-merged": mergedN ? String(mergedN) : undefined,
				"data-collapsed": open ? undefined : "true",
				className: "dsh-banner",
				style: histShellFace(pal)
			}, [
				React.createElement("div", {
					// ★ `#A34` 步2（G4）：**点击互斥** —— 卡头点击只翻卡身，**不得冒泡**到合成卡容器
					//   （`NoticeMergedCard` 根 div 的 `onClick`，现读 `:4110`）⇒ 否则一次点击同时收起合成卡
					//   = 用户报的 bug（「点击后卡片会折叠 再次点开才能看到展开的横幅」）。
					key: "hd", role: "button", title: open ? "折叠" : "展开",
					onClick: function (ev) { try { ev.stopPropagation(); } catch (e0) { /* 忽略 */ } toggle(); },
					style: { display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13.5, cursor: "pointer",
						userSelect: "none", minHeight: 30, marginBottom: open ? 6 : 0, color: "var(--dsw-alias-label-primary, #e6e8ec)" }
				}, [
					icon ? React.createElement("span", { key: "ico", style: { fontSize: 16, flex: "none", lineHeight: 1 } }, icon) : null,
					React.createElement("span", { key: "bd", style: histBadgeFace(pal) }, badge),
					React.createElement("span", { key: "tt", style: { minWidth: 0, flex: "1 1 auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, title || "（无标题）"),
					amount ? React.createElement("span", { key: "am", style: { color: pal.accent, fontWeight: 700, flex: "none", marginLeft: 4, fontSize: 13, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" } }, amount) : null,
					React.createElement("span", { key: "ar", className: "dsh-arr", style: histArrFace() }, open ? "▾" : "▸")
				]),
				open && detailRows.length ? React.createElement("div", { key: "bd2", style: { display: "flex", flexDirection: "column", gap: 3 } }, detailRows) : null
			]);
		}

		/** 一个分组 ＝ 一个回合的历史条幅（`turn===null` ⇒ 「无回合落点」组，独立标识、禁并入任何回合）
		 *  ★`#A31` 步2：**折叠复用** —— 同组 ≥2 张且 `nsFoldPlan` 判可合成 ⇒ 走既有 `NoticeMergedCard`
		 *  （只写**翻译层**：归档事件 → 组件认的条目形状；`nsNoFold` 的命令·费用族与 `status` 气泡行**仍逐张完整卡**，
		 *  这是既有口径，**不改**）。单条组 ⇒ 完整卡（零折叠）。 */
		function HistoryGroup(props) {
			var turn = props && props.turn !== undefined ? props.turn : null;
			var evs = Array.isArray(props && props.events) ? props.events : [];
			var isOrphan = turn === null || turn === undefined;
			var key = isOrphan ? "null" : String(turn);
			var label = (isOrphan ? "无回合落点 · 历史条幅 " : "回合 " + key + " · 历史条幅 ") + evs.length + " 条";
			var sidV = String((props && props.sid) || "");
			// ★`#A35` 步1：**甲口径归约**（同替换链只留最终态；`merged+kept==total`、每链 1 条、链键互斥）
			var red = histReduce(evs);
			// —— 翻译层（不碰折叠判定）：归约后条目 → `nsFoldPlan` 认的条目形状，附档位与合并数 ——
			var ents = [], i;
			for (i = 0; i < red.kept.length; i++) {
				var cell = red.kept[i];
				var ev = cell.ev || {};
				var pb = ev.data && typeof ev.data === "object" ? ev.data : {};
				var rg = histRungOf(ev);
				ents.push({ kind: String(pb.kind || "unknown"), at: typeof ev.time === "number" ? ev.time : null,
					__histEvent: ev, __rung: rg, __mergedN: cell.merged });
				// 档位计数（面板点名 + 探针取数）
				if (rg.rung === "exact") histRungStat.exact += 1; else if (rg.rung === "turn") histRungStat.turn += 1; else histRungStat.tail += 1;
			}
			histRungStat.cards += red.kept.length;
			histRungStat.merged += red.merged;
			histRungStat.at = Date.now();
			try {
				// ★`#A35` 步2：**面板点名串**（与 `FoldKeepCard` 的 `useHintReadout()` **同一算式**）——
				//   面板未打开时也能机械取到"面板会渲染什么"（零 UI 元素；`data-notice-hint` 仍只在面板里）。
				var _pc = String(storeRenderState.hint || "");
				if (histRungStat.tail > 0) _pc = _pc ? (_pc + ",hist-anchor-tail") : "hist-anchor-tail";
				window.__DSH_NOTICE_HIST__ = { exact: histRungStat.exact, turn: histRungStat.turn, tail: histRungStat.tail,
					cards: histRungStat.cards, merged: histRungStat.merged, written: red.total, panelCode: _pc };
			} catch (eH) { /* 无 window ⇒ 只留模块态 */ }
			var plan = nsFoldPlan(ents);
			// ⚠️ **折叠族成员必须用"下标"标记**：`nsFoldPlan` 返回的是**同引用对象**，但把它当对象键会串成
			//   `"[object Object]"`（同一键）⇒ 除首个折叠成员外**全部被误判成折叠族**而漏渲染（实测 `cad7bc40`
			//   折叠态只出 37 张、应 48 张）⇒ 改用 `plan.fold.indexOf(ents[i])`（**引用相等**）。
			var isFold = [];
			if (plan.merged) for (i = 0; i < ents.length; i++) isFold[i] = (plan.fold.indexOf(ents[i]) >= 0);
			var mergedEl = plan.merged ? React.createElement(NoticeMergedCard, {
				key: "mg", ents: plan.fold, stateKey: "histgrp#" + sidV + "#" + key,
				nodeKey: "hist-" + sidV + "#" + key, nodeId: null, t: props && props.t,
				renderItem: function (ent, k2, cap) {
					var card = React.createElement(HistoryCard, { key: k2, event: (ent && ent.__histEvent) || {}, rung: ent && ent.__rung, mergedN: ent && ent.__mergedN });
					if (cap) return React.createElement("div", { key: k2, className: "dsh-merged-hi", "data-merged-hi": String((ent && ent.kind) || ""), style: { maxHeight: NS_FOLD_CAP, overflow: "hidden" } }, card);
					return React.createElement("div", { key: k2, className: "dsh-merged-item", "data-merged-item": k2, "data-merged-item-kind": String((ent && ent.kind) || ""), style: NS_ITEM_FACE }, card);
				}
			}) : null;
			// 顺序：按原条目序输出；折叠族在其**首个成员位置**渲染合成卡（其余成员由合成卡承载），命令·费用族逐张
			var body = [], placedMerged = false;
			for (i = 0; i < ents.length; i++) {
				var ent = ents[i];
				if (isFold[i] === true) {
					if (!placedMerged) { body.push(mergedEl); placedMerged = true; }
					continue;
				}
				body.push(React.createElement(HistoryCard, { key: String((ent.__histEvent && ent.__histEvent.seq) || i), event: ent.__histEvent || {}, rung: ent.__rung, mergedN: ent.__mergedN }));
			}
			return React.createElement("div", {
				"data-nb-hist-group": key,
				"data-nb-hist-count": String(evs.length),
				"data-nb-hist-sid": sidV,
				"data-nb-hist-fold": plan.merged ? String(plan.fold.length) : "0",
				"data-nb-hist-kept": String(red.kept.length),
				"data-nb-hist-merged-raw": String(red.merged),
				style: { margin: "6px 0", padding: "4px 6px", border: "1px dashed rgba(148,163,184,0.45)", borderRadius: "6px",
					background: "rgba(148,163,184,0.06)" }
			}, [
				React.createElement("div", { key: "h", "data-nb-hist-group-label": key,
					style: { fontSize: "11px", fontWeight: 600, color: isOrphan ? "#dc2626" : "var(--dsh-text-2, #64748b)", marginBottom: "2px" } }, label),
				React.createElement("div", { key: "b", style: { display: "flex", flexDirection: "column", gap: 6 } }, body)
			]);
		}

		function histHint(kind, text) {
			return React.createElement("div", {
				"data-nb-hist-hint": kind,
				style: { margin: "6px 0", padding: "4px 8px", border: "1px dashed rgba(148,163,184,0.6)", borderRadius: "6px",
					fontSize: "12px", color: "var(--dsh-text-2, #64748b)" }
			}, text);
		}

		/** 回合尾行槽的 list 贡献：owner props = `{turn: TurnLocation, seq, openFile}`（宿主清单见 `计划.md §4.3`） */
		/* ★0.11.52（P4k）：**回合折叠判定（回合边界法）** —— turn-tail 行尾号=回合号；向前遍历同列 previousElementSibling
		   （≤40，保留 data-* 判断），遇 data-chat-flow-kind="turn-process" 且 node-key 以 turn-process<turnNo> 结尾
		   即回合边界；收集边界内自身/子树含 [aria-expanded] 或 [data-step-process-body] 的候选行。
		   folded=候选非空且全部候选都有隐藏体（hidden 属性或内容 h=0）且无 aria-expanded=true；
		   无边界/无候选 ⇒ unknown（fail-open，不藏）。 */
		function nbFoldVerdictOfRow(row, turnNoHint) {
			var out = { turn: null, seq: null, state: "unknown", reason: "no-row", rowKey: "", candidates: 0, boundary: false };
			try {
				if (!row || !row.getAttribute) return out;
				var rk = String(row.getAttribute("data-chat-node-key") || row.getAttribute("data-chat-flow-key") || "");
				out.rowKey = rk.slice(0, 24);
				var tm = rk.match(/turn-tail(\d+)$/);
				if (tm) { try { out.turn = parseInt(tm[1], 10); } catch (e0) { out.turn = null; } }
				if (out.turn === null && turnNoHint != null) out.turn = Number(turnNoHint);
				if (out.turn === null || !isFinite(out.turn)) { out.state = "unknown"; out.reason = "no-row"; return out; }
				var turnNo = out.turn;
				out.seq = String(turnNo);
				var boundRe = new RegExp("turn-process" + turnNo + "$");
				var cands = [], hitBoundary = false;
				var sib = row.previousElementSibling, steps = 0;
				while (sib && steps < 40) {
					steps += 1;
					var kind = "", nk = "";
					try { kind = String(sib.getAttribute("data-chat-flow-kind") || ""); } catch (e1) { kind = ""; }
					try { nk = String(sib.getAttribute("data-chat-node-key") || ""); } catch (e2) { nk = ""; }
					if (kind === "turn-process" && boundRe.test(nk)) { hitBoundary = true; break; }
					var hasMark = false;
					try { hasMark = !!(sib.querySelector && (sib.querySelector("[aria-expanded]") || sib.querySelector("[data-step-process-body]"))); } catch (e3) { hasMark = false; }
					if (hasMark) cands.push(sib);
					sib = sib.previousElementSibling;
				}
				out.boundary = hitBoundary;
				out.candidates = cands.length;
				if (!hitBoundary) { out.state = "unknown"; out.reason = "no-boundary"; return out; }
				if (!cands.length) { out.state = "unknown"; out.reason = "no-sibling"; return out; }
				var allHidden = true, anyVisible = false, anyAriaTrue = false;
				for (var i = 0; i < cands.length; i++) {
					var c = cands[i];
					var cHidden = false, cVis = false, cAria = false;
					try {
						var bnl = c.querySelectorAll("[data-step-process-body]");
						for (var bi = 0; bi < bnl.length; bi++) {
							var b = bnl[bi];
							var hid = false;
							try { hid = !!(b.getAttribute && b.getAttribute("hidden") !== null); } catch (e4) { hid = false; }
							var bh = 0; try { bh = b.getBoundingClientRect ? b.getBoundingClientRect().height : (b.offsetHeight || 0); } catch (e5) { bh = 0; }
							if (hid || bh <= 0) cHidden = true; else cVis = true;
						}
					} catch (e6) { cHidden = false; }
					try { cAria = c.querySelectorAll('[aria-expanded="true"]').length > 0; } catch (e7) { cAria = false; }
					if (!cHidden) allHidden = false;
					if (cVis && !cAria) anyVisible = true;
					if (cAria) anyAriaTrue = true;
				}
				if (allHidden && !anyAriaTrue && !anyVisible) { out.state = "folded"; out.reason = "hidden-body"; }
				else if (anyAriaTrue || anyVisible || !allHidden) { out.state = "expanded"; out.reason = anyAriaTrue ? "aria-true" : "aria-false"; }
				else { out.state = "unknown"; out.reason = "no-sibling"; }
				return out;
			} catch (e) { return out; }
		}
		/* ★0.11.49（P4h）：回合折叠判定 hook —— 从本 turnTail 栈出发找同 turn 容器（含 [data-step-process-body]
		   或折叠按钮 [aria-expanded] 的祖先，最多 6 层）；folded = 存在 hidden 内容体且无 aria-expanded=true 的可见过程体。
		   fail-open：拿不到任何标记 ⇒ "unknown"（不藏）。MutationObserver(body 属性) 150ms 节流 + resize 触发重算。 */
		function useTurnFolded(turnNo) {
			var foldedState = React.useState("unknown");
			var rootRef = React.useRef(null);
			var cachedRowRef = React.useRef(null);
			var anchoredRef = React.useRef(false);
			var mountedState = React.useState(0);
			var mountedRing = mountedState[1];
			var lastVerdictRef = React.useRef(null);
			var refCbRef = React.useRef(null);
			if (!refCbRef.current) {
				refCbRef.current = function (el) {
					rootRef.current = el || null;
					if (el && !anchoredRef.current) { anchoredRef.current = true; try { mountedRing(function (v) { return v + 1; }); } catch (eRB) { /* 忽略 */ } }
					if (!el) anchoredRef.current = false;
				};
			}
			/* ★0.11.53（P4l）：**真实行锚兜底** —— ref.current 在真实 turntail 路径可能无 DOM 锚（closest=null），
			   用 node-key 尾号查询并缓存，避免每次全量扫。 */
			function resolveRow() {
				try {
					var el = rootRef.current;
					if (el && el.closest) { var r0 = el.closest('[data-chat-flow-kind="turn-tail"]'); if (r0) { cachedRowRef.current = r0; return r0; } }
					if (cachedRowRef.current && cachedRowRef.current.isConnected) return cachedRowRef.current;
					if (turnNo == null || typeof document === "undefined" || !document.querySelector) return null;
					var q = null;
					try { q = document.querySelector('[data-chat-node-key="turn-tail' + turnNo + '"]'); } catch (eR0) { q = null; }
					if (!q) { try { q = document.querySelector('[data-chat-node-key$="turn-tail' + turnNo + '"]'); } catch (eR1) { q = null; } }
					if (!q) { try { q = document.querySelector('[data-chat-flow-kind="turn-tail"][data-chat-node-key*="turn-tail' + turnNo + '"]'); } catch (eR2) { q = null; } }
					if (!q) {
						try {
							var all = document.querySelectorAll('[data-chat-flow-kind="turn-tail"]');
							var re = new RegExp("turn-tail" + turnNo + "$");
							for (var i = 0; i < all.length; i++) { try { if (re.test(String(all[i].getAttribute("data-chat-node-key") || ""))) { q = all[i]; break; } } catch (eR3) { /* 忽略 */ } }
						} catch (eR4) { q = null; }
					}
					if (q) cachedRowRef.current = q;
					return q || null;
				} catch (e) { return null; }
			}
			React.useEffect(function () {
				var alive = true;
				var timer = null;
				function compute() {
					try {
						var el = rootRef.current;
						var verdict = "unknown";
						if (el && el.closest) {
							/* ★0.11.50（P4i）：**列内兄弟行**判定 —— turn-tail 行向上 6 层是整列（含全列 process body，必 unknown）；
							   改为 row.parentElement 内向前找同回合 process 兄弟行（不依赖 hash 类名）。 */
							var row = resolveRow();
							var v = nbFoldVerdictOfRow(row, turnNo);
							verdict = v.state;
							/* ★0.11.53（P4l）：TLDBG.fold **无条件写**（含 no-row/unknown），条目缺失则创建。 */
							try {
								if (typeof window !== "undefined") {
									window.__DSH_NOTICE_TLDBG__ = window.__DSH_NOTICE_TLDBG__ || {};
									var tk = String(turnNo);
									window.__DSH_NOTICE_TLDBG__[tk] = window.__DSH_NOTICE_TLDBG__[tk] || { turn: turnNo };
									window.__DSH_NOTICE_TLDBG__[tk].fold = { state: v.state, reason: v.reason, candidates: v.candidates, boundary: v.boundary, rowKey: v.rowKey, anchored: !!(row) };
								}
							} catch (eTLF) { /* 忽略 */ }
						}
						try { window.__DSH_NOTICE_FOLD__ = window.__DSH_NOTICE_FOLD__ || {}; window.__DSH_NOTICE_FOLD__[String(turnNo)] = verdict; } catch (e6) { /* 忽略 */ }
						if (alive && lastVerdictRef.current !== verdict) { lastVerdictRef.current = verdict; foldedState[1](verdict); }
					} catch (e7) { if (alive) foldedState[1]("unknown"); }
				}
				function sched() {
					if (timer) return;
					timer = setTimeout(function () { timer = null; compute(); }, 150);
				}
				/* ★0.11.53（P4l）：未知态被观察变化触发时立即重算（不等节流）—— 历史重渲/挂载后尽快收敛。 */
				function schedForce() {
					try { if (lastVerdictRef.current === "unknown" || lastVerdictRef.current === null) compute(); else sched(); } catch (eSF) { sched(); }
				}
				compute();
				var mo = null;
				try {
					if (typeof MutationObserver === "function") { mo = new MutationObserver(schedForce); mo.observe(document.body, { attributes: true, attributeFilter: ["hidden", "aria-expanded", "style", "class"] }); }
				} catch (e8) { mo = null; }
				try { window.addEventListener("resize", sched); } catch (e9) { /* 忽略 */ }
				return function () {
					alive = false;
					try { if (mo) mo.disconnect(); } catch (e10) { /* 忽略 */ }
					try { window.removeEventListener("resize", sched); } catch (e11) { /* 忽略 */ }
					try { if (timer) clearTimeout(timer); } catch (e12) { /* 忽略 */ }
				};
			}, [turnNo, mountedState[0]]);
			return [foldedState[0], refCbRef.current];
		}
		function HistoryTurnTail(props) {
			// ★0.2.2 现读：会话身份由槽位 kit 直接给（`props.sessionId`），**不是** `currentSessionId()` ——
			//   后者走 `ctx.get("sessions").list.getSnapshot()`（0.1.2 面）在 0.2.2 上返回 `null`
			//   ⇒ 只用旧路径会让本槽恒返回 null（实测：组件被调用、`props.turn.turn` 正常、`cur:null`）。
			var sid = (props && typeof props.sessionId === "string" && props.sessionId) ? props.sessionId : currentSessionId();
			// ★`#A40` 代际门：`props.sessionId` 是 0.2.2 turnTail list 面独有 ⇒ 以此判定是否启用"回合级迁槽"
			if (props && typeof props.sessionId === "string" && props.sessionId) histTurnSlotMode = true;
			if (sid) noteSessionIdFromProps(sid);   // ★A24：把 0.2.2 的 props 会话身份回报给模块级缓存（store 取数用）
			var dataState = React.useState(null);
			var data = dataState[0];
			var setData = dataState[1];
						// ★`#A40`：**订阅 store** —— 回合级活卡由本槽渲染，store 快照后到时必须重渲染（否则永不出现）
			var storeRingTL = React.useState(0);
			React.useEffect(function () {
				var un = null;
				try { un = subscribeStore(function () { storeRingTL[1](function (v) { return (v + 1) % 1000000; }); }); } catch (eS) { /* 订阅层不可用 ⇒ 只按当次渲染 */ }
				return function () { try { if (un) un(); } catch (e0) { /* 忽略 */ } };
			}, []);
React.useEffect(function () {
				var alive = true;
				if (!sid) return function () {};
				histFetch(sid).then(function (res) { if (alive && res) setData({ sid: sid, res: res }); });
				return function () { alive = false; };
			}, [sid, storeRingTL[0]]);
			var turnNo = null;
			try { if (props && props.turn && typeof props.turn.turn === "number") turnNo = props.turn.turn; } catch (e) { turnNo = null; }
			/* ★0.11.49（P4h）：回合折叠判定（fail-open：unknown ⇒ 不藏）。 */
			var __foldHook = useTurnFolded(turnNo);
			var turnFolded = __foldHook[0];
			var turnStackRef = __foldHook[1];
			if (!sid) return null;

			// ★`#A74`：**常驻宿主登记**（挂载即登记；最大回合变化时唤醒同侪 ⇒ 常驻块"搬家"到最新回合尾）
			React.useEffect(function () {
				if (turnNo === null) return function () { };
				var before = residentMaxTurn();
				residentAdd(turnNo);
				if (residentMaxTurn() !== before) { try { notifyStore(); } catch (eR) { /* 忽略 */ } }
				return function () {
					var b = residentMaxTurn();
					residentDel(turnNo);
					if (residentMaxTurn() !== b) { try { notifyStore(); } catch (eR2) { /* 忽略 */ } }
				};
			}, [turnNo]);
			// ★`#A74`：**常驻状态/告警块**（只在最大回合实例渲染；数据驱动，无"活动才显示"兜底）
			// ★0.11.19（b.1）：本常驻块是**状态卡区块的唯一渲染点**（锚点节点分支已不再构造 —— 流式期不出现、
			//   不混入正文）；回合结束（`turn/end` 发布 `turn-tail` 行）后 `residentOwner()` 从 node 臂切回
			//   turn 臂，本块即固定出现在**最新回合尾**；诊断属性 `data-notice-statecard-*` 原样保留。
			var residentBlock = null;
			try {
				var __owner = residentOwner();
				if (turnNo !== null && __owner.kind === "turn" && __owner.turn === turnNo) {
					var scAllR = storeStateCards();
					var scModeR = storeStateCardMode();
					var shownR = [];
					for (var rk = 0; rk < scAllR.length; rk++) {
						var sccR = scAllR[rk];
						if (!sccR || typeof sccR !== "object") continue;
						if (String(sccR.kind) === "alert" && String(sccR.scope) !== "session" && scModeR === "session") continue;
						shownR.push(sccR);
					}
					residentBlock = stateCardBlockEl(shownR, "resident", null);
				}
			} catch (eRB) { residentBlock = null; }
			// 诊断面（可判据取数）：phase ∈ loading / ok / no-archive / unavailable / stale
			//   `data-nb-hist-gt` = 归档 turn 组号清单（截断 200 字符），供「组号逐一相等」类判据在**渲染前后**都能取
			var phase = !data ? "loading" : (data.sid !== sid ? "stale" : (data.res && data.res.ok === true ? (data.res.hasArchive === true ? "ok" : "no-archive") : "unavailable"));
			var dbg = { "data-nb-hist-tail": turnNo === null ? "null" : String(turnNo), "data-nb-hist-phase": phase, "data-nb-hist-sid": sid };
			if (!data || data.sid !== sid) return React.createElement("div", dbg);
			var res = data.res || {};
			if (res.ok === true) {
				dbg["data-nb-hist-gt"] = (Array.isArray(res.groups) ? res.groups : []).map(function (g) { return g && g.turn === null ? "null" : String(g && g.turn); }).join(",").slice(0, 200);
				dbg["data-nb-hist-count"] = String(res.count === undefined ? -1 : res.count);
			} else {
				dbg["data-nb-hist-reason"] = String(res.reason || (res.error && res.error.message) || "").slice(0, 120);
			}
			var groups = Array.isArray(res.groups) ? res.groups : [];
			var out = [];
			// ★`#A40`：**回合级活卡**在本回合尾行渲染（`turnTail` 通道 ⇒ 首次加载即可见，不受 `["process",…]` 折叠影响）。
			//   **与历史卡同槽禁双显**：同一 `(kind,≈时间)` 或同 `anchorSeq` 已由历史卡渲染者跳过（`seen` 表）。
			try {
				var tlKeys = storeTurnLevelKeys(turnNo);
				/* ★0.11.19（b.5）：命中 commandId 再解析（**当前锚点宇宙内**有命令行锚）的条目已改由 node 通道渲染
				   （见 storeAlignAll 新框架路由），本槽只负责"无锚时的既有兜底" ⇒ 从待渲键里剔除，避免同卡双渲；
				   ★0.11.20（P3b）：b.2 尾副本区块已按用户要求移除 ⇒ 本剔除即"同卡只渲一次"的最终口径：
				   命中卡只走 node（过程组折叠时随之不可见，属去重后的已知取舍，交 P3 验证线观察）。
				   ⚠️ 判据必须与 storeAlignAll 的 `builtSet` 同源（都用 cmdSeqUniverseOf）——否则会"剔了却没路由"⇒ 卡消失。
				   legacy-render 回退位下不剔除（逐字维持旧行为）。失败 ⇒ 按原键渲染（最坏双渲，不丢卡）。 */
				var _b5Drop = 0;
						// ★任务 #400 批（用户现场）：用户主动队列卡只留**当前回合最新一张**（旧卡/历史回合卡不进回合尾通道），
						//   否则手机端同一回合尾栈堆 3 张×425px（实测 stackH=1356），正文与卡堆之间出现大间隔；重载后不再新增故正常。
						var _tqGlobalKey = null, _tqGlobalAt = -1;
						try { for (var _qi = 0; _qi < ((tlKeys && tlKeys.length) || 0); _qi++) { var _qe = storeState.byKey[tlKeys[_qi]]; if (!_qe || !(typeof _qe.queueOrigin === "string" && _qe.queueOrigin) || String(_qe.kind || "") !== "queue") continue; var _qa = Number(_qe.at) || 0; if (_qa > _tqGlobalAt) { _tqGlobalAt = _qa; _tqGlobalKey = tlKeys[_qi]; } } } catch (eQT) { /* 忽略 */ }
				try {
					if (storeSpatialOn() && tlKeys && tlKeys.length) {
						var _tlKeep = [];
						for (var _bi = 0; _bi < tlKeys.length; _bi++) {
							var _be = storeState.byKey[tlKeys[_bi]];
								if (_be && typeof _be.queueOrigin === "string" && _be.queueOrigin && String(_be.kind || "") === "queue") {
									// ★任务 #400（用户现场：多张卡导致卡间空白不均匀）⇒ **只渲染全局最新一张**（不依赖回合号，避免被回合推进吞掉）
									var _bt = (_be.turn != null && isFinite(Number(_be.turn))) ? Number(_be.turn) : null;
								}
							// ★任务 #400 批：用户主动/派发类队列卡（queueOrigin）不因 commandId 被剔出回合尾通道
							if (_be && !(typeof _be.queueOrigin === "string" && _be.queueOrigin) && typeof _be.commandId === "string" && _be.commandId && cmdSeqUniverseOf(_be.commandId) != null) { _b5Drop += 1; continue; }
							_tlKeep.push(tlKeys[_bi]);
						}
						if (_b5Drop > 0) tlKeys = _tlKeep;
					}
				} catch (eB5) { /* 剔除失败 ⇒ 按原键渲染（最坏双渲，不丢卡） */ }
				/* ★0.11.20（P3b）：**b.2 回合尾副本区块已删除**（用户 2026-11-28 验收：同一张卡出现两份 ⇒ 重复区块）——
				   同一张卡只由一条通道渲染一次：命中 b.5 的卡走 node，其余回合级卡走本回合级桶。
				   `TLDBG.tailcopy` 字段保留空值 0（探针兼容），不再有 tailcopyKeys 写入与 `data-notice-tailcopy` 容器。 */
				var seenSig = {}, seenSeq = {}, hi, hv;
				for (hi = 0; hi < groups.length; hi++) {
					if (!groups[hi] || groups[hi].turn !== turnNo) continue;
					var gev = Array.isArray(groups[hi].events) ? groups[hi].events : [];
					for (var gj = 0; gj < gev.length; gj++) {
						hv = gev[gj] || {};
						var hb = hv.data && typeof hv.data === "object" ? hv.data : {};
						seenSig["k|" + String(hb.kind || "") + "|" + String(Math.round((typeof hv.time === "number" ? hv.time : 0) / 2000))] = 1;
						if (typeof hv.seq === "number") seenSeq[hv.seq] = 1;
					}
				}
				/* ★`#A65` 诊断面（只读，零行为影响）：`window.__DSH_NOTICE_TLDBG__[turn]` 记
				 * 「本轮 turnTail 拿到的 key 数 / 实际渲染数 / 被跳过原因 / 被 b.5 改走 node 数」——
				 * 用于定位「turn=null 的卡（restart/queue）为何只走 node 槽且落在隐藏容器里」。
				 * `tailcopy` 恒 0：0.11.20 起尾副本区块已移除（保留字段供旧探针兼容）。 */
				try {
					window.__DSH_NOTICE_TLDBG__ = window.__DSH_NOTICE_TLDBG__ || {};
					window.__DSH_NOTICE_TLDBG__[String(turnNo)] = { turn: turnNo, lastTurn: storeTurnLevelCache.lastTurn, keys: (tlKeys || []).length, rendered: 0, skipped: [], tailcopy: 0, b5drop: _b5Drop };
				} catch (e0) { /* 忽略 */ }
				if (tlKeys && tlKeys.length) {
					/* ★0.11.38（P3v）：**结构修复** —— 同一 turn-tail 父容器里多张卡不再各输出独立 sibling 包装
					   （宿主给每个 sibling 同一位置 ⇒ 视觉重叠、marginTop 补丁会被重渲染覆盖），
					   改为**一个 data-notice-stack 纵向栈容器**（flex column gap 8），卡作为子项按顺序排列。 */
					var tlCards = [];
					for (var ti = 0; ti < tlKeys.length; ti++) {
						var te = storeState.byKey[tlKeys[ti]];
						if (!te) { try { window.__DSH_NOTICE_TLDBG__[String(turnNo)].skipped.push(tlKeys[ti] + ":missing"); } catch (e1) {} continue; }   /* 被丢弃 ⇒ 只少这一张（per-emitter 隔离） */
						/* ★0.11.49（P4h）：任务折叠时**只隐藏 queue 卡**（restart/ledger 等照旧）；展开后恢复。
						   ★0.11.69（任务 #400，2026-12-07）：改为**只隐藏历史回合**的 queue 卡 —— 入队/派发/queue list 卡
						   的落点是"入队时的最后回合"（通常就是最新回合）；若最新回合也被折叠（0.11.68 起折叠判定可判出），
						   旧规则会把**所有** queue 卡系统性隐藏（实测 TLDBG skipped=["queue:folded"]，用户报"队列横幅全消失"）。
						   现口径：最新回合的 queue 卡折叠时仍显示（用户可见）；历史回合的旧 queue 卡维持隐藏（防堆积）。
						   lastTurn 未知（null）⇒ fail-open 显示（宁可多显一张，不可整类消失）。 */
						var _tqIsLatestTurn = (storeTurnLevelCache.lastTurn == null) || (Number(turnNo) === Number(storeTurnLevelCache.lastTurn));
						var _tqUserOrigin = (typeof te.queueOrigin === "string" && te.queueOrigin);
						if (turnFolded === "folded" && String(te.kind) === "queue" && !_tqUserOrigin && !_tqIsLatestTurn) { try { window.__DSH_NOTICE_TLDBG__[String(turnNo)].skipped.push("queue:folded"); } catch (eF1) { /* 忽略 */ } continue; }
						var tsig = "k|" + String(te.kind || "") + "|" + String(Math.round((typeof te.at === "number" ? te.at : 0) / 2000));
						if (seenSig[tsig]) { try { window.__DSH_NOTICE_TLDBG__[String(turnNo)].skipped.push(String(te.kind) + ":hist-sig"); } catch (e2) {} continue; }                                     /* 与历史卡同卡 ⇒ 只渲一处 */
						if (typeof te.anchorSeq === "number" && seenSeq[te.anchorSeq]) { try { window.__DSH_NOTICE_TLDBG__[String(turnNo)].skipped.push(String(te.kind) + ":hist-seq"); } catch (e3) {} continue; }
						try { window.__DSH_NOTICE_TLDBG__[String(turnNo)].rendered += 1; window.__DSH_NOTICE_TLDBG__[String(turnNo)].skipped.push(String(te.kind) + ":rendered"); } catch (e4) {}
											// ★任务 #400：同回合多张用户队列卡都出卡；非最新一张强制折叠（56px），避免堆成 3×425px
					try {
						if (te && typeof te.queueOrigin === "string" && te.queueOrigin && String(te.kind) === "queue" && te.turn != null) {
							var _tqTx = Number(te.turn), _tqTa = Number(te.at) || 0, _tqMax = 0;
							for (var _tqi = 0; _tqi < tlKeys.length; _tqi++) { var _tqx = storeState.byKey[tlKeys[_tqi]]; if (!_tqx || !(typeof _tqx.queueOrigin === "string" && _tqx.queueOrigin) || String(_tqx.kind || "") !== "queue") continue; if (Number(_tqx.turn) !== _tqTx) continue; var _tqa = Number(_tqx.at) || 0; if (_tqa > _tqMax) _tqMax = _tqa; }
							te.__forceFold = _tqMax > 0 && _tqTa < _tqMax;
						}
					} catch (eTF) { /* 忽略 */ }
					tlCards.push(React.createElement(NoticeBannerView, {
							key: "tl" + String(ti),
							node: { key: String(props && props.seq ? props.seq : "") + "#tl" + ti, id: (props && props.id) || null,
								kind: "notice-banner", data: Object.assign({}, te, { __routed: "turntail", __anchorSource: te.__anchorSource || "turn" }) },
							t: props && props.t
						}));
					}
					if (tlCards.length) out.push(React.createElement("div", {
						key: "tlstack" + String(turnNo),
						ref: turnStackRef,
						"data-notice-stack": "1",
						"data-notice-stack-kind": "turntail",
						style: { display: "flex", flexDirection: "column", gap: 8, width: "100%" }
					}, tlCards));
					dbg["data-nb-hist-tl"] = String(tlKeys.length);
				}
				if (_b5Drop > 0) dbg["data-nb-hist-tl-b5drop"] = String(_b5Drop);   /* ★0.11.19（b.5）：本轮被改走 node 通道的回合级卡数 */
			} catch (eTL) { /* 回合级渲染失败绝不影响历史卡 */ }
			if (res.ok === true) {
				for (var i = 0; i < groups.length; i++) {
					if (groups[i] && groups[i].turn === turnNo) out.push(React.createElement(HistoryGroup, { key: "g" + String(turnNo), turn: turnNo, events: groups[i].events, sid: sid }));
				}
			}
			if (histLatch.sid !== sid) { histLatch.sid = sid; histLatch.done = false; }
			if (!histLatch.done) {
				histLatch.done = true;
				if (res.ok !== true) {
					out.push(React.createElement("div", { key: "hint-unavail" }, histHint("archive-unavailable", "历史条幅：归档不可用（" + String(res.reason || "unknown") + "）")));
				} else {
					var orphan = null;
					for (var j = 0; j < groups.length; j++) if (groups[j] && groups[j].turn === null) orphan = groups[j];
					if (orphan) out.push(React.createElement(HistoryGroup, { key: "g-orphan", turn: null, events: orphan.events, sid: sid }));
					if (res.hasArchive !== true) out.push(React.createElement("div", { key: "hint-none" }, histHint("no-archive", "历史条幅：无归档（该会话未被归档器收录，迁移后没有历史条幅可显）")));
				}
			}
			if (residentBlock) out.push(React.createElement("div", { key: "resident" }, residentBlock));
			/* ★0.11.20（P3b ③ 骨架）：**最后回合尾的底部安全间距**（只在最大回合实例补；与尾锚栈同一函数/开关，
			   仅写自家容器 padding-bottom；量不到/开关关 ⇒ 0 ⇒ 逐字零变化）。 */
			try {
				if (residentBlock) {
					var __nbPadR = nbBottomPad();
					if (__nbPadR) { dbg["data-notice-bottom-pad"] = String(__nbPadR); dbg.style = { paddingBottom: __nbPadR + "px" }; }
				}
			} catch (eNB2) { /* 底部间距失败绝不影响渲染 */ }
			if (!out.length) return React.createElement("div", dbg);
			return React.createElement("div", dbg, out);
		}


		/* ==========================================================================================
		 * ★批15（`#77`；2026-10-17）：**未定位区「计数与渲染同源」** —— 单一判据 `nsCardDropped()`。
		 *   §g 目的与背景（要解决什么）：`storeAlignAll().unplacedKeys` 是**对齐侧**的未定位键集，
		 *   而渲染时每一张卡还会被它**自己的渲染判据再过滤一次**（`kind==="compat"` 且
		 *   已关闭(done)/当前全域 OK ⇒ `return null`，见本文件下方 compat 分支）。旧实现直接拿
		 *   `unplacedKeys.length` 当计数 ⇒ **头行写 N、展开却只有 N−1 张**（用户 `#77` 逐字：
		 *   「卡片展开只有8张 是不是那个不显示的卡也算进去了？」—— 答：**是**）。
		 *   ⇒ 现在先按**同一判据**过滤出"**实际可渲染**"的子集，头行 N 与 `data-notice-unplaced`
		 *   **都取该数组长度**，渲染也**直接用同一数组**（**禁再单独读 store 计数**：
		 *   `store.counters.unplaced` / `storeAlignAll().unplacedKeys.length` 均**不再**作本区计数）。
		 *   数据来源仍是既有 `/host-compat` `status`（**零新通道 / 零新键 / 零新请求**）：
		 *   compat 卡本体每次拿到新快照即 `nsCompatPublish()`，未定位区（尾锚点）订阅同一快照
		 *   ⇒ 两处**读同一份判据输入**，不再各算一次。
		 */
		var nsCompatPub = null;            /* compat 状态快照（未定位区按它判"可渲染"；null = 未取到） */
		var nsCompatPubSubs = [];
		var nsCompatReq = null;            /* 单次 status 请求（模块级去重：整页只发一次，零 token） */
		function nsCompatPublish(s) {
			nsCompatPub = s || null;
			for (var _pi = 0; _pi < nsCompatPubSubs.length; _pi++) { try { nsCompatPubSubs[_pi](nsCompatPub); } catch (e) { /* 订阅者异常绝不影响渲染 */ } }
		}
		/** **唯一取数口**：/host-compat `status`（既有端点；整页去重；失败不抛、保持 null ⇒ fail-open 照旧渲染）。 */
		function nsCompatEnsure() {
			if (nsCompatReq) return nsCompatReq;
			nsCompatReq = compatRpc("status", {}).then(function (res) {
				if (!res || res.ok !== true || !res.value || typeof res.value !== "object") { nsCompatReq = null; return null; }
				var v = res.value;
				var hv = v.host && v.host.version ? String(v.host.version) : "";
				var sig = typeof v.capabilitySignature === "string" ? v.capabilitySignature : "";
				var d = v.dismiss && typeof v.dismiss === "object" ? v.dismiss : null;
				var off = !!(d && String(d.hostVersion || "") === hv && String(d.capabilitySignature || "") === sig);
				var gs = (typeof v.state === "string") ? v.state : "";
				if (!nsCompatPub) nsCompatPublish({ phase: off ? "done" : "idle", hostVersion: hv, signature: sig, globalState: gs, error: null });
				return nsCompatPub;
			});
			return nsCompatReq;
		}
		/** 订阅**同一份**快照（未定位区 / 各 compat 卡皆走此口 ⇒ 判据输入单一出处） */
		function nsCompatPubUse() {
			var st = React.useState(nsCompatPub);
			React.useEffect(function () {
				var cb = function (v) { st[1](v); };
				nsCompatPubSubs.push(cb);
				nsCompatEnsure();   /* 首个订阅者即触发（去重） */
				return function () { var j = nsCompatPubSubs.indexOf(cb); if (j >= 0) nsCompatPubSubs.splice(j, 1); };
			}, []);
			return st[0];
		}
		/** **唯一判据**：该卡是否"被渲染判据挡掉" —— 既用于**计数过滤**，也用于卡本体 `return null`（同一处、同一式）。 */
		function nsCardDropped(kind, compat) {
			return kind === "compat" && !!compat && (compat.phase === "done" || compat.globalState === "OK");
		}
		/** 未定位条目 ⇒ **实际可渲染**子集（保持原顺序；计数与渲染**同源**于此数组） */
		function nsUnplacedRenderable(ents, compat) {
			var out = [];
			for (var _ui2 = 0; _ui2 < ents.length; _ui2++) {
				if (!nsCardDropped(ents[_ui2] && ents[_ui2].kind, compat)) out.push(ents[_ui2]);
			}
			return out;
		}

		/* ==========================================================================================
		 * P1-2 客户端换源（设计稿 §4 三段式 + §5 外观零变化 + R8 降级）
		 *   · 数据来源 = 自有 store（经既有 `/host-compat` 路由 → `notice/list`，**不新增通道**）；
		 *   · 三段式：① 活动驱动刷新（任何会话事件顺带刷新，含一次 700ms 尾随刷新，覆盖
		 *     "命令 handler 在 command/done 之前写条目"的场景；0.11.26 起再加“用户提交/命令活动”后的
		 *     短突发刷新 +500/+1500/+3000ms 各一次，见 `storeBurstArm`）② 绝对时间戳 + 本地自绘
		 *     （`at`/`ttlMs` 由本地判定可见性，零请求）③ 空闲兜底轮询 `pollMs`（0.11.26 起默认 2500，
		 *     `localStorage["dsh-notice-pollMs"]` 可配；`0` = 仅活动刷新；隐藏即停；
		 *     失败退避 5→15→60s；连续失败静默 —— 不打日志、不上屏）；
		 *   · **渲染接入**（关键取舍）：store 条目**不是**会话事件 ⇒ 宿主事件驱动引擎无法凭空建节点。
		 *     做法 = **锚定到"创建后的下一个真实事件"**（`entry.at <= event.time` 的最早事件）：
		 *     命令类条目由紧随其后的 `command/done` 锚定、回合类条目由后续 step/turn 事件锚定
		 *     ⇒ 卡片仍渲染在消息流内、仍用 `kind:"notice-banner"` 视图槽（**CSS/外观零变化**）；
		 *   · 未取到 service / 取数失败 / 条目全坏 ⇒ **渲染空气**（不 throw、不 pending、不重试风暴）。
		 * ========================================================================================== */

		/** 轮询间隔（可配；0 = 仅活动刷新）—— 0.11.45 起默认 2000ms（0.11.26 起 2500ms；修 P3j restart 卡 ≈9.7s 迟到：
		 *  命令→store 写入后最坏 2.5s 内被取到；隐藏即停 / 失败退避 / localStorage 覆盖语义全部保留）。 */
		var NOTICE_POLL_MS = (function () {
			try {
				var raw = window.localStorage ? window.localStorage.getItem("dsh-notice-pollMs") : null;
				var n = raw == null ? NaN : parseInt(raw, 10);
				return isFinite(n) && n >= 0 ? n : 1500;
			} catch (e) { return 1500; }
		})();
		/** 失败退避（ms；连续失败按序取，封顶 60s） */
		var NOTICE_BACKOFF = [5000, 15000, 60000];
		/** 活动驱动刷新的节流（ms）+ 尾随刷新延迟（覆盖命令类条目的写入时机） */
		var NOTICE_TOUCH_THROTTLE_MS = 400;
		var NOTICE_TOUCH_TRAIL_MS = 700;
		/* ★0.11.29（P3m，用户验收：卡片仍要等约 1s；根因＝活动触发走 400ms 去抖 + 700ms 尾随，首取被拖到约 1s）：
		   **活动触发改为“立即取数 + 短突发”** ——
		   · 会话活动/anchor 挂载/watch 变化（及 command/run 等活动事件）⇒ **立刻发一次取数**（不等去抖；
		     100ms 内已发过则合并；在飞请求由 `storeRefresh` 单飞直接复用）。
		   · 随后 +200/+500/+1000/+1800ms 各补一次（去重合并：同一活动窗口最多 4 个在排；窗口内再活动只计 merged）。
		   · 页面隐藏 ⇒ 不发；切会话 ⇒ 清全部突发/尾随定时器；无组件订阅 ⇒ 零请求（段 2 修复① 语义）。
		   · 既有 700ms 尾随保留为兜底（不阻塞首帧）；400ms 去抖函数仅为订阅出现路径保留。
		   诊断：`window.__DSH_NOTICE_FETCH__`（pollMs/armed/ticks/merged/immediate/lastImmediateAt/lastType；零 RPC、零新增 DOM）。 */
		var NOTICE_BURST_DELAYS = [0, 80, 200, 450];
		var NOTICE_IMMEDIATE_MERGE_MS = 100;
		var NOTICE_ACTIVITY_TYPES = { "turn/start": 1, "command/run": 1, "command/done": 1 };
		var NOTICE_BURST_TIMERS = [];
		var NOTICE_BURST_DIAG = { pollMs: NOTICE_POLL_MS, armed: 0, ticks: 0, merged: 0, immediate: 0, lastAt: 0, lastImmediateAt: 0, lastType: null };
		/* ★0.11.47（P4f）：链路延迟量化（仅调试读；不新增 DOM/RPC）—— banner 事件到达/取数发起/卡首渲染。 */
		var NOTICE_LAT_DIAG = { bannerEventAt: 0, fetchAt: 0, cardRenderedAt: 0, kind: null, lastDelta: null };
		var NB_BANNER_LAST_KICK = 0;   /* 同一秒内 banner 事件取数合并（防切会话历史重放风暴） */
		try { if (typeof window !== "undefined") window.__DSH_NOTICE_LAT__ = NOTICE_LAT_DIAG; } catch (eLAT) { /* 无 window ⇒ 只留模块态 */ }
		var storeLastDispatchAt = 0;   /* 最近一次真正发请求的时刻（100ms 内活动合并用） */
		try { if (typeof window !== "undefined") window.__DSH_NOTICE_FETCH__ = NOTICE_BURST_DIAG; } catch (eNBF) { /* 无 window ⇒ 只留模块态 */ }
		/** 活动事件 → “立即取数 + 短突发”（match 内调用：O(1) 本地判定，不取数、不碰 DOM）。 */
		function storeBurstNote(event) {
			try {
				var ty = String((event && event.type) || "");
				/* ★0.11.47（P4f）：**notice/banner 事件到达本身即触发取数**（此前只能等命令突发/轮询碰运气）；
				   与 storeActivityRefresh 共用去重；同一秒最多 1 次（历史重放防风暴），已有突发在排只 merged++。 */
				var isBanner = (ty === "notice/banner" || ty === "notice/banner-replace");
				if (!isBanner && !NOTICE_ACTIVITY_TYPES[ty]) return;
				NOTICE_BURST_DIAG.lastType = ty;
				if (isBanner) {
					var nowB = Date.now();
					NOTICE_LAT_DIAG.bannerEventAt = nowB;
					NOTICE_LAT_DIAG.kind = (event && event.data && event.data.kind) ? String(event.data.kind).slice(0, 24) : ty;
					if (nowB - NB_BANNER_LAST_KICK < 1000) { NOTICE_BURST_DIAG.merged += 1; return; }
					NB_BANNER_LAST_KICK = nowB;
				}
				storeActivityRefresh();
			} catch (e) { /* 活动突发布点失败绝不影响 match */ }
		}
		/** 清空短突发定时器（切会话 / 页面隐藏 / 诊断复位用）。 */
		function storeBurstClear() {
			try {
				for (var i = 0; i < NOTICE_BURST_TIMERS.length; i++) { try { clearTimeout(NOTICE_BURST_TIMERS[i]); } catch (e0) { /* 忽略 */ } }
				NOTICE_BURST_TIMERS = [];
			} catch (e) { /* 忽略 */ }
		}
		/** 短突发：去重合并 + 可见性/订阅门控 + 4 个一次性定时点（各自清理；不改变去抖/尾随语义）。 */
		function storeBurstArm() {
			try {
				if (STORE_SUBSCRIBERS <= 0) return;   /* 无组件订阅 ⇒ 零请求（段 2 修复① 语义） */
				try { if (document && document.hidden) return; } catch (eD) { /* 无 document（测试）⇒ 继续 */ }
				if (NOTICE_BURST_TIMERS.length > 0) { NOTICE_BURST_DIAG.merged += 1; return; }   /* 去重合并：最多 4 个在排 */
				NOTICE_BURST_DIAG.armed += 1;
				NOTICE_BURST_DIAG.lastAt = Date.now();
				for (var i = 0; i < NOTICE_BURST_DELAYS.length; i++) {
					(function (ms) {
						var id = setTimeout(function () {
							try {
								var k = NOTICE_BURST_TIMERS.indexOf(id);
								if (k >= 0) NOTICE_BURST_TIMERS.splice(k, 1);
							} catch (e0) { /* 忽略 */ }
							try {
								if (STORE_SUBSCRIBERS <= 0) return;
								try { if (document && document.hidden) return; } catch (eD2) { /* 忽略 */ }
								NOTICE_BURST_DIAG.ticks += 1;
								storeRefreshCurrent();
							} catch (e1) { /* 单次突发取数失败 ⇒ 交给既有退避/轮询 */ }
						}, ms);
						NOTICE_BURST_TIMERS.push(id);
					})(NOTICE_BURST_DELAYS[i]);
				}
			} catch (e) { /* 突发调度失败绝不影响渲染/取数 */ }
		}
		/** 700ms 尾随兜底（保留 0.11.19 语义作保底；不阻塞首帧，隐藏时不发）。 */
		function storeTrailFallback() {
			try {
				if (storeTrailTimer) return;
				storeTrailTimer = setTimeout(function () {
					storeTrailTimer = null;
					try {
						if (STORE_SUBSCRIBERS <= 0) return;
						try { if (document && document.hidden) return; } catch (eD) { /* 忽略 */ }
						storeRefreshCurrent();
					} catch (e1) { /* 尾随失败 ⇒ 交给既有退避/轮询 */ }
				}, NOTICE_TOUCH_TRAIL_MS);
			} catch (e) { /* 忽略 */ }
		}
		/** **活动触发入口（0.11.29）**：立即取数（100ms 内合并）+ 短突发 4 次 + 700ms 尾随兜底。
		 *  替代活动路径上的 400ms 去抖（去抖仅保留给“订阅出现”路径）；页面隐藏 ⇒ 不发。 */
		function storeActivityRefresh() {
			try {
				if (STORE_SUBSCRIBERS <= 0) return;
				try { if (document && document.hidden) return; } catch (eD2) { /* 无 document（测试）⇒ 继续 */ }
				var now = Date.now();
				if (!(storeLastDispatchAt > 0 && (now - storeLastDispatchAt) < NOTICE_IMMEDIATE_MERGE_MS)) {
					NOTICE_BURST_DIAG.immediate += 1;
					NOTICE_BURST_DIAG.lastImmediateAt = now;
					NOTICE_LAT_DIAG.fetchAt = now;
					NOTICE_LAT_DIAG.lastDelta = (NOTICE_LAT_DIAG.bannerEventAt > 0) ? Math.round(now - NOTICE_LAT_DIAG.bannerEventAt) : null;
					storeRefreshCurrent();   /* 立即取数：不等 400ms 去抖；在飞请求由单飞 inFlight 直接复用 */
				}
				storeBurstArm();       /* +200/+500/+1000/+1800，同一活动窗口只排一次 */
				storeTrailFallback();  /* 700ms 尾随兜底（不阻塞首帧） */
			} catch (e) { /* 活动刷新失败绝不影响渲染/取数 */ }
		}
		/** 切会话 / 诊断复位：清突发 + 尾随 + 400ms 去抖定时器与“最近发请求”时间戳。 */
		function storeActivityReset() {
			try {
				storeBurstClear();
				if (storeTrailTimer) { try { clearTimeout(storeTrailTimer); } catch (e0) { /* 忽略 */ } storeTrailTimer = null; }
				if (storeDebounceTimer) { try { clearTimeout(storeDebounceTimer); } catch (e1) { /* 忽略 */ } storeDebounceTimer = null; }
				storeLastDispatchAt = 0;
			} catch (e) { /* 忽略 */ }
		}
		var NOTICE_SCHEMA_VERSION = 1;
		var NOTICE_ROLES = ["banner", "notice", "status"];
		var NOTICE_STATES = ["running", "ok", "warn", "error", "info"];
		var NOTICE_REQUIRED = ["schemaVersion", "sessionId", "source", "role", "kind", "state", "text", "at"];

		var storeState = {
			sessionId: null,
			// S3（obs#3）：**锚点表的会话维度** —— 锚点按 seq 登记（下表），但归属必须绑会话，
			//   否则切会话后旧会话的锚点/旧卡继续参与渲染（实测：切会话后面板数到两套叠加 16 张）。
			anchorSession: null,
			entries: [], byKey: {}, keys: [],
			// ★0.13.0（方案 B）：pinned 条目键（从 `keys` 折出；`byKey`/`entries` 仍全量）—— 供 PinnedLayer 消费，
			//   flow 对齐/回合桶/历史尾锚只吃 `keys`（保住「不双卡」）。
			pinnedKeys: [],
			dropped: null, localDropped: { missing: {}, badSchema: 0, oversized: 0 },
			degraded: false, reason: "", failures: 0, lastFetch: 0, inFlight: null,
			anchored: {}, anchorList: [], lastSeq: -1,
			// obs#3 修法①：**身份对齐表**（turn → 该回合锚点 seq，优先 turn/end 即回合末；无则 turn/start）
			turnAnchor: {},
			// obs#3 修法②（#A70 一 (b1)/(b2)）：**渲染节点头登记表**（seq → time）——由「宿主建节点」与
			//   「已挂载组件」两侧登记，**不随会话切换清空** ⇒ 清表后仍能按条目重挂（不依赖宿主回放）。
			anchorNodes: {},
			// obs#3 段R ②（D2 ①）：**已挂载渲染**的锚点 seq 集（由锚点组件 effect 登记；故障注入隐藏者不登记）
			//   ⇒ 用来机械判定「锚点在 universe 内、条目也承载其上、却无卡」（= 台账 #34 ①"加载了却看不到"）。
			anchorMounted: {},
			// ★`#A72` 步1：**当前仍挂载**的锚点 seq ⇒ 引用计数（`anchorMounted` 是 sticky、**不能**用来判"此刻谁在"）。
			//   用途：尾锚点兜底 ── 回合结束后宿主新锚点（`turn/end`）被 `storeAnchorUniverse()` 观测到，
			//   但**未必有 banner 载体**（`odAnomaly` 的 `pending-mismatch` 同源判定）⇒ 旧口径"宇宙尾 == 本节点 watch"
			//   **全为假** ⇒ 状态卡块（含全局落位异常卡）**整块不渲染**（用户实测：干活时有、回复完成即消失）。
			anchorLive: {},
			// obs3S7 段W-2a **T2-b 件D**（设计稿 §5.2/§5.3）：**② 索引面**（`notice/list` 的 `want` 追加字段）。
			//   A **只按 ② 给的落点渲染**：`unplaced[]` 的 `cardId` ⇒ **不进任何行**（渲染到"未定位区"）；
			//   `slots[].seq` ⇒ 权威落点集合（`anchorSeq` 命中它才算 placed）。`indexDegraded` 非 false ⇒
			//   **如实降级**（② 不可读 ⇒ 退回既有 ①②③④ 顺序，不假绿）。
			spatial: { on: false, slots: [], unplaced: [], counters: null, orderHash: null,
				indexDegraded: false, at: 0, reports: 0, lastReportSeq: null, lastReportAt: 0, reportSkipped: 0,
				// ★批16（`#78`）：**本次渲染实际算出的"可渲染未定位数"**（＝未定位区头行 `upN`，由
				//   `nsUnplacedRenderable()` 这一处算出）⇒ 回报 `RENDER.unplacedRenderable` 直接复用它
				//   （**绝不在第二处再算一遍**；`#77` 的成因就是"对齐侧算一次、渲染侧再滤一次"）。
				//   `null` = 尚未渲染 / 未取到 ⇒ 回报不带该键（老口径回退）。
				upNRenderable: null,
				// ★ 防串会话：记录"这个 `upN` 属于哪个会话" —— 只有 `=== 当前 sessionId` 才可上报
				//   （切会话/清快照时旧值不得被当成本会话读数；宁可 `null` 回退，也不跨会话串数）。
				upNRenderableSid: null,
				// obs3S7 段W-2b `(a)(b)`：**状态卡三 kind**（`alert`/`degrade`/`session`；F2 分区）＋ 观测七项读数
				//   —— **形状恒在、值可为空**（缺键 ⇒ 空数组 ⇒ 区块不渲染）
				stateCards: [] }
		};
		/** 段 2 修复③：渲染开关状态（autoOff = 异常自动关闭；overLimit/errors = 计数，供面板/测试读取） */
		var storeRenderState = { autoOff: false, reason: "", overLimit: 0, fetchErrors: 0,
			// obs#3 修法①（#A60 三 优先级：**不消失 ＞ 位置 ＞ 性能**）：**降级 ≠ 关闭**
			//   —— 锚点超限 / 取数连续失败只降"位置精度"，**卡片必须仍可见**（禁止以静默全黑作降级手段，ENV 准入三条②）。
			degraded: false, degradeReason: "", tailAssigned: 0,
			// ★ `#A29`：**面板点名**串（`""` = 健康 ＝ 面板不渲染该行）；取值只由 `storeAlignAll()` 一处写。
			hint: "" };
		var STORE_SUBSCRIBERS = 0;
		var storeWarnTierAt = { last: 0 };   // ★A24：session-id-unavailable 的 warn 节流（同一分钟一次）
		var storeDebounceTimer = null;
		var storeSubs = [];
		var storeTimer = null;
		var storeVisibilityBound = false;
		var storeTrailTimer = null;

		/* ==================================================================================
		 * 2026-12-07（任务 #391）：**横幅链路可用性发布面** —— 只读给兄弟插件消费，判据 = 真实取数结果
		 *   问题：兄弟插件判断"要不要走文字降级"时只看了 window.__DSH_NOTICE_CLIENT_VER__（横幅**装没装**）。
		 *     横幅装了但读通道坏（host-compat 端点丢失 / store 缺 banner-kit / 服务未起）时卡片永不上屏，
		 *     它们的降级提醒却恒空 ⇒ 降级方案无意义（2026-12-06 生产实测：重启后 /api/host-compat/* 404，卡全消失）。
		 *   做法：本渲染器是读通道的唯一使用者，由它按真实取数结果发布：
		 *     window.__DSH_NOTICE_HEALTH__ = { ok:true|false|null, reason, checks:{fetch,store,capability}, ver, at }
		 *       ok:null = 尚未取证（页面刚加载/未取过数）⇒ 消费方按"可用"处理（不误报，保持旧行为）；
		 *       ok:true = 最近一次取数成功且服务端未报 degraded 且能力态非降级；
		 *       ok:false = 已证实不可用（reason 成因：degraded:xxx / fetch-failed / capability:xxx / connection）。
		 *     变化时派发 window CustomEvent "dsh-notice-health"（detail = 快照）供消费方重渲染；
		 *     暴露 window.__DSH_NOTICE_HEALTH_REFETCH__() 供消费方挂载时按需复探（TTL 15s 内复用）。
		 *   判据：服务端明确 degraded ⇒ 立即判不可用；传输/形状失败连续 3 次才判（防单次抖动）；
		 *     独立探针只打 notice/list（不带会话 ⇒ 读全局分片，不依赖当前会话）。
		 * ================================================================================== */
		var NB_HEALTH = { ok: null, reason: "", checks: { fetch: null, store: null, capability: null }, ver: NB_CLIENT_VER, at: 0 };
		var NB_HEALTH_FAILS = 0;
		var NB_HEALTH_INFLIGHT = null;
		var NB_HEALTH_RETRY = null;
		function nbHealthPublish(ok, reason, checks) {
			try {
				var prev = NB_HEALTH;
				var next = { ok: ok, reason: String(reason || ""), checks: {
					fetch: prev.checks ? prev.checks.fetch : null,
					store: prev.checks ? prev.checks.store : null,
					capability: prev.checks ? prev.checks.capability : null
				}, ver: NB_CLIENT_VER, at: Date.now() };
				if (checks) { for (var k in checks) { if (Object.prototype.hasOwnProperty.call(checks, k)) next.checks[k] = checks[k]; } }
				NB_HEALTH = next;
				try { if (typeof window !== "undefined") window.__DSH_NOTICE_HEALTH__ = next; } catch (eW) { /* 非浏览器 ⇒ 只留模块态 */ }
				if (prev.ok !== ok || prev.reason !== next.reason) {
					try {
						if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
							window.dispatchEvent(new CustomEvent("dsh-notice-health", { detail: next }));
						}
					} catch (eD) { /* 事件派发失败绝不影响渲染 */ }
				}
			} catch (eP) { /* 健康面绝不影响渲染 */ }
		}
		function nbHealthClearRetry() {
			try { if (NB_HEALTH_RETRY) { clearTimeout(NB_HEALTH_RETRY); NB_HEALTH_RETRY = null; } } catch (eC) { /* 忽略 */ }
		}
		/** 排一次自动复探（不可用期间每 15s 一次；未确证前 4s 一次）⇒ 横幅修好即自动回落可用态。 */
		function nbHealthArmRetry(ms) {
			nbHealthClearRetry();
			try { NB_HEALTH_RETRY = setTimeout(function () { NB_HEALTH_RETRY = null; void nbHealthProbe(true); }, ms); } catch (eA) { /* 无定时器环境（测试）⇒ 只靠按需复探 */ }
		}
		/** 判不可用：重试窗内只累计不判死；已确证后每 15s 复探一次以支持自动恢复（横幅修好即回落 true）。 */
		function nbHealthFail(reason) {
			NB_HEALTH_INFLIGHT = null;
			NB_HEALTH_FAILS += 1;
			if (NB_HEALTH_FAILS >= 3) {
				nbHealthPublish(false, reason, { fetch: false });
				nbHealthArmRetry(15000);
				return;
			}
			nbHealthArmRetry(4000);
		}
		function nbHealthOk(checks) {
			NB_HEALTH_INFLIGHT = null;
			NB_HEALTH_FAILS = 0;
			nbHealthClearRetry();
			nbHealthPublish(true, "", checks || { fetch: true, store: true });
		}
		/** 由一次 notice/list 载荷判健康（storeRefresh 成功/降级分支与独立探针共用）。 */
		function nbHealthFromList(v) {
			try {
				if (!v || typeof v !== "object") { nbHealthFail("fetch-failed"); return; }
				if (v.degraded === true) { NB_HEALTH_INFLIGHT = null; nbHealthPublish(false, "degraded:" + String(v.reason || "store"), { fetch: true, store: false }); nbHealthArmRetry(15000); return; }
				var cap = typeof v.capability === "string" ? v.capability : null;
				if (cap && cap !== "OK") { NB_HEALTH_INFLIGHT = null; nbHealthPublish(false, "capability:" + cap, { fetch: true, store: true, capability: false }); nbHealthArmRetry(15000); return; }
				nbHealthOk({ fetch: true, store: true, capability: cap === "OK" ? true : null });
			} catch (eL) { nbHealthFail("fetch-failed"); }
		}
		/** 独立探针：只打渲染器同款读通道（旧通道回落），不依赖当前会话与订阅。 */
		function nbHealthProbe(force) {
			try {
				if (NB_HEALTH_INFLIGHT) return NB_HEALTH_INFLIGHT;
				var now = Date.now();
				if (!force && NB_HEALTH.ok !== null && NB_HEALTH.at && (now - NB_HEALTH.at) < 15000) return Promise.resolve(NB_HEALTH);
				var conn = pluginCtx && pluginCtx.get ? pluginCtx.get("connection") : null;
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function") { nbHealthFail("connection"); return Promise.resolve(NB_HEALTH); }
				var req = { want: { health: true, version: true } };
				var callApi = function () { return rpc.call("/api", "host-compat/notice/list", req); };
				var callLegacy = function () { return rpc.call("/host-compat", "notice/list", req); };
				var p = Promise.resolve().then(callApi).then(function (r) { return r; }, function () { return callLegacy(); }).then(function (raw) {
					var res = histUnwrap(raw);
					var shapeOk = !!(res && typeof res === "object" && res.ok !== false && (res.entries !== undefined || res.dropped !== undefined || res.schemaVersion !== undefined || res.degraded !== undefined));
					if (!shapeOk) { nbHealthFail("fetch-failed"); return NB_HEALTH; }
					nbServerVerCapture(res);
					nbHealthFromList(res);
					return NB_HEALTH;
				}).catch(function () { nbHealthFail("fetch-failed"); return NB_HEALTH; });
				NB_HEALTH_INFLIGHT = p;
				return p;
			} catch (eProbe) { NB_HEALTH_INFLIGHT = null; nbHealthFail("fetch-failed"); return Promise.resolve(NB_HEALTH); }
		}
		try {
			if (typeof window !== "undefined") {
				window.__DSH_NOTICE_HEALTH__ = NB_HEALTH;
				window.__DSH_NOTICE_HEALTH_REFETCH__ = function () { return nbHealthProbe(false); };
			}
		} catch (eNHInit) { /* 非浏览器 ⇒ 只留模块态 */ }

		function notifyStore() {
			var subs = storeSubs.slice();
			for (var i = 0; i < subs.length; i++) { try { subs[i](); } catch (e) { /* 订阅者异常隔离 */ } }
		}
		/** 订阅 store 快照变化（组件用；返回退订函数）。**订阅数 = 取数的唯一驱动**（段 2 修复①） */
		function subscribeStore(fn) {
			storeSubs.push(fn);
			STORE_SUBSCRIBERS = storeSubs.length;
			try { storeSubscribersChanged(); } catch (e) { /* 订阅层异常不影响宿主 */ }
			return function () {
				var i = storeSubs.indexOf(fn);
				if (i >= 0) storeSubs.splice(i, 1);
				STORE_SUBSCRIBERS = storeSubs.length;
				try { storeSubscribersChanged(); } catch (e) { /* 忽略 */ }
			};
		}
		/** ★A24（2026-11-14）：0.2.2 的会话身份**主源** ＝ 槽/节点 props 给出的 `sessionId`
		 *  （`HistoryTurnTail` 的 `props.sessionId` 已现场证明可用，见 `:606` 邻域注释）。
		 *  ★2026-12-21（任务 #464）：**`HistoryTurnTail` 只在回合结束、turn-tail 槽挂载后才有值**；
		 *  会话的**首回合仍在进行**（任务型会话的常态）时该槽尚未挂载 ⇒ 旧三级取全落空 ⇒
		 *  `session-id-unavailable` ⇒ store 不取数、`notice/list` 0 次、包括优雅重启卡在内的活卡全部不显示。
		 *  新增 **⓪ 宿主当前会话根 `[data-conversation-session]`**（0.3.0 的 ConversationRoot 自带，
		 *  不依赖 turn-tail、不依赖 sessions 快照形状）：命中即用，优先于 props 与其他回退。
		 *  （`sessions.list` 在本宿主已无 `current`、`scopeOf(pluginCtx)` 对插件根 ctx 返回 undefined
		 *  ⇒ 原 ②③ 仅作旧宿主兼容保留，不再承担主路径。）
		 *  §g 目的与背景（要解决或预防的问题）：本函数旧实现**只读 0.1.2 面**
		 *  `ctx.get("sessions").list.getSnapshot().current`；而 0.2.2 的 `sessions` 服务换成 session-controller
		 *  （`ISessions.list: ObservableSnapshot<SessionListState>`，且 `SessionListState` **无 `current`**）
		 *  ⇒ 本函数恒 `null` ⇒ `storeRefresh(null)` 在首行提前返回 ⇒ **store 取数链从未启动** ⇒
		 *  活卡 **0 张且无任何提示**（`#A22` 实测：34 条请求里 `notice/list` **0 次**、DOM `data-notice*` **0 个**）。
		 *  按用户口径「**老的逻辑最好还是保留，除非都转换成新的，不然防止出问题**」⇒ 实现为**四级取**：
		 *  ⓪ DOM 当前会话根（0.3.0 主源，**首回合进行中也有效**）→ ① props 缓存（turn-tail 挂载后）
		 *  → ② `sessions` 服务的 `scopeOf(ctx)` 面（防御式：缺失/抛错一律不计）
		 *  → ③ **旧面原样、逐字保留**（0.1.2 行为一字不变）。四级全取不到 ⇒ 由 `storeRefreshCurrent` 出**可见降级**
		 *  （`session-id-unavailable`，禁静默 0 卡：`ENV §一.6★`＋准入 B2）。
		 *  ⚠️ 诊断面：分支命中计数挂在 `window.__DSH_NOTICE_SESSION_TIER__`（**只读诊断，零行为影响**；供 0.1.2 回归证明"旧面真的被走到"）。
		 */
		var sessionPidFromProps = null;   /* ① 槽/节点 props 给出的会话 id（0.2.2 主源；props 值变化即自然覆盖） */
		var sessionTierHit = { p0: 0, p1: 0, p2: 0, p3: 0 };
		function noteSessionTier(k) {
			try {
				sessionTierHit[k] = (sessionTierHit[k] || 0) + 1;
				if (typeof window !== "undefined") window.__DSH_NOTICE_SESSION_TIER__ = sessionTierHit;
			} catch (e) { /* 忽略 */ }
		}
		function noteSessionIdFromProps(sid) {
			try {
				if (typeof sid === "string" && /^session-[0-9a-z-]{8,}$/i.test(sid) && sid !== sessionPidFromProps) sessionPidFromProps = sid;
			} catch (e) { /* 忽略 */ }
		}
		/** ⓪ 0.3.0 宿主当前会话根：`ConversationRoot` 的 `data-conversation-session`（不依赖 turn-tail / sessions 快照）。
		 *  只在格式合法时采纳；DOM 不存在（SSR/测试/旧宿主）或有多个根时取第一个合法的。 */
		function domCurrentSessionId() {
			try {
				if (typeof document === "undefined" || typeof document.querySelector !== "function") return null;
				var el = document.querySelector("[data-conversation-session]");
				var v = el && typeof el.getAttribute === "function" ? el.getAttribute("data-conversation-session") : null;
				if (typeof v === "string" && /^session-[0-9a-z-]{8,}$/i.test(v)) return v;
			} catch (e) { /* 忽略：DOM 不可用 ⇒ 落回旧三级 */ }
			return null;
		}
		/** 当前会话 id（四级取；**旧 0.1.2 分支一字未删**） */
		function currentSessionId() {
			// ⓪ 0.3.0 主源：宿主当前会话根（首回合进行中、turn-tail 尚未挂载时也有效）
			var d0 = domCurrentSessionId();
			if (d0) { noteSessionTier("p0"); return d0; }
			// ① 0.2.2 主源：槽/节点 props（`HistoryTurnTail` 每次渲染都回报）
			if (sessionPidFromProps) { noteSessionTier("p1"); return sessionPidFromProps; }
			// ② 0.2.2 次源：`sessions` 服务的 scope 面（`ISessions.scopeOf(ctx)`；缺失/抛错 ⇒ 落到 ③）
			try {
				var svc2 = pluginCtx && pluginCtx.get ? pluginCtx.get("sessions") : null;
				if (svc2 && typeof svc2.scopeOf === "function") {
					var sid2 = svc2.scopeOf(pluginCtx);
					if (typeof sid2 === "string" && sid2) { noteSessionTier("p2"); return sid2; }
				}
			} catch (e2) { /* 忽略：0.1.2 无此面 */ }
			// ③ 旧面（0.1.2；**逐字保留** —— 原三行原样移入 `legacyCurrentSessionId()`，一字未改）
			var l3 = legacyCurrentSessionId();
			if (l3) noteSessionTier("p3");
			return l3;
		}
		/** 旧面（0.1.2）—— **逐字原样**（A24 只把它抽成函数以保持三级取结构；三行内容一字未改） */
		function legacyCurrentSessionId() {
			try {
				var svc = pluginCtx && pluginCtx.get ? pluginCtx.get("sessions") : null;
				var snap = svc && svc.list && typeof svc.list.getSnapshot === "function" ? svc.list.getSnapshot() : null;
				var cur = snap && snap.current;
				return cur ? String(cur) : null;
			} catch (e) { return null; }
		}
		/** 条目身份键 —— **按 kind 分类**（obs#3 段M · 仲裁 #A85 二 定稿）：
		 *  · **回合类 = `{status, ledger}`** ⇒ 键 = `source|kind|turn`（**一字不改**：每回合一张；同回合取最新 = replace）。
		 *  · **其余（命令类：`cost` / `costs` / `balance` / `notify` / `error` / `restart` …）**
		 *    ⇒ 键 = `source|kind|<ctxKey || ("t"+turn) || "-">|rev` ⇒ **每次命令 / 每次发射各成一张**
		 *    （`rev` 参与 ⇒ **同回合两次命令不再被合并**；分片实测同回合两次 `cost` 的 `rev` 不同、`ctxKey` 相同）。
		 *  ⚠️ 旧的 `dsh-notice-fold-ctxkey` 开关（S3 试验；实测 inert）**已被本条取代**（见 docs/plugins/dsh-notice-banner.md）。 */
		function storeEntryKey(e) {
			var kindKey = String(e.kind);
			if (kindKey !== "status" && kindKey !== "ledger") {
				var ident = (typeof e.ctxKey === "string" && e.ctxKey) ? e.ctxKey : (e.turn == null ? "-" : ("t" + String(e.turn)));
				return String(e.source) + "|" + kindKey + "|" + ident + "|" + (e.rev == null ? "-" : String(e.rev));
			}
			return String(e.source) + "|" + kindKey + "|" + (e.turn == null ? "-" : String(e.turn));
		}
		/** **锚点会话维度开关**（S3 新增；默认**开**）：`localStorage["dsh-notice-anchor-session-scope"]="0"` ⇒ 关闭清空
		 *  ⇒ 用于**反向验证**（"去掉会话维度 ⇒ 切会话仍在"必须变红）。 */
		function anchorSessionScopeOn() {
			try { return window.localStorage ? window.localStorage.getItem("dsh-notice-anchor-session-scope") !== "0" : true; } catch (e) { return true; }
		}
		/** **② 渲染开关**（obs3S7 段W-2a T2-b 件D；设计稿 §6.3 **L-a 回滚位**）：
		 *  `localStorage["dsh-notice-legacy-render"]="1"` ⇒ **按旧规则渲染**（忽略 ② 的 `slots/unplaced`，
		 *  逐字走装前的 ①②③④ 顺序）—— 用户已同意的回退位，**稳定后删除**。
		 *  ⚠️ 判据（§6.3 L-a）：开关 ON ⇒ `cardsOrdered` 必须**逐字等于装前值**。 */
		function storeSpatialOn() {
			try { return window.localStorage ? window.localStorage.getItem("dsh-notice-legacy-render") !== "1" : true; } catch (e) { return true; }
		}
		/** ② 里被 B 判为**未定位**的 `cardId` 集（只认非空字符串键；`null` = 旧卡无身份 ⇒ 不参与，走回退链） */
		function storeUnplacedIds() {
			var s = storeState.spatial;
			if (!s || s.on !== true || s.indexDegraded !== false) return null;
			var set = {};
			var arr = Array.isArray(s.unplaced) ? s.unplaced : [];
			for (var i = 0; i < arr.length; i++) {
				var id = arr[i] && typeof arr[i].cardId === "string" ? arr[i].cardId : null;
				if (id) set[id] = String(arr[i].reason || "unplaced");
			}
			return set;
		}
		/** ② 里**行身份**的 seq 集（权威落点；`slotId` 的 seq 与宿主事件 seq 同源 ⇒ 用它判"行到底存不存在"） */
		function storeSlotSeqSet() {
			var s = storeState.spatial;
			if (!s || s.on !== true || s.indexDegraded !== false) return null;
			var set = {};
			var arr = Array.isArray(s.slots) ? s.slots : [];
			for (var i = 0; i < arr.length; i++) { var sq = arr[i] && arr[i].seq; if (typeof sq === "number" && isFinite(sq)) set[sq] = 1; }
			return set;
		}
		/** ★T-A/T-B（2026-09-21 obs3S7；用户已签）：**② 每卡 `slotId` ⇒ 承载行 `seq`** 映射（**B 是权威方**；
		 *  形状冻结 = `${kind.length}:${kind}${id}`（`T-D` 手册 §「`slotId` 语义冻结」）；② 不可读/降级 ⇒ `null`
		 *  ⇒ 调用方按"如实 `pending`"处理（**不猜、不落它处**）。 */
		function storeSlotIdSeq() {
			var s = storeState.spatial;
			if (!s || s.on !== true || s.indexDegraded !== false) return null;
			var map = {};
			var arr = Array.isArray(s.slots) ? s.slots : [];
			for (var i = 0; i < arr.length; i++) {
				var it = arr[i];
				if (!it || typeof it.slotId !== "string" || !it.slotId) continue;
				if (typeof it.seq === "number" && isFinite(it.seq)) map[it.slotId] = it.seq;
			}
			return map;
		}
		/** 自诊断快照（S3 排查用；默认关）：`localStorage["dsh-notice-debug"]="1"` ⇒ 把关键计数写回
		 *  `localStorage["dsh-notice-debug-state"]`（供 U2_EVAL 读取）——回答"旧节点有没有被重新渲染"。 */
		var noticeDbg = { viewCalls: 0, hidden: 0, hiddenSeq: [], lastSid: null };
		function noticeDebugOn() {
			try { return window.localStorage ? window.localStorage.getItem("dsh-notice-debug") === "1" : false; } catch (e) { return false; }
		}
		function noticeDebugFlush() {
			try {
				if (!noticeDebugOn() || !window.localStorage) return;
				window.localStorage.setItem("dsh-notice-debug-state", JSON.stringify({
					viewCalls: noticeDbg.viewCalls, hidden: noticeDbg.hidden, hiddenSeq: noticeDbg.hiddenSeq.slice(-8),
					anchorSession: storeState.anchorSession, storeSession: storeState.sessionId,
					anchorListLen: (storeState.anchorList || []).length, lastSid: noticeDbg.lastSid,
					odWantUnsound: odBk.wantUnsound, odAnchorMiss: odBk.anchorMiss, odCacheDrop: odBk.cacheDrop, odCold: odBk.cold, odExpandBuilt: odBk.expandBuilt   /* 段U4 U5a · 段U9 L1 */
				}));
			} catch (e) { /* 忽略 */ }
		}
		/** **节点会话归属校验开关**（S3 新增；默认**开**）：`localStorage["dsh-notice-node-session-guard"]="0"`
		 *  ⇒ 关闭 ⇒ 旧会话的节点继续渲染（用于**反向验证**："去掉归属校验 ⇒ 切会话仍在"必须变红）。 */
		function nodeSessionGuardOn() {
			try { return window.localStorage ? window.localStorage.getItem("dsh-notice-node-session-guard") !== "0" : true; } catch (e) { return true; }
		}
		/* 2026-10-21 (`#26`/`A5-8`): 删掉本处的折叠开关读取函数（localStorage 键 `dsh-notice-fold-ctxkey`）。
		   前因：该开关 2026-09-15 已被上方 `storeEntryKey` 的联合口径取代，函数成死代码 —— 删除前现读
		   `grep -c` 全文 **1**（仅自身定义、0 调用点），且此键无其它读方。删后真源与在役出现差、**未装机**
		   （派单"只改码不装机"）；差与读数已登记 `docs/plugins/dsh-notice-banner.md` 与事实台账。 */
		/** 客户端侧逐条校验（**per-emitter 隔离**：坏条只丢自己 + 计数，绝不影响其它条） */
		function validateStoreEntry(raw) {
			if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, reason: "badSchema" };
			for (var i = 0; i < NOTICE_REQUIRED.length; i++) {
				if (raw[NOTICE_REQUIRED[i]] === undefined) return { ok: false, reason: "missing", key: NOTICE_REQUIRED[i] };
			}
			if (raw.schemaVersion !== NOTICE_SCHEMA_VERSION) return { ok: false, reason: "badSchema" };
			if (raw.sessionId !== null && typeof raw.sessionId !== "string") return { ok: false, reason: "badSchema" };
			for (var j = 0; j < ["source", "role", "kind", "state", "text"].length; j++) {
				var k = ["source", "role", "kind", "state", "text"][j];
				if (typeof raw[k] !== "string") return { ok: false, reason: "badSchema" };
			}
			if (typeof raw.at !== "number" || !isFinite(raw.at)) return { ok: false, reason: "badSchema" };
			if (NOTICE_ROLES.indexOf(raw.role) < 0) return { ok: false, reason: "badSchema" };
			if (NOTICE_STATES.indexOf(raw.state) < 0) return { ok: false, reason: "badSchema" };
			return { ok: true, entry: raw };
		}
		/** 可见性（`ttlMs` 过期 ⇒ 不渲染；**不删档** —— 设计稿 §3 清理规则②） */
		function storeVisible(e, now) {
			if (typeof e.ttlMs !== "number" || !isFinite(e.ttlMs)) return true;
			return now < (typeof e.at === "number" ? e.at : 0) + e.ttlMs;
		}
		function countLocalDrop(reason, key) {
			if (reason === "missing" && key) {
				storeState.localDropped.missing[key] = (storeState.localDropped.missing[key] || 0) + 1;
			} else storeState.localDropped.badSchema += 1;
		}
		/** ★批9 `B1`（`#A394` 段2；依据段0b 四臂 **VM 真渲染实证**：只有"＋别名回落"能修好「混态拆两张」）。
		 *  **渲染层 `cardId` 优先 ＋ 旧键别名回落**（与 store 侧 `ADOPT_KINDS` 现行口径一致）：
		 *    · 该条目**自带 `cardId`** ⇒ 键 = `card|<cardId>`（身份由 `cardId` 承担）；
		 *    · 否则看 `source|kind|<ident>` 前缀内**恰有 1 个** `cardId` 候选 ⇒ 并到 `card|<该 cardId>`；
		 *    · **0 个** ⇒ 无孪生 ⇒ **保留旧键**；**>1 个** ⇒ **歧义不猜** ⇒ **保留旧键**（不猜 = 不放大）。 */
		function aliasKeyOf(e, legacyKey, entries) {
			if (typeof e.cardId === "string" && e.cardId) return "card|" + e.cardId;
			var parts = String(legacyKey).split("|");
			if (parts.length < 4) return legacyKey;
			var prefix = parts.slice(0, 3).join("|"), hits = [];
			for (var i = 0; i < entries.length; i++) {
				var f = entries[i];
				if (!f || typeof f.cardId !== "string" || !f.cardId) continue;
				if (storeEntryKey(f).split("|").slice(0, 3).join("|") === prefix) hits.push(f.cardId);
			}
			return hits.length === 1 ? ("card|" + hits[0]) : legacyKey;
		}
		/** 应用一次取数结果（纯本地、同步、永不 throw） */
		function applyStoreEntries(entries, sessionId) {
			var now = Date.now();
			/* ★`#A65` 修：**版本号必须在本函数末尾（数据真正落库之后）再 +1** ——
			 *   原来在函数顶部 +1，而本函数有**两次 `notifyStore()`**（第一次在落库前给"锚点重算"用）：
			 *   第一次通知里订阅者按**旧 storeState** 建了回合级缓存（key=新的 rev）⇒ 第二次通知（数据已落库）
			 *   命中同一 rev 的**陈旧缓存** ⇒ 本轮新增的 `turn=null` 卡（restart/queue）永远进不了 `"?"` 桶
			 *   ⇒ 只走 node 槽、落在宿主折叠容器里，界面「折叠/展开都不显示」（`#A65` 现读实测：in18/out18
			 *   但桶里只有 12 条、`"?"` 只剩 compat）。⇒ 版本号后移（见下 `storeRev += 1`）。 */
			var byKey = {};
			for (var i = 0; i < entries.length; i++) {
				var v = validateStoreEntry(entries[i]);
				if (!v.ok) { countLocalDrop(v.reason, v.key); continue; } // per-emitter 隔离: 坏条只丢自己
				var e = v.entry;
				if (!storeVisible(e, now)) continue;                     // ttlMs 过期 ⇒ 空气（不删档）
				var k = storeEntryKey(e);
				k = aliasKeyOf(e, k, entries);   // ★批9 `B1`：`cardId` 优先 ＋ 旧键别名回落（同前缀恰 1 候选才回落）
				var cur = byKey[k];
				if (!cur || (typeof e.at === "number" ? e.at : 0) >= (typeof cur.at === "number" ? cur.at : 0)) byKey[k] = e;
			}
			var keys = Object.keys(byKey).sort(function (a, b) {
				var ea = byKey[a], eb = byKey[b];
				var d = ((ea && ea.at) || 0) - ((eb && eb.at) || 0);
				if (d !== 0) return d;
				var sa = ((ea && ea.source) || "") + "|" + ((ea && ea.kind) || "");
				var sb = ((eb && eb.source) || "") + "|" + ((eb && eb.kind) || "");
				return sa < sb ? -1 : sa > sb ? 1 : 0;
			});
			/* ★0.13.0（方案 B）：**路由剔除** —— pinned 条目从 flow `keys` 折出到 `pinnedKeys`（`byKey`/`entries` 仍全量）；
			   锚点对齐/回合桶/历史尾锚只吃 `keys` ⇒ 不再渲染 pinned 条目（防双卡）；PinnedLayer 只吃 `pinnedKeys`。
			   ★R2：`odDeclaredRebuild` 改用 **flow 条目**（pinned 不申报 `anchorSeq`、不建空锚点行）。 */
			var __allN = keys.length;
			var __split = nbFilterFlowKeys(byKey, keys);
			keys = __split.flowKeys;
			var pinnedKeys = __split.pinnedKeys;
			var __flowEntries = [];
			for (var __fi = 0; __fi < keys.length; __fi++) { var __fe = byKey[keys[__fi]]; if (__fe) __flowEntries.push(__fe); }
			odDeclaredRebuild(__flowEntries, sessionId);
			try {
				/* ★`#A65` 诊断面（只读）：本趟落库的 kind 分布 ＋ 本地丢弃计数（定位 restart/queue 消失在哪一步）。 */
				var __kinds = {};
				for (var __i2 = 0; __i2 < keys.length; __i2++) { var __ee = byKey[keys[__i2]]; if (!__ee) continue; __kinds[String(__ee.kind || "?")] = (__kinds[String(__ee.kind || "?")] || 0) + 1; }
				window.__DSH_NOTICE_APPLY__ = { rev: storeRev, inN: (entries && entries.length) || 0, outN: keys.length, allN: __allN, pinnedN: pinnedKeys.length, kinds: __kinds, localDropped: JSON.parse(JSON.stringify(storeState.localDropped || {})) };
			} catch (eA) { /* 忽略 */ }
			notifyStore(); // 条目集合变化 ⇒ 已挂载的锚点节点重算归属
			if (storeState.sessionId !== sessionId) seqTurnCache = {};   /* ★`#A66`：换会话 ⇒ 反查缓存作废 */
			storeState.sessionId = sessionId;
			storeState.entries = entries;
			storeState.byKey = byKey;
			storeState.keys = keys;
			storeState.pinnedKeys = pinnedKeys;
			storeState.degraded = false;
			storeState.reason = "";
			storeRev += 1;   /* ★`#A42`/`#A65`：**落库之后**再 +1 ⇒ 回合级映射缓存只在数据就绪时失效重算 */
			notifyStore();
			// obs#3 段R C1/C2：① 把本趟「**有卡锚点集合**」写缓存（供下次**热载**按需过滤）
			//   ② 保活订阅复评（锚点订阅数为 0 ⇒ 挂上，保证**取数不停摆**）
			odPersist();
			odKeepAliveEnsure();
			/* ★0.11.65：取数落地**不再**主动申报补滚 —— 卡片真正挂载/长高时由 RO 走 nbRequestFollow；
			   这样"用户上滚一点点后，后续 store 落地"不会被当成补滚理由。 */			/* ★0.11.30（P3n）：取数落地后重算最近交互卡的 room（宿主/数据增长后卡底是否已纳入可滚范围）。 */
			try { nbRoomEnsureLast(); } catch (eRmL) { /* 忽略 */ }
		}
		/** 取数（经既有 `/host-compat` → `notice/list`；失败 ⇒ 计数 + 静默，旧快照保留） */
		function storeRefresh(sessionId) {
			if (!sessionId) { storeState.sessionId = null; storeState.byKey = {}; storeState.keys = []; storeState.pinnedKeys = []; return Promise.resolve(); }
			if (storeState.inFlight) return storeState.inFlight;
			try { storeLastDispatchAt = Date.now(); } catch (eDts) { /* 忽略 */ }   /* ★0.11.29：100ms 内活动合并判据 */
			// obs3S7 段W-2a T2-b 件D（设计稿 §5.2）：**只增字段** —— 带 `want` 时端点**追加** 5 键
			//   （`slots/unplaced/counters/orderHash/indexDegraded`）；**回退位 ON ⇒ 不带 `want`**
			//   ⇒ 端点逐字返回旧四键（= 装前请求形状，`L-a` 判据的另一半）。
			// ★0.13.0（方案 B；用户裁定 R1）：`want.types:true` **只并入默认（spatialOn）路径**；回退位
			//   `dsh-notice-legacy-render=1` **保持旧请求形状（不带 want/types）** ⇒ 逐字旧行为。
			var spatialOn = storeSpatialOn();
			var req = { sessionId: sessionId };
			if (spatialOn) req.want = { slots: true, unplaced: true, counters: true, stateCards: true, version: true, types: true };
			storeState.inFlight = compatRpc("notice/list", req).then(function (raw) {
				storeState.inFlight = null;
				// ★A24-2（2026-11-14，**同件第二断点**）：**拆包** —— 0.2.2 的 `/host-compat` 返回**双层信封**
				//   `{ok:true,value:{ok:true,value:{entries…}}}`（与 `notice/history` 同形，那边早已用 `histUnwrap` 拆）。
				//   §g 目的与背景：不拆 ⇒ 旧判断 `res.ok === true && res.value` **通过**，但 `res.value.entries` 是
				//   **undefined** ⇒ `applyStoreEntries([])` ⇒ **数据已到客户端却从不落地** ⇒ 界面恒 0 卡
				//   （实测：`notice/list` 响应体含 `entries[0…]` 且 `placeState:"placed"`，DOM 仍 0 张）。
				//   拆包对**单层（0.1.2）** 与 **双层（0.2.2）** 归一为"载荷对象" ⇒ 旧分支语义不变（`ENV §一.6★`：禁静默）。
				var res = histUnwrap(raw);
				var shapeOk = !!(res && typeof res === "object" && res.ok !== false &&
					(res.entries !== undefined || res.dropped !== undefined || res.schemaVersion !== undefined || res.degraded !== undefined));
				if (!shapeOk) {
					storeState.failures += 1; storeState.reason = "rpc";
					storeRenderState.fetchErrors += 1;
					// obs#3 修法①（#A60 三）：连续失败 ⇒ **降级不关闭**（旧快照继续渲染 ⇒ 卡片不消失；位置可能过期）
					if (storeState.failures >= 3) { storeRenderState.degraded = true; storeRenderState.degradeReason = "fetch-failed"; }
					nbHealthFail("fetch-failed");   // ★#391：读通道不通 ⇒ 发布可用性健康态（供兄弟插件降级判定）
					return;
				}
				var v = res;
				nbServerVerCapture(v);   // 2026-12-08：服务端版本（want.version 回包；缺省不影响）
				if (v.degraded === true) { storeState.failures += 1; storeState.degraded = true; storeState.reason = String(v.reason || "degraded"); nbHealthFromList(v); return; }
				storeState.failures = 0;
				storeState.dropped = v.dropped || null;
				storeState.lastFetch = Date.now();
				applyStoreSpatial(v, spatialOn);
				// ★0.13.0（方案 B）：`res.types` 必须在 `applyStoreEntries` **之前**入库（同趟 entries 的 pinned 判定
				//   与 `data-notice-palette` 立即生效）；旧服务端无 `types` 键 ⇒ 显式清空回落旧表（不保留上轮残留）。
				try { nbSetTypes(Object.prototype.hasOwnProperty.call(v, "types") ? v.types : null); } catch (eT0) { /* 类型表失败 ⇒ 回落旧表 */ }
				applyStoreEntries(Array.isArray(v.entries) ? v.entries : [], sessionId);
				nbHealthFromList(v);   // ★#391：取数成功 ⇒ 健康态回 true（含服务端 capability 降级判定）
			}).catch(function () { storeState.inFlight = null; storeState.failures += 1; nbHealthFail("fetch-failed"); });
			return storeState.inFlight;
		}
		/** ② 索引面落地（T2-b 件D）：**形状恒在、值可为空**；缺键/不可读 ⇒ **如实标降级**（不假绿）。
		 *  ⚠️ `want` 未被服务端识别（老服务端）⇒ 5 键**一个都没有** ⇒ 按"② 不可读"处理（`indexDegraded`）。 */
		function applyStoreSpatial(v, spatialOn) {
			var s = storeState.spatial;
			s.on = spatialOn === true;
			if (s.on !== true) { s.slots = []; s.unplaced = []; s.counters = null; s.orderHash = null; s.indexDegraded = false; odRegIngest(null, currentSessionId()); odRegDegraded = odRegReason(); return; }
			var hasAny = v && (Array.isArray(v.slots) || Array.isArray(v.unplaced) || v.counters != null || typeof v.indexDegraded === "string");
			s.slots = v && Array.isArray(v.slots) ? v.slots : [];
			// ★ (丙-lite) ①：**登记面**（只增不删）—— 每趟 `slots` 全量 `seq` 入登记表；降级原因如实记录（不静默）
			odRegIngest(s.slots, currentSessionId()); odRegDegraded = odRegReason();
			s.unplaced = v && Array.isArray(v.unplaced) ? v.unplaced : [];
			s.counters = v && v.counters && typeof v.counters === "object" ? v.counters : null;
			s.orderHash = v && typeof v.orderHash === "string" ? v.orderHash : null;
			s.indexDegraded = hasAny ? (typeof v.indexDegraded === "string" && v.indexDegraded ? v.indexDegraded : false) : "want-unsupported";
			// `(a)(b)`：状态卡（**形状恒在、值可为空**；老服务端不给该键 ⇒ 空 ⇒ 不渲染区块，逐字同现状）
			s.stateCards = v && Array.isArray(v.stateCards) ? v.stateCards : [];
			s.at = Date.now();
		}
		/** 状态卡集合（**只读**；`kind` 分区在渲染处做） */
		function storeStateCards() {
			var s = storeState.spatial;
			if (!s || s.on !== true || s.indexDegraded !== false) return [];
			return Array.isArray(s.stateCards) ? s.stateCards : [];
		}
		/** `(e)④`：② 判为**会话级卡**（(ii) 类）的 `cardId` 集 ⇒ **不进任何行、也不进未定位区**
		 *  （由状态卡区块承载；**不静默**：区块里如实列出）。 */
		function storeSessionCardIds() {
			var cards = storeStateCards();
			var set = {};
			for (var i = 0; i < cards.length; i++) {
				var c = cards[i];
				if (!c || String(c.kind) !== "session") continue;
				var ids = Array.isArray(c.cardIds) ? c.cardIds : [];
				for (var j = 0; j < ids.length; j++) if (typeof ids[j] === "string" && ids[j]) set[ids[j]] = 1;
			}
			return set;
		}
		/** §1.5 显示开关：`localStorage["dsh-notice-statecards"]` = `"global"`（**默认**）｜`"session"`。
		 *  **只过滤 `kind:"alert"`**；`"degrade"` 与 `"session"` **一律显示**（不受开关影响）。 */
		function storeStateCardMode() {
			try {
				var v = window.localStorage ? window.localStorage.getItem("dsh-notice-statecards") : null;
				return v === "session" ? "session" : "global";
			} catch (e) { return "global"; }
		}
		/* #37-KINDCOUNT-BEGIN */
		/** ★ 批4 `#37`（范围「乙」；**只增键、只观测、不进 `result`、不上屏、不降级**）——
		 *  **按卡类型（`data-family`）分桶**的读数量。
		 *  · **白名单单一来源** = 上方 `NOTICE_FAMILY_KINDS`（与甲-0 折叠保留 CSS **同一常量**）。
		 *  · **过滤谓词与 `cardsPanel` 完全相同**：`祖先链无 hidden 属性 ∧ el.getClientRects().length > 0`；
		 *    祖先走链由调用方算一次（`hid`）后传入 ⇒ 两者**不可能不同源**。
		 *  · `ids` ≤ `KIND_IDS_MAX`（超出 ⇒ 截断 ＋ `idsTruncated:true`，防 ① 记录膨胀）；
		 *    `noId` = 该 kind 中 `data-notice-card-id === ""` 的张数（**如实上报身份覆盖边界，不藏** `ENV §一.6②`）。
		 *  · ⚠️ **已知低报（如实登记、禁静默）**：折叠开关【开】时 `FOLDKEEP_CSS` 用
		 *    `display:block !important` 把带 `hidden` 的包裹层**重新显示**，而本谓词**遇 `hidden` 即判不可见**
		 *    ⇒ 此时 `kindPanel[kind].n` **系统性偏小**、这部分被计入 `kindFolded`。
		 *    开关态只在客户端 `localStorage`、B 侧**不可独立复核** ⇒ 由 VM 场 A4 臂专测（交接件 §6）。
		 *  · 语义三分（**不假红**）：可见 ⇒ `kindPanel`；**有折叠成因** ⇒ `kindFolded`（**不算缺陷**）；
		 *    **节点已挂载且无折叠成因却不可见** ⇒ `kindUnshown`（**真缺** ⇒ **会计红的告警信号**，
		 *    边界判据 `健康会话 ⇒ kindUnshown 全键 == 0`）。两键都落盘、都 `grep` 得到、都不许藏。 */
		function kindBucketsInit() {
			var kp = {}, kf = {}, ku = {};
			for (var ki = 0; ki < NOTICE_FAMILY_KINDS.length; ki++) {
				kp[NOTICE_FAMILY_KINDS[ki]] = { n: 0, ids: [], noId: 0 };
				kf[NOTICE_FAMILY_KINDS[ki]] = 0;
				ku[NOTICE_FAMILY_KINDS[ki]] = 0;
			}
			return { kp: kp, kf: kf, ku: ku };
		}
		/** `ids` 上限（超出截断并置 `idsTruncated:true`） */
		var KIND_IDS_MAX = 8;
		/** 把**一个**已匹配 `[data-notice-banner]` 的节点并入分桶。
		 *  @param acc `kindBucketsInit()` 的返回对象（**原地累加**）
		 *  @param el  节点
		 *  @param hid 祖先链上是否出现 `hidden`（**由调用方以与 `cardsPanel` 同一循环算出**，此处不重走） */
		function kindBucketOf(acc, el, hid) {
			var fam = null;
			try { fam = el && el.getAttribute ? el.getAttribute("data-family") : null; } catch (eF) { fam = null; }
			if (typeof fam !== "string" || !Object.prototype.hasOwnProperty.call(acc.kp, fam)) return;   /* 非白名单 kind ⇒ 不出键 */
			var bucket = acc.kp[fam];
			var drawn = false;
			try { drawn = el.getClientRects().length > 0; } catch (eR) { drawn = false; }
			if (!hid && drawn) {
				bucket.n += 1;
				var cid = "";
				try { cid = el.getAttribute("data-notice-card-id") || ""; } catch (eC) { cid = ""; }
				if (cid === "") bucket.noId += 1;
				else if (bucket.ids.length < KIND_IDS_MAX) bucket.ids.push(cid);
				else bucket.idsTruncated = true;
			} else if (hid) {
				acc.kf[fam] += 1;   /* 折叠成因：不算缺陷 */
			} else {
				acc.ku[fam] += 1;   /* 真缺：告警信号 */
			}
		}
		/* #37-KINDCOUNT-END */
		/** 渲染回报（T2-b 件D；设计稿 §5.2）：A **绝不写文件**（doctrine R1）⇒ 经**既有** `/host-compat` 路由回报；
		 *  端点只把它折成 ① 的一条 `RENDER` 记录（**不改分片、不改 ②**）。失败 ⇒ 只计数（不 throw、不影响渲染）。 */
		function storeReportRender(p, sidOverride) {
			try {
				var sid = sidOverride || storeState.sessionId;
				if (!sid) return;
				// ★ `#A248` 四：记下**最近一次载荷**（供"面板卸载补发 `visible:false`"复用 ⇒ 不用 `null` 造出会污染
				//   `expect/actual/unplaced` 恒等判读的 `RENDER`）。**只在本会话自身上报时记**（`sidOverride` 不覆盖）。
				// ★ 批4 `#37`（范围「乙」）：**同批把三个新键也存进 `lastPayload`** —— 否则"面板卸载补发 `visible:false`"
				//   那条 `RENDER`（`:3545`／`:3606` 复用 `lastPayload`）会**缺 `kindPanel`** ⇒ 读数**忽有忽无**（时序型假阴）。
				//   **缺省语义**：未传 ⇒ 存 `null` ⇒ 下游 `store.js` **不写键**（同 `cardsPanel`/`visible`/`counters` 的 T11 口径）。
				if (!sidOverride) storeState.spatial.lastPayload = { expect: p.expect, actual: p.actual, unplaced: p.unplaced, unplacedRenderable: p.unplacedRenderable === undefined ? null : p.unplacedRenderable, cards: p.cards, cardsPanel: p.cardsPanel === undefined ? null : p.cardsPanel, visible: p.visible === undefined ? null : p.visible, kindPanel: p.kindPanel === undefined ? null : p.kindPanel, kindFolded: p.kindFolded === undefined ? null : p.kindFolded, kindUnshown: p.kindUnshown === undefined ? null : p.kindUnshown };
				// ★ T11（段W-2b ③）：**只增两键** `cardsPanel`（DOM 口径：面板内**可见**卡节点数）/`visible`（判别位：
			//   **缺省 = 未知** ⇒ B 不判）；`cards` **不改名**；两键**不纳入 `result`**（`#C5` 只观测）。
			// ★ `T-E′` 前半（2026-09-21 obs3S7 `#A57`；**只增键、只观测**）：把 A 侧**四个定位计数**随 `RENDER` 一起回报
			//   ⇒ 落 B ① 的 `RENDER` 记录（B 原样保存）⇒ **只读可核**（健康会话应为 0）；**不新增 DOM 行、不改任何上屏文案/样式**
			//   （上屏落码须等用户在小预览点头 ⇒ 本件只交可读面）。
			// ★ `#A63` ①：**显式传入优先**（调用点已带 ⇒ 用它）；仅在未传时**兜底现算**（旧调用点/补发路径）。
			var _cntT = (p && p.counters && typeof p.counters === "object" && !Array.isArray(p.counters)) ? p.counters : (function () {
				try { var a = storeAlignAll(); return a ? { pending: a.pending, pendingNoNode: a.pendingNoNode, slotIdHit: a.slotIdHit, newRulesPending: a.newRulesPending } : null; } catch (e) { return null; }
			})();
			var _bottomT = storeBottomSnapshot();   /* ★0.11.23（P3e 遥测）：底部浮层/spacer/补滚快照（debug 位关 ⇒ null） */
			/* ★0.11.32（P3p）：**overlap 必须嵌进已白名单的 bottom** —— index.js/store.js 只透传 bottom（0.11.23 批），
			   顶层新键 overlap 会被端点静默丢弃；debug 关时 bottom 为 null ⇒ 退化为只带 overlap 的对象（保证可落记录）。 */
			try {
				var _overlapT = storeOverlapSnapshot();   /* always-on；与 __DSH_NOTICE_OVERLAP__ 同源 */
				if (_overlapT) { if (!_bottomT || typeof _bottomT !== "object") _bottomT = {}; _bottomT.overlap = _overlapT; }
			} catch (eOV) { /* overlap 失败绝不影响 RENDER */ }
			/* ★0.11.51（P4j）：queue 卡折叠判定快照（最近 ≤3 条，每项 ≤80B）落入白名单 bottom.fold。 */
			try {
				var _foldT = nbFoldCollect();
				if (_foldT && _foldT.length) { if (!_bottomT || typeof _bottomT !== "object") _bottomT = {}; _bottomT.fold = _foldT.slice(0, 3); }
			} catch (eFD) { /* fold 失败绝不影响 RENDER */ }
			compatRpc("notice/render-report", { sessionId: sid, expect: p.expect, actual: p.actual, unplaced: p.unplaced, unplacedRenderable: p.unplacedRenderable === undefined ? null : p.unplacedRenderable, cards: p.cards, cardsPanel: p.cardsPanel === undefined ? null : p.cardsPanel, visible: p.visible === undefined ? null : p.visible, counters: _cntT, kindPanel: p.kindPanel === undefined ? null : p.kindPanel, kindFolded: p.kindFolded === undefined ? null : p.kindFolded, kindUnshown: p.kindUnshown === undefined ? null : p.kindUnshown, bottom: _bottomT }).then(function (r) {
					storeState.spatial.reports += 1;
					if (r && r.ok === true && r.value && typeof r.value.seq === "number") storeState.spatial.lastReportSeq = r.value.seq;
				}, function () { storeState.spatial.reports += 1; });
				/* ★0.11.35（P3s）：渲染后 rAF×2 跑一次重叠护栏（只动 marginTop；诊断 overlapNudge）。 */
				try {
					if (typeof requestAnimationFrame === "function") requestAnimationFrame(function () { requestAnimationFrame(function () { try { storeOverlapEnforce(); } catch (eOE) { /* 忽略 */ } }); });
				} catch (eRA) { /* 忽略 */ }
			} catch (e) { /* 回报绝不影响渲染 */ }
		}
		/** 兜底轮询：失败退避 5→15→60s；隐藏即停；`pollMs === 0` 且无失败 ⇒ 不排期 */
		function storeScheduleNext() {
			if (storeTimer) { clearTimeout(storeTimer); storeTimer = null; }
			var hidden = false;
			try { hidden = !!(document && document.hidden); } catch (e) { hidden = false; }
			if (hidden) return;
			var delay = storeState.failures > 0
				? NOTICE_BACKOFF[Math.min(storeState.failures, NOTICE_BACKOFF.length) - 1]
				: NOTICE_POLL_MS;
			if (!(delay > 0)) return;
			storeTimer = setTimeout(function () { storeTimer = null; storeTick(); }, delay);
		}
		/** B①/B②（obs#3，2026-09-15）：**取数对象恒 = 正在查看的会话**；会话一变 ⇒ 先清旧快照再重取重绘。
		 *  现状缺陷（DOM 已复现）：刷新只由 TOUCH/订阅者驱动、**无会话切换监听** ⇒ 切会话后仍渲染旧会话的卡
		 *  （现象②「切会话不重判」/ ③「跨会话搬家」）。本函数为**唯一取数入口**，切换检测在此收口。 */
		var storeSessionBound = false;
		var storeSwitchDegraded = false;
		/** 降级上报（一次性、可见、不刷屏）：状态置 DEGRADED + reason，并让订阅者重渲染 */
		function storeDegraded(reason) {
			try {
				storeState.degraded = true;
				storeState.reason = String(reason || "degraded");
				notifyStore();
				if (typeof debug === "function") debug("store DEGRADED: " + storeState.reason + "（会话切换订阅不可用 ⇒ 退化为轮询）");
				try { if (typeof console !== "undefined" && console.warn) console.warn("[dsh-notice-banner] DEGRADED: " + storeState.reason); } catch (e2) { /* 忽略 */ }
			} catch (e) { /* 绝不上抛 */ }
		}
		function storeRefreshCurrent(force) {
			var cur = currentSessionId();
			// ★A24：三级全取不到 ⇒ **可见降级**（禁"静默 0 卡"：`ENV §一.6★禁静默化`＋准入 B2）。
			//   只在"确有订阅（＝本该取数）"时点名，避免空转刷屏；同一分钟最多 warn 一次。
			if (!cur && STORE_SUBSCRIBERS > 0) {
				storeRenderState.degraded = true;
				storeRenderState.degradeReason = "session-id-unavailable";
				storeState.reason = "session-id-unavailable";
				try {
					var _warnAt = storeWarnTierAt.last;
					var _now = Date.now();
					if (!_warnAt || _now - _warnAt > 60000) {
						storeWarnTierAt.last = _now;
						try {
							if (pluginCtx && pluginCtx.logger && typeof pluginCtx.logger.warn === "function") {
								pluginCtx.logger.warn("[dsh-notice-banner] session-id-unavailable：三级会话身份取值全失败 ⇒ store 取数未启动（活卡不显示，面板点名 session-id-unavailable）");
							}
						} catch (eW1) { /* 忽略 */ }
						try { if (typeof console !== "undefined" && console.warn) console.warn("[dsh-notice-banner] session-id-unavailable（降级可见：活卡暂不显示）"); } catch (eW2) { /* 忽略 */ }
					}
				} catch (eW3) { /* 忽略 */ }
			}
			if (force === true || cur !== storeState.sessionId) {
				if (storeRenderState.degradeReason === "session-id-unavailable") { storeRenderState.degraded = false; storeRenderState.degradeReason = ""; }
				storeState.sessionId = cur;
				storeState.entries = [];
				storeState.byKey = {};
				storeState.keys = [];
				storeState.pinnedKeys = [];
				nbResetPinnedStale();   // 切会话清 pinned stale 标记（避免跨会话残留；与 storeRefresh 空会话早退一致）
				storeRev += 1;   /* ★`#A42`：切会话 ⇒ 回合级映射立即失效（不沿用上一会话结果） */
				// S3（obs#3，根因位）：**清空锚点表** —— 锚点以 seq 登记（client.js storeAddAnchor），
				//   原先唯一重置条件是"seq 回退（窗口重放）"，与会话无关 ⇒ 切会话不重置 ⇒ 旧锚点+旧卡残留。
				//   此处随会话切换清空 + notifyStore()（已挂载节点会按新状态重渲染 ⇒ 旧卡消失）；
				//   ⚠️ 仍**不在 `match()` 里做**（守纯函数约束）。
				if (anchorSessionScopeOn()) {
					storeState.anchorList = [];
					storeState.anchored = {};
					// ⚠️ `anchorMounted` **刻意不清理**（sticky）—— 组件实例在窗口重放/切回时通常**不重新挂载**，
					//    清理会让"已渲染"的锚点被误判为"未渲染" ⇒ 假 `stale-unrendered`。代价 = 同 seq 复用时漏报（登记未覆盖）。
					storeState.anchorSession = cur;
				}
				odKept = 0; odFbUsed = false;   // 段R C1/C2：切会话 ⇒ 本趟按需/保底计数归零
				cmdSeqClear();                  // ★0.11.19（b.5）：切会话 ⇒ commandId → seq 映射作废（commandId 仅会话内唯一）
				storeActivityReset();           // ★0.11.29（P3m）：切会话 ⇒ 清突发/尾随/去抖定时器与最近发请求时间戳
				nbSpacerRemove();               // ★0.11.23（P3e）：切会话 ⇒ 移除底部滚出空间 spacer（旧会话的流末元素）
				odPlanDone = false;             // 段R 路线A：**切会话 ⇒ 按需计划作废**（否则新会话锚点会被旧计划裁光）
				odLastAnchorSeq = -1;
				storeState.degraded = false;
				storeState.reason = "";
				notifyStore();
			}
			return storeRefresh(cur);
		}
		function storeTick() {
			try {
				storeRefreshCurrent().then(function () { storeScheduleNext(); }, function () { storeScheduleNext(); });
			} catch (e) { storeScheduleNext(); }
		}
		/* ── 段 2 修复①：取数改由**订阅层**驱动（`match()` 内不再取数、不再有副作用）──────────────
		 * 规则：**有组件订阅才取数**（订阅数 0 ⇒ 零定时器、零请求）；订阅出现时去抖刷新一次 + 700ms 尾随一次，
		 * 之后只靠空闲兜底轮询（`pollMs`，隐藏即停、失败退避）。⇒ 事件再多也不放大请求（事故根因之一）。 */
		function storeSubscribersChanged() {
			if (STORE_SUBSCRIBERS > 0) {
				bindSessionSwitch();              // B①/B②：订阅宿主列表（只读）⇒ 切会话立即重取重绘
				storeDebouncedRefresh();          // 订阅出现 ⇒ 去抖 + 尾随各一次（"尾随一次即可"）
				if (NOTICE_POLL_MS > 0) storeScheduleNext();
				bindStoreVisibility();
			} else {
				if (storeTimer) { clearTimeout(storeTimer); storeTimer = null; }
				if (storeDebounceTimer) { clearTimeout(storeDebounceTimer); storeDebounceTimer = null; }
				if (storeTrailTimer) { clearTimeout(storeTrailTimer); storeTrailTimer = null; }
			}
		}
		/** 去抖刷新（订阅层专用；同一窗口内多次调用只发一次请求 + 一次尾随） */
		function storeDebouncedRefresh() {
			if (storeDebounceTimer) return;
			storeDebounceTimer = setTimeout(function () {
				storeDebounceTimer = null;
				storeRefreshCurrent();
			}, NOTICE_TOUCH_THROTTLE_MS);
			if (!storeTrailTimer) {
				storeTrailTimer = setTimeout(function () {
					storeTrailTimer = null;
					if (STORE_SUBSCRIBERS > 0) storeRefreshCurrent();
				}, NOTICE_TOUCH_TRAIL_MS);
			}
		}
		/** B①/B②（obs#3，2026-09-15）：**会话切换/重连 ⇒ 立即重取重绘**。
		 *  权威触发源 = 宿主 `sessions` 服务的 **`list.subscribe()`**（只读订阅；`list` 快照的 `current` 即"正在查看的会话"）。
		 *  为什么不用 `match()`：段 2 修复① 已把 `match()` 定为**纯函数**（无订阅/无取数/无副作用），不能复活那个副作用。
		 *  面缺失（无 `sessions` / 无 `subscribe`）⇒ **不报 OK，静默降级**到既有"可见性轮询 + 订阅层去抖"。 */
		function bindSessionSwitch() {
			if (storeSessionBound) return;
			try {
				var svc = pluginCtx && pluginCtx.get ? pluginCtx.get("sessions") : null;
				var list = svc && svc.list;
				if (!list || typeof list.subscribe !== "function") {
					// 红线 §一.6②：**降级必须可见**（禁"报 OK 而功能坏"、禁静默半开）⇒ 一次性上报，不刷屏：
					//   ① debug 日志 ② store 状态置 DEGRADED + 原因（组件订阅者可读到）③ 控制台一次性 warn
					if (!storeSwitchDegraded) {
						storeSwitchDegraded = true;
						storeDegraded("session-subscribe-missing");
					}
					return;   // 降级：交给既有轮询
				}
				storeSessionBound = true;
				list.subscribe(function () {
					try {
						var cur = currentSessionId();
						if (cur !== storeState.sessionId) storeRefreshCurrent();
					} catch (e) { /* 忽略：绝不打断宿主 */ }
				});
			} catch (e) { /* 忽略 */ }
		}

		/** 可见性绑定（只绑一次；隐藏即停轮询） */
		function bindStoreVisibility() {
			if (storeVisibilityBound) return;
			storeVisibilityBound = true;
			try {
				document.addEventListener("visibilitychange", function () {
					try {
						if (document.hidden) {
							if (storeTimer) { clearTimeout(storeTimer); storeTimer = null; }
							storeBurstClear();   /* ★0.11.29：页面隐藏 ⇒ 停短突发（定时点触发时也另有 hidden 门控） */
						} else if (STORE_SUBSCRIBERS > 0) storeTick();
					} catch (e) { /* 忽略 */ }
				});
			} catch (e) { /* 无 document（SSR/测试）⇒ 只靠订阅层 */ }
		}

		/* ---------- 路线 D：**宿主自有事件当锚点**（数据源 = 我们的 store，锚点 = 宿主事件，只读零自写） ----------
		 * 宿主对**每一个**会话事件都会调用所有已注册 def 的 `match`（消费点 `conversation/lib/client.js:847-856`
		 * `dispatchInput` 的 `for (const definition of this.eventDefinitions.entries()) definition.match(event)`），
		 * 无类型白名单 ⇒ 我们直接拿宿主自己的事件当锚点。
		 * **归属规则（确定性、单一所有者）**：条目 `E` 归到「**时间不晚于 `E.at` 的最后一个锚点**」；
		 * 早于全部锚点 ⇒ 归最早锚点；晚于全部锚点 ⇒ 归**最后一个锚点（开放尾）**。
		 * 于是：命令类条目归到紧随其后的 `command/done`、回合类条目归到本回合的 `turn/start`/`step/end`、
		 * 历史条目在窗口重放时各自归到**自己那一回合**的锚点（原位保留，C2 历史语义不动）。
		 * 锚点节点**常驻**（即使当前无条目）：宿主 CSS `.flowItem:empty{display:none}` + 兄弟 margin 规则
		 * 显式排除 `:empty`（`dsh-client-ui-chat` 的 `EvIC1a_column > … :not(.EvIC1a_flowItem:empty) ~ …`）
		 * ⇒ **空节点零布局、零间距**，因此"取数比事件晚到"不再丢卡（组件订阅 store 自行重渲染）。 */
		/* ⚠️ 段 2 修复②：锚点类型**按实测收敛**为低频稳定两类 —— `turn/start`（**每回合至多 1 个**）+ `command/done`（每次命令至多 1 个）。
		 * 依据（段 1 副本实测：9,901 行 / maxSeq 262,018）：`turn/start`=24、`command/done`≈个位数，
		 * 而 **`step/end`=137**（正是"节点/订阅爆炸"的主放大器，**已移除**）；`turn/end`=24 亦**移除**
		 * （其职责由"开放尾归属"承担：晚于最后一个锚点的条目归最后一个锚点，无需额外锚点）。 */
		// obs#3 修法①（2026-09-15 仲裁 #A60 一-3）：加入 **turn/end** —— 气泡/卡片的"身份锚点"（**回合末**）：
		//   宿主 turn/start 与 turn/end 均带 `data.turn`（生产实测），故"按 turn 对齐"有输入可用。
		var STORE_ANCHOR_TYPES = { "turn/start": 1, "turn/end": 1, "command/done": 1, "tool/call": 1 };
		/** 裁顶**优先保留集**（`#A131` §4③）：既有 3 类优先保留、`tool/call` **优先让位**
		 *  （让位者**不落 `pending`**，必须回退到已建锚点渲染 —— 见 `odPlanGet` 的 `yielded` 与 `storeAlignAll` 的 `yieldedFallback`）。 */
		var OD_CORE_TYPES = { "turn/start": 1, "turn/end": 1, "command/done": 1 };
		/** 锚点上限 —— **自 2026-09-17（仲裁 `#A132` §2①）起改为"很宽的保险值"**：
		 *  · 用户口径：**先不为省资源牺牲可见性**（卡顿再说）⇒ 正常会话**不再裁顶**（旧值 12 会把长会话的卡挤进 `pending`）；
		 *  · 仅在**异常兜底**时生效；一旦触发，被让位的卡**必须渲染在最近的已建锚点**（`storeAlignAll` 的重定向），**绝不落 `pending`**；
		 *  · 应急回滚阶梯（部署卡 §2④）：`dsh-notice-od-toolcall="0"`（不把 `tool/call` 入候选、秒级、无需部署）→ 调小本值 → 弹药回退 + 强刷。 */
		var NOTICE_ANCHOR_MAX = 200;
		/** obs#3 段O（#A102 四 ②）：**命令类**条目「`at` 之后最近锚点」的**时间距离上限 Δ**（ms）。
		 *  Δ 依据（生产实测 2026-09-17，会话 35a89553 的 4 条 balance）：命令发射 → **自身** `command/done`
		 *  锚点的 gap = **3 / 6 / 6 / 7 ms**；而「之后最近锚点」若**不相关**则 ≥ **5042 ms**；
		 *  另见「之前最近锚点」backGap = 5312 / 168429 / 11794 / 5042 ms —— **旧语义正是"跑到回合开头"的成因**。
		 *  ⇒ 取 **1000 ms**：对真实情形 **140×** 余量、对误配 **5×** 安全边界；**超限 ⇒ 回退旧语义**。 */
		var CMD_ANCHOR_MAX_GAP_MS = 1000;
		/** 渲染总开关（段 2 修复③）：默认 **开**；异常（超限/抛错/取数失败）⇒ **自动关闭并静默缺席**；
		 *  手动关闭：`localStorage["dsh-notice-store-render"] = "0"`（保留一个版本；免整包回滚）。 */
		var NOTICE_RENDER_DEFAULT = true;
		function storeRenderOn() {
			try {
				if (storeRenderState.autoOff) return false;
				var raw = window.localStorage ? window.localStorage.getItem("dsh-notice-store-render") : null;
				if (raw === "0") return false;
				if (raw === "1") return true;
			} catch (e) { /* 无 localStorage ⇒ 用默认值 */ }
			return NOTICE_RENDER_DEFAULT;
		}
		/** 自动关闭（静默：只记计数，不 throw、不上屏、不打断旧会话日志折叠路径） */
		function storeRenderAutoOff(reason) {
			if (storeRenderState.autoOff) return;
			storeRenderState.autoOff = true;
			storeRenderState.reason = String(reason || "unknown");
		}

		/* ══════════════════════════════════════════════════════════════════════════════════════
		 * obs#3 段R ①（C1–C3）：⑤ 步骤锚点「**两趟按需**」+ 保底（C2）+ 超限**如实计数**（C3）
		 *   依据：段R 设计与报价 §1（`8665219e…`，仲裁采信）＋ 格② VM 实测（`segP2b-vm-scale.md` `6c93ec0c…`）
		 *   **前提（格② 硬结论，不得绕过）**：`match()` 在**宿主派发当刻**跑、而条目取数**尚未发生**（取数由订阅驱动）
		 *     ⇒ **只能两趟**：冷载 **fail-open 全建** 并把「有卡锚点集合」写 `localStorage`；**热载只建该集合**。
		 *     ⇒ **首访仍全量**（如实登记为已知限制；「首访即按需」需改**契约面**（服务端给"有事件的 step 列表"）⇒ C4 不做）。
		 *   **开关（只读自有 `localStorage`；R1：不新增直连宿主、不写宿主数据、加载期 inert）**：
		 *     · `dsh-notice-od-mode`：`"any"`（默认＝按需）｜`"off"`（＝全量旧行为，**应急回滚位**）
		 *     · `dsh-notice-od-drop`：`"<seq,…>"` **故障注入**（强制不建这些锚点 ⇒ 其条目**如实落 pending**）
		 *     · `dsh-notice-od-hide`：`"<seq,…>"` **故障注入**（锚点仍建、节点不渲染 ⇒ 造 D2 ① 态正控）
		 *     · `dsh-notice-od-cache`：缓存本体 `{v,sid,at,want:[seq],anchors:[[seq,time,turn]]}`（本插件自写自有数据）
		 *   **两条硬保证**：**订阅数 ≥1 恒成立**（C2＝保底锚点 ∪ 保活订阅）｜**锚点/订阅 ≤ `NOTICE_ANCHOR_MAX`**。
		 * ══════════════════════════════════════════════════════════════════════════════════════ */
		var OD_CACHE_KEY = "dsh-notice-od-cache";
		var OD_MODE_KEY = "dsh-notice-od-mode";
		var OD_DROP_KEY = "dsh-notice-od-drop";
		var OD_HIDE_KEY = "dsh-notice-od-hide";
		/** 缓存新鲜度上限（超期 ⇒ 视为**冷载** fail-open 全建）；会话 id 不符亦同（防跨会话误裁） */
		var OD_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
		/** 缓存锚点表上限（防 localStorage 膨胀；超限丢 seq 最小者） */
		var OD_CACHE_MAX_ANCHORS = 400;
		/** 缓存写入节流（取数频繁时不刷写） */
		var OD_PERSIST_MIN_MS = 5000;
		/** D2 ①（universe 内锚点承载条目却无卡）判定的**挂载宽限**：新建锚点节点到组件挂载之间的窗口不判异常 */
		var OD_GRACE_MS = 1500;
		var odSeen = {}, odSeenN = 0, odSeenMin = -1;
		/* ══ ★ obs3S7 位置轴「已载入行建锚」(丙-lite) ①：**登记面 = 全量行 `seq`**（独立集合） ══
		 *  口径（`ENV §三.18⑩`③ / 插件手册「位置轴与锚面口径」）：**登记面 ≠ 载体/订阅面** ——
		 *   · 登记面 = 每趟 `notice/list` 的 `slots[]` **全量 `seq`** ⇒ **只增不删**、会话变即清、
		 *     **独立于 `odSeen` / `OD_CACHE_MAX_ANCHORS`**（那两个属**缓存加速面**、可丢 seq ⇒ 不得成为登记面的丢 seq 通道）；
		 *   · 载体/订阅面 = 只为「卡声明 `anchorSeq` ∪ 本趟承载卡片的锚点 ∪ 核心边界行」建节点/订阅（`NOTICE_ANCHOR_MAX` 只约束本面）。
		 *  **硬不变量**：**"登记表永不丢 seq"** ⇒ 判据 = 人为删一个 seq ⇒ 该卡必落错 ⇒ 必红。
		 *  ⚠️ 本块**只改自有面**：不碰宿主、不写滚动容器、不新增设置项。 */
		var odRegSeq = {}, odRegN = 0, odRegSid = null, odRegTrips = 0, odRegDegraded = "";
		/** 登记一趟（**只增不删**；会话变 ⇒ 整表清空；`slots` 非数组 ⇒ 只记降级、不动表） */
		function odRegIngest(slots, sid) {
			try {
				if (odRegSid !== sid) { odRegSeq = {}; odRegN = 0; odRegSid = sid; }
				if (!Array.isArray(slots)) return;
				odRegTrips += 1;
				for (var i = 0; i < slots.length; i++) {
					var sq = slots[i] && slots[i].seq;
					if (typeof sq === "number" && isFinite(sq) && odRegSeq[sq] !== 1) { odRegSeq[sq] = 1; odRegN += 1; }
				}
			} catch (e) { /* 登记失败 ⇒ 退化为现状（不上抛、不影响渲染主链） */ }
		}
		/** 登记面命中（`odRegSeq` 的**唯一读点**） */
		function odRegHas(seq) { return typeof seq === "number" && isFinite(seq) && odRegSeq[seq] === 1; }
		/** ★ (丙-lite) ①：**`seqSet` = 「登记表 ∪ 已建锚」** 的**唯一合并点**
		 *  （离线 harness **抽取本函数原文**求值；旧件只认"已建锚" ⇒ 缺锚即回退。`builtSet` 不被改写） */
		function odRegMerge(builtSet) {
			var out = {};
			try {
				for (var k in builtSet) if (Object.prototype.hasOwnProperty.call(builtSet, k)) out[k] = 1;
				for (var s2 in odRegSeq) if (Object.prototype.hasOwnProperty.call(odRegSeq, s2)) out[s2] = 1;
			} catch (e) { return builtSet || {}; }
			return out;
		}
		/** ★ (丙-lite) ③：**如实降级**（登记面不可用的原因；`""` = 可用 ⇒ **不静默**） */
		function odRegReason() {
			try {
				if (!storeSpatialOn()) return "spatial-off";   /* 回退位 ON（`dsh-notice-legacy-render=1`）⇒ 不取行面 */
				var s3 = storeState.spatial;
				if (!s3 || s3.on !== true) return "spatial-off";
				if (s3.indexDegraded !== false) return String(s3.indexDegraded || "index-degraded");
				if (!odRegN) return "no-rows";
				return "";
			} catch (e) { return "error"; }
		}
		/** 卡声明面（**卡声明 `anchorSeq`** 的 seq 集）—— 载体面输入之一；随条目集合变化重算 */
		var odDeclaredSeq = {}, odDeclaredN = 0, odDeclaredSid = null;
		function odDeclaredRebuild(entries, sid) {
			try {
				if (odDeclaredSid !== sid) { odDeclaredSeq = {}; odDeclaredN = 0; odDeclaredSid = sid; }
				var next = {}, n = 0, arr = Array.isArray(entries) ? entries : [];
				for (var i = 0; i < arr.length; i++) {
					var sq = arr[i] && arr[i].anchorSeq;
					if (typeof sq === "number" && isFinite(sq) && next[sq] !== 1) { next[sq] = 1; n += 1; }
				}
				odDeclaredSeq = next; odDeclaredN = n;
			} catch (e) { /* 忽略（退化为现状） */ }
		}
		/** 卡声明命中 */
		function odDeclaredHas(seq) { return typeof seq === "number" && isFinite(seq) && odDeclaredSeq[seq] === 1; }
		/** ★ obs3S7 (丙-lite) ②：**建锚门槛**（**唯一判定点** ⇒ 离线 harness **抽取本函数原文**求值）
		 *  返回闭集：`"core"` 核心三类无条件建 ｜ `"want"` 在按需名单内 ｜ `"declared"` **卡声明了 `anchorSeq`**（本批新增输入）
		 *           ｜ `"yield"` 让位锚点（不建、只登记 turn 身份）｜ `"fallback"` 保底锚点（每趟至多 1 个）
		 *           ｜ `"reject"` 不建 ｜ `"decline"` 注入强制不建。
		 *  `plan == null`（冷载 fail-open / `od-mode=off`）⇒ `"core"`（= **旧行为"全建"**，逐字不变）。 */
		function odAdmitAnchor(type, seq, plan) {
			if (!plan) return "core";
			if (plan.declined && plan.declined[seq]) return "decline";
			if (OD_CORE_ANCHOR_TYPES[type]) return "core";
			if (plan.want && plan.want[seq]) return "want";
			if (odDeclaredHas(seq)) return "declared";   /* ← 本批新增：卡声明的行 ⇒ 必建载体（已载入 ⇒ gap=1） */
			if (odYieldedN && odYieldedMap[seq]) return "yield";
			if (odKept === 0 && !odFbUsed && plan.room && seq > odWantMax) return "fallback";
			return "reject";
		}
		/** ★ 段U6 v2-b：**缓存载荷里那份"跨窗口锚点集"**的 `回合 → turn/end seq` 映射（缺口判据的参照集）。 */
		var odCacheTurnEnd = {};
		/** ★ 段U6 v2-a：**既有 3 类核心锚点**（账本/费用/状态卡挂这三类）—— 写 `want` 时**永远保留**；`tool/call` 仍走按需。 */
		var OD_CORE_ANCHOR_TYPES = { "turn/start": 1, "turn/end": 1, "command/done": 1 };
		var odPlan = null, odPlanDone = false, odPlanSid = null, odPlanMark = -1;   // `odPlanSid`：计划所属会话（**会话变 ⇒ 计划作废重算**）；`odPlanMark`：算就时的 `odBk.backfills` 快照（扩窗回填 ⇒ 陈旧）
		var odDeclinedMap = {}, odDeclinedN = 0, odDeclinedList = [];
		/** 锚点 seq ⇒ 事件类型（`match()` 里登记；供"让位优先级"与缓存写入。未知 ⇒ 按**既有 3 类**对待） */
		var odAnchorType = {};
		/** **让位锚点**（`#A131` §4③④）：裁顶时被牺牲的按需锚点（`tool/call` 优先让位）。
		 *  ⇒ 它们**不进 `sel`、也不进 `declined`** ⇒ 受影响条目**回退到已建锚点渲染**（**不得落 `pending`** ⇒ 可见卡不减少）。 */
		var odYieldedMap = {}, odYieldedN = 0, odYieldedList = [];
		var odWantMax = -1, odKept = 0, odLastAnchorSeq = -1;
		/** **保底锚点 latch（每趟至多 1 个）** —— 段R VM 实测（`segR-vm-verify.md` §待裁-1）暴露：
		 *  故障态（按需集合**被整体裁掉**）下 `odWantMax === -1` ⇒ 若不加 latch，"已建 0 个"对**每个**未裁锚点都成立
		 *  ⇒ 保底分支会把**全部**未裁锚点建出来（实测 30 个 > `NOTICE_ANCHOR_MAX`）⇒ 与"锚点/订阅 ≤12"口径冲突。
		 *  latch 后：故障态恒 **恰 1 个** 保底锚点（订阅 ≥1、PEND 行有载体、计数如实），总数仍 ≤12。 */
		var odFbUsed = false;
		var odPlanRetry = false;      // 会话 id 迟到 ⇒ 允许**重算一次**计划（否则整页退化为冷载全量）
		var odAnchorSeenAt = {};
		var odLastPersistAt = 0, odLastPayload = "";
		var odKeepAliveOff = null;
		var odBk = { mode: "any", cold: true, wantSize: 0, declined: 0, kept: 0, fallback: 0,
			keepAlive: false, pendingDeclined: 0, staleHidden: 0, staleKeys: 0,
			backfills: 0, pendingStuck: 0, lastPending: -1, yielded: 0, yieldedFallback: 0, sigMiss: 0, declaredBuilt: 0,
			wantUnsound: 0, anchorMiss: 0, cacheDrop: 0, expandBuilt: 0, expandCapped: 0, coreBuilt: 0, coreOverflow: 0 };   /* 段U12 M1 */   /* U5b/U5a · 段U9 L1 · 段U10 L1′ */
		/** ★段U10 L1′：**单次扩窗趟的补建上限**；超限后本趟不再补建（回到现状）并计 `expandCapped`。 */
		var OD_EXPAND_CAP = 120;
		/** ★段U9 L1：**扩窗趟**边界 —— `odExpandUntil` = 进入扩窗趟时的**旧高水位**；补建只覆盖"比它更旧"的那一段。 */
		var odExpandUntil = -1, odExpandPass = false;
		function odMode() {
			try { return String((window.localStorage && window.localStorage.getItem(OD_MODE_KEY)) || "any"); } catch (e) { return "any"; }
		}
		/** ★ 应急开关（`#A132` §2④(i)）：`localStorage["dsh-notice-od-toolcall"]="0"` ⇒ **不把 `tool/call` 纳入锚点候选**
		 *  （秒级生效、无需部署 ⇒ 回到本批之前的定位精度；回滚阶梯第一级）。缺省 ⇒ 正常纳入。 */
		function odToolCallOff() {
			try { return window.localStorage ? window.localStorage.getItem("dsh-notice-od-toolcall") === "0" : false; } catch (e) { return false; }
		}
		/** ★ 应急开关（`#A132` §2④(ii)，本批新增）：`localStorage["dsh-notice-od-max"]="<正整数>"` ⇒ **临时把锚点上限调小**
		 *  （秒级生效、无需部署；缺省 ⇒ 用 `NOTICE_ANCHOR_MAX` = 200 的宽保险值）。用途：① 回滚阶梯第二级 ② 让"裁顶让位回退"
		 *  这条路径**可被机械验证**（把上限压到 12 即可在贴线夹具上触发 `yielded`）。 */
		function odMaxAnchors() {
			try {
				var raw = window.localStorage ? window.localStorage.getItem("dsh-notice-od-max") : null;
				var n = (raw == null ? NaN : parseInt(raw, 10));
				return (isFinite(n) && n >= 1) ? n : NOTICE_ANCHOR_MAX;
			} catch (e) { return NOTICE_ANCHOR_MAX; }
		}

		/** 字符串指纹（djb2 变体；确定、无依赖）—— 供"建锚点配置签名"压缩注入表 */
		function odStrHash(s) {
			var h = 5381;
			for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
			return h.toString(16);
		}
		/** ★ **建锚点配置签名**（仲裁 `#A142` 件2）：把「**改变"建哪些锚点"**」的全部开关纳入签名 ——
		 *  `od-mode`（按需/全量）／`od-toolcall`（是否纳入 `tool/call`）／`od-max`（上限）／`od-drop`・`od-hide`（注入，同样改变建锚点集合）。
		 *  **写**：`odPersist` 把它写进缓存载荷（`sig`）；**读**：`odCacheRead` 逐字对撞，**不一致 ⇒ 整份缓存作废 ⇒ 退化为冷载 fail-open 全建**。
		 *  **为什么**：换开关而不作废缓存 ⇒ 缓存 `want` 集合与"实际建得出的锚点"**错配** ⇒ 受影响条目被批量甩到少数已建锚点
		 *  = **堆叠 + 位置全错**（台账 #40 / `#A142` 二⑤ 已定因；阶梯已改为"换开关 + 同步状态复位"）。
		 *  ⚠️ **红线 6②**：作废后走的是**既有 fail-open 全建路径** ⇒ 不丢卡、不堆叠、不静默、可见卡数不减少。 */
		function odConfigSig() {
			try {
				var d = odSeqMap(OD_DROP_KEY), h = odSeqMap(OD_HIDE_KEY);
				var dk = Object.keys(d).sort().join(","), hk = Object.keys(h).sort().join(",");
				return odMode() + "|" + (odToolCallOff() ? "tc0" : "tc1") + "|" + odMaxAnchors() +
					"|d" + dk.length + ":" + odStrHash(dk) + "|h" + hk.length + ":" + odStrHash(hk);
			} catch (e) { return "err"; }
		}

		/** `"<seq,…>"` ⇒ `{seq:1}` 注入表（缺省 ⇒ 空集 ⇒ **inert**） */
		function odSeqMap(key) {
			var out = {};
			try {
				var raw = window.localStorage ? window.localStorage.getItem(key) : null;
				if (!raw) return out;
				var parts = String(raw).split(",");
				for (var i = 0; i < parts.length; i++) { var s = parts[i].trim(); if (s) out[s] = 1; }
			} catch (e) { /* 无 localStorage ⇒ 空集 */ }
			return out;
		}
		/** 缓存读取（**会话维度 + 新鲜度**双校验；任一不过 ⇒ `null` ＝ 冷载 fail-open 全建） */
		function odCacheRead() {
			try {
				if (!window.localStorage) return null;
				var raw = window.localStorage.getItem(OD_CACHE_KEY);
				if (!raw) return null;
				var c = JSON.parse(raw);
				// 缓存版本 2（2026-09-18 一次性迁移：v1 → v2，令现场所有旧缓存自动作废 ⇒ 走 fail-open 全建）
				if (!c || c.v !== 2) return null;
				var sid = currentSessionId();
				if (!sid || String(c.sid) !== String(sid)) return null;
				if (!(Date.now() - (typeof c.at === "number" ? c.at : 0) <= OD_CACHE_TTL_MS)) return null;
				// ★ #A142 件2：**建锚点配置签名**不一致（含旧缓存无 sig）⇒ **整份缓存作废** ⇒ 走既有 fail-open 全建（不丢卡/不堆叠/不静默）
				if (String(c.sig || "") !== odConfigSig()) { odBk.sigMiss += 1; return null; }
				if (!c.want || !c.want.length) return null;   // 空集合 ⇒ 不裁（C2 第一层：裁到 0 会静默）
				// ★ 段U4 U5b（自愈）：**同源一致性校验** —— `want` 的每个 seq 必须能在同一载荷的 `anchors`（本轮"见过的锚点"全集）
				//   记录中找到；越出该集合 = 异源/不自洽 ⇒ **整份作废** ⇒ 走既有 fail-open 全建（冷载路径，长期验证）。
				var _as = {}, _A = c.anchors || [];
				for (var _ai = 0; _ai < _A.length; _ai++) { if (_A[_ai]) _as[Number(_A[_ai][0])] = 1; }
				for (var _wi = 0; _wi < c.want.length; _wi++) {
					if (!_as[Number(c.want[_wi])]) { odBk.wantUnsound += 1; return null; }
				}
				// ★ 段U6 v2-b：**参照集 = 缓存载荷里的 `anchors`（跨窗口）**，而不是"本页 `odSeen`"（后者与 `want` 同窗口 ⇒ 缺口恒判不出）。
				odCacheTurnEnd = {};
				for (var _ci = 0; _ci < _A.length; _ci++) {
					var _c0 = _A[_ci];
					if (_c0 && _c0[3] === "turn/end" && _c0[2] != null) odCacheTurnEnd[Number(_c0[2])] = Number(_c0[0]);
				}
				return c;
			} catch (e) { return null; }
		}
		/** 按需计划（**每会话算一次**；会话 id 迟到或**会话变化**时重算）：`{want,declined,room}`；`null` ⇒ **fail-open 全建** */
		/** ★ obs3S7 (丙-lite) ②：**计划陈旧判定**（**唯一判定点** ⇒ 离线 harness **抽取本函数原文**求值）
		 *  会话变化 / 会话 id 迟到 / **扩窗·回填趟发生过**（`odBk.backfills` 前进）⇒ 重算。
		 *  ⇒ 令"扩窗后**新载入段的行**"进 `want`；`odExpandUntil` 的"扩窗趟有界"语义**不变**。 */
		function odPlanStaleNow() {
			if (!odPlanDone) return false;
			var sidNow = currentSessionId();
			if (odPlanSid !== null && odPlanSid !== sidNow) return true;
			if (odPlanRetry && sidNow) return true;
			if (odPlanMark !== odBk.backfills) return true;   /* ← 本批新增：扩窗/回填后重算 */
			return false;
		}
		function odPlanGet() {
			if (odPlanDone) {
				var sidNow = currentSessionId();
				// ★ 段R 路线A 修：**会话一变 ⇒ 计划立刻作废**（计划是按"上一趟该会话的有卡锚点"算的；沿用旧计划会把
				//   新会话的锚点几乎全裁掉 ⇒ 退化到"只剩保底锚点 1 个"。此类退化只在**页内切会话**时发生 ⇒ 必须重算）。
				var stale = odPlanStaleNow();   // ★ (丙-lite) ②：会话变化 / id 迟到 / **扩窗·回填过** ⇒ 重算
				if (!stale && !(odPlanRetry && sidNow)) return odPlan;
				odPlanDone = false; odPlanRetry = false;      // 会话变化 / 会话 id 迟到 ⇒ 重算
			}
			odPlanDone = true;
			odPlanMark = odBk.backfills;   /* ★ (丙-lite) ②：重算当刻记下回填计数 ⇒ "扩窗后重算"幂等一次 */
			odPlan = null;
			odPlanSid = currentSessionId();
			odDeclinedMap = {}; odDeclinedN = 0; odDeclinedList = [];
			odCacheTurnEnd = {};   /* 段U6 v2-b：计划重算 ⇒ 参照集一并重算（冷载时保持空 ⇒ 不产生缺口计数） */
			odYieldedMap = {}; odYieldedN = 0; odYieldedList = [];
			odWantMax = -1;
			odBk.mode = odMode();
			try {
				if (odBk.mode === "off") { odBk.cold = false; return null; }
				var c = odCacheRead();
				if (!c) { odBk.cold = true; if (!currentSessionId()) odPlanRetry = true; return null; }   // 冷载/缓存不可用 ⇒ 全量（C1 fail-open）
				odBk.cold = false;
				var drop = odSeqMap(OD_DROP_KEY);                       // 故障注入（VM 正控；缺省 inert）
				var want = {}, declined = {}, ks = [];
				for (var i = 0; i < c.want.length; i++) {
					var s = Number(c.want[i]);
					if (!isFinite(s)) continue;
					if (drop[String(s)]) { declined[s] = 1; continue; } // **注入专用**：强制不建 ⇒ 其条目**如实落 pending**（fail2 正控口径不变）
					if (!want[s]) { want[s] = 1; ks.push(s); }
				}
				// ★ 裁顶（`#A131` §4③④，**取代旧 C3 的"超出即落 pending"**）：按需集合 > `NOTICE_ANCHOR_MAX` 时 ——
				//   **既有 3 类锚点优先保留、`tool/call` 优先让位**；**让位者进 `yielded`**（不是 `declined`）
				//   ⇒ 受影响条目**回退到已建锚点渲染**（可见、位置精度降级），**绝不落 `pending`** ⇒ 贴线会话可见卡不减少。
				var typeOf = {};
				var atMap = {};
				for (var m0 = 0; m0 < c.anchors.length; m0++) {
					var a0 = c.anchors[m0];
					if (!a0) continue;
					atMap[Number(a0[0])] = (typeof a0[1] === "number" ? a0[1] : null);
					typeOf[Number(a0[0])] = (a0.length > 3 && typeof a0[3] === "string") ? a0[3] : null;
				}
				var yielded = {};
				if (ks.length > odMaxAnchors()) {
					var coreKs = [], tcKs = [];
					for (var k0 = 0; k0 < ks.length; k0++) {
						var tp = typeOf[ks[k0]];
						if (tp === "tool/call") tcKs.push(ks[k0]); else coreKs.push(ks[k0]);   // 未知类型 ⇒ 按既有 3 类对待（保守）
					}
					coreKs.sort(function (x, y) { return y - x; });   // 同向旧口径：**优先保留 recent**（seq 大者）
					tcKs.sort(function (x, y) { return y - x; });
					var keepKs = coreKs.slice(0, odMaxAnchors());
					for (var t0 = 0; t0 < tcKs.length && keepKs.length < odMaxAnchors(); t0++) keepKs.push(tcKs[t0]);
					var keepSet = {};
					for (var k1 = 0; k1 < keepKs.length; k1++) keepSet[keepKs[k1]] = 1;
					for (var k2 = 0; k2 < ks.length; k2++) {
						if (keepSet[ks[k2]]) continue;
						yielded[ks[k2]] = 1; delete want[ks[k2]];
					}
				}
				var keep = Object.keys(want), mx = -1;
				for (var q = 0; q < keep.length; q++) { var qv = Number(keep[q]); if (qv > mx) mx = qv; }
				for (var z in declined) {
					if (!declined.hasOwnProperty(z)) continue;
					odDeclinedList.push({ seq: Number(z), time: atMap[Number(z)] == null ? null : atMap[Number(z)] });
				}
				odYieldedMap = yielded; odYieldedN = 0; odYieldedList = [];
				for (var zy in yielded) {
					if (!yielded.hasOwnProperty(zy)) continue;
					var zyv = Number(zy);
					odYieldedList.push({ seq: zyv, time: atMap[zyv] == null ? null : atMap[zyv] });
				}
				odYieldedN = odYieldedList.length;
				odDeclinedMap = declined;
				odDeclinedN = odDeclinedList.length;
				odWantMax = mx;
				odBk.wantSize = keep.length;
				odBk.declined = odDeclinedN;
				odBk.yielded = odYieldedN;
				// **保底余量**：仅当按需集合未占满上限时才允许补 1 个保底锚点 ⇒ 锚点总数恒 ≤ `NOTICE_ANCHOR_MAX`
				odPlan = { want: want, declined: declined, room: keep.length <= odMaxAnchors() - 1 };
			} catch (e) { odPlan = null; }
			return odPlan;
		}
		/** 锚点事件记账（**含被裁掉的**）：供缓存写入；顺带登记被裁锚点的 **turn 身份**（C3 的 declined⇒pending 判定要用） */
		function odNoteSeen(ev) {
			try {
				if (!ev || typeof ev.seq !== "number") return;
				if (!odSeen[ev.seq]) {
					odSeenN += 1;
					if (odSeenMin < 0 || ev.seq < odSeenMin) odSeenMin = ev.seq;
				}

				// ★★ 缺陷修复（2026-09-21 `#A56` 复审定因；**真源缺失、在役件有**）：`odNoteSeen` 的
				//   **台账初始化行**被"件A 客户端半（①-b 配对臂）"的改动**误删**（真源 `grep -c 'odSeen[ev.seq] = {'` = 0，
				//   在役件 = 1）⇒ `odSeen` 恒空、`.cid`/`.sk` 赋值**每次抛 TypeError 并被 catch 吞掉**
				//   ⇒ ①-b 配对臂恒 miss、A 自持 `slotId→seq` 表恒空（VM 三臂 R2 实测 (乙) inert 的真因）。
				//   ⇒ **原地补回初始化**（字段与在役件逐字同：time/turn/type），`.cid`/`.sk` 仍在其后写入。
				odSeen[ev.seq] = { time: (typeof ev.time === "number" ? ev.time : null),
					turn: (ev.data && typeof ev.data.turn === "number" ? ev.data.turn : null),
					type: String(ev.type || "") };   // 段R 路线A：锚点**类型**入缓存 ⇒ 供"既有 3 类优先保留"的裁顶判定

				// ★(乙) T18 键1（2026-09-20 用户已签）：`command/done` 的 `data.commandId` 入缓存
				//   ⇒ 供 `odCmdSeq()` 建"命令↔行"确定性配对（**不猜时间、不推 seq**）。
				odSeen[ev.seq].cid = (ev.data && typeof ev.data.commandId === "string" && ev.data.commandId) ? ev.data.commandId : null;
				// ★(乙) `#A56`：同时记**本事件对应的宿主行身份 `slotId`**（⇒ A 侧"每卡 slotId → 我的锚点 seq"直配表）
				odSeen[ev.seq].sk = odRowSlotIdOf(ev);
				if (odSeenN > OD_CACHE_MAX_ANCHORS) {          // 超限：丢 seq 最小者（最旧）
					var ks = Object.keys(odSeen).map(Number).sort(function (x, y) { return x - y; });
					var dropN = ks.length - OD_CACHE_MAX_ANCHORS;
					for (var i = 0; i < dropN; i++) { delete odSeen[ks[i]]; odSeenN -= 1; }
					odSeenMin = ks.length ? ks[dropN] : -1;
				}
			} catch (e) { /* 忽略 */ }
		}
		/** 被裁锚点的 **turn 身份登记**（与 `storeAddAnchor` 内同源；只为"该锚点被裁掉时其回合条目如实落 pending"） */
		function odNoteTurnIdentity(ev) {
			try {
				var t = ev && ev.data && typeof ev.data.turn === "number" ? ev.data.turn : null;
				if (t == null) return;
				if (ev.type === "turn/end" || storeState.turnAnchor[t] == null) storeState.turnAnchor[t] = ev.seq;
			} catch (e) { /* 忽略 */ }
		}
		/** 热点查询：锚点 seq 是否属**被裁锚点**（正常空闲路径 declined 为空 ⇒ O(1) 早退，不改变原行为） */
		function odIsDeclined(seq) { return odDeclinedN > 0 && seq != null && !!odDeclinedMap[seq]; }
		/** `dsh-notice-od-hide` 注入表（**不缓存** ⇒ 注入/撤注入即时生效，供"同 boot 正控"；缺省空集 ⇒ **inert**） */
		function odHideMap() { return odSeqMap(OD_HIDE_KEY); }
		/** 写缓存（**C1**）：`want` = 「**有卡锚点集合**」= 本趟真实承载卡片的锚点（`storeAlignAll().byAnchor` 的键） */
		/** ★(乙) T18 键1：在"见过的锚点"（`odSeen`）里按 `commandId` 查其 `command/done` 的 seq；查不到 ⇒ `null`。
		 *  —— **确定性配对**（同源标识由宿主发放，一处铸造三处同用）⇒ 命中即**权威落点**，不参与"时间猜测"。 */
		function odCmdSeq(id) {
			if (typeof id !== "string" || !id) return null;
			var ks = Object.keys(odSeen);
			for (var i = 0; i < ks.length; i++) { var r = odSeen[ks[i]]; if (r && r.cid === id) return Number(ks[i]); }
			return null;
		}
		/* ═══ ★0.11.19（b.5，P0 基线后补）：**commandId 行身份再解析** ═════════════════════════════════
		   前因（P0 夹具 f4ee3445 读数）：/queue list 卡 fad3dcac 被服务端 `buildIndex` 的 `byCmd` 臂错过
		   （重建时点行事实面还没有 command 行）⇒ 服务端按 `byTurn` 落 `turn-tail` 行且不再重算；客户端照单
		   全收 ⇒ 卡渲进 turn-tail 行、与自己的 command 行偏移 363px（同页 cancel 卡 byCmd 命中走 node 通道、
		   只偏移 28px）。改法＝**客户端补映射**：`match()` 收到 `command/done` 时记 `commandId → event.seq`
		   （模块级，切会话清空；不带 `commandId` 的事件跳过并计数）；新框架路由命中且在锚点宇宙内 ⇒
		   `target=seq`（authoritative），优先级低于显式 `anchorSeq`；该 seq 无锚（不在宇宙）⇒ 不强改，
		   逐字走既有 pending／turnTail 兜底。诊断面＝`window.__DSH_NOTICE_CMD__`（同一对象引用，VM 可直接读）。 */
		var cmdSeqMap = {};
		var cmdSeqDiag = { size: 0, seen: 0, recorded: 0, noId: 0, cleared: 0, hit: 0, miss: 0 };
		try { if (typeof window !== "undefined") window.__DSH_NOTICE_CMD__ = cmdSeqDiag; } catch (eCSD) { /* 无 window ⇒ 只留模块态 */ }
		function cmdSeqSyncDiag() { try { cmdSeqDiag.size = Object.keys(cmdSeqMap).length; } catch (eCS0) { cmdSeqDiag.size = -1; } }
		/** 记录一条 `command/done` 的 `commandId → seq`（非该类型直接返回；无 `commandId` 计 `noId` 后跳过 —— 禁静默）。 */
		function cmdSeqRecord(event) {
			try {
				if (!event || event.type !== "command/done") return;
				cmdSeqDiag.seen += 1;
				var d = event.data;
				var cid = (d && typeof d.commandId === "string" && d.commandId) ? d.commandId : null;
				if (!cid) { cmdSeqDiag.noId += 1; cmdSeqSyncDiag(); return; }
				if (typeof event.seq === "number" && isFinite(event.seq)) { cmdSeqMap[cid] = event.seq; cmdSeqDiag.recorded += 1; }
				cmdSeqSyncDiag();
			} catch (eCS1) { /* 记录失败绝不影响 match */ }
		}
		/** 切会话 ⇒ commandId 映射作废（commandId 仅会话内唯一；`storeRefreshCurrent` 调用）。 */
		function cmdSeqClear() {
			try { cmdSeqMap = {}; cmdSeqDiag.cleared += 1; cmdSeqSyncDiag(); } catch (eCS2) { /* 忽略 */ }
		}
		/** `commandId → command/done 的 seq`（查不到 ⇒ `null`；纯读、无副作用）。 */
		function cmdSeqOf(id) {
			try { if (typeof id !== "string" || !id) return null; var s = cmdSeqMap[id]; return (typeof s === "number" && isFinite(s)) ? s : null; } catch (eCS3) { return null; }
		}
		/** `commandId` 解析到**当前锚点宇宙内的 seq**（不带 sticky 快路径）—— 与 `storeAlignAll` 的 `builtSet`
		 *  同判据，供 HistoryTurnTail 渲染侧剔除/保留决定（两处口径必须一致，否则会"剔了却没路由"⇒ 卡消失）。 */
		function cmdSeqUniverseOf(id) {
			try {
				var s = cmdSeqOf(id);
				if (s == null) return null;
				var uni = storeAnchorUniverse();
				for (var i = 0; i < uni.length; i++) { if (uni[i] && uni[i].seq === s) return s; }
				return null;
			} catch (eCS5) { return null; }
		}
		/** ★★(乙) T-B 复审（2026-09-21 `#A56`；用户已签契约面）：**A 侧"每卡 `slotId` → 我自己哪个锚点 seq"直配**
		 *  —— 目的 = **结构性拆掉"经 `want.slots` 的 seq 桥"**：B 的行事实面（其 `seq` 取自 `command/run`）与我方
		 *  实际挂载的锚点节点（其 `seq` 来自 `command/done`）可能**差 1** ⇒ 旧写法把卡指到"没有节点的 seq"⇒
		 *  `pendingNoNode` ⇒ 卡片**零可见**（2026-09-21 VM 两臂实测：3 张 `placed` 卡 0 张渲染）。
		 *  做法 = 在**见过的事件**上按**宿主行身份约定**（`${kind.length}:${kind}${id}`，与 B 的 `rowSlotId` 同形）
		 *  记下 `slotId` ⇒ `slotId → 我自己登记到的 seq`。**B 仍是位置权威**（`slotId` 由 B 下发）；
		 *  本表只回答"这张卡该挂我哪个节点"，**不发明落点**。镜像表**只覆盖已登记行族**（缺者 ⇒ 不用本表，退回 B 的 `slots`）。 */
		var OD_ROW_ID_MIRROR = { "command/done": ["command", "commandId"], "tool/call": ["tool-call", "callId"], "turn/end": ["turn-tail", "turn"], "turn/start": ["turn-process", "turn"] };
		function odRowSlotIdOf(ev) {
			try {
				var spec = OD_ROW_ID_MIRROR[String(ev && ev.type)];
				if (!spec) return null;
				var v = ev && ev.data ? ev.data[spec[1]] : null;
				if (v == null || v === "") return null;
				return spec[0].length + ":" + spec[0] + String(v);
			} catch (e) { return null; }
		}
		/** ★(乙)：由**我方登记表**（`odSeen`）推出 `slotId → seq`（同一 `slotId` 多 seq ⇒ **取最后见到者** =
		 *  与"宿主 DOM 承载行"一致，实例：`command/run`(634) → `command/done`(635) ⇒ 取 635）。 */
		function storeSlotIdSeqOwn() {
			try {
				var map = {}, ks = Object.keys(odSeen);
				for (var i = 0; i < ks.length; i++) {
					var rec = odSeen[ks[i]];
					if (rec && typeof rec.sk === "string" && rec.sk) map[rec.sk] = Number(ks[i]);
				}
				return map;
			} catch (e) { return null; }
		}
		/** ★ 段U4 U5b：在"见过的锚点"（`odSeen`）里查该回合的 `turn/end` seq；查不到 ⇒ `null`。 */
		function odTurnEndSeen(turn) {
			var ks = Object.keys(odSeen);
			for (var i = 0; i < ks.length; i++) { var r = odSeen[ks[i]]; if (r && r.type === "turn/end" && r.turn === turn) return Number(ks[i]); }
			return null;
		}
		function odPersist() {
			try {
				// 0) **异常标记的非渲染路径评估**（先于节流）⇒ `state().degradeReason` 始终如实，
				//    即使"0 锚点"这种**没有任何 DOM 载体**可挂提示行的形态也不静默（治 fail2 假绿）。
				//    ⚠️ 与 `od-mode` **无关**：D1–D3（提示只覆盖真异常）是用户 2026-09-17 口径，独立于 ⑤ 的按需策略；
				//        `od-mode=off` 只关"按需裁剪/保底/declined"（= 锚点策略回到现状），不关"如实上报"。
				odAnomaly();
				if (odBk.mode === "off" || !window.localStorage) return;
				var sid = currentSessionId();
				if (!sid) return;
				var now = Date.now();
				if (now - odLastPersistAt < OD_PERSIST_MIN_MS) return;
				odLastPersistAt = now;
				// ① 快照（D2 ② 的诊断口径）：`pending` 长期不降 = **预期**（窗口外条目永无载体）⇒ **只作诊断**、不作触发
				var snap = storeAlignAll();
				// ★ 段U4 U5b（自愈）：**坏名单 ⇒ 当场作废**（且**不写新名单**）⇒ 下次加载走 `odCacheRead` ⇒ null ⇒ fail-open 全建。
				//   目标 = "坏名单下次加载自我修复，用户无需手动刷新"；`cold` 轮不计数（见 P4）⇒ 不会形成"永久失效循环"。
				if (snap.anchorMiss > 0) {
					odBk.anchorMiss += snap.anchorMiss; odBk.cacheDrop += 1;
					try { noticeDebugFlush(); } catch (e8) { /* U5a：作废**当场**落进 `dsh-notice-debug-state`，不等下一帧 */ }
					try { window.localStorage.removeItem(OD_CACHE_KEY); } catch (e7) { /* 忽略 */ }
					odLastPayload = "";
					// 本轮内也让它有机会立刻回正：作废计划 ⇒ 下一次 `odPlanGet` 重算（无缓存 ⇒ fail-open 全建）
					odPlanDone = false; odPlan = null; odBk.cold = true;
					return;
				}
				if (snap.pending > 0 && snap.pending >= odBk.lastPending) odBk.pendingStuck += 1;
				else odBk.pendingStuck = 0;
				odBk.lastPending = snap.pending;
				var byAnchor = snap.byAnchor, kk = Object.keys(byAnchor), want = [], wset = {};
				for (var i = 0; i < kk.length; i++) { var n = Number(kk[i]); if (isFinite(n)) { want.push(n); wset[n] = 1; } }
				// ★ 段U6 v2-a（`#E13` 生产确诊的治本口径）：**永远并入既有 3 类核心锚点**（`turn/start`/`turn/end`/`command/done`）
				//   ⇒ 名单不再随"本页窗口"收缩、账本/费用卡不再失去载体；`tool/call` **仍走按需**；上限仍由 `odPlanGet()` 的
				//   `odMaxAnchors()` 统一裁（既有"核心三类优先保留"口径不变）。
				var _cks = Object.keys(odSeen);
				for (var _ci2 = 0; _ci2 < _cks.length; _ci2++) {
					var _rr = odSeen[_cks[_ci2]];
					if (!_rr || !OD_CORE_ANCHOR_TYPES[_rr.type]) continue;
					var _ss = Number(_cks[_ci2]);
					if (!isFinite(_ss) || wset[_ss]) continue;
					wset[_ss] = 1; want.push(_ss);
				}
				if (!want.length) return;                       // 本趟无卡 ⇒ 不覆盖旧缓存（下一趟仍按需）
				want.sort(function (x, y) { return x - y; });
				var A = [], ks = Object.keys(odSeen);
				for (var j = 0; j < ks.length; j++) {
					var r = odSeen[ks[j]];
					if (r && typeof r.time === "number") A.push([Number(ks[j]), r.time, (r.turn == null ? null : r.turn), (r.type || null)]);
				}
				A.sort(function (x, y) { return x[0] - y[0]; });
				var payload = JSON.stringify({ v: 2, sid: sid, at: now, want: want, anchors: A, sig: odConfigSig() });   /* obs3-fp-v2 */
				if (payload === odLastPayload) return;
				window.localStorage.setItem(OD_CACHE_KEY, payload);
				odLastPayload = payload;
			} catch (e) { /* 忽略（配额满/无 localStorage/序列化失败） */ }
		}
		/** C2 第二部分：**保活订阅**（**订阅下限 ≥1**）—— 与「对齐 universe」**解耦**：
		 *  · 它**不是锚点节点** ⇒ **不进 `storeAnchorUniverse()`** ⇒ 不参与对齐、不影响文档序（判据 ④ 逐字零回归）
		 *  · 规则：**有锚点组件订阅 ⇒ 立刻摘掉**；**锚点订阅数为 0 ⇒ 挂上** ⇒ 订阅数 = **`max(1, 锚点数)`**
		 *  · 作用：**取数永不停摆** ⇒ 条目表可用 ⇒ `pendingCount`/异常标记**如实**（治 fail2「锚点全无 ⇒ 静默 + 假 0」）
		 *  ⚠️ 只在按需模式下介入；`off`/冷载路径逐字不变。 */
		function odKeepAliveEnsure() {
			try {
				if (odMode() === "off") return;
				var anchorSubs = STORE_SUBSCRIBERS - (odKeepAliveOff ? 1 : 0);
				if (anchorSubs > 0) {
					if (odKeepAliveOff) { var off = odKeepAliveOff; odKeepAliveOff = null; odBk.keepAlive = false; off(); }
					return;
				}
				if (odKeepAliveOff) return;
				odKeepAliveOff = subscribeStore(function () { /* 保活：无副作用 */ });
				odBk.keepAlive = true;
			} catch (e) { /* 忽略 */ }
		}
		/** 锚点节点**已挂载渲染**登记（D2 ① 的判定依据；由锚点组件 effect 调用，**注入隐藏者不登记**） */
		function storeNoteAnchorMounted(seq) {
			try {
				if (typeof seq !== "number") return;
				storeState.anchorMounted[seq] = 1;
				odKeepAliveEnsure();
			} catch (e) { /* 忽略 */ }
		}
		/* ★`#A72` 步1：**当前挂载**（引用计数）—— 与 sticky 的 `anchorMounted` 分离，只服务"尾锚点兜底"判定。 */
		function storeAnchorLiveAdd(seq) {
			try { if (typeof seq === "number") storeState.anchorLive[seq] = (Number(storeState.anchorLive[seq]) || 0) + 1; } catch (e) { /* 忽略 */ }
		}
		function storeAnchorLiveDel(seq) {
			try {
				if (typeof seq !== "number") return;
				var n = (Number(storeState.anchorLive[seq]) || 0) - 1;
				if (n > 0) storeState.anchorLive[seq] = n; else delete storeState.anchorLive[seq];
			} catch (e) { /* 忽略 */ }
		}
		/**
		 * ★`#A72` 步1：**状态卡块（含全局落位异常卡）渲染在哪个锚点** —— 唯一判定口。
		 *
		 * 旧口径（本函数之前）：`isUniverseTail = (universe 最后一个 seq === banner.__storeWatch)`。
		 * **缺陷（用户实测）**：回合结束后宿主新增 `turn/end` 等锚点被观测进 universe，但**没有 banner 载体**
		 *   （宿主在该节点不渲染我们的卡片槽）⇒ 所有已挂载 banner 的 `__storeWatch` 都 ≠ 宇宙尾
		 *   ⇒ `isUniverseTail` **全假** ⇒ 状态卡块（全局落位异常卡 ＋ 未定位区 ＋ 降级行）**整块消失**；
		 *   下一轮有新锚点挂载时才恢复 ⇒ 表现为「干活时有、回复完成即消失」。
		 *
		 * 新口径（两臂，**单一产出**）：
		 *   ① `universe`：宇宙尾**确已挂载** ⇒ 用宇宙尾（与旧行为逐字一致）；
		 *   ② `fallback`：宇宙尾**未挂载** ⇒ 用**当前已挂载的最大 seq**（仍只有**一个**节点渲染，不重复）。
		 * 两臂都保证「只要有可读数据，告警块就在**最靠后**的已挂载 banner 上」，不随活动消失。
		 * @returns {{seq:number|null, arm:"universe"|"fallback"|"none"}}
		 */
		function nsTailRender() {
			try {
				var uni = storeAnchorUniverse();
				var uSeq = uni.length ? uni[uni.length - 1].seq : null;
				var live = storeState.anchorLive || {};
				if (uSeq !== null && Number(live[uSeq]) > 0) return { seq: uSeq, arm: "universe" };
				var max = null;
				for (var k in live) {
					if (!Object.prototype.hasOwnProperty.call(live, k)) continue;
					if (!(Number(live[k]) > 0)) continue;
					var s = Number(k);
					if (Number.isFinite(s) && (max === null || s > max)) max = s;
				}
				if (max !== null) return { seq: max, arm: "fallback" };
				return { seq: null, arm: "none" };
			} catch (e) { return { seq: null, arm: "none" }; }
		}

		/* ★`#A78` 步2（裁：乙）：**常驻块的真末尾归属** —— 回合进行中时，本回合的 node 槽卡会排在上一回合尾之后，
		   因此不能只让 turnTail 渲染。规则：比较"已挂载 node 的最大 seq"与"最大 turnTail 回合的锚点 seq"，
		   **谁的序号更大谁渲染**（两者都受现有引用计数约束 ⇒ 每会话仍只一个实例）。
		   数据源：`nsTailRender()`（已挂载 node 尾，`#A72`）＋ `residentMaxTurn()`（已挂载 turnTail 回合）
		   ＋ `storeState.turnAnchor[turn]`（该回合的锚点 seq，`turn/end` 时写入）。 */
		function residentOwner() {
			try {
				var tMax = residentMaxTurn();
				var tSeq = null;
				if (tMax !== null && storeState.turnAnchor) {
					var a = storeState.turnAnchor[tMax];
					if (typeof a === "number") tSeq = a;
				}
				var n = nsTailRender();
				var nSeq = n && typeof n.seq === "number" ? n.seq : null;
				if (nSeq !== null && (tSeq === null || nSeq > tSeq)) return { kind: "node", seq: nSeq };
				if (tMax !== null) return { kind: "turn", turn: tMax };
				return { kind: "none" };
			} catch (e) { return { kind: "none" }; }
		}
		/** D2：**只覆盖真异常两态**的**可机械判定**异常标记（返回 `""` ＝ 无异常）：
		 *  ① `stale-unrendered`：**有条目、锚点在 `storeAnchorUniverse()` 内、却无卡** = 台账 #34「加载了却看不到」；
		 *     判定 (a) universe 内承载条目的锚点**未被任何组件挂载渲染**（宽限 `OD_GRACE_MS`，防新建节点未挂载的假红）
		 *          (b) 对齐结果里的条目键在 `byKey` 中**缺失**（卡片无从渲染）
		 *  ② `pending-mismatch`：**有 `pending` 但 PEND 行缺失**（universe 为空 / universe 尾锚点未挂载）= 「该加载时不加载」
		 *  ⚠️ **`overLimit > 0` 不产生异常**（D1：超限只是位置精度降级，台账 #34 不算降级）；
		 *  ⚠️ 「`pending` 计数不递减」**只作诊断**（`state().onDemand.pendingStuck`），**不作触发** —— 生产常态
		 *      `pendingCount=15`（窗口外条目永无载体）恒不递减，作触发会**永久假异常**（#A124 §2 采信）。 */
		function odAnomaly(info) {
			try {
				var info2 = info || storeAlignAll();
				var byA = info2.byAnchor, ks = Object.keys(byA), now = Date.now();
				var stale = 0;
				for (var i = 0; i < ks.length; i++) {
					var seq2 = Number(ks[i]);
					if (!storeState.anchorMounted[seq2]) {
						var t0 = odAnchorSeenAt[seq2];
						if (typeof t0 === "number" && (now - t0) > OD_GRACE_MS) stale += 1;
					}
					var arr = byA[ks[i]];
					for (var j = 0; j < (arr ? arr.length : 0); j++) { if (!storeState.byKey[arr[j]]) { stale += 1; odBk.staleKeys += 1; } }
				}
				odBk.staleHidden = stale;
				var uni = storeAnchorUniverse(), reason = "";
				if (stale > 0) reason = "stale-unrendered";
				else if (info2.pending > 0) {
					// ②-1「PEND 行缺失」：universe 为空 ⇒ 没有任何节点能渲染该行；或尾锚点未挂载 ⇒ 同样渲染不出
					if (!uni.length) reason = "pending-mismatch";
					else if (!storeState.anchorMounted[uni[uni.length - 1].seq]) reason = "pending-mismatch";
				} else if (!uni.length && storeState.keys.length > 0) {
					// ②-2「条目已取到、却一个锚点都没有」⇒ 卡片无处落 = **格2 fail2 的静默签名**（旧代码此态 `pendingCount` 读 0、
					//   连提示行都没有）⇒ 必须**如实上报**（这是"该加载时不加载"的机械可判定形态）。
					reason = "pending-mismatch";
				}
				// **单一来源**：把标记写回 `storeRenderState.degradeReason` ⇒ `state()` 也能读到（0 锚点态没有节点可挂提示行，
				//   此时 DOM 面无载体，只有 `state()` 能如实上报）。`fetch-failed`（取数层置位）不覆盖。
				if (storeRenderState.degradeReason !== "fetch-failed") storeRenderState.degradeReason = reason;
				return reason;
			} catch (e) { /* 忽略 */ }
			return "";
		}
		/** 异常文案（D1/D3：**不含「降级」字样**；PEND 行与 DEG 行**语义去重** ⇒ 此处不再复述"窗口外历史卡…"） */
		var OD_ANOMALY_TEXT = {
			"stale-unrendered": "⚠ 卡片渲染异常（stale-unrendered）：有条目、锚点也在本页，但这些卡片没有渲染出来",
			"pending-mismatch": "⚠ 卡片渲染异常（pending-mismatch）：有卡片待载入，却没有对应提示行（计数与实际不符）",
			"fetch-failed": "⚠ 卡片渲染异常（fetch-failed）：条目连续取数失败，可见卡片可能不是最新"
		};

		/** 登记一个锚点（窗口重放 ⇒ `seq` 回退 ⇒ 重置锚点表重算；**有界**：超过 `NOTICE_ANCHOR_MAX` ⇒ 静默降级） */
		function storeAddAnchor(event) {
			var seq = typeof event.seq === "number" ? event.seq : null;
			if (seq == null || !storeRenderOn()) return null;
			// S3：锚点归属绑会话（**只动自有状态**，不订阅、不取数、不碰宿主 ⇒ 不违反 match() 纯函数）
			var curSid = currentSessionId();
			if (anchorSessionScopeOn() && curSid !== storeState.anchorSession) {
				storeState.anchorList = [];
				storeState.anchored = {};
				// ⚠️ `anchorMounted` **刻意不清理**（sticky）—— 组件实例在切会话/重放时通常**不重新挂载**，
				//    清理会把"已渲染"的锚点误判成"未渲染" ⇒ 假 `stale-unrendered`。代价 = 同 seq 复用时漏报（登记未覆盖）。
				storeState.anchorSession = curSid;
			}
			var t = typeof event.time === "number" ? event.time : 0;
			if (storeState.lastSeq >= 0 && seq <= storeState.lastSeq) {
				storeState.anchorList = [];
				storeState.anchored = {};
				// ⚠️ `anchorMounted` 同上**刻意不清理**（sticky，防重放假异常）
			}
			storeState.lastSeq = seq;
			// obs#3 修法①：**身份登记** —— 宿主事件自带回合号（turn/start 与 turn/end 的 data.turn，生产实测）
			//   ⇒ 记 `turn → 锚点 seq`（**turn/end 优先** = 回合末，与旧链落点基准一致）。
			try {
				var evTurn = event && event.data && typeof event.data.turn === "number" ? event.data.turn : null;
				if (evTurn != null && (event.type === "turn/end" || storeState.turnAnchor[evTurn] == null)) {
					storeState.turnAnchor[evTurn] = seq;
				}
			} catch (e0) { /* 身份登记失败 ⇒ 退化为时间对齐；不 throw */ }
			var list = storeState.anchorList;
			var last = list.length ? list[list.length - 1] : null;
			if (last && last.seq === seq) return seq;
			if (list.length >= odMaxAnchors()) {
				// obs#3 修法①（#A60 三：**不消失 ＞ 位置 ＞ 性能**）：**超限不再关闭渲染** —— 只丢**最旧**锚点腾位
				//   （位置精度降级）；被丢锚点上的条目不丢 —— **段I 起不再兜底到尾锚点**：无载体者按 `pending` 如实标注（口径 A，见 storeAlignAll）。
				// obs#3 段R ②（D1，用户 2026-09-17 口径 + 台账 #34）：**超限 ≠ 异常** —— 这里**不再**置
				//   `degraded/degradeReason="anchor-over-limit"`（旧文案"横幅位置已降级(anchor-over-limit)"无信息量、
				//   且与"窗口外历史卡不渲染 = 预期行为"冲突）。**仍如实计数** `overLimit`（`state()` 可查），
				//   提示只由 `odAnomaly()` 的两态（`stale-unrendered` / `pending-mismatch`）产生。
				storeRenderState.overLimit += 1;
				var _ev = -1;   /* 段U12 M1：核心三类槽**免于裁剪** ⇒ 优先淘汰非核心锚点；全是核心 ⇒ 不裁（宁多建） */
				for (var _q = 0; _q < list.length; _q++) { var _tq = odAnchorType[list[_q].seq] || (odSeen[list[_q].seq] ? odSeen[list[_q].seq].type : ""); if (!OD_CORE_ANCHOR_TYPES[_tq]) { _ev = _q; break; } }
				if (_ev >= 0) list.splice(_ev, 1); else odBk.coreOverflow += 1;
			}
			list.push({ seq: seq, time: t });
			notifyStore(); // 归属可能变化 ⇒ 通知已挂载的锚点节点重算（订阅数有界 ⇒ 通知有界）
			return seq;
		}
		/** obs#3 修法②（#A70 一 (b1)/(b2)）：登记一个**已存在的锚点节点**（宿主建的 or 已挂载组件自报的）。
		 *  与 `storeAddAnchor` 的区别：**这条不清、不设上限、不参与 `autoOff`** —— 它只回答"页面上到底有哪些锚点节点"，
		 *  从而让**渲染不再依赖 `anchorList`**（表被清/被回退重置清掉时，卡片仍能重挂 ⇒ 不消失优先）。 */
		function storeNoteAnchorNode(seq, time) {
			try {
				if (typeof seq !== "number") return;
				var cur = storeState.anchorNodes[seq];
				var t = typeof time === "number" ? time : (cur && typeof cur.time === "number" ? cur.time : null);
				// **按会话登记**：节点可能属于别的会话（其归属守卫会把它隐藏）⇒ 必须先记会话再进入"锚点宇宙"，
				//   否则尾锚点兜底会把条目挂到"被隐藏的他会话节点"上 ⇒ 卡片仍然看不见（修法② 的关键前提）。
				var sid = cur && cur.sid ? cur.sid : currentSessionId();
				storeState.anchorNodes[seq] = { time: t, sid: sid };
				if (odAnchorSeenAt[seq] == null) odAnchorSeenAt[seq] = Date.now();   // 段R D2 ①：挂载宽限的起算点
			} catch (e) { /* 绝不上抛 */ }
		}
		/** 当前页面上可用的锚点（seq 升序）：`anchorList`（宿主喂的，带时间）∪ `anchorNodes`（节点自报的） */
		function storeAnchorUniverse() {
			var out = [];
			var seen = {};
			try {
				for (var i = 0; i < storeState.anchorList.length; i++) {
					var a = storeState.anchorList[i];
					if (!a || typeof a.seq !== "number") continue;
					out.push({ seq: a.seq, time: typeof a.time === "number" ? a.time : null });
					seen[a.seq] = 1;
				}
				var ks = Object.keys(storeState.anchorNodes);
				var cur = currentSessionId();
				for (var k = 0; k < ks.length; k++) {
					var s = Number(ks[k]);
					if (seen[s]) continue;
					var rec = storeState.anchorNodes[ks[k]];
					if (rec && rec.sid && cur && rec.sid !== cur) continue;   // 他会话节点（会被归属守卫隐藏）⇒ 不参与
					out.push({ seq: s, time: rec ? rec.time : null });
				}
				out.sort(function (x, y) { return x.seq - y.seq; });
			} catch (e) { /* 降级为原表 */ }
			return out;
		}
		/** 单趟对齐（obs#3 段I · #A77 三/四：**落点策略 A「原位优先」**）——
		 *  一次遍历全部条目 ⇒ `{ byAnchor: {seq: [key…]}, pending: N, tailAssigned: M }`。
		 *  对齐顺序：① `turn` ⇒ 该回合锚点（`turn/end` 优先）② `ctxKey` 内的事件 seq ③ 时间（只认有 `time` 的锚点）。
		 *  ④ **窄例外尾锚点兜底**：**仅** `turn == null` 且 `at >= 最新锚点 time` 的"刚发生、身份未定"新卡仍落尾锚点。
		 *  ⇒ **无载体的窗口外条目不落任何锚点**（计入 `pending`）。位置**只能由宿主给定**（`match()` 只对宿主喂来的
		 *  事件返回 `store-anchor-<seq>`，位置取 `context.start.location`）⇒ **窗口外回合没有位置可用**（段H 定案）。
		 *  故"历史卡堆在底部"（主诉）不再发生；页面只在**已挂载回合**处显示其卡片，`pending` 由 UI 如实标注。 */
		function storeAlignAll() {
			var __t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : 0;
			NS_PERF.aligns += 1;
			var res = { byAnchor: {}, pending: 0, tailAssigned: 0, pendingDeclined: 0, yieldedFallback: 0, anchorMiss: 0, expandPending: 0, pendingNoNode: 0, anchorSeqHit: 0, commandIdHit: 0, commandIdMiss: 0, slotIdHit: 0, newRulesPending: 0,
				// ★ `#A29`：P2′（缺 ② 索引 ⇒ 按 `turn` 兜底）／P1′（三空条目 ⇒ 尾锚兜底）的**如实计数**
				//   —— 与 `res.tailAssigned` 同源累加，供面板点名与探针判据取数（禁静默）。
				indexTurnFallback: 0, noAnchorFallback: 0, indexDegraded: false,
				// ★`#A40`：**回合级条目**（行族 ∈ `turn-tail`/`turn-process`）不进任何锚点行，改由
				//   `conversation.chat.turnTail` 槽渲染（按 turn 分桶）⇒ 可见性由 turnTail 通道保证。
				turnLevel: {}, turnLevelN: 0,
				// obs3S7 段W-2a T2-b 件D：② 面计数（**未定位 = 一等公民**，不进任何行）
				unplacedKeys: [], unplacedReason: {}, authoritative: 0, spatialOn: false, spatialDegraded: false, sessionKeys: [] };   /* 段U12 M2 */
			try {
				var list = storeAnchorUniverse();
				// 段R C3：**被裁锚点非空时**即使页面无任何锚点节点也要继续算 —— 否则 `pending` 会读 0
				//   （= 格② fail2 的**假绿**：卡片静默消失而 `pendingCount` 读 0，UI 连"另有 N 张"都没有）。
				if (!list.length && !odDeclinedN) return res;    // 页面上确无锚点节点 ⇒ 无载体可挂（不标注）
				// ★ T2-b 件D：② 面（`unplaced[]` / `slots[].seq`）；**不可读 ⇒ 两者为 null ⇒ 逐字走旧顺序**
				var unplacedMap = storeUnplacedIds();
				var slotSeqSet = storeSlotSeqSet();
				// ★ obs3S7 段W-2b `(e)④`：② 判为**会话级卡**（(ii) 类）者 ⇒ **不进行、也不进未定位区**
				//   （由状态卡区块承载 ⇒ **不静默丢失**：区块里如实列出条数）。
				var sessionCardIds = storeSessionCardIds();
				// ★★★ T-A/T-B（2026-09-21 obs3S7；用户已签）：**位置判定搬回 B** —— 新框架（默认）只用**权威落点**：
				//   ① 每卡 `slotId`（T-A 读面新增）⇒ 直接采纳；② 显式 `anchorSeq`（登记面命中）⇒ 采纳；**其余 ⇒ 如实 `pending`**。
				//   **② 身份(ctxKey)／③ 时间对齐／④ 尾锚／`cardId` 落点开关／①-b `commandId` 配对臂 = 整体退场**，
				//   仅保留在**旧规则回退位**下（`localStorage["dsh-notice-legacy-render"]="1"`；= `计划 §14` 的"按旧规则渲染"开关）。
				var slotIdSeq = storeSlotIdSeq();          // B 下发（`want.slots`）⇒ 兜底
				var slotIdSeqOwn = storeSlotIdSeqOwn();    // ★(乙)：A 自持（我自己登记到的锚点）⇒ **优先**
				var tNewRules = storeSpatialOn();
				res.spatialOn = !!(unplacedMap || slotSeqSet);
				res.spatialDegraded = storeState.spatial.on === true && storeState.spatial.indexDegraded !== false;
				// ★ `#A29`（P2′）：② 不可读的**单一判定位**（本函数内只算一次）；P2′ 兜底**只在此为真时**生效。
				var idxDeg = storeState.spatial.on === true && storeState.spatial.indexDegraded !== false;
				res.indexDegraded = idxDeg;
				var seqSet = {}, builtSet = {}, tail = list.length ? list[list.length - 1].seq : null, tailTime = -1;
				for (var q = 0; q < list.length; q++) {
					builtSet[list[q].seq] = 1;
					if (typeof list[q].time === "number" && list[q].time > tailTime) tailTime = list[q].time;
				}
				// ★ obs3S7 (丙-lite) ①（用户口径 `#A269` / `ENV §三.18⑩`③）：**`seqSet` = 「登记表（全量行 seq）∪ 已建锚」**
				//   ⇒ 显式 `anchorSeq` 不再因"该行没入锚点表"而被丢弃；**本页无载体节点者 ⇒ 如实 `pendingNoNode`**（**绝不**改判到别的已建锚）。
				seqSet = odRegMerge(builtSet);
				// 段R C3：**目标选择**用的宇宙 = 已建锚点 ∪ **被裁锚点**（身份/时间口径与已建锚点同源）；
				//   被裁锚点**不承载渲染** ⇒ 命中它即"该锚点没建" ⇒ 该条目**如实落 `pending`**（不静默改落它处）。
				//   ⚠️ **`declined` 自 #A131 §4③④ 起只由 `dsh-notice-od-drop` 注入产生**；**裁顶让位走 `yielded`** ⇒
				//   `yielded` 也进 `sel`（供 ①②③ 命中），但命中后**重定向到最近的已建锚点**（`#A132` §2②：**绝不落 pending**）。
				//   ⚠️ 正常情况 `odDeclinedN === 0 && odYieldedN === 0` ⇒ `sel === list` ⇒ **逐字零变化**（判据 ④ 零回归的构造性保证）。
				var sel = list;
				if (odDeclinedN || odYieldedN) {
					sel = list.slice();
					for (var ds = 0; ds < odDeclinedList.length; ds++) sel.push(odDeclinedList[ds]);
					for (var ys2 = 0; ys2 < odYieldedList.length; ys2++) sel.push(odYieldedList[ys2]);
					sel.sort(function (x, y) { return x.seq - y.seq; });
				}
				/** 让位回退用：取**最近的已建锚点**（优先"`at` 之后"的，其次"之前"的，再否则最早的已建锚点） */
				var pickBuiltNearest = function (at) {
					var best = null, bestKey = null;
					for (var i2 = 0; i2 < list.length; i2++) {
						var t2 = list[i2].time;
						if (typeof t2 !== "number") continue;
						var d2 = t2 - at;
						var key2 = (d2 >= 0) ? d2 : (1e9 - d2);   // 之后的优先（d2 越大 ⇒ key 越大）；之前的退居其次
						if (bestKey === null || key2 < bestKey) { bestKey = key2; best = list[i2].seq; }
					}
					if (best !== null) return best;
					return list.length ? list[0].seq : null;
				};
				// obs#3 段P（#A108 二/三/四）：**身份级去重 + 按身份「首次发射时刻」对齐**。
				//   · 身份键：`restart` ⇒ `scheduleId`、`queue` ⇒ `taskId`；**其余 kind 逐条独立（= 旧行为，逐字不变）**。
				//   · 同身份只渲染 `rev` 最大者（= 最新相位 ⇒ 文本原地更新）；**不同身份各自成组**（每次排程各留一张）。
				//   · 对齐输入取**组内最小 `at`**（首次发射时刻）⇒ 后续相位与重启后的 `invalid` 卡**沿用同一锚点**，
				//     不再按各自 `at` 重算、也不再被 ④ 兜到尾锚点（"堆末尾"的直接来源）。
				var groups = [], gmap = {};
				for (var kg = 0; kg < storeState.keys.length; kg++) {
					var keyG = storeState.keys[kg];
					var eG = storeState.byKey[keyG];
					if (!eG || typeof eG.at !== "number") continue;
					var ident = null;
					if (String(eG.kind) === "restart" && eG.scheduleId) ident = "restart|" + eG.scheduleId;
					// 段Q（#A117 §3 口径表 v3）：queue 身份改由 **`ctxKey`** 承载 —— 命令面/入队/熔断/立即派发 ⇒ **唯一**（各成一组 = 独立卡）；
					//   工具面 编辑/取消 ⇒ **稳定**（同组 = 原地更新）。无 `ctxKey` 时回退 `taskId`（兼容旧条目）。
					else if (String(eG.kind) === "queue") {
						var ckQ = (typeof eG.ctxKey === "string" && eG.ctxKey) ? eG.ctxKey : (eG.taskId != null ? "task-" + eG.taskId : null);
						if (ckQ) ident = "queue|" + ckQ;
					}
					if (ident === null) { groups.push({ key: keyG, e: eG, at: eG.at }); continue; }
					var grp = gmap[ident];
					if (!grp) { grp = { key: keyG, e: eG, at: eG.at }; gmap[ident] = grp; groups.push(grp); continue; }
					if (eG.at < grp.at) grp.at = eG.at;
					// ★批9 `B1`（`#A394` 段2）：**组内选择规则 = 取最新写入（`at` 最大）**（原为 `revG > revC`）。
					//   依据 B1 前置只读统计：生产存量（60 组／多候选 25 组）里「`at` 序 ≠ `rev` 序」**0 例** ⇒ **零可见差异**。
					if (eG.at > grp.e.at) { grp.e = eG; grp.key = keyG; }
				}
				for (var k = 0; k < groups.length; k++) {
					var g = groups[k];
					var key = g.key, e = g.e, eAt = g.at;   // `eAt` = 该身份**首次发射**时刻
					// ★`#A40` 回合级分流（**最先判**，先于 P2′/P1′/unplaced 一切落点逻辑）：
					//   行族 ∈ {`turn-tail`,`turn-process`} ⇒ 该卡本属"回合尾行"，交 `turnTail` 槽渲染；
					//   `command`/`tool-call` 行族**不进本支**（命令级/过程级保持原锚点，`#A40` 禁动）。
					if (tNewRules) {
						var _tlv = storeTurnLevelOf(e);
						// `on` ⇒ 回合级（行族 turn-tail/turn-process）；**无 turn 且无行**的三空族 ⇒ 桶 "?"（回合末尾兜底，
						//   与 P1′ 同义，但改由 `turnTail` 槽渲染 ⇒ 可见）。
						var _noTurnNoRow = (e.turn == null && !e.slotId);
						/* ★0.11.19（b.5）：commandId 已解析到**锚点宇宙内的命令行** ⇒ **不归回合级桶**，
						   交下方新框架路由按 commandId 落到 command 锚点（覆盖服务端 turn-tail 落位；
						   桶侧同步在 `storeTurnLevelAll()` 跳过，两处同一判据 ⇒ 不双渲）。无锚 ⇒ 维持原判。 */
						var _cmdB = null;
						if (typeof e.commandId === "string" && e.commandId) { var _cq = cmdSeqOf(e.commandId); if (_cq != null && builtSet[_cq] === 1) _cmdB = _cq; }
						if (histTurnSlotMode === true && _cmdB == null && (_tlv.on === true || _noTurnNoRow)) {
							var _tk = (_tlv.on === true) ? ((_tlv.turn == null) ? "?" : String(_tlv.turn)) : "?";
							if (!res.turnLevel[_tk]) res.turnLevel[_tk] = [];
							res.turnLevel[_tk].push(key);
							res.turnLevelN += 1;
							continue;
						}
					}
					// ★ T2-b 件D（设计稿 §5.3）：**② 判为未定位 ⇒ 不进任何行**（渲染到"未定位区"）。
					//   只认「有身份（`cardId`）且 ② 明确列入 `unplaced[]`」者；旧卡（无 `cardId`）**不参与**
					//   ⇒ 逐字走既有 ①②③④（= 设计稿「② 无 slotId ⇒ 退回既有顺序」的落地）。
					//   ⚠️ 与"就近落"**正相反**：判未定位后**绝不改判到别处**（计划 v5 §6 裁决 #7）。
					if (!tNewRules && unplacedMap && typeof e.cardId === "string" && e.cardId && unplacedMap[e.cardId]) {
						res.unplacedKeys.push(key);
						res.unplacedReason[e.cardId] = unplacedMap[e.cardId];
						continue;
					}
					// `(e)④`：会话级卡（(ii) 类）⇒ **不落任何行**（走状态卡区块）
					if (!tNewRules && typeof e.cardId === "string" && e.cardId && sessionCardIds[e.cardId]) { res.sessionKeys.push(key); continue; }   /* 旧规则才用 `cardId` 当落点开关 */
					var target = null;
					var authoritative = false;
					// ★★★ T-B 新框架（默认）：**只认 B 的权威落点**，其余如实 `pending`（**不渲染、不猜**）
					if (tNewRules) {
						var sidT = (typeof e.slotId === "string" && e.slotId) ? e.slotId : null;
						// ★(乙)：**先查 A 自持表**（不依赖 `want.slots`）⇒ 再退回 B 的 `slots`（兜底）——
						//   据 = 我方实际挂载的锚点 seq 才是"有节点可渲染"的那个（`want.slots` 的 seq 可能是 `command/run`）。
						var sseqT = null;
						if (sidT) {
							if (slotIdSeqOwn && slotIdSeqOwn[sidT] != null) sseqT = slotIdSeqOwn[sidT];
							else if (slotIdSeq && slotIdSeq[sidT] != null) sseqT = slotIdSeq[sidT];
						}
						if (sseqT != null && seqSet[sseqT]) { target = sseqT; authoritative = true; res.slotIdHit += 1; res.authoritative += 1; }
						else if (typeof e.anchorSeq === "number" && seqSet[e.anchorSeq]) { target = e.anchorSeq; res.anchorSeqHit += 1; }
						/* ★0.11.19（b.5）：**commandId 行身份再解析**（P0 基线后补）—— 优先级低于显式 `anchorSeq`、高于兜底。
						   命中条件：`commandId` 在模块级 `cmdSeqMap` 里有 seq，且该 seq **在已建锚点/锚点宇宙内**
						   （`builtSet` ＝ `storeAnchorUniverse()` 的 seq 集）⇒ `target=seq`（authoritative，计 `commandIdHit`）。
						   服务端已 placed 到 command 行 ⇒ 上面的 `slotId` 臂先命中同一 seq，本臂不执行、不重复渲染；
						   该 seq 无锚（不在宇宙）⇒ **不强改**，计 `commandIdMiss` 后逐字走既有 pending／turnTail 兜底。 */
						else if (typeof e.commandId === "string" && e.commandId) {
							var cSeqT = cmdSeqOf(e.commandId);
							if (cSeqT != null && builtSet[cSeqT] === 1) { target = cSeqT; authoritative = true; res.commandIdHit += 1; res.authoritative += 1; }
							else res.commandIdMiss += 1;
						}
						if (target == null) {
							// 未定位（② 判）/ 会话级（② 判 `placeState:"session"`）**照实分流**；其余 ⇒ 如实 `pending`
							if (e.placeState === "session" || (typeof e.cardId === "string" && e.cardId && sessionCardIds && sessionCardIds[e.cardId])) { res.sessionKeys.push(key); continue; }
							var _pl = (typeof e.placeState === "string") ? e.placeState : null;
							var _cid = (typeof e.cardId === "string" && e.cardId) ? e.cardId : null;
							// ★★★ `#A29` 步1 · **P2′：缺 ② 索引不得整会话 0 卡**（2026-11-14；依据
							//   `log/0.2.2升级/证据-P1P2改码与0卡归因.md §3.1(b)`）。
							//   **要解决或预防的问题**：②（`index/<sid>.json`）缺失时 `notice/list` 回
							//   `indexDegraded` ＋ `slots:[]`/`unplaced:[]` ⇒ 上面两个权威臂必然全落空 ⇒ **整会话静默 0 卡**
							//   （实证：移走 ② ⇒ 24→0、无任何提示）。兜底 = **按条目 `turn` 归到该回合锚点**：
							//   `storeState.turnAnchor[turn]` 由**宿主 `turn/start`/`turn/end` 事件在客户端本地登记**，
							//   **与 ② 索引无关** ⇒ 索引缺失只降位置精度（回合级而非行级），不再整会话消失。
							//   **判据**：`indexDegraded === false`（健康）⇒ 本段不执行 ⇒ **逐字零变化**。
							if (idxDeg && e.turn != null) {
								var _tb = null;
								try { _tb = storeState.turnAnchor[e.turn] != null ? storeState.turnAnchor[e.turn] : null; } catch (e8) { _tb = null; }
								if (_tb != null && (builtSet[_tb] || seqSet[_tb])) { target = _tb; res.indexTurnFallback += 1; }
							}
							// ★★★ `#A29` 步2 · **P1′：`turn`/`ctxKey`/`anchorSeq` 三空条目保底落点**（2026-11-14）。
							//   三空 ⇒ 该条目在 ①/② 里**没有任何回合或行身份**（发射侧本就不带，实证 `fc0fab62` 4 条：
							//   `cost start` / `ledger start` / `cost replace rev1/2`）⇒ 旧行为进「未定位区」
							//   （`⚠ N 张卡找不到行落点`，默认收起 = 事实上看不见）。
							//   兜底 = 归**尾锚（`tail` = 最后一个已建锚 = 开放尾/回合末尾）**，与既有 ④ 尾锚口径同源；
							//   **仍走既有 `nsFoldPlan` 折叠合成**（**禁新造第三种观感**）。
							//   ⚠️ **只对三空条目生效**：带 `turn`/`ctxKey`/`anchorSeq` 的条目**一字不动**
							//   （`#A269`：禁把有身份的卡改判到别的锚点）。`placeState:"session"` 已在上面分流。
							if (target == null && _pl !== "session" && !(typeof e.anchorSeq === "number") && !(typeof e.ctxKey === "string" && e.ctxKey) && e.turn == null && tail != null) {
								target = tail; res.tailAssigned += 1; res.noAnchorFallback += 1;
							}
							if (target == null) {
								// ★批12 段A（2026-10-17；用户签：零新区域/零新样式）：**"无落点必可见"** ——
								//   读面 `notice/list` 已按位下发**逐条** `placeState`（`index.js` `T-A` 面，`place.aligned` 1:1 同序）
								//   ⇒ ② 判 `unplaced` 的条目**一律进既有「未定位区」**（`data-notice-unplaced-block`），
								//   **不再因 `cardId` 缺失被静默丢成 `pending`**；`cardId` 映射降为**旧服务端兜底**（读面无 `placeState` 时）。
								if (_pl === "unplaced" || (_pl === null && unplacedMap && _cid && unplacedMap[_cid])) {
									res.unplacedKeys.push(key);
									res.unplacedReason[_cid || ("k|" + key)] = (_cid && unplacedMap && unplacedMap[_cid]) || "no-anchor";
									continue;
								}
								res.pending += 1; res.newRulesPending += 1; continue;
							}
						}
					}
					// ★段U17 B1：**显式 `anchorSeq` 优先**（发射侧带上"自己那一行"的 seq）—— 仅当该 seq **在锚点宇宙内**生效；
					//   否则**逐字退回**既有 ①②③④（不落空、不挤堆）。未带 `anchorSeq` 的条目**语义逐字不变**。
					//   ★ T2-b 件D（设计稿 §5.3「② 有 `slotId` ⇒ **直接用它**」）：② 在且该 seq 属 ② 的 `slots[]`
					//   ⇒ **权威落点** ⇒ **不再被 ①身份对齐/③时间对齐/④尾兜底改写**（否则"② 的落点"永远只是候选）。
					//   ② 不在 / 该 seq 不在 `slots[]` ⇒ 逐字退回既有 ①②③④（`authoritative` 保持 false）。
					// ★ **T9-fix 乙（仲裁 `#A231` 三）= 本节为"规范"而非实现细节**：
					//   **A 仅在「条目自身声明了 `anchorSeq`」且「该 seq 命中 ② 的 `slots[]`」时才采纳 ② 的 `slotId`**；
					//   `anchorSeq` 缺席（如 `ledger`/`status` 族）的条目**一律**走下段既有 ①②③④（现状即如此，
					//   本句只是把"当前不采纳 ② slotId"这一行为**写成规范**，**零渲染变化**）。
					//   ⇒ 理由（机械）：`anchorSeq=null` 的条目在 ② 里落 `turn 臂`，而 turn 臂在修复前可能指向
					//   `turn-process<turn>` = **被 `hidden="until-found"` 隐藏的回合容器行** ⇒ 若 A 采纳它，卡会**真消失**
					//   （T9 实测：宿主确实隐藏该行；见 `log/obs3-s7/w2b-t9-verdicts.md`）。
					if (!tNewRules && typeof e.anchorSeq === "number" && seqSet[e.anchorSeq]) {   /* ★ seqSet = 登记表 ∪ 已建锚（丙-lite ①）；新框架已在上面处理 */
						target = e.anchorSeq; res.anchorSeqHit += 1;
						if (slotSeqSet && slotSeqSet[e.anchorSeq]) { res.authoritative += 1; authoritative = true; }
					}
					// ★①-b **(乙) T18 键1：`commandId` 配对**（2026-09-20 用户已签；`#A27` 选型结论）
					//   位置 = ①（显式 `anchorSeq`）**之后**、`if (!authoritative) {` **之前** ⇒ 与 ① 同层：
					//   **命中即 `target` 定为该命令自己的 `command/done` seq 且 `authoritative = true`**
					//   （⇒ ②③④ 一律不改写；该行未挂载 ⇒ 由既有 `pendingNoNode` 如实计数，绝不改落它处）。
					//   配对失败（命令失败/无 `command/done`/该 seq 未见过）⇒ **如实计数 `commandIdMiss` 后**继续走既有 ②③④
					//   （= 与装前逐字同行为，**不静默改落点、也不报 OK 而功能坏**；未命中率见 `RENDER`/`obs-json` 计数）。
					if (!tNewRules && target == null && typeof e.commandId === "string" && e.commandId) {   /* ①-b：新框架退场（B 判位置） */
						var cSeq = odCmdSeq(e.commandId);
						if (cSeq != null && seqSet[cSeq]) { target = cSeq; res.commandIdHit += 1; authoritative = true; res.authoritative += 1; }
						else res.commandIdMiss += 1;
					}
					// ⚠️ T2-b 件D：**② 权威时整段 ①②③④ 不再执行**（`authoritative === true`）——
					//   否则既有"①身份对齐/③时间对齐/让位重定向"会把 ② 的落点**改写掉**（实测：卡被改判到回合锚点）。
					if (!tNewRules && !authoritative) {   /* ②③ + 让位重定向：**仅旧规则回退位** */
					// ① 身份对齐：turn ⇒ 该回合锚点 seq（turn/end 优先）
					var byTurn = null;
					if (e.turn != null) {
						try { byTurn = storeState.turnAnchor[e.turn] != null ? storeState.turnAnchor[e.turn] : null; } catch (e1) { byTurn = null; }
					}
					if (byTurn != null && (seqSet[byTurn] || (odYieldedN && odYieldedMap[byTurn]))) target = byTurn;
					// ★ 段U4 U5b：**名单缺口探测**（**只计数、不改落点**）—— 该条目的回合在 `odSeen` 里**确有** `turn/end` 锚点，
					//   身份对齐却取不到它（既没建、也没进让位名单）⇒ "按需名单"缺了这一条 = 坏名单（`#E3` 臂 W 实证：锚点永不重建 ⇒ 挤堆）。
					if (byTurn == null && e.turn != null && !odBk.cold && odCacheTurnEnd[e.turn] != null) res.anchorMiss += 1;
					// ② 身份对齐：ctxKey 内的事件 seq（如 `cost-<seq>` / `ledger-<seq>`）
					if (target == null && typeof e.ctxKey === "string") {
						// 段Q（#A117 §4-1）：**前缀白名单** —— 路径② 只认"内嵌真实锚点 seq"的既有形态（`cost-<seq>` / `ledger-<seq>`）；
						//   否则 `queue-<taskId>`（任务号 ≥1000）或 `balance-<13 位毫秒>` 这类**可能撞上真实锚点 seq** ⇒ 误命中。
						/* ★`#A67`：把**会话级命令卡**的 `ctxKey` 也纳入「内嵌真实锚点 seq」的既有形态
						 *  （`restart-<seq>`／`queue-<seq>`／`error-<seq>`／`compat-<seq>`）—— 0.1.2 时代这些卡靠事件信封的
						 *  `turn/turnFrom` 定位（现读归档：`restart` 493 条**全部**无 `ctxKey`/无 `commandId`/无 `anchorSeq`），
						 *  0.2.2 的 banner-kit 写 store 时丢了 turn ⇒ 退化成回合/兜底。补 seq 形态后即可回到"自己那一行"。 */
						var mt = /^(?:cost|ledger|restart|queue|error|compat)-(\d{4,})$/.exec(e.ctxKey);
						if (mt && (seqSet[Number(mt[1])] || (odYieldedN && odYieldedMap[Number(mt[1])]))) target = Number(mt[1]);
					}
					// 段R C3（**仅注入面**）：①② 都没命中**已建**锚点，但该条目的「**身份首选锚点**」属**被裁锚点**
					//   ⇒ **不得静默改落它处**：如实落 `pending`（与 PEND 行同源同函数 ⇒ 计数如实）。
					// ★段U10 L1′：**本页发生过扩窗**时，**回合类条目若取不到自己的锚点 ⇒ 如实落 `pending`**
					//   （禁走 ③ 时间对齐 ⇒ 禁"重定向到最近已建锚点"⇒ **禁挤堆**）。**仅 `odExpandPass===true` 时生效**，非扩窗路径逐字不变。
					if (target == null && e.turn != null && odExpandPass && !odDeclinedN) { res.pending += 1; res.expandPending += 1; continue; }
					if (target == null && odDeclinedN) {
						var candD = (byTurn != null) ? byTurn : null;
						if (candD == null && typeof e.ctxKey === "string") {
							var mtd = /^(?:cost|ledger)-(\d{4,})$/.exec(e.ctxKey);
							if (mtd) candD = Number(mtd[1]);
						}
						if (candD != null && odDeclinedMap[candD]) { res.pending += 1; res.pendingDeclined += 1; continue; }
					}
					// ③ 时间对齐（只认有 time 的锚点；★ T14 起**只有白名单 kind 走此臂**、且**只朝 `at` 之后**取最近锚点）
					if (target == null) {
						// obs#3 段O（#A102 四 ②）+ 段P（#A108 三）：**命令/事件类白名单**先试「`at` 之后**最近**锚点」，
						//   但**仅当**其时间距离 ≤ `CMD_ANCHOR_MAX_GAP_MS`（Δ）才采用；否则**如实不落**（T14 前为"回退旧语义"）
						//   —— 严防「前进跳 / 位置漂移」（绝不放任落到下一个不相关锚点）。
						//   段P 扩入 `restart`/`queue`：Δ 沿用 1000 ms（实测正例后继 +8 ms ≪ Δ、反例后继 +23~27 s ≫ Δ ⇒ T14 起**自动如实不落**）。
						var kindS = String(e.kind);
						var pickAfter = (kindS === "balance" || kindS === "costs" || kindS === "cost" || kindS === "restart" || kindS === "queue");
						var bestT = null;
						for (var jx = 0; jx < sel.length; jx++) {
							var tj = sel[jx].time;
							if (typeof tj !== "number") continue;
							if (pickAfter) { if (tj < eAt) continue; if (bestT === null || tj < bestT) { bestT = tj; target = sel[jx].seq; } }
							// ★ T14（obs3S7 段 2b-G1-a 件1；仲裁 `#A15` 已批改动面）：**原 `else if (tj <= eAt) target = sel[jx].seq;` 已删** ——
							//   名单外 kind **不得**"恒取 `at` 之前最后一个锚点"（`ENV §三.18⑩②`：渲染到别的锚点 = 缺陷，`#A269`）⇒ **如实不落**（走 ④窄例外 / `pending`）。
						}
						// **Δ 保护**：之后最近锚点超出上限 ⇒ 丢弃它并**如实不落**（`pending` / ④窄例外；**不是**"回退旧语义"、也不是尾锚点兜底）。
						// ★ T14（同上）：**原超 Δ 后的二次猜测重扫已删** —— 原为 `target = null;` ＋ `for (…) if (tb <= eAt) target = sel[jb].seq;`
						//   ⇒ 超 Δ 一律如实不落，不再贴到"`at` 之前最后一个锚点"（`#A269`）。`CMD_ANCHOR_MAX_GAP_MS` 与本行 Δ 名单**未动**。
						if (pickAfter && (target === null || bestT === null || (bestT - eAt) > CMD_ANCHOR_MAX_GAP_MS)) target = null;
					}
					// 段R C3：③ 时间对齐若命中**被裁锚点**（仅注入）⇒ 如实落 `pending`（该锚点没建 ⇒ 没有载体可渲染）
					if (target != null && odDeclinedN && odDeclinedMap[target]) { res.pending += 1; res.pendingDeclined += 1; continue; }
					// ★ 段R 路线A（`#A131` §4④ + `#A132` §2②）：命中**让位锚点** ⇒ **重定向到"最近的已建锚点"**渲染，
					//   **绝不落 `pending`**（⇒ 保险值被触发时"可见卡不减少"，只降位置精度）。`yieldedFallback` 如实计数。
					if (target != null && odYieldedN && odYieldedMap[target]) {
						var nbY = pickBuiltNearest(eAt);
						if (nbY != null) { target = nbY; res.yieldedFallback += 1; }
					}
					}   // ← `if (!authoritative)` 结束（② 权威 ⇒ ①②③ 与让位重定向全部跳过）
					// ④ 窄例外（#A77 四；#A108 四：身份已定 ⇒ 判定用**组内最小** `at`，不再按单条 `at` 改判 tail）
					if (!tNewRules && target == null && tail != null && e.turn == null && tailTime >= 0 && eAt >= tailTime) {   /* ④ 尾锚：仅旧规则 */ target = tail; res.tailAssigned += 1; }
					// 无载体 ⇒ pending（**不落任何锚点**；窗口外旧回合条目走这条）
					if (target == null) { res.pending += 1; continue; }
					if (!storeState.anchorMounted[target]) res.pendingNoNode += 1;   /* 段U12 M2：指派到"本页从未挂载"的槽 ⇒ 如实计数（只计数、不改渲染） */
					if (!res.byAnchor[target]) res.byAnchor[target] = [];
					res.byAnchor[target].push(key);
				}
			} catch (e3) { /* 降级为空气，绝不上抛 */ }
			// ★ `#A29`（P2′/P1′）**面板点名**（唯一计算点）：
			//   `index-degraded` = ② 索引不可读（`indexDegraded` 非 false）；`anchor-degraded` = 本次对齐里
			//   有**三空条目**被兜底到尾锚（P1′ 生效）。两者**只进面板/诊断面**（`data-notice-hint` ＋
			//   `window.__DSH_NOTICE_HINT__` ＋ `__test.storeRender.state()`）—— **禁进会话界面**
			//   （用户 2026-11-14 明确：不做界面提示）。健康会话 ⇒ `codes === ""` ⇒ 面板**不渲染该行**。
			try {
				var _hintCodes = [];
				if (res.indexDegraded) _hintCodes.push("index-degraded");
				if (res.noAnchorFallback > 0) _hintCodes.push("anchor-degraded");
				res.hintCodes = _hintCodes;
				res.hint = _hintCodes.join(",");
				storeRenderState.hint = res.hint;
				try { window.__DSH_NOTICE_HINT__ = { index: res.indexDegraded ? "index-degraded" : "", anchor: res.noAnchorFallback > 0 ? "anchor-degraded" : "", codes: res.hint, sid: storeState.sessionId || null }; } catch (eH1) { /* 无 window ⇒ 只留状态位 */ }
			} catch (eH0) { /* 点名失败绝不影响对齐结果 */ }
			/* ★0.11.19（b.5）：把本轮 `commandId` 臂的命中/未命中数同步到诊断面（`window.__DSH_NOTICE_CMD__`，
			   同一对象引用 ⇒ VM 场可直接读；命中即"再解析生效"，未命中即"映射有、seq 无锚"）。 */
			try { cmdSeqDiag.hit = res.commandIdHit; cmdSeqDiag.miss = res.commandIdMiss; cmdSeqSyncDiag(); } catch (eCSD2) { /* 诊断失败绝不影响对齐 */ }
			if (__t0) { NS_PERF.alignMs += performance.now() - __t0; if ((NS_PERF.aligns & 31) === 0) nsPerfFlush(); }
			return res;
		}
		/** 某个锚点节点应渲染的条目键（**身份优先 + 锚点宇宙 + 落点策略 A**）；空数组 ⇒ 渲染空气。 */
		function storeKeysForAnchor(seq) {
			var a = storeAlignAll();
			return a.byAnchor[seq] ? a.byAnchor[seq] : [];
		}
		/** 优雅重启面板 (kind=restart 横幅内嵌, v0.9.0): 显示排程状态, 提供 [确认重启]/[取消] 按钮
		 *  (经 /graceful-restart RPC, 零 token); 确认后服务端静默观察 10s 自然退出。
		 *  状态: scheduled(等待空闲) / ready(空闲待确认) / observing(静默观察中) / exiting(正在退出)
		 *        / cancelled / timedout / error / invalid(重启前未执行已失效, v0.9.6) / none。 */
		var RESTART_PHASE_TEXT = {
			// 2026-12-08 新口径（卡面选项层级修正）：confirm/confirm-force/draining/resumed 为新增相位；
			// 旧相位保留（等待重启模式复用现役等空闲逻辑）。面板一律按 `panelPhase`（真实相位）渲染。
			confirm: "请选择重启方式（未选择不会自动重启）",
			"confirm-force": "强制重启待确认（不确认不会执行）",
			draining: "正在停稳并重启…",
			resumed: "已重启，正在从断点续跑",
			scheduled: "等待所有会话/子agent空闲…",
			ready: "环境已空闲，等待确认",
			observing: "已确认，正在等待环境静默", // v0.9.2: 倒计时在面板内实时显示
			exiting: "正在优雅重启…", // v0.9.2: 最终定格文案 (GUI 将断开约 10-30s 后自动恢复)
			cancelled: "已取消",
			timedout: "已超时自动取消（未选择；超时不会自动执行）",
			error: "退出失败（appExit 不可用），请手动重启",
			invalid: "已失效（容器已重启，排程作废）", // v0.9.6: 重启前未执行的排程
			none: "无进行中的重启排程"
		};
		/** 2026-12-08 卡面说明行（服务端 statusNote 优先；缺省用本表） */
		var RESTART_PHASE_DESC = {
			confirm: "取消＝放弃本次重启；确认（等待重启）＝等所有会话与后台任务自然结束再重启，不打断回合；立即重启＝打断活跃的阻塞等待与后台 bash 作业并保留状态，其余会话停在请求边界后重启。超时自动取消、不会自动执行；超时时长可在优雅重启插件设置里配置。",
			"confirm-force": "确认（执行强制重启）＝立即停在请求边界并打断活跃等待与后台作业，重启后从断点续跑；选择等待重启＝改为等所有会话与后台任务自然结束后再重启；取消＝放弃本次重启。不确认不会执行、超时自动取消。",
			scheduled: "正常重启进行中：等所有会话与后台任务自然结束后再重启，不打断回合；也可立即重启（强制，打断活跃等待与后台作业并保留状态，重启后从断点续跑）。",
			ready: "正常重启进行中：等所有会话与后台任务自然结束后再重启，不打断回合；也可立即重启（强制）。",
			observing: "正常重启进行中：静默窗口通过后自动重启，不打断回合；也可立即重启（强制，打断活跃等待与后台作业并保留状态）。",
			draining: "新请求已停在请求边界；重启后按清单有序恢复，被中断的会话从断点续跑。",
			resumed: "续跑消息只投给被中断的会话；子会话完成前的消息不投给父会话，完成通知会自然唤醒父会话。",
			timedout: "重启确认只有在明确选择后才会执行；超时仅自动取消。超时时长可在优雅重启插件的设置卡里配置（1 到 120 分钟）。"
		};
		/** v0.9.2: 静默观察 10s 倒计时 — client 本地每秒递减 (banner.remainSec 是排程总剩余, 非观察剩余) */
		var QUIET_WINDOW_SEC = 10;
		var RestartPanel = React.memo(function RestartPanel(props) {
			var p = props.p;
			var banner = props.banner || {};
			var pinned = props.pinned === true;   // ★0.13.0（方案 B）：pinned 表面渲染（终态当前隐藏、stale 直接隐藏）
			// 2026-12-08（重启卡选项线）：服务端为旧客户端写兼容别名到 `phase`，真实相位在 `panelPhase`。
			// 新客户端一律按 panelPhase 渲染（缺省回退 phase ⇒ 兼容旧服务端）。
			var phase = banner.panelPhase || banner.phase || "none";
			var reason = typeof banner.reason === "string" && banner.reason ? banner.reason : "";
			var remain = typeof banner.remainSec === "number" ? banner.remainSec : 0;
			var busyState = React.useState(false);
			var busy = busyState[0];
			var setBusy = busyState[1];
			var msgState = React.useState("");
			var msg = msgState[0];
			var setMsg = msgState[1];
			var errState = React.useState("");
			var err = errState[0];
			var setErr = errState[1];
			// v0.9.4: observing 倒计时 — 进入 observing 或收到新 observing replace (带 note 重置)
			// 时重置倒计时起点; 每 250ms 递减到 0。到 0 不本地切换文案 — 只有服务端真实
			// exiting 事件才显示"正在优雅重启…" (否则活动重置时 client 会误显示重启中)。
			var countdownState = React.useState(null); // { start: ts, sec: n }
			var countdown = countdownState[0];
			var setCountdown = countdownState[1];
			React.useEffect(function () {
				if (phase === "observing") {
					setCountdown({ start: Date.now(), sec: QUIET_WINDOW_SEC });
					var iv = setInterval(function () {
						setCountdown(function (prev) {
							if (!prev) return prev;
							var elapsed = Math.floor((Date.now() - prev.start) / 1000);
							var left = Math.max(0, QUIET_WINDOW_SEC - elapsed);
							if (left === prev.sec) return prev;
							return { start: prev.start, sec: left };
						});
					}, 250);
					return function () { clearInterval(iv); };
				}
				setCountdown(null);
				return undefined;
			}, [phase, banner.at]); // A106: at 为准（新卡无 time，老卡 at 与 time 同值）
			// v0.9.7: 僵尸横幅自愈 — 容器重启后服务端 intent 内存态已清空, 但重启前排程的横幅事件
			// 持久化在会话日志里, client 重放会显示"等待空闲/倒计时"的僵尸横幅 (点确认只会报 not-found)。
			// 服务端 v0.1.10 的启动扫描只能覆盖"启动时已 live"的会话 (后来才打开的旧会话扫不到),
			// 所以这里渲染 active 相位 (scheduled/ready/observing) 时向服务端核对一次 status:
			//   · 无排程 (phase=none) 或 scheduleId 不匹配 → 判为失效 (复用 invalid 文案/无按钮)
			//   · 查询失败 (ok:false / 传输错误) → 视为"不确定", 保持原样, 绝不误判
			var staleState = React.useState(false);
			var stale = staleState[0];
			var setStale = staleState[1];
			// ★0.13.0（方案 B；用户裁定 R6 + error 保留口径）：
			//   · **flow（非 pinned）保持旧相位集合**（scheduled/ready/observing/confirm/confirm-force/draining）——
			//     既有判据「exiting 不发起 status 核对」逐字保留；
			//   · **pinned 卡扩展**到 exiting / awaiting-restart（僵尸自愈：终态卡若服务端排程已不存在/换了 scheduleId ⇒ 隐藏）；
			//   · **pinned error 卡**（用户裁定 error 保留显示直到手动重启/刷新）：也核对一次 status ——
			//       `v.phase === "none"` 且 `v.last.phase === "error"` 且（任一方无 sessionId 或二者相等）⇒ 仍在本次失败语义内 ⇒ 保持显示；
			//       否则（last 过期/非 error/无 last）⇒ 判定 stale（手动重启/刷新后自动消失，不留永久僵尸 error 卡）。
			//   · stale 且 pinned ⇒ `nbPinnedMarkStale(cardId||scheduleId)`（PinnedLayer 过滤隐藏）；非 pinned 保持旧「已失效」文案。
			var STALE_CHECK_PHASES = ["scheduled", "ready", "observing", "confirm", "confirm-force", "draining"];
			var PINNED_STALE_EXTRA_PHASES = ["exiting", "awaiting-restart"];
			var stalePhases = pinned ? STALE_CHECK_PHASES.concat(PINNED_STALE_EXTRA_PHASES, ["error"]) : STALE_CHECK_PHASES;
			React.useEffect(function () {
				if (stalePhases.indexOf(phase) < 0) {
					setStale(false);
					return undefined;
				}
				var alive = true;
				restartRpc("status", {}).then(function (result) {
					if (!alive || !result || !result.ok) return;
					var v = result.value || {};
					// v0.9.7 判据 (兼容旧服务端 v0.1.9 及更早: 其 status 不回 scheduleId):
					//   服务端 phase=none                → 僵尸 (无排程)          → 失效
					//   服务端有排程 + 双方都有 scheduleId 且不等 → 旧排程遗留      → 失效
					//   服务端有排程 + 任一方无 scheduleId  → 无法区分, 视为有效   → 不动 (绝不误判)
					var hasPhase = !!v.phase && v.phase !== "none";
					var idMismatch = !!v.scheduleId && !!banner.scheduleId && v.scheduleId !== banner.scheduleId;
					var nextStale;
					if (pinned && phase === "error") {
						var last = v.last && typeof v.last === "object" ? v.last : null;
						var lastErr = !!(last && last.phase === "error" &&
							(!last.sessionId || !banner.sessionId || last.sessionId === banner.sessionId));
						nextStale = idMismatch || (!hasPhase && !lastErr);
					} else {
						nextStale = !hasPhase || idMismatch;
					}
					setStale(nextStale);
					if (nextStale && pinned) {
						try { nbPinnedMarkStale(String(banner.cardId || banner.scheduleId || "")); } catch (eMS) { /* 忽略 */ }
					}
				});
				return function () { alive = false; };
			}, [phase, banner.scheduleId, banner.cardId, banner.sessionId, pinned]);
			function act(endpoint, okText) {
				if (busy) return;
				setBusy(true);
				setErr("");
				setMsg("");
				restartRpc(endpoint, {}).then(function (result) {
					setBusy(false);
					if (result.ok) setMsg(okText);
					else setErr((result.error && result.error.message) || "操作失败");
				});
			}
			// 2026-12-08 卡面按钮矩阵（计划 e 节；与 dsh-graceful-restart/lib/phases.js#actionAuth 同源）：
			//   确认中（confirm / confirm-force）⇒ 取消 + 等待重启 + 立即重启；
			//   等待中（scheduled/ready/observing）⇒ 取消 + 立即重启（force 已放开，不再「只有取消」）；
			//   draining ⇒ 仅取消；其余相位无按钮。
			var canConfirm = phase === "ready" && !busy && !stale; // v0.9.7 旧确认按钮（老服务端 ready 相位兼容）
			var canWait = (phase === "confirm" || phase === "confirm-force") && !busy && !stale;
			var canForce = (phase === "confirm" || phase === "confirm-force" || phase === "scheduled" || phase === "ready" || phase === "observing") && !busy && !stale;
			var canCancel = (phase === "confirm" || phase === "confirm-force" || phase === "scheduled" || phase === "ready" || phase === "observing" || phase === "draining") && !busy && !stale;
			// v0.9.5: observing 显示倒计时剩余秒 (accent 色); 服务端活动重置会发带 note 的
			// replace (原因文案 + 重置倒计时)。倒计时到 0 不卡住 — 显示"正在检测环境…"
			// 过渡态, 等服务端结果事件 (exiting → 定格重启中 / note → 原因 + 重新倒计时)
			var statusText = RESTART_PHASE_TEXT[phase] || phase;
			var statusTail = null;
			var countdownDone = phase === "observing" && countdown && countdown.sec === 0;
			// v0.9.6: invalid (重启前未执行已失效) 用服务端 note 文案 (如有), 无按钮
			if (stale) {
				statusText = RESTART_PHASE_TEXT.invalid; // v0.9.7: 僵尸横幅 (服务端已无对应排程)
			} else if (phase === "invalid" && typeof (banner.statusNote || banner.note) === "string" && (banner.statusNote || banner.note)) {
				statusText = (banner.statusNote || banner.note);
			} else if ((phase === "observing" || phase === "confirm" || phase === "confirm-force" || phase === "draining" || phase === "resumed" || phase === "timedout") && typeof (banner.statusNote || banner.note) === "string" && (banner.statusNote || banner.note)) {
				statusText = (banner.statusNote || banner.note); // 服务端通知的原因/状态（活动重置、停稳计数、恢复结果）
			} else if (countdownDone) {
				statusText = "正在检测环境…"; // v0.9.5: 倒计时结束, 等服务端判定结果
			}
			// 2026-12-08（重启卡选项线）：历史卡面（0.3.1）statusNote 可能含 undefined/NaN ⇒ 渲染兜底标「—」。
			if (typeof statusText === "string") statusText = statusText.replace(/undefined|NaN|\[object Object\]/gi, "—");
			// 2026-12-08：三选项说明行（confirm/draining/resumed；缺省用本表；服务端若有 lines 正文则不再重复）
			var phaseDesc = RESTART_PHASE_DESC[phase] || "";
			if (phase === "observing" && countdown && countdown.sec > 0) {
				statusTail = React.createElement(
					"span",
					{ style: { color: p.accent, fontWeight: 700, fontVariantNumeric: "tabular-nums", flex: "none", marginLeft: 6, fontSize: 12.5 } },
					countdown.sec + "s"
				);
			}
			return React.createElement(
				"div",
				// v0.9.6: 内嵌面板与其他家族内嵌卡片一致 — 圆角 8 (原 10), 背景走 --dsh-rp-bg
				// 变量随深浅主题翻转 (原硬编码 rgba(255,255,255,0.03) 浅色下几乎不可见)
				{ style: { marginTop: 8, padding: "8px 10px", border: "1px solid " + p.border, borderRadius: 8, background: "var(--dsh-rp-bg)" } },
				React.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 } },
					React.createElement(
						"span",
						{ style: { flex: "none", fontSize: 13, lineHeight: 1, animation: phase === "observing" || phase === "scheduled" || phase === "draining" ? "1.2s linear infinite dsh-status-spin" : undefined, display: "inline-block" } },
						phase === "exiting" || phase === "resumed" ? "✅" : phase === "cancelled" || phase === "timedout" || phase === "invalid" ? "🛑" : phase === "error" ? "⚠️" : (phase === "confirm" || phase === "confirm-force") ? "⏸" : "⟳"
					),
					React.createElement(
						"span",
						{ style: { color: p.body, flex: "1 1 auto", minWidth: 0 } },
						statusText
					),
					statusTail,
					remain > 0 && phase !== "exiting" && phase !== "observing"
						? React.createElement("span", { style: { color: p.meta, fontSize: 11, flex: "none" } }, Math.ceil(remain / 60) + " 分钟内有效")
						: null
				),
				phaseDesc
					? React.createElement(
							"div",
							{ style: { color: p.meta, fontSize: 12, marginTop: 4 }, "data-restart-desc": phase },
							phaseDesc
						)
					: null,
				/* 2026-12-08（重启卡选项线）客户端版本不一致提示：服务端 `notice/list` 的 `want.version` 回包
				   `serverVersion` ≠ 本页 bundle 版本 ⇒ 页面跑的是旧客户端（缓存/未刷新）⇒ 明确提示重载。
				   旧客户端（≤0.11.82）没有本段代码，由服务端兼容别名在卡面写「请刷新页面」兜底。 */
				NB_SERVER_VER && NB_SERVER_VER !== NB_CLIENT_VER
					? React.createElement(
							"div",
							{ style: { color: "#ef4444", fontSize: 12, marginTop: 4 }, "data-restart-ver-mismatch": NB_SERVER_VER },
							"界面版本与服务器不一致（本页 " + NB_CLIENT_VER + " / 服务器 " + NB_SERVER_VER + "），可能缺少按钮或说明，请刷新页面（Ctrl+Shift+R）。"
						)
					: null,
				reason
					? React.createElement(
							"div",
							{ style: { color: p.meta, fontSize: 12, marginTop: 4 } },
							"原因: " + reason
						)
					: null,
				React.createElement(
					"div",
					{ style: { display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" } },
					/* 用户主动发起（正常重启待确认）：取消 / 确认（等待重启）/ 立即重启 */
					(phase === "confirm" && canCancel)
						? btn("取消", function () { act("cancel", "已取消重启排程"); }, false, "default")
						: null,
					(phase === "confirm" && canWait)
						? btn("确认（等待重启）", function () { act("wait", "已确认：等所有会话与后台任务自然结束后再重启…"); }, false, "primary")
						: null,
					(phase === "confirm" && canForce)
						? btn("立即重启", function () { act("force", "正在停稳：新请求停在请求边界，随后退出重启…"); }, false, "danger")
						: null,
					/* 直接发起强制重启待确认：取消 / 选择等待重启 / 确认（执行强制重启） */
					(phase === "confirm-force" && canCancel)
						? btn("取消", function () { act("cancel", "已取消重启排程"); }, false, "default")
						: null,
					(phase === "confirm-force" && canWait)
						? btn("选择等待重启", function () { act("wait", "已改为等待重启：等所有会话与后台任务自然结束后再重启…"); }, false, "default")
						: null,
					(phase === "confirm-force" && canForce)
						? btn("确认（执行强制重启）", function () { act("force", "正在停稳：新请求停在请求边界，随后退出重启…"); }, false, "danger")
						: null,
					/* 已排程/观察中：取消 / 立即重启（force 已放开，不再「只有取消」） */
					((phase === "scheduled" || phase === "ready" || phase === "observing") && canCancel)
						? btn("取消", function () { act("cancel", "已取消重启排程"); }, false, "default")
						: null,
					((phase === "scheduled" || phase === "ready" || phase === "observing") && canForce)
						? btn("立即重启", function () { act("force", "正在停稳：新请求停在请求边界，随后退出重启…"); }, false, "primary")
						: null,
					/* 老服务端 ready 相位的旧确认按钮（兼容保留） */
					canConfirm
						? btn("确认重启", function () { act("confirm", "已确认，正在静默观察…"); }, false, "primary")
						: null,
					/* 停稳执行中：仅取消（与现役一致） */
					(phase === "draining" && canCancel)
						? btn("取消", function () { act("cancel", "已取消重启排程"); }, false, "default")
						: null,
					msg
						? React.createElement("span", { style: { color: "var(--dsw-alias-state-success-primary, #22c55e)", fontSize: 12, alignSelf: "center" } }, msg)
						: null,
					err
						? React.createElement("span", { style: { color: "#ef4444", fontSize: 12, alignSelf: "center" } }, err)
						: null
				)
			);
		});

		/* ═══ ★0.13.0（2026-12-22，方案 B）：**优雅安装面板**（kind=install, family=restart） ═══════════════════════
		 *   · 相位文案表 = GR phases.js#installPhaseText 同款 11 项（客户端内置；零新通道/零新 payload 键）；
		 *   · 取消：`graceful-install/cancel`（非终态可点；成功后禁用并提示「已请求取消…」）；
		 *   · stale 探测：`graceful-install/status`；`value.active !== true` 且（无 last 或 `last.operationId !== scheduleId`）
		 *     ⇒ stale；查询失败/缺键 ⇒ 不判；pinned stale ⇒ `nbPinnedMarkStale`（PinnedLayer 过滤隐藏）；
		 *     非 pinned stale ⇒ 显示「已失效」并隐藏按钮；终态（done/failed/cancelled）不显示按钮。 */
		var INSTALL_PHASE_TEXT = {
			preflight: "施工前检查", draining: "等待步骤收口", quiescing: "等待辅助请求收口", quiesced: "已静默",
			applying: "安装中", verifying: "验证中", "rolling-back": "回滚中", releasing: "放行中",
			done: "已完成", failed: "已失败", cancelled: "已取消"
		};
		var INSTALL_TERMINAL_PHASES = { done: 1, failed: 1, cancelled: 1 };
		var INSTALL_PHASE_DESC = {
			preflight: "施工前检查：核对目标与当前版本，确认可安装。",
			draining: "等待步骤收口：正在执行的步骤结束后再继续安装。",
			quiescing: "等待辅助请求收口：等待在途的辅助请求结束。",
			quiesced: "已静默：所有会话已停稳，开始安装。",
			applying: "安装中：正在写入新版本；结束后会自动验证。",
			verifying: "验证中：核对新版本与工具表；失败会回滚。",
			"rolling-back": "回滚中：安装失败或收到取消请求，正在回滚到旧版本。",
			releasing: "放行中：安装/回滚已完成，正在恢复会话与请求。",
			done: "已完成：新版本已安装并验证通过。",
			failed: "已失败：安装未完成；请查看错误信息。",
			cancelled: "已取消：安装事务已按请求取消。"
		};
		/** 从 stats 取 label 对应的 value（取不到 ⇒ ""）。 */
		function installStatOf(stats, label) {
			try {
				for (var i = 0; i < stats.length; i++) {
					var s = stats[i];
					if (s && typeof s === "object" && s.label === label && s.value != null) return String(s.value);
				}
			} catch (e) { /* 忽略 */ }
			return "";
		}
		var InstallPanel = React.memo(function InstallPanel(props) {
			var p = (props && props.p) || {};
			var banner = (props && props.banner) || {};
			var pinned = !!(props && props.pinned === true);
			var phase = banner.panelPhase || banner.phase || "none";
			var isTerminal = !!INSTALL_TERMINAL_PHASES[phase];
			var busyState = React.useState(false);
			var busy = busyState[0], setBusy = busyState[1];
			var sentState = React.useState(false);
			var cancelSent = sentState[0], setCancelSent = sentState[1];
			var msgState = React.useState("");
			var msg = msgState[0], setMsg = msgState[1];
			var errState = React.useState("");
			var err = errState[0], setErr = errState[1];
			var staleState = React.useState(false);
			var stale = staleState[0], setStale = staleState[1];
			// stale 探测（仅非终态；查询失败/缺键 ⇒ 不判）
			React.useEffect(function () {
				if (isTerminal) { setStale(false); return undefined; }
				var alive = true;
				installRpc("status", {}).then(function (res) {
					if (!alive || !res || res.ok !== true) return;
					var v = res.value;
					if (!v || typeof v !== "object") return;
					// 缺键（无 `active`）不判 stale（R7：形状由 GR 0.7.0 定；旧/异常回包不误隐藏）
					if (!Object.prototype.hasOwnProperty.call(v, "active")) return;
					var active = v.active === true;
					var last = v.last && typeof v.last === "object" ? v.last : null;
					var opId = last && typeof last.operationId === "string" ? last.operationId : "";
					var schId = String(banner.scheduleId || "");
					var nextStale = !active && (!last || opId !== schId);
					setStale(nextStale);
					if (nextStale && pinned) {
						try { nbPinnedMarkStale(String(banner.cardId || banner.scheduleId || "")); } catch (eMS) { /* 忽略 */ }
					}
				});
				return function () { alive = false; };
			}, [phase, banner.scheduleId, banner.cardId, banner.sessionId, pinned, isTerminal]);
			function requestCancel() {
				if (busy || cancelSent || isTerminal || stale) return;
				setBusy(true);
				setErr("");
				setMsg("");
				installRpc("cancel", {}).then(function (res) {
					setBusy(false);
					if (res && res.ok === true) {
						setCancelSent(true);
						setMsg("已请求取消，将在安全点停止/回滚");
					} else {
						setErr((res && res.error && res.error.message) || "取消安装失败");
					}
				}, function (e) {
					setBusy(false);
					setErr(String((e && e.message) || e || "取消安装失败"));
				});
			}
			var stats = Array.isArray(banner.stats) ? banner.stats : [];
			var target = installStatOf(stats, "目标") || (typeof banner.target === "string" ? banner.target : "") || (typeof banner.subtitle === "string" ? banner.subtitle : "");
			var version = installStatOf(stats, "版本");
			var elapsed = installStatOf(stats, "耗时") || (typeof banner.elapsedMs === "number" ? fmtElapsed(banner.elapsedMs) : "");
			var statusText = stale ? "已失效（容器已重启，安装事务作废）" : (INSTALL_PHASE_TEXT[phase] || (phase === "none" ? "空闲" : String(phase)));
			var statusNote = typeof banner.statusNote === "string" && banner.statusNote ? banner.statusNote : "";
			var desc = !stale && INSTALL_PHASE_DESC[phase] ? INSTALL_PHASE_DESC[phase] : "";
			var icon = phase === "done" ? "✅" : phase === "failed" ? "⚠️" : phase === "cancelled" ? "🛑" : phase === "rolling-back" ? "↩" : "⟳";
			var showCancel = !isTerminal && !stale;
			var rows = [];
			if (target) rows.push(React.createElement("div", { key: "tg", style: { color: p.meta, fontSize: 12, marginTop: 4 } }, "目标: " + target));
			if (version) rows.push(React.createElement("div", { key: "vr", style: { color: p.meta, fontSize: 12, marginTop: 2 } }, "版本: " + version));
			if (elapsed) rows.push(React.createElement("div", { key: "el", style: { color: p.meta, fontSize: 12, marginTop: 2 } }, "耗时: " + elapsed));
			if (statusNote && !stale) rows.push(React.createElement("div", { key: "nt", style: { color: p.body, fontSize: 12, marginTop: 4 }, "data-install-note": "1" }, statusNote));
			if (desc) rows.push(React.createElement("div", { key: "ds", style: { color: p.meta, fontSize: 12, marginTop: 4 }, "data-install-desc": phase }, desc));
			if (err) rows.push(React.createElement("div", { key: "er", style: { color: "#ef4444", fontSize: 12, marginTop: 4 } }, "✗ " + err));
			if (msg) rows.push(React.createElement("div", { key: "ms", style: { color: "var(--dsw-alias-state-success-primary, #22c55e)", fontSize: 12, marginTop: 4 } }, msg));
			return React.createElement(
				"div",
				{ "data-install-panel": "1", "data-install-phase": String(phase), style: { marginTop: 8, padding: "8px 10px", border: "1px solid " + (p.border || "rgba(255,255,255,0.08)"), borderRadius: 8, background: "var(--dsh-rp-bg)" } },
				React.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 } },
					React.createElement("span", { style: { flex: "none", fontSize: 13, lineHeight: 1, animation: !isTerminal && !stale ? "1.2s linear infinite dsh-status-spin" : undefined, display: "inline-block" } }, stale ? "🛑" : icon),
					React.createElement("span", { style: { color: p.body, flex: "1 1 auto", minWidth: 0 }, "data-install-status": "1" }, statusText)
				),
				rows,
				showCancel
					? React.createElement(
							"div",
							{ style: { display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" } },
							btn(cancelSent ? "取消已请求" : "取消安装", requestCancel, busy || cancelSent, "default", { "data-install-act": "cancel" })
						)
					: null
			);
		});

		/** 任务队列可编辑面板 (kind=queue 横幅内嵌, v0.4.0): 实时拉 /queue/list,
		 *  每个排队任务可 编辑(textarea)/保存/取消/立即派发, 操作后自动刷新并给行内反馈;
		 *  已派发/已取消只读展示 —— "派发前可编辑, 下发了一切方休"。零 token (不走模型回合)。
		 *  v0.8.0: variant=primary(蓝)/success(绿)/danger(红)/默认(玻璃底)。 */
		function btn(label, onClick, disabled, variant, extraAttrs) {
			var v = variant === "primary"
				? { bg: "var(--dsh-btn-primary-bg)", bd: "var(--dsh-btn-primary-bd)", tx: "var(--dsh-btn-primary-tx)" }
				: variant === "success"
					? { bg: "var(--dsh-btn-success-bg)", bd: "var(--dsh-btn-success-bd)", tx: "var(--dsh-btn-success-tx)" }
					: variant === "danger"
						? { bg: "var(--dsh-btn-danger-bg)", bd: "var(--dsh-btn-danger-bd)", tx: "var(--dsh-btn-danger-tx)" }
						: { bg: "var(--dsh-btn-bg)", bd: "var(--dsh-glass-bd)", tx: "var(--dsw-alias-label-primary, #eceff4)" };
			var btnProps = {
					type: "button",
					className: "dsh-gbtn",
					"data-variant": variant || "default",
					"aria-disabled": disabled ? "true" : "false",
					onClick: onClick,
					disabled: !!disabled,
					style: {
						fontSize: 11.5,
						padding: "0 12px",
						// v0.8.2: lineHeight 必须给字符串 "26px" —— React 把数字 lineHeight
						// 当无单位倍率渲染 (line-height: 26 → 26×11.5px=299px 行高, 按钮被撑成
						// 301px 高, 手机横幅上"展开/刷新"等按钮非常长)。同文件其他小数
						// lineHeight (1.5/1.6/1.75) 是刻意用倍率, 不受影响。
						lineHeight: "26px",
						borderRadius: 8,
						border: "1px solid " + v.bd,
						background: v.bg,
						color: v.tx,
						cursor: disabled ? "default" : "pointer",
						opacity: disabled ? 0.5 : 1,
						flex: "none",
						backdropFilter: "blur(4px)",
						WebkitBackdropFilter: "blur(4px)",
						transition: "all .2s ease"
					}
				};
			if (extraAttrs && typeof extraAttrs === "object") {
				for (var ek in extraAttrs) { if (Object.prototype.hasOwnProperty.call(extraAttrs, ek)) btnProps[ek] = extraAttrs[ek]; }
			}
			return React.createElement("button", btnProps, label);
		}

				/** 任务状态标签样式 (v0.5.0 手风琴卡片; v0.8.0 液态玻璃: 排队中=蓝 / 已派发=绿 /
				 *  已取消=灰色系; 浅色主题颜色经 --dsh-st-* 变量自动翻转) */
		var QUEUE_STATUS_STYLE = {
			pending: { label: "排队中", color: "var(--dsh-st-pending-tx)", bg: "rgba(65,118,230,0.12)", border: "var(--dsh-st-pending-bd)" },
			// v0.12.4（任务 #423）：无下发条件＝待办（不算排队任务）；服务端 list 行带 todo:true
			todo: { label: "待办", color: "var(--dsw-alias-label-secondary, #9aa3b2)", bg: "rgba(139,147,163,0.12)", border: "rgba(139,147,163,0.35)" },
			// v0.8.3: 排队发送中 —— 已派发但目标会话正忙, 消息仍在收件箱排队未执行 (可撤回取消)
			queuedSending: { label: "排队发送中", color: "var(--dsh-st-qs-tx)", bg: "rgba(245,158,11,0.12)", border: "var(--dsh-st-qs-bd)" },
			dispatched: { label: "已派发", color: "var(--dsh-st-dispatch-tx)", bg: "rgba(34,197,94,0.10)", border: "var(--dsh-st-dispatch-bd)" },
			cancelled: { label: "已取消", color: "var(--dsh-st-cancel-tx)", bg: "var(--dsh-st-cancel-bg)", border: "var(--dsh-st-cancel-bd)" },
			// v0.11.5 (2026-09-14, 用户实测「已派发失踪」): 补齐服务端 STATUS_TEXT 的 5 态 ——
			//   此前只声明 4 态且 statusTag 的 `|| QUEUE_STATUS_STYLE.pending` 兜底, 把 152 个
			//   已完成任务全显示成蓝色「排队中」。终态必须与"还在排队"区分开 (见 statusKind)。
			done: { label: "已完成", color: "var(--dsh-st-done-tx)", bg: "var(--dsh-st-done-bg)", border: "var(--dsh-st-done-bd)" },
			// 失败 = 仅系统熔断 (派发异常 / 消息被丢 / 连续无 claim); 用户点取消得到的是 cancelled
			failed: { label: "失败", color: "var(--dsh-st-fail-tx)", bg: "var(--dsh-st-fail-bg)", border: "var(--dsh-st-fail-bd)" },
			// v0.11.6 (2026-09-14 用户拍板): 「重启丢弃」独立标识 —— 意外重启清空 inbox 导致消息未执行,
			//   既非用户主动取消、也不是任务失败 ⇒ 必须与「已取消」在标签与配色上都能区分 (红系 + 独立文案)。
			restartDrop: { label: "已取消 · 重启丢弃", color: "var(--dsh-st-restartdrop-tx)", bg: "var(--dsh-st-restartdrop-bg)", border: "var(--dsh-st-restartdrop-bd)" }
		};

		/** 任务显示族 (v0.11.5): 只有 active / dispatched 可操作, 其余只读弱化。
		 *  unknown = 服务端出现本面板未声明的状态 (版本不匹配) —— **绝不兜底成「排队中」**,
		 *  标签显示原值并加「未适配」前缀 + 面板顶部告警 (2026-09-14 用户拍板: 宁愿报错)。 */
		function statusKind(t) {
			if (!t) return "unknown";
			if (t.status === "pending") return "active";
			if (t.status === "dispatched") return t.queuedSending ? "active" : "dispatched";
			if (t.status === "done" || t.status === "cancelled") return "terminal";
			if (t.status === "failed") return "error";
			return "unknown";
		}

		/** ISO 时间 → 北京时区 "MM-DD HH:mm" */
		function beijingTime(iso) {
			if (!iso) return "";
			try {
				return new Date(Date.parse(iso) + 8 * 3600 * 1000).toISOString().slice(5, 16).replace("T", " ");
			} catch { return ""; }
		}

		/** 压缩连续空白为单空格 (折叠行摘要用) */
		function oneLine(s) {
			return String(s ?? "").replace(/\s+/g, " ").trim();
		}

		// =====================================================================
		// v0.7 (cost v2 双模式): 填入输入框的 DOM 辅助 (官方 inputActions.setDraft
		// 优先, 见 NoticeBannerView; 此处为兜底 + 读当前草稿/聚焦)
		// =====================================================================
		function composerTextarea() {
			try {
				var byPhase = document.querySelectorAll("textarea[data-phase]");
				if (byPhase.length && byPhase[0]) return byPhase[0];
				var all = document.querySelectorAll("textarea");
				var best = null, max = 0;
				for (var i = 0; i < all.length; i++) {
					var r = all[i].getBoundingClientRect();
					var area = r.width * r.height;
					if (area > max) { max = area; best = all[i]; }
				}
				return best;
			} catch { return null; }
		}
		/** 当前输入框草稿 (点击瞬间读取, 避免过期闭包) */
		function composerDraftText() {
			var el = composerTextarea();
			return el ? (el.value || "") : "";
		}
		/** DOM 兜底写入: React 受控 textarea 用原生 value setter + input 事件 */
		function writeComposerDom(text) {
			var el = composerTextarea();
			if (!el) return;
			var proto = window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype;
			var setter = proto && Object.getOwnPropertyDescriptor(proto, "value") && Object.getOwnPropertyDescriptor(proto, "value").set;
			if (setter) setter.call(el, text); else el.value = text;
			try { el.dispatchEvent(new Event("input", { bubbles: true })); } catch { /* ignore */ }
		}
		function focusComposer() {
			var el = composerTextarea();
			if (el) { try { el.focus(); } catch { /* ignore */ } }
		}

		/** 彩色状态标签 (v0.8.0: 尺寸/圆角按液态玻璃方案, 颜色走 --dsh-st-* 变量;
		 *  v0.8.3: dispatched + queuedSending → "排队发送中" 琥珀标签) */
		function statusTag(t) {
			// v0.11.6: 重启丢弃走独立变体 (标签/配色与「已取消」区分)
			// v0.12.4（#423）：pending 且 todo ⇒ 独立「待办」标签（不算排队任务）
			var stKey = t.status === "pending" && t.todo === true ? "todo"
				: t.status === "dispatched" && t.queuedSending ? "queuedSending"
					: (t.status === "cancelled" && t.dropCause === "restart") ? "restartDrop"
						: t.status;
			var kind = statusKind(t);
			var st = QUEUE_STATUS_STYLE[stKey];
			var label = null;
			if (!st) {
				// 未声明状态: 原样显示 (v0.11.5) —— 不再兜底成「排队中」
				st = { color: "var(--dsh-st-unknown-tx)", bg: "var(--dsh-st-unknown-bg)", border: "var(--dsh-st-unknown-bd)" };
				var raw = (typeof t.statusText === "string" && t.statusText) ? t.statusText : String(t.status == null ? "?" : t.status);
				label = "未适配: " + raw;
			} else {
				// v0.11.5: 面板本地表优先 (文案经用户确认: 已完成/失败); 仅当本地缺 label 时才用服务端 statusText
				label = (st.label || ((typeof t.statusText === "string" && t.statusText) ? t.statusText : String(t.status == null ? "?" : t.status)));
			}
			return React.createElement(
				"span",
				{
					className: "dsh-st",
					"data-state": t.status,
					"data-kind": kind,
					style: {
						flex: "none", fontSize: 10.5, fontWeight: 600, letterSpacing: 0.3,
						padding: "0 8px", lineHeight: "18px", borderRadius: 7,
						background: st.bg, color: st.color,
						border: (kind === "unknown" ? "1px dashed " : "1px solid ") + st.border
					}
				},
				label || st.label
			);
		}

		/** ★0.11.26（P3k）：QueuePanel **限流上限**；★0.11.30（P3n）：改**分页**（每次“再显示 20 条”），
		    并**去掉内层滚动**（P3m 诊断实证：面板内 overflow-y:auto 滚动区吃掉手指滑动 ⇒ 页面不动）；
		    卡高由内容自然决定，滚动统一交给页面。 */
		var QUEUE_DEFAULT_SHOW = 10;    /* 排队区默认渲染前 10 条 */
		var HISTORY_DEFAULT_SHOW = 3;   /* 历史区默认渲染前 3 条（仿账本历史区 LEDGER_HISTORY_DEFAULT_SHOW） */
		var QUEUE_PAGE_STEP = 20;       /* ★0.11.30：每次“再显示 20 条”（不一次性展开 338 条、也不用内层滚动） */
		/* ★0.11.40（P3x 终稿）：**彻底去掉 QUEUE_FRAME_H / 卡根 minHeight / 固定高度** —— 用户实测折叠态仍占 419 空卡、
		   展开态数据未到只好空着；卡高按内容自然高度，不预留 419。仅保留面板骨架的**近似就绪高度**（3 行可见占位行 +
		   “加载中…”，高度≈ ready 面板；数据到达替换内容，允许自然高度变化 ≤40px）。 */
		/* ★0.11.46（P4e）：**默认 3 条固定高度 H3=405**（P4e 真实拆解：head 43 / 按钮行 28 / 面板 116(3 行×30)
		   / footer 18 / 版本 12，内容距卡底 3px；border-box）。展开 + openPanel + 当前显示行数 ≤3 ⇒ 卡根
		   height/minHeight=405；点“再显示 20 条”（rowsShown>3）⇒ 取消固定高度、按内容动态增长；“收起”回 3 行恢复 405。
		   折叠态 56 不变。 */
		var QUEUE_CARD_H3 = 405;              /* 默认 3 条历史时的整卡高度（border-box） */
		var QUEUE_SKELETON_ROW_H = 30;        /* 骨架占位行高 = 真实队列行高 30（P4e 面板 116 = 3×30 含分隔） */
		/* ★0.11.35（P3s）：**reload 队列取数缓存** —— 客户端初始化/卡挂载时若 store 已含 queue 卡，立即并行取
		   /queue 并缓存（window 变量 + 按 sessionId；重复 mount 复用 5s）；缓存不落盘、失败静默重试。 */
		var QUEUE_CACHE_MS = 5000;
		var QUEUE_CACHE = { sid: null, at: 0, data: null, inFlight: null };
		/* ★0.11.41（P3y）：**僵尸骨架诊断** —— 现场判断 fetch 是否发出/回包/失败/重试（永不完成的骨架是 P3y 主诉）。 */
		var QUEUE_DIAG = { mounts: 0, fetchStart: 0, fetchOk: 0, fetchFail: 0, retries: 0, lastError: null, lastAt: 0, inFlight: 0 };
		try { if (typeof window !== "undefined") window.__DSH_NOTICE_QUEUE_DIAG__ = QUEUE_DIAG; } catch (eQD) { /* 无 window ⇒ 只留模块态 */ }
		/* ★0.11.44（P4b）：**模块级队列取数单例 store**（不绑定任何组件生命周期）——
		   单飞结果**无条件**落缓存并广播给所有订阅者；组件卸载/代际变化绝不丢弃结果；失败也记录并 notify。 */
		var QUEUE_STORE = { cache: {}, inflight: {}, subs: {}, attempts: {}, errors: {}, _seq: 0 };
		function queueStoreSid() { try { return String((storeState && storeState.sessionId) || ""); } catch (e) { return ""; } }
		function queueStoreEntry(sid) { return QUEUE_STORE.cache[sid] || null; }
		function queueStoreSnapshot(sid) {
			var e = QUEUE_STORE.cache[sid] || null;
			var err = QUEUE_STORE.errors[sid] || null;
			return { data: e ? e.data : null, at: e ? e.at : 0, error: err, inflight: !!(QUEUE_STORE.inflight[sid]), failCount: QUEUE_STORE.attempts[sid] || 0 };
		}
		function queueStoreSubscribe(sid, fn) {
			var m = QUEUE_STORE.subs[sid] || (QUEUE_STORE.subs[sid] = {});
			var id = "s" + (++QUEUE_STORE._seq);
			m[id] = fn;
			return function () { try { delete m[id]; } catch (e) { /* 忽略 */ } };
		}
		function queueStoreNotify(sid) {
			var m = QUEUE_STORE.subs[sid];
			if (!m) return;
			var sn = queueStoreSnapshot(sid);
			for (var k in m) { try { m[k](sn); } catch (e) { /* 单个订阅者失败不影响其它 */ } }
		}
		/** 单飞取数：返回同一 promise；成功/失败都无条件写缓存/错误并 notify。 */
		function queueFetch(sid) {
			sid = String(sid || "");
			if (QUEUE_STORE.inflight[sid]) return QUEUE_STORE.inflight[sid];
			QUEUE_DIAG.fetchStart += 1; QUEUE_DIAG.inFlight = 1; QUEUE_DIAG.lastAt = Date.now();
			try { window.__DSH_NOTICE_QUEUE_DIAG__ = QUEUE_DIAG; } catch (eD00) { /* 忽略 */ }
			var done = false, timer = null;
			var settle = function (errName, data) {
				if (done) return;
				done = true;
				try { if (timer) clearTimeout(timer); } catch (eT) { /* 忽略 */ }
				QUEUE_STORE.inflight[sid] = null;
				QUEUE_DIAG.inFlight = 0; QUEUE_DIAG.lastAt = Date.now();
				if (errName) {
					QUEUE_DIAG.fetchFail += 1;
					QUEUE_DIAG.lastError = String(errName).slice(0, 120);
					QUEUE_STORE.errors[sid] = QUEUE_DIAG.lastError;
					var att = QUEUE_STORE.attempts[sid] || 0;
					if (att < 2) {   /* 首次失败 + 两次重试（共 3 次尝试）后停 ⇒ 面板错误态，不无限骨架 */
						QUEUE_STORE.attempts[sid] = att + 1;
						QUEUE_DIAG.retries += 1;
						setTimeout(function () { try { queueFetch(sid); } catch (eR) { /* 忽略 */ } }, 1500);
					}
				} else {
					QUEUE_DIAG.fetchOk += 1;
					QUEUE_STORE.attempts[sid] = 0;
					QUEUE_STORE.errors[sid] = null;
				}
				try { window.__DSH_NOTICE_QUEUE_DIAG__ = QUEUE_DIAG; } catch (eD01) { /* 忽略 */ }
				queueStoreNotify(sid);
				return errName ? { ok: false, error: errName } : { ok: true, data: data };
			};
			var pr = new Promise(function (resolve) {
				timer = setTimeout(function () { resolve(settle("timeout")); }, 3000);
				try {
					queueRpc("list", {}).then(function (result) {
						if (result && result.ok) {
							/* **无条件落缓存**（即使所有组件已卸载/代际变化）。 */
							QUEUE_STORE.cache[sid] = { data: result.value, at: Date.now() };
							try { queueCacheSet(result.value); } catch (eC) { /* 忽略 */ }
							resolve(settle(null, result.value));
						} else {
							resolve(settle((result && result.error && result.error.message) || "not-ok"));
						}
					}, function (err) { resolve(settle((err && err.message) || "rpc-reject")); });
				} catch (eTh) { resolve(settle("rpc-throw:" + String((eTh && eTh.message) || eTh))); }
			});
			QUEUE_STORE.inflight[sid] = pr;
			queueStoreNotify(sid);
			return pr;
		}
		/** 重试入口：清失败计数后重发（所有面板共用）。 */
		function queueRetry(sid) {
			sid = String(sid || queueStoreSid());
			QUEUE_STORE.attempts[sid] = 0;
			QUEUE_STORE.errors[sid] = null;
			queueStoreNotify(sid);
			return queueFetch(sid);
		}
		function queueCacheKey() { try { return String((typeof storeState !== "undefined" && storeState.sessionId) || ""); } catch (e) { return ""; } }
		function queueCacheGet() {
			try {
				var key = queueCacheKey();
				var age = Date.now() - QUEUE_CACHE.at;
				var has = !!QUEUE_CACHE.data;
				var sidOk = !QUEUE_CACHE.sid || !key || QUEUE_CACHE.sid === key || QUEUE_CACHE.sid === String(storeState.sessionId || "");
				var fresh = age >= 0 && age < QUEUE_CACHE_MS;
				var out = (has && sidOk && fresh) ? QUEUE_CACHE.data : null;
				/* ★0.11.37（P3u）：缓存命中诊断（VM 判据：reload 命中时首帧面板即完整，半截窗口 ≤300ms）。 */
				try {
					/* ★0.11.38（P3v）：**无条件写**（含未命中原因 no-cache/sid-mismatch/expired）；cache.sid 兜底当前会话 id。 */
					if (typeof window !== "undefined") window.__DSH_NOTICE_QUEUE_CACHE_HIT__ = {
						hit: !!out, reason: out ? "hit" : (!has ? "no-cache" : (!sidOk ? "sid-mismatch" : (!fresh ? "expired" : "unknown"))),
						sid: key || null, cacheSid: QUEUE_CACHE.sid || String((typeof storeState !== "undefined" && storeState.sessionId) || "") || null,
						age: age, at: QUEUE_CACHE.at || 0
					};
				} catch (eD) { /* 忽略 */ }
				return out;
			} catch (e) { return null; }
		}
		function queueCacheSet(data) {
			try { QUEUE_CACHE.sid = queueCacheKey(); QUEUE_CACHE.at = Date.now(); QUEUE_CACHE.data = data || null; window.__DSH_NOTICE_QUEUE_CACHE__ = QUEUE_CACHE; } catch (e) { /* 忽略 */ }
		}
		function queuePrefetch() {
			try {
				if (queueCacheGet()) return;
				if (QUEUE_CACHE.inFlight) return;
				var pr = queueRpc("list", {});
				QUEUE_CACHE.inFlight = pr;
				pr.then(function (r) { QUEUE_CACHE.inFlight = null; if (r && r.ok && r.value) queueCacheSet(r.value); }, function () { QUEUE_CACHE.inFlight = null; });
			} catch (e) { QUEUE_CACHE.inFlight = null; }
		}
		/** 分页判据（纯函数）：order 从 1 起；shownCount 为当前可见上限（默认 10/3，点“再显示”后递增）。 */
		function nbQueueRowVisible(inQueue, order, shownCount) {
			var cap = Number(shownCount);
			if (!(cap > 0)) cap = inQueue ? QUEUE_DEFAULT_SHOW : HISTORY_DEFAULT_SHOW;
			return order <= cap;
		}
		/**
		 * 任务队列可编辑面板 (v0.5.0 手风琴卡片式): 默认只露出约 3 行任务 (面板固定高度 0.11.27 起为 120px，0.11.26 起为
		 * 固定 height 而非 maxHeight，数据未就绪时渲染同高骨架 ⇒ 卡挂载→数据到达高度基本不变),
		 * 点某任务行展开该任务完整卡片 (手风琴, 每次一条) —— 完整内容 + 全部控件, "打开一次
		 * 就能干完所有事"; 面板可整体放大 (0.11.27 起固定 408px) 滚动浏览全部任务。
		 * 状态色: 排队中=蓝 / 已派发=绿 / 已取消=琥珀橙; 已派发/已取消弱化+划线只读。
		 * 数据经 /queue RPC 实时拉取 (dsh-taskqueue v0.4.0, 零 token)。
		 */
		var QueuePanel = React.memo(function QueuePanel(props) {
			var p = props.p;
			/* ★0.11.43（P3z-fix）：面板展开态由卡渲染处经 props 传入（QueuePanel 自身作用域没有 panelOpen；
			   0.11.42 裸引用导致 ReferenceError ⇒ 卡片树崩溃）。 */
			var openPanelMode = !!(props && props.openPanel === true);
			/* ★0.11.48（P4g）：**不用缓存数据当最终渲染** —— 首帧即使 QUEUE_CACHE 命中也不渲染旧数据（非实时），
			   显示“加载中…”并立即发新请求，新数据回来再替换；缓存仅可用于高度/结构占位（H3 固定高度已保证）。 */
			var dataState = React.useState(null);
			var data = dataState[0];
			var setData = dataState[1];
			var loadingState = React.useState(true);
			var isLoading = loadingState[0];
			var setLoading = loadingState[1];
			var errState = React.useState("");
			var err = errState[0];
			var setErr = errState[1];
			var editState = React.useState(null);
			var editingId = editState[0];
			var setEditingId = editState[1];
			var draftState = React.useState("");
			var draftText = draftState[0];
			var setDraft = draftState[1];
			var busyState = React.useState(null);
			var busyOp = busyState[0];
			var setBusy = busyState[1];
			var msgState = React.useState("");
			var actionMsg = msgState[0];
			var setMsg = msgState[1];
			var openState = React.useState(null);
			var expandedId = openState[0];
			var setExpandedId = openState[1];
			/* ★0.11.30（P3n）：分页可见上限（默认 10/3；每次“再显示 20 条”递增；收起回默认）。
			   内层滚动已移除 ⇒ 不再有 listTall（展开/收起高列表）态。 */
			var queueShownState = React.useState(QUEUE_DEFAULT_SHOW);
			var queueShown = queueShownState[0];
			var setQueueShown = queueShownState[1];
			var histShownState = React.useState(HISTORY_DEFAULT_SHOW);
			var histShown = histShownState[0];
			var setHistShown = histShownState[1];
			/* ★0.11.55（P4n）：面板**二合一列表切换**（收起=默认 3 条 ⇄ 展开=23 条，即原 +20 口径）。 */
			var listToggleState = React.useState(false);
			var listOpen = listToggleState[0];
			var setListOpen = listToggleState[1];
			function toggleListOpen() {
				try {
					if (listOpen) { setHistShown(HISTORY_DEFAULT_SHOW); setQueueShown(QUEUE_DEFAULT_SHOW); setListOpen(false); }
					else { setHistShown(HISTORY_DEFAULT_SHOW + QUEUE_PAGE_STEP); setQueueShown(QUEUE_DEFAULT_SHOW + QUEUE_PAGE_STEP); setListOpen(true); }
				} catch (eTL) { /* 忽略 */ }
			}

			/* ★0.11.62（2026-12-02，P4e-fix）：固定高度 effect 的**原位置**（0.11.46–0.11.61）在
			   `queueTotalNow` / `historyCount` 的 var 赋值之前，依赖数组求值时两者恒为 undefined
			   ⇒ 数据到达（行数 0 → N）不触发 effect 重跑：首帧 data=null 时 rowsShown=0 ≤3 写入
			   cardRoot height/minHeight=405px 后**永不解除**，一旦展开单个任务/点「编辑」，手风琴内容
			   与编辑 textarea 就溢出 banner 卡片下缘（用户 2026-12-02 现场 bug）。
			   ⇒ 本 effect 已整体移到下方 `ordered`/pendingCount/historyCount/queueTotalNow 计算之后
			   （依赖取真值），并加 `expandedId === null` 条件（展开手风琴时一律自然高度）。
			   旧变量位置保留说明，确保 hot-update 时 debugger 不误命中旧代码。 */
			/* ★0.11.44（P4b）：**订阅模块级队列 store**（不再在组件内持有单飞 promise/代际守卫 —— 那会静默丢结果）。
			   首帧先读缓存；无缓存显示骨架；失败（3 次尝试后）所有无数据面板显示错误态。 */
			var sidRef = React.useRef(queueStoreSid());
			function load() { /* 兼容既有调用点（刷新/act/saveEdit）：一律走模块级单飞 fetch */ try { queueFetch(queueStoreSid()); } catch (eL0) { /* 忽略 */ } }
			React.useEffect(function () {
				QUEUE_DIAG.mounts += 1;
				try { window.__DSH_NOTICE_QUEUE_DIAG__ = QUEUE_DIAG; } catch (eQ0) { /* 忽略 */ }
				var sid = queueStoreSid();
				sidRef.current = sid;
				var snInit = queueStoreSnapshot(sid);
				/* ★0.11.48（P4g）：缓存不直接渲染为已就绪 —— 首帧一律“加载中…”；缓存仅可作占位（H3 固定高度已保证高度）。 */
				setLoading(true);
				if (snInit.error) setErr("队列加载失败 · 点击重试");
				var un = queueStoreSubscribe(sid, function (sn) {
					try {
						if (sn.data) { setData(sn.data); setLoading(false); setErr(""); }
						else if (sn.error) { setLoading(false); setErr("队列加载失败 · 点击重试"); }
						else setLoading(!!sn.inflight);
					} catch (eSN) { /* 忽略 */ }
				});
				/* ★0.11.48（P4g）：无论缓存是否存在都立即发新请求（单飞去重；不用旧数据当最终渲染）。 */
				try { if (!snInit.inflight) queueFetch(sid); } catch (eF0) { /* 忽略 */ }
				return function () {
					try { un(); } catch (eU) { /* 忽略 */ }
					if (editingRef.current !== null) queueRpc("editend", { id: editingRef.current });
				};
			}, []);

			var editingRef = React.useRef(null);

			/* ★0.11.44（P4b）：收起→展开且无数据 ⇒ 重新发起（模块级单飞去重；失败态保留至重试）。 */
			React.useEffect(function () {
				try {
					if (openPanelMode && !data) queueFetch(queueStoreSid());
				} catch (eP0) { /* 忽略 */ }
			}, [openPanelMode]);

			/** 执行一个变更操作 (edit/cancel/runnow), 成功后刷新列表 */
			function act(op, payload, successText) {
				if (busyOp) return;
				setBusy(op);
				setErr("");
				setMsg("");
				queueRpc(op, payload).then(function (result) {
					setBusy(null);
					if (result.ok) {
						setMsg(successText);
						load();
					} else {
						setErr((result.error && result.error.message) || "操作失败");
					}
				});
			}

			/** 开始编辑: 锁定任务 (防 tick 自动派发把编辑中的任务发出去) */
			function startEdit(task) {
				if (editingRef.current !== null && editingRef.current !== task.id) {
					queueRpc("editend", { id: editingRef.current }); // 切换编辑目标, 先释放旧锁
				}
				editingRef.current = task.id;
				setEditingId(task.id);
				setDraft(task.content);
				queueRpc("editstart", { id: task.id });
			}

			/** 取消编辑: 释放编辑锁 */
			function cancelEdit() {
				if (editingRef.current !== null) queueRpc("editend", { id: editingRef.current });
				editingRef.current = null;
				setEditingId(null);
				setErr("");
			}

			function saveEdit() {
				var text = draftText.trim();
				if (!text) {
					setErr("内容不能为空");
					return;
				}
				// 保存成功后服务端 edit 端点已释放锁; 本地清引用 (卸载不再补发 editend)
				act("edit", { id: editingId, content: text }, "任务 #" + editingId + " 已保存");
				editingRef.current = null;
				setEditingId(null);
			}

			/** 手风琴: 点行展开该任务（卡高由内容决定，滚动交页面）；再点收起卡片 */
			function toggleTask(id) {
				if (expandedId === id) setExpandedId(null);
				else setExpandedId(id);
			}

			var tasks = (data && data.tasks) || [];
			// v0.8.3/v0.11.5: 排队族 (pending / 已派发未执行) 计入"排队中"; 终态归历史 (带分隔线)
			function qsOf(t) { return t.status === "dispatched" && t.queuedSending; }
			// v0.11.5: 排序/可操作性判据统一走 statusKind —— 只有排队族可展开操作 (终态/未适配只读)
			// v0.11.6: cancelled+dropCause=restart 属 terminal ⇒ 只读, 标签显示「已取消 · 重启丢弃」
			function isActive(t) { return statusKind(t) === "active"; }
			var pendingCount = 0;
			var todoCount = 0;
			var unknownCount = 0;
			var historyCount = 0; // v0.11.5: 历史条数 (终态 + 未适配) —— 分隔线文案用
			var historyHeaderDrawn = false; // v0.11.5: 分隔线只插一次
			var ordered = tasks.slice().sort(function (a, b) {
				// v0.12.4（#423）：排队任务 → 排队发送中 → 待办 → 历史；待办虽可操作但不计入排队
				var pa = (a.status === "pending" && a.todo !== true) ? 0 : qsOf(a) ? 1 : (a.status === "pending" && a.todo === true) ? 2 : 3;
				var pb = (b.status === "pending" && b.todo !== true) ? 0 : qsOf(b) ? 1 : (b.status === "pending" && b.todo === true) ? 2 : 3;
				return pa - pb || a.id - b.id;
			});
			for (var i = 0; i < ordered.length; i++) {
				if (ordered[i].status === "pending" && ordered[i].todo === true) todoCount++;
				else if (ordered[i].status === "pending" || qsOf(ordered[i])) pendingCount++;
				else historyCount++;
				if (statusKind(ordered[i]) === "unknown") unknownCount++; // v0.11.5: 版本不匹配可见化
			}
			/* ★0.11.26（P3k）：渲染游标与按钮样式 —— 排队区/历史区分别计数（默认上限 10 / 3，展开后全部）。 */
			var queueSeen = 0;
			var histSeen = 0;
			var queueTotalNow = pendingCount + todoCount;
			/* ★0.11.62（2026-12-02，P4e-fix）：**默认 3 条固定高度 H3=405** —— 展开 + openPanel +
			   当前显示行数 ≤3 **且没有展开中的任务**时给卡根 height/minHeight=405（border-box）；
			   >3（点二合一展开列表）或任一任务手风琴展开时取消固定高度、按内容动态增长；
			   折叠/卸载时清理。直接操作卡根 inline style（React 卡根 style 不含 height，重渲染不会覆盖）。
			   ⚠️ 位置必须在 pendingCount/historyCount/queueTotalNow 赋值之后（0.11.62 修）：
			   依赖数组里引用的变量若在 effect 调用之后才 var 赋值，求值恒为 undefined ⇒ 数据到达不触发重跑
			   ⇒ 卡根被首帧 405px 锁死、展开/编辑内容溢出 banner。 */
			var cardRootRef = React.useRef(null);
			React.useEffect(function () {
				try {
					var el = cardRootRef.current;
					if (!el || !el.closest) return undefined;
					var cardEl = el.closest("[data-notice-card-id]");
					if (!cardEl) return undefined;
					var rowsShown = Math.min(queueShown, queueTotalNow) + Math.min(histShown, historyCount);
					if (openPanelMode && expandedId === null && rowsShown <= 3) {
						cardEl.style.height = QUEUE_CARD_H3 + "px";
						cardEl.style.minHeight = QUEUE_CARD_H3 + "px";
						cardEl.style.boxSizing = "border-box";
					} else {
						cardEl.style.height = "";
						cardEl.style.minHeight = "";
					}
					return function () { try { cardEl.style.height = ""; cardEl.style.minHeight = ""; } catch (eC0) { /* 忽略 */ } };
				} catch (eH0) { return undefined; }
			}, [openPanelMode, queueShown, histShown, queueTotalNow, historyCount, expandedId]);
			var moreBtnStyle = { marginLeft: "auto", fontSize: 11, padding: "0 8px", lineHeight: "20px", borderRadius: 7, background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)", color: "var(--dsw-alias-label-primary, #eceff4)", cursor: "pointer", fontWeight: 600, fontFamily: "inherit", flex: "none", transition: "all .2s ease" };

			return React.createElement(
				"div",
				{ ref: cardRootRef, style: { marginTop: 8, borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: 8 } },
				React.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 600, color: "var(--dsw-alias-label-primary, #eceff4)", marginBottom: 6, flexWrap: "wrap" } },
					React.createElement("span", null, "📋 任务队列"),
					React.createElement(
						"span",
						{ style: { color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontWeight: 500, fontSize: 11.5 } },
						"排队中 (" + (data ? pendingCount : "…") + ")" + (data && todoCount ? " · 待办 (" + todoCount + ")" : "") + (data ? " · " + (data.peak ? "高峰·等低谷" : "低谷中") + " · " + data.windowSource : "")
					),
					React.createElement(
						"span",
						{ style: { marginLeft: "auto", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } },
						/* ★0.11.35（P3s）：全框架首帧即存在按钮行；数据未到时禁用（disabled + aria-disabled），只换文本/启用。 */
						btn(isLoading ? "…" : "刷新", load, isLoading || !data),
						/* ★0.11.55（P4n）：**一个**二合一列表切换（默认“展开” ⇒ 23 条；展开后“收起” ⇒ 3 条）。 */
						React.createElement("span", {
							className: "dsh-lbtn",
							"data-notice-q-toggle": "list",
							role: "button",
							title: listOpen ? "收起任务列表" : "展开任务列表",
							onClick: function (e) { try { e.stopPropagation(); } catch (e0) { /* 忽略 */ } toggleListOpen(); },
							style: { fontSize: 11, padding: "0 8px", lineHeight: "20px", borderRadius: 7, background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)", color: "var(--dsw-alias-label-primary, #eceff4)", cursor: "pointer", fontWeight: 600, fontFamily: "inherit", flex: "none" }
						}, listOpen ? "收起" : "展开"),
						actionMsg
							? React.createElement(
									"span",
									{ style: { color: "#4ed17e", fontSize: 11.5 } },
									actionMsg
								)
							: null
					)
				),
				React.createElement(
					"div",
					{
						/* ★0.11.30（P3n）：**去掉内层滚动**（P3m 实证：面板内 overflow-y:auto 滚动区高 120px、
						   内容 sh=10234，手指落在卡上滑动被内层吃掉 ⇒ 页面 Δtop=0）⇒ 不设 height/overflow-y，
						   卡高由内容自然决定，滚动统一交给页面；骨架亦为自然高度。 */
						"data-nb-q-scroll": "0"
					},
					// v0.11.5 fail-loud: 出现未声明状态 (服务端版本高于本面板) ⇒ 顶部黄字告警,
					//   绝不静默把未知状态当"排队中"展示; 告警行不计入任何计数。
					unknownCount > 0
						? React.createElement(
								"div",
								{ style: { display: "flex", gap: 6, alignItems: "flex-start", margin: "4px 6px 6px", padding: "5px 8px", borderRadius: 8, fontSize: 11.5, lineHeight: 1.55, color: "var(--dsh-st-warn-tx, #fbbf24)", background: "rgba(245,158,11,0.10)", border: "1px solid rgba(245,158,11,0.35)" } },
								"⚠",
								React.createElement("span", null, "有 " + unknownCount + " 个任务的状态本面板未适配（可能是服务端/面板版本不匹配）—— 它们不会被误派发，请核对版本后再操作。")
							)
						: null,
					/* ★0.11.30（P3n）：数据未就绪 ⇒ **3 行自然高度骨架**（不设固定高度、无内层滚动；
					   数据到达后高度变化尽量小，由 ROOM 诊断量化）。 */
					err
						? React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, color: "#f87171", fontSize: 12, margin: "4px 6px" } },
								"⚠ " + err,
								React.createElement("button", { className: "dsh-lbtn", onClick: function (e) { try { e.stopPropagation(); } catch (e0) { /* 忽略 */ } try { queueRetry(queueStoreSid()); } catch (eRT) { /* 忽略 */ } }, style: { fontSize: 11, padding: "0 8px", lineHeight: "20px", borderRadius: 7, background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)", color: "var(--dsw-alias-label-primary, #eceff4)", cursor: "pointer", fontFamily: "inherit" } }, "重试"))
						: !data
							? React.createElement(
									"div",
									/* ★0.11.36（P3t）：骨架只**填满剩余空间**（面板 flex:1），整卡高度由根容器 minHeight=419 保证。 */
									/* ★0.11.45（P4c）：可见占位行（3 行灰条 + 加载中…）；**自然高度**（行高与真实行一致 22px），
									   不再固定 320/419、不预留大块空白；数据到达替换内容允许 ≤40px 自然变化。 */
									{ "data-nb-q-skeleton": "1", style: { display: "flex", flexDirection: "column", gap: 10, padding: "6px 6px" } },
									[0, 1, 2].map(function (si) {
										/* ★0.11.31（P3o）：骨架可见化（主题自适应底色 + pulse + 加载中…）；
										   ★0.11.45（P4c）：**行高与真实队列行一致**（QUEUE_SKELETON_ROW_H=22），自然高度。 */
										return React.createElement("div", {
											key: "sk" + si,
											className: "dsh-qsk",
											style: { height: QUEUE_SKELETON_ROW_H, width: si === 2 ? "55%" : "100%", display: "flex", alignItems: "center", paddingLeft: 4 }
										}, si === 0 ? React.createElement("span", { className: "dsh-qsk-tx" }, "加载中…") : null);
									})
								)
							: ordered.length === 0
								? React.createElement("div", { style: { color: p.meta, fontSize: 12, margin: "4px 6px" } }, "(队列为空)")
								: ordered.map(function (t) {
									var isPending = t.status === "pending";
									var isQSend = qsOf(t); // v0.8.3: 已派发未执行, 可撤回取消
									/* ★0.11.30（P3n）：分页可见上限 —— 排队区 queueShown、历史区 histShown；
									   每次“再显示 20 条”递增（判据＝纯函数 nbQueueRowVisible，自检同源）。 */
									var inQueueRow = (isPending || isQSend);
									var rowOrder = inQueueRow ? ++queueSeen : ++histSeen;
									if (!nbQueueRowVisible(inQueueRow, rowOrder, inQueueRow ? queueShown : histShown)) return null;
									var kind = statusKind(t); // v0.11.5: 族判定 (active=可操作, 其余只读)
									var operable = isActive(t) || kind === "dispatched";
									var isOpen = expandedId === t.id && operable;									// v0.11.5: 历史区首行前插分隔线 (只插一次, 用闭包 flag 保证)
									var divider = (!operable && !historyHeaderDrawn)
										? (historyHeaderDrawn = true, React.createElement(
												"div",
												{ key: "g" + t.id, style: { display: "flex", alignItems: "center", gap: 8, margin: "8px 6px 4px", color: p.meta, fontSize: 11, fontWeight: 600, letterSpacing: 0.4 } },
												React.createElement("span", { style: { flex: "1 1 auto", height: 1, background: "rgba(255,255,255,0.10)" } }),
												React.createElement("span", null, "历史 · 已结束 (" + historyCount + ")"),
												React.createElement("span", { style: { flex: "1 1 auto", height: 1, background: "rgba(255,255,255,0.10)" } }),
												/* ★0.11.30（P3n）：历史区**分页** —— 默认 3 条，每次「再显示 20 条」；有展开则给「收起」。 */
												null
											))
										: null;
									var row = React.createElement(
										"div",
										{
											key: "r" + t.id,
											className: "dsh-qrow",
											onClick: operable ? function () { toggleTask(t.id); } : undefined,
											style: {
												display: "flex", alignItems: "center", gap: 8,
												padding: "5px 8px", borderRadius: 8, cursor: operable ? "pointer" : "default",
												userSelect: "none", fontSize: 12.5, whiteSpace: "nowrap",
												overflow: "hidden",
												background: isOpen ? "rgba(255,255,255,0.06)" : undefined,
												transition: "background .2s ease"
											}
										},
										statusTag(t),
										t.locked && isPending
											? React.createElement(
													"span",
													{ style: { flex: "none", fontSize: 10, fontWeight: 600, color: "var(--dsh-st-edit-tx)", background: "rgba(245,158,11,0.10)", border: "1px solid var(--dsh-st-edit-bd)", padding: "0 6px", lineHeight: "16px", borderRadius: 6, letterSpacing: 0.3 } },
													"✎ 编辑中"
												)
											: null,
										React.createElement(
											"span",
											{ style: { flex: "none", fontWeight: 700, color: isPending || isQSend ? p.accent : "var(--dsw-alias-label-secondary, #9aa3b2)", fontVariantNumeric: "tabular-nums" } },
											t.todo === true ? "待办" : "#" + t.id
										),
										React.createElement(
											"span",
											{ style: { minWidth: 0, flex: "1 1 auto", overflow: "hidden", textOverflow: "ellipsis", color: isPending || isQSend ? p.body : p.meta, textDecoration: isPending || isQSend ? "none" : "line-through", opacity: isPending || isQSend ? 1 : (kind === "error" ? 0.85 : 0.6) } },
											oneLine(t.content)
										),
										React.createElement(
											"span",
											{ style: { flex: "none", color: p.meta, fontSize: 11 } },
											t.whenText
										),
										React.createElement(
											"span",
											{ style: { flex: "none", width: 18, height: 18, borderRadius: 9, textAlign: "center", fontSize: 12, lineHeight: "18px", color: "var(--dsw-alias-label-secondary, #9aa3b2)", background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)" } },
											isOpen ? "▴" : "▾"
										)
									);
									/* ★0.11.26（P3k）：组装本行输出（分隔线 / 行 / 展开卡 / 排队区「显示全部」按钮）；键序不变。 */
									var outRows = [];
									if (divider) outRows.push(divider);
									outRows.push(row);
									if (isOpen) outRows.push(React.createElement(
											"div",
											{
												key: "c" + t.id,
												className: "dsh-qcard",
												style: { border: "1px solid " + p.border, borderRadius: 8, background: "var(--dsh-qcard-bg)", padding: "8px 10px", margin: "4px 0 6px" }
											},
											editingId === t.id
												? [
													React.createElement("textarea", {
														key: "ta",
														value: draftText,
														onChange: function (e) { setDraft(e.target.value); },
														rows: 3,
														style: {
															/* ★0.11.62（2026-12-02）：补 box-sizing:border-box —— 原 width:100% + padding:6/8 +
															   border 是 content-box ⇒ 文字框比 .dsh-qcard 内容区宽 18px（实测右越界 +7px），窄屏贴边/溢出。 */
															boxSizing: "border-box", width: "100%", maxWidth: "100%", minHeight: 60, fontSize: 12.5, fontFamily: "inherit", lineHeight: 1.5,
															color: "var(--dsw-alias-label-primary, #eceff4)", background: "var(--dsh-code-bg)",
															border: "1px solid " + p.border, borderRadius: 6, padding: "6px 8px", resize: "vertical"
														}
													})
												]
												: React.createElement(
														"div",
														{ style: { whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.65, fontSize: 13, color: isPending || isQSend ? p.body : p.meta } },
														t.content
													),
											React.createElement(
												"div",
												{ style: { color: p.meta, fontSize: 11.5, marginTop: 4 } },
												"入队 " + beijingTime(t.createdAt) + (t.todo === true ? " · 未设下发条件（待办）" : "") + (t.scheduledAt ? " · " + t.whenText : "") + (t.attachments && t.attachments.count > 0 ? " · 附件 " + t.attachments.count : "") + (t.sessionShort && t.sessionShort !== "未绑定" ? " · " + t.sessionShort : "") + (t.locked ? " · ✎ 编辑中 (保存/取消编辑后释放, 期间不可派发)" : "") + (isQSend ? " · 排队发送中 (已派发, 等待会话空闲执行)" : "")
											),
											isPending || isQSend
												? React.createElement(
														"div",
														{ style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.06)" } },
														editingId === t.id
															? [
																btn("保存", saveEdit, busyOp === "edit", "success"),
																btn("取消编辑", cancelEdit, false)
															]
															: isPending
																? [
																	btn("编辑", function () { startEdit(t); }, busyOp !== null),
																	btn("取消任务", function () { act("cancel", { id: t.id }, "任务 #" + t.id + " 已取消"); }, busyOp !== null, "danger"),
																	btn("立即派发", function () { act("runnow", { id: t.id }, "任务 #" + t.id + " 已派发"); }, busyOp !== null, "primary")
																]
																: [
																	React.createElement(
																		"span",
																		{ key: "qsn", style: { color: p.meta, fontSize: 11.5, marginRight: "auto", alignSelf: "center" } },
																		"已派发, 排队等待会话空闲执行 — 可撤回取消"
																	),
																	btn("取消任务", function () { act("cancel", { id: t.id }, "任务 #" + t.id + " 已取消 (已撤回排队消息)"); }, busyOp !== null, "danger")
																]
													)
												: null
										));
									/* ★0.11.55（P4n）：删除“再显示 20 条”分页入口（由面板二合一按钮接管展开/收起）。 */
									return outRows.length === 1 ? outRows[0] : outRows;
								})
				),
				React.createElement(
					"div",
					{ style: { marginTop: 6, color: p.meta, fontSize: 11.5 } },
					"兜底目标: " + (data && data.targetSessionShort && data.targetSessionShort !== "未绑定" ? data.targetSessionShort : "未设置")
				)
			);
		});

		/** 会话账本历史区默认显示条数 (超出折叠, 点「展开全部」显示全部) */
		var LEDGER_HISTORY_DEFAULT_SHOW = 3;

		/**
		 * 会话账本历史 (v0.6.0, kind=ledger 展开态渲染): 展开卡片时经 /cost-ledger RPC
		 * (dsh-cost-ledger, 零 token) 实时拉取共享账本 —— 任何一张旧卡片点开都与最新卡片
		 * 一致; RPC 不可用时回退横幅内嵌的静态快照 (标记"快照")。
		 * 每行: 回合 #t · MM-DD HH:mm · ¥合计 · +差值; 默认 3 条 + 展开全部 (超高滚动)。
		 */
		var LedgerHistory = React.memo(function LedgerHistory(props) {
			var p = props.p;
			var sessionId = props.sessionId;
			var initial = Array.isArray(props.history) ? props.history : [];
			var expandedState = React.useState(false);
			var expanded = expandedState[0];
			var setExpanded = expandedState[1];
			var dataState = React.useState(null);
			var liveData = dataState[0];
			var setLiveData = dataState[1];
			var liveState = React.useState(false);
			var isLive = liveState[0];
			var setLive = liveState[1];

			function load() {
				var conn = pluginCtx && pluginCtx.get ? pluginCtx.get("connection") : null;
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function" || !sessionId) return;
				ledgerRpc(rpc, { sessionId: sessionId }).then(function (result) {
					if (result && result.ok && result.value && Array.isArray(result.value.entries)) {
						setLiveData(result.value.entries);
						setLive(true);
					}
				}).catch(function () { /* 保留快照 */ });
			}

			React.useEffect(function () { load(); }, [sessionId]);

			var entries = liveData || initial;
			var count = liveData && liveData.count != null ? liveData.count : initial.length;
			var shown = expanded ? entries : entries.slice(0, LEDGER_HISTORY_DEFAULT_SHOW);
			var rows = shown.map(function (e, i) {
				return React.createElement(
					"div",
					{ key: i, style: { display: "flex", gap: 8, fontSize: 12, lineHeight: 1.75, fontVariantNumeric: "tabular-nums", color: "var(--dsw-alias-label-primary, #eceff4)" } },
					React.createElement("span", { style: { flex: "none", color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontWeight: 600, width: 52 } }, "回合 #" + e.t),
					React.createElement("span", { style: { flex: "none", color: "var(--dsw-alias-label-secondary, #9aa3b2)", width: 76 } }, (e.clock || e.at)),
					React.createElement("span", { style: { flex: 1, textAlign: "right", fontWeight: 600 } }, e.total),
					React.createElement("span", { style: { flex: "none", width: 64, textAlign: "right", color: "var(--dsw-alias-label-secondary, #9aa3b2)" } }, e.delta || "")
				);
			});
			return React.createElement(
				"div",
				{ style: { marginTop: 8, borderTop: "1px dashed rgba(20,184,166,0.25)", paddingTop: 6 } },
				React.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: 6, color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 11.5, fontWeight: 600, letterSpacing: 0.3, marginBottom: 3 } },
					React.createElement("span", null, "📒 历史纪录" + (isLive ? " · 实时" : "") + " · 共 " + count + " 次"),
					React.createElement(
						"button",
						{
							className: "dsh-lbtn",
							onClick: function (e) { e.stopPropagation(); setExpanded(!expanded); },
							style: {
								marginLeft: "auto", fontSize: 11, padding: "0 8px", lineHeight: "20px", borderRadius: 7,
								background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)",
								color: "var(--dsw-alias-label-primary, #eceff4)", cursor: "pointer", fontWeight: 600,
								fontFamily: "inherit", flex: "none", transition: "all .2s ease"
							}
						},
						expanded ? "收起" : "展开全部"
					)
				),
				React.createElement(
					"div",
					{ style: expanded && entries.length > 12 ? { maxHeight: 260, overflowY: "auto", scrollbarWidth: "thin" } : undefined },
					rows
				)
			);
		});

/** 主题色 (DeepSeek 蓝, 明/暗主题自适应) — 用于标识费用等关键数字 */
		var THEME_ACCENT = "var(--dsw-alias-state-business-primary, #4176e6)";

		// =====================================================================
		// v0.11.0 (期乙, 2026-09-06): 多 agent 树聚合 GUI — ledger「委托树」区 + costs 树形分组
		// 数据/口径: 设计 docs/任务记录/2026-09-05-cost多agent费用聚合-设计方案.md §3.3/§3.4/§4.1/§4.2
		//   - ledger 委托树: /cost-ledger RPC history { sessionId, includeDescendants:true } →
		//     subtree { count, ids, total, at, rows:[{sid,parentSid,depth,label,total}] } —
		//     **行级明细由服务端算好, 客户端零计算** (row.total=子桶最新 entry.total 账本口径);
		//     RPC 失败/无 subtree (旧服务端忽略 includeDescendants) → 区块不渲染 (优雅降级)。
		//   - costs 树分组: /sessions-cost 命令 payload sessions[] 每行附 treeGroup
		//     { parentSid?, childCount } + fullSid + windowTreeTotal (窗口内树合计, 服务端算);
		//     无 treeGroup → 平铺 (兼容旧服务端)。
		// 样式: 家族变量体系 (ledger 青绿 / costs 天蓝 / meta 附注), 「子 agent」徽标青绿深浅两态
		// (CSS 变量 --dsh-ct-*), 观感同 public/banner-styles.html 区块 6 A2 / 7 costsTree (已确认预览)。
		var ctMoney = function (n) {
			if (typeof n !== "number" || !isFinite(n)) n = 0;
			return "¥" + (Math.round(n * 100) / 100).toLocaleString("zh-CN");
		};
		/** 短 sid (与服务端同: session- 前缀取 [8,16), 否则取前 8 字符) */
		var ctShortSid = function (sid) {
			var s = String(sid || "");
			return s.indexOf("session-") === 0 ? s.slice(8, 16) : s.slice(0, 8);
		};
		/** 金额 × → 占整树百分比文本 (whole≤0 → "") */
		var ctPctText = function (part, whole) {
			if (!(whole > 0) || !(part > 0)) return "";
			return "占 " + Math.round((part / whole) * 100) + "%";
		};
		/** 树形行小按钮 (委托树/子树折叠标题右侧, 复用 .dsh-ct-toggle hover) */
		function ctPill(label, onClick) {
			return React.createElement(
				"span",
				{
					role: "button",
					title: label,
					onClick: onClick,
					className: "dsh-ct-toggle dsh-lbtn",
					style: {
						marginLeft: "auto", fontSize: 11, padding: "0 8px", lineHeight: "20px", borderRadius: 7, flex: "none",
						background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)",
						color: "var(--dsw-alias-label-primary, #eceff4)", cursor: "pointer", fontWeight: 600,
						fontFamily: "inherit", transition: "all .2s ease"
					}
				},
				label
			);
		}

		/**
		 * ledger 卡「委托树」区 (期乙 §4.1 + 预览 A2): 展开态内的可折叠委托树区 —
		 * 挂在历史区上方; 挂载即经 /cost-ledger RPC history { sessionId, includeDescendants:true }
		 * 实时拉取 (零 token), **有后代才渲染区块标题**, 点标题展开/收起; 行级明细 = 服务端
		 * subtree.rows (label/短sid/¥/占子树%/分支合计/孙行二级 dim「计入父行」), 客户端零计算。
		 * 降级: RPC 失败 / 无 subtree / rows 空 (旧服务端不识别 includeDescendants) → 返回 null 不渲染。
		 */
		/* ★`#A58`：对话内「降级」卡片 —— 结构化逐项（`#A58` 用户口径：堆在一起读不下去）
		   · 一行摘要：N 项降级 + 最高级别色（`data-compat-count`）
		   · 逐项一行：插件名 · 缺什么 · 一句话怎么办（等宽对齐，`data-compat-item="<id>"`）
		   · 超过 3 项默认折叠（首 3 项 + 「展开全部」）
		   判据（机械可读）：折叠态卡片高度 = 摘要 + 3 行；展开后每项独立一行；`data-compat-item` 计数 == 降级项数。 */
		var CompatItems = React.memo(function CompatItems(props) {
			var items = Array.isArray(props.items) ? props.items : [];
			var p = props.p || {};
			var openState = React.useState(false);
			var open = openState[0], setOpen = openState[1];
			if (items.length === 0) return null;
			var LIMIT = 3;
			var shown = open ? items : items.slice(0, LIMIT);
			var sevColor = items.some(function (i) { return (i.capState || i.state) === "BLOCKED"; }) ? "#f87171" : "#fbbf24";
			var mono = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
			var rowStyle = { display: "grid", gridTemplateColumns: "minmax(150px, 210px) 1fr auto", columnGap: 8, alignItems: "baseline", padding: "2px 0", fontFamily: mono, fontSize: 11.5, lineHeight: "17px" };
			return React.createElement(
				"div",
				{ "data-compat-items": String(items.length), style: { marginTop: 6 } },
				React.createElement(
					"div",
					{ "data-compat-count": String(items.length), style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginBottom: 4 } },
					React.createElement("span", { style: { width: 6, height: 6, borderRadius: 3, background: sevColor, flex: "none" } }),
					React.createElement("span", { style: { color: p.body || "#9aa3b2" } }, items.length + " 项降级"),
					React.createElement("span", { style: { color: "#6b7280", fontSize: 11 } }, "（逐项见下 · 详情见插件页「宿主适配层」适配状态段）")
				),
				shown.map(function (it, i) {
					return React.createElement(
						"div",
						{ key: it.id || i, "data-compat-item": it.id || ("item-" + i), style: rowStyle },
						React.createElement("span", { style: { color: p.title || "#e5e7eb", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: it.id }, it.id),
						React.createElement("span", { style: { color: p.body || "#9aa3b2", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: it.why }, "缺：" + ((it.missing || []).length ? (it.missing || []).join("、") : (it.why || "—"))),
						React.createElement("span", { style: { color: "#6b7280", whiteSpace: "nowrap" }, title: it.advice || "" }, "→ " + (it.advice || "见设置"))
					);
				}),
				items.length > LIMIT
					? React.createElement(
							"span",
							{
								role: "button",
								"data-compat-toggle": open ? "collapse" : "expand",
								onClick: function (e) { e.stopPropagation(); setOpen(!open); },
								style: { display: "inline-block", marginTop: 4, fontSize: 11.5, color: "#93c5fd", cursor: "pointer" }
							},
							open ? "收起" : "展开全部 " + items.length + " 项"
						)
					: null
			);
		});

		var LedgerTree = React.memo(function LedgerTree(props) {
			var p = props.p;
			var sessionId = props.sessionId;
			var openState = React.useState(false);
			var open = openState[0];
			var setOpen = openState[1];
			var dataState = React.useState(null); // null=加载中; { empty:true }=无子树/失败; { subtree, ownTotal }
			var data = dataState[0];
			var setData = dataState[1];

			function load() {
				var conn = pluginCtx && pluginCtx.get ? pluginCtx.get("connection") : null;
				var rpc = conn && conn.rpc;
				if (!rpc || typeof rpc.call !== "function" || !sessionId) return;
				ledgerRpc(rpc, { sessionId: sessionId, includeDescendants: true }).then(function (result) {
					if (!result || !result.ok || !result.value) { setData({ empty: true }); return; }
					var subtree = result.value.subtree;
					if (!subtree || !Array.isArray(subtree.rows) || subtree.rows.length === 0) { setData({ empty: true }); return; }
					var ownTotal = 0;
					var entries = Array.isArray(result.value.entries) ? result.value.entries : [];
					if (entries.length > 0) {
						var n = parseFloat(String(entries[0].total || "").replace(/[^0-9.]/g, ""));
						if (isFinite(n)) ownTotal = n;
					}
					setData({ subtree: subtree, ownTotal: ownTotal });
				}).catch(function () { setData({ empty: true }); });
			}
			React.useEffect(function () { load(); }, [sessionId]);

			if (!data || data.empty) return null; // 失败/无子树 → 区块不显示 (旧服务端兼容)
			var rows = data.subtree.rows;
			var byId = new Map();
			for (var i = 0; i < rows.length; i++) byId.set(rows[i].sid, rows[i]);
			var kidsOf = new Map();
			var roots = [];
			for (var j = 0; j < rows.length; j++) {
				var rj = rows[j];
				var par = rj.parentSid && byId.has(rj.parentSid) ? rj.parentSid : null;
				if (par) {
					var arr = kidsOf.get(par) || [];
					arr.push(rj);
					kidsOf.set(par, arr);
				} else roots.push(rj);
			}
			/** 分支合计 = 自身子桶 + 全部后代子桶 (账本口径, 每桶只计一次) */
			function branchTotal(node) {
				var s = typeof node.total === "number" ? node.total : 0;
				var kids = kidsOf.get(node.sid);
				if (kids) for (var k = 0; k < kids.length; k++) s += branchTotal(kids[k]);
				return s;
			}
			/** 展平树 (携带祖先 last 标记) → 树形线前缀 */
			function ctFlatten(nodes, pre, out) {
				nodes.forEach(function (n, idx) {
					var last = idx === nodes.length - 1;
					out.push({ n: n, last: last, pre: pre || [] });
					var kids = kidsOf.get(n.sid);
					if (kids && kids.length) ctFlatten(kids, (pre || []).concat([last]), out);
				});
				return out;
			}
			function ctGlyph(f) {
				var s = "";
				f.pre.forEach(function (l) { s += l ? "   " : "│  "; });
				s += f.last ? "└ " : "├ ";
				return s;
			}
			// 服务端 subtree.total (账本口径汇总, 摘要行 ¥b 用); 「占子树 %」分母 = **客户端 rows 合计** (Σ row.total, 需求③)
			var treeTotal = data.subtree.total;
			var rowsSum = 0;
			for (var si2 = 0; si2 < rows.length; si2++) rowsSum += typeof rows[si2].total === "number" ? rows[si2].total : 0;
			var flat = ctFlatten(roots, null, []);
			var sumAmt = data.ownTotal + (typeof treeTotal === "number" ? treeTotal : 0);
			var rowEls = flat.map(function (f, idx) {
				var n = f.n;
				var own = typeof n.total === "number" ? n.total : 0;
				var branch = branchTotal(n);
				var nested = !!n.parentSid && byId.has(n.parentSid); // 挂在其他行下 (孙级 dim)
				var kids = kidsOf.get(n.sid);
				var hasKids = !!kids && kids.length > 0;
				var short = ctShortSid(n.sid);
				var label = typeof n.label === "string" && n.label && n.label !== short ? n.label : null;
				var kids2 = [
					React.createElement("span", { key: "g", className: "dsh-ct-g" }, ctGlyph(f)),
					React.createElement("span", { key: "ag", className: "dsh-ct-ag" }, "子 agent")
				];
				if (label) kids2.push(React.createElement("span", { key: "lb", className: "dsh-ct-lb" }, label));
				else kids2.push(React.createElement("span", { key: "lb", className: "dsh-ct-lb" }, ""));
				kids2.push(React.createElement("span", { key: "sid", className: "dsh-ct-sid" }, short));
				var tag = null;
				if (hasKids) tag = "分支合计";
				else if (nested) tag = "孙 agent · 计入父行";
				if (tag) kids2.push(React.createElement("span", { key: "tag", className: "dsh-ct-tag" }, tag));
				kids2.push(React.createElement(
					"span",
					{ key: "amt", className: "dsh-ct-amt", style: nested ? { flex: "none", fontWeight: 600, color: "var(--dsw-alias-label-secondary, #9aa3b2)", opacity: 0.85 } : { flex: "none", fontWeight: 700, color: "var(--dsw-alias-label-primary, #eceff4)" } },
					nested ? ctMoney(own) : ctMoney(branch)
				));
				if (!nested) {
					var pct = ctPctText(branch, rowsSum); // 需求③: 分母 = 客户端 rows 合计 (服务端不算百分比)
					if (pct) kids2.push(React.createElement("span", { key: "pct", className: "dsh-ct-tag" }, "(" + pct + ")"));
				}
				return React.createElement("div", { key: idx, className: "dsh-ct-row" }, kids2);
			});
			var sumLine = React.createElement(
				"div",
				{ style: { fontSize: 12, lineHeight: 1.8, color: "var(--dsw-alias-label-primary, #eceff4)", fontVariantNumeric: "tabular-nums", marginBottom: 2 } },
				"本次委托树合计 ",
				React.createElement("span", { style: { color: p.accent, fontWeight: 700 } }, ctMoney(sumAmt)),
				"（自身 ",
				React.createElement("b", { style: { fontWeight: 600 } }, ctMoney(data.ownTotal)),
				" + " + roots.length + " 个子 agent ",
				React.createElement("b", { style: { fontWeight: 600 } }, ctMoney(treeTotal)),
				"）· 账本口径"
			);
			return React.createElement(
				"div",
				{ style: { marginTop: 8, borderTop: "1px dashed rgba(20,184,166,0.28)", paddingTop: 6 } },
				React.createElement(
					"div",
					{ style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", cursor: "pointer", userSelect: "none", marginBottom: 4 }, onClick: function () { setOpen(!open); } },
					React.createElement("span", null, "🌳"),
					React.createElement("span", { style: { fontSize: 11.5, fontWeight: 700, letterSpacing: 0.3, color: "var(--dsw-alias-label-primary, #eceff4)" } }, "委托树"),
					React.createElement("span", { style: { fontSize: 11, color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontWeight: 500 } }, "含 " + roots.length + " 个子 agent · 读时聚合（/cost-ledger history includeDescendants）"),
					ctPill(open ? "收起" : "展开", function (e) { if (e && e.stopPropagation) e.stopPropagation(); setOpen(!open); })
				),
				open ? React.createElement("div", null, sumLine, rowEls) : null
			);
		});

		/**
		 * costs 树形分组手风琴 (期乙 §4.2 + 预览 costsTree, v0.11.0): 数据 = 服务端 sessions[] 附
		 * treeGroup { parentSid?, childCount } + fullSid + windowTreeTotal (窗口内树合计, 服务端算,
		 * 每行只算自己不双计)。顶层行 = 窗口内无祖先的行; 行展开 = 自身高峰/低谷明细 + 自身合计 +
		 * 「子树」折叠块 (缩进子会话行: 子 agent 徽标 + 标题 + 短 sid + 金额, 子行可再展开自身明细,
		 * 递归支持孙行); 整卡手风琴语义保持 (同时只展开一条 openPath, 祖先行随子行保持展开)。
		 * 无窗口内嵌套的行集不会进入本组件 (SessionCostList 判定, 平铺兼容旧服务端)。
		 */
		var SessionTreeList = React.memo(function SessionTreeList(props) {
			var p = props.p;
			var sessions = Array.isArray(props.sessions) ? props.sessions : [];
			var openPathState = React.useState(null);
			var openPath = openPathState[0];
			var setOpenPath = openPathState[1];
			var subClosedState = React.useState(null);
			var subClosed = subClosedState[0];
			var setSubClosed = subClosedState[1];

			var byFull = new Map();
			for (var bi = 0; bi < sessions.length; bi++) if (sessions[bi].fullSid) byFull.set(sessions[bi].fullSid, bi);
			var kidsOf = new Map();
			var roots = [];
			for (var ci = 0; ci < sessions.length; ci++) {
				var sc = sessions[ci];
				var par = sc.treeGroup && sc.treeGroup.parentSid && byFull.has(sc.treeGroup.parentSid) ? sc.treeGroup.parentSid : null;
				if (par) {
					var arr = kidsOf.get(par) || [];
					arr.push(ci);
					kidsOf.set(par, arr);
				} else roots.push(ci);
			}
			var nodeTotal = function (c) { return typeof c.windowTreeTotal === "number" ? c.windowTreeTotal : NaN; };
			var tierBlock = function (t, keyPrefix) {
				if (!t || (!Array.isArray(t.rows) && !Array.isArray(t.lines))) return null;
				var _rows = t.rows || t.lines;
				if (_rows.length === 0) return null;
				return React.createElement(
					"div",
					{ key: keyPrefix + "tier", style: { marginTop: 4 } },
					React.createElement(
						"div",
						{ style: { color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 11, fontWeight: 700, letterSpacing: 0.3, marginBottom: 1 } },
						t.label + (t.costText ? " · " + t.costText : "")
					),
					_rows.map(function (ln, j) {
						return React.createElement(
							"div",
							{ key: j, style: { display: "flex", gap: 8, fontSize: 12, lineHeight: 1.7 } },
							React.createElement("span", { style: { color: "var(--dsw-alias-label-secondary, #9aa3b2)", flex: "none", minWidth: 76 } }, ln.k),
							React.createElement("span", { style: { flex: 1, fontVariantNumeric: "tabular-nums" } }, ln.v)
						);
					})
				);
			};
			/** 递归渲染一行 (顶层/子会话行通用): isChild=挂父下行 (带 子 agent 徽标) */
			function renderNode(idx, path, isChild) {
				var c = sessions[idx];
				var kids = kidsOf.get(c.fullSid) || [];
				var ownOpen = openPath === path;
				var onChain = ownOpen || (openPath && openPath.indexOf(path + ":") === 0);
				var hdr = [];
				if (isChild) hdr.push(React.createElement("span", { key: "ag", className: "dsh-ct-ag" }, "子 agent"));
				else if (kids.length > 0) hdr.push(React.createElement("span", { key: "ag", className: "dsh-ct-ag" }, "含 " + kids.length + " 个子 agent"));
				hdr.push(React.createElement(
					"span",
					{ key: "tt", style: { minWidth: 0, flex: "1 1 auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
					c.title
				));
				if (typeof c.sid === "string" && c.sid) hdr.push(React.createElement("span", { key: "sid", style: { flex: "none", color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 11.5 } }, "会话 " + c.sid));
				var amtNum = nodeTotal(c);
				var amtText = isFinite(amtNum) ? ctMoney(amtNum) : (c.costText || "¥—");
				hdr.push(React.createElement("span", { key: "amt", style: { flex: "none", color: p.accent, fontWeight: 700, fontVariantNumeric: "tabular-nums" } }, amtText));
				hdr.push(React.createElement("span", { key: "chev", style: { flex: "none", color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 12 } }, onChain ? "▾" : "▸"));

				var bodyKids = [];
				if (onChain) {
					bodyKids.push(tierBlock(c.peak, path + ":p"));
					bodyKids.push(tierBlock(c.off, path + ":o"));
					bodyKids.push(React.createElement(
						"div",
						{ key: "own", style: { marginTop: 5, fontSize: 12, fontWeight: 700, color: p.accent, fontVariantNumeric: "tabular-nums" } },
						"本会话合计 " + (c.costText || "¥—")
					));
					if (kids.length > 0) {
						var childSum = 0;
						for (var kc = 0; kc < kids.length; kc++) {
							var kn = nodeTotal(sessions[kids[kc]]);
							if (isFinite(kn)) childSum += kn;
						}
						var subOpen = subClosed !== path;
						bodyKids.push(React.createElement(
							"div",
							{ key: "subtree", style: { marginTop: 5, paddingLeft: 10, borderLeft: "2px solid rgba(14,165,233,0.28)" } },
							React.createElement(
								"div",
								{ style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11, fontWeight: 700, letterSpacing: 0.3, color: "var(--dsw-alias-label-secondary, #9aa3b2)", cursor: "pointer", userSelect: "none", margin: "5px 0 2px" }, onClick: function () { setSubClosed(subOpen ? path : null); } },
								React.createElement("span", null, "🌱"),
								React.createElement("span", { style: { color: "var(--dsw-alias-label-primary, #eceff4)" } }, "子树 · 子会话（窗口内 " + kids.length + " 个 · 树合计 +" + ctMoney(childSum) + "）"),
								ctPill(subOpen ? "收起" : "展开", function (e) { if (e && e.stopPropagation) e.stopPropagation(); setSubClosed(subOpen ? path : null); })
							),
							subOpen
								? React.createElement(
										"div",
										{ style: { display: "flex", flexDirection: "column", gap: 4, marginTop: 2 } },
										kids.map(function (kidx, k) { return renderNode(kidx, path + ":" + kidx, true); })
									)
								: null
						));
					}
				}
				return React.createElement(
					"div",
					{ key: path, className: "dsh-sc", style: { border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, background: "var(--dsh-sc-bg)", overflow: "hidden", flex: "none" } },
					React.createElement(
						"div",
						{
							className: "dsh-sch",
							role: "button",
							title: ownOpen ? "收起" : "展开",
							onClick: function () { setOpenPath(ownOpen ? null : path); },
							style: { display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", cursor: "pointer", userSelect: "none", fontSize: 12.5, fontWeight: 600, color: "var(--dsw-alias-label-primary, #eceff4)", transition: "background .2s ease" }
						},
						hdr
					),
					onChain
						? React.createElement(
								"div",
								{ style: { padding: "0 9px 7px", color: p.body, borderTop: "1px dashed rgba(255,255,255,0.1)" } },
								bodyKids
							)
						: null
				);
			}

			var rootEls = roots.map(function (idx) { return renderNode(idx, String(idx), false); });
			return React.createElement(
				"div",
				{ style: { marginTop: 6, maxHeight: 360, overflowY: "auto", scrollbarWidth: "thin", display: "flex", flexDirection: "column", gap: 4 } },
				rootEls
			);
		});

		/** 多会话费用明细 (kind=costs 展开态, v0.6.3): 手风琴卡片式 (状态机复用 QueuePanel
		 *  expandedId 模式: 同时只展开一个会话, 再点收起); 每会话展开显示高峰/低谷分组 +
		 *  每种类型一行 (输入/缓存命中/输出+推理, `token × 单价 = 金额`);
		 *  **不省略任何会话** (全量渲染), 列表超高时 maxHeight + overflowY auto 滚动
		 *  (同 LedgerHistory 滚动细节); 行标题 ellipsis 截断, 金额主题色。 */
		var SessionCostList = React.memo(function SessionCostList(props) {
			var p = props.p;
			var sessions = Array.isArray(props.sessions) ? props.sessions : [];
			var openState = React.useState(null);
			var expandedId = openState[0];
			var setExpandedId = openState[1];

			// v0.11.0 (期乙): 树形分组判定 — 存在 fullSid 且其 treeGroup.parentSid 指向窗口内另一行
			// → 走 SessionTreeList 树渲染; 否则平铺 (无分组字段/旧服务端 → 现行为不变)
			var treeMode = false;
			if (sessions.length > 0) {
				var fullMap = new Map();
				for (var fi = 0; fi < sessions.length; fi++) if (sessions[fi].fullSid) fullMap.set(sessions[fi].fullSid, true);
				for (var gj = 0; gj < sessions.length && !treeMode; gj++) {
					var gs = sessions[gj];
					if (gs.treeGroup && gs.treeGroup.parentSid && fullMap.has(gs.treeGroup.parentSid)) treeMode = true;
				}
			}
			if (treeMode) return React.createElement(SessionTreeList, { p: p, sessions: sessions });

			/** 手风琴: 点会话行展开该会话 (同时只展开一个); 再点收起 */
			function toggle(i) {
				setExpandedId(expandedId === i ? null : i);
			}

			var rows = sessions.map(function (s, i) {
				var open = expandedId === i;
				var tierBlock = function (t) {
					if (!t || (!Array.isArray(t.rows) && !Array.isArray(t.lines))) return null;
				var _rows = t.rows || t.lines;
				if (_rows.length === 0) return null;
					return React.createElement(
						"div",
						{ key: t.label, style: { marginTop: 4 } },
						React.createElement(
							"div",
							{ style: { color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 11, fontWeight: 700, letterSpacing: 0.3, marginBottom: 1 } },
							t.label + (t.costText ? " · " + t.costText : "")
						),
						_rows.map(function (ln, j) {
							return React.createElement(
								"div",
								{ key: j, style: { display: "flex", gap: 8, fontSize: 12, lineHeight: 1.7 } },
								React.createElement("span", { style: { color: "var(--dsw-alias-label-secondary, #9aa3b2)", flex: "none", minWidth: 76 } }, ln.k),
								React.createElement("span", { style: { flex: 1, fontVariantNumeric: "tabular-nums" } }, ln.v)
							);
						})
					);
				};
				return React.createElement(
					"div",
					{ key: i, className: "dsh-sc", style: { border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, background: "var(--dsh-sc-bg)", overflow: "hidden", flex: "none" } },
					React.createElement(
						"div",
						{
							className: "dsh-sch",
							role: "button",
							title: open ? "收起" : "展开",
							onClick: function () { toggle(i); },
							style: { display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", cursor: "pointer", userSelect: "none", fontSize: 12.5, fontWeight: 600, color: "var(--dsw-alias-label-primary, #eceff4)", transition: "background .2s ease" }
						},
						React.createElement("span", { style: { minWidth: 0, flex: "1 1 auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, s.title),
						s.peakCostText && s.offCostText
							? React.createElement("span", { style: { flex: "none", color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 11.5 } }, "高峰 " + s.peakCostText + " + 低谷 " + s.offCostText)
							: null,
						React.createElement("span", { style: { flex: "none", color: p.accent, fontWeight: 700, fontVariantNumeric: "tabular-nums" } }, s.costText),
						React.createElement("span", { style: { flex: "none", color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 12 } }, open ? "▾" : "▸")
					),
					open
						? React.createElement(
								"div",
								{ style: { padding: "0 9px 7px", color: p.body, borderTop: "1px dashed rgba(255,255,255,0.1)" } },
								tierBlock(s.peak),
								tierBlock(s.off),
								React.createElement(
									"div",
									{ style: { marginTop: 5, fontSize: 12, fontWeight: 700, color: p.accent, fontVariantNumeric: "tabular-nums" } },
									"合计 " + s.costText + (s.peakCostText && s.offCostText ? " = 高峰 " + s.peakCostText + " + 低谷 " + s.offCostText : "")
								)
							)
						: null
				);
			});

			return React.createElement(
				"div",
				{ style: { marginTop: 6, maxHeight: 360, overflowY: "auto", scrollbarWidth: "thin", display: "flex", flexDirection: "column", gap: 4 } },
				rows
			);
		});


		/** 折叠状态: 按横幅 context key 存模块级 Map (会话内跨重渲染保留, 不持久化到事件) */
		var collapseByKey = new Map();

		/** 横幅卡片 (家族同色同款: 图标 + 徽章 + 标题 + [统计格/键值行/明细] + 元信息 + 建议);
		 *  点击标题行折叠/展开 (折叠后只留一行: 图标+徽章+标题+关键值+箭头, 节约空间);
		 *  strong 统计格/折叠关键值用主题色标识 (费用等关键信息) */
		/* ---- obs3S7 段W-2b `(a)(b)`：**状态卡区块**（`kind` 分区渲染；`#A229` 五 F2） ---- */
		var SC_PART = { display: "flex", flexDirection: "column", gap: 2, padding: "2px 4px" };
		var SC_TITLE = { fontSize: 11, fontWeight: 600, opacity: 0.85 };
		var SC_LINE = { fontSize: 11, opacity: 0.7 };
		/** 值格式化：`null/undefined` ⇒ **如实 `n/a`**（不编造 0；`#C5` 只观测） */
		function scVal(v) { return v === null || v === undefined ? "n/a" : String(v); }
		function scJson(o) { try { return JSON.stringify(o); } catch (e) { return "{}"; } }
		/**
		 * ★ **`#A263` S4（判定式 = 用户已签）**：状态卡区块**"有没有问题"** ⇒ 决定是否可见。
		 *   有问题 = ① **会话级** `alert` 条数 > 0 ｜ ② `degrade`（`gate=DEGRADED`）｜ ③ 全局 `unplaced`（**窗口口径**，`#A263` S3）> 0
		 *   ｜ ④ 全局 `unknownRowTypes` > 0。
		 *   ★ **`kind:"session"`（会话级卡 / (ii) 类"无行"）不计入** —— 它是设计内的形态，不是"问题"。
		 *   本函数**纯判定**（与渲染分离 ⇒ 便于机械化判据）；可见性由调用方 `display` 控制（**DOM 一律保留**）。
		 */
		function scBlockProblem(list) {
			var alertN = 0, degraded = false, gUnplaced = 0, gUnknown = 0, gAnomN = 0, gProb = 0;
			for (var i = 0; i < list.length; i++) {
				var c = list[i];
				if (!c || typeof c !== "object") continue;
				var k = String(c.kind || "");
				if (k === "alert") {
					if (String(c.scope) === "global") {
						var gc = c.counts || {};
						if (Number(gc.unplaced) > 0) gUnplaced = Number(gc.unplaced);
						if (Number(gc.unknownRowTypes) > 0) gUnknown = Number(gc.unknownRowTypes);
						// ★ `T-E′` 后半（`#A60`）：**卡位异常 > 0 ⇒ 本块必须显示**（"存在异常才显示"的实现位）
						if (Number(gc.anomalyTotal) > 0) gAnomN = Number(gc.anomalyTotal);
						if (Number(gc.problemSessions) > 0) gProb = Number(gc.problemSessions);
					} else if (Array.isArray(c.items) && c.items.length > 0) alertN += 1;
				} else if (k === "degrade") degraded = true;
			}
			return (alertN > 0) || degraded || (gUnplaced > 0) || (gUnknown > 0) || (gAnomN > 0) || (gProb > 0);
		}
		/**
		 * ★ **`#A264` 全局行文案（用户已定，逐字）**：`⚠ 另有 N 个会话有问题：<短号8> 未定位X · <短号8> 未知Y`（最多 3 个 ＋ `…还有 N 个`）。
		 *   · `N` = **全局**"有问题会话"数（`gc.problemSessions`；`computeGlobalCounters` 为会话无关量 ⇒ 与"本会话"无关）；
		 *   · 逐条 = **短号 8** ＋ 非零项（`未定位X` ／ `未知Y`；两项都非零 ⇒ `未定位X/未知Y`）；
		 *   · `N > 3` ⇒ 尾缀 `…还有 (N-3) 个`；`N ≤ 0` ⇒ `✓ 无问题会话`（**不编造 0**：缺 `problemSessions` 键的老服务端同样落此分支）。
		 *   纯文本函数（不产生 DOM），锚点 `data-notice-obs-global-json` 由调用方保持原样。
		 */
		/**
		 * ★批16（`#78` 孤岛 `#6`「会话级卡张数」）：**会话级卡"张数"的唯一取数口**。
		 *   岛的两侧原本是 —— 服务端按 `index.sessionCards`（全史）逐条算，客户端调试面按
		 *   `placeState==="session"` 的**本窗口**键算 ⇒ **两个数**（全史 vs 窗口）。
		 *   统一口径（用户裁「以可渲染为准、服务端同批跟」）＝ **以服务端 `stateCards` 里 `kind:"session"`
		 *   那一条为准**（它由服务端 `buildIndex()` 用 `placeState==="session"` **同一判据**产出，
		 *   客户端**不再另算一遍**）：`张数 = Σ item.count`（＝ `index.sessionCards.length`）。
		 *   `list` 缺该条 ⇒ `0`（该组不渲染，`E35` 同口径）；返回 `-1` 表示"取不到"（调用方如实回退）。
		 */
		function scSessionCardCount(list) {
			try {
				if (!Array.isArray(list)) return -1;
				for (var i = 0; i < list.length; i++) {
					var c = list[i];
					if (!c || String(c.kind || "") !== "session") continue;
					// ① 首选 **分组行 `count` 之和**（＝ `index.sessionCards.length` 的确定性等价值；`cardId` 为
					//    `null` 的老条目不会被过滤掉）；② 分组行为空 ⇒ 退 `cardIds.length`。
					var its = Array.isArray(c.items) ? c.items : [];
					var n = 0;
					for (var j = 0; j < its.length; j++) n += (Number(its[j] && its[j].count) || 0);
					if (n > 0) return n;
					if (Array.isArray(c.cardIds)) return c.cardIds.length;
					return 0;
				}
				return 0;
			} catch (e) { return -1; }
		}
		function scGlobalText(gc) {
			var n = Number(gc && gc.problemSessions);
			var top = (gc && Array.isArray(gc.problemTop)) ? gc.problemTop : [];
			if (!Number.isFinite(n) || n <= 0) return "✓ 无问题会话";
			var parts = [];
			for (var i = 0; i < top.length && i < 3; i++) {
				var t = top[i] || {};
				var seg = [];
				if (Number(t.unplaced) > 0) seg.push("未定位" + Number(t.unplaced));
				if (Number(t.unknownRowTypes) > 0) seg.push("未知" + Number(t.unknownRowTypes));
				// A117：拒收原因点名（owner ×N: reason），每会话最多两条
				if (Array.isArray(t.rejected)) for (var ri = 0; ri < t.rejected.length && ri < 2; ri++) {
					var rr = t.rejected[ri] || {};
					if (rr.owner && Number(rr.count) > 0) seg.push(String(rr.owner) + " ×" + Number(rr.count) + ": " + String(rr.reason || "?"));
				}
				parts.push(String(t.sid || "") + (seg.length ? " " + seg.join("/") : ""));
			}
			// ★ `#A265` 件 B(b)：去「另有」（用户定稿）⇒ `⚠ N 个会话有问题：…`
			return "⚠ " + n + " 个会话有问题：" + parts.join(" · ") + (n > 3 ? "…还有 " + (n - 3) + " 个" : "");
		}
		/**
		 * **状态卡区块**（三类 kind **分区**：`alert` / `degrade` / `session`；**不得混装同一语义**）。
		 *   · 容器 = `data-notice-statecard-block`（与未定位区并列，**排在其后** ⇒ `#A229` 五 F4② 文档序）；
		 *   · 每类 `data-notice-statecard-kind` + `data-notice-statecard`（条数锚点）；
		 *   · `data-notice-obs-json` = 观测七项读数（**与写盘面同源** = ② counters ＋ ① rejected/RENDER）；
		 *   · `data-notice-statecard-global` = 全局聚合行（**开关 = `"global"`（默认）时进入 DOM**；★ `#A263` S4 起：
		 *     整块**只在"有问题"时可见**，清态 `display:none` 但**节点保留** ⇒ 锚点仍可被只读探针读到）。
		 *   **空 ⇒ 返回 null**（不占布局；老服务端 / 回退位 ⇒ 逐字同装前）。
		 */
		function stateCardBlockEl(list, tailArm, tailSeq) {
			try {
				var alertItems = [], degrade = null, sessionEl = null, globalEl = null;
				for (var i = 0; i < list.length; i++) {
					var c = list[i];
					if (!c || typeof c !== "object") continue;
					var k = String(c.kind || "");
					if (k === "alert") { if (String(c.scope) === "global") globalEl = c; else alertItems.push(c); }
					else if (k === "degrade") degrade = c;
					else if (k === "session") sessionEl = c;
				}
				var mk = React.createElement;
				var parts = [];
				var obs = degrade && degrade.counts ? degrade.counts : (alertItems.length && alertItems[0].counts ? alertItems[0].counts : null);
				// ★★ `T-E′` 后半（2026-09-21 obs3S7 `#A60`；**用户已裁 4 点**）：**卡位异常四类**上屏。
				//   用户裁定（逐字要点）：① **默认不显示、有异常才显示**｜② 文案**点名插件名**｜③ 保持在**每个会话的结尾、最显眼**、
				//   **全局只出一条**（别的会话有异常 ⇒ 当前会话也看得到 ⇒ 用 B 的**跨会话全局聚合**，**不按会话各出一条**）｜
				//   ④ 四类**分开展示**（`no-anchor`/`anchor-mismatch`/`rowless-unknown`/`pending-no-node`）。
				//   **不受 `dsh-notice-debug` 影响**（本块与 `noticeDebugOn()` 无关）；**不做处置入口**（档 b）；
				//   **预期类不计**（窗口外历史卡 ⇒ `pending`，PEND 行可隐藏，`台账 #34`）。
				// ★ `#A64` ⑤②（用户裁定口径）：**"用户可见那一行不得出现 `n/a`"** —— A 自己的 counters 在**渲染时可达**
				//   ⇒ **直接用本地值兜底**，不依赖服务端回读（端点/部署时点问题会让回读为 `null` ⇒ 旧写法渲染出 `n/a`）。
				var aView = (obs && obs.aCounters && typeof obs.aCounters === "object") ? obs.aCounters : null;
				if (!aView) {
					try { var _a2 = storeAlignAll(); aView = _a2 ? { pending: _a2.pending, pendingNoNode: _a2.pendingNoNode, slotIdHit: _a2.slotIdHit, newRulesPending: _a2.newRulesPending } : null; } catch (e2) { aView = null; }
				}
				var gAnom = globalEl && globalEl.counts ? globalEl.counts : null;
				if (gAnom && Number(gAnom.anomalyTotal) > 0) {
					// ★★ **`#A68` ②（批 2 件②，2026-09-21）**：**`pending-no-node` 已移出异常面**（预期类）⇒
					//   B 侧 `computeGlobalCounters().anomalies` 只出**三类** ⇒ 本表**同步删掉该项**（`qn > 0` 恒 false ⇒ 留着即死项）。
					//   **读数不丢**：`pendingNoNode` 仍走既有观测行（`A pendingNoNode=…`，见下方 `aView`）。
					var ANOM_LABEL = [["no-anchor", "找不到行落点"], ["anchor-mismatch", "声明的锚点查不到行"], ["rowless-unknown", "无行身份（B 判无行）"]];
					var anomLines = [];
					for (var qa = 0; qa < ANOM_LABEL.length; qa++) {
						var qn = Number(gAnom.anomalies ? gAnom.anomalies[ANOM_LABEL[qa][0]] : 0) || 0;
						if (qn > 0) anomLines.push(ANOM_LABEL[qa][1] + " " + qn + " 张 · " + ANOM_LABEL[qa][0]);
					}
					var anomSm = Array.isArray(gAnom.anomalySamples) ? gAnom.anomalySamples : [];
					parts.push(mk("div", {
						key: "anom", style: SC_PART, "data-notice-anomaly": "1",
						"data-notice-anomaly-resident": tailArm === "resident" ? "1" : "0",
						"data-notice-anomaly-json": scJson({ total: gAnom.anomalyTotal, anomalies: gAnom.anomalies, samples: anomSm })
					},
						mk("div", { style: SC_TITLE }, "⚠ 卡片落位异常 " + gAnom.anomalyTotal + " 项（跨会话聚合 · 全局一条）"),
						anomLines.map(function (x, xi) { return mk("div", { key: "an" + xi, style: SC_LINE }, x); }),
						anomSm.slice(0, 6).map(function (x2, xi2) {
							return mk("div", { key: "as" + xi2, style: SC_LINE }, "· " + scVal(x2.owner) + " · " + scVal(x2.family) + " · " + scVal(x2.cls));
						})
					));
				}
				// ★A95：**anchorLevel 四读数**（row/session/global/未声明）—— 排障读数，不冒充告警；
				//   ★ W10o 0.11.9：可见条件收紧为 **真异常 > 0 或 未声明 > 0**。原条件（`会话+全局>0 || anomalyTotal>0`）
				//   让"行 8398 · 会话 236 · 全局 6 · 未声明 0"这类**正常态锚定分布**恒显示（A95 永久可见口径作废，
				//   用户 2026-11-26 报告"还是有告警"）。会话/全局级按既有口径**不计异常**（`未声明`恒 0，emit 已拦）；
				//   **读数不丢**：`data-notice-anchorlevel-readout` / `data-notice-anchorlevel-json` 属性与取数一字不动，
				//   仅在正常态不进 DOM 文本（排障靠属性与设置面）。真异常时本块必出（与 ③ 告警块同条件）。
				if (gAnom) {
					var lvRow = Number(gAnom.levelRow) || 0;
					var lvSess = Number(gAnom.levelSession) || 0;
					var lvGlob = Number(gAnom.levelGlobal) || 0;
					var lvUnde = Number(gAnom.levelUndeclared) || 0;
					if (Number(gAnom.anomalyTotal) > 0 || lvUnde > 0) {
						parts.push(mk("div", {
							key: "anchorLevel", style: SC_PART, "data-notice-anchorlevel-readout": "1",
							"data-notice-anchorlevel-json": scJson({ row: lvRow, session: lvSess, global: lvGlob, undeclared: lvUnde })
						},
							mk("div", { style: SC_TITLE }, "卡锚定级别：行 " + lvRow + " · 会话 " + lvSess + " · 全局 " + lvGlob + " · 未声明 " + lvUnde),
							mk("div", { style: SC_LINE }, "未声明按行判定（无行即异常）；会话/全局级不计异常")
						));
					}
				}
				// ★ W10j 0.11.8：未定位分栏（历史遗留 vs 真异常；anomalyTotal 口径不变）
				//   ★ W10o 0.11.9：可见条件收紧为 **真异常 > 0**；只有历史遗留（正常态存量）时卡片区不出本行
				//   （历史存量读数仍在插件页本插件配置段 › 历史存量，#A320 口径不变）。真异常时两栏读数照旧同屏。
				//   ★ W10o 0.11.10：可见条件改 **`anomalyTotal > 0`**，且"真异常"数字改用 **`anomalyTotal`**（权威异常计数）。
				//   原条件用 `realUnplaced`，会把 `71f615dc` 这类 **global 级未定位卡**（按系统口径会话/全局级不计异常、
				//   `anomalyTotal=0`）在正常态渲染成"真异常 1 张"，被用户当成告警噪声。属性与 legacy/real 取数保留
				//   （JSON 追加 `anomalyTotal` 便于机读对撞）。真异常时本块仍必出，与 ③ 告警块同条件。
				if (gAnom) {
					var lvLegacyU = Number(gAnom.legacyUnplaced);
					var lvRealU = Number(gAnom.realUnplaced);
					var lvAnomU = Number(gAnom.anomalyTotal) || 0;
					var splitKnown = Number.isFinite(lvLegacyU) && Number.isFinite(lvRealU);
					if (splitKnown && lvAnomU > 0) {
						parts.push(mk("div", {
							key: "unplacedSplit", style: SC_PART, "data-notice-unplaced-split": "1",
							"data-notice-unplaced-split-json": scJson({ legacy: lvLegacyU, real: lvRealU, unplacedTotal: Number(gAnom.unplaced) || 0, anomalyTotal: lvAnomU })
						},
							mk("div", { style: SC_TITLE }, "未定位分栏：历史遗留 " + lvLegacyU + " 张（不参与异常判定） · 真异常 " + lvAnomU + " 张"),
							mk("div", { style: SC_LINE }, "历史遗留＝旧库合并/封闭清单卡，仅保留读数；真异常仍点名并计入问题会话")
						));
					}
				}
				// ★`#A320` ①（用户裁「放到设置里面显示吧」）：**历史存量行已从会话面移除**（不再占会话版面）
				//   ⇒ 改在「插件页本插件配置段 › **历史存量**」**独立卡**内显示（★批4b ①：`#A330` 前在「通知横幅」折叠开关卡里，
				//   用户裁「放在卡片折叠那里感觉怪怪的」⇒ 已独立成项；见 `legacyReadout()` / `LegacyCard` / `LegacySummary`）。
				//   负向判据：**会话 DOM 里 `[data-notice-legacy-historic]` 与那段文案必须不存在**。
				// ① 告警卡（生产者侧 / 写入类拒绝；**去重不掩盖**：合一条 + `×N`，而 ① 仍 N 条）
				for (var a = 0; a < alertItems.length; a++) {
					var its = Array.isArray(alertItems[a].items) ? alertItems[a].items : [];
					parts.push(mk("div", {
						key: "alert" + a, style: SC_PART,
						"data-notice-statecard-kind": "alert", "data-notice-statecard-scope": "session",
						"data-notice-statecard": String(its.length)
					},
						mk("div", { style: SC_TITLE }, "⚠ 告警 " + its.length + " 项（① 中同因各记一条，此处仅视觉合并）"),
						its.map(function (x, xi) {
							return mk("div", { key: "al" + a + "_" + xi, style: SC_LINE },
								scVal(x.owner) + " · " + scVal(x.reason) + (x.code ? " [" + String(x.code) + "]" : "") + " ×" + scVal(x.count) + (x.lastAt ? " · 末次 " + String(x.lastAt) : ""));
						})
					));
				}
				// ② 错误卡（消费者侧；`gate`/`reason` **与闸门同源**）
				if (degrade) {
					var dc = degrade.counts || {};
					parts.push(mk("div", {
						key: "degrade", style: SC_PART,
						"data-notice-statecard-kind": "degrade", "data-notice-statecard-gate": String(degrade.gate || ""),
						"data-notice-statecard": "1"
					},
						// ★ `#A264` 文案定稿（用户已定，逐字）；`gate`/`reason` 仍由**锚点** `data-notice-statecard-gate` 与下行数值承载
						mk("div", { style: SC_TITLE }, "⛔ 卡片渲染异常 · 有卡找不到行落点（只观测 · 不自动回滚）"),
						// ★批16（`#78` 孤岛 `#7`「降级行 ⇄ 汇总行」）：**本行与汇总卡那行取同一个数** ——
						//   `unplacedRenderable`（可渲染口径，服务端随 `RENDER` 落盘）优先；老服务端/无该键 ⇒
						//   如实回退 `unplaced`（对齐口径，**不编造 0**）。两行从此不可能再出现"8 / 9"并存。
						mk("div", { style: SC_LINE }, "unplaced=" + scVal(Number.isFinite(dc.unplacedRenderable) ? dc.unplacedRenderable : dc.unplaced) + " · mismatch=" + scVal(dc.mismatch))
					));
				}
				// ③ 会话级卡（(ii) 类"无行"；**不进行、不进未定位区**）
				if (sessionEl) {
					var sits = Array.isArray(sessionEl.items) ? sessionEl.items : [];
					// ★批16（`#78` 孤岛 `#6`）：**N ＝ 张数**（服务端 `index.sessionCards` 条数，见 `scSessionCardCount()`）；
					//   逐行仍按 `owner|kind|ctxKey` 分组并标 `×count` ⇒ N == Σ×count（可机械对撞，不再"项/张两套"）。
					var _scn = scSessionCardCount([sessionEl]);
					if (!Number.isFinite(_scn) || _scn < 0) _scn = sits.length;
					parts.push(mk("div", {
						key: "session", style: SC_PART,
						"data-notice-statecard-kind": "session", "data-notice-statecard": String(_scn)
					},
						mk("div", { style: SC_TITLE }, "🗂 会话级卡 " + _scn + " 张（无对应行 · 不占未定位计数）"),
						sits.map(function (x, xi) {
							return mk("div", { key: "se" + xi, style: SC_LINE },
								scVal(x.owner) + " · " + scVal(x.kind) + (x.ctxKey ? " · " + String(x.ctxKey) : "") + " ×" + scVal(x.count));
						})
					));
				}
				// 观测七项读数（**单一来源**；与写盘面逐项对撞的"上屏面"）
				if (obs) {
					parts.push(mk("div", {
						key: "obs", style: SC_LINE, "data-notice-obs": "1", "data-notice-obs-json": scJson(obs)
					},
						"观测 unplaced=" + scVal(obs.unplaced) + " mismatch=" + scVal(obs.mismatch) + " unknownRowTypes=" + scVal(obs.unknownRowTypes) +
						" dupHits=" + scVal(obs.dupHits) + " orphans=" + scVal(obs.orphans) + " notFound=" + scVal(obs.notFound) +
						" ownerRejected=" + scVal(obs.ownerRejected) + " writerLock=" + scVal(obs.writerLock) +
						" ｜ T11 cardsPanel=" + scVal(obs.cardsPanelLast) + " visible=" + scVal(obs.visibleLast) + " renderStale=" + scVal(obs.renderStale) +
						// ★ `T-E′` 前半：A 侧四计数 ＋ `rejectedByReason`（**只扩这一行的文本/JSON，不新增上屏行**）
						" ｜ A pending=" + scVal(aView && aView.pending) + " pendingNoNode=" + scVal(aView && aView.pendingNoNode) +
						" slotIdHit=" + scVal(aView && aView.slotIdHit) + " newRulesPending=" + scVal(aView && aView.newRulesPending) +
						" ｜ rejected=" + scJson(obs.rejectedByReason || {})));
				}
				// 全局聚合（**默认开**；开关 = `"session"` ⇒ 本行不渲染 ⇒ 判据 3 正控可判红）
				if (globalEl) {
					var gc = globalEl.counts || {};
					parts.push(mk("div", {
						key: "global", style: SC_LINE, "data-notice-statecard-global": "1",
						"data-notice-obs-global-json": scJson(gc)
					},
						scGlobalText(gc)));
				}
				if (!parts.length) return null;
				// ★ `#A263` S4：**只在"有问题"时可见**；清态 ⇒ `display:none`（**DOM 一律保留** ⇒ 锚点
				//   `data-notice-obs-json` / `data-notice-statecard-global` 不删、可继续被只读探针读到）。
				//   **判据 3 反写**（`#A263` 四）：旧口径"默认 `"global"` ⇒ 非出事会话也看得见累计条数"**作废**。
				//   `data-notice-statecard-shown` = 机械可读的判别位（`"1"`/`"0"`；不参与 §1.5 开关语义）。
				var shown = scBlockProblem(list);
				return mk("div", { style: { display: shown ? "flex" : "none", flexDirection: "column", gap: 6 }, "data-notice-statecard-block": "1", "data-notice-statecard-shown": shown ? "1" : "0", "data-notice-tail": String(tailArm || "none"), "data-notice-resident": tailArm === "resident" ? "1" : "0", "data-notice-tail-seq": tailSeq === null || tailSeq === undefined ? "" : String(tailSeq) }, parts);
			} catch (e) { return null; }
		}
	/* ═══════════════════════════════════════════════════════════════════════════
	   notice-scroll 甲1（2026-10-11；用户逐字「可以按照推荐的来」；规格件 §2／§2.1）
	   —— **卡栈不占滚动高度**（锚节点 `height:0`）＋ **相对锚点向上浮出**
	      （`position:absolute; left:0; right:0; bottom:100%`）＋ **常驻留白带**
	      ＋ **折叠合成卡**（告警优先／层叠露边／点击展开／折叠态 ≤96px；命令·费用族豁免）
	   禁项（硬，违反即停）：不写宿主滚动容器／不写宿主 DOM 属性／**不新增任何监听**
	      （**尤其不监听宿主滚动** —— 展开态＝「融入内容流、不主动收起」，靠自身 state 与锚点文档序即可）。
	   开关（**自有** `localStorage`，须纳入回退阶梯＝状态复位）：`dsh-notice-reserve`
	      = 缺省/`"static"`（静态 116px）｜`"dynamic"`（**VM P6 实验档**：带值随卡数/档位变化，无卡 ⇒ 收窄为 0）
	   ═══════════════════════════════════════════════════════════════════════════ */
	var NS_FOLD_CAP = 96;          /* 折叠合成卡上限（用户 2026-10-11 裁定「统一压 ≤96px」） */
	var NS_LAYER_OFF = 5;          /* 层叠露边（每张 5px；用户「Windows 多窗口层叠」观感） */
	var NS_CMD_KINDS = { cost: 1, balance: 1, costs: 1 };    /* 命令·费用族（用户逐字「那个也折叠进去会比较怪异」）⇒ 不参与合成 */
	var NS_ALERT_KINDS = { error: 1, alert: 1, degrade: 1 };  /* 告警族（合成卡默认展示；真机告警 kind 全集见收口件「未核」） */
	function nsNoFold(ent) {
		try {
			if (!ent || typeof ent !== "object") return false;
			if (nsFormOf(ent) === "bubble") return true;   /* ★2026-10-14 口径：**迷你气泡行恒不折叠、始终显示** */
			if (typeof ent.commandId === "string" && ent.commandId) return true;   /* 老豁免（命令族）**逐字不动**（用户裁"保持 2026-10-11"） */
			return !!NS_CMD_KINDS[String(ent.kind || "")];
		} catch (e) { return false; }
	}
	function nsPriOf(x) {
		try {
			// ★A110：数据自声明优先；入参可为条目或旧 kind 字符串
			if (x && typeof x === "object") {
				var p = x.priority;
				if (typeof p === "number" && p >= 0 && p <= 3) return p;
				return nsPriOf(String(x.kind || ""));
			}
			var k = String(x || "");
			return NS_ALERT_KINDS[k] ? 0 : (k === "status" ? 1 : (k === "notify" || k === "compat" ? 2 : 3));
		} catch (e) { return 3; }
	}
	/** ★A110：能否进折叠族（true=可折叠）；缺字段回落旧 nsNoFold 规则（旧卡兼容）。 */
	function nsFoldable(ent) {
		try {
			if (ent && typeof ent.foldable === "boolean") return ent.foldable;
			if (!ent || typeof ent !== "object") return false;
			return !nsNoFold(ent);
		} catch (e) { return false; }
	}
	/** 117 defaultCollapsed 渲染契约（2026-12-28，0.14.0）：卡片初始折叠态由数据自声明 `defaultCollapsed` 决定；
	 *  缺省（旧卡）回落旧 kind 规则（ledger/costs 默认折叠）；`foldable` 仍只表示折叠族资格，二者正交。
	 *  纯函数（不读宿主/不写状态），供离线探针 probes/dsh04-compat-test.mjs 同源提取。 */
	function nbInitialCollapsed(banner, kind) {
		try {
			if (banner && typeof banner.defaultCollapsed === "boolean") return banner.defaultCollapsed;
			return kind === "ledger" || kind === "costs";
		} catch (e) { return false; }
	}
	/** ★A110：家族（图标/徽章/色板/历史色）；缺字段回落 kind。 */
	function nsFamOf(ent) {
		try {
			var f = String((ent && ent.family) || "");
			if (f) return f;
			return String((ent && ent.kind) || "");
		} catch (e) { return "notify"; }
	}
	var NS_ITEM_FACE = { borderRadius: 8, border: "1px solid var(--dsh-glass-bd, rgba(255,255,255,.08))", background: "var(--dsh-glass-bg, rgba(255,255,255,.06))", padding: "2px 6px" };   /* ★修1后半：展开态"每条目一张可见卡"的卡面 */
	var NS_COUNT_SIGN = { alignSelf: "flex-start", fontSize: 11, lineHeight: "18px", padding: "0 6px", borderRadius: 8, color: "var(--dsw-alias-label-tertiary, #9aa3b2)", background: "var(--dsh-glass-bg, rgba(255,255,255,.06))", border: "1px solid var(--dsh-glass-bd, rgba(255,255,255,.08))" };   /* ★修1前半：计数签（折叠态） */
	/* ═══ ★修件（2026-10-13；用户逐字裁定见 `docs/协作任务/notice-scroll/确认卡.md` §一 修1／修3／修4）═══
	   下面几个**纯函数**是本批全部"判定类"改动的**唯一落点**：只吃入参、不读宿主、不写任何状态、绝不 throw
	   ⇒ 离线判据脚本按**真源同源字符**直取执行（`log/notice-scroll/2026-10-13-修件-判据.mjs`），
	   并与**改前件**（`log/notice-scroll/snapshots/修件-PRE/`）逐条做负控对撞。
	   ═══════════════════════════════════════════════════════════════════════════════════════════ */
	/** ★★**形式区分口径**（**用户 2026-10-14 逐字**：「**只有迷你气泡行才豁免折叠 始终显示 且计算的时候
	 *  不能算作卡片 我们所说的卡片都是横幅样式的 这两个口径在代码层面就要钉死**」）——
	 *  `nsFormOf(ent)` 是「**气泡 vs 卡片**」的**唯一出处**：返回 `"bubble"`（迷你气泡行，＝ `:3926` 那条
	 *  `dsh-status` 22px 无边框裸行）或 `"card"`（**横幅样式卡片**，即 `dsh-banner`）。
	 *  ⚠️ **严禁在别处再写一遍气泡判定**（如 `kind === "status"`）：将来新增迷你行 kind ⇒ **只改本函数这一处**
	 *  （`ENV §四` 读到即维护），**并同批补判据**。判据 ④ 机械看住：定义恰 **1** 处、被引用 **≥2** 处。 */
	function nsFormOf(ent) {
		try {
			// ★A97：**数据自声明优先**（`form` 来自 banner-kit 常量），老卡无该字段 ⇒ 回落既有 kind 规则（存量兼容，非写入侧默认值）
			var f = String((ent && ent.form) || "");
			if (f === "bubble" || f === "card") return f;
			return (String((ent && ent.kind) || "") === "status") ? "bubble" : "card";
		} catch (e) { return "card"; }
	}
	/** ★「**非条目**」三类**显式排除**（防将来被误当条目混进折叠族／卡片计数）：
	 *  ① **合成卡容器**（`NoticeMergedCard` 渲染的容器本体，锚点 `[data-notice-merged]`）＝**折叠表示本身**，非条目；
	 *  ② **状态卡区块**（锚点 `[data-notice-statecard-block]` / `data-notice-statecard-*`，`storeStateCards()` 产出）＝**汇总/观测区块、纯文本行、非卡面**；
	 *  ③ **辅助行**（PEND `[data-notice-pending]`／未定位 `[data-notice-unplaced]`／降级 `[data-notice-degrade]`）＝提示行。
	 *  ⇒ 三者**不进折叠族、不进卡片计数**；本谓词挡在 `nsFoldPlan` 最前（React 元素／非条目形状一律 `false`）。 */
	function nsIsCardEntry(ent) {
		try {
			if (!ent || typeof ent !== "object" || Array.isArray(ent)) return false;
			if (ent.$$typeof || ent.__nsNonEntry) return false;
			return typeof ent.kind === "string" && !!ent.kind;   /* 条目面必带 kind（store 条目形状） */
		} catch (e) { return false; }
	}
	/** ★修1前半：**折叠态"代表卡"选取**（纯函数）。规则：
	 *  ① 折叠族内含**告警族**（`NS_ALERT_KINDS`）⇒ 露**告警**（同族取最新，＝旧 `:3343` 的"优先级最小者"语义）；
	 *  ② 否则露**第一张"有真卡面"的条目**（按条目序，**跳过 `status` 迷你行**）；
	 *  ③ 全族皆气泡行（`nsFormOf === "bubble"` ⇒ 按口径**本就不进折叠族**，此支只作极端兜底）⇒ 回落"优先级最小者"（**不强造假卡面**）。
	 *  ⚠️ 旧实现（`hi` ＝ 全族优先级最小者）**正是"账本卡被藏、只露那条迷你行"**的成因
	 *  （`log/notice-scroll/2026-10-13-段1b-D3幽灵卡核查.md` §②）。 */
	function nsRepOf(ents) {
		try {
			var list = (ents && ents.length) ? ents : [], i, best = null;
			for (i = 0; i < list.length; i++) {
				if (nsPriOf(list[i]) !== 0) continue;
				if (!best || nsPriOf(list[i]) <= nsPriOf(best)) best = list[i];
			}
			if (best) return best;
			for (i = 0; i < list.length; i++) { if (nsFormOf(list[i]) === "card") return list[i]; }   /* ★2026-10-14：气泡判定统一走 `nsFormOf`（单一出处） */
			best = list.length ? list[0] : null;
			for (i = 1; i < list.length; i++) { if (nsPriOf(list[i]) <= nsPriOf(best)) best = list[i]; }
			return best;
		} catch (e) { return null; }
	}
	/** ★修3：**合并判定与"尾锚资格"解耦**（纯函数）—— 旧实现 `isUniverseTail && stack.length >= 2`
	 *  ⇒ **非尾栈永不合并**（与修2(a) 同根：补滚也只在尾锚触发）。现**只看条目集合**：
	 *  · `nsNoFold`（命令·费用族：`cost`/`balance`/`costs`/带 `commandId`）不参与合成 ⇒ 各自完整渲染；
	 *  · **可折叠族 ≥ 2 张**才合成（⇒ **单条目永不合成**，"单卡＝全展"裁定不变）。 */
	function nsFoldPlan(stack) {
		var fold = [], keep = [], i, ent;
		try {
			for (i = 0; i < (stack ? stack.length : 0); i++) {
				ent = stack[i];
				if (!nsIsCardEntry(ent)) continue;              /* ★非条目三类（容器/状态区块/辅助行）⇒ 既不进族也不计数 */
				(!nsFoldable(ent) ? keep : fold).push(ent);        /* ★气泡行（`nsNoFold` 恒 true）⇒ 进 `keep`：不进折叠族、不计卡片数 */
			}
		} catch (e) { return { fold: [], keep: (stack || []), merged: false }; }
		return { fold: fold, keep: keep, merged: fold.length >= 2 };
	}
	/** ★修4②：**内层子卡 key 不得随条目下标漂移** —— 用**条目稳定身份**
	 *  （`cardId` > `ctxKey` > `source|kind|turn|at` 组合）；**下标不再参与主身份**。
	 *  ⇒ 条目增删/换序后已有卡的 key 不变 ⇒ 内层 `collapseByKey`（`:3663` 读／`:3806` 写）态不漂移
	 *  （段1b §D4-3 登记的代码级事实）。 */
	function nsEntryKeyOf(ent) {
		try {
			if (!ent || typeof ent !== "object") return "";
			if (typeof ent.cardId === "string" && ent.cardId) return "c|" + ent.cardId;
			if (typeof ent.ctxKey === "string" && ent.ctxKey) return "k|" + String(ent.kind || "") + "|" + ent.ctxKey;
			return "s|" + String(ent.source || "") + "|" + String(ent.kind || "") + "|" + String(ent.turn == null ? "-" : ent.turn) + "|" + String(ent.at == null ? "-" : ent.at);
		} catch (e) { return ""; }
	}
	/** 同栈内 key 列表（**仅在"同身份重复"时**追加 `~n` 去重后缀；正常条目逐字原样）。 */
	function nsEntryKeysOf(ents) {
		var out = [], seen = {}, i, k, n;
		for (i = 0; i < (ents ? ents.length : 0); i++) {
			k = nsEntryKeyOf(ents[i]); if (!k) k = "i";
			n = (seen[k] === undefined) ? 0 : seen[k]; seen[k] = n + 1;
			out.push(n === 0 ? k : (k + "~" + n));
		}
		return out;
	}
	/** ★修4①：**折叠态 `expanded` 提到"不随载体卸载"的位置** —— 旧实现用组件内 `React.useState(false)`
	 *  （唯一改写点 `:3362`），而载体（`[data-notice-merged]`）在 `nsMerged=null`（族条目不足／锚点变动）
	 *  时**消失 ⇒ 组件卸载 ⇒ 状态丢失** ⇒ 观感"点开一段时间后折不起来"（段1b §D4）。现改为**模块级 Map**
	 *  （与内层卡 `collapseByKey` **同机制**：模块态 ＋ 本地 tick 触发重渲染）：
	 *  · key = `sessionId#锚点seq`（**跨会话不共享**）；· **不落 localStorage**（强刷即复位 ⇒ 回退阶梯
	 *  "状态复位"口径仍成立；本件**不新增** localStorage 键）。 */
	var nsFoldExpandedMap = {};
	function nsFoldStateKey(sessionId, seq) { try { return String(sessionId == null ? "" : sessionId) + "#" + String(seq == null ? "" : seq); } catch (e) { return ""; } }
	function nsFoldExpandedGet(k) { try { return nsFoldExpandedMap[String(k)] === true; } catch (e) { return false; } }
	function nsFoldExpandedSet(k, v) { try { nsFoldExpandedMap[String(k)] = !!v; } catch (e) { /* 忽略 */ } }
	/* ★notice-scroll 步 2（2026-10-11；用户签字）——**浮层/留白带已删**，贴底跟随由**中间件补滚**承担：
	   0.11.65 起插件侧只保留 card-mount / card-grow 两个申报来源；"是否补"全由中间件按真实 slack 判定
	   （host-compat 0.1.11），本件不再维护闸门/时间窗/预过滤常数。`hostScroll` 取不到 ⇒ 只丢补滚、
	   卡片照常渲染（`ENV §一.6②`：如实降级、禁 legacy 直连兜底；不新增 localStorage 键）。 */
	var nsSeamLog = [];
	function nsSeamService() { try { var c = pluginCtx; return (c && c.get) ? (c.get("hostScroll", false) || null) : null; } catch (e) { return null; } }
	/* ★0.11.65：申报口只剩 nbRequestFollow（卡挂载/卡高增长）；原 tail-grow 与 selfSend 判定随
	   "只补卡片那一小段"口径一并删除，nsSeamState 不再报 gateMs。 */
	/** 只读自证面（VM 场/J 判据用；**不写宿主、不写 localStorage**） */
	function nsSeamState() { try { var svc = nsSeamService(); return { hasService: !!svc, shapeOk: nsSeamShapeOk(svc), mode: "card-exact-bottom", steadyMs: NS_SEAM_STEADY_MS, ticks: nsSeamRep.ticks, lastTickAt: nsSeamRep.lastTickAt, lastReported: nsSeamRep.last, log: nsSeamLog.slice(-40) }; } catch (e) { return { hasService: false, mode: "card-exact-bottom", log: [] }; } }
	try { if (typeof window !== "undefined" && (function () { try { return String(localStorage.getItem("dsh-host-scroll-debug") || "") === "1"; } catch (e) { return false; } })()) window.__nsSeam = nsSeamState; } catch (e) { /* 忽略 */ }   /* ★调试面默认关闭（2026-10-13 #A577 ③） */
	/* ★`#A581` ①（路线 1 · **应用侧自报**；2026-10-13）：把**客户端面服务** `hostScroll` 的**取用结果**回传给本插件 host 半
	   ⇒ host 半写**自有分片**（§4.10）⇒ `buildStatus().plugins[notice-banner].state` 与面板**如实**反映"补滚停用"
	   （`ENV §一.6②` 禁"报 OK 而功能坏"）。**零新增直连宿主接触点**：走**既有** `/host-compat` 路由的**自有**端点
	   `notice/seam-state`（`compatBus` 通用端点注册；**中间件零改动**）。
	   ★加载顺序无保证（契约 RD-81：外壳对全部插件条目 `Promise.all` 并发 `create`）⇒ **不得"一见没有就报缺失"**
	   （会**假红**：host-compat 的 client 半可能尚未装配）⇒ 按 `[0,500,1500,3000]ms` 复探，**窗口耗尽仍无**才判缺失；
	   拿到过 ⇒ 立即报 `ok` 并停止复探；**值不变不重复上报**；发送失败（端点尚未注册）按 `[2000,4000]ms` 重发 2 次。
	   绝不 throw、绝不写宿主/localStorage。 */
	var NS_SEAM_PROBE_DELAYS = [0, 500, 1500, 3000];   /* 启动早期复探（覆盖 host-compat 半的装配窗口） */
	var NS_SEAM_STEADY_MS = 5000;                      /* ★F4：窗口后**常驻**复探（不粘滞；成本＝每 5s 几次属性读） */
	var NS_SEAM_SEND_RETRY_MS = [2000, 4000];
	var nsSeamRep = { last: null, step: 0, sendTries: 0, hostMiss: 0, ticks: 0, lastTickAt: 0 };   /* ★`#A584` ③：ticks/lastTickAt ＝ **复探成本读数**（只进调试面） */
	/** ★F4（2026-10-13 `#A583` ②）：**服务形状校验** —— 只有「`toBottom` 是函数」才算服务可用
	 *  ⇒ `{}` 之类**假服务不得被判 OK**（原实现 `if (svc)` 一名为真即报 ok ＝ 假绿）。 */
	function nsSeamShapeOk(svc) {
		/* ★`#A586` ③：**形状校验补 `read`** —— `read()` 是中间件**挂监听的唯一入口** ⇒ 只有 `toBottom` 的假服务
		   同样**不得**被判 ok（否则"补滚可调、监听没挂"＝ 假绿）。 */
		try { return !!(svc && typeof svc.toBottom === "function" && typeof svc.read === "function"); } catch (e) { return false; }
	}
	/** ★`#A586` ②：**两级语义** —— ① **服务在位**（本半真拿到 `provide` 且形状合）② **宿主面在位**
	 *  （中间件 `available()`：有滚动容器且**无挂载错误**）。两级**各自**给 `reason`；**任一不满足 ⇒ 判缺失**。
	 *  `host` 级沿用"连续两拍"去抖（**同毫秒边界**：同一毫秒内两拍**仍计两拍** —— 判定只看**拍数**不看时间差）。 */
	function nsSeamLevels(svc) {
		if (!nsSeamShapeOk(svc)) {
			var why = !svc ? "service-missing" : (!(svc && typeof svc.toBottom === "function") ? "bad-shape:toBottom" : "bad-shape:read");
			return { service: "missing", host: "unknown", reason: why, ok: false };
		}
		var host = { ok: true, reason: null };
		try {
			if (typeof svc.available === "function") {
				var r = svc.available();
				if (r && r.ok === true) nsSeamRep.hostMiss = 0;
				else if (nsSeamRep.hostMiss++ >= 2) host = { ok: false, reason: String((r && r.reason) || "unavailable") };
			}
		} catch (e) { /* 探测抛错 ⇒ 不据此判红（下一拍再试） */ }
		return { service: "ok", host: host.ok ? "ok" : "missing", reason: host.ok ? null : host.reason, ok: host.ok };
	}
	/** ★F1（2026-10-13 `#A583` ①）：**尾锚无内容也必须挂监听** —— `read()` 是中间件挂监听的**唯一**入口，
	 *  本函数**不依赖**"卡片有没有内容"（与已删除的尾锚 grew 判定彻底解耦）。 */
	function nsSeamAttach() {
		try {
			var svc = nsSeamService();
			if (!nsSeamShapeOk(svc)) return false;
			if (typeof svc.read === "function") svc.read();
			return true;
		} catch (e) { return false; }
	}
	function nsSeamSend(state, reason, levels) {
		try {
			compatRpc("notice/seam-state", { state: state, reason: reason || "", service: (levels && levels.service) || null, host: (levels && levels.host) || null }).then(function (r) {
				if (r && r.ok === true && r.value && r.value.seam === state) return;
				if (nsSeamRep.sendTries < NS_SEAM_SEND_RETRY_MS.length) {
					var d = NS_SEAM_SEND_RETRY_MS[nsSeamRep.sendTries++];
					setTimeout(function () { nsSeamSend(state, reason, levels); }, d);
				}
			}, function () { /* 传输失败：由下一拍复探再报 */ });
		} catch (e) { /* 上报绝不影响渲染 */ }
	}
	/** 契约 r8：当前页面是否已有待滚卡（自有节点）。无卡且无滚动容器 ⇒ idle（非降级）；有卡而宿主面缺失才是真缺失。 */
	function nsHasCards() {
		try { return !!(typeof document !== "undefined" && document.querySelector && document.querySelector("[data-notice-banner]")); } catch (e) { return false; }
	}
	function nsSeamTick() {
		try { nsSeamRep.ticks += 1; nsSeamRep.lastTickAt = Date.now(); } catch (eT) { /* 计数失败不影响主流程 */ }
		try {
			var svc = nsSeamService();
			var lv = nsSeamLevels(svc);
			if (lv.ok) {
				var rr = null;
				try { rr = nsSeamAttach(); } catch (e0) { rr = null; }
				/* ★`#A586` ④：`read()` 如实反映挂载失败 ⇒ 消费方**照实降级**（禁"报 OK 而功能坏"） */
				if (rr === false) lv = { service: "ok", host: "missing", reason: "attach-error", ok: false };
				else if (typeof svc.read === "function") {
					try { var r2 = svc.read(); if (r2 && r2.ok === false) lv = { service: "ok", host: "missing", reason: String(r2.reason || "read-failed"), ok: false }; } catch (e3) { lv = { service: "ok", host: "missing", reason: "read-threw", ok: false }; }
				}
			}
			if (lv.ok) {
				if (nsSeamRep.last !== "ok") { nsSeamRep.last = "ok"; nsSeamSend("ok", "", lv); }
			} else if (nsSeamRep.step >= NS_SEAM_PROBE_DELAYS.length) {
				var idle = (lv.service === "ok" && lv.host === "missing" && lv.reason === "no-scroll-host" && !nsHasCards());
				if (idle) {
					if (nsSeamRep.last !== "idle") { nsSeamRep.last = "idle"; nsSeamSend("idle", "no-scroll-host", lv); }
				} else {
					var why = (lv.service === "missing" && (lv.reason === "service-missing" || lv.reason === "bad-shape:toBottom" || lv.reason === "bad-shape:read"))
						? (lv.reason === "service-missing" ? "hostScroll 客户端面服务未提供（复探窗口耗尽）" : ("hostScroll 服务形状不符（" + lv.reason.replace("bad-shape:", "缺 ") + " 函数）"))
						: ("hostScroll 宿主面不可用（" + String(lv.reason || "unknown") + "）");
					if (nsSeamRep.last !== "missing") { nsSeamRep.last = "missing"; nsSeamSend("missing", why, lv); }
				}
			}
		} catch (e) { /* 忽略 */ }
		/* 下一拍：早期窗口走 `NS_SEAM_PROBE_DELAYS`；窗口后**常驻** `NS_SEAM_STEADY_MS`
		   ⇒ ★F4：**服务迟到仍能转 `OK`**、服务消失也能转回 `missing`（**不粘滞**）。 */
		try {
			setTimeout(nsSeamTick, (nsSeamRep.step < NS_SEAM_PROBE_DELAYS.length) ? NS_SEAM_PROBE_DELAYS[nsSeamRep.step++] : NS_SEAM_STEADY_MS);
		} catch (e) { /* 忽略 */ }
	}
	try { setTimeout(nsSeamTick, 0); } catch (e) { /* 忽略 */ }
	/** 折叠合成卡：把可折叠族的 ≥2 张合成为 1 张（告警优先；N−1 条层叠露边；点击展开全部）。
	 *  ★展开态 ＝ **不主动收起**（用户逐字「遮挡后 如果我滚动的话 应该是融入 不是这种直接收回」）
	 *    ⇒ 只靠自身 `useState`；**不监听任何宿主事件**（`ENV §一.7①` 风险归零）。 */
	function NoticeMergedCard(props) {
		/* ★修4①：**状态化**（模块级 Map ＋ 本地 tick），不再用会随卸载丢失的组件内 `useState`。 */
		var st = React.useState(0), setTick = st[1];
		var stateKey = String((props && props.stateKey) || "");
		var expanded = nsFoldExpandedGet(stateKey);
		var ents = (props && props.ents) || [], i;
		var hi = nsRepOf(ents);   /* ★修1前半：代表卡 ＝ 告警优先，否则**第一张"有真卡面"的条目**（跳过 status 迷你行） */
		var ikeys = nsEntryKeysOf(ents);   /* ★修4②：内层子卡 key ＝ 条目**稳定身份**（不含下标） */
		var edges = [];
		if (!expanded) for (i = ents.length - 1; i >= 1; i--) {
			edges.push(React.createElement("div", {
				key: "edge" + i, className: "dsh-merged-edge", "data-merged-edge": String(i),
				style: { height: NS_LAYER_OFF, flex: "none", borderRadius: "6px 6px 0 0", background: "var(--dsh-glass-bg, rgba(255,255,255,.06))",
					border: "1px solid var(--dsh-glass-bd, rgba(255,255,255,.08))", borderBottom: "none", marginLeft: i * 3, marginRight: i * 3, opacity: 0.9 }
			}));
		}
		/* ★`#A31` 步2：**可插内层渲染器**（历史卡复用本组件，不再重造折叠）——
		   缺省 `renderItem`（缺省＝现状）⇒ 逐字走 `NoticeBannerView`；**传了才换内层**。
		   这样"折叠态 ≤96px／层叠露边／计数签／点击展开/收起／模块级折叠态"**一律复用同一实现**。 */
		var mkDefault = function (ent, key, cap) {
			var el = React.createElement(NoticeBannerView, { key: key, node: { key: String((props && props.nodeKey) || "") + "#" + key, id: props && props.nodeId, kind: "notice-banner", data: ent }, t: props && props.t });
			if (cap) return React.createElement("div", { className: "dsh-merged-hi", "data-merged-hi": String((ent && ent.kind) || ""), style: { maxHeight: NS_FOLD_CAP, overflow: "hidden" } }, el);
			/* ★修1后半：展开态**每条目一张可见卡** —— 迷你行（`kind:"status"`）也获得卡面容器
			   ⇒ 不再出现"多出一条不可识别（无边框裸行）"的观感；`data-merged-item` 提供一一对应的机械锚点。 */
			return React.createElement("div", { className: "dsh-merged-item", "data-merged-item": key, "data-merged-item-kind": String((ent && ent.kind) || ""), style: NS_ITEM_FACE }, el);
		};
		var mk = (props && typeof props.renderItem === "function") ? props.renderItem : mkDefault;
		var body = expanded
			? ents.map(function (ent, idx) { return mk(ent, ikeys[idx] || ("m" + idx), false); })
			: mk(hi, "hi", true);
		/* ★修1前半：折叠态**必须带计数签**（口径＝该锚点 store 侧**可折叠族条目数** `ents.length`；
		   `data-fold-count` 属性不变，计数签为其**可见面**）。 */
		var countSign = expanded ? null : React.createElement("span", {
			className: "dsh-merged-count", "data-merged-count-badge": "1", "data-merged-count": String(ents.length),
			style: NS_COUNT_SIGN
		}, "共 " + ents.length + " 张 · 点击展开");
		return React.createElement("div", {
			/* ★计数口径（2026-10-14 钉死）：`props.ents` **恒为折叠族**（`nsPlan.fold`）⇒ 气泡行与命令卡**均不计入**；
		   `data-fold-count`（本容器）与 `data-merged-count`（计数签）**同源于 `ents.length`**。 */
		"data-notice-merged": "1", "data-fold-count": String(ents.length), "data-fold-state": expanded ? "expand" : "fold",
			"data-fold-key": stateKey,
			title: expanded ? "点击收起" : (ents.length + " 张通知卡 · 点击展开"),
			onClick: function () { nsFoldExpandedSet(stateKey, !expanded); setTick(function (v) { return v + 1; }); },
			style: { display: "flex", flexDirection: "column", cursor: "pointer" }
		}, edges, body, countSign);
	}
	/* ═══ 0.11.64（2026-12-02，scroll 收敛）：**底部补滚权撤回中间件 hostScroll（契约 §4.11）** ────────────
	   历史：0.11.23（P3e）起本插件自建了整套"底部浮层留白 + 卡底补滚"（overlay 扫描、spacer、mount/RO/复检、
	   近底阈值、用户意图窗、直接写 scrollTop）；而 0.11.19 之前的设计是「浮层/留白带已删、贴底交中间件」。
	   两套并存后，0.11.24 抬阈值、0.11.29 加 2s 意图窗、0.11.63 再加 away 态，均属在插件里重建中间件已有的
	   intentBottom（用户离底持续态 / 惯性突发合并 / selfSend）。⇒ 本版退役自建补滚的写滚动/意图/复检部分，
	   插件侧只保留两块：
	   A. **声明式底部空间**（overlay 扫描 + 流末 spacer + 卡底可滚空间）——只维护自有 spacer，**不写 scrollTop、
	      不听用户输入**，让卡片永远能被手动滚到输入区/快捷条上方；
	   B. **唯一申报口** nbRequestFollow(reason)：卡挂载 / 卡高度增长 / 取数落地 / 尾锚增长后 rAF×2 合并一次，
	      调 hostScroll.toBottom({source,intentGateMs:800,selfSend})；**滚不滚由中间件 intentBottom 决定**
	      （用户上滑离开底部后持久 false，只有用户自己滚回底部或自己发消息才恢复）——插件不再自建判据。
	   服务缺失 ⇒ 只丢补滚、卡片照常渲染（ENV §一.6②：禁 legacy 直连兜底；面板「滚动补滚：停用」既有口径）。
	   回滚：localStorage `dsh-notice-bottom-reveal="0"` 关补滚；`dsh-notice-bottom-spacing="1"` 可再开旧间距。 */
	var NB_BOTTOM_SPACING_KEY = "dsh-notice-bottom-spacing";   /* 缺省关（0.11.23 起由 spacer 承担）；"1"=开旧间距 */
	var NB_BOTTOM_REVEAL_KEY = "dsh-notice-bottom-reveal";     /* 缺省/其它=开；"0"=关（补滚回滚位） */
	var NB_BOTTOM_DIAG = { spacingOn: false, revealOn: true, measures: 0, overlayTop: null, overlaySrc: null, overlayH: null, nativePad: null, spacerH: 0, overlayFallback: 0, scrollBottom: null, overlapPx: 0, appliedPx: 0, composerH: 0, overlapNudge: 0, ancestorClip: null,
		overlapCleared: 0, overlapStackSkip: 0, overlapHiddenSkip: 0, overlapSaneSkip: 0,
		/* 0.11.64 收敛后：补滚只经中间件（申报/发送/合并/跳过/服务缺失 + 末次中间件回执） */
		followReq: 0, followSent: 0, followMerged: 0, followSkipped: 0, seamMissing: 0, lastFollowAt: 0, lastReason: null, lastNudge: null, lastSeam: null, lastCardId: null, roomNeeded: null, roomSpacerH: 0, nudges: 0 };
	try { if (typeof window !== "undefined") window.__DSH_NOTICE_BOTTOM__ = NB_BOTTOM_DIAG; } catch (eNB0) { /* 无 window ⇒ 只留模块态 */ }
	var NB_FOLLOW_PENDING = false;   /* rAF×2 合并窗口：同一帧多次申报只发一次 toBottom */
	var NB_CARD_HEIGHT = {};         /* 卡键 → 上次高度（RO 只在"增长"时申报，收缩不补） */
	var NB_SCAN_STEP = 4;            /* elementFromPoint 扫描步长（px） */
	var NB_SCAN_MAX = 360;           /* 扫描上限（px）：覆盖三层浮层约 200px + 余量 */
	var NB_SPACER_EL = null;         /* 底部滚出空间 spacer（流末，data-notice-bottom-spacer） */
	var NB_SPACER_FLOW = null;       /* spacer 所在内容流容器（缓存引用，失联即重找） */
	var NB_SPACER_OBS = null;        /* ResizeObserver：滚动容器 + 内容流 + 已发现浮层 */
	var NB_SPACER_CANDS = [];        /* 已发现遮挡层元素（≤6；RO 观察用） */
	var NB_SPACER_WIN = null;        /* window resize 监听（无 ResizeObserver 时兜底） */
	var NB_CARD_MOUNTED = 0;         /* 交互卡挂载计数：归零 ⇒ 移除 spacer */
	var NB_LAST_CARD_EL = null;      /* 最近一张交互卡根元素（遥测/ancestorClip 用） */	var NB_LAST_CARD_EL = null;      /* 最近一张交互卡根元素（遥测/ancestorClip 用） */
	/** 开关读取：`"0"` ⇒ 假、`"1"` ⇒ 真、其余 ⇒ 缺省（缺省值由调用方给；缺省语义＝回滚位口径）。 */
	function nbSwitchOn(key, dflt) {
		try { var v = window.localStorage ? window.localStorage.getItem(key) : null; if (v === "0") return false; if (v === "1") return true; } catch (e) { /* 忽略：无 localStorage ⇒ 用缺省 */ }
		return dflt;
	}
	/** 0.11.64：滚动容器**只读几何**解析 —— 从自有卡节点向上找"确实可滚"的祖先（不查宿主
	 *  `data-conversation-scroll` 属性；与中间件 hsScroller 同口径）。滚动**写/意图判断**一律走中间件，
	 *  本函数只服务 spacer 与遮挡几何量取。 */
	function nbScrollEl() {
		try {
			if (typeof document === "undefined" || !document.querySelector) return null;
			var n = null;
			try { n = document.querySelector("[data-notice-banner]"); } catch (eS) { n = null; }
			if (!n) n = NB_LAST_CARD_EL || null;
			while (n && n.nodeType === 1) {
				var st = getComputedStyle(n);
				if (/(auto|scroll)/.test(String(st.overflowY)) && (n.scrollHeight - n.clientHeight) > 1) return n;
				n = n.parentElement;
			}
			return null;
		} catch (e) { return null; }
	}
	function nbRevealOn() { try { NB_BOTTOM_DIAG.revealOn = nbSwitchOn(NB_BOTTOM_REVEAL_KEY, true); } catch (e) { NB_BOTTOM_DIAG.revealOn = true; } return NB_BOTTOM_DIAG.revealOn; }
	/** 老口径（保留作扫描失败时的抢救量取）：composer 输入卡 / qi-strip 顶。 */
	function nbOverlayDom() {
		var out = { top: null, h: 0, src: null, fallback: false };
		try {
			var vh = (typeof window !== "undefined" && window.innerHeight) ? Number(window.innerHeight) : 0;
			var tops = [], srcs = [];
			var add = function (elm, name) {
				try {
					if (!elm || typeof elm.getBoundingClientRect !== "function") return;
					if (elm.getClientRects && elm.getClientRects().length === 0) return;
					var r = elm.getBoundingClientRect();
					if (!r || !(r.height > 0) || !(r.top > 0)) return;
					if (vh > 0 && r.top >= vh) return;
					tops.push(r.top); srcs.push(name);
				} catch (e) { /* 忽略单个元素 */ }
			};
			try { add(document.querySelector('[data-composer-card="true"]'), "composer"); } catch (e1) { /* 忽略 */ }
			try {
				var qs = document.querySelector(".dsh-qi-strip");
				if (!qs) { var ql = document.querySelectorAll('[class*="qi-strip"]'); qs = (ql && ql.length) ? ql[0] : null; }
				add(qs, "qi-strip");
			} catch (e2) { /* 忽略 */ }
			var sc = nbScrollEl();
			var scR = sc ? sc.getBoundingClientRect() : null;
			var contBottom = (scR && isFinite(scR.bottom)) ? Number(scR.bottom) : null;
			if (tops.length) {
				var top = Math.min.apply(null, tops);
				if (contBottom !== null && contBottom < top) top = contBottom;
				out.top = Math.max(0, Math.round(top) - 8);
				out.h = (contBottom !== null) ? Math.max(0, Math.round(contBottom) - out.top) : 0;
				out.src = srcs.join(",");
			}
		} catch (e) { /* 量取失败 ⇒ top=null */ }
		return out;
	}
	/** A 面：**elementFromPoint 扫描底部浮层**（任务条/快捷条/输入框/键盘等任意浮层）。
	 *  从滚动容器 rect.bottom−1 向上每 4px 采样（上限 360px）：命中容器外元素或容器自身（其下无内容）
	 *  ⇒ 视为遮挡层继续上移；首个命中滚动容器内容流内元素处 ⇒ overlayTop=y+1、overlayH=容器底−overlayTop。
	 *  超限未命中 ⇒ src=fallback（回退值由 nbOverlayMeasure 决定）。 */
	function nbScanOverlay() {
		var out = { top: null, h: 0, src: null, fallback: false, hits: 0, scrollBottom: null };
		try {
			var sc = nbScrollEl();
			var scR = sc ? sc.getBoundingClientRect() : null;
			if (!scR || !(scR.height > 0)) return out;
			out.scrollBottom = Math.round(scR.bottom);
			if (typeof document.elementFromPoint !== "function") return out;
			var x = Math.round(scR.left + scR.width / 2);
			var yStart = Math.floor(scR.bottom - 1);
			var yLimit = Math.max(Math.round(scR.top) + 1, Math.round(scR.bottom) - NB_SCAN_MAX);
			var found = null;
			for (var y = yStart; y >= yLimit; y -= NB_SCAN_STEP) {
				var el = null;
				try { el = document.elementFromPoint(x, y); } catch (e0) { el = null; }
				out.hits += 1;
				if (!el) continue;
				if (el === sc || !sc.contains(el)) {
					if (el !== sc) nbSpacerRemember(el);   /* 记为浮层候选（供 RO 重算） */
					continue;                              /* 遮挡层 ⇒ 继续上移 */
				}
				found = y;
				break;                                     /* 首个内容流内元素 ⇒ 可见区下边界 */
			}
			if (found !== null) {
				out.top = found + 1;
				out.h = Math.max(0, Math.round(scR.bottom) - out.top);
				out.src = "scan";
			} else {
				out.fallback = true;
				out.src = "fallback";
			}
		} catch (e) { /* 扫描失败 ⇒ 上游回退 */ }
		return out;
	}
	/** 内容可视底量取：扫描优先；扫描超限未命中 ⇒ 老 DOM 口径抢救（src=fallback-dom）⇒ 最后回退容器底。 */
	function nbOverlayMeasure() {
		var s = nbScanOverlay();
		s.mode = "scan";
		if (s.top != null) return s;
		var d = nbOverlayDom();
		d.mode = "scan";
		if (d.top != null) { d.fallback = true; d.src = "fallback-dom"; return d; }
		var sc = nbScrollEl();
		var scR = sc ? sc.getBoundingClientRect() : null;
		s.top = scR ? Math.round(scR.bottom) : null;
		s.h = 0;
		return s;
	}
	/** 内容可视底 = overlayTop（扫描值）。顺带维护 spacer、写诊断。取不到滚动容器 ⇒ null。 */
	function nbVisibleBottom(sc) {
		try {
			var el = sc || nbScrollEl();
			var scR = el ? el.getBoundingClientRect() : null;
			var m = nbOverlayMeasure();
			NB_BOTTOM_DIAG.overlayTop = m.top;
			NB_BOTTOM_DIAG.overlaySrc = m.src;
			NB_BOTTOM_DIAG.overlayH = (m.h == null ? null : Math.round(m.h));
			if (m.top == null) { NB_BOTTOM_DIAG.overlayFallback += 1; return scR ? Math.round(scR.bottom) : null; }
			if (m.fallback) NB_BOTTOM_DIAG.overlayFallback += 1;
			if (scR && m.top > scR.bottom) return Math.round(scR.bottom);
			return m.top;
		} catch (e) { return null; }
	}
	/** 内容流容器：优先"卡片祖先中 sc 的直接子元素"，否则 sc 首个元素子节点，否则 sc 自身。 */
	function nbSpacerFlowEl(sc) {
		try {
			if (NB_SPACER_FLOW && sc && sc.contains(NB_SPACER_FLOW)) return NB_SPACER_FLOW;
			if (!sc) return null;
			var card = null;
			try { card = sc.querySelector("[data-notice-banner]"); } catch (e0) { card = null; }
			var node = card;
			while (node && node.parentElement && node.parentElement !== sc) node = node.parentElement;
			if (node && node.parentElement === sc) { NB_SPACER_FLOW = node; return node; }
			var first = sc.firstElementChild;
			if (first) { NB_SPACER_FLOW = first; return first; }
			NB_SPACER_FLOW = sc;
			return sc;
		} catch (e) { return null; }
	}
	/** 读取现有底部留白（nativePad）：优先内容流 computed padding-bottom，退而滚动容器自身。 */
	function nbNativePad(sc, flow) {
		try {
			var v = null;
			if (flow && typeof window !== "undefined" && window.getComputedStyle) v = window.getComputedStyle(flow).paddingBottom;
			if (!v && sc && window.getComputedStyle) v = window.getComputedStyle(sc).paddingBottom;
			var n = parseFloat(String(v || "").replace("px", ""));
			if (isFinite(n)) return Math.max(0, Math.round(n));
		} catch (e) { /* 忽略 */ }
		return 0;
	}
	function nbSpacerRemember(el) {
		try {
			if (!el || el === NB_SPACER_EL) return;
			for (var i = 0; i < NB_SPACER_CANDS.length; i++) if (NB_SPACER_CANDS[i] === el) return;
			if (NB_SPACER_CANDS.length >= 6) return;
			NB_SPACER_CANDS.push(el);
		} catch (e) { /* 忽略 */ }
	}
	/** B 面：按扫描结果维护"底部滚出空间" spacer（流末、pointer-events none、只加一个）。 */
	function nbSpacerApply(m) {
		try {
			var sc = nbScrollEl();
			if (!sc) { nbSpacerRemove(); return; }
			var flow = nbSpacerFlowEl(sc);
			var nativePad = nbNativePad(sc, flow);
			NB_BOTTOM_DIAG.nativePad = nativePad;
			var overlayH = (m && !m.fallback && typeof m.h === "number") ? Math.round(m.h) : 0;
			var need = Math.max(0, Math.min(400, overlayH - nativePad + 16));
			if (!NB_SPACER_EL) {
				try {
					NB_SPACER_EL = document.createElement("div");
					NB_SPACER_EL.setAttribute("data-notice-bottom-spacer", "1");
					var st = NB_SPACER_EL.style;
					st.display = "block"; st.width = "100%"; st.margin = "0"; st.padding = "0"; st.border = "0"; st.background = "transparent"; st.pointerEvents = "none"; st.flex = "0 0 auto";
				} catch (e0) { NB_SPACER_EL = null; return; }
			}
			if (need > 0) {
				if (NB_SPACER_EL.style.height !== need + "px") NB_SPACER_EL.style.height = need + "px";
				NB_SPACER_EL.setAttribute("data-notice-bottom-spacer", String(need));
				if (flow && NB_SPACER_EL.parentElement !== flow) {
					try { flow.appendChild(NB_SPACER_EL); } catch (e1) { return; }
				}
				NB_BOTTOM_DIAG.spacerH = need;
				nbSpacerEnsureObs(sc, flow);
			} else {
				NB_BOTTOM_DIAG.spacerH = 0;
				try { if (NB_SPACER_EL.parentElement) NB_SPACER_EL.parentElement.removeChild(NB_SPACER_EL); } catch (e2) { /* 忽略 */ }
			}
		} catch (e) { /* spacer 维护失败绝不影响渲染 */ }
	}
	function nbSpacerEnsureObs(sc, flow) {
		try {
			if (typeof window === "undefined" || typeof window.ResizeObserver !== "function" || !sc) return;
			if (!NB_SPACER_OBS) {
				NB_SPACER_OBS = new window.ResizeObserver(function () { nbSpacerRefresh(); });
			}
			var targets = [sc];
			if (flow && flow !== sc) targets.push(flow);
			for (var i = 0; i < NB_SPACER_CANDS.length; i++) targets.push(NB_SPACER_CANDS[i]);
			for (var j = 0; j < targets.length; j++) {
				try { NB_SPACER_OBS.observe(targets[j]); } catch (e0) { /* 忽略单个 */ }
			}
			if (!NB_SPACER_WIN && typeof window.addEventListener === "function") {
				NB_SPACER_WIN = function () { nbSpacerRefresh(); };
				window.addEventListener("resize", NB_SPACER_WIN);
			}
		} catch (e) { /* 忽略 */ }
	}
	/** 重算一次（RO/窗口 resize 回调；不触发卡片滚动，只维护 spacer）。 */
	function nbSpacerRefresh() {
		try {
			if (!nbScrollEl()) { nbSpacerRemove(); return; }
			var m = nbScanOverlay();
			NB_BOTTOM_DIAG.overlayTop = m.top;
			NB_BOTTOM_DIAG.overlaySrc = m.src;
			NB_BOTTOM_DIAG.overlayH = (m.h == null ? null : Math.round(m.h));
			nbSpacerApply(m);
			nbSpacerEnsureObs(nbScrollEl(), nbSpacerFlowEl(nbScrollEl()));
		} catch (e) { /* 忽略 */ }
	}
	/* ★0.11.65（2026-12-03）：**唯一补滚申报口** —— 只由"卡挂载/卡长高"触发（见下两函数），rAF×2 合并一次；
	   是否补、补不补由中间件按"上一次滚动后的真实 slack ≤1px"判定（读者不在底 ⇒ did:false，不重试、无时间窗）。 */
	function nbRequestFollow(reason) {
		try {
			var why = String(reason || "follow");
			NB_BOTTOM_DIAG.followReq += 1;
			NB_BOTTOM_DIAG.lastReason = why;
			if (!nbRevealOn()) { NB_BOTTOM_DIAG.followSkipped += 1; return; }
			var svc = (typeof nsSeamService === "function") ? nsSeamService() : null;
			if (!svc || typeof svc.toBottom !== "function") { NB_BOTTOM_DIAG.seamMissing += 1; NB_BOTTOM_DIAG.lastNudge = "seam-missing"; return; }
			if (NB_FOLLOW_PENDING) { NB_BOTTOM_DIAG.followMerged += 1; return; }
			NB_FOLLOW_PENDING = true;
			requestAnimationFrame(function () {
				requestAnimationFrame(function () {
					NB_FOLLOW_PENDING = false;
					try {
						var s2 = (typeof nsSeamService === "function") ? nsSeamService() : null;
						if (!s2 || typeof s2.toBottom !== "function") { NB_BOTTOM_DIAG.seamMissing += 1; NB_BOTTOM_DIAG.lastNudge = "seam-missing"; return; }
						var r = null;
						try { r = s2.toBottom({ source: "notice-banner" }); } catch (eT) { r = { ok: false, reason: "host-error" }; }
						NB_BOTTOM_DIAG.followSent += 1;
						NB_BOTTOM_DIAG.lastFollowAt = Date.now();
						NB_BOTTOM_DIAG.lastSeam = r ? { ok: r.ok !== false, did: r.did === true, gated: r.gated || null, reason: r.reason || null, lastSlack: (r && r.lastSlack !== undefined ? r.lastSlack : null) } : null;
						NB_BOTTOM_DIAG.lastNudge = (r && r.ok === false) ? ("seam-" + String(r.reason || "error")) : ("seam:" + (r && r.did ? "did" : String((r && r.gated) || "no-op")));
						if (r && r.did) NB_BOTTOM_DIAG.nudges += 1;
					} catch (e2) { /* 补滚申报失败绝不影响渲染 */ }
				});
			});
		} catch (e) { /* 忽略 */ }
	}
	/** 卡挂载/高度增长时申报补滚（收缩不补；高度纪录在插件侧，避免每次 RO 都打中间件）。 */
	function nbNoteCardMounted(key, el) {
		try { NB_CARD_HEIGHT[String(key || "")] = 0; } catch (e0) { /* 忽略 */ }
		nbRequestFollow("card-mount");
	}
	function nbNoteCardResize(key, el) {
		try {
			if (!el) return;
			var k = String(key || "");
			var h = Math.round(Number(el.offsetHeight) || 0);
			var prev = Number(NB_CARD_HEIGHT[k] || 0);
			NB_CARD_HEIGHT[k] = h;
			if (prev > 0 && h > prev + 2) nbRequestFollow("card-grow");
		} catch (e) { /* 忽略 */ }
	}
	/* ★0.11.30（P3n）A 类诊断：**卡是否真的可滚到**（用户/VM 复现前只观测、不改滚动逻辑）。
	   每次卡挂载/数据变化（RO）记录：卡 bottom 是否 > 滚动容器可视底、scrollHeight 是否包含卡底、
	   maxScroll 是否增长、首帧到 maxScroll 增长耗时；写 window.__DSH_NOTICE_ROOM__（零 RPC、零新增 DOM）。 */
	var NB_ROOM_DIAG = { at: 0, tag: null, key: null, cardH: 0, cardTop: 0, cardBottom: 0, visBottom: 0, cardBelow: false, sh: 0, maxScroll: 0, maxScrollGrew: false, msToGrow: null, samples: 0, dayKey: null, recent: [], needed: 0, spacerH: 0, growMs: null, maxScrollBefore: 0, maxScrollAfter: 0, cardId: null, firstNeedAt: 0, firstEnoughAt: 0 };
	try { if (typeof window !== "undefined") window.__DSH_NOTICE_ROOM__ = NB_ROOM_DIAG; } catch (eRM0) { /* 无 window ⇒ 只留模块态 */ }
	var NB_ROOM_PREV = {};   /* 卡键 → { mountAt, firstMax, needSeenAt, enoughAt }（增长耗时用） */
	var NB_OVERLAP_NUDGE = {};   /* ★0.11.38（P3v）：卡 id → 已推 marginTop（持久化，React 重渲染后仍生效） */
	/* ★0.11.39（P3w）：兜底去重叠 —— 卡 id → 绝对 marginTop（持久 Map，重放不丢）；同一卡对只推一次；≤5 轮/2s 收敛。 */
	var NB_OVERLAP_PUSH = {};
	var NB_OVERLAP_PUSHED = {};
	var NB_OVERLAP_SINCE = 0;
	var NB_OVERLAP_ROUNDS = 0;
	var NB_OVERLAP_PUSH_CAP = 600;
	/** ★0.11.81（2026-12-08 现场复现）：护栏「合理推距」上限 —— 宿主槽位真实相交仅 ~28px（0.11.35 实测 area=64328 那对），
	 *  推距 > 120 必属测量失配（同一 flex 堆叠容器内多卡互测/隐藏副本）⇒ 不推、如实计数，防 389px 级假空白。 */
	var NB_OVERLAP_PUSH_SANE_CAP = 120;
	var NB_ROOM_SPACER_EL = null;   /* 0.11.30（P3n）：卡底未纳入可滚范围时的专用滚出空间（透明、pointer-events none） */
	var NB_ROOM_FLOW = null;        /* spacer 所在内容流（缓存引用，失联重找） */
	var NB_LAST_CARD_KEY = null;    /* 最近挂载交互卡键（store 更新后重算 room 用） */
	function nbRoomSnapshot(key, el, tag) {
		try {
			if (!el || typeof el.getBoundingClientRect !== "function") return;
			var sc = nbScrollEl();
			if (!sc || typeof sc.getBoundingClientRect !== "function") return;
			var k = String(key || "");
			var now = Date.now();
			var r = el.getBoundingClientRect();
			var sr = sc.getBoundingClientRect();
			var maxScroll = Math.max(0, Math.round(sc.scrollHeight - sc.clientHeight));
			var rec = NB_ROOM_PREV[k];
			if (!rec) { rec = { mountAt: now, firstMax: maxScroll }; NB_ROOM_PREV[k] = rec; }
			if (!NB_ROOM_DIAG.maxScrollGrew && maxScroll > Number(rec.firstMax || 0)) {
				NB_ROOM_DIAG.maxScrollGrew = true;
				NB_ROOM_DIAG.msToGrow = rec.mountAt > 0 ? (now - rec.mountAt) : null;
			}
			NB_ROOM_DIAG.at = now;
			NB_ROOM_DIAG.tag = String(tag || "mount");
			NB_ROOM_DIAG.key = k.slice(0, 48);
			NB_ROOM_DIAG.cardH = Math.round(r.height);
			NB_ROOM_DIAG.cardTop = Math.round(r.top);
			NB_ROOM_DIAG.cardBottom = Math.round(r.bottom);
			NB_ROOM_DIAG.visBottom = Math.round(sr.bottom);
			NB_ROOM_DIAG.cardBelow = r.bottom > sr.bottom + 1;
			NB_ROOM_DIAG.sh = Math.round(sc.scrollHeight);
			NB_ROOM_DIAG.maxScroll = maxScroll;
			NB_ROOM_DIAG.samples += 1;
			NB_ROOM_DIAG.dayKey = k.slice(0, 48);
			try {
				NB_ROOM_DIAG.recent.push({ at: now, tag: NB_ROOM_DIAG.tag, key: k.slice(0, 40), cardH: NB_ROOM_DIAG.cardH, cardBelow: NB_ROOM_DIAG.cardBelow, sh: NB_ROOM_DIAG.sh, maxScroll: maxScroll });
				if (NB_ROOM_DIAG.recent.length > 8) NB_ROOM_DIAG.recent.shift();
			} catch (eR1) { /* 忽略 */ }
		} catch (e) { /* 诊断失败绝不影响渲染 */ }
	}
	/** 0.11.30（P3n）A 类真修：**卡底未纳入可滚范围时补滚出空间**（几何口径，不扫遮罩）。
	 *  scrollHeight < cardBottomInContent + 16 ⇒ 在内容流末尾维护 data-notice-room-spacer（高 = 差值，≥16、上限 800）；
	 *  同一 rAF 内写一次 scrollTop（用户意图窗口内不写，spacer 仍保留供手动滚）；宿主自行长够 ⇒ 收缩/移除。
	 *  诊断 window.__DSH_NOTICE_ROOM__：needed/spacerH/growMs/maxScrollBefore/After/cardId。 */
	function nbRoomRemove() {
		try {
			if (NB_ROOM_SPACER_EL && NB_ROOM_SPACER_EL.parentElement) { try { NB_ROOM_SPACER_EL.parentElement.removeChild(NB_ROOM_SPACER_EL); } catch (e0) { /* 忽略 */ } }
			NB_ROOM_SPACER_EL = null;
			NB_ROOM_FLOW = null;
			NB_ROOM_DIAG.spacerH = 0;
		} catch (e) { /* 忽略 */ }
	}
	function nbRoomMeasure(key, el) {
		try {
			if (!el || typeof el.getBoundingClientRect !== "function") return null;
			var sc = nbScrollEl();
			if (!sc) return null;
			var r = el.getBoundingClientRect(), sr = sc.getBoundingClientRect();
			var h = Number(el.offsetHeight) || Number(r.height) || 0;
			var cardTopInContent = r.top - sr.top + sc.scrollTop;
			var cardBottomInContent = cardTopInContent + h;
			var sh = Number(sc.scrollHeight) || 0;
			var needed = Math.round(cardBottomInContent + 16 - sh);
			return { sc: sc, r: r, sr: sr, h: Math.round(h), cardTop: Math.round(cardTopInContent), cardBottom: Math.round(cardBottomInContent), sh: Math.round(sh), needed: needed, maxScroll: Math.max(0, Math.round(sh - sc.clientHeight)) };
		} catch (e) { return null; }
	}
	function nbRoomApply(key, el, tag) {
		try {
			var m = nbRoomMeasure(key, el);
			if (!m) return;
			var now = Date.now(), k = String(key || "");
			var rec = NB_ROOM_PREV[k];
			if (!rec) { rec = { mountAt: now, firstMax: m.maxScroll }; NB_ROOM_PREV[k] = rec; }
			NB_ROOM_DIAG.at = now; NB_ROOM_DIAG.tag = String(tag || "room"); NB_ROOM_DIAG.key = k.slice(0, 48); NB_ROOM_DIAG.cardId = k.slice(0, 48);
			NB_ROOM_DIAG.cardH = m.h; NB_ROOM_DIAG.cardTop = m.cardTop; NB_ROOM_DIAG.cardBottom = m.cardBottom;
			NB_ROOM_DIAG.visBottom = Math.round(m.sr.bottom); NB_ROOM_DIAG.cardBelow = m.r.bottom > m.sr.bottom + 1;
			NB_ROOM_DIAG.sh = m.sh; NB_ROOM_DIAG.maxScroll = m.maxScroll;
			NB_ROOM_DIAG.samples += 1;
			NB_ROOM_DIAG.maxScrollBefore = rec.firstMax;
			if (m.needed > 16) {
				if (!NB_ROOM_DIAG.firstNeedAt) { NB_ROOM_DIAG.firstNeedAt = now; NB_ROOM_DIAG.growMs = null; }
				NB_ROOM_DIAG.needed = m.needed;
				/* 维护滚出空间 spacer（流末、透明、pointer-events none；只加一个）。 */
				if (!NB_ROOM_SPACER_EL) {
					try {
						NB_ROOM_SPACER_EL = document.createElement("div");
						NB_ROOM_SPACER_EL.setAttribute("data-notice-room-spacer", "1");
						var st = NB_ROOM_SPACER_EL.style;
						st.display = "block"; st.width = "100%"; st.margin = "0"; st.padding = "0"; st.border = "0"; st.background = "transparent"; st.pointerEvents = "none"; st.flex = "0 0 auto";
					} catch (eC) { NB_ROOM_SPACER_EL = null; }
				}
				var h = Math.max(16, Math.min(800, m.needed));
				if (NB_ROOM_SPACER_EL) {
					if (NB_ROOM_SPACER_EL.style.height !== h + "px") NB_ROOM_SPACER_EL.style.height = h + "px";
					NB_ROOM_SPACER_EL.setAttribute("data-notice-room-spacer", String(h));
					try {
						var flow = nbSpacerFlowEl(m.sc);
						if (flow && NB_ROOM_SPACER_EL.parentElement !== flow) flow.appendChild(NB_ROOM_SPACER_EL);
					} catch (eA) { /* 忽略 */ }
					NB_ROOM_DIAG.spacerH = h;
					try { NB_BOTTOM_DIAG.roomNeeded = m.needed; NB_BOTTOM_DIAG.roomSpacerH = h; } catch (eB) { /* 忽略 */ }
					/* ★0.11.64：**只维护自有 spacer，不写 scrollTop** —— 滚动由中间件 hostScroll 统一负责。 */
				}
				if (!rec.needSeenAt) rec.needSeenAt = now;
			} else {
				/* 宿主 scrollHeight 已够用 ⇒ 收缩到 0/移除（避免空白累积）。 */
				NB_ROOM_DIAG.needed = m.needed;
				nbRoomRemove();
				try { NB_BOTTOM_DIAG.roomNeeded = m.needed; NB_BOTTOM_DIAG.roomSpacerH = 0; } catch (eB2) { /* 忽略 */ }
				if (rec.needSeenAt && !NB_ROOM_DIAG.firstEnoughAt) {
					NB_ROOM_DIAG.firstEnoughAt = now;
					NB_ROOM_DIAG.growMs = now - rec.needSeenAt;
					rec.enoughAt = now;
				}
			}
			NB_ROOM_DIAG.maxScrollAfter = Math.max(0, Math.round((Number(m.sc.scrollHeight) || 0) - m.sc.clientHeight));
			NB_ROOM_DIAG.maxScrollGrew = NB_ROOM_DIAG.maxScrollAfter > rec.firstMax;
			NB_ROOM_DIAG.msToGrow = rec.mountAt > 0 ? (now - rec.mountAt) : null;
			try {
				NB_ROOM_DIAG.recent.push({ at: now, tag: NB_ROOM_DIAG.tag, key: k.slice(0, 40), cardH: m.h, needed: m.needed, spacerH: NB_ROOM_DIAG.spacerH, cardBelow: NB_ROOM_DIAG.cardBelow, sh: m.sh, maxScroll: NB_ROOM_DIAG.maxScrollAfter });
				if (NB_ROOM_DIAG.recent.length > 8) NB_ROOM_DIAG.recent.shift();
			} catch (eR2) { /* 忽略 */ }
		} catch (e) { /* room 维护失败绝不影响渲染 */ }
	}
	/** rAF×2 后按几何口径重算（卡挂载/数据变化/RO/取数落地均调；不改滚动逻辑以外行为）。 */
	function nbRoomEnsure(key, el, tag) {
		try {
			if (!el) return;
			// ★任务 #400 批（2026-12-07 用户现场「卡呼出后等一会与正文出现莫名间隔」）：**turnTail 槽卡不参与 room spacer** ——
			//   该卡不在滚动内容流里（几何上恒定"卡底超出 scrollHeight"），room 口径会一直判 needed>0 并在内容流末塞最多 800px
			//   透明 spacer（实测 roomSpacerH=800），表现为卡与正文之间的假空白。turnTail 卡由宿主槽负责可见性，无需撑滚动范围。
			try { if (el.getAttribute && el.getAttribute("data-notice-routed") === "turntail") { if (NB_ROOM_SPACER_EL) nbRoomRemove(); try { NB_BOTTOM_DIAG.roomNeeded = 0; NB_BOTTOM_DIAG.roomSpacerH = 0; } catch (eR0) { /* 忽略 */ } return; } } catch (eRA) { /* 忽略 */ }
			requestAnimationFrame(function () { requestAnimationFrame(function () { try { nbRoomApply(key, el, tag); } catch (e) { /* 忽略 */ } }); });
		} catch (e) { /* 忽略 */ }
	}
	/** store 更新后重算最近一张交互卡的 room（宿主内容可能刚增长）。 */
	function nbRoomEnsureLast() {
		try { if (NB_LAST_CARD_EL && NB_LAST_CARD_KEY) nbRoomEnsure(NB_LAST_CARD_KEY, NB_LAST_CARD_EL, "store"); } catch (e) { /* 忽略 */ }
	}
	/** 交互卡挂载进入/离开（维护 spacer 生命周期 + 补滚申报）。 */
	function nbCardMountEnter(key, el) {
		try {
			NB_CARD_MOUNTED += 1;
			NB_LAST_CARD_EL = el || NB_LAST_CARD_EL;
			NB_LAST_CARD_KEY = String(key || "");
			try { nbRoomEnsure(key, el, "mount"); } catch (eR1) { /* 忽略 */ }
			try { nbSpacerRefresh(); } catch (eS1) { /* 忽略 */ }
			nbNoteCardMounted(key, el);
		} catch (e) { /* 忽略 */ }
	}
	function nbCardMountLeave(key) {
		try {
			NB_CARD_MOUNTED = Math.max(0, NB_CARD_MOUNTED - 1);
			try { delete NB_CARD_HEIGHT[String(key || "")]; } catch (eH) { /* 忽略 */ }
			try { delete NB_ROOM_PREV[String(key || "")]; } catch (eP) { /* 忽略 */ }
			try { if (NB_LAST_CARD_KEY === String(key || "")) { NB_LAST_CARD_EL = null; NB_LAST_CARD_KEY = null; } } catch (eL1) { /* 忽略 */ }
			if (NB_CARD_MOUNTED === 0) nbSpacerRemove();
		} catch (e) { /* 忽略 */ }
	}
	/** 移除 spacer 与观察者（切会话/最后一张交互卡卸载/诊断复位）。0.11.64 起无自建滚动监听，无需解绑。 */
	function nbSpacerRemove() {
		try {
			try { nbRoomRemove(); } catch (eU1) { /* 忽略 */ }
			if (NB_SPACER_EL && NB_SPACER_EL.parentElement) { try { NB_SPACER_EL.parentElement.removeChild(NB_SPACER_EL); } catch (e0) { /* 忽略 */ } }
			NB_SPACER_EL = null;
			NB_SPACER_FLOW = null;
			NB_SPACER_CANDS = [];
			if (NB_SPACER_OBS) { try { NB_SPACER_OBS.disconnect(); } catch (e1) { /* 忽略 */ } }
			NB_SPACER_OBS = null;
			if (NB_SPACER_WIN && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
				try { window.removeEventListener("resize", NB_SPACER_WIN); } catch (e2) { /* 忽略 */ }
			}
			NB_SPACER_WIN = null;
			NB_BOTTOM_DIAG.spacerH = 0;
		} catch (e) { /* 忽略 */ }
	}
	/** D 面：ancestorClip 诊断（从卡根向上到滚动容器，找 overflow 非 visible 且未完整包含卡 rect 或
	 *  clientHeight < 卡高的祖先；最多 3 项；只读，不改 DOM）。 */
	function nbAncestorClip(cardEl, sc) {
		var out = [];
		try {
			var scEl = sc || nbScrollEl();
			if (!cardEl || !scEl || typeof cardEl.getBoundingClientRect !== "function") return out;
			var cr = cardEl.getBoundingClientRect();
			var node = cardEl.parentElement;
			var guard = 0;
			while (node && node !== scEl && node !== document.body && guard++ < 24) {
				try {
					var cs = (typeof window !== "undefined" && window.getComputedStyle) ? window.getComputedStyle(node) : null;
					var ov = cs ? String(cs.overflowY || cs.overflow || "") : "";
					var r = node.getBoundingClientRect();
					var ch = Number(node.clientHeight);
					var ovClip = !!ov && ov !== "visible";
					var rectClip = !(r.top <= cr.top + 1 && r.bottom >= cr.bottom - 1);
					var hClip = isFinite(ch) && ch > 0 && ch < cr.height - 1;
					if (ovClip && (rectClip || hClip)) {
						var cls = "";
						try { cls = String(node.className || "").replace(/\s+/g, ".").slice(0, 40); } catch (e1) { /* 忽略 */ }
						out.push({ tag: String(node.tagName || "").toLowerCase().slice(0, 12), cls: cls, rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }, ch: isFinite(ch) ? Math.round(ch) : 0, ov: ov.slice(0, 12) });
						if (out.length >= 3) break;
					}
				} catch (e2) { /* 忽略单个祖先 */ }
				node = node.parentElement;
			}
		} catch (e) { /* 忽略 */ }
		return out;
	}
	/** D 面：RENDER 遥测用的 bottom 快照（≤1KB；debug 位开时才返回；键名固定见交付件）。 */
	function storeBottomSnapshot() {
		try {
			if (typeof noticeDebugOn !== "function" || !noticeDebugOn()) return null;
			var m = NB_BOTTOM_DIAG;
			var numOrNull = function (v) { return (typeof v === "number" && isFinite(v)) ? Math.round(v) : null; };
			var ac = null;
			if (Array.isArray(m.ancestorClip) && m.ancestorClip.length) {
				ac = [];
				for (var i = 0; i < m.ancestorClip.length && i < 3; i++) {
					var a = m.ancestorClip[i] || {};
					var rr = a.rect || {};
					ac.push({ tag: String(a.tag || "").slice(0, 12), cls: String(a.cls || "").slice(0, 40), rect: { top: numOrNull(rr.top), bottom: numOrNull(rr.bottom), h: numOrNull(rr.h) }, ch: numOrNull(a.ch), ov: String(a.ov || "").slice(0, 12) });
				}
			}
			var out = {
				mode: "seam",
				overlayTop: numOrNull(m.overlayTop),
				overlayH: numOrNull(m.overlayH),
				nativePad: numOrNull(m.nativePad),
				spacerH: numOrNull(m.spacerH),
				nudges: numOrNull(m.nudges),
				followReq: numOrNull(m.followReq),
				followSent: numOrNull(m.followSent),
				followMerged: numOrNull(m.followMerged),
				followSkipped: numOrNull(m.followSkipped),
				seamMissing: numOrNull(m.seamMissing),
				lastNudge: (m.lastNudge == null ? null : String(m.lastNudge).slice(0, 40)),
				lastReason: (m.lastReason == null ? null : String(m.lastReason).slice(0, 24)),
				lastSeam: (m.lastSeam ? { ok: m.lastSeam.ok === true, did: m.lastSeam.did === true, gated: (m.lastSeam.gated == null ? null : String(m.lastSeam.gated).slice(0, 24)) } : null),
				lastCardId: (m.lastCardId == null ? null : String(m.lastCardId).slice(0, 48)),
				ancestorClip: ac
			};
			var js = JSON.stringify(out);
			if (js.length > 1024) return null;
			return out;
		} catch (e) { return null; }
	}
	/* ★0.11.51（P4j）：**queue 卡折叠判定遥测** —— 所有 queue 卡（turntail 与 node 路径）判定快照，最近 ≤3 条写进
	   RENDER 的 bottom.fold；每项 ≤80B。node 路径也从卡所在 flowItem 向上找 [data-chat-flow-kind] 行、同列找同 seq
	   的 process 兄弟行；判不出 ⇒ unknown + reason（fail-open，不藏），便于服务端 oplog 对照。 */
	var NB_FOLD_TELEM = [];
	function nbFoldCardSnapshot(cardEl, idx) {
		try {
			var out = { cardId: "", routed: "", turn: null, seq: null, state: "unknown", reason: "no-row", rowKey: "" };
			if (!cardEl || !cardEl.getAttribute) return out;
			try { out.cardId = String(cardEl.getAttribute("data-notice-card-id") || "").slice(0, 8); } catch (e0) { out.cardId = ""; }
			try { out.routed = String(cardEl.getAttribute("data-notice-routed") || "").slice(0, 8); } catch (e1) { out.routed = ""; }
			var row = null;
			try { row = cardEl.closest ? cardEl.closest('[data-chat-flow-kind]') : null; } catch (e2) { row = null; }
			var v = nbFoldVerdictOfRow(row, null);
			out.turn = v.turn; out.seq = v.seq; out.state = v.state; out.reason = v.reason; out.rowKey = v.rowKey;
			return out;
			return out;
		} catch (e) { return { cardId: "", routed: "", turn: null, seq: null, state: "unknown", reason: "no-row", rowKey: "" }; }
	}
	/** 采集最近 ≤3 张 queue 卡的折叠判定快照（供 bottom.fold 落库）。 */
	function nbFoldCollect() {
		try {
			if (typeof document === "undefined" || !document.querySelectorAll) return NB_FOLD_TELEM;
			var els = [];
			try { var nl = document.querySelectorAll('[data-notice-banner="queue"][data-notice-card-id]'); for (var i = 0; i < nl.length && i < 12; i++) els.push(nl[i]); } catch (e0) { els = []; }
			var out = [];
			for (var j = 0; j < els.length && out.length < 3; j++) out.push(nbFoldCardSnapshot(els[j], j));
			NB_FOLD_TELEM = out;
			try { window.__DSH_NOTICE_FOLD_CARDS__ = out; } catch (e1) { /* 忽略 */ }
			return out;
		} catch (e) { return NB_FOLD_TELEM; }
	}
	/* ★0.11.31（P3o）：**重叠现场遥测（always-on，与 bottom 同级）** —— 每次 RENDER 上报 payload.overlap，
	   同时 window.__DSH_NOTICE_OVERLAP__ 直读**同一对象**；只读 DOM、不改布局/定位。
	   ① 卡两两 rect 相交（面积 >4px² 才记，最多 3 对）{a,b,area}；
	   ② 卡与“非本插件内容”的重叠（宿主 [data-chat-turn]/[data-chat-node-key] 且非卡祖先/后代、position 非 static，
	      面积 >4，最多 2 条）{cardId, otherTag/class 摘要, area}；
	   ③ stack 摘要（每卡 computed position/zIndex/transform/parentFlowKind/data-chat-node-key，前 8 张）；
	   ④ overlapAt 时间戳；JSON ≤1KB（超限按 stack→host→pairs 顺序裁剪）。 */
	function storeOverlapSnapshot() {
		try {
			if (typeof document === "undefined" || !document.querySelectorAll) return null;
			var out = { overlapAt: Date.now(), pairs: [], host: [], stack: [], cards: 0 };
			var els = [];
			try { var nl = document.querySelectorAll("[data-notice-card-id]"); for (var i = 0; i < nl.length && i < 40; i++) els.push(nl[i]); } catch (e0) { els = []; }
			out.cards = els.length;
			var rects = [];
			var metaOf = function (el) {
				try {
					var r = el.getBoundingClientRect();
					var nodeEl = null, turnEl = null;
					try { nodeEl = el.closest ? el.closest("[data-chat-node-key]") : null; } catch (e1) { nodeEl = null; }
					try { turnEl = el.closest ? el.closest("[data-chat-turn]") : null; } catch (e2) { turnEl = null; }
					return { id: String(el.getAttribute("data-notice-card-id") || "").slice(0, 32), kind: String(el.getAttribute("data-notice-banner") || "").slice(0, 16), routed: String(el.getAttribute("data-notice-routed") || "").slice(0, 12), turn: turnEl ? String(turnEl.getAttribute("data-chat-turn") || "").slice(0, 12) : "", anchor: nodeEl ? String(nodeEl.getAttribute("data-chat-node-key") || "").slice(0, 24) : "", rect: { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) } };
				} catch (e3) { return null; }
			};
			for (var ei = 0; ei < els.length; ei++) { var m = metaOf(els[ei]); if (m) rects.push({ el: els[ei], m: m }); }
			var iArea = function (r1, r2) {
				try {
					var x = Math.max(0, Math.min(r1.left + r1.w, r2.left + r2.w) - Math.max(r1.left, r2.left));
					var y = Math.max(0, Math.min(r1.top + r1.h, r2.top + r2.h) - Math.max(r1.top, r2.top));
					return x * y;
				} catch (e4) { return 0; }
			};
			/* ① 卡两两相交（>4px²；最多 3 对） */
			for (var a = 0; a < rects.length && out.pairs.length < 3; a++) {
				for (var b = a + 1; b < rects.length && out.pairs.length < 3; b++) {
					var area = iArea(rects[a].m.rect, rects[b].m.rect);
					if (area > 4) {
						/* ★0.11.35（P3s）：pairs 增 renderedCount / containerKind（同一宿主槽位=shared-parent，跨槽=cross-slot）便于确认重叠现场。 */
						var __sameParent = false;
						try { __sameParent = !!(rects[a].el && rects[b].el && rects[a].el.parentElement && rects[a].el.parentElement === rects[b].el.parentElement); } catch (eSP) { __sameParent = false; }
						out.pairs.push({ a: rects[a].m, b: rects[b].m, area: Math.round(area), renderedCount: rects.length, containerKind: __sameParent ? "shared-parent" : "cross-slot" });
					}
				}
			}
			/* ② 卡 vs 宿主非本插件内容（position 非 static 且非祖先/后代；最多 2 条） */
			try {
				var cands = [];
				var cnl = document.querySelectorAll("[data-chat-turn],[data-chat-node-key]");
				for (var ci = 0; ci < cnl.length && ci < 60; ci++) cands.push(cnl[ci]);
				for (var rj = 0; rj < rects.length && out.host.length < 2; rj++) {
					var cardEl = rects[rj].el;
					for (var cj = 0; cj < cands.length && out.host.length < 2; cj++) {
						var cand = cands[cj];
						if (!cand || cand === cardEl) continue;
						try { if (cardEl.contains && cardEl.contains(cand)) continue; if (cand.contains && cand.contains(cardEl)) continue; } catch (e5) { continue; }
						var cs = null; try { cs = window.getComputedStyle(cand); } catch (e6) { cs = null; }
						if (!cs || String(cs.position || "") === "static") continue;   /* 只记有层叠语义的宿主块，避免噪声 */
						var cr = null; try { cr = cand.getBoundingClientRect(); } catch (e7) { cr = null; }
						if (!cr || !(cr.width > 0) || !(cr.height > 0)) continue;
						var ha = iArea(rects[rj].m.rect, { top: Math.round(cr.top), left: Math.round(cr.left), w: Math.round(cr.width), h: Math.round(cr.height) });
						if (ha > 4) out.host.push({ cardId: rects[rj].m.id, otherTag: String(cand.tagName || "").toLowerCase().slice(0, 12), otherCls: String(cand.className || "").slice(0, 40), area: Math.round(ha) });
					}
				}
			} catch (e8) { /* 宿主重叠探测失败 ⇒ 只留卡间对 */ }
			/* ③ stack 摘要（前 8 张） */
			for (var si = 0; si < rects.length && out.stack.length < 8; si++) {
				try {
					var el = rects[si].el, cs2 = null;
					try { cs2 = window.getComputedStyle(el); } catch (e9) { cs2 = null; }
					var flowEl = el.closest ? el.closest("[data-chat-flow-kind]") : null;
					out.stack.push({
						id: rects[si].m.id, kind: rects[si].m.kind,
						pos: cs2 ? String(cs2.position || "") : "", z: cs2 ? String(cs2.zIndex || "") : "",
						tf: cs2 ? String(cs2.transform || "").slice(0, 24) : "",
						flow: flowEl ? String(flowEl.getAttribute("data-chat-flow-kind") || "").slice(0, 12) : "",
						node: rects[si].m.anchor
					});
				} catch (e10) { /* 忽略 */ }
			}
			/* ★0.11.34（P3r）：**overlap 自限 ≤600B**（bottom 约 260B ⇒ 合计 ≤900B，store 侧总长硬限 1024B 兜底）；
			   超长按 stack、host、pairs 顺序裁剪，保留 overlapAt/cards 与空数组语义；仍超（异常）⇒ 返回 null 不写。 */
			var js = JSON.stringify(out);
			while (js.length > 600) {
				if (out.stack.length > 0) out.stack.pop();
				else if (out.host.length > 0) out.host.pop();
				else if (out.pairs.length > 0) out.pairs.pop();
				else break;
				js = JSON.stringify(out);
			}
			if (js.length > 600) return null;
			window.__DSH_NOTICE_OVERLAP__ = out;   /* 页面侧直读：与 RENDER payload 同一对象引用 */
			return out;
		} catch (e) { return null; }
	}
	/* ★0.11.35（P3s）：**渲染后重叠护栏（A2 路径）** —— 生产遥测实证 queue/restart 两张卡回落同一 fallback 锚
	   "21:notice-banner-context"、同一宿主槽位内包装容器 offset +28 相交（area=64328）。宿主槽位只能单挂载 ⇒
	   给后渲染卡推进 marginTop（每次 ≤24px、最多 3 轮）直到任意两卡 rect 不相交（>4px² 判据）；诊断 overlapNudge。
	   只改 marginTop（不改结构/定位逻辑），失败绝不影响渲染。 */
	/** ★0.11.81：清掉本护栏自己写过的一切推距（inline marginTop 与标记）；同时重置持久表。
	 *  只动 data-notice-overlap-push 标记过的元素，绝不动其它行/卡。 */
	function nbOverlapClearAllPushes() {
		var cleared = 0;
		try {
			if (typeof document === "undefined" || !document.querySelectorAll) return 0;
			var list = document.querySelectorAll("[data-notice-overlap-push]");
			for (var i = 0; i < list.length && i < 200; i++) {
				var el = list[i];
				try {
					var mv = parseFloat(el.style && el.style.marginTop);
					el.style.marginTop = "";
					el.removeAttribute("data-notice-overlap-push");
					if (isFinite(mv) && mv > 0) cleared += 1;
				} catch (e1) { /* 忽略 */ }
			}
		} catch (e0) { /* 忽略 */ }
		NB_OVERLAP_PUSH = {};
		NB_OVERLAP_PUSHED = {};
		if (cleared) NB_BOTTOM_DIAG.overlapCleared = (NB_BOTTOM_DIAG.overlapCleared || 0) + cleared;
		return cleared;
	}
	function storeOverlapEnforce() {
		try {
			if (typeof document === "undefined" || !document.querySelectorAll) return 0;
			var nowMs = Date.now();
			/* 2s 收敛窗：窗内最多 5 轮；窗过期或已无相交 ⇒ 重置轮次。 */
			if (!NB_OVERLAP_SINCE || (nowMs - NB_OVERLAP_SINCE) > 2000) { NB_OVERLAP_SINCE = nowMs; NB_OVERLAP_ROUNDS = 0; }
			if (NB_OVERLAP_ROUNDS >= 5) return 0;
			NB_OVERLAP_ROUNDS += 1;
			var els = [];
			try { var nl = document.querySelectorAll("[data-notice-card-id]"); for (var i = 0; i < nl.length && i < 200; i++) els.push(nl[i]); } catch (e0) { return 0; }
			if (els.length < 2) {
				/* 仍有旧推残留也要清（卡数不足时不再重放） */
				nbOverlapClearAllPushes();
				return 0;
			}
			var idOf = function (el, idx) { try { return String(el.getAttribute("data-notice-card-id") || ("idx:" + idx)); } catch (eI) { return "idx:" + idx; } };
			/* ★0.11.81（2026-12-08）：**先清后测** —— 旧实现把推距持久化并在每次渲染重放，一旦某次测量失配（5s 取数刷新、
			   同一 flex 堆叠容器内多卡、隐藏副本），错误推距会被永久保留（现场 389px 假空白）且永不回收。
			   现改为每轮先清掉本护栏自己的推距再按当前布局重算，只推「真相交且在合理范围内」的卡对。 */
			nbOverlapClearAllPushes();
			var nbHiddenByHost = function (el) {
				try {
					var pp = el;
					for (var hi = 0; hi < 12 && pp; hi++) {
						if (pp.hasAttribute && pp.hasAttribute("hidden")) return true;
						var hcs = getComputedStyle(pp);
						if (hcs && hcs.contentVisibility === "hidden") return true;
						pp = pp.parentElement;
					}
				} catch (eH) { /* 忽略 */ }
				return false;
			};
			var nbSameStackPair = function (A, B) {
				/* 同一 flex 堆叠容器（data-notice-stack 或多卡同父）内的卡按 gap 排版、不可能真相交 ⇒ 不算重叠对。 */
				try {
					if (A.el.parentElement && A.el.parentElement === B.el.parentElement) return true;
					var as = A.el.closest ? A.el.closest("[data-notice-stack]") : null;
					var bs = B.el.closest ? B.el.closest("[data-notice-stack]") : null;
					if (as && bs && as === bs) return true;
				} catch (eS) { /* 忽略 */ }
				return false;
			};
			/* 按 rect.top 排序（O(n log n)），只比相邻卡对。 */
			var list = [];
			for (var k = 0; k < els.length; k++) {
				try { var r = els[k].getBoundingClientRect(); if (r.height > 0) list.push({ el: els[k], id: idOf(els[k], k), top: r.top, height: r.height, bottom: r.bottom, left: r.left, right: r.right }); } catch (e1) { /* 忽略 */ }
			}
			list.sort(function (a, b) { return a.top - b.top; });
			var pairsBefore = 0, pushed = 0, lastNeed = 0;
			var snapBefore = null; try { snapBefore = storeOverlapSnapshot(); } catch (eSB) { snapBefore = null; }
			for (var a = 0; a < list.length - 1; a++) {
				var A = list[a], B = list[a + 1];
				if (!A || !B) continue;
				var x = Math.max(0, Math.min(A.right, B.right) - Math.max(A.left, B.left));
				var y = Math.max(0, Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top));
				var area = x * y;
				if (area <= 4) continue;
				if (nbSameStackPair(A, B)) { NB_BOTTOM_DIAG.overlapStackSkip += 1; continue; }
				if (nbHiddenByHost(A.el) || nbHiddenByHost(B.el)) { NB_BOTTOM_DIAG.overlapHiddenSkip += 1; continue; }
				pairsBefore += 1;
				if (NB_OVERLAP_PUSHED[A.id + "|" + B.id]) continue;   /* 同一对只推一次 */
				/* need = a 底 + gap8 − b 顶（≥0）；marginTop = max(现有, need)。 */
				var need = Math.max(0, (A.top + A.height + 8) - B.top);
				need = Math.min(NB_OVERLAP_PUSH_CAP, Math.round(need));
				if (need <= 0) continue;
				if (need > NB_OVERLAP_PUSH_SANE_CAP) { NB_BOTTOM_DIAG.overlapSaneSkip += 1; continue; }
				var existing = NB_OVERLAP_PUSH[B.id] || 0;
				var target = Math.max(existing, need);
				NB_OVERLAP_PUSH[B.id] = target;
				NB_OVERLAP_PUSHED[A.id + "|" + B.id] = 1;
				try {
					B.el.style.marginTop = target + "px";
					B.el.setAttribute("data-notice-overlap-push", String(target));
				} catch (e2) { continue; }
				pushed += 1; lastNeed = target;
				NB_BOTTOM_DIAG.overlapNudge += 1;
			}
			/* 诊断：pushed/need/pairsBefore/pairsAfter + overlapNudge。 */
			var snapAfter = null; try { snapAfter = storeOverlapSnapshot(); } catch (eSA) { snapAfter = null; }
			var pairsAfter = (snapAfter && snapAfter.pairs) ? snapAfter.pairs.length : 0;
			if (!pairsBefore) { NB_OVERLAP_SINCE = 0; NB_OVERLAP_ROUNDS = 0; }   /* 无相交不推、不算轮次 */
			try {
				if (typeof window !== "undefined" && window.__DSH_NOTICE_OVERLAP__ && typeof window.__DSH_NOTICE_OVERLAP__ === "object") {
					window.__DSH_NOTICE_OVERLAP__.pushed = (window.__DSH_NOTICE_OVERLAP__.pushed || 0) + pushed;
					window.__DSH_NOTICE_OVERLAP__.need = lastNeed;
					window.__DSH_NOTICE_OVERLAP__.pairsBefore = pairsBefore;
					window.__DSH_NOTICE_OVERLAP__.pairsAfter = pairsAfter;
					window.__DSH_NOTICE_OVERLAP__.overlapNudge = NB_BOTTOM_DIAG.overlapNudge;
					window.__DSH_NOTICE_OVERLAP__.overlapRounds = NB_OVERLAP_ROUNDS;
				}
			} catch (e3) { /* 忽略 */ }
			return pushed;
		} catch (e) { return 0; }
	}
	/* ★0.11.36（P3t）：**护栏验证入口（VM 用）** —— 注入重叠后直接调用即可触发一次 storeOverlapEnforce，
	   返回 {overlapNudge, pairs}，不依赖按钮点击/RENDER；不改布局逻辑。 */
	try {
		if (typeof window !== "undefined") {
			window.__DSH_NOTICE_OVERLAP_CHECK__ = function () {
				try {
					/* ★0.11.37（P3u）：先取 enforce 前 pairs 快照（含 renderedCount/containerKind）再执行护栏。 */
					var snapBefore = storeOverlapSnapshot();
					storeOverlapEnforce();
					var snapAfter = storeOverlapSnapshot();
					return { overlapNudge: NB_BOTTOM_DIAG.overlapNudge, pairsBefore: (snapBefore && snapBefore.pairs) || [], pairs: (snapBefore && snapBefore.pairs) || [], pairsAfter: (snapAfter && snapAfter.pairs) || [], renderedCount: (snapBefore && snapBefore.cards) || 0 };
				} catch (e) {
					return { overlapNudge: NB_BOTTOM_DIAG.overlapNudge, pairs: [], error: String((e && e.message) || e) };
				}
			};
		}
	} catch (eOC) { /* 无 window ⇒ 只留模块态 */ }
	/** 只读量底部遮挡（安全间距口径；不写任何 DOM）：{scrollBottom, overlayTop, overlapPx, composerH}。
	 *  口径：overlayTop＝composer 的 textarea 祖先链上（不越过滚动容器/body）可见块的最小 top；
	 *  overlapPx＝滚动容器可视底与 overlayTop 的相交高度（上限 240）。宿主让位（交叠 0）⇒ 0。 */
	function nbMeasureInsets() {
		var out = { scrollBottom: null, overlayTop: null, overlapPx: 0, composerH: 0 };
		try {
			var sc = nbScrollEl();
			var scR = sc ? sc.getBoundingClientRect() : null;
			if (!scR || !(scR.height > 0)) return out;
			out.scrollBottom = Math.round(scR.bottom);
			var ta = composerTextarea();
			var taR = ta ? ta.getBoundingClientRect() : null;
			if (taR) out.composerH = Math.round(taR.height);
			var node = ta, best = null, guard = 0;
			while (node && node.nodeType === 1 && node !== sc && node !== document.body && guard++ < 8) {
				var r = node.getBoundingClientRect();
				if (r.height > 0 && r.height < 420 && (best === null || r.top < best)) best = r.top;
				node = node.parentElement;
			}
			if (best === null) best = (taR ? taR.top : scR.bottom);
			out.overlayTop = Math.round(best);
			out.overlapPx = Math.max(0, Math.min(240, Math.round(scR.bottom - best)));
		} catch (e) { /* 量取失败 ⇒ 0（不补） */ }
		return out;
	}
	/** 本帧该补的安全间距（px；开关关/量不到 ⇒ 0）。0.11.23 起缺省关：底部空间由 spacer 承担。 */
	function nbBottomPad() {
		try {
			NB_BOTTOM_DIAG.spacingOn = nbSwitchOn(NB_BOTTOM_SPACING_KEY, false);
			NB_BOTTOM_DIAG.revealOn = nbSwitchOn(NB_BOTTOM_REVEAL_KEY, true);
			if (!NB_BOTTOM_DIAG.spacingOn) { NB_BOTTOM_DIAG.appliedPx = 0; return 0; }
			var m = nbMeasureInsets();
			NB_BOTTOM_DIAG.measures += 1;
			NB_BOTTOM_DIAG.scrollBottom = m.scrollBottom;
			NB_BOTTOM_DIAG.overlapPx = m.overlapPx;
			NB_BOTTOM_DIAG.composerH = m.composerH;
			NB_BOTTOM_DIAG.appliedPx = m.overlapPx;
			return m.overlapPx;
		} catch (e) { return 0; }
	}

		/* ★0.11.54（P4m）：队列卡“手动收起”会话级内存态（按 cardId；重渲染保持，刷新页面重置）。 */
		var NB_Q_COLLAPSED = {};
		var NoticeBannerView = React.memo(function NoticeBannerView(props) {
			var node = props.node;
			var banner = node && node.data;
			var pinned = props.pinned === true;   // ★0.13.0（方案 B）：由 PinnedLayer 置顶渲染（跳过流内挂载逻辑、根属性带标记）
			// P1-2: store 锚点节点（`data.__storeKeys`）—— 单节点渲染该锚点上的 store 条目栈
			//   （每条复用同一卡片组件 ⇒ 单卡外观零变化）；订阅 store 快照 ⇒ 条目更新/到达即重渲染。
			var isStoreAnchor = !!(banner && banner.__storeWatch != null);
			var storeRing = React.useState(0);
			/* ★0.11.21（P3c）：交互卡（restart/queue，含子卡）的 DOM 引用 —— ResizeObserver 与挂载首帧判定用。 */
			var cardDomRef = React.useRef(null);
			/* ★0.11.64（scroll 收敛）：交互卡（restart/queue）挂载 ⇒ 申报补滚一次；RO 只在**卡高增长**时
			   再申报（收缩不补）。滚不滚由中间件 hostScroll 按"上一次滚动后的真实 slack"决定（读者不在底就不补），
			   本插件不再自建 mount/RO 复检与阈值；`dsh-notice-bottom-reveal="0"` 可关；诊断 window.__DSH_NOTICE_BOTTOM__。 */
			React.useEffect(function () {
				try {
					/* ★0.13.0（方案 B）：pinned 卡脱离会话流（PinnedLayer 置顶渲染）⇒ 不参与挂载补滚/RO/留白，
					   也不做 queuePrefetch；避免 pinned 卡把会话流滚动位置/room 搞乱。 */
					if (props.pinned === true) return undefined;
					var kd = banner && banner.kind;
					if (!(kd === "restart" || kd === "queue" || kd === "install")) return undefined;
					if (kd === "queue") queuePrefetch();   /* ★0.11.35（P3s）：queue 卡挂载 ⇒ 并行立即取数并缓存（5s 复用） */
					var key = String((node && node.key) || (banner && banner.cardId) || kd);
					var el = cardDomRef.current;
					if (!el) return undefined;
					/* ★0.11.23（P3e）：挂载进入 = spacer 刷新 + 首帧判定 + 延时复检（+250/+600/+1200ms）。 */
					nbCardMountEnter(key, el);
					var RO = (typeof window !== "undefined" && typeof window.ResizeObserver === "function") ? window.ResizeObserver : null;
					var ro = null;
					if (RO) {
						try {
							ro = new RO(function () {
								try { nbRoomEnsure(key, el, "resize"); nbNoteCardResize(key, el); } catch (eR0) { /* 忽略 */ }
							});
							ro.observe(el);
						} catch (eRO) { ro = null; }
					}
					return function () {
						try { if (ro) ro.disconnect(); } catch (eRO2) { /* 忽略 */ }
						try { nbCardMountLeave(key); } catch (eML) { /* 忽略 */ }
					};
				} catch (eNB1) { /* 忽略 */ }
				return undefined;
			}, [node && node.key]);
			// ★批14（2026-10-17）：未定位区「整组收起/展开」的重渲染触发器（用户逐字
			//   「这些找不到的卡片本身也是一个特殊组 也要能折叠 不然太占地方了」＋
			//   「默认就是折叠展示的 不用展开 但是每张卡片不能丢失 展开后不能遮挡残缺」）。
			var upRing = React.useState(0);
			// ★批15（`#77`）：未定位区**计数与渲染同源** —— 订阅 compat 卡本体发布的同一份 status 快照
			//   （无 compat 卡在场上 ⇒ null ⇒ 判据不挡任何条目；机制与「同一处判据」见 `nsCardDropped()`）。
			var upCompatPub = nsCompatPubUse();
			React.useEffect(function () {
				if (!isStoreAnchor) return undefined;
				// obs#3 修法②（#A60 一 (b1)/(b2)）：**已挂载组件自报锚点** ⇒ 即使 `anchorList` 被清/被回退重置清掉，
				//   只要节点还挂在页面上，条目就能重挂到它上面 ⇒ **卡片不再需要"宿主回放"才出现**（不消失优先）。
				storeNoteAnchorNode(banner.__storeWatch, null);
				// obs#3 段R ②（D2 ①）：**已挂载渲染**登记（本组件确实把卡片渲染上了）—— 故障注入 `od-hide` 隐藏者**不登记**。
				if (!odHideMap()[String(banner.__storeWatch)]) storeNoteAnchorMounted(banner.__storeWatch);
				// ★`#A72` 步1：**当前挂载**登记 ＋ 尾锚点迁移时唤醒同侪（否则块换节点后旧节点仍画、新节点不画）
				var __wseq = banner.__storeWatch;
				var __tailBefore = nsTailRender().seq;
				if (!odHideMap()[String(__wseq)]) storeAnchorLiveAdd(__wseq);
				if (nsTailRender().seq !== __tailBefore) { try { notifyStore(); } catch (eL) { /* 忽略 */ } }
				var un = subscribeStore(function () { storeRing[1](function (n) { return (n + 1) % 1000000; }); });
				odKeepAliveEnsure();   // 段R C2：有锚点订阅了 ⇒ 立刻摘掉"保活订阅"（订阅数 = max(1, 锚点数)）
				return function () {
					try { un(); } catch (e0) { /* 忽略 */ }
					var __t0 = nsTailRender().seq;
					if (!odHideMap()[String(__wseq)]) storeAnchorLiveDel(__wseq);
					if (nsTailRender().seq !== __t0) { try { notifyStore(); } catch (eL2) { /* 忽略 */ } }
					odKeepAliveEnsure();
				};
			}, [isStoreAnchor, node && node.key]);
			// ★0.11.19（b.3，用户 2026-11-27 口径之三「queue 卡等会话结束才扎堆出现」）：**锚点节点挂载 /
			//   `storeWatch` 变化 ⇒ 去抖取数**（设计 b.3）。取数原本只由订阅出现（首订阅一次）、700ms 尾随与
			//   10s 空闲轮询驱动 ⇒ 流式期新写的卡最坏要等 10s 才被拉到；而流式推进（tool/call、turn/end、
			//   command/done 等锚点行）每次都会让宿主新建/重建本组件 ⇒ 挂载即视为"该拉一次"的信号。
			//   ★0.11.29（用户验收：卡片仍要等约 1s）：活动触发改 **`storeActivityRefresh()` 立即取数 + 短突发**
			//   （不再等 400ms 去抖；100ms 内重复活动合并；+200/+500/+1000/+1800 各补一次；700ms 尾随保底）。
			//   单飞 `inFlight` 与失败退避照旧；不新增通道、不改端点。失败绝不影响渲染。
			React.useEffect(function () {
				if (!isStoreAnchor) return undefined;
				try { storeActivityRefresh(); } catch (e) { /* 活动取数失败绝不影响渲染 */ }
				return undefined;
			}, [isStoreAnchor, banner && banner.__storeWatch]);
			// ★ obs3S7 段W-2a T2-b 件D：**渲染回报**（设计稿 §5.2/§11「每次渲染后追加一条」）。
			//   只在**尾锚点**报一次（与 PEND/未定位行的落点同源 ⇒ 每会话每趟恰一条），**≥5s 节流**（不刷屏、
			//   不放大请求）；回报内容 = 应渲染 `expect` / 实渲染 `actual` / 未定位 `unplaced` / 本节点卡数 `cards`。
			//   ⚠️ 回报失败**绝不影响渲染**（try/catch + 不 throw）。
			// ★ `#A250` 四（T11 判别位"修过头"的**修法 (a)**）：**只把"真实卸载 / 会话切走 / 整页离开"当成"正常缺席"**。
			//   旧实现把补发写在回报 effect 的 cleanup 里，而该 effect 的依赖含 `reportTick`（**每次 store 快照变化都变**）
			//   ⇒ cleanup 每 ~10s 跑一次 ⇒ 成对上报 `visible:false→true` ⇒ B 侧 `prev.visible === true` **恒假**
			//   （看门狗从"误报"退化成"永不报"；第 22 次部署 ⑨ 正向臂实测不可达即此）。
			//   修法：① 本 effect **只在锚点建立时挂一次**（deps = 锚点身份），其 cleanup 仅在**组件真卸载/切走**时跑
			//   （声明顺序上先于回报 effect 的 cleanup ⇒ 标记先置位）② `pagehide`（整页离开：重载/关闭）**直接补发**
			//   ③ 回报 effect 的 cleanup 仅当"标记已置位 **或** 会话已切换"时才补发 ⇒ **依赖变化的 re-run 不再补发**。
			//   ⚠️ **不变量（`#A251` 三 追加要求 (i)：本实现依赖 cleanup 的声明顺序）** ——
			//   **本 effect 必须声明在下面的「回报 effect」之前**：卸载时 React 按声明顺序跑 cleanup，
			//   先跑本 effect 的 cleanup（`storeGoneRef.current = true`）⇒ 回报 effect 的 cleanup 才能读到"真卸载"。
			//   **若两者顺序被调换 ⇒ 标记恒为 false ⇒ 看门狗"永不报"（不崩、只静默失效）**
			//   ⇒ 已由 harness `w2b-t11-verdicts.mjs` 的 **T11g 静态判据**机械看住（重排 ⇒ **必红**）。
			var storeGoneRef = React.useRef(false);
			React.useEffect(function () {
				storeGoneRef.current = false;   // 重新建立（cleanup 先跑、本行后跑 ⇒ 顺序正确）
				if (!isStoreAnchor) return undefined;
				var onHide = function () {
					try {
						var lp0 = storeState.spatial.lastPayload;
						if (lp0 && lp0.visible !== false && storeState.sessionId) {
							storeReportRender({ expect: lp0.expect, actual: lp0.actual, unplaced: lp0.unplaced, unplacedRenderable: lp0.unplacedRenderable, cards: lp0.cards, cardsPanel: lp0.cardsPanel, visible: false, kindPanel: lp0.kindPanel, kindFolded: lp0.kindFolded, kindUnshown: lp0.kindUnshown }, storeState.sessionId);
						}
					} catch (e0) { /* 整页离开补发绝不影响渲染 */ }
				};
				try { window.addEventListener("pagehide", onHide); } catch (e1) { /* 忽略 */ }
				return function () {
					storeGoneRef.current = true;
					try { window.removeEventListener("pagehide", onHide); } catch (e2) { /* 忽略 */ }
				};
			}, [isStoreAnchor, banner && banner.__storeWatch]);
			var reportTick = storeRing[0];
			React.useEffect(function () {
				if (!isStoreAnchor) return undefined;
				// ★ `#A248` 四：**卸载补发**用"效果建立时"的会话 id（卸载瞬间 `storeState.sessionId` 可能已被切到新会话）
				var sidAtEffect = storeState.sessionId;
				try {
					if (!storeSpatialOn() || storeState.spatial.on !== true) return undefined;
					var UL = storeAnchorUniverse();
					if (!UL.length || UL[UL.length - 1].seq !== banner.__storeWatch) return undefined;   // 非尾锚点 ⇒ 不报
					var ai = storeAlignAll();
					var sp = storeState.spatial;
					var now = Date.now();
					if (sp.lastReportAt && (now - sp.lastReportAt) < 5000) { sp.reportSkipped += 1; return undefined; }
					sp.lastReportAt = now;
					// ★ T3 / 仲裁 `#A214` 四(i)(ii)：**"应实不符 / 未定位"判定限定在当前窗口** ——
					//   窗口外历史卡（`ai.pending`；用户 2026-09-17 裁定为**预期行为**，台账 `#34`）**不计入** `expect`，
					//   否则 `expect` 含窗口外历史卡 ⇒ `result` 恒 `mismatch` ⇒ 降级信号恒亮（"狼来了"）＝信号作废。
					//   ⇒ `expect` = 本窗口**应渲染**数；`actual` = 实渲染到行的数（= expect − 未定位）。
					var inWindow = storeState.keys.length - ai.pending;
					var expect = inWindow < 0 ? 0 : inWindow;
					var unplacedN = ai.unplacedKeys.length;
					// ★批16（`#78`；用户裁「以可渲染为准、服务端同批跟」）：**上屏唯一口径 ＝ 可渲染数**。
					//   `unplacedN`（对齐侧）**保持原义且不改名**（供 B 侧对账；`只登记不判改`）；
					//   **新增** `unplacedRenderable` ＝ 本会话"实际可渲染的未定位张数" —— 取值**只来自**
					//   `storeState.spatial.upNRenderable`（＝本帧未定位区头行 `upN`，由 `nsUnplacedRenderable()`
					//   这一处过滤算出）⇒ **判据只写一遍**（`#77` 的成因正是"两处各算一次"）。
					//   取不到（面板未渲染/非尾锚点）⇒ `null` ⇒ 下游**回退老口径**（不编造 0）。
					var unplacedRenderableN = (Number.isFinite(storeState.spatial.upNRenderable) && storeState.spatial.upNRenderableSid === (storeState.sessionId || null)) ? storeState.spatial.upNRenderable : null;
					// ★批16（`#78`）：`actual` 也按**可渲染口径**派生 —— 否则"被渲染判据挡掉的卡"仍会让
					//   `expect ≠ actual` ⇒ `result:"mismatch"` ⇒ **降级门照样点亮**（只改计数不改门＝假绿）。
					//   有可渲染数 ⇒ 用它；没有（老服务端/未渲染）⇒ 退回对齐口径（与装前逐字一致）。
					var actual = expect - (unplacedRenderableN !== null ? unplacedRenderableN : unplacedN);
					// ★ T11：`cardsPanel` = **面板内可见卡节点数**（DOM 口径；与 `cards`（尾锚点单节点）**不同名不同义**）；
					//   `visible` = **判别位**（页面是否可见/mounted）——**取不到 ⇒ `null`**（B 侧**不判**，防把"用户切走"报成故障）。
					var cardsPanel = null, visible = null;
					// ★ 批4 `#37`（范围「乙」）：三个**只观测**新键（`kindPanel`／`kindFolded`／`kindUnshown`）。
					//   **缺省（此处抛错 / 取不到）⇒ 全 `null`** ⇒ 下游 `store.js` **不写键**（同 T11 口径）。
					var _kb = null, kindPanel = null, kindFolded = null, kindUnshown = null;
					try {
						_kb = kindBucketsInit();
						var els = document.querySelectorAll("[data-notice-banner]");
						var n = 0;
						for (var ci = 0; ci < els.length; ci++) {
							var el = els[ci], anc = el, hid = false;
							while (anc && anc.nodeType === 1) { if (anc.hasAttribute("hidden")) { hid = true; break; } anc = anc.parentElement; }
							kindBucketOf(_kb, el, hid);   /* ★ #37：同一 `el`、同一 `hid`；下一行的谓词与 `kindBucketOf` 内部逐字同式 */
							if (!hid && el.getClientRects().length > 0) n += 1;
						}
						cardsPanel = n;
						kindPanel = _kb.kp; kindFolded = _kb.kf; kindUnshown = _kb.ku;
					} catch (e0) { cardsPanel = null; kindPanel = null; kindFolded = null; kindUnshown = null; }
					try { visible = document.visibilityState === "visible"; } catch (e1) { visible = null; }
					// ★ `#A63` ①（前置修复；用户已裁）：**`counters` 由调用点传入**（此处 `ai` = 对齐结果，四个计数已在手）
					//   ⇒ 不再依赖 `storeReportRender()` 内部现算（内部现算仅作兜底）⇒ 保证"带 `counters` 的 `RENDER` 必被写出"。
					storeReportRender({ expect: expect, actual: actual < 0 ? 0 : actual, unplaced: unplacedN, unplacedRenderable: unplacedRenderableN, cards: ai.byAnchor[banner.__storeWatch] ? ai.byAnchor[banner.__storeWatch].length : 0, cardsPanel: cardsPanel, visible: visible, counters: { pending: ai.pending, pendingNoNode: ai.pendingNoNode, slotIdHit: ai.slotIdHit, newRulesPending: ai.newRulesPending }, kindPanel: kindPanel, kindFolded: kindFolded, kindUnshown: kindUnshown });				} catch (e) { /* 忽略 */ }
				// ★ `#A248` 四（T11 判别位收紧）：**面板卸载 ⇒ 补发一次 `visible:false`**。
				//   现状（`visible` 只取 `document.visibilityState`）无法区分"用户切走"与"面板挂载中却停止上报"
				//   ⇒ 实测两会话（仲裁 / 执行）各 3 条 `render-stale` **误报**。补发后 B 侧"上一次也是挂载且可见"
				//   条件不成立 ⇒ 不再把离开期间的空档读成静默。**sid 取效果建立时捕获值**（卸载瞬间 `storeState.sessionId`
				//   可能已被切到新会话 ⇒ 不能现取）。
				return function () {
					try {
						var lp = storeState.spatial.lastPayload;
						// ★ `#A250` 四 **修法 (a)**：只在"**真卸载 / 会话切走**"时补发 —— 依赖变化（`reportTick` 每趟快照都变）
						//   触发的 cleanup **不再补发**（否则成对 `false→true` ⇒ B 侧 `prev.visible === true` 恒假 ⇒ 看门狗永不报）。
						var sidNow = storeState.sessionId;
						if (sidAtEffect && lp && lp.visible !== false && (storeGoneRef.current === true || sidNow !== sidAtEffect)) {
							storeReportRender({ expect: lp.expect, actual: lp.actual, unplaced: lp.unplaced, unplacedRenderable: lp.unplacedRenderable, cards: lp.cards, cardsPanel: lp.cardsPanel, visible: false, kindPanel: lp.kindPanel, kindFolded: lp.kindFolded, kindUnshown: lp.kindUnshown }, sidAtEffect);
						}
					} catch (e) { /* 卸载回报绝不影响渲染 */ }
				};
			}, [isStoreAnchor, banner && banner.__storeWatch, reportTick]);
			if (isStoreAnchor) {
				// obs#3 段R ④ 注入：`dsh-notice-od-hide="<seq,…>"` ⇒ **节点仍建、但不渲染**（造 D2 ① 态正控；缺省空 ⇒ inert）
				if (odHideMap()[String(banner.__storeWatch)]) return null;
				var watchKeys = storeKeysForAnchor(banner.__storeWatch);
				var stack = [];
				for (var si = 0; si < watchKeys.length; si++) {
					var se = storeState.byKey[watchKeys[si]];
					if (se) stack.push(se); // 缺失/被丢弃 ⇒ 只少这一张（per-emitter 隔离）
				}
				// obs#3 段I（#A77 三/五）：**无载体**（回合未挂载在本页）的条目在**尾锚点**渲染一行如实标注
				//   （N 与 `state().pendingCount` 同源 = 同一 `storeAlignAll()` ⇒ 恒相等；不刷屏、不改卡片外观）
				var alignInfo = storeAlignAll();
				// ★`#A72` 步1：尾锚点判定改**两臂**（宇宙尾已挂载 ⇒ universe；未挂载 ⇒ 已挂载最大 seq 兜底）
				//   ⇒ 回合结束后"宿主新锚点无 banner 载体"不再让整块消失。旧实现见 git 历史/A72 证据。
				var tailInfo = nsTailRender();
				var isUniverseTail = tailInfo.seq !== null && tailInfo.seq === banner.__storeWatch;
				var tailArm = tailInfo.arm;
				// ★ `#A265` 件 B(a)：**PEND 提示行默认隐藏** —— 仅当 `localStorage["dsh-notice-debug"]==="1"`
				//   （复用既有 `noticeDebugOn()`）时渲染。理由（用户拍板）：该行属**诊断**信息、非用户需要；
				//   **零新增设置项**（复用既有 debug 开关）⇒ 不触发 UI 流程。锚点 `data-notice-pending` 与文本**一字未改**。
				// ★0.11.19（b.1，用户 2026-11-27 口径之一「卡片混在会话中、位置漂移」）：本行按设计 b.1
				//   「**仅在调试开关下渲染**」保留（默认 `noticeDebugOn()` 假 ⇒ **0 DOM**）——
				//   锚点节点分支不再出现流式期 PEND 行；诊断属性 `data-notice-pending` 与文本原样保留。
				var pendingHint = null;
				if (isUniverseTail && alignInfo.pending > 0 && noticeDebugOn()) {
					pendingHint = React.createElement("div", { style: { fontSize: 11, opacity: 0.65, padding: "0 4px" }, "data-notice-pending": String(alignInfo.pending) },
						"另有 " + alignInfo.pending + " 张历史卡 · 点「Load earlier」载入更早回合后原位显示");
				}
				// ★ obs3S7 段W-2a T2-b 件D：**未定位区**（设计稿 §5.3）—— ② 判为未定位的卡
				//   **不落到任何行**（废除"就近落"，计划 v5 §6 裁决 #7），统一在**尾锚点**下用带标题的区块
				//   如实渲染（**不静默消失**：未定位 > 0 必须能看见），理由码随标题标注。
				var unplacedStack = [];
				var unplacedHint = null;
				var upKey = "", upExpanded = false, upSign = null, upHead = null;   /* ★批14 未定位区整组折叠态 */
				/* ★批15（`#77`；用户逐字「卡片展开只有8张 是不是那个不显示的卡也算进去了？」）：**先过滤再计数** ——
				   ① 过滤用的判据 = `nsCardDropped()`（与卡本体 `return null` **同一函数**）；
				   ② 头行 N / `data-notice-unplaced` / `data-merged-count` / 折叠签文案 / 渲染映射 **全部取 `upList`**
				   （**同一数组 ＝ 单一出处**）；③ **禁再读** `alignInfo.unplacedKeys.length` 或 `store.counters.unplaced`
				   当本区计数（旧写法正是 `#77` 的成因：对齐侧算一次、渲染侧再滤一次 ⇒ 两处各算）。 */
				var upList = [];
				var upN = 0;
				if (isUniverseTail) {
					for (var ui = 0; ui < alignInfo.unplacedKeys.length; ui++) {
						var ue = storeState.byKey[alignInfo.unplacedKeys[ui]];
						if (ue) unplacedStack.push(ue);   // 缺失/被丢弃 ⇒ 只少这一张（per-emitter 隔离）
					}
					upList = nsUnplacedRenderable(unplacedStack, upCompatPub);   /* ★批15：同判据过滤（唯一出处） */
					upN = upList.length;
					// ★批16（`#78`）：**把这一个数交给上报口**（`RENDER.unplacedRenderable`）——
					//   本行是"可渲染未定位数"的**唯一计算点**；上报 effect 只搬运、不重算 ⇒ 头行／
					//   会话汇总卡那行／降级门／降级行四处**同源同值**。取不到 compat 快照时
					//   `nsUnplacedRenderable` 仍是 fail-open（不过滤）⇒ 与老口径一致，不静默归零。
					try { storeState.spatial.upNRenderable = upN; storeState.spatial.upNRenderableSid = storeState.sessionId || null; } catch (eUp) { /* 忽略 */ }
				}
				if (isUniverseTail && upN) {
					// ★ `#A264` 文案定稿（**用户已定，逐字**）：`⚠ N 张卡找不到行落点 · no-anchor`
					//   ⚠️ 锚点 `data-notice-unplaced`（= 键数）**不变**；本改动**只改文本**（不动属性、不加样式）。
					unplacedHint = React.createElement("div", { style: { fontSize: 11, opacity: 0.75, padding: "0 4px" }, "data-notice-unplaced": String(upN) },
						"⚠ " + upN + " 张卡找不到行落点 · no-anchor");
					// ★批14（2026-10-17；仲裁 `#A642` Q4/Q5 裁 ＋ 用户逐字「默认就是折叠展示的 不用展开 但是
					//   每张卡片不能丢失 展开后不能遮挡残缺」）：**未定位区整组默认收起** —— 收起只渲染一行头，
					//   展开后**平铺全部 N 张（每张完整、不被裁切）**。
					//   ★批15（`#77`）：N ＝ `upN`（**同源过滤后**数组长度；见 `nsUnplacedRenderable()`），**不再**读对齐侧键数。
					//   硬口径（逐条遵守）：① `data-notice-unplaced`（计数锚点，上一行）**属性与文案一字不动**；
					//   ② 容器锚点 `data-notice-unplaced-block` **一字不动**；③ **零新 CSS 类名 / 零新 i18n 键 / 零新
					//   `localStorage` 键**（展开态复用模块级 `nsFoldExpandedGet/Set` 的 Map，与合成卡同机制）；
					//   ④ `nsNoFold`／命令·费用族豁免**一行不动** —— 本改动只改"默认是否展开"，不改"谁可以折叠"；
					//   ⑤ 状态属性复用既有 `data-fold-state`（合成卡同款），供机械判据读"fold/expand"。
					upKey = "unplaced#" + String(storeState.sessionId || "") + "#" + String(banner.__storeWatch);
					upExpanded = nsFoldExpandedGet(upKey);
					upSign = React.createElement("span", {
						className: "dsh-merged-count", "data-merged-count-badge": "1", "data-merged-count": String(upN),
						style: NS_COUNT_SIGN
					}, "共 " + upN + " 张 · " + (upExpanded ? "点击收起" : "点击展开"));
					upHead = React.createElement("div", {
						"data-fold-state": upExpanded ? "expand" : "fold",
						"data-fold-key": upKey,
						title: upExpanded ? "点击收起" : (upN + " 张未定位卡 · 点击展开"),
						onClick: function () { nsFoldExpandedSet(upKey, !upExpanded); upRing[1](function (v) { return v + 1; }); },
						style: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, cursor: "pointer" }
					}, unplacedHint, upSign);
				}
				// obs#3 段M（#A83 四）：**必须先算 hint 再判空气态** —— 原顺序在 `degradeHint` 赋值之前就用它
				//   （`var` 提升 ⇒ 该处恒 `undefined`）⇒ **无卡锚点会吞掉降级行**。
				// obs#3 段R ②（D1/D2/D3，用户 2026-09-17 口径 + 台账 #34）：**提示只覆盖真异常两态** ——
				//   `odAnomaly()` 给出 `stale-unrendered` / `pending-mismatch`（可机械判定）；**`overLimit>0` 不产生提示**；
				//   正常态**只留中性 PEND 行**（本行**不含「降级」字样**、且**不复述** PEND 行已有的"窗口外历史卡"内容 = 语义去重）。
				//   `fetch-failed`（连续取数失败）保留如实上报（属「该加载时不加载」家族；红线 6② 禁"报 OK 而功能坏"）。
				// ★0.11.19（b.1）：同 PEND 行口径 —— 本行按设计 b.1「**仅在调试开关下渲染**」保留（默认 0 DOM），
				//   锚点节点分支不再把 DEG 行混入流式正文；异常码仍由 `storeRenderState.degradeReason` /
				//   `odAnomaly()` / 状态卡区块（回合尾）如实可见（不静默化）。
				var degradeHint = null;
				try {
					var anomaly = odAnomaly(alignInfo);
					if (!anomaly && storeRenderState.degradeReason === "fetch-failed") anomaly = "fetch-failed";
					if (anomaly && isUniverseTail && noticeDebugOn()) {
						degradeHint = React.createElement("div", { style: { fontSize: 11, opacity: 0.65, padding: "0 4px" }, "data-notice-degrade": String(anomaly) },
							OD_ANOMALY_TEXT[anomaly] || ("⚠ 卡片渲染异常（" + anomaly + "）"));
					}
				} catch (e2) { degradeHint = null; }
				// ★0.11.19（b.1，用户 2026-11-27 口径之一）：**状态卡区块只回回合尾** ——
				//   锚点节点分支**不再构造** `stateCardBlock`（流式期不出现、不与正文/思考重合、不随活动漂移）；
				//   唯一渲染点改为 `HistoryTurnTail` 的 `residentBlock`（回合尾；见本文件 `HistoryTurnTail` 内
				//   `★0.11.19（b.1）` 常驻块处）。诊断属性 `data-notice-statecard-*` 与聚合 JSON 原样保留在尾块。
				//   ⇒ 流式期本分支恒 `null`；官方 `turn/end` 发布 `turn-tail` 行后固定出现在最新回合尾。
				var stateCardBlock = null;
				var nsHasBody = !!(stack.length || upN || pendingHint || degradeHint || unplacedHint || stateCardBlock);   /* ★批15：`#77` ⇒ `upN`（同源） */
				if (!nsHasBody) return null; // 渲染空气（R8；宿主对空 flowItem 不占布局）
				// T2-b 件D：**未定位区**（标题 + 卡片本体；`data-notice-unplaced` = 计数锚点、
				//   `data-notice-unplaced-block` = 区块容器锚点 ⇒ 两者都是**机器判据锚点**）—— 属性与文案**一字未改**
				var nsUnplacedBlock = (unplacedHint || upN) ? React.createElement(
					"div",
					{ style: { display: "flex", flexDirection: "column", gap: 8 }, "data-notice-unplaced-block": "1", "data-notice-tail": String(tailArm || "none") },
					upHead || unplacedHint,
					// ★批14：**默认收起 ⇒ 卡片一条都不渲染**（不丢失：展开即全量平铺；计数恒可见 ⇒ 不静默）
					upExpanded ? upList.map(function (ent, idx) {
						return React.createElement(NoticeBannerView, {
							key: String(banner.__storeWatch) + "#u" + idx + "#" + (ent.kind || ""),
							node: { key: (node && node.key ? String(node.key) : "") + "#u" + idx, id: node && node.id, kind: "notice-banner", data: ent },
							t: props.t
						});
					}) : null
				) : null;
				// ★甲1 §2.1：**折叠合成卡** —— "可折叠族 ≥2 张"时把多张合成 1 张；
				//   命令·费用族（`nsNoFold`）**不参与合成**，保持独立完整渲染（**不被带值裁**）。
				//   ★修3（2026-10-13）：**判定与"尾锚资格"解耦** —— 旧条件 `isUniverseTail && stack.length >= 2`
				//   使**非尾栈永不合并**（与修2(a) 同根）⇒ 同一批卡"有时折叠、有时全展"（段1 §C-1 对撞）。
				var nsMerged = null, nsCards = stack, nsFoldN = 0;
				var nsPlan = nsFoldPlan(stack);
				if (nsPlan.merged) {
					nsFoldN = nsPlan.fold.length;
					nsMerged = React.createElement(NoticeMergedCard, {
						key: String(banner.__storeWatch) + "#merged", ents: nsPlan.fold,
						stateKey: nsFoldStateKey(storeState.sessionId, banner.__storeWatch),   /* ★修4①：状态键＝会话#锚点（不随卸载丢） */
						nodeKey: (node && node.key ? String(node.key) : ""), nodeId: node && node.id, t: props.t
					});
					nsCards = nsPlan.keep;
				}
				// 文档序（obs#3 段M `#A83` 三）：**卡片（合成卡在首）→ 未定位区 → 状态卡区块 → PEND → DEG**
				var nsCardsKeys = nsEntryKeysOf(nsCards);   /* ★修4②：普通路径同用稳定身份 key（原为 `"#"+idx`） */
				var nsChildren = [nsMerged].concat(nsCards.map(function (ent, idx) {
					return React.createElement(NoticeBannerView, {
						key: String(banner.__storeWatch) + "#" + (nsCardsKeys[idx] || ("c" + idx)),
						node: { key: (node && node.key ? String(node.key) : "") + "#" + (nsCardsKeys[idx] || ("c" + idx)), id: node && node.id, kind: "notice-banner", data: ent },
						t: props.t
					});
				})).concat([nsUnplacedBlock, stateCardBlock, pendingHint, degradeHint]);
				/* ★notice-scroll **步 2**（2026-10-11 用户签字「豁免（附四条硬约束）」）：**浮层与留白带已删**
				   ⇒ 尾锚与非尾锚**同一 in-flow 结构**；贴底位改由**中间件补滚**在渲染完成后补一次。 */
				/* ★0.11.65：尾锚条目增长**不再主动申报补滚** —— 只由卡挂载/卡长高触发（本条只保留 in-flow 结构）。 */
				/* ★0.11.20（P3b ③ 骨架）：**尾锚栈底部安全间距**（仅自家渲染层；量不到/开关关 ⇒ 0）。
				   目的：让底部交互卡可被滚到输入区/快捷条上方（宿主未让位时才补，见 nbMeasureInsets 口径）。 */
				var __nbPad = isUniverseTail ? nbBottomPad() : 0;
				return React.createElement("div", { "data-notice-stack": "1", "data-notice-stack-kind": "node", "data-notice-bottom-pad": __nbPad ? String(__nbPad) : undefined, style: { display: "flex", flexDirection: "column", gap: 8, paddingBottom: __nbPad ? (__nbPad + "px") : undefined } }, nsChildren);
			}
			if (!banner || typeof banner !== "object") return null;
			var key = node && node.key != null ? String(node.key) : (node && node.id != null ? String(node.id) : "");
			var tick = React.useState(0);
			var setTick = tick[1];
			/* ★0.11.54（P4m）：队列卡手动收起态（cardId 级；session 内存 Map）。 */
			var __qKey = "";
			try { __qKey = String((banner && banner.cardId) || (node && node.key) || ""); } catch (eQK) { __qKey = ""; }
			var __qCollapsed = !!(__qKey && NB_Q_COLLAPSED[__qKey]);
			var __qSetCollapsed = function (v) {
				try { if (v) NB_Q_COLLAPSED[__qKey] = 1; else delete NB_Q_COLLAPSED[__qKey]; } catch (eQS) { /* 忽略 */ }
				try { setTick(function (x) { return x + 1; }); } catch (eQT) { /* 忽略 */ }
			};
			var kind = banner.kind === "cost" ? "cost" : banner.kind === "queue" ? "queue" : banner.kind === "balance" ? "balance" : banner.kind === "error" ? "error" : banner.kind === "ledger" ? "ledger" : banner.kind === "costs" ? "costs" : banner.kind === "status" ? "status" : banner.kind === "restart" ? "restart" : banner.kind === "install" ? "install" : banner.kind === "compat" ? "compat" : "notify";
			// ★ obs3S7 段 2b-G1-a 件2②（T15；仲裁 `#A15` 已批）：**逐卡身份暴露到 DOM** —— **纯属性、零外观/位置改动**。
			//   值 = 发射侧给的 `banner.cardId`（`banner-kit` 已声明的可选契约键，32 hex / 小写；**不新增契约键**）；
			//   发射侧未给（现网仅 `dsh-cost-guard` 一家在写）⇒ **空串** —— 属性**仍在位**，故探针可机械判别
			//   "属性在位 vs 缺失"（正控：撤掉本属性 ⇒ 探针必红）；非空覆盖率由探针**如实申报**，不得当缺陷掩盖。
			var noticeCardIdAttr = (typeof banner.cardId === "string" && banner.cardId) ? banner.cardId : "";
			/* ★0.11.47（P4f）：卡首渲染时刻（queue/restart 交互卡）—— LAT 诊断 lastDelta = 渲染 − banner 事件。 */
			try {
				if (banner && (banner.kind === "queue" || banner.kind === "restart" || banner.kind === "install")) {
					NOTICE_LAT_DIAG.cardRenderedAt = Date.now();
					if (NOTICE_LAT_DIAG.bannerEventAt > 0) NOTICE_LAT_DIAG.lastDelta = Math.round(NOTICE_LAT_DIAG.cardRenderedAt - NOTICE_LAT_DIAG.bannerEventAt);
				}
			} catch (eLAT2) { /* 忽略 */ }
			// v0.11.4 (阶段 1 · B1): 适配状态横幅 (kind=compat, 契约 §8) —— 两档 severity 走两套家族色
			//   (degraded = cost 琥珀 / blocked = error 红), 故 PALETTE 查表按 severity 选键;
			//   data-family 仍是 "compat" (家族标记), 浅色主题着色用 data-severity 区分 (见 INJECTED_CSS)。
			var compatSeverity = kind === "compat" && banner.severity === "blocked" ? "blocked" : "degraded";
			var compatState = React.useState({ phase: "idle", hostVersion: "", signature: "", globalState: "", error: null });
			var compat = compatState[0];
			var setCompat = compatState[1];
			// ★批15（`#77`）：**发布本卡 status 快照**给未定位区（尾锚点）⇒ 计数与渲染**读同一份判据输入**、
			//   不再"对齐侧算一次、渲染侧再滤一次"。发布是纯内存广播（零请求、零新键；订阅者异常被吞）。
			React.useEffect(function () {
				if (kind !== "compat") return undefined;
				if (compat.phase === "idle" && !compat.globalState) return undefined;   /* 初始空态不覆盖共享快照 */
				nsCompatPublish(compat);
				return undefined;
			}, [kind, compat]);
			// 挂载即向 /host-compat/status 拉**一次** (零 token, 无轮询/无定时器):
			//   ① 取当前 hostVersion + capabilitySignature (RD-14 追加字段) 供「本版本不再提示」回传;
			//   ② 若 §5 dismiss 记录与当前 (hostVersion + capabilitySignature) **一致** ⇒ 本横幅已是
			//      「用户已关闭」的那个版本 (页面刷新后会从会话事件里重放), 本地直接降级为「已关闭」占位。
			//   kind !== "compat" 的家族一律不受影响 (D11: 不动既有渲染路径)。
			React.useEffect(function () {
				if (kind !== "compat") return undefined;
				var alive = true;
				compatRpc("status", {}).then(function (res) {
					if (!alive) return;
					if (!res || res.ok !== true || !res.value || typeof res.value !== "object") return; // 失败: 保持原样, 不报错
					var v = res.value;
					var hv = v.host && v.host.version ? String(v.host.version) : "";
					var sig = typeof v.capabilitySignature === "string" ? v.capabilitySignature : "";
					var d = v.dismiss && typeof v.dismiss === "object" ? v.dismiss : null;
					var off = !!(d && String(d.hostVersion || "") === hv && String(d.capabilitySignature || "") === sig);
					// ★批14（2026-10-17；仲裁 `#A642` Q1 裁）：**同时记住全域 `state`** —— 用于"全 OK 不渲染"判据
					//   （`status.value.state` 是契约 §5 既有键，`:224` 现读在位 ⇒ **零新键、零新请求**）。
					var gs = (typeof v.state === "string") ? v.state : "";
					setCompat(function (prev) {
						return { phase: off ? "done" : prev.phase === "busy" ? "busy" : "idle", hostVersion: hv, signature: sig, globalState: gs, error: prev.error };
					});
				});
				return function () { alive = false; };
			}, [key, kind]);
			/** §8「本版本不再提示」: 先 status 取当前签名 (RD-14) → 再 dismiss 写回 §5 dismiss */
			var dismissCompat = function () {
				if (compat.phase === "busy" || compat.phase === "done") return;
				setCompat(function (prev) { return { phase: "busy", hostVersion: prev.hostVersion, signature: prev.signature, globalState: prev.globalState || "", error: null }; });
				compatRpc("status", {}).then(function (res) {
					if (!res || res.ok !== true || !res.value || typeof res.value !== "object") {
						var e1 = (res && res.error) || {};
						setCompat(function (prev) {
							return { phase: "error", hostVersion: prev.hostVersion, signature: prev.signature, globalState: prev.globalState || "", error: String(e1.code || "unknown") + "：" + String(e1.message || "读取适配状态失败") };
						});
						return;
					}
					var v = res.value;
					var hostVersion = v.host && v.host.version ? String(v.host.version) : "";
					// RD-14: 当前签名取 status 的追加字段; **缺失 ⇒ 空串**(服务端用当前签名兜底), 不抛不报错
					var sig = typeof v.capabilitySignature === "string" ? v.capabilitySignature : "";
					compatRpc("dismiss", { hostVersion: hostVersion, capabilitySignature: sig }).then(function (res2) {
						if (res2 && res2.ok === true) {
							setCompat({ phase: "done", hostVersion: hostVersion, signature: sig, globalState: (compat && compat.globalState) || "", error: null });
							return;
						}
						var e2 = (res2 && res2.error) || {};
						setCompat(function (prev) {
							return { phase: "error", hostVersion: hostVersion, signature: sig, globalState: prev.globalState || "", error: String(e2.code || "unknown") + "：" + String(e2.message || "记录失败") };
						});
					});
				});
			};
			// v0.6.0: ledger 会话账本默认折叠 (节省空间, 多张卡不刷屏);
			// v0.6.2: costs 多会话费用 (dsh-sessions-cost) 同样默认折叠 (明细行多, 一行只露窗口合计);
			// v0.6.3: costs 展开态 = SessionCostList 手风琴 (每会话一行可展开, 每类型一行明细, 不省略, 可滚动)
			// 用户手动展开 (map=false) 后保持展开, 再次点击折叠 (map=true)
			var defaultCollapse = nbInitialCollapsed(banner, kind);
			var collapsed = key !== "" && (defaultCollapse ? collapseByKey.get(key) !== false : collapseByKey.get(key) === true);
			if (banner && banner.__forceFold) collapsed = true;
			// 队列横幅 (kind=queue) 的可编辑面板开关 (v0.4.0): 内嵌实时任务队列,
			// 排队任务可编辑/取消/立即派发, 已派发只读。
			// v0.5.1: banner.openPanel===true (queue_list 注入) → 横幅出现即展开手风琴面板
			var panelState = React.useState(banner && banner.openPanel === true);
			var panelOpen = panelState[0];
			var setPanelOpen = panelState[1];
			var fam = nsFamOf(banner);
			// ★0.13.0（方案 B）：**有注册表 ⇒ descriptor 取 palette/label/icon**；NB_TYPES null（旧服务端）⇒ 逐字旧表。
			//   `data-family` 用 `fam`（= entry.family||kind；install ⇒ restart）；`data-notice-palette` = descriptor.paletteKey。
			var desc = nbTypeOfEntry(banner);
			var p = desc ? (desc.palette || PALETTE.notify) : (PALETTE[kind === "compat" ? (compatSeverity === "blocked" ? "compatBlocked" : "compatDegraded") : fam] || PALETTE.notify);
			var badge = desc ? (desc.label || "通知") : (BADGES[fam] || "通知");
			if (kind === "balance") {
				var _vv = banner.variant || banner.mode; badge = _vv === "detail" ? "余额明细" : _vv === "session" ? "会话费用" : _vv === "stats" ? "参数统计" : _vv === "test" ? "计算验证" : "余额";
			}
			// compat 两档不同图标 (degraded 🧩 / blocked ⛔, 用户 D5 裁定); 其余家族照旧
			var icon = desc ? (desc.icon || "") : (kind === "compat" ? (compatSeverity === "blocked" ? "⛔" : "🧩") : (ICONS[fam] || ""));
			var meta = metaOf(banner);
			// v0.11.4: compat 的正文在 payload.body (契约 §8, 非 lines) ⇒ 归一为单行, 复用既有 lines 渲染路径
			var lines = kind === "compat"
				? (Array.isArray(banner.items) && banner.items.length > 0 ? [] : (typeof banner.body === "string" && banner.body ? [banner.body] : []))
				: (Array.isArray(banner.lines) ? banner.lines : []);
			var stats = Array.isArray(banner.stats) ? banner.stats : [];
			// 2026-12-08（重启卡选项线，计划 e 节）：历史卡面兜底 —— 0.3.1 生成的 restart 卡 stats 值可能含
			// "undefined"（0.3.2 已从写入侧修掉）；客户端渲染不把 undefined/NaN/[object Object] 直接上屏，标「—」。
			if ((kind === "restart" || kind === "install") && stats.length > 0) {
				stats = stats.map(function (s) {
					if (!s || typeof s !== "object") return s;
					var sv = s.value == null ? "" : String(s.value);
					if (!/undefined|NaN|\[object Object\]/i.test(sv)) return s;
					return Object.assign({}, s, { value: sv.replace(/undefined|NaN|\[object Object\]/gi, "—") });
				});
			}
			// ★ W10j 0.11.8：0.3.4-0.3.7 期新标签 ledger 卡显示兼容（display-only；0.3.8/≤0.3.3 旧格式与其它家族不触碰）
			var ledgerCompat = null;
			if (kind === "ledger" && stats.length > 0) {
				ledgerCompat = ledgerLegacyTeamCompat(stats);
				if (ledgerCompat && Array.isArray(ledgerCompat.stats) && ledgerCompat.stats.length > 0) stats = ledgerCompat.stats;
			}
			var kv = Array.isArray(banner.kv) ? banner.kv : [];
			var title = banner.title || "";
			var subtitle = typeof banner.subtitle === "string" && banner.subtitle ? banner.subtitle : "";
			// 折叠摘要关键值: 优先 key 标记 (结论), 否则首个 strong, 否则首个统计格值
			var keyValue = "";
			for (var si = 0; si < stats.length; si++) {
				if (stats[si].key) { keyValue = stats[si].value; break; }
			}
			if (!keyValue) {
				for (var sj = 0; sj < stats.length; sj++) {
					if (stats[sj].strong) { keyValue = stats[sj].value; break; }
				}
			}
			if (!keyValue && stats.length > 0) keyValue = stats[0].value;
			// v0.11.1 (⑭, 2026-09-06): ledger 折叠行 = 「含树合计」+ 差值 + 精简 (用户定稿样式A) —
			//   · 折叠态去副题小字 (会话id/档位/命中率 → 展开态才显示, 见下方标题行渲染);
			//   · 主数字 = 第1格「合计预估」(本会话) + 第4格「含子 agent」子树合计 (账本口径, 不双计),
			//     有树时主数字套淡青绿胶囊底 (无文字标识); 无子会话 = 仅本会话合计、无胶囊 (与旧观感一致);
			//   · 差值 = 第2格「本回合」较上次 (自身口径, 与展开第2格一致; 首次记账 "—" 不显示);
			//   数据源 = banner payload stats (服务端已含, 零 RPC); 解析失败 → 降级叶子形态。
			var ledMain = null; // { text, chip, title }
			var ledDelta = null;
			if (kind === "ledger" && stats.length > 0) {
				var treeStat2 = null;
				for (var tl = 0; tl < stats.length; tl++) { if (stats[tl].label === "含子 agent") { treeStat2 = stats[tl]; break; } }
				var ownNum2 = parseFloat(String(stats[0].value || "").replace(/[^0-9.]/g, ""));
				var chip2 = null;
				if (treeStat2 && isFinite(ownNum2)) {
					var tv2 = String(treeStat2.value || "");
					var mTree = tv2.match(/树合计\s*[+＋−-]?\s*¥?\s*([\d,.]+)/);
					var mCnt = tv2.match(/(\d+)\s*个/);
					var treeNum2 = mTree ? parseFloat(String(mTree[1]).replace(/,/g, "")) : NaN;
					if (isFinite(treeNum2)) {
						chip2 = {
							sumText: "¥" + (Math.round((ownNum2 + treeNum2) * 100) / 100).toFixed(2),
							count: mCnt ? mCnt[1] : "N",
							ownText: "¥" + ownNum2.toFixed(2),
							treeText: "¥" + treeNum2.toFixed(2)
						};
					}
				}
				if (chip2) {
					ledMain = { text: chip2.sumText, chip: true, title: "合计 " + chip2.sumText + " = 本会话 " + chip2.ownText + " + " + chip2.count + " 个子 agent " + chip2.treeText + "（账本口径 · 不双计）" };
				} else {
					ledMain = { text: stats[0].value || "", chip: false, title: "" };
				}
				for (var dl = 0; dl < stats.length; dl++) { if (stats[dl].label === "本回合") { ledDelta = stats[dl].value && stats[dl].value !== "—" ? stats[dl].value : null; break; } }
				if (ledDelta == null && stats.length > 1) ledDelta = stats[1].value && stats[1].value !== "—" ? stats[1].value : null;
				keyValue = ""; // ledger 折叠行走专用簇渲染 (下方 header 分支)
			}
			// ============ v0.7: cost v2 双模式 (banner.modes 存在即 v2 布局) ============
			var v2 = kind === "cost" && Array.isArray(banner.modes) && banner.modes.length >= 2;
			var v2TitleColor = v2 ? (banner.status === "A" ? "#ef4444" : banner.status === "B" ? "#22c55e" : "#b45309") : null;
			var turnsN = typeof banner.turns === "number" ? banner.turns : 5;
			var fmtMoney2 = function (n) { return typeof n === "number" ? "¥" + (Math.round(n * 100) / 100).toFixed(2) : "—"; };
			var fmtTokens2 = function (n) { return typeof n === "number" ? Math.round(n / 1000).toLocaleString("zh-CN") + "k" : "—"; };
			var modeChip = function (conclusion) {
				// v0.7.3: 淡色背景 + 深色文字 (浅色主题友好, 深色主题同样醒目)
				return conclusion === "switch"
					? { t: "切换", c: "#92400e", bg: "#fde68a", bd: "#d97706" }
					: { t: "继续", c: "#14532d", bg: "#bbf7d0", bd: "#16a34a" };
			};
			// 按钮: /handoff 仅在"建议切换"面板显示; /costguard-stats 常驻裸数据行右侧。
			// 填输入框: 官方 inputActions.setDraft 优先 (会话槽 props), DOM 兜底; 已有文字 → 开头插入 "text "。
			var inputActions = props && props.inputActions;
			var fillHandoff = function () {
				var cur = composerDraftText();
				var next = cur ? "/handoff " + cur : "/handoff";
				if (inputActions && typeof inputActions.setDraft === "function") inputActions.setDraft(next);
				else writeComposerDom(next);
				focusComposer();
			};
			// v0.8.1: 按钮改为 /costguard-test (计算验证, 与"是否切换"判断最相关); /costguard-stats 命令保留, 可手动调用
			var fillTest = function () {
				if (inputActions && typeof inputActions.setDraft === "function") inputActions.setDraft("/costguard-test");
				else writeComposerDom("/costguard-test");
				focusComposer();
			};
			var raw = banner.raw || {};
			var v2Body = v2 ? React.createElement("div", null,
				// 区域二: 双建议面板 (固定左右两列)
				React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, margin: "8px 0 6px" } },
					banner.modes.map(function (m, i) {
						var chip = modeChip(m.conclusion);
						var rows = [
							["继续 " + turnsN + " 回合", fmtMoney2(m.continue5), "strong"],
							["切换 " + turnsN + " 回合", fmtMoney2(m.switch5), ""],
							["切换可省", fmtMoney2(m.diff), "diff"]
						];
						return React.createElement("div", { key: i, className: "dsh-mode", style: { background: "var(--dsh-mode-bg)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 10, padding: "8px 10px", minWidth: 0, display: "flex", flexDirection: "column", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" } },
							React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600, color: p.body, marginBottom: 4 } },
								React.createElement("span", { style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, m.name + (m.tag ? "（" + m.tag + "）" : "")),
								React.createElement("span", { style: { marginLeft: "auto", flex: "none", fontSize: 12, fontWeight: 700, padding: "0 10px", lineHeight: "20px", borderRadius: 10, letterSpacing: 0.3, color: chip.c, background: chip.bg, border: "1px solid " + chip.bd, boxShadow: "0 1px 6px rgba(0,0,0,0.2)", fontVariantNumeric: "tabular-nums" } }, chip.t)
							),
							rows.map(function (row, j) {
								return React.createElement("div", { key: j, style: { display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, lineHeight: 1.75, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" } },
									React.createElement("span", { style: { color: p.meta, flex: "none" } }, row[0]),
									React.createElement("span", { style: { fontWeight: 700, ...(row[2] === "strong" ? { color: p.accent } : row[2] === "diff" ? { color: "#b45309" } : { color: "var(--dsw-alias-label-primary, #eceff4)" }) } }, row[1])
								);
							}),
							m.conclusion === "switch"
								? React.createElement("div", { className: "dsh-hbtn", role: "button", title: "把 /handoff 填入输入框 (执行前可编辑)", onClick: fillHandoff, style: { marginTop: 5, alignSelf: "flex-end", fontSize: 11, padding: "0 10px", lineHeight: "22px", borderRadius: 8, background: "#fde68a", border: "1px solid #d97706", color: "#92400e", boxShadow: "0 1px 6px rgba(0,0,0,0.2)", cursor: "pointer", fontWeight: 700, userSelect: "none", transition: "all .2s ease" } }, "执行 /handoff")
								: null
						);
					})
				),
				// 区域三: 左下裸数据 + 右下 /costguard-stats 按钮
				React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, marginTop: 4 } },
					React.createElement("div", { style: { flex: 1, minWidth: 0, color: p.meta, fontSize: 11, lineHeight: 1.6 } },
						"当前回合 ", React.createElement("b", { style: { color: p.body, fontWeight: 600, fontVariantNumeric: "tabular-nums" } }, fmtMoney2(raw.turn)),
						" · 累计 ", React.createElement("b", { style: { color: p.body, fontWeight: 600, fontVariantNumeric: "tabular-nums" } }, fmtMoney2(raw.cum)),
						" · 上下文 ", React.createElement("b", { style: { color: p.body, fontWeight: 600, fontVariantNumeric: "tabular-nums" } }, fmtTokens2(raw.ctx)),
						" · 回合 ", React.createElement("b", { style: { color: p.body, fontWeight: 600, fontVariantNumeric: "tabular-nums" } }, raw.turns)
					),
					React.createElement("span", { className: "dsh-sbtn", role: "button", title: "查看 cost-guard 计算验证", onClick: fillTest, style: { flex: "none", fontSize: 11, padding: "0 10px", lineHeight: "22px", borderRadius: 8, background: "#fde68a", border: "1px solid #d97706", color: "#92400e", boxShadow: "0 1px 6px rgba(0,0,0,0.2)", cursor: "pointer", fontWeight: 700, userSelect: "none", transition: "all .2s ease" } }, "/costguard-test")
				),
				// 底部辅助说明 (仅状态 C)
				banner.helper
					? React.createElement("div", { style: { marginTop: 6, color: "#b45309", fontSize: 12, lineHeight: 1.6, borderTop: "1px dashed rgba(245,158,11,0.25)", paddingTop: 5 } }, banner.helper)
					: null
			) : null;
			// ═══ v0.11.11（2026-11-27 账本卡重设计）：折叠事实行 ＋ 展开态二级折叠 ＋ 两列 ═══
			// 契约：docs/UI改动流程.md 第五节（折叠态统一 56px、事实行至少一项可读事实、禁空行）。
			var detailState = React.useState(false);
			var detailOpen = detailState[0];
			var setDetailOpen = detailState[1];
			/** 卡片时刻（北京 HH:MM）；取不到返回空串（由来源/状态兜底，禁空事实行）。 */
			var foldClock = (function () {
				var ms = Number(banner.at || banner.time || 0);
				if (!isFinite(ms) || ms <= 0) return "";
				try { var d = new Date(ms + 8 * 3600 * 1000); var p2 = function (x) { return (x < 10 ? "0" : "") + x; }; return p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()); } catch (e) { return ""; }
			})();
			var foldFacts = [];
			var pushFact = function (label, value, accent, title, fkey) {
				if (value === undefined || value === null || String(value) === "") return;
				foldFacts.push({ label: label ? String(label) : "", value: String(value), accent: accent === true, title: title ? String(title) : "", key: fkey ? String(fkey) : (label ? String(label) : "") });
			};
			var yuan2 = function (n) { var v = Number(n); return isFinite(v) ? "¥" + (Math.round(v * 100) / 100).toFixed(2) : ""; };
			if (kind === "ledger") {
				var fgText = "";
				for (var fgi = 0; fgi < stats.length; fgi++) { if (stats[fgi] && stats[fgi].label === "峰谷拆分") { fgText = String(stats[fgi].value || ""); break; } }
				var mpk = fgText.match(/峰\s*¥?\s*([\d.]+)/);
				var mvl = fgText.match(/谷\s*¥?\s*([\d.]+)/);
				// v0.11.18（用户 2026-11-27）：峰谷拆分里的「未归属」（未观测到时段、按高峰价保守计入）
				// 不再单独露出一个词，直接并入「峰」显示 ⇒ 峰+谷 与 本回合增量恒等，细节放悬停说明。
				var mres = fgText.match(/未归属\s*¥?\s*([\d.]+)/);
				var resVal = mres ? parseFloat(mres[1]) : 0;
				if (resVal > 0) {
					var peakVal = (mpk ? parseFloat(mpk[1]) : 0) + resVal;
					pushFact("峰", "¥" + (Math.round(peakVal * 100) / 100).toFixed(2), true, "含未归属 ¥" + resVal.toFixed(2) + "：部分 token 未观测到时段，按高峰价保守计入", "peak");
					if (mvl) pushFact("谷", "¥" + mvl[1], true, "", "valley");
				} else {
					if (mpk) pushFact("峰", "¥" + mpk[1], true, "", "peak");
					if (mvl) pushFact("谷", "¥" + mvl[1], true, "", "valley");
				}
				// 额度快照：v0.3.10 载具＝已登记 stats 格「额度快照」（banner-kit 字段门禁不接受未登记顶层键）
				for (var qsi = 0; qsi < stats.length; qsi++) {
					var qst = stats[qsi];
					if (qst && qst.label === "额度快照" && qst.value) { pushFact("", String(qst.value), false, typeof qst.note === "string" ? qst.note : "", "quota"); break; }
				}
				if (foldFacts.length === 0 && ledDelta) pushFact("本回合", ledDelta, true, "", "delta");
				if (foldFacts.length === 0 && subtitle) pushFact("会话", String(subtitle).split(" · ")[0]);
			} else if (kind === "queue") {
				if (banner.taskId != null) pushFact("任务", "#" + banner.taskId);
				var qlines = Array.isArray(banner.lines) ? banner.lines.join(" ") : "";
				var qmode = qlines.indexOf("等低谷") >= 0 ? "等低谷" : (qlines.indexOf("立即") >= 0 ? "立即派发" : (typeof banner.text === "string" ? banner.text : ""));
				pushFact("状态", qmode);
				pushFact("时刻", foldClock);
			} else if (kind === "restart") {
				pushFact("原因", banner.reason);
				// 2026-12-08：折叠事实行按真实相位（panelPhase）显示；payload.phase 是旧客户端兼容别名，不能直接用。
				var phaseMap = { confirm: "待确认", "confirm-force": "待确认强制", scheduled: "已排程", ready: "等待重启", observing: "静默观察", draining: "停稳中", exiting: "退出中", resumed: "已重启", cancelled: "已取消", timedout: "已超时", error: "出错", invalid: "已失效" };
				var phaseView = banner.panelPhase || banner.phase;
				if (phaseView) pushFact("阶段", phaseMap[phaseView] || phaseView);
				if (typeof banner.remainSec === "number") pushFact("剩余", banner.remainSec + "s");
				pushFact("时刻", foldClock);
			} else if (kind === "install") {
				// ★0.13.0（方案 B）：优雅安装卡事实行 —— 目标/阶段/耗时/时刻（stats 优先；缺省 subtitle/lines）
				var insPhaseRaw = banner.panelPhase || banner.phase || "";
				var insPhaseMap = { preflight: "施工前检查", draining: "等待步骤收口", quiescing: "等待辅助请求收口", quiesced: "已静默", applying: "安装中", verifying: "验证中", "rolling-back": "回滚中", releasing: "放行中", done: "已完成", failed: "已失败", cancelled: "已取消" };
				var insTarget = installStatOf(stats, "目标") || (typeof banner.subtitle === "string" ? banner.subtitle : "");
				var insElapsed = installStatOf(stats, "耗时");
				pushFact("目标", insTarget);
				pushFact("阶段", insPhaseMap[insPhaseRaw] || insPhaseRaw);
				pushFact("耗时", insElapsed);
				pushFact("时刻", foldClock);
			} else if (kind === "notify") {
				if (typeof banner.elapsedMs === "number") pushFact("用时", Math.max(1, Math.round(banner.elapsedMs / 1000)) + "s");
				var reasonMap = { completed: "完成", interrupted: "中断", failed: "失败", canceled: "取消" };
				if (banner.reason) pushFact("结果", reasonMap[banner.reason] || banner.reason);
				if (banner.turn != null) pushFact("回合", "#" + banner.turn);
				pushFact("时刻", foldClock);
			} else if (kind === "cost") {
				var craw = banner.raw && typeof banner.raw === "object" ? banner.raw : {};
				if (typeof craw.turn === "number") pushFact("本回合", yuan2(craw.turn));
				if (typeof craw.ctx === "number") pushFact("上下文", Math.round(craw.ctx / 1000) + "k");
				var stMap = { A: "建议切换", B: "建议继续", C: "超限" };
				if (banner.status) pushFact("状态", stMap[banner.status] || banner.status);
				pushFact("时刻", foldClock);
			} else if (kind === "balance") {
				var mu = String(banner.subtitle || "").match(/可用[:：]\s*(\S+)/);
				if (mu) pushFact("可用", mu[1]);
				if (stats.length > 0 && stats[0] && stats[0].label) pushFact(stats[0].label, stats[0].value);
				pushFact("时刻", foldClock);
			} else if (kind === "compat") {
				var itemsArr = Array.isArray(banner.items) ? banner.items : [];
				var okN = 0, badN = 0;
				for (var ci2 = 0; ci2 < itemsArr.length; ci2++) {
					var ist = String((itemsArr[ci2] && (itemsArr[ci2].state || itemsArr[ci2].status)) || "").toUpperCase();
					if (ist === "OK") okN += 1; else if (ist === "DEGRADED" || ist === "BLOCKED" || ist === "SKIPPED") badN += 1;
				}
				if (itemsArr.length) { pushFact("OK", okN); pushFact("降级", badN); }
				pushFact("时刻", foldClock);
			} else if (kind === "error") {
				pushFact("来源", banner.source);
				pushFact("时刻", foldClock);
			} else if (kind === "costs") {
				if (Array.isArray(banner.sessions)) pushFact("会话", banner.sessions.length + " 个");
				pushFact("时刻", foldClock);
			}
			// 判据 12：事实行不得为空 ⇒ 兜底来源/状态（仍读不到时刻时）
			if (foldFacts.length === 0) pushFact("来源", badge || kind);
			/** 事实段（窄屏第二行与宽屏内联共用一份数组；CSS 互斥显示）。 */
			var renderFacts = function (cls) {
				var kids = [];
				for (var fi2 = 0; fi2 < foldFacts.length; fi2++) {
					var f = foldFacts[fi2];
					if (fi2 > 0) kids.push(React.createElement("span", { key: "fd" + fi2, className: "dot" }, "·"));
					kids.push(React.createElement("span", { key: "fm" + fi2, className: "m" + (f.accent ? " p" : ""), title: f.title || undefined, "data-notice-fact": f.key || "v" },
						f.label ? (f.label + " ") : null,
						React.createElement("b", null, f.value)));
				}
				return React.createElement("div", { className: cls, "data-notice-fold-facts": String(foldFacts.length) }, kids);
			};
			var factsRow = renderFacts("dsh-nb-facts");
			var factsInline = renderFacts("dsh-nb-ifact");
			/** 统计格网格（非 ledger 展开态原样；ledger 收进明细二级折叠）。 */
			var renderStatsGrid = function () {
				if (stats.length === 0) return null;
				return React.createElement(
					"div",
					{ style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 6, marginBottom: 4 }, "data-notice-ledger-stats": ledgerCompat ? "compat4" : "raw" },
					stats.map(function (s, i) {
						return React.createElement(
							"div",
							{
								key: i,
								className: "dsh-stat",
								"data-notice-ledger-stat-label": String((s && s.label) || ""),
								style: {
									background: s.bg || "var(--dsh-stat-bg)",
									border: s.border || "1px solid rgba(255,255,255,0.06)",
									borderRadius: 8,
									padding: "5px 10px",
									backdropFilter: "blur(4px)",
									WebkitBackdropFilter: "blur(4px)"
								}
							},
							React.createElement("div", { style: { color: p.meta, fontSize: 11 } }, s.label),
							React.createElement(
								"div",
								{
									style: {
										fontSize: s.size || 14,
										fontWeight: 700,
										marginTop: 1,
										fontVariantNumeric: "tabular-nums",
										...(s.color ? { color: s.color } : s.strong ? { color: THEME_ACCENT } : {})
									}
								},
								s.value,
								s.note ? React.createElement("small", { style: { fontWeight: 500, color: p.meta, fontSize: 11, marginLeft: 3 } }, s.note) : null
							)
						);
					})
				);
			};
			/** 键值行（非 ledger 展开态）。
			 *  ★0.11.56（cost 卡手机端换行修复，2026-11-28 用户口述「这个卡片在手机上换行有问题 不好看」）：
			 *  **值是纯金额的行**（`¥123.45`，当前仅 /cost 的 `子 agent · <label>` 行）改两列 —— 标签可换行
			 *  （`flex:1 1 auto;min-width:0`）＋ 金额不换行右对齐（`flex:0 0 auto;white-space:nowrap`）。
			 *  旧写法标签 `flex:none` ＋ 卡根 `break-word` ⇒ 长标签把金额列挤到 **7px**、`¥5.45` 逐字折 3–5 行，
			 *  标签本身越出卡缘 100–160px（生产 390/430 真 DOM 复现，用户手机实拍 IMG_7035）。
			 *  非金额行（长文本值）逐字不变；桌面 680px 读数与旧版逐项相等（真 Chromium 对撞）。
			 *  机械锚点：金额行 `className="dsh-kv-amt"`（只增，供探针/判据定位）。 */
			var KV_AMOUNT_RE = /^¥\s?[\d,]+(?:\.\d+)?$/;
			var renderKvRows = function () {
				if (kv.length === 0) return null;
				return React.createElement(
					"div",
					{ style: { color: p.body, marginTop: 4 } },
					kv.map(function (row, i) {
						var metric = KV_AMOUNT_RE.test(String(row.v == null ? "" : row.v));
						return React.createElement(
							"div",
							{ key: i, className: metric ? "dsh-kv-amt" : undefined, style: { display: "flex", gap: 8, fontSize: 12.5, marginTop: 3, ...(metric ? { alignItems: "baseline" } : {}) } },
							React.createElement("span", { style: metric
								? { color: p.meta, flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }
								: { color: p.meta, flex: "none", minWidth: 68 } }, row.k),
							React.createElement("span", { style: metric
								? { flex: "0 0 auto", minWidth: 0, whiteSpace: "nowrap", textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }
								: { flex: 1, fontVariantNumeric: "tabular-nums" } }, row.v)
						);
					})
				);
			};
			/** ledger 展开态：本回合增量行 ＋ 两列（左：明细二级折叠＋委托树；右：账本历史）。 */
			var ledgerExpBody = null;
			if (kind === "ledger" && !collapsed) {
				var incText = "";
				var quotaKv = null;
				var kvRest = [];
				for (var kvi = 0; kvi < kv.length; kvi++) {
					if (!kv[kvi]) continue;
					if (kv[kvi].k === "本回合增量") { if (!incText) incText = String(kv[kvi].v || ""); }
					else if (kv[kvi].k === "额度快照") { if (!quotaKv) quotaKv = kv[kvi]; } // v0.11.12: 额度明细提到展开态首屏（不再只藏在二级折叠里）
					else kvRest.push(kv[kvi]);
				}
				ledgerExpBody = React.createElement("div", { "data-notice-ledger-body": "1" },
					incText ? React.createElement("div", { className: "dsh-nb-inc" }, React.createElement("span", { className: "k" }, "本回合增量"), incText) : null,
					quotaKv && quotaKv.v ? React.createElement("div", { className: "dsh-nb-inc", "data-notice-quota": "1" }, React.createElement("span", { className: "k" }, "额度快照"), String(quotaKv.v)) : null,
					// 额度快照详情随 kv「额度快照」行收进「计算细则与定价」二级折叠（信息不丢失、不重复）

					React.createElement("div", { className: "dsh-nb-exp" },
						React.createElement("div", { className: "dsh-nb-col" },
							React.createElement("button", {
								className: "dsh-nb-disc",
								"aria-expanded": detailOpen ? "true" : "false",
								"data-notice-ledger-detail-toggle": "1",
								onClick: function (e) { try { e.stopPropagation(); } catch (e0) { /* 忽略 */ } setDetailOpen(!detailOpen); }
							}, "计算细则与定价", React.createElement("span", { className: "car" })),
							detailOpen
								? React.createElement("div", { className: "dsh-nb-detail", "data-notice-ledger-detail": "1" },
										renderStatsGrid(),
										kvRest.map(function (row, i) {
											return React.createElement("div", { key: i, style: { display: "flex", gap: 8, fontSize: 11.5, lineHeight: 1.45 } },
												React.createElement("span", { style: { color: p.meta, flex: "none", minWidth: 60 } }, row.k),
												React.createElement("span", { style: { flex: 1, fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" } }, row.v));
										}))
								: null,
							banner.sessionId ? React.createElement(LedgerTree, { p: p, sessionId: banner.sessionId }) : null
						),
						React.createElement("div", { className: "dsh-nb-col" },
							(Array.isArray(banner.history) || banner.sessionId) ? React.createElement(LedgerHistory, { p: p, sessionId: banner.sessionId, history: banner.history }) : null
						)
					)
				);
			}
			var toggle = function () {
				if (key === "") return;
				// 2026-12-28（0.14.0，117 defaultCollapsed）：首击须按「当前有效折叠态」取反 ——
				// defaultCollapsed:true 卡初态来自数据而非 map（缺键⇒折叠）；旧写法首击写 true 仍折叠（需点两次）。
				var curCollapsed = defaultCollapse ? collapseByKey.get(key) !== false : collapseByKey.get(key) === true;
				if (banner && banner.__forceFold) curCollapsed = true;
				collapseByKey.set(key, !curCollapsed);
				setTick(function (v) { return v + 1; });
				// ★任务 #400 批（2026-12-07 用户现场「一折叠就被裁」）：折叠/展开改变卡高后申报一次补滚，
				//   否则卡底会被底部快捷条/输入框覆盖（0.11.65 只在卡挂载/卡高增长时申报，收缩不申报）。
				//   是否真滚由中间件按"读者是否在底"判定（不在底 ⇒ 不打扰）。
				// ★0.13.0（方案 B）：pinned 卡脱离会话流 ⇒ 折叠/展开不申报流内补滚（避免置顶卡操作把会话拉到底）。
				if (!pinned) nbRequestFollow("fold-toggle");
			};
			// v0.8.1: 状态迷你行 (kind=status, cost-guard "费用计算中…" 气泡) — 仿 think/bash 灰色小字,
			// running 态 ⟳ 旋转 + 扫光; ok 态 ✓; 无卡片样式/不可折叠, 仅一行小字。
			/* ★2026-10-14：**渲染分派点也调 `nsFormOf`** —— 气泡/卡片判定**全文件只此一处定义**（严禁两处各写一遍）。 */
			if (nsFormOf(banner) === "bubble") {
				var stRunning = banner.state === "running";
				return React.createElement(
					"div",
					{
						"data-notice-banner": "status",
						"data-family": "status",
						"data-notice-routed": String((banner && banner.__routed) || "node"),
						"data-notice-card-id": noticeCardIdAttr,
						"data-state": stRunning ? "running" : "ok",
						className: "dsh-status",
						style: {
							display: "flex",
							alignItems: "center",
							gap: 6,
							fontSize: 12,
							lineHeight: "22px",
							color: "var(--dsw-alias-label-tertiary, #9aa3b2)",
							padding: "2px 0"
						}
					},
					React.createElement("span", { style: { flex: "none", fontSize: 12, lineHeight: 1, ...(stRunning ? { animation: "1.2s linear infinite dsh-status-spin", display: "inline-block" } : {}) } }, stRunning ? "⟳" : "✓"),
					React.createElement("span", { style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, banner.text || "")
				);
			}
			// ★批13（2026-10-17；用户定案）：「已关闭 / 全 OK」⇒ **该卡彻底不渲染**（`return null`）。
			//   理由：契约 §8 的注入条件本就是"仅 DEGRADED/BLOCKED 才注入"（`dsh-host-compat/lib/index.js:393-436`），
			//   全 OK 时本不该有该卡；`phase === "done"` ＝ dismiss 记录与当前 `hostVersion + capabilitySignature` 逐字相等
			//   ⇒ 用户已关闭或本就无降级 ⇒ 渲染空（**不再渲染「🔕 已关闭 …」残行**；该内部记号随之消失）。
			// ★批14（2026-10-17；仲裁 `#A642` Q1 裁）：判据**再扩一条「当前全域 state === "OK" ⇒ 也不渲染」**。
			//   要解决的问题（`§g` 目的与背景）：签名改为含插件版本后（RD-16），**任一插件升版 ⇒ 签名失配 ⇒
			//   `off` 由 true 变 false ⇒ `phase` 由 done 回 idle** ⇒ store 里那条**历史 payload**（旧的"N 项降级"文案）
			//   会被重新渲染上屏，即使此刻早已全 OK —— 正面撞用户 `#74` 逐字判据
			//   「**如果功能正常了 就不应该显示这个卡片了**」。
			//   ⇒ 现判据 ＝ **已关闭（done）或 当前全 OK ⇒ 不渲染**；真降级（DEGRADED/BLOCKED）且未 dismiss ⇒ 照常完整显示。
			//   ⚠️ status 取失败 ⇒ `globalState` 空串 ⇒ **照旧渲染**（fail-open：宁可多显示，绝不静默吞掉真降级）。
			// ★批15（`#77`）：判据收敛到**唯一函数** `nsCardDropped()` —— 未定位区的计数过滤用的就是它。
			if (nsCardDropped(kind, compat)) return null;
			return React.createElement(
				"div",
				{
					"data-notice-banner": kind,
					"data-family": fam,
					ref: cardDomRef,
					// ★`#A40`：**路由面**（只读）：`turntail`＝由 `conversation.chat.turnTail` 槽渲染（首次加载即可见）；
					//   `node`＝由 `conversation.chat.node` 锚点行渲染（命令级/过程级，允许随步骤折叠）
					"data-notice-routed": pinned ? "pinned" : String((banner && banner.__routed) || "node"),
					// ★0.13.0（方案 B）：pinned 标记（PinnedLayer 渲染的卡）与类型色板键（有 descriptor 才有；旧服务端缺省）
					"data-notice-pinned": pinned ? "1" : undefined,
					"data-notice-palette": desc ? desc.paletteKey : undefined,
					"data-notice-card-id": noticeCardIdAttr,
					// ★`#A67`：**落点退化标记**（可诊断，禁静默）——
					//   `seq`＝按自身锚点 seq（`commandId`/`anchorSeq`/`ctxKey` 内嵌 seq）落位；
					//   `turn`＝只解析到回合（回合尾行）；`tail`＝确实取不到回合（末回合兜底）。
					"data-notice-anchor": String((banner && banner.__anchorSource) || (String((banner && banner.__routed) || "") === "turntail" ? "turn" : "seq")),
					// v0.11.4: compat 两档 severity 共用 data-family="compat", 用 data-severity 区分家族色 (浅色主题着色)
					"data-severity": kind === "compat" ? compatSeverity : undefined,
					// 2026-12-08（重启卡选项线）：活跃重启卡标记（真实相位按 panelPhase；缺省回退 phase）。
					//   供常驻 CSS 在「回合折叠」时保活 ⇒ 卡上的取消/确认/立即重启按钮始终可点。
					// ★0.13.0（方案 B）：`data-restart-active` 只给**非 pinned 的 flow restart 卡**（折叠保活）；pinned 不靠它保活
					"data-restart-active": (kind === "restart" && !pinned && NOTICE_RESTART_ACTIVE_PHASES.indexOf(String((banner && (banner.panelPhase || banner.phase)) || "")) >= 0) ? "1" : undefined,
					"data-collapsed": collapsed ? "true" : undefined,
					// v0.11.11 段1/1.5：折叠壳统一高度标记（CSS 契约 docs/UI改动流程.md 第五节）
					"data-notice-fold": collapsed ? "1" : undefined,
					className: "dsh-banner",
					style: {
						border: "1px solid " + p.border,
						background: p.bg,
						borderRadius: 12,
						padding: "12px 16px",
						fontSize: 13,
						lineHeight: 1.6,
						maxWidth: "100%",
						wordBreak: "break-word",
						boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
						backdropFilter: "blur(12px)",
						WebkitBackdropFilter: "blur(12px)",
						transition: "box-shadow .3s ease, border-color .3s ease",
						position: "relative",   /* ★0.11.37：版本标记绝对定位的定位参照（不占文档流） */
						boxSizing: "border-box", /* ★0.11.38（P3v）：padding 12+12/边框 1+1 含在 419 内 ⇒ 总高 419±2 */
						/* ★0.11.40（P3x 终稿）：**卡根不设 minHeight/固定高度**（用户实测折叠态仍占 419 空卡、展开态数据未到只好空着）；
						   卡高按内容自然高度，折叠壳 CSS 仍 56px。head/facts/按钮行/面板一律自然排列。 */
					}
				},
				React.createElement(
					"div",
					{
						role: "button",
						title: collapsed ? "展开" : "折叠",
						// ★ `#A34` 步2（G4，**活卡同病一并修**）：卡头点击只翻卡身，禁冒泡到合成卡容器（`:4110`）
						onClick: function (ev) { try { ev.stopPropagation(); } catch (e0) { /* 忽略 */ } toggle(); },
						style: {
							display: "flex",
							alignItems: "center",
							gap: collapsed ? 7 : 8,
							fontWeight: 600,
							fontSize: collapsed ? 12.5 : 13.5,
							cursor: "pointer",
							userSelect: "none",
							minHeight: collapsed ? 22 : 30,
							marginBottom: collapsed ? 0 : 6,
							minWidth: 0,
							color: "var(--dsw-alias-label-primary, #e6e8ec)"
							/* ★0.11.56（cost-v2 手机端）：v2 卡头**不再整行 nowrap** —— 窄屏 390/430 下标题/触发短语溢出卡外 41–113px、
							   箭头被推出卡外；改为标题与触发短语均可换行（trigger 去掉 maxWidth:42%+nowrap，信息不被截断）。 */
						}
					},
					icon
						? React.createElement("span", {
							"data-notice-fold-icon": collapsed ? "1" : undefined,
							style: collapsed
								? { flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, borderRadius: 5, background: "var(--dsh-btn-bg)", border: "1px solid var(--dsh-glass-bd)", fontSize: 12, lineHeight: 1 }
								: { fontSize: 16, flex: "none", lineHeight: 1 }
						}, icon)
						: null,
					collapsed
						? null
						: React.createElement(
						"span",
						{
							style: {
								background: p.accent,
								color: p.badgeText,
								fontSize: 10.5,
								fontWeight: 700,
								padding: "0 10px",
								borderRadius: 10,
								letterSpacing: 0.4,
								flex: "none",
								lineHeight: "18px"
							}
						},
						badge
					),
					React.createElement(
						"span",
						{ style: collapsed
							? { minWidth: 0, flex: "1 1 auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: v2 ? v2TitleColor : "var(--dsw-alias-label-secondary, #9aa3b2)", fontWeight: 600, fontSize: 12.5 }
							: v2 ? { minWidth: 0, flex: "1 1 auto", color: v2TitleColor, fontWeight: 700 } : { minWidth: 0, flex: "1 1 auto" } },
						title,
						collapsed
							? null
							: v2
								? banner.trigger
									? React.createElement(
											"span",
											{ className: "dsh-nb-trig", style: { fontWeight: 500, color: p.meta, fontSize: 12, marginLeft: 6 } },
											banner.trigger
										)
									: null
								: subtitle
									? React.createElement(
											"small",
											{ style: { fontWeight: 500, color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontSize: 12, marginLeft: 4 } },
											subtitle
										)
									: null
					),
					collapsed && kind === "ledger" && ledMain && ledMain.text
						? [
								// v0.11.1 (⑭): 主数字 = 含树合计 (胶囊底, 无文字标识) / 叶子 = 本会话合计 (无胶囊)
								React.createElement(
									"span",
									{ key: "lm", title: ledMain.title || undefined, "data-notice-ledger-fold": ledgerCompat ? "compat-newlabel" : "native", "data-notice-ledger-chip": ledMain.chip ? "1" : "0", style: ledMain.chip
										? { color: "var(--dsh-lk-tx)", background: "var(--dsh-lk-bg)", border: "1px solid var(--dsh-lk-bd)", fontWeight: 700, fontSize: 13.5, flex: "none", padding: "0 7px", borderRadius: 8, lineHeight: "20px", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", cursor: "help" }
										: { color: p.accent, fontWeight: 700, flex: "none", marginLeft: 4, fontSize: 15, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" } },
									ledMain.text
								),
								// 差值 = 本回合较上次 (自身口径, 次级色弱化)
								ledDelta
									? React.createElement("span", { key: "ld", style: { color: "var(--dsw-alias-label-secondary, #9aa3b2)", fontWeight: 600, fontSize: 12, flex: "none", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" } }, ledDelta)
									: null
							]
						: collapsed && keyValue
							? React.createElement(
									"span",
									{ style: { color: p.accent, fontWeight: 700, flex: "none", marginLeft: 4, fontSize: collapsed ? 15 : 13, fontVariantNumeric: "tabular-nums" } },
									keyValue
								)
							: null,
					collapsed ? factsInline : null,
					React.createElement(
						"span",
						{
							className: "dsh-arr",
							style: {
								marginLeft: "auto",
								flex: "none",
								fontSize: collapsed ? 12 : 14,
								lineHeight: collapsed ? "20px" : "22px",
								width: collapsed ? 20 : 22,
								height: collapsed ? 20 : 22,
								textAlign: "center",
								borderRadius: collapsed ? 10 : 11,
								background: "var(--dsh-btn-bg)",
								border: "1px solid var(--dsh-glass-bd)",
								color: "var(--dsw-alias-label-secondary, #9aa3b2)",
								transition: "all .25s ease"
							}
						},
						collapsed ? "▸" : "▾"
					)
				),
				collapsed ? factsRow : null,
				collapsed
					? null
					: v2Body,
				collapsed || v2 || kind === "ledger"
					? null
					: renderStatsGrid(),
				collapsed || v2 || kind === "ledger"
					? null
					: renderKvRows(),
				collapsed
					? null
					: ledgerExpBody,
				collapsed
					? null
					: kind === "costs" && Array.isArray(banner.sessions) && banner.sessions.length > 0
						? React.createElement(SessionCostList, { p: p, sessions: banner.sessions })
						: null,
				collapsed
					? null
					: kind === "compat" && Array.isArray(banner.items) && banner.items.length > 0
						? React.createElement(CompatItems, { key: "citems", p: p, items: banner.items })
						: null,
				collapsed
					? null
					: !v2 && lines.length > 0
						? React.createElement(
								"div",
								{ style: { color: p.body, ...(stats.length > 0 || kv.length > 0 ? { marginTop: 4 } : {}) } },
								lines.map(function (line, i) {
									return React.createElement(
										"div",
										{ key: i, style: { whiteSpace: "pre-wrap" } },
										line
									);
								})
							)
						: null,
				// v0.11.4 (阶段 1 · B1): compat 的按钮行 (契约 §8 payload.buttons[{label,action}]) —
				//   只认 action:"dismiss"（不发明动作）; 样式沿用家族既有按钮写法 (dsh-qbtn/dsh-sbtn 同款:
				//   玻璃底 + 描边 + 圆角 8 + 11px), 不引入新字体/新边框风格。
				collapsed
					? null
					: kind === "compat" && Array.isArray(banner.buttons) && banner.buttons.length > 0
						? React.createElement(
								"div",
								{
									key: "cact",
									style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 8 }
								},
								banner.buttons.map(function (b, i) {
									return React.createElement(
										"span",
										{
											key: i,
											className: "dsh-cbtn",
											role: "button",
											title: "记录 hostVersion + capabilitySignature ⇒ 本版本不再注入",
											onClick: function (e) {
												e.stopPropagation();
												if (b && b.action === "dismiss") dismissCompat();
											},
											style: {
												flex: "none",
												fontSize: 11,
												padding: "0 10px",
												lineHeight: "22px",
												borderRadius: 8,
												background: "var(--dsh-btn-bg)",
												border: "1px solid var(--dsh-glass-bd)",
												color: "var(--dsw-alias-label-primary, #eceff4)",
												cursor: compat.phase === "busy" ? "default" : "pointer",
												fontWeight: 600,
												userSelect: "none",
												opacity: compat.phase === "busy" ? 0.6 : 1,
												backdropFilter: "blur(4px)",
												WebkitBackdropFilter: "blur(4px)",
												transition: "all .2s ease"
											}
										},
										compat.phase === "busy" ? "记录中…" : (b && b.label ? b.label : "本版本不再提示")
									);
								}),
								// 失败反馈: 就地一行小字（不崩、不空白、不弹层）
								compat.phase === "error" && compat.error
									? React.createElement("span", { key: "cerr", style: { fontSize: 11, color: "var(--dsw-alias-state-danger-primary, #ef4444)" } }, "✗ 取消失败（" + compat.error + "）")
									: null
							)
						: null,
				// compat 无 meta/advice ⇒ 不渲染空 meta 块（其余家族一律照旧）
				collapsed || (kind === "compat" && !meta.text && !meta.advice)
					? null
					: React.createElement(
							"div",
							{ style: { color: p.meta, fontSize: 12, marginTop: 6 } },
							meta.text ? React.createElement("div", null, meta.text) : null,
							meta.advice
								? React.createElement(
										"div",
										{ style: { marginTop: 2, color: "#5b8bf0" } },
										meta.advice
									)
								: null
						),
				!collapsed && kind === "queue" && panelOpen
					? React.createElement(QueuePanel, { p: p, openPanel: panelOpen === true })
					: null,
				!collapsed && kind === "restart"
					? React.createElement(RestartPanel, { p: p, banner: banner, pinned: pinned })
					: null,
				!collapsed && kind === "install"
					? React.createElement(InstallPanel, { p: p, banner: banner, pinned: pinned })
					: null,
				/* ★0.11.26（P3k）：**交互卡（restart/queue，含其子面板）底部右侧极小版本标记** —— 只读、
				   不抢视觉（9.5px / 低对比）；机械锚点 `data-nb-ver`（换码确认与 VM 侧判读用）。 */
				(kind === "restart" || kind === "queue" || kind === "install")
					? React.createElement("div", {
						"data-nb-ver": NB_CLIENT_VER,
						"aria-hidden": "true",
						style: {
							/* ★0.11.37（P3u）：版本标记绝对定位，不占文档流高度（此前 marginTop 2+行高 12 把整卡顶到 445，比 419 多 26）；
							   right/bottom 贴角 ⇒ 整卡首帧=就绪=419±4。 */
							position: "absolute", right: 8, bottom: 2,
							display: "block", margin: 0,
							fontSize: "9.5px", lineHeight: "12px",
							color: "var(--dsw-alias-label-tertiary, #9aa3b2)", opacity: 0.55,
							userSelect: "none", pointerEvents: "none", fontVariantNumeric: "tabular-nums"
						}
					}, "nb " + NB_CLIENT_VER)
					: null
			);
		});

		/* ═══ ★0.13.0（2026-12-22，方案 B）：**pinned 置顶层**（shell.overlay；标题栏下方、对齐聊天列、按卡高留白）═══
		 *   · 订阅 store（`subscribeStore`）＋ 几何轮询（800ms + resize；仿 GR 0.6.0 `fbSessionGeo`）：
		 *     会话根 `[data-conversation-session]`、对齐 `[data-composer-card]` 聊天列、宽 `min(860,max(240,alignWidth))` 居中、
		 *     `top = geo.top + 8`；无几何/无会话 ⇒ 返回 null（不写 padding、不乱飞）。
		 *   · 取 `storeState.pinnedKeys` → 过滤 `nbPinnedActive` 且非 stale（`NB_PINNED_STALE`）→ 按 at 升序栈式渲染（gap 8）；
		 *     每卡 `NoticeBannerView` 传 `pinned:true`，node `{key:"pinned:"+key, kind:"notice-banner", data:e}`。
		 *   · 顶部留白：给 `[data-conversation-scroll]`（el.querySelector 或全局兜底）设 `paddingTop = max(64, 栈高+8)` +
		 *     `data-notice-pinned-pad="1"`；ResizeObserver 跟随；卸载/隐藏恢复原值（且恢复原属性）。
		 *   · 诊断面 `window.__DSH_NOTICE_PINNED__ = {types,typeNames,rendered,stale,hiddenTerminal,geo}`（每次渲染写）。
		 *   · 失败绝不抛：无 document / 无几何 / 无滚动容器均安全降级。 */
		function pinnedSessionGeo() {
			try {
				if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return null;
				var list = document.querySelectorAll("[data-conversation-session]");
				if (!list) return null;
				for (var i = 0; i < list.length; i++) {
					var el = list[i];
					if (!el || typeof el.getBoundingClientRect !== "function") continue;
					var r = el.getBoundingClientRect();
					if (!r || !(r.width > 0 && r.height > 0)) continue;
					var sid = "";
					try { sid = typeof el.getAttribute === "function" ? (el.getAttribute("data-conversation-session") || "") : ""; } catch (eS) { sid = ""; }
					if (!sid) continue;
					var scrollEl = null;
					try { scrollEl = typeof el.querySelector === "function" ? el.querySelector("[data-conversation-scroll]") : null; } catch (e1) { scrollEl = null; }
					// 全局兜底只在「确属本会话根」时采纳（防多会话/遗留根 ⇒ 给别的会话设 padding）
					if (!scrollEl) {
						try {
							var gs = document.querySelector("[data-conversation-scroll]");
							if (gs && (typeof el.contains !== "function" || el.contains(gs))) scrollEl = gs;
						} catch (e1b) { scrollEl = null; }
					}
					var alignLeft = r.left, alignWidth = r.width;
					try {
						var comp = typeof el.querySelector === "function" ? el.querySelector("[data-composer-card]") : null;
						if (!comp && typeof document.querySelector === "function") {
							var gc = document.querySelector("[data-composer-card]");
							if (gc && (typeof el.contains !== "function" || el.contains(gc))) comp = gc;
						}
						var cr = comp && typeof comp.getBoundingClientRect === "function" ? comp.getBoundingClientRect() : null;
						if (cr && cr.width > 0) { alignLeft = cr.left; alignWidth = cr.width; }
					} catch (e2) { /* 取不到 composer ⇒ 回退会话根 */ }
					var width = Math.min(860, Math.max(240, alignWidth));
					var left = Math.round(alignLeft + Math.max(0, (alignWidth - width) / 2));
					return { sid: sid, top: Math.round(r.top), left: left, width: Math.round(width), scrollEl: scrollEl || null };
				}
			} catch (e0) { /* 忽略：无 DOM ⇒ 不渲染 */ }
			return null;
		}
		function pinnedSameGeo(a, b) {
			if (!a && !b) return true;
			if (!a || !b) return false;
			return a.sid === b.sid && a.top === b.top && a.left === b.left && a.width === b.width && a.scrollEl === b.scrollEl;
		}
		/** 诊断面（每次渲染/几何更新写；geo 取整避免抖动）。 */
		function nbPinnedDiag(renderedKeys, staleKeys, hiddenKeys, geo) {
			try {
				var typeNames = [];
				if (Array.isArray(NB_TYPES)) {
					for (var i = 0; i < NB_TYPES.length; i++) { var d = NB_TYPES[i]; if (d && d.family) typeNames.push(String(d.family)); }
				}
				if (typeof window !== "undefined") {
					window.__DSH_NOTICE_PINNED__ = {
						types: Array.isArray(NB_TYPES) ? NB_TYPES.length : 0,
						typeNames: typeNames,
						rendered: renderedKeys.slice(),
						stale: staleKeys.slice(),
						hiddenTerminal: hiddenKeys.slice(),
						geo: geo ? { top: Math.round(geo.top), left: Math.round(geo.left), width: Math.round(geo.width) } : null
					};
				}
			} catch (e) { /* 诊断失败绝不影响渲染 */ }
		}
		var PinnedLayer = React.memo(function PinnedLayer(props) {
			var tickState = React.useState(0);
			var setTick = tickState[1];
			var geoState = React.useState(function () { return pinnedSessionGeo(); });
			var geo = geoState[0], setGeo = geoState[1];
			var stackRef = React.useRef(null);
			React.useEffect(function () {
				var alive = true;
				var un = null;
				try { un = subscribeStore(function () { setTick(function (n) { return (n + 1) % 1000000; }); }); } catch (eSub) { un = null; }
				// 挂载时 store 为空 / 会话不一致 ⇒ 主动取一次（单飞 `inFlight` 去重；失败由既有退避兜底）
				try {
					var cur = currentSessionId();
					if (cur && (cur !== storeState.sessionId || !storeState.entries || !storeState.entries.length)) storeRefreshCurrent();
				} catch (eR) { /* 忽略 */ }
				function syncGeo() {
					if (!alive) return;
					var next = pinnedSessionGeo();
					try { setGeo(function (prev) { return pinnedSameGeo(prev, next) ? prev : next; }); } catch (eG) { /* 忽略 */ }
				}
				syncGeo();
				var timer = null;
				try { if (typeof window !== "undefined" && typeof window.setInterval === "function") timer = window.setInterval(syncGeo, 800); } catch (eT) { timer = null; }
				var onResize = function () { syncGeo(); };
				try { if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", onResize); } catch (eA) { /* 忽略 */ }
				return function () {
					alive = false;
					try { if (timer !== null && typeof window !== "undefined" && typeof window.clearInterval === "function") window.clearInterval(timer); } catch (e1) { /* 忽略 */ }
					try { if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("resize", onResize); } catch (e2) { /* 忽略 */ }
					try { if (un) un(); } catch (e3) { /* 忽略 */ }
				};
			}, []);
			// 取 pinned 条目：active 且非 stale；终态归 hiddenTerminal、stale 归 stale（诊断如实）
			var pKeys = Array.isArray(storeState.pinnedKeys) ? storeState.pinnedKeys : [];
			var active = [], staleKeys = [], hiddenKeys = [];
			for (var pi = 0; pi < pKeys.length; pi++) {
				var pk = pKeys[pi];
				var pe = storeState.byKey && Object.prototype.hasOwnProperty.call(storeState.byKey, pk) ? storeState.byKey[pk] : null;
				if (!pe) continue;
				var dk = String(pe.cardId || pe.scheduleId || pk);
				if (!nbPinnedActive(pe)) { hiddenKeys.push(dk); continue; }
				if (nbPinnedEntryStale(pe, pk)) { staleKeys.push(dk); continue; }
				active.push({ key: pk, entry: pe });
			}
			active.sort(function (a, b) {
				var da = Number(a.entry.at != null ? a.entry.at : (a.entry.time || 0));
				var db = Number(b.entry.at != null ? b.entry.at : (b.entry.time || 0));
				if (!isFinite(da)) da = 0;
				if (!isFinite(db)) db = 0;
				if (da !== db) return da - db;
				return String(a.key) < String(b.key) ? -1 : String(a.key) > String(b.key) ? 1 : 0;
			});
			var renderedKeys = active.map(function (it) { return String(it.entry.cardId || it.entry.scheduleId || it.key); });
			nbPinnedDiag(renderedKeys, staleKeys, hiddenKeys, geo);
			var visible = active.length > 0 && !!geo && geo.width > 0;
			var stackSig = renderedKeys.join(",");
			// 顶部留白（max(64, 栈高+8)）+ 恢复原值（卸载/隐藏/无滚动容器不动）
			React.useEffect(function () {
				if (!visible || !geo || !geo.scrollEl) return undefined;
				var el = geo.scrollEl;
				var prevPad = el.style ? el.style.paddingTop : "";
				var prevAttr = typeof el.getAttribute === "function" ? el.getAttribute("data-notice-pinned-pad") : null;
				function applyPad() {
					var h = 0;
					try {
						if (stackRef.current && typeof stackRef.current.getBoundingClientRect === "function") {
							var r = stackRef.current.getBoundingClientRect();
							h = Math.round((r && r.height) || 0);
						}
					} catch (eM) { h = 0; }
					var pad = Math.max(64, h + 8);
					try { if (el.style) el.style.paddingTop = pad + "px"; } catch (eS) { /* 忽略 */ }
					try { if (typeof el.setAttribute === "function") el.setAttribute("data-notice-pinned-pad", "1"); } catch (eA2) { /* 忽略 */ }
				}
				applyPad();
				var ro = null;
				try {
					if (typeof window !== "undefined" && typeof window.ResizeObserver === "function" && stackRef.current) {
						ro = new window.ResizeObserver(applyPad);
						ro.observe(stackRef.current);
					}
				} catch (eRO) { ro = null; }
				var raf = null;
				try { if (typeof requestAnimationFrame === "function") raf = requestAnimationFrame(applyPad); } catch (eF) { raf = null; }
				return function () {
					try { if (raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf); } catch (e1) { /* 忽略 */ }
					try { if (ro) ro.disconnect(); } catch (e2) { /* 忽略 */ }
					try { if (el.style) el.style.paddingTop = prevPad; } catch (e3) { /* 忽略 */ }
					try {
						if (typeof el.removeAttribute === "function") {
							if (prevAttr === null) el.removeAttribute("data-notice-pinned-pad");
							else el.setAttribute("data-notice-pinned-pad", prevAttr);
						}
					} catch (e4) { /* 忽略 */ }
				};
			}, [visible, geo && geo.scrollEl, stackSig]);
			if (!visible) return null;
			return React.createElement("div", {
				"data-notice-pinned-layer": "1",
				ref: stackRef,
				style: {
					position: "fixed",
					top: (geo.top + 8) + "px",
					left: geo.left + "px",
					width: geo.width + "px",
					zIndex: 60,
					display: "flex",
					flexDirection: "column",
					gap: 8,
					pointerEvents: "none",
					boxSizing: "border-box"
				}
			}, active.map(function (it) {
				return React.createElement("div", {
					key: "pinned-item:" + it.key,
					"data-notice-pinned-item": it.key,
					style: { pointerEvents: "auto", minWidth: 0 }
				}, React.createElement(NoticeBannerView, {
					node: { key: "pinned:" + it.key, kind: "notice-banner", data: it.entry },
					pinned: true,
					t: props && props.t
				}));
			}));
		});

		/** conversation node 定义: 匹配 notice/banner 事件, 产出 kind="notice-banner" 的 chat 节点 */
		var noticeBannerDefinition = {
			kind: "notice-banner-context",
			target: "chat",
			// 费用横幅 (kind=cost) v0.10 起: **每事件独立 context** (id="cost-<seq>", role=start),
			// 含 banner-replace 也按 start 渲染 — 修复根因: 旧语义只有 rev=0 是 start (id="cost"),
			// 后续永远 banner-replace (update); 客户端会话窗口只加载末尾 50 条消息, start 在窗口外时
			// update 被 surface 静默丢弃 → 重启/换窗口后横幅永不渲染 (2026-08-29 生产实测)。
			// 展示节奏仍由服务端控制: A 每回合发 / C 首次发一次 / B 不发; 每次发射都可见一张卡。
			// 状态迷你行 (kind=status) v0.10 起按回合分组: 服务端每回合首条发 start (payload 带 turn),
			// id="costguard-status-<turn>", 同回合 ok 为 update 原地替换 → 每回合一条灰线;
			// 旧无 turn 的 replace 忽略 (无 start 可更新, 不堆叠历史行), 旧无 turn 的 start 用 seq 兜底。
			// notify/queue/balance/error 横幅: 每事件独立 context, 全部保留。
			// (notify/queue 沿用 "notify-<seq>" id 前缀以兼容已持久化历史; balance/error 用各自前缀)
			// v0.6.0: ledger 会话账本同样每事件独立 context (ledger-<seq>), 每回合一张不替换
			// v0.9.1: 优雅重启 (kind=restart) — context id 用排程实例 scheduleId,
			//   每次排程独立横幅 (start + 同 scheduleId 的 replace 原地更新), 不串历史排程 (v0.9.1 修复)
			// 段 2 修复①：`match()` = **纯判定式**（不订阅、不取数、不碰 DOM；0.11.26 起仅允许**有界**的突发
			//   定时调度：每次用户提交/命令活动至多 3 个一次性定时器、去重合并、无订阅/页面隐藏不发 ⇒ 不放大请求）。
			//   它只做两件 O(1) 的判定：① 旧条目走日志折叠（回退路径）② 低频锚点事件产出锚点节点 id
			//   （有界登记，上限 `NOTICE_ANCHOR_MAX`；超限/自动关闭 ⇒ 一律返回 null = **静默缺席**）。
			//   ⚠️ 取数**不在**这里：改由**订阅层**驱动（见 `storeSubscribersChanged`）。
			match: function (event) {
				/* ★0.11.19（b.5）：`command/done` 的 `commandId → event.seq` 映射登记（模块级；切会话清空）。
				   位置＝match 最前：只写本地表（不订阅、不取数、不碰 DOM ⇒ 守住 match 纯判定约束）；
				   不带 `commandId` 的 `command/done` 跳过并在 `window.__DSH_NOTICE_CMD__.noId` 如实计数。 */
				cmdSeqRecord(event);
				/* ★0.11.26（P3k）：**用户提交/命令活动 ⇒ 短突发刷新**（+500/+1500/+3000ms 各一次；去重合并，
				   最多 3 个在排）。位置同 cmdSeqRecord：只做 O(1) 本地调度；订阅/可见性门控在 storeBurstArm 内。 */
				storeBurstNote(event);
				// （B② 的触发**不在此处**：`match()` 保持段 2 修复① 的**纯判定**约束；会话切换改用宿主
				//   `sessions.list.subscribe()` 权威订阅，见 `bindSessionSwitch()`。）
				var isBannerEvent = event.type === "notice/banner" || event.type === "notice/banner-replace";
				if (isBannerEvent) {
					// store 渲染开启时：带 `schemaVersion` 的条目由 **store 路径**渲染（跳过日志镜像，避免双卡）；
					// store 渲染关闭/降级时：**退回日志折叠**。
					// ⚠️ obs#3 修法①（#A60 一-2 / 八-1）**修正一条失效认知**：R1 已停写会话日志 ⇒ **新横幅不再有日志事件**
					//   ⇒ 该"退回日志折叠"**只对存量事件有效**，**不能**再当作"关渲染也不会全黑"的依据
					//   （旧写法正是靠它给"超限即 storeRenderAutoOff"兜底 ⇒ 实为**超限即全黑**）。
					//   现策略：超限/取数失败**只降级不关闭**（见 storeAddAnchor / storeRefresh），本分支仅服务**手动关闭**与存量事件。
					if (!storeRenderOn() || !(event.data && event.data.schemaVersion === 1)) {
						var legacy = noticeBannerLegacyMatch(event);
						if (legacy) return legacy;
					}
				}
				// 路线 D：宿主自有事件当锚点（只留低频三类；有界 + 超限/按需**只降位置、如实计数**）
				// ★ 段R 路线A 应急开关（`#A132` §2④(i)）：`od-toolcall="0"` ⇒ **不把 `tool/call` 纳入候选**（回到本批之前精度）
				if (STORE_ANCHOR_TYPES[event.type] && !(event.type === "tool/call" && odToolCallOff())) {
					// obs#3 段R ①（C1–C3）：**两趟按需** —— 冷载 **fail-open 全建**（`odPlanGet()` 返回 null）；
					//   热载只建「**有卡锚点集合**」（缓存给出）。以下全是**本地记账 + 本地判定**：不订阅、不取数、
					//   不碰 DOM、不起定时器 ⇒ 守住"段 2 修复①"的 `match()` 纯函数约束（那些副作用只在订阅层/取数层）。
					odNoteSeen(event);
					var odSq = (typeof event.seq === "number") ? event.seq : null;
					if (odSq != null) {
						odAnchorType[odSq] = String(event.type || "");   // 段R 路线A：登记**锚点类型**（供裁顶"既有 3 类优先"判定）
						if (odLastAnchorSeq >= 0 && odSq <= odLastAnchorSeq) { odKept = 0; odFbUsed = false; odBk.backfills += 1; odExpandUntil = odLastAnchorSeq; odExpandPass = true; }  // 窗口重放/扩窗 ⇒ 新一趟
						odLastAnchorSeq = odSq;
					}
					var odP = odPlanGet();
					if (odP && odSq != null) {
						var odDec = odAdmitAnchor(String(event.type || ""), odSq, odP);   // ★ (丙-lite) ②：门槛判定收敛为**唯一可测单元**
						if (odDec === "decline") {
							// **`declined` = 仅"`dsh-notice-od-drop` 注入"**（#A131 §4③④ 起，裁顶让位走 `yielded`、**不落 pending**）：
							//   注入 ⇒ 强制不建 + 其条目如实落 pending（fail2 正控口径**保持不变**）。
							//   仍登记其 turn 身份 ⇒ "身份首选锚点被裁 ⇒ pending"判定成立（不静默改落它处）。
							odNoteTurnIdentity(event);
							return null;
						}
						// ★段U9 L1：**扩窗趟**里，**核心三类锚点无条件补建**（旧回合的账本/费用卡需要位置槽）；
						//   `tool/call` 仍按需；`odSq <= odExpandUntil` ⇒ 只覆盖**新载入段**（有界，绝不"每次扩窗全建"）。
						if (odDec === "core") {   /* ★段U12 M1：**核心三类一律建、不查名单**（名单只用于按需订阅/取数） */
							odBk.coreBuilt += 1; if (odExpandPass && odSq <= odExpandUntil) odBk.expandBuilt += 1;
							/* 段U12 M1：核心槽**不设上限**（宁多建、不静默少建）⇒ 本分支不再截断 */
						}
						else if (odDec === "declared") {
							// ★ (丙-lite) ②：**卡声明 `anchorSeq`** 的行 ⇒ **必建载体**（本批新增输入面）⇒ 已载入到该位置必得节点 ⇒ **gap=1**
							odBk.declaredBuilt += 1;
						}
						else if (odDec !== "want") {
							// **让位锚点**（保险值触发时的裁顶）：不建节点，但**登记 turn 身份** ⇒ 其条目能在 ① 身份对齐里被认出、
							//   随后**重定向到最近的已建锚点**渲染（`#A132` §2②：**绝不落 pending**）。
							if (odDec === "yield") odNoteTurnIdentity(event);
							// **保底锚点（C2）**：只在「序列序上已**越过全部按需锚点**（`seq > 按需集合最大 seq`）却**一个都没建**」
							//   且**有余量**（总数恒 ≤ `NOTICE_ANCHOR_MAX`）时补 1 个 ⇒ **订阅下限 ≥1**（防"锚点全无 ⇒ 取数停摆"）。
							if (odDec !== "fallback") return null;   /* 保底锚点（C2）以外 ⇒ 不建（同旧行为） */
							odFbUsed = true;                     // **每趟至多 1 个**（latched）
							odBk.fallback += 1;
						}
					}
					var aseq = storeAddAnchor(event);
					if (aseq != null) {
						if (odP && odP.want[aseq]) { odKept += 1; odBk.kept = odKept; }
						return { id: "store-anchor-" + aseq, role: "start" };
					}
				}
				return null;
			},
			start: function (_context, match) {
				var ev = match && match.event;
				// 段 2 修复（事故根因②）：按**事件类型**识别锚点节点（不看 `match.id` 的拼接形状 —— 宿主那里
				// `conversationContextKey(kind,id)` 会把 id 拼进 key，前缀判定会漏 ⇒ 旧写法在这里**抛错**
				// ⇒ `[session-controller] event feed subscriber failed` ⇒ **整个历史不渲染**）。
				if (ev && STORE_ANCHOR_TYPES[ev.type]) {
					// S3（obs#3）：节点自带**会话归属**（`__sid`）—— 只有"确定属于别的会话"时才隐藏（见 buildViewNode）
					storeNoteAnchorNode(ev.seq, ev.time);   // 修法②：宿主建的锚点节点登记进"锚点宇宙"（不清、不设上限）
					return { seq: ev.seq, time: ev.time, __storeAnchor: ev.seq, __sid: currentSessionId() };
				}
				// v0.10.1: 允许 notice/banner(-replace) 作为 start (cost 横幅自渲染, 见 match)。
				// ⚠️ 段 2 起**永不 throw**：任何非预期形态一律返回"空气态"（`__noop`），
				//    由 `buildViewNode` 返回 null —— 插件节点绝不允许把宿主的装配/事件订阅链路打断。
				if (!ev || (ev.type !== "notice/banner" && ev.type !== "notice/banner-replace")) {
					return { seq: ev && typeof ev.seq === "number" ? ev.seq : 0, time: ev && ev.time, banner: null, __noop: true, __sid: currentSessionId() };
				}
				return { seq: ev.seq, time: ev.time, banner: ev.data, __sid: currentSessionId() };
			},
			update: function (_context, match) {
				// 新的费用提醒数据整体替换旧数据 (原地替换, anchor 移到最新事件位置)
				var event = match.event;
				return { seq: event.seq, time: event.time, banner: event.data, __sid: currentSessionId() };
			},
			buildViewNode: function (context) {
				if (context.state === void 0) return null;
				// S3（obs#3 根因收口）：**节点归属校验** —— 节点记录的是**创建它的那个会话**；切会话后
				//   旧会话的节点（含 legacy 日志折叠卡与 store 锚点卡）若仍挂在容器里，此处一律渲染空
				//   （`__sid == null` 表示创建时拿不到会话 id ⇒ **不隐藏**，避免早期误隐）。
				try {
					noticeDbg.viewCalls += 1;
					var __own = context.state && context.state.__sid;
					var __now = currentSessionId();
					noticeDbg.lastSid = __now;
					if (__own != null && __own !== __now && nodeSessionGuardOn()) {
						noticeDbg.hidden += 1;
						if (noticeDbg.hiddenSeq.length < 40) noticeDbg.hiddenSeq.push([__own, __now, context.state && context.state.seq]);
						noticeDebugFlush();
						return null;
					}
					noticeDebugFlush();
				} catch (e) { /* 忽略：绝不打断宿主装配 */ }
				var st = context.state;
				if (st.__noop === true) return null;            // 非预期形态 ⇒ 空气（不建节点）
				if (st.__storeAnchor == null && (!st.banner || typeof st.banner !== "object")) return null;
				// 锚点节点**常驻**（不因"当前无条目"返回 null）：宿主对 `:empty` 的 flowItem 不占布局，
				// 取数晚到时由组件订阅重渲染 ⇒ 不会丢卡（R8 的"渲染空气"由组件返回 null 实现）。
				var data = st.__storeAnchor != null ? { __storeWatch: st.__storeAnchor } : st.banner;
				return {
					key: context.key,
					kind: "notice-banner",
					id: context.id,
					target: "chat",
					anchorSeq: st.seq,
					location: context.start ? context.start.location : { kind: "unresolved" },
					visibility: "visible",
					data: data
				};
			}
		};
		/** 旧日志折叠匹配（原 `match` 主体；P1-2 抽成函数供 store 优先分流后调用） */
		function noticeBannerLegacyMatch(event) {
			if (event.type === "notice/banner") {
					var d = event.data;
					var kind = d && d.kind;
					// v0.10: 按回合分组 (新事件带 turn); 旧无 turn 事件 (会话首条) 用 seq 兜底
					if (kind === "status") return { id: "costguard-status-" + (d && d.turn != null ? d.turn : event.seq), role: "start" };
					if (kind === "restart") return { id: "restart-" + (d && d.scheduleId ? d.scheduleId : event.seq), role: "start" };
					if (kind === "ledger") return { id: "ledger-" + event.seq, role: "start" };
					if (kind === "cost") return { id: "cost-" + event.seq, role: "start" };
					// v0.11.4 (阶段 1 · B1): 适配状态横幅 (kind=compat) = **每会话一条**（契约 §8）⇒
					//   context id 固定 "compat"（非 seq 前缀）: 服务端幂等注入, 万一发 banner-replace
					//   也原地更新同一条, 不堆历史卡。
					if (kind === "compat") return { id: "compat", role: "start" };
					var prefix = kind === "balance" ? "balance" : kind === "error" ? "error" : kind === "costs" ? "costs" : "notify";
					return { id: prefix + "-" + event.seq, role: "start" };
				}
				if (event.type === "notice/banner-replace") {
					if (event.data && event.data.kind === "status") {
						var t = event.data.turn;
						return t != null ? { id: "costguard-status-" + t, role: "update" } : null;
					}
					if (event.data && event.data.kind === "restart") return { id: "restart-" + (event.data.scheduleId ? event.data.scheduleId : "legacy"), role: "update" };
					// v0.11.4: compat 原地更新（每会话一条; 同样固定 id "compat"）
					if (event.data && event.data.kind === "compat") return { id: "compat", role: "update" };
					// v0.10: cost replace 也按独立 context start 渲染 (见上)
					return { id: "cost-" + event.seq, role: "start" };
			}
			return null;
		}

		/** 运行时服务注入 (client 插件契约); connection = 浏览器端通用 RPC (队列面板用) */
		// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3 契约；自持 ui 状态） ──
		var ppr = (typeof react !== "undefined" ? react : React);
		var pph = ppr.createElement;
		var PANEL_ID = "notice-banner";
		var PANEL_ORDER = 80;
		var PANEL_NS = "ui-notice-banner-panel";
		var PANEL_DICT = {
			zh: { "page.title": "横幅卡片渲染", "page.sub": "通知与费用横幅的折叠、历史读数与诊断锚；本页与插件页本插件配置段同源", "entry.label": "在左侧栏显示入口", "entry.desc": "关闭后左栏不显示本页入口，可从插件页本插件配置段或本页重新打开；关闭的入口收进左侧栏「更多」菜单", "entry.menu": "横幅卡片渲染" },
			en: { "page.title": "Banner rendering", "page.sub": "Folding, history readings and diagnostic anchors for notice/cost banners; same source as this plugin's config section", "entry.label": "Show entry in left sidebar", "entry.desc": "When off, the left sidebar hides this page entry; reopen it from this plugin's config section or this page. Hidden entries move into the sidebar More menu", "entry.menu": "Banner rendering" }
		};
		var PP_CSS = [
			".dsh-pp-page{box-sizing:border-box;height:100%;overflow-y:auto;padding:28px clamp(20px,4vw,48px) 48px;color:var(--dsw-alias-label-primary)}",
			"[data-pp-page=\"@ericality/dsh-notice-banner\"],[data-pp-entry=\"@ericality/dsh-notice-banner\"],.dsh-nb-cfg{--pp-accent:light-dark(#727601,#959a00)}",
			".dsh-pp-inner{max-width:960px;margin:0 auto;min-width:0}",
			".dsh-pp-head{display:flex;align-items:center;gap:12px}",
			".dsh-pp-ico{width:22px;height:22px;flex:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-primary)}",
			".dsh-pp-headtext{min-width:0}",
			".dsh-pp-title{font-size:18px;font-weight:500;line-height:26px}",
			".dsh-pp-sub{color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:18px;margin-top:2px}",
			".dsh-pp-body{margin-top:16px;min-width:0}",
			".dsh-pp-entry{display:flex;align-items:center;gap:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:12px 14px;margin:0 0 14px}",
			".dsh-pp-entry-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
			".dsh-pp-entry-title{font-size:13px;font-weight:500;line-height:20px}",
			".dsh-pp-entry-desc{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}",
			".dsh-pp-sw{position:relative;flex:none;width:38px;height:21px;border-radius:11px;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.16));background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#81858c) 32%,transparent);cursor:pointer;transition:background .15s,border-color .15s;padding:0}",
			".dsh-pp-sw:after{content:\"\";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-secondary,#61666b);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:left .15s,background .15s}",
			".dsh-pp-sw[aria-checked=\"true\"]{background:var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff)));border-color:color-mix(in srgb,var(--pp-accent,var(--dsw-alias-state-business-primary,light-dark(#4176e6,#7aaaff))) 68%,transparent)}",
			".dsh-pp-sw[aria-checked=\"true\"]:after{left:19px;background:light-dark(#fff,#151517)}",
			".dsh-pp-sw:disabled{opacity:.55;cursor:default}",
			"@media (max-width:480px){.dsh-pp-page{padding:16px 14px 32px}}"
		].join("");
		function injectPageCss() {
			try {
				if (!document.getElementById("dsh-pp-css-notice-banner")) {
					var st = document.createElement("style");
					st.id = "dsh-pp-css-notice-banner";
					st.textContent = PP_CSS;
					(document.head || document.documentElement).appendChild(st);
				}
			} catch (e) { /* 样式注入失败不影响功能 */ }
		}
		var NOTICE_BANNER_ICON_WHALE = "M95.94 18.65C96.89 17.94 97.77 17.15 98.78 16.53C100.26 15.63 102.06 15.03 103.78 14.85C105.1 14.71 106.45 14.86 107.77 14.7C109.17 14.53 110.56 13.73 111.62 12.85C112.44 12.17 114.71 8.6 116.39 10.53C117.44 11.74 116.8 14.26 116.61 15.35C115.47 22.03 111.62 27.76 105.22 30.36C104.32 30.73 103.39 31.02 102.45 31.26C101.35 31.53 98.63 31.14 98.57 32.96C98.53 34.19 98.73 35.43 98.6 36.66C98.4 38.56 98.02 40.44 97.61 42.3C96.09 49.22 93.71 55.68 89.71 61.56C87.44 64.9 85.27 66.81 82.6 70.15C82.53 70.23 82.62 70.39 82.7 70.46C82.94 70.68 83.21 70.86 83.51 70.98C84.85 71.54 86.25 71.93 87.58 72.49C89.17 73.16 94.4 74.12 93.14 77.27C93.02 77.57 92.87 77.87 92.64 78.1C92.02 78.73 91.16 79.08 90.31 79.25C86.16 80.07 82.27 80.06 78.08 79.26C76.67 78.99 75.35 77.7 73.95 78.03C72.1 78.47 70.92 80.34 69.31 81.35C66.59 83.06 63.77 84.35 60.68 85.22C52 87.67 42.07 87.51 33.54 84.54C22.88 80.82 13.64 72.76 8.26 62.88C5.64 58.07 4.04 52.72 3.37 47.3C2.88 43.31 2.84 40.01 3.46 36.03C4.92 26.66 10.36 17.8 18.44 12.74C20.82 11.25 23.64 9.93 26.41 9.36C30.85 8.45 33.73 8.05 38.3 8.24C40.52 8.33 42.74 9.27 44.94 8.93C64.65 5.93 48.74 6.18 57.78 5.2C59.84 4.98 61.01 5.03 62.99 5.59C63.34 5.69 63.87 6.06 63.89 6.5C63.92 7.21 62.77 7.39 62.19 7.81C60.53 9.02 59.28 10.99 59.81 13.08C60.71 16.63 66.75 19.54 68.21 20.85C72.07 24.33 75.19 28.65 79.38 31.72C80.63 32.64 81.92 33.51 83.25 34.31C83.68 34.57 85.48 35.69 86.45 35.44C86.64 35.39 86.77 35.2 86.86 35.03C87.09 34.57 87.21 34.06 87.37 33.57C87.61 32.84 89 30.34 87.87 29.34C84.92 26.73 83.8 26.51 81.85 23.32C79.06 18.75 78.34 13.34 79.46 8.15C79.78 6.68 80.47 4.52 81.57 3.4C82.11 2.85 83.21 2.94 83.55 3.7C84.94 6.81 84.28 7.28 86.36 9.38C87.5 10.53 90.93 11.92 91.68 12.38C93.16 13.3 94.25 14.47 95.01 16.03C95.42 16.86 95.63 17.78 95.94 18.65ZM72.3 77.02C67.93 73.54 66.83 73.01 63.28 68.99C58.07 63.11 54.3 56.18 49.4 50.07C42.53 41.5 32.84 35.65 22.1 33.51C21.07 33.3 20.02 33.13 18.97 33.04C16.45 32.82 14.46 33.01 11.94 33.58C11.61 33.65 11.3 33.85 11.06 34.09C10.52 34.64 10.48 35.5 10.52 36.2C10.74 40.02 11.23 43.37 12.33 47.12C12.99 49.36 13.82 51.56 14.78 53.69C16.51 57.54 18.93 61.76 21.95 64.84C23.43 66.35 24.94 67.82 26.56 69.18C27.8 70.23 29.14 71.16 30.51 72.04C31.47 72.66 32.48 73.21 33.53 73.68C34.49 74.11 36.39 74.56 37.48 74.67C38 74.72 38.52 74.73 39.04 74.69C39.5 74.65 39.97 74.6 40.4 74.43C40.94 74.22 41.45 73.91 41.92 73.56C43.58 72.32 40.44 68.27 40.32 67.99C40.1 67.49 40.01 66.94 39.93 66.4C39.88 66.03 39.87 65.64 39.92 65.27C40.22 62.9 43.7 64.58 44.66 65.05C46.98 66.18 50.46 68.6 52.35 69.97C56.54 73.01 59.71 76.34 64.91 77.07C67.48 77.43 68.42 77.43 70.8 77.31C72.15 77.24 71.82 77.5 72.3 77.02ZM62.25 39.14C62.62 39.39 62.93 39.76 63.36 39.89C66.31 40.8 65.76 39.65 67.63 41.32C69.09 42.63 68.21 45.21 68.22 46.66C68.23 47.79 68.89 49.02 69.71 49.77C70.95 50.9 72.65 52.19 74.48 52.01C75.39 51.92 76.28 51.66 77.16 51.39C77.49 51.29 78.43 50.83 78.6 50.39C79.12 49.06 78.38 47.96 77.69 46.79C75.45 42.99 74.51 41.83 71.46 38.89C70.8 38.25 69.57 37.38 68.68 37.01C68.14 36.78 67.57 36.61 67 36.48C65.43 36.13 62.82 36.23 62.16 38.08C62.04 38.41 62.22 38.79 62.25 39.14ZM62.84 43.55a1.36 1.36 0 1 0 2.72 0a1.36 1.36 0 1 0 -2.72 0Z";
		var NOTICE_BANNER_ICON_GLYPH = [
			React.createElement("path", { fillRule: "evenodd", d: "M4.85 2.3h3.9a3.7 3.7 0 0 1 0 7.4h-3.9a3.7 3.7 0 0 1 0-7.4zM3.2 3.95h7.3v.95H3.2zM3.2 5.45h7.3v.95H3.2zM3.2 6.95h4.9v.95H3.2z" }),
		];
		function NOTICE_BANNER_ICON(props) {
			var size = props && props.size ? props.size : 18;
			return React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", color: "light-dark(#727601,#959a00)", "aria-hidden": "true" }, [
				React.createElement("path", { key: "whale", transform: "translate(0.46 12.05) scale(0.13158)", fillRule: "evenodd", d: NOTICE_BANNER_ICON_WHALE }),
				React.createElement("g", { key: "glyph", transform: "translate(11.35 1.15) scale(0.88)" }, NOTICE_BANNER_ICON_GLYPH)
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
				var callApi = function () { return rpc.call("/api", "host-compat" + "/" + method, payload || {}); };
				var callLegacy = function () { return rpc.call("/host-compat", method, payload || {}); };
				return Promise.resolve().then(callApi).catch(function () { return callLegacy(); }).then(function (res) {
					return res && typeof res === "object" ? res : { ok: false, error: { code: "bad-response" } };
				}).catch(function (err) { return { ok: false, error: { code: "transport", message: String((err && err.message) || err) } }; });
			}
			var runtime = {
				t: tPage,
				get: function () { return state; },
				subscribe: function (fn) { subs.add(fn); return function () { subs.delete(fn); }; },
				save: function (patch) {
					return call("notice-ui/set", { ui: patch || {} }).then(function (res) {
						if (res && res.ok && res.value && res.value.ui) setUi({ sidebarEntry: res.value.ui.sidebarEntry === true });
						return res;
					});
				},
				refresh: function () {
					return call("notice-ui/get", {}).then(function (res) {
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
				return pph("div", { className: "dsh-pp-entry", "data-pp-entry": "@ericality/dsh-notice-banner", "data-on": on ? "1" : "0" }, [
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
				return pph("div", { className: "dsh-pp-page", "data-pp-page": "@ericality/dsh-notice-banner" }, [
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
			ctx.effect(function () { return runtime.subscribe(apply); }, "ui-notice-banner: sidebar entry sync");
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
		var inject = ["slots", "uiConversation", "connection", "sessions", "layout"]; // 2026-09-09 移植: uiConversation 取代旧 conversationEvents (0.1.2-rc.1); P1-2: sessions = 当前会话 id（store 取数入参）

		// ── 设置面样式：共享内核（单一源 shared/ui/settings.css）＋ 本包 owner 差异 ──────────────────
		// 内核：SETTINGS_KERNEL_CSS 的标记段由 scripts/sync-ui-kernel.mjs 从 shared/ui/settings.css
		//   逐字同步（98 条；禁止手改段内）。独立 style id = dsh-nb-kernel-css，getElementById 守卫幂等注入。
		// owner：只保留内核无法表达的本包真正差异（身份强调色），全部挂 .cfg-card[data-nb-root] 前缀，
		//   防多包内核按加载顺序互相覆盖（P2 口径）。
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
		var SETTINGS_OWNER_CSS = [
			".cfg-card[data-nb-root]{--pp-accent:light-dark(#727601,#959a00)}"
		].join("\n");
		/** 设置面样式注入：内核 style 与 owner style 各用独立 id、各自幂等（启动/热重载不重复插标签）。 */
		function injectSettingsCss() {
			try {
				if (!document.getElementById("dsh-nb-kernel-css")) {
					var stK = document.createElement("style");
					stK.id = "dsh-nb-kernel-css";
					stK.textContent = SETTINGS_KERNEL_CSS.join("\n");
					(document.head || document.documentElement).appendChild(stK);
				}
			} catch (eK) { /* 内核样式失败不影响功能 */ }
			try {
				if (!document.getElementById("dsh-nb-card-css")) {
					var stO = document.createElement("style");
					stO.id = "dsh-nb-card-css";
					stO.textContent = SETTINGS_OWNER_CSS;
					(document.head || document.documentElement).appendChild(stO);
				}
			} catch (eO) { /* owner 样式失败不影响功能 */ }
		}

		/** client 插件主体: 注册节点定义 + 横幅渲染槽位 */
		/** ★批4 `T29` 设置卡卡体（`#A299` 用户裁；文案逐字照小预览 `public/notice-banner-foldkeep-preview.html`）。
		 *  只注册**卡体**（外壳/折叠/标题行由容器提供 ⇒ 不自绘外壳，遵循折叠胶囊卡契约），与 `host-compat` 同形。
		 *  ★批4b ①（`#A330` 用户裁「摘要可以加 只是放在卡片折叠那里感觉怪怪的」）：**本卡只留折叠开关** ——
		 *  「历史存量」读数**已独立成项**（key `notice-banner-legacy`，见 `LegacyCard`/`LegacySummary`）。
		 *  负向判据：本卡内**不得再出现** `data-notice-legacy-*` 或「历史存量」字样。 */
		/** ★ `#A29`：**面板点名**读数（订阅 store 快照 ⇒ 随对齐结果更新）。
		 *  **只读 `storeRenderState.hint`**（由 `storeAlignAll()` 一处写）⇒ 健康会话取回 `""` ⇒ 面板**不渲染该行**
		 *  （`ENV §二` 信号纪律：健康会话该信号必须为 0）。订阅不可用 ⇒ 只按当次渲染现读，不编造、不抛。 */
		function useHintReadout() {
			var ring = React.useState(0);
			React.useEffect(function () {
				var un = null;
				try { un = subscribeStore(function () { ring[1](function (n) { return (n + 1) % 1000000; }); }); } catch (e) { /* 订阅层不可用 ⇒ 静默 */ }
				return function () { try { if (un) un(); } catch (e0) { /* 忽略 */ } };
			}, []);
			try {
				var base = String(storeRenderState.hint || "");
				// ★`#A35` 步2：**面板点名「档位退化」** —— 有 `tail` 档（无行事实、退回合末尾）⇒ 追加 `hist-anchor-tail`。
				//   复用同一 `data-notice-hint` 元素（零新增界面元素），健康（全 exact）⇒ 不出该码。
				var hs = null; try { hs = window.__DSH_NOTICE_HIST__ || null; } catch (e) { hs = null; }
				var tail = hs && typeof hs.tail === "number" ? hs.tail : 0;
				if (tail > 0) base = base ? (base + ",hist-anchor-tail") : "hist-anchor-tail";
				// 只读诊断锚（供探针机械取"面板实际会渲染的串"；**不是**界面元素）
				try { window.__DSH_NOTICE_HINT_PANEL__ = { codes: base, hist: hs }; } catch (eP) { /* 忽略 */ }
				return base;
			} catch (e1) { return ""; }
		}
		/** ★P4 路线 B（设置配置段）：折叠开关行改纵向 cfg-section ＋ cfg-field —— cfg-head 内
		 *  cfg-label ＋ role=switch 的 cfg-switch（38x21，禁原生 checkbox）＋ cfg-hint；面板点名/滚动补滚
		 *  诊断行改 cfg-note（data-tone 视语义：异常/未提供用 warn）。机器锚点 data-nb="foldkeep-switch"
		 *  / data-on、data-notice-hint、data-notice-scrollseam **逐字保留**（外部探针与降级可见性判据在用）。 */
		function FoldKeepCard(props) {
			var cfg = (props && props.configForm) || null;
			var cfgOn = useConfigBool(cfg, "foldKeep", foldKeepOn());
			var onState = React.useState(cfgOn);
			function toggle() {
				var next = (cfgOn === true) ? false : true;
				try { setFoldKeep(next); } catch (e) { /* 本地镜像失败不阻断 */ }
				try { if (cfg && typeof cfg.mutate === "function") cfg.mutate([{ op: "set", path: ["foldKeep"], value: next }]); } catch (e) { /* 保存失败保留本地镜像 */ }
			}
			var seam = null; try { seam = nsSeamState(); } catch (e) { seam = null; }
			var seamOn = !!(seam && seam.hasService);
			// ★ `#A29`（P2′/P1′ 面板点名）：`data-notice-hint` **只进面板**（配置段），
			//   **禁进会话界面**（用户 2026-11-14 明确「不做界面提示」）。非空才渲染 ⇒ 健康会话零可见元素。
			var hintCode = useHintReadout();
			var hintNote = hintCode ? React.createElement("div", {
				key: "hint", className: "cfg-note", "data-tone": "warn", "data-notice-hint": hintCode
			}, "卡片落点：" + hintCode + "（本会话 · 仅面板可见）") : null;
			var seamNote = React.createElement("div", {
				key: "seam", className: "cfg-note", "data-tone": seamOn ? "ok" : "warn",
				"data-notice-scrollseam": seamOn ? "on" : "missing"
			}, seamOn
				? "滚动补滚：在位（中间件 hostScroll · 仅卡片出现前读者真在底时补）"
				: "滚动补滚：**停用**（中间件 hostScroll 未提供 ⇒ 只丢补滚，卡片照常渲染）");
			var on = onState[0] === true;
			return React.createElement("div", { className: "cfg-section", "data-section": "fold-keep" }, [
				React.createElement("div", { className: "cfg-fields", key: "fields" }, [
					React.createElement("div", { className: "cfg-field", key: "fold" }, [
						React.createElement("div", { className: "cfg-head", key: "head" }, [
							React.createElement("div", { className: "cfg-label", key: "label" }, "折叠回合仍显示队列 / 重启 / 错误卡"),
							React.createElement("button", {
								key: "sw", type: "button", role: "switch", className: "cfg-switch",
								"data-nb": "foldkeep-switch", "data-on": on ? "true" : "false",
								"data-cfg-switch": "foldKeep",
								"aria-checked": on ? "true" : "false",
								"aria-label": "折叠回合仍显示队列 / 重启 / 错误卡",
								onClick: toggle
							})
						]),
						React.createElement("div", { className: "cfg-hint", key: "hint2" }, on
							? "开：与旧版一致 —— 回合折叠时这三类卡仍显示。"
							: "默认关 —— 回合折叠时这三类卡不显示（展开后照常显示）。")
					])
				]),
				hintNote,
				seamNote
			]);
		}
		/** ★批4b ①：`LegacyCard`/`LegacySummary` 共用的读数 ＋ **store 订阅**（快照变化 ⇒ 重渲染）。
		 *  订阅语义沿用既有 `subscribeStore`（**订阅数 = 取数的唯一驱动**，段 2 修复①）—— 本页原本已有
		 *  保活订阅（`odKeepAliveEnsure`）⇒ 请求面不变，只是让**摘要行随读数更新**（否则首次渲染落在
		 *  `loading` 时不会自愈）。退订/订阅异常一律吞掉，绝不打断宿主。 */
		function useLegacyReadout() {
			var ring = React.useState(0);
			React.useEffect(function () {
				var un = null;
				try { un = subscribeStore(function () { ring[1](function (n) { return (n + 1) % 1000000; }); }); } catch (e) { /* 订阅层不可用 ⇒ 静默：读数仍按当次渲染现读 */ }
				return function () { try { if (un) un(); } catch (e0) { /* 忽略 */ } };
			}, []);
			return legacyReadout();
		}
		/** ★批4b ①（`#A330`）：**「历史存量」读数独立成项 —— 卡体**（展开后可见）。
		 *  机器锚点 `data-notice-legacy-readout` / `-historic` / `-list-total` **本卡独有**（`#A320` 沿用同名，
		 *  由折叠开关卡**搬来**此处）；数值由清单现读（`E49`：不硬编码）；三态 `ok`/`unsupported`/`loading` 保留。 */
		/** ★P4 路线 B（设置配置段）：历史存量读数与容量提示改 cfg-list ＋ cfg-row（cfg-row-main /
		 *  cfg-row-t / cfg-row-d），数值用 cfg-code；三态 ok/unsupported/loading 与机器锚点
		 *  data-notice-legacy-readout / -historic / -list-total **逐字保留**（数值由清单现读，不硬编码、
		 *  不编造 0）；未就绪/读取中另以 cfg-status data-tone 如实标状态。 */
		function LegacyCard() {
			var lr = useLegacyReadout();
			var ok = lr.state === "ok";
			var main = null;
			var status = null;
			if (ok) {
				main = React.createElement("div", { className: "cfg-row-main", key: "main" }, [
					React.createElement("div", { className: "cfg-row-t", key: "t" }, [
						"历史存量 ", React.createElement("span", { className: "cfg-code", key: "n" }, String(lr.n)), " 张（不告警 · 逐张可查）"
					]),
					React.createElement("div", { className: "cfg-row-d", key: "d" }, [
						"清单容量 ", React.createElement("span", { className: "cfg-code", key: "cap" }, String(lr.total)), " 张 · 只减不增 · 新增必告警"
					])
				]);
			} else if (lr.state === "unsupported") {
				main = React.createElement("div", { className: "cfg-row-main", key: "main" }, [
					React.createElement("div", { className: "cfg-row-t", key: "t" }, "历史存量：未就绪（服务端未上报该读数）"),
					React.createElement("div", { className: "cfg-row-d", key: "d" }, "不编造 0；升级服务端后自动显示（数值由清单现读取得）")
				]);
				status = React.createElement("span", { className: "cfg-status", key: "st", "data-tone": "warn" }, "未就绪");
			} else {
				main = React.createElement("div", { className: "cfg-row-main", key: "main" }, [
					React.createElement("div", { className: "cfg-row-t", key: "t" }, "历史存量：读取中…"),
					React.createElement("div", { className: "cfg-row-d", key: "d" }, "数值由清单现读取得（不硬编码）")
				]);
				status = React.createElement("span", { className: "cfg-status", key: "st", "data-tone": "muted" }, "读取中…");
			}
			return React.createElement("div", { className: "cfg-section", "data-section": "legacy" }, [
				React.createElement("div", { className: "cfg-fields", key: "fields" }, [
					React.createElement("div", { className: "cfg-list", key: "list" }, [
						React.createElement("div", {
							className: "cfg-row", key: "row",
							"data-notice-legacy-historic": ok ? String(lr.n) : void 0,
							"data-notice-legacy-list-total": ok ? String(lr.total) : void 0,
							"data-notice-legacy-readout": lr.state
						}, [main, status])
					])
				])
			]);
		}
		/** ★P4 路线 B（设置配置段 · 入口）：插件详情页配置段里的「在左侧栏显示入口」布尔项改
		 *  cfg-section ＋ cfg-field（cfg-head 内 cfg-label ＋ role=switch 的 cfg-switch）。页面壳的
		 *  入口行仍由 makeEntrySwitch 渲染 dsh-pp-entry/dsh-pp-sw（页壳结构本批不动）。
		 *  功能锚点 data-pp-switch="sidebar-entry" 与写端点 notice-ui/set（载荷键 sidebarEntry）不变。 */
		function makeCfgEntryField(runtime) {
			return function CfgEntryField() {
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
				return ppr.createElement("div", {
					className: "cfg-section", "data-section": "entry",
					"data-pp-entry": "@ericality/dsh-notice-banner", "data-on": on ? "1" : "0"
				}, [
					ppr.createElement("div", { className: "cfg-fields", key: "fields" }, [
						ppr.createElement("div", { className: "cfg-field", key: "field" }, [
							ppr.createElement("div", { className: "cfg-head", key: "head" }, [
								ppr.createElement("div", { className: "cfg-label", key: "label" }, t("entry.label")),
								ppr.createElement("button", {
									key: "sw", type: "button", role: "switch", className: "cfg-switch",
									"data-pp-switch": "sidebar-entry", "data-cfg-switch": "sidebarEntry",
									"aria-checked": on ? "true" : "false", "aria-label": t("entry.label"),
									disabled: busy, onClick: toggle
								})
							]),
							ppr.createElement("div", { className: "cfg-hint", key: "hint" }, t("entry.desc"))
						])
					])
				]);
			};
		}
		/** P4 路线 B：设置配置段根 = 唯一纵向 cfg-card（data-nb-root 供 owner 样式作用域；data-cfg-root
		 *  为统一 DOM 契约锚点）。entryField 仅配置段传入（页面壳已有自己的入口行，避免重复入口开关行）。 */
		function NoticeBannerCfgCard(props) {
			var children = [];
			if (props && props.entryField) children.push(props.entryField);
			// v5（2026-12-11 插件 UI 重设计）：2 Tab —— 显示（可写两项）/ 诊断（只读读数）。
			var tabState = React.useState(function () { try { return localStorage.getItem("dsh-pp-tab:dsh-notice-banner") || "display"; } catch (e) { return "display"; } });
			var activeTab = tabState[0];
			var setActiveTab = tabState[1];
			function switchTab(k) { setActiveTab(k); try { localStorage.setItem("dsh-pp-tab:dsh-notice-banner", k); } catch (e) {} }
			children.push(React.createElement("div", { className: "cfg-tabs", role: "tablist", key: "tabs", "data-nb-tabs": "1" }, [
				React.createElement("button", { key: "display", type: "button", className: "cfg-tab", role: "tab", "aria-selected": String(activeTab === "display"), onClick: function () { switchTab("display"); } }, "显示"),
				React.createElement("button", { key: "diag", type: "button", className: "cfg-tab", role: "tab", "aria-selected": String(activeTab === "diag"), onClick: function () { switchTab("diag"); } }, "诊断")
			]));
			children.push(React.createElement("div", { className: "cfg-tabpanel", key: "panel", "data-tab": activeTab },
				activeTab === "display"
					? React.createElement(FoldKeepCard, { key: "fk", configForm: props && props.configForm })
					: React.createElement(LegacyCard, { key: "lg" })
			));
			return React.createElement("div", {
				className: "dsh-nb-cfg cfg-card", "data-nb-root": "1",
				"data-cfg-root": "@ericality/dsh-notice-banner"
			}, children);
		}
		/** ★批4b ①：**同 key 的 summary 兄弟槽 = 折叠标题行 —— 读数就在这里（列表里不展开即可见）**。
		 *  结构照折叠胶囊卡契约（`docs/任务记录/2026-09-12-本地插件折叠卡-契约.md` §5.4）：
		 *  `lp-ico` / `lp-title` / `lp-badge` / `lp-hint` 四件**并列**（**不加包裹元素** —— 否则宿主
		 *  `.dsh-lp-sum` 的 flex/gap 与 `.lp-hint{margin-left:auto}` 全失效；同 `host-compat` 的 Fragment 写法）。
		 *  机器锚点：`data-notice-legacy-summary`（三态）＋ `-summary-n`（ok 时的读数，供"同源对撞"用）。 */
		function LegacySummary() {
			var lr = useLegacyReadout();
			var title = lr.state === "ok"
				? "历史存量 " + lr.n + " 张（不告警 · 逐张可查）"
				: (lr.state === "unsupported" ? "历史存量：未就绪（服务端未上报该读数）" : "历史存量：读取中…");
			var hint = lr.state === "ok"
				? "清单容量 " + lr.total + " 张"
				: (lr.state === "unsupported" ? "不编造 0" : "读清单中…");
			return React.createElement(React.Fragment, null, [
				React.createElement("span", { className: "lp-ico", key: "ico" }, "🗂"),
				React.createElement("span", {
					className: "lp-title", key: "title",
					"data-notice-legacy-summary": lr.state,
					"data-notice-legacy-summary-n": lr.state === "ok" ? String(lr.n) : void 0
				}, title),
				React.createElement("span", { className: "lp-badge", key: "badge" }, "本地插件"),
				React.createElement("span", { className: "lp-hint", key: "hint" }, hint)
			]);
		}
		/** ★`#A320` ①：**历史存量读数（设置面）** —— 数值由**清单现读**取得（全局卡 `counts.legacyHistoric` /
		 *  `legacyListTotal`，由 B 侧按清单现算）⇒ **不硬编码**（`E49`）；取不到 ⇒ 如实「读取中…」，**不编造 0**。 */
		function legacyReadout() {
			var cards = [];
			try { cards = storeStateCards(); } catch (e) { return { state: "loading", n: null, total: null }; }
			for (var i = 0; i < cards.length; i++) {
				var c = cards[i];
				if (!c || String(c.kind) !== "alert" || String(c.scope) !== "global" || !c.counts) continue;
				var hasN = typeof c.counts.legacyHistoric === "number";
				var hasT = typeof c.counts.legacyListTotal === "number";
				// ★**键缺 ≠ 0**（`#A320` 子线实测点名）：服务端未上报该读数（跨版本半部署）⇒ **如实报"未就绪"，绝不编造 0**
				//   （`ENV §一.6②`：禁"报 OK 而功能坏"、"不展示"≠"看不见"；`E49`：数值现读、不硬编码）。
				if (!hasN && !hasT) return { state: "unsupported", n: null, total: null };
				return { state: "ok", n: hasN ? c.counts.legacyHistoric : null, total: hasT ? c.counts.legacyListTotal : null };
			}
			return { state: "loading", n: null, total: null };
		}
		/** 同 key 的 summary 兄弟槽（折叠标题行）
		 *  ★批5 `T39`（`#A335` 用户逐字「1 2修」）：**补齐折叠胶囊卡契约 §5.4 的四件** ——
		 *  `lp-ico`／`lp-title`／`lp-badge`／`lp-hint`，四件**并列不加包裹元素**（同 `LegacySummary`／`host-compat`），
		 *  其中 `lp-hint` 为**开关动态文案**。此前只有一个裸 `<span class="dsh-nb-fk-sum">`（批4 `T29` 遗留；
		 *  `#A332` 件① 把本插件接入 `localplugin-fold-smoke.mjs` 时点名该偏差）。
		 *  图标取 📌（"保留/钉住"语义，与相邻卡 ⚡⛰💰🧩🖼🔔🛡🗂 均不撞）。 */
		function FoldKeepSummary() {
			return React.createElement(React.Fragment, null, [
				React.createElement("span", { className: "lp-ico", key: "ico" }, "📌"),
				React.createElement("span", { className: "lp-title", key: "title" }, "折叠回合卡片"),
				React.createElement("span", { className: "lp-badge", key: "badge" }, "本地插件"),
				React.createElement("span", { className: "lp-hint", key: "hint" }, foldKeepOn() ? "保留显示（开）" : "折叠时不显示（默认）")
			]);
		}

		/* v0.12.2（2026-12-11 入口开关归位）：把本插件自己的 sidebarEntry 读/订/写交给宿主适配层顶部汇总条；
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
			pluginCtx = ctx; // 队列面板经 ctx.get("connection").rpc 调用服务端 /queue 通道
			/* ★#391（2026-12-07）：可用性健康面 —— 启动后先探一次（给兄弟插件尽早快照；不强制刷屏），
			   页面重新可见且快照过期时复探；无订阅/无会话（只开插件页）也能拿到健康态。 */
			try {
				setTimeout(function () { void nbHealthProbe(false); }, 1500);
				if (typeof document !== "undefined" && document.addEventListener) {
					document.addEventListener("visibilitychange", function () {
						try { if (!document.hidden) void nbHealthProbe(false); } catch (eHV) { /* 忽略 */ }
					});
				}
			} catch (eNHApply) { /* 无定时器环境（测试）⇒ 只靠消费方按需复探 */ }
			injectGlassCss(); // v0.8.0 液态玻璃 v2 样式 (幂等)
			syncFoldKeepCss(); // ★批4 `T29`：按开关决定是否注入"折叠保留"两条 CSS（甲-0；默认关 ⇒ 不注入）
			syncTypesCss(); // ★0.13.0（方案 B）：类型注册表浅色规则（NB_TYPES null ⇒ 移除；apply 时幂等同步）
			syncRowCss(); // ★0.11.40（P3x）：我们的 flow 行高度/可见性兜底（仅 notice-banner 行；默认开，dsh-notice-row-css="0" 可关）
			startGapHeal(); // ★0.11.81（2026-12-08）：会话行「假空白」自愈（宿主折叠动效残留 + 本插件空壳行；dsh-notice-gap-heal="0" 可关）
			ctx.uiConversation.events.register(noticeBannerDefinition); // 2026-09-09 移植: 0.1.2-rc.1 新引擎注册(原 conversationEvents.register)
			// 段 2 修复①：**不再**在 apply 期启动轮询 —— 取数由**订阅层**驱动（无组件订阅 ⇒ 零请求、零定时器）。
			// obs#3 段R C2（**订阅下限 ≥1**，仲裁 #A124 §1 首选路径）：本批**只加一条保守兜底** ——
			//   apply 后 **3 s** 一次性复查：**若当时"锚点组件订阅数 = 0"且正在查看某会话** ⇒ 挂一个**保活订阅**
			//   （它**不是锚点**、**不进 `storeAnchorUniverse()`** ⇒ 不影响对齐/文档序），只为让取数**不停摆**、
			//   使 `pendingCount`/异常标记**如实**（治 fail2「锚点全无 ⇒ 卡静默消失而 `pendingCount` 读 0」）。
			//   ⚠️ 正常情形（页面有锚点节点）⇒ 本兜底**不注册任何订阅** ⇒ "无订阅 ⇒ 零请求" 逐字不变。
			try {
				setTimeout(function () {
					try { if (currentSessionId()) odKeepAliveEnsure(); } catch (e1) { /* 忽略 */ }
				}, 3000);
			} catch (e0) { /* 无定时器环境（测试）⇒ 只靠组件订阅路径 */ }
			// ★W7（2026-11-12）「历史条幅按轮展示」：注册 `conversation.chat.turnTail` 的 list 贡献。
			//   为什么用 `ctx.slots.inject` 而不是直接 `register`：该槽是宿主 `conversation.chat.node` 的**子槽**，
			//   直接注册会与声明竞态（ui-slots 载入期校验会抛 "not declared"）；`inject` 等声明就位再注册，
			//   声明塌缩时自动注销（与 `@deepseek-ai/dsh-client-ui-deliverables` 同法）。
			//   为什么必须给 `id`：0.2.2 把该槽声明为 `kind:"list"` ⇒ 强制 `options.id`（W1b 现读：
			//   `list slot "conversation.chat.turnTail" requires options.id`）。
			//   槽不存在/更旧/契约不符 ⇒ try/catch 静默降级（不崩槽、不空白、不影响既有横幅渲染）。
			try {
				if (ctx.slots && typeof ctx.slots.inject === "function") {
					ctx.slots.inject("conversation.chat.turnTail", function () {
						try {
							var d = ctx.slots.register({
								name: "conversation.chat.turnTail",
								id: "dsh-notice-banner/history",
								// ★同时给 `select`：0.1.2 把该槽声明为 **chain**（校验要求 `options.select`），0.2.2 声明为
								//   **list**（校验要求 `options.id`、渲染时不读 `select`）。两者都给 ⇒ 跨代都能注册：
								//   0.1.2 上 `select` 恒返回 null ＝「本入口不参选」⇒ 渲染逐字走原有 fallback（行为不变、零 console 噪音）；
								//   0.2.2 上 `select` 被忽略 ⇒ 按 list 渲染（实测 V3c① 修前：只给 id 会在 0.1.2 抛
								//   `chain slot "conversation.chat.turnTail" requires options.select` 并污染 console）。
								select: function () { return null; },
								order: 100,
								registrant: "dsh-notice-banner"
							}, HistoryTurnTail);
							return d;
						} catch (e) {
							try { console.warn("[dsh-notice-banner] turnTail 注册跳过: " + String(e && e.message || e)); } catch (e1) { /* 忽略 */ }
							return function () {};
						}
					});
				} else {
					try { console.warn("[dsh-notice-banner] ctx.slots.inject 不可用 ⇒ 历史条幅停用"); } catch (e3) { /* 忽略 */ }
				}
			} catch (e) {
				try { console.warn("[dsh-notice-banner] turnTail inject 跳过: " + String(e && e.message || e)); } catch (e4) { /* 忽略 */ }
			}
			ctx.slots.inject("conversation.chat.node", function () {
				return ctx.slots.register({
					name: "conversation.chat.node",
					key: "notice-banner"
				}, NoticeBannerView);
			});
			// ★0.13.0（方案 B）：pinned 置顶层（`shell.overlay`）—— 会话根下方、对齐聊天列、按卡高留白；
			//   注册失败只告警（流程照常；pinned 卡不显示但旧 flow 路径不受影响）。
			try {
				if (ctx.slots && typeof ctx.slots.inject === "function") {
					ctx.slots.inject("shell.overlay", function () {
						return ctx.slots.register({ name: "shell.overlay", id: "notice-banner.pinned" }, PinnedLayer);
					});
				}
			} catch (ePinnedReg) {
				try { console.warn("[dsh-notice-banner] pinned 置顶层注册失败: " + String((ePinnedReg && ePinnedReg.message) || ePinnedReg)); } catch (e2) { /* 忽略 */ }
			}
			// ── 左栏常驻入口与统一页壳（2026-11-27 插件统一优化 d.3；本包 inject 面含 uiConversation 不含 locale ⇒ 文案兜底） ──
			injectPageCss();
			injectSettingsCss(); // P4：设置面共享内核（98 条）＋ owner 差异，独立 style id 幂等注入

			var NB_PANEL_TEXT = { "page.title": "横幅卡片渲染", "page.sub": "通知与费用横幅的折叠、历史读数与诊断锚；本页与插件页本插件配置段同源", "entry.label": "在左侧栏显示入口", "entry.menu": "横幅卡片渲染", "entry.desc": "关闭后左栏不显示本页入口；关闭的入口收进左侧栏「更多」菜单" };
			try { if (ctx.locale && typeof ctx.locale.register === "function") ctx.effect(function () { return ctx.locale.register(PANEL_NS, PANEL_DICT); }, "ui-notice-banner: panel dictionaries"); } catch (e) { /* 无 locale 基本面 ⇒ 中文兜底 */ }
			var NB_TPAGE = function (key) { try { if (ctx.locale && typeof ctx.locale.bind === "function") { var v = ctx.locale.bind(PANEL_NS)(key); if (v && v !== key) return v; } } catch (e) { /* 回落 */ } return NB_PANEL_TEXT[key] || key; };
			var entryRuntime = createEntryRuntime(ctx, NB_TPAGE);
			var EntrySwitchComp = makeEntrySwitch(entryRuntime);
			syncSidebarEntry(ctx, entryRuntime, { id: PANEL_ID, order: PANEL_ORDER, ns: PANEL_NS, icon: NOTICE_BANNER_ICON, menuRow: makeEntryMenuRow(NOTICE_BANNER_ICON, ctx) });
			registerSidebarEntryForHost(ctx, {
				id: "@ericality/dsh-notice-banner", label: "横幅卡片渲染", order: 80,
				get: function () { var st = entryRuntime.get(); return !!(st && st.ui && st.ui.sidebarEntry === true); },
				subscribe: function (cb) { return entryRuntime.subscribe(cb); },
				load: function () { return entryRuntime.refresh(); },
				set: function (on) { return entryRuntime.save({ sidebarEntry: on === true }); }
			});
			// 配置卡迁到插件详情页（plugins.bundle.config，key = 包名）；
			// 折叠开关读写宿主官方 Config，历史存量读数与诊断锚仍按原口径渲染。
			// ★P4 路线 B：配置段组件改纵向 cfg-card（入口/折叠/历史存量三段 cfg-section）——详情段专属组件
			//   额外带 cfg 入口开关段；左栏页沿用带 dsh-pp-entry 入口行的页壳组合（页壳结构本批不动）。
			try {
				var cfgForm = null;
				try { var cfSvc = ctx.get ? ctx.get("configForms", false) : null; cfgForm = cfSvc && typeof cfSvc.get === "function" ? cfSvc.get("notice-banner") : null; } catch (e0) { cfgForm = null; }
				var CfgEntryField = makeCfgEntryField(entryRuntime);
				var ConfigCardWithEntry = function ConfigCardWithEntry(props) {
					return React.createElement(NoticeBannerCfgCard, Object.assign({}, props, { entryField: React.createElement(CfgEntryField, { key: "entry" }) }));
				};
				var EntryCardComp = makeEntryCard(entryRuntime, NoticeBannerCfgCard, EntrySwitchComp);
				var thisPage = makePanelPage(entryRuntime, EntryCardComp, NOTICE_BANNER_ICON);
				var nbInject = function () { return { configForm: cfgForm, pageT: entryRuntime.t, entryT: entryRuntime.t }; };
				ctx.slots.inject("main", function () {
					return ctx.slots.register({ name: "main", key: PANEL_ID, locale: PANEL_NS, inject: nbInject }, thisPage);
				});
				// 2026-12-28（0.14.0）详情页配置项下线：不再注册 plugins.bundle.config；左栏页与入口开关原分工不变。
				// （CfgEntryField/ConfigCardWithEntry 保留给旧宿主/测试引用，不再挂详情页。）
			} catch (e) { /* 配置槽不可用 ⇒ 静默（本地开关与读数路径照常） */ }
		}

		exports.inject = inject;
		exports.apply = apply;
		// v0.11.0 (期乙): 冒烟测试专用导出 (仅 window.__DSH_SMOKE__ 置位时, 生产浏览器不置位不启用)
		if (typeof window !== "undefined" && window.__DSH_SMOKE__) {
			exports.__test = {
				NoticeBannerView: NoticeBannerView,
				RestartPanel: RestartPanel, // v0.9.7: 优雅重启面板 (僵尸横幅自愈逻辑专测 scripts/gr-banner-stale-test.mjs)
				InstallPanel: InstallPanel, // ★0.13.0（方案 B）：优雅安装面板
				PinnedLayer: PinnedLayer,   // ★0.13.0（方案 B）：pinned 置顶层
				HistoryCard: HistoryCard,   // ★0.13.0（方案 B）：历史归档卡（descriptor 消费判据用）
				NB_CLIENT_VER: NB_CLIENT_VER,
				// ★0.13.0（方案 B）：类型注册表 / pinned 判定 / 路由剔除 / 浅色 CSS 生成（离线判据 probes/pinned-client-test.mjs）
				get NB_TYPES() { return NB_TYPES; },
				nbSetTypes: nbSetTypes,
				nbTypeOfEntry: nbTypeOfEntry,
				nbPinnedEntry: nbPinnedEntry,
				nbPinnedActive: nbPinnedActive,
				nbPinnedEntryStale: nbPinnedEntryStale,
				nbFilterFlowKeys: nbFilterFlowKeys,
				nbTypesCss: nbTypesCss,
				syncTypesCss: syncTypesCss,
				NB_PINNED_STALE: NB_PINNED_STALE,
				nbPinnedMarkStale: nbPinnedMarkStale,
				nbPinnedIsStale: nbPinnedIsStale,
				nbResetPinnedStale: nbResetPinnedStale,
				pinnedSessionGeo: pinnedSessionGeo,
				INSTALL_PHASE_TEXT: INSTALL_PHASE_TEXT,
				// ★0.13.0（方案 B）：store 集成判据口（仅 __DSH_SMOKE__ 下存在；生产不置位）
				storeRefreshForTest: storeRefresh,
				storeRefreshCurrentForTest: storeRefreshCurrent,
				storeSnapshotForTest: function () {
					return {
						sessionId: storeState.sessionId,
						keys: storeState.keys.slice(),
						pinnedKeys: Array.isArray(storeState.pinnedKeys) ? storeState.pinnedKeys.slice() : [],
						allKeys: Object.keys(storeState.byKey || {}),
						entries: storeState.entries
					};
				},
				PALETTE: PALETTE,
				LedgerTree: LedgerTree,
				SessionCostList: SessionCostList,
				SessionTreeList: SessionTreeList,
				ctMoney: ctMoney,
				ctShortSid: ctShortSid,
				ctPctText: ctPctText,
				// v0.11.5: 队列面板状态标签对撞 (scripts/tq-panel-status-harness.mjs 真渲染)
				QueuePanel: QueuePanel,
				statusTag: statusTag,
				statusKind: statusKind,
				QUEUE_STATUS_STYLE: QUEUE_STATUS_STYLE,
				beijingTime: beijingTime,
				oneLine: oneLine,
				// 冒烟专用: 覆盖 /queue RPC (仅 __DSH_SMOKE__ 下存在的测试注入口, 生产永不置位)
				setQueueRpcForTest: function (fn) { __smokeQueueRpc = fn; },
				setInstallRpcForTest: function (fn) { __smokeInstallRpc = fn; },
				setRestartRpcForTest: function (fn) { __smokeRestartRpc = fn; },
				// 段 2 修复③: 渲染开关与锚点策略的可观测面（只读 + 手动关闭）
				storeRender: {
					on: function () { return storeRenderOn(); },
					state: function () { return { autoOff: storeRenderState.autoOff, reason: storeRenderState.reason, overLimit: storeRenderState.overLimit, fetchErrors: storeRenderState.fetchErrors, anchors: storeState.anchorList.length, subscribers: STORE_SUBSCRIBERS,
						// obs#3 修法①（#A60 一-2）：降级态如实可查
						degraded: storeRenderState.degraded, degradeReason: storeRenderState.degradeReason, turnAnchors: Object.keys(storeState.turnAnchor).length,
						// ★ `#A29`：**面板点名串** ＋ 两条兜底的如实计数（`__DSH_SMOKE__` 下的只读诊断面；
						//   与 `window.__DSH_NOTICE_HINT__` 同源同值，均由 `storeAlignAll()` 单点写入）
						hint: storeRenderState.hint,
						indexTurnFallback: storeAlignAll().indexTurnFallback, noAnchorFallback: storeAlignAll().noAnchorFallback,
						// obs#3 修法②（#A70 一 (b1)/(b2)）：锚点宇宙与尾锚点兜底计数
						anchorNodes: Object.keys(storeState.anchorNodes).length,
						// obs#3 段I（#A77 四/五）：`tailAssigned` 改为**单趟真值**（旧口径按锚点调用次数累加 ⇒ 被放大）；
						//   新增 `pendingCount` = **无载体（回合未挂载）条目的如实计数** —— 与 UI 标注行**同源同函数** ⇒ 恒相等
						tailAssigned: storeAlignAll().tailAssigned, pendingCount: storeAlignAll().pending,
						// obs#3 段R ①②（C1–C3 / D1–D3）：**按需锚点 + 保底 + 异常标记**的如实可查面
						//   · `cold=true` = 本页为**冷载/无有效缓存** ⇒ **fail-open 全建**（"首访仍全量"= 已登记限制）
						//   · `kept/fallback/declined` = 按需集合内已建数 / 保底补建数 / 被裁数（被裁者条目落 `pending`）
						//   · `pendingDeclined` = 因"身份首选锚点被裁"而落 pending 的条目数（C3 的**如实计数**）
						//   · `keepAlive` = 保活订阅是否在用（订阅数恒 ≥1）；`pendingStuck` = **诊断计数**（不作触发，见 odAnomaly）
						onDemand: { mode: odMode(), cold: odBk.cold, wantSize: odBk.wantSize, declined: odDeclinedN,
							kept: odKept, fallback: odBk.fallback, keepAlive: odBk.keepAlive,
							pendingDeclined: storeAlignAll().pendingDeclined, staleHidden: odBk.staleHidden,
							yielded: odYieldedN, yieldedFallback: storeAlignAll().yieldedFallback,
							sig: odConfigSig(), sigMiss: odBk.sigMiss,
							staleKeys: odBk.staleKeys, backfills: odBk.backfills, pendingStuck: odBk.pendingStuck,
							wantUnsound: odBk.wantUnsound, anchorMiss: odBk.anchorMiss, cacheDrop: odBk.cacheDrop, expandBuilt: odBk.expandBuilt, expandCapped: odBk.expandCapped,
							expandPending: storeAlignAll().expandPending, pendingNoNode: storeAlignAll().pendingNoNode, anchorSeqHit: storeAlignAll().anchorSeqHit,
							// ★(乙) T18 键1（2026-09-20 用户已签）：**配对计数进观测**（`commandIdHit` 命中 / `commandIdMiss` 配对失败）
							//   —— 配对失败**不静默**：继续走既有 ②③④（与装前逐字等价），此处如实计数（禁"报 OK 而功能坏"）。
							commandIdHit: storeAlignAll().commandIdHit, commandIdMiss: storeAlignAll().commandIdMiss,
							// ★0.11.19（b.5）：**commandId → command/done seq 映射面**（模块级；切会话清空）
							//   `size` = 当前映射条数、`recorded` = 累计登记、`noId` = 不带 commandId 被跳过的事件数、
							//   `cleared` = 切会话清空次数；与 `window.__DSH_NOTICE_CMD__` 同一对象引用（VM 场可直读）。
							cmdSeqIdMap: { size: cmdSeqDiag.size, seen: cmdSeqDiag.seen, recorded: cmdSeqDiag.recorded, noId: cmdSeqDiag.noId, cleared: cmdSeqDiag.cleared },
							coreBuilt: odBk.coreBuilt, coreOverflow: odBk.coreOverflow,   /* 段U4 U5a · U9 L1 · U10 L1′ · U12 M1/M2 */
							mountedAnchors: Object.keys(storeState.anchorMounted).length,
							// obs3S7 段W-2a T2-b 件D：**② 面 + 未定位区 + 渲染回报**的如实可查面
							//   （VM/生产探针据此断言；`spatialOn=false` = 回退位 ON 或 ② 不可读）
							spatialOn: storeAlignAll().spatialOn, spatialDegraded: storeAlignAll().spatialDegraded,
							indexDegraded: storeState.spatial.indexDegraded, slotCount: storeState.spatial.slots.length,
							// ★ `#A29`（P2′/P1′）：`indexTurnFallback` = 因 ② 不可读而按 `turn` 兜底落位的条目数；
							//   `noAnchorFallback` = 三空条目兜底到尾锚的条目数（两者 >0 即面板点名 `hint` 非空）
							indexTurnFallback: storeAlignAll().indexTurnFallback, noAnchorFallback: storeAlignAll().noAnchorFallback,
							slotSeqCount: storeSlotSeqSet() ? Object.keys(storeSlotSeqSet()).length : 0,
							unplacedCount: storeAlignAll().unplacedKeys.length,
							// obs3S7 段W-2b `(a)(b)`：状态卡与观测七项（**只读快照**，供探针/判据取数）
							stateCardKinds: storeStateCards().map(function (c) { return String(c && c.kind) + ":" + String(c && c.scope); }),
							stateCardMode: storeStateCardMode(),
							// ★批16（`#78` 孤岛 `#6`）：**会话级卡张数 = 与服务端状态卡那行同一来源同一值**
							//   （`index.sessionCards` 条数；旧写法 `storeAlignAll().sessionKeys.length` 是**本窗口**口径 ⇒
							//   与全史口径成两个数）。服务端状态卡还没到 ⇒ 如实回退旧口径（不编造 0）。
							sessionCardCount: (function () {
								var n6 = scSessionCardCount(storeStateCards());
								return (Number.isFinite(n6) && n6 >= 0) ? n6 : storeAlignAll().sessionKeys.length;
							})(),
							obsCounts: (function () { var l = storeStateCards(); for (var i = 0; i < l.length; i++) { if (String(l[i].kind) === "degrade" && l[i].counts) return l[i].counts; } for (var j = 0; j < l.length; j++) { if (String(l[j].kind) === "alert" && String(l[j].scope) === "session" && l[j].counts) return l[j].counts; } return null; })(),
							authoritative: storeAlignAll().authoritative,
							reports: storeState.spatial.reports, lastReportSeq: storeState.spatial.lastReportSeq,
							reportSkipped: storeState.spatial.reportSkipped,
							registry: { size: odRegN, trips: odRegTrips, declared: odDeclaredN, declaredBuilt: odBk.declaredBuilt,
								reason: odRegReason(), reasonAtIngest: odRegDegraded, sid: odRegSid ? String(odRegSid).slice(0, 12) : null },
							firstVisitFull: true } }; },
					off: function () { storeRenderState.autoOff = true; storeRenderState.reason = "manual-test"; },
					on2: function () { storeRenderState.autoOff = false; storeRenderState.reason = ""; },
					anchorTypes: STORE_ANCHOR_TYPES,
					anchorMax: odMaxAnchors()
				}
			};
		}
		return module.exports;
	}
});
