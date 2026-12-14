import { createECDH, createHmac } from 'node:crypto'
import { generateRequestDetails } from 'web-push'
import { z } from 'zod'

const pushEndpoint = z.url().max(2048).refine(value => {
  const url = new URL(value)
  return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
    /^(fcm\.googleapis\.com|(?:[a-z0-9-]+\.)?push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(url.hostname)
})

export const focusNotification = z.object({
  timer: z.uuid(),
  due: z.number().int(),
  subscription: z.object({
    endpoint: pushEndpoint,
    keys: z.object({
      p256dh: z.string().regex(/^[\w-]{87}$/),
      auth: z.string().regex(/^[\w-]{22}$/),
    }),
  }),
})

export function focusKeys(secret: string, origin: string) {
  const curve = createECDH('prime256v1')
  for (let attempt = 0; ; attempt++) {
    const key = createHmac('sha256', secret).update('studypilot-focus-push-v1:' + attempt).digest()
    try {
      curve.setPrivateKey(key)
      return { subject: origin, publicKey: curve.getPublicKey().toString('base64url'), privateKey: key.toString('base64url') }
    } catch { /* Derive another scalar if outside the curve order. */ }
  }
}

export async function deliverFocusNotifications(db: D1Database, secret: string, origin: string) {
  const now = Date.now()
  await db.prepare('DELETE FROM focus_notifications WHERE due < ?').bind(now - 5 * 60_000).run()
  const { results } = await db.prepare(
    'SELECT owner, timer, subscription FROM focus_notifications WHERE due <= ? ORDER BY due LIMIT 20'
  ).bind(now).all<{ owner: string; timer: string; subscription: string }>()
  if (!results.length) return
  const vapidDetails = focusKeys(secret, origin)
  await Promise.all(results.map(async row => {
    const claim = await db.prepare('DELETE FROM focus_notifications WHERE owner = ? AND timer = ? AND due <= ?')
      .bind(row.owner, row.timer, now).run()
    if (!claim.meta.changes) return
    try {
      const { endpoint, headers, body } = generateRequestDetails(JSON.parse(row.subscription),
        JSON.stringify({ timer: row.timer }), { vapidDetails, TTL: 120, urgency: 'high' })
      await fetch(endpoint, { method: 'POST', headers: new Headers(Object.entries(headers).map(([key, value]) => [key, String(value)])), body, redirect: 'error' })
    } catch {
      console.warn('Focus push delivery failed')
    }
  }))
}
