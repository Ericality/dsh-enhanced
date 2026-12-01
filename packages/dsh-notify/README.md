# @ericality/dsh-notify

A notification hub that pushes DSH events to Bark devices and Synology Chat with per-type routing and custom templates.

通知中枢：把回合结束、提问、中断、登录、费用与队列等事件推送到 Bark 多设备与群晖 Chat，支持逐类型路由、每渠道参数与自定义模板。

通知页负责设备、路由与模板管理，插件页配置卡只放非敏感的默认值；推送内容可按设备选择默认、简洁、自定义或关闭四态，关闭后模板写什么就发什么。模板预览与实际发送使用同一套渲染与示例内容，做到所见即所得。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-notify@0.11.7
```

本包以 peer 方式依赖共享底座与横幅工具库，profile 顶层需显式安装并保持单实例：先安装 @ericality/dsh-host-compat 与 @ericality/dsh-banner-kit，再安装本包。重启后补推所需的对账库作为普通依赖随包安装，无需单独处理。

## 功能

- 多渠道推送：Bark 多台设备与群晖 Chat 入站 webhook 并行，逐台启用并支持单台测试推送。
- 逐类型路由：每条通知类型可单独选择渠道；团队智能体完成类型默认不推送，可在通知页单独开启。
- 模板库：按渠道内置两条模板，可新增与编辑，内置模板可改不可删；设备可选用模板或走渠道默认。
- 占位符说明：每个占位符标注映射到通知的哪一部分，并给出具体例子；预览与测试推送使用同一套示例内容。
- 设备载荷四态：默认、简洁、自定义与关闭；关闭后不插入分隔符、内容段与标题行。
- 预览即发送：预览与实际发送同源渲染，展示最终标题与分页、渠道差异与模板警告。
- 通知页与状态页签：左栏通知页管理设备、路由与模板；状态页签只读展示设备健康、路由摘要与配置元信息。
- 短回合过滤与补推：可设置最短回合时长跳过短回合；重启后补推被中断的回合。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| barkKeys | 空 | Bark 设备 key 列表；在通知页添加与管理，不在配置页明文展示 |
| synologyWebhookUrl | 空 | 群晖 Chat 入站 webhook；在通知页填写 |
| minTurnMs | 60000 | 短于该时长的回合不推送（毫秒，0 表示不设门槛） |
| 设备载荷 | 默认 | 逐设备四态：默认、简洁、自定义、关闭 |
| Bark 超时 / 重试 / 并发 | 20000 ms / 1 / 2 | 通知页高级参数 |
| 群晖超时 / 重试 / 并发 | 10000 ms / 0 / 1 | 通知页高级参数 |
| 横幅摘要 | 关闭 | 把通知摘要同时写入会话横幅 |
| 左栏入口 | 显示 | 打开后左栏显示「通知」；关闭时收进「更多」菜单 |

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat 与 @ericality/dsh-banner-kit，均以 peer 方式引用；@ericality/dsh-reconcile 作为普通依赖用于重启后补推。
- 被依赖：无。
- 可选协同：与 @ericality/dsh-notice-banner 配合写入横幅摘要；与登录防护插件配合推送登录一次性码。

## 兼容性

- DSH 宿主：>=0.2.2-rc.1 <0.3.0。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
