import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { drizzle } from 'drizzle-orm/d1'
import * as schema from './auth-schema'

export interface AccountBindings {
  DB: D1Database
  APP_ORIGIN: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  BETTER_AUTH_SECRET?: string
}

const requiredAccountBindings = ['DB', 'APP_ORIGIN', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'BETTER_AUTH_SECRET'] as const

export function missingAccountBindings(env: AccountBindings) {
  return requiredAccountBindings.filter(name => !env[name])
}

export function configured(env: AccountBindings) {
  return missingAccountBindings(env).length === 0
}

export function authentication(env: AccountBindings) {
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
