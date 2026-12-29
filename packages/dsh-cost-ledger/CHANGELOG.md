# 更新日志

## 0.7.4 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.1 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 0.7.3（2026-12-28，dsh 0.4 适配）

- 117：ledger 卡 payload 新增 additive 字段 `defaultCollapsed: settings.defaultCollapsed === true`；保留 `foldable: settings.defaultCollapsed === true` 兼容旧渲染方。与 notice-banner 0.14.0 `nbInitialCollapsed` 对齐：有 `defaultCollapsed` 按它初始折叠，缺省回落旧 kind 规则。
- **跨包依赖（已补）**：`defaultCollapsed` 已在 `dsh-banner-kit` 0.1.10 登记（`lib/fields.js` FIELDS、`OPTIONAL_KEYS`、`validateEntry` 类型校验）；banner-kit 探针 `default-collapsed-field-test.mjs` 16/0 含跨包现读。
- 详情页配置项下线：不再注册 `plugins.bundle.config`；左栏页与入口开关原分工不变。
- 0.4 兼容回归：事件面与 v4 会话布局 0.4 未变（findings-server）；本包仅声明/详情页/117 改动，无其它代码改动；0.4 新检查点对补账口径仍待 VM 观测。
- 判据：`node --check lib/*.js`；`probes/default-collapsed-117-test.mjs` 5/0；`probes/sqlite-store-test.mjs` 43/43。
- 未核：0.4 VM/面板/补账；`sqlite-migrate.mjs` 需参数未作为本轮判据。

## 0.7.2 跨平台路径修复（2026-12-23）：修复 Windows 旧 JSON 自动迁移备份/留档失败（与 taskqueue #509 同型）——`lib/sqlite-store.js` 的 `backupLegacyFiles` 与 `archiveLegacyFiles` 原先用 `p.split("/").pop()` 取文件名，Windows 原生 `C:\Users\…\cost-ledger.json` 切不出文件名，`join` 拼出含 `:` 的非法目标，`copyFileSync`/`renameSync` 报 ENOENT，导致备份失败、自动迁移失败、不生成 `cost-ledger.db`（DeskTopSHA 遗留 B-74）。现两处统一改用 `node:path` 的 `basename(p)`（保留备份 key 前缀与 `replace(/^([a-z]+)-/, "")`），不手写分隔符、不为平台加分支；表/SQL/RPC/配置键/UI/降级语义不变。探针 `probes/sqlite-store-test.mjs` 增静态守卫（备份/留档两函数须 `basename(` 且禁 `split("/")`）；旧码 0.7.1 负控 41/43（2 条静态守卫 FAIL），本版正控 43/43；`node --check` 通过。Windows 真机迁移与重启复验待 DeskTopSHA 回执。

## 0.7.1 独立性加载与留档 manifest 合并修复（2026-12-17）：`lib/sqlite-store.js` 对 helper `@ericality/dsh-sqlite-store` 的静态 import 改为顶层动态 `const { openStore } = await import("@ericality/dsh-sqlite-store")`（满足独立性审计 S3；helper 缺失时 `sqlite-store.js` 加载失败仍由 `index.js` 的 `await import("./sqlite-store.js")` catch 转为 degraded，旧 JSON 只读应急、写操作明确报错，行为与 0.7.0 收紧口径一致）；修复 `archiveLegacyFiles` 的 `migration-manifest.json` `files` 合并：旧实现把 `prev.files`（对象数组）直接交给 `new Map([...prev.files, ...moved...])`，二次留档/已有库再启动时 `new Map` 按键取到 `undefined`，JSON 落成 `[null]`（旧项全丢）；现按 `key` 建 Map（过滤 null/无 key 项）再叠加 `moved`，保留旧项顺序、同 key 更新原位、新项追加。探针新增 S3 动态加载与二次留档/追加合并断言（无 --real 41/41，`--real` 43/43）；版本 0.7.1，RPC/配置键/UI/产品语义不变。

## 0.7.0 持久化切 SQLite（2026-12-17）：账本、设置、UI 偏好与额度状态迁至 SQLite（`plugin-data/cost-ledger/cost-ledger.db`，WAL + `synchronous=FULL`、0600、`application_id=CLED`、schema 1）；表 `ledger_sessions` / `ledger_entries`（`UNIQUE(session_id, turn)`，payload 保留完整条目）+ KV（`settings` / `ui` / `quota-state`）；账本按会话/回合增量 diff 写入，事务 `BEGIN IMMEDIATE`。首次启动自动迁移旧 JSON（迁移前备份 `backup-sqlite-migration-<UTC>/` → 临时库导入 → 全量对撞（sessions/entries/总额/settings/ui/quota/抽样）→ checkpoint → rename → 旧 JSON 只读归档 `legacy-json/`）；坏库降级只读旧 JSON 且不写回旧 JSON，状态面板 `DEGRADED`；提供 `sqlite-migrate.mjs` status/convert/verify/export/rollback/auto-check（回滚优先从 export 目录恢复以保留迁移后数据，DB 三件旁置不删）。依赖新增 `@ericality/dsh-sqlite-store`；RPC/配置键/UI 行为不变。验证：离线探针 40/40（真实数据副本 1056 sessions/7018 entries 迁移对撞）、VM .18 真宿主自动迁移/RPC/重启/坏库/回滚通过；生产读数据以升级当刻为准。

## 0.6.30 关闭整页强调色底（2026-12-16）：内核 `--pp-l0` 深浅默认改为 0%（页面整块强调色遮罩关闭，透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；功能、配置键、RPC 不变。

## 0.6.29 会话面板分栏（2026-12-14）：客户端向官方 0.3.0 会话面板注册「费用账本」静态分栏（conversation.session.panel.section，id=cost-ledger、order=120），三行读数＝本会话合计／本回合增量／账本记录；数据复用回合卡同一 RPC（cost-ledger/history），分栏仅在面板打开时挂载并 20s 轮询，无记录时不渲染；英文词典同批补齐；不新增宿主接触点、不删横幅链；VM 真实 0.3.0 宿主验证 pageerror 0。

## 0.6.28 dsh 0.3.0-rc.1 兼容（2026-12-14）：engines.dsh / peerDependencies / dshCompat.host 声明扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」（cordis ~4.1.0 || ~4.2.0、dsh-tools 0.2.2-rc.1 || 0.3.0-rc.1，宿主包 peer 与 engines 同步双口径）；无功能、UI 与默认值变化。

## 0.6.27 入口开关归位（2026-12-11）：登记 sidebarEntry 到宿主适配层顶部汇总条；本页入口行随内核 v12 压到 28px 单行。

本文件记录 @ericality/dsh-cost-ledger 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.6.10] - 2026-12-08

### 变更
- 设置界面样式统一 P1：页壳与设置卡改为共享内核标记段（page 28 条、settings 98 条），单一源 shared/ui 两 CSS 同步并门禁；布尔项改 role=switch、主按钮强调色实底、补聚焦态、半透明表面与全局透明度变量；领域样式 21 条保留标记段外；功能、配置键与 RPC 端点不变。

## [0.6.9] - 2026-12-07

### 修复

- 横幅可用性判定（任务 #391）：依赖提醒与降级气泡不再只看横幅插件是否安装（`__DSH_NOTICE_CLIENT_VER__`），改为消费横幅渲染器发布的 `window.__DSH_NOTICE_HEALTH__` 实际健康态——横幅装了但读通道坏（host-compat 端点丢失、store 缺 banner-kit、服务未起）时也走文字降级；健康态未知/旧渲染器无该面时保持旧行为不误报。设置卡新增「横幅插件不可用（原因）」分支（`data-cfg-dep-state="unavailable"`），缺失安装时文案与安装命令不变。

## [0.6.8] - 2026-12-06

### 变更

- 插件控件强调色统一（2026-12-06 夜间批）：开关、复选、选中 tab、主按钮统一使用本包自身强调色（浅/深双值 light-dark），勾选与未勾选在浅色与深色下均可辨；无功能变更。

## [0.6.7] - 2026-12-06

### 修改

- 依赖提醒改为单行小字（A 案）：琥珀加粗标题 + 一句影响 + 折叠的安装命令，替换原三行描边告警块。
- 回合尾降级气泡改为左对齐轻量小胶囊，简版标签每回合保留，金额加粗。
- 修复与 balance / graceful-restart / sessions-cost 共用样式标签 id `dsh-cfg-css` 导致 CSS 先加载者独占、其余包不注入的问题（改为各包唯一 id）。

## [0.6.6] - 2026-12-05

### 修改

- **单装不静默（缺横幅卡片插件时）**：未安装 `@ericality/dsh-notice-banner` 时，本插件设置卡顶部显示一行依赖告警并附安装命令；不再出现「功能看起来好好的、其实卡片一张都没出」的静默失效。
- **降级气泡**：缺横幅插件时，每回合在会话末尾渲染一行灰色简版气泡（本回合增量 + 累计金额 + 时刻），数据走本插件自有 RPC `/api/cost-ledger/history`，不读会话日志、不依赖横幅；横幅在位时该气泡恒不渲染（无双卡）。
- 记账、本设置页、`/cost-now` 与 `session_cost` 不受横幅缺失影响（原有行为不变）。

## [0.6.5] - 2026-12-01

### 修改

- 独立性修复：宿主投影缓存（projcache）尚未生成时不再判为能力降级（全新安装首个回合前属正常状态），缓存出现后适配状态自动恢复。
- 依赖声明改为自动安装：自有共享库从 peerDependencies 移入 dependencies（安装本包时自动带齐；缺可选配套按降级处理，不再出现缺库或空列表）。

## [0.6.4] - 2026-11-29

### 修改

- 运行时自检项补回 rpcHandle，与声明的能力集合一致。
- host-compat、banner-kit、cost-pricing 改为 peer 范围声明，由 profile 顶层提供单实例；cost-tree 与 reconcile 仍为精确版本依赖。

## [0.6.3] - 2026-11-28

### 修改

- 图标与主题色改为随明暗主题自动切换。

## [0.4.0 至 0.6.2] - 2026-11-27

### 新增

- 0.4.0：账本卡折叠态新增额度快照，显示账户余额或订阅剩余百分比，取不到时按原因标注。
- 0.5.1：额度来源可在配置卡内手动维护，支持添加、删除与测试取数，失败原因具名。
- 0.4.3：新增插件页左栏入口与统一页面外壳。

### 修改

- 该区间内的其余补丁版本为连续迭代，逐版变更记录未留存。

## [0.3.9] - 2026-11-26

### 新增

- 新增峰谷分段计价：按每次模型请求的结算时刻定档，累计金额等于已结算基数加本回合分段增量。
- 账本卡新增峰谷拆分行与两段算式，无法归属时段的用量按高峰保守计价并标注。

### 修复

- 修复会话跨高峰与低谷时历史用量被按当前时段单价整体重算导致的金额偏差。

## [0.3.8] - 2026-11-25

### 修改

- 恢复旧版卡片的行序与折叠胶囊样式：合计预估与本回合增量并列，含子 agent 时合成团队总量并附分解说明。

### 移除

- 移除团队总费用主数字与团队明细行，保留成员超阈值提醒与降级标注。

## [0.3.7] - 2026-11-25

### 修改

- 主数字改为团队总费用统计：本会话与团队成员费用聚合，另保留本会话明细行；成本树不可用时回退为本会话统计并具名降级。

## [0.3.6] - 2026-11-25

### 修复

- 修复依赖命名空间迁移后团队统计不可用与账本卡团队行缺失的问题。
- 账本数据文件迁入插件数据目录，升级时保留历史账本。

## [0.3.5] - 2026-11-24

### 新增

- 新增插件页配置卡：每会话条数上限、默认折叠与回合卡注入开关，保存后即时生效。

### 修改

- 动态加载的共享库统一到当前命名空间。

## [0.3.4] - 2026-11-24

### 新增

- 主数字标注本会话范围，新增团队附录：团队成员数、团队累计费用与本回合增量。
- 新增成员超阈值聚合提醒，同一窗口内按固定间隔节流。

## [0.3.1] - 2026-09-07

### 新增

- 首次发布：回合结束自动记账、按会话保存的可折叠明细卡与计算过程展示。

## 早期版本

- 0.1.0、0.2.0 至 0.2.2、0.3.2 至 0.3.3：发布前迭代与同期无发布记录的版本，逐版发布记录未留存。
