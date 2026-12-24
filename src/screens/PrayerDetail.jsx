import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { HeartIcon, CheckIcon, PlusIcon, LockIcon, PeopleIcon } from '../components/icons.jsx'
import BackLink from '../components/BackLink.jsx'
import Avatars from '../components/Avatars.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import RetryError from '../components/RetryError.jsx'
import PrayerSheet from './PrayerSheet.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import {
  getPrayerDetail,
  addIntercession,
  removeIntercession,
  getMyGroups,
  addPrayerUpdate,
  deletePrayerUpdate,
  markPrayerReviewed,
  updatePrayer,
  deletePrivateAnswer,
} from '../lib/db.js'
import { keepMyTaps, tapBlocked, tapClock, withMyPrayer } from '../lib/prayerTaps.js'
import { needsReview, reviewReason, reviewedPatch } from '../lib/prayerExpiry.js'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { inputStyle } from '../components/formStyles.js'
import InlineError from '../components/InlineError.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import TestimonyReactions from '../components/TestimonyReactions.jsx'
import Switch from '../components/Switch.jsx'
import { useContentIn } from '../lib/motion.js'
import CountTick from '../components/CountTick.jsx'

// Detalle de un pedido compartido con "Estoy orando por esto" (Fase 2, F2-A).
// Lo abren los miembros desde "De mis grupos"; el autor lo ve sin el botón pero
// con el conteo de quiénes oran (así "se entera" sin push, modelo pull).

// Tarjeta «Respuesta» (revisión 2026-12-07, etapa 2): el único lugar para cerrar
// el ciclo del pedido. Activo → «¿Ya fue respondido?» con el botón para marcarlo.
// Respondido → «¿Cómo respondió Dios?», que sirve también para pedidos privados
// (queda solo para el autor). En un pedido compartido, un switch (apagado por
// defecto) decide si la ve el grupo. Lo no compartido vive en la tabla
// prayer_answer_private (0046), que solo lee el autor; un trigger lo garantiza.
// Sin esa migración, la RLS por fila dejaría leer la columna `testimony` a todo
// el grupo: en ese caso (private_answer === undefined) la respuesta de un pedido
// compartido siempre se comparte y se avisa antes de escribir.
// «Volver a activo» siempre a mano.
function AnswerCard({ data, isAuthor, online, fmtLongD, onMarkAnswered, markingAnswered, markAnsweredError, onUndo, undoing, undoError, justAnswered, onSaved }) {
  const { t } = usePreferences()
  const isShared = data.visibility === 'shared'
  const groupName = data.group?.name ?? t('common.grupo')
  const privateReady = data.private_answer !== undefined
  const current = data.testimony_shared ? data.testimony ?? '' : data.private_answer ?? data.testimony ?? ''
  const hasText = !!current.trim()
  const canChoose = isShared && privateReady
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState(current)
  // Ante la duda, menos exposición: arranca sin compartir.
  const [share, setShare] = useState(hasText ? !!data.testimony_shared : false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)

  if (!isAuthor) {
    if (data.status !== 'answered' || !data.testimony_shared || !hasText) return null
    return (
      <section className="card mt-4 px-5 py-5" aria-labelledby="answer-title">
        <SectionLabel id="answer-title" className="mb-0">{t('prayerDetail.answerHeading')}</SectionLabel>
        <p className="mt-2.5 whitespace-pre-line text-callout leading-[1.6] text-ink">{data.testimony}</p>
        {data.reactions && (
          <TestimonyReactions key={data.id} prayerId={data.id} initial={data.reactions} isAuthor={false} />
        )}
      </section>
    )
  }

  if (data.status === 'active') {
    return (
      <section className="card mt-4 p-4" aria-labelledby="answer-title">
        <SectionLabel id="answer-title" className="mb-1">{t('prayerDetail.answeredQuestion')}</SectionLabel>
        <p className="text-body leading-snug text-ink-soft">{t('prayerDetail.answeredQuestionHelp')}</p>
        <button
          type="button"
          onClick={onMarkAnswered}
          disabled={markingAnswered || !online}
          className="btn btn-secondary mt-3"
          style={{ opacity: markingAnswered || !online ? 0.55 : 1 }}
        >
          {markingAnswered ? t('prayerDetail.markingAnswered') : t('prayerDetail.markAnswered')}
        </button>
        {markAnsweredError && <InlineError message={t('prayerDetail.markAnsweredError')} className="mt-2 text-center" />}
      </section>
    )
  }

  async function save() {
    if (saving) return
    setSaving(true)
    setSaveError(false)
    const body = text.trim() || null
    const shared = isShared && !!body && (canChoose ? share : true)
    const patch = {
      testimony: body,
      testimony_shared: shared,
      testimony_shared_at: shared ? data.testimony_shared_at ?? new Date().toISOString() : null,
    }
    try {
      if (!body && privateReady && data.private_answer) await deletePrivateAnswer(data.id)
      // El trigger de la base muda a la tabla privada lo que no se comparte.
      await updatePrayer(data.id, patch)
      onSaved(
        privateReady
          ? { ...patch, testimony: shared ? body : null, private_answer: shared ? null : body }
          : patch
      )
      setWriting(false)
    } catch {
      setSaveError(true)
    } finally {
      setSaving(false)
    }
  }

  const showEditor = writing || !hasText
  // Recién marcado: la tarjeta entra con moment-in (el momento del pedido) y el
  // rótulo «Respondido el…» aparece con un fundido dur-base. Al volver a la
  // pantalla, quietos.
  return (
    <section className={`card mt-4 p-4 ${justAnswered ? 'moment-in-now' : ''}`} aria-labelledby="answer-title">
      <SectionLabel id="answer-title" className="mb-1">{t('prayerDetail.answerHeading')}</SectionLabel>
      <p className={`text-body font-medium text-accent-ink ${justAnswered ? 'content-in' : ''}`}>
        {t('prayerDetail.answeredOnLong', { date: fmtLongD(data.answered_at || data.created_at) })}
      </p>

      {showEditor ? (
        <div className="mt-3">
          <label htmlFor="answer-text" className="block text-callout font-semibold text-ink">
            {t('prayerDetail.howAnswered')}
          </label>
          {/* Quién la va a ver, antes de escribir (si no hay elección). */}
          {!canChoose && (
            <p className="mt-0.5 text-meta leading-snug text-ink-soft">
              {isShared ? t('prayerDetail.answerSharedHelp', { group: groupName }) : t('prayerDetail.testimonyPrivate')}
            </p>
          )}
          <textarea
            id="answer-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            rows={4}
            placeholder={t('prayerSheet.testimonyPlaceholder')}
            className="mt-2 w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
            style={inputStyle}
          />
          {canChoose && (
            <>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-callout text-ink">{t('prayerSheet.shareWith', { group: groupName })}</span>
                <Switch on={share} onChange={setShare} label={t('prayerSheet.shareTestimonyLabel', { group: groupName })} />
              </div>
              <p className="text-meta leading-snug text-ink-soft">
                {share ? t('prayerDetail.answerSharedHelp', { group: groupName }) : t('prayerDetail.testimonyPrivate')}
              </p>
            </>
          )}
          {saveError && <InlineError message={t('common.saveError')} className="mt-2" />}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving || !online || (!text.trim() && !hasText)}
              aria-busy={saving}
              className="btn btn-primary"
            >
              {saving ? t('common.saving') : t('common.save')}
            </button>
            {hasText && (
              <button
                type="button"
                onClick={() => {
                  setWriting(false)
                  setText(current)
                  setShare(!!data.testimony_shared)
                  setSaveError(false)
                }}
                className="btn btn-secondary"
              >
                {t('common.cancel')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <p className="mt-3 whitespace-pre-line text-callout leading-[1.6] text-ink">{current}</p>
          {data.testimony_shared && data.reactions && (
            <TestimonyReactions key={data.id} prayerId={data.id} initial={data.reactions} isAuthor />
          )}
          {/* Solo se afirma lo que es cierto: privado si el pedido es privado. */}
          {(data.testimony_shared || !isShared || privateReady) && (
            <p className="mt-3 text-meta text-ink-soft">
              {data.testimony_shared
                ? t('prayerDetail.testimonySharedWith', { group: groupName })
                : t('prayerDetail.testimonyPrivate')}
            </p>
          )}
          <button
            type="button"
            onClick={() => setWriting(true)}
            className="mt-1 inline-flex min-h-11 items-center px-1 text-body font-semibold text-accent-ink"
          >
            {t('prayerDetail.editAnswer')}
          </button>
        </>
      )}

      <div className="mt-3 border-t border-hairline pt-1">
        <button
          type="button"
          onClick={onUndo}
          disabled={undoing || !online}
          className="inline-flex min-h-11 items-center px-1 text-body font-medium text-ink-soft"
          style={{ opacity: undoing || !online ? 0.55 : 1 }}
        >
          {justAnswered ? t('prayerDetail.undoAnswered') : t('prayerDetail.backToActive')}
        </button>
        {undoError && <InlineError message={t('common.saveError')} className="mt-1" />}
      </div>
    </section>
  )
}

// «Volver a mirar»: la lista marca el pedido con ese rótulo; acá se entiende por
// qué volvió y se resuelve, sin tener que pasar por Orar ahora. Mismo motivo y
// misma pregunta que la ficha de la ronda.
function ReviewCard({ prayer, online, onTell, onKeepPraying, error }) {
  const { t } = usePreferences()
  const reason = reviewReason(prayer)
  return (
    <section className="card mt-4 p-4" aria-labelledby="review-title">
      <SectionLabel id="review-title" className="mb-1">{t('oracion.lookAgain')}</SectionLabel>
      <p className="text-callout leading-relaxed text-ink-soft">
        {t(reason.key, reason.params)}.
        <br />
        <span className="font-semibold text-ink">{t('orar.howIsIt')}</span>
      </p>
      <div className="mt-3 space-y-2 lg:flex lg:gap-2 lg:space-y-0">
        <button type="button" onClick={onTell} className="btn btn-primary">
          {t('prayerDetail.addUpdate')}
        </button>
        <button type="button" onClick={onKeepPraying} disabled={!online} className="btn btn-secondary disabled:opacity-50">
          {t('oracion.stillSame')}
        </button>
      </div>
      {error && <InlineError message={t('common.saveError')} className="mt-2 text-center" />}
    </section>
  )
}

export default function PrayerDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, profile } = useAuth()
  const { t, locale } = usePreferences()
  const online = useOnlineStatus()
  const fmtD = (iso) => fmtDate(iso, locale, { day: 'numeric', month: 'short' })
  const fmtLongD = (iso) => fmtDate(iso, locale, { day: 'numeric', month: 'long' })
  const [data, setData] = useState(null)
  // El detalle aparece en lugar de su esqueleto (no hay caché: siempre lo hubo).
  const contentIn = useContentIn(!!data)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [groups, setGroups] = useState([])
  // Historia del pedido: composer del autor + confirmación de borrado.
  // "Actualizar" desde Oración abre directo el composer de novedades.
  const [adding, setAdding] = useState(!!location.state?.openUpdate)
  const [updateBody, setUpdateBody] = useState('')
  const [savingUpdate, setSavingUpdate] = useState(false)
  const [updateError, setUpdateError] = useState(false)
  const [confirmDeleteUpdate, setConfirmDeleteUpdate] = useState(null) // update | null
  const [markingAnswered, setMarkingAnswered] = useState(false)
  const [markAnsweredError, setMarkAnsweredError] = useState(false)
  // "Deshacer" solo se ofrece justo después de marcar: es la vuelta a mano del toque.
  const [justAnswered, setJustAnswered] = useState(false)
  const [undoing, setUndoing] = useState(false)
  const [undoError, setUndoError] = useState(false)
  const [intercessionError, setIntercessionError] = useState(false)
  const [deleteUpdateError, setDeleteUpdateError] = useState(false)
  const [reviewError, setReviewError] = useState(false)
  const titleRef = useRef(null)

  const load = useCallback(async () => {
    setError(null)
    const since = tapClock()
    try {
      const p = await getPrayerDetail(Number(id), user?.id)
      // Si vengo de tocar «Orar» en la sala y todavía se está guardando, acá también se ve.
      setData(keepMyTaps([p], { user_id: user?.id, display_name: t('common.you') }, since)[0])
    } catch {
      setError(t('prayerDetail.loadError'))
    }
  }, [id, user, t])

  useEffect(() => {
    load()
  }, [load])

  // Carga grupos solo si el usuario es autor (necesario para abrir PrayerSheet en edición).
  useEffect(() => {
    if (user) getMyGroups(user.id).then(setGroups).catch(() => {})
  }, [user])

  async function toggle() {
    // tapBlocked: un doble toque no deshace lo que acaba de hacer (ver prayerTaps.js).
    if (!online || !data || data.status !== 'active' || tapBlocked(user.id, data.id)) return
    setBusy(true)
    setIntercessionError(false)
    const praying = !data.i_intercede
    const myName = profile?.display_name || t('common.you')
    const me = data.intercessors.find((x) => x.user_id === user.id) ?? { user_id: user.id, display_name: myName }
    // Optimista: reflejamos el cambio antes de la red.
    setData((d) => withMyPrayer(d, me, praying))
    try {
      await (praying ? addIntercession : removeIntercession)(data.id, user.id)
    } catch {
      // Se vuelve a lo que había, sin recargar: si lo que falló es la red, la
      // recarga también fallaría y taparía el pedido con la pantalla de error.
      setData((d) => withMyPrayer(d, me, !praying))
      setIntercessionError(true)
    } finally {
      setBusy(false)
    }
  }

  if (error) {
    return (
      <div className="pt-2">
        <BackLink to="/oracion" label={t('nav.oracion')} />
        <RetryError message={error} onRetry={load} />
      </div>
    )
  }
  if (!data) return <SkeletonDetail variant="prayer" />

  const { intercessors, intercessor_count: count, i_intercede } = data
  const isAuthor = data.user_id === user?.id
  // La más nueva arriba: lo primero que se busca es cómo sigue hoy. La consulta
  // las trae como cronología (de la más vieja a la más nueva).
  const updates = [...(data.updates ?? [])].reverse()
  // Con el cuadro de novedades abierto la tarjeta se retira: ya se está
  // contestando la pregunta, y el único botón lleno es Guardar.
  const showReview = isAuthor && !adding && needsReview(data)
  // Cómo respondió Dios vive solo en la tarjeta «Respuesta»; las novedades son «cómo sigue».
  const addUpdateLabel = t('prayerDetail.addUpdate')
  const displayAuthor = isAuthor ? t('common.you') : data.author_name ?? t('common.someone')

  let countLabel
  if (i_intercede) {
    countLabel = t('prayerDetail.prayingYouIncluded', { count })
  } else if (count > 0) {
    countLabel = t('prayerDetail.prayingForThis', { count })
  } else {
    countLabel = isAuthor ? t('prayerDetail.noneYet') : t('prayerDetail.beFirst')
  }

  const answerCard = (
    <AnswerCard
      key={`${data.id}-${data.status}`}
      data={data}
      isAuthor={isAuthor}
      online={online}
      fmtLongD={fmtLongD}
      onMarkAnswered={markAnswered}
      markingAnswered={markingAnswered}
      markAnsweredError={markAnsweredError}
      onUndo={undoAnswered}
      undoing={undoing}
      undoError={undoError}
      justAnswered={justAnswered}
      onSaved={(patch) => setData((d) => ({ ...d, ...patch }))}
    />
  )

  async function handleSheetSaved() {
    setEditing(false)
    try {
      await load()
    } catch {
      navigate('/oracion')
    }
  }

  // Agregar una actualización (solo el autor). Al contar cómo sigue, el pedido
  // queda acompañado: se reinicia el reloj para volver a sostenerlo más adelante.
  async function saveUpdate() {
    const body = updateBody.trim()
    if (!body || savingUpdate) return
    setSavingUpdate(true)
    setUpdateError(false)
    try {
      const row = await addPrayerUpdate(data.id, user.id, body)
      // El reloj se reinicia también acá, para que «Volver a mirar» se cierre ya.
      setData((d) => ({
        ...d,
        updates: [...d.updates, row],
        ...(d.status === 'active' ? reviewedPatch(d) : {}),
      }))
      setReviewError(false)
      setUpdateBody('')
      setAdding(false)
      if (data.status === 'active') markPrayerReviewed(data.id).catch(() => {})
    } catch {
      setUpdateError(true)
    } finally {
      setSavingUpdate(false)
    }
  }

  // «Seguir orando»: la tarjeta se va en el mismo toque; si no se pudo guardar,
  // vuelve con el aviso.
  async function keepPraying() {
    if (!online || !showReview) return
    const { last_reviewed_at, expires_at } = data
    setReviewError(false)
    setData((d) => ({ ...d, ...reviewedPatch(d) }))
    // El botón tocado desaparece: el foco pasa al título y no se pierde.
    titleRef.current?.focus({ preventScroll: true })
    try {
      await markPrayerReviewed(data.id)
    } catch {
      setData((d) => ({ ...d, last_reviewed_at, expires_at }))
      setReviewError(true)
    }
  }

  async function removeUpdate(u) {
    setConfirmDeleteUpdate(null)
    setDeleteUpdateError(false)
    const prev = data.updates
    // Optimista con reversión honesta: desaparece ya; si el borrado falla, vuelve.
    setData((d) => ({ ...d, updates: d.updates.filter((x) => x.id !== u.id) }))
    try {
      await deletePrayerUpdate(u.id)
    } catch {
      setData((d) => ({ ...d, updates: prev }))
      setDeleteUpdateError(true)
    }
  }

  async function markAnswered() {
    if (!isAuthor || data.status !== 'active' || markingAnswered) return
    setMarkingAnswered(true)
    setMarkAnsweredError(false)
    const answeredAt = data.answered_at ?? new Date().toISOString()
    try {
      await updatePrayer(data.id, { status: 'answered', answered_at: answeredAt })
      setData((d) => ({ ...d, status: 'answered', answered_at: answeredAt }))
      setJustAnswered(true)
    } catch {
      setMarkAnsweredError(true)
    } finally {
      setMarkingAnswered(false)
    }
  }

  async function undoAnswered() {
    if (!isAuthor || data.status !== 'answered' || undoing) return
    setUndoing(true)
    setUndoError(false)
    try {
      // Al volver a activo, la respuesta deja de mostrarse al grupo (si se vuelve a
      // marcar respondido, se comparte de nuevo solo al guardarla).
      const patch = { status: 'active', answered_at: null, testimony_shared: false, testimony_shared_at: null }
      await updatePrayer(data.id, patch)
      setData((d) => ({
        ...d,
        ...patch,
        // Con 0046, el trigger mudó a la tabla privada el texto que estaba compartido.
        ...(d.private_answer !== undefined && d.testimony_shared
          ? { testimony: null, private_answer: d.testimony }
          : {}),
      }))
      setJustAnswered(false)
    } catch {
      setUndoError(true)
    } finally {
      setUndoing(false)
    }
  }

  return (
    <div className={`pt-2 pb-4 ${contentIn}`}>
      <div className="flex items-center justify-between">
        <BackLink to="/oracion" label={t('nav.oracion')} />
        {isAuthor && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center text-body font-medium text-accent-ink"
          >
            {t('common.edit')}
          </button>
        )}
      </div>

      <article className="card mt-5 px-5 py-5">
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="text-detail font-bold leading-[1.2] tracking-[-0.01em] text-ink outline-none"
        >
          {data.title}
        </h1>

        {/* La descripción solo si agrega algo (no repetir el título). */}
        {data.description && data.description.trim().toLowerCase() !== data.title.trim().toLowerCase() && (
          <p className="mt-2.5 whitespace-pre-line text-callout leading-[1.6] text-ink-soft">
            {data.description}
          </p>
        )}

        {/* Quién lo ve, siempre a la vista: es un dato íntimo. */}
        <p className="mt-4 flex items-center gap-1.5 text-body font-medium text-ink">
          {data.visibility === 'private' ? (
            <>
              <LockIcon size={15} className="shrink-0 text-ink-soft" />
              {t('prayerDetail.onlyYou')}
            </>
          ) : (
            <>
              <PeopleIcon size={16} className="shrink-0 text-ink-soft" />
              {t('prayerDetail.sharedWith', { group: data.group?.name ?? t('common.grupo') })}
            </>
          )}
        </p>
        <p className="mt-1 text-meta leading-snug text-ink-soft">
          {displayAuthor} · {fmtLongD(data.created_at)}
        </p>
      </article>

      {showReview && (
        <ReviewCard
          prayer={data}
          online={online}
          onTell={() => setAdding(true)}
          onKeepPraying={keepPraying}
          error={reviewError}
        />
      )}

      {data.status === 'answered' && answerCard}

      {/* Interacción del pedido: quién ora + gesto de oración. Un pedido privado no
          la tiene: nadie más lo ve. */}
      {data.visibility !== 'private' && (
      <section className="card mt-4 p-4" aria-labelledby="praying-title">
        <SectionLabel id="praying-title" className="mb-3">
          {t('prayerDetail.whoPrays')}
        </SectionLabel>
        {/* min-h: el alto de los avatares, para que sumarse el primero no corra el botón. */}
        <div className="flex min-h-[26px] items-center gap-2.5">
          {count > 0 ? (
            <Avatars people={intercessors} count={count} size={26} />
          ) : (
            <HeartIcon size={17} className="shrink-0 text-accent-ink" />
          )}
          <p className="min-w-0 flex-1 text-meta text-ink-soft">
            <CountTick value={`${count}-${i_intercede}`}>{countLabel}</CountTick>
          </p>
        </div>

        {!isAuthor && data.status !== 'active' && (
          <p className="mt-2 text-meta text-ink-soft">{t('prayerDetail.answered')}</p>
        )}
        {/* Orar por el pedido de otra persona es la acción de esta pantalla. Es un
            solo botón que cambia de estado: mismo lugar, mismo alto, y tocarlo de
            nuevo lo deshace. No se deshabilita mientras guarda (toggle ya ignora el
            segundo toque): así no parpadea en gris ni pierde el foco. */}
        {!isAuthor && data.status === 'active' && (
          <button
            type="button"
            onClick={toggle}
            disabled={!online}
            aria-busy={busy}
            aria-pressed={i_intercede}
            className={`btn mt-3.5 flex items-center justify-center gap-2 disabled:opacity-50 ${
              i_intercede ? 'btn-done text-accent-ink' : 'btn-primary'
            }`}
          >
            {i_intercede && <CheckIcon size={18} strokeWidth={2.2} />}
            {i_intercede ? t('groupDetail.prayingStatus') : t('prayerDetail.iAmPraying')}
          </button>
        )}

        {!isAuthor && data.status === 'active' && i_intercede && (
          <p className="mt-2 text-label text-ink-soft">
            {t('prayerDetail.authorWillKnow', { author: data.author_name ?? t('common.someone') })}
          </p>
        )}
        {intercessionError && (
          <p className="mt-2 text-label text-danger" role="alert">
            {/* Ya volvió atrás: si sigue en «Orando», lo que falló fue sacarla. */}
            {t(i_intercede ? 'common.saveError' : 'prayerDetail.intercessionError')}{' '}
            <button
              type="button"
              onClick={toggle}
              className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-2"
            >
              {t('common.retry')}
            </button>
          </p>
        )}
      </section>
      )}

      {/* Con «Volver a mirar» a la vista, contar cómo sigue ya está ahí: no se repite. */}
      {(updates.length > 0 || (isAuthor && !showReview)) && (
        <section className="card mt-4 p-4" aria-labelledby="updates-title">
          <SectionLabel id="updates-title" className="mb-0">
            {t('prayerDetail.updates')}
          </SectionLabel>

          {updates.length > 0 && (
            <ul className="mt-4 space-y-[18px]">
              {updates.map((u) => (
                <li key={u.id} className="flex items-start gap-3">
                  <span
                    className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-caption font-medium bg-accent-tint text-accent-ink"
                    aria-hidden="true"
                  >
                    {displayAuthor?.[0] || '•'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-label text-ink-soft">
                      {displayAuthor} · {fmtD(u.created_at)}
                    </p>
                    <p className="mt-[3px] whitespace-pre-line text-body leading-[1.55] text-ink">{u.body}</p>
                    {isAuthor && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUpdate(u)}
                        className="inline-flex min-h-11 min-w-11 items-center text-meta text-ink-soft"
                      >
                        {t('ajustes.eliminar')}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {deleteUpdateError && <InlineError message={t('prayerDetail.deleteUpdateError')} className="mt-3" />}

          {isAuthor && adding && (
            <div className="mt-4">
              <textarea
                autoFocus
                value={updateBody}
                onChange={(e) => setUpdateBody(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder={t(data.visibility === 'private' ? 'prayerDetail.updatePlaceholderPrivate' : 'prayerDetail.updatePlaceholder')}
                aria-label={addUpdateLabel}
                className="w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
                style={inputStyle}
              />
              {updateError && <InlineError message={t('common.saveError')} />}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={saveUpdate}
                  disabled={!updateBody.trim() || savingUpdate}
                  aria-busy={savingUpdate}
                  className="btn btn-primary"
                >
                  {savingUpdate ? t('common.saving') : t('common.save')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdding(false)
                    setUpdateBody('')
                    setUpdateError(false)
                  }}
                  className="btn btn-secondary"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}

          {isAuthor && !adding && !showReview && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="-mb-1.5 mt-1.5 flex min-h-11 w-full items-center gap-1.5 text-body font-semibold text-accent-ink"
            >
              <PlusIcon size={17} /> {addUpdateLabel}
            </button>
          )}
        </section>
      )}

      {data.status === 'active' && answerCard}

      {editing && (
        <PrayerSheet
          mode="edit"
          prayer={data}
          groups={groups}
          onClose={() => setEditing(false)}
          onSaved={handleSheetSaved}
          // replace: el pedido ya no existe, así que «atrás» no puede volver a él.
          onDeleted={() => {
            const from = location.state?.from
            navigate(from?.to ?? '/oracion', { replace: true, state: from?.back ? { from: from.back } : undefined })
            return true
          }}
        />
      )}

      {confirmDeleteUpdate && (
        <ConfirmDialog
          title={t('prayerDetail.deleteUpdateTitle')}
          message={t('prayerSheet.confirmDeleteMsg')}
          confirmLabel={t('ajustes.eliminar')}
          danger
          onConfirm={() => removeUpdate(confirmDeleteUpdate)}
          onCancel={() => setConfirmDeleteUpdate(null)}
        />
      )}
    </div>
  )
}
