import { useState } from 'react'
import { useAuth } from '../../lib/auth.jsx'
import { getTimezone } from '../../lib/push.js'
import { dismissShareReadingAsk } from '../../lib/shareReadingAsk.js'
import ShareReadingSheet from './ShareReadingSheet.jsx'

// «¿Compartís tu lectura?» desde cualquier pantalla del grupo. Mismo guardado que
// Ajustes: con la timezone, para que "leyó hoy" se calcule en la hora local.
// `onShared` recarga la lectura: es recíproca y recién ahora el servidor la da.
export function useShareReading({ isOwner, onShared }) {
  const { user, updateProfile } = useAuth()
  const [open, setOpen] = useState(false)

  async function share() {
    const patch = { share_reading: true }
    const tz = getTimezone()
    if (tz) patch.timezone = tz
    const { error } = await updateProfile(patch)
    if (error) return false
    onShared?.()
    return true
  }

  // Sin «&& !iShare»: al compartir, el perfil cambia antes de que la hoja termine
  // de irse y la desmontaría de golpe. Quien la abre ya lo chequeó.
  const sheet = open ? (
    <ShareReadingSheet
      isOwner={isOwner}
      onShare={share}
      onClose={() => setOpen(false)}
      onLater={() => {
        dismissShareReadingAsk(user?.id)
        setOpen(false)
      }}
    />
  ) : null

  return { ask: () => setOpen(true), sheet }
}
