import { usePreferences } from '../lib/preferences.jsx'
import { PlusIcon } from './icons.jsx'

// «+ Sumar otra lectura»: la última fila de una lista de lecturas, igual en todo Hoy.
export default function AddReadingRow({ onClick, className = '' }) {
  const { t } = usePreferences()
  return (
    <button type="button" onClick={onClick} className={`flex min-h-[56px] w-full items-center gap-2.5 border-t border-hairline py-2 text-left text-callout font-semibold text-accent-ink ${className}`}>
      <PlusIcon size={18} />
      {t('addReading.title')}
    </button>
  )
}
