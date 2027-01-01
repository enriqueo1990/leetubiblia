import { useMemo } from 'react'
import RoomRow from '../../components/RoomRow.jsx'
import UserAvatar from '../../components/UserAvatar.jsx'
import { accompany } from '../../lib/accompany.js'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { sinceMonth } from '../../i18n/dates.js'

const LIMIT = 5

// PARA ACOMPAÑAR — solo para quien lidera: cada persona con un motivo para acercarse.
// Un motivo, no un puntaje: nunca dice quién no leyó.
export default function GroupAccompany({ members, prayers, testimonies, groupId, backHere }) {
  const { t, locale } = usePreferences()
  const { user } = useAuth()
  const rows = useMemo(() => accompany(members, user?.id, prayers, testimonies), [members, user?.id, prayers, testimonies])
  if (!rows.length) return null
  const reason = (r) =>
    r.kind === 'prayer'
      ? t('groupDetail.reasonPrayer', { title: r.title })
      : r.kind === 'answer'
        ? t('groupDetail.reasonAnswer', { title: r.title })
        : t('groupDetail.since', { month: sinceMonth(r.at, locale) })
  return (
    <section>
      <h2 className="day-title">{t('groupDetail.toAccompany')}</h2>
      <p className="mt-0.5 text-body text-ink-soft">{t('groupDetail.onlyYouSee')}</p>
      <ul className="mt-1 divide-y divide-hairline border-b border-hairline">
        {rows.slice(0, LIMIT).map((r) => (
          <li key={r.member.user_id}>
            <RoomRow
              to={`/grupos/${groupId}/personas/${r.member.user_id}`}
              state={{ from: backHere }}
              lead={<UserAvatar name={r.member.display_name ?? t('common.someone')} url={r.member.avatar_url} size={40} />}
              title={r.member.display_name ?? t('common.someone')}
              sub={reason(r)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
