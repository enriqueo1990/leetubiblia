import { useEffect, useState } from 'react'
import { getPlanDay } from '../lib/db.js'

// Los pasajes de un día del plan para nombrarlos («Te espera…»). Se guardan en este
// teléfono: el cierre del día también los dice sin conexión. null = no se saben.
const keyOf = (userId, slot) => `ltb.dayRefs.${slot}.${userId}`
export function savedDayRefs(userId, slot, planId, day) {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(userId, slot)) || 'null')
    return saved?.planId === planId && saved.day === day ? saved.refs : null
  } catch {
    return null
  }
}

// `slot`: para qué se usa («next», «resume»); de cada uno se guarda el último.
export function usePlanDayRefs(userId, planId, day, slot = 'next') {
  const key = userId && planId && day ? `${userId}:${planId}:${day}` : null
  const [state, setState] = useState({ key: null, refs: null })
  useEffect(() => {
    if (!key) return
    const saved = savedDayRefs(userId, slot, planId, day)
    setState({ key, refs: saved })
    if (saved) return
    let on = true
    getPlanDay(planId, day)
      .then((row) => {
        if (!on || !row?.refs?.length) return
        setState({ key, refs: row.refs })
        localStorage.setItem(keyOf(userId, slot), JSON.stringify({ planId, day, refs: row.refs }))
      })
      .catch(() => {})
    return () => {
      on = false
    }
  }, [key, userId, planId, day, slot])
  return state.key === key ? state.refs : null
}
