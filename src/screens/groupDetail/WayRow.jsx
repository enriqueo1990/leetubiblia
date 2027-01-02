import { CheckIcon } from '../../components/icons.jsx'

// Una manera de leer del grupo (un mismo plan, o cada persona con su lectura). Misma forma
// que elegir un plan en una hoja (PlanCard mode="select"), con un ícono en lugar de tapa.
export default function WayRow({ icon: Icon, title, text, active, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`flex w-full items-center gap-4 p-4 text-left transition-colors duration-base ease-standard ${active ? 'bg-accent-tint' : ''}`}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink" aria-hidden="true">
        <Icon size={21} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-row font-semibold leading-snug text-ink">{title}</span>
        <span className="mt-0.5 block text-body leading-snug text-ink-soft">{text}</span>
      </span>
      <span
        aria-hidden="true"
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${active ? 'border-transparent bg-accent-action text-on-accent' : 'border-control-border'}`}
      >
        {active && <CheckIcon size={14} strokeWidth={3} />}
      </span>
    </button>
  )
}
