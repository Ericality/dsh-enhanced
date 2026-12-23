# @ericality/dsh-sqlite-store

SQLite 共享存储 helper（纯库，非插件）：统一打开、KV 与表两类面、迁移、备份/校验与降级回报。

安装（随消费方自动带入，不单独 add）：`dsh plugin --profile web add @ericality/dsh-sqlite-store@0.1.1`

## 用法

```js
import { openStore } from "@ericality/dsh-sqlite-store";

const store = openStore({
  file: `${process.env.DSH_HOME}/plugin-data/<插件>/<插件>.db`, // DSH_HOME 由宿主提供
  appId: "CLED",              // 每插件固定 4 字符；写 PRAGMA application_id
  schemaVersion: 1,           // PRAGMA user_version
  migrations: [{ version: 1, up(tx) { tx.exec("CREATE TABLE ..."); } }],
  timeoutMs: 5000,
  onError: (msg) => { /* 日志/面板如实上报 */ },
});

if (!store.ok) { /* 如实降级，不静默回退空数据 */ }

const r = store.kv.get("settings");
const rows = store.all("SELECT * FROM ledger_entries WHERE session_id = ?", [sid]);
const tx = store.tx((h) => {
  h.run("INSERT INTO ...", [...]);
  h.kv.set("ui", { sidebarEntry: true });
});
```

## API

- `openStore({ file, appId, schemaVersion, migrations?, timeoutMs?, readOnly?, onError? })`
  - 打开：WAL、`synchronous=FULL`、外键、busy timeout、`application_id`、`user_version`、db/wal/shm 0600；`appId` 不符或库版本高于支持即拒绝。
  - 迁移：`migrations: [{version, up(handle)}]`，同步执行、每步一个事务、失败回滚且不推进版本。
  - 读写方法不抛异常，返回 `{ok, ...}`；失败记 `lastError` 并经 `onError` 去重回声。
- 表/事务面：`run/get/all/exec`；`tx(fn)` 以 `BEGIN IMMEDIATE` 执行，回调内任一操作失败或抛错即整体回滚；`tx` 只收同步函数、不支持嵌套。
- KV 面：`kv.get(key)` → `{ok, found, value}`；`kv.set(key, value)`、`kv.del(key)`、`kv.keys(prefix)`；值为 JSON 文档；helper 自建 `kv` 表。
- 运维：`status()`、`backupTo(path)`（含 WAL 已提交内容的一致备份）、`integrityCheck()`、`checkpoint()`、`dumpJson()`、`close()`。
- appId 登记：`MESH`（dsh-mesh-panel）、`CLED`（dsh-cost-ledger）、`TQUE`（dsh-taskqueue）；新消费方先在 `docs/plugins/dsh-sqlite-store.md` 登记。

## 边界

- 每插件独立库；不写宿主 storage 或 session 库；不新增第三方依赖。
- 只负责存储；迁移语义、对撞、导出与回滚由消费方脚本按 `docs/plugins/dsh-sqlite-store.md` 的规范实现。
- 坏库/缺模块/磁盘满/并发 busy 等返回可判定的错误；是否降级由消费方决定并如实上报。
