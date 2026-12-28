# @ericality/dsh-cost-tier

Peak and off-peak pricing rules for DSH cost plugins.
时段规则共享库：高峰与低谷判定、节假日表与官方定价页锚点解析，纯函数零依赖。

集中提供高峰与低谷时段的唯一判定实现，内置法定节假日表，并解析官方定价页中的时段窗口。库为纯函数实现，不注册插件、不含客户端 bundle，由依赖它的插件随装自动带入（也可在 profile 顶层显式安装以钉版本）。

## 安装

```sh
npm i @ericality/dsh-cost-tier@0.1.4
```

本包不注册插件、不含客户端 bundle；随依赖它的插件自动带入，也可在 profile 顶层显式安装以钉版本（保持单实例）；消费方应使用动态 `import()` 加载并处理失败。

## 功能

### 导出接口

| 导出 | 说明 |
|---|---|
| `TIER_PEAK` / `TIER_OFFPEAK` | 时段常量 |
| `tierOf(ms, opts?)` / `isBeijingPeak(ms, opts?)` | 按北京时间判定高峰或低谷，含头不含尾，周末与法定节假日全天为低谷 |
| `bjParts(ms)` / `bjDateStr(ms)` / `beijingHm(ms)` | 北京时间的日期、星期与时刻工具 |
| `isCnHoliday(ms, table?)` | 查节假日表，返回 `true` 或 `false`；表外年份返回 `null` |
| `currentWindow(ms)` / `currentPeakWindowText(ms)` / `nextOffpeakAt(ms)` | 当前高峰窗口与下一个低谷时刻 |
| `parsePeakWindows(text)` / `stripHtml(html)` | 从官方定价页文本解析高峰窗口 |
| `healthState(opts?)` / `tierInfo(ms, opts?)` / `probe(...)` | 健康状态、时段说明与能力探测 |
| `BUILTIN_HOLIDAYS` / `FALLBACK_WINDOWS` / `tableSnapshot()` | 内置节假日表、兜底窗口与表格快照 |

### 最小用法

```js
const { tierOf, isCnHoliday } = await import("@ericality/dsh-cost-tier");

const tier = tierOf(Date.now());        // "peak" 或 "offpeak"
const holiday = isCnHoliday(Date.now()); // true / false / null（表外年份）
```

## 配置

本库不读取插件配置。节假日表随包发布在 data/cn-holidays.json；可用 `DSH_COST_TIER_HOLIDAYS` 指向新年度表，无需改代码。

## 与其他插件的关系

- 依赖：无（宿主包仅作 peer 声明）。
- 被依赖：`@ericality/dsh-cost-pricing`；`@ericality/dsh-taskqueue`。
- 可选协同：无。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`。
- Node.js：`>=24.9.0`。
- 纯函数库，不含客户端 bundle，不注册插件，不访问网络。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
