import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BRAND_SERIF } from '../lib/brandFont.js'
import { PlusIcon, LockIcon, PeopleIcon, HeartIcon, PencilIcon, RowChevron, ChevronRight } from '../components/icons.jsx'
import Segmented from '../components/Segmented.jsx'
import RetryError from '../components/RetryError.jsx'
import HeaderAction from '../components/HeaderAction.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import PrayerSheet from './PrayerSheet.jsx'
import CategorySheet from './CategorySheet.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { getMyPrayers, getGroupPrayers, getMyGroups, getPrayerCategories } from '../lib/db.js'
import { needsReview, DAILY_PRAYERS } from '../lib/prayerExpiry.js'
import SectionLabel from '../components/SectionLabel.jsx'
import { readCache, writeCache, cacheEpoch } from '../lib/memCache.js'
import { useContentIn, withViewTransition } from '../lib/motion.js'

// Oración (documento maestro §5.4, README pantalla 4).

// Una sola fila para todas las listas de Oración (para volver a orar, activos,
// respondidos y de mis grupos): título y datos a la izquierda; a la derecha,
// las acciones si las hay o la flecha de «abrir».
// Tipografía (revisión 2026-12-07): título 17 px en peso medio (una lista larga
// en negrita es una pared), datos 14 px en gris que bajan de línea antes que
// cortarse, cada dato entero. Solo se marca la excepción: candado si es privado;
// los compartidos no llevan ícono.
function PrayerRow({ p, meta = [], category = null, mark, onClick, dimmed, actions, children, vt = false }) {
  const { t } = usePreferences()
  const count = p.intercessor_count ?? 0
  const bits = meta.filter(Boolean)
  if (p.visibility === 'shared' && count > 0) bits.push(t('oracion.praying', { count }))
  return (
    // Nombre propio solo en la fila que cambia (vt): con View Transitions se
    // desliza de una sección a otra (ver load({ animate })).
    <li className="py-1 pl-4 pr-1.5" style={vt ? { viewTransitionName: `prayer-${p.id}` } : undefined}>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClick} className="flex min-h-[3.5rem] min-w-0 flex-1 items-center gap-2 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span
              className={`line-clamp-2 text-row leading-[1.3] ${dimmed ? 'font-normal text-ink-soft' : 'font-medium text-ink'}`}
            >
              {p.title}
            </span>
            <span className="mt-0.5 block text-meta leading-[1.4] text-ink-soft">
              {/* La única marca en color: el pedido pide que lo vuelvas a mirar. */}
              {mark && (
                <>
                  <span className="whitespace-nowrap font-semibold text-accent-ink">{mark}</span>
                  {bits.length > 0 && ' · '}
                </>
              )}
              {bits.map((b, i) => (
                <Fragment key={i}>
                  {i > 0 && ' · '}
                  <span className="whitespace-nowrap">
                    {/* El candado va pegado al primer dato para que no quede solo en una línea. */}
                    {i === 0 && p.visibility === 'private' && (
                      <LockIcon
                        size={13}
                        className="mr-1 inline-block align-[-2px]"
                        aria-hidden="false"
                        aria-label={t('oracion.visibilityPrivate')}
                      />
                    )}
                    {b}
                  </span>
                </Fragment>
              ))}
              {/* En su renglón: es larga («Iglesia › Familia») y, seguida, dejaba un
                  punto suelto al final de la línea de la fecha. */}
              {category && <span className="block break-words">{category}</span>}
            </span>
          </span>
          {!actions && <RowChevron className="mr-2" />}
        </button>
        {actions}
      </div>
      {children}
    </li>
  )
}

// Respondidos: plegado; al abrirlo se ven los primeros y el resto a pedido.
const ANSWERED_PREVIEW = 8

// Filtro de categoría (las categorías filtran una sola lista, no abren carpetas
// aparte). Borde con --control-border (3:1), el elegido en tinte y no en relleno
// sólido (el único relleno fuerte de la pantalla es «Orar ahora»). El número va
// aparte y el lector de pantalla oye «Familia, 6 pedidos».
function Chip({ on, onClick, children, count, label }) {
  const { t } = usePreferences()
  const aria = label ?? (count != null ? t('category.chipLabel', { name: children, count }) : undefined)
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={aria}
      onClick={onClick}
      className="flex min-h-11 shrink-0 items-center"
    >
      <span
        className={`flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-meta font-medium ring-inset ${
          on ? 'bg-accent-tint text-accent-ink ring-[1.5px] ring-accent-ink' : 'text-ink ring-1 ring-control-border'
        }`}
      >
        {children}
        {count != null && (
          <span aria-hidden="true" className={`font-normal tabular-nums ${on ? '' : 'text-ink-soft'}`}>
            {count}
          </span>
        )}
      </span>
    </button>
  )
}

// Pedidos que cambian de lugar entre dos listas: los que aparecen, los que se
// van y los que cambian de sección o de categoría (activo ↔ respondido). Son los
// únicos que se animan con su propio nombre; el resto queda quieto.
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

export default function Oracion() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const fmtD = (iso) => fmtDate(iso, locale, { day: 'numeric', month: 'short' })
  const SEGMENTS = [
    { key: 'mine', label: t('oracion.tab.mine') },
    { key: 'groups', label: t('oracion.tab.groups') },
  ]
  const [searchParams, setSearchParams] = useSearchParams()
  const [seg, setSeg] = useState(searchParams.get('tab') === 'grupos' ? 'groups' : 'mine')
  // La pestaña vive también en la URL: al volver de un pedido (miga o atrás) o al
  // recargar, la lista aparece en la misma pestaña en la que estabas.
  function changeSeg(key) {
    setSeg(key)
    setSearchParams(key === 'groups' ? { tab: 'grupos' } : {}, { replace: true })
  }
  const backHere = seg === 'groups' ? '/oracion?tab=grupos' : '/oracion'
  // Lo último que se trajo en esta sesión (memCache): volver a la pestaña pinta la
  // lista al instante y load() la refresca por detrás. Crear, editar o borrar
  // invalida la copia en db.js, así nunca se ve un pedido que ya no está.
  const [cached] = useState(() => (user ? readCache(`oracion:${user.id}`) : undefined))
  const [mine, setMine] = useState(cached?.mine ?? null)
  const [groupPrayers, setGroupPrayers] = useState(cached?.groupPrayers ?? null)
  const [groups, setGroups] = useState(cached?.groups ?? [])
  const [sheet, setSheet] = useState(null) // { mode, prayer?, categoryId? } | null
  const [categories, setCategories] = useState(cached?.categories ?? [])
  const [categoriesReady, setCategoriesReady] = useState(cached?.categoriesReady ?? false)
  const [answeredOpen, setAnsweredOpen] = useState(false)
  const [answeredAll, setAnsweredAll] = useState(false)
  const [catSheet, setCatSheet] = useState(null) // { category? } | null
  const [catFilter, setCatFilter] = useState(null) // id de categoría | null = todos
  const [error, setError] = useState(false)
  // Filas que cambiaron en la última recarga animada: solo ellas llevan
  // view-transition-name mientras dura la transición (ver changedPrayerIds).
  const [vtIds, setVtIds] = useState(() => new Set())
  // Lo que hay en pantalla, para compararlo con lo que llega sin depender de
  // `mine` en load (que la volvería a crear en cada cambio).
  const shownRef = useRef({ mine, groupPrayers })
  useEffect(() => {
    shownRef.current = { mine, groupPrayers }
  }, [mine, groupPrayers])
  // Las listas aparecen en lugar del esqueleto; si venían de la caché, quietas.
  const mineIn = useContentIn(mine !== null)
  const groupsIn = useContentIn(groupPrayers !== null)

  // `animate`: después de guardar o borrar desde una hoja, el cambio de lista
  // va adentro de una transición de vista (si el navegador la tiene y no hay
  // movimiento reducido): la fila que cambió de sección se desliza a su lugar
  // nuevo y la borrada se desvanece. En la carga normal, no.
  const load = useCallback(async ({ animate = false } = {}) => {
    if (!user) return
    setError(false)
    // Versión de la caché al pedir: si algo se escribe mientras tanto, esta
    // respuesta es vieja y no se guarda (ver memCache.js).
    const since = cacheEpoch()
    try {
      const [m, g, gr, cats] = await Promise.all([
        getMyPrayers(user.id),
        getGroupPrayers(user.id),
        getMyGroups(user.id),
        getPrayerCategories(user.id),
      ])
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
        {
          mine: m,
          groupPrayers: g,
          groups: gr,
          categories: cats ?? [],
          categoriesReady: cats !== null,
        },
        since
      )
    } catch {
      setError(true)
    }
  }, [user])

  useEffect(() => {
    load()
  }, [load])

  function closeSheet(reload) {
    setSheet(null)
    if (reload) load({ animate: true })
  }

  // Todos los pedidos propios abren el mismo detalle (privados y compartidos):
  // un solo modelo mental. Editar vive en el detalle.
  const openPrayer = (p, extra = {}) =>
    navigate(`/oracion/${p.id}`, {
      state: { from: { to: backHere, label: t('nav.oracion') }, ...extra },
    })

  // "Míos": activos primero (los que piden volver a mirarlos, arriba y con la
  // marca); los respondidos, plegados abajo. La revisión en sí vive en «Orar ahora».
  const allActive = mine?.filter((p) => p.status === 'active') ?? []
  const again = new Set(allActive.filter((p) => needsReview(p)).map((p) => p.id))
  const myActive = [...allActive.filter((p) => again.has(p.id)), ...allActive.filter((p) => !again.has(p.id))]
  const myAnswered = mine?.filter((p) => p.status === 'answered') ?? []

  // Categorías (dos niveles) como filtro. Un pedido cuya categoría ya no
  // existe cuenta como sin categoría. Elegir una madre incluye a sus hijas.
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]))
  const catOf = (p) => (catById[p.category_id] ? p.category_id : null)
  const topCats = categories.filter((c) => c.parent_id == null)
  const filterCat = catFilter != null ? catById[catFilter] : null
  const inCat = (p, id) => {
    const c = catOf(p)
    return c === id || (c != null && catById[c].parent_id === id)
  }
  const matches = (p) => !filterCat || inCat(p, filterCat.id)
  const countIn = (id) => allActive.filter((p) => inCat(p, id)).length
  // Ruta de la categoría para los datos de la fila («Iglesia › Fernández»); se omite
  // cuando el filtro ya es exactamente esa categoría.
  const catPath = (p) => {
    const c = catById[catOf(p)]
    if (!c || c.id === filterCat?.id) return null
    const parent = c.parent_id ? catById[c.parent_id] : null
    return parent && parent.id !== filterCat?.id ? `${parent.name} › ${c.name}` : c.name
  }
  // Segunda fila: las hijas de la madre elegida (o hermanas de la hija elegida).
  const filterParent = filterCat ? (filterCat.parent_id ? catById[filterCat.parent_id] : filterCat) : null
  const filterChildren = filterParent ? categories.filter((c) => c.parent_id === filterParent.id) : []

  const activeShown = myActive.filter(matches)
  const answeredShown = myAnswered.filter(matches)

  // "De mis grupos": agrupados por nombre de grupo.
  const byGroup = {}
  for (const p of groupPrayers ?? []) {
    const name = p.group?.name ?? t('common.grupo')
    ;(byGroup[name] ??= []).push(p)
  }

  // Pedidos activos para recorrer en "Orar ahora" (míos + de mis grupos).
  const activeToPray = allActive.length + (groupPrayers?.length ?? 0)
  // Lo que dice la tarjeta: cuántos hay en el mazo de hoy (los míos primero, como
  // la ronda) y cuántos preguntan cómo siguen.
  const forToday = Math.min(DAILY_PRAYERS, allActive.length || (groupPrayers?.length ?? 0))
  const asking = Math.min(again.size, forToday)

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between">
        <h1 className="text-screen font-bold tracking-tight text-ink">{t('oracion.title')}</h1>
        <HeaderAction label={t('oracion.new')} onClick={() => setSheet({ mode: 'create' })} disabled={!online} />
      </div>

      {/* Orar ahora: el flujo principal de esta pantalla, y la única acción fuerte.
          Una tarjeta calma en el tinte del acento (no un botón más entre botones),
          con el título en la serif de la marca: para que Oración no se vuelva un
          inbox. */}
      {activeToPray > 0 && (
        <Link
          to="/orar"
          className="card mt-4 flex items-center justify-between gap-4 px-5 py-4 transition-transform active:scale-[0.99] bg-accent-tint"
          style={{ boxShadow: 'none' }}
        >
          <span className="min-w-0">
            <span className="block text-detail font-medium leading-tight text-ink" style={{ fontFamily: BRAND_SERIF }}>
              {t('orar.cta')}
            </span>
            <span className="mt-1 block text-meta text-ink-soft">{t('orar.ctaToday', { count: forToday })}
              {asking > 0 && ` · ${t('orar.ctaAsking', { count: asking })}`}</span>
          </span>
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-on-accent bg-accent-action"
          >
            <HeartIcon size={22} />
          </span>
        </Link>
      )}

      <Segmented label={t('oracion.title')} className="mt-4" options={SEGMENTS} value={seg} onChange={changeSeg} />

      {/* Sin red pero con la copia de esta sesión: se muestran los datos y el
          aviso de sin conexión del Layout, en vez de un error que tapa la lista. */}
      {error && (online || mine === null) && <RetryError message={t('oracion.loadError')} onRetry={load} />}

      {/* Míos */}
      {seg === 'mine' && (
        <div className={`${topCats.length > 0 ? 'mt-2.5' : 'mt-4'} ${mineIn}`}>
          {/* Filtros de categoría: solo si hay alguna, en una sola fila. Al elegir
              una madre, la misma fila pasa a «‹ Todos · madre · sus hijas · ✎». */}
          {topCats.length > 0 && (
            <div className="scroll-row mb-3 items-center gap-2">
              {!filterParent ? (
                <>
                  <Chip on onClick={() => setCatFilter(null)} count={allActive.length}>
                    {t('category.all')}
                  </Chip>
                  {topCats.map((c) => (
                    <Chip key={c.id} on={false} onClick={() => setCatFilter(c.id)} count={countIn(c.id)}>
                      {c.name}
                    </Chip>
                  ))}
                  <Chip on={false} onClick={() => online && setCatSheet({})} label={t('category.new')}>
                    <PlusIcon size={16} />
                  </Chip>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setCatFilter(null)}
                    className="flex min-h-11 shrink-0 items-center gap-0.5 pr-1 text-body font-medium text-accent-ink"
                  >
                    <span aria-hidden="true">‹</span> {t('category.all')}
                  </button>
                  <Chip
                    on={filterCat.id === filterParent.id}
                    onClick={() => setCatFilter(filterParent.id)}
                    count={countIn(filterParent.id)}
                  >
                    {filterParent.name}
                  </Chip>
                  {filterChildren.map((c) => (
                    <Chip
                      key={c.id}
                      on={filterCat.id === c.id}
                      onClick={() => setCatFilter(filterCat.id === c.id ? filterParent.id : c.id)}
                      count={countIn(c.id)}
                    >
                      {c.name}
                    </Chip>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCatSheet({ category: filterCat })}
                    aria-label={t('category.editNamed', { name: filterCat.name })}
                    title={t('category.edit')}
                    className="flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft"
                  >
                    <PencilIcon size={16} />
                  </button>
                </>
              )}
            </div>
          )}
          {mine === null && !error && <SkeletonRows count={4} twoLine rowHeight={69} />}
          {mine?.length === 0 && (
            <EmptyState
              icon={<HeartIcon size={32} />}
              text={t('oracion.empty.mine')}
            >
              {/* Si ya se ve la tarjeta «Orar ahora» (hay pedidos de grupo), no se suma un segundo relleno. */}
              <button
                type="button"
                onClick={() => setSheet({ mode: 'create' })}
                disabled={!online}
                className={`btn ${activeToPray > 0 ? 'btn-secondary' : 'btn-primary'} inline-block px-8`}
              >
                {t('oracion.new')}
              </button>
            </EmptyState>
          )}
          {filterCat && activeShown.length === 0 && answeredShown.length === 0 && (
            <p className="px-1 py-6 text-center text-body text-ink-soft">{t('category.emptyHere')}</p>
          )}
          {activeShown.length > 0 && (
            <ul className="card divide-y divide-hairline">
              {activeShown.map((p) => (
                <PrayerRow
                  key={p.id}
                  p={p}
                  meta={[fmtD(p.created_at)]}
                  category={catPath(p)}
                  mark={again.has(p.id) ? t('oracion.lookAgain') : null}
                  onClick={() => openPrayer(p)}
                  vt={vtIds.has(p.id)}
                />
              ))}
            </ul>
          )}
          {/* Ordenar en categorías: discreto, debajo de la lista, solo si ya hay pedidos. */}
          {categoriesReady && topCats.length === 0 && mine?.length > 0 && (
            <button
              type="button"
              onClick={() => setCatSheet({})}
              disabled={!online}
              className="-ml-1 mt-2 flex min-h-11 items-center px-1 text-body font-semibold disabled:opacity-50 text-accent-ink"
            >
              + {t('category.new')}
            </button>
          )}
          {/* Respondidos: plegado, para que la lista sea de lo que se sigue orando. */}
          {answeredShown.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setAnsweredOpen((v) => !v)}
                aria-expanded={answeredOpen}
                className="card mt-4 flex min-h-[3.5rem] w-full items-center justify-between pl-4 pr-3.5 text-left"
              >
                <span className="text-row font-medium text-ink">
                  {t('oracion.answeredSection')}{' '}
                  <span className="font-normal tabular-nums text-ink-soft">{answeredShown.length}</span>
                </span>
                <ChevronRight
                  size={18}
                  aria-hidden="true"
                  className="text-ink-soft transition-transform duration-base ease-standard"
                  style={{ transform: answeredOpen ? 'rotate(-90deg)' : 'rotate(90deg)' }}
                />
              </button>
              {answeredOpen && (
                <ul className="card content-in mt-2 divide-y divide-hairline">
                  {(answeredAll ? answeredShown : answeredShown.slice(0, ANSWERED_PREVIEW)).map((p) => (
                    <PrayerRow
                      key={p.id}
                      p={p}
                      dimmed
                      meta={[fmtD(p.answered_at || p.created_at)]}
                      category={catPath(p)}
                      onClick={() => openPrayer(p)}
                      vt={vtIds.has(p.id)}
                    />
                  ))}
                  {!answeredAll && answeredShown.length > ANSWERED_PREVIEW && (
                    <li>
                      <button
                        type="button"
                        onClick={() => setAnsweredAll(true)}
                        className="flex min-h-11 w-full items-center justify-center text-meta font-semibold text-accent-ink"
                      >
                        {t('oracion.answeredAll', { count: answeredShown.length })}
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {/* De mis grupos */}
      {seg === 'groups' && (
        <div className={`mt-4 ${groupsIn}`}>
          {groupPrayers === null && !error && <SkeletonRows count={4} twoLine rowHeight={69} />}
          {groupPrayers?.length === 0 &&
            (groups.length === 0 ? (
              <EmptyState
                icon={<PeopleIcon size={32} />}
                text={t('oracion.empty.groups')}
              >
                <Link to="/grupos" className="btn btn-primary inline-block px-8">
                  {t('oracion.goToGroups')}
                </Link>
              </EmptyState>
            ) : (
              <EmptyState icon={<PeopleIcon size={32} />} text={t('oracion.empty.noShared')}>
                <button
                  type="button"
                  onClick={() => setSheet({ mode: 'create', shared: true })}
                  disabled={!online}
                  className="btn btn-secondary inline-block px-8"
                >
                  {t('oracion.shareRequest')}
                </button>
              </EmptyState>
            ))}
          {Object.entries(byGroup).map(([name, items]) => {
            const active = items.filter((p) => p.status === 'active')
            const answered = items.filter((p) => p.status === 'answered')
            return (
              <div key={name} className="mb-6">
                <SectionLabel>{name}</SectionLabel>
                <ul className="card divide-y divide-hairline">
                  {[...active, ...answered].map((p) => (
                    <PrayerRow
                      key={p.id}
                      p={p}
                      dimmed={p.status === 'answered'}
                      meta={[fmtD(p.created_at), p.author_name ?? t('common.someone')]}
                      onClick={() => navigate(`/oracion/${p.id}`, { state: { from: { to: backHere, label: t('nav.oracion') } } })}
                      vt={vtIds.has(p.id)}
                    />
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}

      {catSheet && (
        <CategorySheet
          category={catSheet.category}
          categories={categories}
          onClose={() => setCatSheet(null)}
          onSaved={() => {
            // Si se borró la categoría filtrada, volver a «Todos».
            setCatSheet(null)
            setCatFilter(null)
            load({ animate: true })
          }}
        />
      )}

      {sheet && (
        <PrayerSheet
          mode={sheet.mode}
          prayer={sheet.prayer}
          groups={groups}
          presetShared={Boolean(sheet.shared)}
          presetCategoryId={sheet.mode === 'create' ? catFilter : null}
          onClose={() => closeSheet(false)}
          onSaved={() => closeSheet(true)}
        />
      )}
    </div>
  )
}
