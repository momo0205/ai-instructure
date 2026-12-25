import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportResumeSession } from '../../lib/bridge.mjs';
import { copyToClipboard } from '../../lib/clipboard.mjs';
import { connectCdp, listHubTargets, readDevToolsPort } from '../../lib/cdp-client.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const RENDERER_SCRIPT = readFileSync(join(HERE, 'renderer-ui.js'), 'utf8');
const BINDING_NAME = '__ptmodCliResumeHost';

const attached = new Map();
let stopping = false;

function log(message) {
  process.stdout.write(`[${new Date().toISOString()}] [cli-resume-injector] ${message}\n`);
}

async function handleBindingCall(client, payloadStr) {
  let req;
  try {
    req = JSON.parse(payloadStr);
  } catch {
    return;
  }
  if (!req || typeof req.id !== 'string') return;

  let response;
  try {
    if (req.method === 'exportResumeCommand') {
      const res = exportResumeSession({ conversationId: req.conversationId });
      if (res.ok) {
        const clip = copyToClipboard(res.command);
        response = { ...res, copied: clip.ok };
      } else {
        response = res;
      }
    } else {
      response = { ok: false, error: `Unknown method: ${req.method}` };
    }
  } catch (err) {
    response = { ok: false, error: err?.message || String(err) };
  }

  try {
    await client.send('Runtime.evaluate', {
      expression: `globalThis.__ptmodCliResumeReceive?.(${JSON.stringify(req.id)}, ${JSON.stringify(response)});`
    });
  } catch {}
}

async function attachTarget(target) {
  const key = target.id || target.webSocketDebuggerUrl;
  if (attached.has(key)) return;
  attached.set(key, { state: 'connecting' });

  try {
    let client;
    client = await connectCdp(target.webSocketDebuggerUrl, {
      onEvent(method, params) {
        if (method === 'Runtime.bindingCalled' && params.name === BINDING_NAME) {
          void handleBindingCall(client, params.payload);
        }
      },
      onClose() {
        attached.delete(key);
      }
    });

    attached.set(key, { state: 'connected', client });
    await client.send('Runtime.enable');
    await client.send('Page.enable').catch(() => {});
    await client.send('Runtime.addBinding', { name: BINDING_NAME });
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: RENDERER_SCRIPT }).catch(() => {});
    await client.send('Runtime.evaluate', { expression: RENDERER_SCRIPT });
    log(`Injected UI into Hub target ${target.id || target.url}`);
  } catch (err) {
    attached.delete(key);
    log(`Attach failed (${target.id || 'unknown'}): ${err?.message || err}`);
  }
}

async function scanOnce() {
  if (stopping) return;
  const port = readDevToolsPort();
  if (!port) return;
  try {
    const targets = await listHubTargets(port);
    for (const target of targets) {
      await attachTarget(target);
    }
  } catch {}
}

function shutdown() {
  stopping = true;
  for (const entry of attached.values()) {
    entry.client?.close();
  }
  attached.clear();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

log('Sidecar started; watching DevToolsActivePort for Antigravity Hub targets');
void scanOnce();
setInterval(() => { void scanOnce(); }, 4000);
