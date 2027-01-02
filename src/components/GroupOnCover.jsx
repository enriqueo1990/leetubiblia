import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useMorph } from '../lib/motion.js'
import { useTodayExtras } from '../lib/todayExtras.js'
import { splitFeaturedGroup } from '../lib/todayExtrasRows.js'
import { followGroupPlan, getGroupReadingDay, getMyGroups, todayLocalISO } from '../lib/db.js'
import { isOnline } from '../lib/offline.js'
import { saveDayRead } from '../lib/offlineReadings.js'
import { cycleOf } from '../lib/planCycle.js'
import { planName } from '../lib/planLabels.js'
import { ribbonPlaces } from '../lib/biblePlace.js'
import { passageSummary } from '../lib/passageGroups.js'
import { knownPending, pendingOf, rememberPending } from '../lib/pendingToday.js'
import { useClosedDays } from '../hooks/useClosedDays.js'
import { useDayNote } from '../hooks/useDayNote.js'
import { usePlanDayRefs } from '../hooks/usePlanDayRefs.js'
import { useReadRows } from '../hooks/useReadRows.js'
import { GearIcon, HeartIcon, PeopleIcon, PlusIcon, RefreshIcon, RowChevron } from './icons.jsx'
import { ClosedCover, KeepGoing, NoteQuestion, NoteSpot, WeekSoFar } from './DayClosed.jsx'
import TodayCard from './TodayCard.jsx'
import { SkeletonHoy } from './Skeleton.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import InlineError from './InlineError.jsx'
import PassageList from './PassageList.jsx'
import RetryError from './RetryError.jsx'
import { ClosedExtras, TodayExtrasList } from './TodayExtras.jsx'
import TodayExtraRows from './TodayExtraRows.jsx'

const ReflectionSheet = lazy(() => import('./ReflectionSheet.jsx'))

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
    if (!extras.groupsFailed || extras.rows.length > 0) {
      return <NotFollowing greeting={greeting} empty={empty} extras={extras} />
    }
    return (
      <div className="pt-2">
        <h1 className="sr-only">{t('nav.hoy')}</h1>
        <RetryError message={t('hoy.readingsLoadError')} onRetry={extras.retry} />
      </div>
    )
  }

  const addPlan = (
    <Link to="/lecturas#elegir" className="mt-6 flex min-h-11 w-fit items-center text-meta font-semibold text-accent-ink">
      {t('hoy.addPersonalPlan')} ›
    </Link>
  )
  return (
    <div className="content-in relative isolate flex min-h-[calc(100dvh-120px)] flex-col pt-2 lg:min-h-0">
      <h1 className="sr-only">{t('nav.hoy')}</h1>
      <Head greeting={greeting} className="on-cover-top" />
      <GroupCover key={`${featured.groupId}:${featured.day}`} reading={featured} name={name} pending={pendingOf(extras, rest)}>
        {(read, week, more) =>
          read ? (
            <ClosedExtras extras={{ ...extras, rows: rest }} middle={week}>
              {({ doneRows, onAdd }) => (
                <KeepGoing userId={user?.id}>
                  {more({ key: 'add', icon: <PlusIcon size={18} />, title: t('addReading.title'), onClick: onAdd })}
                  {doneRows.length > 0 && (
                    <div className="mt-6">
                      <h3 className="day-title min-h-11">{t('hoy.readTodayToo')}</h3>
                      <div className="day-list"><TodayExtraRows rows={doneRows} /></div>
                    </div>
                  )}
                  {addPlan}
                </KeepGoing>
              )}
            </ClosedExtras>
          ) : (
            <TodayExtrasList extras={{ ...extras, rows: rest }} />
          )
        }
      </GroupCover>
    </div>
  )
}

function Head({ greeting, className = '' }) {
  const { t } = usePreferences()
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <p className="min-w-0 truncate text-meta font-medium text-ink-soft">{greeting}</p>
      <Link
        to="/ajustes"
        aria-label={t('nav.ajustes')}
        className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft transition-colors hover:text-accent-ink lg:hidden"
      >
        <GearIcon size={19} />
      </Link>
    </div>
  )
}

// Está en un grupo que lee, pero no se sumó a la lectura: se le ofrece acá mismo, en vez
// de decirle que se una a un grupo. Las lecturas que eligió de la Biblioteca se ven
// siempre; `empty`, solo si no hay nada para leer.
function NotFollowing({ greeting, empty, extras }) {
  const { t, locale } = usePreferences()
  const { user } = useAuth()
  const [reading, setReading] = useState(undefined) // undefined = buscando
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!user) return
    let on = true
    getMyGroups(user.id)
      .then((groups) => Promise.all(groups.filter((g) => g.plan_id).map((g) => getGroupReadingDay(g.id, user.id, g).catch(() => null))))
      .then((days) => on && setReading(days.find((d) => d && !d.finished && d.refs.length) ?? null))
      .catch(() => on && setReading(null))
    return () => {
      on = false
    }
  }, [user])

  async function follow() {
    setSaving(true)
    setFailed(false)
    try {
      await followGroupPlan(reading.groupId, true)
      extras.retry()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  if (reading === undefined) return <SkeletonHoy />
  const hasRows = extras.rows.length > 0 || extras.error
  return (
    <div className="content-in pt-2">
      <h1 className="sr-only">{t('nav.hoy')}</h1>
      <Head greeting={greeting} />
      {reading ? (
        <section className="mt-10">
          <p className="text-callout text-ink-soft">{t('hoy.groupReads', { group: reading.groupName })}</p>
          <h2 className="mt-1 text-balance text-screen font-bold text-ink">{passageSummary(reading.refs, locale)}</h2>
          <button type="button" onClick={follow} disabled={saving} aria-busy={saving} className="btn btn-primary mt-6 min-h-[52px]">
            {t('groupDetail.readWithGroup')}
          </button>
          <InlineError message={failed && t('common.saveError')} className="mt-3" />
          <Link to="/lecturas#elegir" className="text-action mt-2 text-accent-ink">
            {t('hoy.empty.cta')}
          </Link>
        </section>
      ) : (
        !hasRows && empty
      )}
      {hasRows && <TodayExtrasList extras={extras} title={reading ? undefined : t('hoy.toRead')} />}
      {hasRows && !reading && (
        <Link to="/lecturas#elegir" className="mt-6 flex min-h-11 w-fit items-center text-meta font-semibold text-accent-ink">
          {t('hoy.addPersonalPlan')} ›
        </Link>
      )}
    </div>
  )
}

// `children(read, week, more)`: lo que va debajo de la tapa; `week` es tu semana y `more(fila)`,
// las filas de «seguir un rato» con una más al final. `pending`: cuántas otras lecturas
// quedan; null mientras no se sabe.
function GroupCover({ reading, name, pending, children }) {
  const navigate = useNavigate()
  const { t, locale, bibleProvider } = usePreferences()
  const { user, profile } = useAuth()
  const [read, setRead] = useState(reading.read)
  const [morphing, morph] = useMorph()
  const vt = (n) => (morphing ? { viewTransitionName: n } : undefined)
  const [justMarked, setJustMarked] = useState(false)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // Lo último que se supo, mientras cargan las otras. También al marcar: guardar una lectura
  // borra ese dato (offlineReadings.js), y esta no cuenta entre las que quedan.
  const [known] = useState(() => knownPending(user?.id, profile))
  useEffect(() => {
    if (pending !== null) rememberPending(user?.id, profile, pending)
  }, [pending, read, user?.id, profile])
  const { refs, groupId, groupName, day, planId, planStartDate } = reading
  const dayLabel = t('planes.dayN', { n: day }).replace(/ /g, '\u00a0')
  const from = { to: '/', label: t('nav.hoy') }
  const nextRefs = usePlanDayRefs(user?.id, planId, day + 1, 'group')

  // La nota, como con el plan propio: recién marcado se pregunta; después queda su lugar.
  const [ask, setAsk] = useState(null)
  const [noteOpen, setNoteOpen] = useState(false)
  const { key: noteKey, note, editable, save: saveDayNote, remove } = useDayNote({
    userId: user?.id,
    planId,
    day,
    cycle: cycleOf(profile),
    on: read && !!profile?.reflections_enabled,
  })
  const canWrite = noteKey != null && !note
  const asking = canWrite && ask != null

  // Tu semana: todo lo leído, con la marca de esta lectura siempre al día.
  const rows = useReadRows(user?.id)
  const closedDays = useClosedDays(user?.id)
  const isThis = (r) => r.plan_id === planId && r.day_number === day
  const readDates = rows && new Set(rows.filter((r) => !isThis(r)).map((r) => r.completed_on))
  if (readDates && read) readDates.add((!justMarked && rows.find(isThis)?.completed_on) || todayLocalISO())

  // Se ve al instante; si no se guardó, vuelve atrás y se avisa.
  async function save(next) {
    if (saving || !user) return
    morph(() => {
      setSaving(true)
      setFailed(false)
      setRead(next)
      setJustMarked(next)
      setAsk(next ? 'mark' : null)
      setOpen(false)
    })
    try {
      await saveDayRead(user.id, planId, day, next, planStartDate)
    } catch {
      setRead(!next)
      setJustMarked(false)
      setAsk(null)
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const passages = (
    <PassageList hero titleTransitionName={morphing ? 'today-title' : undefined} refs={refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
  )

  const more = (extra) => (
    <>
      <TodayCard
        rows={[
          { key: 'pray', icon: <HeartIcon size={18} />, title: t('hoy.more.pray'), sub: t('hoy.more.prayText'), onClick: () => navigate('/orar', { state: { from: '/' } }) },
          { key: 'group', icon: <PeopleIcon size={18} />, title: t('hoy.openGroup'), sub: `${groupName} · ${dayLabel}`, onClick: () => navigate(`/grupos/${groupId}`, { state: { from } }) },
          { key: 'reopen', icon: <RefreshIcon size={18} />, title: t('hoy.more.reopen'), sub: passageSummary(refs, locale), expanded: open, onClick: () => setOpen((o) => !o) },
          extra,
        ]}
      />
      {open && (
        <div className="unfold">
          <PassageList refs={refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
        </div>
      )}
    </>
  )

  return (
    <div className="today-split flex flex-col">
    <div className={`on-cover relative mb-5 mt-3 pb-11 lg:mt-5 lg:px-7 lg:pb-12 lg:pt-6 ${read && justMarked ? 'check-draw-now' : ''}`} style={vt('today-reading')}>
      <p role="status" className="sr-only">{read && justMarked ? t('hoy.markedNote') : ''}</p>
      <div aria-hidden="true" className={`today-cover ${read ? 'marked' : ''}`} style={vt('today-cover')}>
        <div className="today-top" />
        <div className="today-pages">
          {ribbonPlaces(refs).map((at, i) => (
            <span key={i} className="today-ribbon" style={{ left: `calc(20px + (100% - 58px) * ${at})` }} />
          ))}
        </div>
      </div>
      {read ? (
        <ClosedCover
          asking={asking}
          pending={pending ?? known}
          label={t('hoy.close.today')}
          passage={passageSummary(refs, locale)}
          tomorrow={nextRefs ? passageSummary(nextRefs, locale) : null}
          name={name}
          onUndo={() => (justMarked ? save(false) : setConfirming(true))}
          draw={justMarked}
          names={morphing}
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
    <div className="flex flex-col" style={vt('today-rest')}>
    {!isOnline() && !asking && <p role="status" className="-mb-4 mt-8 text-label text-ink-soft">{t('hoy.offline.fresh')}</p>}
    {asking ? (
      <div className="mt-12">
        <NoteQuestion
          draftKey={noteKey}
          offline={!isOnline()}
          autoFocus={ask === 'write'}
          onSave={async (body) => {
            await saveDayNote(body)
            morph(() => setAsk(null))
          }}
          onSkip={() => morph(() => setAsk(null))}
        />
      </div>
    ) : read ? (
      <div className="mt-12">
        <NoteSpot note={note} canWrite={canWrite} onOpen={() => setNoteOpen(true)} onWrite={() => setAsk('write')} />
        {children(read, readDates && <WeekSoFar readDates={readDates} total={readDates.size + closedDays} fresh={justMarked} />, more)}
      </div>
    ) : (
      <>
        {/* Cómo se usa: la misma ayuda que con plan propio, para quien llegó invitado. */}
        {rows?.length === 0 && closedDays === 0 && (
          <p className="mt-4 text-body leading-relaxed text-ink-soft">{t('hoy.firstDayHint')}</p>
        )}
        {children(read)}
      </>
    )}
    <Suspense fallback={null}>
      {noteOpen && (
        <ReflectionSheet
          planName={reading.plan ? planName(t, reading.plan) : groupName}
          dayNumber={day}
          initialBody={note?.body ?? ''}
          editable={editable}
          shareData={null}
          onClose={() => setNoteOpen(false)}
          onSave={saveDayNote}
          onDelete={remove}
        />
      )}
    </Suspense>
    </div>
    </div>
  )
}
