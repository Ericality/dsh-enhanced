# 更新日志
## 0.15.2（2027-01-02，storeStatus 缺失导入修复）

- 修复 `lib/store.js` 未导入 `SCHEMA_VERSION` 导致 `storeStatus()` 抛 `SCHEMA_VERSION is not defined`、启动即误报「自有 store 不可用 / 存储 DEGRADED」（运行时读写实际正常）；补导入并同步版本常量 0.15.2。

## 0.15.1（2027-01-02，迁移工具无 reject-acks 回归修复）

- 修复 `lib/migrate.js` 的 `insertRejectAcks`：旧 `notice-state` 无 `reject-acks.json` 时 `convert` 误报「reject-acks 导入失败：undefined」；缺省改为返回 `{ ok: true, count: 0 }`。运行时代码（store/index/sqlite-store）与 0.15.0 一致，仅迁移工具路径；`NB_CLIENT_VER` 同步 0.15.1。

## 0.15.0（2027-01-02，SQLite 数据面迁移）

- 数据面：notice-state 从 JSON 文件整体迁至 SQLite `$DSH_HOME/plugin-data/notice-banner/notice-banner.db`（WAL/FULL/0600、`application_id=NBNR`、`user_version=1`、`busy_timeout`），复用 `@ericality/dsh-sqlite-store`（依赖新增 `>=0.1.0 <0.2.0`）；旧 `notice-state` 迁移后归档为 `legacy-json/notice-state`（0400 只读留档）。
- schema 与读写：表 `session_rollup`、`session_index`、`session_slots`、`session_entries`、`oplog_events`、`reject_acks` 及 helper `kv`；`appendEntry`/`commit`/`deleteCard`/`observeRow`/`flushSlots`/`rebuildIndex`/`recordRender`/`reportRejected`/`readIndex`/`readSlots`/`readOplog`/`backfillState`/`listEntries`/`readStateCards`/`storeStatus` 等运行期读写全部走库；同一会话写操作事务化并维护 rollup，全局计数改 rollup 加索引化 SQL 聚合（不再 60 秒 TTL 全扫文件、不再多遍整读 oplog）。对外载荷、字段顺序与 UI 不变；`notice-history/events.jsonl` 继续留文件，包内静态数据（legacy-anomalies、official-event-types）继续留文件。
- 迁移/校验/导出/回滚：新增 `probes/sqlite-migrate.mjs status|convert|verify|export|rollback`（须在源码仓执行，探针不随 npm 包分发）与全量读面对撞入口 `probes/notice-banner-sqlite-collision-test.mjs`。`convert` 必须先停写：迁移锁、旧写者锁、旧目录指纹前后对撞、备份 `notice-state` 到 `backup-sqlite-migration-<UTC>/`（manifest 记 sha256/mode/uid/gid）、临时库导入并逐会话对撞、checkpoint 且 WAL 归零后 rename 落库、旧 JSON 0400 归档；失败不改旧 JSON，已有可打开库时重复 `convert` 幂等。`verify` 做结构与旧 0.14.2 读面对撞；`export` 导出旧 JSON 树；`rollback` 将 DB 三件旁置 `rollback-<stamp>/`（不删）并恢复旧 JSON。
- 降级：运行时不自动迁移、不写旧 JSON。已有旧 `notice-state` 而库缺失/未迁移/坏库时进入 `legacy-readonly` 只读应急并如实 `DEGRADED`（适配状态、`notice/list` 与 `stateCards` 带降级标记与 reason）；新装无旧数据时创建空库；无旧数据且库不可用（helper 或 `node:sqlite` 缺失、坏库）时为 `degraded` 并如实 `DEGRADED`，不静默 0 卡；只读/降级态写路径返回 `storage-degraded`。
- 验证读数（离线生产数据副本）：convert 856 会话、556 shards、843 indexes、842 slots、545 oplogs、11303 entries、149032 oplog records、81 reject-acks，备份 2809 文件，失败 0；DB 447M（旧 notice-state 298M）；旧 global 6974.5ms 降至新 34.55ms；readStateCards（843）P50 8.61ms、P95 12.02ms；notice/list 等价流程 P50 8.62ms、P95 11.35ms；verify 结构 7 项（856 会话）与读面 844 会话差异 0（忽略 `at`/`staleMs`/`file`/`rebuilt`/`builtAt`/`officialTypes*` 时序诊断元数据）；rollback 恢复 2787 文件、旧 0.14.2 读面正常；降级模式 `legacy-readonly`、未建库、未写旧 JSON；重复 convert 幂等；既有探针 `dsh04-compat-test` 26/0、`pinned-client-test` 110/0、`row-geometry-test` 24/0、`session-id-resolution-test` 16/0。
- 未核/边界：生产在役仍为 0.14.2，0.15.0 生产停写迁移与切换尚未执行，完成后回填生产读数；VM .18 真宿主、真浏览器 UI 与跨 60 秒周期采样未做；DB 447M 约为旧 notice-state 298M 的 1.5 倍；迁移工具不随 npm 包分发；运行时不自动迁移。

## 0.14.2 对齐内部版本常量（2026-12-29）

- 修复 0.14.1 仅升包版本时遗漏的内部版本常量（客户端 NB_CLIENT_VER），使状态/面板上报版本与 `package.json` 一致；无功能/配置/RPC/数据变化。


## 0.14.1 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.1 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 0.14.0（2026-12-28，dsh 0.4 适配）

- 0.4 兼容：`data/official-event-types.json` 以 0.4.0-rc.1 源码 `known-event-types.ts` 重生成（66 类，新增 `environment/change`/`workspace-root/change`/`team/mode`/`action-cards/decision`）；生成脚本 `tools/extract-official-event-types.mjs`（支持 TS 源码，输出不含本机绝对路径）。
- 行规则：四项 0.4 新事件入「已知非行清单」（`KNOWN_NON_ROW_EVENT_TYPES`，依据见 `lib/store.js` 注释：chat 面 0 定义/0 引用），不建行、不计 `unknownRowTypes`。
- `isCompactionCheckpointEvent` 改判 `source.kind === "compact-checkpoint"`（0.4 实际形态，`compaction/src/types.ts:19`），保留旧 `plugin/compact` 兼容。
- 117 交互修正（VM 实测 D2）：`defaultCollapsed:true` 卡首击不展开（旧 toggle 初态取 `map===true`，首击写 true 仍折叠）→ toggle 改为按当前有效折叠态取反，首击即展开、再击折叠。
- 117：`lib/client.js` 新增 `nbInitialCollapsed(banner, kind)`；卡片初始折叠态优先读数据自声明 `defaultCollapsed`（boolean），缺省回落旧 kind 规则（ledger/costs 折叠）；`foldable` 仍只表示折叠族资格，二者正交。
- 详情页配置项下线：不再注册 `plugins.bundle.config`；左栏页与入口开关原分工不变（配置统一在左栏页）。
- 判据：`node --check lib/*.js` 通过；`probes/dsh04-compat-test.mjs` 26/0；既有 `row-geometry-test.mjs` 24/0、`session-id-resolution-test.mjs` 16/0、`pinned-client-test.mjs` 110/0（版本断言同步 0.14.0）。
- 未核：0.4 真宿主 VM/生产几何与事件渲染（R2/R3/R4/R5）；`environment/change` 实跑后 `unknownRowTypes` 读数。证据 `evidence/2026-12-28-dsh-0.4推荐批适配/p1/banner-notify/README.md`。

## 0.13.0 置顶表面（pinned）+ 类型注册表消费（2026-12-22，方案 B · 遗留 307）：① 服务端 `notice/list` 支持 `want.types`（回包追加 `types` = banner-kit 类型注册表快照；旧客户端不请求 ⇒ 回包逐字不变），登记 `noticeState.capabilities={pinned:true,types:true}` 与 `clientSupportsPinned(sessionId)`（仅请求过 `want.types` 的会话为真）；② 客户端按注册表渲染：`NB_TYPES` 由注册表下发，卡片色板/徽章/图标/渲染器改走 descriptor（`PALETTE/ICONS/BADGES` 仅作旧服务端无 types 时的回落）；`data-notice-palette` 驱动浅色主题 CSS（不再逐族硬编码 `data-family` 浅色规则）；新增 `install` kind 与 `InstallPanel`（取消安装/失效探测，RPC `/graceful-install`）；③ 新增 pinned 置顶层（`shell.overlay`，标题栏下方、对齐聊天列、按卡高留白）：restart 与 graceful-install 两类卡从会话流拆出（`storeState.pinnedKeys`，不占锚点/回合桶/尾锚），终态立即隐藏并保留历史；**error（退出失败）按用户 2026-12-22 裁定保留显示**，pinned 下按 `/graceful-restart status` 的 `last.phase==="error"` 判活，手动重启/刷新后自动消失；pinned 僵尸核对相位扩至 `exiting`/`awaiting-restart`（flow 保持旧集合）；④ 兼容：旧服务端（无 types）⇒ 旧行为/旧表/无 pinned；旧客户端（不请求 types）⇒ restart 照旧 flow、install 卡由 GR 门控不发；`dsh-notice-legacy-render=1` 回退位请求形状不变。离线判据 `probes/pinned-client-test.mjs` + 5 个既有回归。

## 0.12.6 首回合横幅不显示修复（2026-12-21，任务 #464）：`currentSessionId` 新增 ⓪ 宿主当前会话根 `[data-conversation-session]`（0.3.0 ConversationRoot）作主源——首回合进行中时 turn-tail 未挂载、`sessions.list` 已无 `current`、`scopeOf(pluginCtx)` 取不到，旧三级全落空 ⇒ `session-id-unavailable` ⇒ `notice/list` 0 次 ⇒ 优雅重启等活卡不显示；现 p0 命中即取数。诊断计数增 `p0`；无 UI 结构/样式变化。

## 0.12.5 关闭整页强调色底（2026-12-16）：内核 `--pp-l0` 深浅默认改为 0%（页面整块强调色遮罩关闭，透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；功能、配置键、RPC 不变。

## 0.12.4 队列卡待办口径与取消文案（2026-12-15，#423）：QueuePanel 读 `/queue/list` 行 `todo` 字段——待办行独立标签「待办」、编号显示「待办」、表头显示「排队中 (N) · 待办 (M)」且待办不计入排队；行操作「取消」改「取消任务」；编辑态移除与底部动作行重复的「保存/取消」，只保留一组「保存/取消编辑」；展开卡显示附件数。依赖 taskqueue 0.19.0+（首发随 0.20.0）的 `todo` 字段（旧服务端无该字段时行为不变）；NB_CLIENT_VER 同步 0.12.4。

## 0.12.3 dsh 0.3.0-rc.1 兼容（2026-12-14）：engines.dsh / peerDependencies / dshCompat.host 声明扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」（cordis ~4.1.0 || ~4.2.0、dsh-tools 0.2.2-rc.1 || 0.3.0-rc.1，宿主包 peer 与 engines 同步双口径）；无功能、UI 与默认值变化。

## 0.12.2 入口开关归位（2026-12-11）：登记 sidebarEntry 到宿主适配层顶部汇总条；本页入口行随内核 v12 压到 28px 单行。

本文件记录 @ericality/dsh-notice-banner 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.11.85] - 2026-12-09

### 修复（会话结尾命令卡「只显示部份 / 取消后重叠」—— ROW_CSS 默认值恢复）

- 现象（用户 2026-12-09 01:16 现场，两个会话截图）：会话结尾执行 `/graceful-restart`，确认卡只露出顶部一条（被底部快捷命令条/输入框截断）；再执行 `/graceful-restart-cancel` 后，卡片盖在该命令行之上。
- 根因：0.11.40 的 notice 行高兜底 CSS（`ROW_CSS`：height:auto / max-height:none / content-visibility:visible / contain:none / overflow:visible）专治「行高≈0 或 content-visibility 隐藏时内容外溢、盖住后续行、scrollHeight 不含卡 ⇒ 滑动异常」。0.11.74 为 A/B 定位临时把它改为**默认关**（`dsh-notice-row-css="1"` 可开）；0.11.76 诊断结束回退生产依赖到 0.11.74 时**未把默认值改回**，0.11.77–0.11.84 一直默认关 ⇒ 该保护缺失，症状回归。
- 修复：① `rowCssOn()` 恢复默认开（`localStorage["dsh-notice-row-css"]="0"` 可关，刷新页面生效）；② 0.11.84 新增的「活跃重启卡折叠保活」强显路径同样补齐行高/contain 四件（只改 display/content-visibility 时行仍按 hidden 行布局，卡会外溢覆盖后续行）；③ 甲-0 折叠保留（foldKeep）强显规则同步补齐。
- 判据：`node probes/row-geometry-test.mjs`（默认开/关语义、ROW_CSS 五件、强显规则四件、NB_CLIENT_VER 与 package.json 同步、正控 `--plant row-css-off` 必红）；真机机制对照见 evidence/2026-12-09-优雅重启卡会话结尾渲染（行高置 0 复现外溢，注入同口径规则后行高恢复 366px）。
- 回滚：localStorage `dsh-notice-row-css="0"` 即时关（刷新页面）；或 profile 依赖指回 ericality-dsh-notice-banner-0.11.84.tgz 后安装 + 强刷。
- 已知边界：执行期仍有 0.11.73 收窄项——被宿主隐藏（`hidden`/`data-turn-process-hidden`）的 notice 行默认**不**撑开（防 #400 假空白），只有本插件 CSS 主动强显的两类重启/三家族卡例外。

## [0.11.84] - 2026-12-08

### 新增 / 变更（重启卡选项层级与显示修正，配套 dsh-graceful-restart 0.4.0）

- restart 卡面板按真实相位 `panelPhase` 渲染（服务端为旧客户端写 `phase` 兼容别名；缺省回退 `phase`）。
- 按钮矩阵：`confirm`（用户发起待确认）＝取消 / 确认（等待重启）/ 立即重启；`confirm-force`（直接发起强制重启待确认）＝取消 / 选择等待重启 / 确认（执行强制重启）；`scheduled`/`ready`/`observing`（等待中）＝取消 / 立即重启（force 放开，不再「只有取消」）；`draining` 仅取消；`resumed` 无按钮。
- 新增相位文案与说明行（confirm/confirm-force/等待中/停稳/已重启），状态行支持服务端 statusNote。
- 折叠事实行「阶段」按 panelPhase 显示新相位短名。
- **活跃重启卡折叠保活**（VM 真 GUI 实测暴露：agent 工具发起的卡锚在工具行内，回合折叠后被宿主 `hidden` 整组隐藏 ⇒ 按钮不可点）：卡根增 `data-restart-active`（confirm/confirm-force/等待中/draining），常驻 CSS 在 `[data-turn-process-hidden]` 时保活该 notice-banner 流程块（与用户开关 foldKeep 无关）；终态卡不受影响。
- restart 卡 stats/statusNote 含 `undefined/NaN` 的历史卡面渲染兜底为「—」（0.3.1 遗留卡面样本）。
- 客户端版本不一致提示：`notice/list` 的 `want.version` 回包 `serverVersion` 与 NB_CLIENT_VER 不等 ⇒ 卡内提示刷新（旧客户端 ≤0.11.82 无此代码，由服务端兼容别名提示刷新）。
- 客户端版本常量 NB_CLIENT_VER 同步 0.11.84。
- 服务端 `notice/list` 在 `want.version=true` 时追加 `serverVersion`（want 缺省/未请求 ⇒ 回包逐字不变）。

### 边界

- 只改 restart 面板与读通道版本字段；其余家族渲染、落位/折叠/滚动路径未动。

## [0.11.83] - 2026-12-08

### 新增
- restart 卡内嵌面板新增「优雅重启三选项」相位（配套 dsh-graceful-restart 0.3.0）：`confirm` 相位显示 **取消 / 等待结束 / 立即重启** 三按钮与说明行；`draining` 相位显示停稳状态并允许取消；`resumed` 相位显示恢复结果（已继续/静默等待计数）。说明行随相位由客户端渲染，缺省文案内建；旧相位（scheduled/ready/observing/exiting/cancelled/timedout/error/invalid）行为逐字保留。
- 僵尸横幅自愈核对扩展到 `confirm`/`draining` 活跃相位。
- 客户端版本常量 NB_CLIENT_VER 同步 0.11.83。
- restart 卡超时相位文案与说明：超时自动取消、不自动执行；超时时长由服务端设置（设置卡「确认/等待超时」）决定并在卡上显示剩余有效时间。

### 边界
- 只增渲染分支，不改既有相位语义与按钮行为；其余家族渲染路径未动。

## [0.11.82] - 2026-12-08

### 变更
- 设置界面样式统一 P4：配置段迁共享内核（settings 内核 98 条，独立 id），根改 cfg-card[data-nb-root] 纵向三段 cfg-section（入口开关、折叠开关与诊断、历史库存读数与容量），控件迁 cfg-field/cfg-switch/cfg-note/cfg-list/cfg-row/cfg-code/cfg-status；删除仅服务设置卡的 7 条 dsh-nb-fk-* 自绘规则；owner 仅 1 条 accent scheme-b notice-banner #727601/#959a00。横幅卡渲染逻辑、横幅 CSS 主体、HistoryTurnTail/QueuePanel/LedgerTree、PANEL_DICT、notice-ui/get|set 端点与载荷、foldKeep 键均未动；客户端版本常量同步 0.11.82（NB_CLIENT_VER）。功能、配置键与 RPC 端点不变。

## [0.11.81] - 2026-12-08

### 修复

- 手机端「执行 `/queue list` 后稍等一会，助手回复与回合尾卡片之间出现一段纯背景空白；刷新后消失」（任务 #400 用户现场；VM 场 A/B 复现并排除至根因）：
  根因是 0.11.35 引入的**渲染后重叠护栏**（`storeOverlapEnforce`）误推 —— 它把 `[data-notice-card-id]` 卡两两测相交，对相交卡对给后排卡写 inline `marginTop` 推距并**持久化重放**；
  当同一 flex 堆叠容器内的多张队列卡（本就 8px gap 排版、不可能真相交）在取数刷新（5s 缓存）瞬间被测到近似同位置时，会算出 389px 级推距并永久保留 ⇒ 卡与卡之间出现纯背景空白，reload 后 inline 样式丢失才恢复。
  修法四项：① 每轮**先清后测**（清掉本护栏写过的 marginTop 与标记，再按当前布局重算），不再持久重放错误推距；
  ② 同一 flex 堆叠容器/同 `data-notice-stack` 内的卡对、以及带 hidden 祖先或 `content-visibility:hidden` 的隐藏副本**不计重叠对**；
  ③ 合理推距上限 120px（宿主槽位真实相交仅约 28px），超限不推并计数；④ 自愈层新增对历史误推的清理（同堆叠容器内被推 >0 或推距 >120 一律清掉）。
  诊断：`window.__DSH_NOTICE_BOTTOM__` 新增 overlapCleared/overlapStackSkip/overlapHiddenSkip/overlapSaneSkip；`window.__DSH_NOTICE_GAPHEAL__` 新增 overlapCleared。
  判据：生产 GUI 只读逻辑正负控 13/13（含同堆叠 389px 误推被清、单卡 24px 合理推距不误清）；VM .18 A/B：0.11.80 复现 maxPush 600px、卡间空带 608px；0.11.81 maxPush 0、空带 0、注入卡死 389px 误推被自动清理（内容总高收回 389px），pageerror 0。

## [0.11.74] - 2026-12-07

### 变更（诊断/止血，任务 #400 用户现场）

- ROW_CSS（0.11.40 的 notice 行高兜底）默认开 → **默认关**：实测窄屏下它可能把带 hidden 祖先的 notice 卡强制撑开，形成卡与正文之间的假空白。需要旧保护时置 `localStorage["dsh-notice-row-css"]="1"`。若现场空白消失即为来源，后续再做只针对可见卡的精确版。

## [0.11.73] - 2026-12-07

### 修复

- 会话流中隐藏的 notice 空壳行被强制撑开产生假空白（任务 #400，实测 hidden 的 notice-banner 行 h=425/344/274）：ROW_CSS 只保护**未隐藏**的 notice 行（`:not([hidden]):not([data-turn-process-hidden])`），宿主折叠隐藏行保持隐藏不占位，可见行原保护不变。

## [0.11.72] - 2026-12-07

### 修复

- 卡片呼出后与正文之间出现莫名间隔（任务 #400 用户现场，实测 `roomSpacerH=800`、触发源 `card-grow`）：turnTail 槽渲染的卡不在滚动内容流内，room 口径恒判「卡底超出 scrollHeight」⇒ 在内容流末反复塞最多 800px 透明 spacer（表现为假空白）。现对 `data-notice-routed="turntail"` 的卡跳过 room spacer 并在已存在时移除。

## [0.11.71] - 2026-12-07

### 修复

- 卡片折叠/展开后底部被遮挡（任务 #400 用户现场）：折叠切换改变卡高后申报一次补滚（`nbRequestFollow("fold-toggle")`）；此前只在卡挂载/卡高增长时申报，收缩后不滚 ⇒ 卡底被快捷条/输入框盖住。是否真滚仍由中间件按「读者是否在底」判定。

## [0.11.70] - 2026-12-07

### 修复

- 用户主动/派发类队列卡可见性（任务 #400 批，用户裁定「用户调用的不应被折叠」）：② 放置时对带 `queueOrigin` 的队列卡**跳过 commandId 臂**，改走 turn 臂落回合行（不再进入默认折叠的命令行内部容器）；客户端对这类卡强制回合级通道、豁免「折叠时只隐藏 queue 卡」规则、并豁免 b.5 的 commandId 剔除，保证落当前回合尾可见且不跟随后续回合重复出现。agent 执行过程产生的队列卡维持原可折叠行为。

## [0.11.69] - 2026-12-07

### 修复

- 折叠态队列卡可见性（任务 #400）：0.11.49「任务折叠时只隐藏 queue 卡」规则在折叠判定可判出后会让队列卡（入队/派发/queue list）在默认折叠的回合里系统性消失。现改为**只隐藏历史回合**的 queue 卡，最新回合（入队/派发卡落点）折叠时仍显示；lastTurn 未知 ⇒ fail-open 显示。VM 真机正负控：新码 `skipped` 含 `queue:rendered` 且 DOM 出卡，旧 0.11.65 同场景 `queue:folded` 且 DOM 无卡。
- 闸门水位 defer（E-GATE-ANCHOR 根因修复，插件治理批 B）：`gateVerdict` 第 3 参新增 observedSeq 水位；显式 `anchorSeq` 大于水位 = 未决锚 ⇒ 放行并如实未定位（poskey-defer），不再整卡拒收；≤ 水位且查无此行 = 假锚/旧锚 ⇒ 仍拒；水位未知退回旧严格判据。判据 gate-watermark-e2e 10/10（`--plant=old-gate` 必红）、tg-entry-gate 34/34（G3a/G3b/G3c 三态 + 9 个 plant 全红）。
- 端点注销（A 批）：6 个 compatBus 端点注册成功即记名；`ctx.effect` 清理函数在 fiber 卸载/重载时用当前 `ctx.get("compatBus")` 逐个 `unregisterEndpoint`（幂等、先置 stopped 防退避补注册）。判据 dispose-unregister N1–N6 20/0。

## [0.11.68] - 2026-12-07

### 新增

- 横幅链路可用性健康面（任务 #391）：客户端按真实取数结果发布 `window.__DSH_NOTICE_HEALTH__`（ok:true|false|null + reason + checks），变化时派发 `dsh-notice-health` 事件，并暴露 `window.__DSH_NOTICE_HEALTH_REFETCH__()` 供兄弟插件按需复探。判据：服务端 degraded 立即判不可用；传输/形状失败连续 3 次才判；确证不可用后每 15s 复探自动恢复。目的：兄弟插件的文字降级不再只按「横幅装没装」（`__DSH_NOTICE_CLIENT_VER__`）判定，装了但链路坏时也能走降级。
- `notice/list` 的 want 响应追加 `capability`（事件类型注册能力态 OK/DEGRADED/BLOCKED）；want 缺省的旧形状请求返回逐字不变。

## [0.11.67] - 2026-12-06

### 修复

- 修复包内版本常量未随 package.json 更新导致的自检/显示不一致（dsh-fileserve 会因此在适配分片里误报 DEGRADED）：常量对齐 0.11.67，无其它改动。

## [0.11.66] - 2026-12-06

### 变更

- 插件控件强调色统一（2026-12-06 夜间批）：开关、复选、选中 tab、主按钮统一使用本包自身强调色（浅/深双值 light-dark），勾选与未勾选在浅色与深色下均可辨；无功能变更。

## [0.11.65] - 2026-12-03

### 修改

- 补滚口径收敛为「只补卡片造成的移动」（用户 2026-12-03 口径）：删除取数落地（store-landing）与尾锚条目增长（tail-grow）两种主动申报，只保留卡挂载 / 卡高度增长两个来源；删除 `NB_PRE_NEAR=240` 预过滤、`intentGateMs:800`、selfSend 判定，申报统一走 `hostScroll.toBottom({source})`，是否补由中间件按「上一次滚动后的真实 slack ≤1px」决定（host-compat 0.1.11）。用户上滚一点点后，后续取数/新消息不再触发回底。

## [0.11.64] - 2026-12-02

### 修改

- 补滚（会话底部自动跟随）收敛到 `@ericality/dsh-host-compat` 的 `hostScroll` 客户端面（契约 §4.11）：退役 2026-11 自建的整套 nudge/复检/近底阈值/用户意图窗/直接写滚动容器的实现，插件侧只保留「声明式底部留白 spacer」与唯一申报口 `nbRequestFollow(reason)`（调 `hostScroll.toBottom`，rAF×2 合并）。滚不滚由中间件 `intentBottom`（用户离底持续态、惯性突发合并、selfSend）统一判定；服务缺失时只丢补滚、面板如实显示停用。行为与 0.11.63 等价（上滑不被拽回、贴底仍跟新卡），但单一 owner、符合 ENV R7/契约 §4.11。

## [0.11.63] - 2026-12-02

### 修复

- 修复会话内向上滑动后被自动切回底部：取数落地补滚（store-landing）误用近底阈值 240px（0.11.20 设计口径是落地前贴底 ≤25px），叠加用户意图窗仅 2s，用户上滑 100~240px 后停 2s，下一趟 store 落地即写 scrollTop=底（活跃回合落地频繁 ⇒ 体感"总是"被拽回）。现 store-landing 只在落地前真的在底（slack ≤25）时补滚。
- 新增持续「用户已离开底部」态：用户滚动意图后按真实 slack 判定（>24px 即离开），离开期间所有自动补滚（store-landing / resize / mount / room / retry）一律跳过，直到用户自己滚回底部或切会话；诊断键 window.__DSH_NOTICE_BOTTOM__.userAway。

## [0.11.62] - 2026-12-02

### 修复

- 修复队列卡（banner 内嵌 queue 面板）展开单个任务/点「编辑」后内容溢出横幅卡的问题：固定高度 H3=405 的 effect 依赖数组引用了在 effect 之后才赋值的行数变量（求值恒为 undefined），数据到达后不重跑，卡根被首帧 405px 锁死。现在 effect 在行数计算之后注册并在数据到达/展开态变化时重算；任一任务手风琴展开时一律按内容自然高度。
- 编辑用的 textarea 补 `box-sizing:border-box`（原先内容盒宽度超出卡片内容区 18px，右侧越界 7px）。

## [0.11.61] - 2026-12-01

### 修改

- 依赖声明改为自动安装：自有共享库从 peerDependencies 移入 dependencies（安装本包时自动带齐；缺可选配套按降级处理，不再出现缺库或空列表）。

## [0.11.60] - 2026-11-29

### 修复

- 修复索引重建在写者锁存在时实际未写回、却返回成功的问题：现在被锁跳过时返回 `applied:false` 并带跳过原因与锁信息，调用方可如实判断重建是否发生。

### 修改

- 发布准备：宿主兼容基线自 0.2.2 起（单线 `^0.2.2-rc.1`）；清理客户端注入中的失效项，补齐共享底座 peer 声明与包元数据；发布包内历史异常清单改为中性空清单与相对路径。

## [0.11.59] - 2026-11-29

本地在役版本（未公开 registry）。

### 新增

- 页面没有待滚动卡片时，补滚能力标记为待命并在详情中说明，不再显示为降级。

### 修改

- 适配状态判定与新分类对齐，卡片渲染不受影响。

## [0.11.58] - 2026-11-29

### 修改

- 与共享底座的依赖声明改为 peer 范围，避免重复安装共享库。

## [0.11.57] - 2026-11-28

### 修改

- 横幅家族配色改用更亮的家族色带，浅色与深色主题分别取值。
- 插件图标、左栏入口与页头图标统一为家族线稿图标。

## [0.11.56] - 2026-11-28

### 修复

- 手机端费用卡片金额逐字折行、标签越出卡边的问题；金额行改为标签自适应、金额单行右对齐。
- 费用提醒卡卡头在窄屏溢出、按钮被推出卡外的问题。

## [0.11.23 至 0.11.55] - 2026-11-28

### 修改

- 队列卡折叠入口统一为卡头右侧的展开与收起箭头，删除卡头按钮与列表切换按钮。
- 折叠态固定为紧凑高度；展开态默认显示历史与排队各若干条，可一键切换为完整列表。
- 队列取数改为单例缓存：一次请求的结果广播给全部已打开卡片，失败时显示「队列加载失败」并提供重试。
- 横幅事件到达即刷新，命令执行后短间隔内多次刷新；打开面板先显示加载中再取数。

### 修复

- 折叠态卡片高度与内联样式冲突导致的大块空白卡。
- 部分区块与卡片的行样式被宿主布局限制的问题。

以上版本为连续补丁，逐版记录未留存。

## [0.11.22] - 2026-11-28

### 修复

- 卡片内容异步填充后高度变化、被输入框或快捷条遮挡的问题：按实际遮挡边界补滚，同一张卡只补一次。

## [0.11.20] - 2026-11-28

### 修改

- 同一张卡只渲染一次，删除回合尾部的重复副本。
- 底部补滚默认开启，可单独关闭。

## [0.11.19] - 2026-11-27

### 修复

- 状态与告警块在流式输出期混入正文、与卡片重叠的问题；改为只在回合尾部渲染。
- 卡片位置在锚点变化后未及时刷新的问题。

## [0.11.17 至 0.11.18] - 2026-11-27

### 修复

- 折叠行缺少「未归属」金额，导致峰谷金额与增量对不上的问题。
- 金额带千分位逗号时取数失败的问题。

## [0.11.13 至 0.11.16] - 2026-11-27

### 新增

- 插件页配置段与左栏「横幅卡片渲染」入口，配统一页壳；入口开关默认关闭，关闭时收进「更多」菜单。

### 修改

- 折叠态图标改为跨两行垂直居中，标题与事实行左缘对齐。
- 「更多」菜单中自建入口调整到官方入口之前。

以上版本为连续补丁，逐版记录未留存。

## [0.11.12] - 2026-11-27

### 修改

- 账本卡「额度快照」明细移到展开态首屏。

## [0.11.11] - 2026-11-27

### 修改

- 账本卡重新设计：折叠壳统一为紧凑高度并增加事实行，宽屏下事实行并入首行。
- 展开态改为本回合增量、计算细则二级折叠、委托树与账本历史，宽屏两列显示。

## [0.11.10] - 2026-11-26

### 修复

- 异常分栏只在确有异常时显示，真异常数量改用权威计数。

## [0.11.9] - 2026-11-26

### 修改

- 正常状态下隐藏锚定读数块，减少卡片噪声。

## [0.11.8] - 2026-11-25

### 新增

- 旧版本账本卡按旧样式显示：折叠行恢复胶囊与差值，展开保持旧行序。
- 历史卡片与真异常卡片分栏展示，历史卡片不再参与异常判定。

## [0.11.7] - 2026-11-24

### 新增

- 公开发布版本：以 bundle 形态发布，新增插件图标与插件页配置入口。

## 早期版本

- 0.1.0 至 0.11.6：初版与早期迭代，逐版记录未留存；已知版本号 0.1.0、0.5.0、0.6.0、0.6.1、0.6.3、0.8.1、0.8.3、0.9.0、0.9.6、0.10.0、0.11.0、0.11.1、0.11.3、0.11.4、0.11.5、0.11.6。
- 已知功能里程碑：0.3.0 引入家族配色，0.4.0 队列卡内嵌面板，0.6.0 会话账本卡，0.6.2 多会话费用卡，0.8.0 玻璃质感配色，0.11.1 折叠行显示树合计与差值，0.11.4 适配状态卡。
