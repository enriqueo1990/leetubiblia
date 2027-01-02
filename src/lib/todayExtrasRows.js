// Armado puro de las filas de "También hoy" (sin React ni JSX, para poder
// probarlo con node:test). Recibe lo ya cargado y devuelve la lista final.
import {
  calendarEntryNumber,
  entryOfLabel,
  getMaterial,
  isCalendarMaterial,
  isReadToday,
} from './materials.js'
import { isOwnPace } from './planHelp.js'

// `mainDay`: el día de tu plan que muestra Hoy.
// `second`: la lectura del segundo plan ({ planId, label, day, read, refs }) o null.
export function buildExtraRows({ groupReadings, materials, contents, profile, t, locale, second = null, mainDay = null, now = new Date() }) {
  // El grupo que sigue exactamente tu plan personal duplicaría la lectura
  // principal de Hoy: se descarta. En un plan al ritmo de cada persona puede ir por otro
  // día aunque empezaran juntos: ahí la del grupo se ve aparte.
  const visibleGroups = (groupReadings ?? []).filter(
    (r) =>
      !(
        r.planId === profile?.active_plan_id &&
        r.planStartDate === profile?.plan_start_date &&
        (!isOwnPace(r.planSlug) || mainDay == null || r.day === mainDay)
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
          meta: t('materiales.onDay', { date: entryOfLabel(t, m.slug, n, content.total, locale) }),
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
  // El segundo plan va primero: es propio. Si un grupo lee ese mismo día del mismo
  // plan, alcanza con la fila del grupo (marcarla marca las dos).
  const repeated = visibleGroups.some((r) => r.planId === second?.planId && r.day === second?.day)
  const planItems =
    second?.day && !repeated ? [{ type: 'plan', key: `plan-${second.planId}`, item: second, pending: !second.read }] : []
  const all = [...planItems, ...groupItems, ...materialItems]
  return [...all.filter((r) => r.pending), ...all.filter((r) => !r.pending)]
}

// Sin plan personal, la lectura de un grupo sube a la tapa de Hoy: el elegido antes
// (`keepId`), o el primero de la lista (los pendientes van adelante). Sin pasajes no
// hay tapa que armar. `rest`: lo que queda en «También hoy».
export function splitFeaturedGroup(rows, keepId = null) {
  const groups = rows.filter((r) => r.type === 'group' && r.item.refs?.length > 0)
  const pick = groups.find((r) => r.item.groupId === keepId) ?? groups[0] ?? null
  return { featured: pick?.item ?? null, rest: pick ? rows.filter((r) => r !== pick) : rows }
}
