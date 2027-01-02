import test from 'node:test'
import assert from 'node:assert/strict'
import { activeTab } from '../src/lib/activeTab.js'

// Los mismos datos que nav.js, que no se puede importar acá (trae los íconos en JSX).
const ITEMS = [
  { to: '/', match: ['/hoy'], matchMobile: ['/ajustes'] },
  { to: '/lecturas', match: ['/planes', '/materiales', '/progreso', '/recorrido'] },
  { to: '/oracion' },
  { to: '/grupos', match: ['/join'] },
]
const from = (to, back) => ({ from: { to, label: 'x', back } })
const tab = (pathname, state = null, mobile = true) => activeTab(ITEMS, { pathname, state }, { mobile })

test('sin origen, la sección de la dirección', () => {
  assert.equal(tab('/'), '/')
  assert.equal(tab('/planes'), '/lecturas')
  assert.equal(tab('/materiales/heidelberg'), '/lecturas')
  assert.equal(tab('/progreso'), '/lecturas')
  assert.equal(tab('/grupos/3/ajustes'), '/grupos')
  assert.equal(tab('/cualquiera'), null)
})

test('lo que se abre desde una pestaña queda en ella', () => {
  assert.equal(tab('/materiales/heidelberg', from('/')), '/')
  assert.equal(tab('/planes/3', from('/grupos/1')), '/grupos')
  assert.equal(tab('/planes/3', from('/planes', { to: '/' })), '/')
  assert.equal(tab('/planes/3', from('/planes', { to: '/lecturas' })), '/lecturas')
  assert.equal(tab('/planes/3', from('/progreso?vista=camino')), '/lecturas')
  // Una pestaña es siempre ella misma, venga de donde venga.
  assert.equal(tab('/oracion', from('/')), '/oracion')
})

test('Ajustes cuelga de Hoy solo en el teléfono', () => {
  assert.equal(tab('/ajustes/avisos'), '/')
  assert.equal(tab('/ajustes', from('/'), false), null)
  assert.equal(tab('/progreso', from('/ajustes/lectura'), false), '/lecturas')
})
