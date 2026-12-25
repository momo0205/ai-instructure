import { fileURLToPath } from 'node:url';

const CONVERSATION_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}$/;

export function isValidConversationId(id) {
  return typeof id === 'string' && CONVERSATION_ID_RE.test(id);
}

export function fileUriToLocalPath(uri) {
  if (typeof uri !== 'string') return '';
  const trimmed = uri.trim();
  if (!trimmed.startsWith('file://')) return '';
  try {
    return fileURLToPath(trimmed);
  } catch {
    return '';
  }
}

export function extractWorkspacePath(workspaceUrisRaw) {
  if (!workspaceUrisRaw) return '';
  let list = [];
  if (Array.isArray(workspaceUrisRaw)) {
    list = workspaceUrisRaw;
  } else if (typeof workspaceUrisRaw === 'string') {
    try {
      const parsed = JSON.parse(workspaceUrisRaw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return '';
    }
  }
  for (const item of list) {
    const local = fileUriToLocalPath(item);
    if (local) return local;
  }
  return '';
}

export function shellSingleQuote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

export function buildResumeCommand({ conversationId, workspacePath = '' }) {
  if (!isValidConversationId(conversationId)) {
    const err = new Error(`Invalid conversation ID: ${String(conversationId)}`);
    err.code = 'INVALID_CONVERSATION_ID';
    throw err;
  }
  const cleanWorkspace = typeof workspacePath === 'string' ? workspacePath.trim() : '';
  if (!cleanWorkspace) {
    return `agy --resume ${conversationId}`;
  }
  return `cd ${shellSingleQuote(cleanWorkspace)} && agy --resume ${conversationId}`;
}
