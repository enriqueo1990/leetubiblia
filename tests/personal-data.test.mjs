import test from 'node:test'
import assert from 'node:assert/strict'
import {
  closePersonalData,
  isPersonalDataClosed,
  openPersonalData,
  removeStoredSession,
  within,
} from '../src/lib/personalData.js'
import { readLocalMyTime, writeLocalMyTime } from '../src/lib/myTime.js'

function fakeStore(initial = {}) {
  const m = new Map(Object.entries(initial))
  return {
    get length() {
      return m.size
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
  }
}

test('al salir se va todo lo de esa persona y queda lo del dispositivo y lo de otra', () => {
  const mine = ['ltb.profile.a1', 'ltb.queue.a1', 'ltb.reading.a1', 'ltb.extrasCount.a1', 'ltb.myTime.a1', 'ltb.myTime.inviteDismissed.a1', 'ltb.algoNuevo.a1']
  const stay = ['ltb.theme_pref', 'ltb.locale', 'ltb.text_size', 'ltb.queue.b2', 'otra.app.a1']
  const local = fakeStore(Object.fromEntries([...mine, ...stay].map((k) => [k, '1'])))
  const session = fakeStore({ 'ltb.resume.oracion': '{}', 'ltb.bootReload': '1' })
  closePersonalData('a1', [local, session])
  assert.deepEqual(local.keys(), stay)
  assert.deepEqual(session.keys(), ['ltb.bootReload'])
})

test('lo que termina después de salir no se vuelve a guardar; al volver a entrar, sí', () => {
  const s = fakeStore()
  closePersonalData('a1', [s])
  writeLocalMyTime('a1', { enabled: true, updatedAt: 1 }, s)
  assert.deepEqual(s.keys(), [])
  writeLocalMyTime('b2', { enabled: true, updatedAt: 1 }, s)
  assert.deepEqual(s.keys(), ['ltb.myTime.b2'])
  openPersonalData('a1')
  assert.equal(isPersonalDataClosed('a1'), false)
  writeLocalMyTime('a1', { enabled: true, updatedAt: 1 }, s)
  assert.equal(readLocalMyTime('a1', s).enabled, true)
})

test('la sesión guardada: true solo si de verdad se borró', () => {
  const s = fakeStore({ 'sb-ref-auth-token': '{}', 'sb-ref-auth-token-user': '{}', 'ltb.locale': 'es' })
  assert.equal(removeStoredSession(s), true)
  assert.deepEqual(s.keys(), ['ltb.locale'])
  const stuck = fakeStore({ 'sb-ref-auth-token': '{}' })
  stuck.removeItem = () => {
    throw new Error('bloqueado')
  }
  assert.equal(removeStoredSession(stuck), false)
})

test('within no espera más del límite ni propaga el error', async () => {
  assert.equal(await within(new Promise(() => {}), 10), undefined)
  assert.equal(await within(Promise.reject(new Error('x')), 10), undefined)
  assert.equal(await within(Promise.resolve(3), 10), 3)
})
