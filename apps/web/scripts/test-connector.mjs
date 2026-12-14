import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { build } from 'esbuild'

const output = mkdtempSync(join(tmpdir(), 'studypilot-connector-test-'))
try {
  const file = join(output, 'connector.test.cjs')
  await build({
    entryPoints: ['tests/connector.test.ts'], outfile: file, platform: 'node', bundle: true,
    plugins: [{
      name: 'worker-entrypoint-for-node-tests',
      setup(build) {
        build.onResolve({ filter: /^cloudflare:workers$/ }, args => ({ path: args.path, namespace: 'worker-test' }))
        build.onLoad({ filter: /.*/, namespace: 'worker-test' }, () => ({ contents: 'export class WorkerEntrypoint {}' }))
      },
    }],
  })
  const run = spawnSync(process.execPath, [file], { stdio: 'inherit' })
  if (run.error) throw run.error
  process.exitCode = run.status ?? 1
} finally {
  rmSync(output, { recursive: true, force: true })
}
