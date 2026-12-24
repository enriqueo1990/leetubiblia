// Devolver el foco al cerrar una hoja o un diálogo. Si arriba quedó otro abierto
// (p. ej. «Quitar del estante», que se abre mientras la hoja del índice se va), no
// se le saca: el lugar se guarda y lo usa ese otro al cerrarse, porque el botón que
// él recordaba estaba en la hoja y ya no existe.
let kept = null

const usable = (el) => Boolean(el && el !== document.body && el.isConnected)

function openDialog() {
  const all = [...document.querySelectorAll('[aria-modal="true"]')].filter((n) => !n.closest('[inert]'))
  return all[all.length - 1] ?? null
}

export function returnFocus(prev) {
  const open = openDialog()
  if (open && !open.contains(prev)) {
    if (usable(prev)) kept = prev
    return
  }
  const target = usable(prev) ? prev : kept
  kept = null
  if (usable(target)) target.focus()
}
