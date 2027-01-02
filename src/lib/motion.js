import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { rescueTaps } from './transitionTaps.js'

// Movimiento en JS: el espejo de los tokens de tokens.css («Movimiento») para
// los lugares que tienen que ESPERAR a que termine una animación (desmontar
// después de una salida, enfocar un campo después de que entra la hoja). Si
// cambian allá, cambian acá.
export const DUR = {
  fast: 150,
  base: 240,
  nav: 380,
  sheet: 420,
  exit: 200,
  moment: 500,
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

// Lo que hay que esperar por una animación de `name` (o de N ms): 0 con
// movimiento reducido, porque ahí las animaciones duran ~0 (index.css) y una
// espera de 200 ms solo sería un retraso sin nada que mirar.
export function motionMs(nameOrMs) {
  if (prefersReducedMotion()) return 0
  return typeof nameOrMs === 'number' ? nameOrMs : DUR[nameOrMs] ?? 0
}

// Salida animada antes de desmontar: `leave(after)` pone `leaving` en true
// (la clase de salida hace el fundido) y llama a `after` cuando termina. Un
// segundo toque mientras se va no hace nada.
export function useLeaving(duration = 'exit') {
  const [leaving, setLeaving] = useState(false)
  const timer = useRef(null)
  const busy = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  const leave = useCallback(
    (after) => {
      if (busy.current) return
      busy.current = true
      setLeaving(true)
      timer.current = setTimeout(() => {
        after?.()
      }, motionMs(duration))
    },
    [duration]
  )
  return [leaving, leave]
}

// Mover una fila entre secciones / sacarla: si el navegador tiene View
// Transitions y la persona no pidió movimiento reducido, el cambio de estado se
// hace adentro de una transición de vista (la fila que cambia lleva un
// view-transition-name, así que el navegador la desliza de un lugar al otro).
// Si no, el cambio es inmediato, como siempre. flushSync: la transición toma
// la «foto» nueva apenas vuelve el callback, así que React tiene que haber
// pintado ya.
//
// `before` / `after` (opcionales): para nombrar SOLO las filas que cambian. Un
// nombre por fila en toda la lista hace que el navegador capture y anime cada
// una (caro en listas largas, y las que no se movieron igual «tiemblan»).
// `before` pone los nombres antes de la foto vieja; `after` los saca al terminar.
export function withViewTransition(update, { before, after } = {}) {
  if (typeof document === 'undefined' || !document.startViewTransition || prefersReducedMotion()) {
    update()
    return
  }
  try {
    if (before) flushSync(before)
    const vt = document.startViewTransition(() => flushSync(update))
    rescueTaps(vt)
    // Saltearla (otra transición, la pestaña oculta) no es un error.
    vt.ready.catch(() => {})
    if (after) vt.finished.catch(() => {}).finally(after)
  } catch {
    update()
    after?.()
  }
}

// El mismo cambio, para una pantalla que nombra sus piezas mientras viajan: devuelve si
// hay que poner los nombres (`viewTransitionName`) y la función que hace el cambio.
// html.vt-morph deja la barra de pestañas por encima de lo que se mueve (index.css).
export function useMorph() {
  const [morphing, setMorphing] = useState(false)
  const turn = useRef(0)
  const morph = useCallback((update) => {
    const mine = ++turn.current
    const root = document.documentElement
    withViewTransition(update, {
      before: () => {
        root.classList.add('vt-morph')
        setMorphing(true)
      },
      after: () => {
        if (mine !== turn.current) return // ya empezó otro
        setMorphing(false)
        root.classList.remove('vt-morph')
      },
    })
  }, [])
  return [morphing, morph]
}

// Salida de algo que su dueño desmonta de golpe: deja una copia inerte que se va con la
// clase `out` y se borra. `still`: clases de entrada que la copia no tiene que repetir.
export function leaveGhost(node, { out, still = [], ms = motionMs('exit') }) {
  if (!node || !ms) return
  const ghost = node.cloneNode(true)
  ghost.setAttribute('aria-hidden', 'true')
  ghost.setAttribute('inert', '')
  for (const el of [ghost, ...ghost.querySelectorAll('[id]')]) el.removeAttribute('id')
  ghost.classList.remove(...still)
  for (const el of ghost.querySelectorAll(still.map((c) => `.${c}`).join())) el.classList.remove(...still)
  ghost.style.pointerEvents = 'none'
  document.body.appendChild(ghost)
  ghost.scrollTop = node.scrollTop
  // Forzar el estilo de partida antes de pasar al de llegada.
  ghost.getBoundingClientRect()
  ghost.classList.add(out)
  setTimeout(() => ghost.remove(), ms + 50)
}

// Aviso que se muestra un rato y se va solo («Listo, seguimos desde hoy»):
// devuelve null (no está), 'in' (entrando / a la vista) u 'out' (desvaneciéndose
// los últimos dur-exit antes de desmontar). Pintar con `moment-in-now` en 'in'
// y `fade-out` en 'out'.
export function useTimedNotice(on, ms) {
  const [phase, setPhase] = useState(null)
  useEffect(() => {
    // Si se apaga antes de tiempo (p. ej. otro aviso lo reemplaza), se va ya:
    // no queda colgado en 'in' u 'out'.
    if (!on) {
      setPhase(null)
      return
    }
    setPhase('in')
    const a = setTimeout(() => setPhase('out'), Math.max(0, ms - motionMs('exit')))
    const b = setTimeout(() => setPhase(null), ms)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [on, ms])
  return phase
}

// Contenido que reemplaza a un esqueleto: devuelve 'content-in' solo si al
// montar la pantalla NO había datos (hubo esqueleto) y ahora sí. Si los datos
// ya venían de la caché, no se anima lo que ya estaba.
export function useContentIn(ready) {
  const [hadSkeleton] = useState(() => !ready)
  return hadSkeleton && ready ? 'content-in' : ''
}
