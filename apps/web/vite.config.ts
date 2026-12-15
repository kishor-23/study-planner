import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      injectRegister: false,
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        clientsClaim: true,
        importScripts: ["/focus-notifications.js"],
        navigateFallbackDenylist: [/^\/api(?:\/|$)/, /^\/\.well-known\/oauth-/],
      },
      manifest: {
        name: 'StudyPilot',
        short_name: 'StudyPilot',
        description: 'Your offline study planner',
        display: 'standalone',
        theme_color: '#1d1938',
        background_color: '#f7f7fc',
        icons: [
          { src: '/brand-mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/brand-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/brand-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
    }),
  ],
})
