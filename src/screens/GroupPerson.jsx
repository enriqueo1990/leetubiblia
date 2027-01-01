import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import InlineError from '../components/InlineError.jsx'
import RetryError from '../components/RetryError.jsx'
import RoomRow from '../components/RoomRow.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { CheckIcon } from '../components/icons.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { createPrayer, deletePrayer, getGroupActivePrayers, getGroupReadingWeek, getGroupTestimonies } from '../lib/db.js'
import { lastReadAgo } from '../lib/accompany.js'
import { groupTone } from '../lib/groupTone.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { fmtDate, sinceMonth } from '../i18n/dates.js'
import { useShareReading } from './groupDetail/useShareReading.jsx'

// Acompañar a una persona del grupo — solo quien lidera: qué compartió y su última
// lectura, si eligió mostrarla. Lo que alcanza para saber por dónde empezar a hablar.
export default function GroupPerson() {
  const { id, userId } = useParams()
  const { user, profile } = useAuth()
  const { t, locale } = usePreferences()
  const online = useOnlineStatus()
  const { data, isOwner, error, reload } = useGroupDetail(id)
  const [shared, setShared] = useState(null) // { prayers, answers } | null = cargando
  const [failed, setFailed] = useState(false)
  const [week, setWeek] = useState(null)
  const [mine, setMine] = useState(null) // mi pedido recién creado por esta persona
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [run, setRun] = useState(0)

  useEffect(() => {
    if (!isOwner) return
    let on = true
    setFailed(false)
    const by = (list) => list.filter((p) => p.user_id === userId)
    Promise.all([getGroupActivePrayers(Number(id)), getGroupTestimonies(Number(id), user.id)])
      .then(([prayers, answers]) => on && setShared({ prayers: by(prayers), answers: by(answers) }))
      .catch(() => on && setFailed(true))
    getGroupReadingWeek(Number(id))
      .then((rows) => on && setWeek(rows.find((r) => r.user_id === userId)?.week ?? null))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [id, userId, isOwner, user?.id, run, profile?.share_reading])

  const { ask: askShare, sheet: shareSheet } = useShareReading({ isOwner, onShared: () => setRun((n) => n + 1) })

  const group = data?.group
  const person = data?.members.find((m) => m.user_id === userId)
  // Un enlace guardado por alguien que no lidera, o de quien ya no está.
  if (data && (!isOwner || !person || userId === user?.id)) return <Navigate to={`/grupos/${id}/personas`} replace />

  const name = person?.display_name ?? t('common.someone')
  const ago = lastReadAgo(week)
  const lastRead =
    ago === null
      ? null
      : ago === 0
        ? t('groupDetail.lastReadToday')
        : ago === 1
          ? t('groupDetail.lastReadYesterday')
          : t('groupDetail.lastReadOn', { day: fmtDate(new Date(Date.now() - ago * 86400000), locale, { weekday: 'long' }) })

  async function toggleMine() {
    if (busy) return
    setBusy(true)
    setSaveError(false)
    try {
      if (mine) {
        await deletePrayer(mine.id)
        setMine(null)
      } else {
        setMine(await createPrayer({ userId: user.id, title: name, visibility: 'private' }))
      }
    } catch {
      setSaveError(true)
    } finally {
      setBusy(false)
    }
  }

  const here = { to: `/grupos/${id}/personas/${userId}`, label: name }
  return (
    <div className={`pt-2 ${groupTone(id)}`}>
      <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />
      {error && <RetryError message={t('groupDetail.loadError')} onRetry={reload} />}
      {!error && !data && (
        <div className="mt-5">
          <SkeletonRows count={3} />
        </div>
      )}
      {person && (
        <div className="space-y-8">
          <div>
            <div className="mt-4 flex items-center gap-4">
              <UserAvatar name={name} url={person.avatar_url} size={68} tone="solid" />
              <div className="min-w-0">
                <h1 className="break-words text-screen font-bold leading-tight tracking-tight text-ink">{name}</h1>
                <p className="mt-0.5 text-body text-ink-soft">
                  {t('groupDetail.since', { month: sinceMonth(person.joined_at, locale) })}
                </p>
              </div>
            </div>
            {mine ? (
              <div className="mt-6 flex min-h-[58px] items-center gap-2.5" role="status">
                <CheckIcon size={22} strokeWidth={2.4} className="text-accent-ink" />
                <span className="flex-1 text-row font-semibold text-ink">{t('groupDetail.inMyPrayers')}</span>
                <button type="button" onClick={toggleMine} disabled={busy} className="min-h-11 text-body font-semibold text-accent-ink">
                  {t('common.undo')}
                </button>
              </div>
            ) : (
              <button type="button" onClick={toggleMine} disabled={busy || !online} aria-busy={busy} className="btn btn-primary btn-start mt-6">
                {t('groupDetail.addToMyPrayers')}
              </button>
            )}
            <InlineError message={saveError ? t('common.saveError') : null} />
          </div>

          <section>
            <h2 className="day-title">{t('groupDetail.sharedByThem')}</h2>
            {failed && <RetryError message={t('groupDetail.loadError')} onRetry={() => setRun((n) => n + 1)} />}
            {!failed && shared === null && <SkeletonRows count={1} />}
            {shared && shared.prayers.length + shared.answers.length === 0 && (
              <p className="mt-1 text-row leading-snug text-ink-soft">{t('groupDetail.nothingShared')}</p>
            )}
            {shared && shared.prayers.length + shared.answers.length > 0 && (
              <ul className="divide-y divide-hairline border-b border-hairline">
                {shared.prayers.map((p) => (
                  <li key={p.id}>
                    <RoomRow
                      to={`/oracion/${p.id}`}
                      state={{ from: here }}
                      title={p.title}
                      sub={t('groupDetail.askedOn', { date: fmtDate(p.created_at, locale, { day: 'numeric', month: 'long' }) })}
                    />
                  </li>
                ))}
                {shared.answers.slice(0, 5).map((p) => (
                  <li key={p.id}>
                    <RoomRow
                      to={`/grupos/${id}/testimonios`}
                      state={{ from: here }}
                      title={p.title}
                      sub={t('groupDetail.answeredOn', { date: fmtDate(p.answered_at, locale, { day: 'numeric', month: 'long' }) })}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {lastRead && (
            <section>
              <h2 className="day-title">{t('groupDetail.theirReading')}</h2>
              <p className="mt-1 text-row text-ink">{lastRead}</p>
              <p className="mt-1 text-body leading-snug text-ink-soft">{t('groupDetail.theirReadingWhy')}</p>
            </section>
          )}
          {profile && !profile.share_reading && (
            <button type="button" onClick={askShare} className="flex min-h-11 items-center text-left text-body font-semibold text-accent-ink">
              {t('groupDetail.shareToSeeLast')}
            </button>
          )}
        </div>
      )}
      {shareSheet}
    </div>
  )
}
