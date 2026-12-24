// Cola de lecturas marcadas sin conexión. Sin Supabase ni DOM (el almacenamiento y
// la escritura se inyectan) para poder probarla con node:test; offline.js la conecta.
//
// Una lectura marcada por la persona no se puede perder en silencio. Por eso:
//  - Al terminar cada envío se relee la cola y se quita SOLO esa operación: lo que
//    se marcó mientras tanto queda.
//  - Hay un solo envío a la vez por usuario (Hoy, Ajustes y el evento `online`
//    pueden pedirlo juntos).
//  - Solo se descarta lo que el servidor nunca va a aceptar. Una sesión vencida o
//    una caída de la base dejan la operación guardada para la próxima.

const sameDay = (a, b) => a.planId === b.planId && a.dayNumber === b.dayNumber
const sameOp = (a, b) => sameDay(a, b) && a.type === b.type

// Clases 22 (dato inválido) y 23 (restricción, p. ej. un plan que ya no existe) de
// Postgres: reintentar no cambia nada.
export function isPermanentWriteError(error) {
  return /^2[23][0-9A-Z]{3}$/.test(String(error?.code || ''))
}

// Lo que devuelve el servidor (Map día → fecha) más lo que esta persona ya hizo y
// todavía no subió: así una marca pendiente no desaparece de la pantalla ni una
// desmarca vuelve como leída. Una marca que el servidor ya tiene conserva su fecha,
// igual que al guardarla.
export function applyPendingOps(completions, ops, planId) {
  const next = new Map(completions)
  for (const op of ops) {
    if (op.planId !== planId) continue
    if (op.type === 'unmark') next.delete(op.dayNumber)
    else if (!next.has(op.dayNumber)) next.set(op.dayNumber, op.completedOn)
  }
  return next
}

export function createReadingQueue({ read, write, send, isOnline }) {
  const flushing = new Map() // userId → promesa del envío en curso
  const inFlight = new Map() // userId → operación que está viajando

  const remove = (userId, match) => write(userId, read(userId).filter((o) => !match(o)))

  // Encola una operación. Si ya hay una opuesta para el mismo día, se cancelan
  // (marcar y luego desmarcar offline = nada que sincronizar), salvo que la opuesta
  // ya esté viajando: ahí hay que mandar también esta.
  function enqueue(userId, op) {
    const ops = read(userId)
    if (ops.some((o) => sameOp(o, op))) return
    const flying = inFlight.get(userId)
    const opposite = ops.findIndex((o) => sameDay(o, op) && !(flying && sameOp(o, flying)))
    if (opposite >= 0) ops.splice(opposite, 1)
    else ops.push(op)
    write(userId, ops)
  }

  // Una escritura directa que ya llegó al servidor reemplaza lo pendiente de ese día.
  function discard(userId, day) {
    if (read(userId).some((o) => sameDay(o, day))) remove(userId, (o) => sameDay(o, day))
  }

  async function run(userId) {
    const tried = []
    for (;;) {
      const op = read(userId).find((o) => !tried.some((t) => sameOp(t, o)))
      if (!op) return read(userId).length === 0
      tried.push(op)
      inFlight.set(userId, op)
      try {
        await send(userId, op)
        remove(userId, (o) => sameOp(o, op))
      } catch (error) {
        if (error?.isNetworkError) return false // reintentar cuando vuelva la red
        if (isPermanentWriteError(error)) remove(userId, (o) => sameOp(o, op))
        // Cualquier otro error: queda guardada y se sigue con las demás.
      } finally {
        inFlight.delete(userId)
      }
    }
  }

  // Devuelve true si no quedó nada pendiente.
  function flush(userId) {
    if (!isOnline()) return Promise.resolve(false)
    if (!flushing.has(userId)) {
      flushing.set(userId, run(userId).finally(() => flushing.delete(userId)))
    }
    return flushing.get(userId)
  }

  return { enqueue, discard, flush }
}
