import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { keepMyTaps, tapBlocked, tapClock, withMyPrayer } from '../lib/prayerTaps.js'
import { useContentIn } from '../lib/motion.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import { useResumePlace, useResumeScroll } from '../hooks/useResumePlace.js'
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

  const userId = user?.id
  const myName = t('common.you')
  const asMe = useMemo(() => ({ user_id: userId, display_name: myName }), [userId, myName])

  // La clave lleva la fecha: la lectura de ayer no se pinta hoy.
  const roomKey = `grupos:room:${user?.id}:${id}:${todayLocalISO()}`
  const [cached] = useState(() => readCache(roomKey))
  const [reading, setReading] = useState(cached?.reading ?? []) // [{ user_id, has_read }]
  const [day, setDay] = useState(cached?.day ?? null) // la lectura de hoy del grupo
  // null = cargando. La copia puede ser de antes de orar en el detalle: se le suma.
  const [prayers, setPrayers] = useState(() =>
    cached?.prayers ? keepMyTaps(cached.prayers, asMe, cached.prayersAt ?? 0) : null
  )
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
  const [prayerErrors, setPrayerErrors] = useState({}) // { [id]: true }: no se guardó mi toque
  // Volver de un pedido al mismo lugar, con «ver el resto» como estaba.
  const [resume, rememberPlace] = useResumePlace(`grupo.${id}`)
  useScrollTopOnEnter(!resume)
  useResumeScroll(resume?.y, settled && !!data)

  const group = data?.group
  const groupId = group?.id
  const planId = group?.plan_id
  const planStart = group?.plan_start_date
  // Una lista de pedidos recién llegada: conserva lo que toqué después de pedirla, y
  // no pisa a otra pedida más tarde (p. ej. la que trae el pedido recién creado).
  const prayersAt = useRef(0)
  const showPrayers = useCallback(
    (list, since) => {
      if (since < prayersAt.current) return
      prayersAt.current = since
      setPrayers(keepMyTaps(list, asMe, since))
    },
    [asMe]
  )
  // La clave con la que ya se cargó todo: recién ahí lo que cambia acá va a la caché.
  const loadedKey = useRef(cached ? roomKey : null)
  // Depende de los valores y no del objeto: revalidar el grupo no repite todo.
  const loadRoom = useCallback(async () => {
    if (!groupId) return
    const since = cacheEpoch()
    const tapsSince = tapClock()
    const [dayRes, readRes, prayRes, testRes] = await Promise.allSettled([
      getGroupReadingDay(groupId, userId, { id: groupId, plan_id: planId, plan_start_date: planStart }),
      getGroupReadingToday(groupId),
      getGroupActivePrayers(groupId),
      countGroupTestimonies(groupId),
    ])
    if (dayRes.status === 'fulfilled') setDay(dayRes.value)
    if (readRes.status === 'fulfilled') setReading(readRes.value)
    if (prayRes.status === 'fulfilled') showPrayers(prayRes.value, tapsSince)
    if (testRes.status === 'fulfilled') setTestimonies(testRes.value)
    const all = [dayRes, readRes, prayRes, testRes]
    setFailed({
      day: dayRes.status === 'rejected',
      other: all.slice(1).some((r) => r.status === 'rejected'),
    })
    if (all.every((r) => r.status === 'fulfilled')) {
      writeCache(
        roomKey,
        {
          day: dayRes.value,
          reading: readRes.value,
          prayers: keepMyTaps(prayRes.value, asMe, tapsSince),
          testimonies: testRes.value,
          prayersAt: tapClock(),
        },
        since
      )
      loadedKey.current = roomKey
    }
    setSettled(true)
  }, [groupId, planId, planStart, userId, roomKey, asMe, showPrayers])

  useEffect(() => {
    loadRoom()
  }, [loadRoom])

  useEffect(() => {
    if (me) setFollowing(!!me.follow_plan)
  }, [me])

  // Lo que cambia acá (orar, marcar leído) también queda en la caché, para no
  // verlo volver atrás un instante al regresar de Personas o de un pedido.
  // `prayersAt`: hasta qué toque llega la copia; al volver se le suman los de después.
  useEffect(() => {
    if (loadedKey.current === roomKey) writeCache(roomKey, { day, reading, prayers, testimonies, prayersAt: tapClock() })
  }, [roomKey, day, reading, prayers, testimonies])

  async function loadPrayers() {
    const since = tapClock()
    try {
      const list = await getGroupActivePrayers(Number(id))
      showPrayers(list, since)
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

  // Orar por un pedido, o deshacerlo: optimista; si no se guarda, vuelve atrás y se
  // avisa. La espera es de cada pedido (tapBlocked): orar por uno y enseguida por
  // otro guarda los dos, y un doble toque no deshace lo que acaba de hacer.
  async function togglePraying(p) {
    if (!user || !online || tapBlocked(userId, p.id)) return
    const praying = !p.intercessors.some((x) => x.user_id === userId)
    const show = (on) => setPrayers((list) => list.map((x) => (x.id === p.id ? withMyPrayer(x, asMe, on) : x)))
    show(praying)
    setPrayerErrors((e) => ({ ...e, [p.id]: false }))
    try {
      await (praying ? addIntercession : removeIntercession)(p.id, userId)
    } catch {
      show(!praying)
      setPrayerErrors((e) => ({ ...e, [p.id]: true }))
    }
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
              onTogglePraying={togglePraying}
              newPrayerId={newPrayerId}
              defaultExpanded={!!resume?.expanded}
              onLeave={(expanded) => rememberPlace({ expanded })}
              prayerErrors={prayerErrors}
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
