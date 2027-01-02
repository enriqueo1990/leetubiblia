import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import TabBar from './TabBar.jsx'
import Sidebar from './Sidebar.jsx'
import OfflineNotice from './OfflineNotice.jsx'
import WhatsNewGate from './WhatsNewGate.jsx'
import RouteFallback from './RouteFallback.jsx'
import { NAV_ITEMS, matchesExtra } from './nav.js'
import { prefetchTabsWhenIdle } from '../lib/routeImports.js'
import { useAuth } from '../lib/auth.jsx'
import { flushQueue } from '../lib/offline.js'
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
  // Cada pantalla se abre desde arriba: el navegador deja la altura de la anterior
  // al seguir un enlace. Con «atrás» la restaura él, y ahí no se toca; volver por
  // la miga a una lista lo resuelve useResumePlace, que corre después.
  const navType = useNavigationType()
  const shownPath = useRef(pathname)
  useLayoutEffect(() => {
    if (shownPath.current === pathname) return
    shownPath.current = pathname
    if (navType !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navType])
  const online = useOnlineStatus()
  // Con la app ya pintada, las demás pestañas se bajan en un rato ocioso.
  useEffect(() => {
    prefetchTabsWhenIdle()
  }, [])
  // Lo marcado y escrito sin señal sube desde cualquier pantalla, no solo desde Hoy.
  const uid = useAuth().user?.id
  useEffect(() => {
    if (online && uid) flushQueue(uid)
  }, [online, uid])
  const focusMode = pathname === '/orar'
  const networkDependent =
    pathname === '/oracion' ||
    pathname === '/orar' ||
    pathname.startsWith('/oracion/') ||
    pathname === '/grupos' ||
    pathname.startsWith('/grupos/')
  // En una pantalla ancha: lo que se lee va en una columna centrada; la sala del grupo, en
  // dos desde 1024; el resto, en dos desde 1240 (.desk, .today-split) o en una columna que
  // arranca en el mismo borde (page-one), para que los títulos no salten entre páginas.
  const width = /^\/(orar|materiales\/.+|planes\/[^/]+\/lectura)$/.test(pathname)
    ? 'page-read'
    : /^\/grupos\/[^/]+$/.test(pathname)
      ? 'page-room'
      : /^\/(ajustes\/.+|oracion\/.+|grupos\/.+|join)$/.test(pathname)
        ? 'page-wide page-one'
        : 'page-wide'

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
            className={`app-main ${nav.cls} mx-auto w-full max-w-content px-6 ${width}`}
            style={{
              paddingTop: 'max(env(safe-area-inset-top), 16px)',
              // La tab bar (57) y 40 de aire: lo último de la pantalla no queda pegado a ella.
              paddingBottom: focusMode ? '24px' : 'calc(97px + env(safe-area-inset-bottom))',
            }}
          >
            {!online && networkDependent && <OfflineNotice text={pathname === '/oracion' || focusMode ? 'connection.offline.pray' : pathname.startsWith('/grupos') ? 'connection.offline.group' : undefined} />}
            <Outlet />
          </main>
        </Suspense>
      </div>

      {!focusMode && <TabBar />}
      <WhatsNewGate />
    </div>
  )
}
