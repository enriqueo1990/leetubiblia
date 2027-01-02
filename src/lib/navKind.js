// Qué movimiento le toca a cada cambio de pantalla:
//   tab    entre pestañas: lugares paralelos, solo se cruzan
//   push   entrar a algo: la pantalla nueva llega desde la derecha
//   pop    volver: la de arriba se va por donde vino
//   focus  entrar a orar y salir: otro clima, un fundido más lento
//   none   la misma pantalla (cambió un filtro o un ancla)
export const TAB_PATHS = ['/', '/oracion', '/grupos', '/progreso']
const FOCUS_PATHS = ['/orar']
// Son el paso previo a otras pantallas, aunque su dirección sea igual de corta.
const HUBS = ['/lecturas', '/ajustes']

function level(path) {
  if (TAB_PATHS.includes(path)) return 0
  if (HUBS.includes(path)) return 1
  return 1 + path.split('/').filter(Boolean).length
}

// `from` y `to`: { path, state, idx } (idx: el lugar en el historial).
// `pop`: se llegó con «atrás» o «adelante» del navegador. `viaTab`: se tocó una pestaña.
export function navKind({ from, to, pop = false, viaTab = false }) {
  if (from.path === to.path) return 'none'
  if (FOCUS_PATHS.includes(from.path) || FOCUS_PATHS.includes(to.path)) return 'focus'
  const a = level(from.path)
  const b = level(to.path)
  if (viaTab || (a === 0 && b === 0)) return 'tab'
  if (pop && from.idx != null && to.idx != null && from.idx !== to.idx) return to.idx < from.idx ? 'pop' : 'push'
  // La miga lleva de vuelta a donde dice, aunque no sea el padre de la dirección.
  if (from.state?.from?.to === to.path) return 'pop'
  return b < a ? 'pop' : 'push'
}
