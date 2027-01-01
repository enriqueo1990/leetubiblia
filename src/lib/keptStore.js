// Copias en el teléfono de lo último que se vio con señal: `ltb.kept.<qué>.<uid>`.
// Se borran solas al cerrar sesión (personalData.js).
import { isPersonalDataClosed } from './personalData.js'

const keyOf = (userId, what) => `ltb.kept.${what}.${userId}`

export function readKept(userId, what) {
  try {
    return JSON.parse(localStorage.getItem(keyOf(userId, what)) || 'null')
  } catch {
    return null
  }
}

export function writeKept(userId, what, value) {
  if (isPersonalDataClosed(userId)) return
  try {
    localStorage.setItem(keyOf(userId, what), JSON.stringify(value))
  } catch {
    /* cuota llena: se pierde solo la copia sin conexión */
  }
}
