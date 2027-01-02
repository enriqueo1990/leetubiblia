import { Link } from 'react-router-dom'
import { CheckIcon, RowChevron } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { planName } from '../../lib/planLabels.js'
import { passageSummary } from '../../lib/passageGroups.js'
import InlineError from '../../components/InlineError.jsx'
import PassageList from '../../components/PassageList.jsx'
import RetryError from '../../components/RetryError.jsx'

const MAX_MARKS = 3

// Las marcas de hoy: la propia, llena, y las de otras personas del grupo, sin nombre. Nunca
// se dice quiénes: en un grupo chico, nombrar a quien leyó señala a quien falta.
function Marks({ others, mine = false, draw = false }) {
  const count = Math.min(others + (mine ? 1 : 0), MAX_MARKS)
  return (
    <span className="flex shrink-0" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          style={{ zIndex: count - i }}
          className={`relative flex h-8 w-8 items-center justify-center rounded-full ${i ? '-ml-2.5' : ''} ${
            i < count - 1 || i ? 'ring-2 ring-[var(--bg-app)]' : ''
          } ${mine && i === 0 ? 'bg-accent-action text-on-accent' : 'bg-accent-tint text-accent-ink'}`}
        >
          <CheckIcon size={mine && i === 0 ? 19 : 16} strokeWidth={2.6} draw={draw && i === 0} />
        </span>
      ))}
    </span>
  )
}

// LEEMOS JUNTOS — el pasaje de hoy del grupo, cuántas personas ya leyeron y marcarlo.
//
// `day`: lo que devuelve getGroupReadingDay; null si el grupo no tiene lectura.
export default function GroupToday({
  day,
  hasPlan,
  failed,
  onRetry,
  isOwner,
  ownerName, // quién puede elegir el plan, para decirlo cuando no hay
  sharesDay, // marcar acá también marca un día de mi plan, en otra fecha
  others, // cuántas OTRAS personas leyeron hoy
  justRead,
  iShare,
  alone,
  saveError,
  onToggleRead,
  onAskShare,
  onPickPlan,
  planLinkState,
}) {
  const { t, locale, bibleProvider } = usePreferences()
  const heading = <h2 className="day-title flex min-h-11 items-center">{t('groupDetail.weRead')}</h2>

  if (failed && !day) {
    return (
      <section>
        {heading}
        <RetryError message={t('groupDetail.planLoadError')} onRetry={onRetry} />
      </section>
    )
  }

  if (!day) {
    if (hasPlan) return null // empieza otro día
    return (
      <section>
        {heading}
        <p className="text-row leading-snug text-ink-soft">
          {isOwner
            ? t('groupDetail.whatTogetherText')
            : ownerName
              ? t('groupDetail.noPlanMemberName', { name: ownerName })
              : t('groupDetail.noPlanMember')}
        </p>
        {isOwner && (
          // A solas, lo primero es invitar: ese botón es el fuerte.
          <button type="button" onClick={onPickPlan} className={`btn btn-start mt-4 ${alone ? 'btn-tint' : 'btn-primary'}`}>
            {t('groupDetail.pickPlan')}
          </button>
        )}
      </section>
    )
  }

  const name = planName(t, { name: day.planName, slug: day.planSlug })

  if (day.finished) {
    return (
      <section>
        {heading}
        <p className="text-row font-semibold text-ink">{name}</p>
        <p className="mt-0.5 text-callout leading-snug text-ink-soft">
          {t('groupDetail.planFinished')}
          {!isOwner && ` ${t('groupDetail.nextPlanSoon')}`}
        </p>
        {isOwner && (
          <button type="button" onClick={onPickPlan} className="btn btn-primary btn-start mt-4">
            {t('groupDetail.pickNextPlan')}
          </button>
        )}
      </section>
    )
  }

  const together = iShare && others > 0

  if (day.read) {
    return (
      <section className={justRead ? 'check-draw-now' : ''}>
        <div className="flex items-center justify-between gap-4">
          {heading}
          <button type="button" onClick={onToggleRead} className="min-h-11 text-body font-semibold text-accent-ink">
            {t('common.undo')}
          </button>
        </div>
        <div className="mt-1 flex items-start gap-3" role="status">
          <Marks mine others={together ? others : 0} draw={justRead} />
          <div className="min-w-0 pt-0.5">
            <p className="text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-ink">
              {t('hoy.close.today')} {passageSummary(day.refs, locale)}
            </p>
            {together && <p className="mt-1 text-row leading-snug text-ink-soft">{t('groupDetail.withOthers', { count: others })}</p>}
          </div>
        </div>
        {!iShare && !alone && (
          <button type="button" onClick={onAskShare} className="mt-1 flex min-h-11 items-center text-left text-body font-semibold text-accent-ink">
            {t('groupDetail.shareIRead')}
          </button>
        )}
        <InlineError message={saveError} className="mt-2" />
      </section>
    )
  }

  return (
    <section>
      {heading}
      <PassageList refs={day.refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
      <Link
        to={`/planes/${day.planId}`}
        state={planLinkState}
        className="inline-flex min-h-11 items-center gap-1 text-callout leading-snug text-ink-soft"
      >
        <span>{t('groupDetail.planDay', { plan: name, day: day.day, total: day.totalDays })}</span>
        <RowChevron />
      </Link>
      {/* Solo lo positivo: si nadie más leyó, no se dice nada. */}
      {together && (
        <div className="mt-1 flex items-center gap-3">
          <Marks others={others} />
          <p className="min-w-0 text-row leading-snug text-ink">{t('groupDetail.othersRead', { count: others })}</p>
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          navigator.vibrate?.(12)
          onToggleRead()
        }}
        className="btn btn-primary btn-start mt-4"
      >
        {t('hoy.markRead')}
      </button>
      {sharesDay && <p className="mt-2 text-body leading-snug text-ink-soft">{t('groupReading.samePlanNote')}</p>}
      <InlineError message={saveError} className="mt-2" />
    </section>
  )
}
