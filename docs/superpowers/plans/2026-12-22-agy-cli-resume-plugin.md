# Antigravity CLI Resume Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and install the `agy-powertools-mods-cli-resume` Antigravity plugin so users can export `cd '<workspace>' && agy --resume <conversation-id>` from the desktop titlebar button, sidebar context menu, or `/cli-resume` slash command, automatically bridging Desktop sessions into `~/.gemini/antigravity-cli/`.

**Architecture:** Zero-dependency Node.js (v22+ ESM + built-in `node:sqlite`) package under `02-agent-tools/agy-cli-resume/` installed as plain files into `~/.gemini/config/plugins/agy-powertools-mods-cli-resume/`. Core logic is split into pure command formatting (`lib/command.mjs`), atomic SQLite WAL-safe Desktop→CLI bridging (`lib/bridge.mjs`), clipboard helper (`lib/clipboard.mjs`), CLI entry (`scripts/export-resume.mjs`), and a CDP UI injector sidecar (`sidecars/injector/`) plus `/cli-resume` skill (`skills/cli-resume/SKILL.md`).

**Tech Stack:** Node.js 22+ (`node:sqlite`, `node:test`, built-in `WebSocket`), Antigravity Plugin + Sidecar + Skill API, macOS `pbcopy` (with Linux/Windows fallbacks).

---

### Task 1: Scaffold plugin package & implement `lib/command.mjs` (TDD)

**Files:**
- Create: `02-agent-tools/agy-cli-resume/package.json`
- Create: `02-agent-tools/agy-cli-resume/plugin.json`
- Create: `02-agent-tools/agy-cli-resume/tests/command.test.mjs`
- Create: `02-agent-tools/agy-cli-resume/lib/command.mjs`

- [ ] **Step 1: Create `package.json`, `plugin.json`, and failing unit test `tests/command.test.mjs`**

Test cases:
- `isValidConversationId`: accepts UUIDs and safe IDs; rejects `../`, spaces, empty, `; rm -rf`.
- `fileUriToLocalPath`: decodes `file:///Users/demo/Desktop/workspace/ai-instructure`, spaces `%20`, Chinese UTF-8 paths, and rejects non-file URIs.
- `shellSingleQuote`: wraps normal paths in `'...'` and escapes embedded `'` as `'\''`.
- `buildResumeCommand`: produces `cd '/Users/demo/Desktop/workspace/ai-instructure' && agy --resume <id>` when workspace exists, and `agy --resume <id>` when workspace is empty.

- [ ] **Step 2: Run `node --test 02-agent-tools/agy-cli-resume/tests/command.test.mjs` to verify RED**
- [ ] **Step 3: Implement `lib/command.mjs`**
- [ ] **Step 4: Re-run `node --test 02-agent-tools/agy-cli-resume/tests/command.test.mjs` to verify GREEN**

---

### Task 2: Implement `lib/bridge.mjs` & `lib/clipboard.mjs` (TDD)

**Files:**
- Create: `02-agent-tools/agy-cli-resume/tests/bridge.test.mjs`
- Create: `02-agent-tools/agy-cli-resume/lib/bridge.mjs`
- Create: `02-agent-tools/agy-cli-resume/lib/clipboard.mjs`

- [ ] **Step 1: Write failing unit tests in `tests/bridge.test.mjs`**

Test cases using isolated temp `desktopDir` and `cliDir` with real `node:sqlite` databases in WAL mode:
1. Desktop-only WAL conversation (`step_count=12`) → bridges `conversations/<id>.db` atomically via `VACUUM INTO`, upserts `conversation_summaries` with `app_data_dir='antigravity-cli'` and `project_id='default-cli-project'`, copies `annotations/<id>.pbtxt` and `brain/<id>/`, returns `{ ok: true, bridged: true, command: "cd '...' && agy --resume <id>" }`.
2. Already-bridged conversation where CLI has MORE steps (`cli.step_count=20 > desktop.step_count=12`) → does NOT overwrite CLI `.db` or summary row (`bridged: false`, `reason: 'cli-newer-or-equal'`).
3. CLI-only conversation → zero writes (`bridged: false`), returns valid `cd '...' && agy --resume <id>`.
4. Nonexistent conversation ID → throws/returns `{ ok: false, code: 'CONVERSATION_NOT_FOUND' }`.

- [ ] **Step 2: Run `node --test 02-agent-tools/agy-cli-resume/tests/bridge.test.mjs` to verify RED**
- [ ] **Step 3: Implement `lib/bridge.mjs` and `lib/clipboard.mjs`**
- [ ] **Step 4: Re-run `node --test 02-agent-tools/agy-cli-resume/tests/bridge.test.mjs` to verify GREEN**

---

### Task 3: Implement CLI script `scripts/export-resume.mjs` & Skill `skills/cli-resume/SKILL.md` (TDD)

**Files:**
- Create: `02-agent-tools/agy-cli-resume/tests/export-script.test.mjs`
- Create: `02-agent-tools/agy-cli-resume/scripts/export-resume.mjs`
- Create: `02-agent-tools/agy-cli-resume/skills/cli-resume/SKILL.md`

- [ ] **Step 1: Write failing CLI integration test in `tests/export-script.test.mjs`**
- [ ] **Step 2: Run test to verify RED**
- [ ] **Step 3: Implement `scripts/export-resume.mjs` (`--json`, `--no-copy`, positional `<conversation-id>`, fallback to `ANTIGRAVITY_CONVERSATION_ID`) and `skills/cli-resume/SKILL.md`**
- [ ] **Step 4: Run all tests (`node --test 02-agent-tools/agy-cli-resume/tests/*.test.mjs`) to verify GREEN**

---

### Task 4: Implement Desktop Native UI Injector Sidecar (`sidecars/injector/`)

**Files:**
- Create: `02-agent-tools/agy-cli-resume/lib/cdp-client.mjs`
- Create: `02-agent-tools/agy-cli-resume/sidecars/injector/sidecar.json`
- Create: `02-agent-tools/agy-cli-resume/sidecars/injector/renderer-ui.js`
- Create: `02-agent-tools/agy-cli-resume/sidecars/injector/main.mjs`

- [ ] **Step 1: Implement `lib/cdp-client.mjs`** (reads `DevToolsActivePort`, discovers Hub page target, connects via built-in `WebSocket`, supports `send()` and event listeners for `Runtime.bindingCalled`).
- [ ] **Step 2: Implement `sidecars/injector/renderer-ui.js`** (safe DOM-only injection using `document.createElement`, zero `innerHTML`:
  - Topbar button `data-testid="ptmod-cli-resume-toolbar-btn"` inside `[data-testid="pane-titlebar-toolbar"]` before `[data-testid="titlebar-more-actions"]`.
  - Context/kebab menu item `data-testid="ptmod-cli-resume-menu-item"` injected into `[role="menu"]` when opened from a sidebar conversation row or titlebar menu.
  - Lightweight themed toast showing copied command and bridge status.)
- [ ] **Step 3: Implement `sidecars/injector/main.mjs` and `sidecars/injector/sidecar.json`** (binds `__ptmodCliResumeHost`, serves `exportResumeCommand` via `lib/bridge.mjs` + `lib/clipboard.mjs`, reconnects cleanly on navigation/reload).

---

### Task 5: Installer, Docs, Workspace Registration, and End-to-End Verification

**Files:**
- Create: `02-agent-tools/agy-cli-resume/install.sh`
- Create: `02-agent-tools/agy-cli-resume/uninstall.sh`
- Create: `02-agent-tools/agy-cli-resume/README.md`
- Modify: `projects.yaml` (register `agy-cli-resume` under `02 Agent 工具`)

- [ ] **Step 1: Write `install.sh`, `uninstall.sh`, and `README.md`**
- [ ] **Step 2: Run full test suite (`node --test 02-agent-tools/agy-cli-resume/tests/*.test.mjs`)**
- [ ] **Step 3: Run `./02-agent-tools/agy-cli-resume/install.sh` to install into `~/.gemini/config/plugins/agy-powertools-mods-cli-resume/`**
- [ ] **Step 4: End-to-end live verification**:
  - Verify `GetAllPlugins` lists `agy-powertools-mods-cli-resume` with `disabled: false` and skill `cli-resume`.
  - Run `scripts/export-resume.mjs` on a real Desktop conversation ID (without overwriting anything newer) and confirm `agy conversations list --limit 0` recognizes it and the generated command is valid.
  - Verify the sidecar runs and injects `[data-testid="ptmod-cli-resume-toolbar-btn"]` into the live Antigravity Hub DOM via CDP check.
- [ ] **Step 5: Record memory in `.memory/ledger.jsonl` via `python3 .memory/mem.py add`**.
