import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { mutationBatch } from '../shared/sync'
import { pull, push } from './sync'

import { authentication, configured, missingAccountBindings, type AccountBindings } from './account'
import { connectorRoutes, dispatchConnector, type ConnectorBindings } from './connector'

interface Bindings extends AccountBindings, ConnectorBindings {
  ASSETS: Fetcher
}

const app = new Hono<{ Bindings: Bindings }>()
app.use('/api/*', async (context, next) => {
  context.header('Cache-Control', 'no-store')
  await next()
  context.res.headers.set('Cache-Control', 'no-store')
})

app.get('/api/account', async context => {
  const missingBindings = missingAccountBindings(context.env)
  if (missingBindings.length) return context.json({ enabled: false, account: null, missingBindings })
  const session = await authentication(context.env).api.getSession({ headers: context.req.raw.headers })
  return context.json({
    enabled: true,
    account: session ? { id: session.user.id, name: session.user.name, expiresAt: session.session.expiresAt.toISOString() } : null,
  })
})

app.on(['GET', 'POST'], '/api/auth/*', context => {
  if (!configured(context.env)) return context.json({ error: 'Google sign-in is unavailable' }, 503)
  return authentication(context.env).handler(context.req.raw)
})

app.use('/api/sync', async (context, next) => {
  if (!configured(context.env)) return context.json({ error: 'Sync is unavailable' }, 503)
  if (context.req.method === 'POST' && context.req.header('Origin') !== context.env.APP_ORIGIN) {
    return context.json({ error: 'Invalid origin' }, 403)
  }
  return next()
})

async function getOwner(env: Bindings, request: Request) {
  const session = await authentication(env).api.getSession({ headers: request.headers })
  const id = session?.user.id
  return id && request.headers.get('X-StudyPilot-Account') === id ? id : undefined
}

app.get('/api/sync', async context => {
  const owner = await getOwner(context.env, context.req.raw)
  if (!owner) return context.json({ error: 'Sign in to sync this account' }, 401)
  const raw = context.req.query('cursor') ?? '0'
  const cursor = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(cursor)) return context.json({ error: 'Invalid cursor' }, 400)
  return context.json(await pull(context.env.DB, owner, cursor, context.req.query('todos')))
})

app.post('/api/sync', bodyLimit({ maxSize: 1_000_000 }), async context => {
  const owner = await getOwner(context.env, context.req.raw)
  if (!owner) return context.json({ error: 'Sign in to sync this account' }, 401)
  const parsed = mutationBatch.safeParse(await context.req.json().catch(() => null))
  if (!parsed.success) return context.json({ error: 'Invalid or oversized sync batch' }, 400)
  const { mutations } = parsed.data
  if (new Set(mutations.map(mutation => mutation.mutationId)).size !== mutations.length) {
    return context.json({ error: 'Duplicate mutation IDs' }, 400)
  }
  return context.json({ results: await push(context.env.DB, owner, mutations) })
})

app.route('/api/interview-drafts', connectorRoutes(authentication))

app.all('/api/*', context => context.json({ error: 'Unknown API endpoint' }, 404))
app.all('*', context => context.env.ASSETS.fetch(context.req.raw))

export default {
  fetch(request: Request, env: Bindings, context: ExecutionContext) {
    return dispatchConnector(request, env, context) ?? app.fetch(request, env, context)
  },
  scheduled(_controller: ScheduledController, env: Bindings, context: ExecutionContext) {
    if (env.MCP_AUTH && new Date(_controller.scheduledTime).getUTCMinutes() === 0) {
      context.waitUntil(env.DB.prepare('DELETE FROM interview_drafts WHERE expires_at <= ?').bind(Date.now()).run())
    }
  },
}
