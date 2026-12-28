# @ericality/dsh-taskqueue

Task queue for DSH: park non-urgent prompts and let them auto-dispatch during off-peak windows, at a scheduled time, or after a host restart.

DSH 宿主插件的任务队列：把不急的提示词先存进队列，等到低谷时段、指定时间或宿主重启后自动派发。

适合希望把大任务放到低价时段执行、又不想一直盯着会话的使用者。队列面板、错峰出行模式与高峰暂停闸门都在浏览器内完成，操作不占模型 token。派发消息的开头与结尾可自定义，支持任务编号与任务内容占位符。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-taskqueue@0.25.0
```

依赖自动安装：本包依赖的共享库随安装自动带入（范围依赖），无需手动预装；profile 顶层若已装同一共享库会复用，保持单实例；横幅卡片由 `@ericality/dsh-notice-banner` 渲染。本包是单包 bundle，包内自带插件补丁文件，安装后在插件页启用，插件页在 bundle 详情页渲染。安装或升级后若宿主提示需要重载，请按提示重载一次。

## 数据存储（0.22.0 起）

- 任务、锁与配置写入宿主数据目录的 SQLite 库：`<DSH_HOME>/plugin-data/taskqueue/taskqueue.db`（WAL、`synchronous=FULL`、文件 0600、`application_id=TQUE`、schema 1）。
- 表：`tasks(id, position, status, trigger, session_id, created_at, scheduled_at, dispatched_at, done_at, cancelled_at, payload)`（保留完整任务载荷与顺序，含负数待办草稿 id）与 `locks(task_id, payload)`；KV 表保存 `queue-meta` / `offpeak-mode` / `step-budget` / `dispatch-settings` / `ui` / `plans` / `away`。运行时按行 diff 写入，只写变化任务/锁与变化 KV。
- **首次启动自动迁移**：检测到旧 JSON（`taskqueue.json`、`offpeak-mode.json`、`step-budget.json`、`taskqueue-settings.json`、`ui.json`、`plans.json`、`away.json`）时先备份到 `<数据根>/backup-sqlite-migration-<UTC>/`、导入并全量对撞（任务数/顺序/状态/锁/各配置逐项一致），再把旧 JSON 移入 `<数据根>/legacy-json/`（只读留档）。迁移失败不切库。
- **Windows 路径兼容（0.24.1 修，0.24.2 改用标准库）**：旧 JSON 自动迁移的备份与留档文件名改用 Node 标准库 `node:path` 的 `basename`（平台语义交标准库，不手写分隔符）；修复 Windows 上迁移备份时报 `ENOENT: copyfile`、存储降级导致入队报「任务状态未落盘（备份旧文件失败）」的问题（0.22.0 至 0.24.0 受影响）。
- **降级（DEGRADED）**：库损坏/不可打开、helper 缺失或自动迁移失败时一律 `degraded` 并禁用自动派发；旧 JSON（若仍在）仅只读应急，**运行时唯一写面是 SQLite、绝不写回旧 JSON**；状态面板显示 `DEGRADED` 与原因，写操作/RPC 明确报错。
- **导出与回滚**：`node packages/dsh-taskqueue/probes/sqlite-migrate.mjs status|convert|verify|export|rollback|auto-check --plugin-data <数据根>`；回滚支持从导出目录（保留迁移后数据）或迁移备份目录恢复旧 JSON，并把 DB 三件旁置不删。

## 功能

- 三种触发时机：低谷时段（动态解析官方定价页，解析失败回退内置窗口）、`--at` 指定时间（北京时区）、`--on restart` 宿主重启后（每次重启尝试一次，失败保持排队）。
- 斜杠命令与模型工具：`/queue add`、`list`、`cancel`、`edit`、`run-now`、`target`，模型侧可用 `queue_add` 工具入队。
- 入队即绑会话：任务绑定入队时的会话，新会话入队会自动转正并设置可读标题。
- 错峰出行模式：高峰时段的消息自动入队而不直达模型，支持本会话豁免立即发送。
- 高峰暂停闸门：正在执行的回合在步骤边界暂停，等待期不消耗 token，低谷到达后自动继续。
- 错峰步数宽限（独立开关，默认关）：开启后高峰步骤边界不立即停，改为再允许 N 步（默认 10，1..50；余量固定 5 步），名义 N 步用满提醒一次收尾/交接，第 N+5 步边界强制中止本回合；低谷对「被本功能中止或异常退出、未布置错峰任务、未自行结束」的会话自动续跑；与自动暂停互不依赖（只开暂停=纯暂停、只开宽限=宽限、都开宽限优先）。`/queue step-budget [on|off|steps N|status|clear]` 可查与清。
- 队列面板：浏览器内直接查看、编辑、取消或立即派发，操作不经过模型回合。
- 派发文案可配置：开头与结尾支持任务编号与任务内容占位符，保存后下次派发生效；支持全局默认、按触发方式（等低谷/指定时间/重启后）与按任务三级覆盖。
- 高峰期前置提示（0.23.0）：可配置文本；错峰出行开启且处于高峰时，在用户消息进入模型前插入一条提示（本会话豁免/选择立即发送照常触发；错峰出行关闭不生效）；默认空串不发送；`{steps}` 取错峰步数（默认 10）。
- 公共强停/续跑控制面（0.24.0，供其它插件调用）：提供进程内服务 `taskqueueControl`——登记强停原因与优先级 claim（如硬线）、统一 `requestStop`（单次 cancel/幂等/优先级让路）、按原因重续被强停杀死的已有会话（`offpeak`/`now`、`handoff` 交接信息、`user-only`/`auto`/`never` 策略、最多 5 次尝试、绝不新建会话）、查询/订阅与降级状态。不新增 RPC/命令/UI；`error`/`max-tokens` 的内部续跑与重启续跑仍由原机制负责。
- 计划编排（0.24.4 路径口径）：计划规格 `stages[].writeScopes` 按相对 POSIX 路径校验；入口把 Windows 反斜杠归一为 `/`（`src\a` 与 `src/a` 等价），拒绝盘符/UNC/绝对路径与 `.`、`..` 段，写面重叠比较与校验同口径。
- 指定时间重复：按分钟/小时/天/周重复，可限次数或始终重复；「推迟到低谷」开关让高峰到点的发生点等到下一个低谷，期间更密的发生点只保留最近一次并记为已跳过。
- 三种会话目标：新建并复用、每次派发新建、指定会话；派发模型与档位**从宿主模型目录下拉选择**（与会话内模型菜单同源），可按任务覆盖、按队列全局默认，或跟随宿主与入队时的会话。
- 模型工具同权：`queue_add` 支持 `target` 三态、`model`、`template`、`repeat`、`deferToOffpeak`、`attachments`（与面板/RPC 同语义同校验），入队前校验；agent 在宽限内为「目标新会话」布置的任务会被记为「已布置错峰任务」（只认 agent 自建 + 创建于触发之后）。
- 会话面板活动分栏「本会话任务」：官方右侧会话面板内列出本会话相关未终态任务（待办、等低谷、定时、重启后、已派发待接管/已入收件箱、机械运行、待签收）；可取消项行尾两击「取消」，点行跳任务队列页；空即省略、不点会话岛、不触发回合。
- 0.4 工作区动作（0.25.0）：侧栏工作区标题栏新增「向工作区排队」图标按钮，选择目标工作区并填写内容后直接入队（新建会话目标，显式 `workspaceId`，等低谷派发）；`cwd` 取目标工作区主目录。
- 0.4 环境行（0.25.0）：官方会话面板 Environment 分栏新增「任务队列」行，展示本会话绑定的未终态任务数与全局队列脉搏（高峰/平峰/错峰关闭/暂停），点击打开任务队列页并收起浮层。
- 显式工作区绑定（0.25.0）：面板/RPC/`queue_add` 的新建会话目标可带 `workspaceId`；按工作区 id 精确解析，同名/同目录多工作区不猜归属（保持未分组并告警）；重复任务继承任务工作区绑定。
- Fiber.signal/task 生命周期（0.25.0）：0.4 宿主通过 `ctx.fiber.signal`/`ctx.fiber.task` 接入卸载与重载：定时器随 abort 取消、在飞 tick 单飞并等待落定、暂停等待者在卸载时全部放行；无 Fiber 能力时回退旧定时器行为。

## 配置

设置 > 本地插件 > 「任务队列」卡：

| 键 | 默认值 | 说明 |
|---|---|---|
| 错峰出行模式 | 关 | 开启后高峰时段的消息自动入队。 |
| 高峰自动暂停 | 开 | 高峰时段把正在执行的回合暂停到下一步之前，低谷自动继续。 |
| 再允许 N 步（错峰步数宽限） | 关 | 独立于自动暂停：高峰步骤边界不立即停，再允许 N 步后强制中止；低谷续跑。 |
| 宽限步数 N | 10 | 1..50；余量固定 5 步（对 agent 只告知 N 步）。 |
| 本会话豁免 | 关 | 仅对本会话生效，开启后高峰时段不再入队。 |
| 派发消息开头 | `[任务队列] 【自动调度任务 #{id}】 {content}` | 派发消息开头，不允许为空；`{content}` 必须出现在开头或结尾至少一处。 |
| 派发消息结尾 | 一段固定提示文案 | 提示 agent 在首次回答时重命名本会话标题；可留空，留空表示不追加。 |
| 高峰期前置提示 | 空（不发送） | 错峰出行开启 + 高峰时，在用户消息前插入的可配置文本；`{steps}` 取错峰步数（默认 10）；留空 = 不发送；本会话豁免/立即发送照常触发。 |
| 左栏入口 | 关闭 | 打开后左栏显示「任务队列」；关闭时收进「更多」菜单 |

队列状态、错峰模式状态与派发文案保存在宿主数据目录下的插件数据目录中，路径由 `DSH_HOME` 派生。

## 与其他插件的关系

- 依赖：`@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit`、`@ericality/dsh-cost-tier`、`@ericality/dsh-sqlite-store`；宿主侧另有 `@deepseek-ai/dsh-tools` 与 `@deepseek-ai/dsh-llm`。
- 被依赖：无。
- 可选协同：`@ericality/dsh-notice-banner` 渲染队列横幅；未安装时队列功能照常，只是少一种展示方式。
- 供其它插件调用：进程内服务 `ctx.provide("taskqueueControl")`（`apiVersion=1`；`ctx.get("taskqueueControl")` 或 `ctx.inject(["taskqueueControl"], …)` 取用，取不到/`ok:false` 时调用方回退自身路径）。不暴露队列 CRUD、不代建会话；当前 line-guard 接入待后续任务（遗留 322）。

## 兼容性

- DSH 宿主版本：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`（0.3.0-rc.1 为生产主验场；0.4.0-rc.1 已离线适配，待 VM 与发版验证；0.2.2 仅最小回归）。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- `@ericality/dsh-banner-kit`：`>=0.1.0 <0.2.0`；`@ericality/dsh-cost-tier`：`>=0.1.0 <0.2.0`。
- Node.js：`>=24.9.0`。
- 存储平台矩阵：Linux/Docker 已验证（Node 24 内置 `node:sqlite`）；macOS / Windows 未实测，依赖 Node 24 的 `node:sqlite` 可用性。
- 客户端 bundle：包含，仅 Web 平台；`react` 为可选 peer。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。

## DSH 0.4 适配（0.25.0）

- H3 任务 cwd：0.4 优先 `registry.environments.mainDirectory(workspace.defaultEnvironmentId)`，0.3 回落 `workspace.path`；无上下文会话且仅唯一工作区时兜底用其主目录。
- R6 服务键：client 静态 `inject` 的 `remote.session` 改为 `remote:session`；旧点号键仅在只读运行时回退中保留（0.2.2/0.3 兼容，不参与 inject）。
- 工作区与显式 workspaceId：新增 `lib/ws-binding.js`（主目录解析、按 id/会话归属、同目录多工作区不猜归属）；RPC `add`/`edit`、`queue_add` 与客户端新建会话表单/工作区排队弹窗均接显式 `workspaceId`，`applyNewSessionTarget` 真实落到入队路径；`createTaskSession` 支持 `{cwd, workspaceId}` 并按解析结果 `attachSession`。
- 0.4 槽：`sidebar.workspaces.header.action`（向工作区排队，显式 `workspaceId`）与 `conversation.session.panel.environment.row`（本会话任务绑定与队列脉搏）；槽未声明或 0.3 宿主上静默跳过，不影响既有槽与功能。
- Fiber 生命周期：`lib/fiber-runtime.js` 统一接入 `ctx.fiber.signal` 与 `ctx.fiber.task`，tick 单飞、abort 取消定时器并排空在飞任务、暂停等待者卸载时放行；无 Fiber 时回退旧定时器行为。
- 详情页：移除 `plugins.bundle.config` 注册；左栏任务队列页、入口开关与配置读写保留。
- 验证：`node --check lib/*.js probes/*.mjs`；`probes/dsh040-adapt-test.mjs` 与 `probes/dsh040-runtime-test.mjs`，以及既有 probes（degraded-guard、gates-runner、mech-statemachine、plan-dependency、sqlite-store、sqlite-migrate）离线全绿；0.4 VM、发版与装机待 lead 统一执行。
