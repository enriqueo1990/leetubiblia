// Quien recién empieza: cuenta nueva, menos de tres días con lectura y nada más que su
// plan. A esa persona Hoy le muestra una sola cosa; sumar otra lectura aparece después de
// la tercera (en Lecturas está siempre).
import { activeMaterials } from './materials.js'
import { secondPlanOf } from './secondPlan.js'

const RECENT = 14 * 24 * 60 * 60 * 1000
export const FIRST_READINGS = 3

export function isRecentAccount(profile, now = Date.now()) {
  const created = profile?.created_at ? Date.parse(profile.created_at) : NaN
  return Number.isFinite(created) && now - created < RECENT
}

export function isStartingOut(profile, readings, now = Date.now()) {
  return isRecentAccount(profile, now) && readings < FIRST_READINGS && !secondPlanOf(profile) && activeMaterials(profile).length === 0
}
