import { Link } from 'react-router-dom'
import Avatars from '../../components/Avatars.jsx'
import BackLink from '../../components/BackLink.jsx'
import { RowChevron } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { meetingFromGroup, meetingPhrase } from '../../lib/meeting.js'

const PILL = 'flex min-h-11 items-center rounded-full bg-[color-mix(in_srgb,var(--accent-ink)_12%,transparent)] px-4 text-body font-semibold text-accent-ink'

// El encabezado del grupo, corto y en su color: cómo se llama, cada cuánto se juntan y
// quiénes son. Arriba a la derecha, lo que puede hacer cada quien: administrar o invitar.
export default function GroupHeader({ group, isOwner, members, onInvite, linkState }) {
  const { t } = usePreferences()
  const phrase = meetingPhrase(t, meetingFromGroup(group))

  return (
    <header className="tone-top">
      <div className="flex items-center justify-between gap-3">
        <BackLink to="/grupos" label={t('nav.grupos')} />
        {isOwner ? (
          <Link to={`/grupos/${group.id}/administrar`} state={linkState} className={PILL}>
            {t('groupDetail.manage')}
          </Link>
        ) : (
          <button type="button" onClick={onInvite} className={PILL}>
            {t('groupDetail.invite')}
          </button>
        )}
      </div>
      <h1 className="mt-2 line-clamp-3 break-words text-[1.875rem] font-bold leading-[1.12] tracking-[-0.025em]">{group.name}</h1>
      {phrase && <p className="mt-1 text-body">{t('groupDetail.meets', { phrase })}</p>}
      <Link
        to={`/grupos/${group.id}/personas`}
        state={linkState}
        className="mt-1 inline-flex min-h-[52px] items-center gap-3 text-callout font-semibold"
      >
        <Avatars people={members} size={34} solid surface="var(--accent-tint)" />
        <span>{t('groupDetail.seePeople')}</span>
        <RowChevron className="-ml-2" />
      </Link>
    </header>
  )
}
