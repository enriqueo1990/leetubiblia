import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'

test('vite.config.js calcula el precache crítico automáticamente desde PrivateRoot + Hoy', async () => {
  const cfg = await readFile(new URL('../vite.config.js', import.meta.url), 'utf8')
  assert.match(cfg, /function criticalPrecacheFiles\(bundle\)/)
  assert.match(cfg, /\/src\/PrivateRoot\.jsx/)
  assert.match(cfg, /\/src\/screens\/Hoy\.jsx/)
  assert.match(cfg, /manifestTransforms:/)
  assert.match(cfg, /globIgnores:\s*\[['"]assets\/heic-\*\.js['"]\]/)
})

test('dist/sw.js precachea el cierre completo de PrivateRoot + Hoy y excluye heic/Admin', async (t) => {
  const swUrl = new URL('../dist/sw.js', import.meta.url)
  if (!existsSync(swUrl)) {
    t.skip('dist/sw.js no existe en este entorno (requiere vite build)')
    return
  }
  const sw = await readFile(swUrl, 'utf8')
  for (const prefix of [
    'PrivateRoot-',
    'Hoy-',
    'useReading-',
    'SectionLabel-',
    'StatTile-',
    'prayedToday-',
    'supabase-',
    'useDonationGoal-',
    'vendor-',
    'index-',
  ]) {
    assert.ok(sw.includes(`url:"assets/${prefix}`), `falta assets/${prefix}*.js en dist/sw.js`)
  }
  assert.doesNotMatch(sw, /url:"assets\/heic-[^"]+\.js"/, 'heic-*.js no debe entrar en el precache')
  assert.doesNotMatch(sw, /url:"assets\/Admin-[^"]+\.js"/, 'Admin-*.js no debe entrar en el precache')
})
