import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'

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
  const assets = new URL('../dist/assets/', import.meta.url)
  const files = (await readdir(assets)).filter((f) => f.endsWith('.js'))
  // El cierre real de imports estáticos, no una lista de nombres: Rollup junta o separa
  // archivos cuando cambia quién importa qué, y eso no rompe el uso sin señal.
  const closure = new Set()
  const visit = async (file) => {
    if (closure.has(file)) return
    closure.add(file)
    const code = await readFile(new URL(file, assets), 'utf8')
    for (const [, dep] of code.matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)) await visit(dep)
  }
  // Las mismas raíces que criticalPrecacheFiles en vite.config.js; de Hoy, además, sus
  // hojas con lazy(): marcar y escribir la nota tienen que andar sin red.
  const ROOTS = ['index-', 'PrivateRoot-', 'Hoy-', 'Oracion-', 'Grupos-', 'Progreso-', 'Lecturas-', 'AuthFlow-']
  for (const hoy of files.filter((f) => f.startsWith('Hoy-'))) {
    const code = await readFile(new URL(hoy, assets), 'utf8')
    for (const [, dep] of code.matchAll(/import\("\.\/([^"]+\.js)"\)/g)) await visit(dep)
  }
  for (const prefix of ROOTS) {
    const entries = files.filter((f) => f.startsWith(prefix))
    assert.ok(entries.length, `no hay assets/${prefix}*.js en dist`)
    for (const f of entries) await visit(f)
  }
  assert.ok(closure.size > 10, 'el cierre quedó sospechosamente chico: ¿cambió el formato de los imports?')
  for (const f of closure) assert.ok(sw.includes(`url:"assets/${f}"`), `falta assets/${f} en dist/sw.js`)
  assert.doesNotMatch(sw, /url:"assets\/heic-[^"]+\.js"/, 'heic-*.js no debe entrar en el precache')
  assert.doesNotMatch(sw, /url:"assets\/Admin-[^"]+\.js"/, 'Admin-*.js no debe entrar en el precache')
})
