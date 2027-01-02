import test from 'node:test'
import assert from 'node:assert/strict'
import { addDaysISO, catchUpPace, computeAnchorDay, paceEndISO, todayLocalISO } from '../src/lib/dateMath.js'

const upTo = (n, skip = []) => new Set(Array.from({ length: n }, (_, i) => i + 1).filter((d) => !skip.includes(d)))
const dated = (set, date) => new Map([...set].map((d) => [d, date]))

test('fecha de llegada: el 1 de enero, sin leer, termina el 31 de diciembre', () => {
  assert.equal(paceEndISO(new Set(), 365, false, '2027-01-01'), '2027-12-31')
  assert.equal(paceEndISO(upTo(1), 365, true, '2027-01-01'), '2027-12-31')
})

test('fecha de llegada: cada hueco la corre un día y cada adelanto la acerca', () => {
  assert.equal(paceEndISO(upTo(46, [12, 31, 40]), 365, false, '2027-02-16'), '2028-01-03')
  assert.equal(paceEndISO(upTo(48), 365, false, '2027-02-16'), '2027-12-29')
  assert.equal(paceEndISO(upTo(365), 365, true, '2027-12-31'), null)
})

test('ponerse al día: una más por día mientras entre; si no, más; si es demasiado, nada', () => {
  assert.deepEqual(catchUpPace(3, 47, 365), { extra: 1, days: 3 })
  assert.deepEqual(catchUpPace(20, 356, 365), { extra: 2, days: 10 })
  assert.equal(catchUpPace(100, 356, 365), null)
  assert.equal(catchUpPace(5, 400, 365), null)
  assert.equal(catchUpPace(0, 10, 365), null)
})

test('marcar hoy un día viejo no saca de Hoy la lectura de la fecha', () => {
  const today = todayLocalISO()
  const map = dated(upTo(46, [12, 31, 40]), addDaysISO(today, -3))
  assert.equal(computeAnchorDay(map, 47, 365), 47)
  map.set(12, today)
  assert.equal(computeAnchorDay(map, 47, 365), 47)
  map.set(47, today)
  assert.equal(computeAnchorDay(map, 47, 365), 47)
  map.set(48, today)
  assert.equal(computeAnchorDay(map, 47, 365), 48)
})
