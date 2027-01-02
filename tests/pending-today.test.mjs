import test from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }
const { forgetPending, knownPending, lastPending, pendingOf, rememberPending } = await import('../src/lib/pendingToday.js')

const profile = { active_plan_id: 2, second_plan_id: null, active_materials: [{ slug: 'heidelberg', position: 12 }] }

test('sin dato no se afirma nada: null, no cero', () => {
  assert.equal(knownPending('ana', profile), null)
  assert.equal(lastPending('ana'), 0)
})

test('vale para hoy y para las mismas lecturas', () => {
  rememberPending('ana', profile, 2)
  assert.equal(knownPending('ana', profile), 2)
  assert.equal(knownPending('otra', profile), null)
  assert.equal(knownPending('ana', { ...profile, active_materials: [{ slug: 'heidelberg', position: 13 }] }), null)
  assert.equal(knownPending('ana', { ...profile, second_plan_id: 5 }), null)
})

test('cero es un dato', () => {
  rememberPending('ana', profile, 0)
  assert.equal(knownPending('ana', profile), 0)
})

test('al marcar otra lectura deja de saberse, pero guarda el lugar', () => {
  rememberPending('ana', profile, 2)
  forgetPending('ana')
  assert.equal(knownPending('ana', profile), null)
  assert.equal(lastPending('ana'), 2)
})

test('mientras cargan, o si falló y lo que llegó está hecho, no se sabe', () => {
  const done = [{ pending: false }]
  assert.equal(pendingOf({ loading: true, error: false }, done), null)
  assert.equal(pendingOf({ loading: false, error: true }, done), null)
  assert.equal(pendingOf({ loading: false, error: true }, [{ pending: true }]), 1)
  assert.equal(pendingOf({ loading: false, error: false }, done), 0)
})
