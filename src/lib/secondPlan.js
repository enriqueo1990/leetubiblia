// El segundo plan (profiles.second_plan_id, migración 0049), puro. No tiene
// calendario: va al ritmo de la persona, así que nunca está «atrasado».
import { firstUnreadDay, paceEndISO } from './dateMath.js'

// ¿La cuenta puede tener un segundo plan y volver a empezar uno? (la columna llega
// con la migración, junto con restart_plan).
export const hasSecondPlanSupport = (profile) => Boolean(profile) && 'second_plan_id' in profile

// El segundo plan vigente, o null. Si es el mismo que el principal, no cuenta.
export function secondPlanOf(profile) {
  const id = profile?.second_plan_id ?? null
  return id && id !== profile.active_plan_id ? id : null
}

export const isPlanFinished = (map, duration) => firstUnreadDay(map, duration) > duration

// Qué día toca: el más alto marcado hoy (queda ahí, hecho, hasta mañana) o el
// próximo sin leer. `day` null: terminado.
export function secondPlanDay(map, duration, todayISO) {
  let today = null
  for (const [day, date] of map) if (date === todayISO && day <= duration && day > (today ?? 0)) today = day
  if (today != null) return { day: today, read: true }
  const next = firstUnreadDay(map, duration)
  return { day: next > duration ? null : next, read: false }
}

// Su avance, con las mismas cuentas que el principal. `day` null: terminado.
export function planProgress(map, duration, todayISO) {
  const read = [...map.keys()].filter((d) => d <= duration).length
  return {
    read,
    percent: Math.floor((read / duration) * 100),
    endsOn: paceEndISO(map, duration, [...map.values()].includes(todayISO), todayISO),
    day: secondPlanDay(map, duration, todayISO).day,
    finished: isPlanFinished(map, duration),
  }
}

// Hay lugar para sumar uno: con plan principal y sin segundo.
export const canAddSecondPlan = (profile) =>
  hasSecondPlanSupport(profile) && Boolean(profile.active_plan_id) && !secondPlanOf(profile)

// Los que mejor acompañan a un plan principal: cortos y de pocos minutos.
const COMPANIONS = ['proverbios', 'marcos', '40-dias-con-dios', 'primeros-pasos', 'evangelios']
export function suggestedSecondPlans(plans, activeId, n = 4) {
  return COMPANIONS.map((slug) => plans.find((p) => p.slug === slug))
    .filter((p) => p && p.id !== activeId)
    .slice(0, n)
}

// Planes empezados y sin terminar, del leído más hace poco al más viejo. `except`: los que
// se leen ahora. `rows`: [{ plan_id, day_number, completed_on }].
export function pausedPlans(plans, rows, except = []) {
  return plans
    .filter((p) => !except.includes(p.id))
    .map((plan) => {
      const mine = rows.filter((r) => r.plan_id === plan.id && r.day_number <= plan.duration_days)
      return { plan, read: new Set(mine.map((r) => r.day_number)).size, last: mine.reduce((m, r) => (r.completed_on > m ? r.completed_on : m), '') }
    })
    .filter(({ plan, read }) => read > 0 && read < plan.duration_days)
    .sort((a, b) => b.last.localeCompare(a.last))
}
