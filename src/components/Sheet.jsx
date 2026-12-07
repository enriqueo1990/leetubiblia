import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ConfirmDialog from './ConfirmDialog.jsx'
import { XIcon } from './icons.jsx'
import { usePreferences } from '../lib/preferences.jsx'

// Sheet / modal (README — estructura común): grabber arriba + barra de nav
// (Cancelar / título / acción opcional) → contenido scroll → footer fijo.
// Flota centrada en horizontal y anclada arriba (no centrada en vertical): así,
// cuando el contenido crece o se achica (elegir una opción que muestra otra
// parte, un error), el borde de arriba no se mueve bajo el dedo; solo crece
// hacia abajo.
//
// A11y: cierra con Escape, atrapa el foco (Tab no se va al fondo) y devuelve el
// foco al elemento previo al cerrar. Si `dirty`, cerrar por scrim/Escape pide
// confirmación para no perder lo escrito (el footer/Guardar no pasa por acá).
//
// Teclado en iOS: el scrim y el panel son dos elementos fixed independientes;
// el panel, anclado arriba, no se esconde detrás del teclado.
// `plain`: sin barra de nav (Cancelar/título) — solo una ✕ flotante, del mismo
// lado (izquierda) y tamaño que la ✕ de la barra normal. Para
// contenido tipo estampita (ver una nota) donde el cromo arruina la captura.
export default function Sheet({ title, onCancel, action, children, footer, dirty = false, plain = false }) {
  const { t } = usePreferences()
  const panelRef = useRef(null)
  // El foco previo se captura en el primer render (antes de que React aplique un
  // autoFocus de adentro): así, al cerrar, vuelve al botón que abrió la hoja.
  const prevFocus = useRef(typeof document !== 'undefined' ? document.activeElement : null)
  const dirtyRef = useRef(dirty)
  const [askDiscard, setAskDiscard] = useState(false)

  useEffect(() => { dirtyRef.current = dirty }, [dirty])

  function requestClose() {
    if (dirtyRef.current) setAskDiscard(true)
    else onCancel()
  }

  // Deslizar hacia abajo para cerrar, como una hoja de iOS: el gesto nace en la
  // barra de arriba (grabber + título), no en el contenido, para no pelear con
  // el scroll. Pasado el umbral (o con un tirón rápido) cierra por
  // requestClose, así que lo escrito pide confirmación igual que el velo.
  const drag = useRef(null)
  const suppressClick = useRef(false)
  // El seguimiento va en window: un dedo (o el mouse) que se sale de la barra
  // sigue arrastrando. Capturar el puntero en pointerdown rompería el clic de
  // la ✕, porque el clic iría a la barra y no al botón.
  function onDragStart(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const d = { y: e.clientY, t: e.timeStamp, dy: 0, moved: false, id: e.pointerId }
    drag.current = d
    function move(ev) {
      if (ev.pointerId !== d.id) return
      const dy = Math.max(0, ev.clientY - d.y)
      if (!d.moved && dy < 6) return
      d.moved = true
      d.dy = dy
      const panel = panelRef.current
      if (panel) {
        panel.style.transition = 'none'
        // Más resistencia cuanto más lejos: se siente como tirar de algo con peso.
        panel.style.transform = `translateY(${dy < 120 ? dy : 120 + (dy - 120) * 0.5}px)`
      }
    }
    function end(ev) {
      if (ev.pointerId !== d.id) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      drag.current = null
      if (!d.moved) return
      // Un arrastre que empezó sobre la ✕ o la acción no cuenta como toque.
      // Si el clic no llega (se soltó afuera), no queda tragándose el próximo.
      if (ev.type === 'pointerup') {
        suppressClick.current = true
        setTimeout(() => { suppressClick.current = false }, 0)
      }
      const panel = panelRef.current
      const fast = d.dy / Math.max(1, ev.timeStamp - d.t) > 0.6
      if (panel) {
        panel.style.transition = 'transform 0.22s cubic-bezier(0.4, 0, 0.2, 1)'
        panel.style.transform = ''
      }
      if (d.dy > 90 || (fast && d.dy > 30)) requestClose()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  function onDragClickCapture(e) {
    if (suppressClick.current) {
      e.stopPropagation()
      e.preventDefault()
      suppressClick.current = false
    }
  }
  const dragHandlers = {
    onPointerDown: onDragStart,
    onClickCapture: onDragClickCapture,
    style: { touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' },
  }

  useEffect(() => {
    const returnTo = prevFocus.current
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusables = () =>
      panelRef.current?.querySelectorAll(
        'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])'
      ) ?? []
    // Si un campo de adentro ya tomó el foco (autoFocus), no se lo saca.
    if (!panelRef.current?.contains(document.activeElement)) focusables()[0]?.focus()

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (dirtyRef.current) setAskDiscard(true)
        else onCancel()
        return
      }
      if (e.key !== 'Tab') return
      const els = Array.from(focusables()).filter((el) => !el.disabled)
      if (els.length === 0) return
      const first = els[0]
      const last = els[els.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      returnTo?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <>
      {/* Scrim: cubre toda la pantalla, click cierra */}
      <div
        className="fixed inset-0 z-40 backdrop-blur-sm"
        style={{ backgroundColor: 'var(--scrim)' }}
        onClick={requestClose}
      />

      {/* Wrapper: pointer-events-none para que clicks fuera del panel traspasen
          al scrim. Anclado arriba (padding superior fijo) y centrado en horizontal. */}
      <div className="pointer-events-none fixed inset-0 z-40 flex items-start justify-center px-5 pb-5 pt-[max(env(safe-area-inset-top),48px)]">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="pointer-events-auto relative flex max-h-full w-full max-w-content flex-col rounded-container"
          style={{ backgroundColor: 'var(--bg-app)', boxShadow: 'var(--shadow-overlay)' }}
        >
          {/* Grabber: la señal de que la hoja se baja deslizando. */}
          <div
            {...dragHandlers}
            className={`flex justify-center pt-2 ${plain ? 'absolute inset-x-16 top-0 z-10 h-8' : ''}`}
            aria-hidden="true"
          >
            <span className="h-[5px] w-9 rounded-full" style={{ backgroundColor: 'var(--faint-2)' }} />
          </div>

          {/* Nav — o solo la ✕ en la variante plain */}
          {plain ? (
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('common.close')}
              className="absolute left-3 top-2.5 z-10 flex h-11 w-11 items-center justify-center rounded-full text-ink-soft"
            >
              <XIcon size={22} />
            </button>
          ) : (
            <div {...dragHandlers} className="flex items-center justify-between px-3 pb-2.5 pt-0.5">
              <span className="min-w-[44px]">
                <button
                  type="button"
                  onClick={requestClose}
                  aria-label={t('common.close')}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-ink-soft"
                >
                  <XIcon size={22} />
                </button>
              </span>
              <span className="text-[1rem] font-semibold text-ink">{title}</span>
              <span className="min-w-[44px] text-right">
                {action ?? <span className="opacity-0">·</span>}
              </span>
            </div>
          )}

          {/* Contenido */}
          <div className={`flex-1 overflow-y-auto px-5 pb-4 ${plain ? 'pt-8' : 'pt-2'}`}>{children}</div>

          {/* Footer */}
          {footer && (
            <div className="px-5 pb-5 pt-2">{footer}</div>
          )}
        </div>
      </div>

      {askDiscard && (
        <ConfirmDialog
          title={t('sheet.discardTitle')}
          message={t('sheet.discardMessage')}
          confirmLabel={t('sheet.discard')}
          cancelLabel={t('sheet.keepEditing')}
          danger
          onConfirm={() => {
            setAskDiscard(false)
            onCancel()
          }}
          onCancel={() => setAskDiscard(false)}
        />
      )}
    </>,
    document.body
  )
}
