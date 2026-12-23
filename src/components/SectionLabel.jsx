// Rótulo de sección en mayúsculas: el encabezado que ordena las pantallas de
// lista y de detalle (Ajustes, Lecturas, Planes, Progreso, Oración, grupo...).
// Un solo tamaño (.eyebrow, 13 px) y un solo borde izquierdo: el del título y las tarjetas, siempre un <h2> para que el lector de pantalla lo anuncie
// como sección. El margen superior lo pone cada pantalla con `className` ("mt-7");
// el inferior es mb-2 salvo que se pase otro (mb-*).
//
//   action   botón o enlace a la derecha del rótulo ("Cambiar", "+")
//   accent   color de acento (HOY del grupo); por defecto, text-ink-soft
//   as       otra etiqueta si el h2 no corresponde (p. ej. 'label' dentro de un formulario)
export default function SectionLabel({
  children,
  action = null,
  accent = false,
  as: Tag = 'h2',
  className = '',
  ...props
}) {
  const tone = accent ? 'text-accent-ink' : 'text-ink-soft'
  const margin = /(^|\s)mb-/.test(className) ? '' : 'mb-2'
  const label = (
    <Tag
      className={`eyebrow ${tone} ${action ? '' : `${margin} ${className}`}`}
      {...props}
    >
      {children}
    </Tag>
  )
  if (!action) return label
  return (
    <div className={`flex items-center justify-between gap-3 ${margin} ${className}`}>
      {label}
      {action}
    </div>
  )
}
