// Chunks viejos tras un deploy: una pestaña abierta (o una PWA que todavía no
// tomó el service worker nuevo) pide un import dinámico con el hash de antes, que
// ya no existe en el servidor, y la pantalla falla al abrir. Vite avisa con
// `vite:preloadError`; ahí se recarga UNA vez para traer el index nuevo.
//
// El candado en sessionStorage evita el bucle si el chunk falta de verdad (o no
// hay red): si ya se recargó hace poco por esto, se deja pasar el error y lo
// muestra el ErrorBoundary como siempre. Pasado el plazo, un deploy posterior en
// la misma pestaña puede volver a recargar.
const KEY = 'ltb:chunk-reload'
export const CHUNK_RELOAD_WINDOW_MS = 60_000

// ¿Corresponde recargar ahora? Marca el intento si sí. `storage` y `now` se
// inyectan para poder probarlo sin navegador.
export function shouldReloadForChunk(storage, now = Date.now()) {
  try {
    const last = Number(storage.getItem(KEY)) || 0
    if (now - last < CHUNK_RELOAD_WINDOW_MS) return false
    storage.setItem(KEY, String(now))
    return true
  } catch {
    // Sin sessionStorage (modo privado estricto) no hay candado: mejor no recargar.
    return false
  }
}

export function initChunkRecovery() {
  if (typeof window === 'undefined') return
  window.addEventListener('vite:preloadError', (event) => {
    if (!shouldReloadForChunk(window.sessionStorage)) return
    // Sin preventDefault el error seguiría hasta el ErrorBoundary mientras recarga.
    event.preventDefault()
    window.location.reload()
  })
}
