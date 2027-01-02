import { Link } from 'react-router-dom'
import Avatars from '../../components/Avatars.jsx'
import BackLink from '../../components/BackLink.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { meetingFromGroup, meetingPhrase } from '../../lib/meeting.js'

// El encabezado del grupo, en su color: cómo se llama, cuántos son y cada cuánto se juntan.
// Quien lidera tiene arriba a la derecha la puerta a los datos del grupo.
// `only`: es el único grupo y la pestaña ya es esta sala: no hay adónde volver.
export default function GroupHeader({ group, isOwner, members, linkState, only }) {
  const { t } = usePreferences()
  const phrase = meetingPhrase(t, meetingFromGroup(group))

  return (
    <header className="tone-top">
      {(!only || isOwner) && (
        <div className="flex min-h-11 items-center justify-between gap-3">
          {only ? <span /> : <BackLink to="/grupos" label={t('nav.grupos')} />}
          {isOwner && (
            <Link
              to={`/grupos/${group.id}/administrar`}
              state={linkState}
              className="flex min-h-11 items-center rounded-full bg-[color-mix(in_srgb,var(--accent-ink)_12%,transparent)] px-4 text-body font-semibold text-accent-ink"
            >
              {t('groupDetail.manage')}
            </Link>
          )}
        </div>
      )}
      <h1 className="mt-2 line-clamp-3 break-words text-[1.875rem] font-bold leading-[1.12] tracking-[-0.025em]">{group.name}</h1>
      <div className="mt-3 flex items-center gap-3 text-body">
        <Avatars people={members} size={34} solid surface="var(--accent-tint)" />
        <p className="min-w-0 leading-snug">
          {t('groupDetail.peopleCount', { count: members.length })}
          {phrase && `. ${t('groupDetail.meets', { phrase })}`}
        </p>
      </div>
    </header>
  )
}
