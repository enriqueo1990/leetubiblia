import test from 'node:test'
import assert from 'node:assert/strict'
import { createWriteOrder } from '../src/lib/writeOrder.js'
import { unreadBefore } from '../src/lib/dateMath.js'

const later = (ms, fn) => new Promise((res, rej) => setTimeout(() => { try { res(fn()) } catch (e) { rej(e) } }, ms))

test('deshacer espera a la marca lenta: el día queda sin marcar', async () => {
  const inOrder = createWriteOrder()
  const server = new Set()
  await Promise.all([
    inOrder('a', () => later(30, () => server.add(5))),
    inOrder('a', () => later(1, () => server.delete(5))),
  ])
  assert.equal(server.has(5), false)
})

test('si la primera falla, la segunda sale igual y después de quien atiende el error', async () => {
  const inOrder = createWriteOrder()
  const log = []
  const first = inOrder('a', () => later(5, () => { throw new Error('red') })).catch(() => log.push('encolada'))
  const second = inOrder('a', () => { log.push('sale'); return Promise.resolve() })
  await Promise.all([first, second])
  assert.deepEqual(log, ['encolada', 'sale'])
})

test('días distintos no se esperan', async () => {
  const inOrder = createWriteOrder()
  const log = []
  await Promise.all([
    inOrder('a', () => later(20, () => log.push('a'))),
    inOrder('b', () => later(1, () => log.push('b'))),
  ])
  assert.deepEqual(log, ['b', 'a'])
})

test('días sin leer: cuenta huecos, no la distancia al primero', () => {
  const all = new Set(Array.from({ length: 46 }, (_, i) => i + 1))
  assert.equal(unreadBefore(all, 47), 0)
  all.delete(5)
  assert.equal(unreadBefore(all, 47), 1)
  assert.equal(unreadBefore(new Set([1, 2, 3]), 12), 8)
  assert.equal(unreadBefore(new Set(), 1), 0)
})
