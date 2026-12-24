// Fila de guardados del estante (profiles.active_materials), una por usuario.
//
// La lista se escribe ENTERA en el perfil, así que dos escrituras se pueden pisar:
//  - Dos pantallas de este dispositivo (marcar en un libro, volver a Hoy y marcar
//    en otro, con señal lenta). Por eso la fila vive en el módulo: de a uno.
//  - Dos dispositivos. La lista que este conoce puede ser de ayer: antes de cada
//    cambio se lee la del servidor y el cambio se aplica sobre ESA, y se escribe
//    solo si sigue igual (`ifShelf`). Si cambió en el medio, se lee de nuevo.
// Un guardado que falla (también si falla la lectura: no se escribe a ciegas) no
// cambia nada ni frena a los que siguen.
//
// Sin respuesta en SAVE_LIMIT_MS, el guardado cuenta como fallido y la fila sigue.
// La escritura abandonada puede llegar igual al servidor, más tarde: como también
// lleva `ifShelf`, si después hubo otro cambio no encuentra su lista y no pisa nada.
//
// Quien llama dice QUÉ quiso hacer (`op`), no la lista que quiere dejar; qué gana
// cuando el otro dispositivo también cambió depende de eso:
//  - mark: nunca retrocede. Queda la posición más avanzada y la fecha más nueva.
//  - undo: devuelve lo que había en el servidor antes de ESA marca (`of`), y solo
//    si sigue como ella lo dejó; si en otro lado ya avanzaron, no se toca.
//  - unmark: por fecha, el día vuelve a quedar pendiente. La posición no cuenta.
//  - restart: vuelve al 1 siempre; es lo que se pidió.
//  - add: uno que ya estaba conserva su avance.
//  - remove: lo quita. Ninguna otra operación revive uno quitado en otro lado.

import { withMaterialActivated, withMaterialDeactivated } from './materials.js'

// Lectura y escritura juntas. Más que una señal lenta, menos que la paciencia.
const SAVE_LIMIT_MS = 10000
const MAX_TRIES = 3

const shelves = new Map() // uid → { base, seen, pending, unsure, tail }

// Cada marca ya guardada → { had, wrote }: lo que había en el servidor y lo que
// quedó. Con esto «Deshacer» sabe qué devolver.
const marks = new WeakMap()

// Cómo leer la lista del servidor. Lo registra auth.jsx, para que este módulo no
// dependa de Supabase y se pueda probar: async (uid, signal) => lista (lanza si falla).
let readShelf = null
export function setShelfReader(fn) {
  readShelf = fn
}

const FAILED = (list) => ({ ok: false, list })
const listOf = (base) => (Array.isArray(base?.active_materials) ? base.active_materials : [])
const withList = (base, list) => ({ ...base, active_materials: list })
const find = (list, slug) => list.find((m) => m.slug === slug)

function place(item, position, readOn) {
  const { readOn: _prev, ...rest } = item
  return readOn ? { ...rest, position, readOn } : { ...rest, position }
}

const same = (a, b) => a.position === b.position && a.readOn === b.readOn

function applyToItem(op, item) {
  switch (op.type) {
    case 'mark': {
      const readOn = (item.readOn ?? '') > op.readOn ? item.readOn : op.readOn
      return place(item, Math.max(item.position, op.position), readOn)
    }
    case 'undo': {
      const mark = marks.get(op.of) // sin registro, la marca no llegó a guardarse
      return mark && same(item, mark.wrote) ? mark.had : item
    }
    case 'unmark':
      return place(item, item.position, op.readOn)
    case 'restart':
      return place(item, 1, null)
    default:
      return item
  }
}

// La lista del servidor con la operación aplicada. Pura.
export function applyShelfOp(op, list) {
  if (op.type === 'add') return withMaterialActivated({ active_materials: list }, op.slug)
  if (op.type === 'remove') return withMaterialDeactivated({ active_materials: list }, op.slug)
  return list.map((m) => (m.slug === op.slug ? applyToItem(op, m) : m))
}

// `base`: lo último que se sabe del servidor; es a lo que se vuelve si algo falla.
// Un perfil no visto (recargado) la reemplaza; uno ya visto quedó viejo aunque una
// pantalla todavía lo tenga, y con guardados en curso no se toma ninguno.
function shelfOf(uid, profile) {
  let shelf = shelves.get(uid)
  if (!shelf) {
    shelf = { base: null, seen: new WeakSet(), pending: [], unsure: new Map(), tail: Promise.resolve() }
    shelves.set(uid, shelf)
  }
  if (profile && !shelf.pending.length && !shelf.seen.has(profile)) {
    shelf.seen.add(profile)
    shelf.base = profile
  }
  return shelf
}

// Encola una operación: { type, slug, ... } (mark: position y readOn; undo: of, el
// mismo objeto de la marca; unmark: readOn). Devuelve { ok, list, had }: la última
// lista del servidor —si falló, es a la que hay que volver; si salió bien, puede ir
// más adelante de lo pedido— y cómo estaba ese libro antes. No lanza nunca.
export function saveShelf({ uid, profile, updateProfile, op, limitMs = SAVE_LIMIT_MS }) {
  if (!uid) return Promise.resolve(FAILED(listOf(profile)))
  const shelf = shelfOf(uid, profile)
  shelf.pending.push(op)
  const run = shelf.tail.then(async () => {
    // El reloj arranca con su turno, no mientras espera a los de adelante.
    const controller = new AbortController()
    let timer
    const limit = new Promise((resolve) => {
      timer = setTimeout(() => {
        controller.abort()
        resolve(null)
      }, limitMs)
    })
    try {
      const work = attempt({ uid, shelf, updateProfile, op, signal: controller.signal })
      return (await Promise.race([work.catch(() => null), limit])) ?? FAILED(listOf(shelf.base))
    } finally {
      clearTimeout(timer)
      shelf.pending.splice(shelf.pending.indexOf(op), 1)
    }
  })
  shelf.tail = run
  return run
}

// Leer, aplicar y escribir. null = no se guardó.
async function attempt({ uid, shelf, updateProfile, op, signal }) {
  // Se cerró la sesión, o se pasó el límite: ya no hay que tocar nada.
  const stop = () => shelves.get(uid) !== shelf || signal.aborted
  for (let i = 0; i < MAX_TRIES; i++) {
    if (stop() || !readShelf) return null
    const raw = await readShelf(uid, signal)
    if (stop()) return null
    const remote = Array.isArray(raw) ? raw : []
    shelf.base = withList(shelf.base, remote)
    const list = applyShelfOp(op, remote)
    // Una marca anterior que quedó sin respuesta pudo haberse guardado: si es así,
    // lo que había «antes» es lo de antes de aquella, para que Deshacer sirva.
    const found = find(remote, op.slug)
    const late = shelf.unsure.get(op.slug)
    const had = (late && found && same(late.wrote, found) ? late.had : found) ?? null
    const wrote = find(list, op.slug)
    if (op.type === 'mark' && had && wrote) shelf.unsure.set(op.slug, { had, wrote })
    const { data, error } = await updateProfile({ active_materials: list }, { ifShelf: remote, signal })
    if (stop() || error) return null
    if (!data) continue // cambió entre la lectura y la escritura
    shelf.unsure.delete(op.slug)
    shelf.seen.add(data)
    shelf.base = data
    if (op.type === 'mark' && had && wrote) marks.set(op, { had, wrote })
    return { ok: true, list: listOf(data), had }
  }
  return null
}

// El estante como va a quedar cuando terminen los guardados en curso, para no
// ofrecer una lectura que se acaba de marcar en otra pantalla.
export function expectedShelf(uid, profile) {
  if (!uid) return profile
  const shelf = shelfOf(uid, profile)
  return withList(shelf.base, shelf.pending.reduce((list, op) => applyShelfOp(op, list), listOf(shelf.base)))
}

// Al cerrar sesión: lo que esperaba turno ya no se escribe.
export function clearShelfQueue() {
  shelves.clear()
}
