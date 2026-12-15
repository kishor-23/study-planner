import { WorkerEntrypoint } from 'cloudflare:workers'
import { OAuthAuthorizationServer } from '@cloudflare/workers-oauth-provider'
import { authentication, configured, type AccountBindings } from './account'
import { mcpPath, proposalScope, type ConnectorGrant } from './connector'

interface Env extends AccountBindings {
  OAUTH_KV: KVNamespace
  MCP_ENABLED?: string
  MCP_OAUTH_RATE?: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

const authorizePath = '/api/mcp-oauth/authorize'
const allWorkspacesChoice = '*'
const callbackUrls = new Set([
  'https://chatgpt.com/connector_platform_oauth_redirect',
  'https://claude.ai/api/mcp/auth_callback',
])
const metadataHosts = new Set(['chatgpt.com', 'developers.openai.com', 'platform.openai.com', 'claude.ai', 'claude.com'])

function allowedCallback(value: unknown) {
  return typeof value === 'string' && callbackUrls.has(value)
}

function allowedMetadata(value: string) {
  const url = new URL(value)
  return url.protocol === 'https:' && !url.port && !url.username && !url.password && metadataHosts.has(url.hostname)
}

function oauth(env: Env) {
  const origin = env.APP_ORIGIN
  return new OAuthAuthorizationServer<Env>({
    issuer: origin,
    resources: [origin + mcpPath],
    defaultResource: origin + mcpPath,
    authorizeEndpoint: origin + authorizePath,
    tokenEndpoint: origin + '/api/mcp-oauth/token',
    clientIdMetadataDocumentEnabled: true,
    clientRegistrationEndpoint: origin + '/api/mcp-oauth/register',
    clientRegistrationTTL: 30 * 86400,
    accessTokenTTL: 3600,
    refreshTokenTTL: 7 * 86400,
    scopesSupported: [proposalScope],
    clientRegistrationCallback({ clientMetadata }) {
      const redirects = clientMetadata.redirect_uris
      if (!Array.isArray(redirects) || !redirects.length || !redirects.every(allowedCallback)) {
        return { description: 'Only approved Claude and ChatGPT redirect origins are supported.' }
      }
    },
  })
}

const escape = (value: string) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]!)

function page(body: string, nonce: string) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect StudyPilot</title>
<style nonce="${nonce}">:root{font-family:system-ui;color-scheme:light dark}body{margin:auto;max-width:30rem;padding:3rem 1rem}form,label{display:grid;gap:.75rem}button,select{padding:.65rem;font:inherit}p{line-height:1.5}</style>
<main><h1>Connect StudyPilot</h1>${body}</main></html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    },
  })
}

export default class StudyPilotOAuth extends WorkerEntrypoint<Env> {
  validateToken(resource: string, token: string) {
    if (this.env.MCP_ENABLED !== 'true') return Promise.resolve(null)
    return oauth(this.env).validateToken<ConnectorGrant>(resource, token, this.env)
  }

  async fetch(request: Request) {
    const env = this.env
    if (env.MCP_ENABLED !== 'true' || !configured(env)) return new Response('Connector unavailable', { status: 503 })
    const url = new URL(request.url)
    if (url.origin !== env.APP_ORIGIN) {
      const canonical = new URL(env.APP_ORIGIN)
      if (request.method === 'GET' && url.pathname === authorizePath && url.protocol === 'http:' &&
        canonical.protocol === 'https:' && url.host === canonical.host) {
        return Response.redirect(canonical.origin + url.pathname + url.search, 307)
      }
      return new Response('Invalid issuer', { status: 400 })
    }
    const provider = oauth(env)
    if (url.pathname === '/api/mcp-oauth/register') {
      if (!env.MCP_OAUTH_RATE) return new Response('Registration unavailable', { status: 503 })
      const { success } = await env.MCP_OAUTH_RATE.limit({ key: 'register:' + (request.headers.get('CF-Connecting-IP') ?? 'unknown') })
      if (!success) return new Response('Registration rate limit reached', { status: 429 })
    }
    if (url.pathname !== authorizePath) return provider.fetch(request, env, this.ctx)
    if (!['GET', 'POST'].includes(request.method)) return new Response('Method not allowed', { status: 405 })
    if (request.method === 'POST' && Number(request.headers.get('Content-Length')) > 4096) return new Response('Request too large', { status: 413 })
    if (url.search.length > 8192) return new Response('Authorization request too long', { status: 400 })
    if (request.method === 'POST' && request.headers.get('Origin') !== env.APP_ORIGIN) return new Response('Invalid origin', { status: 403 })
    const api = provider.getOAuthApi(env)
    let parsed
    try {
      const clientId = url.searchParams.get('client_id')
      if (clientId?.startsWith('https://') && !allowedMetadata(clientId)) throw new Error('Unsupported client metadata origin')
      parsed = await api.parseAuthRequest(new Request(url))
      if (parsed.responseType !== 'code' || parsed.codeChallengeMethod !== 'S256' || !parsed.codeChallenge ||
        !allowedCallback(parsed.redirectUri) || parsed.scope.some(scope => scope !== proposalScope && scope !== 'offline_access')) {
        throw new Error('Unsupported authorization request')
      }
    } catch { return new Response('Invalid authorization request', { status: 400 }) }

    const session = await authentication(env).api.getSession({ headers: request.headers })
    const nonce = crypto.randomUUID()
    if (!session) {
      if (request.method === 'POST') return new Response('Sign in before approving', { status: 401 })
      return page(`<p>Sign in with Google to choose which workspaces this assistant may access.</p><button id="signin">Continue with Google</button><p id="status" role="status"></p>
<script nonce="${nonce}">document.getElementById('signin').onclick=async()=>{try{const response=await fetch('/api/auth/sign-in/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:'google',callbackURL:location.href})});if(!response.ok)throw Error();const destination=new URL((await response.json()).url);if(destination.origin!=='https://accounts.google.com')throw Error();location.assign(destination.href)}catch{document.getElementById('status').textContent='Could not start sign-in. Try again.'}}</script>`, nonce)
    }

    const owner = session.user.id
    const client = await api.lookupClient(parsed.clientId)
    const assistant = new URL(parsed.redirectUri).hostname === 'chatgpt.com' ? 'ChatGPT' : 'Claude'
    if (request.method === 'GET') {
      const { results } = await env.DB.prepare("SELECT id, value FROM sync_records WHERE owner = ? AND kind = 'workspaces' AND value IS NOT NULL ORDER BY seq DESC LIMIT 50")
        .bind(owner).all<{ id: string; value: string }>()
      const options = results.map(row => `<option value="${escape(row.id)}">${escape(JSON.parse(row.value).name)}</option>`).join('')
      return page(`<p>Choose what <strong>${assistant}</strong> (${escape(client?.clientName ?? assistant)}) can access. Device-only notes stay private, and every draft needs your approval in StudyPilot.</p>
<form method="post" action="${escape(env.APP_ORIGIN + url.pathname + url.search)}">
<label>Workspace access<select name="workspace" aria-describedby="workspace-access"><option value="">New workspace drafts only</option><option value="${allWorkspacesChoice}">All workspaces</option>${options}</select></label>
<p id="workspace-access">All workspaces lets this assistant read synced study summaries from your current and future workspaces and propose drafts for an existing or new workspace. You can disconnect it in StudyPilot.</p>
<button type="submit">Allow connector</button></form>`, nonce)
    }

    const form = await request.formData().catch(() => null)
    const workspace = form?.get('workspace')
    if (typeof workspace !== 'string' || workspace.length > 128) return new Response('Invalid workspace', { status: 400 })
    const allWorkspaces = workspace === allWorkspacesChoice
    const workspaceId = workspace && !allWorkspaces ? workspace : null
    if (workspaceId && !await env.DB.prepare("SELECT id FROM sync_records WHERE owner = ? AND kind = 'workspaces' AND id = ? AND value IS NOT NULL")
      .bind(owner, workspaceId).first()) return new Response('Workspace not available', { status: 404 })
    if (!env.MCP_OAUTH_RATE) return new Response('Authorization unavailable', { status: 503 })
    const { success } = await env.MCP_OAUTH_RATE.limit({ key: 'approve:' + owner })
    if (!success) return new Response('Too many approval attempts. Try again in one minute.', {
      status: 429, headers: { 'Retry-After': '60' },
    })
    const grantId = crypto.randomUUID()
    const now = Date.now()
    const stored = await env.DB.prepare(`INSERT INTO mcp_grants(id, owner, workspace_id, all_workspaces, client_name, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM mcp_grants WHERE owner = ? AND revoked_at IS NULL) < 20`)
      .bind(grantId, owner, workspaceId, Number(allWorkspaces), assistant, now, owner).run()
    if (!stored.meta.changes) return new Response('Active connection limit reached. Disconnect an unused connector in StudyPilot → AI connector, then retry.', { status: 429 })
    try {
      const { redirectTo } = await api.completeAuthorization({
        request: parsed, userId: owner, scope: [proposalScope], props: { owner, grantId } satisfies ConnectorGrant,
        metadata: { name: assistant },
      })
      return page(`<p>Workspace approved. Returning to ${assistant}.</p>
<p><a id="return-to-assistant" href="${escape(redirectTo)}">Continue to ${assistant}</a></p>
<script nonce="${nonce}">location.replace(document.getElementById('return-to-assistant').href)</script>`, nonce)
    } catch {
      await env.DB.prepare('UPDATE mcp_grants SET revoked_at = ? WHERE id = ?').bind(now, grantId).run()
      return new Response('Could not authorize connector', { status: 503 })
    }
  }
}
