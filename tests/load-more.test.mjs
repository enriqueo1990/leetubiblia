import test from 'node:test'
import assert from 'node:assert/strict'
import { mergePage, nextPage } from '../src/lib/loadMore.js'

const row = (id, at) => ({ id, at })
// Lo que hace el servidor: anteriores a `before`, de lo último a lo más viejo.
const fetchPage = (rows, size, before) => rows.filter((r) => !before || (r.at && r.at < before)).slice(0, size)
function readAll(rows, size) {
  let list = fetchPage(rows, size)
  let hasMore = list.length === size
  for (let i = 0; hasMore && i < 50; i++) {
    const { before, limit } = nextPage(list, 'at', size)
    ;({ list, hasMore } = mergePage(list, fetchPage(rows, limit, before), limit))
  }
  return list.map((r) => r.id)
}
const day = (n) => `2026-12-${String(n).padStart(2, '0')}T10:00:00.000Z`

test('recorre todo, sin repetir ni perder', () => {
  const rows = [9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => row(n, day(n)))
  assert.deepEqual(readAll(rows, 3), [9, 8, 7, 6, 5, 4, 3, 2, 1])
})

test('dos con la misma fecha justo en el corte: están las dos', () => {
  const rows = [row(5, day(5)), row(4, day(4)), row(3, day(3)), row(2, day(3)), row(1, day(1))]
  assert.deepEqual(readAll(rows, 3), [5, 4, 3, 2, 1])
})

test('muchos de la misma fecha, más que una página: ninguno se pierde', () => {
  const rows = [row(99, day(9)), ...Array.from({ length: 40 }, (_, i) => row(50 - i, day(5))), row(2, day(2)), row(1, day(1))]
  for (const size of [3, 7, 30]) assert.deepEqual(readAll(rows, size), rows.map((r) => r.id))
})

test('si lo último no tiene fecha, sigue con los que sí tienen', () => {
  const rows = [row(4, null), row(3, null), row(2, day(2)), row(1, day(1))]
  assert.deepEqual(readAll(rows, 2), [4, 3, 2, 1])
})

test('la misma página dos veces no duplica y no queda pidiendo', () => {
  const list = [row(2, day(2)), row(1, day(1))]
  assert.deepEqual(mergePage(list, list, 2), { list, hasMore: false })
})

test('lo que ya estaba en pantalla manda sobre lo que vuelve', () => {
  const mine = { id: 1, body: 'editada' }
  assert.equal(mergePage([mine], [{ id: 1, body: 'vieja' }, { id: 2 }], 2).list[0], mine)
})
