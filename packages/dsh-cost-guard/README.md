# @ericality/dsh-cost-guard

Turn-end cost guard for DSH sessions.
回合结束费用提醒：保守与激进双阈值、未来回合预测与子 agent 树累计。

每个回合结束时计算本回合与会话累计费用，按保守（省钱优先）与激进（效率优先）两组规则评估，任一条件超限即建议切换会话。结果以费用横幅与状态气泡展示，并给出继续本会话与新开会话的未来数回合费用预测。阈值与预测参数可在插件配置卡内调整，保存后即时生效。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-cost-guard@0.3.5
```

前置：profile 顶层需已提供 `@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit` 与 `@ericality/dsh-cost-pricing`（单实例）；`@ericality/dsh-cost-tree` 与 `@ericality/dsh-reconcile` 为运行时依赖，随安装自动解决。横幅卡片由 `@ericality/dsh-notice-banner` 渲染。

## 功能

- 回合结束后按保守与激进两组阈值评估本回合费用、累计费用、上下文大小与回合数。
- 三态结论：双组超限建议切换、仅单组超限提示丰俭由人、未超限不打扰。
- 费用横幅展示本回合与累计费用，并对比继续本会话与新开会话的未来数回合预测。
- 累计范围包含子 agent 树；成本树库缺失时自动降级为单会话统计，并在结果中标注。
- 回合过程显示 running 与 ok 状态气泡，随回合完成自动收尾。
- `/costguard-test` 验证费用计算，不推送外部通知；`/costguard-stats` 以只读方式查看统计。
- 阈值与预测参数可在 设置 > 本地插件 > 回合费用提醒 卡内修改，覆盖值保存后即时生效。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| `consTurnYuan` | `0.40` | 保守：本回合费用超过该值（元） |
| `consCumYuan` | `3.00` | 保守：会话累计费用超过该值（元） |
| `consCtxTokens` | `180000` | 保守：上下文超过该值（tokens） |
| `consTurns` | `15` | 保守：会话回合数超过该值 |
| `aggTurnYuan` | `1.20` | 激进：本回合费用超过该值（元） |
| `aggCumYuan` | `7.00` | 激进：会话累计费用超过该值（元） |
| `aggCtxTokens` | `400000` | 激进：上下文超过该值（tokens） |
| `aggTurns` | `30` | 激进：会话回合数超过该值 |
| `continueFactor` | `1.2` | 继续本会话的预测乘数 |
| `switchFactor` | `0.6` | 新开会话的预测乘数 |
| `predictTurns` | `5` | 预测的未来回合数 |

配置卡另提供 4 项全局覆盖：每回合输入 tokens、每回合输出 tokens、首回合输出 tokens 与任务文件 tokens，默认不设置，未设置时按会话实测均值估算。

## 与其他插件的关系

- 依赖：`@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit`、`@ericality/dsh-cost-pricing`（profile 顶层单实例）；`@ericality/dsh-cost-tree`、`@ericality/dsh-reconcile`（随包依赖）。
- 被依赖：无。
- 可选协同：`@ericality/dsh-notice-banner`（渲染横幅卡片；不可用时命令以文本返回结果）。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- Node.js：`>=24.9.0`。
- 含 Web 客户端 bundle；客户端渲染依赖由宿主提供。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
