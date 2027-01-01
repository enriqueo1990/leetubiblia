import test from 'node:test'
import assert from 'node:assert/strict'
import { expiresAtFor, reviewedPatch } from '../src/lib/prayerExpiry.js'

const NOW = Date.UTC(2026, 9, 13, 12, 0, 0)

test('"forever" no vence', () => {
  assert.equal(expiresAtFor('forever', NOW), null)
})

test('semana vence a los 7 días', () => {
  assert.equal(expiresAtFor('week', NOW), new Date(NOW + 7 * 86400000).toISOString())
})

test('seguir orando un pedido vigente solo reinicia el reloj', () => {
  const patch = reviewedPatch({ duration_type: 'week', expires_at: new Date(NOW + 86400000).toISOString() }, NOW)
  assert.deepEqual(Object.keys(patch), ['last_reviewed_at'])
})

test('seguir orando un pedido vencido renueva su vencimiento', () => {
  const patch = reviewedPatch({ duration_type: 'week', expires_at: new Date(NOW - 86400000).toISOString() }, NOW)
  assert.equal(patch.expires_at, new Date(NOW + 7 * 86400000).toISOString())
})

test('un pedido "forever" sin vencimiento no toca expires_at', () => {
  const patch = reviewedPatch({ duration_type: 'forever', expires_at: null }, NOW)
  assert.equal('expires_at' in patch, false)
})

import { needsReview, reviewReason, orderMyDeck } from '../src/lib/prayerExpiry.js'
const iso = (days) => new Date(NOW - days * 86400000).toISOString()

test('un pedido reciente no pide volver a mirarlo', () => {
  assert.equal(needsReview({ status: 'active', created_at: iso(3) }, NOW), false)
})

test('un pedido sin revisar hace más de un mes pide volver a mirarlo', () => {
  assert.equal(needsReview({ status: 'active', created_at: iso(40) }, NOW), true)
  assert.equal(needsReview({ status: 'active', created_at: iso(40), last_reviewed_at: iso(2) }, NOW), false)
})

test('uno vencido pide volver a mirarlo; uno respondido nunca', () => {
  assert.equal(needsReview({ status: 'active', created_at: iso(3), expires_at: iso(1) }, NOW), true)
  assert.equal(needsReview({ status: 'answered', created_at: iso(90) }, NOW), false)
})

test('el motivo dice cuánto hace que se ora', () => {
  assert.equal(reviewReason({ created_at: iso(3), expires_at: iso(1), duration_type: 'day' }, NOW).key, 'oracion.reviewReason.day')
  assert.deepEqual(reviewReason({ created_at: iso(65) }, NOW), { key: 'oracion.reviewReason.sinceMonths', params: { count: 2 } })
  assert.equal(reviewReason({ created_at: iso(30) }, NOW).key, 'oracion.reviewReason.sinceMonth')
})

test('en el mazo van primero los que piden volver a mirarlos, después los menos mirados', () => {
  const a = { id: 'a', status: 'active', created_at: iso(5) }
  const b = { id: 'b', status: 'active', created_at: iso(45) }
  const c = { id: 'c', status: 'active', created_at: iso(10) }
  assert.deepEqual(orderMyDeck([a, b, c], NOW).map((p) => p.id), ['b', 'c', 'a'])
})

import { orderOthersDeck } from '../src/lib/prayerExpiry.js'

test('la ronda empieza por lo que hace más que no se ora, aunque otro pida volver a mirarlo', () => {
  const a = { id: 'a', status: 'active', created_at: iso(90), last_prayed_at: iso(0) }
  const b = { id: 'b', status: 'active', created_at: iso(5), last_prayed_at: iso(2) }
  const c = { id: 'c', status: 'active', created_at: iso(1) }
  assert.deepEqual(orderMyDeck([a, b, c], NOW).map((p) => p.id), ['c', 'b', 'a'])
})

test('de a cinco por día, ningún pedido del grupo queda afuera', () => {
  let all = Array.from({ length: 12 }, (_, i) => ({ id: i, created_at: iso(i), intercessor_count: i }))
  const seen = new Set()
  for (let day = 3; day > 0; day--) {
    for (const { id } of orderOthersDeck(all).slice(0, 5)) {
      seen.add(id)
      all = all.map((p) => (p.id === id ? { ...p, last_prayed_at: iso(day) } : p))
    }
  }
  assert.equal(seen.size, 12)
})
