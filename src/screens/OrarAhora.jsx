import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { getPrayerDeck, addIntercession, markPrayerReviewed, recordPrayed, addPrayerUpdate, updatePrayer } from '../lib/db.js'
import { DAILY_PRAYERS, needsReview, orderMyDeck, reviewReason } from '../lib/prayerExpiry.js'
import { prayerQueue } from '../lib/prayerRound.js'
import { markPrayedToday } from '../lib/prayedToday.js'
import { readCache } from '../lib/memCache.js'
import { groupTone } from '../lib/groupTone.js'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import RetryError from '../components/RetryError.jsx'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import InlineError from '../components/InlineError.jsx'
import { inputStyle } from '../components/formStyles.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'

// Igual a --dur-moment (tokens.css): un pedido se va y llega el siguiente.
const PRAYER_TRANSITION_MS = 500
// Al llegar un pedido, los botones quedan en el mismo lugar que en el anterior: el segundo
// toque de un doble toque caería sobre OTRO. Se ignora lo que llega antes de que se pueda
// haber leído.
const ARRIVAL_GUARD_MS = 350
const QUIET = 'min-h-11 min-w-11 text-body font-semibold disabled:opacity-50'

// Orar — un pedido por vez, a pantalla completa, y un solo botón: «Amén». Sin cuenta ni
// barra de avance: no es una tarea que se completa. La ronda es corta (DAILY_PRAYERS) y el
// cierre ofrece seguir. Quién la abre dice por quién se ora (state.scope, ver prayerRound).
export default function OrarAhora() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const navigate = useNavigate()
  const { state } = useLocation()
  const backTo = state?.from ?? '/oracion'
  const scope = state?.scope ?? null
  const online = useOnlineStatus()

  const [queue, setQueue] = useState(null) // null = cargando
  const [error, setError] = useState(false)
  const [idx, setIdx] = useState(0)
  const [stop, setStop] = useState(DAILY_PRAYERS) // dónde cierra esta tanda
  const [prayed, setPrayed] = useState(() => new Set()) // por cuáles dije «Amén»
  const [leaving, setLeaving] = useState(false)
  const [pressed, setPressed] = useState(false)
  // false | 'amen' | 'answered': qué paso no se guardó.
  const [actionError, setActionError] = useState(false)
  // Los que marqué «Hubo respuesta» en esta ronda ({ id, title, idx }): el cierre invita a
  // contar qué pasó, y cada uno se puede deshacer.
  const [answeredHere, setAnsweredHere] = useState([])
  const [undoingId, setUndoingId] = useState(null)
  const [undoErrorId, setUndoErrorId] = useState(null)
  // El guardado de cada respuesta, para que deshacer espere su turno.
  const answerSaves = useRef(new Map())
  const arrivedAt = useRef(0)
  const titleRef = useRef(null)
  const focusTitle = useRef(false)
  const [telling, setTelling] = useState(null) // pedido | null
  const [tellBody, setTellBody] = useState('')
  const [tellSaving, setTellSaving] = useState(false)
  const [tellCloseRef, closeTell, tellClosing] = useSheetCloseRef()
  const [tellError, setTellError] = useState(false)
  const transitionTimer = useRef(null)

  // Depende de los id, no de los objetos: si la sesión se renueva (volver de otra app), no
  // se reinicia la ronda.
  const uid = user?.id
  const { kind, id: scopeId } = scope ?? {}
  const load = useCallback(async () => {
    if (!uid) return
    setError(false)
    const start = (deck) => {
      setQueue(prayerQueue(deck, { kind, id: scopeId }))
      setIdx(0)
      setStop(DAILY_PRAYERS)
      setPrayed(new Set())
      setActionError(false)
      setAnsweredHere([])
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
    // Al deshacer, el botón tocado desaparece: el foco va al pedido que volvió.
    if (focusTitle.current) titleRef.current?.focus({ preventScroll: true })
    focusTitle.current = false
  }, [idx, stop])

  // `back`: por dónde se había llegado al pedido, para que su miga lo siga diciendo.
  const close = () => navigate(backTo, state?.back ? { state: { from: state.back } } : undefined)
  const backLabel =
    backTo === '/'
      ? t('orar.backToday')
      : backTo.startsWith('/grupos/')
        ? t('orar.backGroup')
        : /^\/oracion\/\d/.test(backTo)
          ? t('orar.backRequest')
          : t('orar.back')

  const end = Math.min(stop, queue?.length ?? 0)
  const done = queue !== null && idx >= end
  const p = queue?.[idx]
  // El color del grupo: toda la ronda si es la suya; si no, en los pedidos que vienen de él.
  const from = done && kind === 'one' ? queue[0] : p
  const tone = kind === 'group' ? groupTone(scopeId) : from && !from.mine && (!done || kind === 'one') ? groupTone(from.shared_group_id) : ''
  const frame = `flex min-h-[calc(100dvh-56px)] flex-col pt-2 lg:mx-auto lg:min-h-[min(720px,calc(100dvh-56px))] lg:max-w-[520px] ${tone}`

  // Todavía no se toma otro toque: el pedido se está yendo, recién llegó, o se está
  // deshaciendo una respuesta (que puede volver al anterior).
  const blocked = () => leaving || undoingId !== null || performance.now() - arrivedAt.current < ARRIVAL_GUARD_MS
  const disabled = leaving || undoingId !== null

  function advance(amen = false) {
    setActionError(false)
    setUndoErrorId(null)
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
  function comeBack(card, i, step) {
    window.clearTimeout(transitionTimer.current)
    setIdx(i)
    setLeaving(false)
    setPressed(false)
    setPrayed((s) => new Set([...s].filter((id) => id !== card.id)))
    setActionError(step)
  }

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
      .catch(() => comeBack(card, i, 'amen'))
  }

  function markAnswered() {
    if (!online || blocked()) return
    const card = p
    const i = idx
    setAnsweredHere((list) => [...list, { id: card.id, title: card.title, idx: i }])
    advance()
    const save = updatePrayer(card.id, { status: 'answered', answered_at: new Date().toISOString() })
    answerSaves.current.set(card.id, save)
    save
      .then(() => markPrayedToday(uid, card.title))
      .catch(() => {
        setAnsweredHere((list) => list.filter((x) => x.id !== card.id))
        comeBack(card, i, 'answered')
      })
  }

  // A diferencia del resto, espera la respuesta antes de mover nada: si falla, el pedido
  // sigue respondido de verdad y la pantalla lo sigue diciendo.
  async function undoAnswered(item) {
    if (!online || blocked()) return
    setUndoingId(item.id)
    setUndoErrorId(null)
    try {
      // Primero que termine de guardarse la marca: si los dos se cruzaran en la red podría
      // ganar «respondido». Si la marca falló, ya se volvió al pedido.
      const marked = await answerSaves.current.get(item.id)?.then(() => true, () => false)
      if (!marked) return
      await updatePrayer(item.id, { status: 'active', answered_at: null })
      setAnsweredHere((list) => list.filter((x) => x.id !== item.id))
      if (idx === item.idx + 1) {
        focusTitle.current = true
        setIdx(item.idx)
      }
    } catch {
      setUndoErrorId(item.id)
    } finally {
      setUndoingId(null)
    }
  }

  function openTell() {
    if (!online || blocked()) return
    setTellBody('')
    setTellError(false)
    setTelling(p)
  }
  // Contar cómo sigue también cuenta como haberlo mirado: reinicia el reloj.
  async function saveTell() {
    const body = tellBody.trim()
    // tellClosing: ya se guardó y la hoja se está yendo; otro Enter no duplica.
    if (!body || tellSaving || !telling || tellClosing()) return
    setTellSaving(true)
    setTellError(false)
    try {
      const row = await addPrayerUpdate(telling.id, uid, body)
      markPrayerReviewed(telling.id).catch(() => {})
      const { id } = telling
      // La hoja baja y el pedido sigue ahí, con lo que se contó: falta orar por él.
      closeTell(() => {
        setTelling(null)
        setQueue((q) =>
          q.map((x) => (x.id === id ? { ...x, latest_update: row ?? { body, created_at: new Date().toISOString() }, last_reviewed_at: new Date().toISOString(), expires_at: null } : x))
        )
      })
    } catch {
      setTellError(true)
    } finally {
      setTellSaving(false)
    }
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
    const more = queue.length > end
    return (
      <div className={frame}>
        <div className="content-in flex flex-1 flex-col justify-center py-10">
          <h1 className="text-[4.5rem] font-bold leading-none tracking-[-0.04em] text-ink">{t('orar.done.amen')}</h1>
          <p className="mt-5 text-[1.375rem] leading-snug text-ink-soft">
            {prayed.size > 0 ? t('orar.done.hands', { count: prayed.size }) : t('orar.done.later')}
          </p>
          {answeredHere.length > 0 && (
            <section className="tone-gold mt-10 rounded-[28px] bg-accent-tint px-5 py-4 text-accent-ink">
              <h2 className="text-body font-semibold">{t('oracion.answeredSection')}</h2>
              <ul className="divide-y divide-hairline">
                {answeredHere.map((a) => (
                  <li key={a.id} className="py-3">
                    <p className="line-clamp-3 break-words text-section font-semibold leading-snug">{a.title}</p>
                    <div className="flex gap-6">
                      <button
                        type="button"
                        onClick={() => navigate(`/oracion/${a.id}`, { state: { from: { to: '/oracion', label: t('nav.oracion') } } })}
                        className={QUIET}
                      >
                        {t('orar.done.tellAnswer')}
                      </button>
                      <button
                        type="button"
                        onClick={() => undoAnswered(a)}
                        disabled={!online || undoingId !== null}
                        aria-busy={undoingId === a.id}
                        aria-label={`${t('common.undo')}: ${a.title}`}
                        className={QUIET}
                      >
                        {t('common.undo')}
                      </button>
                    </div>
                    <InlineError message={undoErrorId === a.id ? t('orar.actionError') : null} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="pb-2">
          <button type="button" onClick={() => !blocked() && close()} className="btn btn-primary">
            {backLabel}
          </button>
          {more && (
            <button type="button" onClick={() => !blocked() && setStop((n) => n + DAILY_PRAYERS)} className={`${QUIET} mt-2 w-full text-accent-ink`}>
              {t('orar.more')}
            </button>
          )}
        </div>
      </div>
    )
  }

  const reason = p.mine && needsReview(p) ? reviewReason(p) : null
  const author = p.author_name ?? t('common.someone')
  const last = answeredHere[answeredHere.length - 1]
  const justAnswered = last && idx === last.idx + 1 ? last : null
  const step = `transition-[opacity,transform] duration-moment ease-standard ${leaving ? 'translate-y-1 opacity-0' : ''}`

  return (
    <div className={frame}>
      <div className="flex items-center justify-between">
        {leaveButton}
        {/* Anuncia el pedido nuevo sin mover el foco: «Amén» sigue donde estaba. */}
        <span role="status" className="sr-only">{p.title}</span>
        <button type="button" onClick={() => !blocked() && advance()} disabled={disabled} className={`${QUIET} text-right text-ink-soft`}>
          {t('orar.skip')}
        </button>
      </div>

      {justAnswered && (
        <div className="mt-1">
          <div role="status" className="flex flex-wrap items-center gap-x-3 text-body text-ink-soft">
            <span>{t('orar.markedAnswered')}</span>
            <button
              type="button"
              onClick={() => undoAnswered(justAnswered)}
              disabled={!online || disabled}
              aria-busy={undoingId === justAnswered.id}
              className={`${QUIET} text-accent-ink`}
            >
              {t('common.undo')}
            </button>
          </div>
          <InlineError message={undoErrorId === justAnswered.id ? t('orar.actionError') : null} className="mt-0" />
        </div>
      )}

      <div key={p.id} className="prayer-card-enter flex flex-1 flex-col justify-center py-10">
        <article className={step}>
          <p className="text-section leading-snug text-ink-soft">
            {p.mine ? t('orar.yourRequest') : p.group?.name ? t('orar.fromGroup', { name: author, group: p.group.name }) : author}
          </p>
          <h1
            ref={titleRef}
            tabIndex={-1}
            className={`mt-4 break-words font-bold tracking-[-0.03em] text-ink outline-none ${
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
          {reason && (
            <p className="mt-5 text-row leading-snug text-ink-soft">
              {t(reason.key, reason.params)}. <span className="font-semibold text-ink">{t('orar.howIsIt')}</span>
            </p>
          )}
        </article>
      </div>

      <div className="action-bar">
        <button
          type="button"
          onClick={amen}
          disabled={disabled}
          aria-busy={leaving}
          className={`btn btn-primary !py-5 !text-[1.25rem] !opacity-100 ${pressed ? 'prayer-action-breathe !bg-accent-action' : ''}`}
        >
          {actionError === 'amen' ? t('common.retry') : t('orar.amen')}
        </button>
        {p.mine ? (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-8">
            <button type="button" onClick={openTell} disabled={!online || disabled} className={`${QUIET} text-accent-ink`}>
              {t('prayerDetail.addUpdate')}
            </button>
            <button type="button" onClick={markAnswered} disabled={!online || disabled} className={`${QUIET} text-accent-ink`}>
              {t('orar.wasAnswered')}
            </button>
          </div>
        ) : (
          <p className="mt-2 flex min-h-11 items-center justify-center text-center text-body leading-snug text-ink-soft">
            {t(online ? 'orar.willKnow' : 'orar.wontKnow', { name: author })}
          </p>
        )}
        {actionError && (
          <p className="mt-1 text-center text-body text-danger" role="alert">
            {t('orar.actionError')}
          </p>
        )}
      </div>

      {telling && (
        <Sheet
          title={t('prayerDetail.addUpdate')}
          onCancel={() => setTelling(null)}
          closeRef={tellCloseRef}
          dirty={!!tellBody.trim()}
          footer={
            <button
              type="button"
              className="btn btn-primary"
              onClick={saveTell}
              disabled={!tellBody.trim() || tellSaving || !online}
              aria-busy={tellSaving}
            >
              {tellSaving ? t('common.saving') : t('common.save')}
            </button>
          }
        >
          <p className="mb-3 text-section font-semibold leading-snug text-ink">{telling.title}</p>
          <textarea
            autoFocus
            value={tellBody}
            onChange={(e) => setTellBody(e.target.value)}
            maxLength={1000}
            rows={4}
            placeholder={t(telling.visibility === 'private' ? 'prayerDetail.updatePlaceholderPrivate' : 'prayerDetail.updatePlaceholder')}
            aria-label={t('prayerDetail.addUpdate')}
            className="w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
            style={inputStyle}
          />
          <InlineError message={tellError ? t('common.saveError') : null} />
        </Sheet>
      )}
    </div>
  )
}
