import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useReading } from '../hooks/useReading.js'
import { activeMaterials } from '../lib/materials.js'
import { secondPlanOf } from '../lib/secondPlan.js'
import { getPlan } from '../lib/db.js'
import { loadSecondReading } from '../lib/offlineReadings.js'
import { planName } from '../lib/planLabels.js'
import BackLink from '../components/BackLink.jsx'
import BookCover from '../components/BookCover.jsx'
import PlanCover from '../components/PlanCover.jsx'
import RetryError from '../components/RetryError.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { ROWS } from '../components/rowStyles.js'
import { SkeletonRows } from '../components/Skeleton.jsx'
import SectionLabel from '../components/SectionLabel.jsx'

const AddReadingSheet = lazy(() => import('../components/AddReadingSheet.jsx'))

// Lecturas — hub de segundo anillo colgado de Hoy. Reúne en un solo lugar todo
// lo que se LEE: el plan activo (y cambiarlo) y la Biblioteca. Las otras lecturas
// de hoy viven en Hoy, no se repiten acá. No es pestaña: el mapa primario sigue en 4 y
// Hoy sigue siendo la cara de la app; se llega acá tocando el plan en Hoy.
export default function Lecturas() {
  const { t } = usePreferences()
  const { user, profile } = useAuth()
  const r = useReading()
  const state = { from: { to: '/lecturas', label: t('nav.lecturas') } }
  const shelf = activeMaterials(profile)
  const duration = r.plan?.duration_days ?? null
  const secondId = secondPlanOf(profile)
  const [second, setSecond] = useState(null)
  // Con el segundo plan terminado, su lugar está libre: la hoja vuelve a ofrecer planes.
  const [finishedId, setFinishedId] = useState(null)
  const secondFinished = secondId != null && finishedId === secondId
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState('')
  useEffect(() => {
    if (!secondId) return
    let on = true
    getPlan(secondId)
      .then((p) => on && setSecond(p))
      .catch(() => {}) // la fila igual lleva al plan
    if (user) {
      loadSecondReading(user.id, secondId)
        .then(({ day }) => on && day == null && setFinishedId(secondId))
        .catch(() => {})
    }
    return () => {
      on = false
    }
  }, [secondId, user])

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
                sub={secondFinished ? t('hoy.planCompleted') : t('lecturas.secondPlan')}
              />
            )}
            <RoomRow onClick={() => setAdding(true)} title={t('addReading.title')} tone="text-accent-ink" />
            <RoomRow to="/planes" state={state} title={t('lecturas.changePlan')} tone="text-accent-ink" />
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
            sub={shelf.length ? t('library.readingCount', { count: shelf.length }) : t('lecturas.libraryHelp')}
          />
        </div>
      </section>

      <p role="status" className="sr-only">{added && t('addReading.added', { name: added })}</p>
      {adding && (
        <Suspense fallback={null}>
          <AddReadingSheet onClose={() => setAdding(false)} onAdded={setAdded} secondFinished={secondFinished} from={state.from} />
        </Suspense>
      )}
    </div>
  )
}
