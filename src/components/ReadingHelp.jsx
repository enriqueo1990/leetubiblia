import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { getPlans } from '../lib/db.js'
import { dayHelp, planHelp } from '../lib/planHelp.js'
import { RowChevron } from './icons.jsx'

// Algo que se abre solo si hace falta.
function Fold({ label, children }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className="flex min-h-11 items-center gap-1.5 text-left text-callout font-semibold text-accent-ink"
      >
        {label}
        <span aria-hidden="true" className={`transition-transform duration-200 ${open ? '-rotate-90' : 'rotate-90'}`}>
          <RowChevron className="!opacity-80" />
        </span>
      </button>
      <div id={id} hidden={!open} className="unfold pb-1">{children}</div>
    </div>
  )
}

const TEXT = 'text-row leading-relaxed text-ink'

// Dónde estamos, qué mirar y, cerrado, «Si te cuesta»: lo que se lee antes de abrir la Biblia.
export function HelpBody({ help, className = '' }) {
  const { t } = usePreferences()
  return (
    <div className={className}>
      <dl className="space-y-4">
        {['where', 'look'].map((k) => (
          <div key={k}>
            <dt className="text-body font-semibold text-accent-ink">{t(`help.${k}`)}</dt>
            <dd className={`mt-0.5 ${TEXT}`}>{help[k]}</dd>
          </div>
        ))}
      </dl>
      {help.hard && (
        <div className="mt-3">
          <Fold label={t('help.hard')}>
            <p className={TEXT}>{help.hard}</p>
          </Fold>
        </div>
      )}
    </div>
  )
}

// La ayuda del día, debajo de la acción. El primer día presenta además el libro. `folded`:
// un renglón que se abre, donde la lectura no es lo único de la página (la sala del grupo).
export default function ReadingHelp({ slug, day, folded = false, className = 'mt-9' }) {
  const { t, locale } = usePreferences()
  const id = useId()
  const help = dayHelp(slug, day, locale)
  if (!help) return null
  if (folded) {
    return (
      <div className={className}>
        <Fold label={t('help.title')}>
          <HelpBody help={help} className="pt-1" />
        </Fold>
      </div>
    )
  }
  return (
    <div className={className}>
      {day === 1 && <PlanIntro slug={slug} className="mb-9" />}
      <section aria-labelledby={id}>
        <h2 id={id} className="day-title leading-tight">{t('help.title')}</h2>
        <HelpBody help={help} className="mt-3" />
      </section>
    </div>
  )
}

export function PlanIntro({ slug, className = '' }) {
  const { t, locale } = usePreferences()
  const id = useId()
  const intro = planHelp(slug, locale)?.intro
  if (!intro) return null
  return (
    <section className={className} aria-labelledby={id}>
      <h2 id={id} className="day-title leading-tight">{t('help.intro')}</h2>
      {intro.map((p) => (
        <p key={p} className={`mt-3 ${TEXT}`}>{p}</p>
      ))}
    </section>
  )
}

// La pregunta del capítulo, después de leer: no adelanta nada antes.
export function ThinkAbout({ question, className = '' }) {
  const { t } = usePreferences()
  return (
    <div className={className}>
      <p className="text-callout font-semibold text-accent-ink">{t('help.think')}</p>
      <p className="mt-1 text-[1.25rem] font-medium leading-[1.4] text-ink">{question}</p>
    </div>
  )
}

// Al terminar el plan: qué hacer con lo leído y el plan que sigue.
const NEXT_PLAN = { marcos: 'primeros-pasos' }
export function PlanEnd({ slug, from, className = '' }) {
  const { t, locale } = usePreferences()
  const end = planHelp(slug, locale)?.end
  const nextSlug = end ? NEXT_PLAN[slug] : null
  const [next, setNext] = useState(null)
  useEffect(() => {
    if (!nextSlug) return
    let on = true
    getPlans()
      .then((plans) => on && setNext(plans.find((p) => p.slug === nextSlug) ?? null))
      .catch(() => {}) // sin señal queda el texto; el plan también está en «Elegir un plan»
    return () => {
      on = false
    }
  }, [nextSlug])
  if (!end) return null
  return (
    <div className={className}>
      <p className={TEXT}>{end}</p>
      {next && (
        <Link to={`/planes/${next.id}`} state={{ from }} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-callout font-semibold text-accent-ink">
          {t('help.nextPlan')}
          <RowChevron className="!opacity-80" />
        </Link>
      )}
    </div>
  )
}
