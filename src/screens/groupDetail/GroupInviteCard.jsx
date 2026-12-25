import { RowChevron, ShareIcon } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

// Un grupo de una persona todavía no es un grupo: invitar va primero, en un renglón
// con el tinte de acento. El botón lleno sigue siendo el de la lectura.
export default function GroupInviteCard({ onInvite }) {
  const { t } = usePreferences()
  return (
    <button
      type="button"
      onClick={onInvite}
      className="card mt-3 flex min-h-[60px] w-full items-center gap-3 bg-accent-tint px-4 py-3 text-left"
      style={{ boxShadow: 'none' }}
    >
      <ShareIcon size={20} className="shrink-0 text-accent-ink" />
      <span className="min-w-0 flex-1 text-row font-semibold leading-snug text-ink">{t('groupDetail.inviteFirst')}</span>
      <RowChevron />
    </button>
  )
}
