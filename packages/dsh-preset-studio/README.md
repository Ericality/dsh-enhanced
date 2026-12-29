# 预设工作室

可视化查看和编辑 DSH agent 预设：基本信息、预算（两种模式）、多条规则（文字或文件）、**工具策略（按 tag 分组开关）**，规则支持占位符并按预算数值自动替换。

## 安装

```sh
dsh plugin --profile web add @ericality/dsh-preset-studio@0.2.2
```

依赖 `@ericality/dsh-host-compat` >=0.1.24（随装自动带入）；兼容 DSH 宿主 `^0.2.2-rc.1 || ^0.3.0-rc.1 || ^0.4.0-rc.1`。

## 用途

- 预设列表：列出工作室托管的预设，加载失败直接显示原因。
- 基本信息：名称、一句话描述、排序。
- 预算：数值可配置（每轮 web_search / web_fetch 上限），两种模式：
  - 仅规则提示：不拦工具，只把预算写进规则文本；
  - 强制拦截：超出上限的调用在工具执行前被拒绝，并提示模型基于已有证据作答。
- 规则：可添加多条，每条可以是
  - 文字规则：界面里直接编辑；
  - 文件规则：填文件路径（相对预设目录或绝对路径），读文件内容注入。
- 占位符：规则文字可用 `{{budget.searchMax}}`、`{{budget.fetchMax}}`、`{{budget.mode}}` 引用预算配置；改预算数字，规则文本自动跟着变。
- 快速插入：内置整句模板（预算句、只读句、引用句、提问句）一键插入。
- 注入文件清单：文件规则会在提示词末尾汇总为「规则文件清单」；文件缺失、为空、读取失败会写进提示词，并要求模型在回答前告知用户。
- **工具策略（0.1.3 起）**：每个预设独立配置宿主全局层工具面——
  - 三种模式：不限制（默认）、白名单（只放行勾选的 tag/工具）、黑名单（只屏蔽勾选的 tag/工具）；`enabled` 总开关可整体关闭限制；单工具「屏蔽」恒为最终否决。
  - **tag 分组**：联网 / 读取 / 写入 / 执行 / 交互与展示 / 团队与子代理 / 任务与作业 / 插件族（队列、费用、记忆、文件、运维）/ MCP 分组（按 `mcp__<server>__` 动态）/ 其它。点 tag 批量开关，展开后可对单个工具覆盖。
  - 生效方式：预设作用域守卫（`tool-guard` 行）每 ≤2 秒读一次 preset.json，对话中新一步即按最新策略收窄/放开工具面；插件本体不卸载，其它预设不受影响。
  - 旧宿主「助手模式」开关（host-compat ui.json 的 assistant.allowed）在首次升级读取预设时一次性迁移：插件包与 MCP 组会并入 assistant 的 allowTools/allowTags。
- 首发内容：问答助手（规则、预算与工具策略可改；工具出厂白名单与原「助手模式」一致；0.1.27 起带官方日期上下文 time-context；0.2.0 起对齐 0.4 工具行：progress-updates、agent-instructions、tool-jobs、tool-schedule、skill-filesystem、tool-skill、command-goal、tool-goal、tool-subagent-control、tool-todo 与 compaction 组 tool-result-pruner）。
- 详情页配置项：2026-12-28 起不注册 plugins.bundle.config；左栏「预设工作室」页与入口开关是唯一配置入口。
- 宿主适配探测：0.2.0 起向 host-compat 上报分片（id dsh-preset-studio，探测 rpcHandle/tools），面板不再 NOT-INSTRUMENTED；未装 host-compat 时按降级分片如实上报。

## 数据位置

`$DSH_HOME/plugin-data/preset-studio/presets/<预设 id>/`

- `preset.json`：预设定义（基本信息、预算、**工具策略 tools**、固定插件行）。
- `rules.json`：规则列表（文字/文件两种规则项）。
- `$DSH_HOME/plugin-data/preset-studio/ui.json`：界面偏好（左栏入口开关）。

首次启动时若目录为空会自动写入问答助手；已存在则绝不覆盖。

## 生效边界

- 规则文字、规则文件内容、名称、描述、排序、插件清单：只对新会话生效；进行中的会话保持启动时的提示词修订。
- 预算守卫（工具调用次数/模式）：不进提示词，实时读最新预算，对话中临时放大或切换模式立即生效。
- 工具策略（tag 开关）：不进提示词，守卫实时读 preset.json，≤2 秒内对下一步生效；工具面变化本身会改变模型请求的 tools 列表（前缀缓存按预期失效一次），属于功能语义而非缺陷。
- 保存后界面挂「有改动尚未生效」提示，直到发起一个新会话才自动消失；DSH 重启后的 resume 不算新会话，提示继续保留。
- 不做热更新：本环境模型路由为 leading-only（系统提示词是第 0 条消息），改提示词会让整段前缀缓存失效；规则快照与预算守卫同版本冻结，避免「规则改了、守卫没改」。
- 规则文件缺失、为空、读取失败、规则列表为空、JSON 损坏：对应预设显示告警或加载失败原因，不静默回退；用户可编辑的 `preset.json`/`rules.json` 读取时统一去掉首部 UTF-8 BOM（0.1.30 起，Windows 记事本等保存带 BOM 不再解析失败）。
- 导入规则文件（`file.import`）：同名去重比较前双方统一换行（CRLF/CR → LF），同一内容因编辑器改写换行后重导会复用原文件；落盘内容保持用户原文（0.1.30 起）。

## 不做什么

- 不编辑官方内置预设（标准模式、PTC、极简、创造）：它们仍由各自 bundle 声明。
- 第一版不提供插件清单的可视化增删（规则与预算为主）；固定插件行以 `preset.json` 为准。
- 不写 profile 的 `cordis.patch.yml`：工作室只写自己的数据目录。

## 依赖

- `@ericality/dsh-host-compat`（通道中间件 `seams.channelFace`；问答助手预设复用其 `assistant-guard` 与 `assistant-session-rename`）。
- 问答助手预设从 `@ericality/dsh-host-compat` 0.1.24 起迁到本包，同版本起宿主适配层不再声明该预设。
