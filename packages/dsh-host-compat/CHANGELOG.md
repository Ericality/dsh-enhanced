# 更新日志

## [0.2.1] - 2027-01-02

### 新增（Harness 会话卡顿修复：只读 sessionCatalog seam；用户 2027-01-01 确认计划）

- **只读会话目录 seam**：`lib/seams.js` 新增能力键 `sessionCatalog`（探测宿主 `sessionQuery.listSessions` 与 `sessionProjectionCache.checkpointRowsForHeader` 同时在位；服务类现探，服务缺失/异常返回 `{ok:false,reason}`，永不 throw）。新增导出 `listSessionHeaders(ctx?)`（返回 `{ok:true,sessions:[{id,parentSession?,origin?,createdAt,cwd?,formatVersion,isSeeded?,delegationDepth?}],count}`）、`sessionProjectionRows(header,ctx?)`（按 header 只读取白名单投影行 `title/contextPressure/sessionStats/subagent/modelSelection/sessionListMetadata/timeContext`，无记录返回 `{ok:true,found:false,rows:null}`）与内部注入面 `setSessionCatalogResolvers({sessionQuery,sessionProjectionCache})`（非 §4 冻结面）。
- **宿主接触点收口**：`lib/index.js` apply 期注入两枚惰性解析器（`ctx.get("sessionQuery")` / `ctx.get("sessionProjectionCache")`，try/catch），宿主接触点仍只在本文件；seams 零宿主接触，满足 R7。只读、不写宿主会话或投影缓存；调用方不得以 TTL 触发全量重读。
- **版本与清单**：`package.json`、`lib/index.js` VERSION 升 0.2.1；`dshCompat.seams` 追加 `sessionCatalog`（0.2.0 弃汇总镜像、消费方依赖范围 `>=0.1.1 <0.3.0` 均不变）。
- **验证**：离线 `scripts/host-compat-selftest.mjs`（SRC 指向本批独立 worktree）121/121；生产数据副本离线对撞 1422/1422 会话映射差异 0、seam 载入 57ms；证据 `evidence/2027-01-01-Harness会话卡顿修复/artifacts/catalog-prod-parity.json`。
- **生产与回滚**：0.2.0 当前在产；0.2.1 随本批发布安装，装机与只读复核读数待主线回填。回滚装回 0.2.0（seam 仅新增，旧插件不依赖）。旧宿主/服务缺失时消费方按能力键缺失回退并如实记 note，不报 OK。

## [0.2.0] - 2026-12-29

### 变更（弃汇总镜像结构迁移阶段 1，方案 A；用户 2026-12-29 拍板扩批）

- **默认停写/停自愈 `compat-status.json`**：`report()` / `status` / `dismiss` 不再写汇总镜像，boot 稳定刷新、事件/TTL 刷新与 status 读端自愈默认关闭；真源为 `host-compat.db` + status RPC，分片 DB 与分片镜像 `compat-status.d/<id>.json` 保留，`mergeFallbackShards` 不变。
- **过渡开关**：设 `DSH_HOST_COMPAT_LEGACY_AGGREGATE=1` 才恢复旧汇总写/刷新/自愈（默认关；1–2 个版本后删除）。`status.mirror` 键集保留，默认 `ok:null,writes:0,lastReason:"disabled"`。
- **导出与回滚**：`probes/state-migrate.mjs export` 按真实状态（`state` / `probedAt` / 排序后的 `plugins` / `dismiss`，可选 `--host-version`）生成旧格式；`rollback` 可回灌旧 JSON。新增只读查询 helper `probes/state-query.mjs`（DB 只读打开，DB 不可用时才回落旧 JSON 并标注 source），以及 `lib/state-store.js` 的 `readStatusSnapshot()`。
- **消费插件范围扩批**：同批把 20 个消费插件的 `@ericality/dsh-host-compat` 依赖范围放宽到 `>=0.1.1 <0.3.0`（`dsh-preset-studio` 保留 `>=0.1.24` 下界），各自仅升 patch 版本/元数据；避免安装 0.2.0 时嵌套 0.1.56 多实例。`report()` / `status` 载荷与 `compat-status.d` 分片契约不改，消费插件无运行时代码变化。
- **验证**：`no-aggregate-mirror-test.mjs` 16/0（默认停写负控、旧汇总不被覆盖、只读 helper、过渡开关正控、export/rollback）；`aggregate-selfheal-test.mjs` 21/0（过渡开关路径）；`host-compat-state-sqlite-test.mjs` 29/0；`host-compat-selftest.mjs` 113/0；`host-drift-sim.mjs` 无新增红。证据见 `evidence/2026-12-29-host-compat弃镜像结构迁移/`。

## [0.1.56] - 2026-12-29

### 修复（聚合主册动态刷新+自愈、幽灵行去重；遗留 331）

- **聚合镜像动态刷新**：`compat-status.json` 不再只在 `report()` / `dismiss` 写。启动后轮询 loader 到已知条目非 pending/loading（或超时）补写一次；运行期监听 `internal/status`、`internal/plugin`、`loader/entry-init`、`loader/partial-dispose` 事件，200ms 去抖 + 1s 最小间隔，另有 60s TTL 兜底；内容对撞（忽略 `host.detectedAt`），状态未变不写。真源仍是 `host-compat.db` 与 `status` RPC，本包保持单写者。
- **读端自愈**：`status` RPC 一次调用内检查镜像缺失/被改旧/`probedAt` 或行状态落后于 DB/loader，按实时 `buildStatus()` 重建并写回；写失败不抛，`status` 追加 `mirror` 读数（`ok/writes/writtenAt/checkedAt/lastReason/lastError`）如实标记降级。镜像文件保持 strict §5 六键（`schema/host/probedAt/state/plugins/dismiss`）。
- **幽灵行去重**：`loaderEntryPhases()` 全名/短名双键指向同一 loader entry/fiber；`buildStatus()` 幽灵行改按记录对象去重，同一失败只补 1 行（保留全名 id 与既有展示语义），不再把 1 条失败显示成「2 项阻断」；两条不同失败仍各计 1 行。
- 验证：新增 `probes/aggregate-selfheal-test.mjs` 21 通过/0 失败（含改旧/删镜像自愈、写失败降级、loader 稳定/超时补写、6 连事件去抖为 1 次、TTL 重建、幽灵行单条/两条负控与已有分片行不重复）；`scripts/host-compat-state-sqlite-test.mjs` 25/0；`scripts/host-compat-envelope-details-test.mjs` PASS；`selftest-selfheal.mjs` 21/0。
- 回滚：装回 0.1.55；纯代码/镜像逻辑，无数据迁移，DB 与旧 JSON 兼容面不变。

## [0.1.55] - 2026-12-28

### 新增（0.4 推荐批精选：原生槽迁移；仅客户端，服务端仅版本常量）

- **`plugins.bundle.settings`**：在 0.4 每个 `@ericality/` 与 `@local/` bundle 的「设置」tab 渲染「宿主适配层」段：该包左侧栏入口开关（读/写各包自己的 sidebarEntry 登记，与左栏页汇总条同源）、适配状态徽标、打开宿主适配层按钮。非自研 subject 返回 null；无登记项且无状态行返回 null。
- **`plugins.detail.badge`**：bundle/row 详情页标题旁显示宿主适配状态（OK / DEGRADED / BLOCKED / 无需适配 / 未适配 / 未加载），按包名/行 id 归并状态行取最差状态。
- **`pluginNavigation.openBundle` 深链**：左栏「已接入插件」清单行新增「详情」按钮；设置段「打开宿主适配层」同用该深链。0.3 无该服务时按钮不显示。
- VM 冒烟修正（D1）：设置 tab 段查 `sidebarEntryRegistry` 时，部分消费包登记 id 为短名（`dsh-preset-studio` / `dsh-guard` / `dsh-line-guard`），原只按完整包名 `@ericality/dsh-*` 查 ⇒ 这三包「左侧栏入口」行不渲染；现完整名查不到时按短名兜底。
- 保留 0.1.51 详情页配置段隐藏 CSS 作为未升级旧包的过渡兜底；保留 0.1.50 详情段隔离；不改探测逻辑、能力键、seam、RPC 载荷与数据面，不新增轮询。
- 兼容：0.3 无 `plugins.bundle.settings` / `plugins.detail.badge` / `pluginNavigation` ⇒ `slots.inject` 回调不触发或按钮隐藏，行为与 0.1.54 一致。0.4 未实机，待本批 VM 验证。
- 验证：`node --check` lib/client.js、lib/index.js 通过；`scripts/host-compat-state-sqlite-test.mjs` 25/0；`scripts/host-compat-envelope-details-test.mjs` PASS；`scripts/host-compat-selftest.mjs` 与 0.1.54 基线同数（既有硬编码枚举/环境红，未新增本批红项）。

## [0.1.54] - 2026-12-28

### 兼容（官方 dsh 0.4.0-rc.1，仅兼容声明与版本匹配，无新功能、无数据面变化）

- **真实门禁声明追加 `0.4.0-rc.1`**：`package.json` 的 `engines.dsh`、`peerDependencies["@deepseek-ai/dsh"]`、`dshCompat.host` 均追加 `|| ^0.4.0-rc.1`；`peerDependencies["@deepseek-ai/cordis"]` 追加 `|| ~4.3.0`（保留原范围）；其他依赖不变。0.1.53 的声明只覆盖 0.2/0.3，在 0.4.0-rc.1 宿主下会被整包跳过。
- **`ADAPTED_HOSTS` 补 `0.4.0-rc.1`**：两个版本门控适配开关（旧内核弹层修复、新会话默认团队协作）默认值保持不变；升级后 `versionMatched=true`，面板不再显示未适配，用户可感知默认值不变。
- 客户端两处开关说明（cfg-section-meta 与 anchorFix/teamDefault 说明）与服务端注释、团队默认日志文案同步为「0.2.2-rc.5 / 0.3.0-rc.1 / 0.3.0-rc.2 / 0.4.0-rc.1 默认开启」；`lib/index.js` VERSION 常量 0.1.54；README 安装版本与 DSH 支持范围同步。
- 边界：无 0.4.0-rc.1 实机可测；本版未在 0.4 宿主运行，结论来自 0.4 静态评估（探测面静态仍成立）与本包现有离线测试。探测逻辑、能力键、seam、RPC 载荷、UI 结构与数据面均不改。
- 验证读数（2026-12-28，本机离线）：node --check lib/index.js、lib/client.js、lib/seams.js、lib/state-store.js、lib/assistant-guard.js 全通过；host-compat-envelope-details-test PASS（正控 14/0 + 2 负控必红）；host-compat-state-sqlite-test 25 通过/0 失败；host-compat-selftest 开发树 63 通过/26 失败、publish 变体 77 通过/22 失败（其中「peerDependencies 宿主范围 = §9.2 枚举」与「dshCompat host 范围 = §9.2 枚举」两条因脚本硬编码旧 0.2/0.3 枚举而转红，其余为既有基线红；该脚本不在本线写面，待同批更新枚举期望）；host-compat-requires-smoke：默认扫描根 红 12 黄 14、发布仓 + 宿主 0.4.0-rc.1 红 16 黄 21（红项为其它插件 dshCompat.host 未含 0.4 或 preset-studio 既有债；本包被排除出对撞，无本包红项）；入包文件脱敏四类内部串命中 0。
- 版本同步：`package.json`、`lib/index.js` VERSION 常量、README 安装版本、CHANGELOG；发布/装机读数待后续发布记录补充。

## [0.1.53] - 2026-12-21

### 修复（0.1.52 补丁：状态层 helper 加载竞态）

- **helper 改为顶层 `await import()`**：0.1.52 用同步 `createRequire` 加载 `@ericality/dsh-sqlite-store`；宿主启动时其它插件可能正在并发动态 import 同一 ESM 模块，同步 require 会报 `not yet fully loaded`（0.1.52 生产首启实测：状态层退回旧 JSON 并记 `state-store` 降级，DB 已迁移但不生效）。改为 top-level `await import()` 后与其它插件共享同一 ESM 实例，不再竞态。
- 配套：状态层测试新增并发 import helper 与「旧 JSON 镜像比 DB 新时启动合并」两臂；其余行为与 0.1.52 相同。

## [0.1.52] - 2026-12-21

### 修复（RPC Fetch 网关失败信封补 `details`）

- **网关自造错误补 `details:{}`**：`/api/<channel>/<endpoint>` 信封入口（`lib/seams.js` 的 `makeEnvelopeFetch`）在 body 非 JSON、非 `client-request`、`method` 不匹配端点、handler 抛异常时，失败信封统一带 `error.details` 对象；此前缺该键，宿主客户端 `parseConnectionResponse` 会抛 `connection: invalid server-response failure`，把网关层真实错误吞掉。
- **handler 失败结果归一**：handler 返回 `{ok:false,error}` 时，`details` 缺省或非 record 补/归零为 `{}`（已有 record 原样保留）；`code`/`message` 非 string 时按 string 归一；非对象或非 success/failure 的非法返回归为 `gateway/internal`。成功回包 `{ok:true,...}` 原样透传（键集与值不变）。
- 只改 `lib/seams.js` 网关信封；不增能力键、不改 RPC 载荷/端点/UI、不碰宿主直连面。判据：`scripts/host-compat-envelope-details-test.mjs`（正控 + 负控必红）；既有 `scripts/taskqueue-rpc-envelope-test.mjs` 回归见证据 README。
- **自有状态迁 SQLite（待改旧条清零）**：新增 `lib/state-store.js`，`<DSH_COMPAT_DIR|$DSH_HOME/plugin-data/host-compat>/host-compat.db`（appId `HCMP`，KV）为真源，承接 `ui`、`compat-status` 分片、`dismiss`、`assistant-guard`、`compat-backfill`；首次打开自动导入旧 JSON（先备份到 `legacy-backup-<stamp>/`），旧 JSON 继续作为兼容镜像写出/回滚面。`assistant-guard` 从 DB 读配置并把诊断写 DB；helper 缺失/坏库退回旧 JSON 读写并在 `status.issues` 如实降级。新增 `@ericality/dsh-sqlite-store` 依赖（`>=0.1.0 <0.2.0`）与 `probes/state-migrate.mjs`（status/convert/verify/export/rollback）。判据：`scripts/host-compat-state-sqlite-test.mjs` 23/0；回滚/导出/缺 helper 降级均覆盖。
- 版本同步：`package.json`、`lib/index.js` VERSION 常量、README 安装版本；回滚＝装回 0.1.51（纯代码，无数据面迁移）。

## [0.1.51] - 2026-12-17

### 变更（自研插件详情页隐藏配置项，任务 #440）

- **详情页不再承载配置项**：装了宿主适配层时，客户端全局样式隐藏 `@ericality/` 包的 bundle 详情页里的 `plugins.bundle.config` 配置段（`[data-plugin-detail^="@ericality/"] [data-plugin-config]`）与宿主适配段（`[data-hc-detail]`）；配置统一在左栏插件页（或「更多」菜单）进行。仅影响 `@ericality/` 包详情页，官方与第三方插件详情页不变。
- **开关分工不变**：各插件入口开关仍按既有设计——装了宿主适配层时自身开关隐藏、统一由宿主适配层页顶部汇总条管理；未装时无此样式，插件详情页恢复自己的配置界面与开关，由各插件自管。配置真源、RPC、左栏页与入口汇总条均未改。
- 版本同步：`package.json`、`lib/index.js` VERSION 常量、README 安装版本；真浏览器改前/改后对比与 14 个自研详情页读数见 `evidence/2026-12-17-插件详情页配置段隐藏评估/`。

## [0.1.50] - 2026-12-17

### 修复（宿主适配层隔离，任务 #439）

- **详情页适配段只在本包详情页渲染**：`HostCompatDetailSection` 注册在 `plugins.detail.section`，此前对任意 `subject.kind === "bundle"` 都渲染「适配开关 / 适配状态」，导致官方插件（如自定义插件索引 `@deepseek-ai/dsh-experimental-plugin-market-bundle`）与其它自研插件详情页底部也出现宿主适配层配置与状态。现外层先判 `subject`，只有 `subject.kind === "bundle"` 且 `subject.pkg.name === "@ericality/dsh-host-compat"` 才渲染；官方插件、其它自研插件、row/item、无 subject 直接返回 `null`，且 hooks 与状态拉取下沉到内层 `HostCompatDetailSectionInner`，不再触发 `/api/host-compat/status` 拉取。
- 本包详情页仍保留「适配开关 / 适配状态」两 tab；左栏「宿主适配层」页（含已接入插件清单）与顶部「左侧栏入口」汇总条不变；未新增能力键、未改 RPC 载荷、未扩面板、未删除其它注入（`plugins.detail.section` 是本包唯一的跨页注入）。
- 版本同步：`package.json`、`lib/index.js` VERSION 常量、README 安装版本；离线 subject 对撞与负控见 `evidence/2026-12-17-工作区同步入口与适配层隔离/host-compat/`（真浏览器读数待安装后补）。

## [0.1.49] - 2026-12-16

### 变更
- 关闭整页强调色底：内核 `--pp-l0` 深浅默认改为 0%（页面整块强调色遮罩熄灭，透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；同批仅内核 L0 默认与版本常量，功能/RPC/配置键不变。

## [0.1.48] - 2026-12-15

### 修复（官方 dsh 0.3.0-rc.2 前置，无新增功能）

- **`ADAPTED_HOSTS` 补 `0.3.0-rc.2`**：rc.2 为 0.3.0 收口小版本，未新增通用 API 破坏面；补入后升级 rc.2 时 `versionMatched=true`、两个版本门控适配开关默认保持开启，面板不再显示「未适配 · 默认关」，点「恢复默认」不会把生效值关掉。
- 客户端两处说明文案同步为「0.2.2-rc.5 / 0.3.0-rc.1 / 0.3.0-rc.2 默认开启」；服务端注释与团队默认日志文案同步。
- 平台矩阵：Docker 已验证；macOS 未核；Windows 未核（判据与证据见 docs/plugins/dsh-host-compat.md 平台矩阵节）。
- **r6 `agentTeams` 探测/判定对齐 0.3.x TeamService（修「Agent Teams 服务未接入（可选）」假阴，任务 #422）**：0.2.2-rc.5 与 0.3.0-rc.1 的团队服务均无旧文档写的 `membership/listMembers`，现行接口为 `isEnabled/setEnabled`（Agent Teams = root + 其 subagent 树，teammates 即 subagent）。探测改为 `isEnabled` 或 `membership` 任一可判定即在位（旧面保留兼容）；`teamMemberOf` 新面用 `isEnabled(agent) + session.header.origin` 判 teammate/lead（team 模式关 ⇒ `{ok:false,reason:"team-off"}`，root 不 live/取不到 ⇒ 原样回退并记诊断，不静默）。notify 团队成员回合因此正确走 `team.member.done`（默认不推语义不变），状态面板不再报该可选缺失。判据：`node scripts/notify-agentteams-test.mjs`（26 通过/0 失败 + 4 条 L1 变异臂全红）。

## [0.1.47] - 2026-12-13

### 修复（官方 dsh 0.3.0-rc.1 兼容，仅兼容性修复、无新增功能）

- **会话能力探测按宿主 loader 解析面取 `Session` 类**：0.3.0 把 `Session` 从 `@deepseek-ai/dsh-session` 迁到 `@deepseek-ai/dsh-session-store`，旧探测取 `dsh-session.Session.prototype` 恒为 undefined ⇒ `sessionEvents`/`sessionAppend` 恒判缺，连带 host-compat/cost-ledger/graceful-restart/notify/taskqueue 五个插件误报 DEGRADED。新实现：`dsh-session-store.Session` 优先、`dsh-session.Session` 回退；解析先走插件解析面，失败再以宿主 `@deepseek-ai/dsh` 包目录为锚点新建 require（**不替换插件自身 createRequire 目标**——上一轮实验证实替换会连带打歪宿主版本探测）。
- **`ADAPTED_HOSTS` 补 `0.3.0-rc.1`**：两个版本门控适配开关默认值（旧内核弹层修复、新会话默认团队协作）在 0.2.2-rc.5 上默认开启；升级到 0.3.0-rc.1 后继续保持默认开启 = **用户可感知默认值不变**。客户端两处开关说明同步改为「0.2.2-rc.5 与 0.3.0-rc.1 默认开启」。
- VM .18 实测（dsh 0.3.0-rc.1）：host-compat 自报由 DEGRADED 转 OK，5 个真回归插件全部 OK；`host.version=0.3.0-rc.1` 探测正常（未复现上一轮 BLOCKED）。

## 0.1.46 入口开关归位补丁（2026-12-11）：apply 时给 html 打 data-hc-sidebar-entries 标记，CSS 统一隐藏各插件页/详情段自己的入口行（装了宿主层 ⇒ 唯一配置面＝本页顶部汇总条）；没装本包则无标记、各插件第一屏自己的开关照常显示（降级）。

## 0.1.45 入口开关归位（2026-12-11）：页面顶部新增「左侧栏入口」汇总条（汇总开关 + 每插件一颗 26px 紧凑开关）；新增 window 级 sidebarEntry 登记表，各消费插件登记自己的 get/subscribe/set（写路径仍归各自插件）；本页 config Tab 的入口大行移除，由汇总条单颗药丸承接。

本文件记录 @ericality/dsh-host-compat 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.1.44] - 2026-12-11

### 新增

- **attachments 能力键 + 宿主附件库 seam（任务队列附件支持；用户 2026-12-11「可以」批准方向）**：新增服务类能力键 `attachments`（探测 = 宿主附件服务存在且具备 `saveImage`/`saveFile`/`admitPromptContent`/`imageLimits` 形状；缺失 ⇒ 消费者按缺能力降级）。新增 seam `saveAttachments(parts, ctx?)`（图片/文件 base64 逐条存成宿主附件引用，失败回 `{ok:false,reason,index}`，永不 throw）与 `attachmentLimits(ctx?)`（部署图片策略只读拷贝）；内部注入点 `setAttachmentsResolver(fn)`（非 §4 冻结面，仅同包 `lib/index.js` 调用）。宿主接触点仍全部收口在 `lib/index.js`（字面量 `ctx.get("attachments")` + 惰性 + try/catch），`seams.js` 零宿主接触（R7）。
- `dshCompat.seams` 登记 `attachments`；契约文本与消费方口径见 `docs/协作任务/任务队列附件支持/计划.md` §c。
- VM .18 真机验证（2026-12-11）：attachments 能力键探测 OK（taskqueue 分片 REQUIRES 含 attachments、missing=[]）；seam 在面板/拦截两条入队路径上实存图并经派发消息 image 块回落（scripts/taskqueue-attachments-vm-e2e.mjs 24/24）；换码 SHA256 与源一致。

## [0.1.29] - 2026-12-11

- 随插件 UI 内核 v5 发版：设置面内嵌内核标记段更新（暗烟玻璃/强调色边缘色散、Tab、行式密度、按钮 28px）；三分类状态色保持既有。

## [0.1.28] - 2026-12-08

### 修复
- **内部 VERSION 常量对齐 package.json（0.1.26→0.1.27）**：自我上报版本过期，面板版本读数失准；仅版本字符串，行为不变。

### 变更
- **已接入插件清单三分类配色（用户 2026-12-08 裁定）**：非三态（OK/DEGRADED/BLOCKED）之外按 kind 拆三分类并各自配色——无需适配(NA/纯共享库)=蓝、未适配(UNFIT 真实插件未参与探测)=灰青、未加载(not-loaded/被版本门停用)=灰。面板摘要（hintText）、清单区计数 chip、每行状态徽标（`hc-st` data-state）与详情段徽标文案全部改中文分类标签（不再裸显示 `NOT-INSTRUMENTED` 等英文 raw state）；count chip 值同步着色。筛选与搜索口径不变。

## [0.1.27] - 2026-12-08

### 变更
- 设置界面样式统一 P1：页壳改为共享内核标记段；详情段与面板页适配开关/状态行改用 cfg-* 基元（data-hc-* 锚点全部保留），开关统一 role=switch 与 38x21；删除向非本插件详情页注入的重复入口行（本插件页入口行保留）；设置页新增“界面”组全局设置面板透明度滑块（15 至 90、默认 35，localStorage 键 dsh-pp-surface-alpha，拖动实时重算八层表面与最坏背景对比度读数，缺失时内核默认值兜底）；服务端逻辑与 RPC 不变。

## [0.1.26] - 2026-12-07

### 修复

- **真机热关开漏挂路由**：`fetchRouteSet` 改为**每次 apply 重置**。Plugin Manager 对 entry 关再开（`set_plugin` / `set_bundle` 关再开）在模块未被 HMR 替换时会复用同一模块实例，模块级 `fetchRouteSet` 仍记着上一代路径 ⇒ `ensureFetchRoute` 误判 `already` 不补挂 ⇒ `/api/host-compat/*` 全 404（真机读数：0.1.25 关再开 `include:host-compat` 后状态报「第2代 收养7/恢复7」但 HTTP 仍 404）。真 HMR 模块替换会重新求值模块、天然为空，本重置对两种路径都正确。
- 判据：`selftest-selfheal.mjs` 新增 B8（同模块 re-apply 正控，0.1.25 必红）⇒ 21/21 通过。

## [0.1.25] - 2026-12-07

### 修复

- **注册自愈（遗留 196）**：`compatBus` 端点注册表与就绪订阅状态改为 `globalThis` 单例（`Symbol.for("@ericality/dsh-host-compat/compat-bus/v1")` / `…/ready-state/v1"`）。热重载（HMR / Plugin Manager 换代）后新版 apply 会**收养**旧注册表并自动补挂 `/api/host-compat/*` Fetch 路由，消费方（notice-banner 6 个端点、bg-image 1 个）无需重注册、也无需重启；顺带修复 `flushFetchRoutes()` 用裸 handler 注册路由（会把 endpoint 当 payload）的潜在 bug。
- 新增 additive 面：`compatBus.unregisterEndpoint(name)`、`compatBus.busStats()`；`status` 载荷新增 `bus` 读数（代数 / 收养端点 / 恢复路由数）。
- 附带：就绪订阅（`readyStats`）跨模块代际共享，消费者注册的 `onReady` 回调不会随中间件换代失联。

### 变更

- 工具/插件开关迁到「预设工作室」：本包移除左栏页「助手模式」tab（工具限制改由 preset-studio 的预设级工具策略 + tag 分组提供）；`assistant.get` / `assistant.set` 端点与 `assistant-guard` 导出保留（旧配置只读迁移用，不再由问答助手预设挂载）。

## [0.1.24] - 2026-12-06

### 变更

- 问答助手 preset 迁至 `@ericality/dsh-preset-studio`（预设改由「预设工作室」托管，规则可在界面编辑）：本包删除 `preset-assistant` 声明，避免同 id 重复注册；`assistant-guard`、`assistant-session-rename`、`assistant-tools` 等导出保留，供工作室托管的问答助手引用。`VERSION`/`GUARD_VERSION` 同步 0.1.24，其余行为不变。

## [0.1.23] - 2026-12-06

### 修复

- 修复 0.1.22 的 preset 装配失败：`tool-fs` 补 `applyPatch: false`、`tool-fs-search` 补 `sampleOverCapGlobResults: false`（与官方 standard preset 同配置）。否则创建问答助手会话时报 `agent-preset/invalid`，助手 preset 无法使用。

## [0.1.22] - 2026-12-06

### 新增

- 问答助手 preset 补齐常用能力（用户要求「文件读写都应该有」）：实际装入 `dsh-tool-fs`（read/write/edit/apply_patch/read_image）、`dsh-tool-fs-search`（glob/grep）、`dsh-tool-bash`、`dsh-tool-present` 与本包的 `assistant-session-rename`（session_rename 改会话标题）；白名单同步加入 write/edit/apply_patch；persona 口径更新（可在工作区读写文件、执行 python/SVG 绘图并用 present 展示）。

## [0.1.21] - 2026-12-06

### 修改

- 助手白名单扩容（用户补充：能力开放太少）：在联网搜索/抓取/提问之外，保留 `read`（读文件）、`glob`/`grep`（查找工作区文件）、`read_image`（看图片）、`bash`（执行 python 或生成 SVG 等）、`present`（展示文件）、`session_rename`（改会话标题）；其余宿主工具（团队任务板、子 agent、任务队列、定时、目标、插件管理等）仍固定屏蔽。

## [0.1.20] - 2026-12-06

### 新增

- 助手模式工具面白名单化（用户要求）：问答助手会话只保留 `web_search` / `web_fetch` / `ask_user_question` 三个宿主工具；插件工具与 MCP 工具（`mcp__<server>__*`，按 server 分组，含内建 MCP 资源工具组）默认整体屏蔽、可在面板逐组打开；命令执行、文件读写、团队任务板、子 agent、任务队列、定时任务、目标等宿主内建工具固定屏蔽（新工具自动落入屏蔽，无需维护表）。
- `assistant.get` 新增 `mcp`（分组清单与汇总）与 `host`（宿主内建工具计数/示例/白名单）载荷；面板「助手模式」新增 MCP 分组清单与「宿主内建工具（固定屏蔽）」行，摘要同步。

## [0.1.19] - 2026-12-06

### 修复

- 修复 0.1.18 回归：助手模式逐项开关点击后无法真正启用插件（点击回调把“当前屏蔽态”当成“目标屏蔽态”传入，等价于点完又屏蔽回去）。现回调传目标态 `!blocked`，打开开关即保存为该插件在问答助手中启用。

## [0.1.18] - 2026-12-06

### 修改

- 助手模式逐项开关语义反转（用户反馈）：**打开＝在问答助手中启用该插件**，默认全部关闭即全部屏蔽；此前“打开＝开始屏蔽”有歧义。行内新增「已启用 / 默认屏蔽 / 固定屏蔽」状态徽标，摘要、总开关说明、脚注与无障碍标签同步；服务端端点与 ui.json 的 allowed 语义不变，标准会话不受影响。

## [0.1.17] - 2026-12-06

### 新增

- 助手模式：面板新增「助手模式」tab（功能总开关、非官方插件默认全部屏蔽、可单项手动开启、配置持久化）；新增 assistant agent preset（问答助手：短提示词、官方联网搜索与抓取、自动压缩、受限工具）；新增 /api/host-compat/assistant.get|set 端点与 preset 作用域限制插件。

### 修改

- 面板开关等交互控件强调色改为本包自身强调色，勾选与未勾选在浅色与深色下均可辨；修复选中态对比过低导致状态不可辨。

## [0.1.16] - 2026-12-06

### 变更

- 发布通道迁移试点：改由 npm 可信发布（GitHub Actions OIDC）发布。无功能变更，代码与 0.1.15 相同。

## [0.1.12] - 2026-12-05

### 新增

- 左栏「宿主适配层」面板页新增「已接入插件」清单区：顶部摘要（总数、OK、DEGRADED、BLOCKED、未适配、库与未加载）与刷新按钮；刷新优先走 `/api/host-compat/status`，失败回落旧通道 `/host-compat/status`。
- 筛选（全部、只看非 OK、只看插件、只看库与未加载）与关键词搜索（匹配 id、version、note、missing，大小写不敏感）。
- 逐行展示状态徽标、插件名、版本、类型（插件、库、未加载）、缺失能力、备注与探测时间；读取中、尚未探测、读取失败（含错误码与重试）三态文案，筛选无匹配给可读空态。

### 修改

- 刷新失败保留上一次成功读取的数据，只增加一条可重试的错误条；非三态状态用中性徽标，不冒充 DEGRADED。
- 只改客户端展示层：入口仍默认隐藏，详情页适配状态段与既有卡片未改；服务端仅将版本号升到 0.1.12，状态文件结构、RPC 载荷、能力键与 seam 未变。
- 行内探测时间取状态聚合 `probedAt`（RPC 载荷未下发逐行值）并标 `†`；载荷将来带逐行值时显示自身。

## [0.1.11] - 2026-12-03

### 修改

- `hostScroll.toBottom` 改为「只补卡片顶出来的那一段」：判据从「输入后 800ms 闸门 + 惯性突发合并 + 25px 近底 + selfSend 例外」改为**记录上一次容器滚动后的真实 slack**，只有 `lastSlack ≤ 1px`（读者在卡片出现前真在底）才写一次 `scrollTop`；读者上滚过（哪怕 2px）⇒ `did:false, gated:"reader-off-bottom"`，不重试、无时间窗、无近底阈值。`intentGateMs` 仍接受但不生效（旧消费方兼容）。`read()` 的 `atBottom` 同步收紧到 1px。诊断面改报 `lastSlack/atBottom`，删 `gateMs/bursts/intentBottom`。

## [0.1.10] - 2026-11-29

### 新增

- 适配状态新增分类（插件、共享库、已装未加载），面板按分类展示。
- 页面没有待滚动卡片时，补滚相关能力标记为待命，并在详情中说明。

### 修改

- 降级只统计 DEGRADED 与 BLOCKED；未适配、共享库与未加载条目单列，不清零也不隐藏。
- 状态卡与面板摘要文案同步新分类。

## [0.1.9] - 2026-11-28

### 修改

- 插件图标与强调色改为家族配色，随浅色与深色主题自动切换。
- 运行期自报版本号与包版本对齐，状态页显示的版本更准确。

## [0.1.8] - 2026-11-27

### 新增

- 插件页新增「宿主适配层」入口与统一页壳；入口开关默认关闭，关闭时收进「更多」菜单。

### 修复

- 「更多」菜单中自建入口排在官方入口之后的问题。

## [0.1.4 至 0.1.7] - 2026-11-27

### 修改

- 兼容总线端点注册、插件页配置段入口与界面偏好读写等连续改进。

### 修复

- 连续修订加载状态与适配详情展示中的若干问题。

以上版本为连续补丁，逐版记录未留存。

## [0.1.3] - 2026-11-25

### 修复

- 启动早期把尚未就绪的宿主服务误判为缺失，导致其他插件误报降级的问题。

## [0.1.2] - 2026-11-25

### 新增

- 智能体团队能力探测与团队成员判定接口，团队信息经本包中转。

### 修改

- 适配声明与宿主版本范围更新，覆盖当前宿主版本线。

## [0.1.1] - 2026-11-24

### 新增

- 首个公开发布版本：宿主能力探测、三态降级、共享函数接口、适配状态汇总与查看。

## 早期版本

- 0.0.0-stage、0.1.0：早期试用版本，逐版记录未留存。

## 0.1.13 — 2026-12-06

- 新增「适配开关」区（插件详情页 host-compat 段顶部）：两个开关，默认值按宿主版本门控。
  - 旧内核弹层修复：浏览器不支持 CSS 锚点定位时（macOS 15 / iOS 18 Safari），由客户端加载 `assets/anchor-fix.js` 把模型/推理菜单、账号菜单、命令菜单等 portal 弹层摆回触发元素旁。仅 0.2.2-rc.5 默认开启，其他版本默认关闭（可手动开）。
  - 新会话默认开启团队协作：宿主侧 `agent/created` 钩子，仅对新建根会话且尚无 `team/mode` 选择时追加开启事件。同样只对 0.2.2-rc.5 默认开启。
- 新增只读静态资源路由 `/host-compat/assets/anchor-fix.js`（webServer 前缀路由；只下发白名单文件）。
- `ui.get` / `ui.set` 载荷追加 `stored` / `defaults` / `hostVersion` / `versionMatched`；新增字段 `ui.anchorFix`、`ui.teamDefault`（布尔或 null=恢复版本默认）。
- 版本未适配（非 0.2.2-rc.5）时两个功能默认关闭，且弹层修复脚本不下发。

## 0.1.14 — 2026-12-06

- 插件详情页把「适配开关」与「适配状态」拆成两个 tab（用户要求：配置项与现有面板分属不同 tab）：
  默认落在「适配开关」tab（打开详情即可见两个开关）；「适配状态」tab 保持原状态行/自检面。
- 服务端仅版本号变更；无数据迁移。

## 0.1.15 — 2026-12-06

- 团队默认开启修复：Web 端「新会话」常复用已存在的空白会话（agent 创建 source=resume），0.1.13/0.1.14 只认 startup 导致漏开；现接受 resume，但仅当会话从未跑过回合（无 turn/start）且无 team/mode 选择时生效，真旧会话不动。
- 插件自身设置界面（左栏「宿主适配层」页）也分两个 tab：「适配开关」（默认）与「已接入插件」（原清单面板），与详情页 tab 口径一致。
- 服务端版本号与钩子逻辑变更；无数据迁移。
