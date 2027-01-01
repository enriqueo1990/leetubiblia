import { useEffect, useRef } from 'react'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { markExtrasDone } from '../../lib/sessionFlags.js'
import { recordFunnel } from '../../lib/diag.js'
import { isIOSBrowser } from '../../lib/platform.js'
import { ShareIcon } from '../../components/icons.jsx'
import Preparing from '../../components/Preparing.jsx'
import Step, { NumberedSteps } from './Step.jsx'

// Cierre del onboarding (documento maestro §5.8). Se marca una sola vez por
// cuenta (profiles.onboarded_at, con respaldo local en lib/sessionFlags.js) y
// después aterriza en Hoy.
//
// El recordatorio ya no se pide acá: se ofrece en Hoy después de la primera
// lectura marcada (components/ReminderOffer.jsx), con la hora real de lectura.
// Por eso este paso solo tiene pantalla en el navegador del iPhone, para
// explicar cómo instalar la app (sin ella no hay recordatorio ni lectura sin
// conexión). En cualquier otro caso se completa solo, sin mostrar nada.

// `joined`: llegó por invitación y ya es parte del grupo; se lo dice, así instala la
// app sabiendo que no pierde nada.
export default function OnboardingExtras({ onDone, joined = false }) {
  const { updateProfile, user, profile } = useAuth()
  const { t } = usePreferences()
  const showAddToHome = isIOSBrowser()
  const finished = useRef(false)

  function finish() {
    if (finished.current) return
    finished.current = true
    markExtrasDone(user?.id)
    recordFunnel('ob_extras_done', { ios_browser: showAddToHome })
    // Marca de la cuenta: no bloquea; si falla queda la bandera local.
    updateProfile({ onboarded_at: new Date().toISOString() }).catch(() => {})
    onDone?.()
  }

  useEffect(() => {
    if (!showAddToHome) finish()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!showAddToHome) return <Preparing />

  return (
    <Step
      title={joined ? t('onboarding.extras.joinedTitle') : t('onboarding.extras.addToHomeTitle')}
      sub={joined ? t('onboarding.extras.joinedSub') : t('onboarding.extras.addToHomeDescIOS')}
    >
      <NumberedSteps steps={[t('onboarding.extras.step1'), t('onboarding.extras.step2')]} icon={<ShareIcon size={22} />} />
      <button type="button" className="btn btn-primary mt-10" onClick={finish}>
        {joined
          ? t('onboarding.extras.toGroup')
          : profile?.active_plan_id
            ? t('onboarding.extras.gotIt')
            : t('onboarding.extras.continue')}
      </button>
    </Step>
  )
}
