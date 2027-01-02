import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams, useNavigate } from 'react-router-dom'

import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { passageLine } from '../lib/passageLine.js'
import BackLink from '../components/BackLink.jsx'
import { getPlan, knownPlan, getPlanDays, getCompletionMap, startDateForDay, todayLocalISO, markDaysRead, rewindPlanTo, followGroupPlan, restartPlan, dayNumberFor } from '../lib/db.js'
import { addDaysISO, firstUnreadDay } from '../lib/dateMath.js'
import { saveDayRead } from '../lib/offlineReadings.js'
import { planName, planDescription, durationLabel } from '../lib/planLabels.js'
import { useReading } from '../hooks/useReading.js'
import { useGroupPlans } from '../hooks/useGroupPlans.js'
import { groupsInReading } from '../lib/groupReadings.js'
import { groupTone } from '../lib/groupTone.js'
import ResumeFromDay from '../components/ResumeFromDay.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useLeaveReading } from '../hooks/useLeaveReading.js'
import { inputStyle } from '../components/formStyles.js'
import RetryError from '../components/RetryError.jsx'
import InlineError from '../components/InlineError.jsx'
import { nextCyclePatch } from '../lib/planCycle.js'
import { hasSecondPlanSupport, planProgress, secondPlanOf } from '../lib/secondPlan.js'
import { saveNewYearAnswer } from '../lib/newYear.js'
import { flushQueue } from '../lib/offline.js'
import planMinutes from '../data/planMinutes.json'
import { CheckIcon } from '../components/icons.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { ROWS } from '../components/rowStyles.js'
import PlanCover from '../components/PlanCover.jsx'
import CatchUpSheet from '../components/CatchUpSheet.jsx'
import { PlanIntro } from '../components/ReadingHelp.jsx'
import PlanDayMarkSheet from '../components/PlanDayMarkSheet.jsx'
import PlanProgress from '../components/PlanProgress.jsx'
import PlanDaySheet from '../components/PlanDaySheet.jsx'
import SectionLabel from '../components/SectionLabel.jsx'

const AddReadingSheet = lazy(() => import('../components/AddReadingSheet.jsx'))

const WINDOW_SIZE = 31
// Al entrar se ven pocos días: los de alrededor de hoy, o los primeros.
const PEEK = 5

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
  const { user, profile, updateProfile, refreshProfile } = useAuth()
  const { t, locale } = usePreferences()
  const r = useReading() // progreso del plan ACTIVO (para resaltar dónde vas leyendo)
  const navigate = useNavigate()
  // La recarga del render en curso todavía usa el inicio de plan anterior: se pide la última.
  const reloadReading = useRef(r.reload)
  useEffect(() => {
    reloadReading.current = r.reload
  }, [r.reload])

  const [plan, setPlan] = useState(null)
  // La cabecera no espera a los días: la tapa ya se vio en la lista de donde se viene.
  const head = plan ?? knownPlan(planId)
  const [days, setDays] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [windowStart, setWindowStart] = useState(1)
  // Desde un grupo que lee este plan: hacerlo tu plan arranca en su mismo día.
  const { state } = useLocation()
  const fromGroup = state?.group ?? null
  const [resumeDay, setResumeDay] = useState(fromGroup?.day > 1 ? fromGroup.day : null)
  const resumeOnArrival = fromGroup?.day > 1
  // Si ya lo leo con un grupo, la página lleva al grupo; hacerlo además por mi cuenta es un
  // toque aparte.
  const groupPlans = useGroupPlans(user?.id)
  const group = groupsInReading(groupPlans, [head])[0]?.g ?? null
  const [ownToo, setOwnToo] = useState(false)
  const [confirm, setConfirm] = useState(null) // diálogo abierto: { title, message, label, run }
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
  const [allDays, setAllDays] = useState(false)
  const [openDay, setOpenDay] = useState(null) // el día tocado en la lista
  const [onlyMissing, setOnlyMissing] = useState(Boolean(state?.missing)) // solo los que quedaron sin marcar
  const [catchingUp, setCatchingUp] = useState(false)
  const listRef = useRef(null)
  const [dayOpen, setDayOpen] = useState(false)
  const [adding, setAdding] = useState(false)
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
      .catch((e) => {
        if (!on) return
        // PGRST116: la consulta anduvo y ese plan no existe. A elegir uno.
        if (e?.code === 'PGRST116') navigate('/planes', { replace: true })
        else setLoadError(true)
      })
    return () => { on = false }
  }, [planId, navigate])

  useEffect(() => {
    const cleanup = load()
    return cleanup
  }, [load])

  useEffect(() => {
    setWindowStart(1)
    setAllDays(false)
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
  // El segundo plan (migración 0049) y volver a empezar: solo si la cuenta los soporta.
  const canPair = hasSecondPlanSupport(profile)
  const secondId = secondPlanOf(profile)
  const isSecond = secondId === planId
  // Día en el que el usuario va leyendo: el mismo ancla que "Hoy" (primer día sin
  // leer, o el de calendario si va atrasado), o el que le toca del segundo.
  const savedMap = !isActive && saved?.planId === planId ? saved.map : null
  const duration = days?.length ?? 0
  // Su avance, si es uno de los planes que está leyendo: los dos se ven igual.
  const mine = isActive
    ? r.loading ? null : { read: r.completedCount, percent: r.percent, endsOn: r.endsOn, day: r.displayDay, finished: r.planFinished }
    : isSecond && savedMap && duration ? planProgress(savedMap, duration, todayLocalISO()) : null
  const currentDay = isActive ? r.displayDay : mine?.day ?? null
  const { readCount, finished, nextDay, pickedDay } = placeFrom(savedMap)
  // El vistazo: dos días antes de donde va, o los tres primeros si todavía no empezó.
  const place = currentDay ?? nextDay
  const peekSize = place ? PEEK : 3
  const peekStart = place ? Math.max(1, Math.min(place - 2, duration - PEEK + 1)) : 1
  const collapsed = !allDays && duration > peekSize + 2
  const firstShown = collapsed ? peekStart : windowStart
  const windowEnd = Math.min(duration, firstShown + (collapsed ? peekSize : WINDOW_SIZE) - 1)
  // Los que quedaron sin marcar antes de hoy, con la misma cuenta que el aviso de Hoy. A
  // quien va adelantado no se le dice que falta algo.
  const behind = isActive && !r.loading && !(r.displayDay > r.todayDay) ? r.behind : 0
  const missing = onlyMissing && behind > 0
  const visibleDays = missing
    ? days?.filter((d) => d.day_number < Math.min(r.todayDay, duration) && !r.completed.has(d.day_number)).slice(0, WINDOW_SIZE)
    : days?.filter((d) => d.day_number >= firstShown && d.day_number <= windowEnd)

  useEffect(() => {
    if (!days || currentDay == null) return
    setWindowStart(Math.max(1, Math.min(currentDay - 7, Math.max(1, days.length - WINDOW_SIZE + 1))))
  }, [days, currentDay])

  // Al abrir la lista entera, centrar en pantalla dónde vas leyendo (una sola vez).
  useEffect(() => {
    if (scrolled.current || !allDays || !days || currentDay == null) return
    if (todayRef.current) {
      // Si tu día ya se ve entero (arriba de la tab bar), no mover la página: el
      // centrado le cortaba el título a quien va en los primeros días.
      const rect = todayRef.current.getBoundingClientRect()
      const visible = rect.top >= 0 && rect.bottom <= window.innerHeight - 96
      if (!visible) todayRef.current.scrollIntoView({ block: 'center' })
      scrolled.current = true
    }
  }, [days, currentDay, windowStart, allDays])

  // Desde «Ponerme al día»: la lista de los que faltan, a la vista.
  const ready = Boolean(days) && behind > 0
  const arrived = useRef(false)
  useEffect(() => {
    if (!state?.missing || !ready || arrived.current) return
    arrived.current = true
    listRef.current?.scrollIntoView({ block: 'start' })
  }, [state, ready])

  // Marcar o desmarcar el día tocado. Lo leído antes lleva la fecha en que tocaba (o ayer):
  // con la de hoy sumaría al día de hoy.
  async function saveDay(day, read, when) {
    const yesterday = addDaysISO(todayLocalISO(), -1)
    const due = isActive ? addDaysISO(profile.plan_start_date, day - 1) : yesterday
    const on = when === 'before' ? (due < yesterday ? due : yesterday) : todayLocalISO()
    if (isActive) return r.toggleDay(day, read, on) // optimista: si falla, avisa la pantalla
    await saveDayRead(user.id, planId, day, read, undefined, on)
    const map = new Map(savedMap)
    if (read) map.set(day, on)
    else map.delete(day)
    setSaved({ planId, map })
  }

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
  // en el plan activo, PlanDaySheet).
  async function fixDays({ planId: id, day, rewind }) {
    if (day > 1) await markDaysRead(user.id, id, day - 1)
    if (rewind) await rewindPlanTo(id, day)
  }

  // Cambiar, sumar o volver a empezar ya contesta la tarjeta de año nuevo de Hoy.
  const answerNewYear = () => user && saveNewYearAnswer(user.id, todayLocalISO().slice(0, 4))

  // `second`: sumarlo como segundo plan, sin tocar el principal.
  async function activate({ day, rewind, second = false }) {
    setSaving(true)
    setSaveFailed(false)
    setPreviousFailed(null)
    const planStart = resumeDay ? startDateForDay(resumeDay) : todayLocalISO()
    // Activar un plan abre un ciclo nuevo para las notas del diario (migración 0033).
    // Si era el segundo, se intercambian: el principal de antes queda de segundo.
    const { error } = await updateProfile(
      second
        ? { second_plan_id: planId }
        : {
            active_plan_id: planId,
            plan_start_date: planStart,
            ...(isSecond ? { second_plan_id: profile.active_plan_id } : {}),
            ...nextCyclePatch(profile),
          }
    )
    // Si no se guardó, nos quedamos acá (con el diálogo abierto, si lo hay) y se
    // avisa: nunca navegar a Hoy como si el plan hubiera cambiado.
    if (error) {
      setSaving(false)
      setSaveFailed(true)
      return
    }
    answerNewYear()
    // Ya es tu plan principal: seguirlo además como lectura del grupo lo
    // duplicaría en Hoy.
    if (!second && fromGroup?.following && (resumeDay ?? 1) === fromGroup.day) {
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

  // Volver a empezar desde el día 1, hoy. Lo leído pasa al archivo (sigue contando).
  async function restart() {
    setSaving(true)
    setSaveFailed(false)
    try {
      // Una marca que esperaba conexión subiría después, sobre la vuelta nueva.
      await flushQueue(user.id)
      await restartPlan(planId, { second: isSecond })
      await refreshProfile()
      answerNewYear()
    } catch {
      setSaving(false)
      setSaveFailed(true)
      return
    }
    if (!alive.current) return
    setSaving(false)
    setConfirm(null)
    navigate('/')
  }

  function askRestart() {
    setSaveFailed(false)
    const switching = !isActive && !isSecond && Boolean(profile?.active_plan_id)
    setConfirm({
      title: t('planes.restartTitle', { name: plan ? planName(t, plan) : '' }),
      message: [t('planes.restartMsg'), switching && pauseNote()].filter(Boolean).join(' '),
      label: t('planes.rewindConfirm'),
      run: restart,
    })
  }

  // Dejarlo por ahora, sea el principal o el segundo: espera en «Para retomar».
  const { leaveMainPlan, leaveSecondPlan } = useLeaveReading()
  async function leave() {
    setSaving(true)
    setSaveFailed(false)
    await (isActive ? leaveMainPlan(planName(t, plan), r.completedCount > 0, group?.name) : leaveSecondPlan(planName(t, plan), savedMap?.size > 0, group?.name))
    if (alive.current) setSaving(false)
  }

  // El plan de ahora, al cambiar: cómo se llama y dónde se retoma. Terminado, no queda nada en pausa.
  const pauseNote = () => (r.plan && !r.planFinished ? t('planes.pauseNote', { name: planName(t, r.plan) }) : null)

  async function onActivateClick(second = false) {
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
    const from = placeFrom(map)
    const start = { day: from.pickedDay, rewind: dayChosen && hasReadFrom(map, from.pickedDay), second }
    // Sumar un segundo no cambia nada del principal: se pregunta solo si reemplaza a
    // otro segundo o si suelta marcas.
    const replacing = second && secondId != null
    const switching = !second && Boolean(profile?.active_plan_id)
    if (!switching && !replacing && !start.rewind) return activate(start)
    // El texto se arma acá y no cambia mientras se guarda.
    const name = head ? planName(t, head) : ''
    setConfirm({
      title: switching
        ? t('planes.changeTitle', { name })
        : replacing
          ? t('planes.replaceSecondTitle', { name })
          : t('planes.rewindTitle', { day: start.day }),
      message: replacing
        ? [t('planes.replaceSecondMsg'), start.rewind && t('planes.rewindMsg'), start.rewind && t('planes.backKeepsDays')].filter(Boolean).join(' ')
        : isSecond
          ? t('planes.swapMsg')
          : [confirmMessage(from, start, switching), start.rewind && t('planes.backKeepsDays'), switching && pauseNote()].filter(Boolean).join(' '),
      label: switching ? t('planes.change') : replacing ? t('planes.addConfirm') : t('planes.rewindConfirm'),
      run: () => activate(start),
    })
  }

  // Lo que va a pasar, dicho antes de confirmar.
  function confirmMessage({ finished, nextDay }, { day, rewind }, switching) {
    if (rewind) return t(switching ? 'planes.switchRewind' : 'planes.rewindMsg', { day })
    if (day) return t('planes.switchDay', { day })
    if (finished) return t('planes.switchFinished')
    return nextDay ? t('planes.switchReturn', { day: nextDay }) : t('planes.switchDay', { day: 1 })
  }

  // ¿Hay algo que volver a empezar? Con un plan terminado lo ofrece Hoy, con su festejo.
  const started = isActive
    ? !r.planFinished && (r.completedCount > 0 || dayNumberFor(profile.plan_start_date) > 1)
    : readCount > 0 && !finished
  const canRestart = canPair && Boolean(user) && !fromGroup && started
  // Terminado: la acción es volver a leerlo (en el activo lo ofrece Hoy, con su festejo).
  const again = canPair && Boolean(user) && !fromGroup && finished && !isActive && pickedDay == null

  // Desde la tarjeta de año nuevo de Hoy: la pregunta se abre sola, una vez.
  const asked = useRef(false)
  useEffect(() => {
    if (!state?.restart || asked.current || !plan || r.loading || !canRestart) return
    asked.current = true
    askRestart()
  })

  const minutes = head ? planMinutes[head.slug] : null
  const from = { from: { to: `/planes/${planId}`, label: plan ? planName(t, plan) : t('common.plan') } }
  const name = head ? planName(t, head) : t('common.plan')
  const withGroup = Boolean(group && !isActive && !isSecond)

  return (
    <div className="pt-2">
      <BackLink to="/lecturas" label={t('nav.lecturas')} />

      <div className="desk plan-desk">
      <div>
      {isActive || isSecond ? (
        <>
          <div className="mt-4 flex items-center gap-5" data-cover-open="">
            {head && <PlanCover plan={head} className="w-[96px]" />}
            <div className="min-w-0 flex-1">
              <h1 className="text-balance break-words text-[1.75rem] font-bold leading-[1.12] tracking-tight text-ink">{name}</h1>
              {head && mine && (mine.finished || mine.day != null) && (
                <p className="mt-2 text-row tabular-nums text-ink-soft">
                  {mine.finished ? t('hoy.planCompleted') : t('lecturas.planMeta', { day: mine.day, total: head.duration_days })}
                  {!mine.finished && mine.percent > 0 && ` · ${mine.percent}\u00a0%`}
                </p>
              )}
            </div>
          </div>
          {head && mine && !mine.finished && (
            <PlanProgress big read={mine.read} percent={mine.percent} endsOn={mine.endsOn} behind={behind > 0} />
          )}
          {behind > 0 && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 text-callout text-ink-soft">
              {t('hoy.behind', { count: behind })}
              <button type="button" onClick={() => setCatchingUp(true)} className="min-h-11 font-semibold text-accent-ink">
                {t('catchUp.open')}
              </button>
            </p>
          )}
        </>
      ) : (
        <>
          <div className="mt-4 flex items-center gap-5" data-cover-open="">
            {head && <PlanCover plan={head} className="w-[124px]" />}
            <div className="min-w-0 flex-1">
              <h1 className="text-balance break-words text-[1.75rem] font-bold leading-[1.12] tracking-tight text-ink">{name}</h1>
              {head && (
                <p className="mt-2 text-callout leading-snug text-ink-soft">
                  <span className="block">{durationLabel(t, head.duration_days)}</span>
                  {minutes && <span className="block">{t('planes.minutesPerDay', { n: minutes })}</span>}
                  {(finished || readCount > 0) && (
                    <span className="block font-semibold text-accent-ink">
                      {finished ? t('planes.alreadyFinished') : t('planes.daysRead', { count: readCount })}
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>
          {head?.description && <p className="mt-6 text-row leading-relaxed text-ink">{planDescription(t, head)}</p>}
          <PlanIntro slug={head?.slug} className="mt-7" />
        </>
      )}

      {withGroup && (
        <div className={`${groupTone(group.id)} mt-6`}>
          <p className="text-row font-semibold text-ink">{t('planes.withGroup', { group: group.name })}</p>
          {fromGroup?.id !== group.id && (
            <button type="button" onClick={() => navigate(`/grupos/${group.id}`, { state: from })} className="btn btn-start btn-primary mt-4">
              {t('reading.goToGroup')}
            </button>
          )}
          {plan && !ownToo && (
            <button type="button" onClick={() => setOwnToo(true)} className="text-action mt-1 text-ink-soft">
              {t('planes.onMyOwnToo')}
            </button>
          )}
        </div>
      )}

      {(isActive || isSecond || (groupPlans && (!withGroup || ownToo))) && (
      <>
      {/* Engancharse a un plan ya empezado es la excepción: un enlace debajo del
          botón, que abre el día (abierto de entrada si se llega desde un grupo). */}
      {!isActive && !isSecond && plan && pickedDay != null && (
        <div className="mt-6">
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

      {/* Acción. En el plan de hoy ya leído no hay nada que empujar: quedan los días. */}
      {plan && !(isActive && !r.planFinished && r.completed.has(r.displayDay)) && (
        <button
          type="button"
          onClick={() => (again ? askRestart() : isActive && r.planFinished ? navigate('/planes', { state: from }) : isSecond ? navigate(`/planes/${planId}/lectura`) : onActivateClick())}
          disabled={saving || checking}
          aria-busy={saving || checking}
          className={`btn btn-start mt-6 ${isActive && r.planFinished ? 'btn-tint' : 'btn-primary'}`}
        >
          {again ? t('planes.readAgain') : isActive ? (r.planFinished ? t('hoy.chooseAnotherPlan') : r.displayDay == null ? t('planes.goToday') : t('planes.readDay', { day: r.displayDay })) : isSecond ? t(nextDay || !readCount ? 'planes.readDay' : 'planes.openReading', { day: nextDay ?? 1 }) : saving
            ? t('planes.activating')
            : nextDay && pickedDay == null
              ? t('planes.resumeAt', { day: nextDay })
              : t(canPair && profile?.active_plan_id && !fromGroup && !finished ? 'planes.makeMain' : 'planes.startToday')}
        </button>
      )}
      {/* Dos planes a la vez: se ofrece a quien ya tiene uno. */}
      {canPair && plan && profile?.active_plan_id && !isActive && !isSecond && !fromGroup && !finished && (
        <button
          type="button"
          onClick={() => onActivateClick(true)}
          disabled={saving || checking}
          className="btn btn-start btn-tint mt-3"
        >
          {t('planes.addSecond')}
        </button>
      )}
      {!isActive && !isSecond && plan && pickedDay == null && (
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
      {canRestart && !isSecond && !isActive && !again && (
        <button type="button" onClick={askRestart} disabled={saving} className="text-action mt-1 text-ink-soft">
          {t('planes.restart')}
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
      </>
      )}

      </div>

      {/* Los días: un vistazo; la lista entera, a un toque. */}
      <div className="plan-days">
      <div ref={listRef} className="scroll-mt-4" />
      {!loadError && (
        <SectionLabel
          className="mt-9"
          action={
            /* Planes largos (M'Cheyne, Cronológico, Oficio Diario...) no se recorren
               a mano: un salto directo al día evita scrollear cientos de filas. */
            allDays && !missing && duration > 30 ? (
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
                <button type="submit" className="min-h-11 min-w-11 px-2 text-body font-semibold text-accent-ink">
                  {t('planes.jumpGo')}
                </button>
              </form>
            ) : null
          }
        >
          {t(missing ? 'planes.missingDays' : collapsed && !place && !(isActive && r.planFinished) ? 'planes.firstDays' : collapsed ? 'planes.theseDays' : 'planes.readingsPerDay')}
        </SectionLabel>
      )}
      {days && (isActive || isSecond) && (
        <p className="mb-1 text-body leading-snug text-ink-soft">{t('planes.tapDay')}</p>
      )}
      {r.readWriteError && isActive && <InlineError message={t('hoy.readWriteError')} className="my-2" />}
      {days === null && !loadError && <SkeletonRows count={5} />}
      {loadError && <RetryError message={t('planes.detailLoadError')} onRetry={load} />}
      {days && !missing && !collapsed && windowStart > 1 && (
        <button
          type="button"
          className="btn btn-secondary my-3"
          onClick={() => setWindowStart(Math.max(1, windowStart - WINDOW_SIZE))}
        >
          {t('planes.previousDays')}
        </button>
      )}
      {visibleDays && <ol className={ROWS}>
        {visibleDays.map((d) => {
          const isCurrent = d.day_number === currentDay
          const Row = isActive || isSecond ? 'button' : 'div'
          const unmarked = behind > 0 && d.day_number < Math.min(r.todayDay, duration) && !r.completed.has(d.day_number)
          const read = isActive ? r.completed.has(d.day_number) : Boolean(savedMap?.has(d.day_number))
          return (
            <li
              key={d.day_number}
              id={`plan-day-${d.day_number}`}
              ref={isCurrent ? todayRef : undefined}
              tabIndex={-1}
              aria-current={isCurrent ? 'step' : undefined}
              className={isCurrent ? '-mx-3 rounded-input bg-accent-tint px-3' : ''}
            >
              <Row {...(Row === 'button' ? { type: 'button', disabled: !isActive && !savedMap, onClick: () => setOpenDay(d) } : {})} className="flex min-h-[52px] w-full items-start gap-3 py-3.5 text-left">
              <span className={`w-16 shrink-0 whitespace-nowrap text-body leading-6 tabular-nums ${isCurrent ? 'font-semibold text-accent-ink' : 'text-ink-soft'}`}>
                {t('planes.dayN', { n: d.day_number })}
              </span>
              <span className={`min-w-0 flex-1 text-callout leading-6 text-ink ${isCurrent ? 'font-semibold' : ''}`}>
                {passageLine(d.refs, locale, Infinity)}
                {unmarked && !missing && <span className="block text-meta font-medium text-ink-soft">{t('planes.unmarked')}</span>}
              </span>
              {read && (
                <span role="img" aria-label={t('hoy.read')} className="flex h-6 shrink-0 items-center text-accent-ink">
                  <CheckIcon size={18} strokeWidth={2.6} />
                </span>
              )}
              </Row>
            </li>
          )
        })}
      </ol>}
      {days && (missing || collapsed) && (
        <button
          type="button"
          onClick={() => {
            setOnlyMissing(false)
            if (!missing) setAllDays(true)
          }}
          className="mt-1 min-h-11 text-callout font-semibold text-accent-ink"
        >
          {t(missing ? 'planes.backToAll' : 'planes.allDays')}
        </button>
      )}
      {days && !missing && !collapsed && windowEnd < duration && (
        <button
          type="button"
          className="btn btn-secondary mt-3"
          onClick={() => setWindowStart(Math.min(duration - WINDOW_SIZE + 1, windowStart + WINDOW_SIZE))}
        >
          {t('planes.nextDays')}
        </button>
      )}

      </div>

      {plan && (isSecond || (isActive && (!r.planFinished || (canPair && !secondId)))) && (
        <section className="mt-9">
          <SectionLabel className="mb-0">{t('planes.changeSomething')}</SectionLabel>
          <div className={ROWS}>
            {isActive && !r.planFinished && r.displayDay != null && (
              <RoomRow title={t('planes.otherDay')} sub={t('planes.otherDayHelp')} onClick={() => setDayOpen(true)} />
            )}
            {isActive && !r.planFinished && <RoomRow title={t('lecturas.changePlan')} sub={t('planes.changeHelp')} to="/planes" state={from} />}
            {isActive && canPair && !secondId && (
              <RoomRow title={t('addReading.title')} sub={t('planes.addAnotherHelp')} onClick={() => setAdding(true)} />
            )}
            {isSecond && <RoomRow title={t('planes.makeMain')} onClick={() => onActivateClick()} disabled={saving || checking} />}
            {canRestart && <RoomRow title={t('planes.restart')} sub={t('planes.restartHelp')} onClick={askRestart} disabled={saving} />}
            {(isSecond || !r.planFinished) && <RoomRow title={t('planes.dropSecond')} sub={t('planes.changeHelp')} onClick={leave} disabled={saving} end={null} />}
          </div>
          {isSecond && <p className="mt-3 text-body leading-snug text-ink-soft">{t('planes.secondHelp')}</p>}
        </section>
      )}
      </div>

      {openDay && (
        <PlanDayMarkSheet
          day={openDay.day_number}
          refs={openDay.refs}
          read={isActive ? r.completed.has(openDay.day_number) : Boolean(savedMap?.has(openDay.day_number))}
          onSave={(read, when) => saveDay(openDay.day_number, read, when)}
          onClose={() => setOpenDay(null)}
        />
      )}
      {catchingUp && (
        <CatchUpSheet
          r={r}
          onCatchUp={() => {
            setCatchingUp(false)
            setOnlyMissing(true)
            requestAnimationFrame(() => listRef.current?.scrollIntoView({ block: 'start' }))
          }}
          onClose={() => setCatchingUp(false)}
        />
      )}
      {dayOpen && <PlanDaySheet plan={plan} day={r.displayDay} onSaved={() => reloadReading.current()} onClose={() => setDayOpen(false)} />}
      {adding && (
        <Suspense fallback={null}>
          <AddReadingSheet onClose={() => setAdding(false)} onAdded={() => navigate('/')} from={from.from} />
        </Suspense>
      )}
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={saving ? '…' : confirm.label}
          busy={saving}
          error={saveFailed ? t('common.saveError') : null}
          onConfirm={confirm.run}
          onCancel={() => {
            setConfirm(null)
            setSaveFailed(false)
          }}
        />
      )}
    </div>
  )
}
