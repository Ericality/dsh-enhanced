# @ericality/dsh-taskqueue

Task queue for DSH: park non-urgent prompts and let them auto-dispatch during off-peak windows, at a scheduled time, or after a host restart.

DSH 宿主插件的任务队列：把不急的提示词先存进队列，等到低谷时段、指定时间或宿主重启后自动派发。

适合希望把大任务放到低价时段执行、又不想一直盯着会话的使用者。队列面板、错峰出行模式与高峰暂停闸门都在浏览器内完成，操作不占模型 token。派发消息的开头与结尾可自定义，支持任务编号与任务内容占位符。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-taskqueue@0.14.6
```

前置：profile 顶层需已提供 `@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit` 与 `@ericality/dsh-cost-tier`（单实例）；横幅卡片由 `@ericality/dsh-notice-banner` 渲染。本包是单包 bundle，包内自带插件补丁文件，安装后在插件页启用，插件页在 bundle 详情页渲染。安装或升级后若宿主提示需要重载，请按提示重载一次。

## 功能

- 三种触发时机：低谷时段（动态解析官方定价页，解析失败回退内置窗口）、`--at` 指定时间（北京时区）、`--on restart` 宿主重启后（每次重启尝试一次，失败保持排队）。
- 斜杠命令与模型工具：`/queue add`、`list`、`cancel`、`edit`、`run-now`、`target`，模型侧可用 `queue_add` 工具入队。
- 入队即绑会话：任务绑定入队时的会话，新会话入队会自动转正并设置可读标题。
- 错峰出行模式：高峰时段的消息自动入队而不直达模型，支持本会话豁免立即发送。
- 高峰暂停闸门：正在执行的回合在步骤边界暂停，等待期不消耗 token，低谷到达后自动继续。
- 队列面板：浏览器内直接查看、编辑、取消或立即派发，操作不经过模型回合。
- 派发文案可配置：开头与结尾支持任务编号与任务内容占位符，保存后下次派发生效。

## 配置

设置 > 本地插件 > 「任务队列」卡：

| 键 | 默认值 | 说明 |
|---|---|---|
| 错峰出行模式 | 关 | 开启后高峰时段的消息自动入队。 |
| 高峰自动暂停 | 开 | 高峰时段把正在执行的回合暂停到下一步之前，低谷自动继续。 |
| 本会话豁免 | 关 | 仅对本会话生效，开启后高峰时段不再入队。 |
| 派发消息开头 | `[任务队列] 【自动调度任务 #{id}】 {content}` | 派发消息开头，不允许为空；`{content}` 必须出现在开头或结尾至少一处。 |
| 派发消息结尾 | 一段固定提示文案 | 提示 agent 在首次回答时重命名本会话标题；可留空，留空表示不追加。 |
| 左栏入口 | 关闭 | 打开后左栏显示「任务队列」；关闭时收进「更多」菜单 |

队列状态、错峰模式状态与派发文案保存在宿主数据目录下的插件数据目录中，路径由 `DSH_HOME` 派生。

## 与其他插件的关系

- 依赖：`@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit`、`@ericality/dsh-cost-tier`；宿主侧另有 `@deepseek-ai/dsh-tools` 与 `@deepseek-ai/dsh-llm`。
- 被依赖：无。
- 可选协同：`@ericality/dsh-notice-banner` 渲染队列横幅；未安装时队列功能照常，只是少一种展示方式。

## 兼容性

- DSH 宿主版本：`^0.2.2-rc.1`。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- `@ericality/dsh-banner-kit`：`>=0.1.0 <0.2.0`；`@ericality/dsh-cost-tier`：`>=0.1.0 <0.2.0`。
- Node.js：`>=24.9.0`。
- 客户端 bundle：包含，仅 Web 平台；`react` 为可选 peer。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
