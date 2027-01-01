import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' so the built site works from any folder (GitHub Pages, Cloudflare Pages, etc.)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: { input: ['index.html', 'terms.html', 'privacy.html'] },
  },
})
