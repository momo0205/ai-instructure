import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { devNull, tmpdir } from 'node:os'
import { join } from 'node:path'

const source = {
  repository: 'https://github.com/deepseek-ai/dsh-superagent-prototype',
  commit: '8c32a9dc5d72c033816c6a8110b37f40cf94fba4'
}
const checkout = mkdtempSync(join(tmpdir(), 'superagent-replay-'))
const env = {
  PATH: process.env.PATH,
  CI: '1',
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  npm_config_userconfig: devNull
}

function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    cwd: checkout,
    env,
    encoding: 'utf8',
    stdio: ['ignore', capture ? 'pipe' : 2, 2]
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} ${args[0]} exited with ${result.signal ?? result.status}`)
  }
  return result.stdout
}

try {
  run('git', ['init', '--quiet'])
  run('git', ['fetch', '--quiet', '--depth=1', `${source.repository}.git`, source.commit])
  run('git', ['checkout', '--quiet', '--detach', 'FETCH_HEAD'])
  const commit = run('git', ['rev-parse', 'HEAD'], true).trim()
  if (commit !== source.commit) throw new Error(`Unexpected upstream commit ${commit}`)

  run('pnpm', ['install', '--frozen-lockfile', '--ignore-scripts'])
  const testFile = 'tests/runtime.spec.ts'
  const fixture = readFileSync(new URL('./replay.fixture.ts', import.meta.url), 'utf8')
  appendFileSync(join(checkout, testFile), `\n${fixture}`)
  run('pnpm', ['exec', 'vitest', 'run', testFile, '-t', 'records the research replay'])

  const scenarios = JSON.parse(readFileSync(join(checkout, '.research-replay.json'), 'utf8'))
  process.stdout.write(`${JSON.stringify({ source, scenarios }, null, 2)}\n`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  rmSync(checkout, { recursive: true, force: true })
}
