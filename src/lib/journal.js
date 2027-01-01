// «Tus notas» con lo escrito en este teléfono que todavía no subió. Puro.
const keyOf = (planId, day, cycle) => `${planId}:${day}:${cycle ?? 0}`

// `pending`: la cola de notas. `reading`: la lectura guardada del plan, de donde salen los
// pasajes y el nombre si la nota es de ese día.
export function withPendingNotes(rows, pending, reading = null) {
  if (!pending.length) return rows
  const left = new Map(pending.map((n) => [keyOf(n.planId, n.dayNumber, n.cycle), n]))
  const merged = rows.map((r) => {
    const key = keyOf(r.plan_id, r.day_number, r.cycle)
    const n = left.get(key)
    left.delete(key)
    return n ? { ...r, body: n.body, pending: true } : r
  })
  const own = [...left].map(([key, n]) => {
    const plan = reading?.plan?.id === n.planId ? reading.plan : null
    return {
      id: `local-${key}`,
      plan_id: n.planId,
      plan_name: plan?.name ?? null,
      plan_slug: plan?.slug ?? null,
      day_number: n.dayNumber,
      cycle: n.cycle ?? 0,
      refs: (plan && reading.anchorDay === n.dayNumber && reading.todayRefs) || null,
      body: n.body,
      created_at: n.createdAt,
      pending: true,
    }
  })
  return [...own, ...merged].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
}

// La copia sin conexión, con una nota recién guardada o borrada: si no, sin señal
// aparecía el texto de antes y al corregirlo se pisaba lo nuevo.
export const withSavedNote = (rows, note, reading = null) =>
  withPendingNotes(rows, [note], reading).map((r) => {
    const row = { ...r }
    delete row.pending
    return row
  })
export const withoutNote = (rows, { planId, dayNumber, cycle }) =>
  rows.filter((r) => keyOf(r.plan_id, r.day_number, r.cycle) !== keyOf(planId, dayNumber, cycle))
