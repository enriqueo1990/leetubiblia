import { useCallback, useEffect, useRef, useState } from 'react'
import { usePreferences } from '../lib/preferences.jsx'
import { getPlans, todayLocalISO } from '../lib/db.js'
import { plansByDoor } from '../lib/planCatalog.js'
import SectionLabel from './SectionLabel.jsx'
import PlanCard from './PlanCard.jsx'
import { SkeletonCards } from './Skeleton.jsx'
import ResumeFromDay from './ResumeFromDay.jsx'
import RetryError from './RetryError.jsx'
import InlineError from './InlineError.jsx'

// Los tres primeros, cada uno por su motivo: quien llega sabe qué busca, no qué plan es.
const FIRST_PLANS = ['marcos', 'primeros-pasos', 'cronologico']

// Catálogo de planes con selección: destacados + "ver todos" (por puertas, como en
// Planes), día de reanudación debajo del plan elegido y CTA primario siempre a la
// vista: con trece planes, el botón al pie quedaba dos pantallas más abajo. Compartido entre la exploración SIN cuenta (bienvenida) y el
// paso 2 del onboarding ya con sesión — misma lista, mismo orden, solo cambia
// qué pasa al confirmar (onStart) y el pie que pone cada pantalla debajo.
// getPlans() lee reading_plans, que es legible sin sesión (RLS pública, 0002).
export default function PlanCatalog({
  onStart,
  startLabel,
  savingLabel,
  saving = false,
  errorMessage = null,
  initialSelected = null,
  initialResumeDay = null,
}) {
  const { t } = usePreferences()
  const [plans, setPlans] = useState(null)
  const [selected, setSelected] = useState(initialSelected)
  const [resumeDay, setResumeDay] = useState(initialResumeDay)
  const [showAll, setShowAll] = useState(false)
  // "Ya venía leyendo" casi nunca aplica a alguien nuevo: queda detrás de un link
  // para no empujar el botón fuera de la pantalla (se abre solo si ya hay día).
  const [resumeOpen, setResumeOpen] = useState(initialResumeDay != null)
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

  function pickPlan(id) {
    if (id === selected) return
    setSelected(id)
    if (all) setShowAll(true) // elegir un destacado no vuelve a cerrar la lista
    // Al cambiar de plan, reiniciar el "día en que voy" (la duración cambia).
    setResumeDay(null)
    setResumeOpen(false)
  }

  function planOption(p) {
    const active = p.id === selected
    return (
      <div key={p.id} ref={active ? selectedRef : undefined}>
        <PlanCard
          plan={p}
          mode="select"
          active={active}
          onSelect={() => pickPlan(p.id)}
          motive={all ? null : t(`onboarding.motive.${p.slug}`)}
        />
        {/* Junto al plan elegido: al pie de la lista completa no se encontraba. */}
        {active && resumeOpen && (
          <div className="mt-3">
            <ResumeFromDay
              durationDays={p.duration_days}
              day={resumeDay}
              onChange={setResumeDay}
              focusOnMount={initialResumeDay == null}
            />
          </div>
        )}
        {active && !resumeOpen && (
          <button
            type="button"
            onClick={() => {
              setResumeOpen(true)
              setResumeDay(1)
            }}
            className="text-action text-ink-soft"
          >
            {t('resume.alreadyReadingQ')}
          </button>
        )}
      </div>
    )
  }

  // scroll-mb: al llegar con Tab, lo enfocado no queda detrás de la barra fija.
  return (
    <>
      <div className="mt-6 flex-1 [&_button]:scroll-mb-28 [&_input]:scroll-mb-40">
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

      {/* Fijo abajo mientras se recorre la lista; al llegar al final queda en su lugar. */}
      <div className="sticky bottom-0 z-10 -mx-6 mt-2 border-t border-hairline bg-app px-6 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <InlineError message={errorMessage} className="mb-2" />
        <button
          type="button"
          disabled={!selectedPlan || saving}
          aria-busy={saving}
          className="btn btn-primary"
          onClick={() => selectedPlan && !saving && onStart(selectedPlan, resumeDay)}
        >
          {saving ? savingLabel : selectedPlan ? startLabel : t('onboarding.choosePlan.pickFirst')}
        </button>
      </div>
    </>
  )
}
