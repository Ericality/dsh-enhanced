# @ericality/dsh-host-compat

A shared compatibility base that probes host capabilities and reports capability and degradation state.

插件共享底座：为同系列插件提供宿主能力探测、三态降级（OK / DEGRADED / BLOCKED）、可复用的纯函数接口与适配状态汇总。

宿主升级时，会话事件、命令、工具、RPC 等服务可能改名或消失，插件若各自判断就会散落出多套口径。本包把这类判断收在一处：插件启动时向本包登记自己的能力需求与自检结果，本包统一探测宿主能力、按最差状态汇总，并在左栏「宿主适配层」页与本包详情页中展示。本包是全部同系列插件的共享底座，安装时需由宿主在顶层提供单实例。

## 工具开关已迁到「预设工作室」（0.1.25）

原「助手模式」tab（按插件屏蔽非官方插件工具）已迁到 `@ericality/dsh-preset-studio`：工具限制改为**预设级工具策略**，按 tag 分组开关，守卫在该预设 scope 实时生效。本包不再渲染助手模式面板；`assistant.get` / `assistant.set` 端点与 `assistant-guard` 导出保留，仅用于旧配置的一次性只读迁移。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-host-compat@0.2.1
```

其余插件把本包列为普通依赖（安装时自动带入代码，无需先手动预装）；同一 profile 内共用同一份实装，保持单实例。也可先显式安装本包以钉版本。

在同系列插件中调用共享函数的最小示例：

```js
import { probe } from "@ericality/dsh-host-compat/seams";

const result = probe(["eventTypeRegistry"], "my-plugin", "0.1.0");
// result.state 为 OK / DEGRADED / BLOCKED 之一，附带 missing、blocked 与说明
```

读取历史会话目录与投影行（宿主服务就绪时）：

```js
import { listSessionHeaders, sessionProjectionRows } from "@ericality/dsh-host-compat/seams";

const headers = await listSessionHeaders();
if (headers.ok) {
  const rows = sessionProjectionRows(headers.sessions[0]);
  // rows.ok 为 true 时含 title / contextPressure / sessionStats / subagent / modelSelection / sessionListMetadata / timeContext
}
```

## 功能

- 只读会话目录 seam（0.2.1）：能力键 `sessionCatalog`（探测宿主 `sessionQuery.listSessions` 与 `sessionProjectionCache.checkpointRowsForHeader` 同时在位）；seams 导出 `listSessionHeaders(ctx?)`、`sessionProjectionRows(header,ctx?)` 与内部注入面 `setSessionCatalogResolvers`。供消费方经中间件只读取得历史会话头与投影行，不直接接触宿主；服务缺失/异常返回 `{ok:false,reason}`，不抛；只读、不写宿主会话或投影缓存，调用方不得以 TTL 触发全量重读。
- 注册自愈（0.1.25）：`compatBus` 端点注册表与就绪订阅状态存于进程级单例，本包被热重载/换代后会自动收养旧端点并补挂 `/api/host-compat/*` Fetch 路由；消费方无需重注册，也无需重启。新增 `unregisterEndpoint(name)` / `busStats()` 只读面，`status` 载荷含 `bus` 读数。
- 汇总镜像退场（0.2.0，方案 A）：默认不再写/刷新/自愈 `compat-status.json`，真源为 `host-compat.db` 与 status RPC；分片 DB 与分片镜像保留。需回滚/旧脚本过渡时设 `DSH_HOST_COMPAT_LEGACY_AGGREGATE=1` 恢复旧汇总写/自愈（1–2 个版本后删除）。`status.mirror` 键集保留，默认 `lastReason:"disabled"`。
- 只读查询与导出（0.2.0）：`probes/state-query.mjs` 只读查询 DB 快照（`status|shards|dismiss|plugins`；DB 不可用时回落旧 JSON 并标注 source）；`probes/state-migrate.mjs export --out <dir> [--host-version <v>]` 生成旧版兼容 JSON，`rollback` 可回灌。
- 能力探测：检查宿主是否提供会话事件、命令、工具、团队等能力，并区分必需项与可选项。
- 三态降级：缺失必需能力报 BLOCKED，缺失可选能力报 DEGRADED，全部就绪为 OK。
- 状态汇总：把各插件登记的适配状态合并为一份总览，按最差状态呈现。
- 状态持久化（0.1.52/0.2.0）：`host-compat.db`（SQLite，KV）为真源，承接 ui 配置、适配分片、dismiss、assistant-guard 诊断与回填汇总；分片镜像 `compat-status.d/` 继续写出，旧 `compat-status.json` 0.2.0 默认停写；helper 缺失/坏库时退回旧 JSON 并如实降级。
- 详情页展示（0.1.50 起仅本包详情页）：在宿主适配层自己的插件详情页查看「适配开关 / 适配状态」两 tab；官方插件、其它自研插件、行/条目详情页不再注入适配段，也不拉取状态。逐插件适配状态改在左栏「宿主适配层」页的「已接入插件」清单查看。
- 0.4 原生槽（0.1.55）：在 0.4 插件管理双栏下，每个自研 bundle 的「设置」tab 原生显示「宿主适配层」段（该包左侧栏入口开关、适配状态徽标、打开宿主适配层），详情页标题旁显示适配状态徽标；左栏清单每行可点「详情」深链到该包详情页。0.3 无这些槽/服务时自动跳过，行为不变。
- 接入清单：在左栏宿主适配层页列出全部已接入插件与状态，可筛选、搜索、刷新，区分插件、共享库与未加载条目。
- 降级横幅：整层状态不为 OK 时，在会话中显示可折叠的状态卡，列出受影响插件。
- 状态分类：区分在加载的插件、共享库与已装未加载条目，只有真正降级才计入降级数。
- 共享函数库：提供只读会话事件、回合结束解析、事件类型注册、RPC 通道等纯函数接口，供其他插件复用。
- 团队信息中转：需要团队信息的插件经本包取得判定结果，不直接接触宿主团队服务。

## 配置

本包不提供宿主配置项，适配状态与探测结果由插件自动维护，可在左栏「宿主适配层」页查看（本包详情页的「适配状态」tab 只展示本包自身条目）。

| 键 | 默认值 | 说明 |
|---|---|---|
| 左栏入口 | 关闭 | 插件页内的入口开关，打开后左栏显示「宿主适配层」 |

## 与其他插件的关系

- 依赖：无。
- 被依赖：同系列插件依赖本包（随装自动带入），并从中读取能力探测结果与共享函数。
- 可选协同：无。

## 兼容性

- DSH 宿主：^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1（0.4.0-rc.1 为 0.1.54 新增声明：未在 0.4 实机运行，仅静态评估与现有离线测试）。
- @ericality/dsh-host-compat：本包即共享底座；其他插件以 >=0.1.1 <0.3.0 的依赖范围引用（随装自动带入，顶层复用单实例）。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
