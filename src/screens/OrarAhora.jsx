import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { getPrayerDeck, addIntercession, recordPrayed } from '../lib/db.js'
import { DAILY_PRAYERS, orderMyDeck, prayerQueue } from '../lib/prayerRound.js'
import { markPrayedToday } from '../lib/prayedToday.js'
import { readCache } from '../lib/memCache.js'
import { groupTone } from '../lib/groupTone.js'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import RetryError from '../components/RetryError.jsx'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'

// Igual a --dur-moment (tokens.css): un pedido se va y llega el siguiente.
const PRAYER_TRANSITION_MS = 500
// Al llegar un pedido, los botones quedan en el mismo lugar que en el anterior: el segundo
// toque de un doble toque caería sobre OTRO. Se ignora lo que llega antes de que se pueda
// haber leído.
const ARRIVAL_GUARD_MS = 350
const QUIET = 'min-h-11 min-w-11 text-body font-semibold disabled:opacity-50'

// Orar — un pedido por vez, a pantalla completa: «Amén» o «Pasar», y nada más. Contar cómo
// sigue o que hubo respuesta vive en el pedido. Sin cuenta ni barra de avance: no es una
// tarea que se completa. La ronda es corta (DAILY_PRAYERS) y el cierre ofrece seguir. La
// sala de un grupo la abre solo con los pedidos de ese grupo (state.scope).
export default function OrarAhora() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const navigate = useNavigate()
  const { state } = useLocation()
  const backTo = state?.from ?? '/oracion'
  const online = useOnlineStatus()

  const [queue, setQueue] = useState(null) // null = cargando
  const [error, setError] = useState(false)
  const [idx, setIdx] = useState(0)
  const [stop, setStop] = useState(DAILY_PRAYERS) // dónde cierra esta tanda
  const [prayed, setPrayed] = useState(() => new Set()) // por cuáles dije «Amén»
  const [leaving, setLeaving] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const arrivedAt = useRef(0)
  const transitionTimer = useRef(null)

  // Depende de los id, no de los objetos: si la sesión se renueva (volver de otra app), no
  // se reinicia la ronda.
  const uid = user?.id
  const { kind, id: scopeId } = state?.scope ?? {}
  const load = useCallback(async () => {
    if (!uid) return
    setError(false)
    const start = (deck) => {
      setQueue(prayerQueue(deck, { kind, id: scopeId }))
      setIdx(0)
      setStop(DAILY_PRAYERS)
      setPrayed(new Set())
      setSaveError(false)
    }
    // Sin señal se puede orar igual, con los pedidos que ya estaban en la lista. Ni se
    // intenta la red: tarda varios segundos en rendirse.
    const c = readCache(`oracion:${uid}`)
    try {
      if (c && navigator.onLine === false) throw new Error('offline')
      start(await getPrayerDeck(uid))
    } catch {
      if (!c) return setError(true)
      const mine = orderMyDeck(c.mine.filter((p) => p.status === 'active'))
      start([...c.groupPrayers.map((p) => ({ ...p, mine: false })), ...mine.map((p) => ({ ...p, mine: true }))])
    }
  }, [uid, kind, scopeId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => () => window.clearTimeout(transitionTimer.current), [])

  useEffect(() => {
    window.scrollTo(0, 0)
    arrivedAt.current = performance.now()
  }, [idx, stop])

  // `back`: por dónde se había llegado a la sala, para que su miga lo siga diciendo.
  const close = () => navigate(backTo, state?.back ? { state: { from: state.back } } : undefined)
  const backLabel = t(backTo === '/' ? 'orar.backToday' : backTo.startsWith('/grupos') ? 'orar.backGroup' : 'orar.back')

  const end = Math.min(stop, queue?.length ?? 0)
  const done = queue !== null && idx >= end
  const p = queue?.[idx]
  // El color del grupo: toda la ronda si es la suya; si no, en los pedidos que vienen de él.
  const tone = kind === 'group' ? groupTone(scopeId) : !done && p && !p.mine ? groupTone(p.shared_group_id) : ''
  const frame = `flex min-h-[calc(100dvh-56px)] flex-col pt-2 lg:mx-auto lg:min-h-[min(720px,calc(100dvh-56px))] lg:max-w-[520px] ${tone}`

  // Todavía no se toma otro toque: el pedido se está yendo o recién llegó.
  const blocked = () => leaving || performance.now() - arrivedAt.current < ARRIVAL_GUARD_MS

  function advance(amen = false) {
    setSaveError(false)
    setPressed(amen)
    setLeaving(true)
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    transitionTimer.current = window.setTimeout(() => {
      setIdx((i) => i + 1)
      setLeaving(false)
      setPressed(false)
    }, still ? 0 : PRAYER_TRANSITION_MS + 60)
  }

  // Optimista pero honesto: avanza en el mismo toque y el guardado corre en paralelo. Si
  // falla, vuelve a ese pedido y lo dice.
  function amen() {
    if (blocked()) return
    const card = p
    const i = idx
    setPrayed((s) => new Set(s).add(card.id))
    advance(true)
    // Sin señal la oración vale igual: no hay nada que guardar más que «hoy oré».
    if (!online) return markPrayedToday(uid, card.title)
    const noted = recordPrayed(uid, card.id)
    ;(card.mine ? noted : Promise.all([addIntercession(card.id, uid), noted.catch(() => {})]))
      .then(() => markPrayedToday(uid, card.title))
      .catch(() => {
        window.clearTimeout(transitionTimer.current)
        setIdx(i)
        setLeaving(false)
        setPressed(false)
        setPrayed((s) => new Set([...s].filter((id) => id !== card.id)))
        setSaveError(true)
      })
  }

  const leaveButton = (
    <button type="button" onClick={close} className={`${QUIET} text-ink`}>
      {t('orar.endHere')}
    </button>
  )

  if (error || queue === null) {
    return (
      <div className="pt-2">
        {leaveButton}
        <div className="mt-6">{error ? <RetryError message={t('oracion.loadError')} onRetry={load} /> : <SkeletonDetail />}</div>
      </div>
    )
  }

  if (queue.length === 0) {
    return (
      <div className={frame}>
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="text-[2.25rem] font-bold leading-[1.08] tracking-[-0.025em] text-ink">{t('orar.empty.title')}</h1>
          <p className="mt-4 text-section leading-snug text-ink-soft">{t('orar.empty.text')}</p>
        </div>
        <button type="button" onClick={close} className="btn btn-primary">
          {backLabel}
        </button>
      </div>
    )
  }

  // Cierre: «Amén.» y nada más que hacer. Sin puntajes ni racha.
  if (done) {
    return (
      <div className={frame}>
        <div className="content-in flex flex-1 flex-col justify-center py-10">
          <h1 className="text-[4.5rem] font-bold leading-none tracking-[-0.04em] text-ink">{t('orar.done.amen')}</h1>
          <p className="mt-5 text-[1.375rem] leading-snug text-ink-soft">
            {prayed.size > 0 ? t('orar.done.hands', { count: prayed.size }) : t('orar.done.later')}
          </p>
        </div>
        <div className="pb-2">
          <button type="button" onClick={() => !blocked() && close()} className="btn btn-primary">
            {backLabel}
          </button>
          {queue.length > end && (
            <button type="button" onClick={() => !blocked() && setStop((n) => n + DAILY_PRAYERS)} className={`${QUIET} mt-2 w-full text-accent-ink`}>
              {t('orar.more')}
            </button>
          )}
        </div>
      </div>
    )
  }

  const author = p.author_name ?? t('common.someone')
  const step = `transition-[opacity,transform] duration-moment ease-standard ${leaving ? 'translate-y-1 opacity-0' : ''}`

  return (
    <div className={frame}>
      <div className="flex items-center justify-between">
        {leaveButton}
        {/* Anuncia el pedido nuevo sin mover el foco: «Amén» sigue donde estaba. */}
        <span role="status" className="sr-only">{p.title}</span>
        <button type="button" onClick={() => !blocked() && advance()} disabled={leaving} className={`${QUIET} text-right text-ink-soft`}>
          {t('orar.skip')}
        </button>
      </div>

      <div key={p.id} className="prayer-card-enter flex flex-1 flex-col justify-center py-10">
        <article className={step}>
          <p className="text-section leading-snug text-ink-soft">
            {p.mine ? t('orar.yourRequest') : p.group?.name ? t('orar.fromGroup', { name: author, group: p.group.name }) : author}
          </p>
          <h1
            className={`mt-4 break-words font-bold tracking-[-0.03em] text-ink ${
              p.title.length > 60 ? 'text-[2rem] leading-[1.12]' : 'text-[2.75rem] leading-[1.04]'
            }`}
          >
            {p.title}
          </h1>
          {p.description && p.description.trim().toLowerCase() !== p.title.trim().toLowerCase() && (
            <p className="mt-5 whitespace-pre-line break-words text-[1.25rem] leading-normal text-ink">{p.description}</p>
          )}
          {/* Lo último que se contó: lo fresco del pedido. */}
          {p.latest_update && (
            <p className="mt-5 whitespace-pre-line break-words text-[1.25rem] leading-normal text-ink-soft">
              {fmtDate(p.latest_update.created_at, locale, { day: 'numeric', month: 'long' })}: {p.latest_update.body}
            </p>
          )}
        </article>
      </div>

      <div className="action-bar">
        <button
          type="button"
          onClick={amen}
          disabled={leaving}
          aria-busy={leaving}
          className={`btn btn-primary !py-5 !text-[1.25rem] !opacity-100 ${pressed ? 'prayer-action-breathe !bg-accent-action' : ''}`}
        >
          {saveError ? t('common.retry') : t('orar.amen')}
        </button>
        {/* Siempre ocupa su lugar: «Amén» no se mueve de un pedido al otro. */}
        <p className={`mt-2 flex min-h-11 items-center justify-center text-center text-body leading-snug lg:justify-start lg:text-left ${saveError ? 'text-danger' : 'text-ink-soft'}`} role={saveError ? 'alert' : undefined}>
          {saveError ? t('orar.actionError') : p.mine ? null : t(online ? 'orar.willKnow' : 'orar.wontKnow', { name: author })}
        </p>
      </div>
    </div>
  )
}
