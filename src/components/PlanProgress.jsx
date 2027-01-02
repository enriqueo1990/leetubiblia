import { usePreferences } from '../lib/preferences.jsx'
import { fmtPlanEnd } from '../lib/planEnd.js'

// Cuánto va de un plan, igual para el principal y el segundo: días leídos, %, la barra y
// cuándo termina. El % recién desde el 1: al empezar (o al volver) un "0%" desanima.
//   big      la página del plan: solo la barra, más alta, y la fecha (el día y el % van
//            con el nombre; repetirlos era decir tres veces lo mismo)
//   behind   quedaron días sin marcar: la fecha aclara que es a un día por vez
// Va dentro de filas que son enlaces: solo <span>.
export default function PlanProgress({ read, total, percent, endsOn, behind = false, big = false }) {
  const { t, locale } = usePreferences()
  return (
    <span className={`block ${big ? 'mt-4 text-callout leading-snug text-ink-soft' : ''}`}>
      {!big && (
        <span className="block tabular-nums">
          {t('progreso.planDays', { read, total })}
          {percent > 0 && ` · ${percent}\u00a0%`}
        </span>
      )}
      <span className={`block overflow-hidden rounded-full bg-hairline ${big ? 'h-2.5' : 'mt-2 h-1.5'}`} aria-hidden="true">
        <span className="progress-fill block h-full rounded-full bg-accent-action" style={{ '--progress': read > 0 ? Math.max(2, percent) / 100 : 0 }} />
      </span>
      {endsOn && <span className={`block ${big ? 'mt-2.5' : 'mt-2'}`}>{t(behind ? 'planes.endsPace' : 'planes.ends', { date: fmtPlanEnd(endsOn, locale) })}</span>}
    </span>
  )
}
