// La línea que enseña el gesto de deslizar (Lecturas): hasta que se usa una vez en este
// dispositivo.
const KEY = 'ltb.swipeUsed'

export function swipeHintNeeded() {
  try {
    return Boolean(window.matchMedia?.('(pointer: coarse)').matches) && !localStorage.getItem(KEY)
  } catch {
    return false
  }
}

export function markSwipeUsed() {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* la línea sigue: no molesta */
  }
}
