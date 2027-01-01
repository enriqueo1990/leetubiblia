import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupReadingsFrom, secondReadingFrom, withMark } from '../src/lib/keptReadings.js'

const op = (type, planId, dayNumber) => ({ type, planId, dayNumber, completedOn: '2027-01-02' })
const groups = {
  groups: [{ id: 7, name: 'Jóvenes', plan_id: 1, plan_start_date: '2027-01-01' }],
  plans: { 1: { name: 'Marcos', slug: 'marcos', duration_days: 16 } },
  refs: { '1:1': ['a'], '1:2': ['b'] },
  read: ['1:1'],
}
const second = { plan: { id: 2, duration_days: 3 }, map: [[1, '2027-01-01']], refs: { 2: ['x'], 3: ['y'] } }

test('grupo: mañana sin señal toca el día siguiente; lo que no se guardó no sale', () => {
  const on = (day, ops = []) => groupReadingsFrom(groups, ops, day).map((r) => [r.day, r.read, r.refs])
  assert.deepEqual(on('2027-01-01'), [[1, true, ['a']]])
  assert.deepEqual(on('2027-01-02'), [[2, false, ['b']]])
  assert.deepEqual(on('2027-01-03'), [])
  assert.deepEqual(on('2026-12-31'), [])
})

test('grupo: lo marcado y desmarcado acá manda sobre la copia', () => {
  assert.equal(groupReadingsFrom(groups, [op('mark', 1, 2)], '2027-01-02')[0].read, true)
  assert.equal(groupReadingsFrom(groups, [op('unmark', 1, 1)], '2027-01-01')[0].read, false)
  assert.equal(groupReadingsFrom(groups, [op('mark', 9, 2)], '2027-01-02')[0].read, false)
})

test('segundo plan: sigue de un día al otro sin señal, hasta terminar', () => {
  const at = (ops, today, day) => {
    const r = secondReadingFrom(second, ops, today, day)
    return r && [r.day, r.read, r.refs]
  }
  assert.deepEqual(at([], '2027-01-02'), [2, false, ['x']])
  assert.deepEqual(at([op('mark', 2, 2)], '2027-01-02'), [2, true, ['x']])
  assert.deepEqual(at([op('mark', 2, 2)], '2027-01-02', 3), [3, false, ['y']])
  assert.deepEqual(at([op('mark', 2, 2)], '2027-01-03'), [3, false, ['y']])
  assert.deepEqual(at([op('mark', 2, 2), op('mark', 2, 3)], '2027-01-03'), [null, false, []])
  assert.equal(secondReadingFrom({ ...second, refs: {} }, [], '2027-01-02'), null)
})

test('una marca que ya subió queda en la copia', () => {
  assert.deepEqual(withMark(groups, op('mark', 1, 2)).read, ['1:1', '1:2'])
  assert.deepEqual(withMark(groups, op('unmark', 1, 1)).read, [])
  assert.deepEqual(withMark(second, op('mark', 2, 2)).map, [[1, '2027-01-01'], [2, '2027-01-02']])
  assert.equal(withMark(second, op('mark', 9, 2)), second)
})

test('grupo: lo leído antes de que empezara el plan no es la lectura de hoy', () => {
  const old = { ...groups, readOn: { '1:1': '2026-05-01' } }
  const read = (raw, ops = []) => groupReadingsFrom(raw, ops, '2027-01-01')[0].read
  assert.equal(read(old), false)
  assert.equal(read(old, [op('mark', 1, 1)]), true)
  const marked = withMark(old, op('mark', 1, 1))
  assert.equal(read(marked), true)
  assert.equal(read(withMark(marked, op('unmark', 1, 1))), false)
})
