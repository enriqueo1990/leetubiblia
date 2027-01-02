import { createClient } from '@supabase/supabase-js'

// Cliente de Supabase. Las credenciales vienen de variables de entorno (.env local
// y variables de Cloudflare Pages) — nunca hardcodeadas (documento maestro §10.6).
// La anon key es segura para el frontend: la protege la RLS (migración 0002).
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  if (import.meta.env.DEV) {
    // Aviso temprano en dev si falta configurar el .env (ver .env.example).
    console.warn(
      '[supabase] Falta VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY. Copiá .env.example a .env y completá.'
    )
  }
}

// Lock en memoria que serializa el acceso al token dentro de esta única ventana.
// Reemplaza el navigatorLock por defecto de supabase-js, que usa navigator.locks
// y en PWA standalone de iOS puede quedar colgado en la primera llamada a
// getSession() (síntoma: "carga infinita la 1ª apertura, anda la 2ª"). La app
// corre en una sola ventana, así que no necesitamos coordinación entre pestañas.
let lockChain = Promise.resolve()
function inMemoryLock(_name, _acquireTimeout, fn) {
  const run = lockChain.then(fn, fn) // encadena tras la anterior (resuelva o falle)
  lockChain = run.then(
    () => {},
    () => {}
  )
  return run
}

// Sin señal, avisar ya: supabase-js reintenta tres veces (1, 2 y 4 s) y la pantalla
// quedaba cargando unos diez segundos. Un AbortError no se reintenta.
function fetchOrFailFast(input, init) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false && String(input?.url ?? input).includes('/rest/v1/')) {
    return Promise.reject(Object.assign(new Error('Failed to fetch: offline'), { name: 'AbortError' }))
  }
  return fetch(input, init)
}

export const supabase = createClient(url, anonKey, {
  global: { fetch: fetchOrFailFast },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true, // necesario para el magic link (Tarea 3)
    lock: inMemoryLock,
  },
})
