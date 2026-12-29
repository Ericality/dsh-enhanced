# @ericality/dsh-pwa

Adds home-screen installation for mobile browsers with live-generated icons and a Web App Manifest.

移动端主屏安装：为 iOS Safari 与移动浏览器提供主屏图标、独立窗口与实时生成的 PWA 清单。

在手机上把 DSH 网页添加到主屏幕后，可以像独立应用一样全屏打开。图标、名称、主题色与显示方式都在左栏「添加到主屏幕」页调整（详情页配置项 2026-12-28 起下线），保存后下一次请求即生效，不需要重启。三套主屏图标随包发布，不依赖外部资源。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-pwa@0.3.30
```

需要先安装共享底座 @ericality/dsh-host-compat。

## 功能

- 添加到主屏幕：在移动浏览器分享菜单选择添加到主屏幕，之后以独立窗口打开。
- 三套主屏图标：sky、lav、mint 三套配色，各带 180 与 512 两档尺寸。
- 实时清单：名称、简称、主题色、背景色与显示方式按当前配置生成，改完刷新即变。
- 左栏页：选择图标、填写名称与简称、挑选主题色与背景色、选择显示方式，保存即生效。
- 图标同步：插件页卡片与左栏入口图标随所选配色同步更新。
- 页头注入：自动注入主题色与主屏图标链接，iOS 与主流移动浏览器均可识别。

## 配置

| 键 | 默认值 | 说明 |
|---|---|---|
| icon | sky | 主屏图标配色：sky、lav 或 mint |
| name | DeepSeek Harness | 主屏应用全名，最长 60 字 |
| shortName | DSH | 主屏图标下方简称，最长 30 字 |
| themeColor | #4D6BFE | 浏览器与状态栏主题色，需为十六进制颜色 |
| backgroundColor | #101320 | 启动画面背景色，需为十六进制颜色 |
| display | standalone | 显示方式：独立窗口、全屏、最小界面或浏览器 |
| 左栏入口 | 关闭 | 打开后左栏显示「添加到主屏幕」；关闭时收进「更多」菜单 |

## 与其他插件的关系

- 依赖：@ericality/dsh-host-compat，随装自动带入（profile 顶层复用单实例）。
- 被依赖：无。
- 可选协同：无。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`。
- @ericality/dsh-host-compat：>=0.1.1 <0.2.0。
- Node.js：>= 24.9.0。
- 客户端 bundle：包含，平台为 web。

## 许可

MIT，见 LICENSE。

更新日志见 [CHANGELOG.md](CHANGELOG.md)。
