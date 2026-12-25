import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import { CheckIcon, PencilIcon, PlusIcon } from '../components/icons.jsx'
import { usePreferences } from '../lib/preferences.jsx'

// Elegir qué categoría se ve en Oración, crear una o editarla. Vive en una hoja para
// que la pantalla sea la lista de pedidos y no una botonera arriba de la lista.
//   onPick(id | null) · onEdit(category) · onNew()
export default function CategoryPickerSheet({ categories, value, countAll, countIn, online, onPick, onEdit, onNew, onClose }) {
  const { t } = usePreferences()
  const [closeRef, close] = useSheetCloseRef()
  // Cada madre seguida de sus hijas.
  const rows = categories
    .filter((c) => c.parent_id == null)
    .flatMap((c) => [c, ...categories.filter((x) => x.parent_id === c.id)])

  const row = (id, name, count, category) => {
    const on = value === id
    return (
      <li key={id ?? 'all'} className="flex items-center">
        <button
          type="button"
          aria-pressed={on}
          aria-label={t('category.chipLabel', { name, count })}
          onClick={() => close(() => onPick(id))}
          className={`flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 text-left ${category?.parent_id ? 'pl-10' : 'pl-4'} pr-3`}
        >
          <span className={`min-w-0 flex-1 break-words text-row leading-snug ${on ? 'font-semibold text-accent-ink' : 'text-ink'}`}>
            {name}
          </span>
          {on && <CheckIcon size={18} strokeWidth={2.2} className="shrink-0 text-accent-ink" />}
          <span aria-hidden="true" className="shrink-0 text-body tabular-nums text-ink-soft">{count}</span>
        </button>
        {category ? (
          <button
            type="button"
            disabled={!online}
            onClick={() => close(() => onEdit(category))}
            aria-label={t('category.editNamed', { name })}
            className="mr-1 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft disabled:opacity-45"
          >
            <PencilIcon size={16} />
          </button>
        ) : (
          <span className="mr-1 w-11 shrink-0" />
        )}
      </li>
    )
  }

  return (
    <Sheet title={t('category.filter')} onCancel={onClose} closeRef={closeRef}>
      <ul className="card divide-y divide-hairline">
        {row(null, t('category.all'), countAll, null)}
        {rows.map((c) => row(c.id, c.name, countIn(c.id), c))}
      </ul>
      <button
        type="button"
        disabled={!online}
        onClick={() => close(onNew)}
        className="mt-2 flex min-h-11 items-center gap-1.5 px-1 text-body font-semibold text-accent-ink disabled:opacity-45"
      >
        <PlusIcon size={16} /> {t('category.new')}
      </button>
    </Sheet>
  )
}
