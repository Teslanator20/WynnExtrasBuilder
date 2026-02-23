import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  server: {
    host: true,
    port: 5957,
    proxy: {
      '/wynnextras': {
        target: 'https://wynnextras.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/wynnextras/, ''),
      },
      '/wynncraft': {
        target: 'https://api.wynncraft.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/wynncraft/, ''),
      },
    },
  },
})
