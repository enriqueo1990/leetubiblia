// Planes de temporada en orden de calendario (puro): primero el que está en curso
// o el que llega antes. En diciembre, Adviento; pasada la Navidad, Semana Santa.
import { dateDiffDays } from './dateMath.js'

const pad = (n) => String(n).padStart(2, '0')

// Domingo de Pascua (calendario gregoriano), 'YYYY-MM-DD'.
export function easterISO(year) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`
}

// Último día de cada temporada en un año.
const SEASON_END = {
  'semana-santa': easterISO,
  adviento: (year) => `${year}-12-25`,
}

// Días hasta que termina la próxima vez; un plan sin fecha va al final.
function daysToEnd(slug, todayISO) {
  const end = SEASON_END[slug]
  if (!end) return Infinity
  const year = Number(todayISO.slice(0, 4))
  const next = end(year) >= todayISO ? end(year) : end(year + 1)
  return dateDiffDays(todayISO, next)
}

// ¿Es momento de ofrecerlo? Un plan de temporada, desde unas semanas antes de que termine
// (Adviento dura casi un mes; Semana Santa, ocho días). Los demás, siempre.
const SEASON_DAYS = 45
export function inSeason(slug, todayISO) {
  const days = daysToEnd(slug, todayISO)
  return days === Infinity || days <= SEASON_DAYS
}

export function sortBySeason(plans, todayISO) {
  return [...plans].sort((a, b) => {
    const x = daysToEnd(a.slug, todayISO)
    const y = daysToEnd(b.slug, todayISO)
    return x === y ? 0 : x - y
  })
}
