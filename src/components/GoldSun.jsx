import { SunIcon } from './icons.jsx'

// El sol dorado de lo que tuvo respuesta: igual en Oración y en la sala de un grupo.
export default function GoldSun() {
  return (
    <span className="tone-gold flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink" aria-hidden="true">
      <SunIcon size={20} />
    </span>
  )
}
