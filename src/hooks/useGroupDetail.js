import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { getGroupDetail } from '../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'

// Los datos base de un grupo (nombre, reunión, plan, código y personas) para sus
// dos pantallas: la sala y sus ajustes. Con la caché en memoria, pasar
// de una a otra pinta al instante y revalida por detrás.
//
// `error` solo cuando no hay nada que mostrar; si falla la revalidación, `stale`.
export function useGroupDetail(id) {
  const { user } = useAuth()
  const key = `grupos:detail:${user?.id}:${id}`
  const [data, setData] = useState(() => readCache(key) ?? null)
  const [error, setError] = useState(false)
  const [stale, setStale] = useState(false)
  const [gone, setGone] = useState(false) // el grupo ya no existe, o ya no soy parte

  const reload = useCallback(async () => {
    setError(false)
    setStale(false)
    setGone(false)
    const since = cacheEpoch()
    try {
      const d = await getGroupDetail(Number(id))
      writeCache(key, d, since)
      setData(d)
      return d
    } catch (e) {
      // PGRST116: la consulta anduvo y el grupo no está.
      if (e?.code === 'PGRST116') {
        setGone(true)
        setData(null)
        setError(true)
      } else if (readCache(key)) setStale(true)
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
  return { data, me, isOwner: me?.role === 'owner', error, gone, stale, reload, patchGroup }
}
