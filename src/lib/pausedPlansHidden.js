// Planes que la persona sacó de «Para retomar». Lo leído no se toca, así que es solo una
// preferencia de este dispositivo: { [planId]: última lectura }. Si lo vuelve a leer y lo
// deja, aparece otra vez.
const key = (uid) => `ltb.pausedHidden.${uid}`

export function readHiddenPlans(uid) {
  try {
    const saved = JSON.parse(localStorage.getItem(key(uid)))
    return saved && typeof saved === 'object' ? saved : {}
  } catch {
    return {}
  }
}

export const isPlanHidden = (hidden, { plan, last }) => hidden[plan.id] != null && hidden[plan.id] >= last

// `last` null: vuelve a la lista. Devuelve lo que quedó.
export function hidePlan(uid, planId, last) {
  const { [planId]: _prev, ...rest } = readHiddenPlans(uid)
  const next = last == null ? rest : { ...rest, [planId]: last }
  try {
    localStorage.setItem(key(uid), JSON.stringify(next))
  } catch {
    /* vale hasta salir de la pantalla */
  }
  return next
}
