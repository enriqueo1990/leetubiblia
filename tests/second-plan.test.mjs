import test from 'node:test'
import assert from 'node:assert/strict'
import { canAddSecondPlan, hasSecondPlanSupport, secondPlanDay, secondPlanOf, suggestedSecondPlans } from '../src/lib/secondPlan.js'
import { shouldOfferNewYear } from '../src/lib/newYear.js'
import { buildExtraRows } from '../src/lib/todayExtrasRows.js'

const TODAY = '2027-01-01'

test('el segundo plan muestra el próximo día sin leer, sin atraso', () => {
  assert.deepEqual(secondPlanDay(new Map(), 30, TODAY), { day: 1, read: false })
  assert.deepEqual(secondPlanDay(new Map([[1, '2026-11-02'], [2, '2026-11-03']]), 30, TODAY), { day: 3, read: false })
})

test('lo leído hoy queda a la vista hasta mañana, también el último día', () => {
  const map = new Map([[1, '2026-12-31'], [2, TODAY]])
  assert.deepEqual(secondPlanDay(map, 2, TODAY), { day: 2, read: true })
  assert.deepEqual(secondPlanDay(map, 2, '2027-01-02'), { day: null, read: false })
})

test('sin la migración no se ofrece; el mismo plan dos veces no cuenta', () => {
  assert.equal(hasSecondPlanSupport({ active_plan_id: 1 }), false)
  assert.equal(hasSecondPlanSupport({ second_plan_id: null }), true)
  assert.equal(secondPlanOf({ active_plan_id: 1, second_plan_id: 1 }), null)
  assert.equal(secondPlanOf({ active_plan_id: 1, second_plan_id: 2 }), 2)
})

test('año nuevo: solo del 1 al 15 de enero, con un plan de antes y una vez por año', () => {
  const ask = (o) => shouldOfferNewYear({ todayISO: TODAY, planStart: '2026-03-01', answeredYear: null, ...o })
  assert.equal(ask(), true)
  assert.equal(ask({ todayISO: '2027-01-16' }), false)
  assert.equal(ask({ todayISO: '2026-12-31' }), false)
  assert.equal(ask({ planStart: TODAY }), false)
  assert.equal(ask({ planStart: '2026-12-29' }), false) // recién empezado
  assert.equal(ask({ planStart: null }), false)
  assert.equal(ask({ answeredYear: '2027' }), false)
  assert.equal(ask({ answeredYear: '2026' }), true)
})

test('«También hoy»: el segundo plan va primero y no repite la lectura de un grupo', () => {
  const t = (k) => k
  const second = { planId: 2, label: 'Proverbios', day: 3, read: false, refs: [] }
  const group = { groupId: 9, planId: 2, planStartDate: '2026-12-30', day: 3, read: false, refs: [] }
  const rows = (o) => buildExtraRows({ groupReadings: [], materials: [], contents: {}, profile: { active_plan_id: 1 }, t, locale: 'es', second, ...o }).map((r) => r.type)
  assert.deepEqual(rows(), ['plan'])
  assert.deepEqual(rows({ groupReadings: [{ ...group, day: 4 }] }), ['plan', 'group'])
  assert.deepEqual(rows({ groupReadings: [group] }), ['group'])
  assert.deepEqual(rows({ second: { ...second, day: null } }), [])
})

test('sumar desde Hoy: con plan principal y sin segundo; se ofrecen planes cortos, nunca el propio', () => {
  assert.equal(canAddSecondPlan({ active_plan_id: 1, second_plan_id: null }), true)
  assert.equal(canAddSecondPlan({ active_plan_id: 1, second_plan_id: 2 }), false)
  assert.equal(canAddSecondPlan({ active_plan_id: null, second_plan_id: null }), false)
  assert.equal(canAddSecondPlan({ active_plan_id: 1 }), false)
  const plans = ['mcheyne', 'marcos', 'proverbios', 'evangelios'].map((slug, i) => ({ id: i + 1, slug }))
  assert.deepEqual(suggestedSecondPlans(plans, 2).map((p) => p.slug), ['proverbios', 'evangelios'])
})
