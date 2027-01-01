import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import RetryError from '../components/RetryError.jsx'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import {
  getGroupActivePrayers,
  getGroupReadingDay,
  getGroupReadingCounts,
  getGroupTestimonies,
  followGroupPlan,
  todayLocalISO,
} from '../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../lib/memCache.js'
import { wasShareReadingAskDismissed } from '../lib/shareReadingAsk.js'
import { groupTone } from '../lib/groupTone.js'
import { passageSummary } from '../lib/passageGroups.js'
import { saveDayRead, withPendingRead } from '../lib/offlineReadings.js'
import { usePlanDayRefs } from '../hooks/usePlanDayRefs.js'
import { useContentIn } from '../lib/motion.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import { useResumePlace, useResumeScroll } from '../hooks/useResumePlace.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import PrayerSheet from './PrayerSheet.jsx'
import GroupAccompany from './groupDetail/GroupAccompany.jsx'
import GroupHeader from './groupDetail/GroupHeader.jsx'
import GroupInviteCard from './groupDetail/GroupInviteCard.jsx'
import GroupInviteSheet from './groupDetail/GroupInviteSheet.jsx'
import GroupPlanPicker from './groupDetail/GroupPlanPicker.jsx'
import GroupPrayers from './groupDetail/GroupPrayers.jsx'
import GroupTestimony from './groupDetail/GroupTestimony.jsx'
import GroupToday from './groupDetail/GroupToday.jsx'
import PartialLoadNotice from './groupDetail/PartialLoadNotice.jsx'
import { useShareReading } from './groupDetail/useShareReading.jsx'

// La sala del grupo responde dos preguntas: qué leemos hoy y por quién oramos. Quien
// lidera ve además, acá mismo, a quién acompañar. Las personas viven en /personas y los
// datos del grupo en /administrar.
export default function GroupDetail() {
  const { id } = useParams()
  const { state } = useLocation()
  const { user, profile } = useAuth()
  const { t, locale } = usePreferences()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const iShare = !!profile?.share_reading
  const { data, me, isOwner, error, stale, reload } = useGroupDetail(id)
  // El grupo aparece en lugar de su esqueleto; con caché, sin fundido.
  const contentIn = useContentIn(!!data)

  const userId = user?.id

  // La clave lleva la fecha: la lectura de ayer no se pinta hoy.
  const roomKey = `grupos:room:${user?.id}:${id}:${todayLocalISO()}`
  const [cached] = useState(() => readCache(roomKey))
  const [others, setOthers] = useState(cached?.others ?? 0) // cuántas otras personas leyeron lo de hoy
  const [day, setDay] = useState(cached?.day ?? null) // la lectura de hoy del grupo
  const [prayers, setPrayers] = useState(cached?.prayers ?? null) // null = cargando
  const [testimonies, setTestimonies] = useState(cached?.testimonies ?? []) // los últimos
  const [failed, setFailed] = useState({ day: false, other: false })
  const [settled, setSettled] = useState(!!cached) // llegó todo lo del grupo

  const [following, setFollowing] = useState(!!me?.follow_plan)
  const [readingError, setReadingError] = useState(null)
  const [justRead, setJustRead] = useState(false) // recién marcado: el ✓ se dibuja
  const savingRead = useRef(false)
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
    const list = await getGroupActivePrayers(gid)
    if (run === prayersRun.current) setPrayers(list)
    return list
  }, [])
  // La clave con la que ya se cargó todo: recién ahí lo que cambia acá va a la caché.
  const loadedKey = useRef(cached ? roomKey : null)
  // Depende de los valores y no del objeto: revalidar el grupo no repite todo.
  const loadRoom = useCallback(async () => {
    if (!groupId) return
    const since = cacheEpoch()
    const [dayRes, readRes, prayRes, testRes] = await Promise.allSettled([
      getGroupReadingDay(groupId, userId, { id: groupId, plan_id: planId, plan_start_date: planStart }).then((d) => withPendingRead(userId, d)),
      getGroupReadingCounts([groupId]).then((counts) => counts[groupId] ?? 0),
      fetchPrayers(groupId),
      getGroupTestimonies(groupId, userId, { limit: 10 }),
    ])
    if (dayRes.status === 'fulfilled') setDay(dayRes.value)
    if (readRes.status === 'fulfilled') setOthers(readRes.value)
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
          others: readRes.value,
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

  // Lo que espera mañana, para decirlo al marcar.
  const nextDay = day && !day.finished && day.day < day.totalDays ? day.day + 1 : null
  const tomorrowRefs = usePlanDayRefs(userId, planId, nextDay, `group${id}`)

  useEffect(() => {
    if (me) setFollowing(!!me.follow_plan)
  }, [me])

  // Lo que cambia acá también queda en la caché, para no verlo volver atrás un instante
  // al regresar de Personas o de un pedido.
  useEffect(() => {
    if (loadedKey.current === roomKey) writeCache(roomKey, { day, others, prayers, testimonies })
  }, [roomKey, day, others, prayers, testimonies])

  async function loadPrayers() {
    try {
      return await fetchPrayers(Number(id))
    } catch {
      setFailed((f) => ({ ...f, other: true }))
      return null
    }
  }

  async function loadReading() {
    try {
      setOthers((await getGroupReadingCounts([Number(id)]))[Number(id)] ?? 0)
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

  // El RPC solo devuelve filas si vos compartís (recíproco). Cuántas OTRAS personas
  // leyeron: cuántas, nunca quiénes.

  // Las pantallas hijas vuelven acá, y acá se conserva por dónde llegaste.
  const backHere = { to: `/grupos/${id}`, label: group.name, back: state?.from }

  // Optimista PERO honesto (canon): si el guardado falla, se revierte y se avisa.
  // Idempotente en el servidor, igual que en Hoy.
  async function toggleRead() {
    if (savingRead.current || !day) return
    savingRead.current = true
    const next = !day.read
    setDay((d) => ({ ...d, read: next }))
    setJustRead(next)
    setReadingError(null)
    try {
      await saveDayRead(userId, day.planId, day.day, next, day.planStartDate)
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

  const pray = () =>
    navigate('/orar', { state: { from: `/grupos/${id}`, scope: { kind: 'group', id: group.id, name: group.name } } })

  return (
    <div className={`${groupTone(id)} ${contentIn}`}>
      <GroupHeader
        group={group}
        isOwner={isOwner}
        members={members}
        onInvite={() => setInviteOpen(true)}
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

      {/* En escritorio, la lectura a la izquierda y las personas a la derecha. */}
      <div className="mt-6 space-y-9 lg:grid lg:grid-cols-2 lg:items-start lg:gap-12 lg:space-y-0">
        <div className="space-y-9">
          {alone && <GroupInviteCard onInvite={() => setInviteOpen(true)} />}
          <GroupToday
            day={day}
            hasPlan={!!group.plan_id}
            failed={failed.day}
            onRetry={loadRoom}
            isOwner={isOwner}
            ownerName={members.find((m) => m.role === 'owner')?.display_name}
            joined={following || amOnGroupPlan}
            sharesDay={samePlan && !amOnGroupPlan}
            others={others}
            justRead={justRead}
            tomorrow={tomorrowRefs ? passageSummary(tomorrowRefs, locale) : null}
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

        <div className="space-y-9">
          {prayers && (
            <GroupPrayers
              prayers={prayers}
              backHere={backHere}
              onAddPrayer={() => setPrayerSheetOpen(true)}
              onPray={pray}
              newPrayerId={newPrayerId}
              defaultExpanded={!!resume?.expanded}
              onLeave={(expanded) => rememberPlace({ expanded })}
              online={online}
            />
          )}
          <GroupTestimony last={testimonies[0]} groupId={id} backHere={backHere} />
          {isOwner && settled && (
            <GroupAccompany
              members={members}
              prayers={prayers ?? []}
              testimonies={testimonies}
              groupId={id}
              backHere={backHere}
            />
          )}
          {/* Callado, al final: seguir o dejar la lectura del grupo es de cada quien. */}
          {following && !amOnGroupPlan && day && !day.finished && (
            <div>
              <button type="button" onClick={() => follow(false)} className="min-h-11 text-body font-semibold text-ink-soft">
                {t('groupDetail.unfollowPlan')}
              </button>
            </div>
          )}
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
