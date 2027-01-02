import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { CheckIcon, XIcon } from '../components/icons.jsx'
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
  recordPrayed,
  getMyGroups,
  getPrayerCategories,
  addPrayerUpdate,
  deletePrayerUpdate,
  updatePrayer,
  deletePrivateAnswer,
} from '../lib/db.js'
import { keepMyTaps, tapClock, withMyPrayer } from '../lib/prayerTaps.js'
import { groupTone } from '../lib/groupTone.js'
import { markPrayedToday } from '../lib/prayedToday.js'
import { localDateISO } from '../lib/dateMath.js'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { inputStyle } from '../components/formStyles.js'
import InlineError from '../components/InlineError.jsx'
import TestimonyReactions from '../components/TestimonyReactions.jsx'
import Switch from '../components/Switch.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useContentIn } from '../lib/motion.js'
import CountTick from '../components/CountTick.jsx'

// Un pedido: por qué se ora, un botón para decir que oraste y, si es mío, las dos cosas que
// le pueden pasar (contar cómo sigue, que haya respuesta).

// La respuesta: «¿Qué pasó?» recién marcada, y el relato después. Puede ser un sí, un no o
// algo distinto. En un pedido compartido, un interruptor (apagado por defecto) decide si la
// ve el grupo. Lo no compartido vive en prayer_answer_private (0046), que solo lee el autor;
// un trigger lo garantiza. Sin esa migración (private_answer === undefined) la RLS por fila
// dejaría leer la columna a todo el grupo: ahí la respuesta de un pedido compartido siempre
// se comparte y se avisa antes de escribir.
function AnswerCard({ data, isAuthor, online, fmtLongD, onUndo, undoing, undoError, justAnswered, onSaved }) {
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
  const box = 'tone-gold mt-6 rounded-[28px] bg-accent-tint p-5 text-accent-ink'
  const when = t('prayerDetail.answeredOnLong', { date: fmtLongD(data.answered_at || data.created_at) })

  if (!isAuthor) {
    return (
      <section className={box} aria-labelledby="answer-title">
        <h2 id="answer-title" className="text-section font-bold">{t('prayerDetail.answerHeading')}</h2>
        <p className="mt-0.5 text-body">{when}</p>
        {data.testimony_shared && hasText && (
          <p className="mt-3 whitespace-pre-line break-words text-[1.25rem] leading-normal">{data.testimony}</p>
        )}
        {data.testimony_shared && data.reactions && (
          <TestimonyReactions key={data.id} prayerId={data.id} initial={data.reactions} isAuthor={false} />
        )}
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
  return (
    <section className={`${box} ${justAnswered ? 'moment-in-now' : ''}`} aria-labelledby="answer-title">
      <h2 id="answer-title" className={showEditor ? 'text-detail font-bold leading-tight tracking-tight' : 'text-section font-bold'}>
        {showEditor ? <label htmlFor="answer-text">{t('prayerDetail.howAnswered')}</label> : t('prayerDetail.answerHeading')}
      </h2>
      <p className="mt-0.5 text-body">{when}</p>

      {showEditor ? (
        <>
          {/* Quién la va a ver, antes de escribir (si no hay elección). */}
          {!canChoose && isShared && <p className="mt-2 text-body leading-snug">{t('prayerDetail.answerSharedHelp', { group: groupName })}</p>}
          <textarea
            id="answer-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            rows={4}
            placeholder={t('prayerSheet.testimonyPlaceholder')}
            className="mt-4 w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
            style={inputStyle}
          />
          {canChoose && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="min-w-0 text-row leading-snug">
                <span className="block break-words font-semibold">{t('prayerDetail.tellGroup', { group: groupName })}</span>
                <span className="block text-body">{share ? t('prayerDetail.answerSharedHelp', { group: groupName }) : t('prayerDetail.testimonyPrivate')}</span>
              </span>
              <Switch on={share} onChange={setShare} label={t('prayerDetail.tellGroup', { group: groupName })} />
            </div>
          )}
          <InlineError message={saveError ? t('common.saveError') : null} />
          <button
            type="button"
            onClick={save}
            disabled={saving || !online || (!text.trim() && !hasText)}
            aria-busy={saving}
            className="btn btn-primary btn-start mt-4"
          >
            {saving ? t('common.saving') : t('common.save')}
          </button>
        </>
      ) : (
        <>
          <p className="mt-3 whitespace-pre-line break-words text-[1.25rem] leading-normal">{current}</p>
          {data.testimony_shared && data.reactions && (
            <TestimonyReactions key={data.id} prayerId={data.id} initial={data.reactions} isAuthor />
          )}
          {/* Solo se afirma lo que es cierto: privado si el pedido es privado. */}
          {(data.testimony_shared || !isShared || privateReady) && (
            <p className="mt-3 text-body">
              {data.testimony_shared ? t('prayerDetail.testimonySharedWith', { group: groupName }) : t('prayerDetail.testimonyPrivate')}
            </p>
          )}
        </>
      )}

      <div className="mt-2 flex flex-wrap gap-x-6">
        {writing ? (
          <button
            type="button"
            onClick={() => {
              setWriting(false)
              setText(current)
              setShare(!!data.testimony_shared)
              setSaveError(false)
            }}
            className="min-h-11 text-body font-semibold"
          >
            {t('common.cancel')}
          </button>
        ) : (
          <>
            {!showEditor && (
              <button type="button" onClick={() => setWriting(true)} className="min-h-11 min-w-11 text-left text-body font-semibold">
                {t('common.edit')}
              </button>
            )}
            <button type="button" onClick={onUndo} disabled={undoing || !online} className="min-h-11 text-left text-body font-semibold disabled:opacity-50">
              {justAnswered ? t('prayerDetail.undoAnswered') : t('prayerDetail.backToActive')}
            </button>
          </>
        )}
      </div>
      <InlineError message={undoError ? t('common.saveError') : null} className="mt-1" />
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
  // «24 dez», no «24 de dez.»: entra en la columna de fechas.
  const fmtD = (iso) => fmtDate(iso, locale, { day: 'numeric', month: 'short' }).replace(' de ', ' ').replace('.', '')
  const fmtLongD = (iso) => fmtDate(iso, locale, { day: 'numeric', month: 'long' })
  const [data, setData] = useState(null)
  // El detalle aparece en lugar de su esqueleto (no hay caché: siempre lo hubo).
  const contentIn = useContentIn(!!data)
  const [error, setError] = useState(null)
  const [gone, setGone] = useState(false)
  const [editing, setEditing] = useState(false)
  const [groups, setGroups] = useState([])
  const [categories, setCategories] = useState([])
  // Historia del pedido: composer del autor + confirmación de borrado.
  const [adding, setAdding] = useState(false)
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
  const [prayError, setPrayError] = useState(false)
  const [deleteUpdateError, setDeleteUpdateError] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    const since = tapClock()
    try {
      const p = await getPrayerDetail(Number(id), user?.id)
      // Si vengo de tocar «Orar» en la sala y todavía se está guardando, acá también se ve.
      setData(keepMyTaps([p], { user_id: user?.id, display_name: t('common.you') }, since)[0])
    } catch (e) {
      // PGRST116: la consulta anduvo y el pedido no está (borrado, o ya no se comparte).
      setGone(e?.code === 'PGRST116')
      setError(t('prayerDetail.loadError'))
    }
  }, [id, user, t])

  useEffect(() => {
    load()
  }, [load])

  // Carga grupos solo si el usuario es autor (necesario para abrir PrayerSheet en edición).
  useEffect(() => {
    if (!user) return
    getMyGroups(user.id).then(setGroups).catch(() => {})
    getPrayerCategories(user.id).then((c) => setCategories(c ?? [])).catch(() => {})
  }, [user])

  // Optimista pero honesto: si no se guarda, el botón vuelve y lo dice. Sin señal la
  // oración vale igual: no hay nada que guardar más que «hoy oré».
  async function pray() {
    const before = { last_prayed_at: data.last_prayed_at }
    const joining = data.user_id !== user.id && !data.i_intercede
    const me = { user_id: user.id, display_name: profile?.display_name || t('common.you') }
    setPrayError(false)
    setData((d) => ({ ...d, last_prayed_at: new Date().toISOString() }))
    if (!online) return markPrayedToday(user.id, data.title)
    if (joining) setData((d) => withMyPrayer(d, me, true))
    try {
      const noted = recordPrayed(user.id, data.id)
      await (data.user_id === user.id ? noted : Promise.all([addIntercession(data.id, user.id), noted.catch(() => {})]))
      markPrayedToday(user.id, data.title)
    } catch {
      setData((d) => ({ ...(joining ? withMyPrayer(d, me, false) : d), ...before }))
      setPrayError(true)
    }
  }

  if (error) {
    return (
      <div className="pt-2">
        <BackLink to="/oracion" label={t('nav.oracion')} />
        {gone ? <p role="alert" className="mt-6 text-row leading-snug text-ink">{t('prayerDetail.gone')}</p> : <RetryError message={error} onRetry={load} />}
      </div>
    )
  }
  if (!data) return <SkeletonDetail variant="prayer" />

  const { intercessors, intercessor_count: count, i_intercede } = data
  const isAuthor = data.user_id === user?.id
  // La más nueva arriba: lo primero que se busca es cómo sigue hoy. La consulta
  // las trae como cronología (de la más vieja a la más nueva).
  const updates = [...(data.updates ?? [])].reverse()
  const addUpdateLabel = t('prayerDetail.addUpdate')
  const countLabel = t(i_intercede ? 'prayerDetail.prayingYouIncluded' : 'prayerDetail.prayingForThis', { count })

  const answerCard = (
    <AnswerCard
      key={`${data.id}-${data.status}`}
      data={data}
      isAuthor={isAuthor}
      online={online}
      fmtLongD={fmtLongD}
      onUndo={undoAnswered}
      undoing={undoing}
      undoError={undoError}
      justAnswered={justAnswered}
      onSaved={(patch) => setData((d) => ({ ...d, ...patch }))}
    />
  )
  const author = data.author_name ?? t('common.someone')
  const groupName = data.group?.name ?? t('common.grupo')
  const category = categories.find((c) => c.id === data.category_id)?.name
  const answered = data.status === 'answered'
  const prayedToday = !!data.last_prayed_at && localDateISO(data.last_prayed_at) === localDateISO(new Date())

  async function handleSheetSaved() {
    setEditing(false)
    try {
      await load()
    } catch {
      navigate('/oracion')
    }
  }

  // Contar cómo sigue (solo el autor).
  async function saveUpdate() {
    const body = updateBody.trim()
    if (!body || savingUpdate) return
    setSavingUpdate(true)
    setUpdateError(false)
    try {
      const row = await addPrayerUpdate(data.id, user.id, body)
      setData((d) => ({ ...d, updates: [...d.updates, row] }))
      setUpdateBody('')
      setAdding(false)
    } catch {
      setUpdateError(true)
    } finally {
      setSavingUpdate(false)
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
    <div className={`pt-2 pb-4 ${contentIn} ${isAuthor ? '' : groupTone(data.shared_group_id)}`}>
      <div className="flex items-center justify-between">
        <BackLink to="/oracion" label={t('nav.oracion')} />
        {isAuthor && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center text-body font-semibold text-accent-ink"
          >
            {t('common.edit')}
          </button>
        )}
      </div>

      <h1
        className={`mt-4 break-words font-bold tracking-[-0.025em] text-ink ${
          data.title.length > 60 ? 'text-[1.75rem] leading-[1.15]' : 'text-[2.25rem] leading-[1.08]'
        }`}
      >
        {data.title}
      </h1>
      {/* De quién es y quién lo ve, siempre a la vista: es un dato íntimo. */}
      {isAuthor ? (
        <p className="mt-2 text-row leading-snug text-ink-soft">
          {category && `${category}. `}
          {data.visibility === 'private' ? t('prayerDetail.onlyYou') : t('oracion.seenBy', { group: groupName })}
          {` · ${fmtLongD(data.created_at)}`}
        </p>
      ) : (
        <p className="mt-3 flex items-center gap-3 text-row leading-snug text-ink">
          <UserAvatar name={author} size={40} />
          <span className="min-w-0 break-words">
            {t('prayerDetail.sharedBy', { name: author, group: groupName })}
            <span className="block text-body text-ink-soft">{fmtLongD(data.created_at)}</span>
          </span>
        </p>
      )}
      {/* La descripción solo si agrega algo (no repetir el título). */}
      {data.description && data.description.trim().toLowerCase() !== data.title.trim().toLowerCase() && (
        <p className="mt-4 whitespace-pre-line break-words text-[1.1875rem] leading-normal text-ink">{data.description}</p>
      )}

      {answered && answerCard}

      {!answered && (
        <div className="mt-7">
          {prayedToday ? (
            <p className="content-in flex min-h-[58px] items-center gap-3 text-row font-semibold text-accent-ink" role="status">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-action text-on-accent" aria-hidden="true">
                <CheckIcon size={19} strokeWidth={2.6} />
              </span>
              {t('prayerDetail.prayedToday')}
            </p>
          ) : (
            <>
              <button type="button" onClick={pray} className="btn btn-primary btn-start">
                {t('prayerDetail.iPrayed')}
              </button>
              {!isAuthor && <p className="mt-2 text-body leading-snug text-ink-soft">{t(online ? 'orar.willKnow' : 'orar.wontKnow', { name: author })}</p>}
            </>
          )}
          <InlineError message={prayError ? t('orar.actionError') : null} className="mt-2" />
        </div>
      )}

      {/* Quiénes oran, cuando hay alguien: un cero no le sirve a nadie. */}
      {data.visibility === 'shared' && !answered && count > 0 && (
        <div className="mt-4 flex items-center gap-3">
          <Avatars people={intercessors} count={count} size={30} />
          <p className="min-w-0 flex-1 text-body leading-snug text-ink-soft">
            <CountTick value={`${count}-${i_intercede}`}>{countLabel}</CountTick>
          </p>
        </div>
      )}

      {(updates.length > 0 || adding) && (
        <section className="mt-10" aria-labelledby="updates-title">
          <h2 id="updates-title" className="day-title">{t('prayerDetail.updates')}</h2>
          {isAuthor && adding && (
            <div className="mb-5 mt-3">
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
              <InlineError message={updateError ? t('common.saveError') : null} />
              <div className="mt-3 flex gap-2.5 lg:max-w-[320px]">
                <button
                  type="button"
                  onClick={() => {
                    setAdding(false)
                    setUpdateBody('')
                    setUpdateError(false)
                  }}
                  className="btn btn-tint flex-1"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={saveUpdate}
                  disabled={!updateBody.trim() || savingUpdate || !online}
                  aria-busy={savingUpdate}
                  className="btn btn-primary flex-1"
                >
                  {savingUpdate ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </div>
          )}
          <ul className={`divide-y divide-hairline ${updates.length > 0 ? 'border-b border-hairline' : ''}`}>
            {updates.map((u) => (
              <li key={u.id} className="flex items-start gap-3 py-3.5">
                <span className="w-[4.25rem] shrink-0 pt-px text-body text-ink-soft">{fmtD(u.created_at)}</span>
                <p className="min-w-0 flex-1 whitespace-pre-line break-words text-row leading-snug text-ink">{u.body}</p>
                {isAuthor && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteUpdate(u)}
                    disabled={!online}
                    aria-label={`${t('ajustes.eliminar')}: ${u.body.slice(0, 60)}`}
                    className="-my-2.5 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft disabled:opacity-50"
                  >
                    <XIcon size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {deleteUpdateError && <InlineError message={t('prayerDetail.deleteUpdateError')} className="mt-3" />}

        </section>
      )}

      {isAuthor && !answered && !adding && (
        <div className="mt-9 flex gap-2.5 lg:max-w-[420px]">
          <button type="button" onClick={() => setAdding(true)} disabled={!online} className="btn btn-tint flex-1 !px-2 !text-body">
            {addUpdateLabel}
          </button>
          <button
            type="button"
            onClick={markAnswered}
            disabled={markingAnswered || !online}
            aria-busy={markingAnswered}
            className="tone-gold btn btn-tint flex-1 !px-2 !text-body"
          >
            {t('prayerDetail.answerHeading')}
          </button>
        </div>
      )}
      {markAnsweredError && <InlineError message={t('prayerDetail.markAnsweredError')} className="mt-2" />}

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
