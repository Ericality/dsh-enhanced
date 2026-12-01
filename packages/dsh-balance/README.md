# @ericality/dsh-balance

Balance and cost dashboards for DSH sessions.
余额与费用看板：实时余额、用量差值与费用估算。

提供 `/balance`、`/balance-detail` 与 `/cost` 三个命令，分别查看账户余额与差值预估、token 明细与计算过程、当前会话费用估算。余额查询会访问官方接口，费用估算完全在本地完成。所有结果以横幅卡片返回，不写入模型历史，也不消耗模型 token。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-balance@0.2.5
```

前置：profile 顶层需已提供 `@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit` 与 `@ericality/dsh-cost-pricing`（单实例）；`@ericality/dsh-cost-tree` 与 `@ericality/dsh-reconcile` 为运行时依赖，随安装自动解决。横幅卡片由 `@ericality/dsh-notice-banner` 渲染。

## 功能

- `/balance`：查看实时余额、距上次查询的间隔、本次用量差值预估与官方扣费。
- `/balance-detail`：查看 token 明细、运算过程与定价来源。
- `/cost`：在本地估算当前会话费用；开启子 agent 汇总时会包含全部委托子会话。
- 余额低于设置阈值时，在结果中附加提醒行。
- 价格按官方定价页解析并缓存，按北京时间区分高峰与低谷；取价失败时回退到上一次缓存或内置价目。
- 结果以横幅卡片返回，不占用模型上下文。
- 支持在 设置 > 本地插件 中的配置卡调整阈值、缓存时长与子 agent 开关，保存后下一次命令即生效。
- 可选在左栏显示独立入口，默认关闭，可在配置卡开启。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| `alertThresholdYuan` | `0` | 余额低于该值时附加提醒；0 表示不提醒 |
| `pricingCacheMinutes` | `30` | 价格缓存有效时长（分钟），配得更短时强制刷新 |
| `includeSubagents` | `true` | 是否把委托子会话计入 `/cost` 汇总 |
| `ui.sidebarEntry` | `false` | 是否在左栏显示独立入口 |

## 与其他插件的关系

- 依赖：`@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit`、`@ericality/dsh-cost-pricing`（profile 顶层单实例）；`@ericality/dsh-cost-tree`、`@ericality/dsh-reconcile`（随包依赖）。
- 被依赖：无。
- 可选协同：`@ericality/dsh-notice-banner`（渲染横幅卡片；不可用时命令以文本返回同样内容）。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- Node.js：`>=24.9.0`。
- 含 Web 客户端 bundle。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
