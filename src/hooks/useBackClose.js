import { useEffect, useRef } from 'react'

// El «atrás» de Android (botón o gesto) sobre lo que está abierto encima de la
// pantalla: una hoja, un diálogo, Mi tiempo. Sin esto, «atrás» cambiaba la
// pantalla de abajo o salía de la app, y se perdía lo escrito sin preguntar.
//
// Se usa CloseWatcher (Chrome 126+, también en la app instalada y en la TWA): el
// navegador avisa que la persona quiso cerrar, sin tocar el historial. La
// alternativa, agregar una entrada falsa al historial, se descartó: hay que
// limpiarla en cada cierre, se cruza con las hojas que navegan al cerrarse y con
// el índice de react-router, y Chrome puede saltearse esas entradas (justo en el
// segundo «atrás», con la pregunta abierta). Donde no hay CloseWatcher, «atrás»
// sigue como siempre.
//
// Un solo vigía para toda la pila: atiende el de más arriba. El navegador permite
// siempre uno aunque no haya habido un toque; con uno por hoja, los que se abren
// sin toque (la pregunta que abre el propio «atrás») se cerrarían de a dos.
export function createBackStack(makeWatcher) {
  const stack = []
  let watcher = null

  function sync() {
    if (stack.length && !watcher) {
      watcher = makeWatcher()
      if (watcher) watcher.onclose = onBack
    } else if (!stack.length && watcher) {
      const w = watcher
      watcher = null
      w.onclose = null
      w.destroy()
    }
  }

  function onBack() {
    // El vigía se gasta al avisar. Se pone otro enseguida: lo de arriba puede
    // seguir abierto (preguntó, volvió un paso) o estar yéndose con su animación,
    // y un segundo «atrás» no tiene que llegar a la pantalla de abajo.
    watcher = null
    const top = stack[stack.length - 1]
    sync()
    top?.()
  }

  // Suma un manejador arriba de todo; devuelve cómo sacarlo.
  function add(handler) {
    const entry = () => handler()
    stack.push(entry)
    sync()
    return () => {
      const at = stack.indexOf(entry)
      if (at >= 0) stack.splice(at, 1)
      sync()
    }
  }

  return { add, isOpen: () => stack.length > 0 }
}

const supported = typeof window !== 'undefined' && 'CloseWatcher' in window
const overlays = createBackStack(() => (supported ? new window.CloseWatcher() : null))

// En escritorio, Escape también le avisa al vigía. Cada superposición ya lo atiende
// (y a veces un campo de adentro: Escape en «Nueva categoría» cierra solo el campo),
// así que se le saca al navegador para que no cuente dos veces.
if (supported) {
  window.addEventListener('keydown', (e) => e.key === 'Escape' && overlays.isOpen() && e.preventDefault(), true)
}

// `onBack`: lo mismo que haría la ✕ (con su pregunta, si hay algo sin guardar).
export default function useBackClose(onBack) {
  const latest = useRef(onBack)
  useEffect(() => {
    latest.current = onBack
  })
  useEffect(() => overlays.add(() => latest.current()), [])
}
