import { lazy, Suspense, useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useTodayExtras } from '../lib/todayExtras.js'
import { knownPending, pendingOf, rememberPending } from '../lib/pendingToday.js'
import TodayExtraRows from './TodayExtraRows.jsx'
import RetryError from './RetryError.jsx'
import BookCover from './BookCover.jsx'
import { activeMaterials } from '../lib/materials.js'
import { isLibraryCardSnoozed, snoozeLibraryCard, suggestedMaterials } from '../lib/libraryOffer.js'
import { isPersonalDataClosed } from '../lib/personalData.js'
import AddReadingRow from './AddReadingRow.jsx'

const AddReadingSheet = lazy(() => import('./AddReadingSheet.jsx'))

// «También hoy»: las otras lecturas del día. Antes de leer van todas (esconder algunas
// obligaba a un toque extra para llegar a lo que uno eligió leer) y, al final, una fila
// callada para sumar otra. Con el día cerrado es la misma lista, y sumar otra pasa a
// «Seguir leyendo».

// Cuántas filas se mostraron la última vez, por usuario: sirve para reservar el
// alto mientras carga y que la barra de acción de Hoy no salte al llegar los datos.
const countKey = (userId) => `ltb.extrasCount.${userId}`
function readCount(userId) {
  try {
    const n = Number(localStorage.getItem(countKey(userId)))
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

// Cuántas filas esperar mientras carga. Lo guardado es lo último que de verdad se mostró
// (ya sin materiales completados); si no hay dato, se estima con los materiales activos.
function useRowCount(userId, { loading, rows, profile }) {
  useEffect(() => {
    if (loading || !userId || isPersonalDataClosed(userId)) return
    try {
      localStorage.setItem(countKey(userId), String(rows.length))
    } catch {
      /* sin almacenamiento: solo se pierde la reserva de alto */
    }
  }, [loading, userId, rows.length])
  return (userId && readCount(userId)) || activeMaterials(profile).length
}

function useReportPending(extras, onPending) {
  const userId = useAuth().user?.id
  const { profile } = extras
  const pendingCount = pendingOf(extras, extras.rows)
  useEffect(() => {
    if (pendingCount === null) return
    rememberPending(userId, profile, pendingCount)
    onPending?.(pendingCount)
  }, [pendingCount, userId, profile, onPending])
}

export default function TodayExtras({ mainDay, offerAdd = true, onPending }) {
  const extras = useTodayExtras(mainDay)
  useReportPending(extras, onPending)
  return <TodayExtrasList extras={extras} offerAdd={offerAdd} />
}

// La hoja para sumar otra lectura. Vive fuera de la lista: al sumar, la lista se vuelve a
// cargar y no la corta.
function useAddReading(extras) {
  const { t } = usePreferences()
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState('')
  const sheet = (
    <>
      <p role="status" className="sr-only">{added && t('addReading.added', { name: added })}</p>
      {adding && (
        <Suspense fallback={null}>
          <AddReadingSheet onClose={() => setAdding(false)} onAdded={setAdded} secondFinished={extras.secondFinished} />
        </Suspense>
      )}
    </>
  )
  return [() => setAdding(true), sheet]
}

// Mientras carga: el lugar de las filas que se vieron la última vez. `heading` null: todavía
// no se sabe cuál va, y se deja el lugar en vez de decir uno y después otro.
function Waiting({ heading, rows, className = '' }) {
  if (rows === 0) return null
  return (
    <div className={className} aria-hidden="true">
      <h2 className="day-title min-h-11">{heading ?? '\u00a0'}</h2>
      <div className="day-list animate-pulse">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="day-row min-h-[64px]">
            <span className="mr-3.5 h-11 w-11 shrink-0 rounded-inner bg-surface-alt" />
            <span className="h-4 w-1/2 rounded-full bg-surface-alt" />
          </div>
        ))}
      </div>
    </div>
  )
}

// La lista sola, para quien ya cargó las lecturas (GroupOnCover).
// `offerAdd`: false si Hoy ya está preguntando otra cosa (año nuevo, días sin marcar).
// `title`: otro encabezado, cuando no hay una lectura principal arriba.
export function TodayExtrasList({ extras, offerAdd = true, title }) {
  const { t } = usePreferences()
  const { user } = useAuth()
  const { loading, profile, rows, error, retry } = extras
  const [onAdd, sheet] = useAddReading(extras)
  const heading = title ?? t('hoy.alsoToday')
  const expected = useRowCount(user?.id, extras)
  const listed = rows.length > 0 || error
  return (
    <>
      {loading ? (
        <Waiting heading={heading} rows={expected} className="mt-8" />
      ) : (
        <div className="mt-8">
          {listed && <h2 className="day-title min-h-11">{heading}</h2>}
          {rows.length > 0 && (
            <div className="day-list">
              <TodayExtraRows rows={rows} />
            </div>
          )}
          {error && <RetryError message={t('hoy.extrasLoadError')} onRetry={retry} />}
          {offerAdd && profile && (
            <AddReadingRow onClick={onAdd} aligned={rows.length > 0} className={listed ? '' : 'border-b'} />
          )}
        </div>
      )}
      {sheet}
    </>
  )
}

// Con el día cerrado: las otras lecturas de hoy (las hechas, apagadas), `middle` (tu semana
// y orar), seguir leyendo y, al final, una sola invitación: la de Hoy (`offer`) o, para quien
// no lee nada más, las portadas de la Biblioteca.
//   children({ onAdd })   seguir leyendo; onAdd null si sumar otra ya está en las portadas
export function ClosedDay({ onPending, ...props }) {
  const extras = useTodayExtras()
  useReportPending(extras, onPending)
  return <ClosedExtras extras={extras} {...props} />
}

// `offerAdd`: false para quien recién empieza (startingOut.js).
export function ClosedExtras({ extras, middle, offer = null, offerAdd = true, children }) {
  const { t } = usePreferences()
  const { user } = useAuth()
  const { loading, profile, rows, error, retry } = extras
  const [onAdd, sheet] = useAddReading(extras)
  // «Ahora no» duerme la tarjeta unas semanas.
  const [snoozed, setSnoozed] = useState(() => isLibraryCardSnoozed(user?.id))
  const expected = useRowCount(user?.id, extras)
  const headingFor = (pending) => t(pending > 0 ? 'hoy.alsoToday' : 'hoy.readTodayToo')
  const known = knownPending(user?.id, profile)
  const suggested = suggestedMaterials(profile, 4)
  const showCard = offerAdd && !offer && !loading && !error && rows.length === 0 && !snoozed && suggested.length > 0
  return (
    <>
      {loading ? (
        <Waiting heading={known === null ? null : headingFor(known)} rows={expected} className="mb-8" />
      ) : (
        (rows.length > 0 || error) && (
          <div className="mb-8">
            <h2 className="day-title min-h-11">{error ? t('hoy.alsoToday') : headingFor(rows.filter((r) => r.pending).length)}</h2>
            <div className="day-list">
              <TodayExtraRows rows={rows} />
            </div>
            {error && <RetryError message={t('hoy.extrasLoadError')} onRetry={retry} />}
          </div>
        )
      )}
      {middle}
      {children({ onAdd: showCard || !offerAdd ? null : onAdd })}
      {offer}
      {showCard && (
        <section className="card mt-8 p-4">
          <h2 className="text-row font-semibold leading-snug text-ink">{t('addReading.cardTitle')}</h2>
          {/* Las portadas también abren la hoja; para el teclado y el lector de pantalla alcanza el botón. */}
          <button type="button" onClick={onAdd} tabIndex={-1} aria-hidden="true" className="mt-3 block w-full">
            <div className="grid grid-cols-4 gap-2.5">
              {suggested.map((slug) => (
                <BookCover key={slug} slug={slug} size="sm" />
              ))}
            </div>
          </button>
          <button type="button" onClick={onAdd} className="btn btn-secondary mt-4">
            {t('addReading.choose')}
          </button>
          <button
            type="button"
            onClick={() => {
              snoozeLibraryCard(user?.id)
              setSnoozed(true)
            }}
            className="mx-auto mt-1 flex min-h-11 items-center px-3 text-meta font-medium text-ink-soft lg:mx-0 lg:px-0"
          >
            {t('library.notNow')}
          </button>
        </section>
      )}
      {sheet}
    </>
  )
}
