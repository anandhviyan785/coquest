import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

interface HeaderRule { source: string; headers: { key: string; value: string }[] }

/** Serves `vite preview` with the same security headers Vercel sends (from vercel.json), to catch CSP breakage locally. */
const vercelHeaders = (): Plugin => ({
  name: 'coquest-vercel-headers',
  configurePreviewServer(server) {
    const rules = (JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as { headers: HeaderRule[] }).headers
    server.middlewares.use((req, res, next) => {
      const isWorker = (req.url ?? '/').startsWith('/workers/')
      for (const rule of rules) {
        const applies = rule.source === '/workers/(.*)' ? isWorker : rule.source === '/((?!workers/).*)' ? !isWorker : false
        // Local preview is plain http, so the https-only upgrade directive is dropped here.
        if (applies) for (const h of rule.headers) res.setHeader(h.key, h.value.replace(/;\s*upgrade-insecure-requests/, ''))
      }
      next()
    })
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), vercelHeaders()],
  server: { port: 5183 },
})
