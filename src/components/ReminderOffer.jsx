import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { inputStyleOnCard } from './formStyles.js'
import { subscribeToPush } from '../lib/push.js'
import { dismissReminderOffer } from '../lib/reminderOffer.js'
import { BellIcon, RowChevron, XIcon } from './icons.jsx'

// Oferta del recordatorio diario en Hoy, justo después de marcar una lectura.
// Antes se pedía en el onboarding, antes de leer nada y con una hora fija (07:00);
// acá llega en el momento de más ganas y con la hora en que la persona de verdad
// lee, precargada. Se descarta por usuario; Ajustes sigue teniendo el switch.

// La hora actual, redondeada a los 5 minutos: "mañana a esta hora". De madrugada, a la mañana.
function nowRounded() {
  const d = new Date()
  if (d.getHours() < 5 || d.getHours() >= 23) return '08:00'
  const total = Math.round((d.getHours() * 60 + d.getMinutes()) / 5) * 5
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export default function ReminderOffer({ onStart, onClose }) {
  const { user, updateProfile } = useAuth()
  const { t } = usePreferences()
  const [time, setTime] = useState(nowRounded)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)
  // Una fila; la hora y el botón aparecen al tocarla.
  const [open, setOpen] = useState(false)

  // Tras activarlo, la confirmación queda a la vista un momento y la tarjeta se va.
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => onClose?.(), 2600)
    return () => clearTimeout(id)
  }, [done, onClose])

  function dismiss() {
    dismissReminderOffer(user?.id)
    onClose?.()
  }

  function reasonMessage(reason) {
    if (reason === 'denied') return t('ajustes.push.denied')
    if (reason === 'unsupported') return t('ajustes.push.unsupported')
    if (reason === 'no-key') return t('ajustes.push.noKey')
    return t('ajustes.push.generic')
  }

  async function activate() {
    if (!user || busy) return
    onStart?.()
    setBusy(true)
    setError(null)
    const res = await subscribeToPush(user.id)
    if (!res.ok) {
      setError(reasonMessage(res.reason))
      setBusy(false)
      return
    }
    const { error: saveError } = await updateProfile({
      reminder_enabled: true,
      reminder_time: `${time}:00`,
    })
    setBusy(false)
    if (saveError) {
      setError(t('ajustes.push.generic'))
      return
    }
    setDone(true)
  }

  if (done) {
    return (
      <section className="card mt-6 p-4" role="status">
        <p className="text-body font-medium text-ink">
          <span aria-hidden="true" className="text-accent-ink">✦</span>{' '}
          {t('reminderOffer.done', { time })}
        </p>
      </section>
    )
  }

  if (!open) {
    return (
      <div className="mt-6 flex items-center border-t border-hairline">
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2 text-left">
          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink">
            <BellIcon size={18} />
          </span>
          <span className="min-w-0 flex-1 text-row font-semibold leading-[1.3] text-ink">{t('reminderOffer.title', { time: time.replace(/^0/, '') })}</span>
          <RowChevron />
        </button>
        <button type="button" onClick={dismiss} aria-label={t('reminderOffer.dismiss')} className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft">
          <XIcon size={18} />
        </button>
      </div>
    )
  }

  return (
    <section className="card mt-6 p-4" aria-labelledby="reminder-offer-title">
      <div className="flex items-start gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink"
          aria-hidden="true"
        >
          <BellIcon size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="reminder-offer-title" className="text-row font-semibold text-ink">
            {t('reminderOffer.title', { time })}
          </h2>
          <p className="mt-1 text-meta leading-snug text-ink-soft">{t('reminderOffer.text')}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <label htmlFor="reminder-offer-time" className="text-callout text-ink">
          {t('ajustes.hora')}
        </label>
        <input
          id="reminder-offer-time"
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value || time)}
          className="min-h-11 rounded-input px-3 text-callout outline-none"
          style={inputStyleOnCard}
        />
      </div>

      {error && (
        <p className="mt-3 text-label leading-snug text-danger" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="btn btn-secondary mt-4 text-accent-ink border-accent-ink"
        onClick={activate}
        disabled={busy}
        // Secundario: la barra de acción de Hoy ya tiene el botón principal.
        style={{ opacity: busy ? 0.6 : 1 }}
      >
        {busy ? t('reminderOffer.activating') : t('reminderOffer.cta')}
      </button>
      <button
        type="button"
        className="text-action mt-1 text-ink-soft"
        onClick={dismiss}
      >
        {t('hoy.install.dismiss')}
      </button>
    </section>
  )
}
