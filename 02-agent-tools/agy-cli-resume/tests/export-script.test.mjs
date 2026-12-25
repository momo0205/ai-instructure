import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const SCRIPT_PATH = fileURLToPath(new URL('../scripts/export-resume.mjs', import.meta.url));

test('export-resume.mjs outputs JSON command using ANTIGRAVITY_CONVERSATION_ID fallback', () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-cli-resume-script-'));
  const desktopDir = join(root, 'antigravity');
  const cliDir = join(root, 'antigravity-cli');
  for (const dir of [desktopDir, cliDir]) {
    mkdirSync(join(dir, 'conversations'), { recursive: true });
    const db = new DatabaseSync(join(dir, 'conversation_summaries.db'));
    db.exec(`
      CREATE TABLE conversation_summaries (
        conversation_id text PRIMARY KEY, title text NOT NULL DEFAULT "", preview text NOT NULL DEFAULT "",
        step_count integer NOT NULL DEFAULT 0, last_modified_time datetime NOT NULL, workspace_uris text NOT NULL,
        status text NOT NULL DEFAULT "", source text NOT NULL DEFAULT "", project_id text NOT NULL DEFAULT "",
        agent_name text NOT NULL DEFAULT "", parent_conversation_id text NOT NULL DEFAULT "", nesting_depth integer NOT NULL DEFAULT 0,
        battle_id text NOT NULL DEFAULT "", winning_conversation_id text NOT NULL DEFAULT "",
        not_fully_idle numeric NOT NULL DEFAULT false, killed numeric NOT NULL DEFAULT false,
        last_user_input_time datetime NOT NULL, last_user_input_step_index integer NOT NULL DEFAULT -1,
        app_data_dir text NOT NULL DEFAULT "", raw_summary blob, group_id text NOT NULL DEFAULT ""
      );
    `);
    db.close();
  }

  const cid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const sumDb = new DatabaseSync(join(desktopDir, 'conversation_summaries.db'));
  sumDb.prepare(`
    INSERT INTO conversation_summaries (
      conversation_id, title, preview, step_count, last_modified_time,
      workspace_uris, status, source, project_id, agent_name,
      parent_conversation_id, nesting_depth, battle_id, winning_conversation_id,
      not_fully_idle, killed, last_user_input_time, last_user_input_step_index,
      app_data_dir, raw_summary, group_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    cid, 'CLI Script Test', 'preview', 3, '2026-12-22 10:00:00+00:00',
    '["file:///Users/demo/Desktop/workspace/ai-instructure"]', 'idle', '', 'proj-1', '',
    '', 0, '', '', 0, 0, '2026-12-22 10:00:00+00:00', 0,
    'antigravity', Buffer.alloc(0), ''
  );
  sumDb.close();
  const convDb = new DatabaseSync(join(desktopDir, 'conversations', `${cid}.db`));
  convDb.exec('CREATE TABLE steps (idx integer PRIMARY KEY);');
  convDb.close();

  try {
    const out = execFileSync(process.execPath, [SCRIPT_PATH, '--json', '--no-copy'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        ANTIGRAVITY_CONVERSATION_ID: cid,
        AGY_RESUME_DESKTOP_DIR: desktopDir,
        AGY_RESUME_CLI_DIR: cliDir
      }
    });
    const parsed = JSON.parse(out);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.bridged, true);
    assert.equal(
      parsed.command,
      `cd '/Users/demo/Desktop/workspace/ai-instructure' && agy --resume ${cid}`
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
