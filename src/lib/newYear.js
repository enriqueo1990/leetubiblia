import { addDaysISO } from './dateMath.js'

// «Año nuevo» en Hoy: en la primera quincena de enero, a quien viene con un plan del
// año anterior (empezado hace un mes o más: al que recién arranca no se le pregunta) se le ofrece seguir, empezar de nuevo o sumar otro. Una vez por año.
const LAST_DAY = 15
const MIN_DAYS = 30
const key = (uid) => `ltb.newYear.${uid}`

export function isNewYearSeason(todayISO) {
  return todayISO.slice(5, 7) === '01' && Number(todayISO.slice(8, 10)) <= LAST_DAY
}

export function shouldOfferNewYear({ todayISO, planStart, answeredYear }) {
  const year = todayISO.slice(0, 4)
  return isNewYearSeason(todayISO) && Boolean(planStart) && planStart < `${year}-01-01` && planStart <= addDaysISO(todayISO, -MIN_DAYS) && answeredYear !== year
}

// Para mirarla cuando se quiera: /?anio-nuevo, solo fuera de producción. La muestra la
// dibuja Root.jsx, sin sesión ni plan, y no guarda ni cambia nada.
export function isNewYearPreview({ hostname, search }) {
  return !/(^|\.)leetubiblia\.com$/.test(hostname) && new URLSearchParams(search).has('anio-nuevo')
}

export function readNewYearAnswer(uid) {
  try {
    return localStorage.getItem(key(uid))
  } catch {
    return null
  }
}

export function saveNewYearAnswer(uid, year) {
  try {
    localStorage.setItem(key(uid), year)
  } catch {
    /* queda cerrada en esta visita */
  }
}
