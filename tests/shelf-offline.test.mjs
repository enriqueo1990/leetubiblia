import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { clearShelfQueue, connectShelf, flushShelf, parkedCount, saveShelf, setParkedStore, setShelfReader, withParked } from '../src/lib/shelfQueue.js'

const mark = (position, slug = 'keach') => ({ type: 'mark', slug, position, readOn: '2027-01-02' })
let s
beforeEach(() => {
  clearShelfQueue()
  let ops = '[]'
  setParkedStore({ read: () => JSON.parse(ops), write: (_u, next) => (ops = JSON.stringify(next)) })
  s = { down: true, row: { active_materials: [{ slug: 'keach', position: 5 }] }, local: null }
  const net = () => {
    if (s.down) throw new TypeError('Failed to fetch')
  }
  setShelfReader(async () => (net(), s.row.active_materials))
  s.update = async (patch) => {
    if (s.error) return { data: null, error: s.error }
    net()
    return { data: (s.row = { ...s.row, ...patch }), error: null }
  }
  connectShelf('u', { updateProfile: s.update, onLocal: (list) => (s.local = list) })
  s.profile = s.row
  s.save = (op) => saveShelf({ uid: 'u', profile: s.profile, updateProfile: s.update, op })
})
const pos = (list) => list.find((m) => m.slug === 'keach')?.position

test('sin red, la marca queda en el teléfono y sube al volver la señal', async () => {
  const r = await s.save(mark(6))
  assert.deepEqual([r.ok, r.pending, pos(r.list), pos(s.local), pos(s.row.active_materials)], [true, true, 6, 6, 5])
  await s.save(mark(7))
  assert.equal(pos(withParked('u', s.row).active_materials), 7)
  assert.equal(parkedCount('u'), 1)
  s.down = false
  await flushShelf('u')
  assert.equal(pos(s.row.active_materials), 7)
  assert.equal(parkedCount('u'), 0)
})

test('lo que esperaba sube junto con el cambio siguiente y en orden', async () => {
  await s.save({ type: 'restart', slug: 'keach' })
  s.down = false
  await s.save(mark(2))
  assert.equal(pos(s.row.active_materials), 2)
  assert.equal(parkedCount('u'), 0)
})

test('al subir no retrocede a quien avanzó en otro teléfono', async () => {
  await s.save(mark(6))
  s.row = { active_materials: [{ slug: 'keach', position: 20, readOn: '2027-01-03' }] }
  s.down = false
  await flushShelf('u')
  assert.deepEqual(s.row.active_materials, [{ slug: 'keach', position: 20, readOn: '2027-01-03' }])
})

test('deshacer sin red: la marca propia y una que ya había subido', async () => {
  const a = mark(6)
  await s.save(a)
  assert.equal(pos((await s.save({ type: 'undo', slug: 'keach', of: a })).list), 5)
  s.down = false
  await flushShelf('u')
  assert.deepEqual(s.row.active_materials, [{ slug: 'keach', position: 5 }])
  const b = mark(6)
  await s.save(b)
  s.down = true
  assert.equal(pos((await s.save({ type: 'undo', slug: 'keach', of: b })).list), 5)
  s.down = false
  await flushShelf('u')
  assert.equal(pos(s.row.active_materials), 5)
})

test('agregar y quitar sin red', async () => {
  await s.save({ type: 'add', slug: 'credos' })
  await s.save({ type: 'remove', slug: 'keach' })
  assert.deepEqual(s.local.map((m) => m.slug), ['credos'])
  s.down = false
  await flushShelf('u')
  assert.deepEqual(s.row.active_materials.map((m) => m.slug), ['credos'])
})

test('si el servidor la rechaza, no queda guardada', async () => {
  s.down = false
  s.error = { code: '42501', message: 'permiso' }
  const r = await s.save(mark(6))
  assert.deepEqual([r.ok, pos(r.list), parkedCount('u')], [false, 5, 0])
})

test('si vuelve a fallar al subir, sigue guardada', async () => {
  await s.save(mark(6))
  await flushShelf('u')
  assert.equal(parkedCount('u'), 1)
})
