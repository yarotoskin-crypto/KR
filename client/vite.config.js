import { defineConfig } from 'vite'

const proxy = { '/api': 'http://127.0.0.1:3000' }
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: { proxy, host: '127.0.0.1', strictPort: true },
  preview: { proxy, host: '127.0.0.1' },
})
