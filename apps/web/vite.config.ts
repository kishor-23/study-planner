import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api(?:\/|$)/],
      },
      manifest: {
        name: 'StudyPilot',
        short_name: 'StudyPilot',
        description: 'Your offline study planner',
        display: 'standalone',
        theme_color: '#1d1938',
        background_color: '#f7f7fc',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
