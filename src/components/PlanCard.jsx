import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { planName, planDescription, durationLabel } from '../lib/planLabels.js'
import planMinutes from '../data/planMinutes.json'
import { RowChevron } from './icons.jsx'

// Tarjeta de un plan del catálogo: nombre, descripción, duración y, si se conocen,
// los minutos por día. Una sola forma para Planes, el onboarding y la hoja del
// líder, para que quien elige plan para un grupo vea lo mismo que cuando elige el suyo.
//
//   mode="link"    (por defecto) fila compacta que abre el detalle: `to` + `state`; la
//                  tarjeta la pone la lista (Planes)
//   mode="select"  botón con aria-pressed; `active` marca el elegido (card-active)
//   active         link: es el plan en curso; select: el elegido
//   recommended    rótulo «Recomendado» (solo el onboarding lo usa)
export default function PlanCard({
  plan,
  mode = 'link',
  to,
  state,
  active = false,
  onSelect,
  recommended = false,
}) {
  const { t } = usePreferences()
  const minutes = planMinutes[plan.slug]
  const meta = [durationLabel(t, plan.duration_days), minutes ? t('planes.minutesPerDay', { n: minutes }) : null]
    .filter(Boolean)
    .join(' · ')

  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-row leading-snug text-ink ${mode === 'link' ? 'font-medium' : 'font-semibold'}`}>{planName(t, plan)}</span>
          {mode === 'select' && active && (
            <span className="rounded-pill px-2 py-0.5 text-label font-medium text-accent-ink bg-accent-tint">
              {t('onboarding.choosePlan.selected')}
            </span>
          )}
        </div>
        {plan.description && <p className={mode === 'link' ? 'mt-0.5 text-meta leading-snug text-ink-soft' : 'mt-1 text-body text-ink-soft'}>{planDescription(t, plan)}</p>}
        <p className="mt-1 text-label text-ink-soft">{meta}</p>
        {recommended && (
          <p className="mt-2 text-label font-medium text-accent-ink">{t('onboarding.choosePlan.recommended')}</p>
        )}
      </div>
      {mode === 'link' && <RowChevron />}
    </>
  )
  const cls = `card flex w-full items-center gap-3 p-4 text-left transition-colors duration-base ease-standard${active ? ' card-active' : ''}`

  if (mode === 'select') {
    return (
      <button type="button" onClick={onSelect} aria-pressed={active} className={cls}>
        {body}
      </button>
    )
  }
  return (
    <Link to={to} state={state} aria-current={active ? 'true' : undefined} className="flex w-full items-center gap-3 px-4 py-3 text-left">
      {body}
    </Link>
  )
}
