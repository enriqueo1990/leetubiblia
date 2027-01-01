import { useEffect, useState } from 'react'
import { getCachedReflection, getReflection, localDateISO, todayLocalISO } from '../lib/db.js'
import { pendingNote, removeNote, saveNote } from '../lib/offline.js'

// La nota de un día del plan. note: undefined = aún no se sabe · null = no hay.
// `on`: recién cuando la lectura está hecha y la persona escribe notas.
export function useDayNote({ userId, planId, day, cycle, on }) {
  const key = on && userId ? `${userId}:${planId}:${day}:${cycle}` : null
  const seed = () => (key ? pendingNote(userId, planId, day, cycle) ?? getCachedReflection(userId, planId, day, cycle) : null)
  const [state, setState] = useState(() => ({ key, note: seed() }))
  if (state.key !== key) setState({ key, note: seed() })
  useEffect(() => {
    if (!key) return
    let alive = true
    getReflection(userId, planId, day, cycle)
      // La que espera red es más nueva que la del servidor.
      .then((row) => alive && setState({ key, note: pendingNote(userId, planId, day, cycle) ?? row ?? null }))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [key, userId, planId, day, cycle])
  const note = state.key === key ? state.note : undefined
  return {
    key,
    note,
    // Se corrige solo el día en que se escribió.
    editable: !note || localDateISO(note.created_at) === todayLocalISO(),
    save: async (body) => setState({ key, note: await saveNote(userId, planId, day, body, cycle, note ?? null) }),
    remove: async () => {
      await removeNote(userId, planId, day, cycle)
      setState({ key, note: null })
    },
  }
}
