import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams, useNavigate } from 'react-router-dom'

import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { bookLabel } from '../i18n/books.js'
import BackLink from '../components/BackLink.jsx'
import { getPlan, getPlanDays, getCompletionMap, startDateForDay, todayLocalISO, markDaysRead, unmarkDaysFrom, followGroupPlan } from '../lib/db.js'
import { firstUnreadDay } from '../lib/dateMath.js'
import { planName, planDescription, durationLabel } from '../lib/planLabels.js'
import { useReading } from '../hooks/useReading.js'
import ResumeFromDay from '../components/ResumeFromDay.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { inputStyle } from '../components/formStyles.js'
import RetryError from '../components/RetryError.jsx'
import InlineError from '../components/InlineError.jsx'
import { nextCyclePatch } from '../lib/planCycle.js'
import SectionLabel from '../components/SectionLabel.jsx'

const WINDOW_SIZE = 31

// Avance de un plan que no es el activo: cuántos días tiene leídos, si está terminado
// y el día donde se retoma (null si no empezó o ya terminó): el mismo que muestra Hoy.
function progressOf(map, duration) {
  const readCount = map && duration ? [...map.keys()].filter((d) => d <= duration).length : 0
  const next = readCount ? firstUnreadDay(map, duration) : null
  const finished = next != null && next > duration
  return { readCount, finished, nextDay: finished ? null : next }
}

const hasReadFrom = (map, day) => Boolean(map && day && [...map.keys()].some((d) => d >= day))

export default function PlanDetail() {
  const { id } = useParams()
  const planId = Number(id)
  const { user, profile, updateProfile } = useAuth()
  const { t, locale } = usePreferences()
  const r = useReading() // progreso del plan ACTIVO (para resaltar dónde vas leyendo)
  const navigate = useNavigate()

  const [plan, setPlan] = useState(null)
  const [days, setDays] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [windowStart, setWindowStart] = useState(1)
  // Desde un grupo que lee este plan: hacerlo tu plan arranca en su mismo día.
  const { state } = useLocation()
  const fromGroup = state?.group ?? null
  const [resumeDay, setResumeDay] = useState(fromGroup?.day > 1 ? fromGroup.day : null)
  const resumeOnArrival = fromGroup?.day > 1
  const [confirm, setConfirm] = useState(null) // diálogo abierto: { start, switching, message }
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false) // mirando si el plan ya tiene avance
  // Avance guardado de ESTE plan cuando no es el activo: { planId, map }.
  const [saved, setSaved] = useState(null)
  // El día del campo lo puso la persona (no vino del grupo): entonces manda aunque
  // ya hubiera leído más adelante.
  const [dayChosen, setDayChosen] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false) // no se pudo activar el plan
  // Activó el plan, pero no acomodó los días leídos: { planId, day, rewind } para reintentar.
  const [previousFailed, setPreviousFailed] = useState(null)
  const [jumpInput, setJumpInput] = useState('')
  const todayRef = useRef(null)
  const scrolled = useRef(false)

  const load = useCallback(() => {
    let on = true
    setLoadError(false)
    setDays(null)
    Promise.all([getPlan(planId), getPlanDays(planId)])
      .then(([p, d]) => {
        if (!on) return
        setPlan(p)
        setDays(d)
      })
      .catch(() => on && setLoadError(true))
    return () => { on = false }
  }, [planId])

  useEffect(() => {
    const cleanup = load()
    return cleanup
  }, [load])

  useEffect(() => {
    setWindowStart(1)
    scrolled.current = false
  }, [planId])

  // Si la persona se fue mientras se guardaba, no traerla de vuelta a Hoy.
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // Desde dónde arranca, según lo ya leído. Quien llega desde el grupo pero leyó más
  // que el grupo retoma donde estaba, sin perder lo leído (`pickedDay` null): el
  // calendario igual queda a la par del grupo.
  function placeFrom(map) {
    const progress = progressOf(map, days?.length ?? 0)
    const ahead = !dayChosen && resumeDay != null && (progress.finished || progress.nextDay > resumeDay)
    return { ...progress, pickedDay: ahead ? null : resumeDay }
  }

  const isActive = profile?.active_plan_id === planId
  // Día en el que el usuario va leyendo: el mismo ancla que "Hoy" (primer día sin
  // leer, o el de calendario si va atrasado). Solo para su plan activo.
  const currentDay = isActive ? r.displayDay : null
  const savedMap = !isActive && saved?.planId === planId ? saved.map : null
  const duration = days?.length ?? 0
  const { readCount, finished, nextDay, pickedDay } = placeFrom(savedMap)
  const windowEnd = Math.min(duration, windowStart + WINDOW_SIZE - 1)
  const visibleDays = days?.filter(
    (d) => d.day_number >= windowStart && d.day_number <= windowEnd
  )

  useEffect(() => {
    if (!days || currentDay == null) return
    setWindowStart(Math.max(1, Math.min(currentDay - 7, Math.max(1, days.length - WINDOW_SIZE + 1))))
  }, [days, currentDay])

  // Al cargar los días, centrar en pantalla dónde vas leyendo (una sola vez).
  useEffect(() => {
    if (scrolled.current || !days || currentDay == null) return
    if (todayRef.current) {
      // Si tu día ya se ve entero (arriba de la tab bar), no mover la página: el
      // centrado le cortaba el título a quien va en los primeros días.
      const rect = todayRef.current.getBoundingClientRect()
      const visible = rect.top >= 0 && rect.bottom <= window.innerHeight - 96
      if (!visible) todayRef.current.scrollIntoView({ block: 'center' })
      scrolled.current = true
    }
  }, [days, currentDay, windowStart])

  // El avance guardado se busca al entrar, para que el botón diga dónde se retoma.
  useEffect(() => {
    if (!user || isActive) return
    let on = true
    getCompletionMap(user.id, planId)
      .then((map) => on && setSaved({ planId, map }))
      .catch(() => {}) // se vuelve a pedir al tocar el botón
    return () => {
      on = false
    }
  }, [user, planId, isActive])

  // En planes largos, la lista se abre cerca de donde se retoma.
  useEffect(() => {
    if (nextDay > WINDOW_SIZE - 7) setWindowStart(Math.max(1, Math.min(nextDay - 7, duration - WINDOW_SIZE + 1)))
  }, [nextDay, duration])

  // Dar por leídos 1..day−1 y, si se vuelve atrás, soltar lo marcado desde `day`: sin
  // eso Hoy iría al primer día sin leer y no al elegido (igual que «¿En qué día vas?»
  // en Ajustes).
  async function fixDays({ planId: id, day, rewind }) {
    if (day > 1) await markDaysRead(user.id, id, day - 1)
    if (rewind) await unmarkDaysFrom(user.id, id, day)
  }

  async function activate({ day, rewind }) {
    setSaving(true)
    setSaveFailed(false)
    setPreviousFailed(null)
    const planStart = resumeDay ? startDateForDay(resumeDay) : todayLocalISO()
    // Activar un plan abre un ciclo nuevo para las notas del diario (migración 0033).
    const { error } = await updateProfile({
      active_plan_id: planId,
      plan_start_date: planStart,
      ...nextCyclePatch(profile),
    })
    // Si no se guardó, nos quedamos acá (con el diálogo abierto, si lo hay) y se
    // avisa: nunca navegar a Hoy como si el plan hubiera cambiado.
    if (error) {
      setSaving(false)
      setSaveFailed(true)
      return
    }
    // Ya es tu plan principal: seguirlo además como lectura del grupo lo
    // duplicaría en Hoy.
    if (fromGroup?.following && (resumeDay ?? 1) === fromGroup.day) {
      followGroupPlan(fromGroup.id, false).catch(() => {})
    }
    // Engancharse a mitad de plan: dar por leídos los días anteriores (1..N−1).
    // El plan ya quedó activo; si esto falla se avisa en vez de dejar un atraso
    // falso sin explicación.
    const fix = { planId, day, rewind }
    if (user && day != null && (day > 1 || rewind)) {
      try {
        await fixDays(fix)
      } catch {
        setSaving(false)
        setConfirm(null)
        setPreviousFailed(fix)
        return
      }
    }
    if (!alive.current) return
    setSaving(false)
    setConfirm(null)
    navigate('/')
  }

  // Repite solo el arreglo de los días leídos: el plan ya quedó activo.
  async function retryPrevious() {
    if (saving || !previousFailed || !user) return
    setSaving(true)
    try {
      await fixDays(previousFailed)
    } catch {
      setSaving(false)
      return
    }
    if (!alive.current) return
    setSaving(false)
    setPreviousFailed(null)
    navigate('/')
  }

  // Ir a un día puntual de la lista sin scrollear a mano (planes largos como
  // M'Cheyne tienen 365 filas). Funciona también explorando un plan que todavía
  // no es el activo, a diferencia del auto-scroll de arriba (solo currentDay).
  function jumpToDay(e) {
    e.preventDefault()
    if (!jumpInput || !days?.length) return
    // Un número fuera de rango no se ignora: se lleva al extremo más cercano
    // (0 → día 1; 999 en un plan de 365 → el último) y el campo lo refleja.
    const n = Math.min(Math.max(Number(jumpInput) || 1, 1), days[days.length - 1].day_number)
    setJumpInput(String(n))
    setWindowStart(Math.max(1, Math.min(n - 7, Math.max(1, days.length - WINDOW_SIZE + 1))))
    window.setTimeout(() => {
      const row = document.getElementById(`plan-day-${n}`)
      if (!row) return
      // El foco va a la fila de destino: cierra el teclado y la deja marcada.
      row.focus({ preventScroll: true })
      row.scrollIntoView({
        block: 'center',
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    }, 0)
  }

  async function onActivateClick() {
    if (isActive) return navigate('/')
    let map = savedMap
    if (!map && user) {
      setChecking(true)
      map = await getCompletionMap(user.id, planId).catch(() => null)
      setChecking(false)
      if (!alive.current) return
      if (map) setSaved({ planId, map })
    }
    // Elegir un día anterior a lo ya leído suelta marcas: se confirma siempre. Cambiar
    // de plan, también. Sin plan activo y sin nada que perder, va directo.
    const place = placeFrom(map)
    const start = { day: place.pickedDay, rewind: dayChosen && hasReadFrom(map, place.pickedDay) }
    const switching = Boolean(profile?.active_plan_id)
    if (!switching && !start.rewind) return activate(start)
    // El texto se arma acá y no cambia mientras se guarda.
    setConfirm({ start, switching, message: confirmMessage(place, start, switching) })
  }

  // Lo que va a pasar, dicho antes de confirmar.
  function confirmMessage({ finished, nextDay }, { day, rewind }, switching) {
    if (rewind) return t(switching ? 'planes.changeMsgRewind' : 'planes.rewindMsg', { day })
    if (day) return t('planes.changeMsgResume', { day })
    if (finished) return t('planes.changeMsgFinished')
    return nextDay ? t('planes.changeMsgReturn', { day: nextDay }) : t('planes.changeMsgNew')
  }

  return (
    <div className="pt-2">
      <BackLink to="/planes" label={t('nav.planes')} />

      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">
        {plan ? planName(t, plan) : t('common.plan')}
      </h1>
      {plan && (
        <p className="mt-1 text-label text-ink-soft">
          {[
            durationLabel(t, plan.duration_days, { long: true }),
            finished ? t('planes.alreadyFinished') : readCount > 0 && t('planes.daysRead', { count: readCount }),
          ].filter(Boolean).join(' · ')}
        </p>
      )}
      {plan?.description && (
        <p className="mt-3 text-callout text-ink-soft">{planDescription(t, plan)}</p>
      )}

      {/* Engancharse a un plan ya empezado es la excepción: un enlace debajo del
          botón, que abre el día (abierto de entrada si se llega desde un grupo). */}
      {!isActive && plan && pickedDay != null && (
        <div className="mt-5">
          <ResumeFromDay
            durationDays={plan.duration_days}
            day={pickedDay}
            onChange={(day) => {
              setDayChosen(true)
              setResumeDay(day)
            }}
            focusOnMount={dayChosen || !resumeOnArrival}
          />
        </div>
      )}

      {/* Acción */}
      <button
        type="button"
        onClick={onActivateClick}
        disabled={saving || checking}
        aria-busy={saving || checking}
        className={`btn btn-start mt-5 ${isActive ? 'btn-secondary' : 'btn-primary'}`}
      >
        {isActive ? t('planes.goToday') : saving
          ? t('planes.activating')
          : nextDay && pickedDay == null
            ? t('planes.resumeAt', { day: nextDay })
            : t('planes.useThisPlan')}
      </button>
      {!isActive && plan && pickedDay == null && (
        <button
          type="button"
          onClick={() => {
            setDayChosen(true)
            setResumeDay(nextDay ?? 1)
          }}
          className="text-action mt-1 text-ink-soft"
        >
          {readCount > 0 ? t('planes.pickAnotherDay') : t('resume.alreadyReadingQ')}
        </button>
      )}
      {saveFailed && !confirm && <InlineError message={t('common.saveError')} className="mt-2 text-center" />}
      {previousFailed?.planId === planId && (
        <div className="mt-2 text-center">
          <InlineError message={t('planes.markPreviousError')} />
          <button
            type="button"
            onClick={retryPrevious}
            disabled={saving}
            aria-busy={saving}
            className="text-action text-accent-ink"
          >
            {saving ? t('common.retrying') : t('common.retry')}
          </button>
        </div>
      )}
      {isActive && (
        <p className="mt-2 text-center text-label text-accent-ink">
          {t('planes.isYourActive')}
        </p>
      )}

      {/* Listado día-por-día */}
      <SectionLabel
        className="mt-8"
        action={
          /* Planes largos (M'Cheyne, Cronológico, Oficio Diario...) no se recorren
             a mano: un salto directo al día evita scrollear cientos de filas. */
          plan && plan.duration_days > 30 ? (
            <form onSubmit={jumpToDay} className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder={t('planes.jumpPlaceholder')}
                aria-label={t('planes.jumpToDay')}
                className="h-11 w-20 rounded-input px-3 text-body outline-none"
                style={inputStyle}
              />
              <button type="submit" className="min-h-11 px-2 text-body font-semibold text-accent-ink">
                {t('planes.jumpGo')}
              </button>
            </form>
          ) : null
        }
      >
        {t('planes.readingsPerDay')}
      </SectionLabel>
      {days === null && !loadError && <SkeletonRows count={6} />}
      {loadError && <RetryError message={t('planes.detailLoadError')} onRetry={load} />}
      {days && windowStart > 1 && (
        <button
          type="button"
          className="btn btn-secondary mb-3"
          onClick={() => setWindowStart(Math.max(1, windowStart - WINDOW_SIZE))}
        >
          {t('planes.previousDays')}
        </button>
      )}
      {visibleDays && <ol className="card divide-y divide-hairline">
        {visibleDays?.map((d) => {
          const isCurrent = d.day_number === currentDay
          const read = isActive ? r.completed.has(d.day_number) : Boolean(savedMap?.has(d.day_number))
          return (
            <li
              key={d.day_number}
              id={`plan-day-${d.day_number}`}
              ref={isCurrent ? todayRef : undefined}
              tabIndex={-1}
              className="flex gap-3 px-4 py-3"
              style={
                isCurrent
                  ? { backgroundColor: 'var(--accent-tint)', boxShadow: 'inset 3px 0 0 var(--accent)' }
                  : undefined
              }
            >
              <span
                className="w-16 shrink-0 whitespace-nowrap pt-0.5 text-label font-semibold uppercase tabular-nums tracking-wide"
                style={{ color: isCurrent || read ? 'var(--accent-ink)' : 'var(--text-soft)' }}
              >
                {t('planes.dayN', { n: d.day_number })}
              </span>
              <span className="flex-1 text-body text-ink">
                {d.refs.map((ref, i) => (
                  <span key={i}>
                    {bookLabel(ref, locale)}
                    {i < d.refs.length - 1 && <span className="text-ink-soft"> · </span>}
                  </span>
                ))}
              </span>
              {read && (
                <span
                  className="shrink-0 pt-0.5 text-body font-bold text-accent-ink"
                  aria-label={t('hoy.read')}
                >
                  ✓
                </span>
              )}
            </li>
          )
        })}
      </ol>}
      {days && windowEnd < duration && (
        <button
          type="button"
          className="btn btn-secondary mt-3"
          onClick={() => setWindowStart(Math.min(duration - WINDOW_SIZE + 1, windowStart + WINDOW_SIZE))}
        >
          {t('planes.nextDays')}
        </button>
      )}

      {confirm && (
        <ConfirmDialog
          title={
            confirm.switching
              ? t('planes.changeTitle', { name: plan ? planName(t, plan) : '' })
              : t('planes.rewindTitle', { day: confirm.start.day })
          }
          message={confirm.message}
          confirmLabel={saving ? '…' : confirm.switching ? t('planes.change') : t('planes.rewindConfirm')}
          busy={saving}
          error={saveFailed ? t('common.saveError') : null}
          onConfirm={() => activate(confirm.start)}
          onCancel={() => {
            setConfirm(null)
            setSaveFailed(false)
          }}
        />
      )}
    </div>
  )
}
