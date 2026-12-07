# @ericality/dsh-graceful-restart

Schedules a graceful host restart that waits for all sessions and teammates to go idle.

优雅重启：排程一次重启，等所有会话与子 agent 空闲、经二次确认并静默观察后自然退出，不打断进行中的回合。

直接结束进程会打断正在运行的回合并产生中断记录。本包把重启改成排队执行：先登记排程，空闲后弹出确认卡，确认后再观察一段无活动的时间才退出；期间任何新活动都会重置倒计时。整套流程零 token，不占用模型回合。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-graceful-restart@0.2.12
```

依赖自动安装：`@ericality/dsh-host-compat` 与 `@ericality/dsh-banner-kit` 随本包安装自动带入；profile 顶层若已装会复用，保持单实例；横幅卡片由 @ericality/dsh-notice-banner 渲染。

## 功能

- 命令排程：/graceful-restart [原因] 登记重启，所有会话空闲后弹出确认卡。
- 二次确认：确认卡提供确认与取消按钮；也可执行 /graceful-restart-confirm 确认、/graceful-restart-cancel 取消排程（/graceful-restart confirm 与 /graceful-restart cancel 文本参数同效）。
- 静默观察：确认后观察一段无活动时间，期间有新消息或新任务会重置倒计时。
- 超时取消：排程后长时间未确认会自动取消，不会一直挂着。
- 模型工具：graceful_restart 工具供 agent 调用，调用前必须先询问用户。
- 状态卡：重启卡随状态原地更新，显示排程中、待确认、观察中与退出中等阶段。
- 跨重启识别：启动后把上次未完成的卡片标记为失效，避免僵尸卡片误导。
- 入口开关：左栏「优雅重启」入口开关默认关闭，打开后左栏显示入口，关闭时收进「更多」菜单。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| quietWindowSec | 10 | 所有会话空闲后连续静默多少秒才退出（3 到 120） |
| timeoutMin | 15 | 排程后多久未确认自动取消（1 到 120 分钟） |
| allowAgentTrigger | true | 关闭后模型工具不能发起重启，用户命令仍可用 |
| 左栏入口 | 关闭 | 打开后左栏显示「优雅重启」；关闭时收进「更多」菜单 |

保存后下一次排程即按新配置执行，不需要重启；已在排程中的重启不会因改配置被取消。

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat 与 @ericality/dsh-banner-kit，均随装自动带入（profile 顶层复用单实例）。
- 被依赖：无。
- 可选协同：配合 @ericality/dsh-notice-banner 显示重启卡并原地更新状态。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
