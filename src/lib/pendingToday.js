// Cuántas de las otras lecturas quedan hoy. La tapa del cierre lo necesita para saludar
// («¡Listo!» o «Hasta mañana»), y las lecturas tardan en llegar: acá queda lo último que
// se supo, también para la próxima vez que se abra la app.
import { todayLocalISO } from './dateMath.js'
import { isPersonalDataClosed } from './personalData.js'

const key = (userId) => `ltb.pending.${userId}`

// Vale para hoy y para las mismas lecturas: con otro plan u otro material, ya no se sabe.
const stampOf = (profile) =>
  JSON.stringify([todayLocalISO(), profile?.active_plan_id ?? null, profile?.second_plan_id ?? null, profile?.active_materials ?? []])

function read(userId) {
  try {
    return JSON.parse(localStorage.getItem(key(userId)))
  } catch {
    return null
  }
}

// Cuántas quedan para hoy, o null si no se sabe: todavía cargan, o algunas no llegaron y
// las que sí están hechas.
export function pendingOf({ loading, error }, rows) {
  const count = rows.filter((r) => r.pending).length
  return loading || (error && count === 0) ? null : count
}

// null: no se sabe. Nunca 0 «por las dudas»: la tapa decía «Hasta mañana» y se corregía.
export function knownPending(userId, profile) {
  const last = userId ? read(userId) : null
  return last && last.stamp === stampOf(profile) ? last.count : null
}

// Lo último, aunque sea de otro día: solo para reservar el lugar mientras carga.
export const lastPending = (userId) => (userId && read(userId)?.count) || 0

export function rememberPending(userId, profile, count) {
  if (!userId || isPersonalDataClosed(userId)) return
  try {
    localStorage.setItem(key(userId), JSON.stringify({ stamp: stampOf(profile), count }))
  } catch {
    /* sin almacenamiento: la próxima vez se espera a que carguen */
  }
}

// Se marcó o desmarcó otra lectura: el número guardado ya no sirve (el lugar, sí).
export function forgetPending(userId) {
  const last = userId ? read(userId) : null
  if (!last) return
  try {
    localStorage.setItem(key(userId), JSON.stringify({ ...last, stamp: null }))
  } catch {
    /* nada guardado que corregir */
  }
}
