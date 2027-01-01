import { usePreferences } from '../../lib/preferences.jsx'

// Un paso de la bienvenida: volver arriba, una pregunta grande y lo que haga falta para
// contestarla. Sin logo ni barra de avance: cada pantalla pide una sola cosa.
// El contenido arranca arriba (no centrado): el teclado del celular no tapa el botón.
export default function Step({ title, sub, onBack, children }) {
  const { t } = usePreferences()
  return (
    <div
      className="mx-auto flex min-h-[100dvh] max-w-content flex-col px-6 pb-8 lg:pt-[8vh]"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}
    >
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex min-h-11 items-center self-start px-2 text-body font-medium text-accent-ink"
        >
          ‹{'\u00A0'}{t('common.back')}
        </button>
      ) : (
        <div className="h-11" aria-hidden="true" />
      )}
      <h1 className="mt-4 text-balance break-words text-[2.5rem] font-bold leading-[1.08] tracking-[-0.03em] text-ink">{title}</h1>
      {sub && <div className="mt-3 text-row leading-relaxed text-ink-soft">{sub}</div>}
      {children}
    </div>
  )
}

// Los pasos para instalar, numerados.
export function NumberedSteps({ steps, icon }) {
  return (
    <ol className="mt-8 space-y-5">
      {steps.map((label, i) => (
        <li key={i} className="flex items-center gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-row font-bold text-accent-ink">{i + 1}</span>
          <span className="min-w-0 flex-1 text-row font-semibold leading-snug text-ink">{label}</span>
          {i === 0 && <span className="shrink-0 text-accent-ink">{icon}</span>}
        </li>
      ))}
    </ol>
  )
}
