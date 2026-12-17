# CHANGELOG

## 0.1.0（2026-12-17）

- 新增共享 SQLite 存储 helper：`openStore` 统一打开与降级回报；KV/文档面；表/事务面；`migrations` 事务迁移；`backupTo`、`integrityCheck`、`checkpoint`、`dumpJson`。
- 固定 WAL + `synchronous=FULL` + busy timeout + 0600 + `application_id`/`user_version`；不新增第三方依赖，不写宿主数据。
- 配合 cost-ledger、taskqueue 首批迁移；迁移与回滚规范见 `docs/plugins/dsh-sqlite-store.md`。
