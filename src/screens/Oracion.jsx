import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import RetryError from '../components/RetryError.jsx'
import HeaderAction from '../components/HeaderAction.jsx'
import RoomRow from '../components/RoomRow.jsx'
import GoldSun from '../components/GoldSun.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { CheckIcon } from '../components/icons.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import PrayerSheet from './PrayerSheet.jsx'
import CategorySheet from './CategorySheet.jsx'
import CategoryListSheet from './CategoryListSheet.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { useResumePlace, useResumeScroll } from '../hooks/useResumePlace.js'
import { datePrayers, getLastPrayed, getMyPrayers, getGroupPrayers, getMyGroups, getPrayerCategories, withPrayedNow } from '../lib/db.js'
import { prayedToday } from '../lib/groupPrayerList.js'
import { byCategory } from '../lib/prayerRound.js'
import { readCache, writeCache, cacheEpoch } from '../lib/memCache.js'
import { keepMyTaps, tapClock } from '../lib/prayerTaps.js'
import { useContentIn, withViewTransition } from '../lib/motion.js'

// Oración — por quién orás, en una sola página: un botón para orar de a uno, tus pedidos,
// los de tus grupos (con la cara de quien lo pidió) y los que tuvieron respuesta. Por los
// que ya oraste hoy llevan su ✓. Sin filtros ni plazos.

// Las respuestas: primero las últimas; el resto, a pedido.
const ANSWERED_PREVIEW = 3

// Pedidos que cambian de lugar entre dos listas: los únicos que se animan con su propio
// nombre; el resto queda quieto.
function changedPrayerIds(before, after) {
  const prev = new Map(before.map((p) => [p.id, p]))
  const next = new Map(after.map((p) => [p.id, p]))
  const ids = new Set()
  for (const [id, p] of next) {
    const old = prev.get(id)
    if (!old || old.status !== p.status || old.category_id !== p.category_id) ids.add(id)
  }
  for (const id of prev.keys()) if (!next.has(id)) ids.add(id)
  return ids
}

const LIST = 'divide-y divide-hairline border-b border-hairline'
const newest = (at) => (a, b) => new Date(at(b)) - new Date(at(a))

export default function Oracion() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const online = useOnlineStatus()
  // Lo último que se trajo en esta sesión (memCache): volver a la pestaña pinta la
  // lista al instante y load() la refresca por detrás.
  const [cached] = useState(() => (user ? readCache(`oracion:${user.id}`) : undefined))
  const [mine, setMine] = useState(cached?.mine ?? null)
  const [groupPrayers, setGroupPrayers] = useState(cached?.groupPrayers ?? null)
  const [groups, setGroups] = useState(cached?.groups ?? [])
  // Solo para quien ya las usaba: ordenan «Tus pedidos». A nadie más se le ofrecen.
  const [categories, setCategories] = useState(cached?.categories ?? [])
  const [writing, setWriting] = useState(false)
  const [catList, setCatList] = useState(false)
  const [catSheet, setCatSheet] = useState(null) // { category? } | null
  const [error, setError] = useState(false)
  // Filas que cambiaron en la última recarga animada: solo ellas llevan
  // view-transition-name mientras dura la transición.
  const [vtIds, setVtIds] = useState(() => new Set())
  const shownRef = useRef({ mine, groupPrayers })
  useEffect(() => {
    shownRef.current = { mine, groupPrayers }
  }, [mine, groupPrayers])
  const ready = mine !== null && groupPrayers !== null
  const listIn = useContentIn(ready)
  const [resume, rememberPlace] = useResumePlace('oracion')
  const [allAnswered, setAllAnswered] = useState(!!resume?.allAnswered)
  useResumeScroll(resume?.y, ready)

  const load = useCallback(async ({ animate = false } = {}) => {
    if (!user) return
    setError(false)
    // Versión de la caché al pedir: si algo se escribe mientras tanto, esta
    // respuesta es vieja y no se guarda (ver memCache.js).
    const since = cacheEpoch()
    const tapsSince = tapClock()
    try {
      const [mineList, groupList, gr, cats, prayed] = await Promise.all([
        getMyPrayers(user.id),
        getGroupPrayers(user.id),
        getMyGroups(user.id),
        getPrayerCategories(user.id),
        getLastPrayed(user.id),
      ])
      const m = datePrayers(mineList, prayed)
      // Lo que oré desde un pedido mientras esta lista venía en camino no se pierde.
      const g = keepMyTaps(datePrayers(groupList, prayed), { user_id: user.id }, tapsSince)
      const apply = () => {
        setCategories(cats ?? [])
        setMine(m)
        setGroupPrayers(g)
        setGroups(gr)
      }
      const changed = animate
        ? changedPrayerIds([...(shownRef.current.mine ?? []), ...(shownRef.current.groupPrayers ?? [])], [...m, ...g])
        : null
      if (changed?.size) {
        withViewTransition(apply, {
          before: () => setVtIds(changed),
          after: () => setVtIds(new Set()),
        })
      } else apply()
      writeCache(`oracion:${user.id}`, { mine: m, groupPrayers: g, groups: gr, categories: cats ?? [] }, since)
    } catch {
      setError(true)
    }
  }, [user])

  useEffect(() => {
    load()
  }, [load])

  const from = { to: '/oracion', label: t('nav.oracion') }
  const leave = () => rememberPlace({ allAnswered })
  const yours = withPrayedNow(mine ?? []).filter((p) => p.status === 'active').sort(newest((p) => p.created_at))
  const theirs = withPrayedNow(groupPrayers ?? []).sort(newest((p) => p.created_at))
  const answered = (mine ?? []).filter((p) => p.status === 'answered').sort(newest((p) => p.answered_at ?? p.created_at))
  const answeredShown = allAnswered ? answered : answered.slice(0, ANSWERED_PREVIEW)
  const total = yours.length + theirs.length
  const doneToday = [...yours, ...theirs].filter((p) => prayedToday(p)).length
  const nothing = ready && total === 0
  const sorted = categories.length > 0

  const prayedMark = (
    <span className="shrink-0 text-accent-ink">
      <CheckIcon size={19} strokeWidth={2.4} />
      <span className="sr-only">{t('prayerDetail.prayedToday')}</span>
    </span>
  )
  const row = (p, props, hidden = false) => (
    <li
      key={p.id}
      className={hidden ? 'content-in' : ''}
      style={vtIds.has(p.id) ? { viewTransitionName: `prayer-${p.id}` } : undefined}
    >
      <RoomRow to={`/oracion/${p.id}`} state={{ from }} onClick={leave} title={p.title} tag={prayedToday(p) && prayedMark} {...props} />
    </li>
  )
  // Quién lo ve se dice solo si lo ve alguien más.
  const yourRow = (p) => row(p, { sub: p.visibility === 'shared' ? t('oracion.seenBy', { group: p.group?.name ?? t('common.grupo') }) : null })
  const theirRow = (p) => {
    const name = p.author_name ?? t('common.someone')
    return row(p, { lead: <UserAvatar name={name} url={p.author_avatar} size={40} />, sub: groups.length > 1 ? t('oracion.byInGroup', { name, group: p.group?.name ?? t('common.grupo') }) : name })
  }

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-screen font-bold tracking-tight text-ink">{t('oracion.title')}</h1>
        <HeaderAction label={t('oracion.newShort')} aria={t('oracion.new')} onClick={() => setWriting(true)} disabled={!online} />
      </div>

      {/* Sin red pero con la copia de esta sesión: se muestran los datos y el aviso de
          sin conexión del Layout, en vez de un error que tapa la lista. */}
      {error && (online || !ready) && <RetryError message={t('oracion.loadError')} onRetry={load} />}
      {!ready && !error && (
        <div className="mt-5">
          <SkeletonRows count={4} twoLine rowHeight={69} />
        </div>
      )}

      {ready && (
        <div className={`${listIn} ${theirs.length + answered.length > 0 ? 'desk min-[1240px]:mt-4' : 'desk-solo'}`}>
          <div>
          {nothing ? (
            <section className="mt-8">
              <h2 className="text-detail font-bold leading-tight tracking-tight text-ink">{t('oracion.emptyTitle')}</h2>
              <p className="mt-2 text-row leading-snug text-ink-soft">{t('oracion.emptyText')}</p>
              <button type="button" onClick={() => setWriting(true)} disabled={!online} className="btn btn-primary btn-start mt-5 block">
                {t('oracion.write')}
              </button>
            </section>
          ) : (
            <section className="mt-5">
              {doneToday === total && (
                <p className="mb-4 flex items-center gap-3 text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-ink">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-action text-on-accent" aria-hidden="true">
                    <CheckIcon size={19} strokeWidth={2.6} />
                  </span>
                  {t('oracion.prayedForAll')}
                </p>
              )}
              <Link to="/orar" state={{ from: '/oracion' }} onClick={leave} className={`btn btn-start block ${doneToday === total ? 'btn-tint' : 'btn-primary'}`}>
                {t(doneToday === total ? 'oracion.prayAgain' : doneToday > 0 ? 'orar.more' : 'orar.cta')}
              </Link>
              {doneToday < total && (
                <p className="mt-2 text-body leading-snug text-ink-soft">
                  {doneToday > 0 ? t('oracion.prayedSome', { count: doneToday }) : t('oracion.oneByOne', { count: total })}
                </p>
              )}
            </section>
          )}

          {yours.length > 0 && (
            <section className="mt-9">
              <h2 className="day-title">{t('oracion.yoursTitle')}</h2>
              {sorted ? (
                <>
                  {byCategory(yours, categories).map((s) => (
                    <div key={s.id ?? 'none'} className="mt-4 first:mt-0">
                      <h3 className="border-b border-hairline pb-2 pt-1 text-body font-semibold text-ink-soft">{s.name ?? t('category.none')}</h3>
                      <ul className={LIST}>{s.items.map(yourRow)}</ul>
                    </div>
                  ))}
                  <button type="button" onClick={() => setCatList(true)} className="mt-2 inline-flex min-h-11 items-center text-body font-semibold text-accent-ink">
                    {t('oracion.sortCategories')}
                  </button>
                </>
              ) : (
                <ul className={LIST}>{yours.map(yourRow)}</ul>
              )}
            </section>
          )}

          </div>

          <div>
          {theirs.length > 0 && (
            <section className="mt-9">
              <h2 className="day-title">{t(groups.length > 1 ? 'oracion.groupsTitle' : 'oracion.groupTitle')}</h2>
              <ul className={LIST}>{theirs.map(theirRow)}</ul>
            </section>
          )}

          {answered.length > 0 && (
            <section className="mt-9">
              <h2 className="day-title">{t('oracion.answeredSection')}</h2>
              <ul className={LIST}>
                {answeredShown.map((p, i) =>
                  row(p, { lead: <GoldSun />, sub: fmtDate(p.answered_at || p.created_at, locale, { day: 'numeric', month: 'long' }) }, i >= ANSWERED_PREVIEW)
                )}
              </ul>
              {answered.length > ANSWERED_PREVIEW && (
                <button
                  type="button"
                  onClick={() => setAllAnswered((v) => !v)}
                  aria-expanded={allAnswered}
                  className="inline-flex min-h-11 items-center text-body font-semibold text-accent-ink"
                >
                  {allAnswered ? t('oracion.seeFewer') : t('oracion.seeAllAnswered', { count: answered.length })}
                </button>
              )}
            </section>
          )}
          </div>
        </div>
      )}

      {catList && (
        <CategoryListSheet
          categories={categories}
          online={online}
          onEdit={(category) => {
            setCatList(false)
            setCatSheet({ category })
          }}
          onNew={() => {
            setCatList(false)
            setCatSheet({})
          }}
          onClose={() => setCatList(false)}
        />
      )}
      {catSheet && (
        <CategorySheet
          category={catSheet.category}
          categories={categories}
          onClose={() => setCatSheet(null)}
          onSaved={() => {
            setCatSheet(null)
            load({ animate: true })
          }}
        />
      )}
      {writing && (
        <PrayerSheet
          mode="create"
          groups={groups}
          onClose={() => setWriting(false)}
          onSaved={() => {
            setWriting(false)
            load({ animate: true })
          }}
        />
      )}
    </div>
  )
}
