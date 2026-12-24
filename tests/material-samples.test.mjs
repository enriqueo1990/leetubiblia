import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { splitSentences } from '../src/lib/sentences.js'

const DIR = new URL('../src/data/materials/', import.meta.url)
const flat = (s) => s.replace(/\s+/g, ' ')

// La muestra de la vista previa: una frase entera, y tomada tal cual del material.
for (const file of fs.readdirSync(DIR)) {
  test(`muestra de ${file}`, () => {
    const data = JSON.parse(fs.readFileSync(new URL(file, DIR), 'utf8'))
    const questions = data.entries.flatMap((b) => b.questions)
    const sample = data.sample ?? splitSentences(questions[0].answer)[0].text.replace(/^\d+\.\s*/, '')
    assert.match(sample, /[.!?…][»”")]*$/, 'tiene que terminar la frase')
    assert.ok(sample.length >= 20, `muy corta: ${sample}`)
    const literal = questions.some((q) => flat(`${q.question} ${q.answer}`).includes(flat(sample)))
    assert.ok(literal, 'tiene que estar tal cual en el texto')
  })
}
