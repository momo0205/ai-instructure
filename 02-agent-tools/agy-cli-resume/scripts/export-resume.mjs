#!/usr/bin/env node
import { exportResumeSession } from '../lib/bridge.mjs';
import { copyToClipboard } from '../lib/clipboard.mjs';

function parseArgs(argv) {
  let conversationId = '';
  let json = false;
  let copy = true;
  let skipBridge = false;

  for (const arg of argv) {
    if (arg === '--json') json = true;
    else if (arg === '--no-copy') copy = false;
    else if (arg === '--no-bridge') skipBridge = true;
    else if (!arg.startsWith('-') && !conversationId) conversationId = arg;
  }

  if (!conversationId) {
    conversationId = process.env.ANTIGRAVITY_CONVERSATION_ID || '';
  }

  return { conversationId, json, copy, skipBridge };
}

const opts = parseArgs(process.argv.slice(2));
const result = exportResumeSession({
  conversationId: opts.conversationId,
  skipBridge: opts.skipBridge
});

if (!result.ok) {
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } else {
    process.stderr.write(`Error (${result.code}): ${result.error}\n`);
  }
  process.exit(1);
}

let copied = false;
if (opts.copy) {
  const clip = copyToClipboard(result.command);
  copied = clip.ok;
}

const payload = { ...result, copied };
if (opts.json) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
} else {
  process.stdout.write(`${result.command}\n`);
}
