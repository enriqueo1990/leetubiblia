import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useReading } from '../hooks/useReading.js'
import { activeMaterials } from '../lib/materials.js'
import { hasSecondPlanSupport, secondPlanOf } from '../lib/secondPlan.js'
import { getPlan } from '../lib/db.js'
import { planName } from '../lib/planLabels.js'
import BackLink from '../components/BackLink.jsx'
import BookCover from '../components/BookCover.jsx'
import PlanCover from '../components/PlanCover.jsx'
import RetryError from '../components/RetryError.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { ROWS } from '../components/rowStyles.js'
import { SkeletonRows } from '../components/Skeleton.jsx'
import SectionLabel from '../components/SectionLabel.jsx'

// Lecturas — hub de segundo anillo colgado de Hoy. Reúne en un solo lugar todo
// lo que se LEE: el plan activo (y cambiarlo) y la Biblioteca. Las otras lecturas
// de hoy viven en Hoy, no se repiten acá. No es pestaña: el mapa primario sigue en 4 y
// Hoy sigue siendo la cara de la app; se llega acá tocando el plan en Hoy.
export default function Lecturas() {
  const { t } = usePreferences()
  const { profile } = useAuth()
  const r = useReading()
  const state = { from: { to: '/lecturas', label: t('nav.lecturas') } }
  const shelf = activeMaterials(profile)
  const duration = r.plan?.duration_days ?? null
  const secondId = secondPlanOf(profile)
  const [second, setSecond] = useState(null)
  useEffect(() => {
    if (!secondId) return
    let on = true
    getPlan(secondId)
      .then((p) => on && setSecond(p))
      .catch(() => {}) // la fila igual lleva al plan
    return () => {
      on = false
    }
  }, [secondId])

  return (
    <div className="pt-2">
      <BackLink to="/" label={t('nav.hoy')} />
      <h1 className="mt-3 text-screen font-bold text-ink">{t('nav.lecturas')}</h1>

      <section className="mt-7">
        <SectionLabel className="mb-0">{t('lecturas.section.plan')}</SectionLabel>
        {r.loading ? (
          <SkeletonRows count={2} twoLine />
        ) : r.hasPlan && r.plan ? (
          <div className={ROWS}>
            <RoomRow
              to={`/planes/${r.plan.id}`}
              state={state}
              lead={<PlanCover plan={r.plan} mark className="w-[60px]" />}
              title={planName(t, r.plan)}
              sub={
                r.planFinished
                  ? t('hoy.planCompleted')
                  : duration != null && r.displayDay != null
                    ? t('lecturas.planMeta', { day: r.displayDay, total: duration })
                    : null
              }
            />
            {secondId && (
              <RoomRow
                to={`/planes/${secondId}`}
                state={state}
                lead={second?.id === secondId ? <PlanCover plan={second} mark className="w-[60px]" /> : null}
                title={second?.id === secondId ? planName(t, second) : t('planes.yourSecond')}
                sub={t('lecturas.secondPlan')}
              />
            )}
            <RoomRow
              to="/planes"
              state={state}
              title={t(hasSecondPlanSupport(profile) && !secondId ? 'lecturas.changeOrAdd' : 'lecturas.changePlan')}
              tone="text-accent-ink"
            />
          </div>
        ) : r.hasPlan ? (
          <RetryError message={t('lecturas.planLoadError')} onRetry={r.reload} />
        ) : (
          <>
            <p className="mt-1 text-callout text-ink-soft">{t('lecturas.noPlan')}</p>
            <Link to="/planes" state={state} className="btn btn-start btn-primary mt-4">
              {t('lecturas.choosePlan')}
            </Link>
          </>
        )}
      </section>

      <section className="mt-9">
        <SectionLabel className="mb-0">{t('nav.materiales')}</SectionLabel>
        <div className={ROWS}>
          <RoomRow
            to="/materiales"
            state={state}
            lead={
              shelf.length > 0 && (
                <span aria-hidden="true" className="flex shrink-0 pr-3">
                  {shelf.slice(0, 2).map((m, i) => (
                    <BookCover key={m.slug} slug={m.slug} size="mark" style={{ width: 48, ...(i && { marginLeft: -28 }) }} />
                  ))}
                </span>
              )
            }
            title={t(shelf.length ? 'ajustes.lectura.library' : 'ajustes.lectura.libraryEmpty')}
            sub={shelf.length ? t('library.onShelf', { count: shelf.length }) : t('lecturas.materialsHelp')}
          />
        </div>
      </section>
    </div>
  )
}
