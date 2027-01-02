import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ConfirmDialog from './ConfirmDialog.jsx'
import { XIcon } from './icons.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { motionMs } from '../lib/motion.js'
import useBackClose from '../hooks/useBackClose.js'
import { returnFocus } from '../lib/focusReturn.js'

// Cerrar la hoja con su animación desde adentro (un pie con Guardar/Cancelar,
// un paso que termina): `const close = useSheetClose()` y después `close()` o
// `close(after)`. La hoja baja y se desvanece, y recién entonces corre `after`
// (o `onCancel` si no se pasa nada). No pregunta por lo escrito: quien llama a
// close ya decidió (guardó o tocó Cancelar). Fuera de una hoja devuelve una
// función que llama directo a `after`, para que un componente sirva igual
// dentro y fuera.
const SheetCloseContext = createContext(null)
export function useSheetClose() {
  const close = useContext(SheetCloseContext)
  return close ?? ((after) => after?.())
}

// Para el DUEÑO de la hoja (el componente que renderiza <Sheet>, que no está
// adentro del contexto): `const [closeRef, close, isClosing] = useSheetCloseRef()`,
// pasar `closeRef` a <Sheet> y después `close(onSaved)` al terminar de guardar.
//
// `isClosing()`: true mientras la hoja se va. Los Guardar lo chequean al entrar:
// durante la salida (dur-exit) el botón ya no está «guardando» y un Enter o un
// segundo toque volvería a guardar lo mismo (p. ej. dos actualizaciones de un
// pedido). Se compara con la función de cierre de ESTA hoja: si el dueño vuelve
// a abrir otra, la nueva arranca sin cerrar.
export function useSheetCloseRef() {
  const ref = useRef(null)
  const closedWith = useRef(null)
  const close = useCallback((after) => {
    if (!ref.current) return after?.()
    closedWith.current = ref.current
    return ref.current(after)
  }, [])
  const isClosing = useCallback(() => ref.current != null && closedWith.current === ref.current, [])
  return [ref, close, isClosing]
}

// Relevo entre hojas: cuando una hoja reemplaza a otra en el mismo cambio (la
// nota → el compositor de compartir, y de vuelta al compartir), la que se va
// estaba con el velo entero. Si la nueva hiciera su scrim-in, el velo pasaría de lleno a nada y
// volvería a aparecer: un parpadeo del fondo. La que se desmonta SIN haber
// hecho su salida anota el momento; la que se monta en ese mismo commit (los
// efectos de layout de los desmontes corren antes que los de los montajes)
// arranca con el velo quieto y solo hace entrar su panel.
// `by`: la hoja que se fue. StrictMode (dev) monta, desmonta y vuelve a montar
// la MISMA hoja: eso no es un relevo.
let swapped = { at: -Infinity, by: null }
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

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
//
// Movimiento: entra con el velo en dur-base y el panel subiendo en dur-sheet
// (curva spring). Al cerrar (✕, velo, Escape, deslizar, o useSheetClose) primero
// se va —baja y se desvanece en dur-exit— y recién al terminar se llama a
// onCancel, que la desmonta. Al deslizarla, el velo se aclara con el dedo.
// `closeRef`: para el dueño de la hoja (que no está adentro del contexto):
// `closeRef.current(after)` hace lo mismo que useSheetClose. Útil cuando el
// Guardar vive en el mismo componente que renderiza <Sheet>.
// `locked`: se está guardando; ✕, velo, Escape, «atrás» y deslizar no hacen nada
// (ofrecer «Descartar» sería mentira: puede guardarse igual). Quien lo pasa tiene que
// soltarlo si la red no responde.
export default function Sheet({ title, onCancel, action, children, footer, dirty = false, locked = false, plain = false, tone = '', closeRef }) {
  const { t } = usePreferences()
  const panelRef = useRef(null)
  // El foco previo se captura en el primer render (antes de que React aplique un
  // autoFocus de adentro): así, al cerrar, vuelve al botón que abrió la hoja.
  const prevFocus = useRef(typeof document !== 'undefined' ? document.activeElement : null)
  const dirtyRef = useRef(dirty)
  const lockedRef = useRef(locked)
  const [askDiscard, setAskDiscard] = useState(false)
  // Saliendo: la hoja ya se está yendo; cualquier otro toque se ignora.
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)
  const closeTimer = useRef(null)
  const onCancelRef = useRef(onCancel)
  const scrimRef = useRef(null)

  // Relevo (ver `swapped`). Se saca la clase directo del nodo, antes de pintar:
  // React no la vuelve a poner porque el className que conoce no cambió.
  useLayoutEffect(() => {
    if (swapped.by !== scrimRef && now() - swapped.at < 50) scrimRef.current?.classList.remove('scrim-in')
    return () => {
      if (!closingRef.current) swapped = { at: now(), by: scrimRef }
    }
  }, [])

  useEffect(() => { dirtyRef.current = dirty }, [dirty])
  useEffect(() => { lockedRef.current = locked }, [locked])
  useEffect(() => { onCancelRef.current = onCancel }, [onCancel])
  useEffect(() => () => clearTimeout(closeTimer.current), [])

  // Cierre animado. `after` corre cuando terminó la salida (por defecto,
  // onCancel). El doble toque (✕ y velo a la vez, Escape repetido) no cierra
  // dos veces.
  const close = useCallback((after) => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
    closeTimer.current = setTimeout(() => {
      ;(typeof after === 'function' ? after : onCancelRef.current)?.()
    }, motionMs('exit'))
  }, [])
  useEffect(() => {
    if (closeRef) closeRef.current = close
  }, [closeRef, close])

  function requestClose() {
    if (closingRef.current || lockedRef.current) return
    // Con algo escrito se confirma ANTES de animar: si la persona sigue
    // editando, la hoja no se movió.
    if (dirtyRef.current) setAskDiscard(true)
    else close()
  }
  // El «atrás» de Android es la ✕.
  useBackClose(requestClose)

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
    if (drag.current) return // un segundo dedo no la toma
    const d = { y: e.clientY, t: e.timeStamp, dy: 0, at: 0, speed: 0, moved: false, id: e.pointerId }
    drag.current = d
    const height = panelRef.current?.offsetHeight || 1
    function move(ev) {
      if (ev.pointerId !== d.id) return
      const dy = ev.clientY - d.y
      if (!d.moved && Math.abs(dy) < 6) return
      // La velocidad del final del gesto, no la de todo el recorrido: un tirón corto
      // después de dudar también cierra.
      d.speed = (dy - d.dy) / Math.max(1, ev.timeStamp - d.t)
      d.t = ev.timeStamp
      d.moved = true
      d.dy = dy
      // Más resistencia cuanto más lejos: se siente como tirar de algo con peso. Hacia
      // arriba apenas cede.
      d.at = dy < 0 ? -12 * (1 - Math.exp(dy / 60)) : dy < 160 ? dy : 160 + (dy - 160) * 0.6
      const panel = panelRef.current
      if (panel) {
        panel.style.animation = 'none'
        panel.style.transition = 'none'
        panel.style.transform = `translateY(${d.at}px)`
      }
      if (scrimRef.current) {
        scrimRef.current.style.animation = 'none'
        scrimRef.current.style.transition = 'none'
        scrimRef.current.style.opacity = String(1 - Math.min(0.75, Math.max(0, d.at) / height))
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
      const scrim = scrimRef.current
      const held = ev.timeStamp - d.t > 80 // se quedó quieto antes de soltar
      const past = ev.type === 'pointerup' && (d.dy > 110 || (!held && d.speed > 0.45 && d.dy > 16))
      if (past && !dirtyRef.current && !lockedRef.current && !closingRef.current) {
        // Se soltó pasado el umbral: la hoja sigue el viaje hacia abajo desde
        // donde quedó y se desvanece (volver a 0 para después irse sería un
        // ida y vuelta que el dedo no pidió).
        if (panel) {
          panel.style.transition = 'transform var(--dur-base) var(--ease-out), opacity var(--dur-exit) var(--ease-standard)'
          panel.style.transform = `translateY(${d.at + Math.max(140, Math.min(360, d.speed * 220))}px)`
          panel.style.opacity = '0'
        }
        if (scrim) {
          scrim.style.transition = 'opacity var(--dur-exit) var(--ease-standard)'
          scrim.style.opacity = '0'
        }
        close()
        return
      }
      // No llegó (o hay algo escrito, que pide confirmación): vuelve a su
      // lugar con la misma curva con la que entró.
      if (panel) {
        panel.style.transition = 'transform var(--dur-nav) var(--ease-spring)'
        panel.style.transform = ''
      }
      if (scrim) {
        scrim.style.transition = 'opacity var(--dur-nav) var(--ease-standard)'
        scrim.style.opacity = ''
      }
      if (past) requestClose()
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
        requestClose()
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
      returnFocus(returnTo)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <SheetCloseContext.Provider value={close}>
      {/* Scrim: cubre toda la pantalla, click cierra. El desenfoque, solo en la
          computadora: en un teléfono modesto se recalcula en cada cuadro y traba la entrada. */}
      <div
        ref={scrimRef}
        className={`fixed inset-0 z-40 bg-scrim lg:backdrop-blur-sm ${closing ? 'scrim-out' : 'scrim-in'}`}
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
          className={`${tone} relative flex max-h-full w-full max-w-content flex-col rounded-container bg-app ${
            closing ? 'sheet-out' : 'sheet-in pointer-events-auto'
          }`}
          style={{ boxShadow: 'var(--shadow-overlay)' }}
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
              disabled={locked}
              aria-label={t('common.close')}
              className="absolute left-3 top-2.5 z-10 flex h-11 w-11 items-center justify-center rounded-full text-ink-soft disabled:opacity-40"
            >
              <XIcon size={22} />
            </button>
          ) : (
            // Los lados miden lo mismo y el título se queda con el resto: uno largo
            // baja de renglón, centrado, sin tocar la ✕ ni su anillo de foco.
            // El tope en vw solo actúa con letra grande en pantallas de menos de 360 px,
            // donde «Compartilhar» no entraba entero.
            <div {...dragHandlers} className="grid grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] items-center gap-1.5 px-3 pb-2.5 pt-0.5">
              <span className="min-w-11">
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={locked}
                  aria-label={t('common.close')}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-ink-soft disabled:opacity-40"
                >
                  <XIcon size={22} />
                </button>
              </span>
              <span className="min-w-0 text-balance break-words text-center text-[min(1rem,5.6vw)] font-semibold leading-snug text-ink">{title}</span>
              <span className="min-w-11 text-right">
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
            close()
          }}
          onCancel={() => setAskDiscard(false)}
        />
      )}
    </SheetCloseContext.Provider>,
    document.body
  )
}
