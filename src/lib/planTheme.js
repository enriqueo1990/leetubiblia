import { cover } from './coverHues.js'

// La tapa de cada plan: un color y un dibujo (coverArt.js), como los libros de la
// Biblioteca, para reconocerlo de un vistazo en Planes, Lecturas y Progreso.
const THEMES = {
  marcos: cover('coral', 'sunrise', 'sun', 'night'),
  'primeros-pasos': cover('sky', 'path', 'sun', 'green', 'white'),
  evangelios: cover('teal', 'chiRho', 'sun', 'night'),
  proverbios: cover('sun', 'lamp', 'coral', 'night', 'white'),
  'semana-santa': cover('violet', 'breadCup', 'sun', 'night'),
  adviento: cover('night', 'star', 'sun', 'violet', 'white'),
  mcheyne: cover('green', 'quill', 'sun', 'night'),
  cronologico: cover('blue', 'tablets', 'sun', 'night'),
  'at-nt': cover('coral', 'storybook', 'sun', 'night'),
  beginning: cover('sky', 'waters', 'blue', 'night', 'white'),
  'nt-24-week': cover('teal', 'anchor', 'sun', 'night'),
  '40-dias-con-dios': cover('rose', 'mountains', 'violet', 'night', 'white'),
  'bcp-daily-office': cover('violet', 'gothicArch', 'sun', 'coral'),
}

// Un plan nuevo, todavía sin tapa propia: el azul de la app, sin dibujo.
export const planTheme = (slug) => THEMES[slug] ?? cover('blue', null)
