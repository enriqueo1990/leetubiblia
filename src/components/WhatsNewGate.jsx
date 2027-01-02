import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { supabase } from '../lib/supabase.js'
import {
  OPEN_WHATS_NEW_EVENT,
  WHATS_NEW_META_KEY,
  WHATS_NEW_VERSION,
  readLocalWhatsNew,
  shouldShowWhatsNew,
  writeLocalWhatsNew,
} from '../lib/whatsNew.js'
import { readNewYearAnswer, shouldOfferNewYear } from '../lib/newYear.js'
import { todayLocalISO } from '../lib/dateMath.js'

// Decide cuándo abrir "Novedades": una vez, al entrar, a quien ya usaba la app. Al cerrar se marca en la cuenta (y en el
// aparato, para no esperar la red).
export default function WhatsNewGate() {
  const { user, profile } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  // Se baja recién al abrirla: los dibujos no le pesan a quien ya la vio.
  const [Sheet, setSheet] = useState(null)
  // Se decide una sola vez por sesión de la app (un ref: marcarlo no debe volver
  // a correr el efecto, que cancelaría el temporizador).
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current || !user || !profile || pathname === '/orar') return
    handled.current = true
    // La fiesta de año nuevo va primero y ya las ofrece: si no se abren ahí, esperan a
    // la próxima vez.
    if (shouldOfferNewYear({ todayISO: todayLocalISO(), planStart: profile.plan_start_date, answeredYear: readNewYearAnswer(user.id) })) return
    const show = shouldShowWhatsNew({
      seenAccount: user.user_metadata?.[WHATS_NEW_META_KEY] ?? null,
      seenLocal: readLocalWhatsNew(user.id),
      accountCreatedAt: profile.created_at ?? user.created_at,
    })
    // Un respiro para que Hoy cargue detrás antes de cubrirlo.
    if (show) setTimeout(() => setOpen(true), 700)
  }, [user, profile, pathname])

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_WHATS_NEW_EVENT, show)
    return () => window.removeEventListener(OPEN_WHATS_NEW_EVENT, show)
  }, [])

  useEffect(() => {
    if (open && !Sheet) import('./WhatsNew.jsx').then((m) => setSheet(() => m.default)).catch(() => setOpen(false))
  }, [open, Sheet])

  function close() {
    setOpen(false)
    if (!user) return
    writeLocalWhatsNew(user.id, WHATS_NEW_VERSION)
    if (user.user_metadata?.[WHATS_NEW_META_KEY] !== WHATS_NEW_VERSION) {
      supabase.auth.updateUser({ data: { [WHATS_NEW_META_KEY]: WHATS_NEW_VERSION } }).catch(() => {})
    }
  }

  if (!open || !Sheet) return null
  return <Sheet onClose={close} />
}
