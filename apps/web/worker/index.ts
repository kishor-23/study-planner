import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { mutationBatch } from '../shared/sync'
import { pull, push } from './sync'
import { deliverFocusNotifications, focusKeys, focusNotification } from './focus-notifications'

import { authentication, configured, missingAccountBindings, type AccountBindings } from './account'
import { connectorRoutes, dispatchConnector, type ConnectorBindings } from './connector'

interface Bindings extends AccountBindings, ConnectorBindings {
  ASSETS: Fetcher
  FOCUS_CRON_ENABLED?: string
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

app.use('/api/focus-notification', async (context, next) => {
  if (!configured(context.env)) return context.json({ error: 'Background alerts are unavailable' }, 503)
  if (context.req.method !== 'GET' && context.req.header('Origin') !== context.env.APP_ORIGIN) {
    return context.json({ error: 'Invalid origin' }, 403)
  }
  return next()
})

app.get('/api/focus-notification', async context => {
  const { env } = context
  const session = await authentication(env).api.getSession({ headers: context.req.raw.headers })
  if (!session) return context.json({ error: 'Sign in for background alerts' }, 401)
  return context.json({ publicKey: focusKeys(env.BETTER_AUTH_SECRET!, env.APP_ORIGIN).publicKey })
})

app.post('/api/focus-notification', bodyLimit({ maxSize: 4096 }), async context => {
  const { env } = context
  const session = await authentication(env).api.getSession({ headers: context.req.raw.headers })
  if (!session) return context.json({ error: 'Sign in for background alerts' }, 401)
  const parsed = focusNotification.safeParse(await context.req.json().catch(() => null))
  const now = Date.now()
  if (!parsed.success || parsed.data.due < now || parsed.data.due > now + 46 * 60_000) {
    return context.json({ error: 'Invalid timer or subscription' }, 400)
  }
  const { timer, due, subscription } = parsed.data
  await env.DB.prepare(`INSERT INTO focus_notifications (owner, timer, due, subscription) VALUES (?, ?, ?, ?)
    ON CONFLICT(owner) DO UPDATE SET timer = excluded.timer, due = excluded.due, subscription = excluded.subscription`)
    .bind(session.user.id, timer, due, JSON.stringify(subscription)).run()
  return context.body(null, 204)
})

app.delete('/api/focus-notification', async context => {
  const { env } = context
  const session = await authentication(env).api.getSession({ headers: context.req.raw.headers })
  if (!session) return context.json({ error: 'Sign in for background alerts' }, 401)
  await env.DB.prepare('DELETE FROM focus_notifications WHERE owner = ? AND timer = ?')
    .bind(session.user.id, context.req.query('timer') ?? '').run()
  return context.body(null, 204)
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
    if (env.BETTER_AUTH_SECRET && env.FOCUS_CRON_ENABLED !== 'false') {
      context.waitUntil(deliverFocusNotifications(env.DB, env.BETTER_AUTH_SECRET, env.APP_ORIGIN))
    }
  },
}
