// Cuánto mide un título en la sans del sistema, en em, sin medir el DOM: la suma
// de los avances de cada letra. Con eso el CSS (.text-hero) elige el tamaño y
// «Romanos» entra igual que «Job», aunque sus letras sean mucho más anchas.
//
// Avances en negrita, medidos en Chrome: el mayor entre San Francisco (iPhone, Mac) y
// Arial (referencia para Android y Windows, donde la sans del sistema es otra). Los
// acentos no cambian el avance. Si cambia la fuente, hay que volver a medirlos, junto
// con tests/fixtures/title-widths.json.
const ADVANCE = {
  ' ': 0.278, ',': 0.278, '-': 0.441, '–': 0.576, ':': 0.333, ';': 0.333,
  A: 0.722, B: 0.722, C: 0.722, D: 0.722, E: 0.667, F: 0.611, G: 0.778, H: 0.729, I: 0.278,
  J: 0.558, K: 0.722, L: 0.611, M: 0.861, N: 0.722, O: 0.778, P: 0.667, Q: 0.778, R: 0.722,
  S: 0.667, T: 0.611, U: 0.722, V: 0.678, W: 0.965, X: 0.686, Y: 0.667, Z: 0.631,
  a: 0.556, b: 0.611, c: 0.556, d: 0.611, e: 0.556, f: 0.356, g: 0.611, h: 0.611, i: 0.278,
  j: 0.278, k: 0.556, l: 0.278, m: 0.889, n: 0.611, o: 0.611, p: 0.611, q: 0.611, r: 0.389,
  s: 0.556, t: 0.355, u: 0.611, v: 0.556, w: 0.79, x: 0.556, y: 0.556, z: 0.505,
}
const DIGIT = 0.656
const OTHER = 0.8 // una letra que no está en la tabla: mejor de más que salirse

export const TRACKING = -0.035 // el letter-spacing de .text-hero
const MARGIN = 1.02 // kerning y redondeos

// Más largo que esto en un renglón quedaría chico: el capítulo baja al siguiente.
const MAX_LINE = 9

export function textEm(text) {
  let em = 0
  for (const c of text.normalize('NFD').replace(/\p{M}/gu, '')) {
    em += (/\d/.test(c) ? DIGIT : ADVANCE[c] ?? OTHER) + TRACKING
  }
  return em * MARGIN
}

// El ancho que tiene que entrar en la columna: el título entero o, si es muy largo,
// el renglón más ancho entre el libro y su capítulo.
export function titleEm(name, numeric = '') {
  const line = textEm(numeric ? `${name} ${numeric}` : name)
  const em = line <= MAX_LINE ? line : Math.max(textEm(name), textEm(numeric))
  return Math.round(em * 1000) / 1000
}
