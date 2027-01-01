import { usePreferences } from '../lib/preferences.jsx'

export default function OfflineNotice({ text = 'connection.offline.text' }) {
  const { t } = usePreferences()
  return (
    <div
      className="mb-4 rounded-input border px-4 py-3 bg-surface-alt border-control-border"
      role="status"
      aria-live="polite"
    >
      <p className="text-meta font-semibold text-ink">{t('connection.offline.title')}</p>
      <p className="mt-0.5 text-label leading-snug text-ink-soft">{t(text)}</p>
    </div>
  )
}
