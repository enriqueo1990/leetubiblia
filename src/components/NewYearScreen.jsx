import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePreferences } from '../lib/preferences.jsx'
import useDialogFocus from '../hooks/useDialogFocus.js'
import useBackClose from '../hooks/useBackClose.js'
import { useLeaving } from '../lib/motion.js'
import { XIcon, RowChevron } from './icons.jsx'

const COLORS = ['#F2BE4B', '#FF8F73', '#8FDCB8', '#D5B5F5']
// [izquierda %, ancho %, largo %]: señaladores de distinto largo, como en una Biblia muy
// usada. Arriba a la derecha queda libre la ✕. Los últimos son solo para pantallas anchas.
const RIBBONS = [[6, 8, 22], [17, 5.5, 15], [26, 9, 25], [39, 6, 18], [49, 8, 24], [61, 5, 13], [69, 9, 21]]
const between = (a, b) => a + Math.random() * (b - a)

// Papelitos: caen una vez y se van. Con movimiento reducido no aparecen (index.css).
function makeConfetti() {
  return Array.from({ length: 60 }, (_, i) => {
    const w = between(5, 11)
    return {
      left: `${between(0, 100)}%`,
      width: w,
      height: w * between(1, 2.6),
      background: [...COLORS, '#FFFFFF'][i % 5],
      animationDuration: `${between(2.6, 5)}s`,
      animationDelay: `${between(0.3, 1.9)}s`,
      '--dx': `${between(-45, 45)}px`,
      '--spin': `${between(-450, 450)}deg`,
    }
  })
}

// Año nuevo (lib/newYear.js): una fiesta a pantalla completa, una sola vez, para quien
// viene con un plan del año anterior. Seguir es el botón; reiniciar, cambiar o sumar
// están a un toque. `book`: el libro de hoy, si es uno solo. `fresh`: todavía no vio el
// diseño nuevo, y se le cuenta acá. `onGoOn`: para quien dejó días sin leer, seguir es
// retomar donde quedó (mueve el plan): con «sí» no se le vuelve a preguntar.
export default function NewYearScreen({ year, name, book, fresh, onKeep, onGoOn = null, onNews, onRestart, onChange, onAdd }) {
  const { t } = usePreferences()
  const [confetti] = useState(makeConfetti)
  const [choosing, setChoosing] = useState(false)
  const [leaving, leave] = useLeaving()
  const panelRef = useRef(null)
  const listRef = useRef(null)
  useDialogFocus(panelRef)
  const close = () => leave(onKeep)
  const [going, setGoing] = useState(false)
  function goOn() {
    if (!onGoOn) return close()
    setGoing(true)
    onGoOn()
  }
  const back = () => (choosing ? setChoosing(false) : close())
  useBackClose(back)

  const backRef = useRef(back)
  useEffect(() => {
    backRef.current = back
  })
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => e.key === 'Escape' && backRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  // Las opciones ocupan el lugar de los botones: el foco va con ellas.
  useEffect(() => {
    if (choosing) listRef.current?.focus({ preventScroll: true })
  }, [choosing])

  const options = [
    [t('planes.restart'), onRestart],
    [t('lecturas.changePlan'), onChange],
    [t('addReading.title'), onAdd],
  ]
  const digits = String(year).split('')
  return createPortal(
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-year-title"
      className={`new-year on-cover ${choosing ? 'choosing' : ''} ${leaving ? 'fade-out' : 'scrim-in'}`}
    >
      <div className="new-year-art" aria-hidden="true">
        {[...RIBBONS, ...RIBBONS].map(([left, width, height], i) => (
          <i
            key={i}
            className="new-year-ribbon"
            style={{ '--l': i < 7 ? left : left + 78, '--w': width, height: `${height}%`, background: COLORS[i % 4], animationDelay: `${i * 70}ms` }}
          />
        ))}
        {confetti.map((style, i) => (
          <i key={i} className="new-year-confetti" style={style} />
        ))}
      </div>
      <div className="new-year-in">
        <button type="button" onClick={close} aria-label={t('common.close')} className="new-year-x">
          <XIcon size={22} />
        </button>
        <p aria-hidden="true" className="new-year-number">
          {digits.map((d, i) => (
            <span key={i} style={{ animationDelay: `${350 + i * 80}ms` }}>
              {d}
            </span>
          ))}
        </p>
        <h2 id="new-year-title" className="new-year-title new-year-up">
          {name ? t('newYear.happyName', { name }) : t('newYear.happy')}
        </h2>
        {!choosing && (
          <p className="new-year-up mt-3 text-row font-normal leading-snug text-ink">{t(fresh ? 'newYear.inviteFresh' : 'newYear.invite')}</p>
        )}
        {!choosing && fresh && (
          <button type="button" onClick={() => leave(onNews)} className="new-year-up inline-flex min-h-11 items-center gap-1 self-start text-callout font-semibold text-ink">
            {t('newYear.seeNews')}
            <RowChevron />
          </button>
        )}
        {choosing ? (
          <div ref={listRef} tabIndex={-1} role="group" aria-label={t('newYear.other')} className="moment-in-now mt-5 outline-none">
            <ul className="divide-y divide-hairline border-y border-hairline">
              {options.map(([label, run]) => (
                <li key={label}>
                  <button
                    type="button"
                    onClick={() => leave(run)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 py-3 text-left text-callout font-semibold text-ink"
                  >
                    {label}
                    <RowChevron />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setChoosing(false)} className="text-action mt-1 font-semibold text-ink">
              {t('common.back')}
            </button>
          </div>
        ) : (
          <div className={`new-year-up ${fresh ? 'mt-3' : 'mt-6'}`}>
            <button type="button" onClick={goOn} disabled={going} aria-busy={going} className="btn btn-primary">
              {going ? t('hoy.reprogramando') : book ? t('newYear.goOnBook', { book }) : t('newYear.goOn')}
            </button>
            <button type="button" onClick={() => setChoosing(true)} className="text-action mt-1 font-semibold text-ink">
              {t('newYear.other')}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
