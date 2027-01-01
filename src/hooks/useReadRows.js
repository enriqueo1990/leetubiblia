import { useEffect, useState } from 'react'
import { getReadRows } from '../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'

// Cada lectura marcada, de cualquier plan, con su fecha: para quien no tiene plan propio
// (con plan, las fechas las trae useReading). null = todavía no se sabe, o sin red.
export function useReadRows(userId) {
  const [rows, setRows] = useState(() => (userId ? readCache(`dates:${userId}`) ?? null : null))
  useEffect(() => {
    if (!userId) return
    let alive = true
    const since = cacheEpoch()
    getReadRows(userId)
      .then((r) => {
        writeCache(`dates:${userId}`, r, since)
        if (alive) setRows(r)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [userId])
  return rows
}
