import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import RetryError from '../components/RetryError.jsx'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import {
  getGroupActivePrayers,
  getGroupReadingDay,
  getGroupReadingToday,
  countGroupTestimonies,
  addIntercession,
  removeIntercession,
  followGroupPlan,
  markRead,
  unmarkRead,
  todayLocalISO,
} from '../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'
import { wasShareReadingAskDismissed } from '../lib/shareReadingAsk.js'
import { useContentIn } from '../lib/motion.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import { useScrollTopOnEnter } from '../hooks/useScrollTopOnEnter.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import PrayerSheet from './PrayerSheet.jsx'
import GroupHeader from './groupDetail/GroupHeader.jsx'
import GroupInviteCard from './groupDetail/GroupInviteCard.jsx'
import GroupInviteSheet from './groupDetail/GroupInviteSheet.jsx'
import GroupPlanPicker from './groupDetail/GroupPlanPicker.jsx'
import GroupPrayers from './groupDetail/GroupPrayers.jsx'
import GroupTestimony from './groupDetail/GroupTestimony.jsx'
import GroupToday from './groupDetail/GroupToday.jsx'
import PartialLoadNotice from './groupDetail/PartialLoadNotice.jsx'
import { useShareReading } from './groupDetail/useShareReading.jsx'

// Al abrir un pedido desde el grupo se guarda dónde estabas (scroll + «ver el
// resto» abierto) para devolverte al mismo lugar al volver: la miga es un enlace
// nuevo, no «atrás», así que el navegador no lo restaura solo. Dura unos minutos
// y se usa una sola vez.
const RESUME_TTL_MS = 10 * 60 * 1000
const resumeKey = (id) => `ltb.groupResume.${id}`
function readResume(id) {
  try {
    const raw = sessionStorage.getItem(resumeKey(id))
    const saved = raw ? JSON.parse(raw) : null
    if (!saved || Date.now() - saved.at > RESUME_TTL_MS) return null
    return saved
  } catch {
    return null
  }
}

// La sala del grupo responde dos preguntas: qué leemos hoy y por quién oramos.
// Las personas viven en /personas y lo de quien lidera en /administrar.
export default function GroupDetail() {
  const { id } = useParams()
  const { state } = useLocation()
  const { user, profile } = useAuth()
  const { t } = usePreferences()
  const online = useOnlineStatus()
  const iShare = !!profile?.share_reading
  const { data, me, isOwner, error, stale, reload } = useGroupDetail(id)
  // El grupo aparece en lugar de su esqueleto; con caché, sin fundido.
  const contentIn = useContentIn(!!data)

  // La clave lleva la fecha: la lectura de ayer no se pinta hoy.
  const roomKey = `grupos:room:${user?.id}:${id}:${todayLocalISO()}`
  const [cached] = useState(() => readCache(roomKey))
  const [reading, setReading] = useState(cached?.reading ?? []) // [{ user_id, has_read }]
  const [day, setDay] = useState(cached?.day ?? null) // la lectura de hoy del grupo
  const [prayers, setPrayers] = useState(cached?.prayers ?? null) // null = cargando
  const [testimonies, setTestimonies] = useState(cached?.testimonies ?? 0)
  const [failed, setFailed] = useState({ day: false, other: false })
  const [settled, setSettled] = useState(!!cached) // llegó todo lo del grupo

  const [following, setFollowing] = useState(!!me?.follow_plan)
  const [readingError, setReadingError] = useState(null)
  const savingRead = useRef(false)
  const [prayerSheetOpen, setPrayerSheetOpen] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [newPrayerId, setNewPrayerId] = useState(null) // el pedido recién compartido entra con un fade
  const [prayerAction, setPrayerAction] = useState({ busyId: null, errorId: null })
  const [resume] = useState(() => readResume(id))
  useScrollTopOnEnter(!resume)

  const group = data?.group
  const userId = user?.id
  const groupId = group?.id
  const planId = group?.plan_id
  const planStart = group?.plan_start_date
  // Depende de los valores y no del objeto: revalidar el grupo no repite todo.
  const loadRoom = useCallback(async () => {
    if (!groupId) return
    const since = cacheEpoch()
    const [dayRes, readRes, prayRes, testRes] = await Promise.allSettled([
      getGroupReadingDay(groupId, userId, { id: groupId, plan_id: planId, plan_start_date: planStart }),
      getGroupReadingToday(groupId),
      getGroupActivePrayers(groupId),
      countGroupTestimonies(groupId),
    ])
    if (dayRes.status === 'fulfilled') setDay(dayRes.value)
    if (readRes.status === 'fulfilled') setReading(readRes.value)
    if (prayRes.status === 'fulfilled') setPrayers(prayRes.value)
    if (testRes.status === 'fulfilled') setTestimonies(testRes.value)
    const all = [dayRes, readRes, prayRes, testRes]
    setFailed({
      day: dayRes.status === 'rejected',
      other: all.slice(1).some((r) => r.status === 'rejected'),
    })
    if (all.every((r) => r.status === 'fulfilled')) {
      writeCache(
        roomKey,
        { day: dayRes.value, reading: readRes.value, prayers: prayRes.value, testimonies: testRes.value },
        since
      )
    }
    setSettled(true)
  }, [groupId, planId, planStart, userId, roomKey])

  useEffect(() => {
    loadRoom()
  }, [loadRoom])

  useEffect(() => {
    if (me) setFollowing(!!me.follow_plan)
  }, [me])

  // Lo que cambia acá (orar, marcar leído) también queda en la caché, para no
  // verlo volver atrás un instante al regresar de Personas o de un pedido.
  useEffect(() => {
    if (readCache(roomKey)) writeCache(roomKey, { day, reading, prayers, testimonies })
  }, [roomKey, day, reading, prayers, testimonies])

  async function loadPrayers() {
    try {
      const list = await getGroupActivePrayers(Number(id))
      setPrayers(list)
      return list
    } catch {
      setFailed((f) => ({ ...f, other: true }))
      return null
    }
  }

  async function loadReading() {
    try {
      setReading(await getGroupReadingToday(Number(id)))
    } catch {
      setFailed((f) => ({ ...f, other: true }))
    }
  }

  // Con todo cargado, de vuelta donde estabas (ver `readResume`).
  useEffect(() => {
    if (!settled || !data || !resume) return
    try {
      sessionStorage.removeItem(resumeKey(id)) // se usa una sola vez
    } catch {
      /* ignorar */
    }
    const raf = requestAnimationFrame(() => window.scrollTo(0, resume.y))
    return () => cancelAnimationFrame(raf)
  }, [settled, data, resume, id])

  function rememberPlace(extra) {
    try {
      sessionStorage.setItem(resumeKey(id), JSON.stringify({ y: window.scrollY, at: Date.now(), ...extra }))
    } catch {
      /* sin sessionStorage: se vuelve arriba, como antes */
    }
  }

  // "¿Compartís tu lectura?": se ofrece sola una vez al abrir un grupo sin
  // compartir. Después se abre desde la lectura o desde Personas.
  const { ask: askShare, sheet: shareSheet } = useShareReading({ isOwner, onShared: loadReading })
  const asked = useRef(false)
  const loaded = !!data
  useEffect(() => {
    if (asked.current || !loaded || !profile || profile.share_reading) return
    if (wasShareReadingAskDismissed(userId)) return
    asked.current = true
    askShare()
  }, [loaded, profile, userId, askShare])

  if (error) {
    return (
      <div className="pt-2">
        <BackLink to="/grupos" label={t('nav.grupos')} />
        <RetryError message={t('groupDetail.loadError')} onRetry={reload} />
      </div>
    )
  }
  if (!data) return <SkeletonDetail variant="group" />

  const { members } = data
  const alone = members.length === 1

  // Mi plan principal es el del grupo Y va en la misma fecha: ya leo con ellos.
  const samePlan = !!group.plan_id && profile?.active_plan_id === group.plan_id
  const amOnGroupPlan = samePlan && profile?.plan_start_date === group.plan_start_date

  // El RPC solo devuelve filas si vos compartís (recíproco). Quienes leyeron son
  // OTRAS personas: si no, un líder solo creería que leyó un miembro.
  const readIds = new Set(reading.filter((r) => r.has_read && r.user_id !== userId).map((r) => r.user_id))
  const readers = members.filter((m) => readIds.has(m.user_id))

  // Las pantallas hijas vuelven acá, y acá se conserva por dónde llegaste.
  const backHere = { to: `/grupos/${id}`, label: group.name, back: state?.from }

  // Optimista PERO honesto (canon): si el guardado falla, se revierte y se avisa.
  // Idempotente en el servidor, igual que en Hoy.
  async function toggleRead() {
    if (savingRead.current || !day) return
    savingRead.current = true
    const next = !day.read
    setDay((d) => ({ ...d, read: next }))
    setReadingError(null)
    try {
      if (next) await markRead(userId, day.planId, day.day)
      else await unmarkRead(userId, day.planId, day.day)
    } catch {
      setDay((d) => ({ ...d, read: !next }))
      setReadingError(t('materialReader.saveError'))
    } finally {
      savingRead.current = false
    }
  }

  // Leer con el grupo: suma la lectura a Hoy sin tocar tu plan, tu racha ni tu
  // progreso. Reversible y de un toque: no pide confirmación.
  async function follow(next) {
    setFollowing(next)
    setReadingError(null)
    try {
      await followGroupPlan(group.id, next)
      reload()
    } catch {
      setFollowing(!next)
      setReadingError(t('groupDetail.followError'))
    }
  }

  async function orar(p) {
    if (
      !user ||
      !online ||
      prayerAction.busyId != null ||
      p.intercessors.some((x) => x.user_id === user.id)
    ) return
    setPrayerAction({ busyId: p.id, errorId: null })
    // Optimista: sumo mi intercesión al pedido → conteo + avatar + botón al
    // instante.
    setPrayers((list) =>
      list.map((x) =>
        x.id === p.id
          ? { ...x, intercessors: [...x.intercessors, { user_id: user.id, display_name: t('common.you') }] }
          : x
      )
    )
    try {
      await addIntercession(p.id, user.id)
    } catch {
      // Revertir: si no quedó guardado, no mostramos "Orando" como si hubiera pasado.
      setPrayers((list) =>
        list.map((x) =>
          x.id === p.id
            ? { ...x, intercessors: x.intercessors.filter((i) => i.user_id !== user.id) }
            : x
        )
      )
      setPrayerAction({ busyId: null, errorId: p.id })
      return
    }
    setPrayerAction({ busyId: null, errorId: null })
  }

  // Deshacer el «Estoy orando»: el mismo gesto que en el detalle del pedido.
  async function dejarDeOrar(p) {
    if (
      !user ||
      !online ||
      prayerAction.busyId != null ||
      !p.intercessors.some((x) => x.user_id === user.id)
    ) return
    setPrayerAction({ busyId: p.id, errorId: null })
    const mine = p.intercessors.find((x) => x.user_id === user.id)
    setPrayers((list) =>
      list.map((x) =>
        x.id === p.id ? { ...x, intercessors: x.intercessors.filter((i) => i.user_id !== user.id) } : x
      )
    )
    try {
      await removeIntercession(p.id, user.id)
    } catch {
      setPrayers((list) =>
        list.map((x) => (x.id === p.id ? { ...x, intercessors: [...x.intercessors, mine] } : x))
      )
      setPrayerAction({ busyId: null, errorId: p.id })
      return
    }
    setPrayerAction({ busyId: null, errorId: null })
  }

  return (
    <div className={`pt-2 ${contentIn}`}>
      <BackLink to="/grupos" label={t('nav.grupos')} />
      {(stale || failed.other) && (
        <PartialLoadNotice
          onRetry={() => {
            reload()
            loadRoom()
          }}
        />
      )}

      <GroupHeader group={group} isOwner={isOwner} membersCount={members.length} linkState={{ from: backHere }} />

      {alone && <GroupInviteCard onInvite={() => setInviteOpen(true)} />}

      {/* Sin lectura (miembro de un grupo sin plan), una sola columna. */}
      <div
        className={
          group.plan_id || isOwner ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-6' : 'lg:max-w-content-wide'
        }
      >
        <div>
          <GroupToday
            day={day}
            hasPlan={!!group.plan_id}
            failed={failed.day}
            onRetry={loadRoom}
            isOwner={isOwner}
            joined={following || amOnGroupPlan}
            following={following && !amOnGroupPlan}
            sharesDay={samePlan && !amOnGroupPlan}
            quiet={alone}
            readers={readers}
            iShare={iShare}
            alone={alone}
            saveError={readingError}
            onToggleRead={toggleRead}
            onFollow={follow}
            onAskShare={askShare}
            onPickPlan={() => setPlanOpen(true)}
            planLinkState={{
              from: backHere,
              // Para que hacerlo tu plan principal arranque en el día del grupo.
              ...(day && !day.finished && !samePlan
                ? { group: { id: group.id, day: day.day, following } }
                : null),
            }}
          />
        </div>

        <div>
          {prayers && (
            <GroupPrayers
              prayers={prayers}
              groupId={id}
              groupName={group.name}
              onAddPrayer={() => setPrayerSheetOpen(true)}
              onPray={orar}
              onUnpray={dejarDeOrar}
              newPrayerId={newPrayerId}
              defaultExpanded={!!resume?.expanded}
              onLeave={(expanded) => rememberPlace({ expanded })}
              prayerAction={prayerAction}
              online={online}
            />
          )}
          <GroupTestimony count={testimonies} groupId={id} />
        </div>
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
