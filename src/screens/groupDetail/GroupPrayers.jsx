import { useState } from 'react'
import GoldSun from '../../components/GoldSun.jsx'
import RoomRow from '../../components/RoomRow.jsx'
import UserAvatar from '../../components/UserAvatar.jsx'
import { CheckIcon } from '../../components/icons.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { groupPrayerList } from '../../lib/groupPrayerList.js'

// ORAMOS JUNTOS — por quién pide oración el grupo, cuántas personas acompañan cada pedido y
// un solo botón para orar por todos, de a uno. Lo que tuvo respuesta va en la misma lista,
// con su sol: también es parte de orar juntos.
//
// `primary`: orar es lo que falta hoy (la lectura ya está), así que es el botón fuerte.
export default function GroupPrayers({
  prayers,
  answered,
  people,
  primary,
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
  const { rows, hidden, left, prayed } = groupPrayerList(prayers, answered, expanded)
  const action = `btn btn-start ${primary ? 'btn-primary' : 'btn-tint'}`
  const nameOf = (p) => (p.user_id === user?.id ? t('groupDetail.yourPrayer') : p.author_name ?? t('common.someone'))

  return (
    <section>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4">
        <h2 className="day-title">{t('groupDetail.wePray')}</h2>
        {prayers.length > 0 && (
          <button type="button" onClick={onAddPrayer} disabled={!online} className="min-h-11 text-body font-semibold text-accent-ink disabled:opacity-50">
            {t('groupDetail.addPrayer')}
          </button>
        )}
      </div>

      {/* Lo que se hace va arriba, como «Orar ahora» en Oración; los pedidos, debajo. */}
      {prayers.length === 0 ? (
        <>
          <p className="text-row leading-snug text-ink-soft">{t('groupDetail.noPrayers', { count: people })}</p>
          <button type="button" onClick={onAddPrayer} disabled={!online} className={`${action} mt-4 disabled:opacity-50`}>
            {t('groupDetail.addPrayer')}
          </button>
        </>
      ) : left === 0 ? (
        <p className="mt-1 flex items-center gap-3 text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-ink" role="status">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-action text-on-accent" aria-hidden="true">
            <CheckIcon size={19} strokeWidth={2.6} />
          </span>
          {t('groupDetail.prayedForAll')}
        </p>
      ) : (
        <button type="button" onClick={onPray} className={`${action} mt-1`}>
          {t(prayed > 0 ? 'orar.more' : 'groupDetail.prayForGroup')}
        </button>
      )}

      {rows.length > 0 && (
        <ul className="mt-3 divide-y divide-hairline border-b border-hairline">
          {rows.map(({ prayer: p, kind, doneToday }) => (
            <li key={p.id} className={p.id === newPrayerId ? 'prayer-card-enter' : ''}>
              <RoomRow
                to={`/oracion/${p.id}`}
                state={{ from: backHere }}
                onClick={() => onLeave?.(expanded)}
                lead={
                  kind === 'answered' ? (
                    <GoldSun />
                  ) : (
                    <UserAvatar name={p.author_name ?? t('common.someone')} url={p.author_avatar} size={40} />
                  )
                }
                title={p.title}
                sub={
                  kind === 'answered'
                    ? t('groupDetail.answeredBy', { name: nameOf(p) })
                    : p.intercessor_count > 0
                      ? t('groupDetail.prayingBy', { name: nameOf(p), count: p.intercessor_count })
                      : nameOf(p)
                }
                tag={
                  doneToday && (
                    <span className="shrink-0 text-accent-ink">
                      <CheckIcon size={19} strokeWidth={2.4} />
                      <span className="sr-only">{t('prayerDetail.prayedToday')}</span>
                    </span>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <button type="button" onClick={() => setExpanded(true)} className="flex min-h-11 items-center text-body font-semibold text-accent-ink">
          {t('groupDetail.seeAllPrayers')}
        </button>
      )}
    </section>
  )
}
