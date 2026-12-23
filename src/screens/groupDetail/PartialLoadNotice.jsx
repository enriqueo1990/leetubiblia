import { usePreferences } from '../../lib/preferences.jsx'

// Parte del grupo no se pudo actualizar: se muestra lo que hay y se avisa.
export default function PartialLoadNotice({ onRetry }) {
  const { t } = usePreferences()
  return (
    <div className="mt-3 rounded-input border border-control-border bg-surface-alt px-4 py-3" role="status">
      <p className="text-label leading-snug text-ink-soft">{t('groupDetail.partialLoadError')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 inline-flex min-h-11 items-center font-semibold text-accent-ink"
      >
        {t('common.retry')}
      </button>
    </div>
  )
}
