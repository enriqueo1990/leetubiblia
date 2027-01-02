import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useReadRows } from '../hooks/useReadRows.js'
import { useResumePlace, useResumeScroll } from '../hooks/useResumePlace.js'
import { getPlans, todayLocalISO } from '../lib/db.js'
import { plansByDoor } from '../lib/planCatalog.js'
import { pausedPlans, secondPlanOf } from '../lib/secondPlan.js'
import { groupsInReading } from '../lib/groupReadings.js'
import { useGroupPlans } from '../hooks/useGroupPlans.js'
import BackLink from '../components/BackLink.jsx'
import PlanCard from '../components/PlanCard.jsx'
import RetryError from '../components/RetryError.jsx'
import { ROWS } from '../components/rowStyles.js'
import SectionLabel from '../components/SectionLabel.jsx'
import { SkeletonCards } from '../components/Skeleton.jsx'

// Elegir un plan: todos, por motivo («puertas»). Cada uno abre su detalle (/planes/:id),
// donde se empieza. Los que ya se están leyendo no aparecen: están en Lecturas. Uno a medias
// sí, con cuánto lleva leído.
export default function Planes() {
  const { user, profile } = useAuth()
  const { t } = usePreferences()
  const location = useLocation()
  const [plans, setPlans] = useState(null)
  const [error, setError] = useState(false)
  const readRows = useReadRows(user?.id)
  const [resume, rememberPlace] = useResumePlace('planes')
  useResumeScroll(resume?.y, plans !== null)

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

  const reading = [profile?.active_plan_id, secondPlanOf(profile)]
  const available = plans?.filter((p) => !reading.includes(p.id)) ?? []
  const begun = plans && readRows ? pausedPlans(plans, readRows, reading) : []
  const withGroup = groupsInReading(useGroupPlans(user?.id), plans)
  const state = { from: { to: '/planes', label: t('lecturas.plans'), back: location.state?.from } }

  return (
    <div className="pt-2">
      <BackLink to="/lecturas" label={t('nav.lecturas')} />
      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('lecturas.choosePlan')}</h1>
      {plans === null && !error && <div className="mt-6"><SkeletonCards count={4} /></div>}
      {error && <RetryError message={t('planes.loadError')} onRetry={load} />}
      {plansByDoor(available, todayLocalISO()).map((section) => (
        <section key={section.door} className="mt-8">
          <SectionLabel className="mb-0">{t(`planes.door.${section.door}`)}</SectionLabel>
          <div className={`${ROWS} desk-rows`}>
            {section.plans.map((plan) => {
              const paused = begun.find((x) => x.plan.id === plan.id)
              const group = withGroup.find((x) => x.plan.id === plan.id)?.g
              return (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  to={`/planes/${plan.id}`}
                  state={state}
                  onSelect={() => rememberPlace()}
                  meta={group ? t('planes.withGroup', { group: group.name }) : paused ? t('progreso.planDays', { read: paused.read, total: plan.duration_days }) : null}
                />
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
