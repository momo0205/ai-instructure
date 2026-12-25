import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function resolveDevToolsPortFile({ platform = process.platform, env = process.env, home = homedir() } = {}) {
  if (env.ANTIGRAVITY_CDP_PORT_FILE) return env.ANTIGRAVITY_CDP_PORT_FILE;
  if (env.AGY_BROWSER_ACTIVE_PORT_FILE) return env.AGY_BROWSER_ACTIVE_PORT_FILE;
  const userDataDir = env.ANTIGRAVITY_USER_DATA_DIR
    ? env.ANTIGRAVITY_USER_DATA_DIR
    : platform === 'darwin'
      ? join(home, 'Library', 'Application Support', 'Antigravity')
      : platform === 'win32'
        ? join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'Antigravity')
        : join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Antigravity');
  return join(userDataDir, 'DevToolsActivePort');
}

export function readDevToolsPort(options = {}) {
  try {
    const raw = readFileSync(resolveDevToolsPortFile(options), 'utf8');
    const port = Number(raw.split(/\r?\n/)[0]?.trim());
    return Number.isInteger(port) && port > 0 && port < 65536 ? port : null;
  } catch {
    return null;
  }
}

export function isHubPageTarget(target) {
  return Boolean(
    target &&
    target.type === 'page' &&
    typeof target.webSocketDebuggerUrl === 'string' &&
    typeof target.url === 'string' &&
    /^https?:\/\/(127\.0\.0\.1|localhost):\d+\//.test(target.url)
  );
}

export async function listHubTargets(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(3000)
  });
  if (!res.ok) throw new Error(`CDP target list failed: HTTP ${res.status}`);
  const targets = await res.json();
  return Array.isArray(targets) ? targets.filter(isHubPageTarget) : [];
}

export async function connectCdp(wsUrl, { onEvent, onClose } = {}) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error('CDP WebSocket connect timeout'));
    }, 5000);
    ws.addEventListener('open', () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
    ws.addEventListener('error', err => {
      clearTimeout(timer);
      reject(err instanceof Error ? err : new Error('CDP WebSocket connect error'));
    }, { once: true });
  });

  ws.addEventListener('message', event => {
    let msg;
    try {
      msg = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (typeof msg.id === 'number') {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      } else {
        entry.resolve(msg.result);
      }
    } else if (msg.method && typeof onEvent === 'function') {
      onEvent(msg.method, msg.params || {});
    }
  });

  ws.addEventListener('close', () => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('CDP connection closed'));
    }
    pending.clear();
    if (typeof onClose === 'function') onClose();
  });

  const send = (method, params = {}, timeoutMs = 8000) => new Promise((resolve, reject) => {
    if (ws.readyState !== WebSocket.OPEN) {
      reject(new Error('CDP socket is not open'));
      return;
    }
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP call timeout: ${method}`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const close = () => {
    try { ws.close(); } catch {}
  };

  return { send, close, socket: ws };
}
