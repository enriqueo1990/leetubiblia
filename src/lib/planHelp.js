import { PLAN_HELPS } from '../data/planHelps.js'

// Las ayudas de un plan en el idioma de la persona; null si ese plan no tiene (o si no lee
// en español: todavía no hay traducción revisada).
export function planHelp(slug, locale) {
  return String(locale).startsWith('es') && Object.hasOwn(PLAN_HELPS, slug ?? '') ? PLAN_HELPS[slug] : null
}

export const dayHelp = (slug, day, locale) => planHelp(slug, locale)?.days[day - 1] ?? null

// Planes que van al ritmo de la persona: sin calendario y sin atraso. Hoy muestra siempre el
// próximo sin leer (ver paceDay en dateMath.js).
const OWN_PACE = new Set(['marcos'])
export const isOwnPace = (slug) => OWN_PACE.has(slug)
