import { Link } from 'react-router-dom'
import { RowChevron } from './icons.jsx'

// Una fila de lista sobre el papel: título, una línea de contexto y la flecha que dice
// que se abre. La usan la sala del grupo, las personas y Oración.
export default function RoomRow({ to, state, onClick, lead = null, title, sub, tag = null, className = '', as: Title = 'span' }) {
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <Title className="line-clamp-2 block break-words text-row font-semibold leading-[1.3] text-ink">{title}</Title>
        {sub && <span className="mt-0.5 line-clamp-2 block text-body leading-snug text-ink-soft">{sub}</span>}
      </span>
      {tag}
      <RowChevron />
    </>
  )
  const cls = `row-main flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left ${className}`
  return to ? (
    <Link to={to} state={state} onClick={onClick} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  )
}
