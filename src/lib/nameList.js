// «Marta», «Marta y Julián», «Marta, Julián y 3 más»: nombres para una frase corta.
// `more(n)`: cómo se dice el resto.
export function nameList(names, locale, more, max = 2) {
  const shown = names.slice(0, names.length === max + 1 ? max + 1 : max)
  const rest = names.length - shown.length
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(rest > 0 ? [...shown, more(rest)] : shown)
}
