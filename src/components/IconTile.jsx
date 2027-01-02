// Un ícono en su cuadrito, antes del título de una fila: dice de qué tipo es sin leerla. El
// mismo ícono quiere decir lo mismo en toda la app: calendario, un plan; libros, la
// Biblioteca; personas, un grupo; sol o luna, un devocional.
// `tone`: la clase de color de un grupo (lib/groupTone.js). `done`: ya leído, apagado.
export default function IconTile({ icon: Glyph, tone = '', done = false }) {
  return (
    <span className={`${tone} flex h-11 w-11 shrink-0 items-center justify-center rounded-inner ${done ? 'bg-surface-alt text-ink-soft' : 'bg-accent-tint text-accent-ink'}`} aria-hidden="true">
      <Glyph size={22} />
    </span>
  )
}
