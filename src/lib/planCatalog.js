// Catálogo de planes: orden curado y "puertas pastorales" (puro, sin Supabase).
//
// Un lector no entra por la duración sino por su situación: empezar, una
// temporada del año cristiano, un libro puntual, recorrer toda la Biblia o un
// hábito breve. La duración queda como metadato de cada tarjeta.

import { inSeason, sortBySeason } from './seasons.js'

// Orden curado del catálogo (la terna de lanzamiento primero; lo demás después).
// Da un orden estable y con intención, en vez de ordenar solo por duración —que
// dejaba el plan de 861 días primero y los cuatro de 365 en orden indefinido.
export const PLAN_ORDER = [
  'mcheyne',
  'cronologico',
  'marcos',
  'primeros-pasos',
  'evangelios',
  'proverbios',
  'semana-santa',
  'adviento',
  'beginning',
  'at-nt',
  'nt-24-week',
  '40-dias-con-dios',
  'bcp-daily-office',
]

// Orden de las puertas en la pantalla de planes.
export const DOOR_ORDER = ['empezar', 'temporada', 'libro', 'toda', 'habito', 'mas', 'otra']

// slug → puerta. Un slug sin entrada (plan nuevo todavía sin clasificar) cae en
// 'mas' en vez de desaparecer del catálogo.
export const PLAN_DOORS = {
  'primeros-pasos': 'empezar',
  marcos: 'empezar',
  'semana-santa': 'temporada',
  adviento: 'temporada',
  proverbios: 'libro',
  evangelios: 'libro',
  'nt-24-week': 'libro',
  mcheyne: 'toda',
  cronologico: 'toda',
  'at-nt': 'toda',
  beginning: 'toda',
  'bcp-daily-office': 'toda',
  '40-dias-con-dios': 'habito',
}

export function planDoor(slug) {
  return PLAN_DOORS[slug] ?? 'mas'
}

// El catálogo por puertas, sin las vacías; las temporadas, por calendario: primero la
// que está en curso o llega antes. Fuera de fecha van al final («otra»): en enero no se
// ofrece Adviento entre los primeros. Igual en Lecturas y al elegir el primer plan.
export function plansByDoor(plans, todayISO) {
  const planDoor = (slug) => (inSeason(slug, todayISO) ? PLAN_DOORS[slug] ?? 'mas' : 'otra')
  return DOOR_ORDER.map((door) => ({
    door,
    plans: sortBySeason(plans.filter((p) => planDoor(p.slug) === door), todayISO),
  })).filter((g) => g.plans.length > 0)
}

// Los que se ven sin pedir la lista entera: el de la temporada, si toca, y uno por cada
// manera de leer. Lo que ya se está leyendo no viene en `plans`.
const SHORTLIST = ['marcos', 'cronologico', 'evangelios', 'proverbios', 'primeros-pasos', 'mcheyne', '40-dias-con-dios']
export function shortlist(plans, todayISO, n = 4) {
  const season = sortBySeason(plans.filter((p) => planDoor(p.slug) === 'temporada' && inSeason(p.slug, todayISO)), todayISO)
  const rest = SHORTLIST.map((slug) => plans.find((p) => p.slug === slug)).filter(Boolean)
  return [...season, ...rest].slice(0, n)
}
