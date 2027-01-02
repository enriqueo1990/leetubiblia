import { cover } from './coverHues.js'

// Identidad de cada material: su tapa (tono y dibujo, ver coverHues.js) y los datos que lleva la tapa (`title`: el nombre corto de la tapa,
// en español como el contenido; `kind`: el tipo, que se traduce; `year`).
// Es la excepción deliberada a "un solo acento": vive en las portadas
// (Biblioteca, Hoy), en lo que se comparte y, ya como tinta (bookAccentVars), en
// los detalles de libro del lector: la portada, la capitular y los ornamentos.
// Los controles (botones, enlaces) siguen en el acento de la app.
//
// Cada tema trae dos paletas:
//  - color: la tapa en color pleno (c fondo, spine lomo, ink texto, soft texto
//    secundario, acc acento del número y el lomo).
//  - papel: la alternativa sobria, fondo hueso con el lomo del color del
//    material (así se reconoce igual) y un acento legible sobre claro.

const PAPEL = { c: '#F8F7F4', ink: '#1C1C1E', soft: 'rgba(28,28,30,.62)' }

const THEMES = {
  didaje: { title: 'Didajé', ...cover('coral', 'breadCup', 'sun', 'night'), year: 'Siglo I', kind: 'classic' },
  credos: { title: 'De la iglesia antigua', ...cover('night', 'chiRho', 'sun', 'night'), year: '', kind: 'creeds' },
  'agustin-confesiones': { title: 'Confesiones', ...cover('violet', 'flamingHeart', 'coral', 'sun'), byline: 'San Agustín', year: '397', kind: 'classic' },
  'lutero-catecismo-menor': { title: 'Lutero', ...cover('sun', 'lutherRose', 'coral', 'night', 'white'), year: '1529', kind: 'catechism' },
  belga: { title: 'Belga', ...cover('sky', 'castle', 'blue', 'coral', 'white'), year: '1561', kind: 'confession' },
  heidelberg: { title: 'Heidelberg', ...cover('green', 'anchor', 'sun', 'night'), year: '1563', kind: 'catechism' },
  'calvino-vida-cristiana': { title: 'La vida cristiana', ...cover('teal', 'offeredHeart', 'coral', 'night'), byline: 'Juan Calvino', year: '1559', kind: 'classic' },
  dort: { title: 'Dort', ...cover('rose', 'tulip', 'coral', 'leaf', 'sun'), year: '1619', kind: 'canons' },
  'westminster-confesion': { title: 'Westminster', ...cover('blue', 'gothicArch', 'sun', 'coral'), year: '1646', kind: 'confession' },
  'westminster-menor': { title: 'Menor de Westminster', ...cover('night', 'crown', 'sun', 'coral'), year: '1647', kind: 'catechism' },
  'westminster-mayor': { title: 'Mayor de Westminster', ...cover('violet', 'tablets', 'sun', 'night'), year: '1648', kind: 'catechism' },
  'catecismo-ninos-pequenos': { title: 'Niños Pequeños', ...cover('sky', 'home', 'coral', 'night', 'white'), year: '1840', kind: 'children' },
  'bunyan-peregrino': { title: 'El peregrino', ...cover('sky', 'path', 'sun', 'green', 'white'), byline: 'John Bunyan', year: '1678', kind: 'classic' },
  'bautista-1689': { title: 'Bautista de 1689', ...cover('blue', 'waters', 'sky', 'night', 'white'), year: '1689', kind: 'confession' },
  keach: { title: 'Keach', ...cover('sun', 'quill', 'coral', 'night', 'white'), year: '1693', kind: 'catechism' },
  'bautista-new-hampshire': { title: 'New Hampshire', ...cover('green', 'mountains', 'sky', 'night', 'white'), year: '1833', kind: 'confession' },
  spurgeon: { title: 'Spurgeon', ...cover('coral', 'temple', 'sun', 'night'), year: '1855', kind: 'catechism' },
  'ryle-santidad': { title: 'Santidad', ...cover('violet', 'lamp', 'sun', 'night'), byline: 'J. C. Ryle', year: '1879', kind: 'classic' },
  'spurgeon-matutinas': { title: 'Lecturas matutinas', ...cover('sun', 'sunrise', 'coral', 'night'), byline: 'C. H. Spurgeon', year: '1865', kind: 'devotional' },
  'spurgeon-vespertinas': { title: 'Lecturas vespertinas', ...cover('night', 'moon', 'sun', 'violet', 'white'), byline: 'C. H. Spurgeon', year: '1868', kind: 'devotional' },
  'spurgeon-ninos': { title: 'Spurgeon para Niños', ...cover('rose', 'storybook', 'sun', 'coral', 'white'), year: '', kind: 'children' },
}

// Tema neutro para lo que no es un material (una nota del día, el plan): la
// paleta de la marca, en la línea "Cielo" de la app (azul vivo, no sepia): lo
// que llega por WhatsApp o Instagram tiene que verse como la app que se abre
// después. En papel, el lomo celeste y el acento en el azul de acción.
const BRAND = { c: '#2B6CB0', spine: '#235A93', ink: '#FFFFFF', soft: 'rgba(255,255,255,.72)', acc: '#CFE4F8', papelAcc: '#2B6CB0', year: '', kind: null, papelSpine: '#5B9FDF' }

export function materialTheme(slug) {
  return THEMES[slug] ?? BRAND
}

// Paleta lista para dibujar según la variante: 'color' (por defecto) o 'papel'.
// spineInk: el texto y el logo del lomo (sobre el color del lomo).
export function coverPalette(slug, variant = 'color') {
  const th = materialTheme(slug)
  if (variant === 'papel') {
    return { ...PAPEL, spine: th.papelSpine ?? th.c, spineInk: th.papelSpine ? '#FFFFFF' : th.acc, acc: th.papelAcc, light: true }
  }
  return { c: th.c, spine: th.spine, spineInk: th.acc, ink: th.ink, soft: th.soft, acc: th.acc, light: false }
}

export const COVER_VARIANTS = ['color', 'papel']

// El color del libro DENTRO del lector (portada, capitular, ornamentos y la
// fecha del devocional): sobre el papel de la app, el acento legible del
// material (papelAcc); de noche, uno claro (bookAccDark, o el acento de la tapa).
// Se pasa como variables CSS (.book en index.css elige según el modo).
export function bookAccentVars(slug) {
  const th = materialTheme(slug)
  return { '--book-acc-light': th.papelAcc, '--book-acc-dark': th.bookAccDark ?? th.acc }
}
