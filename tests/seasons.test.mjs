import test from 'node:test'
import assert from 'node:assert/strict'
import { easterISO, sortBySeason } from '../src/lib/seasons.js'

const plans = [{ slug: 'semana-santa' }, { slug: 'adviento' }]
const order = (iso) => sortBySeason(plans, iso).map((p) => p.slug)

test('la Pascua cae donde corresponde', () => {
  assert.equal(easterISO(2024), '2024-03-31')
  assert.equal(easterISO(2025), '2025-04-20')
  assert.equal(easterISO(2027), '2027-03-28')
})

test('va primero la temporada en curso o la que llega antes', () => {
  assert.deepEqual(order('2026-12-23'), ['adviento', 'semana-santa'])
  assert.deepEqual(order('2026-12-25'), ['adviento', 'semana-santa'])
  assert.deepEqual(order('2026-12-26'), ['semana-santa', 'adviento'])
  assert.deepEqual(order('2027-03-28'), ['semana-santa', 'adviento'])
  assert.deepEqual(order('2027-03-29'), ['adviento', 'semana-santa'])
})
