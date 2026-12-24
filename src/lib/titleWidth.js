// Cuánto mide un título en la serif de la marca, en em, sin medir el DOM: la suma
// de los avances de cada letra. Con eso el CSS (.text-hero) elige el tamaño y
// «Romanos» entra igual que «Job», aunque sus letras sean mucho más anchas.
//
// Avances de Newsreader 500 en su corte para títulos (opsz 72, el más ancho),
// medidos en Chrome. Los acentos no cambian el avance. Si cambia la fuente, hay que
// volver a medirlos, junto con tests/fixtures/title-widths.json.
const ADVANCE = {
  ' ': 0.227, ',': 0.244, '-': 0.341, '–': 0.503, ':': 0.275, ';': 0.281,
  A: 0.746, C: 0.715, D: 0.775, E: 0.69, F: 0.629, G: 0.777, H: 0.845, I: 0.369, J: 0.402, K: 0.785,
  L: 0.637, M: 1.045, N: 0.783, O: 0.808, P: 0.651, R: 0.723, S: 0.578, T: 0.737, Z: 0.668,
  a: 0.526, b: 0.595, c: 0.481, d: 0.608, e: 0.503, f: 0.338, g: 0.529, h: 0.605, i: 0.291, k: 0.588,
  l: 0.285, m: 0.901, n: 0.613, o: 0.577, p: 0.608, q: 0.593, r: 0.428, s: 0.431, t: 0.386, u: 0.593,
  v: 0.579, w: 0.812, x: 0.571, y: 0.568, z: 0.488,
}
const DIGIT = 0.62
const OTHER = 0.8 // una letra que no está en la tabla: mejor de más que salirse

export const TRACKING = -0.035 // el letter-spacing de .text-hero
const MARGIN = 1.02 // kerning y redondeos

// Más largo que esto en un renglón quedaría chico: el capítulo baja al siguiente.
const MAX_LINE = 8.5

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
