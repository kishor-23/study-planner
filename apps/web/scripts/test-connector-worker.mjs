import assert from 'node:assert/strict'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'

const scratch = mkdtempSync(join(tmpdir(), 'studypilot-mcp-worker-test-'))
const output = kind => join(scratch, kind)

function bundle(kind) {
  const command = spawnSync(process.execPath, [
    'node_modules/wrangler/bin/wrangler.js', 'deploy', '--dry-run',
    '--config', `wrangler.mcp-${kind}.example.jsonc`, '--outdir', output(kind),
  ], {
    encoding: 'utf8',
    env: { ...process.env, XDG_CONFIG_HOME: scratch, WRANGLER_SEND_METRICS: 'false' },
  })
  if (command.status !== 0) throw new Error(command.error?.message ?? command.stdout + command.stderr)
}

let mf
try {
  bundle('app')
  bundle('auth')
  const origin = 'https://study.example.org'
  const secret = 'local-test-fixture-secret-with-at-least-32-characters'
  const bindings = {
    APP_ORIGIN: origin,
    BETTER_AUTH_SECRET: secret,
    GOOGLE_CLIENT_ID: 'unused-test-id',
    GOOGLE_CLIENT_SECRET: 'unused-test-secret',
    MCP_ENABLED: 'true',
  }
  const common = {
    modules: true, modulesRoot: scratch, compatibilityDate: '2026-12-12',
    bindings, d1Databases: { DB: 'test-interview-db' },
  }
  mf = new Miniflare(convertV4MiniflareOptions({ workers: [
    {
      ...common, name: 'app', scriptPath: join(output('app'), 'index.js'),
      compatibilityFlags: ['nodejs_compat'],
      serviceBindings: { MCP_AUTH: 'auth', ASSETS: () => new Response('Assets') },
    },
    {
      ...common, name: 'auth', scriptPath: join(output('auth'), 'mcp-auth.js'),
      compatibilityFlags: ['nodejs_compat', 'global_fetch_strictly_public'],
      kvNamespaces: { OAUTH_KV: 'test-interview-kv' },
      ratelimits: { MCP_OAUTH_RATE: { namespace_id: '1001', simple: { limit: 8, period: 60 } } },
    },
  ] }))

  const db = await mf.getD1Database('DB', 'app')
  for (const file of ['0001_accounts_and_sync.sql', '0003_interview_drafts.sql']) {
    await db.exec(readFileSync('worker/migrations/' + file, 'utf8').replaceAll('\n', ' '))
  }
  const now = Date.now()
  const owner = 'test-owner'
  const token = randomBytes(32).toString('hex')
  await db.prepare('INSERT INTO "user" (id,name,email,email_verified,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .bind(owner, 'Test Learner', 'integration@example.org', 1, now, now).run()
  await db.prepare('INSERT INTO "session" (id,expires_at,token,created_at,updated_at,user_id) VALUES (?,?,?,?,?,?)')
    .bind('test-session', now + 300000, token, now, now, owner).run()
  // Disconnected or failed authorizations must not use connection slots.
  for (let attempt = 0; attempt < 8; attempt++) {
    await db.prepare('INSERT INTO mcp_grants (id, owner, created_at, revoked_at) VALUES (?, ?, ?, ?)')
      .bind('revoked-' + attempt, owner, now, now).run()
  }
  const signature = createHmac('sha256', secret).update(token).digest('base64')
  const cookie = '__Secure-better-auth.session_token=' + encodeURIComponent(token + '.' + signature)
  const fetch = (path, init) => mf.dispatchFetch(origin + path, init)
  const meta = await fetch('/.well-known/oauth-protected-resource/api/mcp')
  assert.equal((await meta.json()).resource, origin + '/api/mcp')
  const discovery = await fetch('/.well-known/oauth-authorization-server')
  assert.equal((await discovery.json()).issuer, origin)

  for (const redirect of ['https://claude.ai/api/mcp/auth_callback', 'https://chatgpt.com/connector_platform_oauth_redirect']) {
    const registrationResponse = await fetch('/api/mcp-oauth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: 'Local test', redirect_uris: [redirect], token_endpoint_auth_method: 'none' }),
    })
    assert.equal(registrationResponse.status, 201)
    const { client_id: clientId } = await registrationResponse.json()
    const verifier = randomBytes(32).toString('base64url')
    const query = new URLSearchParams({
      client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'study:propose',
      state: 'test-state', code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), resource: origin + '/api/mcp',
    })
    const consent = await fetch('/api/mcp-oauth/authorize?' + query, { headers: { Cookie: cookie } })
    assert.equal(consent.headers.get('Referrer-Policy'), 'same-origin')
    const consentHtml = await consent.text()
    assert.match(consentHtml, /Allow connector/)
    assert.ok(consentHtml.includes('action="' + origin + '/api/mcp-oauth/authorize?'))
    const httpConsent = await mf.dispatchFetch(origin.replace('https:', 'http:') + '/api/mcp-oauth/authorize?' + query, {
      redirect: 'manual',
    })
    assert.equal(httpConsent.status, 307)
    assert.equal(httpConsent.headers.get('Location'), origin + '/api/mcp-oauth/authorize?' + query)
    const crossOrigin = await fetch('/api/mcp-oauth/authorize?' + query, {
      method: 'POST', headers: { Cookie: cookie, Origin: 'null', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'workspace=',
    })
    assert.equal(crossOrigin.status, 403)
    const authorization = await fetch('/api/mcp-oauth/authorize?' + query, {
      method: 'POST', redirect: 'manual',
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'workspace=',
    })
    assert.equal(authorization.status, 200)
    const handoff = await authorization.text()
    assert.match(handoff, /Workspace approved/)
    const returnLink = handoff.match(/id="return-to-assistant" href="([^"]+)"/)?.[1]
    assert.ok(returnLink)
    const callback = new URL(returnLink.replaceAll('&amp;', '&'))
    assert.equal(callback.origin + callback.pathname, redirect)
    assert.equal(callback.searchParams.get('state'), 'test-state')
    const exchange = await fetch('/api/mcp-oauth/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code', client_id: clientId, redirect_uri: redirect,
        code: callback.searchParams.get('code'), code_verifier: verifier, resource: origin + '/api/mcp',
      }),
    })
    assert.equal(exchange.status, 200)
    const { access_token: accessToken } = await exchange.json()
    const requestId = crypto.randomUUID()
    const tool = await fetch('/api/mcp', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + accessToken, Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: {
          name: 'submit_interview_plan_draft',
          arguments: {
            requestId,
            plan: { workspace: { kind: 'new', name: 'Java interview' }, tasks: [{ title: 'Review generics' }] },
          },
        },
      }),
    })
    assert.equal(tool.status, 200)
    assert.equal((await tool.json()).result.isError, false)
    const draft = await fetch('/api/interview-drafts/' + requestId, { headers: { Cookie: cookie, 'X-StudyPilot-Account': owner } })
    assert.equal((await draft.json()).plan.workspace.name, 'Java interview')
    console.log(new URL(redirect).host + ': local OAuth PKCE, service binding, MCP draft creation and private review passed')
  }
} finally {
  await mf?.dispose()
  rmSync(scratch, { recursive: true, force: true })
}
