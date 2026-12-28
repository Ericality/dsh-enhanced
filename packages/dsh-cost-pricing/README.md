# @ericality/dsh-cost-pricing

Pricing and billing library for DSH cost plugins.
取价与计费共享库：解析官方定价页、缓存价格并计算费用，零第三方依赖。

为成本族插件提供统一的取价与计费实现，把官方定价页解析、价格缓存、时段判定委托与费用计算收敛到一处。库为纯函数实现，不注册插件、不含客户端 bundle，由依赖它的插件随装自动带入并动态加载（也可在 profile 顶层显式安装以钉版本）。

## 安装

```sh
npm i @ericality/dsh-cost-pricing@0.1.6
```

本包不注册插件、不含客户端 bundle；随依赖它的插件自动带入，也可在 profile 顶层显式安装以钉版本（保持单实例）；消费方应使用动态 `import()` 加载并处理失败。

## 功能

### 导出接口

| 导出 | 说明 |
|---|---|
| `FALLBACK_PRICES` | 内置兜底价目（元/百万 tokens，分高峰与低谷） |
| `PRICING_PAGE_URL` | 官方定价页地址 |
| `parseOfficialPrices(htmlText?)` | 解析定价页价格，返回 `{ peak, offpeak }` 或 `null`；不传文本时自行请求 |
| `loadPrices({ force }?)` | 取价：缓存、官方页、上次缓存、内置常量四态降级，永不抛错 |
| `costOf(totals, price, opts?)` | 按 token 汇总计算费用（元），`opts.reasoning` 按输出价计入 |
| `costOfBuckets(totals, price, opts?)` | 分桶费用明细，`total` 与 `costOf` 逐值一致 |
| `readProjcacheAll()` / `readProjcacheOne(sid)` | 读取会话用量缓存，分片优先、单体表回退 |
| `warmTier()` / `tierOf(ms)` / `tierHealth()` / `tierAuthorityReady()` | 时段判定的预热、查询与健康状态，权威实现来自时段规则库 |

### 最小用法

```js
const { loadPrices, costOf } = await import("@ericality/dsh-cost-pricing");

const { prices, source } = await loadPrices();
const yuan = costOf(
  { uncachedInputTokens: 1_000_000, cacheReadTokens: 0, outputTokens: 100_000 },
  prices.peak,
);
```

## 配置

本库不读取插件配置。价格缓存写入宿主数据目录，可用 `DSH_PRICING_CACHE_DIR` 指定缓存目录。

## 与其他插件的关系

- 依赖：`@ericality/dsh-cost-tier`（profile 顶层单实例，时段判定权威）。
- 被依赖：`@ericality/dsh-balance`、`@ericality/dsh-cost-guard`、`@ericality/dsh-cost-ledger`、`@ericality/dsh-sessions-cost`。
- 可选协同：无。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`。
- `@ericality/dsh-cost-tier`：`>=0.1.0 <0.2.0`。
- Node.js：`>=24.9.0`。
- 纯函数库，不含客户端 bundle，不注册插件。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
