// Escrituras sobre una misma cosa, de a una y en el orden en que se pidieron (puro).
// Marcar un día y deshacerlo enseguida son dos pedidos: con señal lenta el primero
// podía llegar último, y el día quedaba marcado. Claves distintas no se esperan.
export function createWriteOrder() {
  const last = new Map() // clave → la última escritura pedida
  return function inOrder(key, task) {
    const prev = last.get(key)
    // Haya salido bien o mal la anterior, esta va después.
    const run = prev ? prev.then(task, task) : task()
    last.set(key, run)
    const clear = () => {
      if (last.get(key) === run) last.delete(key)
    }
    run.then(clear, clear)
    return run
  }
}
