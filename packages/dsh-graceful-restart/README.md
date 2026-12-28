# @ericality/dsh-graceful-restart

Schedules a graceful host restart that waits for all sessions and teammates to go idle.

优雅重启：发起重启默认走正常重启（等所有会话与子 agent 空闲后静默观察再自然退出、不打断进行中的回合）；卡面始终提供「取消」与「立即重启」（强制，把所有会话停在请求边界并打断活跃的阻塞等待与后台 bash 作业、保留状态，重启后按清单有序恢复、从断点续跑）。用户主动发起多一个「确认（等待重启）」；直接发起强制重启则先出确认卡（取消 / 选择等待重启 / 确认（执行强制重启）），不确认不执行。

直接结束进程会打断正在运行的回合并产生中断记录。本包把重启改成排队执行：先登记排程，空闲后弹出确认卡，确认后再观察一段无活动的时间才退出；期间任何新活动都会重置倒计时。整套流程零 token，不占用模型回合。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-graceful-restart@0.7.2
```

依赖自动安装：`@ericality/dsh-host-compat` 与 `@ericality/dsh-banner-kit` 随本包安装自动带入；profile 顶层若已装会复用，保持单实例；横幅卡片由 @ericality/dsh-notice-banner 渲染。

## 功能

- **0.7.2（dsh 0.4 适配）**：turn-trigger 覆盖层对齐 0.4 宿主来源集合与图标（webhook/github、schedule、tool-jobs、cordis-host-runner、team-message、subagent-settled 各 stopReason、重启续跑等；未知 source 保持通用「收到执行请求」，不误归因）；插件详情页配置卡下线（不再注册 `plugins.bundle.config`），配置表单与入口开关只在左栏「优雅重启」页，入口关闭时经左侧栏「更多」菜单进入；`engines.dsh`/peer 声明含 0.4.0-rc.1。另补 jobs attached/detached 清单：`status` 增 `interruptedJobs`（`{total, attached, detached}`，作业摘要含 id/kind/label/owner/status/attached），确认/强制确认卡用 `lines` 展示将被立即重启打断的作业（无作业/旧宿主不渲染空壳），立即重启 kill 与等待判忙覆盖 attached+detached；接入 0.4 `Fiber.signal/task`：卸载/重载时取消轮询/停稳/恢复等待并清定时器，在飞任务经 `fiber.task` 登记并在卸载时等待落定，无 fiber（0.3）回退旧行为。
- **置顶卡与优雅安装卡（0.7.0，方案 B）**：配合 notice-banner 0.13.0+（服务端 `capabilities.pinned` + 客户端请求过类型表），重启卡与优雅安装卡（`kind:"install"`、`family:"restart"`、与 restart 同色同图标 + InstallPanel）走置顶表面（标题栏下方，不随会话流/折叠/滚动移动）；终态 resumed/cancelled/timedout/invalid 与安装 done/failed/cancelled 立即隐藏并保留历史，**error（退出失败）按用户 2026-12-22 裁定保留显示**（「优雅重启 · 退出失败；请手动重启」，直到手动重启/刷新）；旧客户端/旧服务端自动降级（restart 卡照旧流程内显示；install 卡仅在新客户端发，旧端保持仅文本命令）。`/graceful-install` 新增 RPC `/graceful-install`（`status`/`cancel`，供安装面板查询与取消）。
- 命令排程：/graceful-restart [原因] 登记正常重启并弹出确认卡（取消 / 确认（等待重启）/ 立即重启）；已有排程时再次发起不报错，会重新显示同一张卡（同样的进度、新的卡片）。
- 卡面按钮：用户发起＝取消 / 确认（等待重启）/ 立即重启；等待中＝取消 / 立即重启（可手动覆盖成强制重启）；直接发起强制重启＝取消 / 选择等待重启 / 确认（执行强制重启）；停稳中仅取消。
- 简版回退横幅（0.6.0）：未安装 dsh-notice-banner，或横幅链路运行健康态不可用时，在发起会话的会话内顶部显示 56px 可折叠紧凑横幅（标题栏下方，任务回合进行中即可见可操作）：头行显示相位徽标与剩余时间/静默倒计时，展开后显示说明、原因与当前相位允许的按钮（确认/取消/等待重启/立即重启）；确认类相位首次出现自动展开，进入等待/停稳后自动收起，终态短暂显示。与 notice-banner 在位且健康时互斥（不双卡）；文本命令仍等价：/graceful-restart confirm（确认等待重启）、/graceful-restart force（立即重启；无排程时直接发起强制重启确认卡）、/graceful-restart cancel（取消）；另注册 graceful-restart-confirm / graceful-restart-force / graceful-restart-cancel 三个独立命令。
- 正常重启（确认（等待重启）/ agent 默认）：复用现役等全空闲 + 静默观察逻辑（等待期间可取消或改选立即重启），不打断回合、不产生续跑通知。
- 立即重启：新请求停在请求边界；活跃的阻塞等待（父会话在工具内等子会话、以及**阻塞在 ask_user_question 等用户回答**）与后台 bash 作业被打断并保留状态；随后退出重启。重启后父会话静默加载、子会话经根会话续跑，子真正完成后由完成通知自然唤醒父；被中断会话的历史里是一条「已停止」+ 一条非用户气泡的续跑通知（source.kind=restart-continuation）。
- 用户提问先打断、后原样重问：停稳开始时阻塞在 ask_user_question 的会话立即被打断（不等 120s 兜底），在途提问（原题干/选项/多选）落盘 `plugin-data/graceful-restart/pending-questions.json`；重启后按**同一份提问与选项**重新提问，用户回答后把「原提问＋回答」注入会话让任务接着做，相当于没打断。用户放弃提问则如实注入「已放弃、请继续」。
- 打断后必继续重启：停稳超过 120 秒仍未收敛 ⇒ 一次性强退在跑会话；强退后 10 秒仍未开火 ⇒ 直接开火。绝不停在「正在停稳」等人工取消（0.3.x 该分支会永久卡住，0.4.0 已修）。
- 取消重启恢复：取消时先放行被闸门拦住的请求（正常继续），再把提问会话按原提问重问、其余被强制打断的会话注入「重启已取消，请从当前进度继续」续跑消息。
- 续跑文案：设置页可改（默认「服务已按计划重启，请从当前进度继续；先核对已完成步骤，不要重复有副作用的操作。」，清空保存恢复默认）。
- 通知条专用文案：客户端覆盖 turn-trigger 渲染，重启续跑消息显示「服务重启 · 断点续跑」；其它来源逐项复刻 0.4 宿主标题与图标（未知来源走通用「收到执行请求」）；插件未适配/槽不可用时如实降级为默认「收到执行请求」并在左栏页与日志注明。
- 静默观察（等待结束模式）：进入观察后一段无活动时间，期间有新消息或新任务会重置倒计时。
- 超时自动取消：确认卡在配置的时长内未选择会自动取消，不会一直挂着，也绝不会自动执行；超时时长可配置（设置项「确认/等待超时」，默认 15 分钟，范围 1–120），卡上显示剩余有效时间。
- 模型工具：graceful_restart 工具供 agent 调用（默认正常重启 mode=wait；显式 mode=immediate 直接发起强制重启并出确认卡），调用前必须先询问用户；调用即视为已确认。已有排程时不重复排新程：重发同一张卡或按 mode 覆盖。
- 状态卡：重启卡随状态原地更新，显示排程中、待确认、观察中与退出中等阶段。
- 跨重启识别：启动后把上次未完成的卡片标记为失效，避免僵尸卡片误导。
- 桌面端手动重启（Windows/macOS，0.4.23）：Desktop 上停稳后不自动退出宿主，改为抑制全部会话、写恢复清单并显示全屏不可关闭提示；用户完全退出 DeepSeek Harness 后重新打开，重启后按自有清单续跑。Web/容器保持原自动退出重启语义；HMR 可覆盖的插件安装、升级、启停与配置变更不调用本工具。
- 入口开关：左栏「优雅重启」入口开关默认关闭，打开后左栏显示入口，关闭时收进「更多」菜单。

## 优雅安装（P1，0.5.0 起）

在同一个插件里提供与重启并列的第二个功能，不新增、不修改模型工具（`graceful_restart` 定义不变，工具表里没有 `graceful_install`），也不新增系统提示或 guidance。

- 命令：`/graceful-install <package> [--target <已装名>] [--version <版本>] [--rollback <旧tgz/旧spec>] [--registry <url>] [--reason <原因>] [--require-same-fingerprint] [--drain-timeout-ms N] [--install-timeout-ms N] [--total-timeout-ms N]`；`/graceful-install status` 查看状态，`/graceful-install cancel` 在安全点取消。`--registry` 仅用于显式指定 registry 更新源（默认用宿主配置的 registry；本地隔离场实测时有用）。
- 服务：`ctx.provide("gracefulInstall", { install(request), status() })`。服务调用必须已获用户授权，并在 `request.reason` 写清来源；命令调用视为用户本回合授权。
- 流程：preflight（解析 target/版本/自装/回滚包/指纹/热会话）→ drain（只挂 agent loop 请求，让当前步骤与压缩跑完；运行中祖先的后代请求放行以避免父子等待死锁；不 cancel、不杀后台 jobs）→ quiesce（loop+aux+新会话请求全挂，等 in-flight aux 归零或 3s 宽限）→ applying（备份旧元数据/快照；卸载/安装）→ verifying（版本/启用/加载）→ 失败回滚旧版或移除新包 → 放行。restart 与 install 互斥；GR 自身升级仍走重启，`target` 为 GR 或目标 bundle 含 GR 行时直接拒绝。
- 两条升级路径：registry/git 用 `pluginManager.updateBundle`（需 `--version`，git 的 `package` 传固定 40 位 commit 的 spec；失败由 updateBundle 自带 restore，guard 再核对并补回滚）；本地 tgz/目录升级由 guard 做 `removeBundle→installBundle(新)`，失败装回 `--rollback` 旧包（本地升级缺 `--rollback` 在 preflight 拒绝）。新装走 `installBundle`，验证失败则 `removeBundle`。`restart-required`、`pendingBuilds`（需审批）与异常一律按失败回滚，不自动批准构建脚本。
- 指纹：模型（provider/model/reasoningEffort）+ 系统提示 + 按序工具表（name/description/parameters）的 sha256；优先 `systemPrompt.assemble`，取不到标 `unknown` 不猜。`affectedWarmSessions` 列出指纹变化的热会话；`requireSameFingerprint: true` 时变化或不可确认即回滚。
- 记账：`plugin-data/graceful-restart/install-journal.json`（每步原子写、0600、保留最近历史摘要）；`logs/graceful-restart/debug.log`（`DSH_GR_DEBUG=1`）。P1 不自动恢复崩溃中的事务，开机只读取并留痕。
- 面板说明：侧栏「优雅重启」页的设置卡底部（保存按钮下方）有「优雅安装（P1）」说明块（命令、流程、超时默认值、settings.json 键）；0.5.1 新增、0.5.2 下移到保存按钮下方以保证生产首屏完整可见；不新增安装控件，安装相关开关/超时仍走 settings.json 或命令参数。
- 已知边界（P1）：`llm/stream` 挂点在系统提示装配之后，被挂住的那一次请求携带安装前的工具表/系统提示（放行时按旧表发出，新表从下一步生效）；quiesce 期间到达的新会话同理。结果与 journal 的 `heldRequests.staleToolTable` 如实记录数量。canary、plugin-data 回滚、自动杀后台 jobs、崩溃开机对账与专用 UI 卡属于 P2。
- 跨平台本地 spec（0.7.1）：`file:///C:/...`、`file:/abs`、`file:./rel` 经标准库 `fileURLToPath` 解析（`file:./rel` 保留按 cwd 解析）；Windows 盘符目录、反斜杠相对路径与 `~\pkg` 不再被误归 registry。离线 `probes/install-pure-test.mjs` 83/0（含旧码负控 8 FAIL）；Windows 真机 `/graceful-install` 复验待 DeskTopSHA 回执。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| quietWindowSec | 10 | 所有会话空闲后连续静默多少秒才退出（3 到 120） |
| timeoutMin | 15 | 确认卡未选择（或等待结束超时）多久自动取消；不会自动执行（1 到 120 分钟，可配） |
| allowAgentTrigger | true | 关闭后模型工具不能发起重启，用户命令仍可用 |
| continuationText | 用户认可那句（见上） | 断点续跑文案，1 到 2000 字；清空保存恢复默认 |
| 左栏入口 | 关闭 | 打开后左栏显示「优雅重启」；关闭时收进「更多」菜单 |
| installEnabled | true | 关闭后 `/graceful-install` 与 `gracefulInstall.install` 拒绝（返回 disabled） |
| installDrainTimeoutMs | 120000 | drain 等待上限（5 秒到 30 分钟）；请求可用 `--drain-timeout-ms` 覆盖 |
| installTimeoutMs | 300000 | applying 上限（10 秒到 60 分钟）；请求可用 `--install-timeout-ms` 覆盖 |
| installTotalTimeoutMs | 600000 | 整次安装总超时（10 秒到 60 分钟）；请求可用 `--total-timeout-ms` 覆盖 |

保存后下一次排程即按新配置执行，不需要重启；已在排程中的重启不会因改配置被取消。0.7.2 起配置卡只在左侧栏「优雅重启」页（及入口收起后的「更多」菜单入口）渲染，插件详情页不再显示配置卡；旧版本已保存的 settings.json 键与默认值不变。

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat 与 @ericality/dsh-banner-kit，均随装自动带入（profile 顶层复用单实例）。
- 被依赖：无。
- 可选协同：配合 @ericality/dsh-notice-banner（>=0.11.84）显示重启卡按钮矩阵与恢复结果并原地更新状态；旧客户端（≤0.11.82）由服务端兼容别名降级为可读说明 + 刷新提示（真实相位在 `panelPhase`，`phase` 为兼容别名）。未装或横幅链路不可用时由本包自带的会话内简版回退横幅接管（0.6.0；不依赖 notice-banner、不写会话事件、不注册 `conversation.composer.dock`）。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`（0.7.2 起含 0.4.0-rc.1；cordis 4.1–4.3、schemastery 3.x、react ^19.3.1）。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
