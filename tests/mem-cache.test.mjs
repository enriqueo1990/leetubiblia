import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  readCache,
  writeCache,
  dropCache,
  wasDropped,
  clearCache,
  cacheEpoch,
  droppedSince,
} from '../src/lib/memCache.js'

test('writeCache sin versión guarda siempre y limpia el prefijo invalidado', () => {
  clearCache()
  dropCache('reading:')
  assert.equal(wasDropped('reading:u1:p1'), true)
  assert.equal(writeCache('reading:u1:p1', { a: 1 }), true)
  assert.deepEqual(readCache('reading:u1:p1'), { a: 1 })
  assert.equal(wasDropped('reading:u1:p1'), false)
})

test('una carga que arrancó antes de una escritura no pisa la caché', () => {
  clearCache()
  const since = cacheEpoch() // load() pide los datos…
  dropCache('reading:') // …mientras tanto se marcan días (markDaysRead)
  assert.equal(droppedSince('reading:u1:p1', since), true)
  assert.equal(writeCache('reading:u1:p1', { viejo: true }, since), false)
  assert.equal(readCache('reading:u1:p1'), undefined)
  // Y la invalidación sigue en pie: Hoy no se hidrata desde el disco viejo.
  assert.equal(wasDropped('reading:u1:p1'), true)
})

test('una carga posterior a la escritura sí guarda', () => {
  clearCache()
  dropCache('reading:')
  const since = cacheEpoch()
  assert.equal(droppedSince('reading:u1:p1', since), false)
  assert.equal(writeCache('reading:u1:p1', { nuevo: true }, since), true)
  assert.equal(wasDropped('reading:u1:p1'), false)
})

test('invalidar otro prefijo no afecta a la carga', () => {
  clearCache()
  const since = cacheEpoch()
  dropCache('oracion:', 'deck:')
  assert.equal(droppedSince('reading:u1:p1', since), false)
  assert.equal(writeCache('reading:u1:p1', { ok: true }, since), true)
  assert.equal(droppedSince('oracion:u1', since), true)
})

test('cerrar sesión invalida las cargas en vuelo de la cuenta anterior', () => {
  clearCache()
  const since = cacheEpoch()
  clearCache()
  assert.equal(writeCache('grupos:u1', [], since), false)
  assert.equal(readCache('grupos:u1'), undefined)
  assert.equal(writeCache('grupos:u2', [], cacheEpoch()), true)
})
