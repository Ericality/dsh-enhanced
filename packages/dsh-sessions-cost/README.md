# @ericality/dsh-sessions-cost
> 2026-12-28（v0.3.32）：适配 dsh 0.4；左栏插件页配置项已下线（配置统一在左栏插件页）；含 117 `defaultCollapsed` 与 notice-banner 对齐。

Multi-session cost report for DSH sessions.
多会话费用统计：按时间窗口逐事件统计各会话 token 与费用，按高峰与低谷分别计价。

命令 `/sessions-cost [小时数]` 统计指定时间窗口内各会话的花费，逐事件读取会话日志并统计输入、缓存命中、输出与推理 token。结果按高峰与低谷分别计价，以可折叠横幅展示；存在子 agent 委托结构时按会话树分组。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-sessions-cost@0.3.31
```

依赖自动安装：本包依赖的共享库与运行期库随安装自动带入（范围依赖），无需手动预装；profile 顶层若已装同一共享库会复用，保持单实例。横幅卡片由 `@ericality/dsh-notice-banner` 渲染。

## 功能

- `/sessions-cost [小时数]`：统计最近 N 小时（默认取配置，出厂 24）内各会话费用，支持小数与最长一年窗口。
- 逐事件统计输入、缓存命中、输出与推理 token，按事件发生时刻区分高峰与低谷计价。
- 每个会话给出 token 与单价的逐项算式，结果以可折叠横幅展示。
- 存在子 agent 委托结构时按会话树分组，每行给出窗口内树合计且不重复计算；缺少树数据时平铺显示。
- 参数非法或窗口内无活动时给出可读提示，不输出空白结果。
- 定价按官方定价页解析并缓存；取价失败时回退到上一次缓存或内置价目。
- 可在 左栏插件页 的配置卡调整默认窗口、默认折叠与明细开关，保存后下一次命令即生效。
- 可选在左栏显示独立入口，默认关闭，可在配置卡开启。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| `defaultHours` | `24` | 命令不带参数时的统计窗口（1 至 720 小时） |
| `defaultCollapsed` | `true` | 多会话费用横幅默认折叠 |
| `showBreakdown` | `true` | 是否展示逐会话明细；关闭后只保留合计与窗口统计 |
| `ui.sidebarEntry` | `false` | 是否在左栏显示独立入口 |

## 与其他插件的关系

- 依赖：`@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit`、`@ericality/dsh-cost-pricing`（随装自动带入；顶层复用单实例）；`@ericality/dsh-cost-tree`（随包依赖）。
- 被依赖：无。
- 可选协同：`@ericality/dsh-notice-banner`（渲染横幅卡片；不可用时命令以文本返回结果）。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- Node.js：`>=24.9.0`。
- 含 Web 客户端 bundle。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
