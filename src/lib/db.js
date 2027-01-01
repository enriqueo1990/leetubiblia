import { createWriteOrder } from './writeOrder.js'
import { supabase } from './supabase.js'
import { todayLocalISO, addDaysISO, dayNumberFor, localDateISO, longestStreak } from './dateMath.js'
import { totalDaysRead } from './stats.js'
import { expiresAtFor, reviewedPatch, needsReview, orderMyDeck, orderOthersDeck } from './prayerExpiry.js'
import { PLAN_ORDER } from './planCatalog.js'
import { dropCache } from './memCache.js'
import { beginTap } from './prayerTaps.js'
import { secondPlanDay } from './secondPlan.js'
import { KEEP_DAYS } from './keptReadings.js'

// Copias en memoria donde se ve un pedido: Oración, el mazo de «Orar ahora» y la
// sala del grupo.
const PRAYER_CACHES = ['oracion:', 'deck:', 'grupos:room:']

// Las funciones puras de fechas y rachas viven en dateMath.js (sin Supabase, para
// poder probarlas con node:test). Se re-exportan acá para no tocar los imports.
export {
  todayLocalISO,
  dateDiffDays,
  addDaysISO,
  localDateISO,
  dayNumberFor,
  startDateForDay,
  firstUnreadDay,
  computeDateStreak,
  longestStreak,
} from './dateMath.js'

// Marca un PostgrestError con `isNetworkError` antes de relanzarlo, para que un
// catch que le importe pueda distinguir "sin red" de un error real de
// servidor/RLS sin tener que repetir la heurística en cada pantalla. La app
// hoy solo usa esa distinción en useReading (vía isOnline() de offline.js);
// esto la deja disponible en cualquier otro punto sin cambiar qué se lanza.
function dbError(error) {
  error.isNetworkError =
    (typeof navigator !== 'undefined' && !navigator.onLine) ||
    !error.code ||
    /fetch|network/i.test(error.message || '')
  return error
}

// Compatibilidad durante el despliegue de la migración que reemplaza
// `completed_at` por `completed_on`. Así una base todavía no migrada sigue
// funcionando y deja de presentarse erróneamente como si no tuviera conexión.
function missingCompletedOn(error) {
  if (!/completed_on/i.test(error?.message || '')) return false
  // SELECT suele devolver el código SQL 42703; los upsert de PostgREST contra
  // una columna que todavía no existe suelen devolver PGRST204 (schema cache).
  // Ambos significan lo mismo para este fallback de compatibilidad.
  return error?.code === '42703' || error?.code === 'PGRST204'
}

// Las escrituras invalidan la caché en memoria de las listas (lib/memCache.js)
// recién cuando el servidor confirmó: así la próxima visita no pinta un pedido
// borrado o un grupo que ya no está, y un fallo no tira la copia buena.

// Helpers de datos de solo lectura del catálogo. Las mutaciones de perfil viven
// en el contexto de auth (updateProfile). Las de progreso/oración/grupos llegan
// en sus tareas respectivas (4, 5, 6).


// Lista los planes activos del catálogo, en orden curado y determinista.
export async function getPlans() {
  const { data, error } = await supabase
    .from('reading_plans')
    .select('id, slug, name, description, duration_days')
    .eq('is_active', true)
  if (error) throw dbError(error)
  const rank = (slug) => {
    const i = PLAN_ORDER.indexOf(slug)
    return i === -1 ? PLAN_ORDER.length : i
  }
  return [...data].sort((a, b) => {
    if (rank(a.slug) !== rank(b.slug)) return rank(a.slug) - rank(b.slug)
    if (a.duration_days !== b.duration_days) return b.duration_days - a.duration_days
    return a.slug.localeCompare(b.slug) // desempate final estable
  })
}

// Trae el plan activo (metadata) del perfil.
export async function getPlan(planId) {
  const { data, error } = await supabase
    .from('reading_plans')
    .select('id, slug, name, description, duration_days')
    .eq('id', planId)
    .single()
  if (error) throw dbError(error)
  return data
}

// Refs estructuradas de un día puntual del plan.
export async function getPlanDay(planId, dayNumber) {
  const { data, error } = await supabase
    .from('plan_days')
    .select('day_number, refs')
    .eq('plan_id', planId)
    .eq('day_number', dayNumber)
    .maybeSingle()
  if (error) throw dbError(error)
  return data // null si el day_number queda fuera del rango del plan
}

// Progreso del usuario en un plan: Map day_number → fecha local (YYYY-MM-DD) en
// que se marcó. Las claves sirven de "días leídos" (.has / .size, igual que un
// Set); los valores alimentan la racha por días reales (ver computeDateStreak).
export async function getCompletionMap(userId, planId) {
  let { data, error } = await supabase
    .from('reading_progress')
    .select('day_number, completed_on')
    .eq('user_id', userId)
    .eq('plan_id', planId)

  if (missingCompletedOn(error)) {
    const legacy = await supabase
      .from('reading_progress')
      .select('day_number, completed_at')
      .eq('user_id', userId)
      .eq('plan_id', planId)
    data = legacy.data
    error = legacy.error
  }
  if (error) throw dbError(error)
  return new Map(
    data.map((r) => [r.day_number, r.completed_on ?? localDateISO(r.completed_at)])
  )
}

// Progreso del plan activo + fechas de los demás planes en UNA sola consulta (antes
// eran dos: getCompletionMap + otra con las fechas de los demás planes). La racha
// es del usuario, no del plan: si leíste ayer en otro plan, cambiar de plan no la
// corta; por eso hacen falta también esas fechas. Cada viaje
// a Supabase en el arranque de Hoy cuesta; las filas son chicas (día + fecha), así
// que traer todas y separarlas acá sale más barato que dos idas y vueltas.
// Se pagina de a 1000 (el tope de filas de PostgREST): con años de lecturas en
// varios planes, cortar en silencio dejaría días leídos como no leídos.
const PROGRESS_PAGE = 1000
async function fetchAllProgress(userId, cols) {
  const rows = []
  for (let from = 0; ; from += PROGRESS_PAGE) {
    const { data, error } = await supabase
      .from('reading_progress')
      .select(cols)
      .eq('user_id', userId)
      .order('plan_id')
      .order('day_number')
      .range(from, from + PROGRESS_PAGE - 1)
    if (error) return { error }
    rows.push(...data)
    if (data.length < PROGRESS_PAGE) return { data: rows }
  }
}

// Lo leído en vueltas anteriores de un plan que se volvió a empezar
// (reading_archive, migración 0049). Sin la tabla todavía, ninguna.
async function getArchivedRows(userId) {
  const rows = []
  for (let from = 0; ; from += PROGRESS_PAGE) {
    const { data, error } = await supabase
      .from('reading_archive')
      .select('plan_id, completed_on')
      .eq('user_id', userId)
      .order('id')
      .range(from, from + PROGRESS_PAGE - 1)
    if (error?.code === 'PGRST205' || error?.code === '42P01') return rows
    if (error) throw dbError(error)
    rows.push(...data)
    if (data.length < PROGRESS_PAGE) return rows
  }
}

export async function getReadingProgress(userId, activePlanId) {
  const [first, archived] = await Promise.all([
    fetchAllProgress(userId, 'plan_id, day_number, completed_on'),
    getArchivedRows(userId),
  ])
  let { data, error } = first
  if (missingCompletedOn(error)) {
    ;({ data, error } = await fetchAllProgress(userId, 'plan_id, day_number, completed_at'))
  }
  if (error) throw dbError(error)
  const completions = new Map()
  const otherDates = new Set(archived.map((r) => r.completed_on))
  for (const r of data) {
    const date = r.completed_on ?? (r.completed_at ? localDateISO(r.completed_at) : null)
    if (r.plan_id === activePlanId) completions.set(r.day_number, date)
    else if (date) otherDates.add(date)
  }
  return { completions, otherDates }
}

// Marca un día como leído. Idempotente (UNIQUE user+plan+day; ignora duplicados).
// Las escrituras de un mismo día van en fila (ver writeOrder.js).
const inOrder = createWriteOrder()
const dayKey = (userId, planId, dayNumber) => `${userId}:${planId}:${dayNumber}`
export const markRead = (userId, planId, dayNumber, completedOn = todayLocalISO()) =>
  inOrder(dayKey(userId, planId, dayNumber), () => sendMark(userId, planId, dayNumber, completedOn))
export const unmarkRead = (userId, planId, dayNumber) =>
  inOrder(dayKey(userId, planId, dayNumber), () => sendUnmark(userId, planId, dayNumber))

// Lo mismo, para la lectura de un grupo que empezó el plan el `since`: una marca de antes
// no cuenta como la de hoy, y deshacer la devuelve (RPC de la migración 0052; sin ella,
// como siempre).
export const markReadSince = (userId, planId, dayNumber, completedOn, since) =>
  inOrder(dayKey(userId, planId, dayNumber), async () => {
    const args = { p_plan_id: planId, p_day: dayNumber, p_since: since, p_on: completedOn }
    const { error } = await supabase.rpc('mark_day_since', args)
    if (missingRpc(error)) return sendMark(userId, planId, dayNumber, completedOn)
    if (error) throw dbError(error)
    dropCache('reading:')
  })
export const unmarkReadSince = (userId, planId, dayNumber, since) =>
  inOrder(dayKey(userId, planId, dayNumber), async () => {
    const { error } = await supabase.rpc('unmark_day_since', { p_plan_id: planId, p_day: dayNumber, p_since: since })
    if (missingRpc(error)) return sendUnmark(userId, planId, dayNumber)
    if (error) throw dbError(error)
    dropCache('reading:')
  })
const missingRpc = (error) => error?.code === 'PGRST202' || error?.code === '42883'

async function sendMark(userId, planId, dayNumber, completedOn) {
  let { error } = await supabase
    .from('reading_progress')
    .upsert(
      { user_id: userId, plan_id: planId, day_number: dayNumber, completed_on: completedOn },
      { onConflict: 'user_id,plan_id,day_number', ignoreDuplicates: true }
    )
  if (missingCompletedOn(error)) {
    const legacy = await supabase
      .from('reading_progress')
      .upsert(
        { user_id: userId, plan_id: planId, day_number: dayNumber },
        { onConflict: 'user_id,plan_id,day_number', ignoreDuplicates: true }
      )
    error = legacy.error
  }
  if (error) throw dbError(error)
  // Invalida la lectura en memoria: otra pantalla (o una carga en vuelo) no
  // puede seguir mostrando el día sin marcar. useReading la vuelve a llenar.
  dropCache('reading:')
}

// Marca de una sola vez los días 1..hasta (inclusive) como leídos. Sirve para
// engancharse a un plan ya empezado: al entrar en el día N, los días previos
// (1..N−1) se dan por leídos. Idempotente (mismo UNIQUE que markRead).
export async function markDaysRead(userId, planId, hasta) {
  if (hasta < 1) return
  const rows = []
  // Con fecha de AYER, no de hoy: son lecturas de antes. Con la de hoy, Hoy
  // se quedaba en el día N−1 como recién leído, el grupo veía «leyó hoy» y el
  // recordatorio diario se salteaba.
  const completedOn = addDaysISO(todayLocalISO(), -1)
  for (let d = 1; d <= hasta; d++) {
    rows.push({ user_id: userId, plan_id: planId, day_number: d, completed_on: completedOn })
  }
  let { error } = await supabase
    .from('reading_progress')
    .upsert(rows, { onConflict: 'user_id,plan_id,day_number', ignoreDuplicates: true })
  if (missingCompletedOn(error)) {
    const legacyRows = rows.map(({ user_id, plan_id, day_number }) => ({
      user_id,
      plan_id,
      day_number,
    }))
    const legacy = await supabase
      .from('reading_progress')
      .upsert(legacyRows, { onConflict: 'user_id,plan_id,day_number', ignoreDuplicates: true })
    error = legacy.error
  }
  if (error) throw dbError(error)
  dropCache('reading:')
}

// Desmarca un día (para el heatmap interactivo de Progreso).
async function sendUnmark(userId, planId, dayNumber) {
  const { error } = await supabase
    .from('reading_progress')
    .delete()
    .eq('user_id', userId)
    .eq('plan_id', planId)
    .eq('day_number', dayNumber)
  if (error) throw dbError(error)
  dropCache('reading:')
}

// Volver atrás en un plan: los días `desde` (inclusive) en adelante dejan de estar
// leídos en esta vuelta, así Hoy va a ese día. Pasan al archivo (RPC de la migración
// 0050) y siguen contando como días con la Biblia. Sin red lanza (el llamador avisa).
export async function rewindPlanTo(planId, desde) {
  const { error } = await supabase.rpc('archive_days_from', { p_plan_id: planId, p_from: Math.max(1, desde) })
  if (error) throw dbError(error)
  dropCache('reading:')
}

// Guarda el logro de plan terminado. Idempotente por día (unique user+plan+fecha):
// re-abrir el festejo el mismo día no duplica. Llamar ANTES de borrar el progreso.
export async function recordPlanCompletion({ userId, planId, daysRead, totalDays, longestStreak: streak, startedOn }) {
  const { error } = await supabase.from('plan_completions').upsert(
    {
      user_id: userId,
      plan_id: planId,
      days_read: daysRead,
      total_days: totalDays,
      longest_streak: streak ?? 0,
      started_on: startedOn ?? null,
    },
    { onConflict: 'user_id,plan_id,completed_on', ignoreDuplicates: true }
  )
  if (error) throw dbError(error)
}

// Borra el progreso de un plan (para "renovar": releerlo desde el día 1).
export async function clearPlanProgress(userId, planId) {
  const { error } = await supabase
    .from('reading_progress')
    .delete()
    .eq('user_id', userId)
    .eq('plan_id', planId)
  if (error) throw dbError(error)
  dropCache('reading:')
}

// Volver a empezar un plan desde el día 1, hoy (RPC de la migración 0049): lo leído
// pasa al archivo y sigue contando. Lo deja como plan principal, salvo `second`.
// Después hay que refrescar el perfil.
export async function restartPlan(planId, { second = false } = {}) {
  const { error } = await supabase.rpc('restart_plan', {
    p_plan_id: planId,
    p_start: todayLocalISO(),
    p_second: second,
  })
  if (error) throw dbError(error)
  dropCache('reading:')
}

// El segundo plan con su avance y los pasajes de los próximos días (keptReadings.js arma
// la lectura y offlineReadings.js la guarda). `atDay`: desde un día puntual.
export async function fetchSecondReading(userId, planId, atDay = null) {
  const [plan, map] = await Promise.all([getPlan(planId), getCompletionMap(userId, planId)])
  const from = atDay ?? secondPlanDay(map, plan.duration_days, todayLocalISO()).day
  const refs = {}
  if (from != null) {
    const { data, error } = await supabase
      .from('plan_days')
      .select('day_number, refs')
      .eq('plan_id', planId)
      .gte('day_number', from)
      .lt('day_number', from + KEEP_DAYS)
    if (error) throw dbError(error)
    refs[from] = [] // un día sin pasajes cargados no es lo mismo que uno que no se guardó
    for (const d of data) refs[d.day_number] = d.refs
  }
  return { plan, map: [...map], refs }
}

// Planes terminados (logros), más recientes primero. Cada registro es una vez que
// se completó un plan; incluye el nombre del plan.
export async function getCompletedPlans(userId) {
  const { data, error } = await supabase
    .from('plan_completions')
    .select('id, plan_id, days_read, total_days, longest_streak, started_on, completed_on, plan:reading_plans(name, slug)')
    .eq('user_id', userId)
    .order('completed_on', { ascending: false })
  if (error) throw dbError(error)
  return (data ?? []).map((c) => ({ ...c, plan_name: c.plan?.name ?? null, plan_slug: c.plan?.slug ?? null }))
}

// Números acumulados para "Tu recorrido". Días en la Palabra = fechas distintas con
// lectura (huella actual) más los días de planes ya renovados (renovar borra el
// progreso, pero el logro conserva sus días: el acumulado nunca baja). Racha más
// larga = máx entre la actual y la guardada en logros.
export async function getYearStats(userId) {
  let [prog, comps, answered, archived] = await Promise.all([
    fetchAllProgress(userId, 'plan_id, completed_on'),
    supabase.from('plan_completions').select('plan_id, days_read, longest_streak, completed_on').eq('user_id', userId),
    supabase
      .from('prayer_requests')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'answered'),
    getArchivedRows(userId),
  ])
  if (missingCompletedOn(prog.error)) {
    prog = await fetchAllProgress(userId, 'plan_id, completed_at')
  }
  if (prog.error) throw dbError(prog.error)
  if (comps.error) throw dbError(comps.error)
  if (answered.error) throw dbError(answered.error)

  const rows = (prog.data ?? [])
    .map((r) => ({ ...r, completed_on: r.completed_on ?? (r.completed_at ? localDateISO(r.completed_at) : null) }))
    .filter((r) => r.completed_on)
  const dates = new Set([...rows.map((r) => r.completed_on), ...archived.map((r) => r.completed_on)])
  const curStreak = longestStreak([...dates])
  const total = totalDaysRead({
    liveDates: dates,
    progressRows: [...rows, ...archived],
    completions: comps.data ?? [],
  })
  const compStreak = Math.max(0, ...(comps.data ?? []).map((c) => c.longest_streak ?? 0))
  return {
    totalDaysRead: total,
    closedDays: total - dates.size, // de planes vueltos a empezar (ver useClosedDays)
    longestStreak: Math.max(curStreak, compStreak),
    plansCompleted: (comps.data ?? []).length,
    prayersAnswered: answered.count ?? 0,
  }
}

// Cada lectura marcada con su fecha, de todos los planes y vueltas anteriores.
export async function getReadRows(userId) {
  const [prog, archived] = await Promise.all([
    fetchAllProgress(userId, 'plan_id, day_number, completed_on'),
    getArchivedRows(userId),
  ])
  if (prog.error) throw dbError(prog.error)
  return [...(prog.data ?? []), ...archived.map((r) => ({ completed_on: r.completed_on }))]
}

// Solo los días de planes vueltos a empezar. Casi nadie tiene un plan terminado:
// en ese caso alcanza con una consulta mínima.
export async function getClosedDays(userId) {
  const { count, error } = await supabase
    .from('plan_completions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
  if (error) throw dbError(error)
  return count ? (await getYearStats(userId)).closedDays : 0
}

// ============================================================================
// Oración (Tarea 5 — documento maestro §5.4 / §5.5)
// ============================================================================

// Mis grupos, con conteo de miembros. Sirve para el selector de Oración (usa
// id/name) y para la lista de Grupos (usa member_count/role).
// `faces`: trae además quiénes son (los primeros de cada grupo), para la lista.
export async function getMyGroups(userId, { faces = false } = {}) {
  const { data, error } = await supabase
    .from('group_members')
    .select('role, group:groups(id, name, plan_id, plan_start_date)')
    .eq('user_id', userId)
  if (error) throw dbError(error)
  const groups = data.filter((r) => r.group).map((r) => ({ ...r.group, role: r.role }))

  if (groups.length) {
    // Conteo de miembros por grupo (RLS permite ver miembros de mis grupos).
    const ids = groups.map((g) => g.id)
    const { data: mem, error: me } = await supabase
      .from('group_members')
      .select('group_id, user_id')
      .in('group_id', ids)
      .order('joined_at', { ascending: true })
    if (me) throw me
    const of = (g) => mem.filter((m) => m.group_id === g.id).map((m) => m.user_id)
    const names = faces ? await namesFor(groups.flatMap((g) => of(g).slice(0, 4))) : {}
    return groups.map((g) => ({
      ...g,
      member_count: of(g).length,
      ...(faces && {
        faces: of(g).slice(0, 4).map((id) => ({ user_id: id, display_name: names[id] ?? null, avatar_url: avatarOf(id) })),
      }),
    }))
  }
  return groups
}

// Novedades de cada grupo para la lista: quiénes leyeron hoy (solo si vos también
// compartís: el RPC es recíproco), pedidos de otros y testimonios de la última
// semana. Devuelve { [groupId]: { othersRead, prayers, testimonies } }.
// Es un extra: lo que no carga queda en cero, no rompe la lista.
export async function getGroupsNews(userId, groupIds, { withReading = false } = {}) {
  const news = Object.fromEntries(
    groupIds.map((id) => [id, { othersRead: 0, prayers: 0, testimonies: 0 }])
  )
  if (!groupIds.length) return news
  const since = new Date(Date.now() - 7 * 86400000).toISOString()
  const shared = () =>
    supabase
      .from('prayer_requests')
      .select('shared_group_id')
      .in('shared_group_id', groupIds)
      .eq('visibility', 'shared')
      .neq('user_id', userId)
  const [prayers, testimonies, counts] = await Promise.all([
    shared().eq('status', 'active').gte('created_at', since),
    shared().eq('status', 'answered').eq('testimony_shared', true).gte('answered_at', since),
    withReading ? getGroupReadingCounts(groupIds).catch(() => ({})) : {},
  ])
  for (const p of prayers.data ?? []) news[p.shared_group_id].prayers++
  for (const p of testimonies.data ?? []) news[p.shared_group_id].testimonies++
  for (const id of groupIds) news[id].othersRead = counts[id] ?? 0
  return news
}

// Detalle de un grupo: datos + lista de miembros (con display_name vía 0004).
export async function getGroupDetail(groupId) {
  const { data: group, error: ge } = await supabase
    .from('groups')
    .select('*')
    .eq('id', groupId)
    .single()
  if (ge) throw ge

  // '*' a propósito: incluye follow_plan cuando la migración 0028 está aplicada
  // y no rompe el detalle si todavía no lo está (mismo criterio que el grupo).
  const { data: members, error: me } = await supabase
    .from('group_members')
    .select('*')
    .eq('group_id', groupId)
    .order('joined_at', { ascending: true })
  if (me) throw me

  const ids = members.map((m) => m.user_id)
  let names = {}
  if (ids.length) {
    const { data: profs, error: pe } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url')
      .in('id', ids)
    if (pe) throw pe
    names = Object.fromEntries(profs.map((p) => [p.id, p.display_name]))
    for (const p of profs) profileAvatars.set(p.id, p.avatar_url ?? null)
  }
  return {
    group,
    members: members.map((m) => ({ ...m, display_name: names[m.user_id] || null, avatar_url: avatarOf(m.user_id) })),
  }
}

// --- RPCs (security definer, ver migración 0005) ---
export async function createGroup(name) {
  const { data, error } = await supabase.rpc('create_group', { p_name: name })
  if (error) throw dbError(error)
  dropCache('grupos:', 'oracion:', 'deck:')
  return data
}

export async function joinGroupByCode(code) {
  const { data, error } = await supabase.rpc('join_group_by_code', { p_code: code })
  if (error) throw dbError(error)
  dropCache('grupos:', 'oracion:', 'deck:')
  // Código inexistente: el RPC puede devolver null o una fila con id null
  // (RETURNS TABLE sin matches). Normalizamos a null para que ningún caller
  // navegue a /grupos/null creyendo que se unió.
  return data && data.id != null ? data : null
}

// Entrar y, si no hay plan propio, leer con el grupo: la invitación promete «leen lo
// mismo cada día» y sin esto Hoy queda vacío. Con plan propio se elige en la sala.
// Si solo falla sumarse a la lectura, la entrada vale igual: Hoy la vuelve a ofrecer.
export async function joinGroupAndRead(code, profile) {
  const g = await joinGroupByCode(code)
  if (g?.plan_id && profile && !profile.active_plan_id) await followGroupPlan(g.id, true).catch(() => {})
  return g
}

// Vista previa de invitación SIN sesión (migración 0032): solo nombre y cantidad
// de miembros, para que la bienvenida pueda decir "Te invitaron a {grupo}" antes
// del registro. Devuelve null si el código no existe.
export async function peekGroupByCode(code) {
  const { data, error } = await supabase.rpc('peek_group_by_code', { p_code: code })
  if (error) throw dbError(error)
  const row = Array.isArray(data) ? data[0] : data
  return row && row.name != null ? row : null
}

export async function regenerateInviteCode(groupId) {
  const { data, error } = await supabase.rpc('regenerate_invite_code', { p_group_id: groupId })
  if (error) throw dbError(error)
  return data
}

export async function removeMember(groupId, userId) {
  const { error } = await supabase.rpc('remove_member', { p_group_id: groupId, p_user_id: userId })
  if (error) throw dbError(error)
  dropCache('grupos:', 'oracion:', 'deck:')
}

// Salir de un grupo (no-owner): borra la propia membresía. La RLS lo permite
// (policy "leave or owner removes": user_id = auth.uid()). El owner no usa esto
// —para irse debe reasignar/borrar el grupo, o eliminar la cuenta.
export async function leaveGroup(groupId, userId) {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId)
  if (error) throw dbError(error)
  dropCache('grupos:', 'oracion:', 'deck:')
}

// Elimina el grupo (solo el administrador: lo exige la policy `groups owner delete`).
// Los miembros y los pedidos compartidos en él se van por cascada. Si no se borró
// ninguna fila (sin permiso), lanza para que la pantalla no crea que salió bien.
export async function deleteGroup(groupId) {
  const { data, error } = await supabase.from('groups').delete().eq('id', groupId).select('id')
  if (error) throw dbError(error)
  dropCache('grupos:', 'oracion:', 'deck:')
  if (!data?.length) throw new Error('No se pudo eliminar el grupo')
}

// "Míos": todos los pedidos del usuario (privados y compartidos).
// Para los compartidos añade intercessor_count con una query batch (no N+1).
export async function getMyPrayers(userId, { limit = 200 } = {}) {
  const { data, error } = await supabase
    .from('prayer_requests')
    .select('*, group:groups(name)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw dbError(error)

  const sharedIds = data.filter((p) => p.visibility === 'shared').map((p) => p.id)
  let countMap = {}
  if (sharedIds.length) {
    const { data: ints } = await supabase
      .from('prayer_intercessions')
      .select('prayer_id')
      .in('prayer_id', sharedIds)
    for (const r of ints ?? []) countMap[r.prayer_id] = (countMap[r.prayer_id] || 0) + 1
  }
  return data.map((p) => ({ ...p, intercessor_count: countMap[p.id] ?? 0 }))
}

// "De mis grupos": pedidos compartidos por OTROS a grupos a los que pertenezco.
// Adjunta nombre del autor, intercessor_count y si yo ya oro (batch, no N+1).
export async function getGroupPrayers(userId, { limit = 200 } = {}) {
  const { data, error } = await supabase
    .from('prayer_requests')
    .select('*, group:groups(name)')
    .eq('visibility', 'shared')
    .eq('status', 'active')
    .neq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw dbError(error)
  // RLS ya limita a pedidos de grupos donde soy miembro. Solo activos: los
  // respondidos viven en Testimonios, no se acumulan en "De mis grupos".
  // Nombres de autores e intercesiones no dependen entre sí: van en paralelo
  // (antes eran dos viajes seguidos después del primero).
  const authorIds = [...new Set(data.map((p) => p.user_id))]
  const [profRes, intsRes] = await Promise.all([
    authorIds.length
      ? supabase.from('profiles').select('id, display_name').in('id', authorIds)
      : { data: [] },
    data.length
      ? supabase.from('prayer_intercessions').select('prayer_id, user_id').in('prayer_id', data.map((p) => p.id))
      : { data: [] },
  ])
  if (profRes.error) throw profRes.error
  const names = Object.fromEntries((profRes.data ?? []).map((p) => [p.id, p.display_name]))
  const countMap = {}
  // Por cuáles ya estoy orando (la RLS deja ver quién ora a quien ve el pedido).
  const mineSet = new Set()
  for (const r of intsRes.data ?? []) {
    countMap[r.prayer_id] = (countMap[r.prayer_id] || 0) + 1
    if (r.user_id === userId) mineSet.add(r.prayer_id)
  }
  return data.map((p) => ({
    ...p,
    author_name: names[p.user_id] || null,
    intercessor_count: countMap[p.id] ?? 0,
    i_intercede: mineSet.has(p.id),
  }))
}

// Computa la fecha de vencimiento según el tipo de duración elegido.
// 'forever' → null (sin vencimiento); el resto suma días desde ahora.
function computeExpiresAt(durationType) {
  return expiresAtFor(durationType)
}

export async function createPrayer({ userId, title, description, visibility, groupId, durationType = 'forever', categoryId = null }) {
  const row = {
    user_id: userId,
    title: title.trim(),
    description: description?.trim() || null,
    visibility,
    shared_group_id: visibility === 'shared' ? groupId : null,
    duration_type: durationType,
    expires_at: computeExpiresAt(durationType),
  }
  // Solo se manda si hay: así crear sigue andando sin la migración 0045.
  if (categoryId) row.category_id = categoryId
  const { data, error } = await supabase.from('prayer_requests').insert(row).select().single()
  if (error) throw dbError(error)
  dropCache(...PRAYER_CACHES)
  return data
}

export async function updatePrayer(id, patch) {
  const { data, error } = await supabase
    .from('prayer_requests')
    .update(patch)
    .eq('id', id)
    .select()
    .single()
  if (error) throw dbError(error)
  dropCache(...PRAYER_CACHES)
  return data
}

export async function deletePrayer(id) {
  const { error } = await supabase.from('prayer_requests').delete().eq('id', id)
  if (error) throw dbError(error)
  dropCache(...PRAYER_CACHES)
}

// Categorías propias de pedidos (migración 0045): dos niveles como mucho.
// Si la tabla todavía no existe (migración sin aplicar), devuelve null: Oración
// sigue andando como lista simple y el formulario no ofrece categorías.
export async function getPrayerCategories(userId) {
  const { data, error } = await supabase
    .from('prayer_categories')
    .select('id, name, parent_id, created_at')
    .eq('user_id', userId)
    .order('name', { ascending: true })
  if (error) return null
  return data
}

export async function createPrayerCategory({ name, parentId = null }) {
  const { data, error } = await supabase
    .from('prayer_categories')
    .insert({ name: name.trim(), parent_id: parentId })
    .select('id, name, parent_id, created_at')
    .single()
  if (error) throw dbError(error)
  dropCache('oracion:', 'deck:')
  return data
}

export async function updatePrayerCategory(id, { name, parentId }) {
  const { error } = await supabase
    .from('prayer_categories')
    .update({ name: name.trim(), parent_id: parentId ?? null })
    .eq('id', id)
  if (error) throw dbError(error)
  dropCache('oracion:', 'deck:')
}

export async function deletePrayerCategory(id) {
  const { error } = await supabase.from('prayer_categories').delete().eq('id', id)
  if (error) throw dbError(error)
  dropCache('oracion:', 'deck:')
}

// Eliminar cuenta (Tarea 7 — RPC security definer, ver migración 0006).
// Reasigna/borra grupos propios y borra al usuario (cascade hace el resto).
export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_account')
  if (error) throw dbError(error)
}

// Sugerencia o reporte de error desde Ajustes › "Quién hace la app" (migración
// 0034). `context` = feedbackContext() de lib/developer.js: versión + dispositivo.
export async function sendFeedback({ userId, kind, body, context }) {
  const { error } = await supabase
    .from('app_feedback')
    .insert({ user_id: userId, kind, body: body.trim(), ...context })
  if (error) throw dbError(error)
}

// Todos los días de un plan (para el detalle del plan: listado día-por-día).
export async function getPlanDays(planId) {
  const { data, error } = await supabase
    .from('plan_days')
    .select('day_number, refs')
    .eq('plan_id', planId)
    .order('day_number', { ascending: true })
  if (error) throw dbError(error)
  return data
}

// ============================================================================
// Fase 2 — Vida del pedido compartido (intercesión, testimonios, stats).
// Requiere la migración 0007.
// ============================================================================

// (Sin nombre se devuelve null: la vista resuelve el respaldo con t('common.someone'),
// así sigue el idioma elegido.)
// Resuelve display_name para un set de user_ids → { id: nombre }. RLS de
// co-miembros (0004) permite ver el nombre de quienes comparten grupo conmigo.
async function namesFor(userIds) {
  const ids = [...new Set(userIds)]
  if (!ids.length) return {}
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .in('id', ids)
  if (error) throw dbError(error)
  for (const p of data) profileAvatars.set(p.id, p.avatar_url ?? null)
  return Object.fromEntries(data.map((p) => [p.id, p.display_name]))
}

// Foto de perfil (migración 0037) de quien ya pasó por namesFor / el detalle de
// un grupo: las listas la adjuntan junto al nombre.
const profileAvatars = new Map()
export const avatarOf = (userId) => profileAvatars.get(userId) ?? null

// Quiénes están orando por un pedido (orden de adhesión). Devuelve [{user_id, display_name}].
export async function getIntercessors(prayerId) {
  const { data, error } = await supabase
    .from('prayer_intercessions')
    .select('user_id, created_at')
    .eq('prayer_id', prayerId)
    .order('created_at', { ascending: true })
  if (error) throw dbError(error)
  const names = await namesFor(data.map((r) => r.user_id))
  return data.map((r) => ({ user_id: r.user_id, display_name: names[r.user_id] || null, avatar_url: avatarOf(r.user_id) }))
}

// Detalle de un pedido compartido (vista "estoy orando"): el pedido + grupo +
// autor + lista de intercesores + historia (actualizaciones del autor) + si el
// usuario actual ya intercede.
export async function getPrayerDetail(prayerId, userId) {
  const { data: p, error } = await supabase
    .from('prayer_requests')
    .select('*, group:groups(id, name)')
    .eq('id', prayerId)
    .single()
  if (error) throw dbError(error)

  const [names, intercessors, updates, privateAnswer] = await Promise.all([
    namesFor([p.user_id]),
    getIntercessors(prayerId),
    // Sin la migración 0026 la tabla no existe: el detalle degrada sin historia
    // en vez de romperse entero.
    getPrayerUpdates(prayerId).catch(() => []),
    p.user_id === userId ? getPrivateAnswer(prayerId) : Promise.resolve(undefined),
  ])
  const rx = p.testimony && p.testimony_shared ? await getTestimonyReactions([p.id], userId) : null
  return {
    ...p,
    author_name: names[p.user_id] || null,
    intercessors,
    intercessor_count: intercessors.length,
    i_intercede: intercessors.some((x) => x.user_id === userId),
    updates,
    reactions: rx ? rx.get(p.id) : null,
    // Respuesta sin compartir (0046), solo para el autor. undefined = la tabla no
    // existe todavía (la app sigue con el modo provisorio); null = no hay.
    private_answer: privateAnswer,
  }
}

// Respuestas que no se comparten (migración 0046): viven en una tabla que solo
// lee el autor. El trigger de la base muda solo a esta tabla cualquier texto que
// se guarde en prayer_requests.testimony sin compartir; acá solo se lee y se borra.
// Devuelve el texto, null si no hay, o undefined si la tabla todavía no existe.
export async function getPrivateAnswer(prayerId) {
  const { data, error } = await supabase
    .from('prayer_answer_private')
    .select('body')
    .eq('prayer_id', prayerId)
    .maybeSingle()
  if (error) return undefined
  return data?.body ?? null
}

export async function deletePrivateAnswer(prayerId) {
  const { error } = await supabase.from('prayer_answer_private').delete().eq('prayer_id', prayerId)
  if (error) throw dbError(error)
  dropCache('oracion:', 'deck:')
}

// Historia del pedido: actualizaciones del autor, más antiguas primero
// (se lee como una cronología). Requiere la migración 0026.
export async function getPrayerUpdates(prayerId) {
  const { data, error } = await supabase
    .from('prayer_updates')
    .select('id, body, created_at')
    .eq('prayer_id', prayerId)
    .order('created_at', { ascending: true })
  if (error) throw dbError(error)
  return data ?? []
}

// Agrega una actualización al pedido (solo el autor; la RLS lo garantiza).
export async function addPrayerUpdate(prayerId, userId, body) {
  const { data, error } = await supabase
    .from('prayer_updates')
    .insert({ prayer_id: prayerId, user_id: userId, body: body.trim() })
    .select()
    .single()
  if (error) throw dbError(error)
  dropCache('oracion:', 'deck:')
  return data
}

// Borra una actualización propia.
export async function deletePrayerUpdate(id) {
  const { error } = await supabase.from('prayer_updates').delete().eq('id', id)
  if (error) throw dbError(error)
  dropCache('oracion:', 'deck:')
}

// Si la consulta tira en vez de devolver el error, el toque igual se cierra: si no, el
// pedido quedaría bloqueado como «guardando».
const asError = (error) => ({ error })

// Marca "estoy orando por esto". Idempotente (UNIQUE prayer+user).
// El toque queda anotado (prayerTaps.js) para que una lista pedida antes no lo pise.
export async function addIntercession(prayerId, userId) {
  const end = beginTap(userId, prayerId, true)
  const { error } = await supabase
    .from('prayer_intercessions')
    .upsert(
      { prayer_id: prayerId, user_id: userId },
      { onConflict: 'prayer_id,user_id', ignoreDuplicates: true }
    )
    .then((r) => r, asError)
  end(!error)
  // La copia de la sala no se borra: al volver se le suma este toque (GroupDetail) y se
  // pinta al instante. Si falló sí, porque puede tenerlo sumado.
  dropCache(...(error ? PRAYER_CACHES : ['oracion:', 'deck:']))
  if (error) throw dbError(error)
}

// Retira la propia intercesión.
export async function removeIntercession(prayerId, userId) {
  const end = beginTap(userId, prayerId, false)
  const { error } = await supabase
    .from('prayer_intercessions')
    .delete()
    .eq('prayer_id', prayerId)
    .eq('user_id', userId)
    .then((r) => r, asError)
  end(!error)
  // La copia de la sala no se borra: al volver se le suma este toque (GroupDetail) y se
  // pinta al instante. Si falló sí, porque puede tenerlo sumado.
  dropCache(...(error ? PRAYER_CACHES : ['oracion:', 'deck:']))
  if (error) throw dbError(error)
}

// Pedidos activos propios con más de `days` días sin acompañarse (contados desde
// last_reviewed_at si existe, o desde created_at).
export async function getPrayersToReview(userId, days = 30) {
  const { data, error } = await supabase
    .from('prayer_requests')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: true })
  if (error) throw dbError(error)
  return data.filter((p) => needsReview(p, Date.now(), days))
}

// Cuándo oré por última vez por cada pedido (migración 0052): Map id → fecha. Sin la
// tabla, vacío: la ronda queda en el orden de antes.
async function getLastPrayed(userId) {
  const { data } = await supabase.from('prayer_prayed').select('prayer_id, last_prayed_at').eq('user_id', userId)
  return new Map((data ?? []).map((r) => [r.prayer_id, r.last_prayed_at]))
}

// «Amén»: hoy oré por este pedido. No es haberlo revisado: «¿Cómo sigue?» sigue ahí.
export async function recordPrayed(userId, prayerId) {
  const { error } = await supabase
    .from('prayer_prayed')
    .upsert(
      { user_id: userId, prayer_id: prayerId, last_prayed_at: new Date().toISOString() },
      { onConflict: 'user_id,prayer_id' }
    )
  if (error && error.code !== 'PGRST205' && error.code !== '42P01') throw dbError(error)
  dropCache('deck:')
}

// Mazo de "Orar ahora": pedidos activos para recorrer uno a uno. Los de OTROS
// (compartidos a mis grupos — ahí mi oración se registra como intercesión) y los
// MÍOS, cada lado empezando por los que hace más que no oro (ver prayerExpiry.js).
// Los respondidos no entran. Cada item lleva su última actualización ("cómo
// sigue") si existe.
export async function getPrayerDeck(userId) {
  const [others, mineAll, prayed] = await Promise.all([
    getGroupPrayers(userId),
    getMyPrayers(userId),
    getLastPrayed(userId),
  ])
  const dated = (list) => list.map((p) => ({ ...p, last_prayed_at: prayed.get(p.id) ?? null }))
  const mine = orderMyDeck(dated(mineAll.filter((p) => p.status === 'active')))
  const othersSorted = orderOthersDeck(dated(others))

  const deck = [
    ...othersSorted.map((p) => ({ ...p, mine: false })),
    ...mine.map((p) => ({ ...p, mine: true })),
  ]

  // Última actualización por pedido (batch). Sin la migración 0026 la tabla no
  // existe y la query devuelve error → sin historia, sin romper el mazo.
  const ids = deck.map((p) => p.id)
  const latest = {}
  if (ids.length) {
    const { data } = await supabase
      .from('prayer_updates')
      .select('prayer_id, body, created_at')
      .in('prayer_id', ids)
      .order('created_at', { ascending: false })
    for (const u of data ?? []) {
      if (!latest[u.prayer_id]) latest[u.prayer_id] = u // el primero = el más reciente
    }
  }
  return deck.map((p) => ({ ...p, latest_update: latest[p.id] ?? null }))
}

// "Sigue igual": reinicia el reloj de revisión sin cambiar el estado. Si el pedido
// ya había vencido, también renueva su vencimiento (ver reviewedPatch).
export async function markPrayerReviewed(id) {
  const { data: current, error: readError } = await supabase
    .from('prayer_requests')
    .select('duration_type, expires_at')
    .eq('id', id)
    .maybeSingle()
  if (readError) throw dbError(readError)
  const { error } = await supabase
    .from('prayer_requests')
    .update(reviewedPatch(current))
    .eq('id', id)
  if (error) throw dbError(error)
  dropCache('oracion:', 'deck:')
}

// Testimonios de un grupo: pedidos compartidos, respondidos y marcados para
// compartir, más recientes primero. Incluye el nombre del autor.
// Reacciones a testimonios (migración 0040): una por persona y testimonio. Devuelve
// un Map prayerId → { counts: {amen, gloria, alegria}, mine: kind|null }, o null si
// la tabla todavía no existe (la vista entonces no ofrece reacciones).
export const TESTIMONY_REACTIONS = ['amen', 'gloria', 'alegria']
export async function getTestimonyReactions(prayerIds, userId) {
  if (!prayerIds.length) return new Map()
  const { data, error } = await supabase
    .from('testimony_reactions')
    .select('prayer_id, user_id, kind')
    .in('prayer_id', prayerIds)
  if (error) return null
  const out = new Map(prayerIds.map((id) => [id, { counts: { amen: 0, gloria: 0, alegria: 0 }, mine: null }]))
  for (const r of data) {
    const e = out.get(r.prayer_id)
    if (!e || !(r.kind in e.counts)) continue
    e.counts[r.kind] += 1
    if (r.user_id === userId) e.mine = r.kind
  }
  return out
}

// Reaccionar (kind) o quitar la propia reacción (kind = null).
export async function setTestimonyReaction(prayerId, userId, kind) {
  const q = supabase.from('testimony_reactions')
  const { error } = kind
    ? await q.upsert({ prayer_id: prayerId, user_id: userId, kind }, { onConflict: 'prayer_id,user_id' })
    : await q.delete().eq('prayer_id', prayerId).eq('user_id', userId)
  if (error) throw dbError(error)
}

export async function getGroupTestimonies(groupId, userId, { limit = 50, before = null } = {}) {
  let q = supabase
    .from('prayer_requests')
    .select('*')
    .eq('shared_group_id', groupId)
    .eq('visibility', 'shared')
    .eq('status', 'answered')
    .eq('testimony_shared', true)
    .order('answered_at', { ascending: false })
    .limit(limit)
  if (before) q = q.lt('answered_at', before)
  const { data, error } = await q
  if (error) throw dbError(error)
  const names = await namesFor(data.map((p) => p.user_id))
  const rx = await getTestimonyReactions(data.map((p) => p.id), userId)
  return data.map((p) => ({ ...p, author_name: names[p.user_id] || null, reactions: rx ? rx.get(p.id) : null }))
}

// Datos mínimos de un grupo (para encabezados; RLS permite ver mis grupos).
export async function getGroup(groupId) {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name')
    .eq('id', groupId)
    .single()
  if (error) throw dbError(error)
  return data
}

export async function renameGroup(groupId, name) {
  const { error } = await supabase.rpc('rename_group', { p_group_id: groupId, p_name: name })
  if (error) throw dbError(error)
  dropCache('grupos:', 'oracion:', 'deck:')
}

// Cada cuánto se junta el grupo: meeting = { every: 1–12, unit: 'week'|'month' }
// o null para «todavía no lo definimos». Solo el administrador (el RPC valida).
// Requiere la migración 0042.
export async function setGroupMeeting(groupId, meeting) {
  const { error } = await supabase.rpc('set_group_meeting', {
    p_group_id: groupId,
    p_every: meeting?.every ?? null,
    p_unit: meeting?.unit ?? null,
  })
  if (error) throw dbError(error)
}

// Fija (o quita, con planId null) el plan común del grupo. Solo el administrador
// (el RPC valida adentro). startDate = el "hoy" local del que lo elige, que pasa
// a ser el día 1 del grupo. Requiere la migración 0027.
export async function setGroupPlan(groupId, planId, startDate = null) {
  const { error } = await supabase.rpc('set_group_plan', {
    p_group_id: groupId,
    p_plan_id: planId,
    p_start_date: startDate,
  })
  if (error) throw dbError(error)
}

// Prende/apaga MI seguimiento del plan del grupo como lectura adicional (el modo
// liviano: aparece en Hoy con el día que dicta el calendario del grupo, sin racha
// ni progreso propio). Solo toca la propia membresía. Requiere la migración 0028.
export async function followGroupPlan(groupId, follow) {
  const { error } = await supabase.rpc('follow_group_plan', {
    p_group_id: groupId,
    p_follow: follow,
  })
  if (error) throw dbError(error)
}

// ¿Ya marqué ese día de ese plan desde que el grupo lo empezó? (en reading_progress,
// con el plan_id del grupo — así la cuenta del grupo incluye la lectura secundaria).
async function hasReadDay(userId, planId, dayNumber, since) {
  const { data, error } = await supabase
    .from('reading_progress')
    .select('day_number')
    .eq('user_id', userId)
    .eq('plan_id', planId)
    .eq('day_number', dayNumber)
    .gte('completed_on', since)
    .maybeSingle()
  return !error && !!data
}

// Lecturas de grupo que sigo como adicionales, listas para las filas de Hoy:
// por cada grupo seguido con plan vigente, el día que dicta SU calendario y si
// ya lo marqué. Los planes terminados no vienen: en Hoy serían ruido (el cierre
// se ve en el detalle del grupo). Incluye las refs del día para que la fila de
// Hoy diga QUÉ leer sin abrir la vista de lectura.
// Trae de hoy a unos días más, para que también se pueda leer sin señal: la forma está
// en keptReadings.js, que arma las filas.
export async function fetchGroupReadings(userId) {
  const { data, error } = await supabase
    .from('group_members')
    .select('group:groups(id, name, plan_id, plan_start_date)')
    .eq('user_id', userId)
    .eq('follow_plan', true)
  if (error) throw dbError(error)

  const groups = (data ?? []).map((r) => r.group).filter((g) => g && g.plan_id && g.plan_start_date)
  if (!groups.length) return { groups, plans: {}, refs: {}, read: [], readOn: {} }

  const planIds = [...new Set(groups.map((g) => g.plan_id))]
  const dayNumbers = [
    ...new Set(groups.flatMap((g) => Array.from({ length: KEEP_DAYS }, (_, i) => dayNumberFor(g.plan_start_date) + i))),
  ]
  const [plans, progress, days] = await Promise.all([
    supabase.from('reading_plans').select('id, name, slug, duration_days').in('id', planIds),
    supabase
      .from('reading_progress')
      .select('plan_id, day_number, completed_on')
      .eq('user_id', userId)
      .in('plan_id', planIds)
      .in('day_number', dayNumbers),
    supabase.from('plan_days').select('plan_id, day_number, refs').in('plan_id', planIds).in('day_number', dayNumbers),
  ])
  const failed = plans.error ?? progress.error ?? days.error
  if (failed) throw dbError(failed)
  const key = (r) => `${r.plan_id}:${r.day_number}`
  return {
    groups,
    plans: Object.fromEntries(plans.data.map((p) => [p.id, p])),
    refs: Object.fromEntries(days.data.map((d) => [key(d), d.refs])),
    read: progress.data.map(key),
    readOn: Object.fromEntries(progress.data.map((r) => [key(r), r.completed_on])),
  }
}

// La lectura del día de UN grupo, para su vista de lectura (/grupos/:id/lectura):
// grupo + plan + día del calendario del grupo + refs + si ya lo marqué. Devuelve
// null si el grupo no tiene plan (la vista vuelve al detalle del grupo).
// `group` (opcional): el grupo ya cargado, para no volver a pedirlo.
export async function getGroupReadingDay(groupId, userId, group = null) {
  let g = group
  if (!g) {
    const { data, error } = await supabase
      .from('groups')
      .select('id, name, plan_id, plan_start_date')
      .eq('id', groupId)
      .single()
    if (error) throw dbError(error)
    g = data
  }
  if (!g.plan_id || !g.plan_start_date) return null

  const day = dayNumberFor(g.plan_start_date)
  if (day < 1) return null
  const plan = await getPlan(g.plan_id)
  const finished = day > plan.duration_days
  const [planDay, read] = finished
    ? [null, false]
    : await Promise.all([getPlanDay(g.plan_id, day), hasReadDay(userId, g.plan_id, day, g.plan_start_date)])
  return {
    groupId: g.id,
    groupName: g.name,
    planId: g.plan_id,
    planName: plan.name,
    planSlug: plan.slug,
    planStartDate: g.plan_start_date,
    day: Math.min(day, plan.duration_days),
    totalDays: plan.duration_days,
    finished,
    refs: planDay?.refs ?? [],
    read,
  }
}

// Pedidos compartidos del grupo con sus intercesores (para la vista pastoral del owner).
// Hace 3 queries en lugar de N+1.
export async function getGroupPrayersWithIntercessors(groupId, { limit = 200 } = {}) {
  const { data: prayers, error } = await supabase
    .from('prayer_requests')
    .select('id, title, status, user_id, created_at')
    .eq('shared_group_id', groupId)
    .eq('visibility', 'shared')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw dbError(error)
  if (!prayers.length) return []

  const prayerIds = prayers.map((p) => p.id)
  const { data: intercessions, error: ie } = await supabase
    .from('prayer_intercessions')
    .select('prayer_id, user_id, created_at')
    .in('prayer_id', prayerIds)
    .order('created_at', { ascending: true })
  if (ie) throw ie

  const allIds = [
    ...new Set([...prayers.map((p) => p.user_id), ...intercessions.map((i) => i.user_id)]),
  ]
  const names = await namesFor(allIds)

  const interByPrayer = {}
  for (const i of intercessions) {
    if (!interByPrayer[i.prayer_id]) interByPrayer[i.prayer_id] = []
    interByPrayer[i.prayer_id].push({
      user_id: i.user_id,
      display_name: names[i.user_id] || null,
      avatar_url: avatarOf(i.user_id),
    })
  }

  return prayers.map((p) => ({
    ...p,
    author_name: names[p.user_id] || null,
    intercessors: interByPrayer[p.id] || [],
  }))
}

// ============================================================================
// Fase 3 — Reflexión de una línea ("Mi camino"). Requiere la migración 0015.
// La nota es el "fruto" de la lectura en palabras del usuario, NO la Escritura.
// ============================================================================

// Caché en memoria de la última reflexión conocida por usuario+plan+día+ciclo. Deja
// que la pantalla Hoy pinte el botón correcto ("Editar tu nota") al instante al
// volver, sin el parpadeo de mostrar primero "Anotá…", mientras getReflection
// revalida por detrás (stale-while-revalidate). Vive en memoria: se vacía al
// recargar la página.
//   ausente (undefined) = nunca cargado   null = sin nota   objeto = hay nota
const reflectionCache = new Map()
const reflectionKey = (userId, planId, dayNumber, cycle = 0) =>
  `${userId}:${planId}:${dayNumber}:${cycle}`

// Última reflexión conocida sin tocar la red. undefined = todavía no lo sabemos.
export function getCachedReflection(userId, planId, dayNumber, cycle = 0) {
  return reflectionCache.get(reflectionKey(userId, planId, dayNumber, cycle))
}

// Compatibilidad durante el despliegue de la migración 0033 (columna `cycle`):
// si todavía no existe, se cae al comportamiento anterior (sin ciclo).
function missingCycle(error) {
  if (!/cycle/i.test(error?.message || '')) return false
  return error?.code === '42703' || error?.code === 'PGRST204'
}

// Reflexión del usuario para un día puntual del plan y ciclo (null si no hay).
export async function getReflection(userId, planId, dayNumber, cycle = 0) {
  const base = () =>
    supabase
      .from('reading_reflections')
      .select('id, plan_id, day_number, body, created_at, updated_at')
      .eq('user_id', userId)
      .eq('plan_id', planId)
      .eq('day_number', dayNumber)
  let { data, error } = await base().eq('cycle', cycle).maybeSingle()
  if (missingCycle(error)) {
    const legacy = await base().maybeSingle()
    data = legacy.data
    error = legacy.error
  }
  if (error) throw dbError(error)
  reflectionCache.set(reflectionKey(userId, planId, dayNumber, cycle), data ?? null)
  return data
}

// Crea o actualiza la reflexión del día (una por usuario+plan+día+ciclo).
// `createdAt`: cuándo se escribió, si se sube más tarde (offline.js).
export async function upsertReflection(userId, planId, dayNumber, body, cycle = 0, createdAt) {
  const row = {
    user_id: userId,
    plan_id: planId,
    day_number: dayNumber,
    body: body.trim(),
    updated_at: new Date().toISOString(),
    ...(createdAt ? { created_at: createdAt } : {}),
  }
  let { data, error } = await supabase
    .from('reading_reflections')
    .upsert({ ...row, cycle }, { onConflict: 'user_id,plan_id,day_number,cycle' })
    .select()
    .single()
  if (missingCycle(error)) {
    const legacy = await supabase
      .from('reading_reflections')
      .upsert(row, { onConflict: 'user_id,plan_id,day_number' })
      .select()
      .single()
    data = legacy.data
    error = legacy.error
  }
  if (error) throw dbError(error)
  reflectionCache.set(reflectionKey(userId, planId, dayNumber, cycle), data)
  return data
}

// Borra la reflexión de un día (del ciclo indicado).
export async function deleteReflection(userId, planId, dayNumber, cycle = 0) {
  const base = () =>
    supabase
      .from('reading_reflections')
      .delete()
      .eq('user_id', userId)
      .eq('plan_id', planId)
      .eq('day_number', dayNumber)
  let { error } = await base().eq('cycle', cycle)
  if (missingCycle(error)) ({ error } = await base())
  if (error) throw dbError(error)
  reflectionCache.set(reflectionKey(userId, planId, dayNumber, cycle), null)
}

// Diario cross-plan, más recientes primero. Paginación por cursor de created_at
// (pasá el created_at de la última entrada como `before` para traer las siguientes).
export async function getReflectionJournal(userId, { limit = 30, before = null } = {}) {
  const build = (cols) => {
    let q = supabase
      .from('reading_reflections')
      .select(cols)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit)
    if (before) q = q.lt('created_at', before)
    return q
  }
  let { data, error } = await build('id, plan_id, day_number, cycle, body, created_at, plan:reading_plans(name, slug)')
  if (missingCycle(error)) {
    ;({ data, error } = await build('id, plan_id, day_number, body, created_at, plan:reading_plans(name, slug)'))
  }
  if (error) throw dbError(error)
  // El pasaje de cada nota: los días de plan, en una sola consulta. Si falla, el
  // diario se ve igual, con «Día N».
  const refs = new Map()
  if (data.length) {
    const days = await supabase
      .from('plan_days')
      .select('plan_id, day_number, refs')
      .in('plan_id', [...new Set(data.map((r) => r.plan_id))])
      .in('day_number', [...new Set(data.map((r) => r.day_number))])
    for (const d of days.data ?? []) refs.set(`${d.plan_id}:${d.day_number}`, d.refs)
  }
  return data.map((r) => ({
    id: r.id,
    plan_id: r.plan_id,
    plan_name: r.plan?.name ?? null,
    plan_slug: r.plan?.slug ?? null,
    day_number: r.day_number,
    cycle: r.cycle ?? 0,
    refs: refs.get(`${r.plan_id}:${r.day_number}`) ?? null,
    body: r.body,
    created_at: r.created_at,
  }))
}

// ============================================================================
// Fase 3 — Presencia de lectura en el grupo ("de panel a sala"). Requiere 0017.
// ============================================================================

// Cuántas otras personas leyeron la lectura de hoy de cada grupo: { [groupId]: n }.
// Un número, sin nombres (migración 0050). Recíproco: sin compartir la tuya no llega
// nada, y tampoco en grupos donde comparten menos de cuatro.
export async function getGroupReadingCounts(groupIds) {
  const { data, error } = await supabase.rpc('group_reading_counts', { p_group_ids: groupIds })
  if (error) throw dbError(error)
  return Object.fromEntries((data ?? []).map((r) => [r.group_id, r.others]))
}

// Para quien lidera: hace cuántos días leyó cada persona que comparte su lectura,
// { [userId]: días }. Quien no leyó en la semana o no comparte no aparece.
export async function getGroupLastRead(groupId) {
  const { data, error } = await supabase.rpc('group_last_read', { p_group_id: groupId })
  if (error) throw dbError(error)
  return Object.fromEntries((data ?? []).map((r) => [r.user_id, r.days_ago]))
}

// Pedidos activos compartidos de UN grupo (la "sala", visible a todos los
// miembros; la RLS permite ver los shared del grupo). Incluye los propios. Con
// nombre del autor e intercessor_count (batch, no N+1).
export async function getGroupActivePrayers(groupId, { limit = 200 } = {}) {
  const { data, error } = await supabase
    .from('prayer_requests')
    .select('*, group:groups(name)')
    .eq('shared_group_id', groupId)
    .eq('visibility', 'shared')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw dbError(error)

  if (!data.length) return []

  // Autores e intercesores se resuelven en una sola consulta de nombres.
  const { data: ints } = await supabase
    .from('prayer_intercessions')
    .select('prayer_id, user_id')
    .in('prayer_id', data.map((p) => p.id))
  const names = await namesFor([...data.map((p) => p.user_id), ...(ints ?? []).map((i) => i.user_id)])
  const interByPrayer = {}
  for (const i of ints ?? []) {
    ;(interByPrayer[i.prayer_id] ??= []).push({
      user_id: i.user_id,
      display_name: names[i.user_id] || null,
      avatar_url: avatarOf(i.user_id),
    })
  }

  return data.map((p) => ({
    ...p,
    author_name: names[p.user_id] || null,
    intercessors: interByPrayer[p.id] || [],
    intercessor_count: (interByPrayer[p.id] || []).length,
  }))
}

// ---- Panel admin (solo dueño) ---------------------------------------------
// Ambas llaman a funciones SECURITY DEFINER gated por email en el servidor
// (migración 0021). Si el que llama no es el dueño, Postgres lanza "no autorizado".

// Resumen general: usuarios, instalaciones, activos, planes y países.
export async function getAdminOverview() {
  const { data, error } = await supabase.rpc('admin_overview')
  if (error) throw dbError(error)
  return data
}

// Serie de altas por día para los últimos `days` días.
export async function getAdminSignupsSeries(days = 30) {
  const { data, error } = await supabase.rpc('admin_signups_series', { days })
  if (error) throw dbError(error)
  return data || []
}

// Embudo de onboarding (migración 0035): dispositivos distintos por paso 'ob_*'
// en los últimos `days` días, en el orden del recorrido.
export async function getAdminOnboardingFunnel(days = 30) {
  const { data, error } = await supabase.rpc('admin_onboarding_funnel', { days })
  if (error) throw dbError(error)
  return data || []
}

// Sugerencias y reportes de error (migración 0034), más recientes primero.
// No es RPC: lee la tabla directo, y la policy "feedback admin reads" solo deja
// pasar el select a is_admin(); cualquier otro usuario recibe una lista vacía.
export async function getAdminFeedback({ limit = 100 } = {}) {
  const { data, error } = await supabase
    .from('app_feedback')
    .select('id, user_id, kind, body, app_version, locale, platform, standalone, user_agent, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw dbError(error)
  return data || []
}

// Señales para decidir las tiendas (migración 0036): uso real por plataforma y
// cuántos dispositivos vieron, abrieron y tocaron la meta de donación.
export async function getAdminStoreSignals() {
  const { data, error } = await supabase.rpc('admin_store_signals')
  if (error) throw dbError(error)
  return data
}

// ---- Meta de donación (migración 0036) -------------------------------------
// Pública para leer; solo el dueño la actualiza (policy con is_admin()). Lo
// juntado se carga a mano: las donaciones llegan por PayPal / Mercado Pago.
export async function getDonationGoal(key = 'stores') {
  const { data, error } = await supabase
    .from('donation_goals')
    .select('key, target, raised, currency, active, updated_at')
    .eq('key', key)
    .maybeSingle()
  if (error) throw dbError(error)
  if (!data) return null
  return { ...data, target: Number(data.target), raised: Number(data.raised) }
}

export async function updateDonationGoal(key, { target, raised, active }) {
  const { data, error } = await supabase
    .from('donation_goals')
    .update({ target, raised, active, updated_at: new Date().toISOString() })
    .eq('key', key)
    .select('key, target, raised, currency, active, updated_at')
    .single()
  if (error) throw dbError(error)
  return { ...data, target: Number(data.target), raised: Number(data.raised) }
}
