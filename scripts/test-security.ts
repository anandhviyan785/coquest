/** Checks security headers, the CSP hash for the inline theme script, config validation and secret hygiene. Run: node scripts/test-security.ts */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parsePublicConfig } from '../src/lib/publicConfig.ts'
import { constantTimeEqual } from '../supabase/functions/_shared/reminderEmail.ts'

let failed = 0
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  if (!ok) failed += 1
}

// ── Headers in vercel.json ──────────────────────────────────────────────
interface Rule { source: string; headers: { key: string; value: string }[] }
const rules = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: Rule[] }).headers
const page = rules.find((r) => r.source === '/((?!workers/).*)')
const worker = rules.find((r) => r.source === '/workers/(.*)')
const header = (rule: Rule | undefined, key: string) => rule?.headers.find((h) => h.key === key)?.value ?? ''
const csp = header(page, 'Content-Security-Policy')

check('pages send a CSP', csp.startsWith("default-src 'self'"))
check('pages send HSTS', /max-age=\d{7,}/.test(header(page, 'Strict-Transport-Security')))
check('pages send nosniff', header(page, 'X-Content-Type-Options') === 'nosniff')
check('pages send a Referrer-Policy', header(page, 'Referrer-Policy') === 'strict-origin-when-cross-origin')
check('pages cannot be framed by other sites', header(page, 'X-Frame-Options') === 'DENY' && csp.includes("frame-ancestors 'self'"))
check('pages send a Permissions-Policy', header(page, 'Permissions-Policy').includes('camera=()'))
check('plugins and base-tag hijacks are blocked', csp.includes("object-src 'none'") && csp.includes("base-uri 'self'"))
check('page CSP allows no eval', !/script-src[^;]*'unsafe-eval'/.test(csp))
check('code-runner workers get their own locked-down CSP', header(worker, 'Content-Security-Policy').startsWith("default-src 'none'"))

const inlineScripts = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
const sha = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`
for (const file of ['index.html', 'dist/index.html'].filter((f) => existsSync(f))) {
  const scripts = inlineScripts(readFileSync(file, 'utf8'))
  check(`${file}: every inline script is allowed by its CSP hash`, scripts.length > 0 && scripts.every((s) => csp.includes(sha(s))))
}

// ── Public config validation ────────────────────────────────────────────
const good = parsePublicConfig({
  VITE_SUPABASE_URL: 'https://abc.supabase.co/',
  VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.c2lnbmF0dXJl',
  VITE_GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com',
  VITE_PISTON_URL: 'https://piston.example/api/v2/piston',
})
check('valid public config is accepted', good.problems.length === 0 && good.supabaseUrl === 'https://abc.supabase.co' && good.googleClientId !== '')
const bad = parsePublicConfig({ VITE_SUPABASE_URL: 'http://evil.example', VITE_SUPABASE_ANON_KEY: 'x', VITE_GOOGLE_CLIENT_ID: 'nope', VITE_PISTON_URL: 'javascript:alert(1)' })
check('insecure or malformed public config is switched off', bad.supabaseUrl === undefined && bad.googleClientId === '' && bad.pistonUrl === '' && bad.problems.length === 4)
check('empty config means local mode', parsePublicConfig({}).problems.length === 0 && parsePublicConfig({}).supabaseUrl === undefined)

// ── Secrets ─────────────────────────────────────────────────────────────
check('constant-time compare matches only equal strings', constantTimeEqual('Bearer abc', 'Bearer abc') && !constantTimeEqual('Bearer abc', 'Bearer abd') && !constantTimeEqual('a', 'ab'))
const gitignore = readFileSync('.gitignore', 'utf8')
check('.gitignore covers .env files', /^\.env$/m.test(gitignore) && /^\.env\.\*$/m.test(gitignore))

const SECRET = /(service_role|SUPABASE_SERVICE_ROLE_KEY|GMAIL_REFRESH_TOKEN|GOCSPX-|sk-ant-|sk_live_|-----BEGIN [A-Z ]*PRIVATE KEY)/
const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? files(path) : [path]
})
if (existsSync('dist')) {
  const leaks = files('dist').filter((f) => /\.(js|html|css|json)$/.test(f) && SECRET.test(readFileSync(f, 'utf8')))
  check('the client bundle contains no server secrets', leaks.length === 0)
}

if (failed) {
  console.error(`${failed} check(s) failed`)
  process.exit(1)
}
console.log('all security checks passed')
