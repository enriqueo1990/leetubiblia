import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { getGroupDetail } from '../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'

// Los datos base de un grupo (nombre, reunión, plan, código y personas) para sus
// tres pantallas: la sala, Personas y Administrar. Con la caché en memoria, pasar
// de una a otra pinta al instante y revalida por detrás.
//
// `error` solo cuando no hay nada que mostrar; si falla la revalidación, `stale`.
export function useGroupDetail(id) {
  const { user } = useAuth()
  const key = `grupos:detail:${user?.id}:${id}`
  const [data, setData] = useState(() => readCache(key) ?? null)
  const [error, setError] = useState(false)
  const [stale, setStale] = useState(false)

  const reload = useCallback(async () => {
    setError(false)
    setStale(false)
    const since = cacheEpoch()
    try {
      const d = await getGroupDetail(Number(id))
      writeCache(key, d, since)
      setData(d)
      return d
    } catch {
      if (readCache(key)) setStale(true)
      else setError(true)
      return null
    }
  }, [id, key])

  useEffect(() => {
    reload()
  }, [reload])

  // Cambio local ya guardado en el servidor (nombre, reunión…): sin recargar.
  const patchGroup = useCallback(
    (patch) =>
      setData((d) => {
        const next = { ...d, group: { ...d.group, ...patch } }
        writeCache(key, next)
        return next
      }),
    [key]
  )

  const me = data?.members.find((m) => m.user_id === user?.id) ?? null
  return { data, me, isOwner: me?.role === 'owner', error, stale, reload, patchGroup }
}
