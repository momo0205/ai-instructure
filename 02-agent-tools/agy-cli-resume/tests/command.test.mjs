import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidConversationId,
  fileUriToLocalPath,
  extractWorkspacePath,
  shellSingleQuote,
  buildResumeCommand
} from '../lib/command.mjs';

test('isValidConversationId accepts standard UUIDs and safe IDs', () => {
  assert.equal(isValidConversationId('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'), true);
  assert.equal(isValidConversationId('01234567-89ab-7cde-8abc-000000000001'), true);
  assert.equal(isValidConversationId('abc_123~test'), true);
});

test('isValidConversationId rejects unsafe or malformed IDs', () => {
  assert.equal(isValidConversationId(''), false);
  assert.equal(isValidConversationId('../secret'), false);
  assert.equal(isValidConversationId('id; rm -rf /'), false);
  assert.equal(isValidConversationId('id with spaces'), false);
  assert.equal(isValidConversationId(null), false);
});

test('fileUriToLocalPath decodes POSIX file URIs with spaces and CJK', () => {
  assert.equal(
    fileUriToLocalPath('file:///Users/demo/Desktop/workspace/ai-instructure'),
    '/Users/demo/Desktop/workspace/ai-instructure'
  );
  assert.equal(
    fileUriToLocalPath('file:///Users/demo/My%20Docs/%E6%B5%8B%E8%AF%95'),
    '/Users/demo/My Docs/测试'
  );
  assert.equal(fileUriToLocalPath('https://example.com/foo'), '');
  assert.equal(fileUriToLocalPath(''), '');
});

test('extractWorkspacePath parses JSON array of workspace URIs', () => {
  assert.equal(
    extractWorkspacePath('["file:///Users/demo/Desktop/workspace/ai-instructure"]'),
    '/Users/demo/Desktop/workspace/ai-instructure'
  );
  assert.equal(extractWorkspacePath('[]'), '');
  assert.equal(extractWorkspacePath('not-json'), '');
});

test('shellSingleQuote escapes embedded single quotes safely', () => {
  assert.equal(
    shellSingleQuote('/Users/demo/Desktop/workspace/ai-instructure'),
    "'/Users/demo/Desktop/workspace/ai-instructure'"
  );
  assert.equal(
    shellSingleQuote("/Users/demo/Bob's Repo"),
    "'/Users/demo/Bob'\\''s Repo'"
  );
});

test('buildResumeCommand formats Codex-style cd && agy --resume command', () => {
  assert.equal(
    buildResumeCommand({
      conversationId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      workspacePath: '/Users/demo/Desktop/workspace/ai-instructure'
    }),
    "cd '/Users/demo/Desktop/workspace/ai-instructure' && agy --resume aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
  );
  assert.equal(
    buildResumeCommand({
      conversationId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      workspacePath: ''
    }),
    'agy --resume aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  );
  assert.throws(
    () => buildResumeCommand({ conversationId: '../bad', workspacePath: '/tmp' }),
    /INVALID_CONVERSATION_ID|Invalid conversation ID/i
  );
});
