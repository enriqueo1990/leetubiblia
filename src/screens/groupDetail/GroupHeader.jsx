import { Link } from 'react-router-dom'
import { GearIcon } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { meetingFromGroup, meetingPhrase } from '../../lib/meeting.js'

// El nombre del grupo y una sola línea: cuántos son y cada cuánto se juntan. La
// línea abre Personas; el engranaje, Administrar (solo lo ve quien lidera).
export default function GroupHeader({ group, isOwner, membersCount, linkState }) {
  const { t } = usePreferences()
  const phrase = meetingPhrase(t, meetingFromGroup(group))

  return (
    <>
      <div className="mt-3 flex items-start justify-between gap-2">
        <h1 className="line-clamp-2 min-w-0 break-words text-screen font-bold leading-tight tracking-tight text-ink">
          {group.name}
        </h1>
        {isOwner && (
          <Link
            to={`/grupos/${group.id}/administrar`}
            state={linkState}
            aria-label={t('groupDetail.manageAria')}
            className="-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft"
          >
            <GearIcon size={22} />
          </Link>
        )}
      </div>
      <Link
        to={`/grupos/${group.id}/personas`}
        state={linkState}
        className="inline-flex min-h-11 items-center gap-1 text-body text-ink-soft"
      >
        <span>
          {t('groupDetail.peopleCount', { count: membersCount })}
          {phrase && ` · ${phrase}`}
        </span>
        <span aria-hidden="true">›</span>
      </Link>
    </>
  )
}
