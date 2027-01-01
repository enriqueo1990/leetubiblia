import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useTodayExtras } from '../lib/todayExtras.js'
import { splitFeaturedGroup } from '../lib/todayExtrasRows.js'
import { markRead, unmarkRead } from '../lib/db.js'
import { ribbonPlaces } from '../lib/biblePlace.js'
import { passageSummary } from '../lib/passageGroups.js'
import { usePlanDayRefs } from '../hooks/usePlanDayRefs.js'
import { GearIcon, HeartIcon, PeopleIcon, RefreshIcon, RowChevron } from './icons.jsx'
import { ClosedCover, KeepGoing } from './DayClosed.jsx'
import TodayCard from './TodayCard.jsx'
import { SkeletonHoy } from './Skeleton.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import InlineError from './InlineError.jsx'
import PassageList from './PassageList.jsx'
import RetryError from './RetryError.jsx'
import { TodayExtrasList } from './TodayExtras.jsx'

// Hoy para quien no tiene plan personal pero lee con un grupo: la lectura del grupo
// ocupa la tapa. Con plan personal, la tapa es siempre la propia y la del grupo va en
// «También hoy». Con varios grupos sube el primero pendiente; el resto queda debajo.
// `empty`: lo que se ve si no hay ninguna lectura de grupo.
export default function GroupOnCover({ greeting, name, empty }) {
  const { t } = usePreferences()
  const { user } = useAuth()
  const extras = useTodayExtras()
  // El de la tapa no cambia al marcarlo: se elige una vez por visita.
  const [featuredId, setFeaturedId] = useState(null)
  const { featured, rest } = splitFeaturedGroup(extras.rows, featuredId)
  if (featured && featured.groupId !== featuredId) setFeaturedId(featured.groupId)

  // Con la tapa ya elegida no se vuelve al esqueleto (sumar una lectura recarga la lista).
  if (extras.loading && !featured) return <SkeletonHoy />
  if (!featured) {
    if (!extras.groupsFailed) return empty
    return (
      <div className="pt-2">
        <h1 className="sr-only">{t('nav.hoy')}</h1>
        <RetryError message={t('hoy.readingsLoadError')} onRetry={extras.retry} />
      </div>
    )
  }

  const addPlan = (
    <Link to="/planes" className="mt-6 flex min-h-11 w-fit items-center text-meta font-semibold text-accent-ink">
      {t('hoy.addPersonalPlan')} ›
    </Link>
  )
  return (
    <div className="content-in relative isolate flex min-h-[calc(100dvh-120px)] flex-col pt-2 lg:min-h-0">
      <h1 className="sr-only">{t('nav.hoy')}</h1>
      <div className="on-cover-top flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-meta font-medium text-ink-soft">{greeting}</p>
        <Link
          to="/ajustes"
          aria-label={t('nav.ajustes')}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft transition-colors hover:text-accent-ink lg:hidden"
        >
          <GearIcon size={19} />
        </Link>
      </div>
      <GroupCover key={`${featured.groupId}:${featured.day}`} reading={featured} name={name}>
        {(read, more) =>
          read ? (
            <div className="mt-12">
              <KeepGoing userId={user?.id}>
                <TodayExtrasList bare extras={{ ...extras, rows: rest }} />
                {more}
                {addPlan}
              </KeepGoing>
            </div>
          ) : (
            <>
              <TodayExtrasList extras={{ ...extras, rows: rest }} />
              {addPlan}
            </>
          )
        }
      </GroupCover>
    </div>
  )
}

// `children(read, more)`: lo que va debajo de la tapa; `more` son las filas de «seguir un rato».
function GroupCover({ reading, name, children }) {
  const navigate = useNavigate()
  const { t, locale, bibleProvider } = usePreferences()
  const { user } = useAuth()
  const [read, setRead] = useState(reading.read)
  const [justMarked, setJustMarked] = useState(false)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { refs, groupId, groupName, day, planId } = reading
  const dayLabel = t('planes.dayN', { n: day }).replace(/ /g, '\u00a0')
  const from = { to: '/', label: t('nav.hoy') }
  const nextRefs = usePlanDayRefs(user?.id, planId, day + 1, 'group')

  // Se ve al instante; si no se guardó, vuelve atrás y se avisa.
  async function save(next) {
    if (saving || !user) return
    setSaving(true)
    setFailed(false)
    setRead(next)
    setJustMarked(next)
    setOpen(false)
    try {
      await (next ? markRead : unmarkRead)(user.id, planId, day)
    } catch {
      setRead(!next)
      setJustMarked(false)
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const passages = (
    <PassageList hero refs={refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
  )

  const more = (
    <>
      <TodayCard
        rows={[
          { key: 'pray', icon: <HeartIcon size={20} />, title: t('hoy.more.pray'), sub: t('hoy.more.prayText'), onClick: () => navigate('/orar', { state: { from: '/' } }) },
          { key: 'group', icon: <PeopleIcon size={20} />, title: t('hoy.openGroup'), sub: `${groupName} · ${dayLabel}`, onClick: () => navigate(`/grupos/${groupId}`, { state: { from } }) },
          { key: 'reopen', icon: <RefreshIcon size={20} />, title: t('hoy.more.reopen'), sub: passageSummary(refs, locale), expanded: open, onClick: () => setOpen((o) => !o) },
        ]}
      />
      {open && <PassageList refs={refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />}
    </>
  )

  return (
    <>
    <div className={`on-cover relative mb-5 mt-3 pb-11 lg:mt-5 lg:px-7 lg:pb-12 lg:pt-6 ${read && justMarked ? 'check-draw-now' : ''}`}>
      <p role="status" className="sr-only">{read && justMarked ? t('hoy.markedNote') : ''}</p>
      <div aria-hidden="true" className={`today-cover ${read ? 'marked' : ''}`}>
        <div className="today-top" />
        <div className="today-pages">
          {ribbonPlaces(refs).map((at, i) => (
            <span key={i} className="today-ribbon" style={{ left: `calc(20px + (100% - 58px) * ${at})` }} />
          ))}
        </div>
      </div>
      {read ? (
        <ClosedCover
          label={t('hoy.close.today')}
          passage={passageSummary(refs, locale)}
          tomorrow={nextRefs ? passageSummary(nextRefs, locale) : null}
          name={name}
          onUndo={() => (justMarked ? save(false) : setConfirming(true))}
          draw={justMarked}
        />
      ) : (
        <>
          <Link
            to={`/grupos/${groupId}`}
            state={{ from }}
            className="-my-2.5 flex min-h-11 min-w-0 items-center gap-1 py-2.5 text-meta font-medium text-ink-soft"
          >
            <span className="line-clamp-2 leading-snug tabular-nums">
              {groupName} · {dayLabel}
            </span>
            <RowChevron />
          </Link>
          <div className="mt-2 pb-2">{passages}</div>
          <div className="mt-5 lg:flex">
            <button
              type="button"
              onClick={() => {
                navigator.vibrate?.(12)
                save(true)
              }}
              className="btn btn-primary min-h-[52px] py-3 text-callout lg:!mx-0 lg:min-h-11"
            >
              {t('hoy.markRead')}
            </button>
          </div>
        </>
      )}
      {failed && (
        <InlineError message={t('hoy.readWriteError')} className="mt-3 w-fit rounded-inner bg-surface px-3 py-2 font-medium" />
      )}
      {confirming && (
        <ConfirmDialog
          title={t('hoy.unmarkTitle')}
          message={t('hoy.unmarkGroupMessage')}
          confirmLabel={t('hoy.unmarkConfirm')}
          onConfirm={() => {
            setConfirming(false)
            save(false)
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
    {children(read, more)}
    </>
  )
}
