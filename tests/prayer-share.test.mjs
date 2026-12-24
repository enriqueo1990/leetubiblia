import test from 'node:test'
import assert from 'node:assert/strict'
import { shareGroupName } from '../src/lib/prayerShare.js'

const groups = [{ id: 5, name: 'Jóvenes' }, { id: 6, name: 'Matrimonios' }]
const prayer = { shared_group_id: 5, group: { id: 5, name: 'Jóvenes' } }

test('al pasar de un grupo a otro nombra al que se va a guardar', () => {
  assert.equal(shareGroupName({ groupId: 6, groups, prayer }), 'Matrimonios')
})
test('sin la lista de grupos, el nombre del pedido solo vale para su propio grupo', () => {
  assert.equal(shareGroupName({ groupId: 5, groups: null, prayer }), 'Jóvenes')
  assert.equal(shareGroupName({ groupId: 6, groups: [], prayer }), null)
})
test('pedido nuevo, y sin grupo elegido', () => {
  assert.equal(shareGroupName({ groupId: 5, groups }), 'Jóvenes')
  assert.equal(shareGroupName({ groupId: null, groups, prayer }), null)
})
