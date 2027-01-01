// Vencimiento de los pedidos de oración (puro, sin Supabase). Un pedido con
// duración Día/Semana/Mes vence; "Siempre" (forever) no.
const DAYS = { day: 1, week: 7, month: 30 }

// Fecha ISO de vencimiento para una duración, contada desde `now` (ms). null si no vence.
export function expiresAtFor(durationType, now = Date.now()) {
  const days = DAYS[durationType]
  if (!days) return null
  return new Date(now + days * 24 * 60 * 60 * 1000).toISOString()
}

// Qué cambia al tocar "Seguir orando" sobre un pedido. Siempre reinicia el reloj de
// revisión; si además el pedido YA había vencido, también renueva su vencimiento:
// si no, `expires_at < ahora` lo devolvía a "Para volver a orar" en cada carga
// aunque el usuario ya hubiera seguido orando.
export function reviewedPatch(prayer, now = Date.now()) {
  const patch = { last_reviewed_at: new Date(now).toISOString() }
  if (prayer?.expires_at && new Date(prayer.expires_at).getTime() < now) {
    patch.expires_at = expiresAtFor(prayer.duration_type, now)
  }
  return patch
}

// ── Revisión dentro de «Orar ahora» (etapa 3, 2026-12-07) ──────────────────────
// Un pedido propio activo «pide volver a mirarlo» si se cumplió la duración que
// eligió o si lleva más de `days` días sin revisarse. Mismo criterio en la lista
// (marca «Volver a mirar») y en el mazo (esos van primero).
const DAY_MS = 24 * 60 * 60 * 1000
export const REVIEW_AFTER_DAYS = 30
// Mazo del día: pocos pedidos por vez, para que orar no se vuelva una lista.
// «Orar por todos» lo abre entero.
export const DAILY_PRAYERS = 5

export function needsReview(p, now = Date.now(), days = REVIEW_AFTER_DAYS) {
  if (!p || p.status !== 'active') return false
  if (p.expires_at && new Date(p.expires_at).getTime() < now) return true
  const anchor = p.last_reviewed_at ?? p.created_at
  return new Date(anchor).getTime() < now - days * DAY_MS
}

// Por qué vuelve el pedido, sin tono de deuda: no «32 días sin revisar», sino
// cuánto hace que se ora. Devuelve la clave de i18n y sus parámetros.
export function reviewReason(p, now = Date.now()) {
  const expired = p.expires_at && new Date(p.expires_at).getTime() < now
  if (expired && ['day', 'week', 'month'].includes(p.duration_type)) {
    return { key: `oracion.reviewReason.${p.duration_type}` }
  }
  const dias = Math.floor((now - new Date(p.created_at).getTime()) / DAY_MS)
  if (dias >= 60) return { key: 'oracion.reviewReason.sinceMonths', params: { count: Math.floor(dias / 30) } }
  if (dias >= 28) return { key: 'oracion.reviewReason.sinceMonth' }
  return { key: 'oracion.reviewReason.sinceDays', params: { count: dias } }
}

// Orden de la ronda: primero los que nunca se oraron y los que hace más que no (así,
// de a pocos por día, ninguno queda afuera). Entre iguales decide `tie`.
const byLastPrayed = (tie) => (a, b) => {
  const at = (p) => (p.last_prayed_at ? new Date(p.last_prayed_at).getTime() : 0)
  return at(a) - at(b) || tie(a, b)
}

// Míos, a igualdad: los que piden volver a mirarlos y después los menos mirados.
export function orderMyDeck(prayers, now = Date.now()) {
  const anchor = (p) => new Date(p.last_reviewed_at ?? p.created_at).getTime()
  const calm = (p) => (needsReview(p, now) ? 0 : 1)
  return [...prayers].sort(byLastPrayed((a, b) => calm(a) - calm(b) || anchor(a) - anchor(b)))
}

// De otros, a igualdad: los que menos gente acompaña y después los más antiguos.
export function orderOthersDeck(prayers) {
  return [...prayers].sort(
    byLastPrayed((a, b) => (a.intercessor_count ?? 0) - (b.intercessor_count ?? 0) || new Date(a.created_at) - new Date(b.created_at))
  )
}
