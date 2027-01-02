import { useEffect, useRef, useState } from 'react'
import { getPrayerDeck } from '../lib/db.js'
import { isOnline } from '../lib/offline.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'
import { isPersonalDataClosed } from '../lib/personalData.js'
import { PRAYED_EVENT, readPrayedToday } from '../lib/prayedToday.js'

// Si la última vez había por quién orar: guarda el lugar de la invitación mientras carga.
const hasKey = (userId) => `ltb.hasPrayers.${userId}`
function hadPrayers(userId) {
  try {
    return localStorage.getItem(hasKey(userId)) === '1'
  } catch {
    return false
  }
}

// La oración en Hoy, con el día leído. `on`: recién ahí se trae el mazo (los propios
// primero, como en Mi tiempo); `day`: al cambiar de fecha se pide de nuevo.
//   next     el pedido que sigue, o null
//   waiting  todavía no llegó, y la última vez había alguno
//   prayed   «oré hoy» de este dispositivo (prayedToday.js), o null
export function usePrayToday(userId, on, day) {
  const [deck, setDeck] = useState(() => (userId ? readCache(`deck:${userId}`) ?? null : null))
  const [prayed, setPrayed] = useState(() => readPrayedToday(userId))
  const [expected] = useState(() => isOnline() && hadPrayers(userId))

  // Una vez por visita y por día (aunque haya copia: se revalida). Sin bandera de
  // cancelación: en StrictMode el efecto corre dos veces y la segunda ya no pide, así que
  // la respuesta de la primera tiene que llegar igual.
  const asked = useRef(null)
  useEffect(() => {
    if (!userId || !on || asked.current === day) return
    asked.current = day
    const since = cacheEpoch() // ver memCache.js: una respuesta vieja no se guarda
    getPrayerDeck(userId)
      .then((d) => {
        const ordered = [...d.filter((p) => p.mine), ...d.filter((p) => !p.mine)]
        writeCache(`deck:${userId}`, ordered, since)
        setDeck(ordered)
        if (isPersonalDataClosed(userId)) return
        try {
          localStorage.setItem(hasKey(userId), ordered.length ? '1' : '0')
        } catch {
          /* la próxima vez aparece cuando carga */
        }
      })
      .catch(() => setDeck((prev) => prev ?? []))
  }, [userId, on, day])

  useEffect(() => {
    const sync = () => setPrayed(readPrayedToday(userId))
    sync()
    window.addEventListener(PRAYED_EVENT, sync)
    return () => window.removeEventListener(PRAYED_EVENT, sync)
  }, [userId, day])

  return { next: deck?.[0] ?? null, waiting: deck === null && expected, prayed }
}
