import { BookIcon, BooksIcon, HeartIcon, PeopleIcon } from './icons.jsx'

// Fuente única de la navegación: la usan la tab bar (móvil/tablet) y el sidebar
// (desktop). 4 ítems fijos. Desde 2027-01 el 2º es Lecturas (lo que se está leyendo, los
// planes y la Biblioteca) y Progreso pasó a estar adentro, como «Tu recorrido». Ajustes
// vive en el header de Hoy: se toca una vez al mes, no merece slot permanente.
//
// `match`: prefijos extra que encienden el ítem además de su propia ruta, para que las
// pantallas de segundo anillo no dejen el mapa apagado.
// `matchMobile`: solo en la tab bar. En desktop el sidebar ya tiene su ítem de Ajustes, y
// encenderlo también en Hoy dejaría dos activos.
export const NAV_ITEMS = [
  { to: '/', labelKey: 'nav.hoy', Icon: BookIcon, match: ['/hoy'], matchMobile: ['/ajustes'] },
  { to: '/lecturas', labelKey: 'nav.lecturas', Icon: BooksIcon, match: ['/planes', '/materiales', '/progreso', '/recorrido'] },
  { to: '/oracion', labelKey: 'nav.oracion', Icon: HeartIcon },
  { to: '/grupos', labelKey: 'nav.grupos', Icon: PeopleIcon, match: ['/join'] },
]
