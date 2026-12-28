# @ericality/dsh-bg-image
> 2026-12-28（v8.1.28）：适配 dsh 0.4；左栏插件页配置项已下线（配置统一在左栏插件页）；含 0.4 锚点与跨哈希兜底。

Full-page wallpaper with daily, folder-shuffle and custom image modes plus frosted-glass overlay controls.

页面背景壁纸：支持每日壁纸、文件夹随机与自定义图片，提供整屏遮罩、磨砂与画面细节参数；设置保存在服务端，所有浏览器统一。

图片列表、收藏与缩略图都由服务端维护，手机与桌面看到的是同一张壁纸。每日壁纸默认直连公共图片源，也可以换成自建源；升级时会自动合并旧版设置并保留备份。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-bg-image@8.1.27
```

需要先安装共享底座 @ericality/dsh-host-compat。

## 功能

- 三种壁纸模式：每日壁纸（默认可换源）、文件夹随机（每次、每天或固定间隔）、自定义图片直链。
- 图片库管理：黑名单、收藏与自定义列表，配合缩略图缓存，所有浏览器共享同一份列表；相对路径统一 POSIX `/`（8.1.27 起 Windows 子目录黑名单/收藏夹/自定义列表与列表对齐）。
- 整屏遮罩：可调不透明度与色调（自动、深色、浅色、自定义色），另有暗角强度。
- 磨砂效果：壁纸磨砂统一控制；左侧栏可单独设置磨砂与不透明度，设为 0 时跟随主遮罩。
- 画面细节：亮度、饱和度与填充方式（铺满、适应、平铺、模糊填充）。
- 设置卡与「壁纸」页分为 4 个标签页：外观 / 来源 / 图片列表 / 高级，窄屏无横向溢出。
- 壁纸库目录与子目录可点「选择…」调用宿主系统目录选择器（桌面版本机弹系统面板，远程浏览器降级为手填 + 校验）。
- 桌面版（DSH Desktop）对话页同样透出壁纸，右侧栏内容面板保留自绘底色以保证文字可读。
- 壁纸介绍：右下角显示当前壁纸的来源与介绍，并提供换一张等快捷操作。
- 旧配置自动迁移：首次启动合并旧版设置文件并保留备份，避免升级丢配置。

## 配置

基础：

| 键 | 默认值 | 说明 |
|---|---|---|
| mode | daily | 壁纸模式：每日、文件夹或自定义 |
| source | all | 随机壁纸来源集合：all（全部）、likes（收藏）或 list:<id>（自定义列表） |
| strategy | every | 文件夹随机的换图策略：每次、每天或固定间隔 |
| intervalMin | 30 | 固定间隔策略的间隔分钟数 |
| image | 空 | 自定义图片直链 |
| 左栏入口 | 显示 | 打开后左栏显示「壁纸」；关闭时收进「更多」菜单 |

画面细节：

| 键 | 默认值 | 说明 |
|---|---|---|
| look.opacity | 78 | 整屏遮罩不透明度，0 到 100 |
| look.frost | 23 | 壁纸磨砂强度，0 到 40 |
| look.surfaceBlur | 18 | 左侧栏磨砂，0 到 40，0 表示关闭 |
| look.sidebarOpacity | 0 | 左侧栏独立不透明度，0 表示跟随主遮罩 |
| look.tint | auto | 遮罩色调：自动、深色、浅色或自定义 |
| look.tintColor | #000000 | 自定义色调颜色，仅自定义档生效 |
| look.brightness | 100 | 壁纸亮度，50 到 150 |
| look.saturation | 125 | 壁纸饱和度，0 到 200 |
| look.fill | cover | 填充方式：铺满、适应、平铺或模糊填充 |
| look.vignette | 0 | 暗角强度，0 到 100 |

壁纸来源：

| 键 | 默认值 | 说明 |
|---|---|---|
| folder.root | 空 | 壁纸库根目录 |
| folder.path | 空 | 壁纸库子目录 |
| folder.recursive | true | 是否递归子目录 |
| folder.allowedExts | .jpg、.jpeg、.png、.webp、.gif | 允许的图片扩展名 |
| folder.lockMs | 120000 | 随机结果锁定毫秒数 |
| daily.lanSource | 空 | 自建内网源地址，留空不启用 |
| daily.source | 空 | 自定义每日壁纸源，留空使用默认来源 |
| daily.refreshTime | 00:10 | 每日壁纸刷新时刻 |
| daily.cacheTtlMs | 43200000 | 每日壁纸缓存时长（毫秒） |
| daily.fetchTimeoutMs | 20000 | 每日壁纸拉取超时（毫秒） |

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat，随装自动带入（profile 顶层复用单实例）。
- 被依赖：无。
- 可选协同：无。

## 兼容性

- DSH 宿主：^0.2.2-rc.1。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。
- 缩略图可选依赖：系统提供图像转换命令时生成缩略图，缺失时自动回落原图。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
