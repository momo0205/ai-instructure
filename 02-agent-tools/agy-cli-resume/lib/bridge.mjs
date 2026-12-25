import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildResumeCommand,
  extractWorkspacePath,
  isValidConversationId
} from './command.mjs';

const SUMMARY_COLUMNS = [
  'conversation_id',
  'title',
  'preview',
  'step_count',
  'last_modified_time',
  'workspace_uris',
  'status',
  'source',
  'project_id',
  'agent_name',
  'parent_conversation_id',
  'nesting_depth',
  'battle_id',
  'winning_conversation_id',
  'not_fully_idle',
  'killed',
  'last_user_input_time',
  'last_user_input_step_index',
  'app_data_dir',
  'raw_summary',
  'group_id'
];

const SUMMARY_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS conversation_summaries (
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

export function defaultStorePaths({ env = process.env, home = homedir() } = {}) {
  return {
    desktopDir: env.AGY_RESUME_DESKTOP_DIR || env.ANTIGRAVITY_APP_DATA_DIR || join(home, '.gemini', 'antigravity'),
    cliDir: env.AGY_RESUME_CLI_DIR || join(home, '.gemini', 'antigravity-cli')
  };
}

function readSummaryRow(storeDir, conversationId) {
  const dbPath = join(storeDir, 'conversation_summaries.db');
  if (!existsSync(dbPath)) return null;
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    db.exec('PRAGMA busy_timeout = 3000;');
    const row = db
      .prepare(`SELECT ${SUMMARY_COLUMNS.join(', ')} FROM conversation_summaries WHERE conversation_id = ?`)
      .get(conversationId);
    return row || null;
  } catch {
    return null;
  } finally {
    try { db?.close(); } catch {}
  }
}

function readDefaultCliProjectId(cliDir) {
  try {
    const raw = readFileSync(join(cliDir, 'cache', 'default_project_id.txt'), 'utf8').trim();
    if (raw) return raw;
  } catch {}
  return 'default-cli-project';
}

function parseTimestampMs(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return 0;
  const ms = Date.parse(raw.replace(' ', 'T'));
  return Number.isFinite(ms) ? ms : 0;
}

function shouldBridgeDesktopToCli({ desktopSummary, cliSummary, desktopDbExists, cliDbExists }) {
  if (!desktopDbExists) return { needed: false, reason: 'no-desktop-db' };
  if (!cliDbExists || !cliSummary) return { needed: true, reason: 'missing-in-cli' };
  const dSteps = Number(desktopSummary?.step_count ?? 0);
  const cSteps = Number(cliSummary?.step_count ?? 0);
  if (dSteps > cSteps) return { needed: true, reason: 'desktop-more-steps' };
  if (dSteps < cSteps) return { needed: false, reason: 'cli-up-to-date' };
  const dTime = parseTimestampMs(desktopSummary?.last_modified_time);
  const cTime = parseTimestampMs(cliSummary?.last_modified_time);
  if (dTime > cTime) return { needed: true, reason: 'desktop-newer-timestamp' };
  return { needed: false, reason: 'cli-up-to-date' };
}

function vacuumCopyDatabase(srcDbPath, dstDbPath) {
  const tmpPath = `${dstDbPath}.tmp-${process.pid}-${Date.now()}`;
  rmSync(tmpPath, { force: true });
  let srcDb;
  try {
    srcDb = new DatabaseSync(srcDbPath, { readOnly: true });
    srcDb.exec('PRAGMA busy_timeout = 3000;');
    const escapedTmp = tmpPath.replaceAll("'", "''");
    srcDb.exec(`VACUUM INTO '${escapedTmp}'`);
  } catch (err) {
    rmSync(tmpPath, { force: true });
    throw err;
  } finally {
    try { srcDb?.close(); } catch {}
  }

  renameSync(tmpPath, dstDbPath);
  rmSync(`${dstDbPath}-wal`, { force: true });
  rmSync(`${dstDbPath}-shm`, { force: true });
}

function upsertCliSummaryRow(cliDir, sourceRow) {
  const dbPath = join(cliDir, 'conversation_summaries.db');
  mkdirSync(cliDir, { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA busy_timeout = 3000;');
    db.exec(SUMMARY_TABLE_SQL);
    const projectId = readDefaultCliProjectId(cliDir);
    const values = SUMMARY_COLUMNS.map(col => {
      if (col === 'app_data_dir') return 'antigravity-cli';
      if (col === 'project_id') return projectId;
      return sourceRow[col] ?? '';
    });
    const placeholders = SUMMARY_COLUMNS.map(() => '?').join(', ');
    db.prepare(
      `INSERT OR REPLACE INTO conversation_summaries (${SUMMARY_COLUMNS.join(', ')}) VALUES (${placeholders})`
    ).run(...values);
  } finally {
    try { db.close(); } catch {}
  }
}

function syncAuxiliaryFiles(desktopDir, cliDir, conversationId) {
  const srcAnn = join(desktopDir, 'annotations', `${conversationId}.pbtxt`);
  if (existsSync(srcAnn)) {
    const dstAnnDir = join(cliDir, 'annotations');
    mkdirSync(dstAnnDir, { recursive: true });
    const dstAnn = join(dstAnnDir, `${conversationId}.pbtxt`);
    const tmpAnn = `${dstAnn}.tmp-${process.pid}`;
    try {
      copyFileSync(srcAnn, tmpAnn);
      renameSync(tmpAnn, dstAnn);
    } catch {
      rmSync(tmpAnn, { force: true });
    }
  }

  const srcBrain = join(desktopDir, 'brain', conversationId);
  if (existsSync(srcBrain)) {
    const dstBrain = join(cliDir, 'brain', conversationId);
    try {
      if (statSync(srcBrain).isDirectory()) {
        mkdirSync(dstBrain, { recursive: true });
        cpSync(srcBrain, dstBrain, {
          recursive: true,
          force: true,
          errorOnExist: false,
          filter: src => !src.endsWith('.lock')
        });
      }
    } catch {}
  }
}

export function exportResumeSession({
  conversationId,
  desktopDir,
  cliDir,
  skipBridge = false
} = {}) {
  const cid = typeof conversationId === 'string' ? conversationId.trim() : '';
  if (!isValidConversationId(cid)) {
    return {
      ok: false,
      code: 'INVALID_CONVERSATION_ID',
      error: `Invalid conversation ID: ${cid || '(empty)'}`
    };
  }

  const defaults = defaultStorePaths();
  const dDir = desktopDir || defaults.desktopDir;
  const cDir = cliDir || defaults.cliDir;

  const desktopSummary = readSummaryRow(dDir, cid);
  const cliSummary = readSummaryRow(cDir, cid);
  const desktopDbPath = join(dDir, 'conversations', `${cid}.db`);
  const cliDbPath = join(cDir, 'conversations', `${cid}.db`);
  const desktopDbExists = existsSync(desktopDbPath);
  const cliDbExists = existsSync(cliDbPath);

  if (!desktopDbExists && !cliDbExists && !desktopSummary && !cliSummary) {
    return {
      ok: false,
      code: 'CONVERSATION_NOT_FOUND',
      error: `Conversation not found in Desktop or CLI stores: ${cid}`
    };
  }

  let bridged = false;
  let bridgeReason = 'skipped';
  if (!skipBridge) {
    const decision = shouldBridgeDesktopToCli({
      desktopSummary,
      cliSummary,
      desktopDbExists,
      cliDbExists
    });
    bridgeReason = decision.reason;
    if (decision.needed) {
      mkdirSync(join(cDir, 'conversations'), { recursive: true });
      vacuumCopyDatabase(desktopDbPath, cliDbPath);
      if (desktopSummary) {
        upsertCliSummaryRow(cDir, desktopSummary);
      }
      syncAuxiliaryFiles(dDir, cDir, cid);
      bridged = true;
    }
  }

  const activeSummary = bridged ? desktopSummary : (cliSummary || desktopSummary);
  const workspacePath = extractWorkspacePath(activeSummary?.workspace_uris);
  const command = buildResumeCommand({ conversationId: cid, workspacePath });

  return {
    ok: true,
    conversationId: cid,
    title: activeSummary?.title || '',
    workspacePath,
    command,
    bridged,
    bridgeReason,
    source: desktopDbExists && !cliDbExists ? 'desktop' : (cliDbExists ? 'cli' : 'desktop')
  };
}
