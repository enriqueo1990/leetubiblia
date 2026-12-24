import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { BOOKS } from '../src/i18n/books.js'
import { TRACKING, titleEm } from '../src/lib/titleWidth.js'

// Ancho real de cada nombre en Newsreader 500 (em, sin letter-spacing), medido en
// Chrome: es la vara contra la que se compara la estimación.
const REAL = JSON.parse(readFileSync(new URL('./fixtures/title-widths.json', import.meta.url), 'utf8'))
const real = (text) => REAL[text] + TRACKING * text.length

// Los números de .text-hero salen del CSS: si alguien lo cambia, la prueba se entera.
const css = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8')
const rule = css.match(/\.text-hero \{[^}]+\}/)[0]
const [, minRem, vw, maxRem] = rule.match(/font-size: min\(clamp\(([\d.]+)rem, ([\d.]+)vw, ([\d.]+)rem\), calc\(var\(--hero-room\) \/ var\(--hero-em, 6\)\)\)/).map(Number)
const [, column, gutterRem] = rule.match(/--hero-room: calc\(min\(100vw, (\d+)px\) - ([\d.]+)rem\)/).map(Number)

const room = (width, rem) => Math.min(width, column) - gutterRem * rem
const size = (em, width, rem) =>
  Math.min(Math.max(minRem * rem, Math.min((width * vw) / 100, maxRem * rem)), room(width, rem) / em)

const names = [...new Set(Object.values(BOOKS).flatMap((b) => [b.es, b.en, b.pt]))]

test('los 66 libros en los tres idiomas entran en cualquier celular, también con la letra al 125 %', () => {
  for (const name of names) {
    assert.ok(REAL[name], `falta medir «${name}»`)
    for (const width of [320, 360, 375, 390, 412, 430, 768]) {
      for (const rem of [16, 18, 20]) {
        const text = size(titleEm(name), width, rem) * real(name)
        assert.ok(text <= room(width, rem), `«${name}» mide ${text.toFixed(0)} de ${room(width, rem)} a ${width} px`)
      }
    }
  }
})

test('el letter-spacing de la cuenta es el del CSS', () => {
  assert.equal(Number(rule.match(/letter-spacing: ([-\d.]+)em/)[1]), TRACKING)
})

test('los cortos siguen en el tamaño máximo', () => {
  for (const name of ['Job', 'Jó', 'Rut', 'Joel', 'Juan', 'Tito']) {
    assert.equal(size(titleEm(name), 375, 16), 90, name)
  }
})

test('con el capítulo, el título va en un renglón; si es muy largo, el capítulo baja', () => {
  assert.ok(titleEm('Génesis', '8') > titleEm('Génesis'))
  assert.ok(titleEm('1 Tesalonicenses', '5') > titleEm('1 Tesalonicenses'))
  assert.equal(titleEm('1 Tesalonicenses', '5:12-28'), titleEm('1 Tesalonicenses'))
})

test('una letra desconocida no achica la cuenta', () => {
  assert.ok(titleEm('Ω') > titleEm('n'))
})
