import test from 'node:test'
import assert from 'node:assert/strict'
import { groupsInReading } from '../src/lib/groupReadings.js'

const plans = [{ id: 1, duration_days: 16 }, { id: 2, duration_days: 45 }]
const g = (extra) => ({ id: 9, name: 'Grupo', plan_id: 1, plan_start_date: '2027-01-01', follow_plan: true, ...extra })
const ids = (groups, today = '2027-01-02') => groupsInReading(groups, plans, today).map(({ g, plan }) => [g.id, plan.id])

test('la lectura del grupo a la que me sumé', () => {
  assert.deepEqual(ids([g()]), [[9, 1]])
})

test('si no me sumé, el grupo no lee o el plan no está, no', () => {
  assert.deepEqual(ids([g({ follow_plan: false }), g({ plan_id: null }), g({ plan_start_date: null }), g({ plan_id: 77 })]), [])
})

test('hasta el último día inclusive', () => {
  assert.equal(ids([g()], '2027-01-16').length, 1)
  assert.equal(ids([g()], '2027-01-17').length, 0)
})

test('sin datos todavía, lista vacía', () => {
  assert.deepEqual(groupsInReading(null, null), [])
})
