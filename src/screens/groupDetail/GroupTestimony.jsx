import { Link } from 'react-router-dom'
import { RowChevron } from '../../components/icons.jsx'
import { usePreferences } from '../../lib/preferences.jsx'

// Testimonios — una fila, solo cuando existe el primero: una sección vacía que
// dice "no hay nada" es ruido (el flujo para crearlos nace en la oración).
export default function GroupTestimony({ count, groupId }) {
  const { t } = usePreferences()
  if (!count) return null
  return (
    <Link
      to={`/grupos/${groupId}/testimonios`}
      className="card mt-6 flex min-h-[56px] items-center justify-between gap-3 px-4 py-3"
    >
      <span className="text-callout text-ink">{t('groupDetail.testimonies')}</span>
      <span className="flex items-center gap-2 text-body tabular-nums text-ink-soft">
        {count} <RowChevron />
      </span>
    </Link>
  )
}
