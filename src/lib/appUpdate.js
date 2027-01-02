// Versiones nuevas. Se buscan al abrir la app, al volver a ella y al recuperar la señal:
// en el celular queda abierta de fondo por días y casi nunca se abre de cero.
// Con la versión lista, la app se recarga sola apenas se abre o se vuelve, si nadie está
// escribiendo ni hay una hoja abierta. Si ya se empezó a usar, aparece el aviso y la recarga
// espera al próximo cambio de pantalla o regreso.
//
// Dos maneras de enterarse: el service worker nuevo, y los archivos que nombra el HTML
// publicado (donde no hay service worker, o si se activó antes de que se lo escuchara).

const CHECK_EVERY_MS = 20_000
export const ARRIVAL_MS = 30_000 // recién abierta o recién de vuelta
export const QUIET_MS = 1_500 // sin tocar la pantalla: no se corta un toque
const KEY = 'ltb:update-reload'
export const SAME_VERSION_MS = 10 * 60_000

let initialized = false
let updateAvailable = false // muestra el aviso
const listeners = new Set()

function show(next) {
  if (updateAvailable === next) return
  updateAvailable = next
  listeners.forEach((listener) => listener())
}

// Los archivos de entrada que nombra un HTML: cambian con cada versión.
export const entryOf = (html) =>
  [...new Set(String(html).match(/\/assets\/index-[\w-]+\.(?:js|css)/g) ?? [])].sort().join(' ')

// ¿Qué hacer con una versión lista? 'reload', 'wait' (todavía no, en silencio) o 'notice'.
export function nextStep({ now, arrivedAt, touchedAt, busy, moved }) {
  if (!busy && moved) return 'reload'
  if (now - arrivedAt >= ARRIVAL_MS || busy) return 'notice'
  return now - touchedAt < QUIET_MS ? 'wait' : 'reload'
}

// Una recarga automática por versión: si después sigue la anterior (el CDN todavía no la
// tiene en todos lados), se vuelve a probar más tarde en vez de recargar en bucle.
export function claimReload(storage, version, now = Date.now()) {
  try {
    const last = JSON.parse(storage.getItem(KEY) ?? 'null')
    if (last?.version === version && now - last.at < SAME_VERSION_MS) return false
    storage.setItem(KEY, JSON.stringify({ version, at: now }))
    return true
  } catch {
    return false // sin candado, mejor el aviso
  }
}

export function initAppUpdate() {
  if (initialized || typeof window === 'undefined' || import.meta.env?.DEV) return
  initialized = true

  const sw = navigator.serviceWorker
  let controlled = Boolean(sw?.controller)
  const current = entryOf(document.documentElement.outerHTML)
  const typed = new Set() // campos donde se escribió
  let arrivedAt = Date.now()
  let touchedAt = 0
  let checkedAt = 0
  let ready = null // la versión que espera
  let readyPath = null
  let timer = null

  // El código de ingreso llega por correo: se sale a buscarlo y se vuelve a esa pantalla.
  const busy = () => {
    for (const field of typed) if (!field.isConnected) typed.delete(field)
    return (
      [...typed].some((field) => (field.value ?? field.textContent ?? '').trim() !== '') ||
      document.querySelector('[role="dialog"], [role="alertdialog"], input[autocomplete="one-time-code"]') !== null
    )
  }

  const step = () => {
    if (!ready || document.visibilityState !== 'visible') return
    const next = nextStep({ now: Date.now(), arrivedAt, touchedAt, busy: busy(), moved: window.location.pathname !== readyPath })
    if (next === 'reload' && claimReload(window.sessionStorage, ready)) {
      clearInterval(timer)
      applyAppUpdate()
    } else if (next !== 'wait') {
      show(true)
    }
  }

  const setReady = (version) => {
    if (ready) return
    ready = version
    readyPath = window.location.pathname
    timer = setInterval(step, 500)
    step()
  }

  const check = async () => {
    if (ready || Date.now() - checkedAt < CHECK_EVERY_MS) return
    checkedAt = Date.now()
    const registration = await sw?.getRegistration().catch(() => null)
    await registration?.update().catch(() => {})
    try {
      // Con parámetro, el service worker no responde con su copia.
      const res = await fetch(`/?v=${Date.now()}`, { cache: 'no-store' })
      const published = res.ok ? entryOf(await res.text()) : ''
      if (!published || !current || published === current) return
      // Si el service worker nuevo se está instalando, avisa él al quedar listo: recargar
      // antes traería otra vez la versión guardada.
      if (registration?.installing || registration?.waiting) return
      setReady(published)
    } catch {
      checkedAt = 0 // sin señal: se busca al volver
    }
  }

  const arrive = () => {
    if (document.visibilityState !== 'visible') return
    arrivedAt = Date.now()
    step()
    check()
  }

  sw?.addEventListener('controllerchange', () => {
    // El primero es la instalación, no una versión nueva.
    if (controlled) setReady(`sw ${Date.now()}`)
    controlled = true
  })
  document.addEventListener('visibilitychange', arrive)
  window.addEventListener('pageshow', (event) => event.persisted && arrive())
  window.addEventListener('online', check)
  const touched = () => {
    touchedAt = Date.now()
  }
  for (const type of ['pointerdown', 'keydown', 'scroll']) window.addEventListener(type, touched, { capture: true, passive: true })
  document.addEventListener('input', ({ target }) => {
    if (!target.matches?.('[type="checkbox"], [type="radio"], [type="range"]')) typed.add(target)
  }, true)

  if (document.readyState === 'complete') check()
  else window.addEventListener('load', check, { once: true })
}

export function getAppUpdateSnapshot() {
  return updateAvailable
}

export function subscribeToAppUpdate(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function applyAppUpdate() {
  window.location.reload()
}
