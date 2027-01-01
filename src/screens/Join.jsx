import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { useAuth } from '../lib/auth.jsx'
import { joinGroupAndRead } from '../lib/db.js'
import { codeFromText } from '../lib/inviteCode.js'
import BackLink from '../components/BackLink.jsx'
import InviteCodeForm from '../components/InviteCodeForm.jsx'
import { PeopleIcon } from '../components/icons.jsx'

// Aterrizaje del enlace de invitación: app/join?code=XXXX (documento maestro §5.6).
// Si el usuario ya está logueado, lo une al grupo y lo manda al detalle. Si llega
// sin sesión, el Gate lo lleva por onboarding primero (la URL /join?code se
// conserva) y al terminar cae acá y se une. Idempotente desde la UI.
//
// Es la primera pantalla que ve un invitado frío (llega del WhatsApp de su
// líder): en el verde de los grupos mientras entra y, si el código venció,
// el campo para escribir otro ahí mismo.

export default function Join() {
  const [params] = useSearchParams()
  const code = codeFromText(params.get('code')).trim()
  const { t } = usePreferences()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [status, setStatus] = useState('joining') // joining | notfound | error
  const tried = useRef(null) // último código intentado: un intento por código

  const join = useCallback(() => {
    setStatus('joining')
    joinGroupAndRead(code, profile)
      .then((g) => (g ? navigate(`/grupos/${g.id}`, { replace: true }) : setStatus('notfound')))
      .catch(() => setStatus('error'))
  }, [code, navigate, profile])

  useEffect(() => {
    if (!code || !profile || tried.current === code) return
    tried.current = code
    join()
  }, [code, join, profile])

  // Sin código en el enlace no hay nada que intentar: se pide directamente.
  const view = code ? status : 'notfound'

  if (view === 'joining') {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center text-center" role="status">
        <span className="tone-green flex h-20 w-20 items-center justify-center rounded-full bg-accent-tint text-accent-ink" aria-hidden="true">
          <PeopleIcon size={34} />
        </span>
        <h1 className="mt-6 text-section font-semibold text-ink">{t('join.joining')}</h1>
      </div>
    )
  }

  const missing = view === 'notfound'
  return (
    <div className="pt-2">
      <BackLink to="/grupos" label={t('nav.grupos')} />
      <h1 className="mt-3 text-balance text-screen font-bold text-ink">
        {missing ? (code ? t('grupos.notFound') : t('grupos.joinTitle')) : t('grupos.joinError')}
      </h1>
      {missing ? (
        <>
          <p className="mb-7 mt-3 text-row leading-relaxed text-ink-soft">
            {code ? `${t('join.linkExpired')} ${t('join.askLeader')}` : t('grupos.joinHelp')}
          </p>
          <InviteCodeForm />
        </>
      ) : (
        <button type="button" onClick={join} className="btn btn-primary btn-start mt-7">
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}
