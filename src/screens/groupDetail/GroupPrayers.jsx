import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckIcon, HeartIcon, PlusIcon } from '../../components/icons.jsx'
import PrayerRow from '../../components/PrayerRow.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import SectionLabel from '../../components/SectionLabel.jsx'
import { ROOM_LABEL } from './roomLabel.js'
import { fmtDate } from '../../i18n/dates.js'

// Oración — visible para todos, con "Orar" inline. Una sola card agrupada, con la
// misma fila que Oración › De mis grupos (PrayerRow): un pedido se ve igual en los
// dos lados. La descripción y quiénes oran están en el detalle.
export default function GroupPrayers({
  prayers,
  groupId,
  groupName,
  onAddPrayer,
  onTogglePraying,
  prayerErrors = {},
  newPrayerId = null,
  defaultExpanded = false,
  onLeave,
  online = true,
}) {
  const { t, locale } = usePreferences()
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
  const toggle = (p) => {
    if (!interceding(p)) setJustPrayed(p.id)
    onTogglePraying(p)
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
              <PrayerRow
                key={p.id}
                // El conteo sale de la lista, que ya suma o saca mi oración al instante.
                p={{ ...p, intercessor_count: p.intercessors.length }}
                className={
                  p.id === newPrayerId ? 'prayer-card-enter' : revealed && i >= LIMIT ? 'content-in' : ''
                }
                meta={[
                  fmtDate(p.created_at, locale, { day: 'numeric', month: 'short' }),
                  p.user_id === user?.id ? t('groupDetail.yourPrayer') : p.author_name ?? t('common.someone'),
                ]}
                onClick={() => {
                  onLeave?.(expanded)
                  navigate(`/oracion/${p.id}`, {
                    state: { from: { to: `/grupos/${groupId}`, label: groupName || t('nav.grupos') } },
                  })
                }}
                actions={
                  p.user_id === user?.id ? null : (
                    // Un solo botón que cambia de estado, con el mismo ancho: al tocarlo
                    // no se corre el título. No se deshabilita mientras guarda (GroupDetail
                    // ya ignora el segundo toque): así no pierde el foco.
                    <button
                      type="button"
                      onClick={() => toggle(p)}
                      disabled={!online}
                      aria-pressed={interceding(p)}
                      aria-label={`${interceding(p) ? t('groupDetail.prayingStatus') : t('groupDetail.pray')}: ${p.title}`}
                      className={`mr-1.5 inline-flex min-h-11 min-w-[92px] shrink-0 items-center justify-center gap-1 rounded-pill text-body font-semibold text-accent-ink ${
                        interceding(p) ? (justPrayed === p.id ? 'check-draw-now' : '') : 'bg-accent-tint'
                      }`}
                      style={{ opacity: !online ? 0.55 : 1 }}
                    >
                      {interceding(p) && <CheckIcon size={15} strokeWidth={2.2} draw={justPrayed === p.id} />}
                      {interceding(p) ? t('groupDetail.prayingStatus') : t('groupDetail.pray')}
                    </button>
                  )
                }
              >
                {prayerErrors[p.id] && (
                  <p className="pb-2 pr-2.5 text-label text-danger" role="alert">
                    {/* Ya volvió atrás: si sigue en «Orando», lo que falló fue sacarla. */}
                    {t(interceding(p) ? 'common.saveError' : 'groupDetail.prayError')}{' '}
                    <button
                      type="button"
                      onClick={() => toggle(p)}
                      className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-2"
                    >
                      {t('common.retry')}
                    </button>
                  </p>
                )}
              </PrayerRow>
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
