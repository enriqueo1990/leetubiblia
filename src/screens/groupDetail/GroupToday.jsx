import { Link } from 'react-router-dom'
import { CheckIcon, RowChevron } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { planName } from '../../lib/planLabels.js'
import { passageSummary } from '../../lib/passageGroups.js'
import InlineError from '../../components/InlineError.jsx'
import PassageList from '../../components/PassageList.jsx'
import RetryError from '../../components/RetryError.jsx'
import Switch from '../../components/Switch.jsx'

// LEEMOS HOY — el pasaje del grupo y marcarlo, sin salir de la sala; debajo, si aparece
// también en Hoy. Cuántas personas leyeron, nunca quiénes: en un grupo chico, nombrar a
// quien leyó señala a quien falta.
//
// `day`: lo que devuelve getGroupReadingDay; null si el grupo no tiene lectura.
export default function GroupToday({
  day,
  hasPlan,
  failed,
  onRetry,
  isOwner,
  ownerName, // quién puede elegir el plan, para decirlo cuando no hay
  inToday, // ¿aparece también en Hoy? null: es mi plan, ya es la lectura de Hoy
  sharesDay, // marcar acá también marca un día de mi plan, en otra fecha
  others, // cuántas OTRAS personas leyeron hoy
  justRead,
  tomorrow,
  iShare,
  alone,
  saveError,
  onToggleRead,
  onFollow,
  onAskShare,
  onPickPlan,
  planLinkState,
}) {
  const { t, locale, bibleProvider } = usePreferences()
  const heading = <h2 className="day-title">{t('groupDetail.weRead')}</h2>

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
    if (!isOwner) {
      return (
        <section>
          {heading}
          <p className="mt-1 text-row leading-snug text-ink-soft">
            {ownerName ? t('groupDetail.noPlanMemberName', { name: ownerName }) : t('groupDetail.noPlanMember')}
          </p>
        </section>
      )
    }
    return (
      <section>
        <h2 className="day-title">{t('groupDetail.whatTogether')}</h2>
        <p className="mt-1 text-row leading-snug text-ink-soft">{t('groupDetail.whatTogetherText')}</p>
        <button type="button" onClick={onPickPlan} className="btn btn-primary btn-start mt-4">
          {t('groupDetail.pickPlan')}
        </button>
      </section>
    )
  }

  const name = planName(t, { name: day.planName, slug: day.planSlug })

  if (day.finished) {
    return (
      <section>
        {heading}
        <p className="mt-1 text-row font-semibold text-ink">{name}</p>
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

  const todaySwitch = inToday !== null && (
    <div className="mt-4 flex items-center justify-between gap-4 border-t border-hairline pt-3">
      <span className="min-w-0">
        <span className="block text-row font-semibold leading-snug text-ink">{t('groupDetail.inToday')}</span>
        <span className="mt-0.5 block text-body leading-snug text-ink-soft">{t(inToday ? 'groupDetail.inTodayOn' : 'groupDetail.inTodayOff')}</span>
      </span>
      <Switch on={inToday} onChange={onFollow} label={t('groupDetail.inToday')} />
    </div>
  )

  if (day.read) {
    return (
      <section className={justRead ? 'check-draw-now' : ''}>
        <div className="flex items-start gap-3" role="status">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-action text-on-accent" aria-hidden="true">
            <CheckIcon size={19} strokeWidth={2.6} draw={justRead} />
          </span>
          <h2 className="pt-0.5 text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-ink">
            {t('hoy.close.today')} {passageSummary(day.refs, locale)}
          </h2>
        </div>
        {iShare && others > 0 && (
          <p className="mt-2 text-row text-ink">{t('groupDetail.withOthers', { count: others })}</p>
        )}
        {!iShare && !alone && (
          <button type="button" onClick={onAskShare} className="flex min-h-11 items-center text-left text-body font-semibold text-accent-ink">
            {t('groupDetail.shareIRead')}
          </button>
        )}
        <div className="mt-1 flex items-center justify-between gap-4">
          <p className="text-row text-ink-soft">{tomorrow && t('hoy.close.tomorrow', { passage: tomorrow })}</p>
          <button type="button" onClick={onToggleRead} className="min-h-11 shrink-0 text-body font-semibold text-accent-ink">
            {t('common.undo')}
          </button>
        </div>
        <InlineError message={saveError} className="mt-2" />
        {todaySwitch}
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
      {iShare && others > 0 && <p className="text-row text-ink">{t('groupDetail.othersRead', { count: others })}</p>}
      <button
        type="button"
        onClick={() => {
          navigator.vibrate?.(12)
          onToggleRead()
        }}
        className="btn btn-primary btn-start mt-3"
      >
        {t('hoy.markRead')}
      </button>
      {sharesDay && <p className="mt-2 text-body leading-snug text-ink-soft">{t('groupReading.samePlanNote')}</p>}
      <InlineError message={saveError} className="mt-2" />
      {todaySwitch}
    </section>
  )
}
