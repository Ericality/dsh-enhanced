# 更新日志
## 0.2.2 对齐内部版本常量（2026-12-29）

- 修复 0.2.1 仅升包版本时遗漏的内部版本常量（VERSION），使状态/面板上报版本与 `package.json` 一致；无功能/配置/RPC/数据变化。


## 0.2.1 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.24 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 0.2.0 dsh 0.4 对齐（2026-12-28）：① R9 assistant seed 与存量迁移补齐 0.4 工具行（progress-updates、agent-instructions、tool-jobs、tool-schedule、skill-filesystem、tool-skill、command-goal、tool-goal、tool-subagent-control、tool-todo；compaction 组补 tool-result-pruner 与 isolate.toolResultPruner），增量式只补缺失行、保留用户已有行/配置；② tool-tags 清 workflow/ralph，补 lsp/list_workspace/list_session 及 0.4 schedule_*/wait_agent/team_task_* 等官方工具标签；③ 补 host-compat probe 分片（dsh-preset-studio，探测 rpcHandle/tools，不再 NOT-INSTRUMENTED）；④ 详情页配置项下线（移除 plugins.bundle.config 注册，左栏页与入口开关保留）；⑤ R8 工具策略既有隐患（tools.definitions 缺失）仅记录不扩修。`selftest-tools.mjs` 由 52 项增至 63 项；0.4 实机待 VM。

## 0.1.30 可编辑 JSON 去 BOM 与导入换行归一（2026-12-23）：修复用户手改 JSON 带 UTF-8 BOM（Windows 记事本等保存）时 `preset.json`/`rules.json` 解析失败导致预设不可读、tool-guard 静默不施策略、budget-guard 回落默认预算的问题（taskqueue #509 同型审计疑似项）——新增 `lib/json-read.js`（`stripBom`/`parseJsonText`/`readJsonFile`），`lib/index.js`、`lib/budget-guard.js`、`lib/rules-core.js`、`lib/tool-guard.js` 的 JSON 读取统一改走 `readJsonFile`；`file.import` 去重比较前双方统一换行（CRLF/CR → LF），不改写落盘内容。插件自写文件仍无 BOM；不改数据结构/配置键/RPC/UI。`selftest-tools.mjs` 增 P10 六项（helper、rules-core/tool-guard/budget-guard/index state 带 BOM 用例、file.import CRLF↔LF 复用）；旧码 0.1.29 负控 46/52（6 FAIL），本版正控 52/0。

## 0.1.29 发布修正：补齐公开仓/npm 漏带的 lib/seed.js（2026-12-16）：0.1.28 发 npm 时公开仓的 lib/seed.js 落后于私有仓 0.1.27 的问答助手日期上下文改动；本版随修复补齐（私有仓=公开仓=npm=生产一致）；同时含 0.1.28 的关闭整页强调色底内核段（--pp-l0 0%），功能与配置键不变。

## 0.1.28 关闭整页强调色底（2026-12-16）：内核 `--pp-l0` 深浅默认改为 0%（页面整块强调色遮罩关闭，透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；功能、配置键、RPC 不变。

## 0.1.27 问答助手日期上下文（2026-12-14）：问答助手预设补官方日期上下文行 @deepseek-ai/dsh-time-context（首发 seed 与存量 preset.json 都补；存量在注册读取时自动插入并写回，无需手动迁移），每步按需注入当前时间、浏览器时区与经过时长；选 time-context 而非 latest-reminder 是因为前者 0.2.2 与 0.3.0 宿主都带、后者仅 0.3.0 有；无 UI 与配置键变化。

## 0.1.26 dsh 0.3.0-rc.1 兼容（2026-12-14）：engines.dsh / peerDependencies / dshCompat.host 声明扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」（cordis ~4.1.0 || ~4.2.0、dsh-tools 0.2.2-rc.1 || 0.3.0-rc.1，宿主包 peer 与 engines 同步双口径）；无功能、UI 与默认值变化。

## 0.1.25 入口文案统一（2026-12-11）：入口开关标题由「在左侧插件栏显示『预设工作室』」统一为「在左侧栏显示入口」（en 同步）；行实际在装了宿主层时由顶部汇总条承接、页面内该行隐藏。

## 0.1.24 入口开关归位（2026-12-11）：登记 sidebarEntry 到宿主适配层顶部汇总条；本页入口行随内核 v12 压到 28px 单行。

## [0.1.6] - 2026-12-08

### 变更
- 设置界面样式统一 P3：新增统一页壳（dsh-pp-page 与 page 标记段 28 条转正登记），删除 ps-tabs/tablist 与主从双栏，设置面按路线 B 改纵向 cfg-section：预设选择 cfg-options、基本信息 cfg-grid-2/cfg-field、预算 cfg-option/cfg-input、规则 cfg-list/cfg-row（增删改/上下移/取文件/快速插入保留）、工具策略 cfg-option/cfg-list/cfg-switch、告警/快照/边界 cfg-note/cfg-field、底部 cfg-actions；owner 差异 18 条加包根前缀。accent 取家族图标色 #9657ff 派生（浅 #7b49d0、深 #b285fe，待正式规范确认）。功能、配置键与 RPC 端点不变。

## [0.1.5] - 2026-12-07

### 修复

- 预设注册可重放（2026-12-07 插件治理批）：`ctx.agentPresets.register` 的 disposer 不随 fiber 回收（宿明文 declaring plugin owns it），本包此前把它收在模块级 `registered` Map 里且卸载不注销 ⇒ 同模块 re-apply（开再关再开）撞 `Duplicate agent preset`、新代预设静默注册失败，模块替换时旧注册永不注销。现 apply 末尾用 `ctx.effect` 登记清理函数：fiber 卸载/重载前清空 registered/registrationErrors 并逐个 await 旧 disposer 注销（单个失败只告警）。判据 `scripts/tasks/2026-12-07-plugin-lifecycle/dispose-unregister.mjs` P1 至 P3，撤注销开关必红（旧码实测红）。

## [0.1.4] - 2026-12-07

### 修复

- **预设卡描述文字被卡片裁字**（用户真机截图：`问答型助手：结论先行、按预算取证、默认不改环` 被直接截断、无省略号）：`.ps-preset .ds` 由 `nowrap+ellipsis` 改两行折行 + 行尾省略（`-webkit-line-clamp:2`），并给 `.ps-preset` 补 `width:100%;min-width:0`。
- **预算区「占位符」值被输入框裁切**：改为独立整行、可折行的等宽展示块（`.ps-ph`）；`.ps-row3` 数字列改 `minmax(96px,120px)` 自适应，块标题右侧提示可换行。

## [0.1.3] - 2026-12-07

### 新增

- **预设级工具策略（用户要求「宿主层的工具禁用移动到预设工作室，建立 tag」）**：每个预设新增 `tools` 策略（总开关 + 三种模式：不限制 / 白名单 / 黑名单），按 **tag（工具分组）** 批量开关，也可对单个工具做允许/屏蔽覆盖。新增 `tools.get` 端点（工具目录 + 标签 + 各预设策略 + 守卫生效读数）与 `@ericality/dsh-preset-studio/tool-guard` 预设行：守卫生效于该预设 scope 的宿主全局工具层，≤2 秒实时生效，插件本体不卸载、其它预设不受影响。
- 标签体系（`lib/tool-tags.js`，唯一真源）：联网 / 读取 / 写入 / 执行 / 交互与展示 / 团队与子代理 / 任务与作业 / 插件族（队列、费用、记忆、文件、运维）/ MCP 分组（按 `mcp__<server>__` 动态）/ 其它；未登记新工具自动落「其它」，仍可逐个开关。
- 旧宿主配置一次性迁移：读取 host-compat `ui.json` 的 `assistant.allowed`（插件包名与 MCP 组）并入 assistant 预设的 allowTools/allowTags；旧 `assistant-guard` 行在拼装预设定义时剔除，避免两套限制语义打架。
- 客户端「工具」页 + 手机屏自适应（宽度 100%、≤640px 单列、无横向溢出）。
- 手机适配根因修复：页面内统一 `box-sizing:border-box`（宿主全局样式不保证；真机 390 宽实测旧版 `.ps-inner` 430/390、输入框 354/332 撑破容器）；单列网格改 `minmax(0,1fr)` 并给卡片 `min-width:0`（360/320 宽实测）。

### 变更

- 预设数据新增 `tools` 字段（additive；旧数据读取时自动补齐并落盘）。
- 预设定义固定追加 `tool-guard` 行（与 `budget-guard` 同口径：只带 presetId，执行时实时读 preset.json）。

## [0.1.2] - 2026-12-06

### 变更

- 图标按用户选定改为「大鲸 + 三层叠片」家族版式（多套预设/分层配置），替换 0.1.0/0.1.1 的挖空套娃版；左栏内联图标同步。

## [0.1.1] - 2026-12-06

### 修复

- 图标换成放大版「鲸鱼套鲸鱼」：大鲸实心剪影（18.8 宽居中）肚子里挖一只干净的小鲸，去掉内部细节噪点，16px 可读；左栏内联图标同步。
- 补回客户端 `h` 别名与通道探测声明（0.1.0 发版前该段被编辑误删，页面会报 `h is not defined`）。

本文件记录 @ericality/dsh-preset-studio 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.1.0] - 2026-12-06

### 新增

- 预设工作室：host 侧在 `plugin-data/preset-studio/presets/` 保管预设定义（preset.json）与规则列表（rules.json），激活时注册进官方 `agentPresets` 服务；客户端提供页面与插件页配置卡。
- 预算两种模式：仅规则提示（不拦工具）与强制拦截（`budget-guard` 行按用户回合计数，超限调用在 `tools/pre-execute` 拒绝并提示作答）；上限可配置（每轮 web_search / web_fetch）。
- 规则支持多条、每条文字或文件：文字规则界面编辑；文件规则读文件注入；文件缺失/为空/读取失败在状态里告警并写入提示词。
- 规则占位符：`{{budget.searchMax}}` / `{{budget.fetchMax}}` / `{{budget.mode}}`，注入时按预算数值替换；内置整句快速插入模板。
- 注入文件清单：文件规则在提示词末尾汇总路径与已注入/读取失败状态，读取失败要求模型在回答前告知用户。
- 规则注入行为快照式：保存时把规则编译成快照绑定预设修订，不做热更新（避免前缀缓存失效）。
- 预算守卫实时生效：守卫行始终挂载、只带 presetId，执行时实时读 preset.json 的 budget；对话中临时放大/缩小上限或切换模式立即生效，不影响提示词缓存；状态里区分实时预算与快照预算并标记漂移。
- 保存后挂「有改动尚未生效」提示，发起新会话（agent/created source=startup，非子 agent）时自动清除；DSH 重启 resume 不清除。
- 规则注入行 `preset-rules`：注册保存时的规则快照为完整系统提示词段落；快照为空时预设加载失败并直显原因。
- RPC 通道 `/preset-studio`（state/save/create/delete/reset/ui.get/ui.set），经 host-compat `seams.channelFace` 走 Fetch 面。
- 问答助手预设从 `@ericality/dsh-host-compat` 迁入本包（工具清单原样，persona 行替换为规则注入行）。
- 默认依赖 `@ericality/dsh-host-compat >=0.1.24`（0.1.24 起移除旧 preset 声明，避免与工作室注册同名预设冲突）。
- 鲸鱼家族图标：家族生成器新增 presetStudio 符号（三滑杆），品牌色 #9657ff（色相 296，避开宿主蓝与既有 14 色）；左栏图标与面板强调色 light-dark(#8b47f3, #a67bfe)。
