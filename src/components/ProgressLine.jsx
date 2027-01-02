// La barra fina de avance: `value` de 0 a 1. Dentro de filas que son enlaces: solo <span>.
export default function ProgressLine({ value, className = 'mt-2 h-1.5' }) {
  return (
    <span className={`block overflow-hidden rounded-full bg-hairline ${className}`} aria-hidden="true">
      <span className="progress-fill block h-full rounded-full bg-accent-action" style={{ '--progress': value > 0 ? Math.max(0.02, Math.min(1, value)) : 0 }} />
    </span>
  )
}
