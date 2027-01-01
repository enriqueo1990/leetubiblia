import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { supabase } from './supabase.js'
import { recordDiag } from './diag.js'
import { isPushSupported } from './push.js'
import { closePersonalData, isPersonalDataClosed, openPersonalData, removeStoredSession, within } from './personalData.js'
import { clearSessionFlags } from './sessionFlags.js'
import { clearCache } from './memCache.js'
import { clearShelfQueue, connectShelf, flushShelf, setParkedStore, setShelfReader, withParked } from './shelfQueue.js'

// Contexto de autenticación. Expone la sesión, el perfil del usuario y las
// acciones de auth (magic link, sign out). El onboarding decide qué pantalla
// mostrar según session + profile (ver src/components/Gate.jsx).
const AuthContext = createContext(null)

// La fila del estante lee la lista del servidor antes de cada cambio (shelfQueue.js).
setShelfReader(async (uid, signal) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('active_materials')
    .eq('id', uid)
    .abortSignal(signal)
    .single()
  if (error) throw error
  return data.active_materials
})

// Los cambios del estante hechos sin señal esperan en el teléfono.
const shelfKey = (uid) => `ltb.shelf.${uid}`
setParkedStore({
  read(uid) {
    try {
      return JSON.parse(localStorage.getItem(shelfKey(uid)) || '[]')
    } catch {
      return []
    }
  },
  write(uid, ops) {
    if (!isPersonalDataClosed(uid)) localStorage.setItem(shelfKey(uid), JSON.stringify(ops))
  },
})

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

// Este dispositivo deja de recibir avisos de quien sale (pueden traer pedidos
// privados) y se retiran los que ya estaban a la vista. Primero acá, que no depende
// de la red; con la suscripción dada de baja, la fila del servidor ya no llega a nadie.
async function dropPushHere() {
  if (!isPushSupported()) return null
  const reg = await within(navigator.serviceWorker.ready, 2000)
  const shown = await within(reg?.getNotifications?.(), 1000)
  shown?.forEach((n) => n.close())
  const sub = await within(reg?.pushManager.getSubscription(), 1000)
  if (!sub) return null
  await within(sub.unsubscribe(), 2000)
  return sub.endpoint
}

// Lo del servidor al salir: borrar la fila de avisos y anular la sesión. Con límite, y
// sin nada que pueda actuar tarde sobre la próxima persona: el borrado se aborta y la
// anulación lleva el token de quien salió. (`auth.signOut` no sirve para esto: ante un
// error de red no cierra nada, y si la red se cuelga queda en espera y termina
// cerrando la sesión de quien haya entrado después.)
const SERVER_SIGN_OUT_MS = 4000
async function signOutOnServer(uid, endpoint) {
  const controller = new AbortController()
  const deleteRow = async () => {
    if (!endpoint) return
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', uid)
      .eq('endpoint', endpoint)
      .abortSignal(controller.signal)
  }
  const revoke = async () => {
    const { data } = await supabase.auth.getSession()
    if (controller.signal.aborted || data.session?.user?.id !== uid) return
    await supabase.auth.admin.signOut(data.session.access_token, 'global')
  }
  await within(Promise.allSettled([deleteRow(), revoke()]), SERVER_SIGN_OUT_MS)
  controller.abort()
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
  // De quién es la sesión AHORA. Una respuesta que llega tarde (un guardado o una
  // carga en curso al cerrar sesión) no puede volver a poner el perfil en pantalla
  // ni en el dispositivo: en un teléfono compartido lo vería la próxima persona.
  const sessionUid = useRef(null)
  const fromCache = useRef(false) // el perfil a la vista es la copia del teléfono
  const applySession = useCallback((next) => {
    sessionUid.current = next?.user?.id ?? null
    if (sessionUid.current) openPersonalData(sessionUid.current)
    setSession((prev) => keepUser(prev, next))
  }, [])

  // Trae (o refresca) la fila de profiles del usuario logueado. Nunca lanza:
  // ante fallo de red/RLS cae a la caché local y, si no hay, marca profileError.
  const loadProfile = useCallback(async (userId) => {
    if (!userId) {
      setProfile(null)
      setProfileError(false)
      return
    }
    // Sin señal no se espera a que la red falle: se entra con lo guardado, y al volver
    // la señal se pide de nuevo.
    const known = navigator.onLine === false && readCachedProfile(userId)
    fromCache.current = !!known
    if (known) {
      setProfile(known)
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
      if (sessionUid.current !== userId) return
      if (error) throw error
      const row = withParked(userId, data ?? null)
      setProfile(row)
      setProfileError(false)
      if (row) {
        writeCachedProfile(userId, row)
        writeLastUser(userId)
      }
    } catch (e) {
      if (sessionUid.current !== userId) return
      // Sin conexión, timeout o error transitorio: usar la última copia conocida.
      const cached = readCachedProfile(userId)
      if (cached) {
        fromCache.current = true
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
    applySession({ user: { id: uid, email: cached.email ?? null }, offline: true })
    setProfile(cached)
    setProfileError(false)
    lastUid.current = uid
    return true
  }, [applySession])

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
        applySession(sess)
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
      applySession(sess)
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
  }, [loadProfile, tryOfflineSession, applySession])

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
          applySession(data.session)
          lastUid.current = data.session.user.id
          loadProfile(data.session.user.id)
        } else {
          lastUid.current = null
          applySession(null)
          setProfile(null)
        }
      } catch {
        /* sigue sin poder confirmar: queda en modo sesión conocida */
      }
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [loadProfile, applySession])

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

  // Cerrar sesión en ESTE dispositivo no depende de la red: al servidor se le avisa si
  // contesta, y después se cierra igual. Devuelve { error } solo si la sesión guardada
  // no se pudo borrar; en ese caso no se tocó nada más.
  const signOut = useCallback(async () => {
    const endpoint = uid ? await dropPushHere() : null
    if (uid && navigator.onLine !== false) await signOutOnServer(uid, endpoint)
    // ¿Está libre el candado del token? Con una renovación colgada, un signOut quedaría
    // en fila y correría sobre la sesión siguiente.
    const free = await within(supabase.auth.getSession().then(() => true), 1500)
    if (!removeStoredSession()) return { error: new Error('No se pudo borrar la sesión guardada') }
    // Desde acá, lo que termine tarde ya no es de la sesión vigente.
    offlineAuthRef.current = false
    lastUid.current = null
    sessionUid.current = null
    closePersonalData(uid)
    clearLastUser()
    clearSessionFlags(uid)
    // Las listas en memoria (pedidos, grupos, lectura) no pasan a la próxima cuenta.
    clearCache()
    clearShelfQueue()
    // Sin sesión guardada no va a la red: avisa a Supabase y a las otras pestañas.
    if (free) await within(supabase.auth.signOut({ scope: 'local' }), 1500)
    setOfflineAuth(false)
    applySession(null)
    setProfile(null)
    setProfileError(false)
    return { error: null }
  }, [uid, applySession])

  // Actualiza campos del perfil y refresca el estado local.
  // `ifShelf` (solo la fila del estante): escribir únicamente si active_materials
  // sigue siendo exactamente esa lista; si no, `data` vuelve null y no se tocó nada.
  const updateProfile = useCallback(
    async (patch, { ifShelf, signal } = {}) => {
      if (!uid) return { error: new Error('Sin sesión') }
      let query = supabase.from('profiles').update(patch).eq('id', uid)
      if (ifShelf) query = query.eq('active_materials', JSON.stringify(ifShelf))
      if (signal) query = query.abortSignal(signal)
      const { data, error } = await (ifShelf ? query.select().maybeSingle() : query.select().single())
      if (!error && data && sessionUid.current === uid) {
        // La fila del estante ya trae lo que esperaba en el teléfono; las demás, no.
        const row = ifShelf ? data : withParked(uid, data)
        setProfile(row)
        writeCachedProfile(uid, row)
      }
      return { data, error }
    },
    [uid]
  )

  useEffect(() => {
    const refresh = () => uid && fromCache.current && !offlineAuthRef.current && loadProfile(uid)
    window.addEventListener('online', refresh)
    return () => window.removeEventListener('online', refresh)
  }, [uid, loadProfile])

  // Lo que quedó sin subir del estante: se muestra ya, y sube al entrar, al volver la
  // señal o al volver a la app.
  const ready = !!profile
  useEffect(() => {
    if (!uid || !ready) return
    const disconnect = connectShelf(uid, {
      updateProfile,
      onLocal: (list) => {
        if (sessionUid.current !== uid) return
        setProfile((p) => {
          const row = p && { ...p, active_materials: list }
          writeCachedProfile(uid, row)
          return row
        })
      },
    })
    const flush = () => document.visibilityState === 'visible' && flushShelf(uid)
    flush()
    window.addEventListener('online', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      disconnect()
      window.removeEventListener('online', flush)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [uid, ready, updateProfile])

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
