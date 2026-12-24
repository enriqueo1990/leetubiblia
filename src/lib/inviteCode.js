// Lo que se escribe o se pega en el campo del código: el código solo, el enlace o el
// mensaje entero de WhatsApp. Los códigos los genera gen_invite_code() (migración 0005):
// seis caracteres, mayúsculas y números, sin I, O, 0 ni 1.
const LENGTH = 6
const REAL = /^[A-HJ-NP-Z2-9]{6}$/
// Caracteres sin ancho y marcas de dirección que WhatsApp y otras apps meten al copiar.
const INVISIBLE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g

const clean = (text) => String(text ?? '').replace(INVISIBLE, '').replace(/\s/g, ' ')
const alnum = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

function decode(s) {
  try {
    return decodeURIComponent(s)
  } catch {
    return s // un % suelto: se usa tal cual
  }
}

// Los códigos que trae un enlace de invitación. Después de los seis caracteres puede
// venir cualquier cosa pegada (un punto, un paréntesis, la palabra siguiente).
function fromLinks(text) {
  return [...text.matchAll(/[?&]code=([^&\s#]+)/gi)]
    .map((m) => /^[^A-Z0-9]*([A-Z0-9]+)/.exec(decode(m[1]).toUpperCase())?.[1].slice(0, LENGTH))
    .filter(Boolean)
}

// En un mensaje sin enlace: palabras de seis caracteres escritas en mayúsculas, o que
// mezclan letras y números. Una palabra común («grupos») o un teléfono no cuentan.
function fromWords(text) {
  const words = text
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => /^[A-Za-z0-9]{6}$/.test(w) && /[A-Za-z]/.test(w) && (w === w.toUpperCase() || /\d/.test(w)))
    .map((w) => w.toUpperCase())
  const real = words.filter((w) => REAL.test(w))
  return real.length ? real : words
}

// Los códigos posibles de un texto pegado. Más de uno: que elija la persona.
export function codeCandidates(text) {
  const s = clean(text)
  const links = fromLinks(s)
  if (links.length) return [...new Set(links)]
  // Un código solo, aunque venga con espacios o puntuación («BUE NO1», «BUENO1.»).
  const solo = alnum(s)
  if (solo.length <= LENGTH || !s.trim().includes(' ')) return solo ? [solo] : []
  return [...new Set(fromWords(s))]
}

// El código, si se reconoce uno solo. Si no, el texto en mayúsculas para corregirlo.
export function codeFromText(text) {
  const found = codeCandidates(text)
  return found.length === 1 ? found[0] : clean(text).toUpperCase()
}
