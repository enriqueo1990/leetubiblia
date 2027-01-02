import { useEffect, useMemo, useState } from 'react'
import { useAuth } from './auth.jsx'
import { usePreferences } from './preferences.jsx'
import { loadGroupReadings, loadSecondReading } from './offlineReadings.js'
import { planName } from './planLabels.js'
import { isOnline } from './offline.js'
import { isPlanFinished, secondPlanOf } from './secondPlan.js'
import { activeMaterials, loadMaterialContent } from './materials.js'
import { buildExtraRows } from './todayExtrasRows.js'

export function useTodayExtras(mainDay = null) {
  const { user, profile, updateProfile } = useAuth()
  const { t, locale } = usePreferences()
  const [groupReadings, setGroupReadings] = useState(null)
  // Si falla una carga NO se disfraza de "no hay lecturas": se expone `error` y un
  // `retry` para que la vista pueda avisar y reintentar.
  const [attempt, setAttempt] = useState(0)
  const [groupsFailed, setGroupsFailed] = useState(false)
  const [materialsFailed, setMaterialsFailed] = useState(false)
  const uid = user?.id
  const materials = activeMaterials(profile)
  const [contents, setContents] = useState({})
  const [materialsReady, setMaterialsReady] = useState(materials.length === 0)

  useEffect(() => {
    // Sin cuenta no hay grupos: resolver vacío para no quedar cargando para siempre.
    if (!uid) {
      setGroupReadings([])
      return
    }
    let on = true
    setGroupReadings(null)
    setGroupsFailed(false)
    loadGroupReadings(uid)
      .then((list) => on && setGroupReadings(list))
      .catch(() => {
        if (!on) return
        setGroupReadings([])
        setGroupsFailed(true)
      })
    return () => {
      on = false
    }
  }, [uid, attempt])

  // Segundo plan: undefined = cargando · null = no tiene (o no se pudo traer).
  const secondId = secondPlanOf(profile)
  const [second, setSecond] = useState(secondId ? undefined : null)
  const [secondFailed, setSecondFailed] = useState(false)
  useEffect(() => {
    setSecondFailed(false)
    if (!uid || !secondId) {
      setSecond(null)
      return
    }
    let on = true
    setSecond(undefined)
    loadSecondReading(uid, secondId)
      .then((reading) => on && setSecond(reading))
      .catch(() => {
        if (!on) return
        setSecond(null)
        setSecondFailed(true)
      })
    return () => {
      on = false
    }
  }, [uid, secondId, attempt])

  // Ya lo terminó (otro día): deja libre el lugar. El mismo día sigue a la vista, por si
  // hay que desmarcar, pero ya se puede elegir otro (`secondFinished`).
  const secondOver = Boolean(second && second.planId === secondId && second.day == null)
  useEffect(() => {
    if (secondOver && isOnline()) updateProfile({ second_plan_id: null })
  }, [secondOver, updateProfile])

  const activeKey = materials.map((m) => m.slug).join(',')
  useEffect(() => {
    let on = true
    // Al dejar uno, los demás ya están: la lista no vuelve al esqueleto.
    setMaterialsReady(materials.every((m) => contents[m.slug]))
    setMaterialsFailed(false)
    if (materials.length === 0) {
      setContents({})
      return () => {
        on = false
      }
    }
    // Un material que no carga (chunk viejo tras un deploy, sin red) no cuelga a
    // los demás ni deja la sección cargando para siempre.
    Promise.all(
      materials.map((m) => loadMaterialContent(m.slug).catch(() => undefined))
    ).then((loaded) => {
      if (!on) return
      const next = {}
      loaded.forEach((c) => {
        if (c) next[c.slug] = c
      })
      setContents(next)
      setMaterialsFailed(loaded.some((c) => c === undefined))
      setMaterialsReady(true)
    })
    return () => {
      on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, attempt])

  const rows = useMemo(
    () =>
      buildExtraRows({
        groupReadings,
        materials,
        contents,
        profile,
        t,
        locale,
        second: second ? { ...second, label: planName(t, second.plan) } : null,
        mainDay,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groupReadings, second, contents, profile, t, locale, mainDay]
  )

  return {
    loading: groupReadings === null || second === undefined || !materialsReady,
    profile,
    rows,
    error: groupsFailed || materialsFailed || secondFailed,
    groupsFailed,
    secondFinished: Boolean(second && isPlanFinished(second.map, second.totalDays)),
    retry: () => setAttempt((n) => n + 1),
  }
}
