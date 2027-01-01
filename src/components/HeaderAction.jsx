import { PlusIcon } from './icons.jsx'

// Acción primaria de una pantalla de lista, junto al título (Oración, Grupos).
// Un solo estilo para todas: pill de 44 px en --accent-tint con el ícono y su nombre en
// --accent-ink. Tiene cuerpo para leerse como la acción de la pantalla, sin
// competir con una acción fuerte de contenido («Orar ahora»).
//   label    → texto corto, siempre a la vista
//   aria     → nombre completo para lectores de pantalla, si el corto no alcanza
//   icon     → otro ícono del sistema (por defecto, «+»)
//   disabled → sin conexión: baja a 0,45 y no responde
export default function HeaderAction({ label, aria, onClick, disabled = false, icon = null }) {
  return (
    <button
      type="button"
      aria-label={aria}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full bg-accent-tint pl-3 pr-4 text-accent-ink"
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      {icon ?? <PlusIcon size={20} strokeWidth={2} />}
      <span className="text-body font-semibold">{label}</span>
    </button>
  )
}
