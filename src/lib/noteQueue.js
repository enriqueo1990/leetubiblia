// Notas del día escritas sin conexión: quedan en este teléfono y se suben solas al
// volver la red. Puro (almacenamiento y escritura inyectados) para probarlo con
// node:test; offline.js lo conecta.
//
// De cada nota se guarda solo la última versión: lo que se sube es lo último escrito.
// Una nota no se pierde en silencio: solo se descarta lo que el servidor nunca va a
// aceptar (readingQueue.js, isPermanentWriteError).
import { isPermanentWriteError } from './readingQueue.js'

const keyOf = (n) => `${n.planId}:${n.dayNumber}:${n.cycle ?? 0}`

export function createNoteQueue({ read, write, send, isOnline }) {
  const flushing = new Map() // userId → promesa del envío en curso

  const find = (userId, note) => read(userId).find((n) => keyOf(n) === keyOf(note)) ?? null
  const put = (userId, note) => write(userId, [...read(userId).filter((n) => keyOf(n) !== keyOf(note)), note])
  const discard = (userId, note) => {
    if (find(userId, note)) write(userId, read(userId).filter((n) => keyOf(n) !== keyOf(note)))
  }

  async function run(userId) {
    for (const note of read(userId)) {
      const settle = () => {
        // Si mientras subía se volvió a escribir, lo nuevo sigue pendiente.
        if (find(userId, note)?.savedAt === note.savedAt) discard(userId, note)
      }
      try {
        await send(userId, note)
        settle()
      } catch (error) {
        if (error?.isNetworkError) return false
        if (isPermanentWriteError(error)) settle()
      }
    }
    return read(userId).length === 0
  }

  // true si no quedó nada pendiente.
  function flush(userId) {
    if (!isOnline()) return Promise.resolve(read(userId).length === 0)
    if (!flushing.has(userId)) flushing.set(userId, run(userId).finally(() => flushing.delete(userId)))
    return flushing.get(userId)
  }

  return { find, put, discard, flush, count: (userId) => read(userId).length, list: read }
}
