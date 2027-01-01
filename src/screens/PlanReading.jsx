import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { firstUnreadDay, getSecondReading, longestStreak, markRead, recordPlanCompletion, todayLocalISO, unmarkRead } from '../lib/db.js'
import { planName } from '../lib/planLabels.js'
import { secondPlanOf } from '../lib/secondPlan.js'
import BackLink from '../components/BackLink.jsx'
import RetryError from '../components/RetryError.jsx'
import PassageList from '../components/PassageList.jsx'
import InlineError from '../components/InlineError.jsx'
import { SkeletonPassages } from '../components/Skeleton.jsx'

// La lectura del segundo plan, con la misma anatomía que la del grupo (GroupReading):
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
  const userId = user?.id
  const isSecond = secondPlanOf(profile) === planId

  const load = useCallback(
    async (atDay = null) => {
      setError(false)
      setSaveError(false)
      setData(null)
      try {
        setData(await getSecondReading(userId, planId, atDay))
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
  if (!isSecond) return <Navigate to={`/planes/${planId}`} replace />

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
  const finished = firstUnreadDay(map, totalDays) > totalDays
  const next = firstUnreadDay(map, totalDays)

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
      await (read ? unmarkRead : markRead)(userId, planId, day)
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

  return (
    <div className="flex min-h-[calc(100dvh-120px)] flex-col pt-2">
      {back}
      <h1 className="sr-only">{planName(t, plan)}</h1>
      <Link
        to={`/planes/${planId}`}
        state={{ from: { to: `/planes/${planId}/lectura`, label: planName(t, plan) } }}
        className="mt-3 flex min-h-11 w-fit min-w-0 items-center gap-1.5 text-meta font-medium text-ink-soft"
      >
        <span className="line-clamp-2 tabular-nums">
          {planName(t, plan)}
          {day != null && ` · ${t('lecturas.planMeta', { day, total: totalDays })}`}
        </span>
        <span aria-hidden="true">›</span>
      </Link>

      {day != null && (
        <div className="mt-6">
          <PassageList refs={refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
        </div>
      )}
      {finished && <p role="status" className="mt-8 text-body text-ink-soft">{t('planes.secondFinished')}</p>}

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
