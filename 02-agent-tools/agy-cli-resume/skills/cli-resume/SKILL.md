---
name: cli-resume
description: Export an Antigravity conversation as a Codex-style terminal resume command (`cd '<workspace>' && agy --resume <conversation-id>`), automatically bridging Desktop App sessions into `~/.gemini/antigravity-cli/` and copying the command to the system clipboard.
---

# Export CLI Resume Command (`/cli-resume`)

When the user invokes `/cli-resume` or asks to export the current (or a specific) Antigravity conversation as a terminal resume command like Codex (`cd '<workspace>' && agy --resume <id>`):

1. Run the bundled export script via `run_command` (omit `<conversation-id>` to export the current conversation automatically via `ANTIGRAVITY_CONVERSATION_ID`):

   ```bash
   node ~/.gemini/config/plugins/agy-powertools-mods-cli-resume/scripts/export-resume.mjs --json [conversation-id]
   ```

2. Parse the JSON output (`ok`, `command`, `workspacePath`, `bridged`, `copied`, `title`).
3. Present the exact `command` inside a fenced `bash` code block so the user can see and reuse it immediately, and note whether it was copied to the clipboard (`copied: true`) and bridged from the Desktop App store to `agy` CLI (`bridged: true`).
4. If `ok` is `false`, report the `code` and `error` clearly without guessing a command.
