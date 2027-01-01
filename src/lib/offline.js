import { deleteReflection, markRead, markReadSince, unmarkRead, unmarkReadSince, upsertReflection } from './db.js'
import { createNoteQueue } from './noteQueue.js'
import { createReadingQueue } from './readingQueue.js'
import { flushShelf, parkedCount } from './shelfQueue.js'
import { withSavedNote, withoutNote } from './journal.js'
import { readKept, writeKept } from './keptStore.js'
import { isPersonalDataClosed, within } from './personalData.js'

// Capa offline para la lectura (documento maestro Tarea 8): el marcado se encola
// y se sincroniza al recuperar conexión; el contenido de Hoy se cachea para
// renderizar sin red. Todo en localStorage, por usuario.

const queueKey = (userId) => `ltb.queue.${userId}`
const snapKey = (userId) => `ltb.reading.${userId}`
const behindKey = (userId) => `ltb.behindDismissed.${userId}`

export function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

// ---- Cola de marcado/desmarcado ----
function readQueue(userId) {
  try {
    return JSON.parse(localStorage.getItem(queueKey(userId)) || '[]')
  } catch {
    return []
  }
}
function writeQueue(userId, ops) {
  if (isPersonalDataClosed(userId)) return
  try {
    localStorage.setItem(queueKey(userId), JSON.stringify(ops))
  } catch {
    /* cuota llena o storage inaccesible: la cola en memoria sigue viva para este ciclo */
  }
}

// Una marca o desmarca al servidor. `since`: la lectura de un grupo (ver saveDayRead).
export function sendReading(userId, { type, planId, dayNumber, completedOn, since }) {
  if (type === 'mark') {
    return since ? markReadSince(userId, planId, dayNumber, completedOn, since) : markRead(userId, planId, dayNumber, completedOn)
  }
  return since ? unmarkReadSince(userId, planId, dayNumber, since) : unmarkRead(userId, planId, dayNumber)
}

const queue = createReadingQueue({
  read: readQueue,
  write: writeQueue,
  isOnline,
  send: sendReading,
})
// Encolar, descartar lo pendiente de un día y sincronizar: ver readingQueue.js.
export const enqueue = queue.enqueue
export const discardPending = queue.discard
// Las notas suben después de las marcas: la nota es de un día leído.
export async function flushQueue(userId) {
  const done = await queue.flush(userId)
  return (await notes.flush(userId)) && done
}

// ---- Notas del día escritas sin conexión (ver noteQueue.js) ----
const notesKey = (userId) => `ltb.notes.${userId}`
const notes = createNoteQueue({
  read: (userId) => {
    try {
      return JSON.parse(localStorage.getItem(notesKey(userId)) || '[]')
    } catch {
      return []
    }
  },
  write: (userId, list) => {
    if (isPersonalDataClosed(userId)) return
    localStorage.setItem(notesKey(userId), JSON.stringify(list))
  },
  isOnline,
  send: async (userId, n) => {
    await upsertReflection(userId, n.planId, n.dayNumber, n.body, n.cycle, n.createdAt)
    updateKeptNotes(userId, (rows) => withSavedNote(rows, n, getCachedReading(userId)))
  },
})
// La copia de «Tus notas» sigue a lo que se guarda desde cualquier pantalla.
function updateKeptNotes(userId, change) {
  const rows = readKept(userId, 'journal')
  if (rows) writeKept(userId, 'journal', change(rows))
}
const noteRow = (n) => ({ body: n.body, created_at: n.createdAt, pending: true })

// La nota que espera red, con la forma de una fila. null si no hay.
export function pendingNote(userId, planId, dayNumber, cycle = 0) {
  const n = notes.find(userId, { planId, dayNumber, cycle })
  return n && noteRow(n)
}

// Guarda la nota; sin red, en este teléfono. `current`: la que ya había, para que
// conserve su fecha. Lanza solo si no quedó en ningún lado.
export async function saveNote(userId, planId, dayNumber, body, cycle = 0, current = null) {
  const savedAt = new Date().toISOString()
  const note = { planId, dayNumber, cycle, body: body.trim(), savedAt, createdAt: current?.created_at ?? savedAt }
  try {
    const row = await upsertReflection(userId, planId, dayNumber, note.body, cycle, current?.pending ? note.createdAt : undefined)
    notes.discard(userId, note)
    updateKeptNotes(userId, (rows) => withSavedNote(rows, note, getCachedReading(userId)))
    return row
  } catch (error) {
    if (!error?.isNetworkError) throw error
    notes.put(userId, note)
    return noteRow(note)
  }
}

export const pendingNotes = (userId) => notes.list(userId)

export async function removeNote(userId, planId, dayNumber, cycle = 0) {
  await deleteReflection(userId, planId, dayNumber, cycle)
  notes.discard(userId, { planId, dayNumber, cycle })
  updateKeptNotes(userId, (rows) => withoutNote(rows, { planId, dayNumber, cycle }))
}

// Lo que todavía no subió, en orden: useReading lo aplica sobre lo que devuelve el
// servidor.
export function pendingOps(userId) {
  return readQueue(userId)
}

// Marcas que están viajando ahora. Todavía no están en la cola (entran si falla la
// red), pero cerrar sesión en ese momento también las puede perder.
const writing = new Set() // { userId, day, done }
export function trackWrite(userId, planId, dayNumber) {
  let end
  const write = { userId, day: `${planId}:${dayNumber}`, done: new Promise((resolve) => (end = resolve)) }
  writing.add(write)
  return () => {
    writing.delete(write)
    end()
  }
}
const writingOf = (userId) => [...writing].filter((w) => w.userId === userId)

// Antes de cerrar sesión: darle a lo pendiente la oportunidad de subir, sin quedarse
// esperando a una red que no contesta. Devuelve cuántas lecturas (también de la Biblioteca)
// y notas siguen sin guardar.
const SETTLE_MS = 4000
export async function settlePending(userId) {
  const writes = Promise.all(writingOf(userId).map((w) => w.done))
  await within(Promise.all([writes.then(() => flushQueue(userId)), flushShelf(userId)]), SETTLE_MS)
  const days = readQueue(userId).map((op) => `${op.planId}:${op.dayNumber}`)
  return new Set([...days, ...writingOf(userId).map((w) => w.day)]).size + notes.count(userId) + parkedCount(userId)
}

// ---- Snapshot del estado de lectura (para Hoy offline) ----
export function cacheReading(userId, snapshot) {
  if (isPersonalDataClosed(userId)) return
  try {
    localStorage.setItem(snapKey(userId), JSON.stringify(snapshot))
  } catch {
    /* cuota llena: no es crítico */
  }
}

export function getCachedReading(userId) {
  try {
    return JSON.parse(localStorage.getItem(snapKey(userId)) || 'null')
  } catch {
    return null
  }
}

// ---- Descarte del banner de atraso ----
// Guarda el nivel de atraso en el que el usuario descartó el aviso. El banner
// vuelve a aparecer solo si el atraso supera ese valor ("hasta atrasarse más").
// Se resetea a 0 cuando el usuario se pone al día.
export function getDismissedBehind(userId) {
  try {
    const v = Number(localStorage.getItem(behindKey(userId)))
    return Number.isFinite(v) && v > 0 ? v : 0
  } catch {
    return 0
  }
}

export function setDismissedBehind(userId, value) {
  if (isPersonalDataClosed(userId)) return
  try {
    if (value > 0) localStorage.setItem(behindKey(userId), String(value))
    else localStorage.removeItem(behindKey(userId))
  } catch {
    /* no crítico: el banner podría reaparecer, pero no rompe el flujo */
  }
}
