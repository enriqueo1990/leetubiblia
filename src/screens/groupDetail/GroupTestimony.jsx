import RoomRow from '../../components/RoomRow.jsx'
import { SunIcon } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { fmtDate } from '../../i18n/dates.js'

// PARA AGRADECER — la última respuesta que se contó en el grupo, y desde ahí todas. Solo
// cuando existe la primera: una sección vacía que dice «no hay nada» es ruido.
export default function GroupTestimony({ last, groupId, backHere }) {
  const { t, locale } = usePreferences()
  if (!last) return null
  return (
    <section>
      <h2 className="day-title">{t('groupDetail.testimonies')}</h2>
      <div className="border-b border-hairline">
        <RoomRow
          to={`/grupos/${groupId}/testimonios`}
          state={{ from: backHere }}
          lead={
            <span className="tone-gold flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink" aria-hidden="true">
              <SunIcon size={20} />
            </span>
          }
          title={last.title}
          sub={`${last.author_name ?? t('common.someone')}, ${fmtDate(last.answered_at, locale, { day: 'numeric', month: 'long' })}`}
        />
      </div>
    </section>
  )
}
