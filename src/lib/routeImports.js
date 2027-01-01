// Imports de las pantallas principales, compartidos entre el lazy() de App.jsx y
// la precarga. Son la MISMA función: llamarla antes de tiempo deja el módulo en
// la caché de módulos del navegador, y cuando el router lo pide, lazy() lo
// encuentra ya resuelto (sin esqueleto entre pestañas).
export const importHoy = () => import('../screens/Hoy.jsx')
export const importOracion = () => import('../screens/Oracion.jsx')
export const importGrupos = () => import('../screens/Grupos.jsx')
export const importProgreso = () => import('../screens/Progreso.jsx')
export const importLecturas = () => import('../screens/Lecturas.jsx')
export const importMaterialReader = () => import('../screens/MaterialReader.jsx')
export const importPlanReading = () => import('../screens/PlanReading.jsx')
export const importGroupReading = () => import('../screens/GroupReading.jsx')

// Ruta de cada pestaña → su import (tab bar y sidebar precargan al apoyar el dedo
// o pasar el mouse, ~100 ms antes del click).
const BY_PATH = {
  '/': importHoy,
  '/oracion': importOracion,
  '/grupos': importGrupos,
  '/progreso': importProgreso,
  '/lecturas': importLecturas,
}

// Un fallo de red al precargar no importa: si hace falta, el lazy() de la ruta
// lo vuelve a pedir y ahí sí lo maneja el ErrorBoundary.
const quiet = (load) => load().catch(() => {})

export function prefetchRoute(path) {
  const load = BY_PATH[path]
  if (load) quiet(load)
}

// Ahorro de datos activado: no se baja nada que no se haya pedido.
function saveData() {
  return typeof navigator !== 'undefined' && navigator.connection?.saveData === true
}

let scheduled = false

// Tras el primer pintado, en un rato ocioso, se bajan las otras pestañas y el hub
// de Lecturas: el primer cambio de pestaña ya no espera al chunk. Una sola vez
// por sesión. También las lecturas de «También hoy»: así abren sin señal.
export function prefetchTabsWhenIdle() {
  if (scheduled || typeof window === 'undefined' || saveData()) return
  scheduled = true
  const run = () => {
    for (const load of [importOracion, importGrupos, importProgreso, importLecturas, importMaterialReader, importPlanReading, importGroupReading]) quiet(load)
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 1500)
}
