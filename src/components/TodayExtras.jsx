import { lazy, Suspense, useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useTodayExtras } from '../lib/todayExtras.js'
import { lastPending, pendingOf, rememberPending } from '../lib/pendingToday.js'
import TodayExtraRows from './TodayExtraRows.jsx'
import RetryError from './RetryError.jsx'
import BookCover from './BookCover.jsx'
import { activeMaterials } from '../lib/materials.js'
import { isLibraryCardSnoozed, snoozeLibraryCard, suggestedMaterials } from '../lib/libraryOffer.js'
import { isPersonalDataClosed } from '../lib/personalData.js'
import { PlusIcon } from './icons.jsx'

const AddReadingSheet = lazy(() => import('./AddReadingSheet.jsx'))

// «También hoy»: las otras lecturas del día. Antes de leer van todas (esconder algunas
// obligaba a un toque extra para llegar a lo que uno eligió leer) y, al final, una fila
// callada para sumar otra. Con el día cerrado quedan solo las que faltan; las hechas y
// sumar otra pasan a «Para seguir un rato».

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

export default function TodayExtras({ offerAdd = true, onPending }) {
  const extras = useTodayExtras()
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

// Mientras carga: el lugar de las filas que se vieron la última vez.
function Waiting({ heading, rows, className = '' }) {
  if (rows === 0) return null
  return (
    <div className={className} aria-hidden="true">
      <h2 className="day-title min-h-11">{heading}</h2>
      <div className="day-list animate-pulse">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="day-row min-h-[64px]">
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

  const userId = user?.id
  useEffect(() => {
    if (loading || !userId || isPersonalDataClosed(userId)) return
    try {
      localStorage.setItem(countKey(userId), String(rows.length))
    } catch {
      /* sin almacenamiento: solo se pierde la reserva de alto */
    }
  }, [loading, userId, rows.length])

  // Lo guardado refleja lo último que de verdad se mostró (ya sin materiales
  // completados); si no hay dato, se estima con los materiales activos.
  const expected = (userId && readCount(userId)) || activeMaterials(profile).length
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
            <button type="button" onClick={onAdd} className={`flex min-h-[56px] w-full items-center gap-2.5 border-t border-hairline py-2 text-left text-callout font-semibold text-accent-ink ${listed ? '' : 'border-b'}`}>
              <PlusIcon size={18} />
              {t('addReading.title')}
            </button>
          )}
        </div>
      )}
      {sheet}
    </>
  )
}

// Con el día cerrado: lo que falta leer hoy, `middle` (tu semana) y una sola invitación:
// la de Hoy (`offer`) o, para quien no lee nada más, las portadas de la Biblioteca.
//   children({ doneRows, onAdd })   lo guardado en «Quiero seguir un rato»
export function ClosedDay({ onPending, ...props }) {
  const extras = useTodayExtras()
  useReportPending(extras, onPending)
  return <ClosedExtras extras={extras} {...props} />
}

export function ClosedExtras({ extras, middle, offer = null, children }) {
  const { t } = usePreferences()
  const { user } = useAuth()
  const { loading, profile, rows, error, retry } = extras
  const [onAdd, sheet] = useAddReading(extras)
  // «Ahora no» duerme la tarjeta unas semanas.
  const [snoozed, setSnoozed] = useState(() => isLibraryCardSnoozed(user?.id))
  const pending = rows.filter((r) => r.pending)
  const suggested = suggestedMaterials(profile, 4)
  const showCard = !offer && !loading && !error && rows.length === 0 && !snoozed && suggested.length > 0
  return (
    <>
      {loading ? (
        <Waiting heading={t('hoy.alsoToday')} rows={lastPending(user?.id)} className="mb-8" />
      ) : (
        (pending.length > 0 || error) && (
          <div className="mb-8">
            <h2 className="day-title min-h-11">{t('hoy.alsoToday')}</h2>
            <div className="day-list">
              <TodayExtraRows rows={pending} />
            </div>
            {error && <RetryError message={t('hoy.extrasLoadError')} onRetry={retry} />}
          </div>
        )
      )}
      {middle}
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
      {children({ doneRows: rows.filter((r) => !r.pending), onAdd })}
      {sheet}
    </>
  )
}
