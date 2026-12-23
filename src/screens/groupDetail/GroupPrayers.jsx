import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckIcon, HeartIcon, PlusIcon } from '../../components/icons.jsx'
import Avatars from '../../components/Avatars.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import SectionLabel from '../../components/SectionLabel.jsx'
import { ROOM_LABEL } from './roomLabel.js'
import CountTick from '../../components/CountTick.jsx'

// Oración — visible para todos, con "Orar" inline. Una sola card agrupada
// (filas + hairlines) en vez de una card por pedido.
export default function GroupPrayers({
  prayers,
  groupId,
  groupName,
  onAddPrayer,
  onPray,
  onUnpray,
  prayerAction,
  newPrayerId = null,
  defaultExpanded = false,
  onLeave,
  online = true,
}) {
  const { t } = usePreferences()
  const { user } = useAuth()
  const navigate = useNavigate()
  // Ver el resto acá mismo: ir a /oracion sacaba del grupo y mezclaba todos.
  const [expanded, setExpanded] = useState(defaultExpanded)
  // Los que aparecen al tocar «ver los demás» entran con content-in; si el
  // grupo ya abría desplegado (volver de un pedido), quietos.
  const [revealed, setRevealed] = useState(false)
  const LIMIT = 4
  const hidden = Math.max(0, prayers.length - LIMIT)
  const interceding = (p) => p.intercessors.some((x) => x.user_id === user?.id)
  // El pedido por el que acabo de orar: su ✓ se dibuja (check-draw, como al
  // marcar leído en Hoy). Optimista: GroupDetail suma mi intercesión al instante
  // y la saca si el guardado falla; acá no se atenúa ni se muestra «…» mientras
  // tanto, porque el estado ya es el nuevo.
  const [justPrayed, setJustPrayed] = useState(null)
  const pray = (p) => {
    setJustPrayed(p.id)
    onPray(p)
  }

  return (
    <>
      <SectionLabel
        className={prayers.length > 0 ? 'mt-4 mb-0' : ROOM_LABEL}
        action={
          // Enlace de sección: el relleno de acento queda para la lectura (una sola
          // acción primaria por pantalla). Sin pedidos, la tarjeta vacía ya invita.
          prayers.length > 0 ? (
            <button
              type="button"
              onClick={onAddPrayer}
              disabled={!online}
              aria-label={t('groupDetail.sharePrayerAria')}
              className="-mr-2 inline-flex min-h-11 items-center gap-1 px-2 text-label font-medium disabled:opacity-45 text-accent-ink"
            >
              <PlusIcon size={16} /> {t('groupDetail.addPrayer')}
            </button>
          ) : null
        }
      >
        {t('groupDetail.wePray')}
      </SectionLabel>
      {prayers.length === 0 ? (
        <button type="button" onClick={onAddPrayer} disabled={!online} className="card flex w-full items-center gap-3 p-4 text-left disabled:opacity-60">
          <span
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full text-accent-ink bg-accent-tint"
            aria-hidden="true"
          >
            <HeartIcon size={20} />
          </span>
          <span className="min-w-0">
            <span className="block text-body text-ink">{t('groupDetail.noPrayers')}</span>
            <span className="mt-0.5 block text-label font-semibold text-accent-ink">
              {t('groupDetail.shareFirst')} ›
            </span>
          </span>
        </button>
      ) : (
        <>
          <ul className="card divide-y divide-hairline">
            {(expanded ? prayers : prayers.slice(0, LIMIT)).map((p, i) => (
              <li
                key={p.id}
                className={
                  p.id === newPrayerId ? 'prayer-card-enter' : revealed && i >= LIMIT ? 'content-in' : undefined
                }
              >
                <button
                  type="button"
                  onClick={() => {
                    onLeave?.(expanded)
                    navigate(`/oracion/${p.id}`, {
                      state: {
                        from: {
                          to: `/grupos/${groupId}`,
                          label: groupName || t('nav.grupos'),
                        },
                      },
                    })
                  }}
                  className="block w-full p-4 text-left"
                >
                  <p className="text-callout font-semibold leading-snug text-ink">{p.title}</p>
                  {p.description && (
                    <p className="mt-1 line-clamp-2 text-label leading-snug text-ink-soft">{p.description}</p>
                  )}
                </button>
                <div className="flex items-center justify-between gap-3 px-4 pb-4">
                  <div className="flex min-w-0 items-center gap-1.5 text-label text-ink-soft">
                    <span className="min-w-0 truncate">{p.author_name ?? t('common.someone')} ·</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {p.intercessors.length > 0 && (
                        <Avatars people={p.intercessors} size={22} surface="var(--surface)" />
                      )}
                      {p.intercessors.length > 0 ? (
                        <CountTick value={p.intercessors.length}>
                          {t('groupDetail.nPraying', { count: p.intercessors.length })}
                        </CountTick>
                      ) : (
                        t('groupDetail.nobodyYet')
                      )}
                    </span>
                  </div>
                  {p.user_id === user?.id ? (
                    <span className="shrink-0 text-label text-ink-soft">{t('groupDetail.yourPrayer')}</span>
                  ) : interceding(p) ? (
                    <button
                      type="button"
                      onClick={() => onUnpray(p)}
                      disabled={!online || prayerAction?.busyId === p.id}
                      aria-pressed="true"
                      className={`inline-flex min-h-11 shrink-0 items-center gap-1 text-label font-semibold text-accent-ink ${
                        justPrayed === p.id ? 'check-draw-now' : ''
                      }`}
                      style={{ opacity: !online ? 0.55 : 1 }}
                    >
                      <CheckIcon size={15} strokeWidth={2.2} draw={justPrayed === p.id} /> {t('groupDetail.prayingStatus')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => pray(p)}
                      disabled={!online || prayerAction?.busyId === p.id}
                      aria-pressed="false"
                      className="min-h-11 shrink-0 rounded-pill px-4 text-label font-semibold bg-accent-tint text-accent-ink"
                      style={{ opacity: !online ? 0.55 : 1 }}
                    >
                      {t('groupDetail.pray')}
                    </button>
                  )}
                </div>
                {prayerAction?.errorId === p.id && (
                  <p className="px-4 pb-3 text-label text-danger" role="alert">
                    {t('groupDetail.prayError')}{' '}
                    <button
                      type="button"
                      onClick={() => (interceding(p) ? onUnpray(p) : pray(p))}
                      className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-2"
                    >
                      {t('common.retry')}
                    </button>
                  </p>
                )}
              </li>
            ))}
          </ul>
          {hidden > 0 && !expanded && (
            <button
              type="button"
              onClick={() => {
                setRevealed(true)
                setExpanded(true)
              }}
              className="mt-2 inline-flex min-h-11 items-center text-meta font-semibold text-accent-ink"
            >
              {t('groupDetail.seeAllPrayers', { count: prayers.length })} ↓
            </button>
          )}
        </>
      )}
    </>
  )
}
