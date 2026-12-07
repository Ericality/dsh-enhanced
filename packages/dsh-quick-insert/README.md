# @ericality/dsh-quick-insert

A row of quick-insert buttons above the composer that inserts preset text at the cursor.

输入框上方的快捷插入按钮行：点击按钮把预设文本插入光标处，按钮列表在插件页配置卡中维护。

常用命令与常用句式可以做成按钮常驻输入框上方，点击即插入，减少重复输入。本包同时提供「本地插件」样式的配置卡：卡片带「本地插件」徽标，用来增删改按钮；各插件的配置卡都展示在插件页的配置区，配置入口统一在插件页。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-quick-insert@0.1.13
```

需要先安装共享底座 @ericality/dsh-host-compat。

## 功能

- 输入框上方按钮行：横向可滑动，命令类按钮使用等宽字体，与待办条、任务队列条互不遮挡。
- 点击插入：把按钮文本插入输入框光标处；输入框已重置时回退追加到末尾。
- 按钮管理：在插件页的「本地插件」配置卡中增删改、排序、实时预览、保存、取消与恢复默认。
- 内置按钮：默认提供 /cost、/balance、/sessions-cost、/finish、/handoff、/queue 与两句常用指令。
- 远程保存：配置保存在服务端，手机或其他浏览器打开同样生效。
- 旧配置迁移：首次启动把旧版按钮文件导入并保留备份。
- 入口开关：插件页入口开关默认关闭，打开后左栏显示「输入框快捷插入」，关闭时收进「更多」菜单。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| buttons | 内置 8 个按钮 | 每项含按钮显示名与点击插入的文本；显示名以 / 开头时按命令样式显示 |
| 左栏入口 | 关闭 | 打开后左栏显示「输入框快捷插入」；关闭时收进「更多」菜单 |

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat，随装自动带入（profile 顶层复用单实例）。
- 被依赖：无。
- 可选协同：默认按钮覆盖费用、余额、收尾、交接与队列等常用命令，可与对应插件配合使用。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1`。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
