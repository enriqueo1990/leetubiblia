import { MinusIcon } from '../../components/icons.jsx'
import RoomRow from '../../components/RoomRow.jsx'
import UserAvatar from '../../components/UserAvatar.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

// Las personas del grupo. Quién leyó no se dice en ningún lado; a quien lidera, cada
// nombre le abre la página para acompañar a esa persona.
export default function GroupMembers({ members, isOwner, groupId, backHere, onKick }) {
  const { t } = usePreferences()
  const { user } = useAuth()

  return (
    <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
      {members.map((m) => {
        const name = m.display_name ?? t('common.someone')
        const isMe = m.user_id === user?.id
        const leads = m.role === 'owner'
        const sub = [isMe && t('groupDetail.you'), leads && t('groupDetail.adminShort')].filter(Boolean).join(', ')
        const lead = <UserAvatar name={name} url={m.avatar_url} size={44} />
        return (
          <li key={m.user_id} className="flex items-center">
            {isOwner && !isMe ? (
              <>
                <RoomRow
                  to={`/grupos/${groupId}/personas/${m.user_id}`}
                  state={{ from: backHere }}
                  lead={lead}
                  title={name}
                  sub={sub}
                  className="min-w-0 flex-1"
                />
                {!leads && (
                  <button
                    type="button"
                    onClick={() => onKick(m)}
                    aria-label={t('groupDetail.removeAria', { name })}
                    className="-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft"
                  >
                    <MinusIcon size={18} />
                  </button>
                )}
              </>
            ) : (
              <div className="flex min-h-[64px] items-center gap-3 py-2.5">
                {lead}
                <span className="min-w-0">
                  <span className="block break-words text-row font-semibold leading-[1.3] text-ink">{name}</span>
                  {sub && <span className="mt-0.5 block text-body text-ink-soft">{sub}</span>}
                </span>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
