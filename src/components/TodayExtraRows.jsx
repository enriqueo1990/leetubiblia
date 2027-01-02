import { Link, useNavigate } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { passageSummary } from '../lib/passageGroups.js'
import { useLeaveReading } from '../hooks/useLeaveReading.js'
import { groupTone } from '../lib/groupTone.js'
import { isCalendarMaterial } from '../lib/materials.js'
import { BooksIcon, CalendarIcon, CheckIcon, MoonIcon, PeopleIcon, RowChevron, SunIcon } from './icons.jsx'
import IconTile from './IconTile.jsx'
import SwipeRow from './SwipeRow.jsx'

// Filas de «También hoy»: el nombre y, debajo, qué toca («Pregunta 28 de 129», «Lectura
// del 2 de enero», «Proverbios 3»). Antes iba suelto en una pastilla («28», «2 ene») y no
// se sabía qué era. Sin portadas: con ellas la lista parecía otra app debajo de la lectura;
// un ícono chico distingue el segundo plan, el grupo, el devocional y los textos históricos.
// Lo leído hoy se apaga y cambia la flecha por su ✓. Un libro o el segundo plan se dejan
// deslizando; la lectura de un grupo no es de uno solo: deslizarla lleva al grupo.
const iconOf = (type, slug) =>
  type === 'plan' ? CalendarIcon : type === 'group' ? PeopleIcon : !isCalendarMaterial(slug) ? BooksIcon : slug.endsWith('vespertinas') ? MoonIcon : SunIcon

export default function TodayExtraRows({ rows }) {
  const { t, locale } = usePreferences()
  const from = { to: '/', label: t('nav.hoy') }
  const { leaveBook, leaveSecondPlan } = useLeaveReading()
  const navigate = useNavigate()

  return rows.map(({ key, type, item, pending }) => {
    const group = type === 'group'
    const plan = type === 'plan'
    const day = t('planes.dayN', { n: item.day })
    const passage = item.refs?.length ? passageSummary(item.refs, locale) : null
    const sub = group ? passage ?? day : plan ? [day, passage].filter(Boolean).join(' · ') : item.meta
    const name = group ? item.groupName : item.label
    const row = (
      <Link
        key={key}
        to={group ? `/grupos/${item.groupId}` : plan ? `/planes/${item.planId}/lectura` : `/materiales/${item.slug}`}
        state={{ from }}
        className="day-row min-h-[64px] gap-3.5 py-2.5"
      >
        <IconTile icon={iconOf(type, item.slug)} tone={group ? groupTone(item.groupId) : ''} done={!pending} />
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 text-[1.125rem] font-bold leading-snug tracking-[-0.01em] ${pending ? 'text-ink' : 'text-ink-soft'}`}>
            <span className="sr-only">{t(group ? 'hoy.extrasTypeGroup' : plan ? 'hoy.extrasTypePlan' : isCalendarMaterial(item.slug) ? 'library.kind.devotional' : 'hoy.extrasTypeMaterial')}: </span>
            {name}
          </span>
          <span className="mt-0.5 line-clamp-2 text-body leading-snug tabular-nums text-ink-soft">{sub}</span>
          {!pending && <span className="sr-only">{t('hoy.extrasReadDone')}</span>}
        </span>
        {pending ? <RowChevron /> : <CheckIcon size={19} strokeWidth={2.4} className="shrink-0 text-accent-ink" />}
      </Link>
    )
    if (group) {
      return (
        <SwipeRow key={key} label={t('reading.goToGroup')} about={name} stays tone={groupTone(item.groupId)} onAction={() => navigate(`/grupos/${item.groupId}`, { state: { from } })}>
          {row}
        </SwipeRow>
      )
    }
    return (
      <SwipeRow
        key={key}
        label={t('reading.leave')}
        about={name}
        onAction={() => (plan ? leaveSecondPlan(name, item.map?.size > 0 && item.day != null, rows.find((x) => x.type === 'group' && x.item.planId === item.planId)?.item.groupName) : leaveBook(item.slug))}
      >
        {row}
      </SwipeRow>
    )
  })
}
