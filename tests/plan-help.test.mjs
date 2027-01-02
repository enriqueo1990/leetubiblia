import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAN_HELPS } from '../src/data/planHelps.js'
import { dayHelp, isOwnPace, planHelp } from '../src/lib/planHelp.js'
import { computeAnchorDay, paceDay, todayLocalISO, tomorrowDay, unreadBefore } from '../src/lib/dateMath.js'

test('Marcos tiene una ayuda completa por capítulo', () => {
  const { days, intro, end } = PLAN_HELPS.marcos
  assert.equal(days.length, 16)
  for (const d of days) for (const k of ['where', 'look', 'think']) assert.ok(d[k]?.length > 20, k)
  assert.equal(intro.length, 2)
  assert.ok(end)
})

test('Marcos 10 apunta al propósito de la venida del Hijo del Hombre', () => {
  const d = dayHelp('marcos', 10, 'es')
  assert.match(d.where, /centro de todo el libro/)
  assert.match(d.look, /Hijo del Hombre/)
  assert.match(d.think, /dar su vida en rescate/)
})

test('solo en español y solo en los planes que la tienen', () => {
  assert.equal(planHelp('marcos', 'en'), null)
  assert.equal(planHelp('cronologico', 'es'), null)
  assert.equal(planHelp(undefined, 'es'), null)
  assert.equal(dayHelp('marcos', 17, 'es'), null)
})

test('sin calendario: después de faltar espera el próximo capítulo, sin atraso', () => {
  assert.ok(isOwnPace('marcos'))
  const map = new Map([[1, '2020-01-01'], [2, '2020-01-02']])
  const day = paceDay(map, 16)
  assert.equal(day, 3)
  assert.equal(computeAnchorDay(map, day, 16), 3)
  assert.equal(unreadBefore(map, day), 0)
})

test('sin calendario: lo leído hoy queda a la vista y mañana espera el siguiente', () => {
  const map = new Map([[1, '2020-01-01'], [2, todayLocalISO()]])
  assert.equal(computeAnchorDay(map, paceDay(map, 16), 16), 2)
  assert.equal(tomorrowDay(map, 0, 16), 3)
})

test('sin calendario: un capítulo salteado vuelve a esperar', () => {
  const map = new Map([[1, '2020-01-01'], [4, todayLocalISO()]])
  assert.equal(computeAnchorDay(map, paceDay(map, 16), 16), 4)
  assert.equal(tomorrowDay(map, 0, 16), 2)
})
