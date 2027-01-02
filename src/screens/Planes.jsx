import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useReading } from '../hooks/useReading.js'
import { useReadRows } from '../hooks/useReadRows.js'
import BackLink from '../components/BackLink.jsx'
import { getMyGroups, getPlans, todayLocalISO } from '../lib/db.js'
import { pausedPlans, secondPlanOf } from '../lib/secondPlan.js'
import { plansByDoor } from '../lib/planCatalog.js'
import { useSecondPlan } from '../hooks/useSecondPlan.js'
import PlanCard from '../components/PlanCard.jsx'
import FilterChips from '../components/FilterChips.jsx'
import RetryError from '../components/RetryError.jsx'
import { SkeletonCards } from '../components/Skeleton.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import { ROWS } from '../components/rowStyles.js'

// Planes: se elige por motivo («puertas»), no por duración. Arriba, los que ya leés;
// cada plan abre su detalle (/planes/:id), donde se activa. El filtro vive en la URL
// (?para=), así volver del detalle deja la lista como estaba.
export default function Planes() {
  const { user, profile } = useAuth()
  const { t } = usePreferences()
  const reading = useReading()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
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
  const activePlan = plans?.find((p) => p.id === activeId) ?? null
  const secondId = secondPlanOf(profile)
  const second = useSecondPlan()
  const secondPlan = plans?.find((p) => p.id === secondId) ?? null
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
  // Las puertas vacías no se muestran.
  const sections = plansByDoor(available, todayLocalISO())
  const wanted = params.get('para')
  const door = sections.some((s) => s.door === wanted) ? wanted : 'todos'
  const shown = door === 'todos' ? sections : sections.filter((s) => s.door === door)
  const filters = [{ key: 'todos', label: t('planes.all') }, ...sections.map((s) => ({ key: s.door, label: t(`planes.door.${s.door}`) }))]

  function pickDoor(key) {
    setParams(key === 'todos' ? {} : { para: key }, { replace: true, state: location.state })
  }

  const here = { to: `/planes${location.search}`, label: t('nav.planes'), back: location.state?.from }
  const planRow = (p, meta = null) => <PlanCard key={p.id} plan={p} to={`/planes/${p.id}`} state={{ from: here }} meta={meta} />
  const place = reading.planFinished
    ? t('hoy.planCompleted')
    : reading.displayDay != null && activePlan
      ? t('lecturas.planMeta', { day: reading.displayDay, total: activePlan.duration_days })
      : null
  const secondPlace = !second || !secondPlan
    ? null
    : second.finished
      ? t('hoy.planCompleted')
      : t('lecturas.planMeta', { day: second.day, total: secondPlan.duration_days })
  const Question = activeId ? 'h2' : 'h1'

  return (
    <div className="pt-2">
      <BackLink to="/" label={t('nav.hoy')} />
      {activeId && <h1 className="mt-3 text-screen font-bold text-ink">{t('nav.planes')}</h1>}

      {activePlan && (
        <section className="mt-5">
          <SectionLabel className="mb-0">{t('planes.yourPlan')}</SectionLabel>
          <div className={ROWS}>{planRow(activePlan, place)}</div>
        </section>
      )}
      {secondPlan && (
        <section className="mt-7">
          <SectionLabel className="mb-0">{t('planes.yourSecond')}</SectionLabel>
          <div className={ROWS}>{planRow(secondPlan, secondPlace)}</div>
        </section>
      )}

      {paused.length > 0 && (
        <section className="mt-7">
          <SectionLabel className="mb-0">{t('planes.paused')}</SectionLabel>
          <div className={ROWS}>
            {paused.map(({ plan, read }) => planRow(plan, t('progreso.planDays', { read, total: plan.duration_days })))}
          </div>
        </section>
      )}

      <Question className={`${activeId ? 'mt-10 text-detail' : 'mt-3 text-screen'} text-balance font-bold tracking-tight text-ink`}>
        {t(activeId ? 'planes.askMore' : 'planes.ask')}
      </Question>
      {plans === null && !error && <div className="mt-6"><SkeletonCards count={3} /></div>}
      {error && <RetryError message={t('planes.loadError')} onRetry={load} />}
      {plans && <FilterChips className="mt-4" options={filters} value={door} onChange={pickDoor} label={t('planes.filters')} />}
      {shown.map((section) => (
        <section key={section.door} className="mt-8">
          <SectionLabel className="mb-0">{t(`planes.door.${section.door}`)}</SectionLabel>
          <div className={ROWS}>{section.plans.map((p) => planRow(p))}</div>
        </section>
      ))}
    </div>
  )
}
