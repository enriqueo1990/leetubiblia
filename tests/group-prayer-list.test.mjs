import test from 'node:test'
import assert from 'node:assert/strict'
import { groupPrayerList } from '../src/lib/groupPrayerList.js'

const now = new Date(2027, 0, 2, 12)
const ago = (days) => new Date(now - days * 86400000).toISOString()
const asks = (n, prayed = []) => Array.from({ length: n }, (_, i) => ({ id: i, last_prayed_at: prayed[i] ?? null }))

test('se ven cuatro pedidos y la respuesta más nueva del último mes; el resto, plegado', () => {
  const answered = [{ id: 'a', answered_at: ago(3) }, { id: 'b', answered_at: ago(10) }, { id: 'c', answered_at: ago(90) }]
  const { rows, hidden } = groupPrayerList(asks(6), answered, false, now)
  assert.deepEqual(rows.map((r) => r.prayer.id), [0, 1, 2, 3, 'a'])
  assert.equal(hidden, 4)
  const all = groupPrayerList(asks(6), answered, true, now)
  assert.equal(all.rows.length, 9)
  assert.equal(all.hidden, 0)
})

test('una respuesta vieja no ocupa la sala, pero sigue en «ver todos»', () => {
  const { rows, hidden } = groupPrayerList([], [{ id: 'c', answered_at: ago(90) }], false, now)
  assert.equal(rows.length, 0)
  assert.equal(hidden, 1)
})

test('oré hoy cuenta solo si fue hoy', () => {
  const { left, prayed, rows } = groupPrayerList(asks(3, [new Date(2027, 0, 2, 0, 5).toISOString(), ago(1)]), [], false, now)
  assert.equal(prayed, 1)
  assert.equal(left, 2)
  assert.deepEqual(rows.map((r) => r.doneToday), [true, false, false])
})
