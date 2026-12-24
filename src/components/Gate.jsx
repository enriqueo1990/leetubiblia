import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { clearPendingPlan, readPendingPlan } from '../lib/pendingPlan.js'
import { isExtrasDone } from '../lib/sessionFlags.js'
import { isIOSBrowser } from '../lib/platform.js'
import LaunchReady from './LaunchReady.jsx'
import Preparing from './Preparing.jsx'

// El onboarding lo ve una sola vez cada cuenta: va en chunks aparte para que quien
// ya entró no lo baje ni lo evalúe en cada arranque. Mientras llega, el fallback
// es Preparing, que no pinta nada mientras el splash sigue arriba (LaunchReady
// recién avisa cuando la pantalla real montó, así el splash la espera).
const AuthFlow = lazy(() => import('../screens/onboarding/AuthFlow.jsx'))
const AskName = lazy(() => import('../screens/onboarding/AskName.jsx'))
const ChoosePlanOnboarding = lazy(() => import('../screens/onboarding/ChoosePlanOnboarding.jsx'))
const OnboardingExtras = lazy(() => import('../screens/onboarding/OnboardingExtras.jsx'))

function Step({ children }) {
  return (
    <Suspense fallback={<Preparing />}>
      <LaunchReady>{children}</LaunchReady>
    </Suspense>
  )
}

// Decide qué mostrar según el estado de auth + perfil (documento maestro §5.8):
//   sin sesión            → bienvenida + código por correo
//   invitado sin nombre   → ¿Cómo te llamás? (quien lee solo lo pone recién al
//                           crear o unirse a un grupo: ver Grupos.jsx)
//   onboarding nuevo      → elegir plan personal o continuar hacia un grupo
//                           (con invitación se saltea: el plan es el del grupo)
//   sin cierre hecho      → en el navegador del iPhone, cómo instalar (una vez)
//   listo                 → la app (children)
// Hay sesión pero no se pudo cargar el perfil y no hay copia en caché (típico:
// primer arranque sin conexión). Ofrece reintentar en vez de colgarse.
function LoadError({ onRetry, onSignOut }) {
  const { t } = usePreferences()
  const [retrying, setRetrying] = useState(false)
  const retry = async () => {
    setRetrying(true)
    try {
      await onRetry()
    } finally {
      setRetrying(false)
    }
  }
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-app px-8 text-center">
      <p className="max-w-[280px] text-body text-ink-soft">
        {t('gate.loadError')}
      </p>
      <button
        onClick={retry}
        disabled={retrying}
        className="btn btn-secondary disabled:opacity-50"
      >
        {retrying ? t('common.retrying') : t('common.retry')}
      </button>
      {/* Salida: sin esto, quien queda atascado no puede ni cerrar sesión. */}
      {onSignOut && (
        <button
          type="button"
          onClick={onSignOut}
          className="min-h-11 px-2 text-body font-medium text-ink-soft"
        >
          {t('gate.signOut')}
        </button>
      )}
    </div>
  )
}

export default function Gate({ children }) {
  const { loading, session, profile, profileError, refreshProfile, signOut } = useAuth()
  const { pathname, search } = useLocation()
  const joiningFromInvite = pathname === '/join' && new URLSearchParams(search).has('code')
  // Recién unido: el alta por invitación aterriza en la sala del grupo.
  const inGroup = pathname.startsWith('/grupos/')
  // Va a sus grupos: el plan no se le pone en el camino (se ofrece al abrir Hoy).
  const toGroups = inGroup || pathname === '/grupos' || pathname === '/join'
  // Re-render al terminar los extras sin recargar. La bandera persistida es POR
  // USUARIO (lib/sessionFlags.js): una segunda cuenta en el mismo dispositivo no
  // hereda los pasos ya hechos por otra.
  const [extrasJustDone, setExtrasJustDone] = useState(false)
  const extrasDone = extrasJustDone || isExtrasDone(session?.user?.id, profile)
  // Permite atravesar el paso 2 sin plan personal para adoptar luego el de un
  // grupo. Al completar extras, EXTRAS_DONE_KEY conserva que el onboarding ya
  // terminó; antes de eso, una recarga vuelve a ofrecer la elección.
  const [planStepDone, setPlanStepDone] = useState(false)

  // Si alguien exploró y eligió plan en la bienvenida pero terminó ENTRANDO a una
  // cuenta que ya tiene plan activo, esa elección pendiente se descarta: nunca
  // pisamos un plan en curso desde el flujo de exploración (ver lib/pendingPlan.js).
  const hasActivePlan = Boolean(profile?.active_plan_id)
  useEffect(() => {
    if (hasActivePlan) clearPendingPlan()
  }, [hasActivePlan])

  if (loading) return <Preparing />
  if (!session) return <Step><AuthFlow /></Step>

  // Hay sesión pero el perfil no cargó ni hay caché: reintento, no cuelgue.
  if (profileError) {
    return <LaunchReady><LoadError onRetry={refreshProfile} onSignOut={signOut} /></LaunchReady>
  }

  // Sesión recién creada: el trigger crea el profile; mientras llega, splash.
  if (!profile) return <Preparing />

  // El nombre solo hace falta para los grupos: se pide al llegar por invitación.
  if (!profile.display_name && joiningFromInvite) return <Step><AskName /></Step>
  // El plan elegido ANTES de crear la cuenta se aplica aunque los extras ya figuren
  // hechos (p. ej. una segunda cuenta en el mismo dispositivo).
  const hasPendingPlan = Boolean(readPendingPlan())
  if (
    !profile.active_plan_id &&
    !planStepDone &&
    !joiningFromInvite &&
    ((!extrasDone && !toGroups) || hasPendingPlan)
  ) {
    return (
      <Step>
        <ChoosePlanOnboarding onSkip={() => setPlanStepDone(true)} />
      </Step>
    )
  }
  // En el navegador del iPhone este paso manda a instalar la app y salir: primero se
  // une (Join y Grupos, en children) y el paso aparece después, ya en el grupo. Al
  // revés, quien seguía las instrucciones perdía la invitación.
  if (!extrasDone && !(toGroups && !inGroup && isIOSBrowser())) {
    return (
      <Step>
        <OnboardingExtras joined={inGroup} onDone={() => setExtrasJustDone(true)} />
      </Step>
    )
  }

  return <LaunchReady>{children}</LaunchReady>
}
