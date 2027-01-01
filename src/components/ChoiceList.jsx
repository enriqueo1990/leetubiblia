import { useId } from 'react'

// Elegir una opción entre pocas: una por renglón, con su círculo a la derecha. Entra
// cualquier texto en los tres idiomas y con letra grande, sin cortarse.
//   options  [{ key, label, sub }]
export default function ChoiceList({ options, value, onChange, label, disabled = false }) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className="divide-y divide-hairline border-b border-hairline">
      {options.map((o) => {
        const on = o.key === value
        return (
          <label key={o.key} className="flex min-h-[56px] cursor-pointer items-center gap-4 py-2.5">
            <span className="min-w-0 flex-1">
              <span className={`block text-row leading-snug text-ink ${on ? 'font-semibold' : ''}`}>{o.label}</span>
              {o.sub && <span className="mt-0.5 block text-body leading-snug text-ink-soft">{o.sub}</span>}
            </span>
            <input type="radio" name={name} checked={on} disabled={disabled} onChange={() => onChange(o.key)} className="radio-dot" />
          </label>
        )
      })}
    </div>
  )
}
