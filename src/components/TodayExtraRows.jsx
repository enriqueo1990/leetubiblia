import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { bookLabel } from '../i18n/books.js'
import { CheckIcon, PeopleIcon } from './icons.jsx'
import BookCover from './BookCover.jsx'

// Hasta 2 referencias en la línea; el resto se resume como "+N".
function refsLine(refs, locale) {
  if (!refs?.length) return null
  const labels = refs.slice(0, 2).map((ref) => bookLabel(ref, locale))
  const extra = refs.length - labels.length
  return labels.join(' · ') + (extra > 0 ? ` +${extra}` : '')
}

// Filas de "También hoy": lo que toca, no un catálogo. Todas iguales: la seña a la
// izquierda (la tapa bien chica, o el ícono del grupo), el nombre entero y por
// dónde va. Lo leído hoy se apaga y lleva su ✓ a la derecha.
export default function TodayExtraRows({ rows }) {
  const { t, locale } = usePreferences()
  const from = { to: '/', label: t('nav.hoy') }

  return rows.map(({ key, type, item, pending }) => {
    const group = type === 'group'
    const detail = group
      ? [refsLine(item.refs, locale), t('planes.dayN', { n: item.day })].filter(Boolean).join(' · ')
      : item.meta
    const faded = pending ? '' : 'opacity-60'
    return (
      <Link
        key={key}
        to={group ? `/grupos/${item.groupId}/lectura` : `/materiales/${item.slug}`}
        state={{ from }}
        className="hover-row flex min-h-[58px] w-full items-center gap-3.5 px-4 py-2 text-left"
      >
        <span className={`flex w-[28px] shrink-0 justify-center text-ink-soft ${faded}`}>
          {group ? <PeopleIcon size={20} /> : <BookCover slug={item.slug} size="thumb" className="w-full" />}
        </span>
        <span className={`min-w-0 flex-1 ${faded}`}>
          <span className="sr-only">{t(group ? 'hoy.extrasTypeGroup' : 'hoy.extrasTypeMaterial')}: </span>
          <span className="line-clamp-2 text-body leading-snug text-ink">{group ? item.groupName : item.label}</span>
          <span className="mt-0.5 block truncate text-label tabular-nums text-ink-soft">{detail}</span>
        </span>
        {!pending && (
          <span className="shrink-0 text-accent-ink">
            <CheckIcon size={18} />
            <span className="sr-only">{t('hoy.extrasReadDone')}</span>
          </span>
        )}
      </Link>
    )
  })
}
