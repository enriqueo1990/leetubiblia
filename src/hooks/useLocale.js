import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { translate, ensureLocale, hasLocale, SUPPORTED_LOCALES, FALLBACK_LOCALE } from '../i18n/index.js'

// Idiomas disponibles. El `label` es el nombre nativo (no se traduce) y alimenta
// el selector de Ajustes, igual que ACCENTS alimenta el de acentos.
export const LOCALES = [
  { key: 'es', label: 'Español' },
  { key: 'en', label: 'English' },
  { key: 'pt', label: 'Português' },
]

const STORAGE_KEY = 'ltb.locale'

// Primera visita sin preferencia guardada: intentamos el idioma del navegador,
// restringido a los soportados; si no, español.
function detectDefault() {
  const nav = (navigator.language || '').slice(0, 2).toLowerCase()
  return SUPPORTED_LOCALES.includes(nav) ? nav : FALLBACK_LOCALE
}

// Idioma del arranque. main.jsx lo usa para bajar el catálogo antes de montar.
export function initialLocale() {
  return localStorage.getItem(STORAGE_KEY) || detectDefault()
}

function applyLocale(locale) {
  document.documentElement.lang = locale
}

export function useLocale() {
  const [locale, setLocaleState] = useState(initialLocale)
  // ¿Está en memoria el catálogo del idioma actual? Normalmente sí (main.jsx y
  // setLocale lo esperan); si la red tardó, se pinta en español y se actualiza.
  const [ready, setReady] = useState(() => hasLocale(locale))
  // Último idioma pedido: si se tocan dos seguidos, gana el último.
  const wanted = useRef(locale)

  useEffect(() => {
    applyLocale(locale)
    localStorage.setItem(STORAGE_KEY, locale)
  }, [locale])

  useEffect(() => {
    let alive = true
    const load = () => ensureLocale(locale).then((ok) => alive && setReady(ok))
    load()
    // Si falló por falta de red, se reintenta al volver.
    window.addEventListener('online', load)
    return () => {
      alive = false
      window.removeEventListener('online', load)
    }
  }, [locale])

  // Cambia cuando el catálogo ya está: la pantalla pasa de un idioma al otro sin
  // un destello en español.
  const setLocale = useCallback((key) => {
    if (!SUPPORTED_LOCALES.includes(key)) return
    wanted.current = key
    if (hasLocale(key)) {
      setLocaleState(key)
      return
    }
    ensureLocale(key).then(() => {
      if (wanted.current === key) setLocaleState(key)
    })
  }, [])

  // `t` cambia de identidad al cambiar el idioma, para que los componentes que lo
  // usan se vuelvan a renderizar con las nuevas cadenas (también cuando el
  // catálogo llega tarde: por eso depende de `ready`).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useMemo(() => (key, params) => translate(locale, key, params), [locale, ready])

  return { locale, setLocale, locales: LOCALES, t }
}
