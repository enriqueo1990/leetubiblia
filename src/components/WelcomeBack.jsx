import { useState } from 'react'
import { usePreferences } from '../lib/preferences.jsx'
import InlineError from './InlineError.jsx'
import { fmtPlanEnd } from '../lib/planEnd.js'
import ConfirmDialog from './ConfirmDialog.jsx'
import { Link } from 'react-router-dom'

// «Qué bueno verte», en la tapa de Hoy: para quien vuelve después de unos días. Las
// salidas reales con su pasaje, sin contar lo que falta. En enero suma empezar el plan de nuevo.
//   lastDay → hasta dónde marcó (0 = nada) · resume { day, passage } · onResume (mueve el
//   plan; endsOn: cuándo termina así, en los planes largos) · today (el pasaje de hoy) · onToday (deja los huecos) · onMarkAll (los da por leídos) · restartTo
export default function WelcomeBack({ lastDay, resume, endsOn, today, busy, error, onResume, onToday, onMarkAll, restartTo }) {
  const { t, locale } = usePreferences()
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
      <h2 id="welcome-back" className="text-[1.75rem] font-bold leading-tight tracking-tight text-ink">{t('hoy.back.title')}</h2>
      <p className="mt-1 text-callout leading-snug text-ink-soft">
        {lastDay > 0 ? t('hoy.back.text', { day: lastDay }) : t('hoy.back.textNone')}
      </p>
      <button type="button" onClick={onResume} disabled={busy} aria-busy={busy} className="btn btn-primary btn-start mt-5 min-h-[52px] py-3 text-callout">
        {busy
          ? t('hoy.reprogramando')
          : resume.passage
            ? t('hoy.back.continuePassage', { passage: resume.passage })
            : t('hoy.back.resume', { day: resume.day })}
      </button>
      {endsOn && <p className="mb-4 mt-2 text-callout leading-snug text-ink-soft">{t('hoy.back.ends', { date: fmtPlanEnd(endsOn, locale) })}</p>}
      <button type="button" onClick={onToday} disabled={busy} className="btn btn-secondary btn-start mt-2.5 min-h-[52px] py-3 text-callout">
        {today ? t('hoy.back.todayPassage', { passage: today }) : t('hoy.back.today')}
      </button>
      {error && <InlineError message={t('hoy.reprogramarError')} className="mt-3 w-fit rounded-inner bg-surface px-3 py-2 font-medium" />}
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
