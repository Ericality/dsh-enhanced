# dsh-enhanced

Plugins and shared libraries for DeepSeek Harness (dsh): cost visibility, gentle restarts, notifications and plugin pages.

一套面向 DeepSeek Harness（dsh）的自研插件集合：费用可见、重启不慌、通知到位、插件页统一配置入口。全部包以 MIT 许可发布；安装后在插件页或设置页配置，数据默认保存在宿主数据目录，重启后仍在。

## 安装

先安装共享底座 `@ericality/dsh-host-compat`，再把目标插件及其共享库一并装进同一个 profile。全部可安装插件都把它声明为 peer 依赖，profile 顶层必须提供唯一一份：

```sh
dsh plugin --profile web add @ericality/dsh-host-compat@0.1.10
dsh plugin --profile web add @ericality/dsh-banner-kit@0.1.1
dsh plugin --profile web add @ericality/dsh-cost-pricing@0.1.2
dsh plugin --profile web add @ericality/dsh-cost-ledger@0.6.4
```

共享库不随插件自动安装，需像插件一样在 profile 顶层显式安装并保持单实例；每个包需要哪些共享库见其 README 安装节。装完重启 dsh web 或在插件管理页按提示重载；客户端插件需强刷页面后生效。完整发布顺序、依赖关系与单实例约束见 [DEPENDENCIES.md](DEPENDENCIES.md)。

## 可安装插件

| 包 | 主要功能 | 版本 |
|---|---|---|
| `@ericality/dsh-balance` | 余额与费用看板：`/balance`、`/balance-detail` 与 `/cost` | 0.2.5 |
| `@ericality/dsh-bg-image` | 页面壁纸：每日 Bing、文件夹随机与自定义图片 | 8.0.14 |
| `@ericality/dsh-cost-guard` | 回合结束费用提醒：双阈值、未来回合预测与子 agent 树累计 | 0.3.5 |
| `@ericality/dsh-cost-ledger` | 会话账本：回合结束自动记账，可折叠明细卡与峰谷分段计价 | 0.6.4 |
| `@ericality/dsh-fileserve` | 只读工作区文件服务与免登录公开区 | 0.7.1 |
| `@ericality/dsh-graceful-restart` | 优雅重启：等全部会话空闲后自然退出，不打断回合 | 0.2.5 |
| `@ericality/dsh-host-compat` | 插件共享底座：宿主能力探测、三态降级与 seam 中间件 | 0.1.10 |
| `@ericality/dsh-mesh-panel` | 多端互联：配对后只读查看对端会话 | 0.5.18 |
| `@ericality/dsh-notice-banner` | 把费用、队列、通知、账本等事件渲染成会话横幅卡 | 0.11.60 |
| `@ericality/dsh-notify` | 通知中枢：Bark 多设备与群晖 Chat 推送，模板与逐类型路由 | 0.11.7 |
| `@ericality/dsh-pwa` | 移动端主屏安装：图标、独立窗口与 PWA 清单 | 0.3.5 |
| `@ericality/dsh-quick-insert` | 输入框上方的快捷插入按钮行 | 0.1.10 |
| `@ericality/dsh-sessions-cost` | 多会话费用统计：按时间窗口统计并分峰谷计价 | 0.3.5 |
| `@ericality/dsh-taskqueue` | 低谷时段任务队列：错峰入队、定时与重启后续派 | 0.14.6 |

## 共享库

共享库不注册插件、不含客户端 bundle，由消费方在 profile 顶层安装并提供单实例。

| 包 | 用途 | 版本 |
|---|---|---|
| `@ericality/dsh-banner-kit` | 横幅事件注册与发送助手 | 0.1.1 |
| `@ericality/dsh-cost-pricing` | 官方定价解析、价格缓存与费用计算 | 0.1.2 |
| `@ericality/dsh-cost-tier` | 高峰与低谷时段判定、节假日表 | 0.1.1 |
| `@ericality/dsh-cost-tree` | 按会话血缘汇总子 agent 用量与费用 | 0.1.2 |
| `@ericality/dsh-reconcile` | 把回合结束变成可重放的对账记录 | 0.1.2 |

## 插件市场索引（Discover）

本仓公开发布一个插件市场索引，格式为 format 1，列出 14 个可安装 bundle（5 个纯库不列）：

    https://ericality.github.io/dsh-enhanced/market/index.json

添加步骤：

1. 打开侧栏的「插件」页。
2. 在「实验性插件」下启用「自定义插件索引」（对应 `@deepseek-ai/dsh-experimental-plugin-market-bundle`）；未启用时插件页没有「发现」标签。
3. 切到「发现」标签，点「添加索引源」，把上面的索引 URL 粘进去并保存。
4. 之后即可在「发现」里浏览并安装。

维护者：索引由脚本生成，改了包版本或图标后重跑一次即可（无第三方依赖，需能访问 registry.npmjs.org）：

```sh
node scripts/gen-market-index.mjs
```

脚本读 `packages/*/package.json`、`locale/en.json` 与 `locale/zh.json`，以及 npm registry 的 `time` 字段；图标内联为 data URI，位图超 32 KiB 会按整数倍降采样重编码，脚本不含生成时间、重复运行字节一致。

## 依赖关系

- `dsh-host-compat` 是全部插件的共享底座，必须全局唯一。
- 横幅生态由发送方与渲染器组成：`dsh-balance`、`dsh-cost-guard`、`dsh-cost-ledger`、`dsh-sessions-cost`、`dsh-notify`、`dsh-taskqueue` 发出横幅事件，`dsh-notice-banner` 负责渲染；`dsh-banner-kit` 是两侧共用的实现库，缺少渲染器时命令与推送仍可用，只是不显示横幅。
- 计价与统计类插件共用 `dsh-cost-pricing`、`dsh-cost-tier`、`dsh-cost-tree`、`dsh-reconcile` 四个库。
- 包与包之间构成有向无环图，没有循环依赖；完整清单、发布层序与单实例要求见 [DEPENDENCIES.md](DEPENDENCIES.md)。

## 文档与许可

- 每个包有独立 README（安装、功能、配置、兼容性）与 CHANGELOG（版本更新日志）。
- 全部包使用 MIT 许可，见各包 `LICENSE`；文档以中文为主，README 首段附英文摘要。
