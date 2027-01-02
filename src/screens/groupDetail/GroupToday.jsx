import { Link } from 'react-router-dom'
import { CheckIcon, RowChevron } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { planName } from '../../lib/planLabels.js'
import { passageSummary } from '../../lib/passageGroups.js'
import InlineError from '../../components/InlineError.jsx'
import PassageList from '../../components/PassageList.jsx'
import ReadingHelp from '../../components/ReadingHelp.jsx'
import RetryError from '../../components/RetryError.jsx'
import GroupReaders from './GroupReaders.jsx'

// «Hoy leíste…», con su ✓ cuando no está mi cara abajo para mostrarlo.
function Done({ children, mark, draw }) {
  return (
    <div className="mt-1 flex items-center gap-3">
      {mark && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-action text-on-accent" aria-hidden="true">
          <CheckIcon size={19} strokeWidth={2.6} draw={draw} />
        </span>
      )}
      <p role="status" className="min-w-0 text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-ink">{children}</p>
    </div>
  )
}

// LEEMOS JUNTOS — qué leen hoy, quiénes ya leyeron y marcarlo. El grupo define cómo lee:
//   · con un plan: la misma lectura para todos, y se marca acá;
//   · sin plan: cada persona con la suya (se marca en Hoy), y acá se ve quiénes ya leyeron.
//
// `day`: lo que devuelve getGroupReadingDay; null si el grupo no tiene lectura.
export default function GroupToday({
  day,
  hasPlan,
  failed,
  onRetry,
  isOwner,
  sharesDay, // marcar acá también marca un día de mi plan, en otra fecha
  readers, // las otras personas que ya leyeron hoy (ver GroupReaders)
  profile,
  total,
  ownRead, // sin plan en curso: si ya leí algo hoy
  justRead,
  morphing = false, // se está marcando: las piezas llevan nombre para viajar a su lugar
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
  if (!day && hasPlan) return null // empieza otro día

  const read = day && !day.finished ? day.read : ownRead
  const who = !alone && (
    <div className="mt-4">
      <GroupReaders readers={readers} me={read ? profile : null} total={total} iShare={iShare} onAskShare={onAskShare} justRead={justRead} names={morphing} />
    </div>
  )
  const lead = morphing ? { viewTransitionName: 'group-lead' } : undefined
  // Mi cara con su ✓ ya dice que leí.
  const showsMe = !alone && iShare && !!readers

  if (!day || day.finished) {
    const pick = isOwner && (day?.finished || alone)
    return (
      <section>
        {heading}
        {day?.finished ? (
          <>
            <p className="text-row font-semibold text-ink">{planName(t, { name: day.planName, slug: day.planSlug })}</p>
            <p className="mt-0.5 text-callout leading-snug text-ink-soft">
              {t('groupDetail.planFinished')}
              {!isOwner && `. ${t('groupDetail.nextPlanSoon')}`}
            </p>
          </>
        ) : (
          <p className="text-row leading-snug text-ink-soft">{t(alone ? 'groupDetail.howAlone' : 'groupDetail.eachOwn')}</p>
        )}
        {ownRead && !alone && !showsMe && <Done mark>{t('groupDetail.ownReadToday')}</Done>}
        {who}
        {pick ? (
          // A solas, lo primero es invitar: ese botón es el fuerte.
          <button type="button" onClick={onPickPlan} className={`btn btn-start mt-4 ${alone ? 'btn-tint' : 'btn-primary'}`}>
            {t(day ? 'groupDetail.pickNextPlan' : 'groupDetail.pickPlan')}
          </button>
        ) : (
          !ownRead && (
            <Link to="/" className="btn btn-primary btn-start mt-5 flex items-center justify-center">
              {t('groupDetail.goToMine')}
            </Link>
          )
        )}
        {isOwner && !pick && (
          <button type="button" onClick={onPickPlan} className="mt-2 flex min-h-11 items-center text-left text-body font-semibold text-accent-ink">
            {t('groupDetail.readSame')}
          </button>
        )}
      </section>
    )
  }

  if (day.read) {
    return (
      <section className={justRead ? 'check-draw-now' : ''}>
        <div className="flex items-center justify-between gap-4">
          {heading}
          <button type="button" onClick={onToggleRead} className="min-h-11 text-body font-semibold text-accent-ink">
            {t('common.undo')}
          </button>
        </div>
        <div style={lead}>
          <Done mark={!showsMe} draw={justRead}>
            {t('hoy.close.today')} {passageSummary(day.refs, locale)}
          </Done>
        </div>
        {who}
        <InlineError message={saveError} className="mt-2" />
      </section>
    )
  }

  return (
    <section>
      {heading}
      <div style={lead}>
      <PassageList refs={day.refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
      <Link
        to={`/planes/${day.planId}`}
        state={planLinkState}
        className="inline-flex min-h-11 items-center gap-1 text-callout leading-snug text-ink-soft"
      >
        <span>
          {t('groupDetail.planDay', { plan: planName(t, { name: day.planName, slug: day.planSlug }), day: day.day, total: day.totalDays })}
        </span>
        <RowChevron />
      </Link>
      </div>
      {who}
      <button
        type="button"
        onClick={() => {
          navigator.vibrate?.(12)
          onToggleRead()
        }}
        className="btn btn-primary btn-start mt-5"
      >
        {t('hoy.markRead')}
      </button>
      <ReadingHelp folded slug={day.planSlug} day={day.day} className="mt-3" />
      {sharesDay && <p className="mt-2 text-body leading-snug text-ink-soft">{t('groupReading.samePlanNote')}</p>}
      <InlineError message={saveError} className="mt-2" />
    </section>
  )
}
