import { useState } from 'react'
import GoldSun from '../../components/GoldSun.jsx'
import RoomRow from '../../components/RoomRow.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { fmtDate } from '../../i18n/dates.js'

const LIMIT = 2

// PARA AGRADECER — los pedidos que tuvieron respuesta y se contaron en el grupo. Cada uno
// abre su pedido, con lo que pasó y las reacciones. Solo cuando existe el primero.
export default function GroupThanks({ items, backHere, onLeave }) {
  const { t, locale } = usePreferences()
  const [all, setAll] = useState(false)
  if (!items.length) return null
  return (
    <section>
      <h2 className="day-title">{t('groupDetail.testimonies')}</h2>
      <ul className="divide-y divide-hairline border-b border-hairline">
        {(all ? items : items.slice(0, LIMIT)).map((p, i) => (
          <li key={p.id} className={i >= LIMIT ? 'content-in' : ''}>
            <RoomRow
              to={`/oracion/${p.id}`}
              state={{ from: backHere }}
              onClick={onLeave}
              lead={<GoldSun />}
              title={p.title}
              sub={`${p.author_name ?? t('common.someone')}, ${fmtDate(p.answered_at, locale, { day: 'numeric', month: 'long' })}`}
            />
          </li>
        ))}
      </ul>
      {items.length > LIMIT && !all && (
        <button type="button" onClick={() => setAll(true)} className="inline-flex min-h-11 items-center text-body font-semibold text-accent-ink">
          {t('oracion.seeAllAnswered', { count: items.length })}
        </button>
      )}
    </section>
  )
}
