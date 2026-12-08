import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { getPrayerDeck, addIntercession, markPrayerReviewed, addPrayerUpdate, updatePrayer } from '../lib/db.js'
import { needsReview, reviewReason, DAILY_PRAYERS } from '../lib/prayerExpiry.js'
import { markPrayedToday } from '../lib/prayedToday.js'
import { HeartIcon, XIcon } from '../components/icons.jsx'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import RetryError from '../components/RetryError.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import InlineError from '../components/InlineError.jsx'
import { inputStyle } from '../components/formStyles.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'

// Igual a --dur-moment (tokens.css): la ficha se va y llega la siguiente.
const PRAYER_TRANSITION_MS = 500

function BreathingLabel({ done, doneText, children }) {
  return (
    <span className="relative inline-grid min-h-[1.25em] place-items-center">
      <span
        aria-hidden={done}
        className={`col-start-1 row-start-1 flex items-center justify-center gap-2 transition-opacity duration-moment ease-standard ${
          done ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {children}
      </span>
      <span
        aria-hidden={!done}
        className={`col-start-1 row-start-1 transition-opacity duration-moment ease-standard ${
          done ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {doneText}
      </span>
    </span>
  )
}

// "Orar ahora" (Feature 3) — el hábito de orar con la misma mecánica que Hoy: una
// ficha por vez, una acción primaria por estado, un cierre que respira. Recorre
// primero mis pedidos; después pregunta si quiero acompañar los pedidos de mis
// grupos. NO agrega backend: usa el mazo de db.js, la intercesión existente y el
// reloj de revisión. La oración NO se gamifica: el cierre confirma que el momento
// pasó, sin puntajes ni racha.
export default function OrarAhora() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const navigate = useNavigate()
  // Desde Hoy ("Tu día") se vuelve a Hoy; si no, a Oración.
  const backTo = useLocation().state?.from ?? '/oracion'
  const online = useOnlineStatus()
  const fmtD = (iso) => fmtDate(iso, locale, { day: 'numeric', month: 'short' })
  const fmtLongD = (iso) => fmtDate(iso, locale, { day: 'numeric', month: 'long' })

  const [deck, setDeck] = useState(null) // null = cargando
  const [error, setError] = useState(false)
  const [idx, setIdx] = useState(0)
  const [phase, setPhase] = useState('mine')
  const [interceded, setInterceded] = useState(0) // cuántas veces sumé mi oración
  const [leaving, setLeaving] = useState(false)
  const [pressedAction, setPressedAction] = useState(null)
  const [actionError, setActionError] = useState(false)
  // Mazo del día acotado (DAILY_PRAYERS por tanda); «Orar por todos» lo abre.
  const [all, setAll] = useState(false)
  // Pedidos que marqué respondidos en esta ronda: el cierre invita a contar cómo.
  const [answeredHere, setAnsweredHere] = useState([])
  // «Contar cómo sigue» sin salir de la ronda: una hoja con el cuadro de novedades.
  const [telling, setTelling] = useState(null) // pedido | null
  const [tellBody, setTellBody] = useState('')
  const [tellSaving, setTellSaving] = useState(false)
  const [tellCloseRef, closeTell, tellClosing] = useSheetCloseRef()
  const [tellError, setTellError] = useState(false)
  const transitionTimer = useRef(null)

  // Depende del id, no del objeto: si la sesión se renueva (volver de otra app),
  // no se reinicia la ronda de oración.
  const uid = user?.id
  const load = useCallback(async () => {
    if (!uid) return
    setError(false)
    try {
      setDeck(await getPrayerDeck(uid))
      setIdx(0)
      setPhase('mine')
      setInterceded(0)
      setActionError(false)
      setAll(false)
      setAnsweredHere([])
    } catch {
      setError(true)
    }
  }, [uid])

  useEffect(() => {
    load()
  }, [load])

  useEffect(
    () => () => {
      if (transitionTimer.current) window.clearTimeout(transitionTimer.current)
    },
    []
  )

  // Al cambiar de ficha, subir arriba (fichas largas dejan scroll).
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [idx])

  function close() {
    navigate(backTo)
  }

  if (error) {
    return (
      <div className="pt-2">
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close')}
          className="-ml-2 mb-3 flex h-11 w-11 items-center justify-center text-ink-soft"
        >
          <XIcon size={22} />
        </button>
        <RetryError message={t('oracion.loadError')} onRetry={load} />
      </div>
    )
  }
  if (deck === null) {
    return (
      <div className="pt-2">
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close')}
          className="-ml-2 mb-3 flex h-11 w-11 items-center justify-center text-ink-soft"
        >
          <XIcon size={22} />
        </button>
        <SkeletonDetail />
      </div>
    )
  }

  if (deck.length === 0) {
    return (
      <EmptyState icon={<HeartIcon size={32} />} title={t('orar.empty.title')} text={t('orar.empty.text')}>
        <button type="button" onClick={close} className="btn btn-primary inline-block px-8">
          {t('orar.back')}
        </button>
      </EmptyState>
    )
  }

  const mineFull = deck.filter((p) => p.mine)
  const groupFull = deck.filter((p) => !p.mine)
  const mineDeck = all ? mineFull : mineFull.slice(0, DAILY_PRAYERS)
  const groupDeck = all ? groupFull : groupFull.slice(0, DAILY_PRAYERS)
  const activeDeck = phase === 'groups' ? groupDeck : mineDeck
  const completedMine = phase === 'mine' && idx >= mineDeck.length
  const askGroups = completedMine && groupDeck.length > 0
  const done = (phase === 'groups' && idx >= groupDeck.length) || (completedMine && groupDeck.length === 0)
  const completedCount = phase === 'groups'
    ? mineDeck.length + Math.min(interceded, groupDeck.length)
    : Math.min(idx, mineDeck.length)

  function advance(afterAction, action = 'next') {
    if (leaving) return
    if (typeof afterAction === 'function') afterAction()
    setPressedAction(action)
    setLeaving(true)
    transitionTimer.current = window.setTimeout(() => {
      setIdx((i) => i + 1)
      setLeaving(false)
      setPressedAction(null)
    }, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : PRAYER_TRANSITION_MS + 60)
  }

  // Optimista pero honesto: la ficha avanza en el mismo toque y el guardado corre
  // en paralelo. Si falla, la ficha vuelve y se avisa con orar.actionError.
  function undoAdvance(i, { prayed = false } = {}) {
    window.clearTimeout(transitionTimer.current)
    setIdx(i)
    setLeaving(false)
    setPressedAction(null)
    if (prayed) setInterceded((c) => Math.max(0, c - 1))
    setActionError(true)
  }

  function pray() {
    if (!online || leaving) return
    const card = activeDeck[idx]
    const i = idx
    setActionError(false)
    setInterceded((c) => c + 1)
    advance(null, 'primary')
    addIntercession(card.id, user.id)
      .then(() => markPrayedToday(user.id, card.title))
      .catch(() => undoAdvance(i, { prayed: true }))
  }
  function stillSame() {
    if (!online || leaving) return
    const card = activeDeck[idx]
    const i = idx
    setActionError(false)
    advance(null, 'primary')
    markPrayerReviewed(card.id)
      .then(() => markPrayedToday(user.id, card.title))
      .catch(() => undoAdvance(i))
  }

  // «Fue respondido»: optimista como el resto; el cierre invita a contar cómo.
  function markAnswered() {
    if (!online || leaving) return
    const card = activeDeck[idx]
    const i = idx
    setActionError(false)
    setAnsweredHere((list) => [...list, { id: card.id, title: card.title }])
    advance(null, 'answered')
    updatePrayer(card.id, { status: 'answered', answered_at: new Date().toISOString() })
      .then(() => markPrayedToday(user.id, card.title))
      .catch(() => {
        setAnsweredHere((list) => list.filter((x) => x.id !== card.id))
        undoAdvance(i)
      })
  }

  function openTell() {
    if (!online || leaving) return
    setTellBody('')
    setTellError(false)
    setTelling(activeDeck[idx])
  }
  // Contar cómo sigue también cuenta como haberlo mirado: reinicia el reloj.
  async function saveTell() {
    const body = tellBody.trim()
    // tellClosing: ya se guardó y la hoja se está yendo; otro Enter no duplica.
    if (!body || tellSaving || !telling || tellClosing()) return
    setTellSaving(true)
    setTellError(false)
    try {
      await addPrayerUpdate(telling.id, user.id, body)
      markPrayerReviewed(telling.id).catch(() => {})
      markPrayedToday(user.id, telling.title)
      // La hoja baja primero; después pasa la ficha.
      closeTell(() => {
        setTelling(null)
        setTellBody('')
        advance(null, 'told')
      })
    } catch {
      setTellError(true)
    } finally {
      setTellSaving(false)
    }
  }

  function startGroupPrayer() {
    setIdx(0)
    setPhase('groups')
  }
  // «Por hoy no»: tus pedidos ya los oraste, así que cierra con el ✦ (en versión
  // quieta, sin intercesiones) en lugar de salir sin cierre.
  function skipGroups() {
    setIdx(groupDeck.length)
    setPhase('groups')
  }

  if (askGroups) {
    return (
      <div className="flex min-h-[calc(100dvh-56px)] flex-col pt-2 lg:min-h-0">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={close}
            aria-label={t('common.close')}
            className="-ml-2 flex h-11 w-11 items-center justify-center text-ink-soft"
          >
            <XIcon size={22} />
          </button>
        </div>
        <div className="prayer-card-enter flex flex-1 flex-col justify-center py-7 lg:mx-auto lg:w-full lg:max-w-[440px]">
          <article className="card flex min-h-[360px] flex-col items-center justify-center px-6 py-7 text-center">
            <div className="flex flex-col items-center justify-center gap-5">
              <p className="text-caption font-semibold uppercase tracking-wide text-accent-ink">
                {t('orar.groupsPrompt.eyebrow')}
              </p>
              <div className="mx-auto max-w-[340px] space-y-3">
                <h1 className="text-detail font-bold leading-tight tracking-tight text-ink">
                  {t('orar.groupsPrompt.title')}
                </h1>
                <p className="text-callout leading-relaxed text-ink-soft">
                  {t('orar.groupsPrompt.text', { count: groupDeck.length })}
                </p>
              </div>
            </div>
          </article>
        </div>
        <div className="action-bar">
          <div className="space-y-2 lg:mx-auto lg:max-w-[440px]">
            <button type="button" onClick={startGroupPrayer} className="btn btn-primary">
              {t('orar.groupsPrompt.primary')}
            </button>
            <button type="button" onClick={skipGroups} className="btn btn-secondary">
              {t('orar.groupsPrompt.secondary')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Cierre: una línea quieta, el ✦ de la app. Sin puntajes ni racha.
  if (done) {
    return (
      <div className="flex min-h-[calc(100dvh-56px)] flex-col pt-2 lg:min-h-0">
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <span aria-hidden="true" className="text-[1.75rem] text-accent-ink">
            ✦
          </span>
          <h1 className="mt-4 text-detail font-bold tracking-tight text-ink">
            {t('orar.done.title', { count: completedCount })}
          </h1>
          <p className="mt-2 max-w-[300px] text-body leading-relaxed text-ink-soft">
            {interceded > 0 ? t('orar.done.shared') : t('orar.done.quiet')}
          </p>
          {/* Lo que marqué respondido en esta ronda: contar cómo, cuando quiera. */}
          {answeredHere.length > 0 && (
            <div className="mt-7 w-full max-w-[360px] text-left">
              <p className="mb-2 px-1 text-label font-semibold uppercase tracking-wide text-ink-soft">
                {t('orar.done.answeredLabel')}
              </p>
              <ul className="card divide-y divide-hairline">
                {answeredHere.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/oracion/${a.id}`, {
                          state: { from: { to: '/oracion', label: t('nav.oracion') } },
                        })
                      }
                      className="flex min-h-[3.5rem] w-full flex-col justify-center px-4 py-2 text-left"
                    >
                      <span className="line-clamp-2 text-row font-medium leading-[1.3] text-ink">{a.title}</span>
                      <span className="mt-0.5 text-meta font-semibold text-accent-ink">{t('orar.done.tellAnswer')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="action-bar">
          <div className="lg:mx-auto lg:max-w-[440px]">
            <button type="button" onClick={close} className="btn btn-secondary">
              {t('orar.back')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  const p = activeDeck[idx]
  const isLast = idx === activeDeck.length - 1
  // En los pedidos de grupo, el botón primario ES una oración registrada ("X está
  // orando por tu pedido" lo ve el autor): se llama como lo que hace. Pasar sin
  // orar es una acción aparte y callada.
  const groupLabel = isLast ? t('orar.prayedForLast') : t('orar.prayedFor')
  const currentActionLabel = actionError
    ? t('common.retry')
    : p.mine
      ? t('oracion.stillSame')
      : groupLabel
  // Mis pedidos que piden volver a mirarlos: la ficha pregunta cómo siguen.
  const asks = p.mine && needsReview(p)
  const reason = asks ? reviewReason(p) : null
  const fullCount = phase === 'groups' ? groupFull.length : mineFull.length
  const canOpenAll = !all && idx === 0 && fullCount > DAILY_PRAYERS
  const eyebrow = p.mine ? null : p.group?.name
  const meta = p.mine
    ? t('orar.myRequestMeta', { date: fmtLongD(p.created_at) })
    : t('orar.groupRequestMeta', { name: p.author_name ?? t('common.someone'), date: fmtLongD(p.created_at) })

  return (
    <div className="flex min-h-[calc(100dvh-56px)] flex-col pt-2 lg:min-h-0">
      {/* Header: cerrar + avance. El mismo lugar en toda la sesión. */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={close}
          aria-label={t('common.close')}
          className="-ml-2 flex h-11 w-11 items-center justify-center text-ink-soft"
        >
          <XIcon size={22} />
        </button>
        <span className="text-label tabular-nums text-ink-soft">
          {t('orar.progress', { n: idx + 1, total: activeDeck.length })}
        </span>
        {/* Anuncia la ficha nueva sin mover el foco (el botón de abajo sigue donde
            estaba): «2 de 6 · título». */}
        <span role="status" className="sr-only">
          {t('orar.progress', { n: idx + 1, total: activeDeck.length })} · {p.title}
        </span>
      </div>
      <div className="mx-auto mt-3 h-1.5 w-28 overflow-hidden rounded-full bg-surface-alt" aria-hidden="true">
        {/* scaleX y no width: el avance se mueve sin recalcular el layout. */}
        <span
          className="progress-fill block h-full rounded-full bg-accent transition-transform duration-base ease-standard"
          style={{ '--progress': (idx + 1) / activeDeck.length }}
        />
      </div>
      {/* El mazo del día es corto a propósito; quien quiera, los ora todos. */}
      {canOpenAll && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mx-auto mt-1 flex min-h-11 items-center px-2 text-meta font-semibold text-accent-ink"
        >
          {t('orar.prayAll', { count: fullCount })}
        </button>
      )}

      {/* Una nota por pedido: centrada, personal, con el mínimo cromo posible. */}
      <div
        key={p.id}
        className="prayer-card-enter flex flex-1 flex-col justify-center gap-3 py-7 lg:mx-auto lg:w-full lg:max-w-[440px]"
      >
        {eyebrow && (
          <p className="text-center text-caption font-semibold uppercase tracking-wide text-accent-ink">
            {eyebrow}
          </p>
        )}
        <article
          className={`card flex min-h-[360px] flex-col items-center justify-center px-6 py-7 text-center transition-[opacity,transform] duration-moment ease-standard ${
            leaving ? 'translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
          <div className="flex flex-col items-center justify-center gap-7">
            <div className="w-full space-y-5">
              <div className="mx-auto max-w-[340px] space-y-4">
                <h1 className="text-detail font-bold leading-tight tracking-tight text-ink">{p.title}</h1>
                {p.description && (
                  <p className="whitespace-pre-line text-row leading-relaxed text-ink">{p.description}</p>
                )}
                {reason && (
                  <p className="text-callout leading-relaxed text-ink-soft">
                    {t(reason.key, reason.params)}.
                    <br />
                    <span className="font-semibold text-ink">{t('orar.howIsIt')}</span>
                  </p>
                )}
              </div>

              {/* Última actualización ("cómo sigue"): le da al momento de oración
                  lo fresco del pedido. Solo si el autor contó algo. */}
              {p.latest_update && (
                <div className="mx-auto max-w-[330px] pt-2">
                  <div className="mx-auto mb-4 h-px w-12 bg-hairline"  />
                  <p className="text-label font-semibold uppercase tracking-wide text-ink-soft">
                    {t('prayerDetail.updates')}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-body leading-relaxed text-ink-soft">
                    {p.latest_update.body}
                  </p>
                  <p className="mt-2 text-caption text-ink-soft">
                    {fmtD(p.latest_update.created_at)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </article>
        <p
          className={`text-center text-label text-ink-soft transition-[opacity,transform] duration-moment ease-standard ${
            leaving ? 'translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
          {meta}
        </p>
      </div>

      {/* Una sola acción: orar/revisar este pedido y pasar al siguiente. */}
      <div className="action-bar">
        <div className="lg:mx-auto lg:max-w-[440px]">
          {p.mine ? (
            <button
              type="button"
              onClick={stillSame}
              disabled={!online || leaving}
              aria-busy={leaving}
              aria-label={pressedAction === 'primary' ? t('orar.amen') : currentActionLabel}
              className={`btn btn-primary flex items-center justify-center ${
                pressedAction === 'primary' ? 'prayer-action-breathe' : ''
              }`}
            >
              <BreathingLabel done={pressedAction === 'primary'} doneText={t('orar.amen')}>
                {currentActionLabel}
              </BreathingLabel>
            </button>
          ) : (
            <button
              type="button"
              onClick={pray}
              disabled={!online || leaving}
              aria-busy={leaving}
              aria-label={pressedAction === 'primary' && !isLast ? t('orar.keepPraying') : currentActionLabel}
              className={`btn btn-primary flex items-center justify-center gap-2 ${
                pressedAction === 'primary' ? 'prayer-action-breathe' : ''
              }`}
            >
              <BreathingLabel done={pressedAction === 'primary'} doneText={t('orar.keepPraying')}>
                {currentActionLabel}
              </BreathingLabel>
            </button>
          )}
          {/* Mis pedidos: cerrar el ciclo sin salir de la ronda. */}
          {p.mine && (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5">
              <button
                type="button"
                onClick={openTell}
                disabled={!online || leaving}
                className="min-h-11 text-body font-medium text-ink-soft disabled:opacity-50"
              >
                {t('prayerDetail.addUpdate')}
              </button>
              <button
                type="button"
                onClick={markAnswered}
                disabled={!online || leaving}
                className="min-h-11 text-body font-medium text-ink-soft disabled:opacity-50"
              >
                {t('orar.wasAnswered')}
              </button>
              <button
                type="button"
                onClick={() => advance(null, 'skip')}
                disabled={leaving}
                className="min-h-11 text-body font-medium text-ink-soft"
              >
                {t('orar.skip')}
              </button>
            </div>
          )}
          {!p.mine && (
            <button
              type="button"
              onClick={() => advance(null, 'skip')}
              disabled={leaving}
              className="mt-1 block min-h-11 w-full text-center text-body font-medium text-ink-soft"
            >
              {t('orar.skip')}
            </button>
          )}
          {actionError && (
            <p className="mt-2 text-center text-label text-danger" role="alert">
              {t('orar.actionError')}
            </p>
          )}
        </div>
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
          <p className="mb-3 text-row font-medium leading-[1.3] text-ink">{telling.title}</p>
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
