import { Link } from 'react-router-dom'
import { BookIcon, CheckIcon } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { planName } from '../../lib/planLabels.js'
import Avatars from '../../components/Avatars.jsx'
import InlineError from '../../components/InlineError.jsx'
import PassageList from '../../components/PassageList.jsx'
import RetryError from '../../components/RetryError.jsx'
import SectionLabel from '../../components/SectionLabel.jsx'
import { ROOM_LABEL } from './roomLabel.js'

// LEEMOS HOY — el pasaje que le toca al grupo, quiénes ya leyeron y marcar la lectura, sin
// salir de la sala. Quien todavía no lee con el grupo ve un único botón que suma
// la lectura a Hoy sin tocar su plan; hacerlo su plan principal vive en el
// detalle del plan (el enlace con su nombre).
//
// `day`: lo que devuelve getGroupReadingDay; null si el grupo no tiene lectura.
export default function GroupToday({
  day,
  hasPlan,
  failed,
  onRetry,
  isOwner,
  joined, // sigo la lectura del grupo o es mi plan principal, en el mismo día
  following,
  sharesDay, // marcar acá también marca un día de mi plan, en otra fecha
  quiet, // hay otra acción principal en la pantalla
  readers,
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

  if (failed && !day) {
    return (
      <>
        <SectionLabel className={ROOM_LABEL}>{t('groupDetail.weRead')}</SectionLabel>
        <RetryError message={t('groupDetail.planLoadError')} onRetry={onRetry} />
      </>
    )
  }

  if (!day) {
    // Sin plan: los miembros no ven nada; quien lidera, la puerta para elegirlo.
    if (hasPlan || !isOwner) return null
    return (
      <>
        <SectionLabel className={ROOM_LABEL}>{t('groupDetail.weRead')}</SectionLabel>
        <button type="button" onClick={onPickPlan} className="card flex w-full items-center gap-3 p-4 text-left">
          <span
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink"
            aria-hidden="true"
          >
            <BookIcon size={20} />
          </span>
          <span className="min-w-0">
            <span className="block text-body text-ink">{t('groupDetail.noPlanYet')}</span>
            <span className="mt-0.5 block text-label font-semibold text-accent-ink">
              {t('groupDetail.choosePlanCta')} ›
            </span>
          </span>
        </button>
      </>
    )
  }

  const name = planName(t, { name: day.planName, slug: day.planSlug })
  const others = readers.length

  if (day.finished) {
    return (
      <>
        <SectionLabel className={ROOM_LABEL}>{t('groupDetail.weRead')}</SectionLabel>
        <div className="card p-4">
          <p className="text-callout font-semibold leading-snug text-ink">{name}</p>
          <p className="mt-1 text-body text-ink-soft">{t('groupDetail.planFinished')}</p>
          {isOwner ? (
            <button type="button" onClick={onPickPlan} className="btn btn-secondary mt-4">
              {t('groupDetail.pickNextPlan')}
            </button>
          ) : (
            <p className="mt-1 text-label leading-snug text-ink-soft">{t('groupDetail.nextPlanSoon')}</p>
          )}
        </div>
      </>
    )
  }

  const button = `btn mt-4 ${quiet ? 'btn-secondary' : 'btn-primary'}`

  return (
    <>
      <SectionLabel className={ROOM_LABEL}>{t('groupDetail.weRead')}</SectionLabel>
      <div className="card p-4">
        <PassageList
          refs={day.refs}
          locale={locale}
          provider={bibleProvider}
          externalHint={t('hoy.externalBibleHint')}
        />
        <Link
          to={`/planes/${day.planId}`}
          state={planLinkState}
          className="flex min-h-11 items-center text-label leading-snug text-ink-soft"
        >
          <span>
            {t('planes.dayN', { n: day.day })} {t('ajustes.ofTotal', { total: day.totalDays })} · {name} ›
          </span>
        </Link>

        {/* Solo lo positivo: si nadie más leyó, no se dice nada. */}
        {iShare && others > 0 && (
          <div className="flex min-h-11 items-center gap-2.5">
            <Avatars people={readers} size={28} />
            <span className="text-body text-ink">
              {day.read
                ? t('groupDetail.youAndOthersRead', { count: others })
                : `${others} ${t('groupDetail.readTodaySuffix', { count: others })}`}
            </span>
          </div>
        )}
        {!iShare && !alone && (
          <button
            type="button"
            onClick={onAskShare}
            className="flex min-h-11 w-full items-center text-left text-label font-medium text-accent-ink"
          >
            {t('groupDetail.shareToSee')} ›
          </button>
        )}

        {!joined ? (
          <>
            <button type="button" onClick={() => onFollow(true)} className={button}>
              {t('groupDetail.readWithGroup')}
            </button>
            <p className="mt-2 text-center text-label leading-snug text-ink-soft">
              {t('groupDetail.readWithGroupHint')}
            </p>
          </>
        ) : day.read ? (
          <div className="mt-4 flex min-h-[52px] items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-body font-semibold text-accent-ink" role="status">
              <CheckIcon size={18} strokeWidth={2.2} draw /> {t('hoy.read')}
            </p>
            <button
              type="button"
              onClick={onToggleRead}
              className="-mr-1 min-h-11 px-1 text-label font-medium text-ink-soft"
            >
              {t('hoy.unmark')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(12)
              onToggleRead()
            }}
            className={button}
          >
            {t('hoy.markRead')}
          </button>
        )}
        {joined && sharesDay && (
          <p className="mt-2 text-label leading-snug text-ink-soft">{t('groupReading.samePlanNote')}</p>
        )}
        {/* Callado, y solo mientras falta leer: ya leído, no hace falta otra salida. */}
        {following && !day.read && (
          <button
            type="button"
            onClick={() => onFollow(false)}
            className="text-action mt-1 text-ink-soft"
          >
            {t('groupDetail.unfollowPlan')}
          </button>
        )}
        <InlineError message={saveError} className="mt-2" />
      </div>
    </>
  )
}
