import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams, useNavigate } from 'react-router-dom'

import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { bookLabel } from '../i18n/books.js'
import BackLink from '../components/BackLink.jsx'
import { getPlan, getPlanDays, getCompletionMap, startDateForDay, todayLocalISO, markDaysRead, followGroupPlan } from '../lib/db.js'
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
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false) // mirando si el plan ya tiene avance
  const [returnDay, setReturnDay] = useState(null) // día donde retomás si ya habías leído este plan
  const [saveFailed, setSaveFailed] = useState(false) // no se pudo activar el plan
  const [previousFailed, setPreviousFailed] = useState(false) // activó, pero no marcó 1..N−1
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

  const isActive = profile?.active_plan_id === planId
  // Día en el que el usuario va leyendo: el mismo ancla que "Hoy" (primer día sin
  // leer, o el de calendario si va atrasado). Solo para su plan activo.
  const currentDay = isActive ? r.displayDay : null
  const duration = days?.length ?? 0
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

  async function activate() {
    setSaving(true)
    setSaveFailed(false)
    setPreviousFailed(false)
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
    if (resumeDay && resumeDay > 1 && user) {
      try {
        await markDaysRead(user.id, planId, resumeDay - 1)
      } catch {
        setSaving(false)
        setConfirm(false)
        setPreviousFailed(true)
        return
      }
    }
    setSaving(false)
    setConfirm(false)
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
    // Si ya hay otro plan activo, confirmar el reinicio.
    if (!profile?.active_plan_id) return activate()
    // El avance se guarda por plan: si este ya tenía días leídos, Hoy ancla en el
    // primer día sin leer, no en el 1. El diálogo tiene que decir lo que va a pasar.
    let day = null
    if (!resumeDay && user) {
      setChecking(true)
      try {
        const done = await getCompletionMap(user.id, planId)
        const next = firstUnreadDay(done, duration)
        if (done.size > 0 && next <= duration) day = next
      } catch {
        // Sin saber el avance, el diálogo cae al texto de siempre.
      }
      setChecking(false)
    }
    setReturnDay(day)
    setConfirm(true)
  }

  return (
    <div className="pt-2">
      <BackLink to="/planes" label={t('nav.planes')} />

      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">
        {plan ? planName(t, plan) : t('common.plan')}
      </h1>
      {plan && (
        <p className="mt-1 text-label text-ink-soft">{durationLabel(t, plan.duration_days, { long: true })}</p>
      )}
      {plan?.description && (
        <p className="mt-3 text-callout text-ink-soft">{planDescription(t, plan)}</p>
      )}

      {/* Engancharse a un plan ya empezado es la excepción: un enlace debajo del
          botón, que abre el día (abierto de entrada si se llega desde un grupo). */}
      {!isActive && plan && resumeDay != null && (
        <div className="mt-5">
          <ResumeFromDay
            durationDays={plan.duration_days}
            day={resumeDay}
            onChange={setResumeDay}
            focusOnMount={!resumeOnArrival}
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
        {isActive ? t('planes.goToday') : saving ? t('planes.activating') : t('planes.useThisPlan')}
      </button>
      {!isActive && plan && resumeDay == null && (
        <button type="button" onClick={() => setResumeDay(1)} className="text-action mt-1 text-ink-soft">
          {t('resume.alreadyReadingQ')}
        </button>
      )}
      {saveFailed && !confirm && <InlineError message={t('common.saveError')} className="mt-2 text-center" />}
      {previousFailed && <InlineError message={t('planes.markPreviousError')} className="mt-2 text-center" />}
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
          const read = isActive && r.completed.has(d.day_number)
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
          title={t('planes.changeTitle', { name: plan ? planName(t, plan) : '' })}
          message={
            resumeDay
              ? t('planes.changeMsgResume', { day: resumeDay })
              : returnDay
                ? t('planes.changeMsgReturn', { day: returnDay })
                : t('planes.changeMsgNew')
          }
          confirmLabel={saving ? '…' : t('planes.change')}
          busy={saving}
          error={saveFailed ? t('common.saveError') : null}
          onConfirm={activate}
          onCancel={() => {
            setConfirm(false)
            setSaveFailed(false)
          }}
        />
      )}
    </div>
  )
}
