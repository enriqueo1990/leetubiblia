import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { passageSummary } from '../lib/passageGroups.js'
import { CheckIcon, RowChevron } from './icons.jsx'

// Filas de «También hoy»: el nombre y, debajo, qué toca («Pregunta 28 de 129», «Lectura
// del 2 de enero», «Proverbios 3»). Antes iba suelto en una pastilla («28», «2 ene») y no
// se sabía qué era. Sin portadas: con ellas la lista parecía otra app debajo de la lectura.
// Lo leído hoy se apaga y cambia la flecha por su ✓.
export default function TodayExtraRows({ rows }) {
  const { t, locale } = usePreferences()
  const from = { to: '/', label: t('nav.hoy') }

  return rows.map(({ key, type, item, pending }) => {
    const group = type === 'group'
    const plan = type === 'plan'
    const day = t('planes.dayN', { n: item.day })
    const passage = item.refs?.length ? passageSummary(item.refs, locale) : null
    const sub = group ? passage ?? day : plan ? [day, passage].filter(Boolean).join(' · ') : item.meta
    return (
      <Link
        key={key}
        to={group ? `/grupos/${item.groupId}` : plan ? `/planes/${item.planId}/lectura` : `/materiales/${item.slug}`}
        state={{ from }}
        className="day-row min-h-[64px] justify-between gap-4 py-2.5"
      >
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 text-[1.125rem] font-bold leading-snug tracking-[-0.01em] ${pending ? 'text-ink' : 'text-ink-soft'}`}>
            <span className="sr-only">{t(group ? 'hoy.extrasTypeGroup' : plan ? 'hoy.extrasTypePlan' : 'hoy.extrasTypeMaterial')}: </span>
            {group ? item.groupName : item.label}
          </span>
          <span className="mt-0.5 line-clamp-2 text-body leading-snug tabular-nums text-ink-soft">{sub}</span>
          {!pending && <span className="sr-only">{t('hoy.extrasReadDone')}</span>}
        </span>
        {pending ? <RowChevron /> : <CheckIcon size={19} strokeWidth={2.4} className="shrink-0 text-accent-ink" />}
      </Link>
    )
  })
}
