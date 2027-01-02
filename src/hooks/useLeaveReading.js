import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { getMaterial, keepsPlace, localDateKey, shelfSpot } from '../lib/materials.js'
import { saveShelf } from '../lib/shelfQueue.js'
import { showNotice } from '../lib/notice.js'

// Dejar de leer, igual para un libro y para un plan, desde cualquier lista: se hace en el
// momento, el lugar queda guardado en «Para retomar» y el aviso de abajo ofrece deshacerlo.
// Cada función devuelve si se guardó; si no, ya lo avisó.
export function useLeaveReading() {
  const { user, profile, updateProfile } = useAuth()
  const { t } = usePreferences()

  const said = (kept, name, group) => (group ? t('reading.leftGroup', { group }) : kept ? t('reading.leftKept') : t('reading.left', { name }))

  async function shelf(op, text) {
    const spot = shelfSpot(profile, op.slug)
    const save = (o) => saveShelf({ uid: user?.id, profile, updateProfile, op: o })
    const { ok, had } = await save(op)
    if (!ok) {
      showNotice(t('common.saveError'))
      return false
    }
    const item = had ?? spot?.item
    showNotice(
      text(item),
      item && (async () => (await save({ type: 'putBack', slug: op.slug, item, at: spot?.at ?? 0 })).ok)
    )
    return true
  }

  async function plan(patch, back, text) {
    const { error } = await updateProfile(patch)
    showNotice(error ? t('common.saveError') : text, error ? null : async () => !(await updateProfile(back)).error)
    return !error
  }

  const nameOf = (slug) => getMaterial(slug)?.name ?? ''
  return {
    leaveBook: (slug) =>
      shelf({ type: 'leave', slug, on: localDateKey() }, (item) => said(Boolean(item && keepsPlace(item)), nameOf(slug))),
    removeBook: (slug) => shelf({ type: 'remove', slug }, () => t('reading.removed', { name: nameOf(slug) })),
    // `kept`: leyó algo y le falta algo, así que espera en «Para retomar».
    // `group`: el nombre del grupo con el que también lo lee; la lectura sigue ahí.
    leaveMainPlan: (name, kept, group) =>
      plan(
        { active_plan_id: null, plan_start_date: null },
        { active_plan_id: profile.active_plan_id, plan_start_date: profile.plan_start_date },
        said(kept, name, group)
      ),
    leaveSecondPlan: (name, kept, group) => plan({ second_plan_id: null }, { second_plan_id: profile.second_plan_id }, said(kept, name, group)),
  }
}
