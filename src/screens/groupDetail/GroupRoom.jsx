import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import BackLink from '../../components/BackLink.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import RetryError from '../../components/RetryError.jsx'
import { SkeletonDetail } from '../../components/Skeleton.jsx'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import {
  getGroupActivePrayers,
  getGroupReadingDay,
  getGroupReadingCounts,
  getGroupTestimonies,
  followGroupPlan,
  leaveGroup,
  removeMember,
  todayLocalISO,
} from '../../lib/db.js'
import { cacheEpoch, readCache, writeCache } from '../../lib/memCache.js'
import { groupTone } from '../../lib/groupTone.js'
import { passageSummary } from '../../lib/passageGroups.js'
import { loadGroupReadings, saveDayRead, withPendingRead } from '../../lib/offlineReadings.js'
import { isOnline } from '../../lib/offline.js'
import { usePlanDayRefs } from '../../hooks/usePlanDayRefs.js'
import { useContentIn } from '../../lib/motion.js'
import { useGroupDetail } from '../../hooks/useGroupDetail.js'
import { useResumePlace, useResumeScroll } from '../../hooks/useResumePlace.js'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import PrayerSheet from '../PrayerSheet.jsx'
import GroupHeader from './GroupHeader.jsx'
import GroupInviteCard from './GroupInviteCard.jsx'
import GroupInviteSheet from './GroupInviteSheet.jsx'
import GroupPeople from './GroupPeople.jsx'
import GroupPlanPicker from './GroupPlanPicker.jsx'
import GroupPrayers from './GroupPrayers.jsx'
import GroupThanks from './GroupThanks.jsx'
import GroupToday from './GroupToday.jsx'
import PartialLoadNotice from './PartialLoadNotice.jsx'
import PersonSheet from './PersonSheet.jsx'
import { useShareReading } from './useShareReading.jsx'

// Sin señal: la lectura del grupo que quedó guardada en el teléfono.
const savedReading = async (userId, groupId) => (await loadGroupReadings(userId)).find((r) => r.groupId === Number(groupId)) ?? null

// La sala: todo el grupo en una página. Qué leemos hoy, por quién oramos, qué agradecemos y
// quiénes somos. Solo los datos del grupo (nombre, plan, código) están aparte, en
// /administrar, para quien lidera.
//
// `only`: es el único grupo y se ve en la misma pestaña Grupos: sin nada a lo que volver, y
// con «Sumar otro grupo» al final (`onAddGroup`). `onLeft`: al salir, la pestaña se rearma.
export default function GroupRoom({ id, only = false, onAddGroup, onLeft }) {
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
  const [testimonies, setTestimonies] = useState(cached?.testimonies ?? [])
  const [failed, setFailed] = useState({ day: false, other: false })
  const [settled, setSettled] = useState(!!cached) // llegó todo lo del grupo

  const [following, setFollowing] = useState(!!me?.follow_plan)
  const [readingError, setReadingError] = useState(null)
  const [justRead, setJustRead] = useState(false) // recién marcado: el ✓ se dibuja
  const savingRead = useRef(false)
  const [prayerSheetOpen, setPrayerSheetOpen] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [person, setPerson] = useState(null) // a quién se está acompañando (solo quien lidera)
  const [confirm, setConfirm] = useState(null) // { member } para quitar, {} para salir
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [confirmError, setConfirmError] = useState(null)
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
      isOnline()
        ? getGroupReadingDay(groupId, userId, { id: groupId, plan_id: planId, plan_start_date: planStart }).then((d) => withPendingRead(userId, d))
        : savedReading(userId, groupId),
      getGroupReadingCounts([groupId]).then((counts) => counts[groupId] ?? 0),
      fetchPrayers(groupId),
      getGroupTestimonies(groupId, userId, { limit: 30 }),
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

  // Sin el grupo a mano (app recién abierta sin señal): al menos su lectura, para leer y marcar.
  const [savedName, setSavedName] = useState(null)
  const needsSaved = !data && (error || !online)
  useEffect(() => {
    if (!needsSaved || !userId) return
    let on = true
    savedReading(userId, id)
      .then((reading) => {
        if (!on || !reading) return
        setDay((d) => d ?? reading)
        setSavedName(reading.groupName)
      })
      .catch(() => {})
    return () => {
      on = false
    }
  }, [needsSaved, userId, id])

  // Volvió la señal: el resto de la sala.
  useEffect(() => {
    if (online && savedName && !data) reload()
  }, [online, savedName, data, reload])

  // Lo que espera mañana, para decirlo al marcar.
  const nextDay = day && !day.finished && day.day < day.totalDays ? day.day + 1 : null
  const tomorrowRefs = usePlanDayRefs(userId, planId, nextDay, `group${id}`)

  useEffect(() => {
    if (me) setFollowing(!!me.follow_plan)
  }, [me])

  // Lo que cambia acá también queda en la caché, para no verlo volver atrás un instante
  // al regresar de un pedido.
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

  // «¿Compartís que leíste?» se abre desde la lectura o desde una persona, nunca sola.
  const { ask: askShare, sheet: shareSheet } = useShareReading({ isOwner, onShared: loadReading })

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

  if (!data && savedName && day) {
    return (
      <div className={`${groupTone(id)} pt-2`}>
        {!only && <BackLink to="/grupos" label={t('nav.grupos')} />}
        <h1 className="mt-2 break-words text-screen font-bold tracking-tight text-ink">{savedName}</h1>
        <div className="mt-6">
          <GroupToday
            day={day}
            inToday={null}
            alone
            justRead={justRead}
            tomorrow={null}
            saveError={readingError}
            onToggleRead={toggleRead}
            planLinkState={{ from: { to: `/grupos/${id}`, label: savedName } }}
          />
          {day.read && !online && <p className="mt-2 text-body text-ink-soft">{t('common.savedHere')}</p>}
        </div>
      </div>
    )
  }
  if (error) {
    return (
      <div className="pt-2">
        {!only && <BackLink to="/grupos" label={t('nav.grupos')} />}
        <RetryError message={t('groupDetail.loadError')} onRetry={reload} />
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

  // Ver la lectura del grupo también en Hoy: no toca tu plan, tu racha ni tu progreso.
  // Reversible y de un toque: no pide confirmación.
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
    navigate('/orar', { state: { from: backHere.to, back: state?.from, scope: { kind: 'group', id: group.id } } })

  async function runConfirm() {
    setConfirmBusy(true)
    setConfirmError(null)
    try {
      if (confirm.member) {
        await removeMember(group.id, confirm.member.user_id)
        await reload()
        setConfirm(null)
      } else {
        await leaveGroup(group.id, userId)
        if (onLeft) onLeft()
        else navigate('/grupos', { replace: true })
        return
      }
    } catch {
      // El diálogo queda abierto con el error, para reintentar.
      setConfirmError(t('common.saveError'))
    }
    setConfirmBusy(false)
  }

  return (
    <div className={`${groupTone(id)} ${contentIn}`}>
      <GroupHeader
        group={group}
        isOwner={isOwner}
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
            inToday={amOnGroupPlan ? null : following}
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
          <GroupThanks items={testimonies} backHere={backHere} onLeave={() => rememberPlace({ expanded: false })} />
          {/* En un grupo de una sola persona ya está arriba la tarjeta para invitar. */}
          {!alone && (
            <GroupPeople
              members={members}
              me={userId}
              isOwner={isOwner}
              onPerson={setPerson}
              onInvite={() => setInviteOpen(true)}
            />
          )}
          {/* Quien lidera no «sale»: si el grupo ya no hace falta, lo elimina en Administrar. */}
          {(!isOwner || onAddGroup) && (
            <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-hairline pt-3">
              {onAddGroup && (
                <button type="button" onClick={onAddGroup} className="min-h-11 text-body font-semibold text-accent-ink">
                  {t('groupDetail.addAnother')}
                </button>
              )}
              {!isOwner && (
                <button type="button" onClick={() => setConfirm({})} className="min-h-11 text-body font-semibold text-danger">
                  {t('groupDetail.leaveGroup')}
                </button>
              )}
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
      {person && (
        <PersonSheet
          group={group}
          person={person}
          onShare={() => {
            setPerson(null)
            askShare()
          }}
          onKick={() => {
            setPerson(null)
            setConfirm({ member: person })
          }}
          onClose={() => setPerson(null)}
        />
      )}
      {confirm && (
        <ConfirmDialog
          title={
            confirm.member
              ? t('groupDetail.kickTitle', { name: confirm.member.display_name ?? t('groupDetail.thisPerson') })
              : t('groupDetail.leaveTitle', { name: group.name })
          }
          message={t(confirm.member ? 'groupDetail.kickMsg' : 'groupDetail.leaveMsg')}
          confirmLabel={t(confirm.member ? 'groupDetail.kick' : 'groupDetail.leave')}
          danger
          busy={confirmBusy}
          error={confirmError}
          onConfirm={runConfirm}
          onCancel={() => {
            setConfirm(null)
            setConfirmError(null)
          }}
        />
      )}
    </div>
  )
}
