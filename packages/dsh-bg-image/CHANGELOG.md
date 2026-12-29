# 更新日志

## 8.1.29 兼容 host-compat 0.2.0（2026-12-29）

- 依赖声明：`@ericality/dsh-host-compat` 范围放宽为 `>=0.1.1 <0.3.0`，以兼容 host-compat 0.2.0（默认停写汇总镜像，方案 A）；仅元数据/版本声明，无运行时代码变化。

## 8.1.28（2026-12-28，dsh 0.4 适配）

- R1 锚点：`lib/client.js` 新增 `findComposerSeat()` / `findViewArea()`，优先 0.4 语义锚点 `[data-composer-seat]` / `[data-conversation-scroll]`，跨哈希回落 `_composerSeat` / `_viewArea` 类后缀，最后回落旧哈希 `.wSkVaW_composerSeat` / `.wSkVaW_viewArea`；三处调用（`layoutCredit` 两处、`attachCreditObserver` 一处）全部改走 helper；`ensureHostCanvas` 既有 `[class$='_frame']` 兜底保留。
- 详情页配置项下线：不再注册 `plugins.bundle.config`；左栏页与入口开关原分工不变。
- 判据：`node --check lib/*.js`；`probes/bg-image-anchor-test.mjs` 14/0（语义优先/跨哈希回落/旧哈希兜底/无裸旧选择器/左栏页在）；`probes/wallpaper-path-test.mjs` 15/15。
- 未核：0.4 VM/真浏览器壁纸与正文 `paddingBottom` 预留实测；`data-conversation-scroll` 与旧 `.wSkVaW_viewArea` 几何等价性；macOS/Windows 未核。

## 8.1.27 跨平台相对路径修复（2026-12-23）：修复 Windows 下子目录壁纸的列表/黑名单/收藏夹/自定义列表失配——`lib/wallpaper.js` 的 `collectImages`、`getFolderWallpaper` 与 `/wallpaper-list` 原直接产出 `path.relative` 结果（Windows 为 `2022\2022-01\a.jpg`），而列表/黑名单/收藏夹经 `normRelPath` 统一存 `/`，`selectPool` 的 `set.has`/`black.has` 永不命中，导致黑名单失效、收藏夹/自定义列表为空后回落全库随机、`folderCache.name === rel` 删除缓存失配。现新增 `toPosixRel(rel, sep = path.sep)`（可注入 sep 供离线测试模拟 Windows），三个相对路径产出点统一转 POSIX `/`；`selectPool` 对文件键与列表/黑名单两侧同样归一后比较。不改列表文件格式/配置键/RPC/UI；`normRelPath` 仍是唯一路径安全校验入口。探针 `probes/wallpaper-path-test.mjs`（15 项，含 helper 注入 sep、selectPool 对撞、真实目录 listImages/getFolderWallpaper）；旧码 8.1.26 负控 6/15（9 FAIL），本版正控 15/15。Windows 真机列表/黑名单/收藏夹复验待 DeskTopSHA 回执。

## 8.1.26 关闭整页强调色底（2026-12-16）：内核 `--pp-l0` 深浅默认改为 0%（页面整块强调色遮罩关闭，透出壁纸/宿主底）；卡片/输入框描边、行底、界面透明度不变；功能、配置键、RPC 不变。

## 8.1.25 dsh 0.3.0-rc.1 兼容（2026-12-14）：engines.dsh / peerDependencies / dshCompat.host 声明扩为「^0.2.2-rc.1 || ^0.3.0-rc.1」（cordis ~4.1.0 || ~4.2.0、dsh-tools 0.2.2-rc.1 || 0.3.0-rc.1，宿主包 peer 与 engines 同步双口径）；无功能、UI 与默认值变化。

## 8.1.24 入口开关归位（2026-12-11）：登记 sidebarEntry 到宿主适配层顶部汇总条；本页入口行随内核 v12 压到 28px 单行。

本文件记录 @ericality/dsh-bg-image 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [8.1.6] - 2026-12-11

### 修复
- 侧栏底部账号行上方横带（Windows 真机报，Web 与 macOS/Linux 同缺陷）：宿主 0.2.2-rc.5 起侧栏底部渐隐类由 _fade 改名为 scrollFade，8.0.6 的 [class*="_fade"] 选择器失配，渐隐仍按 sidebar-fill 画成一条不透明横带。修法为在侧栏内取消 scrollFade 渐隐，精确 .wtg9ga_scrollFade 与语义 [class*="scrollFade"] 双写，无平台门控（三端同源缺陷）。
- 说明：Windows 端 8.1.5 最终验收三项异常全部通过（进程级重开、深浅主题、侧栏三态、对话页与插件页、pageerror 0）；本版只含该横带修复，不改 8.1.5 的三段 Windows 规则。

## [8.1.5] - 2026-12-10

### 修复
- Windows 桌面壳（DSH Desktop；html 带 data-windows-titlebar 与 data-platform=win32）左侧栏两处显示异常：折叠后展开按钮被侧栏列的 backdrop-filter 包含块困在 0 宽列内并被 overflow 裁掉，表现为侧栏消失且无法呼出；侧栏内层根节点的透明规则原先只挂在宿主条件类 quietBars 上，指针移入后该类被摘除、宿主原底色露出。修法为 Windows 双门控下取消侧栏列 backdrop-filter，并让侧栏内层根节点常驻透明；精确类名与语义后缀双写，Web 端零影响。
- 按宿主类名换代补 Windows 会话页根节点精确类（.an3WzG_root）透明规则，作为正文背景偶发失效的潜在面补名。该现象真机仅冷启动瞬态复现（插件 CSS 注入前 44 到 142ms 宿主首帧不透明底），持续失效未复现，列观察项。
- 说明：Windows 端真机期观测；三项异常中两项修复通过，第三项瞬态归因为插件 CSS 注入时序，未改宿主包。

## [8.1.4] - 2026-12-08

### 变更
- 设置界面样式统一 P3（docs/协作任务/插件样式统一/计划.md#e.）：设置面按路线 B 重排为纵向 cfg-section/cfg-fields（外观/来源/图片列表/高级），删除 8.1.0 四 Tab（tab/tablist/tabpanel 全 0）；模式改 cfg-options/cfg-option、滑块保留原生 range（32 高/accent）、下拉改 cfg-select、输入改 cfg-input、布尔项改 cfg-switch；图片列表筛选改 cfg-select、行改 cfg-list/cfg-row、批量动作 cfg-actions；高级区改 cfg-field/cfg-input/cfg-switch 与 cfg-btn-primary。settings 内核用静态 98 条快照（独立 id），buildRestCss 动态模板内设置 UI 静态样式替换为 60 行 owner 例外（每条带 .cfg-card[data-cfg-root] 前缀）；背景层/遮罩/预览/缩略图动态 CSS 零改动。功能、配置键与 RPC 端点不变。

## [8.1.3] - 2026-12-07

### 修复

- compatBus 消费方 dispose 注销（2026-12-07 插件治理批）：`bg-image/seam-state` 端点注册成功即记名；`ctx.effect` 清理函数在 fiber 卸载/重载时用当前 `ctx.get("compatBus")` 调 `unregisterEndpoint` 注销，幂等、绝不 throw、先置 stopped 防退避定时器补注册；bus 缺失时返回 `{ok:false, reason:"no-bus"}`。此前卸载/禁用后全局端点表留陈旧 handler。判据 `scripts/tasks/2026-12-07-plugin-lifecycle/dispose-unregister.mjs` B1 至 B4，撤注销开关必红。

## [8.1.2] - 2026-12-06

### 变更

- 插件控件强调色统一（2026-12-06 夜间批）：开关、复选、选中 tab、主按钮统一使用本包自身强调色（浅/深双值 light-dark），勾选与未勾选在浅色与深色下均可辨；无功能变更。

## [8.1.1] - 2026-12-04

### 修复

- macOS/Windows/Linux 桌面版（DSH Desktop）对话页整片无壁纸：会话页根节点自绘不透明主题底色，盖住 body 里负 z-index 的壁纸层；8.0.16 只清了中栏/右栏列容器，本版补清会话页 root（精确类名 + `:has` 语义兜底双写，仅带 `data-platform` 的桌面壳生效，Web 端零影响）。
- 客户端 bundle 热更新（HMR/插件升级）重复执行 `apply()` 时图层叠加（两层 50% 遮罩等效 75% 变暗、壁纸发黑）：`apply()` 开头先清理本插件自有的背景层/遮罩/介绍与样式，冷启动时无旧节点、等价空操作。

## [8.1.0] - 2026-12-04

### 新增

- 设置卡与「壁纸」页改为 4 个标签页：外观 / 来源 / 图片列表 / 高级，一屏一件事，不再需要长滚动，原折叠组与折叠段全部取消。
- 壁纸库目录（baseDir）移到「来源」页第一项，新增「选择…」按钮调用宿主系统目录选择器（macOS 系统面板 / Windows 文件夹窗口 / Linux zenity；桌面版优先 preload，本机 Web 走 uiWorkspace），改动后自动保存并校验目录可读性与图片数量。
- 子目录新增「选择…」：所选目录必须在壁纸库目录内，越界直接拒绝并提示；手填仍保留并同样校验。
- 自定义图片模式改为「图片链接」与「本机图片」并列，选中本机图片后显示缩略图、文件名、大小与清除按钮。
- 路径字段新增校验高亮：绝对路径格式、目录不可读、子目录越界等情况即时标红/标绿并给出原因；远程浏览器下目录选择器降级为明确提示 + 手填校验。

### 修改

- 配色统一为单一青绿强调色（按钮/分段选择/滑杆/选中态），去掉品牌蓝与其它杂色；桌面宽屏两列、手机单列。
- 文案精简：长段说明收进「?」提示或缩短为一行，低频参数集中在「高级」页。

### 修复

- macOS/Windows/Linux 桌面版（DSH Desktop）页面右侧整片不显示壁纸（同 8.0.16）：补 centerCol/rightbarCol 透明覆盖，仅在带 data-platform 的桌面壳内生效。

## [8.0.16] - 2026-12-04

### 修复

- macOS/Windows/Linux 桌面版（DSH Desktop）页面右侧整片不显示壁纸：桌面壳给文档根加 data-platform，宿主 ui-layout 在桌面分支把中栏/右栏画成不透明主题底色，盖住 body 里负 z-index 的壁纸层；本版在宿主覆盖清单补 centerCol/rightbarCol 透明规则，仅在带 data-platform 的桌面壳内生效，Web 端不受影响。

## [8.0.15] - 2026-12-01

### 修改

- 依赖声明改为自动安装：自有共享库从 peerDependencies 移入 dependencies（安装本包时自动带齐；缺可选配套按降级处理，不再出现缺库或空列表）。

## [8.0.14] - 2026-11-29

### 修改

- 与共享底座的依赖声明改为 peer 范围，避免重复安装共享库。

## [8.0.13] - 2026-11-28

### 修改

- 插件图标与强调色改为家族配色，随浅色与深色主题自动切换。

## [8.0.7 至 8.0.12] - 2026-11-27

### 新增

- 插件页新增「壁纸」入口与统一页壳；入口开关默认显示，关闭时收进「更多」菜单。

### 修改

- 配置卡按基础、画面细节、壁纸来源分组折叠，并适配窄屏布局。
- 左侧栏面板背景、遮罩与图标等连续修订。

以上版本为连续补丁，逐版记录未留存。

## [8.0.6] - 2026-11-26

### 新增

- 新增遮罩色调、亮度、饱和度、填充方式与暗角参数，默认值与旧版观感一致。
- 壁纸磨砂合并为单一参数，旧的双模糊配置按等效强度自动迁移。
- 左侧栏不透明度与磨砂回到基础组，桌面侧栏与手机抽屉都生效。
- 设置卡改为三组折叠，默认展开基础组。

### 修复

- 左侧栏底部出现白带的问题。
- 左侧栏面板背景与手机抽屉透明导致文字不清的问题。
- 旧配置里比例制数值被按百分比读取、遮罩浓度异常的问题。

### 修改

- 壁纸页、左侧栏与设置行统一使用家族图标。

## [8.0.5] - 2026-11-26

### 修改

- 遮罩改为单层整屏遮罩加独立壁纸层，不再按页面逐套生成。

### 修复

- 自动化任务页整块变暗、插件页头部黑带、聊天页横向分界等遮罩误伤问题。

## [8.0.4] - 2026-11-25

### 修复

- 遮罩兜底逻辑误选全屏浮层，导致整页内容被压暗的问题。

## [8.0.3] - 2026-11-25

### 新增

- 页面级遮罩兜底扫描，插件列表与设置页也能正确铺上遮罩。
- 首帧遮罩优先，减少页面切换时短暂露底。

## [8.0.2] - 2026-11-25

### 修复

- 遮罩层丢失、每日壁纸内网与外网双源丢失、外网图片压缩失效三项旧特性回归问题。
- 恢复默认参数时空操作、旧配置单位不一致导致的观感异常。

## [8.0.1] - 2026-11-25

### 修改

- 遮罩浓度单位统一为百分比，历史比例值自动换算。
- 壁纸来源与每日源配置读回口径校正。

## [8.0.0] - 2026-11-24

### 新增

- 合并原独立壁纸插件：三种壁纸模式、七个同源壁纸接口与单份配置。
- 新增文件夹随机与每日壁纸双源支持，Bing 每日壁纸改为直连获取。
- 旧版壁纸设置与图片列表在首次启动时自动迁移并保留备份。

## 早期版本

- 3.0.0 至 7.8.0：早期独立壁纸插件版本，逐版记录未留存；已知版本号 3.0.0（2026-09-07）、7.6.1、7.6.2、7.7.0、7.7.1、7.8.0，其中 7.6.1 为后续合并的基线。
