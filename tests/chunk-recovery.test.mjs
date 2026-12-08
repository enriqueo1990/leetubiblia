import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shouldReloadForChunk, CHUNK_RELOAD_WINDOW_MS } from '../src/lib/chunkRecovery.js'

function memStorage() {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }
}

test('recarga una sola vez por chunk viejo dentro del plazo', () => {
  const s = memStorage()
  assert.equal(shouldReloadForChunk(s, 1_000_000), true)
  assert.equal(shouldReloadForChunk(s, 1_000_000 + 5_000), false)
  assert.equal(shouldReloadForChunk(s, 1_000_000 + CHUNK_RELOAD_WINDOW_MS + 1), true)
})

test('sin sessionStorage no recarga (no hay candado contra el bucle)', () => {
  const broken = {
    getItem() {
      throw new Error('SecurityError')
    },
    setItem() {},
  }
  assert.equal(shouldReloadForChunk(broken), false)
})
