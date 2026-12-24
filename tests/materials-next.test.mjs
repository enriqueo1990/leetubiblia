import test from 'node:test'
import assert from 'node:assert/strict'
import { isReadToday, nextMaterialToday, withMaterialPosition } from '../src/lib/materials.js'

const now = new Date(2026, 11, 24, 9)
const TODAY = '2026-12-24'
const profile = (...list) => ({ active_materials: list })
const next = (p, slug) => nextMaterialToday(p, slug, now)?.slug ?? null

const keach = { slug: 'keach', position: 5 }
const belga = { slug: 'belga', position: 3 }
const dort = { slug: 'dort', position: 1 }

test('sigue con la próxima de la lista y da la vuelta al final', () => {
  const p = profile(keach, belga, dort)
  assert.equal(next(p, 'keach'), 'belga')
  assert.equal(next(p, 'belga'), 'dort')
  assert.equal(next(p, 'dort'), 'keach')
})

test('saltea las leídas hoy, no las leídas otro día', () => {
  assert.equal(next(profile(keach, { ...belga, readOn: TODAY }, dort), 'keach'), 'dort')
  assert.equal(next(profile(keach, { ...belga, readOn: '2026-12-23' }, dort), 'keach'), 'belga')
})

test('saltea las terminadas; la última entrada pendiente todavía cuenta', () => {
  assert.equal(next(profile(keach, { slug: 'belga', position: 38 }, dort), 'keach'), 'dort')
  assert.equal(next(profile(keach, { slug: 'belga', position: 37 }, dort), 'keach'), 'belga')
})

test('un devocional por fecha cuenta mientras no se haya leído el de hoy', () => {
  const daily = { slug: 'spurgeon-matutinas', position: 1 }
  assert.equal(next(profile(keach, daily), 'keach'), 'spurgeon-matutinas')
  assert.equal(next(profile(keach, { ...daily, readOn: TODAY }), 'keach'), null)
})

test('sin otra pendiente es null: nunca se propone la misma', () => {
  assert.equal(next(profile(keach), 'keach'), null)
  assert.equal(next(profile(keach, { ...belga, readOn: TODAY }), 'keach'), null)
  assert.equal(next(null, 'keach'), null)
})

test('ignora un material que ya no está en el catálogo', () => {
  assert.equal(next(profile(keach, { slug: 'no-existe', position: 1 }, dort), 'keach'), 'dort')
})

test('deshacer devuelve la posición y la marca del día que había', () => {
  const before = { slug: 'keach', position: 5, readOn: '2026-12-23' }
  const p = profile(before, belga)
  const after = { active_materials: withMaterialPosition(p, 'keach', 6, TODAY) }
  assert.equal(isReadToday(after, 'keach', now), true)
  assert.deepEqual(withMaterialPosition(after, 'keach', before.position, before.readOn), [before, belga])
})
