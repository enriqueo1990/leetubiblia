import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useReading } from '../hooks/useReading.js'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtISODate } from '../i18n/dates.js'
import { weekdayMonFirst } from '../lib/dateMath.js'
import { todayLocalISO, addDaysISO, getCompletedPlans, getReflectionJournal, getYearStats } from '../lib/db.js'
import Diario from './Diario.jsx'
import EmptyState from '../components/EmptyState.jsx'
import CatchUpSheet from '../components/CatchUpSheet.jsx'
import PlanProgress from '../components/PlanProgress.jsx'
import { useSecondPlan } from '../hooks/useSecondPlan.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'
import { planName } from '../lib/planLabels.js'
import { SkeletonCards } from '../components/Skeleton.jsx'
import { ChevronRight } from '../components/icons.jsx'
import CountTick from '../components/CountTick.jsx'
import PlanCover from '../components/PlanCover.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { ROWS } from '../components/rowStyles.js'
import SectionLabel from '../components/SectionLabel.jsx'
import { useTimedNotice, useContentIn } from '../lib/motion.js'

// Progreso: lo caminado, sin tablero. Un número (los días con tu Biblia, en todos los
// planes), esta semana, tu plan y lo que fuiste guardando. Las últimas cinco semanas se
// abren a pedido. Siempre lo que hubo, nunca lo que faltó.
// Un día está lleno si ESE día del calendario marcaste alguna lectura (completed_on):
// la misma base que la racha, así el calendario y el número coinciden.
// Solo lectura: el día del plan se corrige en el plan («Voy en otro día») o en Hoy.
// «Tus notas» es su propia vista: /progreso?vista=camino.

// 35 celdas: desde el lunes de hace 4 semanas hasta el domingo de esta semana.
function buildGrid(todayISO) {
  const mondayThisWeek = addDaysISO(todayISO, -weekdayMonFirst(todayISO))
  const start = addDaysISO(mondayThisWeek, -28)
  return Array.from({ length: 35 }, (_, i) => addDaysISO(start, i))
}

export default function Progreso() {
  const [searchParams] = useSearchParams()
  return searchParams.get('vista') === 'camino' ? <Diario /> : <Journey />
}

function Journey() {
  const r = useReading()
  const { user, profile } = useAuth()
  const { t, locale } = usePreferences()
  // La última nota: se muestra en la fila. Sin el diario prendido, la fila aparece igual
  // si ya había notas: esconderla las dejaba inalcanzables.
  const [lastNote, setLastNote] = useState(null)
  useEffect(() => {
    if (!user) return
    let on = true
    getReflectionJournal(user.id, { limit: 1 })
      .then(([note]) => on && setLastNote(note ?? null))
      .catch(() => {}) // sin red: la fila lleva igual a las notas
    return () => {
      on = false
    }
  }, [user])
  const navigate = useNavigate()
  const second = useSecondPlan()
  const [catchingUp, setCatchingUp] = useState(false)
  const [monthOpen, setMonthOpen] = useState(false)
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
  // Confirmación de reprogramar visible unos segundos aunque el aviso de atraso
  // desaparezca (con éxito el atraso baja a 0 en el mismo render).
  const reprogramadoNotice = useTimedNotice(r.reprogramado && !r.loading, 4000)
  // Las cifras aparecen en lugar del esqueleto (si vinieron del snapshot, quietas).
  const contentIn = useContentIn(!r.loading)
  // Misma regla que Hoy: si estás leyendo adelantado, "te atrasaste" contradice.
  const anchoredAhead = r.displayDay != null && r.todayDay != null && r.displayDay > r.todayDay
  const showBehindNote = r.behind > 0 && !anchoredAhead
  const todayISO = todayLocalISO()
  const grid = buildGrid(todayISO)
  const week = grid.slice(-7)
  const duration = r.plan?.duration_days ?? 0
  // El total sigue en vivo a las marcas de esta sesión; sin plan activo no hay
  // fechas en el teléfono y vale lo que dijo el servidor.
  const totalDays = r.readDates.size > 0 ? r.readDates.size + (stats?.closedDays ?? 0) : stats?.totalDaysRead ?? 0
  const finishedPlans = stats?.plans ?? []
  // Terminado y ya en «Planes que terminaste»: no se repite arriba como si siguiera en curso.
  const listedAsFinished = r.planFinished && finishedPlans.some((c) => c.plan_slug === r.plan?.slug)

  const WEEKDAYS = t('progreso.weekdays').split(',')
  const shortDate = (iso) => fmtISODate(iso, locale, { day: 'numeric', month: 'short' })
  const readIn = (days) => days.filter((iso) => iso <= todayISO && r.readDates.has(iso)).length
  const from = { from: { to: '/progreso', label: t('nav.progreso') } }

  if (r.loading || (stats === null && !r.offline)) {
    // Sin esto, durante la carga se veía un flash de "0 días".
    return (
      <div className="pt-2">
        <h1 className="text-screen font-bold text-ink">{t('nav.progreso')}</h1>
        <div className="mt-6" aria-hidden="true">
          <SkeletonCards count={2} />
        </div>
      </div>
    )
  }
  if (r.offline && !r.plan && r.hasPlan) {
    // Sin conexión y sin snapshot: mostrar ceros sería presentar como dato lo que no se sabe.
    return (
      <div className="pt-2">
        <h1 className="text-screen font-bold text-ink">{t('nav.progreso')}</h1>
        <EmptyState text={t('progreso.offlineNoData')} />
      </div>
    )
  }

  // El segundo plan, con el mismo avance que el principal. Terminado, está más abajo.
  const secondRow = second && !second.finished && (
    <RoomRow
      to={`/planes/${second.plan.id}`}
      state={from}
      lead={<PlanCover plan={second.plan} mark className="w-[60px]" />}
      title={planName(t, second.plan)}
      sub={<PlanProgress read={second.read} total={second.plan.duration_days} percent={second.percent} endsOn={second.endsOn} />}
    />
  )

  // Un día: lleno si se leyó. El de hoy lleva un aro, que dice «estás acá».
  function dayMark(iso, shape) {
    const read = r.readDates.has(iso)
    const isToday = iso === todayISO
    const tone = read ? 'bg-accent-action text-on-accent' : 'text-ink-soft'
    return (
      <span
        key={iso}
        className={`flex items-center justify-center tabular-nums ${shape} ${isToday ? 'font-bold' : 'font-medium'} ${tone}`}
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
      </span>
    )
  }

  return (
    <div className={`pt-2 ${contentIn}`}>
      <div className="desk">
      <div>
      {/* El número es lo único que pesa. Sin la tapa: la Biblia vive solo en Hoy. */}
      <h1>
        <span className="sr-only">{t('nav.progreso')}: </span>
        {totalDays > 0 ? (
          <>
            <span className="-ml-1 block text-[clamp(6rem,34vw,8.5rem)] font-bold leading-[0.9] tracking-[-0.06em] text-accent-ink">
              <CountTick value={totalDays} />
            </span>
            <span className="mt-2 block text-[1.75rem] font-bold leading-tight tracking-tight text-ink">
              {t('progreso.daysWithBible', { count: totalDays })}
            </span>
          </>
        ) : (
          <span className="block text-balance text-screen font-bold text-ink">{t('progreso.startsHere')}</span>
        )}
      </h1>
      {r.offline && <p className="mt-2 text-body text-ink-soft">{t('progreso.offline')}</p>}

      {(r.hasPlan || r.readDates.size > 0) && (
        <section className="mt-9">
          <SectionLabel className="mb-3">{t(monthOpen ? 'progreso.last5weeks' : 'progreso.thisWeek')}</SectionLabel>
          <div className="grid max-w-[26rem] grid-cols-7 justify-items-center gap-x-1.5 gap-y-1.5 text-body" aria-hidden="true">
            {WEEKDAYS.map((w, i) => (
              <span key={i} className="text-meta font-medium text-ink-soft">{w}</span>
            ))}
            {(monthOpen ? grid : week).map((iso) => dayMark(iso, 'aspect-square w-full max-w-[44px] rounded-full'))}
          </div>
          <p className="sr-only">
            {t(monthOpen ? 'progreso.heatmapSummary' : 'progreso.weekSummary', {
              read: readIn(monthOpen ? grid : week),
              count: readIn(monthOpen ? grid : week),
              total: grid.filter((iso) => iso <= todayISO).length,
            })}
          </p>
          {monthOpen && (
            <p className="mt-4 text-callout leading-snug text-ink-soft">
              {[
                `${shortDate(grid[0])} – ${shortDate(grid[grid.length - 1])}`,
                r.streak > 1 && `${r.streak} ${t('progreso.streakDays', { count: r.streak })}`,
              ].filter(Boolean).join(' · ')}
            </p>
          )}
          <button
            type="button"
            onClick={() => setMonthOpen((o) => !o)}
            aria-expanded={monthOpen}
            className="mt-2 flex min-h-11 items-center gap-1.5 text-callout font-semibold text-accent-ink"
          >
            {t(monthOpen ? 'progreso.onlyWeek' : 'progreso.see5weeks')}
            <ChevronRight size={16} style={{ transform: `rotate(${monthOpen ? -90 : 90}deg)` }} />
          </button>
        </section>
      )}

      </div>

      <div>
      <section className="mt-8">
        <SectionLabel className="mb-0">{t(secondRow ? 'progreso.yourPlans' : 'planes.yourPlan')}</SectionLabel>
        {r.plan && !listedAsFinished ? (
          <div className={ROWS}>
            {/* «Del plan», porque arriba se cuentan fechas y en una se pueden leer varios días. */}
            <RoomRow
              to={`/planes/${r.plan.id}`}
              state={from}
              lead={<PlanCover plan={r.plan} mark className="w-[60px]" />}
              title={planName(t, r.plan)}
              sub={
                <PlanProgress read={r.completedCount} total={duration} percent={r.percent} endsOn={r.endsOn} behind={showBehindNote} />
              }
            />
          </div>
        ) : (
          <div className={ROWS}>
            <RoomRow to="/lecturas#elegir" state={from} title={t('lecturas.choosePlan')} sub={listedAsFinished ? null : t('lecturas.noPlan')} tone="text-accent-ink" />
          </div>
        )}
        {/* Nota neutra de atraso, junto al plan al que pertenece. */}
        {r.plan && showBehindNote && (
          <div className="mt-3">
            <p className="text-callout leading-snug text-ink-soft">{t('progreso.behindNote', { count: r.behind })}</p>
            <button
              type="button"
              onClick={() => setCatchingUp(true)}
              className="min-h-11 text-left text-callout font-semibold text-accent-ink"
            >
              {t('catchUp.open')}
            </button>
          </div>
        )}
        {catchingUp && (
          <CatchUpSheet
            r={r}
            onCatchUp={() => navigate(`/planes/${r.plan.id}`, { state: { ...from, missing: true } })}
            onClose={() => setCatchingUp(false)}
          />
        )}
        {secondRow && (
          <div className={`${ROWS} ${showBehindNote ? 'mt-3' : ''}`}>{secondRow}</div>
        )}
        {reprogramadoNotice && (
          <p className={`mt-3 text-callout text-accent-ink ${reprogramadoNotice === 'out' ? 'fade-out' : 'moment-in-now'}`} role="status">
            ✓ {t('progreso.reprogramado')}
          </p>
        )}
      </section>

      {(profile?.reflections_enabled || lastNote) && (
        <section className="mt-9">
          <SectionLabel className="mb-0">{t('progreso.kept')}</SectionLabel>
          <div className={ROWS}>
            <RoomRow
              to="/progreso?vista=camino"
              title={t('progreso.notes')}
              sub={lastNote ? <span className="line-clamp-2">«{lastNote.body.trim()}»</span> : t('progreso.notesEmpty')}
            />
          </div>
        </section>
      )}

      {finishedPlans.length > 0 && (
        <section className="mt-9">
          <SectionLabel className="mb-0">{t('recorrido.plansYouFinished')}</SectionLabel>
          <ul className={ROWS}>
            {finishedPlans.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-3">
                <PlanCover plan={{ slug: c.plan_slug, name: c.plan_name }} mark className="w-[48px]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-row font-semibold leading-snug text-ink">{planName(t, { slug: c.plan_slug, name: c.plan_name })}</span>
                  <span className="mt-0.5 block text-body leading-snug text-ink-soft">
                    {t('progreso.finishedOn', {
                      date: fmtISODate(c.completed_on, locale, { day: 'numeric', month: 'long', year: 'numeric' }),
                      count: c.days_read,
                    })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
      </div>
    </div>
  )
}
