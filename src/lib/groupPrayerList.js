// Los pedidos de la sala de un grupo (puro): qué filas se ven, cuántas quedan plegadas y si
// hoy ya se oró por todos.
import { localDateISO } from './dateMath.js'

const ACTIVE_LIMIT = 4
// Una respuesta se cuenta en la sala un mes; después queda en «ver todos».
const FRESH_MS = 30 * 86400000

// ¿Hoy ya oré por este pedido?
export const prayedToday = (prayer, now = new Date()) => !!prayer.last_prayed_at && localDateISO(prayer.last_prayed_at) === localDateISO(now)

export function groupPrayerList(prayers, answered, expanded = false, now = new Date()) {
  const active = prayers.map((prayer) => ({
    prayer,
    kind: 'active',
    doneToday: prayedToday(prayer, now),
  }))
  const thanks = answered.map((prayer) => ({ prayer, kind: 'answered', doneToday: false }))
  const fresh = thanks.filter(({ prayer }) => now - new Date(prayer.answered_at) < FRESH_MS).slice(0, 1)
  const rows = expanded ? [...active, ...thanks] : [...active.slice(0, ACTIVE_LIMIT), ...fresh]
  const prayed = active.filter((r) => r.doneToday).length
  return { rows, hidden: active.length + thanks.length - rows.length, prayed, left: active.length - prayed }
}
