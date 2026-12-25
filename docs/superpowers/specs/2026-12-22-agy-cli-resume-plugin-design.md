# Antigravity CLI 会话导出与恢复插件设计文档 (`agy-powertools-mods-cli-resume`)

**日期**：2026-12-22

**插件 ID**：`agy-powertools-mods-cli-resume`

**源码位置**：`02-agent-tools/agy-cli-resume/`

**安装位置**：`~/.gemini/config/plugins/agy-powertools-mods-cli-resume/`

---

## 1. 目标与背景

用户希望在 Antigravity 2.0 桌面端与 `agy` CLI 中，像 Codex 一样一键导出可直接在任意终端接续的会话恢复命令：

```bash
cd '/Users/demo/Desktop/workspace/ai-instructure' && agy --resume <conversation-id>
```

### 关键底层事实（已在本机实测验证）

1. **`agy` CLI 恢复语法**：`agy --resume <conversation-id>`（`-r` / `--conversation` 均为别名）。
2. **双库隔离现状**：
   - Antigravity 桌面端数据目录：`~/.gemini/antigravity/`
   - `agy` CLI 数据目录：`~/.gemini/antigravity-cli/`
   - 两端使用完全一致的 SQLite 结构：`conversation_summaries.db`、`conversations/<id>.db`、`annotations/<id>.pbtxt`、`brain/<id>/`。
   - 桌面端会索引两端会话，但 `agy` CLI 仅索引 `~/.gemini/antigravity-cli/`（桌面端新建会话在 CLI 中默认归入 `/resume` 的 `Other` 标签页，需要手动确认导入后才能被 `agy --resume <id>` 直接加载）。
3. **伴生插件共存规范**：
   - 遵循 Agy Powertools 官方伴生插件约定：目录与 `plugin.json` 的 `name` 为 `agy-powertools-mods-cli-resume`，作为普通目录（非符号链接）平级安装在 `~/.gemini/config/plugins/`，绝不修改 `agy-powertools/` 或 `app.asar`。
   - `sidecar.json` 不声明 `agent_permissions` 与 `arguments`，安装后默认启用且自动随 Antigravity App 拉起。

---

## 2. 架构与组件划分

```text
02-agent-tools/agy-cli-resume/
├── plugin.json                      # Antigravity 插件清单 (name: agy-powertools-mods-cli-resume)
├── package.json                     # Node ESM 配置与测试脚本 (Node >= 22.13, 内置 node:sqlite)
├── README.md                        # 使用、权限范围与卸载说明
├── install.sh                       # 复制普通文件安装到 ~/.gemini/config/plugins/agy-powertools-mods-cli-resume/
├── uninstall.sh                     # 从全局插件目录安全卸载
├── lib/
│   ├── command.mjs                  # 会话 ID 校验、file:// URI 解码、POSIX 单引号安全转义与命令拼装
│   ├── clipboard.mjs                # 跨平台本机剪贴板写入 (pbcopy / wl-copy / xclip / clip)
│   ├── bridge.mjs                   # 桌面端 <-> CLI 会话解析、WAL 安全在线备份、摘要与产物桥接
│   └── cdp-client.mjs               # 轻量 DevToolsActivePort 探测与 WebSocket CDP 客户端
├── scripts/
│   └── export-resume.mjs            # CLI 入口（供 /cli-resume 技能与命令行直接调用）
├── sidecars/
│   └── injector/
│       ├── sidecar.json             # Antigravity Sidecar 配置（无权限审批阻塞，默认自启）
│       ├── main.mjs                 # Sidecar 守护进程：连接 Hub CDP、暴露 host binding、注入前端脚本
│       └── renderer-ui.js           # 注入渲染进程的纯 DOM UI 脚本（顶栏按钮 + 菜单项 + Toast）
├── skills/
│   └── cli-resume/
│       └── SKILL.md                 # /cli-resume 斜杠命令定义（桌面端与 agy CLI 通用）
└── tests/
    ├── command.test.mjs             # 命令拼装与路径转义单测
    ├── bridge.test.mjs              # SQLite WAL 在线备份、双库桥接与新旧冲突保护单测
    └── export-script.test.mjs       # CLI 入口集成测试
```

### 组件职责与边界

1. **`lib/command.mjs`（纯函数层）**
   - `isValidConversationId(id)`：校验合法会话 ID（防止路径穿越与 SQL/Shell 注入）。
   - `fileUriToLocalPath(uri)`：将 `file:///...` 解码为本地绝对路径（支持中文、空格、特殊字符）。
   - `shellSingleQuote(value)`：POSIX 单引号转义（`'` → `'\''`）。
   - `buildResumeCommand({ conversationId, workspacePath })`：输出 `cd '<escaped>' && agy --resume <id>`；若 `workspacePath` 为空则输出 `agy --resume <id>`。

2. **`lib/bridge.mjs`（数据桥接层）**
   - 使用 Node.js 22+ 原生 `node:sqlite`（`DatabaseSync`）+ `VACUUM INTO` / 事务读写，零第三方 npm 依赖。
   - **会话定位**：在 `~/.gemini/antigravity`（Desktop）与 `~/.gemini/antigravity-cli`（CLI）中检索目标 `conversationId` 的摘要与 `.db` 文件。
   - **安全桥接策略**：
     - 若目标会话仅存在于 CLI 侧，无需桥接，直接读取 `workspace_uris` 生成命令。
     - 若目标会话存在于 Desktop 侧，且满足以下任一条件，则执行 **Desktop → CLI 单向桥接**：
       - CLI 侧不存在 `conversations/<id>.db` 或不存在摘要行；
       - Desktop 侧的 `step_count > cli.step_count` 或 `last_modified_time > cli.last_modified_time`。
     - **不倒退保护**：若 CLI 侧已存在更新的 `step_count` / `last_modified_time`（说明用户已在终端继续对话），则跳过覆盖，仅保留 CLI 最新状态并生成恢复命令。
     - **原子安全同步步骤**：
       1. 对桌面端 `conversations/<id>.db` 执行只读打开并用 `VACUUM INTO '<cli>/conversations/<id>.db.tmp'` 生成不含 WAL 脏页的完整单文件副本，再 `rename` 原子替换（自动清理旧 `-wal`/`-shm`）。
       2. 在 CLI 侧 `conversation_summaries.db` 中 `INSERT OR REPLACE INTO conversation_summaries (...)`，保留原始 `raw_summary` 与所有列，并将 `app_data_dir` 置为 `'antigravity-cli'`、`project_id` 设为 CLI 默认项目 ID（读取 `~/.gemini/antigravity-cli/cache/default_project_id.txt`，缺省 `'default-cli-project'`）。
       3. 若存在 `annotations/<id>.pbtxt`，原子复制到 CLI 侧。
       4. 若存在 `brain/<id>/`，递归增量复制非锁文件到 CLI 侧 `brain/<id>/`（便于 CLI 端访问计划/产物文件）。

3. **`sidecars/injector/`（桌面端原生 UI 注入层）**
   - 通过 `~/Library/Application Support/Antigravity/DevToolsActivePort`（兼容 Linux/Windows 路径与 `ANTIGRAVITY_CDP_PORT_FILE`）连接本地 Hub 页面（`http://127.0.0.1:<port>/c/...`）。
   - 使用独立 CDP binding `__ptmodCliResumeHost` 与独立 DOM 前缀 `.ptmod-cli-resume-*` / `data-testid="ptmod-cli-resume-*"`，全程使用安全 `document.createElement`（严禁 `innerHTML`）。
   - **入口 1 — 会话顶栏按钮**：监听 `[data-testid="pane-titlebar-toolbar"]`，在 `[data-testid="titlebar-more-actions"]` 左侧注入紧凑原生风格按钮 `CLI 恢复`（仅在 `/c/<id>` 会话路由显示）。点击后自动桥接 + 复制命令 + 切换为绿色 `已复制` 反馈（1.8 秒后还原）+ 右下角轻量 Toast 显示命令预览。
   - **入口 2 — 侧栏右键/三点菜单项**：捕获用户在 `[data-testid="conversation-row-sidebar"]` 上的 `contextmenu` / `pointerdown` 事件提取对应 `a[href*="/c/"]` 中的 `conversationId`（对 `[data-testid="titlebar-more-actions"]` 则取当前 URL 的 `conversationId`），当弹出 `[role="menu"]` 时安全追加一个样式与原生一致的 `[role="menuitem"]`：**「复制 CLI 恢复命令」**。

4. **`skills/cli-resume/SKILL.md` + `scripts/export-resume.mjs`（斜杠命令与命令行入口）**
   - 用户输入 `/cli-resume` 或 `/cli-resume <conversation-id>` 时，执行 `node <PLUGIN_ROOT>/scripts/export-resume.mjs [conversation-id]`。
   - 脚本自动桥接、写入剪贴板（`pbcopy`），并以 JSON 或纯文本输出恢复命令，供 Agent 直接展示给用户。

---

## 3. 数据流

```text
[顶栏按钮 / 侧栏右键菜单] ──CDP binding──▶ sidecars/injector/main.mjs ──┐
                                                                        ├──▶ lib/bridge.mjs (exportResumeSession)
[/cli-resume 斜杠命令]    ──node CLI────▶ scripts/export-resume.mjs ────┘
                                                                        │
                                      ┌─────────────────────────────────┴──────────────────────────────────┐
                                      ▼                                                                    ▼
                       1. 检查 Desktop / CLI 双库                                             2. 生成恢复命令 + 写入剪贴板
                       2. Desktop 更新则 VACUUM INTO 原子同步 .db + 摘要 + brain              cd '<workspace>' && agy --resume <id>
                       3. CLI 更新则保护不覆盖                                                返回 { ok, command, bridged, title }
```

---

## 4. 错误处理与安全约束

- **无效会话 ID**：拒绝非 `/^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}$/` 输入，返回明确错误信息。
- **会话不存在**：同时查询 Desktop 与 CLI 库，若均不存在返回 `CONVERSATION_NOT_FOUND`。
- **SQLite 锁冲突**：为所有 SQLite 连接设置 `busy_timeout = 3000`，桌面端读取绝不修改桌面端原库，失败时清理 `.tmp` 临时文件。
- **CDP 未开启 / 窗口重载**：Sidecar 采用 2s–10s 退避轮询重连，不崩溃退出；即使无 CDP，`/cli-resume` 与 `scripts/export-resume.mjs` 仍完全独立可用。
- **安全红线**：不修改 `app.asar`、不修改 `agy-powertools/`、不接触任何 OAuth/Refresh Token、不发外部网络请求、不使用 `innerHTML`/`eval`。

---

## 5. 测试与验收计划

1. **单元测试 (`node --test`)**：
   - `tests/command.test.mjs`：单引号/空格/中文路径转义、URI 解码、无工作区回退、非法 ID 拒绝。
   - `tests/bridge.test.mjs`：模拟 WAL 模式开启的 Desktop SQLite DB + 摘要同步、已有更新 CLI 会话不倒退保护、CLI 原生会话零写入透传、brain/annotations 同步。
   - `tests/export-script.test.mjs`：CLI 参数解析、环境变量 `ANTIGRAVITY_CONVERSATION_ID` 回退、JSON 输出格式。
2. **真机端到端验收**：
   - 运行 `./install.sh` 安装到 `~/.gemini/config/plugins/agy-powertools-mods-cli-resume/`。
   - 用 `GetAllPlugins` 确认插件已识别且启用；检查 Sidecar 日志确认成功连接 `DevToolsActivePort` 并挂载顶栏按钮。
   - 选取本机一个真实的桌面端会话执行导出，验证：
     1. 输出格式为 `cd '<workspace>' && agy --resume <id>`；
     2. `agy conversations list --limit 0` 立即出现该会话 ID；
     3. 渲染进程 DOM 中 `[data-testid="ptmod-cli-resume-toolbar-btn"]` 已挂载可见。
