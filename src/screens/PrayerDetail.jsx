import { useCallback, useEffect, useState } from 'react'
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
} from '../lib/db.js'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { inputStyle } from '../components/formStyles.js'
import InlineError from '../components/InlineError.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import TestimonyReactions from '../components/TestimonyReactions.jsx'

// Detalle de un pedido compartido con "Estoy orando por esto" (Fase 2, F2-A).
// Lo abren los miembros desde "De mis grupos"; el autor lo ve sin el botón pero
// con el conteo de quiénes oran (así "se entera" sin push, modelo pull).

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
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [focusTestimony, setFocusTestimony] = useState(false)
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
  const [testimonyPromptDismissed, setTestimonyPromptDismissed] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setData(await getPrayerDetail(Number(id), user?.id))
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
    if (!online || busy || !data || data.status !== 'active') return
    setBusy(true)
    setIntercessionError(false)
    const next = !data.i_intercede
    const meName = profile?.display_name || t('common.you')
    // Optimista: reflejamos el cambio antes de la red.
    setData((d) => ({
      ...d,
      i_intercede: next,
      intercessor_count: d.intercessor_count + (next ? 1 : -1),
      intercessors: next
        ? [...d.intercessors, { user_id: user.id, display_name: meName }]
        : d.intercessors.filter((x) => x.user_id !== user.id),
    }))
    try {
      if (next) await addIntercession(data.id, user.id)
      else await removeIntercession(data.id, user.id)
    } catch {
      await load() // revertir al estado real del servidor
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
  if (!data) return <SkeletonDetail />

  const { intercessors, intercessor_count: count, i_intercede } = data
  const isAuthor = data.user_id === user?.id
  const updates = data.updates ?? []
  const addUpdateLabel = t(data.status === 'answered' ? 'prayerDetail.addAnsweredUpdate' : 'prayerDetail.addUpdate')
  const displayAuthor = isAuthor ? t('common.you') : data.author_name ?? t('common.someone')

  let countLabel
  if (i_intercede) {
    countLabel = t('prayerDetail.prayingYouIncluded', { count })
  } else if (count > 0) {
    countLabel = t('prayerDetail.prayingForThis', { count })
  } else {
    countLabel = isAuthor ? t('prayerDetail.noneYet') : t('prayerDetail.beFirst')
  }

  async function handleSheetSaved() {
    setEditing(false)
    setFocusTestimony(false)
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
      setData((d) => ({ ...d, updates: [...d.updates, row] }))
      setUpdateBody('')
      setAdding(false)
      if (data.status === 'active') markPrayerReviewed(data.id).catch(() => {})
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
      await updatePrayer(data.id, { status: 'active', answered_at: null })
      setData((d) => ({ ...d, status: 'active', answered_at: null }))
      setJustAnswered(false)
    } catch {
      setUndoError(true)
    } finally {
      setUndoing(false)
    }
  }

  return (
    <div className="pt-2 pb-4">
      <div className="flex items-center justify-between">
        <BackLink to="/oracion" label={t('nav.oracion')} />
        {isAuthor && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center text-[0.9375rem] font-medium"
            style={{ color: 'var(--accent-ink)' }}
          >
            {t('common.edit')}
          </button>
        )}
      </div>

      <article className="card mt-5 px-5 py-5">
        <h1 className="text-[1.5rem] font-bold leading-[1.2] tracking-[-0.01em] text-ink">
          {data.title}
        </h1>

        {/* La descripción solo si agrega algo (no repetir el título). */}
        {data.description && data.description.trim().toLowerCase() !== data.title.trim().toLowerCase() && (
          <p className="mt-2.5 whitespace-pre-line text-[1rem] leading-[1.6] text-ink-soft">
            {data.description}
          </p>
        )}

        {/* Quién lo ve, siempre a la vista: es un dato íntimo. */}
        <p className="mt-4 flex items-center gap-1.5 text-[0.9375rem] font-medium text-ink">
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
        <p className="mt-1 text-[0.875rem] leading-snug text-ink-soft">
          {displayAuthor} · {fmtLongD(data.created_at)}
        </p>

        {data.status === 'answered' && (
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-[0.875rem] font-medium text-accent-ink">
              {t('oracion.answeredOn', { date: fmtLongD(data.answered_at || data.created_at) })}
            </p>
            {/* Volver a activo, siempre a mano (ya no vive en el formulario). */}
            {isAuthor && (
              <button
                type="button"
                onClick={undoAnswered}
                disabled={undoing || !online}
                className="inline-flex min-h-11 shrink-0 items-center px-1 text-[0.9375rem] font-medium"
                style={{ color: 'var(--accent-ink)', opacity: undoing || !online ? 0.55 : 1 }}
              >
                {justAnswered ? t('prayerDetail.undoAnswered') : t('prayerDetail.backToActive')}
              </button>
            )}
          </div>
        )}
        {isAuthor && data.status === 'answered' && undoError && (
          <InlineError message={t('common.saveError')} className="mt-1" />
        )}

        {isAuthor && data.status === 'active' && (
          <>
            <button
              type="button"
              onClick={markAnswered}
              disabled={markingAnswered || !online}
              className="btn btn-secondary mt-5"
              style={{ opacity: markingAnswered || !online ? 0.55 : 1, color: 'var(--accent-ink)', borderColor: 'var(--accent-ink)' }}
            >
              {markingAnswered ? t('prayerDetail.markingAnswered') : t('prayerDetail.markAnswered')}
            </button>
            {markAnsweredError && (
              <InlineError message={t('prayerDetail.markAnsweredError')} className="mt-2 text-center" />
            )}
          </>
        )}
      </article>

      {data.status === 'answered' && data.testimony && (isAuthor || data.testimony_shared) && (
        <section className="card mt-4 px-5 py-5" aria-labelledby="testimony-title">
          <SectionLabel id="testimony-title" inside className="mb-0">
            {t('prayerDetail.testimonyHeading')}
          </SectionLabel>
          <p className="mt-2.5 whitespace-pre-line text-[1rem] leading-[1.6] text-ink">{data.testimony}</p>
          {data.testimony_shared && data.reactions && (
            <TestimonyReactions key={data.id} prayerId={data.id} initial={data.reactions} isAuthor={isAuthor} />
          )}
          {isAuthor && (
            <p className="mt-3 text-[0.8125rem] text-ink-soft">
              {data.testimony_shared
                ? t('prayerDetail.testimonySharedWith', { group: data.group?.name ?? t('common.grupo') })
                : t('prayerDetail.testimonyPrivate')}
            </p>
          )}
        </section>
      )}

      {/* Interacción del pedido: quién ora + gesto de oración. Un pedido privado no
          la tiene: nadie más lo ve. */}
      {data.visibility !== 'private' && (
      <section className="card mt-4 p-4" aria-labelledby="praying-title">
        <SectionLabel id="praying-title" inside className="mb-3">
          {t('prayerDetail.whoPrays')}
        </SectionLabel>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {count > 0 ? (
              <Avatars people={intercessors} count={count} size={26} />
            ) : (
              <HeartIcon size={17} className="shrink-0 text-accent-ink" />
            )}
            <p className="min-w-0 text-[0.9062rem] text-ink-soft">{countLabel}</p>
          </div>

          {!isAuthor && data.status !== 'active' ? (
            <p className="shrink-0 text-[0.8125rem] text-ink-soft">{t('prayerDetail.answered')}</p>
          ) : !isAuthor && i_intercede ? (
            <button
              type="button"
              onClick={toggle}
              disabled={busy || !online}
              aria-pressed="true"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[0.875rem] font-medium text-accent-ink"
            >
              <CheckIcon size={16} strokeWidth={2.2} /> {t('prayerDetail.youArePraying')}
            </button>
          ) : !isAuthor ? (
            <button
              type="button"
              onClick={toggle}
              disabled={busy || !online}
              aria-pressed="false"
              className="inline-flex min-h-11 shrink-0 items-center rounded-pill border px-[15px] py-[7px] text-[0.875rem] font-medium"
              style={{
                backgroundColor: 'var(--accent-tint)',
                borderColor: 'color-mix(in srgb, var(--accent) 24%, transparent)',
                color: 'var(--accent-ink)',
                opacity: online ? 1 : 0.45,
              }}
            >
              {t('prayerDetail.iAmPraying')}
            </button>
          ) : null}
        </div>

        {!isAuthor && data.status === 'active' && i_intercede && (
          <p className="mt-2 text-[0.8125rem] text-ink-soft">
            {t('prayerDetail.authorWillKnow', { author: data.author_name ?? t('common.someone') })}
          </p>
        )}
        {intercessionError && (
          <p className="mt-2 text-[0.8125rem]" role="alert" style={{ color: 'var(--danger)' }}>
            {t('prayerDetail.intercessionError')}{' '}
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

      {isAuthor &&
        data.status === 'answered' &&
        data.visibility === 'shared' &&
        !data.testimony_shared &&
        !data.testimony &&
        !testimonyPromptDismissed && (
          <section className="card mt-7 p-4" aria-labelledby="testimony-prompt-title">
            <div className="flex items-start gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--accent-tint)', color: 'var(--accent-ink)' }}
                aria-hidden="true"
              >
                <CheckIcon size={21} strokeWidth={2.2} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="testimony-prompt-title" className="text-[1.0625rem] font-semibold text-ink">
                  {t('prayerDetail.testimonyPrompt.title')}
                </h2>
                <p className="mt-1 text-[0.875rem] leading-snug text-ink-soft">
                  {t('prayerDetail.testimonyPrompt.text')}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary mt-4"
              onClick={() => {
                setFocusTestimony(true)
                setEditing(true)
              }}
            >
              {t('prayerDetail.testimonyPrompt.action')}
            </button>
            <button
              type="button"
              className="mt-1 min-h-11 w-full text-center text-[0.9375rem] font-medium text-ink-soft"
              onClick={() => setTestimonyPromptDismissed(true)}
            >
              {t('prayerDetail.testimonyPrompt.later')}
            </button>
          </section>
        )}

      {(updates.length > 0 || isAuthor) && (
        <section className="card mt-4 p-4" aria-labelledby="updates-title">
          <SectionLabel id="updates-title" inside className="mb-0">
            {t('prayerDetail.updates')}
          </SectionLabel>

          {updates.length > 0 && (
            <ul className="mt-4 space-y-[18px]">
              {updates.map((u) => (
                <li key={u.id} className="flex items-start gap-3">
                  <span
                    className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[0.75rem] font-medium"
                    style={{
                      backgroundColor: 'var(--accent-tint)',
                      color: 'var(--accent-ink)',
                    }}
                    aria-hidden="true"
                  >
                    {displayAuthor?.[0] || '•'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.8125rem] text-ink-soft">
                      {displayAuthor} · {fmtD(u.created_at)}
                    </p>
                    <p className="mt-[3px] whitespace-pre-line text-[0.9688rem] leading-[1.55] text-ink">{u.body}</p>
                    {isAuthor && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUpdate(u)}
                        className="mt-1 inline-flex min-h-11 items-center px-1 text-[0.9375rem] font-medium"
                        style={{ color: 'var(--danger)' }}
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
                className="w-full resize-none rounded-input px-4 py-3 text-[1rem] outline-none"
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

          {isAuthor && !adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 text-[0.9375rem] font-semibold"
              style={{ color: 'var(--accent-ink)' }}
            >
              <PlusIcon size={17} /> {addUpdateLabel}
            </button>
          )}
        </section>
      )}

      {editing && (
        <PrayerSheet
          mode="edit"
          prayer={data}
          groups={groups}
          focusTestimony={focusTestimony}
          onClose={() => {
            setEditing(false)
            setFocusTestimony(false)
          }}
          onSaved={handleSheetSaved}
          onDeleted={() => navigate(location.state?.from?.to ?? '/oracion')}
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
