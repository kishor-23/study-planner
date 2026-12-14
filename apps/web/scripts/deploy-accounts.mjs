import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const names = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'BETTER_AUTH_SECRET']
const bindings = Object.fromEntries(names.flatMap(name => {
  const value = process.env[name]?.trim()
  return value ? [[name, value]] : []
}))
const args = ['deploy', '--config', 'wrangler.accounts.jsonc', ...process.argv.slice(2)]
let directory

try {
  // Wrangler uploads these as secret bindings on the new Worker version.
  if (Object.keys(bindings).length === names.length) {
    directory = mkdtempSync(join(tmpdir(), 'studypilot-deploy-'))
    const file = join(directory, 'secrets.json')
    writeFileSync(file, JSON.stringify(bindings), { mode: 0o600 })
    args.push('--secrets-file', file)
  } else if (Object.keys(bindings).length) {
    console.log('Cloudflare Builds has a partial OAuth configuration. Existing Worker bindings will be retained.')
  }

  const cli = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url))
  if (!args.includes('--dry-run')) {
    const migration = spawnSync(process.execPath, [cli, 'd1', 'migrations', 'apply', 'DB', '--remote',
      '--config', 'wrangler.accounts.jsonc'], { stdio: 'inherit' })
    if (migration.error) throw migration.error
    if (migration.status !== 0) throw new Error('D1 migrations failed')
  }
  const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} finally {
  if (directory) rmSync(directory, { recursive: true, force: true })
}
