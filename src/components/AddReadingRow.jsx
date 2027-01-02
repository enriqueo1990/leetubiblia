import { usePreferences } from '../lib/preferences.jsx'
import { PlusIcon } from './icons.jsx'

// «+ Sumar otra lectura»: la última fila de una lista de lecturas, igual en todo Hoy.
// `aligned`: debajo de filas con ícono (IconTile), el + va en la misma columna.
export default function AddReadingRow({ onClick, aligned = false, className = '' }) {
  const { t } = usePreferences()
  return (
    <button type="button" onClick={onClick} className={`flex min-h-[56px] w-full items-center ${aligned ? 'gap-3.5' : 'gap-2.5'} border-t border-hairline py-2 text-left text-callout font-semibold text-accent-ink ${className}`}>
      <span className={aligned ? 'flex w-11 justify-center' : ''}>
        <PlusIcon size={aligned ? 20 : 18} />
      </span>
      {t('addReading.title')}
    </button>
  )
}
