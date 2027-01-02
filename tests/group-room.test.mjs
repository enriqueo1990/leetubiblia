import test from 'node:test'
import assert from 'node:assert/strict'
import { pickTone, TONES } from '../src/lib/groupTone.js'
import { tomorrowDay } from '../src/lib/dateMath.js'

test('cada grupo nuevo toma el color menos usado y lo conserva', () => {
  const map = {}
  for (const id of [7, 3, 12]) map[id] = pickTone(map, id)
  assert.deepEqual(new Set(Object.values(map)), new Set(TONES))
  assert.equal(pickTone(map, 7), map[7])
  assert.ok(TONES.includes(pickTone(map, 99)))
})

test('qué lectura espera mañana', () => {
  assert.equal(tomorrowDay(new Set([1, 2, 3]), 3, 30), 4)
  assert.equal(tomorrowDay(new Set([1, 2, 3, 4]), 3, 30), 5)
  assert.equal(tomorrowDay(new Set(Array.from({ length: 30 }, (_, i) => i + 1)), 30, 30), null)
  assert.equal(tomorrowDay(new Set([29, 30]), 30, 30), 1)
})
