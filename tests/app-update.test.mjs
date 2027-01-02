import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARRIVAL_MS, QUIET_MS, SAME_VERSION_MS, claimReload, entryOf, nextStep } from '../src/lib/appUpdate.js'

const at = (over) => nextStep({ now: 1_000_000, arrivedAt: 1_000_000 - 3_000, touchedAt: 0, busy: false, moved: false, ...over })

test('recién abierta o de vuelta, se recarga sola', () => {
  assert.equal(at({}), 'reload')
})

test('no corta un toque: espera a que pase', () => {
  assert.equal(at({ touchedAt: 1_000_000 - QUIET_MS + 100 }), 'wait')
  assert.equal(at({ touchedAt: 1_000_000 - QUIET_MS }), 'reload')
})

test('escribiendo o con una hoja abierta nunca se recarga: avisa', () => {
  assert.equal(at({ busy: true }), 'notice')
  assert.equal(at({ busy: true, moved: true }), 'notice')
})

test('ya en uso, avisa y se recarga al cambiar de pantalla', () => {
  const arrivedAt = 1_000_000 - ARRIVAL_MS
  assert.equal(at({ arrivedAt }), 'notice')
  assert.equal(at({ arrivedAt, moved: true }), 'reload')
})

test('la versión sale de los archivos de entrada del HTML', () => {
  const html = '<script src="/assets/index-Ab_1-x.js"></script><link href="/assets/index-Zz9.css"><link href="/assets/index-Zz9.css"><script src="/assets/Hoy-1.js">'
  assert.equal(entryOf(html), '/assets/index-Ab_1-x.js /assets/index-Zz9.css')
  assert.equal(entryOf('<html>mantenimiento</html>'), '')
})

test('una sola recarga por versión en diez minutos', () => {
  const data = new Map()
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
  assert.equal(claimReload(storage, 'b', 1000), true)
  assert.equal(claimReload(storage, 'b', 2000), false)
  assert.equal(claimReload(storage, 'c', 3000), true)
  assert.equal(claimReload(storage, 'c', 3000 + SAME_VERSION_MS), true)
  assert.equal(claimReload(null, 'd'), false)
})
