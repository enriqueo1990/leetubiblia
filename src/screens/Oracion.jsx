import { Fragment, useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BRAND_SERIF } from '../lib/brandFont.js'
import { PlusIcon, LockIcon, PeopleIcon, HeartIcon, PencilIcon, RowChevron } from '../components/icons.jsx'
import Segmented from '../components/Segmented.jsx'
import RetryError from '../components/RetryError.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { SkeletonCards } from '../components/Skeleton.jsx'
import PrayerSheet from './PrayerSheet.jsx'
import CategorySheet from './CategorySheet.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { getMyPrayers, getGroupPrayers, getMyGroups, getPrayersToReview, markPrayerReviewed, getPrayerCategories } from '../lib/db.js'
import SectionLabel from '../components/SectionLabel.jsx'

// Oración (documento maestro §5.4, README pantalla 4).

// Una sola fila para todas las listas de Oración (para volver a orar, activos,
// respondidos y de mis grupos): título y datos a la izquierda; a la derecha,
// las acciones si las hay o la flecha de «abrir».
// Tipografía (revisión 2026-12-07): título 17 px en peso medio (una lista larga
// en negrita es una pared), datos 14 px en gris que bajan de línea antes que
// cortarse, cada dato entero. Solo se marca la excepción: candado si es privado;
// los compartidos no llevan ícono.
function PrayerRow({ p, meta = [], onClick, dimmed, actions, children }) {
  const { t } = usePreferences()
  const count = p.intercessor_count ?? 0
  const bits = meta.filter(Boolean)
  if (p.visibility === 'shared' && count > 0) bits.push(t('oracion.praying', { count }))
  return (
    <li className="py-1 pl-4 pr-1.5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClick} className="flex min-h-[3.5rem] min-w-0 flex-1 items-center gap-2 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span
              className={`line-clamp-2 text-[1.0625rem] leading-[1.3] ${dimmed ? 'font-normal text-ink-soft' : 'font-medium text-ink'}`}
            >
              {p.title}
            </span>
            <span className="mt-0.5 block text-[0.875rem] leading-[1.4] text-ink-soft">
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

const REVIEW_PREVIEW = 3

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
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[0.875rem] font-medium"
        style={
          on
            ? { backgroundColor: 'var(--accent-tint)', color: 'var(--accent-ink)', boxShadow: 'inset 0 0 0 1.5px var(--accent-ink)' }
            : { boxShadow: 'inset 0 0 0 1px var(--control-border)', color: 'var(--text-primary)' }
        }
      >
        {children}
        {count != null && (
          <span aria-hidden="true" style={{ color: on ? 'var(--accent-ink)' : 'var(--text-soft)', fontWeight: 400 }}>
            {count}
          </span>
        )}
      </span>
    </button>
  )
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
  const [mine, setMine] = useState(null)
  const [toReview, setToReview] = useState([])
  const [groupPrayers, setGroupPrayers] = useState(null)
  const [groups, setGroups] = useState([])
  const [sheet, setSheet] = useState(null) // { mode, prayer?, categoryId? } | null
  const [categories, setCategories] = useState([])
  const [categoriesReady, setCategoriesReady] = useState(false)
  const [showAllReview, setShowAllReview] = useState(false)
  const [catSheet, setCatSheet] = useState(null) // { category? } | null
  const [catFilter, setCatFilter] = useState(null) // id de categoría | null = todos
  const [error, setError] = useState(false)
  const [reviewAction, setReviewAction] = useState({ busyId: null, errorId: null })

  const load = useCallback(async () => {
    if (!user) return
    setError(false)
    try {
      const [m, g, gr, rev, cats] = await Promise.all([
        getMyPrayers(user.id),
        getGroupPrayers(user.id),
        getMyGroups(user.id),
        getPrayersToReview(user.id),
        getPrayerCategories(user.id),
      ])
      setCategories(cats ?? [])
      setCategoriesReady(cats !== null)
      setMine(m)
      setGroupPrayers(g)
      setGroups(gr)
      setToReview(rev)
    } catch {
      setError(true)
    }
  }, [user])

  useEffect(() => {
    load()
  }, [load])

  function closeSheet(reload) {
    setSheet(null)
    if (reload) load()
  }

  // Por qué volvió el pedido a «Para volver a orar»: se cumplió la duración
  // elegida (día/semana/mes) o pasó un mes sin revisarlo (mismo criterio que
  // getPrayersToReview).
  // Sin tono de deuda: no «32 días sin revisar», sino cuánto hace que lo orás.
  function reviewReason(p) {
    const expired = p.expires_at && new Date(p.expires_at).getTime() < Date.now()
    if (expired && ['day', 'week', 'month'].includes(p.duration_type)) {
      return t(`oracion.reviewReason.${p.duration_type}`)
    }
    const dias = daysSince(p.created_at)
    if (dias >= 60) return t('oracion.reviewReason.sinceMonths', { count: Math.floor(dias / 30) })
    if (dias >= 28) return t('oracion.reviewReason.sinceMonth')
    return t('oracion.reviewReason.sinceDays', { count: dias })
  }

  function daysSince(iso) {
    return Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24))
  }

  async function sigueIgual(p) {
    if (!online || reviewAction.busyId != null) return
    setReviewAction({ busyId: p.id, errorId: null })
    // Optimista: saco el pedido de la lista de revisión al instante.
    setToReview((prev) => prev.filter((x) => x.id !== p.id))
    try {
      await markPrayerReviewed(p.id)
      setReviewAction({ busyId: null, errorId: null })
    } catch {
      setToReview((prev) => [...prev, p]) // revertir si falla
      setReviewAction({ busyId: null, errorId: p.id })
    }
  }

  // Todos los pedidos propios abren el mismo detalle (privados y compartidos):
  // un solo modelo mental. Editar vive en el detalle.
  const openPrayer = (p, extra = {}) =>
    navigate(`/oracion/${p.id}`, {
      state: { from: { to: backHere, label: t('nav.oracion') }, ...extra },
    })

  // "Míos": activos primero, luego respondidos atenuados. Los que ya están en
  // "Para volver a orar" no se repiten abajo.
  const reviewIds = new Set(toReview.map((p) => p.id))
  const allActive = mine?.filter((p) => p.status === 'active') ?? []
  const myActive = allActive.filter((p) => !reviewIds.has(p.id))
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

  const reviewShown = toReview.filter(matches)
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

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between">
        <h1 className="text-[1.875rem] font-bold tracking-tight text-ink">{t('oracion.title')}</h1>
        <button
          type="button"
          aria-label={t('oracion.new')}
          onClick={() => setSheet({ mode: 'create' })}
          disabled={!online}
          className="flex h-[44px] items-center justify-center gap-1 rounded-full px-3 lg:px-4"
          style={{ color: 'var(--accent-ink)', minWidth: 44, opacity: online ? 1 : 0.45 }}
        >
          <PlusIcon size={20} />
          <span className="hidden text-[0.9375rem] font-semibold lg:inline">{t('oracion.new')}</span>
        </button>
      </div>

      {/* Orar ahora: el flujo principal de esta pantalla, y la única acción fuerte.
          Una tarjeta calma en el tinte del acento (no un botón más entre botones),
          con el título en la serif de la marca: para que Oración no se vuelva un
          inbox. */}
      {activeToPray > 0 && (
        <Link
          to="/orar"
          className="card mt-5 flex items-center justify-between gap-4 p-5 transition-transform active:scale-[0.99]"
          style={{ backgroundColor: 'var(--accent-tint)', boxShadow: 'none' }}
        >
          <span className="min-w-0">
            <span className="block text-[1.5rem] font-medium leading-tight text-ink" style={{ fontFamily: BRAND_SERIF }}>
              {t('orar.cta')}
            </span>
            <span className="mt-1 block text-[0.875rem] text-ink-soft">{t('orar.ctaOneByOne', { count: activeToPray })}</span>
          </span>
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-on-accent"
            style={{ backgroundColor: 'var(--accent-action)' }}
          >
            <HeartIcon size={22} />
          </span>
        </Link>
      )}

      <Segmented label={t('oracion.title')} className="mt-5" options={SEGMENTS} value={seg} onChange={changeSeg} />

      {error && <RetryError message={t('oracion.loadError')} onRetry={load} />}

      {/* Míos */}
      {seg === 'mine' && (
        <div className="mt-4">
          {/* Filtros de categoría: solo si hay alguna, en una sola fila. Al elegir
              una madre, la misma fila pasa a «‹ Todos · madre · sus hijas · ✎». */}
          {topCats.length > 0 && (
            <div
              className="-mx-1 mb-4 flex items-center gap-2 overflow-x-auto px-1"
              style={{ scrollbarWidth: 'none' }}
            >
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
                    className="flex min-h-11 shrink-0 items-center gap-0.5 pr-1 text-[0.9375rem] font-medium"
                    style={{ color: 'var(--accent-ink)' }}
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
          {/* Pedidos propios que conviene volver a sostener o actualizar. */}
          {reviewShown.length > 0 && (
            <div className="mb-6">
              <SectionLabel className="mb-1">{t('oracion.toReview')}</SectionLabel>
              <p className="mb-2.5 px-1 text-[0.875rem] leading-snug text-ink-soft">{t('oracion.toReviewHelp')}</p>
              {/* Tocar el pedido abre el detalle para contar cómo sigue; «Seguir
                  orando» es la acción rápida, como botón de texto (sin lápiz: en la
                  app el lápiz es «editar»). Con muchos, se muestran 3 y el resto a pedido. */}
              <ul className="card divide-y divide-hairline">
                {(showAllReview ? reviewShown : reviewShown.slice(0, REVIEW_PREVIEW)).map((p) => {
                  const busy = reviewAction.busyId === p.id
                  return (
                    <PrayerRow
                      key={p.id}
                      p={p}
                      meta={[reviewReason(p), catPath(p)]}
                      onClick={() => openPrayer(p, { openUpdate: p.status === 'active' })}
                      actions={
                        <button
                          type="button"
                          onClick={() => sigueIgual(p)}
                          disabled={!online || busy}
                          aria-label={`${t('oracion.stillSame')}: ${p.title}`}
                          className="flex min-h-11 shrink-0 items-center whitespace-nowrap px-2 text-[0.9375rem] font-semibold disabled:opacity-50"
                          style={{ color: 'var(--accent-ink)' }}
                        >
                          {busy ? '…' : t('oracion.stillSame')}
                        </button>
                      }
                    >
                      {reviewAction.errorId === p.id && (
                        <p className="pb-1 text-[0.8125rem]" role="alert" style={{ color: 'var(--danger)' }}>
                          {t('oracion.reviewSaveError')}{' '}
                          <button
                            type="button"
                            onClick={() => sigueIgual(p)}
                            className="inline-flex min-h-11 items-center px-1 font-semibold underline underline-offset-2"
                          >
                            {t('common.retry')}
                          </button>
                        </p>
                      )}
                    </PrayerRow>
                  )
                })}
                {reviewShown.length > REVIEW_PREVIEW && (
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowAllReview((v) => !v)}
                      aria-expanded={showAllReview}
                      className="flex min-h-11 w-full items-center justify-center text-[0.875rem] font-semibold"
                      style={{ color: 'var(--accent-ink)' }}
                    >
                      {showAllReview
                        ? t('oracion.toReviewLess')
                        : t('oracion.toReviewMore', { count: reviewShown.length - REVIEW_PREVIEW })}
                    </button>
                  </li>
                )}
              </ul>
            </div>
          )}

          {mine === null && !error && <SkeletonCards count={3} />}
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
          {filterCat && reviewShown.length === 0 && activeShown.length === 0 && answeredShown.length === 0 && (
            <p className="px-1 py-6 text-center text-[0.9375rem] text-ink-soft">{t('category.emptyHere')}</p>
          )}
          {activeShown.length > 0 && reviewShown.length > 0 && (
            <SectionLabel>{t('oracion.activeSection')}</SectionLabel>
          )}
          {activeShown.length > 0 && (
            <ul className="card divide-y divide-hairline">
              {activeShown.map((p) => (
                <PrayerRow
                  key={p.id}
                  p={p}
                  meta={[fmtD(p.created_at), catPath(p)]}
                  onClick={() => openPrayer(p)}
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
              className="-ml-1 mt-2 flex min-h-11 items-center px-1 text-[0.9375rem] font-semibold disabled:opacity-50"
              style={{ color: 'var(--accent-ink)' }}
            >
              + {t('category.new')}
            </button>
          )}
          {answeredShown.length > 0 && (
            <>
              <SectionLabel className="mt-6">{t('oracion.answeredSection')}</SectionLabel>
              <ul className="card divide-y divide-hairline">
                {answeredShown.map((p) => (
                  <PrayerRow
                    key={p.id}
                    p={p}
                    dimmed
                    meta={[fmtD(p.answered_at || p.created_at), catPath(p)]}
                    onClick={() => openPrayer(p)}
                  />
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {/* De mis grupos */}
      {seg === 'groups' && (
        <div className="mt-4">
          {groupPrayers === null && !error && <SkeletonCards count={3} />}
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
              <EmptyState text={t('oracion.empty.noShared')} />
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
            load()
          }}
        />
      )}

      {sheet && (
        <PrayerSheet
          mode={sheet.mode}
          prayer={sheet.prayer}
          groups={groups}
          presetCategoryId={sheet.mode === 'create' ? catFilter : null}
          onClose={() => closeSheet(false)}
          onSaved={() => closeSheet(true)}
        />
      )}
    </div>
  )
}
