# CLI Resume Exporter (`agy-powertools-mods-cli-resume`)

一键将 Antigravity 桌面端或 `agy` CLI 会话导出为 Codex 风格的终端恢复命令：

```bash
cd '/Users/demo/Desktop/workspace/ai-instructure' && agy --resume <conversation-id>
```

## 主要能力

1. **桌面端原生界面入口**（通过 Sidecar + 本机 CDP 注入，与 `agy-powertools` 伴生共存）：
   - **会话顶栏按钮**：当前会话顶部操作栏新增 `CLI 恢复` 按钮，点击即桥接并复制恢复命令。
   - **侧栏会话右键/三点菜单**：在任意会话菜单中新增「复制 CLI 恢复命令」。
2. **斜杠命令 (`/cli-resume`)**：
   - 在 Antigravity 桌面端或 `agy` CLI 中直接输入 `/cli-resume`（可选指定 `<conversation-id>`），自动桥接、写入系统剪贴板并输出命令。
3. **Desktop → CLI 自动安全桥接**：
   - 当会话仅存在于桌面端（`~/.gemini/antigravity`）或桌面端步数更新时，使用 SQLite `VACUUM INTO` 在线原子备份同步至 `~/.gemini/antigravity-cli`，同时保护 CLI 侧更新的会话不被倒退覆盖。

## 安装与卸载

```bash
# 安装到 ~/.gemini/config/plugins/agy-powertools-mods-cli-resume/
./install.sh

# 运行单元测试
npm test

# 卸载
./uninstall.sh
```

## 运行时与权限范围说明

- **本地读取**：`~/.gemini/antigravity/`（只读）、`~/Library/Application Support/Antigravity/DevToolsActivePort`（本机回环 CDP）。
- **本地写入**：`~/.gemini/antigravity-cli/`（仅在导出桌面端会话时按需桥接对应会话数据库、摘要行与产物目录）。
- **网络访问**：无外部网络请求，仅连接本机 `127.0.0.1` DevTools 端口。
- **安全约束**：不修改 `app.asar`、不修改 `agy-powertools/`、不接触任何 OAuth / Refresh Token、不使用 `innerHTML` 或 `eval`。
