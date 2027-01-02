// Cuántas de las otras lecturas quedaban para hoy, de la última carga: la tapa del cierre
// sabe si decir «Hasta mañana» sin esperar a que lleguen otra vez. Solo en memoria.
import { todayLocalISO } from './dateMath.js'

const last = new Map()
const key = (userId) => `${userId}:${todayLocalISO()}`

export const knownPending = (userId) => last.get(key(userId)) ?? 0
export const rememberPending = (userId, count) => last.set(key(userId), count)
