// Control segmentado iOS-like. options: [{ key, label }]. Controlado por value/onChange.
// La opción elegida la marca UN solo indicador que se desliza por debajo de los
// botones (translateX de a un ancho de opción, curva spring), como en iOS: el
// ojo sigue el movimiento en vez de ver que una pastilla se apaga y otra se
// prende. El texto solo cambia de color (dur-fast).
export default function Segmented({ options, value, onChange, className = '', label }) {
  const n = options.length
  const index = options.findIndex((o) => o.key === value)
  return (
    <div
      className={`relative flex rounded-input p-1 ${className} bg-segment-track`}
      role="radiogroup"
      aria-label={label}
    >
      {index >= 0 && (
        <span
          aria-hidden="true"
          /* radio concéntrico: track rounded-input (14) − padding (4) = 10.
             Ancho de una opción: el riel menos sus 4 px de cada lado, entre n. */
          className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-inner bg-segment-active transition-transform duration-base ease-spring"
          style={{
            width: `calc((100% - 8px) / ${n})`,
            transform: `translateX(${index * 100}%)`,
            boxShadow: 'var(--shadow-card)',
          }}
        />
      )}
      {options.map((o) => {
        const active = o.key === value
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.key)}
            className="relative min-h-11 flex-1 rounded-inner px-2 py-2 text-body transition-colors duration-fast ease-standard"
            style={{
              color: active ? 'var(--text-primary)' : 'var(--text-soft)',
              fontWeight: active ? 600 : 500,
            }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
