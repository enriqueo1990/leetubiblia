import { useEffect, useState } from 'react'
import { getClosedDays } from '../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'

// Días de planes que se volvieron a empezar: su progreso ya no está, pero el logro
// los conserva. Sumados a las fechas vivas (useReading.readDates) dan el total de
// «días en la Palabra», el mismo número en Hoy, Mi tiempo, la foto y Progreso.
// `on`: recién se pide cuando hace falta. Sin red queda en 0.
export function useClosedDays(userId, on = true) {
  const [days, setDays] = useState(() => (userId ? readCache(`closed:${userId}`) ?? 0 : 0))
  useEffect(() => {
    if (!userId || !on) return
    let alive = true
    const since = cacheEpoch()
    getClosedDays(userId)
      .then((n) => {
        writeCache(`closed:${userId}`, n, since)
        if (alive) setDays(n)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [userId, on])
  return days
}
