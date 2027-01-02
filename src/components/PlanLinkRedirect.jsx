import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { getPlans } from '../lib/db.js'
import { planFromSearch } from '../lib/landingEntry.js'

// Un enlace a un plan (/?plan=marcos), para quien ya tiene cuenta: abre la página del plan.
// Si ya es su plan —recién lo eligió por ese mismo enlace (ver AuthFlow)— se queda en Hoy.
export default function PlanLinkRedirect() {
  const { pathname, search } = useLocation()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const slug = pathname === '/' ? planFromSearch(search) : null
  const activeId = profile?.active_plan_id ?? null

  useEffect(() => {
    if (!slug) return
    let on = true
    const go = (plan) => on && navigate(plan && plan.id !== activeId ? `/planes/${plan.id}` : '/', { replace: true })
    getPlans()
      .then((plans) => go(plans.find((p) => p.slug === slug)))
      .catch(() => go(null))
    return () => {
      on = false
    }
  }, [slug, activeId, navigate])

  return null
}
