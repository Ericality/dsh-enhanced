# dsh-enhanced

Plugins and shared libraries for DeepSeek Harness (dsh): cost visibility, gentle restarts, notifications and plugin pages.

一套面向 DeepSeek Harness（dsh）的自研插件集合：费用可见、重启不慌、通知到位、插件页统一配置入口。全部包以 MIT 许可发布；安装后在插件页或设置页配置，数据默认保存在宿主数据目录，重启后仍在。

## 安装

每个插件独立安装即可：包内声明的共享库会随安装自动带入（范围依赖），无需先手动预装。需要会话横幅展示时再装渲染器 `@ericality/dsh-notice-banner`（可选；未装只少横幅提示）：

```sh
dsh plugin --profile web add @ericality/dsh-taskqueue@0.25.0
dsh plugin --profile web add @ericality/dsh-notice-banner@0.15.2   # 可选：横幅渲染器
```

共享库由依赖自动带入；若希望钉住共享库版本，也可在 profile 顶层显式安装同一版本（包管理器复用顶层实装，保持单实例）。装完重启 dsh web 或在插件管理页按提示重载；客户端插件需强刷页面后生效。完整发布顺序、依赖关系与单实例约束见 [DEPENDENCIES.md](DEPENDENCIES.md)。

## 兼容性

- 2026-12-14 批（0.3.0-rc.1 兼容版）：全部包同时支持 **dsh 0.2.2-rc.5 与 dsh 0.3.0-rc.1**，`engines.dsh`、`peerDependencies` 与 `dshCompat.host` 均为双口径声明；cordis `~4.1.0 || ~4.2.0`、dsh-tools `0.2.2-rc.1 || 0.3.0-rc.1`。
- 在 dsh 0.3.0-rc.1 上，`dsh-host-compat` 的会话能力探测按宿主 loader 解析面自适应（`@deepseek-ai/dsh-session-store` 的 `Session` 优先、`@deepseek-ai/dsh-session` 回退）；`dsh-taskqueue` 的模型目录在 0.3.0 远程服务命名空间下自动回退。
- 2026-12-15（0.3.0-rc.2 前置）：`dsh-host-compat` 0.1.48 的 `ADAPTED_HOSTS` 已含 `0.3.0-rc.2`，两个版本门控适配开关在 rc.2 上默认保持开启；r6 `agentTeams` 探测/判定对齐 0.3.x TeamService。`dsh-notify` 0.12.22 子 agent 会话标题回退 `subagent/descriptor.label` 或父会话标题，不再把整机 compat 拖成 DEGRADED；0.12.23 在 apply 后短时重探可选 agentTeams，避免重启后启动时序假阴。
- 本批为纯兼容批：不新增功能、不改 UI 与默认值。
- 2026-12-16：共享 UI 内核 `--pp-l0` 深浅默认改为 0%——插件页整块强调色底关闭（透出壁纸/宿主底），卡片与输入框描边、行底、界面透明度不变；功能不变。
- 2026-12-17：`dsh-host-compat` 0.1.51（含 0.1.50）：装了宿主适配层时，`@ericality/` 插件详情页隐藏自己的配置段与宿主适配段（配置统一在左栏插件页进行，入口开关仍由宿主适配层页顶部汇总条管理；未装宿主适配层时各插件自己的配置界面照旧可用）；0.1.50 把适配段收窄为只在本包详情页渲染。
- 2026-12-17：`dsh-mesh-panel` 0.7.3 手机授权会话改为本机独立 SQLite 库持久化（`$DSH_HOME/mesh-panel/lan-sessions.db`）：重启或插件重载后未过期会话（含永不过期）继续有效；只存会话 id 哈希与元数据，不存 cookie 明文、令牌或二维码；`node:sqlite` 不可用或库异常时降级为内存并如实提示。升级后首次仍需重新扫码一次。
- 2026-12-17：`dsh-cost-ledger` 0.7.0 与 `dsh-taskqueue` 0.22.0 持久化切 SQLite（各自 `plugin-data/cost-ledger/cost-ledger.db`、`plugin-data/taskqueue/taskqueue.db`，WAL + `synchronous=FULL` + 0600）：首次启动自动迁移旧 JSON（先备份、导入对撞后归档到只读 `legacy-json/`）；旧 JSON 仅在迁移前/迁移失败/helper 缺失/坏库时只读应急，运行时唯一写面为 SQLite，上述异常一律 `DEGRADED` 并如实提示、不写回旧 JSON；共享库 `@ericality/dsh-sqlite-store` 0.1.0 随依赖自动带入。
- 2026-12-17 补丁：`dsh-cost-ledger` 0.7.1 / `dsh-taskqueue` 0.22.1：helper 改为动态加载（缺失时插件降级不崩），并修复二次迁移/留档时 `migration-manifest.json` 合并丢项；SQLite 口径、RPC、配置键与 UI 不变，helper 仍 0.1.0。
- 2026-12-21 新增：`dsh-taskqueue` 0.24.0：新增进程内公共强停/续跑控制面 `taskqueueControl`（`ctx.provide`，`apiVersion=1`；不新增 RPC/UI/命令）——登记强停原因与优先级 claim（硬线/步数宽限/暂停/续跑按档位让路）、统一 `requestStop`（hook reason/幂等/在途去重）、按登记原因重续被强停杀死的已有会话（`resume+followup`、`handoff` 上下文、`offpeak`/`now`、`user-only`/`auto`/`never`、最多 5 次、不新建会话）、`getStatus`/`getSessionState`/`subscribe` 与逐项降级；原有队列行为、RPC、配置键与 UI 不变。
- 2026-12-21 新增：`dsh-taskqueue` 0.23.0：新增可配置的「高峰期前置提示」——错峰出行开启且处于高峰时，在用户消息进入模型前插入一条提示（本会话豁免/选择立即发送照常触发；错峰出行关闭不生效）；默认空串不发送；`{steps}` 取错峰步数（默认 10）；设置卡「文案」Tab 可编辑、保存、清空。
- 2026-12-21 补丁：`dsh-taskqueue` 0.22.2：面板「指定时间」圆盘选择器的 4 个 i18n 键补入面板词典（不再直显 `atPickerPlaceholder` 等裸 key，按钮与提示恢复中文/英文文案）；`/queue` RPC 错误回包统一补 `details`（客户端不再把服务端错误误报为 `connection: invalid server-response failure`，保留真实错误码与消息）；成功回包、存储、RPC 端点与调度语义不变。
- 2026-12-21 补丁：`dsh-host-compat` 0.1.52：① `/api/<channel>/<endpoint>` Fetch 网关失败信封统一补 `details:{}`（网关自造错误与 handler 失败结果归一，成功回包原样；宿主客户端不再抛 `connection: invalid server-response failure`）；② 自有状态迁 SQLite（`host-compat.db` 为真源，旧 JSON 保留为兼容镜像/回滚面；helper 缺失/坏库退回旧 JSON 并如实降级）。
- 2026-12-21 补丁：`dsh-host-compat` 0.1.53：状态层 helper 加载改顶层 `await import()`，修 0.1.52 宿主启动时与其它插件并发动态 import `@ericality/dsh-sqlite-store` 的 `not yet fully loaded` 竞态（0.1.52 首启曾退回旧 JSON 并记 `state-store` 降级；0.1.53 起状态层正常使用 SQLite，已有 DB 启动时按 `probedAt` 合并更新的旧 JSON 镜像分片）。
- 2026-12-22 新增：`dsh-banner-kit` 0.1.7（0.1.8 仅文档修正：README 安装命令与兼容性口径）：新增条幅类型注册表 `lib/types.js`（内置 10 族作为注册项，可经 `registerBannerType` 扩展；`restart` 声明 `surface:"pinned"` + `lifecycle:"active"`，`install` 变体仅覆盖 label「优雅安装」与 renderer、与 restart 同色同图标；`emit` 按注册表校验 family）。条目键集不变，旧卡/旧客户端零影响。
- 2026-12-22 新增：`dsh-notice-banner` 0.13.0：消费条幅类型注册表（`notice/list` 支持 `want.types` 下发类型表），新增 pinned 置顶表面（标题栏下方、对齐聊天列、按卡高留白、终态立即隐藏并保留历史；error 退出失败保留显示至手动重启/刷新）与 `InstallPanel`；restart 与 graceful-install 卡不再进入会话流；旧客户端/旧服务端回落旧 flow 与旧色表。
- 2026-12-23 补丁：`dsh-taskqueue` 0.24.1：修复 Windows 端旧数据自动迁移的备份/留档文件名（同时识别 `\` 与 `/` 分隔符）；此前 Windows 上会因 `ENOENT: copyfile` 迁移失败并整体降级（入队报「任务状态未落盘（存储降级/只读）：备份旧文件失败」），现可正常迁移。SQLite 口径、RPC、配置键与 UI 不变。
- 2026-12-23 补丁：`dsh-taskqueue` 0.24.2：0.24.1 的 Windows 自动迁移路径修复改用 Node 标准库 `node:path` 的 `basename`（去掉自定义分隔符封装；不手写分隔符、不做逐平台分支），行为不变；探针 F 段改静态守卫（旧码必红）。
- 2026-12-23 补丁：`dsh-taskqueue` 0.24.3：公开发布文档脱敏清理（移除包内文档中的内部部署路径）；仅文档与版本变更，代码、RPC、配置键与 UI 不变。
- 2026-12-23 补丁：`dsh-sqlite-store` 0.1.1：README 配置示例改用 `${process.env.DSH_HOME}`（文档脱敏）；代码与 API 同 0.1.0。
- 2026-12-23 补丁：`dsh-cost-ledger` 0.7.2：旧 JSON 自动迁移的备份/留档文件名改用 Node 标准库 `node:path` 的 `basename`（修 Windows 反斜杠路径下备份/留档失败、迁移不生成 `cost-ledger.db`，与 taskqueue 0.24.1/0.24.2 同型）；SQLite 口径、RPC、配置键与 UI 不变；探针增静态守卫。
- 2026-12-23 补丁：`dsh-graceful-restart` 0.7.1：`/graceful-install` 本地安装 spec 改用标准库 `fileURLToPath` 解析 `file:` URL，并补齐 Windows 盘符/反斜杠相对/UNC/家目录路径判定，不再误归 `local-missing` 或 registry 包名。
- 2026-12-23 补丁：`dsh-bg-image` 8.1.27：子目录壁纸的相对路径产出与列表/黑名单/收藏夹/自定义列表统一为 POSIX `/` 口径（修 Windows 下黑名单失效、收藏夹/自定义列表池为空回落全库随机）；不改列表文件格式与配置键。
- 2026-12-23 补丁：`dsh-taskqueue` 0.24.4：计划规格 `writeScopes` 入口统一把反斜杠归一为 `/`，拒绝盘符/UNC/绝对路径与 `.`/`..` 段，写面校验与 `writeScopeOverlap` 同口径；不改计划哈希、派发门、RPC 与 UI。
- 2026-12-23 补丁：`dsh-fileserve` 0.7.28：启动时对 `root`/`publicRoot` 先 `realpath`，路径包含/相等比较按平台大小写口径（`pathEquals`/`pathContains`），绝对路径判定改标准库 `isAbsolute`；防穿越/防软链/硬链语义不变。
- 2026-12-23 补丁：`dsh-preset-studio` 0.1.30：可编辑 JSON 读取统一去 UTF-8 BOM（`preset.json`/`rules.json` 等经 Windows 记事本保存不再解析失败），`file.import` 去重比较前统一换行（CRLF/CR→LF，不改写落盘）；不改数据结构/配置键/RPC/UI。
- 2026-12-22 新增：`dsh-graceful-restart` 0.7.0：立即重启收尾补发 notify 会话卡（修错会话与 stale 残留）；新增 graceful-install 卡（仅新客户端+新服务端发，与回退条互斥）；`/graceful-install` 新增 `status`/`cancel` RPC。
- 2026-12-28 新增：`dsh-mesh-panel` 0.7.4 设备标识与重复授权修复（独立设备标识 cookie，备注名按设备持久化不再按 UA 哈希共享；同一设备重新扫码替换旧会话；旧 UA 哈希会话首次访问迁移；门禁拒绝与扫码失败节流审计；保留真实 IP 绑定）并补 DSH 0.4.0-rc.1 兼容声明；`dsh-host-compat` 0.1.54 补 DSH 0.4.0-rc.1 兼容声明与 `ADAPTED_HOSTS`（仅兼容声明与版本匹配，无新功能、无数据面变化）。
- 2026-12-28 批（DSH 0.4.0-rc.1 适配版）：26 个在维护包（21 个公开包 + 5 个私有包）完成 DSH 0.4.0-rc.1 兼容：`engines.dsh`、`peerDependencies` 与 `dshCompat.host` 扩为 `^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`，cordis 扩为 `~4.1.0 || ~4.2.0 || ~4.3.0`，dsh-tools/dsh-llm 扩为 `0.2.2-rc.1 || 0.3.0-rc.1 || 0.4.0-rc.1`。15 个可安装插件下线详情页配置卡（配置仍在左栏插件页）；`dsh-host-compat` 0.1.55 新增 0.4 原生槽（设置 tab 适配段、详情标题徽标、`pluginNavigation.openBundle` 深链）；`dsh-taskqueue` 0.25.0 适配 0.4 工作区主目录、显式 `workspaceId`、工作区/会话面板槽与 Fiber 生命周期；`dsh-graceful-restart` 0.7.2 对齐 0.4 turn-trigger、新增运行中作业 attached/detached 清单并接入 Fiber；`dsh-notice-banner` 0.14.0 对齐 0.4 事件全集（66 类）与折叠卡初始态（`defaultCollapsed`）；`dsh-notify` 0.13.0 支持通知类型运行时自注册与默认不推类型自选入口；`dsh-preset-studio` 0.2.0 补齐 0.4 工具行与标签；`dsh-bg-image` 8.1.28 优先 0.4 语义锚点并跨哈希回落。0.4.0-rc.1 已在 VM 冒烟验证；Windows 待用户升级后复测。详见各包 CHANGELOG。
- 2026-12-29 补丁：`dsh-host-compat` 0.1.56：`compat-status.json` 改为动态刷新+读端自愈（启动后 loader 稳定或超时补写一次；运行期按 loader/fiber 事件去抖刷新并加 TTL 兜底；`status` RPC 发现镜像缺失/被改旧/`probedAt` 或行状态落后时一次调用内重建，写失败不抛并在 `status.mirror` 如实标记；镜像保持 strict §5 六键）；同一 loader 失败按 entry/fiber 去重只补 1 行（保留全名 id，不再全名/短名重复计）；真源仍为 `host-compat.db` 与 `status` RPC。
- 2026-12-29 批：`dsh-host-compat` 0.2.0 弃 `compat-status.json` 汇总镜像（方案 A：默认停写/停自愈，真源 `host-compat.db` + status RPC；过渡开关 `DSH_HOST_COMPAT_LEGACY_AGGREGATE=1` 与 `state-migrate export` 保留；分片与 report/status 载荷不变）；同批 20 个消费插件仅放宽依赖范围到 `<0.3.0` 并升 patch 版本（无运行时功能变化；`dsh-line-guard` 为干净 HEAD 元数据版 0.1.11）。

- 2026-12-29 补丁：消费包内部版本常量对齐（balance 0.2.34、fileserve 0.7.31、mesh-panel 0.7.6、notice-banner 0.14.2、preset-studio 0.2.2、pwa 0.3.31、quick-insert 0.1.36、sessions-cost 0.3.34；私有 auth-mfa 0.3.5、memory-curator 0.4.31）：修复 0.2.0 配套批仅升包版本导致的状态/面板版本陈旧与 fileserve 自检误报 DEGRADED；无功能/配置/RPC/数据变化。

- 2027-01-02 批（Harness 会话卡顿修复）：`dsh-host-compat` 0.2.1 新增只读 `sessionCatalog` seam（`listSessionHeaders`/`sessionProjectionRows`，能力键 `sessionCatalog`）；`dsh-notice-banner` 0.15.2（0.15.0 数据面 + 迁移工具补丁）数据面迁 SQLite（`notice-banner.db`，appId `NBNR`，WAL/0600；`notice/list`、stateCards、entries、render、rejected 语义不变；存量 JSON 需停写后经源码仓 `probes/sqlite-migrate.mjs convert` 显式迁移，未迁移时只读应急并如实 DEGRADED）；`dsh-line-guard` 0.1.13 历史会话头/投影行经 host-compat seam 一次载入、活会话直读事件 header、多帧日志只解首帧并新增读计数（私有包）。

## 可安装插件

| 包 | 主要功能 | 版本 |
|---|---|---|
| `@ericality/dsh-balance` | 余额与费用看板：`/balance`、`/balance-detail` 与 `/cost` | 0.2.34 |
| `@ericality/dsh-bg-image` | 页面壁纸：每日 Bing、文件夹随机与自定义图片；0.4 语义锚点优先与跨哈希回落 | 8.1.29 |
| `@ericality/dsh-cost-guard` | 回合结束费用提醒：双阈值、未来回合预测与子 agent 树累计 | 0.3.16 |
| `@ericality/dsh-cost-ledger` | 会话账本：回合结束自动记账，可折叠明细卡与峰谷分段计价；官方会话面板新增费用账本分栏；持久化迁 SQLite（自动迁移旧 JSON、legacy-json 只读、导出/回滚）；117 `defaultCollapsed` 初始折叠 | 0.7.4 |
| `@ericality/dsh-fileserve` | 只读工作区文件服务与免登录公开区 | 0.7.31 |
| `@ericality/dsh-graceful-restart` | 优雅重启：默认正常重启（等全空闲）；卡面可选立即重启（强制，停在请求边界并从断点续跑）；重启前阻塞在用户提问的会话会先打断、重启后按原提问原选项重问；与官方原生续跑互斥并留日志；Desktop 端停稳后不自动退出，改为全屏提示等待用户完全退出重开并按清单续跑。未装或不可用横幅插件时提供会话内 56px 简版回退横幅（回合进行中可见可操作、与 notice-banner 互斥）。优雅安装 P1：/graceful-install + gracefulInstall 服务，一次性安装事务（两阶段 hold→卸载/安装→验证→失败回滚→放行），不新增模型工具。0.7.0 起 restart/install 卡走 notice-banner pinned 置顶表面（标题栏下方、终态立即隐藏；error 退出失败保留），旧客户端/旧服务端回落会话内 flow；立即重启收尾补发 notify 会话卡；0.7.2 对齐 0.4 turn-trigger 并新增运行中作业 attached/detached 清单与 Fiber 接入 | 0.7.3 |
| `@ericality/dsh-host-compat` | 插件共享底座：宿主能力探测、三态降级、注册自愈与 seam 中间件；状态存 SQLite（旧 JSON 兼容镜像）；0.2.1 新增只读 `sessionCatalog` seam（`listSessionHeaders`/`sessionProjectionRows`）；0.2.0 弃汇总镜像（方案 A） | 0.2.1 |
| `@ericality/dsh-mesh-panel` | 多端互联：配对后只读查看对端会话；手机授权会话 SQLite 持久化；设备标识/重复授权修复；0.4.0-rc.1 兼容声明 | 0.7.6 |
| `@ericality/dsh-preset-studio` | 预设工作室：规则/预算/工具策略可视化编辑，工具按 tag 分组开关，手机屏自适应；0.2.0 补齐 0.4 工具行与标签 | 0.2.2 |
| `@ericality/dsh-notice-banner` | 把费用、队列、通知、账本等事件渲染成会话横幅卡；0.13.0 起消费条幅类型注册表并新增 pinned 置顶表面（restart/graceful-install）；0.14.0 对齐 0.4 事件全集与 `defaultCollapsed` 初始折叠；0.15.2 数据面迁 SQLite（`notice-banner.db`，显式 `convert` 迁移、未迁移时只读应急并如实降级） | 0.15.2 |
| `@ericality/dsh-notify` | 通知中枢：Bark 多设备与群晖 Chat 推送，模板与逐类型路由；0.13.0 支持通知类型运行时自注册 | 0.13.1 |
| `@ericality/dsh-pwa` | 移动端主屏安装：图标、独立窗口与 PWA 清单 | 0.3.31 |
| `@ericality/dsh-quick-insert` | 输入框上方的快捷插入按钮行 | 0.1.36 |
| `@ericality/dsh-sessions-cost` | 多会话费用统计：按时间窗口统计并分峰谷计价；117 `defaultCollapsed` 初始折叠 | 0.3.34 |
| `@ericality/dsh-taskqueue` | 低谷时段任务队列：错峰入队、定时与重启后续派；入队确认空 turn 转正（不调模型）＋即时入队反馈；自动任务会话重命名提示；运行期启动标识四层回退；官方会话面板队列分栏与「本会话任务」活动分栏；错峰步数宽限；queue_add 目标三态/模型/模板/重复/推迟/附件；面板行修复；持久化迁 SQLite（自动迁移旧 JSON、坏库降级禁派发、导出/回滚；Windows 路径迁移修复）；时间选择器文案与 RPC 错误可读性修复；高峰期前置提示（可配置文本，错峰开启+高峰用户消息前注入）；公共强停/续跑控制面 `taskqueueControl`（供 line-guard 等插件接入，不新建会话；不含 UI）；0.25.0 适配 0.4 工作区主目录、显式 `workspaceId`、工作区/会话面板槽与 Fiber 生命周期 | 0.25.1 |

## 共享库

共享库不注册插件、不含客户端 bundle；随依赖它的插件自动带入，也可在 profile 顶层显式安装以钉版本（保持单实例）。

| 包 | 用途 | 版本 |
|---|---|---|
| `@ericality/dsh-banner-kit` | 横幅事件注册与发送助手；0.1.7 起含条幅类型注册表（内置族 + 可注册类型）；0.1.10 登记 `defaultCollapsed` 字段 | 0.1.11 |
| `@ericality/dsh-cost-pricing` | 官方定价解析、价格缓存与费用计算 | 0.1.6 |
| `@ericality/dsh-cost-tier` | 高峰与低谷时段判定、节假日表 | 0.1.4 |
| `@ericality/dsh-cost-tree` | 按会话血缘汇总子 agent 用量与费用 | 0.1.5 |
| `@ericality/dsh-reconcile` | 把回合结束变成可重放的对账记录 | 0.1.5 |
| `@ericality/dsh-sqlite-store` | SQLite 共享存储 helper：统一打开、KV 与表两面、迁移、备份/校验与降级回报（纯库，随消费方自动带入） | 0.1.2 |

## 私有分发

以下包不通过公开 registry 分发，安装包由维护方另行提供；功能与配置见各包 README。

| 包 | 用途 | 版本 |
|---|---|---|
| `@ericality/dsh-auth-mfa` | 登录二次验证（MFA/TOTP）管理卡 | 0.3.5 |
| `@ericality/dsh-drive-sync` | 工作区自动同步触发：每轮结束把工作区变更同步到 Synology Drive（串行合并、启动补跑、停止前收尾）＋左栏状态页 | 0.3.1 |
| `@ericality/dsh-guard` | 通用回复自检执行器：回合最终回复后按规则库本机执行脚本与断言，四模式处理与 fail-open | 0.1.8 |
| `@ericality/dsh-line-guard` | 换线预测与硬线提醒：按历史自动算换线阈值、分级提醒、硬线强停/交接与预算信封只读工具；0.1.13 历史会话头/投影行经 host-compat `sessionCatalog` seam、活会话直读事件 header、多帧日志首帧读取与读计数 | 0.1.13 |
| `@ericality/dsh-memory-curator` | 记忆服务夜间整理：去重合并、消矛盾、抽查、历史会话补录与实体图重建（host-only，判重从严 + 事实保全 + 先写后删） | 0.4.31 |

## 已废弃

以下包不再维护，不再推荐新装：`@ericality/dsh-finish`（0.1.0）、`@ericality/dsh-handoff`（0.1.0）。

## 依赖关系

- `dsh-host-compat` 是全部插件的共享底座，必须全局唯一。
- 横幅生态由发送方与渲染器组成：`dsh-balance`、`dsh-cost-guard`、`dsh-cost-ledger`、`dsh-sessions-cost`、`dsh-notify`、`dsh-taskqueue` 发出横幅事件，`dsh-notice-banner` 负责渲染；`dsh-banner-kit` 是两侧共用的实现库，缺少渲染器时命令与推送仍可用，只是不显示横幅。
- 计价与统计类插件共用 `dsh-cost-pricing`、`dsh-cost-tier`、`dsh-cost-tree`、`dsh-reconcile` 四个库。
- `dsh-cost-ledger` 与 `dsh-taskqueue` 另依赖 `dsh-sqlite-store`（SQLite 共享存储 helper，随装自动带入并由 l1 发布）。
- 包与包之间构成有向无环图，没有循环依赖；完整清单、发布层序与单实例要求见 [DEPENDENCIES.md](DEPENDENCIES.md)。

## 文档与许可

- 每个包有独立 README（安装、功能、配置、兼容性）与 CHANGELOG（版本更新日志）。
- 全部包使用 MIT 许可，见各包 `LICENSE`；文档以中文为主，README 首段附英文摘要。
