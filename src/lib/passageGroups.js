// Junta los pasajes seguidos del mismo libro para mostrarlos juntos
// (un libro y sus capítulos), puro. Cada referencia conserva su lugar en la lista:
// los capítulos se abren por separado. Un libro sin número (Judas) va solo.
import { bookLabelParts } from '../i18n/books.js'
import { passageLine } from './passageLine.js'

export function groupPassages(refs, locale) {
  const groups = []
  for (const ref of refs ?? []) {
    const { name, numeric } = bookLabelParts(ref, locale)
    const last = groups[groups.length - 1]
    if (numeric && last?.items[0].numeric && last.name === name) last.items.push({ ref, numeric })
    else groups.push({ name, items: [{ ref, numeric }] })
  }
  return groups
}

// La lectura ya hecha, en un renglón: hasta dos libros van con sus capítulos; con
// más, solo los libros, sin repetir (los capítulos aparecen al desplegarlo).
export function passageSummary(refs, locale) {
  const names = [...new Set(groupPassages(refs, locale).map((g) => g.name))]
  return names.length > 2 ? names.join(' · ') : passageLine(refs, locale)
}
