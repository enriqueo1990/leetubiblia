import React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import Root from './Root.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import AppUpdateBanner from './components/AppUpdateBanner.jsx'
import { PreferencesProvider } from './lib/preferences.jsx'
import { initInstallPrompt } from './lib/installPrompt.js'
import { initAppUpdate } from './lib/appUpdate.js'
import { initChunkRecovery } from './lib/chunkRecovery.js'
import { isStoreApp } from './lib/platform.js'
import { importPrivateRoot } from './lib/privateRoot.js'
import { initialLocale } from './hooks/useLocale.js'
import { ensureLocale, hasLocale } from './i18n/index.js'
import './styles/index.css'

// Capturarlo antes de montar React evita perder el único evento nativo si la
// sesión tarda en hidratarse. La UI decide más tarde cuándo ofrecerlo.
initInstallPrompt()
initAppUpdate()
initChunkRecovery()
// La TWA de Play trae ?source=twa solo en la primera carga: se marca antes de
// que cualquier redirección del router lo pierda.
isStoreApp()
// Safari en iOS solo aplica :active si el documento escucha toques: sin esto,
// la respuesta al toque de index.css no se ve en iPhone.
if (typeof document !== 'undefined') document.addEventListener('touchstart', () => {}, { passive: true })

// PreferencesProvider va por fuera de Auth: aplica tema/acento al instante y
// también sin sesión (onboarding). La sincronización con profiles ocurre dentro
// vía ProfilePrefSync (necesita ambos contextos).
// v7_startTransition: cada navegación es una transición de React. Junto con el
// Suspense de Layout, al cambiar de pestaña queda la pantalla anterior hasta que
// la nueva está lista (sin destello de esqueleto). Los setSearchParams de Oración
// y Progreso no dependen de esto: su estado visible vive en useState.
// v7_relativeSplatPath: comportamiento de v7 para rutas relativas bajo «*» (solo
// la usa el 404, con enlaces absolutos); además silencia el aviso de la consola.
const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }

const app = (
  <React.StrictMode>
    <BrowserRouter future={ROUTER_FUTURE}>
      <ErrorBoundary>
        <PreferencesProvider>
          <AppUpdateBanner />
          <Root />
        </PreferencesProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
)

// Las landings públicas (/info, /lideres, /biblioteca, /ayuda, /privacidad) se emiten con su
// HTML ya dentro de #root (data-prerendered, ver vite.config.js): React lo
// hidrata en lugar de reemplazarlo, así no hay parpadeo. El resto de rutas —y
// cualquier carga que llegue con el #root vacío, p. ej. el index.html de respaldo
// del service worker— monta de cero, con el splash.
const container = document.getElementById('root')
const prerendered = container.hasAttribute('data-prerendered')

function mount() {
  if (prerendered) {
    // scrollTopOnEnter (landingHydration.js) consume esta marca: en la carga en frío
    // no se fuerza el scroll arriba.
    window.__ltbHydrating = true
    hydrateRoot(container, app)
  } else {
    createRoot(container).render(app)
  }
  window.__ltbReactMounted = true

  // React montó: liberamos el flag del watchdog de arranque (ver index.html) para
  // que un eventual cuelgue posterior en esta misma sesión también pueda recargar.
  try {
    sessionStorage.removeItem('ltb.bootReload')
  } catch {
    /* no-op */
  }
}

// En inglés o portugués la app espera su catálogo detrás del splash (3 s como
// mucho; si no llega, arranca en español y cambia al llegar). Mientras tanto ya baja
// la app privada, para no sumar una espera a la otra. Las landings no esperan: su
// texto ya está en el HTML.
const LOCALE_WAIT_MS = 3000
const locale = initialLocale()
if (prerendered || hasLocale(locale)) {
  mount()
} else {
  importPrivateRoot().catch(() => {})
  Promise.race([ensureLocale(locale), new Promise((r) => setTimeout(r, LOCALE_WAIT_MS))]).then(mount)
}
