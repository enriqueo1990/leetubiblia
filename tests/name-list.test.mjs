import test from 'node:test'
import assert from 'node:assert/strict'
import { nameList } from '../src/lib/nameList.js'

const more = (n) => `${n} más`

test('nombres en una frase, sin cortar por uno solo', () => {
  assert.equal(nameList(['Marta'], 'es', more), 'Marta')
  assert.equal(nameList(['Marta', 'Julián'], 'es', more), 'Marta y Julián')
  assert.equal(nameList(['Marta', 'Julián', 'Lucía'], 'es', more), 'Marta, Julián y Lucía')
  assert.equal(nameList(['Marta', 'Julián', 'Lucía', 'Bruno', 'Carla'], 'es', more), 'Marta, Julián y 3 más')
})
