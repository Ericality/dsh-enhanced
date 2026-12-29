# 更新日志

## 0.7.3 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.1 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 0.7.2 dsh 0.4 适配：turn-trigger 对齐、详情页配置卡下线、jobs 清单与 Fiber 接入（2026-12-28）：① turn-trigger 覆盖层对齐 0.4 宿主 `turnTriggerDetails`/`TRIGGER_ICONS`：修正 `webhook` 的 GitHub 分支图标（`webhook`→`github`，0.3/0.4 均为 Branch）、`team`/`subagent`→`IconAgentsOutlineRegular`、`job`→`IconTerminalOutlineRegular`，compact 续跑条补 `data-generation-continuation`，跨日时间补 ISO 日期（同日仍 `HH:mm`），英文/中文文案逐项对齐宿主（schedule/job/plugin/continuation/explanation）；0.4 新 source 集合（webhook/github、schedule、tool-jobs、cordis-host-runner、team-message、subagent-settled 各 stopReason、restart-continuation、agent-message 续跑正文）逐项有断言，未知 source 保持通用「收到执行请求」不误归因；`priority:-1` 覆盖注册保留。② 插件详情页配置卡下线：移除 `plugins.bundle.config` 注册，配置表单与入口开关仅在左栏「优雅重启」页（`sidebar.panellist`/`main` 与「更多」菜单入口保留）；清理页面文案中「插件页配置段」提法。③ jobs attached/detached 清单：新增 `lib/jobs-roster.js`，无参 `list()`（无主）＋逐 live agent `list(sid)` 去重汇总，`JobView.attached===true` 归 attached、缺省/false 归 detached（0.3 缺字段全部按 detached 降级、不报错）；`status` 增 `interruptedJobs`（`{total, attached, detached}`，摘要含 id/kind/label/owner/status/attached）且 `liveJobs` 与 roster 同源；确认/强制确认卡经已登记 `lines` 键展示「立即重启将打断 N 个运行中作业（attached/detached）；选择等待重启会等其自然结束」，无作业/旧宿主/服务缺失不产出 `lines` 空壳；立即重启 kill 与等待结束判忙覆盖 attached+detached 全量 live 作业；简版回退横幅确认卡同步渲染（`data-gr-fb-jobs`，无清单不渲染）。④ Fiber.signal/task：新增 `lib/fiber-runtime.js`；confirm/poll/quiet/immediateWatchdog 定时器、自扫重试、boot 恢复延时与恢复等待经 signal abort 清理，restoreOneQuestion 的等待/ask 可中止；immediateTick、recoverImmediate、restoreOneQuestion 经 `fiber.task` 登记，卸载/重载时 Cordis 等待在飞任务落定后执行 effect 清理（清定时器＋释放闸门＋保留 journal）；0.3 无 fiber/signal/task 回退旧行为；已提交重启后的 1s 退出延时与 8s 硬退兜底保持进程级。另：版本 0.7.2 与 package/README/CHANGELOG/locale/docs 同步；`engines`/peer 含 0.4.0-rc.1。离线判据：新增 `probes/dsh040-compat-test.mjs` 与 `probes/dsh040-jobs-fiber-test.mjs`（假 jobs/假 fiber 夹具、确认卡/回退横幅正负控、Fiber 取消与排空正负控）；既有 probes 全绿；`plugin-pending-gate` PASS。未验/边界：0.4 真浏览器、真实 jobs registry 与 Fiber 卸载/重载排空待 P2 VM 复验；安装事务（0.5.0）定时器未并入本轮 Fiber 排空；0.3 无 attached 字段只能按 detached 展示。

## 0.7.1 跨平台本地安装路径修复（2026-12-23）：修复 `/graceful-install` 在 Windows 上对本地 `file:` URL 与反斜杠路径的误判——`lib/install.js` 的 `resolveLocalPath` 原用 `s.slice(5)`/手写 `///` 截取，`file:///C:/Users/a/pkg.tgz` 被截成 `/C:/Users/…`，在 Windows 上 stat 失败归 `local-missing`；`classifySpec` 的 `pathLike` 原只认 POSIX 前缀，`C:\dir\pkg`、`.\pkg`、`..\pkg`、`~\pkg` 落入 registry 包名解析、本地目录装不上。现 `file:` 优先 `fileURLToPath(new URL(raw))`（`file:./rel`、`file:.\rel` 保留按 cwd 解析的旧语义），`pathLike` 改为 `isAbsolute` + 盘符/反斜杠相对/UNC/家目录判定，其余仍走 registry。探针 `probes/install-pure-test.mjs` 增 Windows 风格用例与静态守卫；旧码 0.7.0 负控 pass=75 fail=8，本版正控 **83/0**；`node --check` 通过。Windows 真机 `/graceful-install` 复验待 DeskTopSHA 回执；不改安装事务/重启状态机/工具定义/RPC/配置键。

## 0.7.0 置顶卡 + 优雅安装卡 + 立即重启收尾补 notify 会话（2026-12-22，方案 B）：① **修立即重启终态错会话**：`emitResumedCards` 在 rows 之外补发 `journal.notifySessionId`（rows 非空且 notify 不在 rows 时额外发一张 resumed 卡；rows 空保留原「全部会话空闲」补发；attempted/ok 含 notify 卡，`journal.cardPlanned` 覆盖 notify）；`emitFailureCards` targets 补 notify（去重）；`recoverImmediate` boot attempted 改用函数返回值（不再 `rows.length || 1`，rows 空按 notify 卡如实记账），`last-continue` 的 attempted/ok 如实。② **install 卡**：`phases.js` 新增 `installTitleOf(phase)`；`lib/index.js` 新增 `emitInstallCard(op, extraPhase?)`（kind=install/family=restart、cardId=`sha256("dsh-graceful-restart|install|"+operationId)` 前 32 位、scheduleId=operationId、phase/panelPhase=安装相位、anchorLevel=session、form=card、priority=3、foldable=true、ctxKey/anchorSeq/turn/commandId=null、source=dsh-graceful-restart；stats=目标/版本/阶段/耗时、lines 1-3 行、statusNote 成功摘要/失败 error.message/其余相位进度；首次 start、后续 replace:true，失败不记下次重试，同 op 同相位去重、终态必须发），在 `flushInstallJournal` 每相位与 `finalizeInstallRelease` 终态发射（fire-and-forget，不阻塞/不改安装结果）；门控 `pinnedAvailableFor(sid)` = `noticeState.capabilities.pinned===true` 且 `clientSupportsPinned(sid)===true`（旧服务端/旧客户端/无 invokedBySessionId 不发，保持仅文本命令）。③ **新 RPC**：第二个 channelFace `/graceful-install`（eps `["status","cancel"]`；旧 connection 通道回落）；status→`installStatusSnapshot()`，cancel 无 active→`{ok:false,error:{code:"not-found",message:"没有进行中的优雅安装"}}`、有 active→置 `installOp.cancelRequested=true` 并回 `{ok:true,value:{phase,operationId,cancelRequested:true}}`。④ 与 0.6.0 回退条互斥：`bannerUsable` 未改；install 卡仅 notice-banner 服务端 capabilities.pinned 时发，回退条仅 notice-banner 缺失/health ok:false 时渲染。⑤ 版本 0.7.0 + README/locale 同步；不改 graceful_restart 工具定义、不加模型工具、不改重启状态机/相位/授权矩阵/续跑与提问恢复。⑥ 用户 2026-12-22 裁定 install 卡不新增色板/图标变体（与 restart 同色同图标，`restart.variants.install` 仅 label+renderer），error 退出失败保留显示（终态例外，直到手动重启/刷新；banner-kit terminalPhases 去 error）。离线判据：既有 probes 98/71/98/46/32/71 全绿；新增 `probes/pinned-banner-test.mjs`。

## 0.6.0 会话内简版回退横幅（2026-12-21）：未装 dsh-notice-banner 或横幅链路健康态不可用（复用 `bannerUsable()`）时，在发起会话的会话内顶部显示 56px 可折叠紧凑横幅（标题栏下方、悬浮固定并预留 64px 顶部留白；任务回合进行中即可见可操作）。`lib/client.js` 注册 `shell.overlay` 自绘回退卡（不写会话事件、不新增宿主接触点、不注册 `conversation.composer.dock`）：头行＝图标＋优雅重启＋相位徽标＋倒计时/静默窗口＋20px 箭头，事实行单行省略；展开体在卡内显示标题/原因/状态/说明与按钮行（按钮另起一行、不嵌套 button）；按钮按 `lib/phases.js` 的 `actionAuth` 授权（confirm/confirm-force 三选一、等待中取消/立即重启、draining/awaiting 仅取消、exiting/终态无按钮）；确认类首次出现自动展开，进入等待/停稳自动收起，取消/超时/错误终态经 `status.last` 短暂显示约 8s。`/graceful-restart/status` 仅做向后兼容加字段：`sessionId`、`sessionIds`、`title`、`desc`、`quietRemainSec`、`quietWindowSec`、`busyCount`、`last`；不改共享卡 payload/兼容别名；`lib/phases.js` 新增 `phaseDesc()`。另修 `cfg-install-note` 规则误置于 settings 内核标记段内导致 `plugin-ui-kernel-gate` 失败的问题（移入本包 owner 区）。离线判据 `probes/fallback-banner-test.mjs` 71/71；既有 98/32/46/71/98 不回归。

## 0.5.2 说明块位置修正（2026-12-16）：0.5.1 把「优雅安装（P1）」说明块放在字段下方/保存按钮上方；生产实际打开插件设置页时首屏滚动位置使说明块标题被视口上沿裁掉（rect y=-39）。0.5.2 将其移到保存按钮下方（配置卡底部），生产 Playwright 复验整块首屏完整可见；不改说明文案与安装事务代码。

## 0.5.1 面板说明与文档补齐（2026-12-16）：设置卡字段下方新增「优雅安装（P1）」说明块（命令、两阶段 hold/回滚流程、不新增模型工具、默认超时与 settings.json 键；位于保存按钮上方，打开插件设置页首屏可见）；侧栏页副标题与入口菜单名同步提示优雅安装；插件列表描述与 README 安装版本更新；不改安装事务代码、工具表、`graceful_restart` 定义与配置默认值。

## 0.5.0 优雅安装 P1（2026-12-16）：新增 `graceful-install` 命令与 `gracefulInstall` 服务（不新增、不修改模型工具；`graceful_restart` 定义与重启状态机保持）。一次性安装事务：preflight → drain（只挂 agent loop 请求，运行中祖先豁免，不 cancel/不杀 jobs）→ quiesce（holdAll，loop+aux+新会话全挂，等 in-flight aux 归零或 3s 宽限）→ applying → verifying → 失败回滚/放行；registry/git 升级走 `updateBundle`（自带 restore；registry 可用 `--registry` 指定源），本地 tgz 升级 `removeBundle→installBundle` 并用 `--rollback` 旧包装回，新装 `installBundle` 验证失败则 `removeBundle`；指纹（模型+系统提示+按序工具表，agent 作用域优先，取不到标 unknown）与 `affectedWarmSessions`，`requireSameFingerprint=true` 变化即回滚并留档 `fingerprintAttempt`；restart/install 互斥；GR 自装拒绝；`install-journal.json` 每步落盘（0600、原子写、历史摘要）；drain/install/total 超时与安全点取消；`/graceful-install status|cancel`。P1 不含 canary、plugin-data 回滚与崩溃自动恢复。已知边界：`llm/stream` 挂点在提示装配之后，被挂请求携带安装前工具表/系统提示（放行时该请求按旧表发出、新表从下一步生效），结果/journal 记 `heldRequests.staleToolTable`。

## 0.4.23 Desktop 手动重启与全局遮罩（2026-12-16）：Windows/macOS Desktop 停稳后不再自动退出宿主，改为抑制全部会话、写恢复清单与 shell.overlay 全屏不可关闭提示，用户完全退出重开后按自有清单续跑；恢复清单增加进程身份防 HMR 重载同进程误消费；Web/容器保持 appExit 自动重启；HMR 可覆盖的插件安装与配置不调用本工具。

## 0.4.22 关闭整页强调色底（2026-12-16）：内核 `--pp-l0` 深浅默认改为 0%（页面整块强调色遮罩关闭，透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；功能、配置键、RPC 不变。

## 0.4.21 原生续跑互斥硬化（2026-12-14）：① 恢复时若会话已有原生续跑消息（source.kind=session-auto-resume）⇒ 跳过自有续跑并记 native-mutex 日志；② 立即重启记录「回合未在 8s 窗口内收口」的 unsettled 行，开机恢复时跳过自有续跑（交原生恢复卡处理）并记日志；③ 恢复后 12s 只读复核并记双续跑风险日志；只读 agent.session.deriveMessages()，不新增宿主接触点；VM 真实 0.3.0 宿主验证计划性立即重启无 native 标记与 journal 行；硬退 ask 路径端到端样本留待真实硬退见证。

## 0.4.20 dsh 0.3.0-rc.1 兼容（2026-12-14）：engines.dsh / peerDependencies / dshCompat.host 声明扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」（cordis ~4.1.0 || ~4.2.0、dsh-tools 0.2.2-rc.1 || 0.3.0-rc.1，宿主包 peer 与 engines 同步双口径）；无功能、UI 与默认值变化。

## 0.4.19 桌面宿主级重启通道（2026-12-11）：宿主侧设 DSH_DESKTOP_RESTART_IPC=1 且子进程 IPC 可用时，停稳后发 {type:"restart",reason≤200} 给壳并等壳停旧宿主起新宿主（主进程不变、窗口重载），10 秒未动回退 appExit；旧壳无变量保持原 appExit 不变。与 DeskTopSHA 现行件 lib/index.js sha256 e6265376 逐字节一致。

## 0.4.18 入口开关归位（2026-12-11）：登记 sidebarEntry 到宿主适配层顶部汇总条；本页入口行随内核 v12 压到 28px 单行。

本文件记录 @ericality/dsh-graceful-restart 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.4.0] - 2026-12-08

### 新增 / 变更（重启卡选项层级修正；用户 2026-12-08 21:2x 口述 + 21:5x 追加）

- **发起重启默认＝正常重启**：用户 `/graceful-restart` 先出确认卡「取消 / 确认（等待重启）/ 立即重启」；agent 工具默认 `mode=wait`（正常重启），卡面「取消 / 立即重启」两选，不再默认强制。
- **直接发起强制重启**（用户 `/graceful-restart-force` 或 agent `mode=immediate`）出强制确认卡「取消 / 选择等待重启 / 确认（执行强制重启）」；不确认不执行、超时自动取消。
- **force 在 scheduled/ready/observing 放开**：等待中可点「立即重启」平滑覆盖为立即重启（原「当前相位 scheduled，不能选择立即重启」不再出现）；也可覆盖确认中的排程；执行中（draining/exiting）如实报 busy。
- **已有排程时新发起不报错**：重发同一张卡（同样的进度、新的卡片）；agent `mode=immediate` 可按 mode 覆盖为立即重启。
- **旧客户端兼容**：notice-banner ≤0.11.82 不认识 confirm/confirm-force/draining/resumed ⇒ 卡 payload 的 `phase` 写兼容别名（invalid/exiting）、真实相位写新增 `panelPhase`；confirm/confirm-force/resumed 带说明行（含刷新提示），旧客户端「可读、可点或明确提示刷新」，不再出现原始相位串/缺按钮。
- 新增 `lib/phases.js`（相位/按钮授权/兼容视图纯函数，供服务端与离线判据共用）；`/graceful-restart/status` 增 `actions` 按钮授权读数。
- **修开机自扫竞态**（VM 真 GUI 实测暴露）：自扫重试窗口内新建的排程会被误标 invalid（agent 发起后 0.5s 卡面闪「已失效」）。记账条目增 `at` 时间戳，自扫只处理「进程启动前已存在」的条目（`PROCESS_BOOT_AT`），并把 pending 计数改为只数真正待处理条目（跳过项不再让重试空转）。
- 离线判据：`probes/restart-card-matrix-test.mjs`（矩阵逐格 + 两包源码契约）。

### 修复（2026-12-09 合入：立即重启卡死 + 用户提问先打断/后原样重问 + 取消恢复）

- **修立即重启卡死（0.3.x 既有缺陷，2026-12-08 23:14 生产复现）**：`immediateTick` 的 120s 超时兜底分支原为「条件成立即无条件 return」——`armedAt+120s` 一旦成立就永久为真，此后每个 200ms tick 都在该分支返回，永远到不了「busy 为空 → stable≥3 → fireImmediate」；draining 相位又没有其他超时（15 分钟超时只覆盖 confirm 相位）⇒ 卡面永久停在「正在停稳」，只能人工取消（生产实测 889 秒）。改为**一次性**兜底（`gate.timedOutAt`，只强退一次，不 return），并加**硬上限**：强退后 10 秒仍未开火则直接 `fireImmediate()`，绝不再永久停在 draining。定位件 `docs/任务记录/2026-12-08-优雅重启立即重启卡死定位.md`、证据 `evidence/2026-12-08-优雅重启立即重启卡死/`。
- **ask_user_question 特殊处理（用户 2026-12-08 23:5x 口径）**：阻塞在用户提问的会话＝活跃的阻塞等待 ⇒ 立即重启停稳开始就先打断（不等 120s 兜底），停稳期间新落地的提问同样即时打断；打断前把在途提问（原 `questions` 载荷，含题干/选项/多选）快照进恢复清单，随 `restart-journal.json` 与新增 `plugin-data/graceful-restart/pending-questions.json` 落盘（跨重启、连续重启、取消重启都不丢）。
- **恢复时按原提问原选项重问**：开机 `recoverImmediate` 对有在途提问的会话**跳过续跑消息**（避免和提问卡抢回合），改为经宿主 `ctx.userQuestions.ask` 用**同一份 questions 载荷**重新提问；用户回答后把「原提问＋回答」作为一条 notice 消息注入会话让任务接着做（相当于没打断）。用户放弃（`ASK_CANCELLED`）如实注入「已放弃、请继续」；GUI 未连上/客户端断开（`NO_PROVIDER`/`ASK_ABORTED`）按 10s 重试（上限 90 次），重试用尽保留待下次开机。
- **取消重启恢复被打断的回合**：取消（卡面/命令/RPC）改为 `cancelRestart()`——先 `releaseGate(false)` 放行被拦请求（resolve 而非 reject），再把提问会话按原提问重问、其余被强制打断的会话注入「重启已取消，请从当前进度继续」续跑消息，不许不管。
- 新增 `lib/questions.js`（提问载荷转换/回答文案/待恢复清单合并去重纯函数，供服务端与离线判据共用）；新增 `probes/restart-question-restore-test.mjs`（46 条：纯函数 + 源码契约 + 等价状态机正控/负控）。
- 边界：新增宿主服务访问 `ctx.get("userQuestions")`（用户提问能力；缺能力时如实降级为「保留待下次开机」并 debug 留痕，不静默）；`lib/questions.js` 随包发布（package.json `files: ["lib"]` 已覆盖）。

### 边界

- 0.3.0/0.3.1/0.3.2 已验行为不回归：确认卡超时自动取消、断点续跑、恢复清单、开机自扫、停稳闸门。
- 默认模式变化：agent 工具默认从「立即重启」改为「正常重启」（用户 21:2x 口径「发起重启默认正常重启」）。

## [0.3.2] - 2026-12-08

### 修复
- 立即重启写前卡面的会话计数显示 `undefined`：`emitResumedCards` 需要计数对象 `{continued, silent}`，0.3.1 在 fire 路径误传了 stats 数组，导致「已继续 undefined 个会话 / 静默等待 undefined 个父会话」及说明行同样 undefined。现抽 `lib/counts.js`（`countRestartRows` / `restartStatsValues`）供 fire、开机恢复与单测共用；回归单测 5 条（含空清单/非数组/缺字段容错），总 32/32。
- 说明：本缺陷只影响卡面文案数字，不影响恢复清单、续跑与计数逻辑本身。

## [0.3.1] - 2026-12-08

### 修复
- 立即重启的最终卡面**改为退出前写好**（用户 2026-12-08 口径）：恢复清单在 appExit 前已确定，退出流程现在直接发「已重启（续跑 N / 静默 M）」终态卡并回写 `journal.cardPlanned`；开机成功路径**不再依赖 banner-kit sink 就绪去补卡**（真机验收暴露的「已失效」根因即开机 2.5s sink 未就绪、单次 emit 失败丢卡）。
- 开机只在两种情形写卡：①恢复有失败项 ⇒ 发「已重启（部分恢复失败）」更正卡（重试 6×3s）；②退出前发卡失败或旧版清单（无 `cardPlanned`）⇒ 补发终态卡（重试 6×3s）。补发/更正失败才交开机自扫如实标 invalid（不静默）。
- 全空闲立即重启同样在退出前写好终态卡；last-continue.json 增 `cardPlanned`、`restoreFailCount` 与 `resumedCardOk/Emit` 读数。
- 包描述同步新语义（三选一 + 断点续跑）。

## [0.3.0] - 2026-12-08

### 新增
- 三选项确认卡（计划 l 节定稿口径）：用户 `/graceful-restart` 触发后只出「优雅重启 · 待确认」卡，卡上三按钮 **取消 / 等待结束 / 立即重启**；文本降级路径 `/graceful-restart confirm`（等待结束）、`/graceful-restart force`（立即重启，另注册 `graceful-restart-force` 命令）、`/graceful-restart cancel`。
- **立即重启（请求边界闸门 + 断点续跑）**：`llm/stream` 钩子在模型请求真正发出前挂住（不调 next）；对「被拦子会话存在运行中且有在飞工具的祖先」（父等子/阻塞委派）宽限后打断该子树；后台 bash 作业（`ctx.jobs`）在进入停稳时打断并保留记录；其余会话正常 hold 在请求边界。收敛后 `subagents.drainDescendants` 让计划性子会话结算通知静默入父 inbox、按条删除非 completed 的计划性通知，再按会话 `agent.cancel(planned, keepInbox)` 干净取消、落 `plugin-data/graceful-restart/restart-journal.json`、逐受影响会话发「正在重启」卡后 appExit。
- **有序恢复**：开机消费 journal——父会话只静默 `resolveAgent`（不注入消息、不产生回合）；续跑消息只投给被中断会话（根直投、子会话经根 `subagents.sendMessage`）；子会话真正完成时由宿主完成通知自然唤醒父。恢复结果写 `last-continue.json` 并在卡面改为「已重启（N 个会话已续跑）」。
- 设置项 **断点续跑文案** `continuationText`（默认用户认可那句；清空保存=恢复默认；长度 1–2000）；续跑消息使用自有 `source.kind="restart-continuation"`（非用户气泡）。
- 客户端 **通知条专用文案（甲-2）**：注册 `conversation.chat.node` 的 `turn-trigger` keyed 覆盖层（priority −1），仅对自有续跑来源与子会话 agent-message 续跑文案显示「服务重启 · 断点续跑」，其它来源逐字复刻宿主渲染；槽不可用/注册失败时降级为默认「收到执行请求」（丙），配置卡与 console 如实显示降级原因。
- 模型工具 `graceful_restart` 新增可选 `mode`：默认 `immediate`（立即重启），`wait` 为等待结束；描述与调用前置（先问用户）不变。
- 确认超时策略（2026-12-08 用户裁决）：确认卡未选择时**超时自动取消**（绝不自动执行）；超时时长可配置（设置项 `timeoutMin`，默认 15 分钟、范围 1–120），卡上显示剩余有效时间，超时卡面如实标注按配置的分钟数取消。
- 设置卡新增续跑文案 textarea；`/graceful-restart` 输入提示与命令描述同步新口径。

### 变更
- 等待结束模式逐字复用现役「等全空闲 + 静默观察」逻辑，新增：等待结束也把后台 bash 作业计入忙（等其跑完）。
- 「正在重启」卡沿用现役 restart 家族同族同色，只增标题/说明/相位；未新增卡字段（title/subtitle/lines/statusNote/stats 均为已登记键）。
- `pickAnchorFromIndex` 与设置纯函数抽到 `lib/anchor.js` / `lib/settings.js`（供离线单测，行为不变）。

### 已知边界
- 子会话续跑经 `subagents.sendMessage` 投递时 source.kind 恒为 `agent-message`，专用文案按「正文等于当前续跑文案」识别；文案被普通 agent-message 原样复用时可能误显示。
- 被取消回合保留一条「已停止」（计划 j 已接受）；确认卡未选择时的超时策略仍待用户定（当前不自动执行、超时取消）。
- 本版为「待装机」：VM 场（0.2.2-rc.5 独立实例）端到端已验，生产安装与重启须逐次二次确认；发版另签。

## [0.2.12] - 2026-12-08

### 变更
- 设置界面样式统一 P1：页壳与设置卡改为共享内核标记段（page 28 条、settings 98 条），单一源 shared/ui 两 CSS 同步并门禁；布尔项改 role=switch、主按钮强调色实底、补聚焦态、半透明表面与全局透明度变量；功能与命令面不变。

## [0.2.11] - 2026-12-07

### 新增

- 独立命令 `graceful-restart-confirm`（任务 #389，用户选甲）：确认优雅重启排程，与既有的 `graceful-restart-cancel` 对称，命令面板（`/` 浮层）里会出现独立一行；`/graceful-restart confirm` 文本参数与横幅卡 [确认重启] 按钮继续可用，三条路径共用同一实现。原形态里 confirm 只是主命令参数，面板只列 graceful-restart 与 graceful-restart-cancel，缺横幅插件的用户找不到确认入口。

## [0.2.10] - 2026-12-07

### 修复

- 横幅可用性判定（任务 #391）：依赖提醒与降级气泡不再只看横幅插件是否安装（`__DSH_NOTICE_CLIENT_VER__`），改为消费横幅渲染器发布的 `window.__DSH_NOTICE_HEALTH__` 实际健康态——横幅装了但读通道坏（host-compat 端点丢失、store 缺 banner-kit、服务未起）时也走文字降级；健康态未知/旧渲染器无该面时保持旧行为不误报。设置卡新增「横幅插件不可用（原因）」分支（`data-cfg-dep-state="unavailable"`），缺失安装时文案与安装命令不变。

## [0.2.9] - 2026-12-06

### 变更

- 插件控件强调色统一（2026-12-06 夜间批）：开关、复选、选中 tab、主按钮统一使用本包自身强调色（浅/深双值 light-dark），勾选与未勾选在浅色与深色下均可辨；无功能变更。

## [0.2.8] - 2026-12-06

### 修改

- 依赖提醒改为单行小字（A 案）：琥珀加粗标题 + 一句影响 + 折叠的安装命令。
- 修复与 cost-ledger / balance / sessions-cost 共用样式标签 id `dsh-cfg-css` 的 CSS 注入冲突（改为本包唯一 id）。

## [0.2.7] - 2026-12-05

### 修改

- **单装不静默（缺横幅卡片插件时）**：未安装 `@ericality/dsh-notice-banner` 时，本插件设置卡顶部显示一行依赖告警并附安装命令；不再出现「功能看起来好好的、其实卡片一张都没出」的静默失效。
- **文本二次确认（降级）**：缺横幅插件时卡片按钮不存在，`/graceful-restart` 改为文本确认 —— `/graceful-restart confirm` 确认、`/graceful-restart cancel` 取消；命令返回文案与命令描述同步改写（装了横幅时按钮仍可用，两条路并存）。

## [0.2.6] - 2026-12-01

### 修改

- 依赖声明改为自动安装：自有共享库从 peerDependencies 移入 dependencies（安装本包时自动带齐；缺可选配套按降级处理，不再出现缺库或空列表）。

## [0.2.5] - 2026-11-29

### 新增

- 在插件页的宿主适配层登记自身状态，并补充宿主能力声明。

### 修改

- 宿主兼容基线改为 0.2.2 起（不再声明 0.1.2-rc.1 线）。
- 适配口径与共享底座一致，模型工具触发说明同步更新。

## [0.2.4] - 2026-11-29

### 修改

- 与共享底座的依赖声明改为 peer 范围，避免重复安装共享库。

## [0.2.3] - 2026-11-28

### 修改

- 插件图标与强调色改为家族配色（紫色），随浅色与深色主题自动切换。

## [0.2.2] - 2026-11-27

### 新增

- 插件页新增「优雅重启」入口与统一页壳；入口开关默认关闭，关闭时收进「更多」菜单。

### 修改

- 页头说明与入口位置的文案同步更新。

## [0.2.0 至 0.2.1] - 2026-11-27

### 新增

- 插件页配置卡：可设置静默窗口、等待超时与是否允许模型工具触发。

### 修改

- 配置保存后下一次排程即生效，已在排程中的重启不被取消。

以上版本为连续补丁，逐版记录未留存。

## [0.1.13] - 2026-11-27

记录未留存。

## [0.1.12] - 2026-11-24

### 修改

- 补充插件图标资源并纳入安装包文件列表。

## 早期版本

- 0.1.0 至 0.1.11：初版与早期迭代，逐版记录未留存；0.1.0 为首个发布版本（2026-09-07），0.1.11 于 2026-11-24 发布。已知功能：命令排程、二次确认、静默观察与取消命令。
