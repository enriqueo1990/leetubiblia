import { useEffect, useRef, useState } from 'react'
import { useNavigationType } from 'react-router-dom'
import { clearPlace, readPlace, writePlace } from '../lib/resumePlace.js'

const historyIdx = () => window.history.state?.idx
// Con el almacenamiento bloqueado, el solo hecho de nombrarlo tira un error.
function session() {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

// Al abrir un pedido se guarda dónde estabas (altura y lo que la pantalla quiera
// sumar: filtro, sección desplegada) para devolverte ahí al volver. Dura unos
// minutos, se usa una sola vez y solo vale si de verdad estás volviendo del
// detalle (ver isReturn). Dos pasos, porque lo guardado sirve antes de cargar
// (estado inicial) y la altura recién después:
//
//   const [resume, rememberPlace] = useResumePlace('oracion')
//   const [open, setOpen] = useState(resume?.open ?? false)
//   useResumeScroll(resume?.y, lista !== null)
//   …al abrir: rememberPlace({ open })
export function useResumePlace(key) {
  const type = useNavigationType()
  const [resume] = useState(() => readPlace(key, { idx: historyIdx(), type }, session()))
  // Se gasta al entrar, haya servido o no: una entrada nueva descarta el lugar viejo.
  useEffect(() => {
    clearPlace(key, session())
  }, [key])
  const remember = (extra) =>
    writePlace(key, { ...extra, y: window.scrollY, at: Date.now(), idx: historyIdx() }, session())
  return [resume, remember]
}

// Lleva a la altura guardada cuando `ready` (la lista ya está pintada), una sola
// vez: si después se refresca, no te mueve. `y` undefined = nada que restaurar.
export function useResumeScroll(y, ready) {
  const done = useRef(false)
  useEffect(() => {
    if (done.current || !ready || y == null) return
    // Ya corrió el «arriba de todo» de Layout (es un efecto de layout). Sin esperar un
    // cuadro: la pantalla llega animada, y tiene que llegar a su altura.
    done.current = true
    window.scrollTo(0, y)
  }, [ready, y])
}
