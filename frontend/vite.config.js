import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Forward /api requests to Django so the browser sees a single origin.
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})