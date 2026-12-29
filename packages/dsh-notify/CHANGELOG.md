# 更新日志

## 0.13.1 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.1 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 0.13.0（2026-12-28，dsh 0.4 适配）

- 320② 运行时通知类型自注册：服务端 `registerNotifyType(def)` 同源更新 `NOTIFY_TYPES` / `TYPE_MAP` / `DEFAULT_OFF_TYPES`；默认 `defaultOff:true`（不推、不回落 `routeDefault`）；注册类型进入设置页 `get.types`，可逐 type 配渠（`routes[type]`）或关（`[]`）。
- 暴露口：模块导出 `registerNotifyType`/`listNotifyTypes`；`notifyHub` 服务新增 `registerType`/`listTypes`；RPC `get` 同通道新增 `registerType` 端点（`/api/notify-hub/registerType`；channelFace eps 同步）。内置 18 项不可覆盖；同 type 重复注册幂等。
- line-guard 0.1.10 注册 `line-guard.hardline`（group=DSH-任务、level=timeSensitive、hasProducer=true、defaultOff=true）；旧 notify 无 `registerType` 时静默跳过（走 `FALLBACK_TYPE_SPEC` 兜底）。
- 客户端兜底同源：`TYPES_FALLBACK` 仍为内置 18 项、与 `NOTIFY_TYPES` 内置项逐字一致；运行时注册类型只由服务端 `get.types` 下发（不在客户端硬编码）。
- 详情页配置项下线：不再注册 `plugins.bundle.config`；左栏页与入口开关原分工不变。
- VM 冒烟修正（客户端）：默认不推类型（defaultOff，如 `line-guard.hardline` / `team.member.done` / `task.aborted`）在「默认」态直接点「自选」时因 effective 为空会落成 off、无法选设备；现回退到默认路由解析结果（与「关闭→自选」同起点），逐 type 自选可达。
- 判据：`node --check lib/*.js`；`probes/notify-type-register-test.mjs` 13/0（含 RPC 端点、幂等、内置不可覆盖、默认不推、坏 level 拒绝）。
- 未核：0.4 真宿主/真浏览器设置页逐 type 配渠与推送路由；R9 禁真实测试推送未发；`line-guard.hardline` 实际送达读数待 VM。

## 0.12.24 关闭整页强调色底（2026-12-16）

### 变更
- 内核 `--pp-l0` 深浅默认改为 0%：页面整块强调色遮罩关闭（透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；功能、配置键、RPC 不变。

## 0.12.23 Agent Teams 启动时序误报修复（2026-12-15）

### 修复
- **启动时序假阴（遗留 270）**：生产重启后 notify 的 apply 期探测可能早于 agentTeams 服务就绪，把可选 agentTeams 写成「未接入」并长期留在状态面板（功能不受影响，但需热重载 notify 才清）。现若唯一缺的是可选 agentTeams，在 apply 后按 1.2s / 3s / 7s 重探；服务就绪即刷新分片与聚合（状态 OK、note 去掉该句），始终缺失则保持原 note。无新增能力键、无 UI 变化、默认行为不变。
- 判据：evidence/2026-12-15-三端适配与rc2首批/probes/notify-agentteams-boot-retry-test.mjs（桩宿主：首探缺 agentTeams → 后探就绪 ⇒ 第二次 report 为 OK 且 note 不含该句；前像 0.12.22 不重探必红）；回归 notify-subagent-title-test 16/0、notify-agentteams-test 26/0。

## 0.12.22 子 agent 标题兜底与 Agent Teams 判定恢复（2026-12-15）

### 修复
- **子 agent 会话标题兜底（遗留 267）**：官方标题生成按设计排除 subagent，子 agent 会话无 `session/title` 属正常形态。标题改为优先取 `subagent/descriptor.label`，其次取父会话标题（已观测事件缓存），仍无则回退会话短 id。回退时保留日志与面板 note（reason `subagent-title-fallback`），不再把 state 从 OK 降为 DEGRADED；主会话无标题仍按原口径降级并保持 DEGRADED（不吞真降级）。
- Agent Teams 团队成员判定恢复：随 host-compat 0.1.48 的 r6 seam 对齐 0.3.x TeamService（isEnabled），状态面板不再误报「Agent Teams 服务未接入（可选）」；团队模式开启的 root 下 subagent 回合走 team.member.done（默认不推不变）。
- 平台矩阵：Docker 已验证；macOS 未核；Windows 未核（判据与证据见 docs/plugins/dsh-notify.md 平台矩阵节）。

## 0.12.21 dsh 0.3.0-rc.1 兼容（2026-12-14）：engines.dsh / peerDependencies / dshCompat.host 声明扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」（cordis ~4.1.0 || ~4.2.0、dsh-tools 0.2.2-rc.1 || 0.3.0-rc.1，宿主包 peer 与 engines 同步双口径）；无功能、UI 与默认值变化。

## 0.12.20 入口开关归位（2026-12-11）：登记 sidebarEntry 到宿主适配层顶部汇总条；本页入口行随内核 v12 压到 28px 单行。

本文件记录 @ericality/dsh-notify 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.12.0] - 2026-12-08

### 新增

- turn/end 按结束原因（reason）分流：新增可路由类型 `task.aborted`（取消类：重启计划取消／手动打断／父子或会话释放；默认不推送，通知页可单独选渠道开启）与 `task.failed`（出错类：error／max-tokens 截断／blocked；默认跟随现有默认渠道）。设置页类型路由表、客户端兜底表、模板占位符、默认路由与 hasProducer 标注同批接入（NOTIFY_TYPES 16 → 18 项）。
- 状态文案：重启计划取消「回合被中断（重启）」、手动打断「回合已停止」、父子或会话释放「回合已中止」、出错「回合出错」、超限「回合被截断」、阻断「回合被阻断」。

### 修复

- 被 hold 会话被 graceful-restart 计划性取消（`turn/end` reason=`aborted`/`hook`/`dsh-graceful-restart/planned`）时不再误报「✅ 任务完成」。只有 completed 与缺 reason（旧宿主兼容，fail-open）才走完成类通知；aborted 全原因不再进入「任务完成」路径。修复前生产最近 250 个会话实测有 55 条非完成回合会被误推成「任务完成」（主会话 23、子会话 32）。
- 非完成回合不注入「任务完成」本地横幅（bannerSummary 开启时也不注入）；实时分流与重启后补推共用「会话:回合」去重键，同一回合只推一次。

## [0.11.14] - 2026-12-08

### 变更
- 设置界面样式统一 P4（docs/协作任务/插件样式统一/计划.md#e.）：设置面按路线 B 改纵向 cfg-section（渠道与设备、模板库、路由、状态、高级），删除五 Tab 与抽屉/遮罩/底部保存条机制；设备表与路由改 cfg-table/cfg-row，模板库改 cfg-list/cfg-fields，全部控件迁 cfg-input/cfg-select/cfg-switch(role=switch)/cfg-btn/cfg-btn-primary/cfg-btn-danger/cfg-status/cfg-note/cfg-empty/cfg-code；owner 规则 49 条加 .cfg-card[data-nt-root] 前缀；accent scheme-b notify #038250/#09a96a。原 armed 语义补「无 details 祖先时挂载即武装一次」，恢复既有保存态；RPC 端点、载荷键、type 路由语义与 i18n 字典不变。

## [0.11.13] - 2026-12-07

### 修复

- 横幅可用性判定（任务 #391）：依赖提醒与降级气泡不再只看横幅插件是否安装（`__DSH_NOTICE_CLIENT_VER__`），改为消费横幅渲染器发布的 `window.__DSH_NOTICE_HEALTH__` 实际健康态——横幅装了但读通道坏（host-compat 端点丢失、store 缺 banner-kit、服务未起）时也走文字降级；健康态未知/旧渲染器无该面时保持旧行为不误报。设置卡新增「横幅插件不可用（原因）」分支（`data-cfg-dep-state="unavailable"`），缺失安装时文案与安装命令不变。

## [0.11.12] - 2026-12-06

### 变更

- 插件控件强调色统一（2026-12-06 夜间批）：开关、复选、选中 tab、主按钮统一使用本包自身强调色（浅/深双值 light-dark），勾选与未勾选在浅色与深色下均可辨；无功能变更。

## [0.11.11] - 2026-12-06

### 修改

- 依赖提醒改为单行小字（A 案）：琥珀加粗标题 + 一句影响 + 折叠的安装命令。

## [0.11.10] - 2026-12-05

### 修改

- **单装不静默（缺横幅卡片插件时）**：未安装 `@ericality/dsh-notice-banner` 时，本插件设置卡顶部显示一行依赖告警并附安装命令；不再出现「功能看起来好好的、其实卡片一张都没出」的静默失效。
- 外部推送（Bark / 群晖）与推送记录不受横幅缺失影响，仅会话内通知卡不显示。

## [0.11.9] - 2026-12-02

### 新增

- Bark 单条载荷上限（全局默认 1800 字节，0 = 不截断；合法值 0 或 512–3900）：设置页「高级 › 全局参数」可改，即时生效。
- Bark 设备级覆盖 `barkMaxPayloadBytes`：留空继承全局、0 = 该设备不截断、正整数 = 覆盖（编辑设备抽屉内）。
- 超限自动截断：按「即将 POST 的 JSON 载荷」的 UTF-8 字节计算，在字符（code point）边界截断正文并追加「…（已截断）」（标题优先保留；正文清空仍超限再截标题；极限情况仍保证发出）。未超限路径的请求载荷逐字节不变。
- 设备健康记录新增 `lastTruncated`（时间/类型/上限/原始与发送字节），状态页设备行显示「最近截断」；截断时另记一行调试日志。

### 修改

- 错误分类：Bark 超限实际返回 HTTP 500 + `push failed: PayloadTooLarge`，现与 413 统一归「内容过大」（`http_413`），且先于 HTTP 5xx 判定（此前会被误归 http_5xx）。

## [0.11.8] - 2026-12-01

### 修改

- 独立性修复：Agent Teams 服务未接入不再判为能力降级（该服务仅在安装官方 agent-team 组合包时存在，属可选接入），在状态说明里如实注明。
- 依赖声明改为自动安装：自有共享库从 peerDependencies 移入 dependencies（安装本包时自动带齐；缺可选配套按降级处理，不再出现缺库或空列表）。

## [0.11.7] - 2026-11-29

### 修改

- 宿主兼容基线改为 0.2.2 起（不再声明 0.1.2-rc.1 线）。
- host-compat 与 banner-kit 改为 peer 范围声明，由 profile 顶层提供单实例；reconcile 仍为精确版本依赖。

## [0.11.6] - 2026-11-28

### 修改

- 通知图标与强调色统一为家族配色（通知绿），侧栏、页头与插件卡片随主题自动切换。

## [0.11.5] - 2026-11-27

### 新增

- 左栏通知页入口开关（默认显示），关闭后入口收进「更多」菜单。

### 修改

- 页头说明改为指向插件页配置段。

## [0.11.1 至 0.11.4] - 2026-11-27

### 修改

- 插件页入口、配置卡与「更多」菜单排序等连续修订。

### 修复

- 连续修订通知页装载与横幅摘要中的若干问题。

以上版本为连续补丁，逐版记录未留存。

## [0.11.0] - 2026-11-27

### 新增

- 设备载荷新增「关闭」态：不插入分隔符、内容段与标题行，模板写什么就是最终样式，预览与发送一致。
- 占位符面板补充「映射到通知哪一部分」与具体例子，预览与测试推送改用同一套示例内容。
- 通知页、侧栏摘要与页头统一使用家族专属图标，并随包打包。

### 修复

- 模板库预览忽略所选模板，显示为渠道内置模板内容的问题。

## [0.10.0] - 2026-11-25

### 新增

- 模板预览与发送同源：预览按渠道展示最终标题与分页，并标注群晖无独立标题等渠道差异。
- 模板中的花括号不配对、未知占位符在预览与保存时给出可见警告，不阻断保存。

## [0.9.9] - 2026-11-24

### 新增

- 通知页新增「状态」页签：设备健康记录（成功、失败、错误分类、连续失败与耗时）、路由摘要与模板摘要，只读展示。

## [0.9.8] - 2026-11-24

### 新增

- 新增「智能体团队成员完成」通知类型，默认不推送，可在通知页单独开启渠道。

## [0.9.7] - 2026-11-24

### 修改

- 按新版宿主接口重写适配层，通知类型与路由行为保持。

## 早期版本

- 0.2.0 至 0.9.6：初版与早期迭代，逐版记录未留存；已知版本号 0.2.0、0.5.0、0.5.4、0.6.0、0.7.0、0.8.1、0.8.2、0.9.2、0.9.3、0.9.4、0.9.5、0.9.6。
- 已知功能里程碑：0.5.4 为首个公开发布版本（2026-09-07）；0.7.0 增加全局公共参数与独立通知类型；0.8.1 支持登录一次性码推送；0.8.2 增加队列失败类型；0.9.2 引入模板库与占位符；0.9.3 完成通知页界面整改。
