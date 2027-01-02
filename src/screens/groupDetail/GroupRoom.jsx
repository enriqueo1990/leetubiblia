import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import BackLink from '../../components/BackLink.jsx'
import RetryError from '../../components/RetryError.jsx'
import { SkeletonDetail } from '../../components/Skeleton.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { useMorph } from '../../lib/motion.js'
import {
  getGroupActivePrayers,
  getGroupReadingDay,
  getGroupReadToday,
  getGroupTestimonies,
  hasReadToday,
  todayLocalISO,
  withPrayedNow,
} from '../../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../../lib/memCache.js'
import { groupTone } from '../../lib/groupTone.js'
import { loadGroupReadings, saveDayRead, withPendingRead } from '../../lib/offlineReadings.js'
import { isOnline, pendingOps } from '../../lib/offline.js'
import { useContentIn } from '../../lib/motion.js'
import { useGroupDetail } from '../../hooks/useGroupDetail.js'
import { useResumePlace, useResumeScroll } from '../../hooks/useResumePlace.js'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import PrayerSheet from '../PrayerSheet.jsx'
import GroupHeader from './GroupHeader.jsx'
import GroupInviteCard from './GroupInviteCard.jsx'
import GroupInviteSheet from './GroupInviteSheet.jsx'
import GroupPlanPicker from './GroupPlanPicker.jsx'
import GroupPrayers from './GroupPrayers.jsx'
import GroupToday from './GroupToday.jsx'
import PartialLoadNotice from './PartialLoadNotice.jsx'
import { useShareReading } from './useShareReading.jsx'

// Sin señal: la lectura del grupo que quedó guardada en el teléfono.
const savedReading = async (userId, groupId) => (await loadGroupReadings(userId)).find((r) => r.groupId === Number(groupId)) ?? null

// Sin plan en curso: si ya leí algo hoy, contando lo que marqué sin señal.
const readSomethingToday = (userId) =>
  pendingOps(userId).some((o) => o.type === 'mark' && o.completedOn === todayLocalISO()) || hasReadToday(userId)

// La sala responde lo que alguien viene a hacer hoy con su grupo: leer juntos y orar juntos.
// Hay una sola acción fuerte por vez: primero marcar la lectura; ya leída, orar. Lo que se
// toca una vez (personas, invitar, mostrarla en Hoy, plan, salir) vive en /ajustes.
//
// `only`: es el único grupo y se ve en la misma pestaña Grupos: sin nada a lo que volver.
export default function GroupRoom({ id, only = false }) {
  const { state, pathname } = useLocation()
  const { user, profile } = useAuth()
  const { t } = usePreferences()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const iShare = !!profile?.share_reading
  const { data, me, isOwner, error, gone, stale, reload } = useGroupDetail(id)
  // El grupo aparece en lugar de su esqueleto; con caché, sin fundido.
  const contentIn = useContentIn(!!data)

  const userId = user?.id

  // La clave lleva la fecha: la lectura de ayer no se pinta hoy.
  const roomKey = `grupos:room:${user?.id}:${id}:${todayLocalISO()}`
  const [cached] = useState(() => readCache(roomKey))
  const [readerIds, setReaderIds] = useState(cached?.readerIds ?? null) // quiénes más ya leyeron hoy; null: no se sabe
  const [ownRead, setOwnRead] = useState(cached?.ownRead ?? false) // sin plan en curso: si ya leí algo hoy
  const [day, setDay] = useState(cached?.day ?? null) // la lectura de hoy del grupo
  const [prayers, setPrayers] = useState(() => (cached?.prayers ? withPrayedNow(cached.prayers) : null)) // null = cargando
  const [testimonies, setTestimonies] = useState(cached?.testimonies ?? [])
  const [failed, setFailed] = useState({ day: false, other: false })
  const [settled, setSettled] = useState(!!cached) // llegó todo lo del grupo

  const [readingError, setReadingError] = useState(null)
  const [justRead, setJustRead] = useState(false) // recién marcado: el ✓ se dibuja
  const savingRead = useRef(false)
  const [morphing, morph] = useMorph()
  const [prayerSheetOpen, setPrayerSheetOpen] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [newPrayerId, setNewPrayerId] = useState(null) // el pedido recién compartido entra con un fade
  // Volver de un pedido al mismo lugar, con «ver el resto» como estaba.
  const [resume, rememberPlace] = useResumePlace(`grupo.${id}`)
  useResumeScroll(resume?.y, settled && !!data)

  const group = data?.group
  const groupId = group?.id
  const planId = group?.plan_id
  const planStart = group?.plan_start_date
  // Una lista de pedidos no pisa a otra pedida más tarde (p. ej. la que trae el pedido
  // recién creado).
  const prayersRun = useRef(0)
  const fetchPrayers = useCallback(async (gid) => {
    const run = ++prayersRun.current
    const list = await getGroupActivePrayers(gid, userId)
    if (run === prayersRun.current) setPrayers(list)
    return list
  }, [userId])
  // La clave con la que ya se cargó todo: recién ahí lo que cambia acá va a la caché.
  const loadedKey = useRef(cached ? roomKey : null)
  // Depende de los valores y no del objeto: revalidar el grupo no repite todo.
  const loadRoom = useCallback(async () => {
    if (!groupId) return
    const since = cacheEpoch()
    const [dayRes, readRes, prayRes, testRes, ownRes] = await Promise.allSettled([
      isOnline()
        ? getGroupReadingDay(groupId, userId, { id: groupId, plan_id: planId, plan_start_date: planStart }).then((d) => withPendingRead(userId, d))
        : savedReading(userId, groupId),
      getGroupReadToday([groupId]).then((byGroup) => byGroup?.[groupId] ?? null),
      fetchPrayers(groupId),
      getGroupTestimonies(groupId, userId, { limit: 30 }),
      readSomethingToday(userId),
    ])
    if (dayRes.status === 'fulfilled') setDay(dayRes.value)
    if (readRes.status === 'fulfilled') setReaderIds(readRes.value)
    if (ownRes.status === 'fulfilled') setOwnRead(ownRes.value)
    if (testRes.status === 'fulfilled') setTestimonies(testRes.value)
    const all = [dayRes, readRes, prayRes, testRes, ownRes]
    setFailed({
      day: dayRes.status === 'rejected',
      other: all.slice(1).some((r) => r.status === 'rejected'),
    })
    if (all.every((r) => r.status === 'fulfilled')) {
      writeCache(
        roomKey,
        {
          day: dayRes.value,
          readerIds: readRes.value,
          ownRead: ownRes.value,
          prayers: prayRes.value,
          testimonies: testRes.value,
        },
        since
      )
      loadedKey.current = roomKey
    }
    setSettled(true)
  }, [groupId, planId, planStart, userId, roomKey, fetchPrayers])

  useEffect(() => {
    loadRoom()
  }, [loadRoom])

  // Sin el grupo a mano (app recién abierta sin señal): al menos su lectura, para leer y marcar.
  const [savedName, setSavedName] = useState(null)
  const [nothingSaved, setNothingSaved] = useState(false) // p. ej. un grupo sin plan: no hay lectura guardada
  const needsSaved = !data && !gone && (error || !online)
  useEffect(() => {
    if (!needsSaved || !userId) return
    let on = true
    savedReading(userId, id)
      .then((reading) => {
        if (!on) return
        if (!reading) return setNothingSaved(true)
        setDay((d) => d ?? reading)
        setSavedName(reading.groupName)
      })
      .catch(() => on && setNothingSaved(true))
    return () => {
      on = false
    }
  }, [needsSaved, userId, id])

  // Recién creado para leer un mismo plan: se elige ahora. La marca sale del historial para
  // que volver no abra la hoja otra vez.
  const askPlan = state?.pickPlan === Number(id) && !!data && !data.group.plan_id
  useEffect(() => {
    if (!askPlan) return
    setPlanOpen(true)
    navigate(pathname, { replace: true, state: { ...state, pickPlan: undefined } })
  }, [askPlan, navigate, pathname, state])

  // Volvió la señal: el resto de la sala.
  useEffect(() => {
    if (online && (savedName || nothingSaved) && !data) reload()
  }, [online, savedName, nothingSaved, data, reload])

  // Lo que cambia acá también queda en la caché, para no verlo volver atrás un instante
  // al regresar de un pedido.
  useEffect(() => {
    if (loadedKey.current === roomKey) writeCache(roomKey, { day, readerIds, ownRead, prayers, testimonies })
  }, [roomKey, day, readerIds, ownRead, prayers, testimonies])

  async function loadPrayers() {
    try {
      return await fetchPrayers(Number(id))
    } catch {
      setFailed((f) => ({ ...f, other: true }))
      return null
    }
  }

  // Quiénes ya leyeron, de nuevo: al marcar, al empezar a compartir y al volver a la app.
  // Si falla, queda lo que había.
  const loadReaders = useCallback(async () => {
    try {
      setReaderIds((await getGroupReadToday([Number(id)]))?.[Number(id)] ?? null)
    } catch {
      /* se intenta de nuevo la próxima vez */
    }
  }, [id])
  useEffect(() => {
    const onChange = () => document.visibilityState === 'visible' && isOnline() && loadReaders()
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [loadReaders])

  // «¿Compartís cuando leés?» se abre al tocar «Ver quiénes ya leyeron»; nunca sola.
  const { ask: askShare, sheet: shareSheet } = useShareReading({ groupId: id, isOwner, onShared: loadReaders })

  // Optimista PERO honesto (canon): si el guardado falla, se revierte y se avisa.
  // Idempotente en el servidor, igual que en Hoy.
  async function toggleRead() {
    if (savingRead.current || !day) return
    savingRead.current = true
    const next = !day.read
    morph(() => {
      setDay((d) => ({ ...d, read: next }))
      setJustRead(next)
      setReadingError(null)
    })
    try {
      await saveDayRead(userId, day.planId, day.day, next, day.planStartDate)
      if (next && isOnline()) loadReaders()
    } catch {
      setDay((d) => ({ ...d, read: !next }))
      setReadingError(t('materialReader.saveError'))
    } finally {
      savingRead.current = false
    }
  }

  if (!data && savedName && day) {
    return (
      <div className={`${groupTone(id)} pt-2`}>
        {!only && <BackLink to="/grupos" label={t('nav.grupos')} />}
        <h1 className="mt-2 break-words text-screen font-bold tracking-tight text-ink">{savedName}</h1>
        <div className="mt-6">
          <GroupToday
            day={day}
            alone
            justRead={justRead}
            saveError={readingError}
            onToggleRead={toggleRead}
            planLinkState={{ from: { to: `/grupos/${id}`, label: savedName } }}
          />
          {day.read && !online && <p className="mt-2 text-body text-ink-soft">{t('common.savedHere')}</p>}
        </div>
      </div>
    )
  }
  if (error || (!data && !online && nothingSaved)) {
    return (
      <div className="pt-2">
        {!only && <BackLink to="/grupos" label={t('nav.grupos')} />}
        {gone ? <p role="alert" className="mt-6 text-row leading-snug text-ink">{t('groupDetail.gone')}</p> : <RetryError message={t('groupDetail.loadError')} onRetry={reload} />}
      </div>
    )
  }
  if (!data) return <SkeletonDetail variant="group" />

  const { members } = data
  const alone = members.length === 1
  // Con un solo grupo, «‹ Grupos» llevaría a esta misma sala.
  const root = only || (!state?.from && readCache(`grupos:${userId}`)?.length === 1)

  // Mi plan principal es el del grupo Y va en la misma fecha: ya leo con ellos.
  const samePlan = !!group.plan_id && profile?.active_plan_id === group.plan_id
  const amOnGroupPlan = samePlan && profile?.plan_start_date === group.plan_start_date

  // Las pantallas hijas vuelven acá, y acá se conserva por dónde llegaste.
  const backHere = { to: only ? '/grupos' : `/grupos/${id}`, label: group.name, back: state?.from }

  const reading = day && !day.finished
  // Lo que pide la página ahora mismo: leer (o que quien lidera elija el próximo plan) u orar.
  const readingFirst = failed.day || (reading ? !day.read : day ? isOwner || !ownRead : !group.plan_id && !ownRead)
  // En el orden en que llegó cada quien al grupo, como en el resto de la app.
  const readers = readerIds && members.filter((m) => readerIds.includes(m.user_id) && m.user_id !== userId)

  const pray = () =>
    navigate('/orar', { state: { from: backHere.to, back: state?.from, scope: { kind: 'group', id: group.id } } })

  return (
    <div className={`${groupTone(id)} ${contentIn}`}>
      <GroupHeader
        group={group}
        members={members}
        only={root}
        linkState={{ from: backHere }}
      />
      {(stale || failed.other) && (
        <PartialLoadNotice
          onRetry={() => {
            reload()
            loadRoom()
          }}
        />
      )}

      {/* En escritorio, la lectura a la izquierda y la oración a la derecha. */}
      <div className="mt-5 space-y-9 lg:grid lg:grid-cols-2 lg:items-start lg:gap-12 lg:space-y-0">
        <div className="space-y-9">
          {alone && <GroupInviteCard primary={!reading} onInvite={() => setInviteOpen(true)} />}
          <GroupToday
            day={day}
            hasPlan={!!group.plan_id}
            failed={failed.day}
            onRetry={loadRoom}
            isOwner={isOwner}
            sharesDay={samePlan && !amOnGroupPlan}
            readers={readers}
            profile={profile}
            total={members.length}
            ownRead={ownRead}
            justRead={justRead}
            morphing={morphing}
            iShare={iShare}
            alone={alone}
            saveError={readingError}
            onToggleRead={toggleRead}
            onAskShare={askShare}
            onPickPlan={() => setPlanOpen(true)}
            planLinkState={{
              from: backHere,
              // Para que hacerlo tu plan principal arranque en el día del grupo.
              ...(day && !day.finished && !samePlan
                ? { group: { id: group.id, day: day.day, following: !!me?.follow_plan } }
                : null),
            }}
          />
        </div>

        {/* A solas no hay con quién orar todavía: primero, invitar. */}
        {prayers && (!alone || prayers.length + testimonies.length > 0) && (
          <div style={morphing ? { viewTransitionName: 'group-rest' } : undefined}>
          <GroupPrayers
            prayers={prayers}
            answered={testimonies}
            people={members.length}
            primary={!readingFirst && !alone}
            backHere={backHere}
            onAddPrayer={() => setPrayerSheetOpen(true)}
            onPray={pray}
            newPrayerId={newPrayerId}
            defaultExpanded={!!resume?.expanded}
            onLeave={(expanded) => rememberPlace({ expanded })}
            online={online}
          />
          </div>
        )}
      </div>

      {prayerSheetOpen && (
        <PrayerSheet
          mode="create"
          groups={[{ id: group.id, name: group.name }]}
          presetGroupId={group.id}
          onClose={() => setPrayerSheetOpen(false)}
          // La hoja se cierra cuando el pedido ya está en la lista: así se ve
          // dónde quedó, en vez de cerrar y que aparezca después.
          onSaved={async () => {
            const before = new Set((prayers ?? []).map((p) => p.id))
            const list = await loadPrayers()
            setNewPrayerId(list?.find((p) => !before.has(p.id))?.id ?? null)
            setPrayerSheetOpen(false)
          }}
        />
      )}
      {inviteOpen && <GroupInviteSheet group={group} onClose={() => setInviteOpen(false)} />}
      {planOpen && <GroupPlanPicker group={group} onSaved={reload} onClose={() => setPlanOpen(false)} />}
      {shareSheet}
    </div>
  )
}
