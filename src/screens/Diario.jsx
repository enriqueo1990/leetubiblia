import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigationType } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtWeekdayDayMonth, fmtDate, fmtISODate, capitalize } from '../i18n/dates.js'
import {
  getReflectionJournal,
  localDateISO,
  todayLocalISO,
} from '../lib/db.js'
import { flushQueue, getCachedReading, isOnline, pendingNotes, removeNote, saveNote } from '../lib/offline.js'
import { kept } from '../lib/offlineReadings.js'
import { withPendingNotes } from '../lib/journal.js'
import { passageLine } from '../lib/passageLine.js'
import { mergePage, nextPage } from '../lib/loadMore.js'
import { planName } from '../lib/planLabels.js'
import { exportJournal } from '../lib/exportJournal.js'
import BackLink from '../components/BackLink.jsx'
import InlineError from '../components/InlineError.jsx'
import { SkeletonCards } from '../components/Skeleton.jsx'
import RetryError from '../components/RetryError.jsx'
import ReflectionSheet from '../components/ReflectionSheet.jsx'
import { PencilIcon } from '../components/icons.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import { ROWS } from '../components/rowStyles.js'

// «Tus notas» — lo que fuiste anotando al terminar de leer (/progreso?vista=camino).
// Un cuaderno: por mes, tus palabras y debajo los pasajes que se leyeron. «Descargar»
// se las lleva en un archivo de texto. Las notas de hoy se editan/borran; las
// pasadas quedan selladas (solo lectura). Cross-plan, más recientes primero.
const PAGE = 30
const keepFirstPage = (userId) => kept(userId, 'journal', () => getReflectionJournal(userId, { limit: PAGE }))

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

  // Comparte la dirección con Progreso (?vista=), así que sube sola al entrar.
  const navType = useNavigationType()
  useLayoutEffect(() => {
    if (navType !== 'POP') window.scrollTo(0, 0)
  }, [navType])

  const [exporting, setExporting] = useState(false)
  const [exportNote, setExportNote] = useState(null) // null | 'downloaded' | 'error'
  async function download() {
    if (exporting || !user) return
    setExporting(true)
    setExportNote(null)
    try {
      if ((await exportJournal(user.id, { t, locale })) === 'downloaded') setExportNote('downloaded')
    } catch {
      setExportNote('error')
    } finally {
      setExporting(false)
    }
  }

  const load = useCallback(async () => {
    if (!user) return
    const mine = ++run.current
    paging.current = false
    setMore(null)
    setError(false)
    try {
      // Sin señal, las últimas que se vieron acá, más lo escrito en este teléfono.
      if (isOnline()) await flushQueue(user.id)
      const rows = await keepFirstPage(user.id).catch((e) => {
        // Nunca se abrieron con señal: al menos, lo escrito acá.
        if (e?.isNetworkError && pendingNotes(user.id).length) return []
        throw e
      })
      if (mine !== run.current) return
      setEntries(withPendingNotes(rows, pendingNotes(user.id), getCachedReading(user.id)))
      setHasMore(rows.length === PAGE)
    } catch {
      if (mine === run.current) setError(true)
    }
  }, [user])

  useEffect(() => {
    load()
    window.addEventListener('online', load)
    return () => window.removeEventListener('online', load)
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

  const head = (
    <>
      <div className="flex items-center justify-between gap-3">
        <BackLink to="/progreso" label={t('nav.progreso')} />
        {entries?.length > 0 && (
          <button type="button" onClick={download} disabled={exporting} aria-busy={exporting} className="min-h-11 text-body font-semibold text-accent-ink disabled:opacity-50">
            {t(exporting ? 'ajustes.exporting' : 'progreso.download')}
          </button>
        )}
      </div>
      <h1 className="mt-3 text-screen font-bold text-ink">{t('progreso.notes')}</h1>
      {exportNote === 'downloaded' && <p role="status" className="mt-2 text-body text-ink-soft">{t('ajustes.exportDownloaded')}</p>}
      <InlineError message={exportNote === 'error' ? t('ajustes.exportError') : null} className="mt-2" />
    </>
  )

  if (error || entries === null || entries.length === 0) {
    return (
      <div className="pt-2">
        {head}
        {error ? (
          <RetryError message={t('diario.loadError')} onRetry={load} />
        ) : entries === null ? (
          <div className="mt-6">
            <SkeletonCards count={3} />
          </div>
        ) : (
          <>
            <p className="mt-3 text-row leading-relaxed text-ink-soft">{t('diario.empty.text')}</p>
            <Link to="/" className="btn btn-start btn-primary mt-6 block">
              {t('diario.empty.cta')}
            </Link>
          </>
        )}
      </div>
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
    <div className="pt-2">
      {head}
      {!isOnline() && <p className="mt-3 text-label text-ink-soft">{t('diario.offline')}</p>}
      {months.map((m) => (
        <section key={m.key} className="mt-8">
          <SectionLabel className="mb-0 first-letter:uppercase">{monthLabel(m.key)}</SectionLabel>
          <ul className={ROWS}>
            {m.items.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setSheet(e)} className="row-main w-full py-5 text-left">
                  {/* Cuándo; tus palabras, y debajo qué leíste: todos los pasajes,
                      cada uno entero (baja de renglón antes que partirse). */}
                  <span className="block text-body text-ink-soft">
                    {capitalize(fmtDate(e.created_at, locale, { weekday: 'short', day: 'numeric' }))}
                  </span>
                  <span
                    className="mt-1.5 block whitespace-pre-line break-words text-[1.3125rem] font-medium leading-[1.42] tracking-[-0.01em] text-ink"
                  >
                    {e.body}
                  </span>
                  <span className="mt-2 block text-body font-medium leading-snug text-accent-ink">
                    {(e.refs?.length ? passageLine(e.refs, locale, Infinity).split(' · ') : [t('planes.dayN', { n: e.day_number })]).map((p, i, all) => (
                      <Fragment key={i}>
                        <span className="inline-block">{p}{i < all.length - 1 && ' ·'}</span>{' '}
                      </Fragment>
                    ))}
                  </span>
                  {isEditable(e) && (
                    <span className="mt-2 flex items-center gap-1.5 text-body font-semibold text-ink-soft">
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
            spine: t('progreso.notes'),
            number: fmtISODate(localDateISO(sheet.created_at), locale, { day: 'numeric', month: 'long' }),
            sub: t('share.noteSub', {
              plan: planName(t, { slug: sheet.plan_slug, name: sheet.plan_name }),
              day: sheet.day_number,
            }),
            quote: sheet.body,
            whole: true,
            filename: `mis-notas-${localDateISO(sheet.created_at)}.png`,
          }}
          onClose={() => setSheet(null)}
          // Se actualiza la entrada en el lugar (en vez de recargar): recargar
          // volvía a la primera página y perdía lo traído con "Cargar más".
          // La hoja se cierra sola, con su salida, y después llama a onClose.
          onSave={async (body) => {
            const row = await saveNote(user.id, sheet.plan_id, sheet.day_number, body, sheet.cycle ?? 0, sheet)
            setEntries((list) => list.map((x) => (x.id === sheet.id ? { ...x, body: row?.body ?? body.trim() } : x)))
          }}
          onDelete={async () => {
            await removeNote(user.id, sheet.plan_id, sheet.day_number, sheet.cycle ?? 0)
            keepFirstPage(user.id).catch(() => {}) // que la copia sin conexión tampoco la tenga
            setEntries((list) => list.filter((x) => x.id !== sheet.id))
          }}
        />
      )}
    </div>
  )
}
