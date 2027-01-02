// ============================================================================
// Demo local: la app REAL con una base de MENTIRA en memoria, para ver y tocar todo
// (también lo que necesita una migración sin aplicar) sin cuenta y sin Supabase.
//
// Uso:  node scripts/demo-local.mjs   →  http://localhost:5185/__demo
//
// /__demo elige con qué persona entrar; cada elección vuelve a empezar de cero. Lo que
// se marca vive hasta cerrar el proceso. Ningún dato sale de esta computadora: la
// dirección de Supabase apunta a este mismo servidor.
// ============================================================================
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.PORT || 5185)
process.env.VITE_SUPABASE_URL = `http://localhost:${PORT}/__base`
process.env.VITE_SUPABASE_ANON_KEY = 'demo'
process.env.VITE_DEV_EMAIL = '' // sin el ingreso automático de desarrollo: «Todavía no tiene cuenta» lo necesita
const { createServer } = await import('vite')

const UID = '00000000-0000-4000-8000-000000000001'
const day = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const stamp = (n) => `${day(n)}T12:00:00Z`

// El catálogo verdadero, leído del seed.
function loadCatalog() {
  const sql = readFileSync(join(root, 'supabase/migrations/0003_seed_plans.sql'), 'utf8')
  const plans = []
  const days = []
  for (const part of sql.split('insert into public.reading_plans').slice(1)) {
    const m = part.match(/\('([^']+)', '((?:[^']|'')*)', '((?:[^']|'')*)', (\d+), (true|false)\)/)
    if (!m) continue
    const text = (s) => s.replace(/''/g, "'")
    const id = plans.length + 1
    plans.push({ id, slug: m[1], name: text(m[2]), description: text(m[3]), duration_days: Number(m[4]), is_active: m[5] === 'true' })
    for (const d of part.matchAll(/^\s*\((\d+), '(\[.*\])'::jsonb\)/gm)) {
      days.push({ plan_id: id, day_number: Number(d[1]), refs: JSON.parse(text(d[2])) })
    }
  }
  return { plans, days }
}
const catalog = loadCatalog()
const planId = (slug) => catalog.plans.find((p) => p.slug === slug).id

// Un plan leído los primeros `n` días, empezando hace `ago` días.
const readDays = (slug, n, ago) =>
  Array.from({ length: n }, (_, i) => ({ user_id: UID, plan_id: planId(slug), day_number: i + 1, completed_on: day(ago - i), completed_at: stamp(ago - i) }))

const CASES = {
  bienvenida: {
    title: 'Todavía no tiene cuenta',
    text: 'La bienvenida, elegir el primer plan y entrar. Sirve cualquier correo y cualquier código de 6 números.',
    signedOut: true,
    profile: () => ({ display_name: null, onboarded_at: null, created_at: stamp(0), reflections_enabled: false }),
    progress: () => [],
  },
  invitacion: {
    title: 'Le llegó una invitación',
    text: 'Abre el enlace de un grupo sin tener cuenta. Mismos correo y código de mentira.',
    signedOut: true,
    start: '/join?code=DEMO12',
    profile: () => ({ display_name: null, onboarded_at: null, created_at: stamp(0), reflections_enabled: false }),
    progress: () => [],
  },
  nuevo: {
    title: 'Recién empieza',
    text: 'Primer día del plan: cómo elige y suma otra lectura desde Hoy.',
    profile: () => ({ active_plan_id: planId('cronologico'), plan_start_date: day(0), created_at: stamp(0), onboarded_at: stamp(0) }),
    progress: () => [],
  },
  marcos: {
    title: 'Recién empieza con Marcos',
    text: 'Primer capítulo: la ayuda antes de leer y la pregunta al terminar.',
    profile: () => ({ active_plan_id: planId('marcos'), plan_start_date: day(0), created_at: stamp(0), onboarded_at: stamp(0) }),
    progress: () => [],
  },
  marcosVuelve: {
    title: 'Vuelve a Marcos después de una semana',
    text: 'Leyó dos capítulos hace días: le espera el tercero, sin atraso.',
    profile: () => ({ active_plan_id: planId('marcos'), plan_start_date: day(9), created_at: stamp(9), onboarded_at: stamp(9) }),
    progress: () => readDays('marcos', 2, 9),
  },
  marcosFin: {
    title: 'Le falta el último capítulo de Marcos',
    text: 'Al marcarlo termina el plan: el cierre y el plan que sigue.',
    profile: () => ({ active_plan_id: planId('marcos'), plan_start_date: day(20), second_plan_id: null }),
    progress: () => readDays('marcos', 15, 20),
  },
  marcosGrupo: {
    title: 'Lee Marcos solo con un grupo',
    text: 'La ayuda y la pregunta también están en la lectura del grupo.',
    profile: () => ({}),
    progress: () => [],
    follow: true,
    groupPlan: 'marcos',
  },
  marcosAmbos: {
    title: 'Lee Marcos y su grupo también',
    text: 'Empezaron juntos, pero va por el capítulo 3 y el grupo por el 8: se ven las dos lecturas.',
    profile: () => ({ active_plan_id: planId('marcos'), plan_start_date: day(7) }),
    progress: () => readDays('marcos', 2, 7),
    follow: true,
    groupPlan: 'marcos',
  },
  marcosSinSumarse: {
    title: 'Lee Marcos y su grupo también, sin sumarse',
    text: 'Si deja su plan, tiene que quedar en «Para retomar».',
    profile: () => ({ active_plan_id: planId('marcos'), plan_start_date: day(7) }),
    progress: () => readDays('marcos', 2, 7),
    groupPlan: 'marcos',
  },
  marcosSegundo: {
    title: 'Marcos es su segundo plan',
    text: 'La ayuda también está cuando abre esa lectura desde Hoy.',
    profile: () => ({ active_plan_id: planId('cronologico'), plan_start_date: day(0), second_plan_id: planId('marcos') }),
    progress: () => readDays('marcos', 2, 7),
  },
  enero: {
    title: 'Viene con un plan del año pasado',
    text: 'Tarjeta de año nuevo en Hoy, empezar de nuevo y sumar un segundo plan.',
    profile: () => ({ active_plan_id: planId('cronologico'), plan_start_date: day(60) }),
    progress: () => readDays('cronologico', 52, 60),
  },
  dos: {
    title: 'Ya lee dos planes',
    text: 'El segundo plan en «También hoy», con un grupo y un catecismo.',
    profile: () => ({
      active_plan_id: planId('mcheyne'),
      plan_start_date: day(0),
      second_plan_id: planId('proverbios'),
      active_materials: [{ slug: 'heidelberg', position: 12 }],
    }),
    progress: () => readDays('proverbios', 4, 6),
    follow: true,
  },
  llena: {
    title: 'Usa todo hace meses',
    text: 'Plan al día, dos devocionales, muchos pedidos y dos grupos con pedidos y testimonios.',
    profile: () => ({
      active_plan_id: planId('cronologico'),
      plan_start_date: day(46),
      second_plan_id: planId('proverbios'),
      active_materials: [{ slug: 'spurgeon-matutinas', position: 1 }, { slug: 'heidelberg', position: 28 }],
    }),
    progress: () => [...readDays('cronologico', 46, 46), ...readDays('proverbios', 4, 6)],
    follow: true,
    full: true,
  },
  anual: {
    title: 'Lee la Biblia en un año y le faltó marcar',
    text: 'Va por el día 47 y tiene tres días sueltos sin marcar: 12, 31 y 40.',
    profile: () => ({ active_plan_id: planId('cronologico'), plan_start_date: day(46) }),
    progress: () => readDays('cronologico', 46, 46).filter((r) => ![12, 31, 40].includes(r.day_number)),
  },
  grupos: {
    title: 'Está en cinco grupos',
    text: 'Uno que lidera, uno de 15 personas, uno sin plan, uno recién creado y el de siempre.',
    profile: () => ({ active_plan_id: planId('cronologico'), plan_start_date: day(3) }),
    progress: () => readDays('cronologico', 3, 3),
    follow: true,
    full: true,
    many: true,
  },
  grupo: {
    title: 'Sin plan propio, lee con un grupo',
    text: 'La lectura del grupo ocupa la tapa de Hoy.',
    profile: () => ({}),
    progress: () => [],
    follow: true,
  },
  vuelve: {
    title: 'Dejó un plan a medias hace meses',
    text: 'En Planes › M’Cheyne puede retomarlo, empezarlo de nuevo o sumarlo.',
    profile: () => ({ active_plan_id: planId('marcos'), plan_start_date: day(5) }),
    progress: () => [...readDays('mcheyne', 47, 200), ...readDays('marcos', 5, 5)],
  },
}

let db
function reset(name) {
  const c = CASES[name]
  const person = (n, display_name) => ({ id: UID.slice(0, -1) + n, display_name, avatar_url: null })
  const people = [person(2, 'Marta'), person(3, 'Julián')]
  const prayer = (id, title, ago, extra = {}) => ({
    id, user_id: UID, title, description: null, status: 'active', visibility: 'private', shared_group_id: null, category_id: null,
    duration_type: 'forever', expires_at: null, created_at: stamp(ago), updated_at: stamp(ago), ...extra,
  })
  db = {
    // Lo último de cada persona del grupo; el último número es hoy.
    week: { [people[0].id]: [1, 1, 0, 1, 1, 1, 1], [people[1].id]: [1, 0, 1, 1, 0, 1, c.full ? 1 : 0] },
    profiles: [
      {
        id: UID, display_name: 'Ana', avatar_url: null, theme_pref: 'auto', accent_color: 'pastel_sky', locale: 'es', created_at: stamp(300),
        onboarded_at: stamp(300), active_plan_id: null, plan_start_date: null, plan_cycle: 0, second_plan_id: null, active_materials: [],
        reflections_enabled: true, share_reading: true, reminder_enabled: false, reminder_time: null, bible_provider: null, ...c.profile(),
      },
      ...people,
    ],
    reading_plans: catalog.plans,
    plan_days: catalog.days,
    reading_progress: c.progress(),
    reading_archive: [],
    groups: [{ id: 1, name: 'Jóvenes de la Gracia', invite_code: 'DEMO12', created_by: people[0].id, created_at: stamp(90), plan_id: planId(c.groupPlan ?? 'evangelios'), plan_start_date: day(7) }],
    group_members: [
      { id: 1, group_id: 1, user_id: people[0].id, role: 'owner', follow_plan: true, joined_at: stamp(90) },
      { id: 2, group_id: 1, user_id: UID, role: 'member', follow_plan: Boolean(c.follow), joined_at: stamp(60) },
      { id: 3, group_id: 1, user_id: people[1].id, role: 'member', follow_plan: true, joined_at: stamp(50) },
    ],
    prayer_requests: [prayer(1, 'Salud de mi mamá', 3), prayer(2, 'Sabiduría para una decisión en el trabajo', 8)],
  }
  if (!c.full) return
  const shared = (who, extra) => ({ user_id: who.id, visibility: 'shared', shared_group_id: 1, ...extra })
  db.groups.push({ id: 2, name: 'Discipulado de los martes', invite_code: 'DEMO34', created_by: UID, created_at: stamp(40), plan_id: null, plan_start_date: null })
  db.group_members.push(
    { id: 4, group_id: 2, user_id: UID, role: 'owner', follow_plan: false, joined_at: stamp(40) },
    { id: 5, group_id: 2, user_id: people[1].id, role: 'member', follow_plan: false, joined_at: stamp(39) },
  )
  db.prayer_requests.push(
    prayer(3, 'Paciencia con mis hijos', 11, { description: 'Que la tarde no se me vaya en retos.' }),
    prayer(4, 'Trabajo para mi hermano', 18),
    prayer(5, 'Que mi vecina Rosa conozca a Jesús', 25),
    prayer(6, 'Constancia para leer cada mañana', 30),
    prayer(7, 'El viaje de Tomás', 33, { status: 'answered', answered_at: stamp(4), answer_note: 'Llegó bien y nos llamó esa misma noche.' }),
    prayer(8, 'La operación de Julián, mi hermano', 2, shared(people[1], { description: 'Es el jueves a la mañana.' })),
    prayer(9, 'Una entrevista de trabajo', 4, shared(people[0])),
    prayer(10, 'Mi papá volvió a la iglesia', 20, shared(people[0], { status: 'answered', answered_at: stamp(3), testimony_shared: true, testimony: 'Después de ocho años. Gracias por orar.' })),
  )
  if (!c.many) return
  // Discipulado: con plan y más gente. Los demás: grande, sin plan y recién creado.
  const names = ['Damián', 'Lucía', 'Tomás', 'Carla', 'Bruno', 'Inés', 'Pablo', 'Rocío', 'Esteban', 'Noemí', 'Walter', 'Silvia']
  const more = names.map((n, i) => ({ id: `00000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`, display_name: n, avatar_url: null }))
  db.profiles.push(...more)
  Object.assign(db.groups[1], { plan_id: planId('marcos'), plan_start_date: day(4), meet_every: 1, meet_unit: 'week' })
  db.groups.push(
    { id: 3, name: 'Matrimonios y familias de la iglesia del barrio', invite_code: 'DEMO56', created_by: people[0].id, created_at: stamp(200), plan_id: planId('proverbios'), plan_start_date: day(9) },
    { id: 4, name: 'Los del trabajo', invite_code: 'DEMO78', created_by: people[0].id, created_at: stamp(12), plan_id: null, plan_start_date: null },
    { id: 5, name: 'Vecinas', invite_code: 'DEMO90', created_by: UID, created_at: stamp(0), plan_id: null, plan_start_date: null },
  )
  let mid = 10
  const join = (group_id, user_id, ago, extra = {}) => db.group_members.push({ id: mid++, group_id, user_id, role: 'member', follow_plan: true, joined_at: stamp(ago), ...extra })
  db.group_members.find((m) => m.id === 4).follow_plan = true
  for (const [i, p] of more.slice(0, 3).entries()) join(2, p.id, 38 - i * 9)
  join(3, people[0].id, 200, { role: 'owner' })
  join(3, UID, 150)
  for (const p of [people[1], ...more]) join(3, p.id, 120)
  join(4, people[0].id, 12, { role: 'owner' })
  join(4, UID, 10)
  join(5, UID, 0, { role: 'owner' })
  db.prayer_categories = [
    { id: 1, user_id: UID, name: 'Familia', parent_id: null, created_at: stamp(30) },
    { id: 2, user_id: UID, name: 'Hijos', parent_id: 1, created_at: stamp(29) },
    { id: 3, user_id: UID, name: 'Trabajo', parent_id: null, created_at: stamp(28) },
  ]
  const mineAt = (id, extra) => Object.assign(db.prayer_requests.find((p) => p.id === id), extra)
  mineAt(1, { category_id: 1, created_at: stamp(20), description: 'Tiene la presión alta desde octubre y vive sola.' })
  mineAt(3, { category_id: 2 })
  mineAt(2, { category_id: 3, visibility: 'shared', shared_group_id: 2 })
  db.prayer_updates = [
    { id: 1, prayer_id: 1, user_id: UID, body: 'Le hicieron los estudios. Esperamos los resultados.', created_at: stamp(14) },
    { id: 2, prayer_id: 1, user_id: UID, body: 'Le cambiaron la medicación y duerme mejor.', created_at: stamp(2) },
  ]
  db.prayer_intercessions = [
    { id: 1, prayer_id: 2, user_id: people[1].id, created_at: stamp(1) },
    { id: 2, prayer_id: 2, user_id: more[0].id, created_at: stamp(1) },
    { id: 3, prayer_id: 8, user_id: people[0].id, created_at: stamp(1) },
  ]
  const ask = (gid, who, id, title, ago, extra) => prayer(id, title, ago, shared(who, { shared_group_id: gid, ...extra }))
  db.prayer_requests.push(
    ask(2, more[1], 30, 'Mi abuela, que está sola', 5),
    ask(2, more[0], 31, 'Volví a hablar con mi hermano', 20, { status: 'answered', answered_at: stamp(3), testimony_shared: true, testimony: 'Nos encontramos el martes.' }),
    ...['El tratamiento de mi suegra', 'Trabajo para Pablo', 'Paciencia con los chicos en vacaciones', 'La mudanza del mes que viene', 'Por el embarazo de Rocío', 'Reconciliación con mi papá', 'Descanso', 'Mi examen del jueves', 'La salud de Noemí'].map((t, i) => ask(3, more[3 + i], 40 + i, t, i + 1)),
  )
  db.week = { [people[0].id]: [1, 1, 1, 1, 1, 1, 1], [people[1].id]: [1, 0, 1, 1, 0, 0, 0], [more[1].id]: [0, 1, 1, 1, 0, 0, 0] }
  for (const p of [more[0], ...more.slice(2)]) db.week[p.id] = [1, 1, 1, 0, 1, 1, 1]
}
reset('enero')

// --- PostgREST de juguete: lo que la app usa de filtros, escrituras y conteos -------
const parse = (v) => (v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v)
const OPS = {
  eq: (a, b) => (a !== null && typeof a === 'object' ? JSON.stringify(a) : String(a)) === b,
  neq: (a, b) => String(a) !== b,
  gt: (a, b) => a > (typeof a === 'number' ? Number(b) : b),
  gte: (a, b) => a >= (typeof a === 'number' ? Number(b) : b),
  lt: (a, b) => a < (typeof a === 'number' ? Number(b) : b),
  lte: (a, b) => a <= (typeof a === 'number' ? Number(b) : b),
  is: (a, b) => (a ?? null) === parse(b),
  in: (a, b) => b.slice(1, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(a)),
}
const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and'])
function matches(row, params) {
  for (const [key, raw] of params) {
    if (NOT_FILTERS.has(key)) continue
    const [, not, op, value] = raw.match(/^(not\.)?(\w+)\.([\s\S]*)$/) ?? []
    if (!OPS[op]) continue
    if (OPS[op](row[key], value) === Boolean(not)) return false
  }
  return true
}
// `group:groups(...)`, `plan:reading_plans(...)`: la fila relacionada.
function embed(row, select) {
  const out = { ...row }
  for (const [, alias, table] of (select ?? '').matchAll(/(\w+):(\w+)(?:!\w+)?\(/g)) {
    out[alias] = (db[table] ?? []).find((r) => r.id === (row[`${alias}_id`] ?? row[`shared_${alias}_id`] ?? row.user_id)) ?? null
  }
  return out
}
function rest(method, table, params, body, keepOld) {
  const rows = (db[table] ??= [])
  const hit = rows.filter((r) => matches(r, params))
  if (method === 'POST') {
    const conflict = params.get('on_conflict')?.split(',')
    return [body].flat().map((item) => {
      if (table === 'plan_completions') item.completed_on ??= day(0)
      const old = conflict && rows.find((r) => conflict.every((k) => String(r[k]) === String(item[k])))
      if (old) return keepOld ? old : Object.assign(old, item)
      const now = new Date().toISOString()
      const row = { id: Math.max(0, ...rows.map((r) => Number(r.id) || 0)) + 1, created_at: now, updated_at: now, ...item }
      if (table === 'prayer_requests') row.status ??= 'active'
      rows.push(row)
      return row
    })
  }
  if (method === 'PATCH') return hit.map((r) => Object.assign(r, body))
  if (method === 'DELETE') {
    db[table] = rows.filter((r) => !hit.includes(r))
    return hit
  }
  let list = hit.map((r) => embed(r, params.get('select')))
  for (const part of (params.get('order') ?? '').split(',').filter(Boolean).reverse()) {
    const [key, dir] = part.split('.')
    list.sort((a, b) => (a[key] === b[key] ? 0 : a[key] > b[key] ? 1 : -1) * (dir === 'desc' ? -1 : 1))
  }
  return list
}
const byCode = (code) => db.groups.find((g) => g.invite_code === String(code).trim().toUpperCase())
const RPC = {
  peek_group_by_code({ p_code }) {
    const g = byCode(p_code)
    return g ? [{ name: g.name, member_count: db.group_members.filter((m) => m.group_id === g.id).length }] : []
  },
  remove_member({ p_group_id, p_user_id }) {
    db.group_members = db.group_members.filter((m) => m.group_id !== p_group_id || m.user_id !== p_user_id)
    return null
  },
  create_group({ p_name }) {
    const id = Math.max(0, ...db.groups.map((g) => g.id)) + 1
    const g = { id, name: p_name, invite_code: `DEMO${id}0`, created_by: UID, created_at: stamp(0), plan_id: null, plan_start_date: null }
    db.groups.push(g)
    db.group_members.push({ id: 800 + id, group_id: id, user_id: UID, role: 'owner', follow_plan: false, joined_at: stamp(0) })
    return g
  },
  join_group_by_code({ p_code }) {
    const g = byCode(p_code)
    if (g && !db.group_members.some((m) => m.group_id === g.id && m.user_id === UID)) {
      db.group_members.push({ id: 900, group_id: g.id, user_id: UID, role: 'member', follow_plan: false, joined_at: stamp(0) })
    }
    return g ?? null
  },
  // Lo mismo que hace la migración 0049.
  restart_plan({ p_plan_id, p_start, p_second }) {
    const me = db.profiles[0]
    const gone = db.reading_progress.filter((r) => r.plan_id === p_plan_id)
    db.reading_archive.push(...gone.map((r, i) => ({ ...r, id: db.reading_archive.length + i + 1 })))
    db.reading_progress = db.reading_progress.filter((r) => r.plan_id !== p_plan_id)
    if (p_second) return null
    Object.assign(me, {
      active_plan_id: p_plan_id, plan_start_date: p_start, plan_cycle: me.plan_cycle + 1,
      second_plan_id: me.second_plan_id === p_plan_id ? null : me.second_plan_id,
    })
    return null
  },
  // Lo mismo que hace la migración 0052.
  mark_day_since({ p_plan_id, p_day, p_since, p_on }) {
    const row = db.reading_progress.find((r) => r.plan_id === p_plan_id && r.day_number === p_day)
    if (!row) rest('POST', 'reading_progress', new URLSearchParams(), { user_id: UID, plan_id: p_plan_id, day_number: p_day, completed_on: p_on })
    else if (row.completed_on < p_since) {
      db.reading_archive.push({ ...row, id: 90000 + db.reading_archive.length, replaced_by: row.id })
      row.completed_on = p_on
    }
    return null
  },
  unmark_day_since({ p_plan_id, p_day, p_since }) {
    const row = db.reading_progress.find((r) => r.plan_id === p_plan_id && r.day_number === p_day && r.completed_on >= p_since)
    if (!row) return null
    const old = db.reading_archive.find((r) => r.replaced_by === row.id)
    if (old) row.completed_on = old.completed_on
    else db.reading_progress = db.reading_progress.filter((r) => r !== row)
    db.reading_archive = db.reading_archive.filter((r) => r !== old)
    return null
  },
  follow_group_plan({ p_group_id, p_follow }) {
    db.group_members.find((m) => m.group_id === p_group_id && m.user_id === UID).follow_plan = p_follow
    return null
  },
  // Lo mismo que hace la migración 0050.
  archive_days_from({ p_plan_id, p_from }) {
    const gone = db.reading_progress.filter((r) => r.plan_id === p_plan_id && r.day_number >= p_from)
    db.reading_archive.push(...gone.map((r, i) => ({ ...r, id: db.reading_archive.length + i + 1 })))
    db.reading_progress = db.reading_progress.filter((r) => !gone.includes(r))
    return null
  },
  group_last_read: () =>
    Object.entries(db.week).filter(([, w]) => w.includes(1)).map(([user_id, w]) => ({ user_id, days_ago: w.length - 1 - w.lastIndexOf(1) })),
  // Lo mismo que hace la migración 0053.
  group_read_today: ({ p_group_ids }) =>
    !db.profiles[0].share_reading
      ? []
      : db.group_members
          .filter((m) => p_group_ids.includes(m.group_id) && m.user_id !== UID && db.week[m.user_id]?.at(-1))
          .map(({ group_id, user_id }) => ({ group_id, user_id })),
  set_group_plan({ p_group_id, p_plan_id, p_start_date }) {
    Object.assign(db.groups.find((g) => g.id === p_group_id), { plan_id: p_plan_id, plan_start_date: p_start_date })
    return null
  },
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 30 * 86400
const user = {
  id: UID, email: 'ana@example.com', aud: 'authenticated', role: 'authenticated', created_at: stamp(300), app_metadata: {},
  user_metadata: { whats_new_seen: '2027.1', my_time: { enabled: false, inviteDismissed: true, updatedAt: 9e12 } },
}
const session = {
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.x`,
  refresh_token: 'demo', token_type: 'bearer', expires_in: 30 * 86400, expires_at: exp, user,
}

const menu = () => `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Demo local</title><style>body{font:16px/1.45 -apple-system,sans-serif;background:#faf8f5;color:#1f1d1a;max-width:560px;margin:0 auto;padding:40px 20px}
h1{font-size:28px;margin:0 0 6px}p{margin:4px 0 0;color:#5c574f}a{display:block;background:#fff;border-radius:16px;padding:16px 18px;margin-top:12px;text-decoration:none;color:#2c62a0;font-weight:600}
a p{font-weight:400;font-size:15px}</style><h1>Demo local</h1><p>Datos de mentira. Elegí con quién entrar; cada vez empieza de cero.</p>
${Object.entries(CASES).map(([k, c]) => `<a href="/__demo/${k}">${c.title}<p>${c.text}</p></a>`).join('')}</html>`

// Entrar como Ana: limpia lo que dejó la demo anterior y guarda la sesión.
const enter = `<!doctype html><meta charset="utf-8"><script>localStorage.clear();sessionStorage.clear();
localStorage.setItem('ltb.whatsNewSeen.${UID}','2027.3');
localStorage.setItem('sb-localhost-auth-token',${JSON.stringify(JSON.stringify(session)).replace(/</g, '\\u003c')});location.replace('/')</script>`

async function handle(req, res, next) {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const html = (body) => res.setHeader('content-type', 'text/html; charset=utf-8').end(body)
  if (url.pathname.startsWith('/__demo')) {
    const name = url.pathname.split('/')[2]
    if (!Object.hasOwn(CASES, name ?? '')) return html(menu())
    reset(name)
    db.profiles[0].locale = url.searchParams.get('lang') ?? 'es' // ?lang=pt
    const { signedOut, start = '/' } = CASES[name]
    const page = signedOut ? enter.replace(/localStorage\.setItem\('sb-.*?\);(?=location)/s, '').replace("location.replace('/')", `location.replace('${start}')`) : enter
    return html(page.replace('<script>', `<script>const lang='${db.profiles[0].locale.slice(0, 2).replace(/\W/g, '')}';`).replace('location.replace', "localStorage.setItem('ltb.locale',lang);location.replace"))
  }
  if (!url.pathname.startsWith('/__base/')) return next()

  let text = ''
  for await (const chunk of req) text += chunk
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    /* un archivo (foto de perfil): la demo no lo guarda */
  }
  const send = (data, status = 200) => {
    res.statusCode = status
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify(data))
  }
  const [, , service, a, b] = url.pathname.split('/')
  if (service === 'auth') return send(b === 'user' ? user : b === 'token' || b === 'verify' ? session : {})
  if (service !== 'rest') return send({})
  if (b === 'rpc') return send(RPC[url.pathname.split('/')[5]]?.(body ?? {}) ?? (/restart|follow|archive|set_group_plan|delete|mark_day/.test(url.pathname) ? null : []))
  void a
  const rows = rest(req.method, b, url.searchParams, body, req.headers.prefer?.includes('ignore-duplicates'))
  const from = Number(url.searchParams.get('offset') ?? 0)
  const limit = Number(url.searchParams.get('limit') ?? 1000)
  const page = req.method === 'GET' ? rows.slice(from, from + limit) : rows
  res.setHeader('content-range', `${page.length ? `${from}-${from + page.length - 1}` : '*'}/${rows.length}`)
  if (req.method === 'HEAD') return res.end()
  if (req.headers.accept?.includes('pgrst.object')) {
    return page.length ? send(page[0]) : send({ code: 'PGRST116', message: 'Sin filas', details: 'The result contains 0 rows' }, 406)
  }
  send(page, req.method === 'POST' ? 201 : 200)
}

const server = await createServer({
  root,
  configFile: join(root, 'vite.config.js'),
  cacheDir: process.env.DEMO_CACHE || 'node_modules/.vite-demo',
  server: { port: PORT, strictPort: true },
  plugins: [{ name: 'demo-local', configureServer: (s) => void s.middlewares.use((req, res, next) => handle(req, res, next).catch(next)) }],
})
await server.listen()
console.log(`Demo local: http://localhost:${PORT}/__demo`)
