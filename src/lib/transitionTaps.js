// Mientras dura una transición de vista lo que se ve son fotos: el toque cae en <html> y se
// pierde (en iPhone, siempre). Acá se rescatan los que cuentan:
//   - las pestañas, en cualquier momento: no se mueven, y se puede ir rápido de una a otra;
//   - el resto, cuando la pantalla ya casi llegó. Antes no: el segundo toque de un doble
//     toque caería en algo de la pantalla nueva que nadie eligió.
const SETTLED_MS = 250
const MOVE_PX = 10
const PRESS_MS = 600
const ECHO_MS = 400
const TAPPABLE = 'a[href], button, label, input, textarea, select, summary, [role="button"]'

let live = null // { vt, at }
let press = null
let echo = null // el clic de verdad que puede llegar después del nuestro
let listening = false

const near = (a, b) => Math.hypot(a.clientX - b.x, a.clientY - b.y) <= MOVE_PX

function tabAt(x, y) {
  return [...document.querySelectorAll('[data-tabs] a')].find((a) => {
    const r = a.getBoundingClientRect()
    return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
  })
}

function onDown(e) {
  press = null
  if (!live || e.target !== document.documentElement || !e.isPrimary) return
  const settled = performance.now() - live.at >= SETTLED_MS
  const tab = tabAt(e.clientX, e.clientY)
  if (!tab && !settled) return
  if (settled) live.vt.skipTransition()
  press = { x: e.clientX, y: e.clientY, at: performance.now(), tab }
}

function onUp(e) {
  const p = press
  press = null
  if (!p || !near(e, p) || performance.now() - p.at > PRESS_MS) return
  const el = p.tab ?? document.elementFromPoint(p.x, p.y)?.closest(TAPPABLE)
  if (!el) return
  echo = { x: p.x, y: p.y, until: performance.now() + ECHO_MS }
  if (el.matches('input, textarea, select')) el.focus()
  el.click()
}

function onClick(e) {
  if (!echo || !e.isTrusted) return
  if (performance.now() < echo.until && near(e, echo)) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  echo = null
}

export function rescueTaps(vt) {
  const mine = (live = { vt, at: performance.now() })
  vt.finished.catch(() => {}).finally(() => {
    if (live === mine) live = null
  })
  if (listening) return
  listening = true
  window.addEventListener('pointerdown', onDown, { capture: true, passive: true })
  window.addEventListener('pointerup', onUp, { capture: true, passive: true })
  window.addEventListener('click', onClick, true)
}
