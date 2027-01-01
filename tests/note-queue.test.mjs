import test from 'node:test'
import assert from 'node:assert/strict'
import { createNoteQueue } from '../src/lib/noteQueue.js'

const U = 'u1'
const note = (body, savedAt = body, dayNumber = 1) => ({ planId: 1, dayNumber, cycle: 0, body, savedAt })
function setup(send, online = () => true) {
  const store = {}
  return createNoteQueue({ read: (u) => store[u] ?? [], write: (u, v) => (store[u] = v), send, isOnline: online })
}
const network = () => Object.assign(new Error('red'), { isNetworkError: true })

test('una nota sin red queda guardada y sube al volver', async () => {
  let online = false
  const sent = []
  const q = setup(async (_, n) => sent.push(n.body), () => online)
  q.put(U, note('hola'))
  assert.equal(await q.flush(U), false)
  assert.equal(q.find(U, note('')).body, 'hola')
  online = true
  assert.equal(await q.flush(U), true)
  assert.deepEqual(sent, ['hola'])
  assert.equal(q.count(U), 0)
})

test('de cada día queda solo lo último escrito', () => {
  const q = setup(async () => {})
  q.put(U, note('uno'))
  q.put(U, note('dos'))
  q.put(U, note('otro día', 'x', 2))
  assert.equal(q.count(U), 2)
  assert.equal(q.find(U, note('')).body, 'dos')
})

test('lo escrito mientras la versión anterior viaja no se pierde', async () => {
  const q = setup(async (u, n) => { if (n.body === 'vieja') q.put(u, note('nueva')) })
  q.put(U, note('vieja'))
  await q.flush(U)
  assert.equal(q.find(U, note('')).body, 'nueva')
})

test('un corte o una sesión vencida no la descartan; un dato imposible sí', async () => {
  let error = network()
  const q = setup(async () => { throw error })
  q.put(U, note('a'))
  await q.flush(U)
  error = { code: 'PGRST301' }
  await q.flush(U)
  assert.equal(q.count(U), 1)
  error = { code: '23503' }
  await q.flush(U)
  assert.equal(q.count(U), 0)
})
