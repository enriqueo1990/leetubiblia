import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useAuth } from '../lib/auth.jsx'
import {
  getPlan,
  getPlanDay,
  getReadingProgress,
  dayNumberFor,
  firstUnreadDay,
  computeDateStreak,
  addDaysISO,
  todayLocalISO,
  markRead,
  unmarkRead,
} from '../lib/db.js'
import {
  enqueue,
  discardPending,
  flushQueue,
  cacheReading,
  getCachedReading,
  isOnline,
  getDismissedBehind,
  setDismissedBehind,
  pendingOps,
  trackWrite,
} from '../lib/offline.js'
import { isPersonalDataClosed } from '../lib/personalData.js'
import { applyPendingOps } from '../lib/readingQueue.js'
import { unreadBefore } from '../lib/dateMath.js'
import { readCache, writeCache, wasDropped, cacheEpoch, droppedSince } from '../lib/memCache.js'

// Día al que se ancla la pantalla Hoy — el modelo es el SEÑALADOR, no el
// calendario (decidido con Enrique, 2026-07-08):
//  - Si vas ATRASADO → el día del calendario (regla canónica: mostrás la lectura
//    de la fecha, con su banner de reprogramar y la posibilidad de dejar huecos).
//  - Si marcaste lecturas HOY → el día MÁS ALTO marcado hoy. Ahí dejaste el
//    señalador: leer adelantado mueve tu "hoy", y volver a la pantalla te espera
//    en ese día cerrado (chip ✓, nota, "leer el siguiente") hasta mañana.
//  - Si no marcaste nada hoy (al día o adelantado de días previos) → el PRÓXIMO
//    día sin leer: cada mañana te espera tu próxima lectura.
//  - null → plan terminado (todo leído).
function computeAnchorDay(completedMap, calendarDay, duration) {
  const nextUnread = firstUnreadDay(completedMap, duration)
  if (nextUnread > duration) return null

  // El señalador manda, ANTES que el atraso: si marcaste algún día HOY, Hoy se
  // queda en el más avanzado que leíste —aunque te hayas adelantado al calendario
  // o dejado un hueco atrás—. Leer adelantado mueve tu "hoy"; volver a la pantalla
  // te espera ahí, no te devuelve al día del calendario ni te empuja al siguiente.
  if (typeof completedMap.get === 'function') {
    const today = todayLocalISO()
    let lastToday = null
    for (const [day, date] of completedMap) {
      if (date === today && day <= duration && (lastToday == null || day > lastToday)) {
        lastToday = day
      }
    }
    if (lastToday != null) return lastToday
  }

  // No leíste hoy: si venís atrasado respecto del calendario, mostrás la lectura
  // de la fecha (con banner de reprogramar y la opción de dejar huecos). Si no,
  // tu próxima lectura sin leer.
  const cap = Math.min(calendarDay, duration)
  const behind = unreadBefore(completedMap, cap)
  if (behind > 0 && calendarDay <= duration) return calendarDay
  return nextUnread
}

// Reconstruye el Map day→fecha desde el snapshot offline. Tolera el formato viejo
// (array de day_numbers sin fecha): esos días no aportan a la racha hasta recargar.
function rebuildCompletedMap(cached) {
  const map = new Map()
  if (!Array.isArray(cached)) return map
  for (const item of cached) {
    if (Array.isArray(item)) map.set(item[0], item[1])
    else map.set(item, null)
  }
  return map
}

// La copia de disco sirve si es de este plan y con este inicio. Sin mirar el plan,
// una marca hecha sobre la copia se guardaría con el día de otro plan.
function usableCopy(userId, planId, planStart) {
  const cached = getCachedReading(userId)
  return cached && cached.planStart === planStart && cached.plan?.id === planId ? cached : null
}

// Cuánto se espera a la red antes de mostrar la copia guardada (o avisar).
const SLOW_MS = 5000
// Cada cuánto se reintenta con la lectura de otro día a la vista.
const STALE_RETRY_MS = 20000

const cacheKey = (userId, planId) => `reading:${userId}:${planId}`

// Lo que se puede pintar al montar sin esperar a la red. Primero la copia en
// memoria (al ir y volver entre pestañas, con los Map ya armados); si no hay, el
// snapshot de disco de offline.js (arranque en frío). Solo vale si es del mismo
// plan, con el mismo inicio y de HOY: el ancla y las refs dependen de la fecha,
// y una copia de ayer mostraría la lectura equivocada hasta que llegue la red.
// Si una escritura de afuera (Ajustes, detalle del plan) invalidó la lectura, el
// snapshot de disco quedó viejo y no se usa para pintar.
function initialSnapshot(userId, planId, planStart) {
  if (!userId || !planId || !planStart) return null
  const key = cacheKey(userId, planId)
  const today = todayLocalISO()
  const mem = readCache(key)
  if (mem) return mem.planStart === planStart && mem.date === today ? mem : null
  if (wasDropped(key)) return null
  const snap = getCachedReading(userId)
  if (
    !snap ||
    snap.planStart !== planStart ||
    snap.snapshotDate !== today ||
    snap.plan?.id !== planId ||
    !Array.isArray(snap.todayRefs)
  ) {
    return null
  }
  return {
    plan: snap.plan,
    todayRefs: snap.todayRefs,
    completedMap: rebuildCompletedMap(snap.completed),
    otherDates: new Set(Array.isArray(snap.otherDates) ? snap.otherDates : []),
    anchorDay: snap.anchorDay ?? null,
    planStart,
    date: today,
  }
}

// Estado de lectura del plan activo del usuario. Centraliza la regla canónica de
// day_number y las acciones (marcar/desmarcar, reprogramar). Soporta offline:
// cachea el contenido de Hoy y encola el marcado para sincronizar al reconectar.
// `slowCopy`: con señal lenta, mostrar la copia guardada mientras se sigue cargando.
// Solo la pide quien avisa que es una copia (Hoy); las demás pantallas esperan.
export function useReading({ slowCopy = false } = {}) {
  const { user, profile, updateProfile } = useAuth()
  const planId = profile?.active_plan_id ?? null
  const planStart = profile?.plan_start_date ?? null

  // Con copia válida se arranca con datos (loading=false) y load() revalida por
  // detrás sin volver al esqueleto: Hoy aparece de una tras el splash.
  const [init] = useState(() => initialSnapshot(user?.id, planId, planStart))
  const [plan, setPlan] = useState(init?.plan ?? null)
  const [todayRefs, setTodayRefs] = useState(init?.todayRefs ?? null)
  // Map day_number → fecha local en que se marcó. Sus claves son los "días leídos"
  // (se usa como un Set vía .has/.size) y sus valores alimentan la racha real.
  const [completedMap, setCompletedMap] = useState(() => init?.completedMap ?? new Map())
  // Fechas de lectura de los demás planes (ver readDates). La ref permite que el
  // snapshot offline las incluya sin cambiar la firma de persistSnapshot.
  const [otherDates, setOtherDatesState] = useState(() => init?.otherDates ?? new Set())
  const otherDatesRef = useRef(init?.otherDates ?? new Set())
  const setOtherDates = useCallback((set) => {
    otherDatesRef.current = set
    setOtherDatesState(set)
  }, [])
  const [loading, setLoading] = useState(!init)
  // Para qué usuario+plan ya hay datos en pantalla: las recargas (volver online,
  // reprogramar) no vuelven a mostrar el skeleton, solo la primera carga.
  const loadedKey = useRef(init ? cacheKey(user.id, planId) : null)
  const [offline, setOffline] = useState(!isOnline())
  // Nivel de atraso en el que el usuario descartó el banner (0 = no descartado).
  const [dismissedBehind, setDismissedBehindState] = useState(0)
  // Día ancla de Hoy. Se FIJA al cargar (no salta a mitad de sesión al marcar);
  // se recalcula al recargar / reprogramar. Ver computeAnchorDay.
  const [anchorDay, setAnchorDay] = useState(init?.anchorDay ?? null)
  // Feedback de reprogramar (requiere conexión): busy y último fallo.
  const [reprogramando, setReprogramando] = useState(false)
  const [reprogramarError, setReprogramarError] = useState(false)
  const [reprogramado, setReprogramado] = useState(false)
  // Racha guardada en el snapshot, para no mostrar 0 offline si el snapshot viejo
  // no trae las fechas con que se calcula la racha. null = recalcular en vivo.
  const [offlineStreak, setOfflineStreak] = useState(null)
  // Fecha local en que se cacheó el snapshot. Si offline cambió el día, la lectura
  // mostrada es de la última sync (no se pueden traer las refs del día nuevo).
  const [snapshotDate, setSnapshotDate] = useState(null)
  // Último fallo real al guardar lectura. Los fallos de red se encolan; los de
  // Supabase/RLS se revierten para no mostrar un "leído" que nunca persistirá.
  const [readWriteError, setReadWriteError] = useState(false)

  // Hay una marca viajando al servidor.
  const [saving, setSaving] = useState(false)
  // La red tarda: 'stale' = se ve la copia guardada; 'noCopy' = no hay qué mostrar.
  const [slow, setSlow] = useState(null)

  // Carreras entre cargar y marcar. Con la hidratación desde caché la pantalla
  // ya es tocable mientras load() espera la red: si marcás un día en ese rato,
  // la respuesta (pedida ANTES de marcar) no trae la marca y, aplicada tal cual,
  // borraría el ✓ y guardaría lo viejo en la caché. Por eso:
  //  - loadSeq: solo la última carga pedida se aplica (las anteriores, p. ej. de
  //    otro plan o de antes de reprogramar, se descartan).
  //  - writeGen: sube con cada marcar/desmarcar. Si cambió mientras la carga
  //    esperaba, su resultado es viejo: se descarta y se vuelve a cargar cuando
  //    terminen las escrituras en curso (pendingWrites / reloadAfterWrites).
  //  - La versión de memCache (cacheEpoch/droppedSince) cubre lo mismo para
  //    escrituras de AFUERA del hook (Ajustes, detalle del plan, grupos, otra
  //    pantalla con su propio useReading).
  const loadSeq = useRef(0)
  const writeGen = useRef(0)
  const pendingWrites = useRef(0)
  const dayWrites = useRef(new Map()) // día → { count, last }: escrituras en curso y la más nueva
  const reloadAfterWrites = useRef(false)
  const loadRef = useRef(null)
  const loadsInFlight = useRef(0)
  // Con una hoja abierta (Mi tiempo, la nota) la lectura no puede cambiar debajo:
  // lo que llega de la red espera acá y se aplica al cerrarla (ver `hold`).
  const held = useRef(false)
  const heldApply = useRef(null)
  // Fecha (local) a la que corresponde el contenido en pantalla (ancla y refs).
  // El snapshot se guarda con ESTA fecha y no con la de hoy: si pasó la
  // medianoche desde la carga, una marca no puede hacer pasar la lectura de ayer
  // por la de hoy en el próximo arranque.
  const contentDate = useRef(init?.date ?? null)

  const todayDay = planStart ? dayNumberFor(planStart) : null

  // Set de días leídos (identidad estable mientras no cambie el progreso). El
  // resto del hook y las pantallas lo usan con .has/.size, igual que antes.
  const completed = useMemo(() => new Set(completedMap.keys()), [completedMap])

  // Fechas locales (YYYY-MM-DD) con al menos una lectura marcada. Es la MISMA base
  // que la racha (computeDateStreak): el calendario de constancia de Progreso pinta
  // estas fechas, así la grilla y el número de racha coinciden siempre. Se descartan
  // los null (snapshot viejo sin fecha), que no aportan a la racha ni se pueden pintar.
  //
  // La racha es del USUARIO, no del plan: las fechas de otros planes (otherDates)
  // cuentan, así cambiar de plan no la corta. El plan activo se toma de su mapa, que
  // se actualiza en vivo al marcar o desmarcar.
  const readDates = useMemo(
    () => new Set([...otherDates, ...[...completedMap.values()].filter(Boolean)]),
    [completedMap, otherDates]
  )

  // Cargar el descarte persistido al cambiar de usuario.
  useEffect(() => {
    setDismissedBehindState(user ? getDismissedBehind(user.id) : 0)
  }, [user])

  const persistSnapshot = useCallback(
    (planRow, refs, map, anchor, { date, since } = {}) => {
      // Una marca o una carga que termina después de salir no vuelve a guardar nada.
      if (!user || isPersonalDataClosed(user.id)) return
      const day = date ?? todayLocalISO()
      // La copia en memoria (otras pantallas que montan useReading) y la de disco
      // (offline / arranque) se actualizan juntas, también al marcar.
      if (planId && planRow) {
        const fresh = writeCache(
          cacheKey(user.id, planId),
          {
            plan: planRow,
            todayRefs: refs,
            completedMap: map,
            otherDates: otherDatesRef.current,
            anchorDay: anchor,
            planStart,
            date: day,
          },
          since
        )
        // Una carga que quedó vieja (alguien escribió mientras esperaba) tampoco
        // pisa el snapshot de disco.
        if (!fresh) return
      }
      cacheReading(user.id, {
        plan: planRow,
        todayRefs: refs,
        completed: [...map], // entradas [day_number, fechaISO] para la racha offline
        planStart,
        anchorDay: anchor,
        // Guardamos la racha calculada: fallback si al hidratar el snapshot le
        // faltaran las fechas (formato viejo) y no se pudiera recalcular.
        streak: computeDateStreak(
          new Set([...otherDatesRef.current, ...map.values()]),
          todayLocalISO()
        ),
        otherDates: [...otherDatesRef.current],
        // Fecha del contenido: para detectar offline que el día cambió.
        snapshotDate: day,
      })
    },
    [user, planId, planStart]
  )

  // Pintar la copia de disco. Conserva SU día y SUS pasajes: marcar registra el día
  // que se ve, no el del calendario. Igual sin conexión que con señal lenta.
  const showCopy = useCallback(() => {
    const cached = usableCopy(user.id, planId, planStart)
    if (!cached) return false
    setPlan(cached.plan)
    setTodayRefs(cached.todayRefs)
    setCompletedMap(rebuildCompletedMap(cached.completed))
    setOtherDates(new Set(Array.isArray(cached.otherDates) ? cached.otherDates : []))
    setAnchorDay(cached.anchorDay ?? null)
    setOfflineStreak(typeof cached.streak === 'number' ? cached.streak : null)
    setSnapshotDate(cached.snapshotDate ?? null)
    contentDate.current = cached.snapshotDate ?? null
    return true
  }, [user, planId, planStart, setOtherDates])

  const load = useCallback(async () => {
    if (!user || !planId || !planStart) {
      setLoading(false)
      return
    }
    const key = cacheKey(user.id, planId)
    const seq = ++loadSeq.current
    const gen = writeGen.current
    loadsInFlight.current++
    if (loadedKey.current !== key) {
      setLoading(true)
      setSlow(null)
    }
    // La carga sigue por detrás: cuando llega lo real, reemplaza a la copia.
    const slowTimer = setTimeout(() => {
      if (seq !== loadSeq.current) return
      if (loadedKey.current === key) {
        // Ya hay lectura a la vista: solo se avisa si es de otro día.
        if (contentDate.current && contentDate.current !== todayLocalISO()) setSlow('stale')
      } else if (slowCopy && showCopy()) {
        loadedKey.current = key
        setSlow('stale')
        setLoading(false)
      } else {
        setSlow('noCopy')
      }
    }, SLOW_MS)
    // false si esta carga no se aplicó (la reemplazó otra): no toca loading.
    let settled = true
    try {
      // Sincronizar pendientes antes de leer, para no pisar lo encolado.
      await flushQueue(user.id)
      // La versión se toma DESPUÉS de sincronizar: lo que suba la cola es
      // anterior a esta lectura y no la invalida.
      const since = cacheEpoch()
      // Lo que no pudo subir se toma ANTES de leer: si sube mientras tanto, volver a
      // aplicarlo da lo mismo; al revés, la marca podría faltar en los dos lados.
      const pending = pendingOps(user.id)

      const [planRow, progress] = await Promise.all([getPlan(planId), getReadingProgress(user.id, planId)])
      const map = applyPendingOps(progress.completions, pending, planId)
      const others = progress.otherDates
      const day = todayLocalISO()
      const calDay = dayNumberFor(planStart)
      const anchor = computeAnchorDay(map, calDay, planRow.duration_days)
      let refs = []
      if (anchor != null && anchor >= 1 && anchor <= planRow.duration_days) {
        const pd = await getPlanDay(planId, anchor)
        refs = pd?.refs ?? []
      }
      // Devuelve false si estos datos ya no valen.
      const apply = () => {
        if (seq !== loadSeq.current) return false
        if (writeGen.current !== gen || droppedSince(key, since)) {
          // Se marcó algo mientras esperábamos: estos datos son de antes. Se
          // vuelve a pedir, pero recién cuando terminen las escrituras en curso
          // (si no, la nueva lectura podría llegar antes que la marca al servidor).
          if (pendingWrites.current > 0) reloadAfterWrites.current = true
          else loadRef.current?.()
          return false
        }
        if (others) setOtherDates(others)
        setPlan(planRow)
        setCompletedMap(map)
        setAnchorDay(anchor)
        setTodayRefs(refs)
        setOffline(false)
        setOfflineStreak(null) // online: la racha se recalcula en vivo desde el map
        setSnapshotDate(null)
        setSlow(null)
        // El error de una marca de ayer no acompaña a la lectura de hoy.
        if (contentDate.current !== day) setReadWriteError(false)
        contentDate.current = day
        persistSnapshot(planRow, refs, map, anchor, { date: day, since })
        return true
      }
      if (held.current && loadedKey.current === key) {
        heldApply.current = apply
        settled = false
        return
      }
      settled = apply()
    } catch {
      if (seq !== loadSeq.current) {
        settled = false
        return
      }
      // Sin red: hidratar desde el caché si lo hay. Si se marcó mientras tanto,
      // el snapshot de disco ya trae la marca optimista (toggleDay lo guarda).
      showCopy()
      setSlow(null)
      setOffline(true)
    } finally {
      clearTimeout(slowTimer)
      loadsInFlight.current--
      if (settled) {
        loadedKey.current = key
        setLoading(false)
      }
    }
  }, [user, planId, planStart, persistSnapshot, setOtherDates, showCopy, slowCopy])

  const hold = useCallback((on) => {
    held.current = on
    if (on) return
    const apply = heldApply.current
    heldApply.current = null
    apply?.()
  }, [])

  useEffect(() => {
    loadRef.current = load
    load()
  }, [load])

  // Reintentar al recuperar conexión.
  useEffect(() => {
    function onOnline() {
      if (user) flushQueue(user.id).then(() => load())
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [user, load])

  // Marca/desmarca un día. Optimista; si la red falla, encola para después.
  const toggleDay = useCallback(
    async (dayNumber, value) => {
      if (!user || !planId) return
      const shouldComplete = value ?? !completedMap.has(dayNumber)
      const completedOn = todayLocalISO()
      setReadWriteError(false)
      const myGen = ++writeGen.current
      pendingWrites.current++
      const op = { type: shouldComplete ? 'mark' : 'unmark', planId, dayNumber, completedOn }
      // Otra marca de este día todavía viaja: esta espera su turno (writeOrder.js) y
      // mientras tanto queda guardada, por si la app se cierra antes.
      const day = dayWrites.current.get(dayNumber) ?? { count: 0, last: 0 }
      if (day.count > 0) enqueue(user.id, op)
      day.count++
      day.last = myGen
      dayWrites.current.set(dayNumber, day)
      const endWrite = trackWrite(user.id, planId, dayNumber)
      setSaving(true)
      const date = contentDate.current ?? undefined

      // Optimista: la fecha de marcado es hoy (local) → cuenta para la racha real.
      const next = new Map(completedMap)
      if (shouldComplete) next.set(dayNumber, completedOn)
      else next.delete(dayNumber)
      setCompletedMap(next)
      persistSnapshot(plan, todayRefs, next, anchorDay, { date })

      try {
        if (shouldComplete) await markRead(user.id, planId, dayNumber, completedOn)
        else await unmarkRead(user.id, planId, dayNumber)
        // Si hay otra más nueva de este día, lo guardado es suyo.
        if (day.last === myGen) discardPending(user.id, { planId, dayNumber })
        // markRead/unmarkRead invalidan 'reading:' para las demás pantallas; la
        // copia de este hook es la más nueva y se vuelve a guardar (salvo que
        // haya otra marca después, que guardará la suya).
        if (writeGen.current === myGen) persistSnapshot(plan, todayRefs, next, anchorDay, { date })
      } catch (error) {
        if (error?.isNetworkError) {
          enqueue(user.id, op)
          setOffline(true)
          return
        }

        // Error real del servidor/permisos: revertir el optimismo y avisar.
        setCompletedMap(completedMap)
        persistSnapshot(plan, todayRefs, completedMap, anchorDay, { date })
        setReadWriteError(true)
      } finally {
        endWrite() // después de encolar: cerrar sesión la cuenta en un lado o en el otro
        pendingWrites.current--
        if (--day.count === 0) dayWrites.current.delete(dayNumber)
        setSaving(pendingWrites.current > 0)
        if (pendingWrites.current === 0 && reloadAfterWrites.current) {
          reloadAfterWrites.current = false
          loadRef.current?.()
        }
      }
    },
    [user, planId, completedMap, plan, todayRefs, anchorDay, persistSnapshot]
  )

  // Reprogramar (documento maestro §5.1): mover plan_start_date al primer día no
  // leído. Correr y seguir, sin reinsertar saltados. Requiere conexión. Captura el
  // error de updateProfile (que no lanza) y lo expone, en vez de fallar en silencio
  // dejando al usuario atascado en el atraso.
  const reprogramar = useCallback(async () => {
    if (!planStart || todayDay == null) return
    setReprogramarError(false)
    setReprogramado(false)
    if (!isOnline()) {
      setReprogramarError(true)
      return
    }
    setReprogramando(true)
    const fu = firstUnreadDay(completed, todayDay)
    const newStart = addDaysISO(todayLocalISO(), -(fu - 1))
    const { error } = await updateProfile({ plan_start_date: newStart })
    setReprogramando(false)
    if (error) setReprogramarError(true)
    else setReprogramado(true)
    // En éxito, el cambio de plan_start_date dispara load() y el atraso baja a 0.
  }, [planStart, todayDay, completed, updateProfile])

  const duration = plan?.duration_days ?? null
  const completedCount = completed.size
  // floor: 199 de 200 días no puede decir 100%.
  const percent = duration ? Math.floor((completedCount / duration) * 100) : 0
  // Racha por días reales: fechas distintas (locales) en que se marcó algo. Si el
  // snapshot offline no trae fechas (formato viejo), el recálculo daría 0 aunque
  // hayas leído: en ese caso usamos la racha guardada en el snapshot.
  const streakLive = computeDateStreak(readDates, todayLocalISO())
  const hasDates = [...completedMap.values()].some((v) => v != null)
  const streak = !hasDates && offlineStreak != null ? offlineStreak : streakLive

  // Atraso respecto del calendario: huecos antes de hoy (sin contar hoy pendiente).
  const behindCap = todayDay != null && duration != null ? Math.min(todayDay, duration) : null
  const firstUnread = behindCap != null ? firstUnreadDay(completed, behindCap) : null
  const behind = behindCap != null ? unreadBefore(completed, behindCap) : 0

  // Próximo día sin leer en todo el plan (duration+1 si está todo leído).
  const nextUnread = duration != null ? firstUnreadDay(completed, duration) : null
  const planFinished = duration != null && nextUnread != null && nextUnread > duration

  // Día que muestra Hoy (ancla fijada al cargar). Hoy.jsx calcula si está marcado.
  const displayDay = anchorDay

  // Offline y el día cambió desde el último cacheo: la lectura mostrada es vieja.
  const staleReadings = offline && snapshotDate != null && snapshotDate !== todayLocalISO()

  // Al volver a la app la red suele tardar en despertar y ese primer intento falla
  // sin que haya un evento `online`: con la lectura de otro día a la vista se intenta
  // de nuevo en cada vuelta a primer plano y, mientras la app se ve, cada tanto. En
  // segundo plano no hay reloj, y si una carga sigue en curso no se pide otra.
  useEffect(() => {
    if (!staleReadings) return
    let timer = null
    const sync = () => {
      clearInterval(timer)
      timer = null
      if (document.visibilityState !== 'visible') return
      timer = setInterval(() => {
        if (loadsInFlight.current === 0) load()
      }, STALE_RETRY_MS)
    }
    const onChange = () => {
      sync()
      if (document.visibilityState === 'visible' && loadsInFlight.current === 0) load()
    }
    sync()
    document.addEventListener('visibilitychange', onChange)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onChange)
    }
  }, [staleReadings, load])

  // Al ponerse al día, olvidar el descarte (el próximo atraso arranca de cero).
  useEffect(() => {
    if (user && behind === 0 && dismissedBehind !== 0) {
      setDismissedBehindState(0)
      setDismissedBehind(user.id, 0)
    }
  }, [user, behind, dismissedBehind])

  // El banner se muestra solo si el atraso supera el nivel ya descartado — y
  // nunca cuando tu señalador ya pasó el día del calendario: si estás leyendo
  // adelantado, "te atrasaste" es una contradicción (y Reprogramar correría el
  // plan pisando tu avance). El hueco atrás sigue visible en el calendario de
  // Progreso; acá no.
  const anchoredAhead = displayDay != null && todayDay != null && displayDay > todayDay
  const showBehind = behind > 0 && behind > dismissedBehind && !anchoredAhead

  // Descartar el banner al nivel de atraso actual ("seguir igual" por ahora).
  const dismissBehind = useCallback(() => {
    if (!user) return
    setDismissedBehindState(behind)
    setDismissedBehind(user.id, behind)
  }, [user, behind])

  return {
    loading,
    offline,
    hasPlan: !!planId,
    plan,
    todayDay,
    displayDay,
    staleReadings,
    todayRefs,
    completed,
    readDates,
    completedCount,
    percent,
    streak,
    behind,
    showBehind,
    dismissBehind,
    firstUnread,
    planFinished,
    toggleDay,
    reprogramar,
    reprogramando,
    reprogramarError,
    reprogramado,
    readWriteError,
    saving,
    slow,
    hold,
    reload: load,
  }
}
