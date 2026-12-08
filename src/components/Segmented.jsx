import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Control segmentado iOS-like. options: [{ key, label }]. Controlado por value/onChange.
// La opción elegida la marca UN solo indicador que se desliza por debajo de los
// botones (curva spring), como en iOS: el ojo sigue el movimiento en vez de ver
// que una pastilla se apaga y otra se prende. El texto solo cambia de color
// (dur-fast).
//
// El indicador se posiciona MIDIENDO el botón activo (offsetLeft/offsetWidth) y
// no con «un enésimo del riel»: los botones son flex-1, pero una etiqueta larga
// (portugués, texto grande, 320 px) los hace medir distinto y el indicador de
// ancho fijo quedaba corrido. Un ResizeObserver vuelve a medir si cambia el
// tamaño (rotar, cambiar el tamaño de letra, otro idioma).
export default function Segmented({ options, value, onChange, className = '', label }) {
  const n = options.length
  const index = options.findIndex((o) => o.key === value)
  const buttons = useRef([])
  // { x, w } del botón activo, en px relativos al riel. null hasta medir.
  const [box, setBox] = useState(null)
  // Sin animación en la primera pintura: el indicador aparece en su lugar, no
  // viaja desde la izquierda. Se habilita en el cuadro siguiente al de medir.
  const [animate, setAnimate] = useState(false)

  useLayoutEffect(() => {
    const btn = index >= 0 ? buttons.current[index] : null
    if (!btn) return
    const measure = () => {
      const next = { x: btn.offsetLeft, w: btn.offsetWidth }
      setBox((prev) => (prev && prev.x === next.x && prev.w === next.w ? prev : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    // El activo puede moverse sin cambiar de ancho si crece otro: se observan todos.
    buttons.current.forEach((b) => b && ro.observe(b))
    return () => ro.disconnect()
  }, [index, n])

  useEffect(() => {
    if (!box || animate) return
    const id = requestAnimationFrame(() => setAnimate(true))
    return () => cancelAnimationFrame(id)
  }, [box, animate])

  return (
    <div
      className={`relative flex rounded-input p-1 ${className} bg-segment-track`}
      role="radiogroup"
      aria-label={label}
    >
      {index >= 0 && (
        <span
          aria-hidden="true"
          /* radio concéntrico: track rounded-input (14) − padding (4) = 10. */
          className={`pointer-events-none absolute bottom-1 left-0 top-1 rounded-inner bg-segment-active ${
            animate ? 'transition-[transform,width] duration-base ease-spring' : ''
          }`}
          style={
            box
              ? { width: box.w, transform: `translateX(${box.x}px)`, boxShadow: 'var(--shadow-card)' }
              : {
                  // Antes de medir (sin layout): el reparto parejo de siempre.
                  left: 4,
                  width: `calc((100% - 8px) / ${n})`,
                  transform: `translateX(${index * 100}%)`,
                  boxShadow: 'var(--shadow-card)',
                }
          }
        />
      )}
      {options.map((o, i) => {
        const active = o.key === value
        return (
          <button
            key={o.key}
            ref={(el) => {
              buttons.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.key)}
            // Sin min-w-0 a propósito: forzar anchos iguales cortaría palabras
            // por la mitad («Seman-a») con letra grande. Cada botón mide al menos
            // su palabra más larga y el indicador sigue al que esté activo.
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
