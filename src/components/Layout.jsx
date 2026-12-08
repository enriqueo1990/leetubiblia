import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import TabBar from './TabBar.jsx'
import Sidebar from './Sidebar.jsx'
import OfflineNotice from './OfflineNotice.jsx'
import WhatsNewGate from './WhatsNewGate.jsx'
import RouteFallback from './RouteFallback.jsx'
import { NAV_ITEMS, matchesExtra } from './nav.js'
import { prefetchTabsWhenIdle } from '../lib/routeImports.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'

// Cascarón responsive (documento maestro §4.7 / README — Responsive):
//  - El contenido vive SIEMPRE en una columna centrada de ancho acotado (~600px).
//    En pantallas grandes crece el aire alrededor, nunca el contenido.
//  - Móvil/tablet: tab bar inferior (deja hueco al fondo para no taparla).
//  - Desktop ≥1024px: sidebar a la izquierda; el contenido se desplaza tras él.
// Dirección de la transición según la profundidad de la ruta: entrar a un
// detalle (/oracion → /oracion/:id) desliza desde la derecha, volver desliza
// desde la izquierda. Entre pestañas (o al saltar de un detalle a otra
// pestaña) solo un fundido corto: son lugares paralelos, no uno detrás del
// otro. Valores y curvas en index.css (screen-fade / screen-push / screen-pop).
const depth = (p) => p.split('/').filter(Boolean).length
// ¿A qué pestaña pertenece la ruta? (incluye su subárbol: /recorrido es Progreso)
function sectionOf(path) {
  const item = NAV_ITEMS.find(
    (it) =>
      path === it.to ||
      (it.to !== '/' && path.startsWith(`${it.to}/`)) ||
      matchesExtra(it, path, true)
  )
  return item?.to ?? null
}
function enterClass(from, to) {
  if (from === to) return 'screen-fade'
  const sa = sectionOf(from)
  const sb = sectionOf(to)
  if (sa && sb && sa !== sb) return 'screen-fade'
  const a = depth(from)
  const b = depth(to)
  if (b > a && a > 0) return 'screen-push'
  if (b < a && b > 0) return 'screen-pop'
  return 'screen-fade'
}

export default function Layout() {
  const { pathname } = useLocation()
  const [nav, setNav] = useState({ path: pathname, cls: 'screen-fade' })
  if (nav.path !== pathname) setNav({ path: pathname, cls: enterClass(nav.path, pathname) })
  const online = useOnlineStatus()
  // Con la app ya pintada, las demás pestañas se bajan en un rato ocioso.
  useEffect(() => {
    prefetchTabsWhenIdle()
  }, [])
  const focusMode = pathname === '/orar'
  const networkDependent =
    pathname === '/oracion' ||
    pathname === '/orar' ||
    pathname.startsWith('/oracion/') ||
    pathname === '/grupos' ||
    pathname.startsWith('/grupos/')
  const managementWide =
    pathname === '/ajustes' ||
    pathname.startsWith('/ajustes/') ||
    pathname === '/progreso' ||
    pathname === '/recorrido' ||
    /^\/grupos\/[^/]+$/.test(pathname)

  return (
    <div className="min-h-full bg-app">
      {!focusMode && <Sidebar />}

      {/* En desktop el contenido arranca después del sidebar (250px) */}
      <div className={focusMode ? '' : 'lg:pl-[250px]'}>
        {/* El Suspense de las rutas vive acá (no en App) para que la tab bar y el
            sidebar sigan en pantalla mientras baja una pantalla. Va POR FUERA del
            <main key={pathname}>: así es el mismo límite en cada navegación y,
            como el router navega con startTransition (main.jsx), React deja la
            pantalla anterior a la vista hasta que la nueva está lista, en vez de
            mostrar el esqueleto. Un límite nuevo en cada ruta mostraría siempre
            el esqueleto. */}
        <Suspense fallback={<RouteFallback />}>
          <main
            key={pathname}
            data-focus={focusMode ? '' : undefined}
            className={`${nav.cls} mx-auto w-full max-w-content px-6 ${managementWide ? 'lg:max-w-[1040px]' : 'lg:max-w-content-wide'}`}
            style={{
              paddingTop: 'max(env(safe-area-inset-top), 16px)',
              // Espacio para no quedar bajo la tab bar en móvil/tablet
              paddingBottom: focusMode ? '24px' : 'calc(72px + env(safe-area-inset-bottom))',
            }}
          >
            {!online && networkDependent && <OfflineNotice />}
            <Outlet />
          </main>
        </Suspense>
      </div>

      {!focusMode && <TabBar />}
      <WhatsNewGate />
    </div>
  )
}
