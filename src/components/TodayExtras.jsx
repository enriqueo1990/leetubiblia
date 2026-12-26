import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { useTodayExtras } from '../lib/todayExtras.js'
import TodayExtraRows from './TodayExtraRows.jsx'
import RetryError from './RetryError.jsx'
import BookCover from './BookCover.jsx'
import { MATERIALS } from '../lib/materials.js'
import { isLibraryCardSnoozed, snoozeLibraryCard, suggestedMaterials } from '../lib/libraryOffer.js'
import SectionLabel from './SectionLabel.jsx'
import { isPersonalDataClosed } from '../lib/personalData.js'

// La pista se descarta por usuario. La clave vieja (por dispositivo) se sigue
// leyendo para no volver a mostrarla a quien ya la cerró.
// Todas las lecturas agregadas se ven siempre en Hoy (sin "N más hoy"): esconder
// algunas obligaba a un toque extra para llegar a lo que uno eligió leer.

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

export default function TodayExtras() {
  const { t } = usePreferences()
  const { user } = useAuth()
  const { loading, profile, rows, error, retry } = useTodayExtras()
  // La tarjeta de la Biblioteca (para quien no tiene materiales): "Ahora no" la
  // duerme unas semanas. Reemplaza a la pista gris de antes, que se descartaba
  // para siempre y casi nadie veía.
  const [cardSnoozed, setCardSnoozed] = useState(() => isLibraryCardSnoozed(user?.id))
  function snoozeCard() {
    snoozeLibraryCard(user?.id)
    setCardSnoozed(true)
  }

  const userId = user?.id
  useEffect(() => {
    if (loading || !userId || isPersonalDataClosed(userId)) return
    try {
      localStorage.setItem(countKey(userId), String(rows.length))
    } catch {
      /* sin almacenamiento: solo se pierde la reserva de alto */
    }
  }, [loading, userId, rows.length])

  if (loading) {
    // Lo guardado refleja lo último que de verdad se mostró (ya sin materiales
    // completados); si no hay dato, se estima con los materiales activos.
    const saved = userId ? readCount(userId) : 0
    const expected = saved || (Array.isArray(profile?.active_materials) ? profile.active_materials.length : 0)
    if (expected === 0) return null
    return (
      <div className="mt-8" aria-hidden="true">
        <h2 className="day-title min-h-11">{t('hoy.alsoToday')}</h2>
        <div className="day-list animate-pulse">
          {Array.from({ length: expected }, (_, i) => (
            <div key={i} className="day-row min-h-[56px] justify-between">
              <span className="h-4 w-1/2 rounded-full bg-surface-alt" />
              <span className="h-9 w-11 rounded-full bg-surface-alt" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  const errorBlock = error ? (
    <RetryError message={t('hoy.extrasLoadError')} onRetry={retry} />
  ) : null

  if (rows.length === 0 && error) {
    // No ofrecer la pista de materiales a quien quizá sí tiene lecturas: avisar.
    return (
      <div className="mt-8">
        <h2 className="day-title min-h-11">{t('hoy.alsoToday')}</h2>
        {errorBlock}
      </div>
    )
  }

  const from = { to: '/', label: t('nav.hoy') }
  const toAdd = suggestedMaterials(profile, MATERIALS.length) // los que no están en el estante
  const suggested = toAdd.slice(0, 4)

  // A · Sin otras lecturas: la Biblioteca se presenta con sus portadas.
  if (rows.length === 0) {
    if (!profile || cardSnoozed || suggested.length === 0) return null
    return (
      <div className="mt-8">
        <SectionLabel>{t('library.cardLabel')}</SectionLabel>
        <div className="card p-4">
          <Link to="/materiales" state={{ from }} className="block" aria-label={t('library.cardCta')}>
            <div className="grid grid-cols-4 gap-2.5" aria-hidden="true">
              {suggested.map((slug) => (
                <BookCover key={slug} slug={slug} size="sm" />
              ))}
            </div>
            <p className="mt-3.5 text-callout font-semibold leading-snug text-ink">{t('library.cardTitle')}</p>
            <p className="mt-1 text-meta leading-snug text-ink-soft">{t('library.cardText')}</p>
          </Link>
          <div className="mt-2 flex items-center justify-between">
            <Link
              to="/materiales"
              state={{ from }}
              className="-ml-1 flex min-h-11 items-center px-1 text-body font-semibold text-accent-ink"
            >
              {t('library.cardCta')} ›
            </Link>
            <button type="button" onClick={snoozeCard} className="flex min-h-11 items-center px-1 text-meta font-medium text-ink-soft">
              {t('library.notNow')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Sigue a la lectura con su misma voz y sobre el mismo papel, sin tarjeta. Las
  // portadas son para elegir, en la Biblioteca, a un toque en el encabezado.
  return (
    <div className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="day-title min-h-11">{t('hoy.alsoToday')}</h2>
        <Link to="/materiales" state={{ from }} className="-mr-1 flex min-h-11 items-center gap-1 px-1 text-meta font-semibold text-accent-ink">
          {t('library.title')} <span aria-hidden="true">›</span>
        </Link>
      </div>
      <div className="day-list">
        <TodayExtraRows rows={rows} />
      </div>
      {errorBlock}
    </div>
  )
}
