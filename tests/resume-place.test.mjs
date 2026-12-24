import test from 'node:test'
import assert from 'node:assert/strict'
import { RESUME_TTL_MS, clearPlace, isReturn, readPlace, writePlace } from '../src/lib/resumePlace.js'

const NOW = 1_000_000_000
const saved = { y: 480, at: NOW, idx: 3 }
const where = (idx, type, now = NOW + 1000) => ({ idx, type, now })

test('volver con «atrás», con la miga o tras eliminar el pedido restaura', () => {
  assert.equal(isReturn(saved, where(3, 'POP')), true)
  assert.equal(isReturn(saved, where(5, 'PUSH')), true)
  assert.equal(isReturn(saved, where(4, 'REPLACE')), true)
  assert.equal(isReturn(saved, where(3, 'REPLACE')), false)
})

test('llegar desde otra sección no restaura un lugar viejo', () => {
  assert.equal(isReturn(saved, where(6, 'PUSH')), false) // detalle → Hoy → pestaña
  assert.equal(isReturn(saved, where(3, 'PUSH')), false) // atrás más allá de la lista y pestaña
  assert.equal(isReturn(saved, where(5, 'POP')), false)
})

test('vence, y sin posición en el historial no se adivina', () => {
  assert.equal(isReturn(saved, where(3, 'POP', NOW + RESUME_TTL_MS + 1)), false)
  assert.equal(isReturn(saved, where(undefined, 'POP')), false)
  assert.equal(isReturn({ y: 1, at: NOW }, where(undefined, 'POP')), false)
  assert.equal(isReturn(null, where(3, 'POP')), false)
})

test('leer, gastar y tolerar un almacenamiento roto', () => {
  const m = new Map()
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
  writePlace('a', { ...saved, cat: 7 }, storage)
  assert.equal(readPlace('a', where(5, 'PUSH'), storage).cat, 7)
  assert.equal(readPlace('b', where(5, 'PUSH'), storage), null)
  clearPlace('a', storage)
  assert.equal(readPlace('a', where(5, 'PUSH'), storage), null)
  const broken = { getItem() { throw new Error() }, setItem() { throw new Error() }, removeItem() { throw new Error() } }
  writePlace('a', saved, broken)
  clearPlace('a', broken)
  assert.equal(readPlace('a', where(3, 'POP'), broken), null)
})
