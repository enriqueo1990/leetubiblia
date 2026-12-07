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

export function readCache(key) {
  return store.get(key)
}

export function writeCache(key, value) {
  store.set(key, value)
  for (const p of dropped) if (key.startsWith(p)) dropped.delete(p)
}

export function dropCache(...prefixes) {
  for (const key of [...store.keys()]) {
    if (prefixes.some((p) => key.startsWith(p))) store.delete(key)
  }
  for (const p of prefixes) dropped.add(p)
}

// ¿Se invalidó algo que cubre esta clave y todavía no se volvió a cargar?
export function wasDropped(key) {
  for (const p of dropped) if (key.startsWith(p)) return true
  return false
}

// Cerrar sesión: nada de la cuenta anterior queda en memoria.
export function clearCache() {
  store.clear()
  dropped.clear()
}
