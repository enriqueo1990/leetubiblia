import test from 'node:test'
import assert from 'node:assert/strict'
import { navKind } from '../src/lib/navKind.js'

const at = (path, state = null, idx = null) => ({ path, state, idx })
const kind = (from, to, more) => navKind({ from: typeof from === 'string' ? at(from) : from, to: typeof to === 'string' ? at(to) : to, ...more })

test('entre pestañas se cruzan, también al tocar una desde adentro', () => {
  assert.equal(kind('/', '/oracion'), 'tab')
  assert.equal(kind('/planes/3', '/', { viaTab: true }), 'tab')
  assert.equal(kind('/grupos', '/lecturas', { pop: true }), 'tab')
  assert.equal(kind('/', '/lecturas'), 'tab')
})

test('entrar y volver', () => {
  assert.equal(kind('/', '/planes/3'), 'push')
  assert.equal(kind('/lecturas', '/progreso'), 'push')
  assert.equal(kind('/progreso', '/lecturas'), 'pop')
  assert.equal(kind('/planes', '/planes/3'), 'push')
  assert.equal(kind('/planes', '/lecturas'), 'pop')
  assert.equal(kind('/lecturas', '/materiales'), 'push')
  assert.equal(kind('/materiales', '/materiales/heidelberg'), 'push')
  assert.equal(kind('/materiales/heidelberg', '/materiales'), 'pop')
  assert.equal(kind('/materiales', '/lecturas'), 'pop')
  assert.equal(kind('/grupos/1', '/grupos/1/ajustes'), 'push')
  assert.equal(kind('/oracion/8', '/oracion'), 'pop')
  assert.equal(kind('/ajustes/avisos', '/ajustes'), 'pop')
})

test('la miga vuelve a donde dice, aunque esté más adentro', () => {
  assert.equal(kind(at('/planes/3', { from: { to: '/grupos/1' } }), '/grupos/1'), 'pop')
})

test('atrás y adelante siguen el historial', () => {
  assert.equal(kind(at('/grupos/1', null, 4), at('/planes/3', null, 3), { pop: true }), 'pop')
  assert.equal(kind(at('/planes/3', null, 3), at('/grupos/1', null, 4), { pop: true }), 'push')
})

test('orar es otro clima, y un ancla no mueve nada', () => {
  assert.equal(kind('/oracion', '/orar'), 'focus')
  assert.equal(kind('/orar', '/grupos/1'), 'focus')
  assert.equal(kind('/lecturas', '/lecturas'), 'none')
})
