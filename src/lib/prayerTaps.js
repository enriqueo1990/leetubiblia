// Mis toques en «Orar» / «Orando» (puro, sin Supabase). Las pantallas muestran el
// cambio al instante, pero la lista que se estaba trayendo en ese momento se pidió
// ANTES: al llegar pisaba el toque con lo viejo («Orando» volvía a «Orar» aunque se
// había guardado). Acá queda anotado qué toqué y cuándo, para que cada pantalla
// repase esa lista antes de mostrarla. Vale para todas (sala del grupo, detalle y
// Oración): el toque puede hacerse en una y la respuesta llegar en otra.
//
// Lo escribe db.js (addIntercession / removeIntercession); `clock` ordena toques y
// pedidos entre sí, sin depender de la hora.
let clock = 0
const taps = new Map() // `${userId}:${prayerId}` → { praying, seq, at, pending }
const keyOf = (userId, prayerId) => `${userId}:${prayerId}`

// Un doble toque es un solo «Orar»: el segundo, en el mismo lugar, no lo deshace.
export const DOUBLE_TAP_MS = 1000

// Tomarlo ANTES de pedir una lista y pasarlo a keepMyTaps al recibirla.
export function tapClock() {
  return ++clock
}

// Empieza a guardarse un toque. Devuelve cómo cerrarlo: `end(true)` si se guardó;
// `end(false)` lo olvida (la pantalla vuelve atrás y reintentar no espera).
export function beginTap(userId, prayerId, praying, now = Date.now()) {
  const key = keyOf(userId, prayerId)
  const tap = { praying, seq: ++clock, at: now, pending: true }
  taps.set(key, tap)
  return (saved) => {
    if (taps.get(key) !== tap) return
    if (!saved) taps.delete(key)
    else {
      tap.pending = false
      // Una lista pedida mientras se guardaba también puede traer lo de antes.
      tap.seq = ++clock
    }
  }
}

// ¿Hay que ignorar otro toque en ESTE pedido? Mientras se guarda y un instante después
// del anterior. Los demás pedidos no esperan.
export function tapBlocked(userId, prayerId, now = Date.now()) {
  const tap = taps.get(keyOf(userId, prayerId))
  return !!tap && (tap.pending || now - tap.at < DOUBLE_TAP_MS)
}

// El pedido con mi oración sumada o sacada, en las formas que usa cada pantalla
// (lista de quiénes oran, conteo, `i_intercede`). Si ya estaba así, no cambia nada.
export function withMyPrayer(p, me, praying) {
  const inList = p.intercessors?.some((x) => x.user_id === me.user_id)
  if ((p.i_intercede ?? inList ?? false) === praying) return p
  const next = { ...p, i_intercede: praying }
  if (p.intercessors) {
    next.intercessors = p.intercessors.filter((x) => x.user_id !== me.user_id)
    if (praying) next.intercessors.push(me)
  }
  if (typeof p.intercessor_count === 'number') {
    next.intercessor_count = Math.max(0, p.intercessor_count + (praying ? 1 : -1))
  }
  return next
}

// La respuesta pedida en `since`, sin pisar lo que toqué después.
export function keepMyTaps(list, me, since) {
  return list.map((p) => {
    const tap = taps.get(keyOf(me.user_id, p.id))
    return tap && (tap.pending || tap.seq > since) ? withMyPrayer(p, me, tap.praying) : p
  })
}
