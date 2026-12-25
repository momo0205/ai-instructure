import { spawnSync } from 'node:child_process';

export function copyToClipboard(text, { platform = process.platform } = {}) {
  const input = String(text ?? '');
  if (!input) return { ok: false, error: 'Empty clipboard payload' };

  const candidates =
    platform === 'darwin'
      ? [['pbcopy', []]]
      : platform === 'win32'
        ? [['clip', []]]
        : [
            ['wl-copy', []],
            ['xclip', ['-selection', 'clipboard']],
            ['xsel', ['--clipboard', '--input']]
          ];

  for (const [cmd, args] of candidates) {
    const res = spawnSync(cmd, args, {
      input,
      encoding: 'utf8',
      stdio: ['pipe', 'ignore', 'pipe'],
      timeout: 3000
    });
    if (!res.error && res.status === 0) {
      return { ok: true, method: cmd };
    }
  }

  return { ok: false, error: 'No working clipboard utility found' };
}
