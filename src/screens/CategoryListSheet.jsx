import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import { PlusIcon } from '../components/icons.jsx'
import { usePreferences } from '../lib/preferences.jsx'

// Ordenar las categorías de los pedidos: cada madre seguida de sus hijas, y crear una.
export default function CategoryListSheet({ categories, online, onEdit, onNew, onClose }) {
  const { t } = usePreferences()
  const [closeRef, close] = useSheetCloseRef()
  const rows = categories
    .filter((c) => c.parent_id == null)
    .flatMap((c) => [c, ...categories.filter((x) => x.parent_id === c.id)])
  return (
    <Sheet title={t('category.filter')} onCancel={onClose} closeRef={closeRef}>
      <p className="text-body leading-snug text-ink-soft">{t('category.listHelp')}</p>
      <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
        {rows.map((c) => (
          <li key={c.id} className={`flex min-h-[56px] items-center gap-3 ${c.parent_id != null ? 'pl-6' : ''}`}>
            <span className={`min-w-0 flex-1 break-words text-row leading-snug text-ink ${c.parent_id == null ? 'font-semibold' : ''}`}>{c.name}</span>
            <button
              type="button"
              disabled={!online}
              onClick={() => close(() => onEdit(c))}
              aria-label={t('category.editNamed', { name: c.name })}
              className="min-h-11 min-w-11 shrink-0 text-body font-semibold text-accent-ink disabled:opacity-45"
            >
              {t('common.edit')}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={!online}
        onClick={() => close(onNew)}
        className="mt-2 flex min-h-11 items-center gap-1.5 text-body font-semibold text-accent-ink disabled:opacity-45"
      >
        <PlusIcon size={16} /> {t('category.new')}
      </button>
    </Sheet>
  )
}
