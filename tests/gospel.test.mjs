import test from 'node:test'
import assert from 'node:assert/strict'
import { GOSPEL_END, GOSPEL_STEPS } from '../src/data/gospel.js'
import { HUES } from '../src/lib/coverHues.js'
import { youVersionUrl } from '../src/lib/bible.js'

// Cada pasaje abre exactamente lo que dice el texto: libro, capítulo y versículos.
test('«¿Quién es Jesús?»: cinco partes y cada enlace abre el pasaje que nombra', () => {
  assert.equal(GOSPEL_STEPS.length, 5)
  const USFM = { Génesis: 'GEN', Romanos: 'ROM', Lucas: 'LUK', '1 Corintios': '1CO', Efesios: 'EPH', Marcos: 'MRK' }
  for (const { ref, href } of [...GOSPEL_STEPS, GOSPEL_END]) {
    const [, book, chapter, a, b] = ref.match(/^(.+), capítulo (\d+), versículos (\d+) al (\d+)$/)
    assert.equal(href, youVersionUrl({ book_usfm: USFM[book], chapter: Number(chapter), label: `${book} ${chapter}:${a}-${b}` }, 'es'))
  }
})

test('«¿Quién es Jesús?»: el color de cada parte existe y lleva letra blanca', () => {
  for (const { hue } of GOSPEL_STEPS) assert.equal(HUES[hue]?.ink, '#FFFFFF')
})
