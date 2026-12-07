import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { supabase } from './supabase.js'
import { recordDiag } from './diag.js'
import { unsubscribeFromPush } from './push.js'
import { clearOfflineData } from './offline.js'
import { clearSessionFlags } from './sessionFlags.js'
import { clearCache } from './memCache.js'

// Contexto de autenticación. Expone la sesión, el perfil del usuario y las
// acciones de auth (magic link, sign out). El onboarding decide qué pantalla
// mostrar según session + profile (ver src/components/Gate.jsx).
const AuthContext = createContext(null)

// Caché del perfil en localStorage, por usuario. Permite abrir la PWA sin conexión
// (o ante un fallo transitorio de red/RLS) sin colgarse esperando al servidor.
const profileCacheKey = (uid) => `ltb.profile.${uid}`

function readCachedProfile(uid) {
  try {
    return JSON.parse(localStorage.getItem(profileCacheKey(uid)) || 'null')
  } catch {
    return null
  }
}
// Último usuario que inició sesión en este dispositivo. Permite abrir la PWA sin
// conexión con su perfil en caché cuando el token venció y no se puede refrescar
// (supabase-js devuelve sesión null), en vez de mostrarle la bienvenida como si no
// tuviera cuenta. Se borra al cerrar sesión.
const LAST_USER_KEY = 'ltb.lastUser'
function readLastUser() {
  try {
    return localStorage.getItem(LAST_USER_KEY)
  } catch {
    return null
  }
}
function writeLastUser(uid) {
  try {
    localStorage.setItem(LAST_USER_KEY, uid)
  } catch {
    /* no crítico */
  }
}
function clearLastUser() {
  try {
    localStorage.removeItem(LAST_USER_KEY)
  } catch {
    /* no-op */
  }
}

function writeCachedProfile(uid, p) {
  try {
    if (p) localStorage.setItem(profileCacheKey(uid), JSON.stringify(p))
  } catch {
    /* cuota llena: no es crítico */
  }
}

// Renovar el token (o volver a la app) trae un objeto `user` nuevo aunque sea la
// misma persona, y todo lo que depende de `[user]` volvía a cargar: Orar ahora
// volvía a «1 de N» y Hoy a su esqueleto. Si el id y el correo no cambiaron, se
// conserva el `user` anterior: la sesión se actualiza (token) pero `user` es estable.
function keepUser(prev, next) {
  const a = prev?.user
  const b = next?.user
  if (a && b && a.id === b.id && (a.email ?? null) === (b.email ?? null)) return { ...next, user: a }
  return next
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  // true cuando hay sesión pero no pudimos cargar el perfil y tampoco hay caché:
  // el Gate ofrece reintentar en vez de quedarse en "Cargando…" para siempre.
  const [profileError, setProfileError] = useState(false)
  // Último user id para el que ya pedimos el perfil. Evita recargas redundantes
  // en cada TOKEN_REFRESHED (que no cambia el perfil) y deduplica el arranque.
  const lastUid = useRef(null)
  // Modo "sesión conocida sin red": hay perfil en caché de un usuario que ya había
  // entrado, pero no se puede validar el token. Se entra a la app (solo lectura
  // efectiva: toda escritura a la red falla de forma honesta) hasta que vuelva la
  // conexión y se confirme —o no— la sesión real.
  const [offlineAuth, setOfflineAuth] = useState(false)
  const offlineAuthRef = useRef(false)

  // Trae (o refresca) la fila de profiles del usuario logueado. Nunca lanza:
  // ante fallo de red/RLS cae a la caché local y, si no hay, marca profileError.
  const loadProfile = useCallback(async (userId) => {
    if (!userId) {
      setProfile(null)
      setProfileError(false)
      return
    }
    try {
      // Timeout de 5 s: en primera apertura PWA el SW puede demorar requests de
      // red mientras precachea. Sin timeout el promise cuelga indefinidamente y la
      // app queda en "Cargando…" aunque el backstop de 6 s ya bajó loading a false.
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 5000)
      let queryResult
      try {
        queryResult = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .abortSignal(controller.signal)
          .maybeSingle()
      } finally {
        clearTimeout(timeoutId)
      }
      const { data, error } = queryResult
      if (error) throw error
      setProfile(data ?? null)
      setProfileError(false)
      if (data) {
        writeCachedProfile(userId, data)
        writeLastUser(userId)
      }
    } catch (e) {
      // Sin conexión, timeout o error transitorio: usar la última copia conocida.
      const cached = readCachedProfile(userId)
      if (cached) {
        setProfile(cached)
        setProfileError(false)
      } else {
        setProfileError(true)
      }
      console.error('[auth] error cargando profile:', e?.message || e)
    }
  }, [])

  // Entra con el perfil cacheado si no hay red y hay un usuario conocido.
  const tryOfflineSession = useCallback(() => {
    if (typeof navigator === 'undefined' || navigator.onLine !== false) return false
    const uid = readLastUser()
    const cached = uid ? readCachedProfile(uid) : null
    if (!uid || !cached) return false
    offlineAuthRef.current = true
    setOfflineAuth(true)
    setSession({ user: { id: uid, email: cached.email ?? null }, offline: true })
    setProfile(cached)
    setProfileError(false)
    lastUid.current = uid
    return true
  }, [])

  useEffect(() => {
    let active = true
    let settled = false
    const finishLoading = () => {
      if (active && !settled) {
        settled = true
        setLoading(false)
      }
    }
    // Backstop: si getSession se cuelga (red), no quedarse en "Cargando…".
    // Telemetría temporal: marcamos si el backstop tuvo que disparar (getSession
    // no resolvió en 6 s → sospechoso del lock de navigator.locks en iOS PWA).
    const timer = setTimeout(() => {
      recordDiag('getsession_slow', { resolved: false, waitedMs: 6000 })
      // getSession sigue intentando refrescar un token vencido sin red: no dejar al
      // usuario sin su app; entrar con el perfil cacheado.
      tryOfflineSession()
      finishLoading()
    }, 6000)

    // Sesión inicial (incluye la que llega por el magic link vía detectSessionInUrl).
    const getSessionStart = Date.now()
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        // Si tardó más de 3 s en resolver, dejamos rastro (degradado, no colgado).
        const elapsed = Date.now() - getSessionStart
        if (elapsed > 3000) recordDiag('getsession_slow', { resolved: true, elapsedMs: elapsed })
        if (!active) return
        let sess = data.session

        // En localhost: auto-login con cuenta de prueba si no hay sesión activa.
        // Requiere VITE_DEV_EMAIL y VITE_DEV_PASSWORD en .env.local.
        if (
          import.meta.env.DEV &&
          !sess &&
          import.meta.env.VITE_DEV_EMAIL &&
          import.meta.env.VITE_DEV_PASSWORD
        ) {
          const { data: d } = await supabase.auth.signInWithPassword({
            email: import.meta.env.VITE_DEV_EMAIL,
            password: import.meta.env.VITE_DEV_PASSWORD,
          })
          sess = d?.session ?? null
        }

        if (!sess) {
          // Ya entramos con el perfil cacheado (backstop): no pisarlo con null.
          if (offlineAuthRef.current || tryOfflineSession()) return
        } else if (offlineAuthRef.current) {
          offlineAuthRef.current = false
          setOfflineAuth(false)
        }
        setSession((prev) => keepUser(prev, sess))
        lastUid.current = sess?.user?.id ?? null
        await loadProfile(sess?.user?.id)
      })
      .catch((e) => console.error('[auth] getSession falló:', e?.message || e))
      .finally(() => {
        clearTimeout(timer)
        finishLoading()
      })

    // Cambios de sesión (login por código, logout, refresh de token).
    // OJO: supabase-js ejecuta este callback con el lock del token TOMADO. Hacer
    // aquí un await a la BD (loadProfile → query que también pide el lock) genera
    // un deadlock con nuestro lock serial (ver supabase.js). Se manifiesta como
    // "splash infinito en la 1ª apertura" (evento INITIAL_SESSION) y "pantalla en
    // blanco al volver a la pestaña" (TOKEN_REFRESHED). La solución canónica es
    // diferir el trabajo con setTimeout(…, 0): el lock se libera antes de correr.
    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      if (!active) return
      // Un null espurio (INITIAL_SESSION sin red) no debe tirar la sesión conocida.
      if (!sess && offlineAuthRef.current && event !== 'SIGNED_OUT') return
      if (sess && offlineAuthRef.current) {
        offlineAuthRef.current = false
        setOfflineAuth(false)
      }
      setSession((prev) => keepUser(prev, sess))
      const uid = sess?.user?.id ?? null
      setTimeout(() => {
        if (!active) return
        // El refresh de token no cambia el perfil: recargá solo si cambió el user.
        if (uid && uid === lastUid.current) return
        lastUid.current = uid
        loadProfile(uid)
      }, 0)
    })

    return () => {
      active = false
      clearTimeout(timer)
      sub.subscription.unsubscribe()
    }
  }, [loadProfile, tryOfflineSession])

  // Al volver la red en modo sesión conocida: confirmar la sesión real. Si no hay
  // (token vencido de verdad), recién ahí se muestra la bienvenida, con aviso.
  useEffect(() => {
    async function onOnline() {
      if (!offlineAuthRef.current) return
      try {
        const { data } = await supabase.auth.getSession()
        offlineAuthRef.current = false
        setOfflineAuth(false)
        if (data?.session) {
          setSession((prev) => keepUser(prev, data.session))
          lastUid.current = data.session.user.id
          loadProfile(data.session.user.id)
        } else {
          lastUid.current = null
          setSession(null)
          setProfile(null)
        }
      } catch {
        /* sigue sin poder confirmar: queda en modo sesión conocida */
      }
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [loadProfile])

  // Hay sesión pero el perfil aún no existe (no es error de red: la fila todavía
  // no fue creada por el trigger de alta, típico en la 1ª apertura tras registrarse).
  // Reintentamos en vez de dejar al Gate en el splash para siempre (ver Gate.jsx).
  useEffect(() => {
    if (!session?.user?.id || profile || profileError) return
    let n = 0
    // Telemetría temporal: este camino solía colgar el Gate en el splash.
    recordDiag('profile_retry', { reason: 'session sin profile al montar' })
    let giveUp
    const t = setInterval(() => {
      n += 1
      loadProfile(session.user.id)
      if (n >= 5) {
        clearInterval(t) // ~10 s de reintentos; luego paramos
        // Y avisamos: sin esto el splash quedaba para siempre sin mensaje ni salida.
        giveUp = setTimeout(() => setProfileError(true), 2500)
      }
    }, 2000)
    return () => {
      clearInterval(t)
      clearTimeout(giveUp)
    }
  }, [session, profile, profileError, loadProfile])

  // Envía un código de 6 dígitos al email (sin contraseña). Se usa OTP por código
  // en vez de magic link porque el link abre el navegador y no la PWA instalada,
  // dejando la sesión fuera de la app. El código se ingresa dentro de la PWA.
  // createIfMissing=false (modo "ingresar"): si el correo no tiene cuenta, NO la
  // crea en silencio (un typo no genera una cuenta fantasma); Supabase devuelve error.
  const signInWithEmail = useCallback(async (email, { createIfMissing = true } = {}) => {
    return supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: createIfMissing },
    })
  }, [])

  // Verifica el código de 6 dígitos e inicia sesión. onAuthStateChange hace el resto.
  const verifyEmailCode = useCallback(async (email, token) => {
    return supabase.auth.verifyOtp({ email, token, type: 'email' })
  }, [])

  // Las acciones dependen solo del id (no del objeto sesión, que cambia con cada
  // renovación del token): así su identidad es estable y los efectos de las
  // pantallas que las usan no se re-disparan cada hora.
  const uid = session?.user?.id ?? null

  const signOut = useCallback(async () => {
    // Desvincular el endpoint mientras la sesión todavía autoriza su DELETE.
    // Así este dispositivo no recibe pedidos privados después de salir.
    if (uid) await unsubscribeFromPush(uid)
    await supabase.auth.signOut()
    if (uid) {
      try {
        localStorage.removeItem(profileCacheKey(uid))
      } catch {
        /* no-op */
      }
      clearOfflineData(uid)
    }
    clearLastUser()
    clearSessionFlags(uid)
    // Las listas en memoria (pedidos, grupos, lectura) no pasan a la próxima cuenta.
    clearCache()
    offlineAuthRef.current = false
    setOfflineAuth(false)
    lastUid.current = null
    setProfile(null)
    setProfileError(false)
  }, [uid])

  // Actualiza campos del perfil y refresca el estado local.
  const updateProfile = useCallback(
    async (patch) => {
      if (!uid) return { error: new Error('Sin sesión') }
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', uid)
        .select()
        .single()
      if (!error) {
        setProfile(data)
        writeCachedProfile(uid, data)
      }
      return { data, error }
    },
    [uid]
  )

  const refreshProfile = useCallback(() => loadProfile(uid), [loadProfile, uid])

  // Valor memorizado: el proveedor solo re-renderiza a sus consumidores cuando
  // cambia algo de esto, no en cada render del árbol de arriba.
  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      profileError,
      signInWithEmail,
      verifyEmailCode,
      signOut,
      updateProfile,
      refreshProfile,
      offlineAuth,
      // Había una sesión en este dispositivo y ya no es válida: la bienvenida avisa.
      sessionExpired: !loading && !session && !!readLastUser(),
    }),
    [session, profile, loading, profileError, signInWithEmail, verifyEmailCode, signOut, updateProfile, refreshProfile, offlineAuth]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
