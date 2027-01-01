import test from 'node:test'
import assert from 'node:assert/strict'
import { placeOf, readPlaceIn, savePlaceIn } from '../src/lib/readingPlace.js'

test('el lugar es el primer párrafo que se ve, y qué parte', () => {
  assert.equal(placeOf([{ top: 100, bottom: 300 }]), null)
  assert.deepEqual(placeOf([{ top: -300, bottom: -100 }, { top: -50, bottom: 150 }]), { p: 1, part: 0.25 })
  assert.deepEqual(placeOf([{ top: -50, bottom: 150 }]), { p: 0, part: 0.25 })
  assert.equal(placeOf([{ top: -300, bottom: -100 }]), null)
})

test('se guarda una por obra, y vale solo para esa lectura', () => {
  const data = {}
  const store = { getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v) }
  savePlaceIn('u', 'santidad', 3, { p: 4, part: 0.5 }, store)
  assert.deepEqual(readPlaceIn('u', 'santidad', 3, store), { n: 3, p: 4, part: 0.5 })
  assert.equal(readPlaceIn('u', 'santidad', 4, store), null)
  assert.equal(readPlaceIn('otra', 'santidad', 3, store), null)
  savePlaceIn('u', 'santidad', 3, null, store)
  assert.equal(readPlaceIn('u', 'santidad', 3, store), null)
})
