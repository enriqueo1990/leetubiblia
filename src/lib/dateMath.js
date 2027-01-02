// Fechas y rachas: funciones puras (sin Supabase ni React). db.js las re-exporta.

// Fecha local (YYYY-MM-DD) — el plan_start_date corta a la medianoche LOCAL,
// no UTC (regla canónica de day_number, documento maestro §5.1).
export function todayLocalISO() {
  const d = new Date()
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10)
}

// Diferencia en días entre dos fechas YYYY-MM-DD, usando componentes UTC para
// no verse afectada por horario de verano. Devuelve b − a en días.
export function dateDiffDays(aISO, bISO) {
  const [ay, am, ad] = aISO.split('-').map(Number)
  const [by, bm, bd] = bISO.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}

// Suma n días a una fecha YYYY-MM-DD local y devuelve YYYY-MM-DD.
export function addDaysISO(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  const t = Date.UTC(y, m - 1, d) + n * 86400000
  return new Date(t).toISOString().slice(0, 10)
}

// Compatibilidad para timestamps antiguos. Las lecturas nuevas usan completed_on,
// que conserva el día local en que el usuario las marcó.
export function localDateISO(ts) {
  const d = new Date(ts)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

// REGLA CANÓNICA (documento maestro §5.1) — única forma de calcular el día:
//   día_de_hoy = (hoy − plan_start_date) + 1, en zona horaria LOCAL.
// Lo que "Hoy" muestra lo dicta SIEMPRE el calendario, sin importar lo leído.
export function dayNumberFor(planStartISO, todayISO = todayLocalISO()) {
  return dateDiffDays(planStartISO, todayISO) + 1
}

// Inversa de dayNumberFor: si hoy debe ser el día N, el plan empezó hace N−1
// días. Sirve para "engancharse" a un plan que el usuario ya venía leyendo.
export function startDateForDay(dayNumber, todayISO = todayLocalISO()) {
  return addDaysISO(todayISO, -(dayNumber - 1))
}

// Primer día NO leído dentro de [1..hastaDía]. Si todo está leído, devuelve
// hastaDía + ... en realidad devuelve el primer hueco; si no hay, devuelve
// hastaDía (hoy aún sin leer no cuenta como atraso).
export function firstUnreadDay(completedSet, todayDay) {
  for (let d = 1; d <= todayDay; d++) {
    if (!completedSet.has(d)) return d
  }
  return todayDay + 1 // todo leído hasta hoy inclusive
}

// El «hoy» de un plan sin calendario: el día más avanzado que se leyó hoy o, si hoy no se
// leyó, el próximo sin leer. Con él las demás cuentas dan siempre «al día».
export function paceDay(completedMap, duration, todayISO = todayLocalISO()) {
  let last = null
  for (const [day, date] of completedMap) if (date === todayISO && day <= duration && (last == null || day > last)) last = day
  return last ?? firstUnreadDay(completedMap, duration)
}

// Cuántos días quedaron sin leer ANTES de `day`. Cuenta huecos, no la distancia al
// primero: con el día 5 salteado y todo lo demás al día, falta uno.
export function unreadBefore(completedSet, day) {
  let n = 0
  for (let d = 1; d < day; d++) if (!completedSet.has(d)) n++
  return n
}

// Racha por días REALES (documento maestro §5.2): cantidad de fechas de calendario
// consecutivas con al menos una lectura marcada, terminando hoy o ayer (si hoy aún
// no leíste, la racha sigue viva). Se basa en la fecha local guardada, no en
// day_number, así
// leer varios días de una sentada —o el backfill al engancharse a mitad de plan—
// cuenta como UN solo día de racha. dateSet = Set de fechas YYYY-MM-DD locales.
export function computeDateStreak(dateSet, todayISO = todayLocalISO()) {
  let end = todayISO
  if (!dateSet.has(end)) end = addDaysISO(todayISO, -1)
  if (!dateSet.has(end)) return 0
  let streak = 0
  for (let cur = end; dateSet.has(cur); cur = addDaysISO(cur, -1)) streak++
  return streak
}

// Racha MÁS LARGA del historial: el run más largo de fechas de calendario
// consecutivas, sin importar dónde termine (a diferencia de computeDateStreak,
// que mide la racha viva). dateSet = Set/Array de fechas YYYY-MM-DD locales.
export function longestStreak(dates) {
  const sorted = [...new Set(dates)].sort()
  let best = 0
  let run = 0
  let prev = null
  for (const d of sorted) {
    run = prev && addDaysISO(prev, 1) === d ? run + 1 : 1
    if (run > best) best = run
    prev = d
  }
  return best
}


// El día que Hoy va a mostrar mañana (misma regla que computeAnchorDay en useReading):
// con huecos atrás, el del calendario; al día o adelantado, el próximo sin leer. null si
// el plan queda terminado.
export function tomorrowDay(completedSet, calendarDay, duration) {
  const calendar = calendarDay + 1
  const next = firstUnreadDay(completedSet, duration)
  if (next > duration) return null
  const behind = unreadBefore(completedSet, Math.min(calendar, duration)) > 0
  return behind && calendar <= duration && !completedSet.has(calendar) ? calendar : next
}

// Lugar en la semana, empezando el lunes (0 = lunes).
export function weekdayMonFirst(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

// Día al que se ancla la pantalla Hoy — el modelo es el SEÑALADOR, no el
// calendario (decidido con Enrique, 2026-07-08):
//  - Si vas ATRASADO → el día del calendario (regla canónica: mostrás la lectura
//    de la fecha, con su banner de reprogramar y la posibilidad de dejar huecos).
//  - Si marcaste lecturas HOY → el día MÁS ALTO marcado hoy. Ahí dejaste el
//    señalador: leer adelantado mueve tu "hoy", y volver a la pantalla te espera
//    en ese día cerrado (chip ✓, nota, "leer el siguiente") hasta mañana.
//  - Si no marcaste nada hoy (al día o adelantado de días previos) → el PRÓXIMO
//    día sin leer: cada mañana te espera tu próxima lectura.
//  - null → plan terminado (todo leído).
export function computeAnchorDay(completedMap, calendarDay, duration) {
  const nextUnread = firstUnreadDay(completedMap, duration)
  if (nextUnread > duration) return null

  // El señalador manda, ANTES que el atraso: si marcaste algún día HOY, Hoy se
  // queda en el más avanzado que leíste —aunque te hayas adelantado al calendario
  // o dejado un hueco atrás—. Leer adelantado mueve tu "hoy"; volver a la pantalla
  // te espera ahí, no te devuelve al día del calendario ni te empuja al siguiente.
  if (typeof completedMap.get === 'function') {
    const today = todayLocalISO()
    let lastToday = null
    for (const [day, date] of completedMap) {
      if (date === today && day <= duration && (lastToday == null || day > lastToday)) {
        lastToday = day
      }
    }
    // Salvo un día viejo marcado hoy desde el plan (ponerse al día) con la lectura de la
    // fecha todavía pendiente: esa sigue esperando.
    const caughtUp = lastToday != null && calendarDay <= duration && lastToday < calendarDay && !completedMap.has(calendarDay)
    if (lastToday != null && !caughtUp) return lastToday
  }

  // No leíste hoy: si venís atrasado respecto del calendario, mostrás la lectura
  // de la fecha (con banner de reprogramar y la opción de dejar huecos). Si no,
  // tu próxima lectura sin leer.
  const cap = Math.min(calendarDay, duration)
  const behind = unreadBefore(completedMap, cap)
  if (behind > 0 && calendarDay <= duration) return calendarDay
  return nextUnread
}

// Cuándo termina el plan leyendo un día por vez desde hoy (o desde mañana, si hoy ya se
// leyó). Al día coincide con el calendario; adelantado, es antes; con huecos, después.
export function paceEndISO(completedSet, duration, readToday, todayISO = todayLocalISO()) {
  const left = unreadBefore(completedSet, duration + 1)
  return left ? addDaysISO(todayISO, left - (readToday ? 0 : 1)) : null
}

// Lo que hace falta para ponerse al día sin correr el final: lecturas de más por día y en
// cuántos días. null si ya no entra con un ritmo razonable (hasta tres de más).
export function catchUpPace(behind, calendarDay, duration) {
  const daysLeft = duration - calendarDay + 1
  if (behind < 1 || daysLeft < 1) return null
  const extra = Math.ceil(behind / daysLeft)
  return extra > 3 ? null : { extra, days: Math.ceil(behind / extra) }
}
