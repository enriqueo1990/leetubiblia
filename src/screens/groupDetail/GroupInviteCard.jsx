import { usePreferences } from '../../lib/preferences.jsx'

// Un grupo de una persona todavía no es un grupo: invitar va primero.
export default function GroupInviteCard({ onInvite }) {
  const { t } = usePreferences()
  return (
    <section>
      <h2 className="day-title">{t('groupDetail.inviteFirst')}</h2>
      <p className="mt-1 text-row leading-snug text-ink-soft">{t('groupDetail.inviteFirstText')}</p>
      <button type="button" onClick={onInvite} className="btn mt-4 btn-tint btn-start">
        {t('groupDetail.sendLink')}
      </button>
    </section>
  )
}
