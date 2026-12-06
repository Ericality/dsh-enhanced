# 更新日志

## [0.1.2] - 2026-12-06

### 变更

- 图标按用户选定改为「大鲸 + 三层叠片」家族版式（多套预设/分层配置），替换 0.1.0/0.1.1 的挖空套娃版；左栏内联图标同步。

## [0.1.1] - 2026-12-06

### 修复

- 图标换成放大版「鲸鱼套鲸鱼」：大鲸实心剪影（18.8 宽居中）肚子里挖一只干净的小鲸，去掉内部细节噪点，16px 可读；左栏内联图标同步。
- 补回客户端 `h` 别名与通道探测声明（0.1.0 发版前该段被编辑误删，页面会报 `h is not defined`）。

本文件记录 @ericality/dsh-preset-studio 的版本变更；格式参考 Keep a Changelog，版本号遵循语义化版本。

## [0.1.0] - 2026-12-06

### 新增

- 预设工作室：host 侧在 `plugin-data/preset-studio/presets/` 保管预设定义（preset.json）与规则列表（rules.json），激活时注册进官方 `agentPresets` 服务；客户端提供页面与插件页配置卡。
- 预算两种模式：仅规则提示（不拦工具）与强制拦截（`budget-guard` 行按用户回合计数，超限调用在 `tools/pre-execute` 拒绝并提示作答）；上限可配置（每轮 web_search / web_fetch）。
- 规则支持多条、每条文字或文件：文字规则界面编辑；文件规则读文件注入；文件缺失/为空/读取失败在状态里告警并写入提示词。
- 规则占位符：`{{budget.searchMax}}` / `{{budget.fetchMax}}` / `{{budget.mode}}`，注入时按预算数值替换；内置整句快速插入模板。
- 注入文件清单：文件规则在提示词末尾汇总路径与已注入/读取失败状态，读取失败要求模型在回答前告知用户。
- 规则注入行为快照式：保存时把规则编译成快照绑定预设修订，不做热更新（避免前缀缓存失效）。
- 预算守卫实时生效：守卫行始终挂载、只带 presetId，执行时实时读 preset.json 的 budget；对话中临时放大/缩小上限或切换模式立即生效，不影响提示词缓存；状态里区分实时预算与快照预算并标记漂移。
- 保存后挂「有改动尚未生效」提示，发起新会话（agent/created source=startup，非子 agent）时自动清除；DSH 重启 resume 不清除。
- 规则注入行 `preset-rules`：注册保存时的规则快照为完整系统提示词段落；快照为空时预设加载失败并直显原因。
- RPC 通道 `/preset-studio`（state/save/create/delete/reset/ui.get/ui.set），经 host-compat `seams.channelFace` 走 Fetch 面。
- 问答助手预设从 `@ericality/dsh-host-compat` 迁入本包（工具清单原样，persona 行替换为规则注入行）。
- 默认依赖 `@ericality/dsh-host-compat >=0.1.24`（0.1.24 起移除旧 preset 声明，避免与工作室注册同名预设冲突）。
- 鲸鱼家族图标：家族生成器新增 presetStudio 符号（三滑杆），品牌色 #9657ff（色相 296，避开宿主蓝与既有 14 色）；左栏图标与面板强调色 light-dark(#8b47f3, #a67bfe)。
