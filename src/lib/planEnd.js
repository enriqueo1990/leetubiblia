import { fmtISODate } from '../i18n/dates.js'
import { todayLocalISO } from './dateMath.js'

// «31 de diciembre», con el año solo si no es este.
export function fmtPlanEnd(iso, locale) {
  const other = iso?.slice(0, 4) !== todayLocalISO().slice(0, 4)
  return fmtISODate(iso, locale, { day: 'numeric', month: 'long', ...(other ? { year: 'numeric' } : {}) })
}
