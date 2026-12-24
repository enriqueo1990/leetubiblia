// Lo que este dispositivo guarda de una persona, y su cierre al salir. En un teléfono
// compartido no puede quedar para la siguiente, ni volver a escribirse cuando termina
// algo que estaba en curso (un «Marcar leído» con señal lenta).
//
// Todo lo personal lleva el id de la persona en la clave (`ltb.<cosa>.<uid>`), así que
// se borra por ese id y no con una lista que haya que mantener: una clave nueva queda
// cubierta sola. El tema, el idioma o el tamaño de letra no llevan id y se quedan.

const closed = new Set() // personas que salieron desde que se abrió la app

export const openPersonalData = (uid) => closed.delete(uid)
export const isPersonalDataClosed = (uid) => closed.has(uid)

function browserStores() {
  return ['localStorage', 'sessionStorage'].flatMap((name) => {
    try {
      return globalThis[name] ? [globalThis[name]] : []
    } catch {
      return [] // almacenamiento bloqueado
    }
  })
}

function removeKeys(store, match) {
  try {
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i))
    for (const key of keys) if (match(key)) store.removeItem(key)
  } catch {
    /* sin almacenamiento no hay nada guardado */
  }
}

// Borra lo de esa persona y no acepta más nada suyo hasta que vuelva a entrar.
export function closePersonalData(uid, stores = browserStores()) {
  if (!uid) return
  closed.add(uid)
  for (const store of stores) {
    // El lugar de la lista al que volver (resumePlace.js) no lleva id: es de la visita.
    removeKeys(store, (k) => k.startsWith('ltb') && (k.includes(uid) || k.startsWith('ltb.resume.')))
  }
}

// La sesión de Supabase guardada en el dispositivo. true si ya no queda ninguna.
export function removeStoredSession(store = globalThis.localStorage) {
  const isSession = (k) => /^sb-.+-auth-token/.test(k)
  removeKeys(store, isSession)
  try {
    return !Array.from({ length: store.length }, (_, i) => store.key(i)).some(isSession)
  } catch {
    return true
  }
}

// Lo que dé la promesa, o undefined si falla o tarda más de `ms`.
export function within(promise, ms) {
  let timer
  const limit = new Promise((resolve) => {
    timer = setTimeout(resolve, ms)
  })
  return Promise.race([Promise.resolve(promise).catch(() => undefined), limit]).finally(() => clearTimeout(timer))
}
