// Los colores de las tapas: pocos, vivos y de la misma familia que la app. Cada tono trae
// todo lo que hace falta para escribir encima y para usarlo como tinta:
//   c fondo · ink texto · soft texto secundario · acc acento legible sobre `c`
//   paper el tono como tinta sobre papel claro · night como tinta de noche
//   spine el lomo de la imagen que se comparte
const NIGHT = '#15264F'
const light = { ink: '#FFFFFF', soft: 'rgba(255,255,255,.97)', acc: '#FFE9A8' }
const dark = { ink: NIGHT, soft: 'rgba(21,38,79,.84)', acc: NIGHT }

export const HUES = {
  night: { c: NIGHT, spine: '#0E1B3B', paper: '#2B3C73', night: '#F7C766', ...light },
  blue: { c: '#2463A8', spine: '#1B4F89', paper: '#2463A8', night: '#9CCBF7', ...light },
  violet: { c: '#6554C0', spine: '#5042A0', paper: '#5B4BB3', night: '#BDB2F5', ...light },
  green: { c: '#187A5B', spine: '#116148', paper: '#187A5B', night: '#86D9BB', ...light },
  teal: { c: '#137583', spine: '#0D5D69', paper: '#137583', night: '#86D5DF', ...light },
  coral: { c: '#CB4A2C', spine: '#A93A20', paper: '#B94226', night: '#FFAD97', ...light, acc: '#FFF1D6' },
  sun: { c: '#F5B83D', spine: '#DB9C1E', paper: '#875A00', night: '#F7C766', ...dark },
  sky: { c: '#BFE0FA', spine: '#93C6EF', paper: '#1F639B', night: '#BFE0FA', ...dark },
  rose: { c: '#F8CBC4', spine: '#EDA99F', paper: '#B23F2B', night: '#F8CBC4', ...dark },
  cream: { c: '#FFEBC2', spine: '#F2D08B', paper: '#875A00', night: '#FFEBC2', ...dark },
}

// Los cuatro colores del dibujo, por nombre.
const PAINT = { night: NIGHT, blue: '#2463A8', violet: '#6554C0', plum: '#4A3B9A', green: '#1E8A6A', leaf: '#187A5B', teal: '#1A8C99', coral: '#EE6C4D', sun: '#F5B83D', sky: '#BFE0FA', rose: '#F8CBC4', cream: '#FFF4DF', white: '#FFFFFF' }

// cover('sun', 'sunrise', 'coral', 'night') → la tapa: tono, dibujo y sus colores (a, b, w).
export function cover(hue, motif, a, b, w = 'cream') {
  const h = HUES[hue]
  return { c: h.c, spine: h.spine, ink: h.ink, soft: h.soft, acc: h.acc, papelAcc: h.paper, bookAccDark: h.night, motif, a: PAINT[a], b: PAINT[b], w: PAINT[w] }
}
