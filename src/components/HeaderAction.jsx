import { PlusIcon } from './icons.jsx'

// Acción primaria de una pantalla de lista, junto al título (Oración, Grupos).
// Un solo estilo para todas: círculo de 44 px en --accent-tint con el ícono en
// --accent-ink. Tiene cuerpo para leerse como la acción de la pantalla, sin
// competir con una acción fuerte de contenido (la tarjeta «Orar ahora»). En
// escritorio suma la etiqueta y pasa a pill.
//   label    → texto (aria-label en móvil, visible en escritorio)
//   icon     → otro ícono del sistema (por defecto, «+»)
//   disabled → sin conexión: baja a 0,45 y no responde
export default function HeaderAction({ label, onClick, disabled = false, icon = null }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full bg-accent-tint px-3 text-accent-ink lg:px-4"
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      {icon ?? <PlusIcon size={20} strokeWidth={2} />}
      <span className="hidden text-body font-semibold lg:inline">{label}</span>
    </button>
  )
}
