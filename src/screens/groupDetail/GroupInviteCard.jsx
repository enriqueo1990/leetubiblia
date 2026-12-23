import { ShareIcon } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

// Un grupo de una persona todavía no es un grupo: invitar es lo principal.
export default function GroupInviteCard({ onInvite }) {
  const { t } = usePreferences()
  return (
    <div className="card mt-4 p-4 lg:flex lg:items-center lg:justify-between lg:gap-6">
      <div>
        <h2 className="text-row font-semibold leading-snug text-ink">{t('groupDetail.inviteFirst')}</h2>
        <p className="mt-1 text-body leading-snug text-ink-soft">{t('groupDetail.inviteFirstHint')}</p>
      </div>
      <button
        type="button"
        onClick={onInvite}
        className="btn btn-primary mt-4 flex shrink-0 items-center justify-center gap-2 lg:mt-0 lg:w-auto"
      >
        <ShareIcon size={18} /> {t('groupDetail.inviteSomeone')}
      </button>
    </div>
  )
}
