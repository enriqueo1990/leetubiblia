import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { planName, planDescription, durationLabel } from '../lib/planLabels.js'
import planMinutes from '../data/planMinutes.json'
import { planHelp } from '../lib/planHelp.js'
import { CheckIcon, RowChevron } from './icons.jsx'
import PlanCover from './PlanCover.jsx'

// Un plan del catálogo: su tapa, el nombre, de qué se trata y cuánto lleva. Una sola
// forma para Lecturas, la bienvenida y la hoja del líder, para que quien elige plan para
// un grupo vea lo mismo que cuando elige el suyo.
//
//   mode="link"    (por defecto) fila que abre el detalle: `to` + `state` (Lecturas)
//   mode="select"  fila de una lista en tarjeta, botón con aria-pressed; `active` marca el elegido
//   mode="go"      botón que elige y avanza (bienvenida); `active`: el que se está guardando o se eligió antes
//   meta           reemplaza a «un año · 10 min por día» (tu plan: «Día 47 de 365»)
//   motive         va primero y grande («Recién empiezo»), con el plan debajo (bienvenida)
export default function PlanCard({ plan, mode = 'link', to, state, active = false, meta = null, onSelect, disabled = false, motive = null }) {
  const { t, locale } = usePreferences()
  const minutes = planMinutes[plan.slug]
  const facts =
    meta ?? [durationLabel(t, plan.duration_days), minutes ? t('planes.minutesPerDay', { n: minutes }) : null].filter(Boolean).join(' · ')
  const select = mode === 'select' || (mode === 'go' && active)

  const body = (
    <>
      <PlanCover plan={plan} mark className="w-[60px] self-start" />
      <span className="min-w-0 flex-1">
        {motive && <span className="block text-section font-bold leading-tight tracking-tight text-ink">{motive}</span>}
        <span className={motive ? 'mt-1 block text-callout leading-snug text-ink' : 'block break-words text-row font-semibold leading-snug text-ink'}>{planName(t, plan)}</span>
        {!motive && plan.description && <span className="mt-0.5 block text-body leading-snug text-ink-soft">{planDescription(t, plan)}</span>}
        <span className="mt-1 block text-meta tabular-nums text-ink-soft">{facts}</span>
        {!meta && planHelp(plan.slug, locale) && <span className="mt-0.5 block text-meta font-medium text-accent-ink">{t('help.badge')}</span>}
      </span>
      {select ? (
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-transparent bg-accent-action text-on-accent' : 'border-control-border'}`}
        >
          {active && <CheckIcon size={14} strokeWidth={3} />}
        </span>
      ) : (
        <RowChevron />
      )}
    </>
  )

  if (mode !== 'link') {
    return (
      <button
        type="button"
        onClick={onSelect}
        disabled={disabled}
        aria-pressed={mode === 'select' ? active : undefined}
        className={`flex w-full items-center gap-4 p-4 text-left transition-colors duration-base ease-standard ${mode === 'select' ? (active ? 'bg-accent-tint' : '') : `card ${active ? 'card-active' : ''}`}`}
      >
        {body}
      </button>
    )
  }
  return (
    <Link to={to} state={state} onClick={onSelect} className="row-main flex w-full items-center gap-3 py-3.5 text-left">
      {body}
    </Link>
  )
}
