import { useState } from 'react'

// Un número que cambia en el lugar («N orando», reacciones, estadísticas): el
// valor nuevo sube 3 px y aparece (count-tick, dur-fast). Nada de contar hacia
// arriba: el número es un dato, no un marcador. El primer valor no se anima
// (estaba al llegar a la pantalla); recién los cambios.
// `value`: lo que cambia (la key); `children`: lo que se muestra (por defecto,
// el valor).
export default function CountTick({ value, children, className = '' }) {
  const [initial] = useState(value)
  const moved = value !== initial
  return (
    <span key={String(value)} className={`${moved ? 'count-tick' : 'tabular-nums'} ${className}`}>
      {children ?? value}
    </span>
  )
}
