// Volver de un detalle al mismo lugar de la lista (la parte pura; el hook está en
// hooks/useResumePlace.js). La miga es un enlace nuevo, no «atrás», así que el
// navegador no restaura nada solo: hay que saber si esta entrada ES una vuelta.
export const RESUME_TTL_MS = 10 * 60 * 1000

// Se vuelve de tres maneras, y todas se reconocen por la posición en el historial
// (el `idx` que React Router guarda en history.state). La lista estaba en `idx` y
// el detalle en `idx + 1`:
//   - «atrás» (POP) → otra vez `idx`;
//   - la miga del detalle (PUSH) → `idx + 2`;
//   - eliminar el pedido (REPLACE: la lista ocupa el lugar del detalle) → `idx + 1`.
// Cualquier otro camino (del detalle a Hoy y de ahí a la pestaña) cae más lejos: es
// una entrada nueva y empieza arriba. Sin `idx`, ante la duda, también.
const STEPS = { POP: 0, REPLACE: 1, PUSH: 2 }
export function isReturn(saved, { now = Date.now(), idx, type }) {
  if (!saved || typeof saved.y !== 'number' || typeof saved.idx !== 'number') return false
  if (!(now - saved.at <= RESUME_TTL_MS)) return false
  return idx === saved.idx + (STEPS[type] ?? NaN)
}

const storageKey = (key) => `ltb.resume.${key}`

export function readPlace(key, where, storage) {
  try {
    const saved = JSON.parse(storage.getItem(storageKey(key)) || 'null')
    return isReturn(saved, where) ? saved : null
  } catch {
    return null
  }
}

export function writePlace(key, place, storage) {
  try {
    storage.setItem(storageKey(key), JSON.stringify(place))
  } catch {
    /* sin sessionStorage: se vuelve arriba, como antes */
  }
}

export function clearPlace(key, storage) {
  try {
    storage.removeItem(storageKey(key))
  } catch {
    /* ignorar */
  }
}
