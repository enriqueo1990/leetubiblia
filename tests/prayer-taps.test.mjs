import test from 'node:test'
import assert from 'node:assert/strict'
import { DOUBLE_TAP_MS, beginTap, keepMyTaps, tapBlocked, tapClock, withMyPrayer } from '../src/lib/prayerTaps.js'

const me = { user_id: 'yo', display_name: 'Vos' }
const other = { user_id: 'ana' }
const room = (id) => ({ id, intercessors: [other], intercessor_count: 1 })

test('una lista pedida antes del toque no lo pisa; una pedida después de guardar manda', () => {
  const before = tapClock()
  const end = beginTap('yo', 1, true)
  const during = tapClock()
  assert.equal(keepMyTaps([room(1)], me, before)[0].intercessor_count, 2) // guardándose
  end(true)
  assert.equal(keepMyTaps([room(1)], me, before)[0].i_intercede, true)
  assert.equal(keepMyTaps([room(1)], me, during)[0].i_intercede, true)
  const fresh = room(1)
  assert.equal(keepMyTaps([fresh], me, tapClock())[0], fresh) // lo saqué desde otro aparato
})

test('si no se guardó, vale lo que dice el servidor', () => {
  const before = tapClock()
  beginTap('yo', 2, true)(false)
  const p = room(2)
  assert.equal(keepMyTaps([p], me, before)[0], p)
  assert.equal(tapBlocked('yo', 2), false) // se puede reintentar enseguida
})

test('el bloqueo es por pedido y dura lo de un doble toque', () => {
  const end = beginTap('yo', 3, true, 1000)
  assert.equal(tapBlocked('yo', 3, 9000), true) // todavía guardando
  end(true)
  assert.equal(tapBlocked('yo', 3, 1300), true)
  assert.equal(tapBlocked('yo', 3, 1000 + DOUBLE_TAP_MS), false)
  assert.equal(tapBlocked('yo', 4, 1300), false)
  assert.equal(tapBlocked('otra', 3, 1300), false)
})

test('sumar o sacar mi oración no cuenta dos veces', () => {
  const plus = withMyPrayer(room(5), me, true)
  assert.deepEqual(plus.intercessors, [other, me])
  assert.equal(withMyPrayer(plus, me, true), plus)
  assert.deepEqual(withMyPrayer(plus, me, false).intercessors, [other])
  assert.equal(withMyPrayer({ id: 6, i_intercede: true, intercessor_count: 3 }, me, false).intercessor_count, 2)
})
