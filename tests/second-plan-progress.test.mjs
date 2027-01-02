import test from 'node:test'
import assert from 'node:assert/strict'
import { planProgress } from '../src/lib/secondPlan.js'

const upTo = (n, last) => new Map(Array.from({ length: n }, (_, i) => [i + 1, i + 1 === n ? last : '2026-12-01']))

test('avance del segundo plan: sin leer hoy, el próximo día es hoy', () => {
  const p = planProgress(upTo(10, '2026-12-31'), 31, '2027-01-01')
  assert.deepEqual(p, { read: 10, percent: 32, endsOn: '2027-01-21', day: 11, finished: false })
})

test('avance del segundo plan: leído hoy, termina el mismo día', () => {
  const p = planProgress(upTo(11, '2027-01-01'), 31, '2027-01-01')
  assert.equal(p.day, 11)
  assert.equal(p.endsOn, '2027-01-21')
})

test('avance del segundo plan: terminado', () => {
  const p = planProgress(upTo(31, '2026-12-31'), 31, '2027-01-01')
  assert.equal(p.finished, true)
  assert.equal(p.percent, 100)
})
