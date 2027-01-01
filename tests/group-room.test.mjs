import test from 'node:test'
import assert from 'node:assert/strict'
import { pickTone, TONES } from '../src/lib/groupTone.js'
import { accompany, lastReadAgo } from '../src/lib/accompany.js'
import { tomorrowDay } from '../src/lib/dateMath.js'

test('cada grupo nuevo toma el color menos usado y lo conserva', () => {
  const map = {}
  for (const id of [7, 3, 12]) map[id] = pickTone(map, id)
  assert.deepEqual(new Set(Object.values(map)), new Set(TONES))
  assert.equal(pickTone(map, 7), map[7])
  assert.ok(TONES.includes(pickTone(map, 99)))
})

test('para acompañar: un motivo por persona, lo reciente primero, sin mí', () => {
  const now = Date.parse('2027-01-10T12:00:00Z')
  const members = ['yo', 'a', 'b', 'c'].map((user_id, i) => ({ user_id, joined_at: `2026-0${i + 1}-01T00:00:00Z` }))
  const rows = accompany(
    members,
    'yo',
    [
      { user_id: 'b', title: 'Mi abuela', created_at: '2027-01-05T00:00:00Z' },
      { user_id: 'c', title: 'Viejo', created_at: '2026-10-01T00:00:00Z' },
      { user_id: 'yo', title: 'Mío', created_at: '2027-01-09T00:00:00Z' },
    ],
    [{ user_id: 'a', title: 'Trabajo', answered_at: '2027-01-08T00:00:00Z' }],
    now
  )
  assert.deepEqual(rows.map((r) => [r.member.user_id, r.kind]), [['a', 'answer'], ['b', 'prayer'], ['c', 'since']])
})

test('última lectura: hace cuántos días, o nada', () => {
  assert.equal(lastReadAgo([false, false, false, false, false, false, true]), 0)
  assert.equal(lastReadAgo([true, false, true, false, false, false, false]), 4)
  assert.equal(lastReadAgo([false, false, false, false, false, false, false]), null)
  assert.equal(lastReadAgo(undefined), null)
})

test('qué lectura espera mañana', () => {
  assert.equal(tomorrowDay(new Set([1, 2, 3]), 3, 30), 4)
  assert.equal(tomorrowDay(new Set([1, 2, 3, 4]), 3, 30), 5)
  assert.equal(tomorrowDay(new Set(Array.from({ length: 30 }, (_, i) => i + 1)), 30, 30), null)
  assert.equal(tomorrowDay(new Set([29, 30]), 30, 30), 1)
})
