import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import { RowChevron, XIcon } from '../components/icons.jsx'
import { HUES } from '../lib/coverHues.js'
import { GOSPEL_END, GOSPEL_INTRO, GOSPEL_META, GOSPEL_STEPS } from '../data/gospel.js'
import { scrollTopOnEnter, useClientSide } from './landingHydration.js'

// «¿Quién es Jesús?» — página pública, sin cuenta, para mandarle a alguien que todavía no
// cree. Una idea por pantalla, cada una con su color. No se mide quién la abre ni hasta
// dónde llega, y no hay botón de «ya creí»: eso es entre la persona y Dios.
// Se prerenderiza (vite.config.js): nada de window ni usePreferences al renderizar.
//
// La pantalla en la que va vive en la historia del navegador: el atrás del teléfono vuelve
// una por una y recargar no la pierde.
const LAST = GOSPEL_STEPS.length + 1
const PATH = '/quien-es-jesus'
const QUIET = 'inline-flex min-h-11 items-center px-2 text-body font-medium'

// Los números no se separan de su palabra: «capítulo 3», «versículos 10 al 24».
const whole = (ref) => ref.replace(/ (?=\d)| (?=al \d)/g, '\u00A0')

function Passage({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="mt-8 flex min-h-[64px] items-center gap-3 border-y border-hairline py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-callout text-ink-soft">Buscalo en una Biblia</span>
        <span className="mt-0.5 block text-balance text-row font-semibold leading-snug">{whole(children)}</span>
      </span>
      <RowChevron className="!opacity-80" />
    </a>
  )
}

function ShareButton() {
  const [copied, setCopied] = useState(false)
  async function share() {
    const url = `${window.location.origin}${PATH}`
    if (navigator.share) {
      // Cerrar la hoja de compartir también rechaza: no hay nada que avisar.
      await navigator.share({ title: GOSPEL_META.title, url }).catch(() => {})
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copiá este enlace:', url)
    }
  }
  return (
    <button type="button" onClick={share} className="btn btn-secondary">
      <span role="status">{copied ? 'Enlace copiado' : 'Mandárselo a alguien'}</span>
    </button>
  )
}

export default function QuienEsJesus() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const hydrated = useClientSide(() => true)
  const from = hydrated ? state?.from : undefined
  const step = hydrated ? Math.min(Math.max(Number(state?.step) || 0, 0), LAST) : 0
  const titleRef = useRef(null)
  const shown = useRef(null)

  useEffect(() => {
    document.title = GOSPEL_META.title
    scrollTopOnEnter()
  }, [])
  // Pantalla nueva: arriba de todo y con el foco en su título, que es lo que se lee primero.
  useEffect(() => {
    if (shown.current !== null && shown.current !== step) {
      window.scrollTo(0, 0)
      titleRef.current?.focus({ preventScroll: true })
    }
    shown.current = step
  }, [step])

  const part = GOSPEL_STEPS[step - 1]
  const page = part ?? (step === 0 ? GOSPEL_INTRO : GOSPEL_END)
  const next = () => navigate(PATH, { state: { ...state, step: step + 1 } })

  return (
    <div className={`on-cover min-h-[100dvh] text-ink ${part ? 'gospel-part' : ''}`} style={{ '--hue': part && HUES[part.hue].c, background: 'var(--cover)' }}>
      {/* Safari pinta la zona de la hora con lo que está pegado arriba (ver .today-top). */}
      <div className="sticky top-0 h-1.5" style={{ backgroundColor: 'var(--cover)' }} />
      <main
        className="mx-auto -mt-1.5 flex min-h-[100dvh] max-w-content flex-col px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:max-w-[560px]"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
      >
        <div className="flex min-h-11 items-center justify-between">
          {step > 0 ? (
            <button type="button" onClick={() => navigate(-1)} className={`${QUIET} -ml-2`}>
              ‹{'\u00A0'}Atrás
            </button>
          ) : from ? (
            <BackLink to="/" label="Inicio" />
          ) : (
            <Link to="/" className={`${QUIET} -ml-2 font-semibold`}>Lee Tu Biblia</Link>
          )}
          {step > 0 && from && (
            <Link to={from.to} state={from.back ? { from: from.back } : undefined} aria-label="Cerrar" className="-mr-2.5 flex h-11 w-11 items-center justify-center">
              <XIcon size={22} />
            </Link>
          )}
        </div>

        <div key={step} className="content-in flex flex-1 flex-col">
          {part && (
            <p className="mt-6">
              <span className="sr-only">{`Parte ${step} de ${GOSPEL_STEPS.length}`}</span>
              <span aria-hidden="true" className="flex gap-1.5">
                {GOSPEL_STEPS.map((s, i) => (
                  <i key={s.title} className={`h-1 flex-1 rounded-full bg-white ${i < step ? '' : 'opacity-30'}`} />
                ))}
              </span>
            </p>
          )}
          <h1
            ref={titleRef}
            tabIndex={-1}
            className={`text-balance break-words font-bold tracking-[-0.04em] outline-none ${
              step === 0 ? 'mt-auto pt-10 text-[clamp(3rem,16vw,4.75rem)] leading-[0.98]' : 'mt-7 text-[clamp(2.25rem,10.5vw,3rem)] leading-[1.04]'
            }`}
          >
            {page.title}
          </h1>
          <div className={`space-y-4 text-section font-normal leading-[1.5] ${step === 0 ? 'mb-auto mt-7 pb-6' : 'mt-6'}`}>
            {page.text.map((x) =>
              typeof x === 'string' ? (
                <p key={x}>{x}</p>
              ) : (
                <p key={x.p}>
                  {x.lead && <strong className="font-bold">{x.lead} </strong>}
                  {x.p}
                </p>
              )
            )}
          </div>
          {page.ref && <Passage href={page.href}>{page.ref}</Passage>}
          <div className={`space-y-3 ${step === 0 ? '' : 'mt-auto pt-8'}`}>
            {step < LAST ? (
              <button type="button" onClick={next} className="btn btn-primary">{step === 0 ? 'Empezar' : 'Seguir'}</button>
            ) : (
              <>
                <Link to="/?plan=marcos" className="btn btn-primary block">Conocer a Jesús leyendo Marcos</Link>
                <ShareButton />
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
