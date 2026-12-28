# @ericality/dsh-cost-tree

Session tree usage aggregation library for DSH cost plugins.
会话树用量聚合共享库：按父会话血缘汇总子 agent 的用量与费用，只读零依赖。

按会话日志首帧中的血缘信息建立会话树索引，把子 agent 的用量汇总到父会话。库只读取宿主会话数据，不写入任何文件，不注册插件、不含客户端 bundle，由依赖它的插件随装自动带入（也可在 profile 顶层显式安装以钉版本）。

## 安装

```sh
npm i @ericality/dsh-cost-tree@0.1.5
```

本包不注册插件、不含客户端 bundle；随依赖它的插件自动带入，也可在 profile 顶层显式安装以钉版本（保持单实例）；消费方应使用动态 `import()` 加载并处理失败。

## 功能

### 导出接口

| 导出 | 说明 |
|---|---|
| `DEFAULTS` | 默认数据位置与索引缓存时长 |
| `readFirstHeaderLine(file)` | 只读会话日志首帧，返回会话头信息或 `null` |
| `readTreeIndex(opts?)` / `subtreeIds(sid, opts?)` | 建立血缘索引、取子树会话标识（含自身、防环） |
| `subtreeTotalsFromProjcache(sid, opts?)` | 汇总子树四类 token 用量，返回累计、成员、子节点与缺失列表 |
| `projcacheTotalsOf(row)` / `readProjcacheSessions(file?)` | 读取单会话与全部会话的用量数据 |
| `sessionMeta(sid, opts?)` / `childLabel(row, sid)` | 会话元信息与子会话展示名称 |

### 最小用法

```js
const { subtreeTotalsFromProjcache } = await import("@ericality/dsh-cost-tree");

const agg = await subtreeTotalsFromProjcache(sessionId);
if (agg) {
  console.log(agg.ids.length, agg.totals.outputTokens);
}
```

## 配置

本库不读取插件配置。会话日志根与会话用量缓存位置从宿主数据目录派生，可用 `DSH_SESSIONS_DIR` 与 `DSH_PROJCACHE_FILE` 覆盖。

## 与其他插件的关系

- 依赖：无。
- 被依赖：`@ericality/dsh-balance`、`@ericality/dsh-cost-guard`、`@ericality/dsh-cost-ledger`、`@ericality/dsh-sessions-cost`。
- 可选协同：无。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`。
- Node.js：`>=24.9.0`。
- 纯函数只读库，不含客户端 bundle，不注册插件。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
