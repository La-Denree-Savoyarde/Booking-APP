import { securityPolicy } from '../../scripts/securityPolicy.mjs'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'

const isWslOnWindowsDrive = Boolean(process.env.WSL_DISTRO_NAME) && /^\/mnt\/[a-z]\//i.test(process.cwd())

export default defineConfig(({ mode }) => ({
  build: { cssCodeSplit: false },
  server: {
    watch: isWslOnWindowsDrive ? { usePolling: true, interval: 500 } : undefined,
    proxy: {
      '/uploads/': loadEnv(mode, '.', 'VITE_').VITE_BOOKING_API_PROXY_TARGET || 'http://localhost:8080',
      '/api/v1': {
        target: loadEnv(mode, '.', 'VITE_').VITE_BOOKING_API_PROXY_TARGET || 'http://localhost:8080',
      },
    },
  },
  plugins: [securityPolicy(mode, 'site'), vue()],
}))
