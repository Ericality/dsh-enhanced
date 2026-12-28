# CHANGELOG
## 0.1.2 dsh 0.4 兼容（2026-12-28）：engines.dsh / peerDependencies / dshCompat.host 追加 `^0.4.0-rc.1`，cordis 追加 `~4.3.0`（保留原范围）；仅声明与 README/手册同步，无代码/API/数据库格式变化。


## 0.1.1（2026-12-23）

- 公开发布文档脱敏补丁：`README.md` 配置示例的内部部署路径改为 `${process.env.DSH_HOME}/plugin-data/<插件>/<插件>.db`（发布包内四类串清零）；按用户 2026-12-23 裁定，公开文档不再出现内部部署路径、内部域名或内网 IP。
- 仅文档与版本号变更；`lib/`、API、行为与 0.1.0 逐字节一致，无代码与数据变更。

## 0.1.0（2026-12-17）

- 新增共享 SQLite 存储 helper：`openStore` 统一打开与降级回报；KV/文档面；表/事务面；`migrations` 事务迁移；`backupTo`、`integrityCheck`、`checkpoint`、`dumpJson`。
- 固定 WAL + `synchronous=FULL` + busy timeout + 0600 + `application_id`/`user_version`；不新增第三方依赖，不写宿主数据。
- 配合 cost-ledger、taskqueue 首批迁移；迁移与回滚规范见 `docs/plugins/dsh-sqlite-store.md`。
