export const siteUrls = {
  landing: 'https://study-pilot-landing.itskishor.workers.dev/',
  app: 'https://study-pilot.itskishor.workers.dev/',
  docs: 'https://study-pilot-docs.itskishor.workers.dev/',
} as const

export const aiConnectorGuideUrl = new URL('guide/ai-connector/', siteUrls.docs).href
