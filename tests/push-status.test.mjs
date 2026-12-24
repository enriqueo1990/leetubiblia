import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// push.js usa import.meta.env y el cliente de Supabase, que Node no resuelve: se
// carga su código con una clave de prueba y un cliente falso que anota lo guardado.
const saves = []
let saveFails = false
globalThis.__supabase = {
  from: (table) => ({
    upsert: async () => {
      saves.push(table)
      return { error: saveFails ? new Error('red') : null }
    },
    update: () => ({ eq: async () => ({ error: null }) }),
  }),
}
let source = readFileSync(new URL('../src/lib/push.js', import.meta.url), 'utf8')
for (const [from, to] of [
  ["import { supabase } from './supabase.js'", 'const supabase = globalThis.__supabase'],
  ['import.meta.env.VITE_VAPID_PUBLIC_KEY', "'AAAA'"],
]) {
  assert.ok(source.includes(from), `push.js ya no tiene: ${from}`)
  source = source.replace(from, to)
}
const push = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
let device

beforeEach(() => {
  saves.length = 0
  saveFails = false
  device = { sub: null, asked: 0 }
  const sub = { toJSON: () => ({ endpoint: 'e', keys: {} }) }
  const pushManager = {
    getSubscription: async () => device.sub,
    subscribe: async () => (device.sub = sub),
  }
  const doc = new EventTarget()
  doc.visibilityState = 'visible'
  const win = new EventTarget()
  Object.assign(win, { PushManager: class {}, Notification: {}, atob })
  define('document', doc)
  define('window', win)
  define('navigator', { userAgent: 'x', serviceWorker: { ready: Promise.resolve({ pushManager }) } })
  define('Notification', { permission: 'default', requestPermission: async () => { device.asked += 1; return Notification.permission } })
})

test('pushStatus dice qué puede este dispositivo, sin pedir permiso', () => {
  assert.equal(push.pushStatus(), 'default')
  Notification.permission = 'denied'
  assert.equal(push.pushStatus(), 'denied')
  Notification.permission = 'granted'
  assert.equal(push.pushStatus(), 'granted')
  delete window.PushManager
  assert.equal(push.pushStatus(), 'unsupported')
  assert.equal(device.asked, 0)
})

test('al volver a la app se vuelve a mirar el permiso; al salir de la pantalla, no', () => {
  const seen = []
  const stop = push.watchPushStatus((s) => seen.push(s))
  Notification.permission = 'granted'
  document.visibilityState = 'hidden'
  document.dispatchEvent(new Event('visibilitychange'))
  assert.deepEqual(seen, [])
  document.visibilityState = 'visible'
  document.dispatchEvent(new Event('visibilitychange'))
  assert.deepEqual(seen, ['granted'])
  stop()
  window.dispatchEvent(new Event('focus'))
  assert.deepEqual(seen, ['granted'])
})

test('sin permiso no se suscribe ni se guarda nada', async () => {
  assert.equal(await push.repairSubscription('u'), false)
  assert.equal(device.sub, null)
  assert.equal(saves.length, 0)
})

test('con permiso y sin suscripción se crea una vez; si ya está, no se escribe', async () => {
  Notification.permission = 'granted'
  assert.equal(await push.repairSubscription('u'), true)
  assert.deepEqual(saves, ['push_subscriptions'])
  assert.equal(await push.repairSubscription('u'), true)
  assert.equal(saves.length, 1)
})

test('suscripto en el navegador pero sin guardar: no se da por resuelto', async () => {
  Notification.permission = 'granted'
  saveFails = true
  assert.deepEqual(await push.subscribeToPush('u'), { ok: false, reason: 'error' })
  assert.equal(await push.repairSubscription('u'), false)
  saveFails = false
  assert.equal(await push.repairSubscription('u'), true)
})
