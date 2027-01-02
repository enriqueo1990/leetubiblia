import { dayNumberFor, todayLocalISO } from './dateMath.js'

// Lo que se lee con un grupo, mientras dure: [{ g, plan }]. Solo los grupos a cuya lectura la
// persona se sumó. Lecturas, el catálogo y la página del plan preguntan acá, para que el plan
// de un grupo no se trate como uno que la persona nunca empezó.
export function groupsInReading(groups, plans, todayISO = todayLocalISO()) {
  return (groups ?? [])
    .map((g) => ({ g, plan: g.plan_id == null ? null : plans?.find((p) => p?.id === g.plan_id) }))
    .filter(({ g, plan }) => plan && g.follow_plan && g.plan_start_date && dayNumberFor(g.plan_start_date, todayISO) <= plan.duration_days)
}
