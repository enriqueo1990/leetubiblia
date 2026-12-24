import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePreferences } from '../lib/preferences.jsx'
import InlineError from './InlineError.jsx'
import { motionMs } from '../lib/motion.js'
import useBackClose from '../hooks/useBackClose.js'
import { returnFocus } from '../lib/focusReturn.js'

// Recién abierto no se le puede contestar: el diálogo aparece bajo el dedo, y el
// segundo toque de un doble toque caía en la acción (publicaba un pedido íntimo sin
// que se llegara a leer la pregunta). Se cuenta desde que está a la vista.
const ANSWER_AFTER_MS = 600

// Salida del diálogo: quien lo desmonta es el dueño (al cancelar, al terminar
// la acción, al fallar y reabrir…), así que el diálogo no puede esperar a
// animar antes de irse. En vez de demorar cada uno de esos caminos, al
// desmontarse deja un «fantasma»: una copia inerte de sí mismo que se
// desvanece (scale .98, dur-fast) y se borra. Con movimiento reducido no hay
// fantasma.
function leaveGhost(node) {
  const ms = motionMs('fast')
  if (!node || !ms) return
  const ghost = node.cloneNode(true)
  ghost.setAttribute('aria-hidden', 'true')
  ghost.setAttribute('inert', '')
  ghost.removeAttribute('id')
  ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  // Sin la animación de entrada (en una copia nueva arrancaría de cero).
  ghost.classList.remove('scrim-in')
  const panel = ghost.firstElementChild
  panel?.classList.remove('dialog-in')
  ghost.style.pointerEvents = 'none'
  document.body.appendChild(ghost)
  // Forzar el estilo de partida antes de pasar al de llegada.
  ghost.getBoundingClientRect()
  ghost.style.transition = 'opacity var(--dur-fast) var(--ease-in)'
  ghost.style.opacity = '0'
  panel?.classList.add('dialog-out')
  setTimeout(() => ghost.remove(), ms + 50)
}

// Diálogo de confirmación propio (reemplaza window.confirm/alert para mantener el
// lenguaje visual de la app, incluso en PWA instalada). Cierra con Escape o tap
// en el scrim; foco inicial en la acción y trampa de foco básica.
//   danger  → la acción primaria se pinta en --danger (borrar/quitar).
//   busy    → deshabilita y muestra "…" mientras corre la acción async.
//   error   → texto de error (role=alert) bajo el mensaje; el diálogo queda abierto
//             para reintentar si la acción falló.
export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}) {
  const { t } = usePreferences()
  const titleId = useId()
  const messageId = useId()
  const confirm = confirmLabel ?? t('common.confirm')
  const cancel = cancelLabel ?? t('common.cancel')
  const confirmRef = useRef(null)
  const cancelRef = useRef(null)
  const panelRef = useRef(null)
  const prevFocus = useRef(null)
  const initialDanger = useRef(danger)
  const rootRef = useRef(null)

  // Al desmontarse, la copia que se desvanece (ver leaveGhost). Layout effect:
  // su limpieza corre antes de que React saque el nodo, con los estilos vivos.
  useLayoutEffect(() => {
    const node = rootRef.current
    return () => leaveGhost(node)
  }, [])

  // Foco inicial + devolución al cerrar. Deps vacías: no debe re-ejecutarse al
  // cambiar `busy` (si no, robaría el foco a mitad de la acción async).
  useEffect(() => {
    prevFocus.current = document.activeElement
    ;(initialDanger.current ? cancelRef.current : confirmRef.current)?.focus()
    return () => returnFocus(prevFocus.current)
  }, [])

  // Desde cuándo se puede contestar. Dos cuadros: el primero lo pinta, el segundo
  // ya corre con el diálogo en pantalla.
  const answerFrom = useRef(Infinity)
  useEffect(() => {
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        answerFrom.current = performance.now() + ANSWER_AFTER_MS
      })
    })
    return () => cancelAnimationFrame(id)
  }, [])
  // La hora del toque y no la de ahora: con el teléfono trabado, uno viejo llega tarde.
  const tooSoon = (e) => Math.min(e?.timeStamp ?? Infinity, performance.now()) < answerFrom.current

  // Un toque que empezó antes de tiempo tampoco cuenta si el dedo se levanta después.
  const earlyPress = useRef(false)
  function onClickCapture(e) {
    const early = tooSoon(e.nativeEvent) || (e.detail > 0 && earlyPress.current)
    earlyPress.current = false
    if (!early) return
    e.preventDefault()
    e.stopPropagation()
  }
  // Enter o Espacio que venían apretados de antes (repetidos) no contestan: hace
  // falta una pulsación nueva. Espacio actúa al soltar, por eso se mira también ahí.
  const freshKey = useRef(false)
  function onKeyCapture(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    if (e.type === 'keydown') {
      if (!e.repeat) freshKey.current = !tooSoon(e.nativeEvent)
      if (e.repeat || !freshKey.current) e.preventDefault()
    } else {
      if (!freshKey.current) e.preventDefault()
      freshKey.current = false
    }
  }

  // El «atrás» de Android cancela, como Escape: lo de abajo queda como estaba.
  useBackClose(() => !busy && !tooSoon() && onCancel())

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') {
        // Consumir el Escape acá: si este diálogo está anidado en un Sheet, evita
        // que el Sheet también reaccione (capture + stopImmediatePropagation).
        e.stopImmediatePropagation()
        if (!busy && !e.repeat && !tooSoon(e)) onCancel()
        return
      }
      // Trampa de foco: Tab no se escapa al contenido de fondo.
      if (e.key !== 'Tab') return
      const els = Array.from(
        panelRef.current?.querySelectorAll('button:not([disabled])') ?? []
      )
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
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [busy, onCancel])

  return createPortal(
    <div
      ref={rootRef}
      className="scrim-in fixed inset-0 z-50 flex items-center justify-center px-8 backdrop-blur-sm bg-scrim"
      onPointerDownCapture={(e) => {
        earlyPress.current = tooSoon(e.nativeEvent)
      }}
      onClickCapture={onClickCapture}
      onKeyDownCapture={onKeyCapture}
      onKeyUpCapture={onKeyCapture}
      onClick={() => !busy && onCancel()}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? messageId : undefined}
        className="dialog-in w-full max-w-[320px] rounded-container p-5 text-center bg-surface"
        style={{ boxShadow: 'var(--shadow-overlay)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-row font-bold text-ink">{title}</h2>
        {message && <p id={messageId} className="mt-2 text-body text-ink-soft">{message}</p>}
        <InlineError message={error} className="mt-2" />
        {/* Mitad y mitad si entran; con letra grande o textos largos, uno debajo del otro. */}
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            ref={cancelRef}
            type="button"
            className="btn btn-secondary flex-1 !basis-28 px-4"
            disabled={busy}
            onClick={onCancel}
          >
            {cancel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="btn btn-primary flex-1 !basis-28 px-4"
            disabled={busy}
            style={danger ? { backgroundColor: 'var(--danger)', color: 'var(--on-danger)' } : undefined}
            onClick={onConfirm}
          >
            {busy ? '…' : confirm}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
