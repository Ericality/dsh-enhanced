# 依赖关系与发布顺序

本文记录 dsh-enhanced 仓库全部 19 个包的依赖关系、发布层序与单实例约束。事实来源为各包 `package.json`（2026-12-01 现读）；与代码不一致时以代码为准并提 issue 修正本文。

## 1 快速结论

- 19 个包构成有向无环图，没有循环依赖。
- 共享底座 `dsh-host-compat` 与五个共享库 `dsh-banner-kit`、`dsh-cost-pricing`、`dsh-cost-tier`、`dsh-cost-tree`、`dsh-reconcile` 必须由 profile 顶层提供唯一实例，插件不得各自嵌套副本。
- 依赖声明分两种：`dsh-host-compat`、`dsh-banner-kit`、`dsh-cost-pricing`、`dsh-cost-tier` 写成 `peerDependencies` 范围；`dsh-cost-tree`、`dsh-reconcile` 写成 `dependencies`，精确版本与仓库现版一致。
- 发布必须自底向上：先纯库、再共享底座、再依赖库、再独立插件、最后费用与通知家族。

## 2 发布层序

| 层 | 包 | 说明 |
|---|---|---|
| l1 | `dsh-cost-tier`、`dsh-cost-tree`、`dsh-reconcile` | 纯库底座，无发布依赖 |
| l2 | `dsh-host-compat` | 可安装插件共享底座，全部插件依赖 |
| l3 | `dsh-cost-pricing`、`dsh-banner-kit` | 依赖 l1 与 l2 的库 |
| l4 | `dsh-notice-banner`、`dsh-bg-image`、`dsh-quick-insert`、`dsh-pwa`、`dsh-mesh-panel`、`dsh-fileserve` | 依赖 l2 与 l3 的独立插件 |
| l5 | `dsh-sessions-cost`、`dsh-cost-ledger`、`dsh-cost-guard`、`dsh-balance`、`dsh-notify`、`dsh-graceful-restart`、`dsh-taskqueue` | 费用、通知与任务队列家族 |

层内顺序即依赖序；上一层全部发布成功后再发下一层。

## 3 包间依赖明细

可安装插件：

| 包 | dependencies | peerDependencies（自有包） |
|---|---|---|
| `dsh-balance` | `dsh-cost-tree@0.1.2`、`dsh-reconcile@0.1.2` | `dsh-host-compat`、`dsh-banner-kit`、`dsh-cost-pricing` |
| `dsh-cost-guard` | `dsh-cost-tree@0.1.2`、`dsh-reconcile@0.1.2` | `dsh-host-compat`、`dsh-banner-kit`、`dsh-cost-pricing` |
| `dsh-cost-ledger` | `dsh-cost-tree@0.1.2`、`dsh-reconcile@0.1.2` | `dsh-host-compat`、`dsh-banner-kit`、`dsh-cost-pricing` |
| `dsh-sessions-cost` | `dsh-cost-tree@0.1.2` | `dsh-host-compat`、`dsh-banner-kit`、`dsh-cost-pricing` |
| `dsh-notify` | `dsh-reconcile@0.1.2` | `dsh-host-compat`、`dsh-banner-kit` |
| `dsh-notice-banner` | 无 | `dsh-host-compat`、`dsh-banner-kit` |
| `dsh-graceful-restart` | 无 | `dsh-host-compat`、`dsh-banner-kit` |
| `dsh-bg-image` | 无 | `dsh-host-compat` |
| `dsh-pwa` | 无 | `dsh-host-compat` |
| `dsh-quick-insert` | 无 | `dsh-host-compat` |
| `dsh-mesh-panel` | 无 | `dsh-host-compat` |
| `dsh-fileserve` | 无 | `dsh-host-compat` |
| `dsh-taskqueue` | 无 | `dsh-host-compat`、`dsh-banner-kit`、`dsh-cost-tier` |
| `dsh-host-compat` | 无 | 无 |

共享库：

| 包 | dependencies | peerDependencies（自有包） |
|---|---|---|
| `dsh-banner-kit` | 无 | `dsh-host-compat` |
| `dsh-cost-pricing` | 无 | `dsh-cost-tier` |
| `dsh-cost-tier` | 无 | 无 |
| `dsh-cost-tree` | 无 | 无 |
| `dsh-reconcile` | 无 | 无 |

宿主包与第三方依赖写在 `peerDependencies`（`@deepseek-ai/dsh`、`@deepseek-ai/cordis`、`@deepseek-ai/schemastery`、`@deepseek-ai/dsh-tools`、`react` 等），由宿主的 profile 顶层提供，不由本仓库转发安装。

## 4 依赖图

```text
l1 纯库：dsh-cost-tier、dsh-cost-tree、dsh-reconcile
l2 共享底座：dsh-host-compat（全部可安装插件的 peer）
l3 依赖库：dsh-cost-pricing（peer 依赖 l1 的 dsh-cost-tier）、dsh-banner-kit（peer 依赖 l2）
l4 独立插件：dsh-notice-banner、dsh-bg-image、dsh-quick-insert、dsh-pwa、dsh-mesh-panel、dsh-fileserve
l5 费用、通知与任务队列家族：dsh-sessions-cost、dsh-cost-ledger、dsh-cost-guard、dsh-balance、dsh-notify、dsh-graceful-restart、dsh-taskqueue

横幅发送插件：dsh-balance / dsh-cost-guard / dsh-cost-ledger / dsh-sessions-cost / dsh-notify / dsh-taskqueue
横幅渲染器：dsh-notice-banner
对账与树聚合：dsh-reconcile / dsh-cost-tree（被费用类插件直接依赖）
```

## 5 单实例与安装约束

- `dsh-host-compat` 全树只能有一份，由 profile 顶层安装；插件通过 `peerDependencies` 范围引用。
- 共享库不随插件自动安装，需与插件一同在 profile 顶层显式安装并提供单实例；装后用依赖一致性检查确认无嵌套副本。
- 禁止用包管理器的 overrides 长期钉住本仓库包版本；过渡期 override 必须与顶层直接依赖同源同版本，收口即删。
- 装齐后校验：包声明版本与实装版本一致、`host-compat` 与共享库全局唯一、peer 范围可被顶层实装满足。
- 缺少 peer 时插件应降级上报而不是崩溃；降级状态可在插件页查看。

## 6 运行期协同（非包依赖）

以下关系属于功能协同，不构成包依赖；缺一方时功能降级而不是崩溃：

- 横幅生态：发送方发事件、`dsh-notice-banner` 渲染、`dsh-banner-kit` 提供共享实现；缺少渲染器时命令与推送仍可用，只是不显示横幅。
- 设置入口：各插件配置卡由宿主插件详情页承载，本仓库包之间不存在承载配置卡的依赖关系。
- 任务队列与命令插件：`dsh-taskqueue` 注册 `session_rename` 工具。
- 多端互联、壁纸、PWA、文件服务互不依赖，可单独安装。
