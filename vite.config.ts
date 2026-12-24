import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json'

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // The exercise catalogue and body map ship inside the main chunk on purpose: they are needed
  // on first paint and cached offline afterwards.
  build: { chunkSizeWarningLimit: 1200 },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'sounds/rest-over.wav', 'medals/*.webp'],
      manifest: {
        name: 'GymTrack',
        short_name: 'GymTrack',
        description: 'Offline gym log. Tap the muscles, log your sets, watch your numbers go up.',
        theme_color: '#0A0908',
        background_color: '#0A0908',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,webp,wav}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // Exercise drawings are 27 MB in total, so they are cached as they are viewed
            // (or all at once from Settings) rather than precached.
            urlPattern: ({ url }) => url.pathname.startsWith('/art/'),
            handler: 'CacheFirst',
            options: { cacheName: 'art', expiration: { maxEntries: 600 } },
          },
        ],
      },
    }),
  ],
})
