import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { joinGroupByCode } from '../lib/db.js'
import { codeFromText } from '../lib/inviteCode.js'
import BrandMark from '../components/BrandMark.jsx'
import InviteCodeForm from '../components/InviteCodeForm.jsx'

// Aterrizaje del enlace de invitación: app/join?code=XXXX (documento maestro §5.6).
// Si el usuario ya está logueado, lo une al grupo y lo manda al detalle. Si llega
// sin sesión, el Gate lo lleva por onboarding primero (la URL /join?code se
// conserva) y al terminar cae acá y se une. Idempotente desde la UI.
//
// Es la primera pantalla que ve un invitado frío (llega del WhatsApp de su
// líder): lleva la identidad de la app —logo + nombre— y, si el código venció,
// el campo para escribir otro ahí mismo.

function Wordmark() {
  return (
    <>
      <BrandMark size={64} />
      <p className="mt-4 text-row font-semibold tracking-tight text-ink">Lee Tu Biblia</p>
    </>
  )
}

export default function Join() {
  const [params] = useSearchParams()
  const code = codeFromText(params.get('code')).trim()
  const { t } = usePreferences()
  const navigate = useNavigate()
  const [status, setStatus] = useState('joining') // joining | notfound | error
  const tried = useRef(null) // último código intentado: un intento por código

  const join = useCallback(() => {
    setStatus('joining')
    joinGroupByCode(code)
      .then((g) => (g ? navigate(`/grupos/${g.id}`, { replace: true }) : setStatus('notfound')))
      .catch(() => setStatus('error'))
  }, [code, navigate])

  useEffect(() => {
    if (!code || tried.current === code) return
    tried.current = code
    join()
  }, [code, join])

  // Sin código en el enlace no hay nada que intentar: se pide directamente.
  const view = code ? status : 'notfound'

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-content flex-col items-center justify-center px-8 text-center">
      <Wordmark />

      {view === 'joining' && (
        <h1 className="mt-8 text-body text-ink-soft">{t('join.joining')}</h1>
      )}

      {view === 'notfound' && (
        <>
          <h1 className="mt-7 text-section font-semibold leading-snug text-ink">
            {code ? t('grupos.notFound') : t('grupos.joinTitle')}
          </h1>
          <p className="mb-6 mt-2 text-body leading-relaxed text-ink-soft">
            {code ? `${t('join.linkExpired')} ${t('join.askLeader')}` : t('grupos.joinHelp')}
          </p>
          <InviteCodeForm />
          <Link to="/grupos" className="text-action mt-2 text-accent-ink">
            {t('oracion.goToGroups')}
          </Link>
        </>
      )}

      {view === 'error' && (
        <>
          <h1 className="mt-8 max-w-[300px] text-row font-semibold leading-snug text-ink">{t('grupos.joinError')}</h1>
          <button type="button" onClick={join} className="btn btn-primary mt-7">
            {t('common.retry')}
          </button>
          <Link to="/grupos" className="text-action mt-2 text-accent-ink">
            {t('oracion.goToGroups')}
          </Link>
        </>
      )}
    </div>
  )
}
