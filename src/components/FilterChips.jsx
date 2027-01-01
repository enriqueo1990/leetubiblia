import { useEffect, useRef } from 'react'

// Filtros de una lista, en una fila que se desliza (en escritorio, en varias líneas). El
// elegido va lleno y siempre queda a la vista. Lo usan Oración y Planes.
//   options  [{ key, label }]
export default function FilterChips({ options, value, onChange, label, className = '' }) {
  const row = useRef(null)
  useEffect(() => {
    const el = row.current
    const chip = el?.querySelector('[aria-pressed="true"]')
    if (!chip) return
    const left = chip.offsetLeft - el.offsetLeft
    if (left < el.scrollLeft + 24 || left + chip.offsetWidth > el.scrollLeft + el.clientWidth - 24) el.scrollLeft = left - 24
  }, [value, options.length])
  return (
    <div ref={row} role="group" aria-label={label} className={`scroll-row -mx-6 flex gap-2 overflow-x-auto px-6 lg:mx-0 lg:flex-wrap lg:px-0 ${className}`}>
      {options.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-pressed={value === c.key}
          onClick={() => onChange(c.key)}
          className={`h-11 max-w-[15rem] shrink-0 truncate rounded-full border px-4 text-body font-semibold ${
            value === c.key ? 'border-transparent bg-ink text-app' : 'border-control-border text-ink'
          }`}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}
