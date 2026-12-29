# 更新日志

## 0.1.11 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.1 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 0.1.10 字段登记 defaultCollapsed（2026-12-28，117 跨包）：`lib/fields.js` 增 L2 可选键 `defaultCollapsed`（boolean，写入方 cost-ledger/sessions-cost），`OPTIONAL_KEYS` 同步、`validateEntry` 校验 boolean；供 117 渲染契约 `nbInitialCollapsed` 使用（与 `foldable` 正交）；旧卡/旧写入方零影响，0.4 兼容批消费方见 cost-ledger 0.7.3 / sessions-cost 0.3.32。

## 0.1.9 dsh 0.4 兼容（2026-12-28）：engines.dsh / peerDependencies / dshCompat.host 追加 `^0.4.0-rc.1`，cordis 追加 `~4.3.0`（保留原范围）；仅声明与 README/手册同步，无代码、导出与行为变化；消费方回归见各消费包。


本文件记录 @ericality/dsh-banner-kit 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。
## 0.1.8 文档修正（2026-12-22）：README 安装命令版本号由误留的 0.1.1 更正为 0.1.8；兼容性声明补全为 DSH 宿主 `^0.2.2-rc.1 || ^0.3.0-rc.1`（与 engines/peerDependencies 双口径一致）。无代码、行为、导出与依赖变化；0.1.7 的功能与判据不变（注册表单测 27/27）。

## 0.1.7 条幅类型注册表（2026-12-22，方案 B · 遗留 307）：新增 `lib/types.js` 与导出 `BANNER_SURFACE`、`BANNER_LIFECYCLE`、`BANNER_FAMILIES`、`listBannerTypes`、`getBannerType`、`registerBannerType`、`isBannerFamily`、`normalizeBannerType`；内置 10 族作为注册项（family/图标/徽章/浅深色板/priority/foldable/surface/lifecycle/renderer），`restart` 声明 `surface:"pinned"` + `lifecycle:"active"`（终态相位 resumed/cancelled/timedout/invalid/done/failed；**error 按用户 2026-12-22 裁定保留显示**，为终态例外直到手动重启/刷新）并含 `install` 变体（仅覆盖 label「优雅安装」+ renderer install，不覆盖色板与图标 ⇒ 与 restart 同色同图标，family 仍 restart）；`emit` 的 family 校验改按注册表，未注册仍以 `bad-entry:bad-enum:family:<值>` 拒收；条目键集零变更（fields.js 不动），旧卡/旧客户端零影响。

## 0.1.6 dsh 0.3.0-rc.1 兼容（2026-12-14）：engines.dsh / peerDependencies / dshCompat.host 声明扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」（cordis ~4.1.0 || ~4.2.0、dsh-tools 0.2.2-rc.1 || 0.3.0-rc.1，宿主包 peer 与 engines 同步双口径）；无功能、UI 与默认值变化。

## [0.1.5] - 2026-12-08

### 新增

- 字段登记 `panelPhase`（L4c 可选键，string）：重启卡真实相位。旧客户端（notice-banner ≤0.11.82）不认识 confirm/confirm-force/draining/resumed，写入方（dsh-graceful-restart 0.4.0）把 `phase` 写旧客户端可读的兼容别名、真实相位写 `panelPhase`，新客户端按 `panelPhase` 渲染、缺省回退 `phase`；未登记时 emit 会以 `bad-entry:unregistered-key:panelPhase` 整卡拒收。仅登记可选键，旧卡/旧写入方零影响。

## [0.1.4] - 2026-12-07

### 新增

- 字段登记 `queueOrigin`（L3 可选键，enum user|dispatch）：任务队列用于标记「用户主动/派发回执」来源的队列卡，供 notice-banner 落当前回合尾并豁免折叠；未登记时 emit 会以 `bad-entry:unregistered-key:queueOrigin` 整卡拒收（任务 #400 批实测）。仅登记可选键，旧卡/旧写入方零影响。

## [0.1.3] - 2026-12-06

### 变更

- 发布通道维护：本版无功能变更，仅补 npm 可信发布首次激活（2026-12-06）。

## [0.1.2] - 2026-12-01

### 修改

- 依赖声明改为自动安装：自有共享库从 peerDependencies 移入 dependencies（安装本包时自动带齐；缺可选配套按降级处理，不再出现缺库或空列表）。

## [0.1.1] - 2026-11-29

### 修改

- 宿主共享底座改为 peer 范围声明，由 profile 顶层提供单实例。

## [0.1.0] - 2026-11-24

### 新增

- 首个正式版本：两个横幅事件类型的幂等注册与横幅发送。
- 统一横幅条目的构造、校验、合并、替换序号与可见性筛选等纯函数面。

## [0.0.0-stage] - 2026-11-24

首次发布前用于验证发布流程的预发布占位版本。
