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
// Por eso este paso solo tiene pantalla para quien llegó invitado desde el navegador del
// iPhone: a esa persona no se le explicó cómo instalar antes de entrar (al resto sí, y Hoy
// lo vuelve a ofrecer). En cualquier otro caso se completa solo, sin mostrar nada.

// `joined`: llegó por invitación y ya es parte del grupo; se lo dice, así instala la
// app sabiendo que no pierde nada.
export default function OnboardingExtras({ onDone, joined = false }) {
  const { updateProfile, user } = useAuth()
  const { t } = usePreferences()
  const showAddToHome = joined && isIOSBrowser()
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
      title={t('onboarding.extras.joinedTitle')}
      sub={t('onboarding.extras.joinedSub')}
    >
      <NumberedSteps steps={[t('onboarding.extras.step1'), t('onboarding.extras.step2')]} icon={<ShareIcon size={22} />} />
      <button type="button" className="btn btn-primary mt-10" onClick={finish}>
        {t('onboarding.extras.toGroup')}
      </button>
    </Step>
  )
}
