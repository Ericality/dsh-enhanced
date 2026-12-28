# @ericality/dsh-cost-ledger
> 2026-12-28（v0.7.3）：适配 dsh 0.4；左栏插件页配置项已下线（配置统一在左栏插件页）；含 117 `defaultCollapsed` 与 notice-banner 对齐。

Per-session cost ledger for DSH sessions.
会话费用账本：回合结束自动记账，每回合一张可折叠明细卡，历史按会话独立保存。

每个回合结束时自动记录本回合与累计费用、token 明细与计算过程，并按会话分别保存。回合卡默认折叠，展开后实时拉取该会话的完整账本。卡片按每次模型请求的结算时刻区分高峰与低谷分别计价，并在折叠态显示账户额度快照。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-cost-ledger@0.7.2
```

依赖自动安装：本包依赖的共享库与运行期库随安装自动带入（范围依赖），无需手动预装；profile 顶层若已装同一共享库会复用，保持单实例。横幅卡片由 `@ericality/dsh-notice-banner` 渲染。

## 数据存储（0.7.0 起）

- 账本、设置、UI 偏好与额度状态写入宿主数据目录的 SQLite 库：`<DSH_HOME>/plugin-data/cost-ledger/cost-ledger.db`（WAL、`synchronous=FULL`、文件 0600、`application_id=CLED`、schema 1）。
- 表：`ledger_sessions(session_id, team_alert_state)`、`ledger_entries(session_id, seq, turn, at, total, tier, payload)`；KV 表保存 `settings` / `ui` / `quota-state`。会话与账本条目按会话/回合写入，并发写入走 `BEGIN IMMEDIATE` 事务。
- **首次启动自动迁移**：检测到旧 JSON（`cost-ledger.json`、`settings.json`、`ui.json`、`quota-state.json`）时先备份到 `<数据根>/backup-sqlite-migration-<UTC>/`、导入并全量对撞，再把旧 JSON 移入 `<数据根>/legacy-json/`（只读留档）。迁移失败则不切库、旧 JSON 原样保留。旧文件取文件名统一走 `node:path` 的 `basename`（0.7.2 起，Windows 原生 `\` 路径不再拼出非法备份/留档目标）。
- **降级（DEGRADED）**：库损坏/不可打开、helper 缺失或自动迁移失败时一律降级：旧 JSON（若仍在）仅只读应急，**运行时唯一写面是 SQLite、绝不写回旧 JSON**；状态面板显示 `DEGRADED` 与原因，写操作明确报错。
- **导出与回滚**：`node packages/dsh-cost-ledger/probes/sqlite-migrate.mjs status|convert|verify|export|rollback|auto-check --plugin-data <数据根>`；回滚支持从导出目录（保留迁移后数据）或迁移备份目录恢复旧 JSON，并把 DB 三件旁置不删。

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

- 依赖：`@ericality/dsh-host-compat`、`@ericality/dsh-banner-kit`、`@ericality/dsh-cost-pricing`、`@ericality/dsh-cost-tree`、`@ericality/dsh-reconcile`、`@ericality/dsh-sqlite-store`（随装自动带入；顶层复用单实例）；模型工具注册依赖宿主提供的 `@deepseek-ai/dsh-tools`。
- 被依赖：无。
- 可选协同：`@ericality/dsh-notice-banner`（渲染横幅卡片；不可用时命令以文本返回结果）。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- Node.js：`>=24.9.0`。
- 含 Web 客户端 bundle；模型工具注册需宿主提供 `@deepseek-ai/dsh-tools`。
- 存储平台矩阵：Linux/Docker 已验证（Node 24 内置 `node:sqlite`）；macOS / Windows 未实测，依赖 Node 24 的 `node:sqlite` 可用性。0.7.2 已离线修复 Windows 旧 JSON 迁移的路径取文件名缺陷（探针 43/43，含静态守卫与旧码负控），Windows 真机迁移/重启复验待回执。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
