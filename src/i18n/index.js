import es from './es.json'

// Catálogos planos por idioma. `es` es la fuente de verdad; `en`/`pt` son
// borradores revisables. Sin librería externa: la app ya tiene su propio patrón
// de preferencias (useTheme/useAccent) y esto lo sigue.
//
// Solo `es` viaja en el bundle de entrada (además es el respaldo de las claves que
// falten). Los otros dos se bajan cuando hacen falta: los tres juntos eran casi
// todo el peso del entry y cada persona usa uno. Los chunks van en el precache
// (vite.config.js), así el idioma sigue andando sin conexión.
const CATALOGS = { es }
const LOADERS = {
  en: () => import('./en.json'),
  pt: () => import('./pt.json'),
}

export const hasLocale = (locale) => !LOADERS[locale] || !!CATALOGS[locale]

// Deja listo el catálogo de un idioma. Nunca lanza: si no se pudo bajar devuelve
// false y translate() sigue en español.
export async function ensureLocale(locale) {
  if (hasLocale(locale)) return true
  try {
    CATALOGS[locale] = (await LOADERS[locale]()).default
    return true
  } catch {
    return false
  }
}

export const SUPPORTED_LOCALES = ['es', 'en', 'pt']
export const FALLBACK_LOCALE = 'es'

// Interpolación de {params} y plurales ICU mínimos. Una clave con plural se
// guarda como objeto { one, other } y se elige con el param `count`.
//   translate('es', 'hoy.diasLeidos', { count: 3 }) → "3 días leídos"
export function translate(locale, key, params) {
  const catalog = CATALOGS[locale] || CATALOGS[FALLBACK_LOCALE]
  let value = catalog[key]
  // Fallback a español si la clave no existe todavía en el idioma pedido.
  if (value === undefined) value = CATALOGS[FALLBACK_LOCALE][key]
  if (value === undefined) return key // clave sin traducir: se ve, se corrige.

  if (value && typeof value === 'object') {
    const count = params?.count
    const form = count === 1 ? 'one' : 'other'
    value = value[form] ?? value.other ?? value.one ?? key
  }

  if (params) {
    value = value.replace(/\{(\w+)\}/g, (m, name) =>
      params[name] !== undefined ? String(params[name]) : m
    )
  }
  return value
}
