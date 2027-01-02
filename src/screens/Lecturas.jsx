import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useReading } from '../hooks/useReading.js'
import { useReadRows } from '../hooks/useReadRows.js'
import { useResumePlace, useResumeScroll } from '../hooks/useResumePlace.js'
import { useSecondPlan } from '../hooks/useSecondPlan.js'
import { getMyGroups, getPlans, todayLocalISO } from '../lib/db.js'
import { activeMaterials, calendarEntryNumber, entryOfLabel, getMaterial, isCalendarMaterial, positionOf } from '../lib/materials.js'
import { suggestedMaterials } from '../lib/libraryOffer.js'
import { plansByDoor, shortlist } from '../lib/planCatalog.js'
import { planName } from '../lib/planLabels.js'
import { pausedPlans, secondPlanOf } from '../lib/secondPlan.js'
import BackLink from '../components/BackLink.jsx'
import BookCover from '../components/BookCover.jsx'
import PlanCard from '../components/PlanCard.jsx'
import PlanCover from '../components/PlanCover.jsx'
import RetryError from '../components/RetryError.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { ROWS } from '../components/rowStyles.js'
import { SkeletonCards, SkeletonRows } from '../components/Skeleton.jsx'
import SectionLabel from '../components/SectionLabel.jsx'

// Lecturas — todo lo que se lee, en una página corta: lo que estás leyendo ahora, lo que
// quedó a medias, la Biblioteca (sus portadas) y unos pocos planes. La lista entera, por
// motivo («puertas»), se abre a pedido. Cada plan abre su detalle (/planes/:id), donde se
// activa. Se llega desde Hoy (no es pestaña); quien viene a elegir plan (`#elegir`) cae en
// esa parte, con todos a la vista.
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
  const [groupPlanIds, setGroupPlanIds] = useState(null)
  useEffect(() => {
    if (!user) return
    let on = true
    getMyGroups(user.id)
      .then((groups) => on && setGroupPlanIds(groups.map((g) => g.plan_id).filter(Boolean)))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [user])
  const paused = plans && readRows && groupPlanIds ? pausedPlans(plans, readRows, [activeId, secondId, ...groupPlanIds]) : []
  const available = plans?.filter((p) => p.id !== activeId && p.id !== secondId && !paused.some((x) => x.plan.id === p.id)) ?? []
  const short = shortlist(available, todayLocalISO())

  // Los libros del estante sin terminar; los terminados quedan en la Biblioteca.
  const works = activeMaterials(profile)
    .map((m) => getMaterial(m.slug))
    .filter((m) => m && (isCalendarMaterial(m.slug) || (positionOf(profile, m.slug) ?? 1) <= m.total))

  const here = { to: '/lecturas', label: t('nav.lecturas'), back: location.state?.from }
  const state = { from: here }
  const [resume, rememberPlace] = useResumePlace('lecturas')
  const [all, setAll] = useState(resume?.all ?? location.hash === '#elegir')
  const keepPlace = () => rememberPlace({ all })
  const settled = plans !== null && !r.loading
  useResumeScroll(resume?.y, settled)
  // Venir a elegir un plan: una vez que está la lista, a la vista. Si se vuelve de un plan,
  // gana el lugar donde se había quedado.
  const chooseRef = useRef(null)
  const jumped = useRef(false)
  const jump = location.hash === '#elegir' && resume?.y == null
  useEffect(() => {
    if (!jump || !settled || jumped.current) return
    jumped.current = true
    chooseRef.current?.scrollIntoView({ block: 'start' })
  }, [jump, settled])

  const planRow = (plan, meta) => (
    <PlanCard key={plan.id} plan={plan} to={`/planes/${plan.id}`} state={state} onSelect={keepPlace} meta={meta} />
  )
  const place = (finished, day, total) => (finished ? t('hoy.planCompleted') : day != null && total ? t('lecturas.planMeta', { day, total }) : null)
  const reading = r.hasPlan || secondId || works.length > 0

  return (
    <div className="pt-2">
      <BackLink to="/" label={t('nav.hoy')} />
      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('nav.lecturas')}</h1>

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
                  <RoomRow
                    to={`/planes/${r.plan.id}`}
                    state={state}
                    onClick={keepPlace}
                    lead={<PlanCover plan={r.plan} mark className="w-[60px]" />}
                    title={planName(t, r.plan)}
                    sub={place(r.planFinished, r.displayDay, r.plan.duration_days)}
                  />
                )}
                {secondId && (
                  <RoomRow
                    to={`/planes/${secondId}`}
                    state={state}
                    onClick={keepPlace}
                    lead={second ? <PlanCover plan={second.plan} mark className="w-[60px]" /> : null}
                    title={second ? planName(t, second.plan) : t('planes.yourSecond')}
                    sub={second && place(second.finished, second.day, second.plan.duration_days)}
                  />
                )}
                {works.map((m) => (
                  <RoomRow
                    key={m.slug}
                    to={`/materiales/${m.slug}`}
                    state={state}
                    onClick={keepPlace}
                    lead={<BookCover travelId={m.slug} slug={m.slug} size="mark" style={{ width: 60 }} />}
                    title={m.name}
                    sub={
                      isCalendarMaterial(m.slug)
                        ? t('materiales.onDay', { date: entryOfLabel(t, m.slug, calendarEntryNumber(), m.total, locale) })
                        : entryOfLabel(t, m.slug, positionOf(profile, m.slug) ?? 1, m.total)
                    }
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {paused.length > 0 && (
        <section className="mt-9">
          <SectionLabel className="mb-0">{t('planes.paused')}</SectionLabel>
          <div className={`${ROWS} desk-rows`}>
            {paused.map(({ plan, read }) => planRow(plan, t('progreso.planDays', { read, total: plan.duration_days })))}
          </div>
        </section>
      )}

      <section className="mt-9" aria-labelledby="biblioteca">
        <SectionLabel
          id="biblioteca"
          className="mb-0"
          action={
            <Link to="/materiales" state={state} onClick={keepPlace} className="-my-3 flex min-h-11 items-center pl-3 text-callout font-semibold text-accent-ink">
              {t('lecturas.libraryAll')}
            </Link>
          }
        >
          {t('nav.materiales')}
        </SectionLabel>
        <p className="mt-0.5 text-body leading-snug text-ink-soft">{t('lecturas.libraryHelp')}</p>
        <div className="scroll-row -mb-4 snap-x gap-3 pb-5 pt-3 min-[1240px]:grid min-[1240px]:grid-cols-8">
          {suggestedMaterials(profile, 8).map((slug) => (
            <Link
              key={slug}
              to="/materiales"
              state={{ ...state, preview: slug }}
              onClick={keepPlace}
              aria-label={getMaterial(slug).name}
              className="w-[104px] shrink-0 snap-start transition-transform active:scale-[0.98] lg:max-[1239px]:[&:nth-child(n+6)]:hidden min-[1240px]:w-auto"
            >
              <BookCover slug={slug} size="sm" />
            </Link>
          ))}
        </div>
      </section>

      <section ref={chooseRef} className="mt-11 scroll-mt-4">
        <SectionLabel className="mb-0">{t(activeId ? 'planes.askMore' : 'planes.ask')}</SectionLabel>
        {plans === null && !error && <div className="mt-6"><SkeletonCards count={3} /></div>}
        {error && <RetryError message={t('planes.loadError')} onRetry={load} />}
        {plans && !all && (
          <>
            <div className={`${ROWS} desk-rows mt-2`}>{short.map((p) => planRow(p, null))}</div>
            {available.length > short.length && (
              <button type="button" onClick={() => setAll(true)} className="mt-1 flex min-h-11 items-center text-callout font-semibold text-accent-ink">
                {t('lecturas.allPlans', { count: available.length })}
              </button>
            )}
          </>
        )}
        {all && plansByDoor(available, todayLocalISO()).map((section) => (
          <section key={section.door} className="mt-8">
            <SectionLabel className="mb-0">{t(`planes.door.${section.door}`)}</SectionLabel>
            <div className={`${ROWS} desk-rows`}>{section.plans.map((p) => planRow(p, null))}</div>
          </section>
        ))}
      </section>
    </div>
  )
}
