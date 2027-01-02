import { usePreferences } from '../../lib/preferences.jsx'

// Un grupo de una persona todavía no es un grupo: invitar va primero.
export default function GroupInviteCard({ primary, onInvite }) {
  const { t } = usePreferences()
  return (
    <section>
      <h2 className="day-title flex min-h-11 items-center">{t('groupDetail.inviteFirst')}</h2>
      <p className="text-row leading-snug text-ink-soft">{t('groupDetail.inviteFirstText')}</p>
      <button type="button" onClick={onInvite} className={`btn btn-start mt-4 ${primary ? 'btn-primary' : 'btn-tint'}`}>
        {t('groupDetail.sendLink')}
      </button>
    </section>
  )
}
