import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useReading } from '../hooks/useReading.js'
import { useReadRows } from '../hooks/useReadRows.js'
import { useResumePlace, useResumeScroll } from '../hooks/useResumePlace.js'
import { useSecondPlan } from '../hooks/useSecondPlan.js'
import { dayNumberFor, getMyGroups, getPlans } from '../lib/db.js'
import { activeMaterials, calendarEntryNumber, entryOfLabel, getMaterial, isCalendarMaterial, pausedMaterials, positionOf } from '../lib/materials.js'
import { planName } from '../lib/planLabels.js'
import { pausedPlans, secondPlanOf } from '../lib/secondPlan.js'
import { hidePlan, isPlanHidden, readHiddenPlans } from '../lib/pausedPlansHidden.js'
import { showNotice } from '../lib/notice.js'
import { swipeHintNeeded } from '../lib/swipeHint.js'
import { useLeaveReading } from '../hooks/useLeaveReading.js'
import BookCover from '../components/BookCover.jsx'
import PlanCover from '../components/PlanCover.jsx'
import PlanProgress from '../components/PlanProgress.jsx'
import ProgressLine from '../components/ProgressLine.jsx'
import RetryError from '../components/RetryError.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { BooksIcon, CalendarIcon, ChartIcon, CrossIcon } from '../components/icons.jsx'
import { ROWS } from '../components/rowStyles.js'
import { SkeletonRows } from '../components/Skeleton.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import SwipeRow from '../components/SwipeRow.jsx'

// Lecturas — lo que estás leyendo, con cuánto llevás, y lo que quedó a medias. Elegir va
// aparte: los planes (/planes), la Biblioteca y «Tu recorrido», cada uno en su página. Lo que
// se está leyendo se deja deslizando la fila: conserva su lugar y pasa a «Para retomar», de
// donde también se puede quitar.
function Tile({ icon: Glyph }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-inner bg-accent-tint text-accent-ink" aria-hidden="true">
      <Glyph size={22} />
    </span>
  )
}

export default function Lecturas() {
  const { user, profile } = useAuth()
  const { t, locale } = usePreferences()
  const r = useReading()
  const second = useSecondPlan()
  const location = useLocation()
  const [plans, setPlans] = useState(null)
  const [error, setError] = useState(false)

  function load() {
    setError(false)
    setPlans(null)
    getPlans()
      .then(setPlans)
      .catch(() => setError(true))
  }
  useEffect(() => {
    load()
  }, [])

  const activeId = profile?.active_plan_id ?? null
  const secondId = secondPlanOf(profile)
  // Los empezados y sin terminar. El plan de un grupo no está en pausa: se lee con el grupo
  // (hasta saber cuáles son, no se muestra ninguno).
  const readRows = useReadRows(user?.id)
  const [groups, setGroups] = useState(null)
  useEffect(() => {
    if (!user) return
    let on = true
    getMyGroups(user.id)
      .then((mine) => on && setGroups(mine.filter((g) => g.plan_id)))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [user])
  const paused = plans && readRows && groups ? pausedPlans(plans, readRows, [activeId, secondId, ...groups.map((g) => g.plan_id)]) : []
  // Lo que se lee con un grupo, mientras dure. Si es tu mismo plan, ya está en su fila.
  const withGroups = (groups ?? [])
    .map((g) => ({ g, plan: plans?.find((p) => p.id === g.plan_id) }))
    .filter(({ g, plan }) => plan && g.follow_plan && g.plan_start_date && ![activeId, secondId].includes(plan.id) && dayNumberFor(g.plan_start_date) <= plan.duration_days)
  // «Para retomar»: planes y libros juntos, lo último que se dejó primero.
  const [hidden, setHidden] = useState(() => readHiddenPlans(user?.id))
  const toResume = [
    ...paused.filter((p) => !isPlanHidden(hidden, p)).map((p) => ({ ...p, when: p.last })),
    ...(plans || error ? pausedMaterials(profile).map((m) => ({ book: getMaterial(m.slug), when: m.paused })) : []),
  ].sort((a, b) => b.when.localeCompare(a.when))
  const { leaveBook, leaveMainPlan, leaveSecondPlan, removeBook } = useLeaveReading()
  // Un plan se saca solo de esta lista, y en este teléfono: lo leído no se toca.
  async function removePlan({ plan, last }) {
    setHidden(hidePlan(user?.id, plan.id, last))
    showNotice(t('reading.removed', { name: planName(t, plan) }), async () => {
      setHidden(hidePlan(user?.id, plan.id, null))
      return true
    })
    return true
  }
  const [hint] = useState(swipeHintNeeded)

  // Los libros del estante sin terminar; los terminados quedan en la Biblioteca.
  const works = activeMaterials(profile)
    .map((m) => getMaterial(m.slug))
    .filter((m) => m && (isCalendarMaterial(m.slug) || (positionOf(profile, m.slug) ?? 1) <= m.total))

  const state = { from: { to: '/lecturas', label: t('nav.lecturas') } }
  const [resume, rememberPlace] = useResumePlace('lecturas')
  const keepPlace = () => rememberPlace()
  const settled = plans !== null && !r.loading
  useResumeScroll(resume?.y, settled)
  const bookPlace = (m) =>
    isCalendarMaterial(m.slug)
      ? t('materiales.onDay', { date: entryOfLabel(t, m.slug, calendarEntryNumber(), m.total, locale) })
      : entryOfLabel(t, m.slug, positionOf(profile, m.slug) ?? 1, m.total)
  const reading = r.hasPlan || secondId || works.length > 0 || withGroups.length > 0
  // Con varios días sin marcar, la fecha en que termina es a un día por vez (como en el plan).
  const behind = r.behind > 0 && !(r.displayDay != null && r.todayDay != null && r.displayDay > r.todayDay)

  // Los enlaces de cuando los planes se elegían en esta misma página.
  if (location.hash === '#elegir') return <Navigate to="/planes" state={location.state} replace />

  return (
    <div className="pt-2">
      <h1 className="text-screen font-bold tracking-tight text-ink">{t('nav.lecturas')}</h1>

      {reading && (
        <section className="mt-6">
          <SectionLabel className="mb-0">{t('library.readingNow')}</SectionLabel>
          {r.loading ? (
            <SkeletonRows count={2} twoLine />
          ) : (
            <>
              {r.hasPlan && !r.plan && <RetryError message={t('lecturas.planLoadError')} onRetry={r.reload} />}
              <div className={`${ROWS} desk-rows`}>
                {r.hasPlan && r.plan && (
                  <SwipeRow
                    key={r.plan.id}
                    label={t('reading.leave')}
                    about={planName(t, r.plan)}
                    onAction={() => leaveMainPlan(planName(t, r.plan), r.completedCount > 0 && !r.planFinished)}
                  >
                    <RoomRow
                      to={`/planes/${r.plan.id}`}
                      state={state}
                      onClick={keepPlace}
                      lead={<PlanCover plan={r.plan} mark className="w-[60px]" />}
                      title={planName(t, r.plan)}
                      sub={
                        r.planFinished ? t('hoy.planCompleted') : <PlanProgress read={r.completedCount} total={r.plan.duration_days} percent={r.percent} endsOn={r.endsOn} behind={behind} />
                      }
                    />
                  </SwipeRow>
                )}
                {secondId && (
                  <SwipeRow
                    key={secondId}
                    label={t('reading.leave')}
                    about={second ? planName(t, second.plan) : t('planes.yourSecond')}
                    onAction={() => leaveSecondPlan(second ? planName(t, second.plan) : t('planes.yourSecond'), Boolean(second?.read && !second.finished))}
                  >
                    <RoomRow
                      to={`/planes/${secondId}`}
                      state={state}
                      onClick={keepPlace}
                      lead={second ? <PlanCover plan={second.plan} mark className="w-[60px]" /> : null}
                      title={second ? planName(t, second.plan) : t('planes.yourSecond')}
                      sub={
                        second &&
                        (second.finished ? t('hoy.planCompleted') : <PlanProgress read={second.read} total={second.plan.duration_days} percent={second.percent} endsOn={second.endsOn} />)
                      }
                    />
                  </SwipeRow>
                )}
                {withGroups.map(({ g, plan }) => (
                  <RoomRow
                    key={`grupo-${g.id}`}
                    to={`/grupos/${g.id}`}
                    state={state}
                    onClick={keepPlace}
                    lead={<PlanCover plan={plan} mark className="w-[60px]" />}
                    title={planName(t, plan)}
                    sub={t('lecturas.withGroup', { group: g.name })}
                  />
                ))}
                {works.map((m) => (
                  <SwipeRow key={m.slug} label={t('reading.leave')} about={m.name} onAction={() => leaveBook(m.slug)}>
                    <RoomRow
                      to={`/materiales/${m.slug}`}
                      state={state}
                      onClick={keepPlace}
                      lead={<BookCover travelId={m.slug} slug={m.slug} size="mark" style={{ width: 60 }} />}
                      title={m.name}
                      sub={
                        <>
                          {bookPlace(m)}
                          {!isCalendarMaterial(m.slug) && <ProgressLine value={((positionOf(profile, m.slug) ?? 1) - 1) / m.total} />}
                        </>
                      }
                    />
                  </SwipeRow>
                ))}
              </div>
              {hint && (r.hasPlan || secondId || works.length > 0) && <p className="mt-2.5 text-meta text-ink-soft">{t('reading.swipeHint')}</p>}
            </>
          )}
        </section>
      )}

      {toResume.length > 0 && (
        <section className="mt-9">
          <SectionLabel className="mb-0">{t('planes.paused')}</SectionLabel>
          <div className={`${ROWS} desk-rows`}>
            {toResume.map((x) =>
              x.book ? (
                <SwipeRow key={x.book.slug} danger label={t('reading.remove')} about={x.book.name} onAction={() => removeBook(x.book.slug)}>
                  <RoomRow
                    to="/materiales"
                    state={{ ...state, preview: x.book.slug }}
                    onClick={keepPlace}
                    lead={<BookCover slug={x.book.slug} size="mark" style={{ width: 60 }} />}
                    title={x.book.name}
                    sub={bookPlace(x.book)}
                  />
                </SwipeRow>
              ) : (
                <SwipeRow key={x.plan.id} danger label={t('reading.remove')} about={planName(t, x.plan)} onAction={() => removePlan(x)}>
                  <RoomRow
                    to={`/planes/${x.plan.id}`}
                    state={state}
                    onClick={keepPlace}
                    lead={<PlanCover plan={x.plan} mark className="w-[60px]" />}
                    title={planName(t, x.plan)}
                    sub={t('progreso.planDays', { read: x.read, total: x.plan.duration_days })}
                  />
                </SwipeRow>
              )
            )}
          </div>
        </section>
      )}

      <section className="mt-9">
        <SectionLabel className="mb-0">{t('lecturas.explore')}</SectionLabel>
        <div className={`${ROWS} desk-rows`}>
          <RoomRow to="/planes" state={state} onClick={keepPlace} lead={<Tile icon={CalendarIcon} />} title={t('lecturas.choosePlan')} sub={t(reading ? 'lecturas.choosePlanHelp' : 'lecturas.noPlan')} />
          <RoomRow to="/materiales" state={state} onClick={keepPlace} lead={<Tile icon={BooksIcon} />} title={t('nav.materiales')} sub={t('lecturas.libraryHelp')} />
          <RoomRow to="/progreso" state={state} onClick={keepPlace} lead={<Tile icon={ChartIcon} />} title={t('nav.progreso')} sub={t('lecturas.journeyHelp')} />
          {String(locale).startsWith('es') && (
            <RoomRow to="/quien-es-jesus" state={state} onClick={keepPlace} lead={<Tile icon={CrossIcon} />} title={t('gospel.title')} sub={t('lecturas.gospelHelp')} />
          )}
        </div>
      </section>
    </div>
  )
}
