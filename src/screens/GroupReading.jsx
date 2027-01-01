import { useCallback, useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { getGroupReadingDay } from '../lib/db.js'
import { loadGroupReadings, saveDayRead, withPendingRead } from '../lib/offlineReadings.js'
import { isOnline } from '../lib/offline.js'
import { planName } from '../lib/planLabels.js'
import BackLink from '../components/BackLink.jsx'
import RetryError from '../components/RetryError.jsx'
import PassageList from '../components/PassageList.jsx'
import InlineError from '../components/InlineError.jsx'
import ReadingHead from '../components/ReadingHead.jsx'
import { SkeletonPassages } from '../components/Skeleton.jsx'

// La lectura del día con un grupo (plan seguido como lectura adicional) — misma
// anatomía que Hoy: metadata callada arriba, los pasajes como protagonistas
// (cada uno abre su capítulo en la Biblia) y UNA acción primaria abajo. El día
// lo dicta el calendario del grupo; marcar escribe en reading_progress con el
// plan_id del grupo (el pulso "quién leyó hoy" la cuenta). OJO: reading_progress
// se clava por (usuario, plan, día), así que si el grupo lee TU MISMO plan, marcar
// acá marca también ese día en tu plan y en tu racha: se avisa en pantalla (ver
// samePlan). Se llega desde la fila de "También hoy" en Hoy.
export default function GroupReading() {
  const { id } = useParams()
  const { user, profile } = useAuth()
  const { t, locale, bibleProvider } = usePreferences()

  const [data, setData] = useState(null) // null = cargando
  const [noPlan, setNoPlan] = useState(false) // el grupo ya no tiene plan
  const [error, setError] = useState(false)
  const [saveError, setSaveError] = useState(false)

  const load = useCallback(async () => {
    setError(false)
    try {
      // Sin señal, la copia que dejó «También hoy».
      const saved = isOnline() ? null : (await loadGroupReadings(user?.id)).find((r) => r.groupId === Number(id))
      const d = saved ?? withPendingRead(user?.id, await getGroupReadingDay(Number(id), user?.id))
      if (!d) setNoPlan(true)
      else setData(d)
    } catch {
      setError(true)
    }
  }, [id, user])

  useEffect(() => {
    load()
  }, [load])

  // El grupo quitó (o cambió a nada) su plan: esta vista no tiene qué mostrar.
  if (noPlan) return <Navigate to={`/grupos/${id}`} replace />

  if (error) {
    return (
      <div className="pt-2">
        <BackLink to="/" label={t('nav.hoy')} />
        <RetryError message={t('groupDetail.loadError')} onRetry={load} />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="pt-2" aria-hidden="true">
        <div className="h-4 w-40 rounded-pill bg-surface-alt" />
        <div className="mt-9">
          <SkeletonPassages />
        </div>
      </div>
    )
  }

  // Optimista PERO honesto (canon): la UI cambia ya; si el guardado falla se
  // revierte y se avisa. Idempotente en el servidor, igual que en Hoy.
  async function toggle() {
    const next = !data.read
    setData((d) => ({ ...d, read: next }))
    setSaveError(false)
    try {
      await saveDayRead(user.id, data.planId, data.day, next, data.planStartDate)
    } catch {
      setData((d) => ({ ...d, read: !next }))
      setSaveError(true)
    }
  }

  // ¿El grupo lee el mismo plan que el tuyo? (marcar acá marca también el tuyo)
  const samePlan = !!profile && (profile.active_plan_id === data.planId || profile.second_plan_id === data.planId)

  return (
    <div className="flex min-h-[calc(100dvh-120px)] flex-col pt-2">
      <BackLink to="/" label={t('nav.hoy')} />
      <ReadingHead
        to={`/grupos/${id}`}
        title={data.groupName}
        sub={[
          planName(t, { name: data.planName, slug: data.planSlug }),
          !data.finished && t('lecturas.planMeta', { day: data.day, total: data.totalDays }),
        ].filter(Boolean).join(' · ')}
      />

      {data.finished ? (
        <>
          <p className="mt-8 text-body text-ink-soft">{t('groupDetail.planFinished')}</p>
          <p className="mt-1 text-label leading-snug text-ink-soft">{t('groupDetail.nextPlanSoon')}</p>
        </>
      ) : (
        // Los pasajes son la página, como en Hoy: cada referencia abre su capítulo.
        <div className="mt-9">
          <PassageList
            refs={data.refs}
            locale={locale}
            provider={bibleProvider}
            externalHint={t('hoy.externalBibleHint')}
          />
        </div>
      )}

      {/* Mismo plan que el tuyo: marcar el día del grupo marca el tuyo. */}
      {samePlan && !data.finished && (
        <p className="mt-6 text-label leading-snug text-ink-soft">{t('groupReading.samePlanNote')}</p>
      )}

      <div className="flex-1 lg:hidden" />

      {/* Zona de acción única: marcar; ya marcado, el estado + desmarcar callado. */}
      {!data.finished && (
        <div className="action-bar">
          <div className="lg:mx-auto lg:max-w-[440px]">
            {saveError && <InlineError message={t('materialReader.saveError')} className="pb-1" />}
            {!data.read ? (
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(12)
                  toggle()
                }}
                className="btn btn-primary"
              >
                {t('hoy.markRead')}
              </button>
            ) : (
              <>
                <p
                  className="min-h-11 py-2 text-center text-body font-semibold text-accent-ink"
                >
                  ✓ {t('hoy.read')}
                </p>
                {!isOnline() && <p className="pb-2 text-center text-label text-ink-soft">{t('common.savedHere')}</p>}
                <button
                  type="button"
                  onClick={toggle}
                  className="text-action text-ink-soft"
                >
                  {t('hoy.unmark')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
