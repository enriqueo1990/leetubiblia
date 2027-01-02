// Imports de las pantallas principales, compartidos entre el lazy() de App.jsx y
// la precarga. Son la MISMA función: llamarla antes de tiempo deja el módulo en
// la caché de módulos del navegador, y cuando el router lo pide, lazy() lo
// encuentra ya resuelto (sin esqueleto entre pestañas).
import { pageData } from './pageData.js'

// Cada una recuerda el módulo ya bajado (`load.module`): NavMotion solo mueve pantallas que
// están listas, y screen() las pinta en el mismo instante, sin pasar por el esqueleto.
function route(get) {
  const load = () => get().then((m) => (load.module = m))
  return load
}
export const importHoy = route(() => import('../screens/Hoy.jsx'))
export const importOracion = route(() => import('../screens/Oracion.jsx'))
export const importGrupos = route(() => import('../screens/Grupos.jsx'))
export const importProgreso = route(() => import('../screens/Progreso.jsx'))
export const importLecturas = route(() => import('../screens/Lecturas.jsx'))
export const importPlanes = route(() => import('../screens/Planes.jsx'))
export const importPlanDetail = route(() => import('../screens/PlanDetail.jsx'))
export const importPlanReading = route(() => import('../screens/PlanReading.jsx'))
export const importMateriales = route(() => import('../screens/Materiales.jsx'))
export const importMaterialReader = route(() => import('../screens/MaterialReader.jsx'))
export const importOrarAhora = route(() => import('../screens/OrarAhora.jsx'))
export const importPrayerDetail = route(() => import('../screens/PrayerDetail.jsx'))
export const importGroupDetail = route(() => import('../screens/GroupDetail.jsx'))
export const importGroupSettings = route(() => import('../screens/GroupSettings.jsx'))
export const importAjustes = route(() => import('../screens/Ajustes.jsx'))
export const importJoin = route(() => import('../screens/Join.jsx'))

// Dirección → su import. Lo que no está (redirecciones, 404) no tiene nada que bajar.
const ROUTES = [
  [/^\/$/, importHoy],
  [/^\/oracion$/, importOracion],
  [/^\/grupos$/, importGrupos],
  [/^\/progreso$/, importProgreso],
  [/^\/lecturas$/, importLecturas],
  [/^\/planes$/, importPlanes],
  [/^\/planes\/[^/]+$/, importPlanDetail],
  [/^\/planes\/[^/]+\/lectura$/, importPlanReading],
  [/^\/materiales$/, importMateriales],
  [/^\/materiales\/[^/]+$/, importMaterialReader],
  [/^\/orar$/, importOrarAhora],
  [/^\/oracion\/[^/]+$/, importPrayerDetail],
  [/^\/grupos\/[^/]+$/, importGroupDetail],
  [/^\/grupos\/[^/]+\/ajustes$/, importGroupSettings],
  [/^\/ajustes(\/[^/]+)?$/, importAjustes],
  [/^\/join$/, importJoin],
]
const loaderOf = (path) => ROUTES.find(([re]) => re.test(path))?.[1]

// Un libro se abre con su texto ya a mano; si tarda, se abre igual, con el esqueleto.
const DATA_WAIT_MS = 300
function dataReady(path) {
  const slug = path.match(/^\/materiales\/([^/]+)$/)?.[1]
  const source = pageData.material
  if (!slug || !source || source.peek(slug)) return true
  return Promise.race([source.load(slug).catch(() => {}), new Promise((r) => setTimeout(r, DATA_WAIT_MS))])
}

// true si la pantalla ya está para mostrar; si no, la promesa de que va a estarlo.
export function routeReady(path) {
  const load = loaderOf(path)
  if (load && !load.module) return load().then(() => dataReady(path))
  return dataReady(path)
}

// Un fallo de red al precargar no importa: si hace falta, el lazy() de la ruta
// lo vuelve a pedir y ahí sí lo maneja el ErrorBoundary.
const quiet = (load) => load().catch(() => {})

export function prefetchRoute(path) {
  const load = loaderOf(path)
  if (load && !load.module) quiet(load)
  dataReady(path)
}

// Ahorro de datos activado: no se baja nada que no se haya pedido.
function saveData() {
  return typeof navigator !== 'undefined' && navigator.connection?.saveData === true
}

let scheduled = false

// Tras el primer pintado, en un rato ocioso, se bajan las otras pestañas y
// lo que se abre desde ahí: el primer cambio de pantalla ya no espera al chunk. Una sola vez
// por sesión. También las lecturas de «También hoy»: así abren sin señal.
export function prefetchTabsWhenIdle() {
  if (scheduled || typeof window === 'undefined' || saveData()) return
  scheduled = true
  const run = () => {
    for (const load of [importLecturas, importOracion, importGrupos, importPlanes, importMateriales, importProgreso, importMaterialReader, importPlanReading, importGroupDetail, importPlanDetail, importPrayerDetail, importOrarAhora]) quiet(load)
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 1500)
}
