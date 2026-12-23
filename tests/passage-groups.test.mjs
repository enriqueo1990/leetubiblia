import test from 'node:test'
import assert from 'node:assert/strict'
import { groupPassages } from '../src/lib/passageGroups.js'

const ref = (book_usfm, chapter, label) => ({ book_usfm, chapter, label })
const shape = (refs, locale = 'es') => groupPassages(refs, locale).map((g) => [g.name, g.items.map((i) => i.numeric)])

test('los capítulos seguidos de un libro van en un solo grupo', () => {
  assert.deepEqual(shape([8, 9, 10].map((n) => ref('GEN', n, `Génesis ${n}`))), [['Génesis', ['8', '9', '10']]])
})

test('cambia de grupo al cambiar de libro y respeta el orden', () => {
  const refs = [ref('GEN', 1, 'Génesis 1'), ref('MAT', 1, 'Mateo 1'), ref('GEN', 2, 'Génesis 2')]
  assert.deepEqual(shape(refs), [['Génesis', ['1']], ['Mateo', ['1']], ['Génesis', ['2']]])
})

test('conserva versículos y traduce el libro', () => {
  const refs = [ref('PSA', 119, 'Salmos 119:1-24'), ref('PSA', 120, 'Salmos 120')]
  assert.deepEqual(shape(refs, 'en'), [['Psalms', ['119:1-24', '120']]])
})

test('un libro sin número va solo, y sin pasajes no hay grupos', () => {
  assert.deepEqual(shape([ref('JUD', 1, 'Judas'), ref('JUD', 1, 'Judas')]), [['Judas', ['']], ['Judas', ['']]])
  assert.deepEqual(shape(null), [])
})
