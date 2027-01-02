import { useEffect, useState } from 'react'
import InlineError from '../../components/InlineError.jsx'
import Sheet, { useSheetCloseRef } from '../../components/Sheet.jsx'
import UserAvatar from '../../components/UserAvatar.jsx'
import { CheckIcon } from '../../components/icons.jsx'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import { useAuth } from '../../lib/auth.jsx'
import { createPrayer, getGroupLastRead } from '../../lib/db.js'
import { groupTone } from '../../lib/groupTone.js'
import { usePreferences } from '../../lib/preferences.jsx'
import { fmtDate, sinceMonth } from '../../i18n/dates.js'

// Acompañar a una persona — solo quien lidera: desde cuándo está, su última lectura si
// eligió compartirla, anotarla para orar y, si hace falta, quitarla del grupo.
export default function PersonSheet({ group, person, onShare, onKick, onClose }) {
  const { user, profile } = useAuth()
  const { t, locale } = usePreferences()
  const online = useOnlineStatus()
  const [closeRef, close] = useSheetCloseRef()
  const [ago, setAgo] = useState(null) // hace cuántos días leyó; null: no se sabe, y no se dice
  const [noted, setNoted] = useState(false) // ya está en mis pedidos
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let on = true
    getGroupLastRead(group.id)
      .then((days) => on && setAgo(days[person.user_id] ?? null))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [group.id, person.user_id])

  const name = person.display_name ?? t('common.someone')
  const lastRead =
    ago === null
      ? null
      : ago === 0
        ? t('groupDetail.lastReadToday')
        : ago === 1
          ? t('groupDetail.lastReadYesterday')
          : t('groupDetail.lastReadOn', { day: fmtDate(new Date(Date.now() - ago * 86400000), locale, { weekday: 'long' }) })

  async function note() {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      await createPrayer({ userId: user.id, title: name, visibility: 'private' })
      setNoted(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet tone={groupTone(group.id)} title={name} onCancel={onClose} closeRef={closeRef}>
      <div className="pb-1">
        <div className="flex items-center gap-4">
          <UserAvatar name={name} url={person.avatar_url} size={60} tone="solid" />
          <div className="min-w-0 text-row leading-snug text-ink">
            <p>{t('groupDetail.since', { month: sinceMonth(person.joined_at, locale) })}</p>
            {lastRead && <p className="mt-0.5">{lastRead}</p>}
          </div>
        </div>
        {lastRead && <p className="mt-3 text-body leading-snug text-ink-soft">{t('groupDetail.theirReadingWhy')}</p>}
        {profile && !profile.share_reading && (
          <button type="button" onClick={() => close(onShare)} className="mt-2 flex min-h-11 items-center text-left text-body font-semibold text-accent-ink">
            {t('groupDetail.shareToSeeLast')}
          </button>
        )}

        {noted ? (
          <p className="content-in mt-5 flex min-h-[58px] items-center gap-2.5 text-row font-semibold text-ink" role="status">
            <CheckIcon size={22} strokeWidth={2.4} className="text-accent-ink" />
            {t('groupDetail.inMyPrayers')}
          </p>
        ) : (
          <button type="button" onClick={note} disabled={busy || !online} aria-busy={busy} className="btn btn-primary mt-5">
            {t('groupDetail.addToMyPrayers')}
          </button>
        )}
        <InlineError message={error ? t('common.saveError') : null} />
        {person.role !== 'owner' && (
          <button type="button" onClick={() => close(onKick)} className="text-action mt-4 text-danger">
            {t('groupDetail.kickFromGroup')}
          </button>
        )}
      </div>
    </Sheet>
  )
}
