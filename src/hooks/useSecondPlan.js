import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { todayLocalISO } from '../lib/db.js'
import { savedSecondReading, loadSecondReading } from '../lib/offlineReadings.js'
import { planProgress, secondPlanOf } from '../lib/secondPlan.js'

// El segundo plan con su avance ({ plan, read, percent, endsOn, day, finished }), o null si
// no hay o todavía no se sabe. Arranca con la copia del teléfono, para no aparecer tarde.
export function useSecondPlan() {
  const { user, profile } = useAuth()
  const userId = user?.id
  const id = secondPlanOf(profile)
  const [data, setData] = useState(() => (userId && id ? savedSecondReading(userId, id) : null))
  useEffect(() => {
    if (!userId || !id) return
    let on = true
    loadSecondReading(userId, id)
      .then((reading) => on && setData(reading))
      .catch(() => {}) // sin red y sin copia: la pantalla sigue sin él
    return () => {
      on = false
    }
  }, [userId, id])
  if (!id || data?.planId !== id) return null
  return { plan: data.plan, ...planProgress(data.map, data.totalDays, todayLocalISO()) }
}
