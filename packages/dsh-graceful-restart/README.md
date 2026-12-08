# @ericality/dsh-graceful-restart

Schedules a graceful host restart that waits for all sessions and teammates to go idle.

优雅重启：排程一次重启，确认卡上三选一（取消／等待结束／立即重启）——「等待结束」等所有会话与子 agent 空闲后静默观察再自然退出、不打断进行中的回合；「立即重启」把所有会话停在请求边界（打断活跃的阻塞等待与后台 bash 作业并保留状态），重启后按清单有序恢复、从断点续跑。

直接结束进程会打断正在运行的回合并产生中断记录。本包把重启改成排队执行：先登记排程，空闲后弹出确认卡，确认后再观察一段无活动的时间才退出；期间任何新活动都会重置倒计时。整套流程零 token，不占用模型回合。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-graceful-restart@0.3.0
```

依赖自动安装：`@ericality/dsh-host-compat` 与 `@ericality/dsh-banner-kit` 随本包安装自动带入；profile 顶层若已装会复用，保持单实例；横幅卡片由 @ericality/dsh-notice-banner 渲染。

## 功能

- 命令排程：/graceful-restart [原因] 登记重启并弹出三选项确认卡。
- 三选项确认：卡上「取消／等待结束／立即重启」均可真点；没装横幅插件时文本等价：/graceful-restart confirm（等待结束）、/graceful-restart force（立即重启）、/graceful-restart cancel（取消）；另注册 graceful-restart-confirm / graceful-restart-force / graceful-restart-cancel 三个独立命令。
- 等待结束：复用现役等全空闲 + 静默观察逻辑（等待期间也可取消），不打断回合、不产生续跑通知。
- 立即重启：新请求停在请求边界；活跃的阻塞等待（如父会话在工具内等子会话）与后台 bash 作业被打断并保留状态；随后退出重启。重启后父会话静默加载、子会话经根会话续跑，子真正完成后由完成通知自然唤醒父；被中断会话的历史里是一条「已停止」+ 一条非用户气泡的续跑通知（source.kind=restart-continuation）。
- 续跑文案：设置页可改（默认「服务已按计划重启，请从当前进度继续；先核对已完成步骤，不要重复有副作用的操作。」，清空保存恢复默认）。
- 通知条专用文案：客户端覆盖 turn-trigger 渲染，重启续跑消息显示「服务重启 · 断点续跑」；插件未适配/槽不可用时如实降级为默认「收到执行请求」并在配置卡与日志注明。
- 静默观察（等待结束模式）：进入观察后一段无活动时间，期间有新消息或新任务会重置倒计时。
- 超时自动取消：确认卡在配置的时长内未选择会自动取消，不会一直挂着，也绝不会自动执行；超时时长可配置（设置项「确认/等待超时」，默认 15 分钟，范围 1–120），卡上显示剩余有效时间。
- 模型工具：graceful_restart 工具供 agent 调用（默认立即重启，可选 mode=wait 等待结束），调用前必须先询问用户；调用即视为已确认。
- 状态卡：重启卡随状态原地更新，显示排程中、待确认、观察中与退出中等阶段。
- 跨重启识别：启动后把上次未完成的卡片标记为失效，避免僵尸卡片误导。
- 入口开关：左栏「优雅重启」入口开关默认关闭，打开后左栏显示入口，关闭时收进「更多」菜单。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| quietWindowSec | 10 | 所有会话空闲后连续静默多少秒才退出（3 到 120） |
| timeoutMin | 15 | 确认卡未选择（或等待结束超时）多久自动取消；不会自动执行（1 到 120 分钟，可配） |
| allowAgentTrigger | true | 关闭后模型工具不能发起重启，用户命令仍可用 |
| continuationText | 用户认可那句（见上） | 断点续跑文案，1 到 2000 字；清空保存恢复默认 |
| 左栏入口 | 关闭 | 打开后左栏显示「优雅重启」；关闭时收进「更多」菜单 |

保存后下一次排程即按新配置执行，不需要重启；已在排程中的重启不会因改配置被取消。

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat 与 @ericality/dsh-banner-kit，均随装自动带入（profile 顶层复用单实例）。
- 被依赖：无。
- 可选协同：配合 @ericality/dsh-notice-banner（>=0.11.83）显示重启卡、三选项面板与恢复结果并原地更新状态。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
