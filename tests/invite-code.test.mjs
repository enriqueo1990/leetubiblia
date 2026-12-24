import test from 'node:test'
import assert from 'node:assert/strict'
import { codeCandidates, codeFromText } from '../src/lib/inviteCode.js'

const CASES = {
  'escrito a mano': 'abc23x',
  'a medio escribir no se toca': ['abc', 'ABC'],
  'enlace': 'https://leetubiblia.com/join?code=abc23x',
  'enlace con otros parámetros y texto': 'Sumate: https://leetubiblia.com/join?x=1&code=ABC23X#a gracias',
  'enlace con punto al final': 'Entrá acá: https://leetubiblia.com/join?code=ABC23X.',
  'enlace entre paréntesis': '(https://leetubiblia.com/join?code=ABC23X)',
  'enlace con un espacio codificado': 'https://leetubiblia.com/join?code=%20ABC23X',
  'enlace pegado a la palabra siguiente': 'https://leetubiblia.com/join?code=ABC23XSumate',
  'enlace con un % suelto': 'https://leetubiblia.com/join?code=ABC23X%',
  'el mismo enlace dos veces': 'https://a.com/join?code=ABC23X https://a.com/join?code=ABC23X',
  'punto al final': 'ABC23X.',
  'entre comillas': '«ABC23X»',
  'espacio en el medio': 'ABC 23X',
  'espacio duro y guion': '\u00a0ABC-23X',
  'carácter invisible adelante': '\u200eABC23X',
  'invisible en el medio': 'ABC\u200b23X',
  'mensaje sin enlace': '19:30 en Mitre 1250. El código es ABC23X',
  'mensaje con el código en minúsculas': 'Hola! el código del grupo es abc23x, te espero',
  'mensaje con código de solo letras': 'Nuestro código: KRTWXY. Sumate a los grupos',
  'mensaje con teléfono': 'Llamame al 155432 o usá ABC23X',
  'mensaje a los gritos': 'VENITE, EL CODIGO ES ABC23X',
}
for (const [name, value] of Object.entries(CASES)) {
  const [text, expected] = Array.isArray(value) ? value : [value, 'ABC23X']
  test(`código: ${name}`, () => {
    assert.equal(codeFromText(text), name.includes('solo letras') ? 'KRTWXY' : expected)
  })
}

test('los casos de QA (código de prueba, con O y 1)', () => {
  for (const s of ['https://x.com/join?code=BUENO1.', 'BUENO1.', 'BUE NO1', '\u200bBUENO1', 'https://x.com/join?code=%20BUENO1', '19:30 en Mitre 1250. El código es BUENO1']) {
    assert.equal(codeFromText(s), 'BUENO1', s)
  }
})

test('con más de un código no se adivina', () => {
  const two = 'Jóvenes: ABC23X. Matrimonios: KLM45P'
  assert.deepEqual(codeCandidates(two), ['ABC23X', 'KLM45P'])
  assert.equal(codeFromText(two), two.toUpperCase())
  assert.deepEqual(codeCandidates('https://a.com/join?code=ABC23X y https://a.com/join?code=KLM45P'), ['ABC23X', 'KLM45P'])
})

test('un mensaje sin código queda para corregir', () => {
  assert.deepEqual(codeCandidates('Hola, nos vemos en el grupo'), [])
  assert.equal(codeFromText('Hola, nos vemos'), 'HOLA, NOS VEMOS')
  assert.equal(codeFromText(''), '')
})
