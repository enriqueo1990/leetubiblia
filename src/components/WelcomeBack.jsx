import { useState } from 'react'
import { usePreferences } from '../lib/preferences.jsx'
import InlineError from './InlineError.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import { Link } from 'react-router-dom'

// «Qué bueno verte»: para quien vuelve después de unos días. Una sola tarjeta con las
// salidas reales, sin contar lo que falta. En enero suma empezar el plan de nuevo.
//   lastDay → hasta dónde marcó (0 = nada) · resume { day, passage } · onResume (mueve el
//   plan) · onToday (deja los huecos) · onMarkAll (los da por leídos) · restartTo
export default function WelcomeBack({ lastDay, resume, busy, error, onResume, onToday, onMarkAll, restartTo }) {
  const { t } = usePreferences()
  const [confirming, setConfirming] = useState(false)
  const [marking, setMarking] = useState(false)
  const [markFailed, setMarkFailed] = useState(false)

  async function markAll() {
    setMarking(true)
    setMarkFailed(false)
    try {
      await onMarkAll()
      setConfirming(false)
    } catch {
      setMarkFailed(true)
    } finally {
      setMarking(false)
    }
  }

  return (
    <section aria-labelledby="welcome-back">
      <h2 id="welcome-back" className="day-title text-[1.5rem]">{t('hoy.back.title')}</h2>
      <p className="mt-1 text-callout leading-snug text-ink-soft">
        {lastDay > 0 ? t('hoy.back.text', { day: lastDay }) : t('hoy.back.textNone')}
      </p>
      <button type="button" onClick={onResume} disabled={busy} aria-busy={busy} className="btn btn-primary mt-4">
        {busy
          ? t('hoy.reprogramando')
          : resume.passage
            ? t('hoy.back.resumePassage', { day: resume.day, passage: resume.passage })
            : t('hoy.back.resume', { day: resume.day })}
      </button>
      <button type="button" onClick={onToday} disabled={busy} className="btn mt-2.5 btn-tint btn-start">
        {t('hoy.back.today')}
      </button>
      {error && <InlineError message={t('hoy.reprogramarError')} className="mt-2 text-center" />}
      <button type="button" onClick={() => setConfirming(true)} disabled={busy} className="text-action mt-1 text-accent-ink">
        {t('hoy.back.forgot')}
      </button>
      {restartTo && (
        <Link {...restartTo} className="text-action !mt-0 text-accent-ink">
          {t('hoy.back.restart')}
        </Link>
      )}
      {confirming && (
        <ConfirmDialog
          title={t('hoy.back.forgotTitle')}
          message={t('hoy.back.forgotText')}
          confirmLabel={t('hoy.back.forgotConfirm')}
          busy={marking}
          error={markFailed ? t('common.saveError') : null}
          onConfirm={markAll}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  )
}
