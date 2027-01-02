import { lazy, Suspense, useState } from 'react'
import { useLocation } from 'react-router-dom'
import LaunchReady from './components/LaunchReady.jsx'
import { importPrivateRoot } from './lib/privateRoot.js'
import { isNewYearPreview } from './lib/newYear.js'

const PrivateRoot = lazy(importPrivateRoot)
const NewYearScreen = lazy(() => import('./components/NewYearScreen.jsx'))
const Info = lazy(() => import('./screens/Info.jsx'))
const Ayuda = lazy(() => import('./screens/Ayuda.jsx'))
const Lideres = lazy(() => import('./screens/Lideres.jsx'))
const Biblioteca = lazy(() => import('./screens/Biblioteca.jsx'))
const Privacidad = lazy(() => import('./screens/Privacidad.jsx'))
const QuienEsJesus = lazy(() => import('./screens/QuienEsJesus.jsx'))

const PUBLIC_ROUTES = {
  '/info': Info,
  '/lideres': Lideres,
  '/biblioteca': Biblioteca,
  '/ayuda': Ayuda,
  '/privacidad': Privacidad,
  '/quien-es-jesus': QuienEsJesus,
  // Compatibilidad client-side; Netlify hace el 301 cuando la navegación es fría.
  '/guia': Ayuda,
  '/grupos-de-discipulado': Lideres,
  '/guia-lideres': Lideres,
}

function PublicFallback() {
  return (
    <div data-launch-pending="true" className="min-h-[100dvh] bg-app px-6 pt-12" aria-hidden="true">
      <div className="mx-auto max-w-[680px] animate-pulse">
        <div className="h-4 w-32 rounded-pill bg-surface-alt" />
        <div className="mt-14 h-10 w-4/5 rounded-pill bg-surface-alt" />
        <div className="mt-3 h-10 w-3/5 rounded-pill bg-surface-alt" />
        <div className="mt-8 h-4 w-full rounded-pill bg-surface-alt" />
        <div className="mt-2 h-4 w-5/6 rounded-pill bg-surface-alt" />
      </div>
    </div>
  )
}

// Muestra de la pantalla de Año nuevo (lib/newYear.js): va por encima de todo y sus
// botones solo la cierran.
function NewYearPreview() {
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && isNewYearPreview(window.location))
  if (!open) return null
  const close = () => setOpen(false)
  return (
    <Suspense fallback={null}>
      <NewYearScreen year={new Date().getFullYear()} fresh onKeep={close} onNews={close} onRestart={close} onChange={close} onAdd={close} />
    </Suspense>
  )
}

// Router de frontera: las landings no importan AuthProvider, Supabase ni la app
// privada. Al navegar a "/" se descarga ese árbol recién entonces.
export default function Root() {
  const { pathname } = useLocation()
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const PublicPage = PUBLIC_ROUTES[normalizedPath]

  return (
    <>
      <Suspense fallback={<PublicFallback />}>
        {PublicPage ? <LaunchReady><PublicPage /></LaunchReady> : <PrivateRoot />}
      </Suspense>
      <NewYearPreview />
    </>
  )
}
