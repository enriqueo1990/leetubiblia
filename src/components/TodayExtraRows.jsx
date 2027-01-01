import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { bookLabel } from '../i18n/books.js'
import { CheckIcon } from './icons.jsx'

// Filas de "También hoy": hablan como la lectura de la tapa, el nombre a la
// izquierda y lo que toca en una pastilla (28, 26 dic, Proverbios 3). Sin tarjeta ni
// portadas: con ellas la lista parecía otra app debajo de la lectura. Cuánto falta
// se ve al abrir el material (y lo dice el lector de pantalla).
// Lo leído hoy se apaga y suma su ✓ en la pastilla.
export default function TodayExtraRows({ rows }) {
  const { t, locale } = usePreferences()
  const from = { to: '/', label: t('nav.hoy') }

  return rows.map(({ key, type, item, pending }) => {
    const group = type === 'group'
    const plan = type === 'plan'
    const refs = item.refs ?? []
    const step = !group && !plan
      ? item.step
      : refs.length > 0
        ? bookLabel(refs[0], locale) + (refs.length > 1 ? ` +${refs.length - 1}` : '')
        : t('planes.dayN', { n: item.day })
    return (
      <Link
        key={key}
        to={group ? `/grupos/${item.groupId}/lectura` : plan ? `/planes/${item.planId}/lectura` : `/materiales/${item.slug}`}
        state={{ from }}
        className="day-row min-h-[56px] justify-between gap-4 py-2"
      >
        <span className={`min-w-0 text-[1.125rem] font-bold leading-snug tracking-[-0.01em] ${pending ? 'text-ink' : 'text-ink-soft'}`}>
          <span className="sr-only">{t(group ? 'hoy.extrasTypeGroup' : plan ? 'hoy.extrasTypePlan' : 'hoy.extrasTypeMaterial')}: </span>
          <span className="line-clamp-2">{group ? item.groupName : item.label}</span>
          <span className="sr-only">
            . {group || plan ? step : item.meta}
            {!pending && `. ${t('hoy.extrasReadDone')}`}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`flex h-9 min-w-9 max-w-[55%] shrink-0 items-center justify-center gap-1 rounded-full px-3 text-callout font-semibold tabular-nums text-accent-ink ${pending ? 'bg-accent-tint' : ''}`}
        >
          {!pending && <CheckIcon size={15} strokeWidth={2.4} className="shrink-0" />}
          <span className="truncate">{step}</span>
        </span>
      </Link>
    )
  })
}
