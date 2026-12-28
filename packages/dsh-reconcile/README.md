# @ericality/dsh-reconcile

Idempotent turn-end reconciliation library for DSH plugins.
对账共享库：把回合结束变成可重放的对账，宿主重启后补做记账、提醒与通知。

宿主在回合进行中重启时，会话恢复阶段会合成缺失的回合结束事件，但该事件不会触发实时监听。本库在会话恢复时找出未收口的回合，把补做动作交给调用方，重复执行不会产生副作用。库为纯函数实现，不注册插件、不含客户端 bundle，由依赖它的插件随装自动带入（也可在 profile 顶层显式安装以钉版本）。

## 安装

```sh
npm i @ericality/dsh-reconcile@0.1.5
```

本包不注册插件、不含客户端 bundle；随依赖它的插件自动带入，也可在 profile 顶层显式安装以钉版本（保持单实例）；消费方应使用动态 `import()` 加载并处理失败。

## 功能

### 导出接口

| 导出 | 说明 |
|---|---|
| `attachReconcile(ctx, opts)` | 挂载对账调度：会话创建与恢复时触发，并对已在线会话做一次启动扫描；每会话每进程只执行一次 |
| `readSessionEvents(session)` | 读取会话事件列表，缺失时返回 `null` |
| `listTurnEnds(session)` / `lastTurnEnd(session)` | 列出全部回合结束事件、取最近一次 |
| `turnEndReason(ev)` / `turnElapsedMs(session, end)` | 解析回合结束原因与回合耗时 |

`attachReconcile` 需要提供 `shouldReconcile(session)` 与 `reconcile(session)` 两个函数；后者必须幂等，重复执行无副作用。

### 最小用法

```js
const { attachReconcile } = await import("@ericality/dsh-reconcile");

attachReconcile(ctx, {
  name: "my-plugin",
  shouldReconcile: async (session) => {
    // 判断该会话是否有未收口的回合
    return false;
  },
  reconcile: async (session) => {
    // 幂等补做：重复执行不产生副作用
  },
});
```

## 配置

本库不读取插件配置。启动扫描延迟由调用方通过 `bootScanMs` 传入，默认 2000 毫秒。

## 与其他插件的关系

- 依赖：无（零第三方依赖，上下文对象由调用方传入）。
- 被依赖：`@ericality/dsh-balance`、`@ericality/dsh-cost-guard`、`@ericality/dsh-cost-ledger`、`@ericality/dsh-notify`。
- 可选协同：无。

## 兼容性

- DSH 宿主：`^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`。
- Node.js：`>=24.9.0`。
- 纯函数库，不含客户端 bundle，不注册插件。

## 许可

MIT，见 LICENSE。更新日志见 [CHANGELOG.md](CHANGELOG.md)。
