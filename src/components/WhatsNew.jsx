import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePreferences } from '../lib/preferences.jsx'
import BookCover from './BookCover.jsx'
import PlanCover from './PlanCover.jsx'
import UserAvatar from './UserAvatar.jsx'
import { GOSPEL_ART } from './gospelArt.js'
import { HUES } from '../lib/coverHues.js'
import { dayHelp } from '../lib/planHelp.js'
import { CheckIcon } from './icons.jsx'
import useDialogFocus from '../hooks/useDialogFocus.js'
import useBackClose from '../hooks/useBackClose.js'
import { useLeaving } from '../lib/motion.js'

// Puntos de avance: cada lugar mide 16 px con 6 px entre lugares; el punto
// largo (22 px) es uno solo y se corre de lugar en lugar con transform.
const DOT_SLOT = 16
const DOT_GAP = 6
const DOT_ACTIVE = 22

// "Novedades": las pantallas de una versión grande, una por vez. Se pasa con
// "Siguiente", deslizando o con las flechas; "Saltar" cierra en cualquier
// momento. Cada pantalla: un dibujo hecho con la propia app (no capturas), un
// título y dos líneas.
export default function WhatsNew({ onClose: onDone }) {
  const { t } = usePreferences()
  const [i, setI] = useState(0)
  // De qué lado llegó la página: la nueva entra desde el lado del gesto
  // (Siguiente / deslizar a la izquierda → desde la derecha). 0 = la primera.
  const [dir, setDir] = useState(0)
  // Entra como una hoja; al cerrar, baja y se desvanece antes de irse.
  const [leaving, leave] = useLeaving()
  const onClose = () => leave(onDone)
  const touch = useRef(null)
  const panelRef = useRef(null)
  useDialogFocus(panelRef)
  // El «atrás» de Android es «Saltar».
  useBackClose(onClose)

  const pages = [
    { key: 'design', art: <ArtDesign t={t} />, title: t('whatsNew.design.title'), text: t('whatsNew.design.text') },
    { key: 'readings', art: <ArtLibrary />, title: t('whatsNew.readings.title'), text: t('whatsNew.readings.text') },
    { key: 'help', art: <ArtHelp t={t} />, title: t('whatsNew.help.title'), text: t('whatsNew.help.text') },
    { key: 'group', art: <ArtGroup t={t} />, title: t('whatsNew.group.title'), text: t('whatsNew.group.text') },
    { key: 'gospel', art: <ArtGospel />, title: t('gospel.title'), text: t('whatsNew.gospel.text') },
  ]
  const last = i === pages.length - 1
  const page = pages[i]
  const goTo = (k) => {
    const next = Math.max(0, Math.min(pages.length - 1, k))
    if (next === i) return
    setDir(next > i ? 1 : -1)
    setI(next)
  }
  const go = (n) => goTo(i + n)

  // El teclado lee siempre la página actual (ref), sin volver a suscribirse.
  const keyRef = useRef(null)
  keyRef.current = (e) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowRight') go(1)
    if (e.key === 'ArrowLeft') go(-1)
  }
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => keyRef.current?.(e)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return createPortal(
    <>
      <div className={`fixed inset-0 z-50 backdrop-blur-sm bg-scrim ${leaving ? 'scrim-out' : 'scrim-in'}`} onClick={onClose} />
      <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:px-5">
        <div
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="whats-new-title"
          className={`relative flex max-h-full w-full max-w-[420px] flex-col overflow-y-auto overflow-x-hidden rounded-t-container outline-none sm:rounded-container bg-app ${
            leaving ? 'sheet-out' : 'sheet-in pointer-events-auto'
          }`}
          style={{ boxShadow: 'var(--shadow-overlay)', paddingBottom: 'env(safe-area-inset-bottom)' }}
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touch.current == null) return
            const dx = e.changedTouches[0].clientX - touch.current
            touch.current = null
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
          }}
        >
          <div className="flex items-center justify-between px-6 pt-4">
            <span className="eyebrow text-accent-ink">
              {t('whatsNew.kicker')}
            </span>
            {!last && (
              <button type="button" onClick={onClose} className="-mr-2 min-h-11 px-2 text-body font-medium text-ink-soft">
                {t('whatsNew.skip')}
              </button>
            )}
            {last && <span className="min-h-11" />}
          </div>

          <div
            key={page.key}
            className={`min-h-[min(430px,59vh)] shrink-0 px-6 ${dir > 0 ? 'page-from-right' : dir < 0 ? 'page-from-left' : ''}`}
          >
            <div
              className="relative mt-2 flex h-[min(220px,32vh)] items-center justify-center overflow-hidden rounded-card bg-surface-alt"
              aria-hidden="true"
            >
              {page.art}
            </div>
            <h2 id="whats-new-title" className="mt-6 text-[1.75rem] font-bold leading-[1.12] tracking-[-0.015em] text-ink">
              {page.title}
            </h2>
            <p className="mt-2.5 min-h-[72px] text-callout leading-relaxed text-ink-soft">{page.text}</p>
          </div>

          <div className="px-6 pb-6 pt-5">
            <div className="mb-4 flex justify-center">
              <div
                className="relative flex"
                style={{ gap: DOT_GAP }}
                role="tablist"
                aria-label={t('whatsNew.progress', { n: i + 1, total: pages.length })}
              >
                {pages.map((p, k) => (
                  <button
                    key={p.key}
                    type="button"
                    role="tab"
                    aria-selected={k === i}
                    aria-label={t('whatsNew.progress', { n: k + 1, total: pages.length })}
                    onClick={() => goTo(k)}
                    className="flex h-6 items-center justify-center"
                    style={{ width: DOT_SLOT }}
                  >
                    <i className="block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--hairline)' }} />
                  </button>
                ))}
                {/* El punto largo de la página actual: uno solo que se desliza
                    (transform, curva spring), en vez de anchos que crecen. */}
                <i
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-1/2 block h-1.5 rounded-full bg-accent transition-transform duration-base ease-spring"
                  style={{
                    width: DOT_ACTIVE,
                    transform: `translate(${i * (DOT_SLOT + DOT_GAP) + (DOT_SLOT - DOT_ACTIVE) / 2}px, -50%)`,
                  }}
                />
              </div>
            </div>
            <button type="button" onClick={last ? onClose : () => go(1)} className="btn btn-primary">
              {last ? t('whatsNew.done') : t('whatsNew.next')}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body
  )
}

// ---- Dibujos: la app misma, en chico ----

// La tapa de Hoy, con su cinta.
function ArtDesign({ t }) {
  return (
    <div className="on-cover w-[78%] overflow-hidden rounded-card" style={{ background: 'var(--cover)', boxShadow: 'var(--shadow-overlay)' }}>
      <div className="px-5 pb-4 pt-5">
        <p className="text-[2.25rem] font-bold leading-none tracking-[-0.04em] text-ink">{t('whatsNew.design.sample')}</p>
        <p className="mt-4 rounded-[12px] bg-white py-2.5 text-center text-meta font-semibold" style={{ color: 'var(--cover)' }}>
          {t('hoy.markRead')}
        </p>
      </div>
      <div className="relative h-10" style={{ background: 'var(--page-edge)' }}>
        <i className="today-ribbon" style={{ left: 28, height: 30 }} />
      </div>
    </div>
  )
}

// Una ayuda de Marcos, tal como sale en Hoy.
function ArtHelp({ t }) {
  return (
    <div className="flex w-[86%] items-center gap-4">
      <PlanCover plan={{ slug: 'marcos' }} mark className="w-[84px]" />
      <div className="card min-w-0 flex-1 px-4 py-4">
        <p className="text-meta font-semibold text-accent-ink">{t('help.look')}</p>
        <p className="mt-1 text-body leading-snug text-ink">{dayHelp('marcos', 6, 'es').look}</p>
      </div>
    </div>
  )
}

// Quiénes ya leyeron hoy, como en la página del grupo.
function ArtGroup({ t }) {
  return (
    <div className="tone-plum text-center">
      <p className="text-row font-semibold text-ink">{t('groupDetail.weAlreadyRead')}</p>
      <div className="mt-4 flex justify-center gap-5">
        {['Ana', 'Damián', 'Tomás'].map((name) => (
          <span key={name} className="relative">
            <UserAvatar name={name} size={56} />
            <span className="absolute -bottom-0.5 -right-1 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-accent-action text-on-accent ring-2 ring-[var(--surface-alt)]">
              <CheckIcon size={13} strokeWidth={3.2} />
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

// El camino de la primera pantalla de «¿Quién es Jesús?».
function ArtGospel() {
  return (
    <div className="gospel absolute inset-0" style={{ '--sky': HUES.blue.c, '--ground': HUES.blue.spine, backgroundColor: 'var(--top)' }}>
      <svg viewBox="0 92 390 236" preserveAspectRatio="xMidYMax slice" className="h-full w-full" dangerouslySetInnerHTML={{ __html: GOSPEL_ART.path() }} />
    </div>
  )
}

function ArtLibrary() {
  const shelf = ['heidelberg', 'bautista-1689', 'spurgeon-matutinas']
  return (
    <div className="flex w-[84%] max-w-[284px] items-end gap-[5%]">
      {shelf.map((slug, k) => (
        <BookCover key={slug} slug={slug} size="sm" style={{ width: k === 1 ? '33%' : '28.5%', transform: `translateY(${k === 1 ? -6 : 0}px)` }} />
      ))}
    </div>
  )
}
