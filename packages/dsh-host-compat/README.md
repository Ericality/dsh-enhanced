# @ericality/dsh-host-compat

A shared compatibility base that probes host capabilities and reports capability and degradation state.

插件共享底座：为同系列插件提供宿主能力探测、三态降级（OK / DEGRADED / BLOCKED）、可复用的纯函数接口与适配状态汇总。

宿主升级时，会话事件、命令、工具、RPC 等服务可能改名或消失，插件若各自判断就会散落出多套口径。本包把这类判断收在一处：插件启动时向本包登记自己的能力需求与自检结果，本包统一探测宿主能力、按最差状态汇总，并在插件页的宿主适配层中展示。本包是全部同系列插件的共享底座，安装时需由宿主在顶层提供单实例。

## 工具开关已迁到「预设工作室」（0.1.25）

原「助手模式」tab（按插件屏蔽非官方插件工具）已迁到 `@ericality/dsh-preset-studio`：工具限制改为**预设级工具策略**，按 tag 分组开关，守卫在该预设 scope 实时生效。本包不再渲染助手模式面板；`assistant.get` / `assistant.set` 端点与 `assistant-guard` 导出保留，仅用于旧配置的一次性只读迁移。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-host-compat@0.1.27
```

其余插件把本包列为普通依赖（安装时自动带入代码，无需先手动预装）；同一 profile 内共用同一份实装，保持单实例。也可先显式安装本包以钉版本。

在同系列插件中调用共享函数的最小示例：

```js
import { probe } from "@ericality/dsh-host-compat/seams";

const result = probe(["eventTypeRegistry"], "my-plugin", "0.1.0");
// result.state 为 OK / DEGRADED / BLOCKED 之一，附带 missing、blocked 与说明
```

## 功能

- 注册自愈（0.1.25）：`compatBus` 端点注册表与就绪订阅状态存于进程级单例，本包被热重载/换代后会自动收养旧端点并补挂 `/api/host-compat/*` Fetch 路由；消费方无需重注册，也无需重启。新增 `unregisterEndpoint(name)` / `busStats()` 只读面，`status` 载荷含 `bus` 读数。
- 能力探测：检查宿主是否提供会话事件、命令、工具、团队等能力，并区分必需项与可选项。
- 三态降级：缺失必需能力报 BLOCKED，缺失可选能力报 DEGRADED，全部就绪为 OK。
- 状态汇总：把各插件登记的适配状态合并为一份总览，按最差状态呈现。
- 插件页展示：在插件页的宿主适配层查看每个插件的能力状态、缺失项与建议。
- 接入清单：在左栏宿主适配层页列出全部已接入插件与状态，可筛选、搜索、刷新，区分插件、共享库与未加载条目。
- 降级横幅：整层状态不为 OK 时，在会话中显示可折叠的状态卡，列出受影响插件。
- 状态分类：区分在加载的插件、共享库与已装未加载条目，只有真正降级才计入降级数。
- 共享函数库：提供只读会话事件、回合结束解析、事件类型注册、RPC 通道等纯函数接口，供其他插件复用。
- 团队信息中转：需要团队信息的插件经本包取得判定结果，不直接接触宿主团队服务。

## 配置

本包不提供宿主配置项，适配状态与探测结果由插件自动维护，可在插件页的宿主适配层查看。

| 键 | 默认值 | 说明 |
|---|---|---|
| 左栏入口 | 关闭 | 插件页内的入口开关，打开后左栏显示「宿主适配层」 |

## 与其他插件的关系

- 依赖：无。
- 被依赖：同系列插件依赖本包（随装自动带入），并从中读取能力探测结果与共享函数。
- 可选协同：无。

## 兼容性

- DSH 宿主：^0.2.2-rc.1。
- @ericality/dsh-host-compat：本包即共享底座；其他插件以 >=0.1.1 <0.2.0 的依赖范围引用（随装自动带入，顶层复用单实例）。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
