import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { activeMaterials, isMaterialPaused, pausedMaterials, positionOf, shelfSpot } from '../src/lib/materials.js'
import { applyShelfOp, clearShelfQueue, connectShelf, flushShelf, saveShelf, setParkedStore, setShelfReader } from '../src/lib/shelfQueue.js'
import { suggestedMaterials } from '../src/lib/libraryOffer.js'
import { hidePlan, isPlanHidden, readHiddenPlans } from '../src/lib/pausedPlansHidden.js'

const KEACH = { slug: 'keach', position: 28, readOn: '2026-12-30' }
const CREDOS = { slug: 'credos', position: 2 }
const MORNING = { slug: 'spurgeon-matutinas', position: 1 }
const of = (...list) => ({ active_materials: list })
const leave = (slug, list, on = '2027-01-02') => applyShelfOp({ type: 'leave', slug, on }, list)
const slugs = (list) => list.map((m) => m.slug)

beforeEach(clearShelfQueue)

test('dejar un libro guarda su lugar y deja de contarlo entre los que se leen', () => {
  const profile = of(...leave('keach', [KEACH, CREDOS]))
  assert.deepEqual(slugs(activeMaterials(profile)), ['credos'])
  assert.deepEqual(pausedMaterials(profile), [{ ...KEACH, paused: '2027-01-02' }])
  assert.equal(isMaterialPaused(profile, 'keach'), true)
  assert.equal(positionOf(profile, 'keach'), 28)
  assert.ok(!suggestedMaterials(profile, 99).includes('keach'))
})

test('sin nada leído, o terminado, no queda nada para retomar', () => {
  assert.deepEqual(leave('keach', [{ slug: 'keach', position: 1 }]), [])
  assert.deepEqual(leave('keach', [{ slug: 'keach', position: 9999 }]), [])
  assert.deepEqual(leave('spurgeon-matutinas', [MORNING]), [])
  assert.equal(leave('spurgeon-matutinas', [{ ...MORNING, readOn: '2026-12-01' }]).length, 1)
})

test('seguirlo lo devuelve al final de la lista, donde iba', () => {
  const list = applyShelfOp({ type: 'add', slug: 'keach' }, leave('keach', [KEACH, CREDOS]))
  assert.deepEqual(list, [CREDOS, KEACH])
})

test('deshacer lo devuelve igual y a su lugar, también si se había quitado', () => {
  const list = [CREDOS, KEACH, MORNING]
  const { item, at } = shelfSpot(of(...list), 'keach')
  const back = { type: 'putBack', slug: 'keach', item, at }
  assert.deepEqual(applyShelfOp(back, leave('keach', list)), list)
  assert.deepEqual(applyShelfOp(back, applyShelfOp({ type: 'remove', slug: 'keach' }, list)), list)
  // En otro lado ya lo retomó y avanzó: no se pisa.
  const ahead = [CREDOS, { ...KEACH, position: 40 }]
  assert.deepEqual(applyShelfOp(back, ahead), ahead)
})

test('marcar en un libro no revive ni pierde los que se dejaron', () => {
  const list = leave('keach', [KEACH, CREDOS])
  const marked = applyShelfOp({ type: 'mark', slug: 'credos', position: 3, readOn: '2027-01-02' }, list)
  assert.equal(marked.find((m) => m.slug === 'keach').paused, '2027-01-02')
  const late = applyShelfOp({ type: 'mark', slug: 'keach', position: 29, readOn: '2027-01-02' }, list)
  assert.deepEqual(late[0], { slug: 'keach', position: 29, readOn: '2027-01-02', paused: '2027-01-02' })
})

test('sin señal, dejar y deshacer esperan en el teléfono y suben después', async () => {
  let down = true
  let ops = []
  const row = of(KEACH, CREDOS)
  const net = () => { if (down) throw new TypeError('Failed to fetch') }
  setShelfReader(async () => (net(), row.active_materials))
  setParkedStore({ read: () => ops, write: (_uid, next) => (ops = JSON.parse(JSON.stringify(next))) })
  const updateProfile = async (patch) => (net(), { data: { ...Object.assign(row, patch) }, error: null })
  const off = connectShelf('u', { updateProfile, onLocal: () => {} })
  const save = (op) => saveShelf({ uid: 'u', profile: of(KEACH, CREDOS), updateProfile, op })
  const a = await save({ type: 'leave', slug: 'keach', on: '2027-01-02' })
  assert.deepEqual([a.ok, a.pending, slugs(activeMaterials(of(...a.list)))], [true, true, ['credos']])
  await save({ type: 'leave', slug: 'credos', on: '2027-01-02' })
  await save({ type: 'putBack', slug: 'keach', item: a.had, at: 0 })
  down = false
  await flushShelf('u')
  assert.deepEqual(row.active_materials, [KEACH, { ...CREDOS, paused: '2027-01-02' }])
  off()
  setParkedStore(null)
})

test('un plan quitado de «Para retomar» vuelve si se lee de nuevo', () => {
  const data = {}
  globalThis.localStorage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v) }
  const plan = { id: 7 }
  hidePlan('ana', 7, '2026-12-20')
  const hidden = readHiddenPlans('ana')
  assert.equal(isPlanHidden(hidden, { plan, last: '2026-12-20' }), true)
  assert.equal(isPlanHidden(hidden, { plan, last: '2027-01-02' }), false)
  assert.deepEqual(hidePlan('ana', 7, null), {})
  delete globalThis.localStorage
})
