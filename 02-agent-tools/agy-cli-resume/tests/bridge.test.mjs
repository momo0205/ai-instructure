import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { exportResumeSession } from '../lib/bridge.mjs';

const SUMMARY_SCHEMA = `
CREATE TABLE conversation_summaries (
  conversation_id text PRIMARY KEY,
  title text NOT NULL DEFAULT "",
  preview text NOT NULL DEFAULT "",
  step_count integer NOT NULL DEFAULT 0,
  last_modified_time datetime NOT NULL,
  workspace_uris text NOT NULL,
  status text NOT NULL DEFAULT "",
  source text NOT NULL DEFAULT "",
  project_id text NOT NULL DEFAULT "",
  agent_name text NOT NULL DEFAULT "",
  parent_conversation_id text NOT NULL DEFAULT "",
  nesting_depth integer NOT NULL DEFAULT 0,
  battle_id text NOT NULL DEFAULT "",
  winning_conversation_id text NOT NULL DEFAULT "",
  not_fully_idle numeric NOT NULL DEFAULT false,
  killed numeric NOT NULL DEFAULT false,
  last_user_input_time datetime NOT NULL,
  last_user_input_step_index integer NOT NULL DEFAULT -1,
  app_data_dir text NOT NULL DEFAULT "",
  raw_summary blob,
  group_id text NOT NULL DEFAULT ""
);
`;

function initStore(dir) {
  mkdirSync(join(dir, 'conversations'), { recursive: true });
  mkdirSync(join(dir, 'annotations'), { recursive: true });
  mkdirSync(join(dir, 'brain'), { recursive: true });
  mkdirSync(join(dir, 'cache'), { recursive: true });
  const db = new DatabaseSync(join(dir, 'conversation_summaries.db'));
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SUMMARY_SCHEMA);
  db.close();
}

function seedConversation(dir, {
  id,
  title = 'Test Session',
  stepCount = 10,
  modifiedTime = '2026-12-22 10:00:00+00:00',
  workspaceUri = 'file:///Users/demo/Desktop/workspace/ai-instructure',
  appDataDir = 'antigravity',
  projectId = 'proj-123',
  stepPayload = 'hello-from-desktop',
  keepOpenWal = false
}) {
  const sumDb = new DatabaseSync(join(dir, 'conversation_summaries.db'));
  sumDb.prepare(`
    INSERT OR REPLACE INTO conversation_summaries (
      conversation_id, title, preview, step_count, last_modified_time,
      workspace_uris, status, source, project_id, agent_name,
      parent_conversation_id, nesting_depth, battle_id, winning_conversation_id,
      not_fully_idle, killed, last_user_input_time, last_user_input_step_index,
      app_data_dir, raw_summary, group_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, title, 'preview', stepCount, modifiedTime,
    JSON.stringify([workspaceUri]), 'idle', '', projectId, '',
    '', 0, '', '', 0, 0, modifiedTime, 0,
    appDataDir, Buffer.from([0x0a, 0x05, 0x68, 0x65, 0x6c, 0x6c, 0x6f]), ''
  );
  sumDb.close();

  const convDb = new DatabaseSync(join(dir, 'conversations', `${id}.db`));
  convDb.exec('PRAGMA journal_mode = WAL;');
  convDb.exec('CREATE TABLE steps (idx integer PRIMARY KEY, step_payload blob);');
  convDb.prepare('INSERT OR REPLACE INTO steps (idx, step_payload) VALUES (0, ?)').run(Buffer.from(stepPayload));
  if (!keepOpenWal) {
    convDb.close();
    return null;
  }
  return convDb;
}

test('bridges Desktop-only WAL conversation into CLI store and formats command', () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-cli-resume-test-'));
  const desktopDir = join(root, 'antigravity');
  const cliDir = join(root, 'antigravity-cli');
  initStore(desktopDir);
  initStore(cliDir);
  writeFileSync(join(cliDir, 'cache', 'default_project_id.txt'), 'default-cli-project\n');

  const cid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const openDesktopDb = seedConversation(desktopDir, {
    id: cid,
    title: 'Export Agy Sessions Plugin',
    stepCount: 15,
    keepOpenWal: true
  });
  writeFileSync(join(desktopDir, 'annotations', `${cid}.pbtxt`), 'title: "Export Agy Sessions Plugin"\n');
  mkdirSync(join(desktopDir, 'brain', cid), { recursive: true });
  writeFileSync(join(desktopDir, 'brain', cid, 'notes.md'), '# hello\n');

  try {
    const res = exportResumeSession({
      conversationId: cid,
      desktopDir,
      cliDir
    });

    assert.equal(res.ok, true);
    assert.equal(res.bridged, true);
    assert.equal(res.title, 'Export Agy Sessions Plugin');
    assert.equal(res.workspacePath, '/Users/demo/Desktop/workspace/ai-instructure');
    assert.equal(
      res.command,
      `cd '/Users/demo/Desktop/workspace/ai-instructure' && agy --resume ${cid}`
    );

    // Verify CLI DB has complete data even while Desktop WAL was open
    const cliConvDb = new DatabaseSync(join(cliDir, 'conversations', `${cid}.db`));
    const row = cliConvDb.prepare('SELECT step_payload FROM steps WHERE idx = 0').get();
    cliConvDb.close();
    assert.equal(Buffer.from(row.step_payload).toString('utf8'), 'hello-from-desktop');

    // Verify CLI summary row has app_data_dir='antigravity-cli' and default-cli-project
    const cliSumDb = new DatabaseSync(join(cliDir, 'conversation_summaries.db'));
    const sumRow = cliSumDb.prepare('SELECT app_data_dir, project_id, step_count FROM conversation_summaries WHERE conversation_id = ?').get(cid);
    cliSumDb.close();
    assert.equal(sumRow.app_data_dir, 'antigravity-cli');
    assert.equal(sumRow.project_id, 'default-cli-project');
    assert.equal(sumRow.step_count, 15);

    // Verify annotations & brain copied
    assert.equal(readFileSync(join(cliDir, 'annotations', `${cid}.pbtxt`), 'utf8'), 'title: "Export Agy Sessions Plugin"\n');
    assert.equal(readFileSync(join(cliDir, 'brain', cid, 'notes.md'), 'utf8'), '# hello\n');
  } finally {
    openDesktopDb?.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('does not overwrite CLI conversation when CLI has newer step_count', () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-cli-resume-newer-'));
  const desktopDir = join(root, 'antigravity');
  const cliDir = join(root, 'antigravity-cli');
  initStore(desktopDir);
  initStore(cliDir);

  const cid = '11111111-2222-3333-4444-555555555555';
  seedConversation(desktopDir, { id: cid, stepCount: 10, stepPayload: 'older-desktop' });
  seedConversation(cliDir, { id: cid, stepCount: 25, appDataDir: 'antigravity-cli', projectId: 'default-cli-project', stepPayload: 'newer-cli' });

  try {
    const res = exportResumeSession({ conversationId: cid, desktopDir, cliDir });
    assert.equal(res.ok, true);
    assert.equal(res.bridged, false);
    assert.equal(res.bridgeReason, 'cli-up-to-date');

    const cliConvDb = new DatabaseSync(join(cliDir, 'conversations', `${cid}.db`));
    const row = cliConvDb.prepare('SELECT step_payload FROM steps WHERE idx = 0').get();
    cliConvDb.close();
    assert.equal(Buffer.from(row.step_payload).toString('utf8'), 'newer-cli');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('returns CONVERSATION_NOT_FOUND for nonexistent conversation ID', () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-cli-resume-missing-'));
  const desktopDir = join(root, 'antigravity');
  const cliDir = join(root, 'antigravity-cli');
  initStore(desktopDir);
  initStore(cliDir);

  try {
    const res = exportResumeSession({
      conversationId: '99999999-9999-9999-9999-999999999999',
      desktopDir,
      cliDir
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'CONVERSATION_NOT_FOUND');
    assert.equal(existsSync(join(cliDir, 'conversations', '99999999-9999-9999-9999-999999999999.db')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
