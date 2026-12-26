// Armado puro de las filas de "También hoy" (sin React ni JSX, para poder
// probarlo con node:test). Recibe lo ya cargado y devuelve la lista final.
import { fmtDate } from '../i18n/dates.js'
import {
  calendarEntryNumber,
  entryOfLabel,
  getMaterial,
  isCalendarMaterial,
  isReadToday,
} from './materials.js'

export function buildExtraRows({ groupReadings, materials, contents, profile, t, locale, now = new Date() }) {
  // El grupo que sigue exactamente tu plan personal duplicaría la lectura
  // principal de Hoy: se descarta.
  const visibleGroups = (groupReadings ?? []).filter(
    (r) =>
      !(
        r.planId === profile?.active_plan_id &&
        r.planStartDate === profile?.plan_start_date
      )
  )

  const materialRows = (materials ?? [])
    .map((m) => {
      const content = contents?.[m.slug]
      if (!content) return null
      // El nombre completo: la ficha tiene lugar (la portada ya da el corto).
      const label = getMaterial(m.slug)?.name ?? content.name
      // Por fecha: siempre hay una lectura para hoy. Si ya se marcó, la fila queda
      // como hecha ("✓ Leído") y baja al final.
      if (isCalendarMaterial(m.slug)) {
        const n = calendarEntryNumber(now)
        const done = isReadToday(profile, m.slug, now)
        return {
          slug: m.slug,
          label,
          step: fmtDate(now, locale, { day: 'numeric', month: 'short' }),
          meta: done ? t('hoy.read') : entryOfLabel(t, m.slug, n, content.total, locale),
          done,
        }
      }
      // Un material terminado no es "una lectura para hoy": sigue en Ajustes ›
      // Materiales como "Completado · repasar", pero deja de ocupar el día.
      if (m.position > content.total) return null
      // Si ya leyó una hoy, la fila queda hecha y nombra la que leyó, no la que sigue.
      const done = m.position > 1 && isReadToday(profile, m.slug, now)
      const at = done ? m.position - 1 : m.position
      const n = content.entries[at - 1]?.number ?? at
      return {
        slug: m.slug,
        label,
        step: String(n),
        meta: entryOfLabel(t, m.slug, n, content.total),
        done,
      }
    })
    .filter(Boolean)

  const groupItems = visibleGroups.map((r) => ({
    type: 'group',
    key: `group-${r.groupId}`,
    item: r,
    pending: !r.read,
    // Mismo plan que el tuyo con otra fecha de inicio: marcar el día del grupo
    // marca también el tuyo (misma clave en reading_progress).
    samePlan: r.planId === profile?.active_plan_id,
  }))
  const materialItems = materialRows.map((m) => ({
    type: 'material',
    key: `material-${m.slug}`,
    item: m,
    pending: !m.done,
  }))

  // Pendientes primero; dentro de cada bloque, grupos antes que materiales
  // (el sort es estable, así que se conserva el orden de llegada).
  const all = [...groupItems, ...materialItems]
  return [...all.filter((r) => r.pending), ...all.filter((r) => !r.pending)]
}
