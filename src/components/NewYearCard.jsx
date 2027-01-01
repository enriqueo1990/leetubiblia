import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { RowChevron } from './icons.jsx'

const AddReadingSheet = lazy(() => import('./AddReadingSheet.jsx'))

// «Año nuevo» en Hoy (lib/newYear.js): a quien viene con un plan del año pasado, las
// puertas que se buscan en enero. Seguir igual es una respuesta más, no un descarte.
export default function NewYearCard({ planId, onKeep }) {
  const { t } = usePreferences()
  const [adding, setAdding] = useState(false)
  const from = { to: '/', label: t('nav.hoy') }
  const row = 'flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-callout font-medium text-accent-ink'
  return (
    <section className="mt-8" aria-labelledby="new-year-title">
      <h2 id="new-year-title" className="day-title">{t('newYear.title')}</h2>
      <p className="mt-1 text-body text-ink-soft">{t('newYear.text')}</p>
      <button type="button" onClick={onKeep} className="btn btn-tint mt-4">
        {t('newYear.keep')}
      </button>
      <div className="card mt-3 divide-y divide-hairline">
        <Link to={`/planes/${planId}`} state={{ from, restart: true }} className={row}>
          {t('planes.restart')}
          <RowChevron />
        </Link>
        <Link to="/planes" state={{ from }} className={row}>
          {t('lecturas.changePlan')}
          <RowChevron />
        </Link>
        <button type="button" onClick={() => setAdding(true)} className={row}>
          {t('addReading.title')}
          <RowChevron />
        </button>
      </div>
      {adding && (
        <Suspense fallback={null}>
          <AddReadingSheet onClose={() => setAdding(false)} onAdded={onKeep} />
        </Suspense>
      )}
    </section>
  )
}
