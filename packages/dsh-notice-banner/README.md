# @ericality/dsh-notice-banner
> 2026-12-28（v0.14.0）：适配 dsh 0.4；左栏插件页配置项已下线（配置统一在左栏插件页）；含 0.4 事件快照/行规则与 117 `defaultCollapsed` 渲染契约。

Renders cost, queue, notification and ledger events as foldable banner cards inside conversations.

通知横幅：把费用、队列、通知、账本、重启与错误等事件渲染成可折叠的会话横幅卡。

其他插件把要展示的结果写成会话事件，本包负责注册事件类型并在会话中按家族配色渲染成卡片；卡片折叠后只保留一行关键事实，展开可看明细与交互面板。横幅事件不进入模型上下文、不消耗 token，适合在自然对话中补充状态信息。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-notice-banner@0.13.0
```

依赖自动安装：`@ericality/dsh-host-compat` 与 `@ericality/dsh-banner-kit` 随本包安装自动带入；profile 顶层若已装会复用，保持单实例。

## 功能

- 横幅卡：回合结束后在会话中显示受主题配色的横幅卡，折叠为一行摘要，展开看明细。
- 多家族渲染：费用提醒、任务完成、队列入队、余额、会话账本、多会话费用、优雅重启、适配状态与错误各有配色与版式。
- 交互面板：队列卡可在卡内刷新与切换列表；账本卡可展开委托树与账本历史。
- 自动补滚：新卡落地后被输入框或快捷条遮挡时，自动补滚到完整可见处，用户上翻时不抢滚动。
- 历史横幅：早期横幅以只读方式归档，可在卡片详情中回看。
- 折叠回合保留：可在设置中让队列、重启与错误卡在回合折叠后仍然显示。
- 适配状态卡：共享底座判定整层降级时显示状态卡，列出受影响插件。
- 置顶表面（0.13.0，方案 B）：`restart` 与 `graceful-install` 两类重要指令卡显示在会话顶部（标题栏下方、对齐聊天列、按卡高留白），不随会话流/折叠/滚动移动；终态立即隐藏并保留历史，`error`（退出失败）作为终态例外保留显示直到手动重启/刷新。旧服务端/旧客户端自动回落会话流旧形态。
- 类型注册表消费（0.13.0）：色板/徽章/图标/渲染器来自 `dsh-banner-kit` 类型注册表（`want.types` 下发）；`install` 卡为 `restart` 家族的 kind 变体（`family:"restart"`，仅「优雅安装」徽章与 `InstallPanel` 渲染器不同，与 restart 同色同图标）。
- 入口开关：左栏插件页与左栏「横幅卡片渲染」入口，入口开关默认关闭，关闭时收进「更多」菜单。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| foldKeep | false | 回合折叠后仍显示队列、重启与错误卡 |
| 左栏入口 | 关闭 | 打开后左栏显示「横幅卡片渲染」，关闭时收进「更多」菜单 |

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat 与 @ericality/dsh-banner-kit，均随装自动带入（profile 顶层复用单实例）。
- 被依赖：费用、队列、通知、重启与适配状态等插件写入的横幅事件由本包渲染。
- 可选协同：与 @ericality/dsh-notify 配合时，通知摘要可写入会话横幅（默认关闭）。

## 兼容性

- DSH 宿主：^0.2.2-rc.1。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
