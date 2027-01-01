import { Link } from 'react-router-dom'
import { RowChevron } from './icons.jsx'

// Una fila de lista sobre el papel: título, una línea de contexto y la flecha que dice
// que se abre. La usan la sala del grupo, las personas, Oración, Lecturas, Progreso y
// Ajustes (ahí, con `value`: lo elegido, a la derecha).
//   lead     lo que va antes del título (avatar, tapa, sol dorado)
//   tag      pastilla antes de la flecha
//   end      reemplaza a la flecha (otro ícono, «Copiado»)
export default function RoomRow({ to, state, href, onClick, disabled, lead = null, title, sub, value = null, tag = null, end, tone = 'text-ink', className = '', as: Title = 'span' }) {
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <Title className={`line-clamp-2 block break-words text-row font-semibold leading-[1.3] ${tone}`}>{title}</Title>
        {sub && <span className="mt-0.5 line-clamp-3 block text-body leading-snug text-ink-soft">{sub}</span>}
      </span>
      {value && <span className="max-w-[46%] shrink-0 truncate text-callout text-ink-soft">{value}</span>}
      {tag}
      {end === undefined ? <RowChevron /> : end}
    </>
  )
  const cls = `row-main flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left disabled:opacity-50 ${className}`
  if (to)
    return (
      <Link to={to} state={state} onClick={onClick} className={cls}>
        {body}
      </Link>
    )
  if (href)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {body}
      </a>
    )
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls}>
      {body}
    </button>
  )
}
