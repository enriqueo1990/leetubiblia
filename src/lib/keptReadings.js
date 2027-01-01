// La lectura de los grupos y la del segundo plan, armadas desde lo guardado en el
// teléfono. Puro (sin Supabase ni almacenamiento) para probarlo con node:test;
// offlineReadings.js lo conecta. Se guardan unos días de más: sin señal también
// mañana hay lectura.
import { dayNumberFor } from './dateMath.js'
import { applyPendingOps } from './readingQueue.js'
import { secondPlanDay } from './secondPlan.js'

export const KEEP_DAYS = 7

const at = (planId, day) => `${planId}:${day}`

// `raw`: { groups, plans: { [planId]: { name, slug, duration_days } }, refs: { 'plan:día': [...] }, read: ['plan:día'] }.
// `ops`: lo marcado acá que todavía no subió. Un día que no se llegó a guardar no sale.
export function groupReadingsFrom(raw, ops, todayISO) {
  const read = new Set(raw.read)
  const readOn = { ...raw.readOn }
  for (const op of ops) {
    if (op.type === 'mark') {
      read.add(at(op.planId, op.dayNumber))
      readOn[at(op.planId, op.dayNumber)] = op.completedOn
    } else read.delete(at(op.planId, op.dayNumber))
  }
  return raw.groups.flatMap((g) => {
    const day = dayNumberFor(g.plan_start_date, todayISO)
    const plan = raw.plans[g.plan_id]
    const totalDays = plan?.duration_days ?? 0
    const refs = raw.refs[at(g.plan_id, day)]
    if (day < 1 || day > totalDays || !refs) return []
    // Leído antes de que el grupo empezara el plan no es la lectura de hoy.
    const on = readOn[at(g.plan_id, day)]
    return [{
      groupId: g.id,
      groupName: g.name,
      planId: g.plan_id,
      planName: plan.name,
      planSlug: plan.slug,
      planStartDate: g.plan_start_date,
      day,
      totalDays,
      read: read.has(at(g.plan_id, day)) && (!on || on >= g.plan_start_date),
      refs,
    }]
  })
}

// `raw`: { plan, map: [[día, fecha]], refs: { [día]: [...] } }. null: toca un día que no
// está guardado. `day` null: terminado.
export function secondReadingFrom(raw, ops, todayISO, atDay = null) {
  const { plan } = raw
  const map = applyPendingOps(new Map(raw.map), ops, plan.id)
  const { day, read } = atDay ? { day: atDay, read: map.has(atDay) } : secondPlanDay(map, plan.duration_days, todayISO)
  const refs = day == null ? [] : raw.refs[day]
  return refs ? { planId: plan.id, plan, map, day, read, refs, totalDays: plan.duration_days } : null
}

// Lo guardado con una marca que ya subió, para que siga bien si la señal se corta después.
export function withMark(raw, { planId, dayNumber, type, completedOn }) {
  const on = type === 'mark'
  if (raw.groups) {
    const key = at(planId, dayNumber)
    return {
      ...raw,
      read: [...raw.read.filter((k) => k !== key), ...(on ? [key] : [])],
      readOn: { ...raw.readOn, [key]: on ? completedOn : undefined },
    }
  }
  if (raw.plan.id !== planId) return raw
  const map = new Map(raw.map)
  if (!on) map.delete(dayNumber)
  else if (!map.has(dayNumber)) map.set(dayNumber, completedOn)
  return { ...raw, map: [...map] }
}
