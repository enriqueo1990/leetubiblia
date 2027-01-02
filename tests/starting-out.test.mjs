import test from 'node:test'
import assert from 'node:assert/strict'
import { isStartingOut } from '../src/lib/startingOut.js'

const now = Date.parse('2027-01-10T12:00:00Z')
const fresh = { created_at: '2027-01-08T12:00:00Z', active_plan_id: 1 }

test('quien recién empieza, hasta la tercera lectura', () => {
  assert.equal(isStartingOut(fresh, 0, now), true)
  assert.equal(isStartingOut(fresh, 2, now), true)
  assert.equal(isStartingOut(fresh, 3, now), false)
})

test('una cuenta con tiempo, o sin perfil todavía, no', () => {
  assert.equal(isStartingOut({ ...fresh, created_at: '2026-10-01T00:00:00Z' }, 0, now), false)
  assert.equal(isStartingOut(null, 0, now), false)
})
