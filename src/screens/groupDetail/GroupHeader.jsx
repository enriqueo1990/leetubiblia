import { Link } from 'react-router-dom'
import Avatars from '../../components/Avatars.jsx'
import BackLink from '../../components/BackLink.jsx'
import { GearIcon, RowChevron } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

// El encabezado del grupo, en su color: cómo se llama y quiénes son. Las caras y el
// engranaje (el mismo de Hoy) abren los ajustes del grupo: las personas, invitar y lo demás.
// `only`: es el único grupo y la pestaña ya es esta sala: no hay adónde volver.
export default function GroupHeader({ group, members, linkState, only }) {
  const { t } = usePreferences()
  const to = `/grupos/${group.id}/ajustes`
  const settings = (
    <Link
      to={to}
      state={linkState}
      aria-label={t('groupDetail.manage')}
      title={t('groupDetail.manage')}
      className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-accent-ink"
    >
      <GearIcon size={19} />
    </Link>
  )

  return (
    <header className="tone-top">
      {!only && (
        <div className="flex min-h-11 items-center justify-between gap-3">
          <BackLink to="/grupos" label={t('nav.grupos')} />
          {settings}
        </div>
      )}
      <div className={`flex items-start justify-between gap-3 ${only ? '' : 'mt-2'}`}>
        <h1 className="line-clamp-3 min-w-0 break-words text-[1.875rem] font-bold leading-[1.12] tracking-[-0.025em]">{group.name}</h1>
        {/* Con un solo grupo no hay renglón para volver: el engranaje va al lado del nombre. */}
        {only && settings}
      </div>
      <Link to={to} state={linkState} className="mt-2 inline-flex min-h-11 items-center gap-3 text-body text-accent-ink">
        <Avatars people={members} size={34} solid surface="var(--accent-tint)" />
        <span className="inline-flex items-center gap-1">
          {t('groupDetail.peopleCount', { count: members.length })}
          <RowChevron />
        </span>
      </Link>
    </header>
  )
}
