import { useState } from 'react'
import { useAppUpdate } from '../hooks/useAppUpdate.js'
import { applyAppUpdate } from '../lib/appUpdate.js'
import { usePreferences } from '../lib/preferences.jsx'
import { useLeaving } from '../lib/motion.js'

export default function AppUpdateBanner() {
  const available = useAppUpdate()
  const { t } = usePreferences()
  const [dismissed, setDismissed] = useState(false)
  // Baja desde arriba al aparecer (banner-in) y, con «Más tarde», se desvanece
  // antes de irse (fade-out, dur-exit).
  const [leaving, leave] = useLeaving()

  if (!available || dismissed) return null

  return (
    <div
      className={`fixed inset-x-4 z-50 mx-auto max-w-content rounded-container p-4 bg-surface ${leaving ? 'fade-out' : 'banner-in'}`}
      style={{ top: 'max(env(safe-area-inset-top), 12px)',
        boxShadow: 'var(--shadow-overlay)' }}
      role="status"
      aria-live="polite"
    >
      <p className="text-callout font-semibold text-ink">{t('appUpdate.title')}</p>
      <p className="mt-1 text-label leading-snug text-ink-soft">{t('appUpdate.text')}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={applyAppUpdate} className="btn btn-primary flex-1 px-3 py-2 text-body">
          {t('appUpdate.apply')}
        </button>
        <button
          type="button"
          onClick={() => leave(() => setDismissed(true))}
          className="btn btn-secondary flex-1 px-3 py-2 text-body"
        >
          {t('appUpdate.later')}
        </button>
      </div>
    </div>
  )
}
