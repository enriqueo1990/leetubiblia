import { useState } from 'react'
import RoomRow from '../../components/RoomRow.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

const LIMIT = 4

// OREMOS POR — los pedidos del grupo, cada uno con su detalle, y un solo botón que lleva
// a orar por todos, de a uno.
export default function GroupPrayers({
  prayers,
  backHere,
  onAddPrayer,
  onPray,
  newPrayerId = null,
  defaultExpanded = false,
  onLeave,
  online = true,
}) {
  const { t } = usePreferences()
  const { user } = useAuth()
  // Ver el resto acá mismo: ir a /oracion sacaba del grupo y mezclaba todos.
  const [expanded, setExpanded] = useState(defaultExpanded)
  // Los que aparecen al tocar «ver los demás» entran con content-in; si el
  // grupo ya abría desplegado (volver de un pedido), quietos.
  const [revealed, setRevealed] = useState(false)

  if (prayers.length === 0) {
    return (
      <section>
        <h2 className="day-title">{t('groupDetail.wePray')}</h2>
        <p className="mt-1 text-row leading-snug text-ink-soft">{t('groupDetail.noPrayers')}</p>
        <button
          type="button"
          onClick={onAddPrayer}
          disabled={!online}
          className="btn mt-4 btn-tint btn-start disabled:opacity-50"
        >
          {t('groupDetail.shareFirst')}
        </button>
      </section>
    )
  }

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="day-title">{t('groupDetail.wePray')}</h2>
        <button
          type="button"
          onClick={onAddPrayer}
          disabled={!online}
          className="min-h-11 text-body font-semibold text-accent-ink disabled:opacity-50"
        >
          {t('groupDetail.addPrayer')}
        </button>
      </div>
      <ul className="divide-y divide-hairline border-b border-hairline">
        {(expanded ? prayers : prayers.slice(0, LIMIT)).map((p, i) => (
          <li key={p.id} className={p.id === newPrayerId ? 'prayer-card-enter' : revealed && i >= LIMIT ? 'content-in' : ''}>
            <RoomRow
              to={`/oracion/${p.id}`}
              state={{ from: backHere }}
              onClick={() => onLeave?.(expanded)}
              title={p.title}
              sub={p.user_id === user?.id ? t('groupDetail.yourPrayer') : p.author_name ?? t('common.someone')}
            />
          </li>
        ))}
      </ul>
      {prayers.length > LIMIT && !expanded && (
        <button
          type="button"
          onClick={() => {
            setRevealed(true)
            setExpanded(true)
          }}
          className="inline-flex min-h-11 items-center text-body font-semibold text-accent-ink"
        >
          {t('groupDetail.seeAllPrayers', { count: prayers.length })}
        </button>
      )}
      <button type="button" onClick={onPray} className="btn mt-4 btn-tint btn-start">
        {t('groupDetail.prayForGroup')}
      </button>
    </section>
  )
}
