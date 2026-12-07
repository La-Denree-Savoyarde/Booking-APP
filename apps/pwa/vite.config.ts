import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      manifest: {
        name: 'La Denrée Savoyarde · Panel admin',
        short_name: 'La Denrée',
        lang: 'fr',
        display: 'standalone',
        theme_color: '#132f39',
        background_color: '#f4f6f5',
      },
    }),
  ],
})
