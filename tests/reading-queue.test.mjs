import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyPendingOps, createReadingQueue, isPermanentWriteError } from '../src/lib/readingQueue.js'

const mark = (dayNumber) => ({ type: 'mark', planId: 1, dayNumber, completedOn: '2026-12-22' })
const unmark = (dayNumber) => ({ ...mark(dayNumber), type: 'unmark' })

function setup(send = async () => {}) {
  let ops = []
  const sent = []
  const q = createReadingQueue({
    read: () => structuredClone(ops),
    write: (_u, next) => (ops = structuredClone(next)),
    isOnline: () => true,
    send: async (_u, op) => {
      sent.push(`${op.type}:${op.dayNumber}`)
      await send(op, q)
    },
  })
  return { q, sent, pending: () => ops.map((o) => `${o.type}:${o.dayNumber}`) }
}

test('marcar y desmarcar sin red se cancelan', () => {
  const { q, pending } = setup()
  q.enqueue('u', mark(1))
  q.enqueue('u', mark(1))
  assert.deepEqual(pending(), ['mark:1'])
  q.enqueue('u', unmark(1))
  assert.deepEqual(pending(), [])
})

test('lo que se marca durante el envío no se pierde', async () => {
  let added = false
  const { q, sent, pending } = setup(async (_op, queue) => {
    if (!added) {
      added = true
      queue.enqueue('u', mark(2))
    }
  })
  q.enqueue('u', mark(1))
  assert.equal(await q.flush('u'), true)
  assert.deepEqual(sent, ['mark:1', 'mark:2'])
  assert.deepEqual(pending(), [])
})

test('desmarcar mientras la marca viaja también se envía', async () => {
  const { q, sent, pending } = setup(async (op, queue) => {
    if (op.type === 'mark') queue.enqueue('u', unmark(1))
  })
  q.enqueue('u', mark(1))
  await q.flush('u')
  assert.deepEqual(sent, ['mark:1', 'unmark:1'])
  assert.deepEqual(pending(), [])
})

test('dos sincronizaciones a la vez envían una sola vez', async () => {
  const { q, sent } = setup(() => new Promise((r) => setTimeout(r, 5)))
  q.enqueue('u', mark(1))
  await Promise.all([q.flush('u'), q.flush('u')])
  assert.deepEqual(sent, ['mark:1'])
})

test('sesión vencida o base caída: la lectura queda guardada y siguen las demás', async () => {
  const { q, sent, pending } = setup(async (op) => {
    if (op.dayNumber === 1) throw Object.assign(new Error('JWT expired'), { code: 'PGRST301' })
  })
  q.enqueue('u', mark(1))
  q.enqueue('u', mark(2))
  assert.equal(await q.flush('u'), false)
  assert.deepEqual(sent, ['mark:1', 'mark:2'])
  assert.deepEqual(pending(), ['mark:1'])
})

test('sin red se corta; un dato que nunca va a entrar se descarta', async () => {
  const offline = setup(async () => {
    throw Object.assign(new Error('fetch failed'), { isNetworkError: true })
  })
  offline.q.enqueue('u', mark(1))
  offline.q.enqueue('u', mark(2))
  await offline.q.flush('u')
  assert.deepEqual(offline.sent, ['mark:1'])
  assert.deepEqual(offline.pending(), ['mark:1', 'mark:2'])

  const bad = setup(async () => {
    throw Object.assign(new Error('fk'), { code: '23503' })
  })
  bad.q.enqueue('u', mark(1))
  assert.equal(await bad.q.flush('u'), true)
  assert.deepEqual(bad.pending(), [])
  for (const code of ['PGRST301', '42501', '57014', '53300', undefined]) {
    assert.equal(isPermanentWriteError({ code }), false, code)
  }
})

test('una escritura directa reemplaza lo pendiente de ese día', () => {
  const { q, pending } = setup()
  q.enqueue('u', mark(1))
  q.enqueue('u', mark(2))
  q.discard('u', { planId: 1, dayNumber: 1 })
  assert.deepEqual(pending(), ['mark:2'])
})

test('lo pendiente se aplica sobre lo que devuelve el servidor', () => {
  const server = new Map([[1, '2026-12-20'], [2, '2026-12-21']])
  const apply = (...ops) => [...applyPendingOps(server, ops, 1)]
  assert.deepEqual(apply(), [...server])
  // Una marca que no subió se conserva; una desmarca que no subió no vuelve como leída.
  assert.deepEqual(apply(mark(3)), [...server, [3, '2026-12-22']])
  assert.deepEqual(apply(unmark(2)), [[1, '2026-12-20']])
  // Lo que el servidor ya tiene conserva su fecha.
  assert.deepEqual(apply(mark(1)), [...server])
  // Lo pendiente de otro plan no toca este.
  assert.deepEqual(apply({ ...mark(3), planId: 2 }, { ...unmark(1), planId: 2 }), [...server])
  assert.equal(server.size, 2)
})
