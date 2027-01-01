import test from 'node:test'
import assert from 'node:assert/strict'
import { byCategory, inScope, prayerQueue } from '../src/lib/prayerRound.js'

const mine = (n, x = {}) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, mine: true, visibility: 'private', ...x }))
const others = (n, g = 1) => Array.from({ length: n }, (_, i) => ({ id: `g${g}-${i}`, mine: false, visibility: 'shared', shared_group_id: g }))
const ids = (l) => l.map((p) => p.id)

test('una tanda mezcla míos y de los grupos, y no pierde ni repite ninguno', () => {
  const q = prayerQueue([...others(4), ...mine(6)], { kind: 'all' })
  assert.deepEqual(ids(q.slice(0, 5)), ['m0', 'm1', 'm2', 'g1-0', 'g1-1'])
  assert.equal(new Set(ids(q)).size, 10)
})
test('si de un lado hay pocos, el otro completa la tanda', () => {
  assert.deepEqual(ids(prayerQueue([...others(1), ...mine(6)]).slice(0, 5)), ['m0', 'm1', 'm2', 'm3', 'g1-0'])
  assert.deepEqual(ids(prayerQueue([...others(6), ...mine(1)]).slice(0, 5)), ['m0', 'g1-0', 'g1-1', 'g1-2', 'g1-3'])
  assert.deepEqual(prayerQueue([]), [])
})
test('orar por un grupo suma lo mío que compartí ahí y nada de otro grupo', () => {
  const deck = [...others(2, 1), ...others(2, 2), ...mine(1), { id: 's', mine: true, visibility: 'shared', shared_group_id: 2 }]
  assert.deepEqual(ids(prayerQueue(deck, { kind: 'group', id: '2' })), ['s', 'g2-0', 'g2-1'])
  assert.deepEqual(ids(prayerQueue(deck, { kind: 'mine' })), ['m0', 's'])
  assert.deepEqual(ids(prayerQueue(deck, { kind: 'one', id: 'g1-1' })), ['g1-1'])
})
test('un pedido que volvió a ser privado no entra en el grupo', () => {
  assert.equal(inScope({ visibility: 'private', shared_group_id: 1 }, { kind: 'group', id: 1 }), false)
})
test('las categorías hijas van con su madre y las borradas, sin categoría', () => {
  const cats = [{ id: 1, name: 'Familia', parent_id: null }, { id: 2, name: 'Hijos', parent_id: 1 }, { id: 3, name: 'Trabajo', parent_id: null }]
  const g = byCategory([{ id: 'a', category_id: 2 }, { id: 'b', category_id: 99 }, { id: 'c', category_id: 1 }], cats)
  assert.deepEqual(g.map((x) => [x.name, ids(x.items)]), [['Familia', ['a', 'c']], [null, ['b']]])
})
