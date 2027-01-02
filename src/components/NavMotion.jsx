import { startTransition, useContext, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { UNSAFE_LocationContext as LocationContext } from 'react-router-dom'
import { navKind } from '../lib/navKind.js'
import { NavKindContext } from '../lib/navShown.js'
import { prefersReducedMotion } from '../lib/motion.js'
import { prefetchRoute, routeReady } from '../lib/routeImports.js'
import { rescueTaps } from '../lib/transitionTaps.js'

// El paso de una pantalla a otra. El router cambia la dirección; acá se decide cuándo se
// ve: la pantalla anterior y la nueva se mueven JUNTAS (View Transitions, ver «Navegar» en
// index.css), en vez de que una desaparezca de golpe y la otra aparezca sobre la nada.
//
//  - La pantalla nueva tiene que estar bajada: mientras tanto queda la anterior.
//  - La tapa de un libro o de un plan viaja de la fila a su página, y de vuelta.
//  - Sin View Transitions, con movimiento reducido o si el teléfono ya animó el gesto de
//    volver, no se anima dos veces: Layout usa su clase de siempre, o nada.
//
// Las rutas de adentro leen la dirección que se está MOSTRANDO (este contexto), no la que
// viene en camino: la pantalla que se va no se entera de que ya cambió.
const place = (ctx) => ({ path: ctx.location.pathname, state: ctx.location.state, idx: window.history.state?.idx ?? null })

// Lo último que se tocó: si fue una pestaña, y la tapa que tenía adentro.
let tap = { at: -Infinity, tab: false, cover: null }
let uaMoved = false
const TAP_MS = 1500

function onScreen(el) {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth
}

const openCover = () => document.querySelector('[data-cover-open] [data-cover]')

// De qué página a cuál viajó la última tapa: solo vuelve por el mismo camino.
let trip = null

// La tapa que sale de viaje, y cómo encontrar su lugar de llegada.
function travellingCover(kind, from, to) {
  const back = kind === 'pop' && trip?.from === to && trip.to === from
  const el = kind === 'push' ? performance.now() - tap.at < TAP_MS && tap.cover : back && openCover()
  if (!el || !el.isConnected || !onScreen(el)) return null
  const id = el.dataset.cover
  return {
    el,
    land: () => {
      const spot = kind === 'push' ? openCover() : [...document.querySelectorAll(`main a [data-cover="${CSS.escape(id)}"]`)].find(onScreen)
      return spot?.dataset.cover === id ? spot : null
    },
  }
}

export default function NavMotion({ children }) {
  const next = useContext(LocationContext)
  const [shown, setShown] = useState(() => ({ ctx: next, kind: 'none', place: place(next) }))
  const turn = useRef(0)

  useLayoutEffect(() => {
    const onClick = (e) => {
      const link = e.target.closest?.('a[href]')
      tap = { at: performance.now(), tab: Boolean(link?.closest('[data-tabs]')), cover: link?.querySelector('[data-cover]') ?? null }
    }
    // La pantalla se empieza a bajar al apoyar el dedo, ~100 ms antes del toque.
    const onDown = (e) => {
      const link = e.target.closest?.('a[href^="/"]')
      if (link) prefetchRoute(link.pathname)
    }
    const onPop = (e) => {
      uaMoved = Boolean(e.hasUAVisualTransition)
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('pointerdown', onDown, { capture: true, passive: true })
    window.addEventListener('popstate', onPop, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('popstate', onPop, true)
    }
  }, [])

  useLayoutEffect(() => {
    if (next === shown.ctx) return
    const mine = ++turn.current
    const to = place(next)
    const leaving = shown.place.path
    const pop = next.navigationType === 'POP'
    const kind = navKind({ from: shown.place, to, pop, viaTab: tap.tab && performance.now() - tap.at < TAP_MS })
    const still = kind === 'none' || (pop && uaMoved)
    uaMoved = false
    const show = (by) => setShown({ ctx: next, kind: by, place: to })

    const go = () => {
      if (mine !== turn.current) return
      if (still) return flushSync(() => show('none'))
      if (!document.startViewTransition || prefersReducedMotion() || document.visibilityState !== 'visible') return flushSync(() => show(kind))
      const root = document.documentElement
      const cover = travellingCover(kind, leaving, to.path)
      root.dataset.nav = kind
      if (cover) cover.el.style.viewTransitionName = 'cover'
      let landed = null
      const vt = document.startViewTransition(() => {
        flushSync(() => show('none'))
        if (!cover) return
        // Una lista que sigue en pantalla no puede quedarse con el nombre.
        cover.el.style.viewTransitionName = ''
        landed = cover.land()
        if (landed) {
          landed.style.viewTransitionName = 'cover'
          root.dataset.navCover = ''
          trip = { from: leaving, to: to.path }
        }
      })
      rescueTaps(vt)
      vt.ready.catch(() => {})
      vt.finished.catch(() => {}).finally(() => {
        if (landed) landed.style.viewTransitionName = ''
        if (mine !== turn.current) return
        delete root.dataset.nav
        delete root.dataset.navCover
      })
    }

    const ready = routeReady(to.path)
    // flushSync no puede correr adentro de un efecto: un microtask después, todavía antes de pintar.
    if (ready === true) queueMicrotask(go)
    // Si no se pudo bajar, que la ruta lo intente y muestre su aviso (chunkRecovery.js).
    else ready.then(go, () => mine === turn.current && startTransition(() => show('none')))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next])

  return (
    <LocationContext.Provider value={shown.ctx}>
      <NavKindContext.Provider value={shown.kind}>{children}</NavKindContext.Provider>
    </LocationContext.Provider>
  )
}
