# 更新日志

## 0.25.1 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.1 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 0.25.0 DSH 0.4 适配（H3 / R6 / 工作区绑定 / 两个 0.4 槽 / Fiber / 详情页下线）（2026-12-28）

- H3 硬断点：`onlyWorkspaceCwd()` 改读 0.4 `registry.environments.mainDirectory(workspace.defaultEnvironmentId)`（0.3 无该字段回落 `path`）；无上下文会话且仅唯一工作区时新任务 cwd 取工作区主目录，不再回退 `process.cwd()`。
- R6：client 静态 `inject` 的旧点号键 `remote.session` 改为 `remote:session`，旧点号键只保留只读运行时回退（0.2.2/0.3 兼容，不参与 inject）。
- 多目录/同名工作区与显式 workspaceId：新增 `lib/ws-binding.js`（主目录解析、按 id/会话归属、同目录多工作区不猜归属）；RPC `add`/`edit`、`queue_add` 与客户端新建会话表单/工作区排队弹窗接显式 `workspaceId`，`applyNewSessionTarget` 真实落到入队与编辑路径；`createTaskSession` 支持 `{cwd, workspaceId}` 并按解析结果 `attachSession`；重复任务继承 `workspaceId`，`list` 投影增 `workspaceId`/`cwd`（additive）；不存在的 `workspaceId` 报 `bad-request`，不退回猜测。
- 0.4 槽位：注册 `sidebar.workspaces.header.action`（向工作区排队图标按钮，走显式 `workspaceId` + `target=new_once` 入队）与 `conversation.session.panel.environment.row`（本会话任务绑定与队列脉搏行，点击打开任务队列页）；槽未声明或 0.3 宿主上静默跳过，不影响既有槽与功能。
- Fiber.signal/task 生命周期：新增 `lib/fiber-runtime.js`，接入 `ctx.fiber.signal` 与 `ctx.fiber.task`：tick 单飞（在飞时跳过重叠触发）、abort 取消定时器并排空在飞 tick、暂停等待者卸载时全部放行；无 Fiber 时回退旧定时器行为。
- 详情页配置项下线：移除 `plugins.bundle.config` 注册，保留左栏任务队列页、入口开关与配置读写。
- 验证：`node --check lib/*.js probes/*.mjs`；扩 `probes/dsh040-adapt-test.mjs`，新增 `probes/dsh040-runtime-test.mjs`（槽注册与 0.3 降级、Fiber 取消/排空正负控、显式 workspaceId 解析/载荷/表单行为）；既有 probes（degraded-guard、gates-runner、mech-statemachine、plan-dependency、sqlite-store、sqlite-migrate）全绿；证据见 `evidence/2026-12-28-dsh-0.4推荐批适配/p2/taskqueue/`。
- VM 冒烟修正（2026-12-28）：① 面板词典（`PANEL_NS`）补 `tasks.workspace`/`tasks.workspaceAuto`/`tasks.workspaceHint`/`tasks.workspaceUnbound`（此前只写主 NS 词典，新建/编辑表单在工作区下拉处直显 key）；② 内部模块改名 `ws-binding.js`（原模块名相对导入路径命中发布四类串，已脱敏改名）。
- 未完成/待验：0.4 VM 真浏览器两槽渲染、工作区选择与显式 workspaceId 端到端、Fiber 卸载排空真宿主行为待 lead 统一 VM 验证；未发版、未装机。

## 0.24.4 计划写面路径归一同口径（2026-12-23）：修复计划规格 `stages[].writeScopes` 只按 POSIX 口径校验/比较的问题——`lib/plan.js` 的 `isPosixRel` 原只拦 `/` 开头与按 `/` 切 `..`，`src\a`、`C:\proj\src`、`..\up` 会被接受，`writeScopeOverlap` 只按 `/` 前缀比较导致写面互斥漏判。现入口统一把 `\` 归一为 `/`（`src\a` 与 `src/a` 等价并落同一写面），拒绝 POSIX 绝对路径、Windows 盘符、UNC、`.`/`..` 段；`normalizeScope` 同时供校验与 `writeScopeOverlap` 使用，两者同口径。`probes/plan-dependency-test.mjs` 增 Windows 写法用例；旧码 0.24.3 负控 33/40（7 FAIL），本版正控 40/40；`node --check` 通过。不改计划哈希/派发门/写面互斥语义与 RPC、UI。

## 0.24.3 公开发布文档脱敏清理（2026-12-23）
- 按用户 2026-12-23 裁定（发布包内四类串——内部部署路径、内部域名、内网 IP 等——一律 0 命中，含代码默认值、配置示例与 README/CHANGELOG 等公开文档）：清理本包公开文档中残留的内部部署路径（0.24.0 节边界句去掉路径字样）；`README.md` 安装版本同步为 0.24.3。
- 仅文档与版本号变更；`lib/`、配置、RPC、UI、数据迁移与 0.24.2 完全一致，无行为变化。

## 0.24.2 跨平台取文件名改用标准库（2026-12-23，#509 后续）
- 按用户 2026-12-23「应该尽量用标准库，以防止跨平台兼容性」：去掉 0.24.1 的 `legacyBaseName` 自定义封装，`backupLegacyFiles` / `archiveLegacyFiles` 直接 `join(dir, basename(p))`（`node:path`，平台语义由标准库处理；不手写分隔符、不做逐平台分支）。行为与 0.24.1 等价：Windows 上 `basename` 识别 `\` 与 `/`，Linux 上识别 `/`。
- 探针 `probes/sqlite-store-test.mjs` F 段改为静态守卫：备份/留档两函数须调用 `basename(` 且不得出现按 `/` 切分取末段的旧写法（旧码 0.24.0 41/43、2 FAIL；本版 43/43 PASS）；原生路径的备份、留档与整链迁移由既有 A/D 段覆盖，Windows 真机复验仍待 DeskTopSHA。
- 边界：仅改 `lib/sqlite-store.js` 与探针；0.24.1 的 Windows 修复内容不变；SQLite 口径、RPC、配置键、UI、调度语义不变。

## 0.24.1 Windows 自动迁移备份/留档路径修复（2026-12-23，#509）
- 修复 Windows 端旧数据自动迁移失败导致任务队列整体降级：`lib/sqlite-store.js` 的 `backupLegacyFiles` / `archiveLegacyFiles` 取备份/留档文件名时用 `p.split("/").pop()`，Windows 路径以 `\` 分隔，切分得到整条 `C:\Users\...\taskqueue.json`，`join(dir, 整条路径)` 拼出非法目标，`copyFileSync` 报 `ENOENT: no such file or directory, copyfile`；`migrateLegacy` 失败后存储以 `degraded` 启动并禁用自动派发，入队报「任务状态未落盘（存储降级/只读）：备份旧文件失败」，客户端回退普通发送。现新增跨平台 `legacyBaseName(p)`（同时识别 `\` 与 `/`），备份与留档目标统一落 basename。
- 判据：`probes/sqlite-store-test.mjs` 新增 Windows 路径回归段（旧实现 41/43，2 FAIL；修复后 45/45 PASS）：`legacyBaseName` 双分隔符、Windows 路径备份落 basename、Windows 路径留档落 basename、Windows 路径下 `migrateLegacy` 整链（备份→建库→对撞→归档）成功。
- 边界：仅改 `lib/sqlite-store.js` 与探针；SQLite 口径、RPC、配置键、UI、调度语义不变；Windows 真机迁移复验待 Windows 端（Docker 端无 Windows 宿主，不以 Linux 读数代替真机）。

## 0.24.0 公共强停/续跑控制面 taskqueueControl（2026-12-21）
- 新增插件服务 `ctx.provide("taskqueueControl")`（`apiVersion=1`）：只暴露「强停/续跑控制面」，不暴露队列 CRUD/派发/建会话；进程内调用、无新增 RPC/HTTP/命令/UI。供 line-guard 等插件登记强停原因、声明优先级、统一强停与重续。
- 强停原因登记：`registerStopCause({id, owner, hookReason, label, priority, continuation, claim?})`（内置 `taskqueue/step-budget`，优先级 200、auto）；返回绑定句柄（`requestStop` / `requestContinuation` / `cancelContinuation` / `unregister`）；`listStopCauses`；同 id 不同 owner 或同 hookReason 冲突报 `cause-conflict`；外部不可占 `dsh-taskqueue` owner 与 `taskqueue/` 前缀；登记可更新、句柄可注销（旧句柄 stale）。
- 优先级裁决：`user(0，保留) > hardline(100) > stepBudget(200) > peakPause(300) > continuation(900)` 语义档位；同档按 id 字典序（确定性）。`claim` 为注册方提供的同步判据（`{sessionId,turn,step,at} => boolean`）。taskqueue 暂停闸门在阻塞前、step-budget 在触达/计步/强停前、强停与重续在动作前先问 claims：更高优先级 claim 生效 ⇒ 暂停跳过（`pause.skip reason=preempted-by:<id>`）、step-budget 释放 active 并让路（`step-budget.release reason=preempted-by:<id>`）、低优先级强停/重续返回 `yielded`。用于修 VM P9「pause gate 先挡、硬线不优先」（line-guard 接入见遗留 322）。
- 统一强停：`handle.requestStop({sessionId, requestId?, turn?, step?})` 统一调 `agent.cancel({kind:"hook",reason:登记 hookReason},{keepInbox:true})`；按 (session,在途) 去重、`requestId` 幂等、优先级裁决；`turn/end` 观测登记钩子强停并写入 `lastStop`；`stop.requested` / `stop.observed` 事件与 `control.*` 诊断。
- 公共重续：`handle.requestContinuation({sessionId, requestId?, when:"offpeak"|"now", userApproved?, handoff?})`。只续「最后退出是被本原因 hook 强停杀死的已有会话」：复用既有 `evaluateResume` 互斥语义（`user-stop`/`already-running`/`inbox-pending`/`new-activity`/`restart-continuation`/`handoff-task`/`self-ended` 等拒绝码），复用 `resumeSessionAgent`+`followup`（`source.kind="control-continuation"`）且**永不新建会话**；`handoff{text?,handoffPath?,editedFiles?}` 注入续跑消息；`continuation=user-only` 需 `userApproved=true`、`never` 拒绝、`auto` 可低谷自动续；`when=offpeak` 等低谷 tick、`when=now` 立即试并失败重试；最多 5 次尝试，超限 `failed`；`requestId` 幂等、同会话按优先级替换/拒绝、`cancelContinuation` 可撤；事件 `continuation.scheduled/started/retry/resumed/skipped/failed/cancelled`。
- 查询/订阅/降级：`getStatus()`（apiVersion、原因与档位、内置机制状态、待处理续跑、degraded、journal 状态）；`getSessionState(sessionId)`（lastStop/activeClaims/continuation/lastContinuation/stopInFlight/pause/stepBudget）；`subscribe(listener)` 返回幂等退订；所有方法与句柄不抛错（`{ok:false,error:{code,message,details?}}`），缺 `agent.cancel`/`ctx.agents.resume`/journal 写入失败等逐项降级可见。
- 持久化：新增 KV `control`（SQLite `taskqueue.db`；`DSH_TASKQUEUE_CONTROL_FILE` 仅测试/隔离场 JSON 读兜底）；存 stops/entries/requests（有上限）；重启可恢复待续跑与观测记录。版本/配置键/既有 RPC/UI 不改；`lib/control.js` 纯函数层可独立测试。
- 判据：新增 `scripts/taskqueue-control-api-test.mjs` 101/0（纯函数 + 真 apply 集成：登记/冲突、pause/step-budget 让路、requestStop 幂等/在途/优先级/观测、continuation 全部拒绝码/offpeak/now/handoff/取消/替换/重试/不建会话、状态/订阅/降级）；回归 `taskqueue-step-budget-test` 151/0、`taskqueue-peak-notice-test` 44/0、`taskqueue-offpeak-pause-test` 171/0；`plugin-independence-audit --fast` red=0。
- 边界：未改 line-guard（接入见遗留 322；X 步宽限/询问状态机两边语义不同，本轮不迁移）；未发布/未装生产（写生产须用户确认）；无 UI；`error/max-tokens` 续跑仍属 step-budget 内部，不走公共重续；graceful-restart 仍持有 `restart-continuation` 并与宿主 `session-auto-resume` 互斥，公共重续只做跳过；`handoff` 只带调用方给的文本/清单，不代提取编辑文件；`userApproved` 为注册方自报（进程内插件互信，不是安全边界）。

## 0.23.0 高峰期前置提示（2026-12-21）
- 新增可配置的「高峰期前置提示」：错峰出行开启 + 处于高峰期时，在用户消息进入模型前插入一条 `notice`（`source.form="notice"`，GUI 显示在用户气泡之前的上下文注入行，模型可见）；纯新增消息，不改写用户消息、不唤醒/不 steer/不 followup。默认空串 = 不发送；设置文本才发送。
- 触发口径：错峰出行关闭 ⇒ 不生效；错峰出行开启但本会话豁免（选择立即发送）⇒ 固定触发；平峰 / 无用户消息（工具续步）/ abort / 非 enter / 已有同类提示 ⇒ 不注入；高峰派发任务或附件直发等实际在高峰送达的路径同样命中。
- 配置：`/queue config.get|config.set` 增 `peakNotice`（≤2000 字符；未知占位符只 warning）；`{steps}` 取错峰宽限步数（`stepBudgetSteps`，默认 10）。dispatch-settings schema 保持 2（additive），旧配置读作空串不发送。
- 设置卡「文案」Tab 新增「高峰期前置提示」段：文本域（实时字数/占位符说明）、保存提示、清空、已保存/Tab 回读；说明含触发口径与当前 `{steps}` 步数；与派发文案保存互不覆盖。
- 诊断：`peak-notice.inject`（sessionId/turn/step/chars/steps/debug）、`peak-notice.error`、`peak-notice.install-failed`。pre-step 注册失败或读取/渲染异常一律 fail-safe 放行原决策。
- 判据：新增 `scripts/taskqueue-peak-notice-test.mjs`（纯函数 14 + 真 apply 集成 18 + 客户端 TaskQueueCard 真渲染 7 + 5 条负控必红）；`taskqueue-panel-rpc-contract` 113/113。

## 0.22.2 面板时间选择器文案与 RPC 错误可读性修复（2026-12-21）：① `lib/client.js`：任务队列面板「指定时间」圆盘选择器的 4 个 i18n 键（`atPickerPlaceholder` / `atPickerPickDate` / `atPickerConfirm` / `atPickerCancel`）此前只加在主 NS 词典，面板以 `pageT=PANEL_NS` 查 `PANEL_DICT` 缺这 4 键，运行时直显裸 key（`atPickerPlaceholder` 等）；现同步补入 `PANEL_DICT.zh` / `PANEL_DICT.en`，面板按钮与弹层恢复「选择派发时间 / 点日期后自动选择时间（不用手动输入） / 确定 / 取消」及英文对应文案。② `lib/index.js`：`registerRpc` 入口统一包装 handler（`wrapRpcHandler`）——宿主客户端 `parseConnectionResponse` 要求失败回包 `error.code`/`error.message` 为字符串且 `error.details` 为对象；原错误回包缺 `details`，客户端解析抛 `connection: invalid server-response failure`，把真实错误（如 `attachment-save-failed`）吞成不可读提示；现所有端点错误统一补 `details:{}`（已有对象则保留）、成功回包原样透传、handler 抛异常兜底为合法错误信封，`channelFace` 与 `rpcHandle` 两条注册路径共用包装。无成功回包结构、存储 schema、RPC 端点与调度语义变更。

## 0.22.1 独立性加载与留档 manifest 合并修复（2026-12-17）：`lib/sqlite-store.js` 对 helper `@ericality/dsh-sqlite-store` 的静态 import 改为顶层动态 `const { openStore } = await import("@ericality/dsh-sqlite-store")`（满足独立性审计 S3；helper 缺失/迁移失败/坏库等降级口径与 0.22.0 修复版一致，仍由 `index.js` 动态 import catch 转为 degraded、写操作报错）；修复 `archiveLegacyFiles` 的 `migration-manifest.json` `files` 合并：旧实现把 `prev.files`（对象数组）直接交给 `new Map([...prev.files, ...moved...])`，二次留档/已有库再启动时 `new Map` 按键取到 `undefined`，JSON 落成 `[null]`（旧项全丢）；现按 `key` 建 Map（过滤 null/无 key 项）再叠加 `moved`，保留旧项顺序、同 key 更新原位、新项追加。探针新增 S3 动态加载与二次留档/追加合并断言（无 --real 41/41，`--real` 43/43）；版本 0.22.1，RPC/命令/UI/调度语义不变。

## 0.22.0 持久化切 SQLite（2026-12-17）：任务、锁与配置迁至 SQLite（`plugin-data/taskqueue/taskqueue.db`，WAL + `synchronous=FULL`、0600、`application_id=TQUE`、schema 1）；表 `tasks`（完整 payload + position/status/trigger/session/时间列，含负数待办 id）、`locks` + KV（`queue-meta` / `offpeak-mode` / `step-budget` / `dispatch-settings` / `ui` / `plans` / `away`）；运行时按行 diff 写入（仅变化任务/锁与变化 KV；meta 持久化 `lastBootId`/`targetSessionId` 等）。首次启动自动迁移旧 JSON（备份 `backup-sqlite-migration-<UTC>/` → 临时库导入 → 全量对撞（任务数/顺序/状态/锁/各配置）→ checkpoint → rename → 旧 JSON 只读归档 `legacy-json/`）；坏库降级禁用自动派发、不写回旧 JSON、面板 `DEGRADED`；提供 `sqlite-migrate.mjs` status/convert/verify/export/rollback/auto-check（回滚支持 export 目录保留迁移后数据，DB 三件旁置不删）；依赖新增 `@ericality/dsh-sqlite-store`；RPC/命令/UI 行为不变。验证：离线探针 40/40（真实数据副本 452 tasks/0 locks 迁移对撞）、VM .18 真宿主自动迁移/RPC/重启/坏库/回滚通过；生产读数据以升级当刻为准。

## 0.21.0 错峰步数宽限 / queue_add 目标三态与细项 / 面板行修复（2026-12-16）：① 错峰步数宽限（`step-budget`）：`offpeak-mode.json` 新增 `stepBudgetEnabled=false`、`stepBudgetSteps=10`（1..50，余量固定 5）；高峰步骤边界本应停住时不立即停，改为再允许 N 步（触发步计入 N），名义 N 步用满追加一次不透露 +5 的收尾提醒，第 N+5 步边界 `agent.cancel({kind:"hook",reason:"dsh-taskqueue/step-budget"},{keepInbox:true})` 强制中止本回合；低谷 60s tick 对「被本功能 kill 或 error/max-tokens 退出、未布置错峰任务、未自行结束、未被原生/重启续跑」的根会话 resume+followup（`source.kind="offpeak-continuation"`）；`completed`/`blocked`/用户或父停止/其它 hook/fork 不续跑，`interrupted`/`disposed` 交原生 session-auto-resume；「已布置错峰任务」只认 `createdByKind="agent_tool"` 且 `createdBySessionId=本会话`、非 draft、创建于触发时刻之后（用户命令/面板/RPC 创建不算）；与「自动暂停」**互不依赖**：只开暂停=纯暂停、只开宽限=宽限、都开时宽限优先（开宽限释放暂停等待者 `step-budget-on`，关暂停不释放宽限 active）、关宽限只释放 active 且 pending 仍低谷续跑；独立 journal `plugin-data/taskqueue/step-budget.json`（env `DSH_TASKQUEUE_STEP_BUDGET_FILE`，原子写+串行）；`/queue step-budget [on|off|steps N|status|clear]`、`mode.get` 增 `stepBudget{active,pending,installed,degradedReason}`、diag `step-budget.*` 与横幅；只对 agent 告知 N 步不告知 +5；仅根会话（排除 subagent）。② `queue_add` 与面板同权：新增 `target` 三态 `session`/`new_once`/`new_each`（target!=session 不绑当前会话、不转正、不改标题、cwd 取创建者、模型继承对齐 RPC）与细项 `model{provider,model,reasoningEffort?}`、`template{prefix?,suffix?}`、`repeat{intervalMs,count?}`（仅 at）、`deferToOffpeak`（仅 at）、`attachments[{type,data(base64),mediaType?,name?}]`；全部入队前校验（失败不写 state、不存附件）；任务新增 `createdBySessionId`/`createdByKind`，RPC `list` 投影增同名两键（旧任务 null）；顺带修 RPC `add` 坏模板「报错仍落盘（+可能孤儿附件）」——draft/组合/模板校验全部前置到 `mutateState` 与附件保存之前。③ 面板行 UI 修复：编辑态行高亮（强调色底+整圈边+左条+外圈）、标题 3 行 clamp 不再压按钮、操作组 ≤620px 整组换行、取消任务红边、编辑器去重单层；行内胶囊短文案（`条件/目标/模型/模板/附件/创建` + 短值，完整值进 title）、默认 4 枚+`+N`、手机优先换行（chip 不 shrink、上限 160px）；错峰设置卡新增「再允许 N 步（错峰步数宽限）」「宽限步数 N」两行与四态文案（不随暂停关置灰）。④ 会话面板活动分栏「本会话任务」：以官方 `sessionPanelActivities` 注册（`id="taskqueue-session-tasks"`、`order=350` 在后台任务 300 之后、标题「本会话任务 / Session tasks」、`showOnIsland:false` 只分栏不点岛；静态四行 `id="taskqueue"/order=130` 保留不动，原 id 被静态分栏占用故改名）；数据只走既有 `/queue list`（单共享 15s 轮询，首订阅立即拉/末退订停/取消后立即刷新；读取失败保留上次+toast）；过滤＝`sessionId===sid || createdBySessionId===sid` 且未终态（pending/dispatched/running/waiting_human，空即省略）；行映射为待办·未设条件/等低谷/定时 MM-DD HH:mm/重启后/已派发·待接管/已派发·已入收件箱（不可取消）/运行中/待签收，悬停卡给完整内容+条件+目标+创建；A 方案：`actions` 槽自定义「取消」两击确认（仅 pending 全部 + dispatched&&queuedSending；失败「取消失败」2.6s 复位+toast；成功刷新+行消失；20s 竞态过滤），不可取消行自绘 goto 箭头，整行点击跳任务队列（`layout.selectPanel("taskqueue")`）；取消走既有 cancel RPC；不跟踪执行、不停正在跑的回合、不改 claim→done；`ctx.inject(["sessionPanelActivities"])` 可选注入（缺服务只 warn，不影响静态分栏）；`showOnIsland:false` 不注册图标槽；离线 `taskqueue-activity-map-test` 70/70；预览 39/39；VM 真机活动栏复验见证据。⑤ 读数：新专项 `taskqueue-step-budget-test` 151/0、`taskqueue-queue-add-parity-test` 57/0；既有 offpeak-pause 171/0、auto-peak-switch 18/18、offpeak-interceptor 57/0、repeat-model 195/0+15 负控、panel-rpc 106/1（既有 V1 版本基线）、plugin-independence-audit --fast red=0；UI 预览 probe 222/222；VM .18 0.3.0-rc.1 真机 E2E 见证据（`evidence/2026-12-16-错峰步数保护与队列卡片UI/vm/`）。⑥ 边界：0.2.2 仅最小回归；`edit`/`runnow` 同类「先改 state 后报错」风险已登记未修（遗留 282）；16 包内核级修正另立（遗留 283）；活动分栏非可取消行（机械 running/待签收/已入收件箱）与失败路径由预览+离线单测覆盖，VM 真机主要覆盖 pending 取消/箭头/goto/空态；`showOnIsland:false`（用户“现有就挺好”，不上岛）。

## 0.20.1 关闭整页强调色底（2026-12-16）：内核 `--pp-l0` 深浅默认改为 0%（页面整块强调色遮罩关闭，透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；功能、配置键、RPC 不变。

## 0.20.0 空 turn 转正 / 入队明确反馈 / 自动任务会话重命名提示（2026-12-15，#423 第3项后续）：blank 入队确认 turn 改为空 turn（仅 `turn/start`+`turn/end`，不调模型/0 token；preset 级 `time-context` 用入队/claim 时重排 C1 handler 到 pre-step 最外层压住）；客户端新增零 token ack（成功绿「已入队 #N · 等低谷时段派发」/失败琥珀「入队失败 · 已按正常发送（高峰价）」、发送失败红；回退只发一次、非高峰不误报）；入队横幅标题/首行明确「已入队 · 不是发送失败」；`renameHintPolicy=newSessionFirst` 扩到入队转正/ownSession 自动任务会话首次派发（`isAutoSessionFirstDispatch`；已有会话/第二条/重复后续不追加；诊断不再被 60s 桶吞）；`AGENTS.md` 会话标题自动更新规则；配套 notice-banner 0.12.4。含 0.19.0 图片附件编辑/待办口径/取消文案。

## 0.19.0 图片附件编辑与待办口径（2026-12-15，#423）：图片附件支持编辑增删 —— `/queue edit` 新增可选 `attachments` 全量列表（`{type,keep:<原下标>}` 保留原附件、`{type:"image",mediaType,data,name?}` 新增；`[]` 清空；不传 = 不改附件）；面板编辑表单回填原附件（标「已有」可移除）、支持选择/拖拽/粘贴新增，保存按全量列表提交；越界/重复 keep、keep+data 混用回 bad-request，缺附件能力回 attachment-unavailable，编辑回包 additive 增 `attachmentCount`。待办口径：没有指定派发日期与条件的 pending 任务即待办，不算排队任务 —— list 行增 `todo`、待办行 `statusText=待办`/`whenText=未设下发条件`，响应增 `todoCount`/`queuedCount`；排队计数、列表、横幅、`/queue list`、`queue_list` 把待办单列；面板状态条增「待办」、筛选增「待办」、分区拆为排队任务/待办/已派发（已派发不再混在排队里）、会话面板分栏增「待办」一行；notice-banner 队列卡同步显示待办标签/编号/计数（0.12.4）。取消按钮文案区分：行按钮「取消任务」、编辑按钮「取消编辑」、新建弹层「取消新建」、确认「确认取消任务」。顺带修：`/queue add` 取号改 `nextTaskId`（只有待办时旧写法会算出 0）。状态文件 schemaVersion 不升；旧任务无新字段按原行为读。

## 0.18.6 会话面板分栏（2026-12-14）：客户端向官方 0.3.0 会话面板注册「任务队列」静态分栏（conversation.session.panel.section，id=taskqueue、order=130），三行读数＝排队等待／已派发／历史任务；数据走既有队列自有 RPC（queue/list），分栏仅在面板打开时挂载并 30s 轮询，无任务时不渲染；最小案不带停止/派发动作；VM 真实 0.3.0 宿主验证 pageerror 0。

## 0.18.5 面板新建会话目标任务工作目录修复（2026-12-14）：面板新建任务的默认目标（新建并复用 / 每次派发新建）任务 cwd 不再固定取宿主 process.cwd() —— DSH Desktop 壳以 profile 目录作宿主子进程 cwd，任务会话会落未分组、运行目录与工作区规则也错；现改为优先取入队会话工作目录，取不到再回退唯一注册工作区路径，最后才回落宿主 cwd；多工作区且无会话线索时不猜、保持旧行为；指定会话目标与绑定会话路径不变，engines.dsh 与 peer 范围不变。

## 0.18.4 dsh 0.3.0-rc.1 兼容（2026-12-14）：模型目录改双命名空间解析 —— `ctx.get("remote.models").catalog()` 优先、`ctx.get("remote.session").modelCatalog()` 回退，不再静态 inject 嵌套服务（0.3.0 下避免 `cannot get property "remote.models" without inject` 崩溃）；engines.dsh / peerDependencies / dshCompat.host 扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」，cordis 与 dsh-tools 同步双口径；无功能、UI 与默认值变化。

## 0.18.3 短信息行压缩（2026-12-11）：状态 3 行合并为单行状态条（148→48px，−68%）；工具 3 行合并为单行工具栏（148→50px，−66%，搜索/历史条数/新建任务同一行，派发文案提示降为 12px 说明行）；≤480px 工具栏两行收拢、提示隐藏、状态条自动换行不溢出。

## 0.18.2 运行期启动标识四层回退（2026-12-11）：readBootId 优先读宿主 DSH_RUNTIME_BOOT_ID（host:<uuid>），回退 /proc/1/stat starttime（pid1:<starttime>），非 Linux 平台用 pid 加进程启动时刻（host:<pid>:<startedMs>），都不成立返回 null 跳过检测；when=restart 任务以 bootId 变化判宿主重启，Linux 容器行为与旧版一致。与 DeskTopSHA 现行件 readBootId 函数逐字一致。

## 0.18.1 入口开关归位（2026-12-11）：入口行从「高级」Tab 提回第一屏顶部并压到 28px（插件详情配置卡仍保留）；登记 sidebarEntry 到宿主适配层顶部汇总条。

本文件记录 @ericality/dsh-taskqueue 的版本变更。版本记录依据公开 registry 发布时间、私有分发安装包与仓库记录，格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.18.0] - 2026-12-11

### 新增

- **入队任务附件支持（方案 A，用户 2026-12-11 批准方向）**：RPC `/queue add` 新增可选载荷 `attachments`（`[{type:"image",mediaType,data(base64),name?} | {type:"file",data(base64),name?}]`）；服务端经 host-compat 新增能力键 `attachments` 的 seam（`saveAttachments`/`attachmentLimits`）把附件存成**宿主附件引用**，任务只落可序列化引用元数据（不落字节）。
- 派发：任务附件引用转成宿主消息内容块（ImageBlock/FileBlock）随派发消息投递——模型可见图、文件给只读路径；无附件任务的消息内容与派发文案逐字不变。
- 只读面（additive）：RPC `list` 每行增 `attachments:{count,items:[{type,name,bytes}]}`；`add` 回包增 `attachmentCount`；队列列表行/横幅行带「· 附件 N」。
- 降级：缺 host-compat 附件能力（或旧版中间件）⇒ 带附件入队回 `attachment-unavailable`（任务不入队，客户端回退直发）；坏载荷回 `bad-request` 并点名第几个；派发期坏引用只丢该块并记 `dispatch.attachments-dropped`。诊断事件 `enqueue.attachments-saved`。
- 兼容：旧任务无 `attachments` 字段读作空；状态文件 schemaVersion 不升（additive）；`dshCompat.seams` 增 `attachments`（与运行时 REQUIRES 相等，RD-1）。

### 变更

- 服务端 `REQUIRES`/`SEAM_OF` 登记 attachments；客户端与面板同批落地：错峰拦截对带图片消息改为**入队**（`serializeDraftAttachments` 取图 → RPC add.attachments；文件回执/序列化失败**回退直发**不吞消息，诊断 hit.attachments-pass-through）；面板新建任务新增图片附件选择（PNG/JPEG/WebP/GIF、≤10MB/张、≤10 张，缩略图+移除），任务行显示「图片附件：N」，编辑只读保留原附件。
- 面板附件入口增强（2026-12-11，同批）：新建任务弹窗支持**拖拽**图片文件与**粘贴剪贴板图片**（截图/复制的图片文件）；纯文本粘贴照常进任务内容（不拦截）；拖拽有落区高亮提示；仅新建弹窗挂载期间生效，编辑模式仍只读。复用同一套校验（类型/10MB/10 张）。
- 判据（2026-12-11，离线零生产）：repeat-model 正控 144/0 + 12 负控各必红；offpeak-interceptor 57/0（新增 [17]-[19] 附件入队/回退/未命中）；panel-rpc-contract 98/98；新增 scripts/taskqueue-attachments-panel-test.mjs 正控 19/19（含拖拽/粘贴提取、text-only 不拦截）+ 撤回附件载荷负控必红。
- VM .18 真机 E2E（2026-12-11，scripts/taskqueue-attachments-vm-e2e.mjs，24/24 PASS）：面板新建待办带图 → 派发消息含 image 块；对话界面高峰带图 → 错峰拦截入队 → 低谷派发含 image 块；容器重启后任务与附件引用仍在、可派发；pageerror=0；换码 6+4 文件 SHA256 全 SAME，compat 分片 0.18.0 OK。

## [0.17.0] - 2026-12-08

### 新增

- 判据运行器（任务队列机械判据 段 2）：新增 `lib/gates.js` 公共判据运行器与 `ctx.provide("taskqueueGates")` 服务。队列只跑 `scripts/gates/registry.json` 登记的白名单判据；运行前校验判据 sha256 与夹具清单哈希，运行前后复验判据文件哈希（被改即判红）；判据接口 exit 0/1 + JSON（`{ok,gate,interface,counts,failed,artifacts}`），子进程强制超时；首次使用前跑 L1 正控（基线必须红、正控必须绿），失败即停用并告警；每次运行写审计 JSONL（`$DSH_HOME/logs/taskqueue/gates-audit.jsonl`）。登记表路径由 `DSH_TASKQUEUE_GATE_REGISTRY` 指定，未配置时运行器 inert（既有派发路径零行为变化）。
- 公共判据首批：`scripts/gates/memory-card-gate.mjs`（B 级，计划期新写；记忆卡片机械验收，`--upto n` 链式）＋ `scripts/gates/registry.json` 登记表（哈希、级别、owner、协议、基线/正控命令、夹具清单哈希）＋ `scripts/gates/gates-selftest.mjs` 登记表自检工具。

### 修复

- 尾部重命名提示开关对全局/类型级结尾文案失效（2026-12-08 用户报障与口径修正）：`renameHintPolicy` 原实现按「结尾文案是否与内置默认文本逐字节相同」判断默认提示，存量设置里的旧文案（「如果当前是第一轮会话…」）或仅空白/换行差异（生产为单换行 65 字符 vs 代码默认 66 字符）被误判为「手动改写的自定义文案」而直接放行 —— 开关设为 `newSessionFirst` 后，agent 自挂重启（`when="restart"`）的续接派发仍追加末尾重命名提示。现改为：开关统一控制**全局/类型级**结尾文案（`off` 一律不追加；`newSessionFirst` 仅本次派发新建会话时追加），只有**任务级显式覆写**（`task.template.suffix`，创建任务时手动改写）优先于开关、照常派发；设置卡开关说明文案（中/英）同步更新。

## [0.16.8] - 2026-12-07

### 修复

- 用户主动产生的队列卡标记 `queueOrigin`（任务 #400 批，用户裁定）：RPC `add`（面板/对话拦截入队，含待办）、命令面 `/queue list|cancel|edit|run-now` 卡标 `"user"`；面板「立即派发」回执卡标 `"dispatch"`。配合 notice-banner 0.11.70：这类卡落**当前回合尾**并豁免折叠，不再被命令行内部折叠容器吞掉；agent 工具调用产生的卡不加标记（维持可折叠）。

## [0.16.7] - 2026-12-07

### 新增

- 末尾重命名提示策略（任务 #400）：新增设置项 `renameHintPolicy`——`off`（默认，派发消息不追加默认「请用 session_rename 重命名会话」提示）｜`newSessionFirst`（仅当本次派发新建了会话、且是该会话第一条派发时追加）。任务级/类型级/全局显式改写的结尾文案不受策略影响，照常派发。设置卡新增开关（`data-tq="rename-hint-switch"`），`/queue config.set` 接受该字段。
- 派发时间圆盘（任务 #400）：新建/编辑弹层的时间改用「月历 + 时/分滚轮」选择器（`data-tq="at-input"` 按钮 → 月历 → 点日期后自动进入时间滚轮 → 点分钟即回填），不再要求手动输入 `datetime-local`；值仍为 `YYYY-MM-DD HH:mm`。
- 无下发条件任务（待办，任务 #400）：`/queue` RPC `add`/`edit` 与模型工具 `queue_add` 支持 `trigger="none"` / `draft=true`。待办任务不占序列号（id 用负数草稿号）、不自动派发；面板可编辑为有条件下发或立即派发，此时才赋正式序列号（撤号时改回草稿号，序列号空洞不回填）。面板行内显示「待办 · 未设条件」。

### 修复

- 队列横幅偶发整卡消失（任务 #400；实证 E-GATE-ANCHOR #397）：发射前用会话日志复核入队/派发卡的 `anchorSeq`，锚点行尚未 flush（紧跟自身 tool/call 发射的常见情形）时不再传未决锚——闸门第③步会对解析不到的显式锚整卡拒收；置空后走 poskey-defer 放行，只降位置精度、不再整卡消失。读不到日志时保持原值，不改既有行为。

## [0.16.6] - 2026-12-07

### 修复

- 队列横幅偶发整卡消失（任务 #400；实证 E-GATE-ANCHOR #397）：发射前用会话日志复核入队/派发卡的 `anchorSeq`，锚点行尚未 flush（紧跟自身 tool/call 发射的常见情形）时不再传未决锚——闸门第③步会对解析不到的显式锚整卡拒收；置空后走 poskey-defer 放行，只降位置精度、不再整卡消失。读不到日志时保持原值，不改既有行为。

## [0.16.5] - 2026-12-07

### 修复

- 横幅可用性判定（任务 #391）：依赖提醒与降级气泡不再只看横幅插件是否安装（`__DSH_NOTICE_CLIENT_VER__`），改为消费横幅渲染器发布的 `window.__DSH_NOTICE_HEALTH__` 实际健康态——横幅装了但读通道坏（host-compat 端点丢失、store 缺 banner-kit、服务未起）时也走文字降级；健康态未知/旧渲染器无该面时保持旧行为不误报。设置卡新增「横幅插件不可用（原因）」分支（`data-cfg-dep-state="unavailable"`），缺失安装时文案与安装命令不变。

## [0.16.4] - 2026-12-06

### 变更

- 插件控件强调色统一（2026-12-06 夜间批）：开关、复选、选中 tab、主按钮统一使用本包自身强调色（浅/深双值 light-dark），勾选与未勾选在浅色与深色下均可辨；无功能变更。

## [0.16.3] - 2026-12-06

### 修改

- 依赖提醒改为单行小字（A 案）：琥珀加粗标题 + 一句影响 + 折叠的安装命令。

## [0.16.2] - 2026-12-05

### 修改

- **单装不静默（缺横幅卡片插件时）**：未安装 `@ericality/dsh-notice-banner` 时，本插件设置卡顶部显示一行依赖告警并附安装命令；不再出现「功能看起来好好的、其实卡片一张都没出」的静默失效。
- 队列照常运行（入队/派发/取消/立即派发），仅会话内入队与任务卡不显示；`/queue list` 与本页任务 Tab 仍可查看。

## [0.16.1] - 2026-12-05

### 修改

- 派发模型改为**下拉选择**（纯客户端件）：任务表单与设置 Tab 的全局派发默认模型不再手填 provider/model，改为按宿主模型目录 `ctx.remote.session.modelCatalog()`（与会话内模型菜单同源）渲染 provider 分组与模型列表；选中模型后档位下拉只列该模型的 `reasoning.efforts`，首项「跟随模型默认」。
- 任务表单首项「不覆盖（继承入队时模型）」；任务当前 model 不在目录时追加一个显示当前值的选项，避免保存时丢失。设置 Tab 首项「跟随宿主新会话默认」，并显示目录 `default` 作为宿主当前默认提示。
- 目录加载中/失败给可读状态与「重试」；失败不影响其它设置保存，且不回退成手填输入。
- 客户端 `inject` 增 `remote` 与 `remote.session`；RPC 载荷与编码不变（仍为 `{provider, model, reasoningEffort?}`），服务端逻辑未改。

## [0.16.0] - 2026-12-05

### 新增

- 指定时间重复任务（只对 trigger=at）：`repeat { intervalMs, count }`（count=null 表示始终重复）、`deferToOffpeak` 推迟开关、`occurrence`（发生点序号，从 1 起）、`skipped`（已跳过数）、`seriesId` / `seriesTotal` / `seriesBaseAt`。间隔四档（分钟/小时/天/周），次数 N 或始终。
- 重复语义：开关关闭 ⇒ 到点即发（保持 0.15.1 行为）；开关开启 + 低谷 ⇒ 派发；开关开启 + 高峰 ⇒ 不派发，越过下一次发生点则把当前发生点推进到最近一次、中间发生点计入 skipped 并视为已触发，到低谷派发保留的那一次。次数按发生点计（跳过的也消耗），次数用尽后最后保留的一次仍等低谷派发再结束；始终重复不自动结束，取消排队任务即停整条序列。派发成功后克隆下一条 pending 任务（内容/目标/模型/模板/重复参数/seriesId），scheduledAt 取第一个严格晚于 now 的发生点。
- 会话目标三态：`targetMode` = `new_once`（新建并复用，旧 `new` 读作 new_once）/ `new_each`（每次派发新建）/ `session`（指定会话）。面板新建与编辑三选，目标文案区分待创建、第 N 次新建、复用会话。
- 头尾模板层级：任务级 `task.template` > 类型模板 `settings.templates[offpeak|at|restart]` > 全局默认 `settings.prefix/suffix`，字段级回落；设置 Tab 可编辑全局默认与三类模板，任务表单可覆盖（留空=不覆盖，保存前按组合后模板校验）。
- 派发模型与档位：优先级 `task.model` > `settings.model`（全局派发默认）> 入队时捕获的 `task.modelInherited`；档位 off/minimal/low/medium/high/xhigh/max，留空跟随模型默认。新建会话与 resume 把 provider/model/reasoningEffort 放进 agentOptions；已有会话派发前调用 `agent.model.select` 并保持。模型不存在或 select 失败按派发异常处理（进 failCount/lastFailReason，不静默换模型）。面板显示实际模型、档位与来源；设置 Tab 可固定全局默认并一键恢复跟随宿主。

### 修改

- `config.get` / `config.set` 的 settings 结构扩展为 `prefix` / `suffix` / `templates.offpeak|at|restart` / `model`，schemaVersion 升为 2；旧 settings 文件（schemaVersion 1）读取兼容并在启动时自动迁移写回。
- `/queue` RPC `add` 与 `edit` 新增 `repeat` / `deferToOffpeak` / `model` / `template` 载荷，`target` 接受三值（旧 `new` 等价 new_once）；`list` 新增 repeat/deferToOffpeak/occurrence/skipped/seriesId/seriesTotal/sessionSerial/model/modelInherited/template/effectiveModel 只读回显，`targetMode` 回显三值。
- 默认配置下派发消息与 0.15.1 字节一致（模板默认值未变）；不传新载荷的旧调用行为不变，新增键全部 additive。

### 修复

- 无。

## [0.15.1] - 2026-12-04

### 修改

- 设置卡高峰状态文案改为更直白的「当前高峰：消息先排队，低谷自动发送」；平峰同口径改为「当前平峰：消息直接发送，不排队」。
- 高峰状态黄字可读性修复（用户实测「看不清楚」）：浅色主题改用加深琥珀 #b45309 并加粗（对比度达 AA），深色主题用亮琥珀 #fbbf24；不涉及服务端与 RPC。

## [0.15.0] - 2026-12-04

### 新增

- 插件页改为「任务 / 设置」两个 Tab：任务 Tab 提供队列列表（状态、运行条件、目标会话、次数）、新建任务、编辑运行条件与控制目标会话、取消、立即派发、历史搜索与分页；设置 Tab 保留原设置卡内容。
- 面板新建任务支持三种运行条件（等低谷 / 指定时间 / 容器重启后）与两种目标（新建会话 / 复用任意已有会话）；「新建会话」入队不建会话，到点派发时才创建。
- `/queue` RPC `add` 扩展 `trigger` / `at` / `target` 可选载荷；`edit` 扩展运行条件与目标编辑（仅排队中任务）；`list` 增加 `targetMode` / `sessionId` / `deferredSession` 只读字段（旧消费方忽略）。

### 修改

- 取消队列自有会话（转正会话 / 面板新建会话）时不再归档或销毁，改为纯代码把会话标题改为「已取消：任务 #N」，会话保留可查；用户自己的对话不改名、不删除。
- 编号与既有工具/命令/错峰拦截路径保持兼容：不传新载荷时行为与 0.14.7 一致。

## [0.14.7] - 2026-12-01

### 修改

- 独立性修复：`/queue list` 与 `queue_list` 工具在命令/工具结果里直接输出任务列表（状态/内容/绑定会话），不再依赖 dsh-notice-banner 横幅渲染器；插件数据目录在首次写盘前自动创建，修复全新安装时入队静默丢失的问题。
- 依赖声明改为自动安装：自有共享库从 peerDependencies 移入 dependencies（安装本包时自动带齐；缺可选配套按降级处理，不再出现缺库或空列表）。

## [0.14.6] - 2026-12-01

### 修改

- 宿主兼容基线改为 0.2.2 起（不再声明 0.1.2-rc.1 线）。
- 依赖声明与包元数据整理，并接入宿主兼容性状态上报；对外功能与 0.14.5 一致。

## [0.14.5] - 2026-11-28

### 修复

- 修复取消与派发并发时任务状态可能不一致的问题。

### 修改

- 更新插件图标配色，与家族图标风格统一。

## [0.14.4] - 2026-11-28

### 修复

- 修复队列横幅比其他横幅晚出现的问题。

## [0.14.3] - 2026-11-28

### 修复

- 修复左栏任务队列独立页里开关失效、文案显示成键名的问题。

## [0.14.2] - 2026-11-27

### 修改

- 左栏「更多」菜单中的插件行统一排在官方菜单行之前。

## [0.14.1] - 2026-11-27

### 修复

- 修复左栏「更多」菜单中点击插件行无反应的问题。

## [0.14.0] - 2026-11-27

### 新增

- 新增「高峰自动开启暂停」开关，默认开启。

## [0.13.0] - 2026-11-27

### 新增

- 新增左栏入口与统一插件页，入口默认隐藏，可在插件页配置段开启（0.13.1 为紧随版本，补齐入口端点注册）。

## [0.12.2] - 2026-11-25

### 修改

- 设置卡迁移到插件详情页配置段，旧设置入口不再承载任务队列配置。

## [0.12.1] - 2026-11-25

### 新增

- 派发消息的开头与结尾可配置，支持任务编号与任务内容占位符，保存后下次派发生效。
- 队列胶囊按当前时段与拦截情况显示更细的状态文案。

### 修复

- 设置卡如实显示计价共享库的降级状态。
- 派发时不再兜底选择第一个在线会话。

## [0.12.0] - 2026-09-25

### 新增

- 队列胶囊按七种状态显示对应文案与配色。

## [0.10.0] - 2026-09-14

### 新增

- 新增时段自动暂停与自动管理。
- 新增并列执行能力。

### 修复

- 修复错峰模式状态文件整份写回会覆盖并发写入的问题。

## [0.9.0] - 2026-09-14

### 新增

- 新增高峰暂停闸门：执行中的回合在步骤边界暂停，低谷到达后自动继续，等待期不消耗 token。
- 新增每会话每高峰窗口一次的提问卡，可选择继续本回合、保持暂停或持久豁免。

## [0.8.6] - 2026-09-14

### 修复

- 区分任务被移出队列的原因，分别提示人工删除与重启丢弃。
- 拦截器未安装时给出明显提示，避免高峰消息按正常路径直发。

## [0.8.5] - 2026-09-12

### 修复

- 修复错峰拦截后输入框残留消息的问题。
- 重启后执行的任务改为等到低谷时段再派发。

### 修改

- 入队横幅内容改为显示开头一段预览。

## [0.8.4] - 2026-09-12

### 修复

- 修复新会话入队后不在会话列表出现、多个任务可能串台的问题。

## [0.8.3] - 2026-09-12

### 新增

- 新增强制时段调试开关与诊断上报。

### 修复

- 修复错峰状态图标消失与错峰拦截失效的问题。

## [0.8.2] - 2026-09-07

### 新增

- 错峰状态改为折叠图标加点击弹层，窄屏自动收起为圆点图标。

## 早期版本

- 0.2.0 至 0.8.1（2026-08-24 至 2026-09-02）：任务绑定、专属会话、队列横幅面板、重启后派发、错峰出行模式与本会话豁免等逐版迭代，逐版变更记录未留存。
- 0.11.0 至 0.11.1：中间迭代版本，变更记录未留存。
