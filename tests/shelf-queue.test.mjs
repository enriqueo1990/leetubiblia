import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { applyShelfOp, clearShelfQueue, expectedShelf, saveShelf, setShelfReader } from '../src/lib/shelfQueue.js'

// Servidor falso: cada escritura queda esperando hasta que la prueba la resuelve.
function server(list) {
  const s = { row: { theme: 'light', active_materials: list }, calls: [] }
  setShelfReader(async () => s.row.active_materials)
  s.update = (patch) =>
    new Promise((resolve, reject) => {
      s.calls.push({
        ok: () => resolve({ data: (s.row = { ...s.row, ...patch }), error: null }),
        fail: () => resolve({ data: null, error: new Error('red') }),
        crash: () => reject(new Error('corte')),
      })
    })
  return s
}
const tick = () => sleep(0)
const KEACH = { slug: 'keach', position: 5 }
const CREDOS = { slug: 'credos', position: 2 }
const mark = (slug, position) => ({ type: 'mark', slug, position, readOn: '2026-12-24' })
const undo = (of) => ({ type: 'undo', slug: of.slug, of })
const add = (slug) => ({ type: 'add', slug })
const remove = (slug) => ({ type: 'remove', slug })
const at = (list) => Object.fromEntries(list.map((m) => [m.slug, m.position]))

beforeEach(clearShelfQueue)

test('dos pantallas con el mismo perfil viejo no se pisan', async () => {
  const s = server([KEACH, CREDOS])
  const profile = s.row
  const a = saveShelf({ uid: 'u', profile, updateProfile: s.update, op: mark('keach', 6) })
  const b = saveShelf({ uid: 'u', profile, updateProfile: s.update, op: mark('credos', 3) })
  await tick()
  assert.equal(s.calls.length, 1) // la segunda espera: no puede terminar antes
  s.calls[0].ok()
  await a
  await tick()
  s.calls[1].ok()
  assert.equal((await b).ok, true)
  assert.deepEqual(at(s.row.active_materials), { keach: 6, credos: 3 })
})

test('un perfil viejo tampoco pisa un guardado ya terminado; uno recargado sí vale', async () => {
  const s = server([KEACH, CREDOS])
  const old = s.row
  const save = async (profile, op) => {
    const r = saveShelf({ uid: 'u', profile, updateProfile: s.update, op })
    await tick()
    s.calls.at(-1).ok()
    return r
  }
  await save(old, mark('keach', 6))
  await save(old, mark('credos', 3))
  assert.deepEqual(at(s.row.active_materials), { keach: 6, credos: 3 })
  s.row = { active_materials: [{ slug: 'keach', position: 20 }, CREDOS] } // otro dispositivo
  await save(s.row, mark('credos', 4))
  assert.deepEqual(at(s.row.active_materials), { keach: 20, credos: 4 })
})

for (const how of ['fail', 'crash']) {
  test(`un fallo (${how}) no arrastra lo ajeno ni frena lo que sigue`, async () => {
    const s = server([KEACH, CREDOS])
    const profile = s.row
    const save = (op) => saveShelf({ uid: 'u', profile, updateProfile: s.update, op })
    const a = save(mark('keach', 6))
    const b = save(mark('credos', 3))
    const c = save(add('belga'))
    await tick()
    s.calls[0].ok()
    await a
    await tick()
    s.calls[1][how]()
    const failed = await b
    assert.equal(failed.ok, false)
    assert.deepEqual(at(failed.list), { keach: 6, credos: 2 })
    await tick()
    s.calls[2].ok()
    assert.equal((await c).ok, true)
    assert.deepEqual(at(s.row.active_materials), { keach: 6, credos: 2, belga: 1 })
  })
}

test('si falla el primero, el segundo no lo escribe por su cuenta', async () => {
  const s = server([KEACH, CREDOS])
  const profile = s.row
  const a = saveShelf({ uid: 'u', profile, updateProfile: s.update, op: mark('keach', 6) })
  const b = saveShelf({ uid: 'u', profile, updateProfile: s.update, op: mark('credos', 3) })
  await tick()
  s.calls[0].fail()
  assert.equal((await a).ok, false)
  await tick()
  s.calls[1].ok()
  await b
  assert.deepEqual(at(s.row.active_materials), { keach: 5, credos: 3 })
})

test('marcar un libro que se quitó mientras tanto no lo revive', async () => {
  const s = server([KEACH, CREDOS])
  const profile = s.row
  const update = async (patch) => ({ data: (s.row = { ...s.row, ...patch }), error: null })
  saveShelf({ uid: 'u', profile, updateProfile: update, op: remove('keach') })
  await saveShelf({ uid: 'u', profile, updateProfile: update, op: mark('keach', 6) })
  assert.deepEqual(at(s.row.active_materials), { credos: 2 })
})

test('lo esperado incluye lo que está en curso, y lo deja de incluir si falla', async () => {
  const s = server([KEACH, CREDOS])
  const profile = s.row
  const a = saveShelf({ uid: 'u', profile, updateProfile: s.update, op: mark('keach', 6) })
  assert.deepEqual(at(expectedShelf('u', profile).active_materials), { keach: 6, credos: 2 })
  await tick()
  s.calls[0].fail()
  await a
  assert.deepEqual(at(expectedShelf('u', profile).active_materials), { keach: 5, credos: 2 })
})

test('al cerrar sesión, lo que esperaba turno no se escribe; cada usuario tiene su fila', async () => {
  const s = server([KEACH, CREDOS])
  const profile = s.row
  saveShelf({ uid: 'u', profile, updateProfile: s.update, op: mark('keach', 6) })
  const b = saveShelf({ uid: 'u', profile, updateProfile: s.update, op: mark('credos', 3) })
  await tick()
  clearShelfQueue()
  const other = server([{ slug: 'belga', position: 1 }]) // desde acá se lee esta fila
  const c = saveShelf({ uid: 'v', profile: other.row, updateProfile: other.update, op: mark('belga', 2) })
  await tick()
  other.calls[0].ok() // no espera a la cuenta anterior
  assert.equal((await c).ok, true)
  s.calls[0].ok()
  assert.equal((await b).ok, false)
  assert.equal(s.calls.length, 1)
  assert.deepEqual(at(other.row.active_materials), { belga: 2 })
})

// --- Dos dispositivos ---

// Un dispositivo con la lista de ayer; `s.row` es la del servidor.
function device(known, remote) {
  const s = server(remote)
  s.update = async (patch) => ({ data: (s.row = { ...s.row, ...patch }), error: null })
  const profile = { active_materials: known }
  s.save = (op) => saveShelf({ uid: 'u', profile, updateProfile: (p) => s.update(p), op })
  s.list = () => at(s.row.active_materials)
  return s
}
const K = (position, readOn) => (readOn ? { slug: 'keach', position, readOn } : { slug: 'keach', position })

test('marcar la 44 no hace retroceder a quien ya va por la 60', async () => {
  const s = device([K(44, '2026-12-22'), CREDOS], [K(60, '2026-12-23'), { slug: 'credos', position: 4 }])
  assert.equal((await s.save(mark('keach', 45))).ok, true)
  assert.deepEqual(s.row.active_materials, [K(60, '2026-12-24'), { slug: 'credos', position: 4 }])
})

test('deshacer esa marca no se lleva lo avanzado en el otro', async () => {
  const s = device([K(44)], [K(60, '2026-12-23')])
  const m = mark('keach', 45)
  const saved = await s.save(m)
  // El lector adopta la 60 y sabe qué había antes de la marca.
  assert.deepEqual([saved.list, saved.had], [[K(60, '2026-12-24')], K(60, '2026-12-23')])
  await s.save(undo(m))
  assert.deepEqual(s.row.active_materials, [K(60, '2026-12-23')]) // y hoy vuelve a quedar pendiente
})

test('si el otro avanzó después de la marca, deshacer no toca nada', async () => {
  const s = device([K(44)], [K(44)])
  const m = mark('keach', 45)
  await s.save(m)
  s.row = { active_materials: [K(47, '2026-12-24')] }
  assert.deepEqual((await s.save(undo(m))).list, [K(47, '2026-12-24')])
})

test('deshacer una marca que no se guardó no deshace la anterior', async () => {
  const s = device([K(44)], [K(44)])
  await s.save(mark('keach', 45))
  const failed = mark('keach', 46)
  const update = s.update
  s.update = async () => ({ data: null, error: new Error('red') })
  assert.equal((await s.save(failed)).ok, false)
  s.update = update
  await s.save(undo(failed))
  assert.deepEqual(s.list(), { keach: 45 })
})

test('si deshacer falla, se puede volver a intentar', async () => {
  const s = device([K(44)], [K(44)])
  const m = mark('keach', 45)
  await s.save(m)
  const update = s.update
  s.update = async () => ({ data: null, error: new Error('red') })
  assert.deepEqual((await s.save(undo(m))).list, [K(45, '2026-12-24')])
  s.update = update
  await s.save(undo(m))
  assert.deepEqual(s.list(), { keach: 44 })
})

test('deshacer una marca propia sí retrocede, con su fecha', async () => {
  const s = device([K(44, '2026-12-22')], [K(44, '2026-12-22'), CREDOS])
  const m = mark('keach', 45)
  await s.save(m)
  assert.deepEqual(s.list(), { keach: 45, credos: 2 })
  await s.save(undo(m))
  assert.deepEqual(s.row.active_materials, [K(44, '2026-12-22'), CREDOS])
})

test('volver a empezar va al 1 desde cualquier lado', async () => {
  for (const known of [2, 115]) {
    clearShelfQueue()
    const s = device([K(known)], [K(115, '2026-12-23')])
    await s.save({ type: 'restart', slug: 'keach' })
    assert.deepEqual(s.row.active_materials, [K(1)])
  }
})

test('no revive un libro quitado en el otro, ni pierde uno agregado', async () => {
  const s = device([K(44), CREDOS], [CREDOS, { slug: 'belga', position: 7 }])
  await s.save(mark('keach', 45))
  assert.deepEqual(s.list(), { credos: 2, belga: 7 })
  await s.save(remove('credos'))
  assert.deepEqual(s.list(), { belga: 7 })
})

test('agregar uno que ya estaba en el otro conserva su avance', async () => {
  const s = device([], [K(30)])
  await s.save(add('keach'))
  assert.deepEqual(s.list(), { keach: 30 })
})

test('por fecha: marcar y desmarcar hoy no tocan la posición', () => {
  const d = (readOn) => [{ slug: 'spurgeon-matutinas', position: 1, ...(readOn && { readOn }) }]
  const slug = 'spurgeon-matutinas'
  assert.deepEqual(applyShelfOp({ type: 'mark', slug, position: 1, readOn: '2026-12-24' }, d('2026-12-23')), d('2026-12-24'))
  assert.deepEqual(applyShelfOp({ type: 'unmark', slug, readOn: '2026-12-23' }, d('2026-12-24')), d('2026-12-23'))
  assert.deepEqual(applyShelfOp({ type: 'unmark', slug, readOn: null }, d('2026-12-24')), d())
})

test('si no se puede leer el servidor, no se escribe; el siguiente sí', async () => {
  const s = device([K(44)], [K(44)])
  setShelfReader(async () => {
    throw new Error('sin red')
  })
  const r = await s.save(mark('keach', 45))
  assert.deepEqual([r.ok, at(r.list), s.list()], [false, { keach: 44 }, { keach: 44 }])
  setShelfReader(async () => s.row.active_materials)
  assert.equal((await s.save(mark('keach', 45))).ok, true)
  assert.deepEqual(s.list(), { keach: 45 })
})

test('dos marcas y un deshacer seguidos, sin esperar', async () => {
  const s = device([K(44)], [K(44)])
  const second = mark('keach', 46)
  s.save(mark('keach', 45))
  s.save(second)
  await s.save(undo(second))
  assert.deepEqual(s.row.active_materials, [K(45, '2026-12-24')])
})

// --- Límite de tiempo y escritura condicionada ---

// Como la base: la escritura entra solo si la lista sigue siendo la que se leyó.
// `land` la hace llegar cuando la prueba quiera; `hang` son las que no responden.
function strictServer(list, { hang = 0, hangRead = 0 } = {}) {
  const s = { row: { active_materials: list }, late: [], tries: 0 }
  setShelfReader(() => (hangRead-- > 0 ? new Promise(() => {}) : Promise.resolve(s.row.active_materials)))
  const profile = s.row
  const update = (patch, { ifShelf }) => {
    s.tries++
    const land = () => {
      if (JSON.stringify(ifShelf) !== JSON.stringify(s.row.active_materials)) return { data: null, error: null }
      return { data: (s.row = { ...s.row, ...patch }), error: null }
    }
    if (hang-- > 0) {
      s.late.push(land)
      return new Promise(() => {})
    }
    return Promise.resolve(land())
  }
  s.save = (op) => saveShelf({ uid: 'u', profile, updateProfile: update, op, limitMs: 20 })
  return s
}

test('una lectura que no responde falla sola y no frena a la siguiente', async () => {
  const s = strictServer([KEACH, CREDOS], { hangRead: 1 })
  const a = s.save(mark('keach', 6))
  const b = s.save(mark('credos', 3))
  assert.deepEqual([(await a).ok, at((await a).list)], [false, { keach: 5, credos: 2 }])
  assert.equal((await b).ok, true)
  assert.deepEqual(at(s.row.active_materials), { keach: 5, credos: 3 })
})

test('una escritura que llega después del límite no pisa un cambio posterior', async () => {
  const s = strictServer([KEACH, CREDOS], { hang: 1 })
  assert.equal((await s.save(mark('keach', 6))).ok, false)
  await s.save({ type: 'remove', slug: 'credos' })
  s.late[0]()
  assert.deepEqual(at(s.row.active_materials), { keach: 5 })
})

test('si la abandonada sí entró, reintentar no la duplica y Deshacer vuelve al principio', async () => {
  const s = strictServer([KEACH], { hang: 1 })
  await s.save(mark('keach', 6))
  s.late[0]()
  const again = mark('keach', 6)
  const r = await s.save(again)
  assert.deepEqual([r.ok, r.had, at(r.list)], [true, KEACH, { keach: 6 }])
  await s.save(undo(again))
  assert.deepEqual(s.row.active_materials, [KEACH])
})

test('una lectura que responde después del límite no escribe', async () => {
  const s = strictServer([KEACH])
  let answer
  setShelfReader(() => new Promise((r) => (answer = r)))
  assert.equal((await s.save(mark('keach', 6))).ok, false)
  answer([KEACH])
  await tick()
  assert.equal(s.tries, 0)
})

test('si otro dispositivo escribe entre la lectura y la escritura, se rehace', async () => {
  const s = strictServer([KEACH])
  let first = true
  setShelfReader(async () => {
    const list = s.row.active_materials
    if (first) s.row = { active_materials: [{ slug: 'keach', position: 60 }, CREDOS] }
    first = false
    return list
  })
  assert.equal((await s.save(mark('keach', 6))).ok, true)
  assert.deepEqual([at(s.row.active_materials), s.tries], [{ keach: 60, credos: 2 }, 2])
})
