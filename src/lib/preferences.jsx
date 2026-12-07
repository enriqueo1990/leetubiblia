import { createContext, useContext, useMemo } from 'react'
import { useTheme } from '../hooks/useTheme.js'
import { useTextSize } from '../hooks/useTextSize.js'
import { useAccent } from '../hooks/useAccent.js'
import { useLocale } from '../hooks/useLocale.js'
import { useBibleProvider } from '../hooks/useBibleProvider.js'

// Contexto de preferencias (tema + acento + idioma + proveedor de Biblia). Aplica
// al DOM vía los hooks (localStorage para arranque instantáneo y uso sin sesión).
// Se sincroniza con profiles: ProfilePrefSync empuja el valor del perfil al
// cargar, y Ajustes persiste los cambios en profiles.accent_color / theme_pref /
// locale / bible_provider.
const PreferencesContext = createContext(null)

export function PreferencesProvider({ children }) {
  const theme = useTheme()
  const textSize = useTextSize()
  const accent = useAccent()
  const locale = useLocale()
  const bibleProvider = useBibleProvider()
  // Cada hook devuelve un objeto nuevo en cada render; se memoriza por sus campos
  // para que los componentes que llaman a usePreferences() (t()) no se
  // re-rendericen salvo que cambie una preferencia de verdad.
  const { themePref, setTheme, resolvedMode } = theme
  const { textSize: size, setTextSize } = textSize
  const { accent: accentKey, setAccent, accents } = accent
  const { locale: lang, setLocale, locales, t } = locale
  const { bibleProvider: provider, setBibleProvider, bibleProviders } = bibleProvider
  const value = useMemo(
    () => ({
      themePref,
      setTheme,
      resolvedMode,
      textSize: size,
      setTextSize,
      accent: accentKey,
      setAccent,
      accents,
      locale: lang,
      setLocale,
      locales,
      t,
      bibleProvider: provider,
      setBibleProvider,
      bibleProviders,
    }),
    [themePref, setTheme, resolvedMode, size, setTextSize, accentKey, setAccent, accents, lang, setLocale, locales, t, provider, setBibleProvider, bibleProviders]
  )
  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  )
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences debe usarse dentro de <PreferencesProvider>')
  return ctx
}
