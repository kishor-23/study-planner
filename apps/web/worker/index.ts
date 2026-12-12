import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { drizzle } from 'drizzle-orm/d1'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { mutationBatch } from '../shared/sync'
import * as schema from './auth-schema'
import { pull, push } from './sync'

interface Bindings {
  DB: D1Database
  ASSETS: Fetcher
  APP_ORIGIN: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  BETTER_AUTH_SECRET?: string
}

const requiredAccountBindings = ['DB', 'APP_ORIGIN', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'BETTER_AUTH_SECRET'] as const

function missingAccountBindings(env: Bindings) {
  return requiredAccountBindings.filter(name => !env[name])
}

function configured(env: Bindings) {
  return missingAccountBindings(env).length === 0
}

function authentication(env: Bindings) {
  return betterAuth({
    baseURL: env.APP_ORIGIN,
    secret: env.BETTER_AUTH_SECRET!,
    database: drizzleAdapter(drizzle(env.DB, { schema }), { provider: 'sqlite', schema }),
    advanced: { useSecureCookies: env.APP_ORIGIN.startsWith('https:') },
    session: { disableSessionRefresh: true },
    account: { accountLinking: { enabled: false }, updateAccountOnSignIn: false },
    databaseHooks: {
      account: { create: { before: async account => ({
        data: { ...account, accessToken: null, refreshToken: null, idToken: null },
      }) } },
    },
    socialProviders: {
      google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' },
    },
  })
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
  return context.json(await pull(context.env.DB, owner, cursor))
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

app.all('/api/*', context => context.json({ error: 'Unknown API endpoint' }, 404))
app.all('*', context => context.env.ASSETS.fetch(context.req.raw))

export default app
