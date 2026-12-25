import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useReading } from '../hooks/useReading.js'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtISODate } from '../i18n/dates.js'
import { todayLocalISO, addDaysISO, countReflections, getCompletedPlans, getYearStats, longestStreak } from '../lib/db.js'
import Segmented from '../components/Segmented.jsx'
import Diario from './Diario.jsx'
import EmptyState from '../components/EmptyState.jsx'
import InlineError from '../components/InlineError.jsx'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'
import { planName } from '../lib/planLabels.js'
import { SkeletonCards } from '../components/Skeleton.jsx'
import CountTick from '../components/CountTick.jsx'
import StatTile from '../components/StatTile.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import { useTimedNotice, useContentIn } from '../lib/motion.js'

// Progreso — sub-vista de Hoy (documento maestro §5.2, README pantalla 2).
// Una sola historia (2026-12-23, absorbió «Tu recorrido»): lo caminado en total, el
// plan, el calendario y los planes terminados.
// Avance del plan y CALENDARIO DE CONSTANCIA de las últimas 5 semanas: cada cuadrado se
// pinta si ESE día del calendario marcaste alguna lectura (completed_on). Misma
// base que la racha, así la grilla y el número coinciden siempre (antes la grilla
// pintaba "el día del plan agendado para esa fecha", que divergía de la racha).
// Solo lectura: para corregir el día se usa Ajustes › "¿en qué día vas?" o Hoy.

function weekdayMonFirst(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7 // 0 = lunes
}

// 35 celdas: desde el lunes de hace 4 semanas hasta el domingo de esta semana.
function buildGrid(todayISO) {
  const mondayThisWeek = addDaysISO(todayISO, -weekdayMonFirst(todayISO))
  const start = addDaysISO(mondayThisWeek, -28)
  return Array.from({ length: 35 }, (_, i) => addDaysISO(start, i))
}

export default function Progreso() {
  const r = useReading()
  const { user, profile } = useAuth()
  const { t, locale } = usePreferences()
  const reflectionsEnabled = !!profile?.reflections_enabled
  const [searchParams, setSearchParams] = useSearchParams()
  const [seg, setSeg] = useState(searchParams.get('vista') === 'camino' ? 'camino' : 'progreso')
  // El segmento vive también en la URL (/progreso?vista=camino): al recargar o volver
  // de otra pestaña, quien usa el diario cae directo en «Mi camino».
  function changeSeg(key) {
    setSeg(key)
    setSearchParams(key === 'camino' ? { vista: 'camino' } : {}, { replace: true })
  }
  // Si apagó el diario pero ya escribió notas, "Mi camino" sigue a mano: esconderlo
  // dejaba esas notas inalcanzables dentro de la app.
  const [hasNotes, setHasNotes] = useState(false)
  useEffect(() => {
    if (reflectionsEnabled || !user) return
    let on = true
    countReflections(user.id).then((n) => on && setHasNotes(n > 0))
    return () => {
      on = false
    }
  }, [reflectionsEnabled, user])
  // Lo acumulado en todos los planes. null = cargando · false = no se pudo traer
  // (se muestra lo que ya se sabe del teléfono).
  const statsKey = user ? `stats:${user.id}` : null
  const [stats, setStats] = useState(() => (statsKey ? readCache(statsKey) ?? null : null))
  const loadStats = useCallback(() => {
    if (!user) return
    const since = cacheEpoch()
    Promise.all([getYearStats(user.id), getCompletedPlans(user.id)])
      .then(([s, plans]) => {
        const next = { ...s, plans }
        writeCache(statsKey, next, since)
        setStats(next)
      })
      .catch(() => setStats((prev) => prev || false))
  }, [user, statsKey])
  useEffect(() => {
    loadStats()
  }, [loadStats])
  const showCamino = reflectionsEnabled || hasNotes
  // Confirmación de reprogramar visible unos segundos aunque el aviso de atraso
  // desaparezca (con éxito el atraso baja a 0 en el mismo render).
  // Entra con moment-in y se desvanece antes de irse (useTimedNotice).
  const reprogramadoNotice = useTimedNotice(r.reprogramado && !r.loading, 4000)
  // Las cifras aparecen en lugar del esqueleto (si vinieron del snapshot, quietas).
  const contentIn = useContentIn(!r.loading)
  // Misma regla que Hoy: si estás leyendo adelantado, "te atrasaste" contradice.
  const anchoredAhead = r.displayDay != null && r.todayDay != null && r.displayDay > r.todayDay
  const showBehindNote = r.behind > 0 && !anchoredAhead
  const todayISO = todayLocalISO()
  const grid = buildGrid(todayISO)
  const duration = r.plan?.duration_days ?? 0
  // Para el resumen accesible del calendario (lectores de pantalla).
  const readLast35 = grid.filter((iso) => iso <= todayISO && r.readDates.has(iso)).length
  const daysLast35 = grid.filter((iso) => iso <= todayISO).length
  // El total sigue en vivo a las marcas de esta sesión; sin plan activo no hay
  // fechas en el teléfono y vale lo que dijo el servidor.
  const totalDays = r.readDates.size > 0 ? r.readDates.size + (stats?.closedDays ?? 0) : stats?.totalDaysRead ?? 0
  const bestStreak = Math.max(longestStreak(r.readDates), stats?.longestStreak ?? 0)
  const finishedPlans = stats?.plans ?? []
  const sideStats = [
    // Con plan, la mejor racha va en el calendario, junto a la actual; sin plan no
    // hay calendario y se queda acá.
    !r.hasPlan && bestStreak > 0 && [bestStreak, t('hoy.maxStreak', { count: bestStreak })],
    stats?.plansCompleted > 0 && [stats.plansCompleted, t('recorrido.plansCompleted', { count: stats.plansCompleted })],
    stats?.prayersAnswered > 0 && [stats.prayersAnswered, t('recorrido.prayersAnswered', { count: stats.prayersAnswered })],
  ].filter(Boolean)

  const PROG_VIEWS = [
    { key: 'progreso', label: t('progreso.view.progreso') },
    { key: 'camino', label: t('progreso.view.camino') },
  ]
  const WEEKDAYS = t('progreso.weekdays').split(',')
  // "23 nov – 27 dic": con los números en las casillas, dice de qué meses son.
  const shortDate = (iso) => fmtISODate(iso, locale, { day: 'numeric', month: 'short' })
  const gridRange = `${shortDate(grid[0])} – ${shortDate(grid[grid.length - 1])}`

  const journey =
    totalDays > 0 || finishedPlans.length > 0 ? (
      // Lo caminado va sobre la tapa, como la lectura en Hoy: es lo único que pesa.
      <section className="on-cover relative isolate mt-5 px-5 pb-8 pt-6 lg:px-7" aria-labelledby="recorrido">
        <div aria-hidden="true" className="today-cover closed">
          <div className="today-pages" />
        </div>
        <h2 id="recorrido" className="sr-only">{t('progreso.recorrido.title')}</h2>
        <p className="flex flex-wrap items-baseline gap-x-3 text-ink">
          <span className="text-[5rem] font-bold leading-none tracking-[-0.04em]">
            <CountTick value={totalDays} />
          </span>
          <span className="text-[1.375rem] font-semibold leading-snug">{t('recorrido.daysInWord', { count: totalDays })}</span>
        </p>
        {sideStats.length > 0 && (
          <ul className="mt-4 space-y-1 border-t border-hairline pt-3">
            {sideStats.map(([value, label]) => (
              <li key={label} className="text-body text-ink-soft">
                <span className="font-semibold tabular-nums text-ink">{value}</span> {label}
              </li>
            ))}
          </ul>
        )}
      </section>
    ) : null

  const finished =
    finishedPlans.length > 0 ? (
      <section>
        <SectionLabel className="mt-7 mb-0">{t('recorrido.plansYouFinished')}</SectionLabel>
        <ul className="card mt-3 divide-y divide-hairline">
          {finishedPlans.map((c) => (
            <li key={c.id} className="px-4 py-3.5">
              <p className="text-row font-medium leading-snug text-ink">
                {planName(t, { slug: c.plan_slug, name: c.plan_name })}
              </p>
              <p className="mt-0.5 text-label text-ink-soft">
                {fmtISODate(c.completed_on, locale, { day: 'numeric', month: 'short', year: 'numeric' })}
                {' · '}
                {t('recorrido.planStats', { read: c.days_read, total: c.total_days, streak: c.longest_streak })}
              </p>
            </li>
          ))}
        </ul>
      </section>
    ) : null

  return (
    <div className="pt-2">
      {/* Pantalla top-level (4º ítem de la nav primaria desde 2026-07): sin miga. */}
      <h1 className="text-screen font-bold tracking-tight text-ink">{t('nav.progreso')}</h1>

      {showCamino && (
        <Segmented className="mt-4 lg:max-w-content" options={PROG_VIEWS} value={seg} onChange={changeSeg} />
      )}

      {showCamino && seg === 'camino' ? (
        <Diario />
      ) : r.loading || (stats === null && !r.offline) ? (
        // Sin esto, durante la carga se veía un flash de "0 días de racha / 0%".
        <div className="mt-6" aria-hidden="true">
          <SkeletonCards count={2} />
        </div>
      ) : r.offline && !r.plan && r.hasPlan ? (
        // Sin conexión y sin snapshot: mostrar ceros sería presentar como dato lo
        // que no se sabe (justo en la racha, la métrica más sensible).
        <EmptyState text={t('progreso.offlineNoData')} />
      ) : !r.hasPlan ? (
        <div className="lg:max-w-content">
          {journey}
          <p className="mt-6 text-body text-ink-soft">
            {t('progreso.noPlanPre')}
            <Link
              to="/planes"
              state={{ from: { to: '/progreso', label: t('nav.progreso') } }}
              className="font-medium text-accent-ink"
            >
              {t('nav.planes')}
            </Link>
            {t('progreso.noPlanPost')}
          </p>
          {finished}
        </div>
      ) : (
        <>
          {r.offline && (
            <p className="mt-3 text-label text-ink-soft">
              {t('progreso.offline')}
            </p>
          )}

          <div className={`lg:grid lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)] lg:items-start lg:gap-8 ${contentIn}`}>
          <div>
          {journey}
          {/* Lo leído, en días y no en %: al empezar (o al volver) un "0%" desanima.
              «Días del plan», porque arriba se cuentan fechas: en una fecha se
              pueden leer varios días del plan y las cifras no coinciden. */}
          <SectionLabel className="mt-7 mb-0">{t('planes.yourPlan')}</SectionLabel>
          <div className="card mt-3 p-4">
            {r.plan && <p className="text-row font-semibold leading-snug text-ink">{planName(t, r.plan)}</p>}
            <p className="mt-0.5 text-meta tabular-nums text-ink-soft">
              {t('progreso.planDays', { read: r.completedCount, total: duration })}
            </p>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-hairline" aria-hidden="true">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.max(r.percent, r.completedCount > 0 ? 1 : 0)}%` }}
              />
            </div>
            {/* Nota neutra de atraso, en la tarjeta del plan al que pertenece. */}
            {showBehindNote && (
              <div className="mt-3">
              <p className="text-meta text-ink-soft">
                {t('progreso.behindPre', { count: r.behind })}
                <button
                  type="button"
                  onClick={r.reprogramar}
                  disabled={r.reprogramando}
                  className="font-medium text-accent-ink"
                  style={{ opacity: r.reprogramando ? 0.5 : 1 }}
                >
                  {r.reprogramando ? t('progreso.behindReprogramando') : t('progreso.behindReprogramar')}
                </button>
                {t('progreso.behindPost')}
              </p>
                {r.reprogramarError && <InlineError message={t('hoy.reprogramarError')} className="mt-2" />}
              </div>
            )}
          {reprogramadoNotice && (
            <p
              className={`mt-3 text-label text-accent-ink ${reprogramadoNotice === 'out' ? 'fade-out' : 'moment-in-now'}`}
              role="status"
            >
              ✓ {t('progreso.reprogramado')}
            </p>
          )}
          </div>
          </div>

          <div>
          <SectionLabel
            className="mt-7 mb-0 flex-wrap lg:mt-5"
            action={<span className="whitespace-nowrap text-label tabular-nums text-ink-soft">{gridRange}</span>}
          >
            {t('progreso.last5weeks')}
          </SectionLabel>
          <div className="card mt-3 p-4">
            {/* Lo que hubo, nunca lo que faltó: la racha si está viva; si no, los días leídos. */}
            <div className="flex items-start gap-4">
              {r.streak > 0 ? (
                <StatTile bare accent value={r.streak} label={t('progreso.streakDays', { count: r.streak })} />
              ) : (
                <p className="flex-1 text-body font-semibold leading-snug text-ink">
                  {readLast35 > 0 ? t('progreso.readDays', { count: readLast35 }) : t('progreso.noStreakYet')}
                </p>
              )}
              {/* Si la racha actual ya es la mejor, el número se vería dos veces. */}
              {bestStreak > r.streak && (
                <StatTile bare value={bestStreak} label={t('hoy.maxStreak', { count: bestStreak })} />
              )}
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5" aria-hidden="true">
              {WEEKDAYS.map((w, i) => (
                <div key={i} className="text-center text-label font-medium text-ink-soft">
                  {w}
                </div>
              ))}
            </div>

            {/* Calendario de constancia (solo lectura): cada casilla con el número de
                su día; los leídos van llenos, los demás en un relleno suave y los que
                no llegaron, solo el número: así se entiende sin leyenda. El lector de
                pantalla escucha el resumen de abajo, no 35 números sueltos. */}
            <div className="mt-1.5 grid grid-cols-7 gap-1.5" aria-hidden="true">
              {grid.map((iso) => {
                const isFuture = iso > todayISO
                const read = r.readDates.has(iso)
                const isToday = iso === todayISO
                const tone = read
                  ? 'bg-accent-action text-on-accent'
                  : `text-ink-soft ${isFuture ? '' : 'bg-segment-track'}`

                return (
                  <div
                    key={iso}
                    className={`flex aspect-square items-center justify-center rounded-pill text-label tabular-nums ${isToday ? 'font-bold' : 'font-medium'} ${tone}`}
                    // Hoy: anillo interior (pinta o no), dice "estás acá" sin decir "te falta".
                    // Leído va blanco y apenas adentro del borde: sobre el relleno, la
                    // tinta no llegaba a 3:1 con todos los acentos.
                    style={
                      isToday
                        ? {
                            boxShadow: read
                              ? 'inset 0 0 0 2px var(--accent-action), inset 0 0 0 3.5px var(--on-accent)'
                              : 'inset 0 0 0 2px var(--accent-ink)',
                          }
                        : undefined
                    }
                  >
                    {Number(iso.slice(8))}
                  </div>
                )
              })}
            </div>
            <p className="sr-only">
              {t('progreso.heatmapSummary', { read: readLast35, total: daysLast35 })}
            </p>
          </div>
          </div>
          </div>
          {finished}
        </>
      )}
    </div>
  )
}
