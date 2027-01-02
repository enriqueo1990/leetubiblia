import { useCallback, useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { firstUnreadDay, longestStreak, recordPlanCompletion, restartPlan, todayLocalISO } from '../lib/db.js'
import { loadSecondReading, saveDayRead } from '../lib/offlineReadings.js'
import { flushQueue, isOnline } from '../lib/offline.js'
import { planName } from '../lib/planLabels.js'
import { isPlanFinished, secondPlanOf } from '../lib/secondPlan.js'
import AddReadingSheet from '../components/AddReadingSheet.jsx'
import BackLink from '../components/BackLink.jsx'
import ReadingHelp, { PlanEnd, ThinkAbout } from '../components/ReadingHelp.jsx'
import { dayHelp } from '../lib/planHelp.js'
import RetryError from '../components/RetryError.jsx'
import PassageList from '../components/PassageList.jsx'
import InlineError from '../components/InlineError.jsx'
import ReadingHead from '../components/ReadingHead.jsx'
import { SkeletonPassages } from '../components/Skeleton.jsx'

// La lectura del segundo plan, con la anatomía de Hoy:
// los pasajes y una sola acción. Va al ritmo de la persona: muestra el próximo día sin
// leer y, ya leído, deja seguir con el siguiente. Se llega desde «También hoy».
export default function PlanReading() {
  const planId = Number(useParams().id)
  const { user, profile } = useAuth()
  const { t, locale, bibleProvider } = usePreferences()
  const [data, setData] = useState(null) // null = cargando
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [added, setAdded] = useState(false) // eligió otra: a Hoy, donde aparece
  const userId = user?.id
  const isSecond = secondPlanOf(profile) === planId

  const load = useCallback(
    async (atDay = null) => {
      setError(false)
      setSaveError(false)
      setData(null)
      try {
        setData(await loadSecondReading(userId, planId, atDay))
      } catch {
        setError(true)
      }
    },
    [userId, planId]
  )
  useEffect(() => {
    if (userId && isSecond) load()
  }, [load, userId, isSecond])

  // Ya no es el segundo plan (lo cambió en otro lado): su detalle.
  if (added) return <Navigate to="/" replace />
  if (!isSecond && !choosing) return <Navigate to={`/planes/${planId}`} replace />

  const back = <BackLink to="/" label={t('nav.hoy')} />
  if (error) {
    return (
      <div className="pt-2">
        {back}
        <RetryError message={t('planes.detailLoadError')} onRetry={() => load()} />
      </div>
    )
  }
  if (!data) {
    return (
      <div className="pt-2">
        {back}
        <div className="mt-9" aria-hidden="true">
          <SkeletonPassages />
        </div>
      </div>
    )
  }

  const { plan, map, day, read, refs, totalDays } = data
  const finished = isPlanFinished(map, totalDays)
  const next = firstUnreadDay(map, totalDays)
  const help = day != null ? dayHelp(plan.slug, day, locale) : null

  // Optimista pero honesto: cambia ya y, si no se guardó, vuelve atrás y avisa.
  async function toggle() {
    if (saving) return
    const before = data
    const nextMap = new Map(map)
    if (read) nextMap.delete(day)
    else nextMap.set(day, todayLocalISO())
    setSaving(true)
    setSaveError(false)
    setData({ ...data, read: !read, map: nextMap })
    try {
      await saveDayRead(userId, planId, day, !read)
    } catch {
      setData(before)
      setSaveError(true)
      setSaving(false)
      return
    }
    setSaving(false)
    // Terminado: queda entre los planes terminados, como el principal.
    if (!read && firstUnreadDay(nextMap, totalDays) > totalDays) {
      const dates = [...nextMap.values()].filter(Boolean).sort()
      recordPlanCompletion({
        userId,
        planId,
        daysRead: nextMap.size,
        totalDays,
        longestStreak: longestStreak(new Set(dates)),
        startedOn: dates[0] ?? null,
      }).catch(() => {})
    }
  }

  // Volver a leerlo: hoy es el día 1. Lo leído pasa al archivo y sigue contando.
  async function readAgain() {
    if (saving) return
    setSaving(true)
    setSaveError(false)
    try {
      await flushQueue(userId)
      await restartPlan(planId, { second: true })
      await load()
    } catch {
      setSaveError(true)
    }
    setSaving(false)
  }

  return (
    <div className="flex min-h-[calc(100dvh-120px)] flex-col pt-2">
      {back}
      <ReadingHead
        to={`/planes/${planId}`}
        state={{ from: { to: `/planes/${planId}/lectura`, label: planName(t, plan) } }}
        title={planName(t, plan)}
        sub={day != null ? t('lecturas.planMeta', { day, total: totalDays }) : null}
      />

      {day != null && (
        <div className="mt-9">
          <PassageList refs={refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
        </div>
      )}
      {help && (read ? <ThinkAbout question={help.think} className="mt-9" /> : <ReadingHelp key={day} slug={plan.slug} day={day} className="mb-6 mt-9" />)}
      {finished && (
        <div className="mt-8">
          <PlanEnd slug={plan.slug} from={{ to: '/', label: t('nav.hoy') }} className="mb-6" />
          <p role="status" className="text-body text-ink-soft">{t('planes.secondOver')}</p>
          <button type="button" onClick={() => setChoosing(true)} disabled={saving} className="btn btn-primary mt-4">
            {t('planes.chooseNext')}
          </button>
          <button type="button" onClick={readAgain} disabled={saving} className="text-action mt-1 text-accent-ink">
            {t('planes.readAgain')}
          </button>
          {day == null && saveError && <InlineError message={t('common.saveError')} className="mt-2" />}
        </div>
      )}
      {choosing && <AddReadingSheet secondFinished onClose={() => setChoosing(false)} onAdded={() => setAdded(true)} />}

      <div className="flex-1 lg:hidden" />

      {day != null && (
        <div className="action-bar">
          <div className="lg:mx-auto lg:max-w-[440px]">
            {saveError && <InlineError message={t('materialReader.saveError')} className="pb-1" />}
            {read ? (
              <>
                <p role="status" className="min-h-11 py-2 text-center text-body font-semibold text-accent-ink">
                  ✓ {t('hoy.read')}
                </p>
                {!isOnline() && <p className="pb-2 text-center text-label text-ink-soft">{t('common.savedHere')}</p>}
                {!finished && (
                  <button type="button" onClick={() => load(next)} disabled={saving} className="btn btn-secondary">
                    {t('planes.readDay', { day: next })}
                  </button>
                )}
                <button type="button" onClick={toggle} disabled={saving} className="text-action text-ink-soft">
                  {t('hoy.unmark')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(12)
                  toggle()
                }}
                disabled={saving}
                className="btn btn-primary"
              >
                {t('hoy.markRead')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
