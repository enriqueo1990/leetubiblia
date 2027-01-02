import test from 'node:test'
import assert from 'node:assert/strict'
import { PLAN_ORDER, PLAN_DOORS, DOOR_ORDER, planDoor, plansByDoor, shortlist } from '../src/lib/planCatalog.js'

test('todos los planes del catálogo tienen puerta', () => {
  for (const slug of PLAN_ORDER) {
    assert.ok(PLAN_DOORS[slug], `el plan ${slug} no tiene puerta`)
  }
})

test('las puertas usadas existen en el orden de puertas', () => {
  for (const door of Object.values(PLAN_DOORS)) {
    assert.ok(DOOR_ORDER.includes(door), `puerta desconocida: ${door}`)
  }
})

test('un plan nuevo sin clasificar cae en "más planes" y no desaparece', () => {
  assert.equal(planDoor('plan-que-no-existe'), 'mas')
})

const all = PLAN_ORDER.map((slug) => ({ slug }))

test('los planes de temporada van al principio en su fecha y al final fuera de ella', () => {
  const doors = (iso) => plansByDoor(all, iso).map((g) => [g.door, g.plans.length])
  assert.deepEqual(doors('2027-01-02').at(-1), ['otra', 2])
  assert.ok(!doors('2027-01-02').some(([door]) => door === 'temporada'))
  const lent = plansByDoor(all, '2027-03-01')
  assert.deepEqual(lent.find((g) => g.door === 'temporada').plans, [{ slug: 'semana-santa' }])
  assert.deepEqual(lent.at(-1).plans, [{ slug: 'adviento' }])
})

test('la lista corta: cuatro, con la temporada primero si toca, sin lo que no está', () => {
  assert.deepEqual(shortlist(all, '2027-01-02').map((p) => p.slug), ['marcos', 'cronologico', 'evangelios', 'proverbios'])
  assert.equal(shortlist(all, '2027-12-01')[0].slug, 'adviento')
  const rest = all.filter((p) => p.slug !== 'marcos')
  assert.ok(!shortlist(rest, '2027-01-02').some((p) => p.slug === 'marcos'))
  assert.equal(shortlist(rest, '2027-01-02').length, 4)
})
