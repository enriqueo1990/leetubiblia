import { CheckIcon } from './icons.jsx'

// Lo que se puede hacer después de leer, con la misma forma que las lecturas de «También
// hoy» (TodayExtraRows): el nombre a la izquierda y, en la misma columna que las pastillas,
// su ícono. Cada fila es una invitación: sin marcas de «te faltó».
// `rows`: [{ key, icon, done, title, sub, onClick, expanded }]. Hecha, se apaga y lleva su ✓.
// `title`: solo si no hay ya un encabezado arriba. Sin onClick es solo lectura (la oración ya hecha).
export default function TodayCard({ rows, title }) {
  return (
    <section className={title ? 'mt-8' : 'mt-1'}>
      {title && <h3 className="day-title min-h-11">{title}</h3>}
      <div className="day-list">
        {rows.map((row) => {
          const Row = row.onClick ? 'button' : 'div'
          return (
            <Row
              key={row.key}
              {...(row.onClick && { type: 'button', onClick: row.onClick, 'aria-expanded': row.expanded })}
              className="day-row min-h-[56px] justify-between gap-4 py-2 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className={`line-clamp-2 text-[1.125rem] font-bold leading-snug tracking-[-0.01em] ${row.done ? 'text-ink-soft' : 'text-ink'}`}>
                  {row.title}
                </span>
                {row.sub && <span className="mt-0.5 line-clamp-1 text-meta leading-snug text-ink-soft">{row.sub}</span>}
              </span>
              <span
                aria-hidden="true"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-accent-ink ${row.done ? '' : 'bg-accent-tint'}`}
              >
                {row.done ? <CheckIcon size={15} strokeWidth={2.4} /> : row.icon}
              </span>
            </Row>
          )
        })}
      </div>
    </section>
  )
}
