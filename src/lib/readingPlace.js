// Por dónde iba alguien adentro de una lectura de la Biblioteca. Se guarda el párrafo y
// qué parte de él (no los píxeles): sirve igual si cambia el tamaño de letra. De cada
// obra, solo la última lectura abierta, y solo en este teléfono.

// `tops`: dónde empieza y termina cada párrafo respecto del borde de arriba de la
// pantalla. El lugar es el primero que todavía se ve. null = al principio o ya pasado.
export function placeOf(paras) {
  const i = paras.findIndex((p) => p.bottom > 0)
  if (i < 0) return null
  const { top, bottom } = paras[i]
  const part = top >= 0 ? 0 : Math.min(1, -top / (bottom - top))
  return i === 0 && part === 0 ? null : { p: i, part: Math.round(part * 100) / 100 }
}

const keyOf = (uid) => `ltb.place.${uid}`
function readAll(uid, store) {
  try {
    return JSON.parse(store.getItem(keyOf(uid)) || '{}') ?? {}
  } catch {
    return {}
  }
}

// El lugar guardado de esa lectura, o null (también si lo guardado es de otra).
export function readPlaceIn(uid, slug, n, store = globalThis.localStorage) {
  const saved = readAll(uid, store)[slug]
  return saved?.n === n ? saved : null
}

// `place` null: lo borra.
export function savePlaceIn(uid, slug, n, place, store = globalThis.localStorage) {
  const all = readAll(uid, store)
  if (!place && !all[slug]) return
  if (place) all[slug] = { n, ...place }
  else delete all[slug]
  try {
    store.setItem(keyOf(uid), JSON.stringify(all))
  } catch {
    /* sin lugar en el teléfono: se vuelve al principio, como antes */
  }
}
