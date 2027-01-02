import { useCallback, useEffect, useRef, useState } from 'react'
import { motionMs } from '../lib/motion.js'
import { markSwipeUsed } from '../lib/swipeHint.js'

// Una fila que se desliza a la izquierda y descubre una acción. Dos pasos a propósito:
// deslizar muestra, tocar hace (un gesto largo no borra nada solo).
//
//   label     lo que dice el botón («Dejar de leer»)
//   about     el nombre de la fila, para el lector de pantalla
//   danger    saca algo de la lista para siempre
//   onAction  async () => ok; con `false`, la fila vuelve
//   stays     la acción lleva a otra página: la fila no sale de la lista
//   tone      la clase de color de un grupo (lib/groupTone.js)
//
// Con teclado o lector de pantalla el botón está siempre: la fila se abre al enfocarlo.
// Si la lista va de borde a borde, `--swipe-bleed` (index.css) dice cuánto falta hasta él.
const EXTRA = 40 // lo que el botón sigue más allá del borde, para no despegarse (index.css)
const SLOP = 8 // lo que se mueve el dedo antes de decidir si baja la página o corre la fila

export default function SwipeRow({ label, about, danger = false, stays = false, tone = '', onAction, children }) {
  const host = useRef(null)
  const face = useRef(null)
  const button = useRef(null)
  const at = useRef(0)
  const drag = useRef(null)
  const skipClick = useRef(false)
  const [open, setOpen] = useState(false)
  const openRef = useRef(false)
  const [busy, setBusy] = useState(false)

  // Cuánto se corre la fila (`width`) y cuánto más llega el botón, hasta el borde (`bleed`).
  const size = useRef({ width: 1, bleed: 0 })
  const measure = useCallback(() => {
    const bleed = parseFloat(getComputedStyle(host.current).getPropertyValue('--swipe-bleed')) || 0
    size.current = { bleed, width: button.current.offsetWidth - EXTRA - bleed }
    return size.current.width
  }, [])

  // Corre la fila y trae el botón desde afuera, al mismo paso.
  const hide = useRef(0)
  const put = useCallback((x, ease) => {
    at.current = x
    const { width, bleed } = size.current
    clearTimeout(hide.current)
    if (x) host.current.dataset.live = ''
    for (const el of [face.current, button.current]) el.style.transition = ease ? 'transform var(--dur-base) var(--ease-out)' : 'none'
    face.current.style.transform = x ? `translateX(${x}px)` : ''
    button.current.style.transform = `translateX(${(width + bleed) * (1 + x / width)}px)`
    if (!x) hide.current = setTimeout(() => host.current && delete host.current.dataset.live, ease ? motionMs('base') : 0)
  }, [])
  useEffect(() => () => clearTimeout(hide.current), [])
  const settle = useCallback(
    (next) => {
      openRef.current = next
      setOpen(next)
      const width = measure()
      if (next && at.current === 0) {
        // Abierta con el teclado: el botón parte desde afuera.
        put(-0.01, false)
        button.current.getBoundingClientRect()
      }
      put(next ? -width : 0, true)
    },
    [put, measure]
  )

  // Abierta, tocar en cualquier otro lado la cierra.
  useEffect(() => {
    if (!open || busy) return
    const away = (e) => !host.current?.contains(e.target) && settle(false)
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [open, busy, settle])

  function onPointerDown(e) {
    if (drag.current || busy || (e.pointerType === 'mouse' && e.button !== 0) || button.current.contains(e.target)) return
    const width = measure()
    const d = { id: e.pointerId, x: e.clientX, y: e.clientY, from: at.current, on: false, last: e.clientX, t: e.timeStamp, speed: 0 }
    drag.current = d
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      drag.current = null
    }
    function move(ev) {
      if (ev.pointerId !== d.id) return
      const dx = ev.clientX - d.x
      const dy = ev.clientY - d.y
      if (!d.on) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return
        // Para abajo es la página; a la derecha, con la fila cerrada, no hay nada.
        if (Math.abs(dy) >= Math.abs(dx) || (dx > 0 && !d.from)) return stop()
        d.on = true
        d.x += Math.sign(dx) * SLOP
      }
      d.speed = (ev.clientX - d.last) / Math.max(1, ev.timeStamp - d.t)
      d.last = ev.clientX
      d.t = ev.timeStamp
      const x = d.from + ev.clientX - d.x
      // Pasado el botón (o de vuelta en su lugar) apenas cede.
      const over = x < -width ? -width - x : 0
      put(x > 0 ? 0 : over ? -width - 32 * (1 - Math.exp(-over / 80)) : x, false)
    }
    function end(ev) {
      if (ev.pointerId !== d.id) return
      stop()
      if (!d.on) return
      skipClick.current = ev.type === 'pointerup'
      setTimeout(() => (skipClick.current = false), 0)
      const quick = ev.timeStamp - d.t < 80 && Math.abs(d.speed) > 0.3
      const next = ev.type === 'pointerup' ? (quick ? d.speed < 0 : at.current < -width / 2) : openRef.current
      if (next) markSwipeUsed()
      settle(next)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  // El toque que termina un arrastre no abre la fila; con la acción a la vista, la cierra.
  function onClickCapture(e) {
    if (button.current.contains(e.target)) return
    if (!skipClick.current && !openRef.current) return
    e.preventDefault()
    e.stopPropagation()
    if (!skipClick.current) settle(false)
    skipClick.current = false
  }

  async function act() {
    if (busy) return
    if (stays) return onAction()
    setBusy(true)
    // La fila se va para su lado y las de abajo suben.
    const el = host.current
    const ms = motionMs('base')
    const shut = ms
      ? el.animate(
          [
            { height: `${el.offsetHeight}px`, opacity: 1 },
            { height: 0, opacity: 0 },
          ],
          { duration: ms, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        )
      : null
    await shut?.finished.catch(() => {})
    const ok = await onAction()
    if (!host.current) return
    if (ok === false) shut?.cancel()
    setBusy(false)
    settle(false)
  }

  return (
    <div
      ref={host}
      className="swipe-row"
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
      onDragStart={(e) => e.preventDefault()}
    >
      <div ref={face}>{children}</div>
      <button
        ref={button}
        type="button"
        onClick={act}
        onFocus={(e) => e.target.matches(':focus-visible') && !openRef.current && settle(true)}
        onBlur={() => openRef.current && !busy && settle(false)}
        aria-label={`${label}: ${about}`}
        className={`swipe-action ${tone} ${danger ? 'bg-danger text-[color:var(--on-danger)]' : 'bg-accent-tint text-accent-ink'}`}
      >
        <span>{label}</span>
      </button>
    </div>
  )
}
