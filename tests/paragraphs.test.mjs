import test from 'node:test'
import assert from 'node:assert/strict'
import { paragraphs } from '../src/lib/paragraphs.js'

test('párrafos separados por línea en blanco', () => {
  assert.deepEqual(paragraphs('Uno.\n\nDos.\n \nTres.'), ['Uno.', 'Dos.', 'Tres.'])
})
