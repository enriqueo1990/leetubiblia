// Toggle accesible estilo iOS (track 48×29, knob 24). On = acento de acción (contraste con la perilla blanca).
// Único origen del switch en la app: expone role="switch" + aria-checked para
// que el estado se anuncie. Acepta `label` (aria-label) cuando no hay texto visible.
//   busy → guardando: ignora toques y avisa con aria-busy, SIN bajar la opacidad (el
//          0,5 queda para el disabled real).
export default function Switch({ on, onChange, label, disabled = false, busy = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={disabled}
      onClick={() => !disabled && !busy && onChange?.(!on)}
      className="relative inline-flex h-11 w-12 shrink-0 items-center justify-center"
      style={{
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span
        aria-hidden="true"
        className="relative block h-[29px] w-12 rounded-full transition-[background-color,border-color] duration-base ease-standard"
        style={{
          backgroundColor: on ? 'var(--accent-action)' : 'var(--surface-alt)',
          border: on ? '1px solid transparent' : '1px solid var(--control-border)',
        }}
      >
        {/* La perilla se corre con transform (no con left): el compositor la
            mueve sin recalcular el layout, con la curva spring de los controles. */}
        <span
          className="absolute left-[2px] top-[2px] h-[23px] w-[23px] rounded-full transition-transform duration-base ease-spring"
          style={{
            transform: on ? 'translateX(19px)' : 'translateX(0)',
            backgroundColor: 'var(--on-accent)',
            boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
          }}
        />
      </span>
    </button>
  )
}
