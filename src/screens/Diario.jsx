import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtWeekdayDayMonth, fmtDate, fmtISODate, capitalize } from '../i18n/dates.js'
import {
  getReflectionJournal,
  upsertReflection,
  deleteReflection,
  localDateISO,
  todayLocalISO,
} from '../lib/db.js'
import { passageLine } from '../lib/passageLine.js'
import { mergePage, nextPage } from '../lib/loadMore.js'
import { BRAND_SERIF } from '../lib/brandFont.js'
import { planName } from '../lib/planLabels.js'
import { SkeletonCards } from '../components/Skeleton.jsx'
import RetryError from '../components/RetryError.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ReflectionSheet from '../components/ReflectionSheet.jsx'
import { PencilIcon } from '../components/icons.jsx'
import SectionLabel from '../components/SectionLabel.jsx'

// "Mi camino" — diario de reflexiones del usuario (Feature 1). Se renderiza dentro
// de Progreso (segmento "Mi camino"). Un diario: por mes, las palabras en la serif
// y debajo los pasajes que se leyeron. Las notas de hoy se editan/borran; las
// pasadas quedan selladas (solo lectura). Cross-plan, más recientes primero.
const PAGE = 30

export default function Diario() {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  // "sáb, 27 jun" — la metadata arranca cada línea en mayúscula.
  const fmtDay = (iso) => capitalize(fmtWeekdayDayMonth(iso, locale))
  const [entries, setEntries] = useState(null) // null = cargando
  const [error, setError] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [more, setMore] = useState(null) // null | 'loading' | 'error' (Cargar más)
  // Cada carga desde cero invalida la página que venía en camino, y una sola
  // página por vez: el doble toque pedía dos veces lo mismo.
  const run = useRef(0)
  const paging = useRef(false)
  const [sheet, setSheet] = useState(null) // entrada en edición/lectura | null

  const load = useCallback(async () => {
    if (!user) return
    const mine = ++run.current
    paging.current = false
    setMore(null)
    setError(false)
    try {
      const rows = await getReflectionJournal(user.id, { limit: PAGE })
      if (mine !== run.current) return
      setEntries(rows)
      setHasMore(rows.length === PAGE)
    } catch {
      if (mine === run.current) setError(true)
    }
  }, [user])

  useEffect(() => {
    load()
  }, [load])

  async function loadMore() {
    if (!user || !entries?.length || paging.current) return
    const mine = run.current
    paging.current = true
    setMore('loading')
    try {
      const page = nextPage(entries, 'created_at', PAGE)
      const rows = await getReflectionJournal(user.id, page)
      if (mine !== run.current) return
      setEntries((prev) => mergePage(prev, rows, page.limit).list)
      setHasMore(mergePage(entries, rows, page.limit).hasMore)
      setMore(null)
    } catch {
      // Lo ya cargado queda; el aviso con «Reintentar» va donde estaba el botón.
      if (mine === run.current) setMore('error')
    } finally {
      if (mine === run.current) paging.current = false
    }
  }

  const today = todayLocalISO()
  const isEditable = (e) => localDateISO(e.created_at) === today

  if (entries === null && !error) {
    return (
      <div className="mt-5 lg:max-w-content">
        <SkeletonCards count={3} />
      </div>
    )
  }

  if (error) {
    return <RetryError message={t('diario.loadError')} onRetry={load} />
  }

  if (entries.length === 0) {
    return (
      <EmptyState
        icon="✦"
        title={t('diario.empty.title')}
        text={t('diario.empty.text')}
      >
        <Link to="/" className="btn btn-secondary mx-auto block max-w-xs">
          {t('diario.empty.cta')}
        </Link>
      </EmptyState>
    )
  }

  // Un grupo por mes, en el orden en que vienen (lo último primero).
  const months = []
  for (const e of entries) {
    const key = localDateISO(e.created_at).slice(0, 7)
    if (months[months.length - 1]?.key !== key) months.push({ key, items: [] })
    months[months.length - 1].items.push(e)
  }
  const monthLabel = (key) =>
    fmtISODate(`${key}-01`, locale, { month: 'long', ...(key.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) })

  return (
    // En escritorio Progreso es ancha (grilla); las notas se leen en renglones de ~600 px.
    <div className="mt-6 lg:max-w-content">
      {months.map((m) => (
        <section key={m.key} className="mb-7">
          <SectionLabel>{monthLabel(m.key)}</SectionLabel>
          <ul className="card divide-y divide-hairline">
            {m.items.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setSheet(e)} className="w-full px-4 py-4 text-left">
                  {/* Cuándo; tus palabras, y debajo qué leíste: todos los pasajes,
                      cada uno entero (baja de renglón antes que partirse). */}
                  <span className="block text-label text-ink-soft">
                    {capitalize(fmtDate(e.created_at, locale, { weekday: 'short', day: 'numeric' }))}
                  </span>
                  <span
                    className="mt-1 block whitespace-pre-line break-words text-[1.1875rem] leading-relaxed text-ink"
                    style={{ fontFamily: BRAND_SERIF }}
                  >
                    {e.body}
                  </span>
                  <span className="mt-1.5 block text-label leading-snug text-ink-soft">
                    {(e.refs?.length ? passageLine(e.refs, locale, Infinity).split(' · ') : [t('planes.dayN', { n: e.day_number })]).map((p, i, all) => (
                      <Fragment key={i}>
                        <span className="inline-block">{p}{i < all.length - 1 && ' ·'}</span>{' '}
                      </Fragment>
                    ))}
                  </span>
                  {isEditable(e) && (
                    <span className="mt-2 flex items-center gap-1 text-label font-medium text-accent-ink">
                      <PencilIcon size={13} />
                      {t('common.edit')}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {hasMore && (more === 'error' ? (
        <RetryError message={t('common.loadMoreError')} onRetry={loadMore} />
      ) : (
        <button
          type="button"
          onClick={loadMore}
          aria-busy={more === 'loading'}
          className="text-action mt-3 text-accent-ink"
        >
          {more === 'loading' ? t('common.loading') : t('common.loadMore')}
        </button>
      ))}

      {sheet && (
        <ReflectionSheet
          planName={planName(t, { slug: sheet.plan_slug, name: sheet.plan_name })}
          dayNumber={sheet.day_number}
          dateLabel={fmtDay(sheet.created_at)}
          initialBody={sheet.body}
          editable={isEditable(sheet)}
          shareData={{
            spine: t('progreso.view.camino'),
            number: fmtISODate(localDateISO(sheet.created_at), locale, { day: 'numeric', month: 'long' }),
            sub: t('share.noteSub', {
              plan: planName(t, { slug: sheet.plan_slug, name: sheet.plan_name }),
              day: sheet.day_number,
            }),
            quote: sheet.body,
            filename: `mi-camino-${localDateISO(sheet.created_at)}.png`,
          }}
          onClose={() => setSheet(null)}
          // Se actualiza la entrada en el lugar (en vez de recargar): recargar
          // volvía a la primera página y perdía lo traído con "Cargar más".
          // La hoja se cierra sola, con su salida, y después llama a onClose.
          onSave={async (body) => {
            const row = await upsertReflection(user.id, sheet.plan_id, sheet.day_number, body, sheet.cycle ?? 0)
            setEntries((list) => list.map((x) => (x.id === sheet.id ? { ...x, body: row?.body ?? body.trim() } : x)))
          }}
          onDelete={async () => {
            await deleteReflection(user.id, sheet.plan_id, sheet.day_number, sheet.cycle ?? 0)
            setEntries((list) => list.filter((x) => x.id !== sheet.id))
          }}
        />
      )}
    </div>
  )
}
