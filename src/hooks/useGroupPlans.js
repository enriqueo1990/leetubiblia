import { useEffect, useState } from 'react'
import { getMyGroups } from '../lib/db.js'
import { readKept, writeKept } from '../lib/keptStore.js'

// Mis grupos, para saber qué se lee con cada uno (groupReadings.js). Mientras
// cargan, y sin señal, los últimos que se vieron. null = todavía no se sabe.
export function useGroupPlans(userId) {
  const [groups, setGroups] = useState(() => readKept(userId, 'groupPlans'))
  useEffect(() => {
    if (!userId) return
    let on = true
    getMyGroups(userId)
      .then((mine) => {
        const list = mine.map(({ id, name, plan_id, plan_start_date, follow_plan }) => ({ id, name, plan_id, plan_start_date, follow_plan }))
        writeKept(userId, 'groupPlans', list)
        if (on) setGroups(list)
      })
      .catch(() => on && setGroups((g) => g ?? []))
    return () => {
      on = false
    }
  }, [userId])
  return groups
}
