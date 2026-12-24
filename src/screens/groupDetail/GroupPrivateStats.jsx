import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import StatTile from '../../components/StatTile.jsx'

// Lo privado de quien lidera, en Administrar, en UNA sola card con separador interno (resumen +
// semana): dos cajas gemelas apiladas eran ritmo monótono. Los miembros nunca
// ven esta sección. Sin porcentaje de respondidos: que Dios responda no es una
// meta del grupo.
export default function GroupPrivateStats({ stats, weekRows }) {
  const { t } = usePreferences()
  const { user } = useAuth()

  if (!stats && weekRows.length === 0) return null

  const DAY_LETTERS = t('groupDetail.weekDayLetters').split(',')
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return d
  })

  return (
    <div className="card divide-y divide-hairline">
      {weekRows.length > 0 && (
        <div className="p-5">
          <h3 className="text-label font-semibold text-ink-soft">{t('groupDetail.weekLabel')}</h3>
          <div className="mt-4 space-y-2.5">
            {/* Header con la letra del día real de cada columna; "hoy" en acento. */}
            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="min-w-0 flex-1" />
              <div className="flex gap-1.5">
                {weekDates.map((d, i) => (
                  <span
                    key={i}
                    className="flex h-[18px] w-[18px] items-center justify-center text-label font-semibold"
                    style={{ color: i === 6 ? 'var(--accent-ink)' : 'var(--text-soft)' }}
                  >
                    {DAY_LETTERS[d.getDay()]}
                  </span>
                ))}
              </div>
            </div>
            {weekRows.map((m) => {
              const readDays = m.week.filter(Boolean).length
              return (
                <div
                  key={m.user_id}
                  className="flex items-center gap-3"
                  aria-label={t('groupDetail.weekAria', { name: m.display_name ?? t('common.someone'), days: readDays })}
                >
                  <span className="min-w-0 flex-1 truncate text-meta text-ink">
                    {m.display_name ?? t('common.someone')}
                    {m.user_id === user?.id && <span className="text-ink-soft"> {t('groupDetail.youParen')}</span>}
                  </span>
                  <div className="flex gap-1.5" aria-hidden="true">
                    {m.week.map((read, i) => (
                      <span key={i} className="flex h-[18px] w-[18px] items-center justify-center">
                        <span
                          className="h-[10px] w-[10px] rounded-full"
                          style={
                            read
                              ? { backgroundColor: 'var(--accent)' }
                              : { backgroundColor: 'var(--surface-alt)', border: '1px solid var(--hairline)' }
                          }
                        />
                      </span>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          <p className="mt-3 text-label text-ink-soft">{t('groupDetail.weekHint')}</p>
        </div>
      )}

      {stats && (
        <div className="p-5">
          <h3 className="text-label font-semibold text-ink-soft">{t('groupDetail.summary')}</h3>
          <div className="mt-4 flex gap-4">
            <StatTile bare accent value={stats.active} label={t('groupDetail.statActive')} />
            <StatTile bare accent value={stats.answered} label={t('groupDetail.statAnswered')} />
            <StatTile bare accent value={stats.praying_week} label={t('groupDetail.statPrayingWeek')} />
          </div>
        </div>
      )}
    </div>
  )
}
