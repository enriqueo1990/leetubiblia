import { useCallback, useEffect, useRef, useState } from 'react'
import { usePreferences } from '../lib/preferences.jsx'
import { getPlans, todayLocalISO } from '../lib/db.js'
import { plansByDoor } from '../lib/planCatalog.js'
import SectionLabel from './SectionLabel.jsx'
import PlanCard from './PlanCard.jsx'
import { SkeletonCards } from './Skeleton.jsx'
import RetryError from './RetryError.jsx'
import InlineError from './InlineError.jsx'

// Los tres primeros, cada uno por su motivo: quien llega sabe qué busca, no qué plan es.
const FIRST_PLANS = ['marcos', 'primeros-pasos', 'cronologico']

// Catálogo de la bienvenida: destacados + "ver todos" (por puertas, como en Planes).
// Tocar un plan lo elige y avanza. Compartido entre la exploración SIN cuenta y el paso 2
// del onboarding ya con sesión — misma lista, mismo orden, solo cambia qué pasa al elegir
// (onStart). Quien ya venía leyendo ese plan corrige el día después, en el plan.
// getPlans() lee reading_plans, que es legible sin sesión (RLS pública, 0002).
//   initialSelected  el elegido antes: se marca al volver atrás
//   saving           se está activando: no se puede elegir otro
export default function PlanCatalog({ onStart, savingLabel, saving = false, errorMessage = null, initialSelected = null }) {
  const { t } = usePreferences()
  const [plans, setPlans] = useState(null)
  const [selected, setSelected] = useState(initialSelected)
  const [showAll, setShowAll] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const loadPlans = useCallback(() => {
    setLoadError(false)
    setPlans(null)
    getPlans()
      .then((p) => setPlans(p))
      .catch(() => setLoadError(true))
  }, [])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  const selectedPlan = plans?.find((p) => p.id === selected) ?? null
  const recommended = FIRST_PLANS.map((slug) => plans?.find((p) => p.slug === slug)).filter(Boolean)
  // Volver atrás con un plan de la lista completa la reabre: lo elegido se tiene que ver.
  const pickedFromAll = selectedPlan != null && !FIRST_PLANS.includes(selectedPlan.slug)
  const all = showAll || pickedFromAll || recommended.length < 3

  const selectedRef = useRef(null)
  useEffect(() => {
    if (plans && initialSelected != null) selectedRef.current?.scrollIntoView({ block: 'center' })
  }, [plans, initialSelected])

  function pick(plan) {
    if (saving) return
    setSelected(plan.id)
    if (all) setShowAll(true)
    onStart(plan)
  }

  function planOption(p) {
    const active = p.id === selected
    return (
      <div key={p.id} ref={active ? selectedRef : undefined}>
        <PlanCard
          plan={p}
          mode="go"
          active={active}
          disabled={saving}
          onSelect={() => pick(p)}
          motive={all ? null : t(`onboarding.motive.${p.slug}`)}
        />
      </div>
    )
  }

  return (
    <>
      <div className="mt-6 flex-1">
        {loadError && <RetryError message={t('planes.loadError')} onRetry={loadPlans} />}
        {!loadError && plans === null && <SkeletonCards count={3} />}

        {plans && all && (
          <div className="space-y-7">
            {plansByDoor(plans, todayLocalISO()).map((g) => (
              <section key={g.door}>
                <SectionLabel>{t(`planes.door.${g.door}`)}</SectionLabel>
                <div className="space-y-3">{g.plans.map(planOption)}</div>
              </section>
            ))}
          </div>
        )}
        {plans && !all && (
          <div className="space-y-3">
            {recommended.map(planOption)}
            <button type="button" onClick={() => setShowAll(true)} className="text-action text-accent-ink">
              {t('onboarding.choosePlan.showAll')}
            </button>
          </div>
        )}
      </div>

      {/* Guardando o si falló: fijo abajo, para verlo desde cualquier parte de la lista. */}
      {(saving || errorMessage) && (
        <div className="sticky bottom-0 z-10 -mx-6 mt-2 border-t border-hairline bg-app px-6 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          {saving ? <p role="status" className="text-center text-callout text-ink-soft">{savingLabel}</p> : <InlineError message={errorMessage} />}
        </div>
      )}
    </>
  )
}
