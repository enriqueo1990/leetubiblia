// El saludo de Hoy según la hora (puro). El resplandor que lo acompañaba se sacó en
// diciembre de 2026: el fondo es papel liso en toda la app.
//   mañana  05–12 · "Buen día"
//   tarde   12–20 · "Buenas tardes"
//   noche   20–05 · "Buenas noches"
export function dayPeriod(date = new Date()) {
  const h = date.getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 20) return 'afternoon'
  return 'night'
}

// El primer nombre para el saludo ("Enrique García" → "Enrique"); sin nombre, nada.
export function firstName(displayName) {
  const n = String(displayName ?? '').trim().split(/\s+/)[0]
  return n || null
}
