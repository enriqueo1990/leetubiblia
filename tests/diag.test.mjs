import test from 'node:test'
import assert from 'node:assert/strict'
import { isPermanentDiagError } from '../src/lib/diag.js'

test('isPermanentDiagError descarta rechazos 4xx, check constraints, RLS y errores PGRST', () => {
  assert.equal(isPermanentDiagError({ message: 'bad request' }, 400), true)
  assert.equal(isPermanentDiagError({ message: 'forbidden' }, 403), true)
  assert.equal(isPermanentDiagError({ code: '23514', message: 'check violation' }), true)
  assert.equal(isPermanentDiagError({ code: '42501', message: 'rls violation' }), true)
  assert.equal(isPermanentDiagError({ code: 'PGRST204', message: 'schema' }), true)
})

test('isPermanentDiagError conserva errores de red y 5xx para reintentar', () => {
  assert.equal(isPermanentDiagError({ message: 'Failed to fetch' }, undefined), false)
  assert.equal(isPermanentDiagError({ message: 'internal error' }, 500), false)
  assert.equal(isPermanentDiagError({ message: 'bad gateway' }, 502), false)
  assert.equal(isPermanentDiagError(null, undefined), false)
})
