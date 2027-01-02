import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { getPlans, peekGroupByCode } from '../../lib/db.js'
import { codeFromText } from '../../lib/inviteCode.js'
import { planName } from '../../lib/planLabels.js'
import { readPendingPlan, savePendingPlan } from '../../lib/pendingPlan.js'
import { clearPendingCode, readPendingCode, savePendingCode } from '../../lib/pendingCode.js'
import PlanCatalog from '../../components/PlanCatalog.jsx'
import { classifySendError } from '../../lib/authErrors.js'
import { ShareIcon } from '../../components/icons.jsx'
import { isIOS, isIOSBrowser, isInAppBrowser, isStandalone } from '../../lib/platform.js'
import { recordFunnel } from '../../lib/diag.js'
import { parseLandingEntry, initialAuthStep, initialMode, planFromSearch, saveLeaderIntent } from '../../lib/landingEntry.js'
import InviteCodeForm from '../../components/InviteCodeForm.jsx'
import { inputStyle } from '../../components/formStyles.js'
import Step, { NumberedSteps } from './Step.jsx'

// Bienvenida + auth por código de email (documento maestro §5.8, README pantalla 8).
// Pasos locales: 'welcome' → ('install', solo iPhone en el navegador) →
// 'explore' (catálogo SIN cuenta) → 'form' → 'code'.
// La cuenta se pide en el momento del compromiso, no en la puerta: primero se
// elige el plan (queda pendiente en localStorage y el onboarding lo aplica al
// terminar), o se ve a qué grupo te invitaron (/join?code → peek sin sesión).
// Sin contraseña → sin recuperación.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Espera entre pedidos de código: sin ella, tocar "reenviar" varias veces agota el
// límite de envíos del servidor.
const RESEND_COOLDOWN = 30

// La portada: un campo entero de color con una sola frase. Azul como la tapa de Hoy; con
// una invitación, en el verde de los grupos, así se ve que te llamó alguien.
function Cover({ invite = false, children, foot }) {
  return (
    <div className={invite ? 'tone-green' : 'on-cover'} style={{ background: invite ? 'var(--tone-bg)' : 'var(--cover)', color: invite ? 'var(--tone-ink)' : '#FFFFFF' }}>
      {/* Safari pinta la zona de la hora con lo que está pegado arriba (ver .today-top). */}
      <div className="sticky top-0 h-1.5" style={{ backgroundColor: invite ? 'var(--tone-bg)' : 'var(--cover)' }} />
      <div className="relative mx-auto -mt-1.5 flex min-h-[100dvh] max-w-content flex-col px-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        {!invite && (
          <span
            aria-hidden="true"
            className="absolute left-7 top-0 w-7"
            style={{ height: 'calc(env(safe-area-inset-top) + 76px)', background: 'var(--ribbon)', clipPath: 'polygon(0 0,100% 0,100% 100%,50% calc(100% - 13px),0 100%)' }}
          />
        )}
        <div className="flex flex-1 flex-col justify-center pb-8 pt-28">
          <p className="text-row font-semibold">Lee Tu Biblia</p>
          {children}
        </div>
        <div className="space-y-2">{foot}</div>
      </div>
    </div>
  )
}

const COVER_TITLE = 'mt-4 text-balance break-words text-[clamp(2.75rem,15vw,4.5rem)] font-bold leading-[0.98] tracking-[-0.045em]'

export default function AuthFlow() {
  const { signInWithEmail, verifyEmailCode, sessionExpired } = useAuth()
  const { t, locale } = usePreferences()
  const spanish = String(locale).startsWith('es') // la página está solo en español
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  // Llegada desde una landing pública (/?from=info|lideres|ayuda) y/o invitación
  // (/join?code): ver lib/landingEntry.js.
  const entry = parseLandingEntry(search)
  const landingFrom = entry.from
  const inviteCode =
    pathname === '/join' ? codeFromText(new URLSearchParams(search).get('code')).trim() : ''
  // Si la app se recargó mientras la persona buscaba el código en Mail, se
  // reabre en el paso del código (ver lib/pendingCode.js).
  const [restored] = useState(() => readPendingCode())
  // Venía de una invitación y la app se reabrió por la dirección principal: se vuelve a
  // la del grupo, que es la que lo suma al entrar.
  useEffect(() => {
    if (restored?.invite && !inviteCode) navigate(`/join?code=${encodeURIComponent(restored.invite)}`, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Quien viene de una landing ya decidió empezar: se saltea la bienvenida genérica
  // y va al siguiente paso útil (en iPhone, instalar primero; si no, los planes).
  // Con un plan ya elegido por el enlace (/?plan=marcos) va derecho a guardar su lectura: ni
  // bienvenida, ni lista de planes, ni instalar (eso se ofrece al terminar).
  const linkedPlan = inviteCode || restored || sessionExpired ? null : planFromSearch(search)
  const [firstStep] = useState(() =>
    linkedPlan ? 'form' : initialAuthStep({ restored, inviteCode, sessionExpired, entry, iosBrowser: isIOSBrowser() })
  )
  const skippedWelcome = !restored && firstStep !== 'welcome'
  const [step, setStep] = useState(firstStep)
  const [mode, setMode] = useState(restored ? restored.mode : initialMode(firstStep, entry)) // 'signup' | 'login'
  const [formOrigin, setFormOrigin] = useState(linkedPlan ? 'explore' : 'welcome') // adónde vuelve el ‹ del form
  // plan elegido antes de la cuenta (al recargar, sale del plan pendiente guardado)
  const [pendingName, setPendingName] = useState(() => (restored ? readPendingPlan()?.name ?? null : null))
  const [email, setEmail] = useState(restored ? restored.email : '')
  const [code, setCode] = useState('')
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState(null)
  const [resent, setResent] = useState(false)
  const [cooldown, setCooldown] = useState(() =>
    restored ? Math.max(0, RESEND_COOLDOWN - Math.floor((Date.now() - restored.sentAt) / 1000)) : 0
  )

  useEffect(() => {
    if (cooldown <= 0) return
    const id = setTimeout(() => setCooldown((n) => n - 1), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  useEffect(() => {
    if (!linkedPlan) return
    let alive = true
    const pick = (plan) => {
      if (!alive) return
      // Sin señal, o el plan no está: que elija de la lista.
      if (!plan) return setStep((s) => (s === 'form' ? 'explore' : s))
      savePendingPlan({ planId: plan.id, name: planName(t, plan) })
      setPendingName(planName(t, plan))
    }
    getPlans()
      .then((plans) => pick(plans.find((p) => p.slug === linkedPlan)))
      .catch(() => pick(null))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedPlan])
  // Eligió otra cosa de la lista: el plan del enlace ya no manda.
  const dropLinkedPlan = () => linkedPlan && navigate('/', { replace: true })

  // Invitación a grupo (/join?code=X): vista previa sin sesión — solo nombre y
  // cantidad de miembros (RPC anónima, migración 0032). Si la consulta
  // falla (sin red), la bienvenida queda genérica y Join.jsx resuelve tras entrar.
  // Si el código no existe se dice acá, antes de pedir correo, código y nombre.
  const [peek, setPeek] = useState(null) // { code, group } ya consultado
  const invite = peek?.code === inviteCode ? peek.group : null
  const inviteMissing = Boolean(inviteCode) && peek?.code === inviteCode && !peek.group

  useEffect(() => {
    if (!inviteCode) return
    let alive = true
    peekGroupByCode(inviteCode)
      .then((g) => {
        if (alive) setPeek({ code: inviteCode, group: g })
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [inviteCode])

  // La respuesta llegó cuando ya estaba en el formulario: si todavía no escribió nada,
  // vuelve a la bienvenida, que explica qué pasó con el enlace.
  useEffect(() => {
    if (inviteMissing && !email) setStep((s) => (s === 'form' ? 'welcome' : s))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteMissing])

  // Embudo de onboarding (/admin): cada pantalla cuenta una vez por dispositivo.
  // Quien vuelve con la sesión vencida no es una persona nueva: no se cuenta.
  // La app instalada en iPhone tampoco cuenta la bienvenida: para instalarla hubo
  // que pasar por el navegador, que ya la contó (con otro id, porque no
  // comparten almacenamiento) y la persona aparecería dos veces.
  // Saltear la bienvenida no saca a la persona del embudo: «llegó» igual (con su
  // `from`), para que los porcentajes de /admin sigan comparando lo mismo.
  useEffect(() => {
    const countWelcome = !sessionExpired && !(isIOS() && isStandalone())
    if ((step === 'welcome' || skippedWelcome) && countWelcome) {
      recordFunnel('ob_welcome', {
        invite: Boolean(inviteCode),
        from: landingFrom,
        ...(skippedWelcome ? { skipped_welcome: true } : {}),
      })
    }
    if (step === 'install') recordFunnel('ob_install_step', { in_app: isInAppBrowser(), from: landingFrom })
    if (step === 'explore') recordFunnel('ob_explore', { from: landingFrom })
  }, [step, sessionExpired, inviteCode, landingFrom, skippedWelcome])

  // «Crear mi grupo» desde /lideres (o ?intent=lider): se recuerda hasta terminar el
  // alta; entonces la app lleva a Grupos con la hoja de crear abierta (ver
  // components/LeaderIntentRedirect.jsx). Con «Entrar» (ya tiene cuenta) no aplica.
  useEffect(() => {
    if (!entry.leader || entry.login || inviteCode) return
    try {
      saveLeaderIntent(localStorage)
    } catch {
      /* sin localStorage: simplemente cae en Hoy */
    }
  }, [entry.leader, entry.login, inviteCode])

  const valid = EMAIL_RE.test(email.trim())

  async function handleSend({ resend = false } = {}) {
    if (!valid || sending || (resend && cooldown > 0)) return
    setSending(true)
    setError(null)
    setResent(false)
    // En "ingresar" no creamos la cuenta si no existe: así un correo mal tipeado
    // no genera una cuenta nueva en silencio.
    const { error } = await signInWithEmail(email.trim(), { createIfMissing: mode === 'signup' })
    setSending(false)
    if (error) {
      // Decir la verdad: sin red o con límite de envíos NO es "no existe la cuenta".
      const kind = classifySendError(error, { mode, online: navigator.onLine })
      setError(
        kind === 'offline'
          ? t('onboarding.auth.offline')
          : kind === 'rateLimited'
            ? t('onboarding.auth.rateLimited')
            : kind === 'notFound'
              ? t('onboarding.auth.loginNotFound')
              : t('onboarding.auth.sendError')
      )
      return
    }
    if (mode === 'signup') recordFunnel('ob_code_sent', { invite: Boolean(invite) })
    savePendingCode({ email: email.trim(), mode, invite: inviteCode })
    setCode('')
    setCooldown(RESEND_COOLDOWN)
    setResent(resend)
    setStep('code')
  }

  // Supabase permite códigos de 6 a 10 dígitos (configurable). No fijamos 6.
  const codeValid = code.length >= 6 && code.length <= 10

  async function handleVerify() {
    const token = code.trim()
    if (!codeValid || verifying) return
    setVerifying(true)
    setError(null)
    const { error } = await verifyEmailCode(email.trim(), token)
    setVerifying(false)
    if (error) {
      setError(t('onboarding.auth.codeError'))
      return
    }
    clearPendingCode()
    if (mode === 'signup') recordFunnel('ob_code_verified')
    // onAuthStateChange detecta la sesión y el Gate avanza solo.
  }

  // Volver al formulario (‹ o «usá otro correo»): ese código ya no se espera.
  function backToForm() {
    clearPendingCode()
    setStep('form')
  }

  function goToForm(nextMode, origin) {
    setMode(nextMode)
    setFormOrigin(origin)
    setStep('form')
  }

  // «Empezar» de la bienvenida.
  // Invitación: derecho al registro (el plan se resuelve con el grupo).
  // La ruta sale del código en la URL, no de la vista previa: esa llega después
  // (o falla) y el botón no puede cambiar de destino bajo el dedo.
  // Sin invitación: primero explorar los planes, la cuenta después.
  // En iPhone, antes que nada, instalar: la app de inicio no comparte sesión con
  // el navegador y la cuenta se crearía dos veces. (No con invitación: instalar
  // desde /join podría perder el código.)
  function startOnboarding() {
    if (inviteCode) goToForm('signup', 'welcome')
    else setStep(isIOSBrowser() ? 'install' : 'explore')
  }

  const goToLogin = () => goToForm('login', 'welcome')

  // ---- Invitación con un código que no existe ----
  if (step === 'welcome' && inviteMissing) {
    return (
      <Step title={t('grupos.notFound')} sub={`${t('join.linkExpired')} ${t('join.askLeader')}`}>
        <div className="mt-8">
          <InviteCodeForm />
        </div>
        <div className="mt-auto pt-10">
          <button type="button" className="btn btn-secondary" onClick={goToLogin}>
            {t('onboarding.auth.haveAccount')}
          </button>
          <button
            type="button"
            className="text-action text-accent-ink"
            onClick={() => {
              navigate('/', { replace: true })
              setStep(isIOSBrowser() ? 'install' : 'explore')
            }}
          >
            {t('onboarding.auth.startAlone')}
          </button>
        </div>
      </Step>
    )
  }

  // ---- Bienvenida ----
  if (step === 'welcome') {
    return (
      <Cover
        invite={Boolean(inviteCode)}
        foot={
          // Con la sesión vencida es alguien que ya tiene cuenta: «Ingresá» es el botón
          // grande y crear una cuenta queda en el secundario.
          <>
            <button type="button" className="btn btn-primary" onClick={sessionExpired ? goToLogin : startOnboarding}>
              {sessionExpired ? t('onboarding.auth.login') : inviteCode ? t('onboarding.auth.inviteCta') : t('onboarding.auth.start')}
            </button>
            {!inviteCode && !sessionExpired && spanish && (
              <Link to="/quien-es-jesus" state={{ from: { to: '/', label: t('common.back') } }} className="btn btn-secondary block">
                {t('gospel.title')}
              </Link>
            )}
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-center text-row font-semibold"
              onClick={sessionExpired ? startOnboarding : goToLogin}
            >
              {sessionExpired
                ? inviteCode
                  ? t('onboarding.auth.inviteCta')
                  : t('onboarding.auth.createAccount')
                : t('onboarding.auth.haveAccount')}
            </button>
          </>
        }
      >
        {inviteCode ? (
          <>
            {/* El nombre llega después (o no llega, sin red): la frase sirve igual sin él. */}
            {invite && <p className="mt-8 text-section">{t('onboarding.auth.inviteLead')}</p>}
            <h1 className={COVER_TITLE}>{invite ? invite.name : t('onboarding.auth.inviteGeneric')}</h1>
            <p className="mt-5 text-section leading-relaxed">
              {invite?.member_count >= 2 && `${t('onboarding.auth.inviteMembers', { count: invite.member_count })} `}
              {t('onboarding.auth.inviteText')}
            </p>
          </>
        ) : (
          <>
            <h1 className={COVER_TITLE}>{t('onboarding.auth.coverTitle')}</h1>
            <p className="mt-6 text-section leading-relaxed">{t('onboarding.auth.coverText')}</p>
          </>
        )}
        {/* Había una sesión en este dispositivo y ya no es válida. */}
        {sessionExpired && (
          <p className="mt-6 text-row font-semibold" role="status">
            {t('onboarding.auth.sessionExpired')}
          </p>
        )}
      </Cover>
    )
  }

  // ---- Instalar primero (iPhone en el navegador) ----
  if (step === 'install') {
    return (
      <Step title={t('onboarding.install.title')} sub={t('onboarding.install.text')} onBack={() => setStep('welcome')}>
        {isInAppBrowser() ? (
          <p className="mt-8 rounded-[22px] bg-accent-tint p-5 text-row leading-relaxed text-ink">{t('onboarding.install.inApp')}</p>
        ) : (
          <NumberedSteps
            steps={[t('onboarding.extras.step1'), t('onboarding.extras.step2'), t('onboarding.install.step3')]}
            icon={<ShareIcon size={22} />}
          />
        )}
        <div className="mt-auto pt-10">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              recordFunnel('ob_install_skip')
              setStep('explore')
            }}
          >
            {t('onboarding.install.continue')}
          </button>
        </div>
      </Step>
    )
  }

  // ---- Explorar planes (sin cuenta todavía) ----
  if (step === 'explore') {
    // Al volver del formulario con ‹, el catálogo reaparece con lo que ya se había
    // elegido, marcado.
    const picked = readPendingPlan()
    return (
      <Step title={t('planes.ask')} sub={t('onboarding.choosePlan.subtitle')} onBack={() => setStep('welcome')}>
        <PlanCatalog
          onStart={(plan) => {
            dropLinkedPlan()
            savePendingPlan({ planId: plan.id, name: planName(t, plan) })
            recordFunnel('ob_plan_chosen', { plan_id: plan.id })
            setPendingName(planName(t, plan))
            goToForm('signup', 'explore')
          }}
          initialSelected={picked?.planId ?? null}
        />

        <button
          type="button"
          className="text-action mt-4 text-accent-ink"
          onClick={() => {
            dropLinkedPlan()
            savePendingPlan({ skipped: true })
            recordFunnel('ob_plan_chosen', { skipped: true })
            setPendingName(null)
            goToForm('signup', 'explore')
          }}
        >
          {t('onboarding.auth.exploreLater')}
        </button>
      </Step>
    )
  }

  // ---- Ingresar código ----
  if (step === 'code') {
    return (
      <Step
        title={t('onboarding.auth.checkEmail')}
        sub={
          <p>
            {t('onboarding.auth.sentCodePre')}
            <span className="break-words font-semibold text-ink">{email.trim()}</span>
            {t('onboarding.auth.sentCodePost')}
          </p>
        }
        onBack={backToForm}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleVerify()
          }}
          className="mt-8"
        >
          <label htmlFor="auth-code" className="mb-2 block text-callout font-semibold text-ink">
            {t('onboarding.auth.codeLabel')}
          </label>
          <input
            id="auth-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={10}
            placeholder={t('onboarding.auth.codePlaceholder')}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))}
            className="w-full rounded-input px-4 py-4 text-center text-[2.125rem] font-bold tracking-[0.18em] outline-none placeholder:text-section placeholder:font-normal placeholder:tracking-normal"
            style={inputStyle}
          />
          {error && <p className="mt-2 text-body text-danger" role="alert">{error}</p>}

          <button
            type="submit"
            disabled={!codeValid || verifying}
            aria-busy={verifying}
            className="btn btn-primary mt-4"
          >
            {verifying ? t('onboarding.auth.verifying') : t('onboarding.auth.enter')}
          </button>
        </form>

        {/* No llegó: pedir otro, mirar en spam o corregir el correo. */}
        <section className="mt-8">
          <h2 className="text-row font-semibold text-ink">{t('onboarding.auth.notArrived')}</h2>
          <p className="mt-1 text-body leading-relaxed text-ink-soft" role="status">
            {resent ? t('onboarding.auth.resent') : t('onboarding.auth.spamHint')}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-6">
            <button
              type="button"
              className="min-h-11 text-body font-semibold text-accent-ink disabled:text-ink-soft"
              onClick={() => handleSend({ resend: true })}
              disabled={sending || cooldown > 0}
            >
              {sending ? t('onboarding.auth.resending') : cooldown > 0 ? t('onboarding.auth.resendIn', { n: cooldown }) : t('onboarding.auth.resendCode')}
            </button>
            <button type="button" onClick={backToForm} className="min-h-11 text-body font-semibold text-accent-ink">
              {t('onboarding.auth.useAnotherEmail')}
            </button>
          </div>
        </section>
      </Step>
    )
  }

  // ---- Formulario (crear / ingresar) ----
  const isSignup = mode === 'signup'
  // El registro llega con contexto: qué se va a guardar con esta cuenta.
  const signupContext = isSignup
    ? invite
      ? t('onboarding.auth.signupForGroup', { group: invite.name })
      : pendingName
        ? t('onboarding.auth.signupForPlan', { plan: pendingName })
        : null
    : null
  return (
    <Step
      title={isSignup ? t('onboarding.auth.emailAsk') : t('onboarding.auth.loginTitle')}
      sub={[signupContext, t('onboarding.auth.passwordlessNote')].filter(Boolean).join(' ')}
      onBack={() => setStep(formOrigin)}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSend()
        }}
        className="mt-8"
      >
        <label htmlFor="auth-email" className="mb-2 block text-callout font-semibold text-ink">
          {t('onboarding.auth.emailLabel')}
        </label>
        <input
          id="auth-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoFocus
          placeholder={t('onboarding.auth.emailPlaceholder')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-input px-4 py-4 text-section outline-none"
          style={inputStyle}
        />
        {error && <p className="mt-2 text-body text-danger" role="alert">{error}</p>}

        <button
          type="submit"
          disabled={!valid || sending}
          aria-busy={sending}
          className="btn btn-primary mt-4"
        >
          {sending ? t('onboarding.auth.sending') : t('onboarding.auth.sendCode')}
        </button>
      </form>

      <button
        type="button"
        className="mt-6 min-h-11 text-center text-callout text-ink-soft"
        onClick={() => {
          setError(null)
          setMode(isSignup ? 'login' : 'signup')
        }}
      >
        {isSignup ? t('onboarding.auth.haveAccountQ') : t('onboarding.auth.newQ')}
        <span className="font-semibold text-accent-ink">
          {isSignup ? t('onboarding.auth.login') : t('onboarding.auth.createOne')}
        </span>
      </button>
    </Step>
  )
}
