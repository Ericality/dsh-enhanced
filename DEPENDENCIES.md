# 依赖关系与发布顺序

本文记录 dsh-enhanced 仓库 26 个在维护包（21 个公开包 + 5 个私有包）的依赖关系、发布层序与单实例约束。事实来源为各包 `package.json`（2026-12-28 现读）；与代码不一致时以代码为准并提 issue 修正本文。

## 1 快速结论

- 26 个包构成有向无环图，没有循环依赖。
- 依赖声明分两种：自有共享库与运行期第三方依赖写在 `dependencies`（范围，安装插件时自动带入，单包安装即可用）；宿主包写在 `peerDependencies`（由 dsh 安装体解析，不转发安装）。
- 共享库保持单实例：安装时若 profile 顶层已装同一共享库，包管理器复用顶层实装、不再嵌套副本；装后用依赖一致性脚本确认全树唯一。
- 发布必须自底向上：先纯库、再共享底座、再依赖库、再独立插件、最后费用与通知家族。

## 2 发布层序

| 层 | 包 | 说明 |
|---|---|---|
| l1 | `dsh-cost-tier`、`dsh-cost-tree`、`dsh-reconcile`、`dsh-sqlite-store` | 纯库底座，无发布依赖（`dsh-sqlite-store` 为 SQLite 存储 helper） |
| l2 | `dsh-host-compat` | 可安装插件共享底座，全部插件依赖 |
| l3 | `dsh-cost-pricing`、`dsh-banner-kit` | 依赖 l1 与 l2 的库 |
| l4 | `dsh-notice-banner`、`dsh-bg-image`、`dsh-quick-insert`、`dsh-pwa`、`dsh-mesh-panel`、`dsh-fileserve`、`dsh-preset-studio` | 依赖 l2 与 l3 的独立插件 |
| l5 | `dsh-sessions-cost`、`dsh-cost-ledger`、`dsh-cost-guard`、`dsh-balance`、`dsh-notify`、`dsh-graceful-restart`、`dsh-taskqueue` | 费用、通知与任务队列家族 |

层内顺序即依赖序；上一层全部发布成功后再发下一层。私有包与废弃包不进入上述五层，见第 6 节。

## 3 包间依赖明细

可安装插件（`dependencies` 均在安装时自动带入）：

| 包 | 自动安装的 `@ericality` 依赖 |
|---|---|
| `dsh-balance` | `banner-kit`、`cost-pricing`、`cost-tree`、`host-compat`、`reconcile` |
| `dsh-cost-guard` | `banner-kit`、`cost-pricing`、`cost-tree`、`host-compat`、`reconcile` |
| `dsh-cost-ledger` | `banner-kit`、`cost-pricing`、`cost-tree`、`host-compat`、`reconcile`、`sqlite-store` |
| `dsh-sessions-cost` | `banner-kit`、`cost-pricing`、`cost-tree`、`host-compat` |
| `dsh-notify` | `banner-kit`、`host-compat`、`reconcile` |
| `dsh-notice-banner` | `banner-kit`、`host-compat` |
| `dsh-graceful-restart` | `banner-kit`、`host-compat` |
| `dsh-taskqueue` | `banner-kit`、`cost-tier`、`host-compat`、`sqlite-store` |
| `dsh-bg-image` | `host-compat` |
| `dsh-pwa` | `host-compat` |
| `dsh-quick-insert` | `host-compat` |
| `dsh-mesh-panel` | `host-compat` |
| `dsh-fileserve` | `host-compat` |
| `dsh-preset-studio` | `host-compat` |
| `dsh-host-compat` | `sqlite-store` |

共享库：

| 包 | 自动安装的 `@ericality` 依赖 |
|---|---|
| `dsh-banner-kit` | `host-compat` |
| `dsh-cost-pricing` | `cost-tier` |
| `dsh-cost-tier` | 无 |
| `dsh-cost-tree` | 无 |
| `dsh-reconcile` | 无 |
| `dsh-sqlite-store` | 无（宿主 peer：`@deepseek-ai/cordis` 等，由宿主解析） |

私有与废弃包：

| 包 | 状态 | 自动安装的 `@ericality` 依赖 |
|---|---|---|
| `dsh-auth-mfa` | 私有分发 | `host-compat` |
| `dsh-drive-sync` | 私有分发 | `host-compat` |
| `dsh-guard` | 私有分发 | `host-compat`、`sqlite-store` |
| `dsh-line-guard` | 私有分发 | `host-compat`、`sqlite-store` |
| `dsh-memory-curator` | 私有分发 | `host-compat` |
| `dsh-finish` | 已废弃 | 无 |
| `dsh-handoff` | 已废弃 | 无 |

宿主包与第三方依赖写在 `peerDependencies`（`@deepseek-ai/dsh`、`@deepseek-ai/cordis`、`@deepseek-ai/schemastery`、`@deepseek-ai/dsh-tools`、`react` 等），由宿主的 profile 顶层提供，不由本仓库转发安装。

## 4 依赖图

```text
l1 纯库：dsh-cost-tier、dsh-cost-tree、dsh-reconcile、dsh-sqlite-store
l2 共享底座：dsh-host-compat（全部可安装插件依赖）
l3 依赖库：dsh-cost-pricing（依赖 l1 的 dsh-cost-tier）、dsh-banner-kit（依赖 l2）
l4 独立插件：dsh-notice-banner、dsh-bg-image、dsh-quick-insert、dsh-pwa、dsh-mesh-panel、dsh-fileserve、dsh-preset-studio
l5 费用、通知与任务队列家族：dsh-sessions-cost、dsh-cost-ledger、dsh-cost-guard、dsh-balance、dsh-notify、dsh-graceful-restart、dsh-taskqueue

横幅发送插件：dsh-balance / dsh-cost-guard / dsh-cost-ledger / dsh-sessions-cost / dsh-notify / dsh-taskqueue
横幅渲染器：dsh-notice-banner
对账与树聚合：dsh-reconcile / dsh-cost-tree（被费用类插件直接依赖）
```

## 5 单实例与安装约束

- 依赖自动安装：装任一插件即可得到它运行所需的全部自有共享库；不需要先手动预装。
- 单实例：`dsh-host-compat` 与全部共享库在 node_modules 全树只能有一份；profile 顶层已装同一共享库时，包管理器复用顶层实装，不产生嵌套副本。
- 装后校验：包声明版本与实装版本一致、共享库全局唯一、无嵌套副本（`node scripts/plugin-deps-consistency` 口径见插件部署手册）。
- 缺可选配套（如横幅渲染器 `dsh-notice-banner`）时只降级展示，不崩溃、不冒充能力故障。
- 禁止用包管理器的 overrides 长期钉住本仓库包版本。

## 6 私有与废弃

- 私有分发：`dsh-auth-mfa`、`dsh-drive-sync`、`dsh-guard`、`dsh-line-guard`、`dsh-memory-curator` 不进入公开 registry，安装包由维护方提供；安装顺序仍遵守 l2 先于插件（均依赖 `host-compat`，`guard`/`line-guard` 另依赖 `sqlite-store`）。
- 已废弃：`dsh-finish`、`dsh-handoff` 不再维护，不推荐新装，也不进入发布层序。
