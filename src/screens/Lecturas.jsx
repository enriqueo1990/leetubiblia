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
import RetryError from '../components/RetryError.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import { RowChevron } from '../components/icons.jsx'
import SectionLabel from '../components/SectionLabel.jsx'

// Lecturas — hub de segundo anillo colgado de Hoy. Reúne en un solo lugar todo
// lo que se LEE: el plan activo (y cambiarlo) y la Biblioteca. Las otras lecturas
// de hoy viven en Hoy, no se repiten acá. Antes Planes y
// Materiales colgaban de Ajustes, donde nadie busca "cambiar de plan": eso es
// contenido, no configuración. No es pestaña: el mapa primario sigue en 4 y Hoy
// sigue siendo la cara de la app; se llega acá tocando el plan en Hoy.

function Row({ to, state, title, detail, accent = false }) {
  return (
    <Link
      to={to}
      state={state}
      className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
    >
      <span
        className={`min-w-0 text-callout leading-snug${accent ? ' font-medium text-accent-ink' : ' text-ink'}`}
      >
        {title}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {detail && <span className="text-body text-ink-soft">{detail}</span>}
        <RowChevron />
      </span>
    </Link>
  )
}

export default function Lecturas() {
  const { t } = usePreferences()
  const { profile } = useAuth()
  const r = useReading()
  const from = { to: '/lecturas', label: t('nav.lecturas') }
  const materialsCount = activeMaterials(profile).length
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
      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('nav.lecturas')}</h1>

      {/* Orden: Tu plan → Biblioteca. Una sola columna también en desktop: dos columnas en
          ~620px truncaban los nombres de las filas. */}
      <div>
        <div>
          {/* ── Tu plan ───────────────────────────────────────────────── */}
          <SectionLabel className="mt-7">{t('lecturas.section.plan')}</SectionLabel>
          {r.loading ? (
            <SkeletonRows count={2} twoLine />
          ) : r.hasPlan && r.plan ? (
            <div className="card divide-y divide-hairline">
              <Link
                to={`/planes/${r.plan.id}`}
                state={{ from }}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-row font-semibold text-ink">
                    {planName(t, r.plan)}
                  </span>
                  <span className="mt-0.5 block text-label tabular-nums text-ink-soft">
                    {r.planFinished
                      ? `✓ ${t('hoy.planCompleted')}`
                      : duration != null && r.displayDay != null
                        ? t('lecturas.planMeta', {
                            day: r.displayDay,
                            total: duration,
                          })
                        : null}
                  </span>
                </span>
                <RowChevron />
              </Link>
              {secondId && (
                <Row
                  to={`/planes/${secondId}`}
                  state={{ from }}
                  title={second?.id === secondId ? planName(t, second) : t('planes.yourSecond')}
                  detail={t('lecturas.secondPlan')}
                />
              )}
              <Row
                to="/planes"
                state={{ from }}
                title={t(hasSecondPlanSupport(profile) && !secondId ? 'lecturas.changeOrAdd' : 'lecturas.changePlan')}
                accent
              />
            </div>
          ) : r.hasPlan ? (
            <RetryError message={t('lecturas.planLoadError')} onRetry={r.reload} />
          ) : (
            <div className="card px-4 py-4">
              <p className="text-body text-ink-soft">{t('lecturas.noPlan')}</p>
              <Link
                to="/planes"
                state={{ from }}
                className="btn btn-primary mt-3 inline-block px-8"
              >
                {t('lecturas.choosePlan')}
              </Link>
            </div>
          )}
        </div>

        <div>
          {/* ── Materiales ────────────────────────────────────────────── */}
          <SectionLabel className="mt-7">{t('nav.materiales')}</SectionLabel>
          <div className="card">
            <Row
              to="/materiales"
              state={{ from }}
              title={t('ajustes.lectura.library')}
              detail={
                materialsCount > 0
                  ? t('library.onShelf', { count: materialsCount })
                  : t('ajustes.ninguno')
              }
            />
          </div>
          <p className="mt-2 text-label text-ink-soft">{t('lecturas.materialsHelp')}</p>
        </div>
      </div>
    </div>
  )
}
