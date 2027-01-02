import { useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { NAV_ITEMS } from './nav.js'
import { activeTab } from '../lib/activeTab.js'
import { prefetchRoute } from '../lib/routeImports.js'
import { usePreferences } from '../lib/preferences.jsx'
import { useHideOnScroll } from '../hooks/useHideOnScroll.js'

// El lector de un material (/materiales/<slug>) es lectura larga: ahí la barra
// se aparta mientras bajás y vuelve al subir o al llegar al final.
const READER_PATH = /^\/materiales\/[^/]+$/

function TabItem({ to, labelKey, Icon, on }) {
  const { pathname } = useLocation()
  const { t } = usePreferences()
  const [tapped, setTapped] = useState(false)
  const timerRef = useRef(null)

  function triggerAnim() {
    clearTimeout(timerRef.current)
    // reinicia la animación si se toca dos veces seguidas
    setTapped(false)
    requestAnimationFrame(() => {
      setTapped(true)
      // Lo que dura el guiño del ícono (--dur-moment en index.css).
      timerRef.current = setTimeout(() => setTapped(false), 600)
    })
  }

  return (
    <li className="flex-1">
      <Link
        to={to}
        aria-current={on ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-1 py-2 select-none tab-item${tapped ? ' tab-tapped' : ''}`}
        // Precarga la pantalla al apoyar el dedo o pasar el mouse: el chunk
        // llega en los ~100 ms que faltan para el click (si la precarga ociosa
        // de Layout no lo trajo antes).
        onPointerDown={() => prefetchRoute(to)}
        onPointerEnter={() => prefetchRoute(to)}
        // Un solo disparador: antes touchstart y click lo arrancaban dos veces
        // seguidas en el teléfono (el segundo cortaba al primero). click cubre
        // dedo, mouse y teclado.
        onClick={() => {
          triggerAnim()
          // Tocar la pestaña en la que ya estás sube al inicio, como en el resto del teléfono.
          if (pathname === to) window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
        }}
        style={{ color: on ? 'var(--accent-ink)' : 'var(--text-soft)', minHeight: 56 }}
      >
        <Icon size={25} />
        <span className="text-caption" style={{ fontWeight: on ? 600 : 500 }}>
          {t(labelKey)}
        </span>
      </Link>
    </li>
  )
}

// Tab bar inferior translúcida (móvil/tablet). En desktop (≥1024px) se oculta y
// la reemplaza el Sidebar. El fondo va de borde a borde, como la tapa de Hoy; las
// pestañas quedan centradas bajo la columna (README — Responsive).
export default function TabBar() {
  const { t } = usePreferences()
  const location = useLocation()
  const { pathname } = location
  const active = activeTab(NAV_ITEMS, location, { mobile: true })
  const hidden = useHideOnScroll(READER_PATH.test(pathname))
  return (
    <nav
      className={`tabbar-slide lg:hidden fixed bottom-0 inset-x-0 z-20${hidden ? ' tabbar-hidden' : ''}`}
      aria-label={t('nav.main')}
      data-tabs=""
    >
      <div
        className="border-t border-hairline"
        style={{
          backgroundColor: 'var(--tabbar-bg)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <ul className="mx-auto flex max-w-content">
          {NAV_ITEMS.map((item) => (
            <TabItem key={item.to} {...item} on={item.to === active} />
          ))}
        </ul>
      </div>
    </nav>
  )
}
