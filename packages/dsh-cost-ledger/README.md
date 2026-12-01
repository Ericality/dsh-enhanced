# @ericality/dsh-cost-ledger

Per-session cost ledger for DSH sessions.
会话费用账本：回合结束自动记账，每回合一张可折叠明细卡，历史按会话独立保存。

每个回合结束时自动记录本回合与累计费用、token 明细与计算过程，并按会话分别保存。回合卡默认折叠，展开后实时拉取该会话的完整账本。卡片按每次模型请求的结算时刻区分高峰与低谷分别计价，并在折叠态显示账户额度快照。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-cost-ledger@0.6.4
```

前置：profile 顶层需已提供 `@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit` 与 `@ericality/dsh-cost-pricing`（单实例）；`@ericality/dsh-cost-tree` 与 `@ericality/dsh-reconcile` 为运行时依赖，随安装自动解决。横幅卡片由 `@ericality/dsh-notice-banner` 渲染。

## 功能

- 回合结束自动记账：保存本回合增量与累计费用、token 明细与计算过程，按会话独立保留。
- 每回合一张可折叠账本卡，默认折叠；展开时实时拉取该会话账本。
- 按每次模型请求的结算时刻分档计价，高峰与低谷分别累计；卡片给出峰谷拆分与本回合分段算式。
- 有子 agent 时附加含子 agent 合计行；成本树库缺失时降级为单会话统计并标注。
- 折叠态展示额度快照：官方账户余额或订阅套餐剩余百分比，取不到时按原因标注。
- 额度来源可在配置卡内手动维护，支持测试取数。
- 提供模型工具 `session_cost` 与命令 `/cost-now`，实时查看当前会话费用与账本差额。
- 宿主重启导致的中断回合在会话恢复时自动补记一次，不重复记账。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| `maxEntriesPerSession` | `50` | 每会话保留的账本条数上限（5 至 500），超出后裁掉最旧 |
| `defaultCollapsed` | `true` | 回合费用卡默认折叠 |
| `injectTurnCard` | `true` | 是否向会话注入回合费用卡；关闭后仍照常记账 |
| `quotaSources` | 空 | 额度来源列表（名称、类型、凭据引用），在配置卡内编辑 |

## 与其他插件的关系

- 依赖：`@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit`、`@ericality/dsh-cost-pricing`（profile 顶层单实例）；`@ericality/dsh-cost-tree`、`@ericality/dsh-reconcile`（随包依赖）；模型工具注册依赖宿主提供的 `@deepseek-ai/dsh-tools`。
- 被依赖：无。
- 可选协同：`@ericality/dsh-notice-banner`（渲染横幅卡片；不可用时命令以文本返回结果）。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- Node.js：`>=24.9.0`。
- 含 Web 客户端 bundle；模型工具注册需宿主提供 `@deepseek-ai/dsh-tools`。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
