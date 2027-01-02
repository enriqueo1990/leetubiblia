import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import RetryError from '../components/RetryError.jsx'
import HeaderAction from '../components/HeaderAction.jsx'
import Avatars from '../components/Avatars.jsx'
import { BookIcon, HeartIcon, LockIcon } from '../components/icons.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { ROWS } from '../components/rowStyles.js'
import { SkeletonCards } from '../components/Skeleton.jsx'
import { passageSummary } from '../lib/passageGroups.js'
import { groupTone } from '../lib/groupTone.js'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { getMyGroups, getGroupReadingDay, getGroupReadTodayNames, getGroupsNews } from '../lib/db.js'
import { nameList } from '../lib/nameList.js'
import { readCache, writeCache, cacheEpoch } from '../lib/memCache.js'
import { loadGroupReadings } from '../lib/offlineReadings.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { useContentIn } from '../lib/motion.js'
import AddGroup from './groupDetail/AddGroup.jsx'
import GroupRoom from './groupDetail/GroupRoom.jsx'

// Grupos: tu gente, para leer lo mismo cada día y orar unos por otros. Con un solo grupo
// (casi todos) la pestaña ES su sala; con varios, se elige; sin ninguno, se explica qué es.

// Un grupo, en su color: quiénes son, qué leen hoy, quiénes ya leyeron y si pidieron oración.
function GroupBlock({ group, news }) {
  const { t, locale } = usePreferences()
  const day = news?.day
  const readers = news?.readers ?? []
  const lines = [
    day?.refs?.length > 0 && t(day.read ? 'grupos.youRead' : 'grupos.readingToday', { passage: passageSummary(day.refs, locale) }),
    readers.length > 0 &&
      t(day?.read ? 'grupos.alsoRead' : day?.refs?.length > 0 ? 'grupos.alreadyReadShort' : 'grupos.alreadyRead', {
        names: nameList(readers.map((n) => n.trim().split(/\s+/)[0]), locale, (n) => t('grupos.moreNames', { count: n })),
        count: readers.length,
      }),
    news?.prayers > 0 && t('grupos.newPrayers', { count: news.prayers }),
  ].filter(Boolean)
  // Sin lectura ni pedidos nuevos, al menos quiénes son: la tarjeta vacía parecía rota.
  if (news && !lines.length) lines.push(t('groupDetail.peopleCount', { count: group.member_count }))
  return (
    <Link
      to={`/grupos/${group.id}`}
      state={{ from: { to: '/grupos', label: t('nav.grupos') } }}
      className={`${groupTone(group.id)} row-main block rounded-[22px] bg-accent-tint px-[18px] py-3 text-accent-ink`}
    >
      <div className="flex items-start justify-between gap-3">
        {/* El nombre distingue un grupo de otro: entero, aunque sea largo. */}
        <h2 className="line-clamp-4 min-w-0 break-words text-section font-bold leading-[1.15] tracking-[-0.02em]">{group.name}</h2>
        <div className="-my-0.5 shrink-0">
          <Avatars people={group.faces} count={group.member_count} size={28} solid surface="var(--accent-tint)" />
        </div>
      </div>
      {/* Las frases seguidas, no una por renglón: así entran cinco o seis grupos sin deslizar. */}
      {lines.length > 0 && <p className="mt-1 text-body leading-snug">{lines.join(' ')}</p>}
    </Link>
  )
}

const POINTS = [
  [BookIcon, 'grupos.what.read'],
  [HeartIcon, 'grupos.what.pray'],
  [LockIcon, 'grupos.what.private'],
]

export default function Grupos() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnlineStatus()
  // Copia de esta sesión (memCache): la lista aparece al instante y load() la
  // refresca. Crear, unirse o salir de un grupo la invalida en db.js.
  const [groups, setGroups] = useState(() => (user ? readCache(`grupos:${user.id}`) ?? null : null))
  const [news, setNews] = useState(() => (user ? readCache(`grupos:news:${user.id}`) ?? null : null))
  // La lista aparece en lugar del esqueleto; si venía de la caché, quieta.
  const groupsIn = useContentIn(groups !== null)
  const [error, setError] = useState(false)
  // Quien llegó desde /lideres aterriza con la hoja de crear grupo abierta
  // (components/LeaderIntentRedirect.jsx). La marca se borra del historial para que
  // recargar o volver atrás no la reabra.
  const openCreate = location.state?.createGroup === true
  const [adding, setAdding] = useState(openCreate ? 'create' : null)
  useEffect(() => {
    if (openCreate) navigate(location.pathname, { replace: true, state: null })
  }, [openCreate, navigate, location.pathname])

  const load = useCallback(async () => {
    if (!user) return
    setError(false)
    const since = cacheEpoch() // ver memCache.js: una respuesta vieja no se guarda
    try {
      const gs = await getMyGroups(user.id, { faces: true })
      writeCache(`grupos:${user.id}`, gs, since)
      // Con uno solo se ve su sala, que trae lo suyo.
      if (gs.length > 1) {
        const pending = Promise.all([
          getGroupsNews(user.id, gs.map((g) => g.id)),
          Promise.all(gs.map((g) => getGroupReadingDay(g.id, user.id, g).catch(() => null))),
          getGroupReadTodayNames(gs.map((g) => g.id)).catch(() => ({})),
        ])
          .then(([n, days, readers]) => {
            gs.forEach((g, i) => Object.assign(n[g.id], { day: days[i], readers: readers[g.id] }))
            setNews(n)
            writeCache(`grupos:news:${user.id}`, n, since)
          })
          .catch(() => {})
        // Un instante de espera para que lista y novedades lleguen juntas y las
        // tarjetas no crezcan bajo el dedo; si tardan, la lista no las espera.
        await Promise.race([pending, new Promise((done) => setTimeout(done, 400))])
      }
      setGroups(gs)
    } catch {
      setError(true)
    }
  }, [user])

  // También al volver la señal.
  useEffect(() => {
    load()
  }, [load, online])

  // App recién abierta sin señal: los grupos cuya lectura quedó guardada en el teléfono.
  const [saved, setSaved] = useState(null)
  const needsSaved = groups === null && !online
  useEffect(() => {
    if (!needsSaved || !user) return
    let on = true
    loadGroupReadings(user.id)
      .then((list) => on && setSaved(list))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [needsSaved, user])
  const offlineGroups = needsSaved && saved?.length > 0 ? saved : null

  const restart = () => {
    setGroups(null)
    load()
  }
  const addGroup = <AddGroup view={adding} setView={setAdding} onFirst={groups?.length ? undefined : restart} />

  if (groups?.length === 1) {
    return (
      <>
        <GroupRoom key={groups[0].id} id={String(groups[0].id)} only />
        {addGroup}
      </>
    )
  }

  if (offlineGroups?.length === 1) return <GroupRoom id={String(offlineGroups[0].groupId)} only />

  return (
    <div className="pt-2">
      {/* Acción primaria en el header, como en Oración: el contenido empieza bajo el título. */}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="text-screen font-bold tracking-tight text-ink">{t('nav.grupos')}</h1>
        {groups?.length > 1 && <HeaderAction label={t('grupos.addGroup')} onClick={() => setAdding('menu')} disabled={!online} />}
      </div>

      {/* Sin red pero con copia: datos + el aviso sin conexión del Layout. */}
      {error && !offlineGroups && (online || groups === null) && <RetryError message={t('grupos.loadError')} onRetry={load} />}
      {offlineGroups && (
        <div className={`mt-5 ${ROWS}`}>
          {offlineGroups.map((g) => (
            <RoomRow key={g.groupId} to={`/grupos/${g.groupId}`} title={g.groupName} sub={passageSummary(g.refs, locale)} />
          ))}
        </div>
      )}
      {groups === null && !error && !offlineGroups && (
        <div className="mt-5"><SkeletonCards count={3} /></div>
      )}

      {groups?.length === 0 && !error && (
        <div className="mt-8 lg:max-w-[572px]">
          <h2 className="text-[2.5rem] font-bold leading-[1.05] tracking-[-0.03em] text-ink">{t('grupos.emptyTitle')}</h2>
          <ul className="mt-6 space-y-4">
            {POINTS.map(([Icon, key]) => (
              <li key={key} className="flex items-center gap-3.5 text-row leading-snug text-ink">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink" aria-hidden="true">
                  <Icon size={20} />
                </span>
                {t(key)}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setAdding('join')} disabled={!online} className="btn btn-primary mt-8">
            {t('grupos.joinTitle')}
          </button>
          <button type="button" onClick={() => setAdding('create')} disabled={!online} className="btn btn-tint mt-2.5 disabled:opacity-50">
            {t('grupos.createTitle')}
          </button>
        </div>
      )}

      {groups?.length > 1 && (
        <ul className={`mt-4 grid gap-2.5 min-[1240px]:grid-cols-2 ${groupsIn}`}>
          {groups.map((g) => (
            <li key={g.id}>
              <GroupBlock group={g} news={news?.[g.id]} />
            </li>
          ))}
        </ul>
      )}
      {addGroup}
    </div>
  )
}
