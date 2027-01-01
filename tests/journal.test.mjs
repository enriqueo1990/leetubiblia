import test from 'node:test'
import assert from 'node:assert/strict'
import { withPendingNotes, withSavedNote, withoutNote } from '../src/lib/journal.js'

test('lo escrito sin señal se ve: la nota nueva arriba y la corregida en su lugar', () => {
  const rows = [{ id: 1, plan_id: 1, day_number: 4, cycle: 0, body: 'vieja', created_at: '2027-01-01T10:00:00Z' }]
  const pending = [
    { planId: 1, dayNumber: 4, cycle: 0, body: 'corregida', createdAt: '2027-01-01T10:00:00Z' },
    { planId: 1, dayNumber: 5, cycle: 0, body: 'nueva', createdAt: '2027-01-02T10:00:00Z' },
  ]
  const reading = { plan: { id: 1, name: 'Marcos', slug: 'marcos' }, anchorDay: 5, todayRefs: ['x'] }
  const out = withPendingNotes(rows, pending, reading)
  assert.deepEqual(out.map((e) => [e.body, e.refs ?? null, e.plan_slug ?? null]), [['nueva', ['x'], 'marcos'], ['corregida', null, null]])
  assert.equal(withPendingNotes(rows, []), rows)
})

test('la copia sin conexión sigue a lo que se guarda y se borra', () => {
  const rows = [{ id: 1, plan_id: 1, day_number: 4, cycle: 0, body: 'vieja', created_at: '2027-01-01T10:00:00Z' }]
  const note = { planId: 1, dayNumber: 4, cycle: 0, body: 'corregida', createdAt: '2027-01-01T10:00:00Z' }
  assert.deepEqual(withSavedNote(rows, note), [{ ...rows[0], body: 'corregida' }])
  assert.equal(withSavedNote(rows, { ...note, dayNumber: 5 }).length, 2)
  assert.deepEqual(withoutNote(rows, note), [])
  assert.deepEqual(withoutNote(rows, { ...note, cycle: 1 }), rows)
})
