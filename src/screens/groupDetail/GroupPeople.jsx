import { useState } from 'react'
import RoomRow from '../../components/RoomRow.jsx'
import SectionLabel from '../../components/SectionLabel.jsx'
import UserAvatar from '../../components/UserAvatar.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

const LIMIT = 5

// QUIÉNES SOMOS — las personas del grupo e invitar. Quién leyó no se dice. A quien lidera,
// cada nombre le abre una hoja para acompañar a esa persona.
export default function GroupPeople({ members, me, isOwner, onPerson, onInvite }) {
  const { t } = usePreferences()
  const [all, setAll] = useState(false)
  // Uno más que el límite entra: «ver las 6» para mostrar una sola no ahorra nada.
  const short = members.length > LIMIT + 1 && !all

  return (
    <section>
      <SectionLabel className="mb-0">{t('groupDetail.whoWeAre')}</SectionLabel>
      <ul className="divide-y divide-hairline border-b border-hairline">
        {(short ? members.slice(0, LIMIT) : members).map((m, i) => {
          const name = m.display_name ?? t('common.someone')
          const isMe = m.user_id === me
          const leads = m.role === 'owner'
          const sub = isMe ? t(leads ? 'groupDetail.youLead' : 'groupDetail.you') : leads ? t('groupDetail.adminShort') : null
          const lead = <UserAvatar name={name} url={m.avatar_url} size={40} />
          return (
            <li key={m.user_id} className={i >= LIMIT && members.length > LIMIT + 1 ? 'content-in' : ''}>
              {isOwner && !isMe ? (
                <RoomRow onClick={() => onPerson(m)} lead={lead} title={name} sub={sub} />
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
      {short && (
        <button type="button" onClick={() => setAll(true)} className="inline-flex min-h-11 items-center text-body font-semibold text-accent-ink">
          {t('groupDetail.seeAllPeople', { count: members.length })}
        </button>
      )}
      <button type="button" onClick={onInvite} className="btn btn-tint btn-start mt-4">
        {t('groupDetail.inviteSomeone')}
      </button>
    </section>
  )
}
