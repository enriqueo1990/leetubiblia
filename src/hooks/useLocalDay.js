import { useEffect, useState } from 'react'
import { todayLocalISO } from '../lib/dateMath.js'

// La fecha local de lo que hay en pantalla. Cambia al volver a la app si ya es otro
// día; mientras `busy` sea true espera, y cambia apenas se libera.
export function useLocalDay(busy) {
  const [day, setDay] = useState(todayLocalISO)
  const [latest, setLatest] = useState(day)

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') setLatest(todayLocalISO())
    }
    // pageshow: la página restaurada de la caché de atrás/adelante. focus: en la
    // computadora, la ventana puede quedar visible toda la noche.
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    window.addEventListener('focus', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('focus', check)
    }
  }, [])

  if (!busy && latest !== day) setDay(latest)
  return day
}

// ¿Hay una hoja o un diálogo abierto? Todos son portales en <body>, así que alcanza
// con mirar sus hijos directos: sirve también para los que abre otro componente.
export function useModalOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const check = () => setOpen(document.querySelector('[aria-modal="true"]') != null)
    check()
    const observer = new MutationObserver(check)
    observer.observe(document.body, { childList: true })
    return () => observer.disconnect()
  }, [])
  return open
}
