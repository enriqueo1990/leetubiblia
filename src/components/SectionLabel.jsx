// Encabezado de sección de las pantallas: un título de verdad, en negrita y con la tinta
// del texto (refresh 2027-01; antes, mayúsculas chicas y grises). Siempre un <h2>, para que
// el lector de pantalla lo anuncie como sección. El margen de arriba lo pone cada pantalla
// con `className` ("mt-9"); el de abajo es mb-2 salvo que se pase otro (mb-*).
//
//   action   botón o enlace a la derecha del título ("Editar")
//   as       otra etiqueta: el rótulo chico, para las opciones de una hoja (igual que el de un campo)
export default function SectionLabel({ children, action = null, as: Tag = 'h2', className = '', ...props }) {
  const margin = /(^|\s)mb-/.test(className) ? '' : 'mb-2'
  const look = Tag === 'h2' ? 'text-[1.375rem] font-bold leading-snug tracking-[-0.02em] text-ink' : 'text-meta font-semibold text-ink'
  const label = (
    <Tag className={`${look} ${action ? '' : `${margin} ${className}`}`} {...props}>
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
