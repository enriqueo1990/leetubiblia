// Lecturas que no son la del plan principal (esa la lleva useReading): la de los grupos
// y la del segundo plan. Se ven y se marcan sin señal; lo marcado espera en la misma
// cola que la lectura principal (offline.js).
import { fetchGroupReadings, fetchSecondReading, markRead, todayLocalISO, unmarkRead } from './db.js'
import { discardPending, enqueue, flushQueue, isOnline, pendingOps, trackWrite } from './offline.js'
import { groupReadingsFrom, secondReadingFrom, withMark } from './keptReadings.js'
import { isPersonalDataClosed } from './personalData.js'

const keyOf = (userId, what) => `ltb.kept.${what}.${userId}`

export function readKept(userId, what) {
  try {
    return JSON.parse(localStorage.getItem(keyOf(userId, what)) || 'null')
  } catch {
    return null
  }
}
function writeKept(userId, what, value) {
  if (isPersonalDataClosed(userId)) return
  try {
    localStorage.setItem(keyOf(userId, what), JSON.stringify(value))
  } catch {
    /* cuota llena: se pierde solo la copia sin conexión */
  }
}

// Con señal, lo del servidor (y queda guardado); sin señal, o si tarda demasiado, la
// última copia. Sin copia, falla como siempre.
const SLOW_MS = 6000
export async function kept(userId, what, load, fits = () => true) {
  const found = readKept(userId, what)
  const copy = found && fits(found) ? found : null
  if (!isOnline()) {
    if (copy) return copy
    throw Object.assign(new Error('Sin conexión y sin copia'), { isNetworkError: true })
  }
  const work = load().then((value) => {
    writeKept(userId, what, value)
    return value
  })
  if (!copy) return work
  let timer
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(copy), SLOW_MS)
  })
  try {
    return await Promise.race([work, slow])
  } catch (error) {
    if (error?.isNetworkError) return copy
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export async function loadGroupReadings(userId) {
  if (isOnline()) await flushQueue(userId)
  const ops = pendingOps(userId)
  return groupReadingsFrom(await kept(userId, 'groups', () => fetchGroupReadings(userId)), ops, todayLocalISO())
}

// `atDay`: ver un día puntual (leer el siguiente).
export async function loadSecondReading(userId, planId, atDay = null) {
  if (isOnline()) await flushQueue(userId)
  const ops = pendingOps(userId)
  const raw = await kept(userId, 'second', () => fetchSecondReading(userId, planId, atDay), (r) => r.plan.id === planId)
  const reading = secondReadingFrom(raw, ops, todayLocalISO(), atDay)
  if (!reading) throw Object.assign(new Error('Ese día no está guardado en el teléfono'), { isNetworkError: true })
  return reading
}

// Marca o desmarca un día. Sin red queda en este teléfono y sube sola: devuelve
// { pending: true }. Lanza solo si el servidor la rechazó.
export async function saveDayRead(userId, planId, dayNumber, read) {
  const op = { type: read ? 'mark' : 'unmark', planId, dayNumber, completedOn: todayLocalISO() }
  const endWrite = trackWrite(userId, planId, dayNumber)
  try {
    await (read ? markRead(userId, planId, dayNumber, op.completedOn) : unmarkRead(userId, planId, dayNumber))
    discardPending(userId, op)
    for (const what of ['groups', 'second']) {
      const raw = readKept(userId, what)
      if (raw) writeKept(userId, what, withMark(raw, op))
    }
    return { pending: false }
  } catch (error) {
    if (!error?.isNetworkError) throw error
    enqueue(userId, op)
    return { pending: true }
  } finally {
    endWrite()
  }
}

// El día de un grupo traído del servidor, con lo marcado acá que todavía no subió.
export function withPendingRead(userId, day) {
  const op = day && pendingOps(userId).find((o) => o.planId === day.planId && o.dayNumber === day.day)
  return op ? { ...day, read: op.type === 'mark' } : day
}
