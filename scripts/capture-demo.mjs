// ============================================================================
// Capturas de la app para las landings: la app REAL con datos de EJEMPLO.
//
// Uso (con el dev server corriendo):
//   BASE_URL=http://localhost:5173 node scripts/capture-demo.mjs
//   (TZ=<zona donde sea de mañana> delante, para que salude con «Buen día»)
//   node scripts/optimize-shots.mjs .shots-raw   → AVIF/WebP en src/assets/shots/
//
// No usa ninguna cuenta ni toca la base: cada pedido a Supabase se responde acá con los
// datos de «Lucía» (plan Cronológico, día 14; pedidos y materiales inventados) y el
// navegador no puede salir de localhost. Salida: .shots-raw/<pantalla>-<claro|noche>.png
// (390×844 a 3×; carpeta fuera de git). Las pantallas con otros usuarios (grupos) son
// demos dibujados: ver src/screens/landingDemos.jsx.
// ============================================================================
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { WHATS_NEW_META_KEY, WHATS_NEW_VERSION } from '../src/lib/whatsNew.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const BASE = process.env.BASE_URL || 'http://localhost:5173'
const OUT = process.env.SHOTS_OUT || join(root, '.shots-raw')
mkdirSync(OUT, { recursive: true })

// Solo la dirección del proyecto, para reconocer sus pedidos y el nombre de la sesión.
const envText = ['.env', '.env.local']
  .map((f) => join(root, f))
  .filter(existsSync)
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n')
const SUPA = [...envText.matchAll(/^VITE_SUPABASE_URL=["']?([^"'\s]+)/gm)].pop()[1]
const ref = new URL(SUPA).hostname.split('.')[0]

const day = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const stamp = (n) => `${day(n)}T12:00:00Z`
const UID = '00000000-0000-4000-8000-000000000001'
const PLAN = { id: 1, slug: 'cronologico', name: 'Cronológico', duration_days: 365, description: '', is_active: true }
const refs = (n) =>
  (n === 14 ? [38, 39] : [n]).map((c) => ({ book_usfm: 'JOB', chapter: c, label: `Job ${c}` }))
const prayer = (id, title, created, extra = {}) => ({
  id, user_id: UID, title, description: null, status: 'active', visibility: 'private', shared_group_id: null, category_id: null,
  duration_type: 'indefinite', expires_at: null, created_at: stamp(created), updated_at: stamp(created), ...extra,
})
const DB = {
  profiles: [{
    id: UID, display_name: 'Lucía', theme: 'system', accent_color: 'pastel_sky', locale: 'es', language: 'es',
    created_at: stamp(20), onboarded_at: stamp(20), active_plan_id: 1, plan_start_date: day(13), reflections_enabled: true,
    active_materials: [{ slug: 'heidelberg', position: 44 }, { slug: 'westminster-menor', position: 28 }],
  }],
  reading_plans: [PLAN],
  reading_progress: Array.from({ length: 13 }, (_, i) => ({ user_id: UID, plan_id: 1, day_number: i + 1, completed_on: day(13 - i) })),
  prayer_requests: [
    prayer(1, 'Salud de mi mamá', 3, { description: 'Esta semana le hacen unos estudios.' }),
    prayer(2, 'Sabiduría para una decisión en el trabajo', 8),
    prayer(3, 'Paciencia con mis hijos', 11),
    prayer(4, 'Mi tiempo a solas con Dios', 16, { description: 'Constancia para buscarlo cada mañana.' }),
    prayer(5, 'Trabajo para mi hermano', 18, { status: 'answered', answered_at: stamp(4) }),
  ],
}

function answer(url) {
  const table = url.pathname.split('/').pop()
  if (table === 'plan_days') {
    const q = url.searchParams.get('day_number') || ''
    const one = q.startsWith('eq.') ? [Number(q.slice(3))] : Array.from({ length: 30 }, (_, i) => i + 1)
    return one.map((n) => ({ plan_id: 1, day_number: n, refs: refs(n) }))
  }
  let rows = DB[table] ?? []
  const status = url.searchParams.get('status')
  if (status?.startsWith('eq.')) rows = rows.filter((r) => r.status === status.slice(3))
  if (url.searchParams.get('user_id')?.startsWith('neq')) rows = []
  return rows
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 86400
const user = {
  id: UID, email: 'lucia@example.com', aud: 'authenticated', role: 'authenticated', created_at: stamp(20), app_metadata: {},
  user_metadata: { my_time: { enabled: false, inviteDismissed: true, updatedAt: 9e12 }, [WHATS_NEW_META_KEY]: WHATS_NEW_VERSION },
}
const session = JSON.stringify({
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.x`,
  refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user,
})

const SCREENS = [
  { name: 'hoy', path: '/', wait: 'Marcar como leído' },
  { name: 'orar', path: '/orar', wait: 'Amén' },
  { name: 'oracion', path: '/oracion', wait: 'Orar ahora' },
  { name: 'progreso', path: '/progreso', wait: 'días con tu Biblia' },
  { name: 'biblioteca', path: '/materiales', wait: 'Leyendo ahora' },
  { name: 'lector', path: '/materiales/heidelberg', wait: 'Pregunta 44' },
]

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE ::1'],
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
let missing = 0

async function capture(mode) {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: mode === 'noche' ? 'dark' : 'light' }])
  await page.setRequestInterception(true)
  page.on('request', (q) => {
    const u = new URL(q.url())
    if (u.hostname === 'localhost' || ['data:', 'blob:'].includes(u.protocol)) return q.continue()
    if (u.origin !== new URL(SUPA).origin) return q.abort()
    if (q.method() === 'OPTIONS') return q.respond({ status: 204, headers: CORS })
    const single = (q.headers().accept || '').includes('pgrst.object')
    const rows = u.pathname.includes('/auth/') ? user : q.method() === 'GET' || q.method() === 'HEAD' ? answer(u) : []
    const body = single && Array.isArray(rows) ? rows[0] ?? null : rows
    return q.respond({
      status: 200, contentType: 'application/json', body: JSON.stringify(body),
      headers: { ...CORS, 'content-range': `*/${Array.isArray(rows) ? rows.length : 1}` },
    })
  })
  await page.evaluateOnNewDocument((k, s, uid, seen) => {
    localStorage.setItem(k, s)
    localStorage.setItem(`ltb.onboarded_extras.${uid}`, '1')
    localStorage.setItem(`ltb.myTime.inviteDismissed.${uid}`, '1')
    localStorage.setItem('ltb.locale', 'es')
    localStorage.setItem(`ltb.whatsNewSeen.${uid}`, seen)
  }, `sb-${ref}-auth-token`, session, UID, WHATS_NEW_VERSION)
  for (const s of SCREENS) {
    await page.goto(BASE + s.path, { waitUntil: 'load', timeout: 45000 })
    try {
      await page.waitForFunction((x) => document.body.innerText.toLowerCase().includes(x), { timeout: 15000 }, s.wait.toLowerCase())
    } catch {
      missing++
      console.log('! sin el texto esperado en', s.name, mode)
    }
    await sleep(2600) // splash + animaciones de entrada
    await page.screenshot({ path: join(OUT, `${s.name}-${mode}.png`) })
    console.log('✓', s.name, mode)
  }
}
try {
  await Promise.all(['claro', 'noche'].map(capture))
} finally {
  await browser.close()
}
if (missing) process.exitCode = 1
