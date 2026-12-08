// Cifra grande + rótulo. Único origen de las cifras de la app (Progreso, Tu
// recorrido, el cierre de un plan, el resumen privado del grupo).
//   por defecto → tarjeta (.card) con la cifra alineada a la izquierda.
//   bare        → sin tarjeta, para ir dentro de otra (resumen del grupo, cierre de plan).
//   center      → centrada (solo el cierre de plan, que va en una grilla con divisores).
//   accent      → cifra en --accent-ink; si no, en tinta.
import CountTick from './CountTick.jsx'

export default function StatTile({ value, label, accent = false, bare = false, center = false, className = '' }) {
  return (
    <div className={`${bare ? '' : 'card p-4'} flex-1 ${center ? 'text-center' : ''} ${className}`}>
      <p className={`stat-num text-screen font-bold ${accent ? 'text-accent-ink' : 'text-ink'}`}>
        {/* Si la cifra cambia a la vista (marcar, reprogramar), el número nuevo entra con count-tick. */}
        <CountTick value={value} />
      </p>
      <p className="mt-0.5 text-label leading-tight text-ink-soft">{label}</p>
    </div>
  )
}
