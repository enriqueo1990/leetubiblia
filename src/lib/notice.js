// El aviso de abajo: uno solo a la vez, desde cualquier pantalla, y sigue a la vista al
// cambiar de una a otra. Con `undo`, ofrece «Deshacer»: por eso dejar una lectura no
// pregunta antes. Lo dibuja Notice.jsx (en Layout).
let current = null
let count = 0
const listeners = new Set()

function set(next) {
  current = next
  listeners.forEach((f) => f())
}

// undo: async () => ok
export const showNotice = (text, undo = null) => set({ id: ++count, text, undo })
export const clearNotice = (id) => (id == null || current?.id === id) && current && set(null)
export const readNotice = () => current
export function onNotice(f) {
  listeners.add(f)
  return () => listeners.delete(f)
}
