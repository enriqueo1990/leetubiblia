// Caché en memoria (vive mientras la pestaña esté abierta) de lo último que trajo
// cada pantalla de lista: Oración, Grupos, el mazo de oración de Hoy y la lectura
// del plan. Al volver a una pestaña se pinta al instante con esto y la pantalla
// revalida por detrás, en vez de mostrar el esqueleto en cada visita.
//
// Por qué en memoria y no en localStorage: los pedidos de oración son datos
// íntimos (principio 4). Una copia en memoria muere con la pestaña y se borra al
// cerrar sesión; una en disco quedaría para la próxima persona del dispositivo.
// (La lectura ya tiene su snapshot en disco en offline.js, que es otra cosa: el
// modo sin conexión.)
//
// Claves: `<pantalla>:<userId>[:<más>]`. Las escrituras de db.js invalidan por
// prefijo (dropCache) para que, tras crear o borrar algo, nadie vea la lista
// vieja ni por un instante.

const store = new Map()
// Prefijos invalidados que todavía no se volvieron a llenar. useReading lo usa
// para no hidratarse desde el snapshot de disco cuando sabe que quedó viejo
// (p. ej. se marcaron días desde Ajustes o el detalle del plan).
const dropped = new Set()
// Versión de invalidaciones: cada dropCache la sube y anota, por prefijo, en qué
// versión se invalidó. Una carga que arrancó ANTES de una escritura trae datos
// de antes de esa escritura: si escribiera la caché al volver, resucitaría lo
// viejo (y limpiaría `dropped`). Con la versión de cuando arrancó, la carga sabe
// si alguien escribió mientras esperaba la red (droppedSince) y writeCache se
// niega a guardar.
let epoch = 0
const dropEpochs = new Map()

export function readCache(key) {
  return store.get(key)
}

// Versión actual: tomarla ANTES de pedir los datos y pasarla a writeCache /
// droppedSince al volver.
export function cacheEpoch() {
  return epoch
}

// ¿Hubo una invalidación que cubre esta clave después de la versión `since`?
export function droppedSince(key, since) {
  for (const [p, e] of dropEpochs) if (e > since && key.startsWith(p)) return true
  return false
}

// `since` (opcional): versión en que arrancó la carga que trae `value`. Si desde
// entonces se invalidó la clave, el dato es de antes de una escritura y no se
// guarda. Devuelve si se guardó. Sin `since` (escritura optimista de la propia
// pantalla, que ya es lo más nuevo) se guarda siempre.
export function writeCache(key, value, since) {
  if (since != null && droppedSince(key, since)) return false
  store.set(key, value)
  for (const p of dropped) if (key.startsWith(p)) dropped.delete(p)
  return true
}

export function dropCache(...prefixes) {
  epoch++
  for (const key of [...store.keys()]) {
    if (prefixes.some((p) => key.startsWith(p))) store.delete(key)
  }
  for (const p of prefixes) {
    dropped.add(p)
    dropEpochs.set(p, epoch)
  }
}

// ¿Se invalidó algo que cubre esta clave y todavía no se volvió a cargar?
export function wasDropped(key) {
  for (const p of dropped) if (key.startsWith(p)) return true
  return false
}

// Cerrar sesión: nada de la cuenta anterior queda en memoria. También cuenta
// como invalidación de todo (prefijo ''): una carga de la cuenta anterior que
// vuelva tarde no puede escribir.
export function clearCache() {
  store.clear()
  dropped.clear()
  epoch++
  dropEpochs.clear()
  dropEpochs.set('', epoch)
}
