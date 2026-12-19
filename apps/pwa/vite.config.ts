import { securityPolicy } from '../../scripts/securityPolicy.mjs'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const isWslOnWindowsDrive = Boolean(process.env.WSL_DISTRO_NAME) && /^\/mnt\/[a-z]\//i.test(process.cwd())

export default defineConfig(({ mode }) => ({
  preview: { port: 4174 },
  server: {
    port: 5174,
    watch: isWslOnWindowsDrive ? { usePolling: true, interval: 500 } : undefined,
    proxy: {
      '/uploads/': loadEnv(mode, '.', 'VITE_').VITE_BOOKING_API_PROXY_TARGET || 'http://localhost:8080',
      '/api/v1': {
        target: loadEnv(mode, '.', 'VITE_').VITE_BOOKING_API_PROXY_TARGET || 'http://localhost:8080',
      },
    },
  },
  plugins: [
    securityPolicy(mode, 'pwa'),
    vue(),
    VitePWA({
      // usePwa owns registration and decides when a tab can safely reload.
      injectRegister: false,
      registerType: 'prompt',
      workbox: {
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api(?:\/|$)/],
        globPatterns: ['**/*.{html,css,js,png,woff2,svg,webmanifest}'],
      },
      manifest: {
        name: 'La Denrée Savoyarde · Panel admin',
        short_name: 'La Denrée',
        lang: 'fr',
        id: '/',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ...[192, 512].map((size) => ({
            src: '/icon-' + size + '.png',
            sizes: size + 'x' + size,
            type: 'image/png',
          })),
        ],
        display: 'standalone',
        theme_color: '#103e36',
        background_color: '#f6f6ef',
      },
    }),
  ],
}))
