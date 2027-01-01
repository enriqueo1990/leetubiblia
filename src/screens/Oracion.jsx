import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RetryError from '../components/RetryError.jsx'
import HeaderAction from '../components/HeaderAction.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { SunIcon } from '../components/icons.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import PrayerSheet from './PrayerSheet.jsx'
import CategorySheet from './CategorySheet.jsx'
import CategoryListSheet from './CategoryListSheet.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { useResumePlace, useResumeScroll } from '../hooks/useResumePlace.js'
import { getMyPrayers, getGroupPrayers, getMyGroups, getPrayerCategories, getGroupTestimonies } from '../lib/db.js'
import { needsReview } from '../lib/prayerExpiry.js'
import { byCategory } from '../lib/prayerRound.js'
import { groupTone } from '../lib/groupTone.js'
import { readCache, writeCache, cacheEpoch } from '../lib/memCache.js'
import { keepMyTaps, tapClock } from '../lib/prayerTaps.js'
import { useContentIn, withViewTransition } from '../lib/motion.js'

// Oración — una sola lista con todo por lo que se está orando (lo mío y lo de mis
// grupos) y un botón para orar de a uno. Los filtros acotan la lista y también la ronda.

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

function GoldSun() {
  return (
    <span className="tone-gold flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink" aria-hidden="true">
      <SunIcon size={20} />
    </span>
  )
}

// Lo último que el grupo agradeció. Si no hay nada o no cargó, no ocupa lugar.
function GroupThanks({ groupId, userId, from, onLeave }) {
  const { t, locale } = usePreferences()
  const [items, setItems] = useState([])
  useEffect(() => {
    let on = true
    getGroupTestimonies(groupId, userId, { limit: 2 })
      .then((list) => on && setItems(list))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [groupId, userId])
  if (items.length === 0) return null
  return (
    <section className="content-in mt-10">
      <h2 className="day-title">{t('groupDetail.testimonies')}</h2>
      <ul className="divide-y divide-hairline border-b border-hairline">
        {items.map((p) => (
          <li key={p.id}>
            <RoomRow
              to={`/grupos/${groupId}/testimonios`}
              state={{ from }}
              onClick={onLeave}
              lead={<GoldSun />}
              title={p.title}
              sub={`${p.author_name ?? t('common.someone')}, ${fmtDate(p.answered_at, locale, { day: 'numeric', month: 'long' })}`}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Oracion() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const online = useOnlineStatus()
  // El filtro vive en la URL: al volver de un pedido o al recargar, es el mismo.
  const [searchParams, setSearchParams] = useSearchParams()
  const wanted = searchParams.get('ver') ?? 'todos'
  // Lo último que se trajo en esta sesión (memCache): volver a la pestaña pinta la
  // lista al instante y load() la refresca por detrás.
  const [cached] = useState(() => (user ? readCache(`oracion:${user.id}`) : undefined))
  const [mine, setMine] = useState(cached?.mine ?? null)
  const [groupPrayers, setGroupPrayers] = useState(cached?.groupPrayers ?? null)
  const [groups, setGroups] = useState(cached?.groups ?? [])
  const [categories, setCategories] = useState(cached?.categories ?? [])
  const [categoriesReady, setCategoriesReady] = useState(cached?.categoriesReady ?? false)
  const [sheet, setSheet] = useState(null) // { presetGroupId? } | null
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

  // Un grupo del que ya no soy parte vuelve a «Todos».
  const group = groups.find((g) => String(g.id) === wanted) ?? null
  const view = wanted === 'mios' ? 'mios' : group ? String(group.id) : 'todos'
  const [resume, rememberPlace] = useResumePlace(`oracion.${wanted}`)
  const [allAnswered, setAllAnswered] = useState(!!resume?.allAnswered)
  useResumeScroll(resume?.y, ready)
  const filters = useRef(null)
  useEffect(() => {
    const row = filters.current
    const on = row?.querySelector('[aria-pressed=true]')
    if (on) row.scrollTo({ left: on.offsetLeft - row.offsetLeft - 24 })
  }, [view, groups])

  const load = useCallback(async ({ animate = false } = {}) => {
    if (!user) return
    setError(false)
    // Versión de la caché al pedir: si algo se escribe mientras tanto, esta
    // respuesta es vieja y no se guarda (ver memCache.js).
    const since = cacheEpoch()
    const tapsSince = tapClock()
    try {
      const [m, groupList, gr, cats] = await Promise.all([
        getMyPrayers(user.id),
        getGroupPrayers(user.id),
        getMyGroups(user.id),
        getPrayerCategories(user.id),
      ])
      // Lo que oré desde un pedido mientras esta lista venía en camino no se pierde.
      const g = keepMyTaps(groupList, { user_id: user.id }, tapsSince)
      const apply = () => {
        setCategories(cats ?? [])
        setCategoriesReady(cats !== null)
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
      writeCache(
        `oracion:${user.id}`,
        { mine: m, groupPrayers: g, groups: gr, categories: cats ?? [], categoriesReady: cats !== null },
        since
      )
    } catch {
      setError(true)
    }
  }, [user])

  useEffect(() => {
    load()
  }, [load])

  const backHere = { to: view === 'todos' ? '/oracion' : `/oracion?ver=${view}`, label: t('nav.oracion') }
  const leave = () => rememberPlace({ allAnswered })

  const inGroup = (p) => p.visibility === 'shared' && String(p.shared_group_id) === view
  const own = (mine ?? []).map((p) => ({ ...p, mine: true }))
  const shown = (view === 'mios' ? own : [...own, ...(groupPrayers ?? [])]).filter((p) => !group || inGroup(p))
  // Primero los que preguntan cómo siguen; después, lo más nuevo.
  const asks = (p) => Boolean(p.mine && needsReview(p))
  const active = shown
    .filter((p) => p.status === 'active')
    .sort((a, b) => asks(b) - asks(a) || new Date(b.created_at) - new Date(a.created_at))
  const answered = group
    ? []
    : own
        .filter((p) => p.status === 'answered')
        .sort((a, b) => new Date(b.answered_at ?? b.created_at) - new Date(a.answered_at ?? a.created_at))
  const catById = new Map(categories.map((c) => [c.id, c]))
  const sections = view === 'mios' ? byCategory(active, categories) : [{ id: null, name: null, items: active }]

  const groupName = (p) => p.group?.name ?? t('common.grupo')
  function subOf(p, section) {
    if (!p.mine) {
      const name = p.author_name ?? t('common.someone')
      return group ? name : t('oracion.byInGroup', { name, group: groupName(p) })
    }
    if (group) return t('oracion.yours')
    const sharedWith = p.visibility === 'shared' ? t('oracion.seenBy', { group: groupName(p) }) : null
    if (view === 'mios') {
      const cat = catById.get(p.category_id)
      return [cat && cat.id !== section.id ? cat.name : null, sharedWith].filter(Boolean).join('. ') || null
    }
    return sharedWith ? t('oracion.yoursSeenBy', { group: groupName(p) }) : t('oracion.yours')
  }
  const row = (p, section) => (
    <li key={p.id} style={vtIds.has(p.id) ? { viewTransitionName: `prayer-${p.id}` } : undefined}>
      <RoomRow
        to={`/oracion/${p.id}`}
        state={{ from: backHere }}
        onClick={leave}
        title={p.title}
        sub={subOf(p, section)}
        tag={
          asks(p) && (
            <span className="shrink-0 rounded-full bg-accent-tint px-3 py-1.5 text-meta font-semibold text-accent-ink">{t('orar.howIsIt')}</span>
          )
        }
      />
    </li>
  )

  const scope = view === 'mios' ? { kind: 'mine' } : group ? { kind: 'group', id: group.id, name: group.name } : { kind: 'all' }
  const nothing = ready && active.length === 0
  const chips = [
    { key: 'todos', label: t('oracion.filter.all') },
    { key: 'mios', label: t('oracion.tab.mine') },
    ...groups.map((g) => ({ key: String(g.id), label: g.name })),
  ]
  const answeredShown = allAnswered ? answered : answered.slice(0, ANSWERED_PREVIEW)

  return (
    <div className={`pt-2 ${group ? groupTone(group.id) : ''}`}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-screen font-bold tracking-tight text-ink">{t('oracion.title')}</h1>
        <HeaderAction label={t('oracion.newShort')} aria={t('oracion.new')} onClick={() => setSheet({})} disabled={!online} />
      </div>

      {active.length > 0 && (
        <section className="mt-5 rounded-[28px] bg-accent-tint p-5">
          <p className="break-words text-section font-semibold leading-snug text-accent-ink">
            {view === 'mios' ? t('oracion.pray.mine') : group ? t('oracion.pray.group', { group: group.name }) : t('oracion.pray.all')}
          </p>
          <Link to="/orar" state={{ from: backHere.to, scope }} onClick={leave} className="btn btn-primary btn-start mt-3.5 block">
            {view === 'mios' ? t('orar.ctaMine') : group ? t('groupDetail.prayForGroup') : t('orar.cta')}
          </Link>
        </section>
      )}

      {/* Sin grupos no hay nada que filtrar: todo es mío. */}
      {groups.length > 0 && (
        <div ref={filters} role="group" aria-label={t('oracion.filters')} className="scroll-row -mx-6 mt-5 flex gap-2 overflow-x-auto px-6 lg:mx-0 lg:flex-wrap lg:px-0">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={view === c.key}
              onClick={() => setSearchParams(c.key === 'todos' ? {} : { ver: c.key }, { replace: true })}
              className={`h-11 max-w-[15rem] shrink-0 truncate rounded-full border px-4 text-body font-semibold ${
                view === c.key ? 'border-transparent bg-ink text-app' : 'border-control-border text-ink'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {/* Sin red pero con la copia de esta sesión: se muestran los datos y el aviso de
          sin conexión del Layout, en vez de un error que tapa la lista. */}
      {error && (online || !ready) && <RetryError message={t('oracion.loadError')} onRetry={load} />}
      {!ready && !error && (
        <div className="mt-5">
          <SkeletonRows count={4} twoLine rowHeight={69} />
        </div>
      )}

      {ready && (
        <div className={`mt-4 ${listIn}`}>
          {nothing && (
            <section className="mt-6">
              <h2 className="text-detail font-bold leading-tight tracking-tight text-ink">
                {group ? t('groupDetail.wePray') : t('oracion.emptyTitle')}
              </h2>
              <p className="mt-2 text-row leading-snug text-ink-soft">{group ? t('groupDetail.noPrayers') : t('oracion.emptyText')}</p>
              <button
                type="button"
                onClick={() => setSheet(group ? { presetGroupId: group.id } : {})}
                disabled={!online}
                className="btn btn-primary btn-start mt-5"
              >
                {group ? t('groupDetail.shareFirst') : t('oracion.write')}
              </button>
            </section>
          )}
          {active.length > 0 &&
            sections.map((s) => (
              <section key={s.id ?? 'none'} className={view === 'mios' && categories.length > 0 ? 'mt-7 first:mt-5' : ''}>
                {view === 'mios' && categories.length > 0 && (
                  <h2 className="border-b border-hairline pb-2 text-body font-semibold text-ink-soft">{s.name ?? t('category.none')}</h2>
                )}
                <ul className="divide-y divide-hairline border-b border-hairline">{s.items.map((p) => row(p, s))}</ul>
              </section>
            ))}
          {view === 'mios' && categoriesReady && own.length > 0 && (
            <button
              type="button"
              onClick={() => (categories.length > 0 ? setCatList(true) : setCatSheet({}))}
              disabled={categories.length === 0 && !online}
              className="mt-2 inline-flex min-h-11 items-center text-body font-semibold text-accent-ink disabled:opacity-50"
            >
              {t(categories.length > 0 ? 'oracion.sortCategories' : 'oracion.firstCategory')}
            </button>
          )}

          {answered.length > 0 && (
            <section className="mt-10">
              <div className="flex items-center justify-between gap-4">
                <h2 className="day-title">{t('oracion.answeredSection')}</h2>
                {answered.length > ANSWERED_PREVIEW && (
                  <button
                    type="button"
                    onClick={() => setAllAnswered((v) => !v)}
                    aria-expanded={allAnswered}
                    className="min-h-11 text-body font-semibold text-accent-ink"
                  >
                    {allAnswered ? t('oracion.seeFewer') : t('oracion.seeAllAnswered', { count: answered.length })}
                  </button>
                )}
              </div>
              <ul className="divide-y divide-hairline border-b border-hairline">
                {answeredShown.map((p, i) => (
                  <li
                    key={p.id}
                    className={i >= ANSWERED_PREVIEW ? 'content-in' : ''}
                    style={vtIds.has(p.id) ? { viewTransitionName: `prayer-${p.id}` } : undefined}
                  >
                    <RoomRow
                      to={`/oracion/${p.id}`}
                      state={{ from: backHere }}
                      onClick={leave}
                      lead={<GoldSun />}
                      title={p.title}
                      sub={fmtDate(p.answered_at || p.created_at, locale, { day: 'numeric', month: 'long' })}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {group && <GroupThanks key={group.id} groupId={group.id} userId={user.id} from={backHere} onLeave={leave} />}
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
      {sheet && (
        <PrayerSheet
          mode="create"
          groups={groups}
          presetGroupId={sheet.presetGroupId}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null)
            load({ animate: true })
          }}
        />
      )}
    </div>
  )
}
