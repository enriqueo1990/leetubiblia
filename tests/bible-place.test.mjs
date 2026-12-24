import test from 'node:test'
import assert from 'node:assert/strict'
import { BOOKS } from '../src/i18n/books.js'
import { placeInBible, ribbonPlaces } from '../src/lib/biblePlace.js'

test('el lugar en la Biblia va de Génesis 1 a Apocalipsis 22 y conoce los 66 libros', () => {
  assert.equal(placeInBible('GEN', 1), 0)
  assert.equal(placeInBible('REV', 22), 1)
  assert.equal(placeInBible('XXX', 1), null)
  let last = -1
  for (const usfm of Object.keys(BOOKS)) {
    const p = placeInBible(usfm, 1)
    assert.ok(p > last, usfm)
    last = p
  }
})

test('una cinta por libro, en orden, sin encimarse ni salirse', () => {
  assert.equal(ribbonPlaces([{ book_usfm: 'JOB', chapter: 6 }, { book_usfm: 'JOB', chapter: 7 }]).length, 1)
  const p = ribbonPlaces([
    { book_usfm: 'REV', chapter: 22 },
    { book_usfm: 'JUD', chapter: 1 },
    { book_usfm: '3JN', chapter: 1 },
    { book_usfm: 'GEN', chapter: 1 },
  ])
  assert.equal(p.length, 4)
  for (let i = 1; i < p.length; i++) assert.ok(p[i] - p[i - 1] > 0.069)
  assert.ok(p[0] >= 0 && p[3] <= 1)
})
