import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isNewYearPreview } from '../src/lib/newYear.js'

test('la muestra de Año nuevo nunca aparece en producción', () => {
  const search = '?anio-nuevo'
  assert.equal(isNewYearPreview({ hostname: 'optimizacion-2026-12.leetubiblia.pages.dev', search }), true)
  assert.equal(isNewYearPreview({ hostname: 'leetubiblia.com', search }), false)
  assert.equal(isNewYearPreview({ hostname: 'www.leetubiblia.com', search }), false)
  assert.equal(isNewYearPreview({ hostname: 'localhost', search: '' }), false)
})
