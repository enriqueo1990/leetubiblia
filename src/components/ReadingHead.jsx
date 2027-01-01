import { Link } from 'react-router-dom'
import { RowChevron } from './icons.jsx'

// De quién es esta lectura (el segundo plan o un grupo) y en qué día va; lleva a su
// detalle. El protagonista sigue siendo el pasaje, debajo.
export default function ReadingHead({ to, state, title, sub }) {
  return (
    <h1 className="mt-3">
      <Link to={to} state={state} className="row-main flex w-fit max-w-full items-center gap-2">
        <span className="min-w-0">
          <span className="line-clamp-2 block break-words text-section font-bold leading-snug tracking-tight text-ink">{title}</span>
          {sub && <span className="mt-0.5 block text-callout leading-snug tabular-nums text-ink-soft">{sub}</span>}
        </span>
        <RowChevron />
      </Link>
    </h1>
  )
}
