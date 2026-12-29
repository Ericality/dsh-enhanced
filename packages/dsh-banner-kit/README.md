# @ericality/dsh-banner-kit

Shared banner event toolkit for DSH plugins.
横幅共享库：横幅事件类型注册、统一字段校验、替换语义与发送助手，供各插件复用。

把各插件重复的横幅注入逻辑收敛到一处：先幂等注册事件类型，再发送横幅或状态气泡，并提供统一的字段构造、校验、合并与可见性筛选纯函数。库不注册插件、不含客户端 bundle，零第三方依赖，顶层不抛异常；由依赖它的插件随装自动带入（也可在 profile 顶层显式安装以钉版本）。

## 安装

```sh
npm i @ericality/dsh-banner-kit@0.1.11
```

本包不注册插件、不含客户端 bundle；随依赖它的插件自动带入，也可在 profile 顶层显式安装以钉版本（保持单实例）；库经宿主中间件写横幅，消费方应使用动态 `import()` 加载并处理失败。

## 功能

### 导出接口

| 导出 | 说明 |
|---|---|
| `TYPES` | 需要注册的两个会话事件类型 |
| `ensureRegistered(session?)` | 幂等注册事件类型；成功一次后不再重复注册 |
| `emit(payload, opts?)` | 发送横幅；`opts.replace` 为真时替换同 kind 的首张卡，返回结构化结果 |
| `normalizeEmitPayload(payload, opts?)` | 把展示字段归一化为统一横幅条目 |
| `constructEntry(partial, opts?)` / `validateEntry(raw)` | 构造与校验横幅条目，缺必填键或枚举非法即拒收 |
| `decideRevMode(entries, opts?)` / `mergeEntries(existing, incoming, opts?)` | 计算替换序号与合并条目，超出上限淘汰最旧 |
| `isVisible(entry, now?)` / `selectVisible(entries, now?)` | 按有效期判断可见，并按 kind 取最新条目 |
| `isShardReusable(parsed)` | 判断已保存的横幅分片是否可复用 |
| schema 常量 | `SCHEMA_VERSION`、`REQUIRED_KEYS`、`OPTIONAL_KEYS`、`ROLES`、`STATES`、`MODES`、`TEXT_MAX_BYTES`，以及锚定级别、卡片形态、优先级与家族枚举 |
| 类型注册表（0.1.7） | `listBannerTypes()` / `getBannerType(family)` / `registerBannerType(def)` / `isBannerFamily(family)` / `normalizeBannerType(def)` 与 `BANNER_SURFACE`、`BANNER_LIFECYCLE`、`BANNER_FAMILIES`；内置族（含 `restart` pinned + `install` 变体）作为注册项，`emit` 按注册表校验 family |

### 最小用法

示例中的 `sessionId` 为当前会话标识的占位变量。

```js
const banner = await import("@ericality/dsh-banner-kit");

const reg = await banner.ensureRegistered();
if (!reg.ok) throw new Error(`事件类型注册失败: ${reg.reason}`);

const res = await banner.emit({
  kind: "my-notice",
  source: "my-plugin",
  sessionId,
  text: "任务已完成",
  anchorLevel: "session",
  form: "card",
  priority: 2,
  foldable: true,
  family: "notify",
});
if (!res.ok) console.error(`横幅未发出: ${res.reason}`);
```

## 配置

本库不读取插件配置，也不保存业务状态；失败一律以结构化结果返回，不抛异常。

## 条幅类型注册（0.1.7）

内置 10 族（cost / notify / queue / balance / error / ledger / costs / status / compat / restart）
作为注册项；每项含 family、label（徽章）、icon、renderer、priority、foldable、surface
（`flow` 默认 / `pinned` 置顶）、lifecycle（`normal` / `active` + 终态相位表）、palette
（accent / accentSoft / bg / border / badgeText / body / meta / lightBg）与可选 variants
（按 kind 覆盖；`restart` 的 `install` 变体即优雅安装卡，只覆盖 label「优雅安装」与 renderer，
不覆盖色板/图标——与 restart 同色同图标）及 severityPalettes。

新插件接入「账本同款」横幅只需注册类型并照常 `emit`：

```js
const banner = await import("@ericality/dsh-banner-kit");
const reg = banner.registerBannerType({
  family: "ask-plan", label: "待确认", icon: "❓", renderer: "generic",
  surface: "pinned", lifecycle: { mode: "active", terminalPhases: ["answered", "cancelled"] },
  palette: banner.getBannerType("notify").palette,
});
if (!reg.ok) console.error(`类型注册失败: ${reg.reason}`);
```

`registerBannerType` 只增不改：与已有定义逐字相同重复注册幂等成功；同名不同定义返回
`type-exists:<family>`（不覆盖内置或他方声明）。notice-banner 经 `notice/list` 的
`want.types` 读取本表并据此渲染；旧客户端不请求该键 ⇒ 零影响。

## 与其他插件的关系

- 依赖：`@ericality/dsh-host-compat`（随装自动带入；顶层复用单实例，动态加载其横幅接口）。
- 被依赖：`@ericality/dsh-balance`、`@ericality/dsh-cost-guard`、`@ericality/dsh-cost-ledger`、`@ericality/dsh-sessions-cost` 等发送横幅的插件，以及通知与队列类插件。
- 可选协同：`@ericality/dsh-notice-banner`（客户端渲染横幅与状态卡片）。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`。
- `@ericality/dsh-host-compat`：`>=0.1.1 <0.2.0`。
- Node.js：`>=24.9.0`。
- 纯函数库，不含客户端 bundle，不注册插件。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
