import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { useAuth } from '../lib/auth.jsx'
import { useInstallPrompt } from '../hooks/useInstallPrompt.js'
import { deleteAccount } from '../lib/db.js'
import ChoiceList from '../components/ChoiceList.jsx'
import RoomRow from '../components/RoomRow.jsx'
import { ROWS } from '../components/rowStyles.js'
import Switch from '../components/Switch.jsx'
import { useMyTime } from '../hooks/useMyTime.js'
import { useReading } from '../hooks/useReading.js'
import { OPEN_WHATS_NEW_EVENT } from '../lib/whatsNew.js'
import BackLink from '../components/BackLink.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import InlineError from '../components/InlineError.jsx'
import DeveloperSection from './DeveloperSection.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import AvatarCropper from '../components/AvatarCropper.jsx'
import ThanksCard from '../components/ThanksCard.jsx'
import { activeMaterials } from '../lib/materials.js'
import { planName } from '../lib/planLabels.js'
import { avatarBlob, removeAvatarFile, uploadAvatar } from '../lib/avatar.js'
import { saveOrRevert } from '../lib/saveWithRevert.js'
import { BellIcon, InstallIcon, ShareIcon } from '../components/icons.jsx'
import { subscribeToPush, unsubscribeFromPush, getTimezone, pushStatus, watchPushStatus, repairSubscription } from '../lib/push.js'
import { settlePending } from '../lib/offline.js'
import { APP_VERSION_LABEL } from '../lib/appVersion.js'
import NameSheet from '../components/NameSheet.jsx'
import { inputStyle } from '../components/formStyles.js'
import SectionLabel from '../components/SectionLabel.jsx'

// Ajustes (documento maestro §5.7, README pantalla 7). Acento y tema persisten en
// profiles (vía updateProfile) además de aplicarse en vivo. Recordatorio: mejor
// esfuerzo (sin prometer hora fija en iOS). Eliminar cuenta: borrado en cascada.

// Las pantallas de Ajustes.
const SECTIONS = ['lectura', 'avisos', 'apariencia', 'app', 'cuenta']

// Un ajuste que se prende o se apaga: qué es, qué hace y el interruptor a la derecha.
// `error` vive en la propia fila: el resultado aparece donde ocurrió el toque, no
// al pie de la tarjeta.
function Row({ title, subtitle, control, error }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-row font-semibold leading-snug text-ink">{title}</p>
        {subtitle && <p className="mt-0.5 text-body leading-snug text-ink-soft">{subtitle}</p>}
        <InlineError message={error} />
      </div>
      {control}
    </div>
  )
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}
function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  )
}

// Un solo aviso arriba de la sección cuando los avisos no pueden llegar a ESTE
// dispositivo (los interruptores son de la cuenta: encendidos, parecía que todo
// andaba). `problem`: 'default' | 'denied' | 'unsupported' | 'error' | 'no-key'.
function PushNotice({ problem, busy, onActivate, noticeRef }) {
  const { t } = usePreferences()
  const needsInstall = problem === 'unsupported' && isIOS() && !isStandalone()
  const text = {
    default: t('ajustes.push.notOnHere'),
    denied: t('ajustes.push.blockedHelp'),
    unsupported: needsInstall ? t('ajustes.push.unsupportedIOS') : t('ajustes.push.unsupported'),
    'no-key': t('ajustes.push.noKey'),
    error: t('ajustes.push.generic'),
  }[problem]
  return (
    <section ref={noticeRef} tabIndex={-1} className="mt-6 rounded-[28px] bg-accent-tint p-5 outline-none" aria-labelledby="push-notice-title">
      <div className="flex items-start gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-accent-ink"
          aria-hidden="true"
        >
          <BellIcon size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="push-notice-title" className="text-row font-semibold text-ink">
            {t('ajustes.push.noticeTitle')}
          </h2>
          <div className="mt-1 text-body leading-snug text-ink" role="status">
            <p>{text}</p>
            {needsInstall && (
              <ol className="mt-1 list-decimal pl-5">
                <li>{t('onboarding.extras.step1')}</li>
                <li>{t('onboarding.extras.step2')}</li>
              </ol>
            )}
          </div>
        </div>
      </div>
      {(problem === 'default' || problem === 'error') && (
        <button type="button" className="btn btn-primary mt-4" onClick={onActivate} disabled={busy} aria-busy={busy}>
          {busy ? t('reminderOffer.activating') : t('ajustes.push.turnOn')}
        </button>
      )}
    </section>
  )
}

export default function Ajustes() {
  const {
    accent, setAccent, accents, themePref, setTheme, resolvedMode, locale, setLocale, locales,
    bibleProvider, setBibleProvider, bibleProviders, t, textSize, setTextSize,
  } = usePreferences()
  const { user, profile, updateProfile, signOut } = useAuth()
  const { canInstall, promptInstall } = useInstallPrompt()
  const { section } = useParams()
  const { pathname } = useLocation()

  // El plan viene de useReading, igual que en Hoy: así mientras carga o sin red no se
  // afirma «no tenés plan».
  const reading = useReading()
  const plan = reading.hasPlan ? reading.plan : null
  const [shared, setShared] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteError, setDeleteError] = useState(false)
  // Cerrar sesión: null | { pending } — cuántos marcados sin sincronizar se perderían.
  const [confirmSignOut, setConfirmSignOut] = useState(null)
  const [nameOpen, setNameOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [askingSignOut, setAskingSignOut] = useState(false) // subiendo lo pendiente antes de preguntar
  const [signOutError, setSignOutError] = useState(false)
  // Guardado de un ajuste: cuál está guardando y cuál falló (para mostrar el error
  // en su fila y deshabilitar solo ese control).
  const [savingKey, setSavingKey] = useState(null)
  // Valores recién tocados que todavía esperan al servidor: el switch se mueve ya
  // (optimista) y vuelve solo si el guardado falla.
  const [pending, setPending] = useState({})
  const [failedKey, setFailedKey] = useState(null)
  // Foto de perfil: subiendo/quitando y si falló.
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [avatarError, setAvatarError] = useState(false)
  const photoInput = useRef(null)
  const [cropFile, setCropFile] = useState(null) // la foto elegida, en la hoja de recorte

  // Recordatorio (best-effort) — refleja el perfil.
  const reminderOn = !!(pending.reminder_enabled ?? profile?.reminder_enabled)
  const reminderTime = profile?.reminder_time?.slice(0, 5) || '07:00'
  const reflectionsOn = !!(pending.reflections_enabled ?? profile?.reflections_enabled)
  const [myTime, setMyTime] = useMyTime(user?.id)
  const shareReadingOn = !!(pending.share_reading ?? profile?.share_reading)

  // Guarda un ajuste con reversión: si falla, `revert` deshace el cambio local y
  // se marca la fila para mostrar el error. Optimista pero honesto (canon).
  async function persist(key, patch, revert) {
    setSavingKey(key)
    setFailedKey(null)
    setPending((p) => ({ ...p, ...patch }))
    const ok = await saveOrRevert(() => updateProfile(patch), revert)
    setPending((p) => {
      const n = { ...p }
      for (const k of Object.keys(patch)) delete n[k]
      return n
    })
    setSavingKey(null)
    if (!ok) setFailedKey(key)
    return ok
  }
  const errorFor = (key) => (failedKey === key ? t('common.saveError') : null)

  // Compartir lectura con grupos (Fase 3). Al activarlo, guardamos también la
  // timezone para que el "leyó hoy" del grupo se calcule en tu hora local.
  function toggleShareReading() {
    const next = !shareReadingOn
    const patch = { share_reading: next }
    if (next) {
      const tz = getTimezone()
      if (tz) patch.timezone = tz
    }
    persist('share', patch)
  }

  // Persistencia: aplica en vivo (hook) + guarda en profiles.
  // Si el guardado falla se vuelve al valor anterior: si no, ProfilePrefSync lo
  // revertiría en silencio en la próxima carga del perfil.
  function pickAccent(key) {
    const prev = accent
    setAccent(key)
    persist('accent', { accent_color: key }, () => setAccent(prev))
  }
  function pickTheme(key) {
    const prev = themePref
    setTheme(key)
    persist('theme', { theme_pref: key }, () => setTheme(prev))
  }
  function pickLocale(key) {
    const prev = locale
    setLocale(key)
    persist('locale', { locale: key }, () => setLocale(prev))
  }
  function pickBibleProvider(key) {
    const prev = bibleProvider
    setBibleProvider(key)
    persist('provider', { bible_provider: key }, () => setBibleProvider(prev))
  }
  const TEXT_SIZES = [
    { key: 'normal', label: t('ajustes.textSize.normal') },
    { key: 'large', label: t('ajustes.textSize.large') },
    { key: 'larger', label: t('ajustes.textSize.larger') },
  ]
  const THEMES = [
    { key: 'auto', label: t('ajustes.theme.auto') },
    { key: 'light', label: t('ajustes.theme.light') },
    { key: 'dark', label: t('ajustes.theme.dark') },
  ]

  // La subscripción Web Push es del dispositivo y la comparten el recordatorio y
  // los avisos de grupo. Solo la borramos cuando se apagan los dos; así apagar el
  // recordatorio no mata los avisos de grupo (ni al revés).
  const groupNotifOn = pending.group_prayer_notifications_enabled ?? profile?.group_prayer_notifications_enabled ?? true

  // ¿Pueden llegar avisos a ESTE dispositivo? Los switches vienen del perfil, no
  // del aparato. Solo se mira: mostrar el aviso no cambia ninguna preferencia.
  const [push, setPush] = useState(pushStatus)
  // Con permiso pero sin poder suscribir ('error' | 'no-key'): tampoco llega nada.
  const [pushFailed, setPushFailed] = useState(null)
  const [pushTried, setPushTried] = useState(false) // se quiso encender un aviso y no se pudo
  const [pushBusy, setPushBusy] = useState(false)
  const pushNoticeRef = useRef(null)
  const wantsAlerts = Boolean(profile) && (reminderOn || groupNotifOn)
  const pushProblem = !wantsAlerts && !pushTried ? null : push !== 'granted' ? push : pushFailed

  useEffect(() => {
    if (section !== 'avisos') return
    setPush(pushStatus())
    setPushTried(false)
    return watchPushStatus(setPush)
  }, [section])

  // Permiso dado (acá o desde los ajustes del teléfono): si falta la suscripción
  // de este dispositivo, se crea sola; si no se puede, el aviso lo dice.
  useEffect(() => {
    if (section !== 'avisos' || push !== 'granted' || !wantsAlerts || !user?.id) return
    let alive = true
    repairSubscription(user.id).then((ok) => {
      if (alive) setPushFailed(ok ? null : 'error')
    })
    return () => {
      alive = false
    }
  }, [section, push, wantsAlerts, user?.id])

  // Pide el permiso y suscribe; el resultado se ve en el aviso de arriba.
  async function activatePush() {
    const res = await subscribeToPush(user.id)
    const failed = res.reason === 'error' || res.reason === 'no-key' ? res.reason : null
    setPush(pushStatus())
    setPushFailed(failed)
    if (res.ok) setPushTried(false)
    return res.ok
  }
  async function turnOnPushHere() {
    if (pushBusy) return
    setPushBusy(true)
    await activatePush()
    setPushBusy(false)
  }
  // Encender un aviso que no va a llegar: el switch no se mueve y la vista (y el
  // lector de pantalla) va al aviso que explica por qué.
  function showPushNotice() {
    setPushTried(true)
    setTimeout(() => {
      pushNoticeRef.current?.focus({ preventScroll: true })
      pushNoticeRef.current?.scrollIntoView({ block: 'center' })
    }, 0)
  }

  async function toggleReminder() {
    const next = !reminderOn
    if (next) {
      // Activar = pedir permiso y suscribir. Si falla, NO encendemos el switch:
      // mostramos por qué en vez de mentir que está activo.
      setSavingKey('reminder')
      if (!(await activatePush())) {
        setSavingKey(null)
        showPushNotice()
        return
      }
      await persist('reminder', { reminder_enabled: true, reminder_time: reminderTime + ':00' })
    } else {
      const ok = await persist('reminder', { reminder_enabled: false, reminder_time: reminderTime + ':00' })
      // Solo se borra la suscripción si el apagado quedó guardado.
      if (ok && !groupNotifOn) await unsubscribeFromPush(user.id)
    }
  }
  // La hora se edita en un borrador local: en el selector de escritorio cada
  // dígito dispara un `change`, y guardar (y deshabilitar el campo) a cada uno
  // cortaba la edición. Se guarda al salir del campo o 600 ms después del último
  // cambio, y solo si difiere de lo guardado.
  const [timeDraft, setTimeDraft] = useState(null)
  const timeTimer = useRef(null)
  function commitTime(value) {
    clearTimeout(timeTimer.current)
    if (!value || value === reminderTime) {
      setTimeDraft(null)
      return
    }
    persist('time', { reminder_enabled: reminderOn, reminder_time: value + ':00' }).then(() => setTimeDraft(null))
  }
  function changeTime(value) {
    setTimeDraft(value)
    clearTimeout(timeTimer.current)
    timeTimer.current = setTimeout(() => commitTime(value), 600)
  }

  // Avisos de pedidos del grupo (opt-out; default true). Al activar, aseguramos la
  // subscripción a push para que lleguen aunque no use el recordatorio diario.
  async function toggleGroupNotif() {
    const next = !groupNotifOn
    if (next) {
      setSavingKey('group')
      if (!(await activatePush())) {
        setSavingKey(null)
        showPushNotice()
        return
      }
      await persist('group', { group_prayer_notifications_enabled: true })
    } else {
      const ok = await persist('group', { group_prayer_notifications_enabled: false })
      if (ok && !reminderOn) await unsubscribeFromPush(user.id)
    }
  }

  async function shareApp() {
    const url = window.location.origin
    const text = t('ajustes.shareInviteText')
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Lee Tu Biblia', text, url })
      } catch {
        // El usuario canceló — no hacer nada.
      }
    } else {
      try {
        await navigator.clipboard.writeText(url)
        setShared(true)
        setTimeout(() => setShared(false), 2000)
      } catch {
        window.prompt(t('ajustes.copyPrompt'), url)
      }
    }
  }

  async function handleInstall() {
    if (installing || !canInstall) return
    setInstalling(true)
    await promptInstall()
    setInstalling(false)
  }

  // Cerrar sesión borra la caché offline y la cola de marcados: antes de pedir la
  // confirmación se intenta sincronizar, y si queda algo se avisa cuánto se pierde.
  async function askSignOut() {
    if (!user) return
    setSignOutError(false)
    setAskingSignOut(true)
    const pending = await settlePending(user.id)
    setAskingSignOut(false)
    setConfirmSignOut({ pending })
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      const { error } = await signOut()
      if (error) setSignOutError(true)
    } finally {
      setSigningOut(false)
      setConfirmSignOut(null)
    }
  }

  // Foto de perfil: se recorta y achica acá mismo (≈20 KB) y se sube a tu
  // carpeta; el perfil guarda la URL. Quitarla vuelve a la inicial.
  function pickPhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user) return
    setAvatarError(false)
    setCropFile(file)
  }
  // "Usar foto" en la hoja de recorte: el cuadrado elegido, achicado y subido.
  // Devuelve true si quedó: la hoja se cierra sola, con su salida (onClose).
  async function savePhoto(rect) {
    if (!cropFile || !user) return false
    setAvatarBusy(true)
    setAvatarError(false)
    try {
      const blob = await avatarBlob(cropFile, rect)
      const url = await uploadAvatar(user.id, blob)
      const { error } = await updateProfile({ avatar_url: url })
      if (error) throw error
      return true
    } catch {
      // La hoja queda abierta, con el encuadre: se puede reintentar sin rehacerlo.
      setAvatarError(true)
      return false
    } finally {
      setAvatarBusy(false)
    }
  }
  async function removePhoto() {
    if (!user) return
    setAvatarBusy(true)
    setAvatarError(false)
    try {
      await removeAvatarFile(user.id)
      const { error } = await updateProfile({ avatar_url: null })
      if (error) throw error
    } catch {
      setAvatarError(true)
    } finally {
      setAvatarBusy(false)
    }
  }

  async function handleDelete() {
    setDeleteError(false)
    setDeleting(true)
    try {
      await deleteAccount()
      // La foto, recién con la cuenta borrada: si eso falla, no se pierde nada. La sesión
      // todavía vale para borrarla; se insiste, porque después ya no habría cómo.
      if (profile?.avatar_url) {
        const remove = () => removeAvatarFile(user.id)
        await remove().catch(remove).catch(remove).catch(() => {})
      }
      await signOut()
      // El Gate vuelve a Bienvenida al quedar sin sesión.
    } catch {
      setDeleting(false)
      setConfirmDelete(false)
      setDeleteError(true)
    }
  }

  const shelf = activeMaterials(profile)

  // Resúmenes del índice: lo que hoy tenés elegido en cada sección.
  const themeLabel = THEMES.find((x) => x.key === themePref)?.label
  const localeLabel = locales.find((x) => x.key === locale)?.label
  const planValue = !reading.hasPlan ? t('ajustes.elegir') : plan ? planName(t, plan) : null
  const titles = {
    lectura: t('myTime.section'),
    avisos: t('ajustes.section.avisos'),
    apariencia: t('ajustes.section.apariencia'),
    app: t('ajustes.section.app'),
    cuenta: t('ajustes.section.cuenta'),
  }
  const here = { from: { to: pathname, label: section ? titles[section] : t('nav.ajustes') } }

  // «Tu manera de leer» estaba repartida en dos: la dirección vieja sigue andando.
  if (section === 'manera') return <Navigate to="/ajustes/lectura" replace />
  if (section && !SECTIONS.includes(section)) return <Navigate to="/ajustes" replace />

  return (
    <div className="pt-2 lg:mx-auto lg:max-w-content">
      {/* Ajustes cuelga de Hoy (engranaje en su header). Es un índice: cada
          sección abre su propia pantalla, con "‹ Ajustes" para volver. */}
      {section ? (
        <>
          <BackLink to="/ajustes" label={t('nav.ajustes')} />
          <h1 className="mt-3 text-screen font-bold text-ink">{titles[section]}</h1>
        </>
      ) : (
        <>
          <BackLink to="/" label={t('nav.hoy')} />
          <h1 className="mt-3 text-screen font-bold text-ink">{t('nav.ajustes')}</h1>
        </>
      )}

      {!section && (
        <>
          {/* Tu perfil, arriba: quién sos y la puerta a tu cuenta. */}
          <div className="mt-5">
            <RoomRow
              to="/ajustes/cuenta"
              lead={<UserAvatar name={profile?.display_name || user?.email} url={profile?.avatar_url} size={64} tone="solid" />}
              title={<span className="text-detail font-bold tracking-tight">{profile?.display_name || t('ajustes.tuNombre')}</span>}
              sub={<span className="block truncate">{user?.email}</span>}
            />
          </div>

          <section className="mt-7">
            <SectionLabel className="mb-0">{t('ajustes.section.tuLectura')}</SectionLabel>
            <div className={ROWS}>
              <RoomRow
                to="/lecturas"
                state={here}
                title={t('ajustes.idx.plan')}
                sub={[planValue, shelf.length ? t('library.onShelf', { count: shelf.length }) : null].filter(Boolean).join(' · ')}
              />
              <RoomRow to="/ajustes/lectura" title={titles.lectura} sub={t('ajustes.idx.manner')} />
              <RoomRow to="/ajustes/avisos" title={titles.avisos} sub={reminderOn ? t('ajustes.idx.reminderAt', { time: reminderTime }) : t('ajustes.idx.reminderOff')} />
            </div>
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('ajustes.section.laApp')}</SectionLabel>
            <div className={ROWS}>
              <RoomRow to="/ajustes/apariencia" title={titles.apariencia} sub={[t(`accent.${accent}`), themeLabel, localeLabel].filter(Boolean).join(' · ')} />
              <RoomRow to="/ajustes/app" title={titles.app} sub={t('ajustes.idx.appSummary')} />
            </div>
          </section>

          {/* La invitación a donar, a la vista y agradecida (debajo de las secciones). */}
          <ThanksCard className="mt-9" />
        </>
      )}

      {section === 'lectura' && (
        <>
          <section className="mt-8">
            <SectionLabel className="mb-0">{t('ajustes.proveedorBiblia')}</SectionLabel>
            <ChoiceList label={t('ajustes.proveedorBiblia')} options={bibleProviders} value={bibleProvider} onChange={pickBibleProvider} />
            <InlineError message={errorFor('provider')} className="mt-2" />
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('ajustes.section.diario')}</SectionLabel>
            <div className={ROWS}>
              <Row
                title={t('ajustes.diarioTitle')}
                subtitle={t('ajustes.diarioHelp')}
                error={errorFor('diario')}
                control={
                  <Switch
                    on={reflectionsOn}
                    onChange={() => persist('diario', { reflections_enabled: !reflectionsOn })}
                    label={t('ajustes.diarioTitle')}
                    busy={savingKey === 'diario'}
                  />
                }
              />
              <RoomRow to="/progreso?vista=camino" state={here} title={t('ajustes.seeNotes')} sub={t('ajustes.seeNotesHelp')} />
            </div>
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('myTime.title')}</SectionLabel>
            <div className={ROWS}>
              <Row
                title={t('myTime.settingTitle')}
                subtitle={t('myTime.settingHelp')}
                control={<Switch on={myTime.enabled} onChange={() => setMyTime({ enabled: !myTime.enabled })} label={t('myTime.settingTitle')} />}
              />
              {/* Siempre visibles, atenuadas si Mi tiempo está apagado: así la lista no
                  salta de alto al encender o apagar. */}
              <Row
                title={t('myTime.includeNote')}
                subtitle={reflectionsOn ? t('myTime.includeNoteHelp') : t('myTime.includeNoteOff')}
                control={
                  <Switch
                    on={myTime.note && reflectionsOn}
                    onChange={() => setMyTime({ note: !myTime.note })}
                    label={t('myTime.includeNote')}
                    disabled={!myTime.enabled || !reflectionsOn}
                  />
                }
              />
              <Row
                title={t('myTime.includePrayer')}
                subtitle={t('myTime.includePrayerHelp')}
                control={<Switch on={myTime.prayer} onChange={() => setMyTime({ prayer: !myTime.prayer })} label={t('myTime.includePrayer')} disabled={!myTime.enabled} />}
              />
            </div>
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('ajustes.lectura.sharing')}</SectionLabel>
            <div className={ROWS}>
              <Row
                title={t('ajustes.compartirLectura')}
                subtitle={t('ajustes.compartirLecturaHelp')}
                error={errorFor('share')}
                control={<Switch on={shareReadingOn} onChange={toggleShareReading} label={t('ajustes.compartirLecturaLabel')} busy={savingKey === 'share'} />}
              />
            </div>
          </section>
        </>
      )}

      {section === 'avisos' && (
        <>
          {pushProblem && <PushNotice problem={pushProblem} busy={pushBusy} onActivate={turnOnPushHere} noticeRef={pushNoticeRef} />}
          <section className="mt-8">
            <SectionLabel className="mb-0">{t('ajustes.section.tuLectura')}</SectionLabel>
            <div className={ROWS}>
              <Row
                title={t('ajustes.section.recordatorio')}
                subtitle={t('ajustes.reminderHelp')}
                error={errorFor('reminder')}
                control={<Switch on={reminderOn} onChange={toggleReminder} label={t('ajustes.section.recordatorio')} busy={savingKey === 'reminder'} />}
              />
              {reminderOn && (
                <div className="py-3">
                  <div className="flex items-center justify-between gap-4">
                    <label htmlFor="reminder-time" className="text-row font-semibold text-ink">{t('ajustes.hora')}</label>
                    <input
                      id="reminder-time"
                      type="time"
                      value={timeDraft ?? reminderTime}
                      onChange={(e) => changeTime(e.target.value)}
                      onBlur={(e) => commitTime(e.target.value)}
                      className="min-h-12 rounded-input px-3.5 text-section font-semibold tabular-nums outline-none"
                      style={inputStyle}
                    />
                  </div>
                  <InlineError message={errorFor('time')} />
                </div>
              )}
            </div>
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('nav.oracion')}</SectionLabel>
            <div className={ROWS}>
              <Row
                title={t('ajustes.pedidosNuevos')}
                subtitle={t('ajustes.avisosGrupoHelp')}
                error={errorFor('group')}
                control={<Switch on={groupNotifOn} onChange={toggleGroupNotif} label={t('ajustes.avisosGrupoLabel')} busy={savingKey === 'group'} />}
              />
              {/* «Recordarme revisar pedidos» (prayer_followup_enabled) no se ofrece: ninguna
                  función manda ese aviso todavía. La preferencia guardada queda como está. */}
            </div>
          </section>
        </>
      )}

      {section === 'apariencia' && (
        <>
          <section className="mt-8">
            <SectionLabel className="mb-3">{t('ajustes.section.acento')}</SectionLabel>
            {/* Cómo queda: la tapa de Hoy en ese color, con su cinta. */}
            <div aria-hidden="true" className="on-cover relative overflow-hidden rounded-[22px] px-5 pb-5 pt-12" style={{ background: 'var(--cover)' }}>
              <span className="absolute left-5 top-0 h-9 w-4" style={{ background: 'var(--ribbon)', clipPath: 'polygon(0 0,100% 0,100% 100%,50% calc(100% - 7px),0 100%)' }} />
              <p className="text-[1.75rem] font-bold leading-tight tracking-tight text-white">{t('ajustes.coverSample')}</p>
              <p className="mt-1 text-callout text-white">{t(`accent.${accent}`)}</p>
            </div>
            {/* Color chico (32px) en un área táctil de 48. */}
            <div className="-mx-1.5 mt-3 grid grid-cols-4 gap-y-1 sm:grid-cols-8">
              {accents.map((a) => {
                const selected = a.key === accent
                const swatch = resolvedMode === 'dark' ? a.dark : a.light
                return (
                  <button
                    key={a.key}
                    type="button"
                    aria-label={t(`accent.${a.key}`)}
                    aria-pressed={selected}
                    title={t(`accent.${a.key}`)}
                    onClick={() => pickAccent(a.key)}
                    className="flex h-12 items-center justify-center"
                  >
                    <span
                      className="block h-8 w-8 rounded-full transition-transform duration-base ease-spring"
                      style={{ backgroundColor: swatch, boxShadow: selected ? '0 0 0 3px var(--bg-app), 0 0 0 5.5px var(--accent-ink)' : 'none' }}
                    />
                  </button>
                )
              })}
            </div>
            <InlineError message={errorFor('accent')} className="mt-2" />
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('ajustes.textSize')}</SectionLabel>
            <ChoiceList label={t('ajustes.textSize')} options={TEXT_SIZES} value={textSize} onChange={setTextSize} />
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('ajustes.section.tema')}</SectionLabel>
            <ChoiceList label={t('ajustes.section.tema')} options={THEMES} value={themePref} onChange={pickTheme} />
            <InlineError message={errorFor('theme')} className="mt-2" />
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('ajustes.idioma')}</SectionLabel>
            <ChoiceList label={t('ajustes.idioma')} options={locales} value={locale} onChange={pickLocale} />
            <InlineError message={errorFor('locale')} className="mt-2" />
          </section>
        </>
      )}

      {section === 'app' && (
        <>
          <section className="mt-8">
            <SectionLabel className="mb-0">{t('ajustes.section.ayuda')}</SectionLabel>
            <div className={ROWS}>
              <RoomRow to="/ayuda" state={here} title={`${t('ajustes.guiaApp')}${locale !== 'es' ? t('ajustes.guideInSpanish') : ''}`} sub={t('ajustes.ayudaHelp')} />
              {/* Las novedades de la versión, para volver a verlas cuando quieras. */}
              <RoomRow onClick={() => window.dispatchEvent(new Event(OPEN_WHATS_NEW_EVENT))} title={t('whatsNew.settingsRow')} sub={t('whatsNew.settingsHelp')} />
              <RoomRow to="/privacidad" state={here} title={`${t('ajustes.privacidad')}${locale !== 'es' ? t('ajustes.guideInSpanish') : ''}`} sub={t('ajustes.privacidadHelp')} />
            </div>
          </section>

          <section className="mt-9">
            <SectionLabel className="mb-0">{t('ajustes.section.compartir')}</SectionLabel>
            <div className={ROWS}>
              <RoomRow
                onClick={shareApp}
                title={t('ajustes.compartirApp')}
                sub={t('ajustes.compartirHelp')}
                end={<span className="shrink-0 text-body font-semibold text-accent-ink">{shared ? t('ajustes.copiado') : <ShareIcon size={20} />}</span>}
              />
              {canInstall && (
                <RoomRow
                  onClick={handleInstall}
                  disabled={installing}
                  title={t('ajustes.installApp')}
                  sub={t('ajustes.installHelp')}
                  end={<span className="shrink-0 text-body font-semibold text-accent-ink">{installing ? t('ajustes.installing') : <InstallIcon size={20} />}</span>}
                />
              )}
            </div>
          </section>

          {/* Quién hace la app: donar, sugerir, avisar un error. Vive en su propio
              componente (DeveloperSection) con sus dos hojas. */}
          <section className="mt-9">
            <SectionLabel>{t('ajustes.section.dev')}</SectionLabel>
            <DeveloperSection />
          </section>
        </>
      )}

      {section === 'cuenta' && (
        <>
          <div className="mt-6 flex items-center gap-5">
            <UserAvatar name={profile?.display_name || user?.email} url={profile?.avatar_url} size={88} tone="solid" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-detail font-bold leading-tight tracking-tight text-ink">{profile?.display_name || t('ajustes.tuNombre')}</p>
              <p className="mt-0.5 truncate text-body text-ink-soft">{user?.email}</p>
            </div>
          </div>
          <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={pickPhoto} aria-label={t('ajustes.photo.add')} />
          <InlineError message={avatarError && !cropFile ? t('ajustes.photo.error') : null} className="mt-2" />
          <div className={`mt-5 border-t border-hairline ${ROWS}`}>
            <RoomRow onClick={() => setNameOpen(true)} title={t('ajustes.nameChange')} sub={t('ajustes.nameHelp')} />
            <RoomRow
              onClick={() => photoInput.current?.click()}
              disabled={avatarBusy}
              title={avatarBusy ? t('ajustes.photo.saving') : profile?.avatar_url ? t('ajustes.photo.change') : t('ajustes.photo.add')}
              sub={t('ajustes.photo.help')}
            />
            {profile?.avatar_url && !avatarBusy && <RoomRow onClick={removePhoto} title={t('ajustes.photo.removeLong')} end={null} />}
            <RoomRow onClick={askSignOut} disabled={askingSignOut} title={askingSignOut ? t('onboarding.extras.finishing') : t('ajustes.cerrarSesion')} end={null} />
          </div>
          <InlineError message={signOutError ? t('ajustes.signOutError') : null} className="mt-2" />
          {/* Eliminar la cuenta va aparte: es irreversible y no debe quedar a un toque
              de distancia de "Cerrar sesión". */}
          <button type="button" onClick={() => setConfirmDelete(true)} disabled={deleting} className="mt-10 min-h-11 text-left text-callout font-semibold text-danger">
            {deleting ? t('ajustes.eliminando') : t('ajustes.eliminarCuenta')}
          </button>
          <InlineError message={deleteError ? t('ajustes.deleteError') : null} className="mt-1" />
        </>
      )}

      {!section && <p className="mt-8 text-center text-meta text-ink-soft">{t('ajustes.version', { version: APP_VERSION_LABEL })}</p>}

      {cropFile && (
        <AvatarCropper
          file={cropFile}
          busy={avatarBusy}
          error={avatarError ? t('ajustes.photo.error') : null}
          onCancel={() => {
            if (avatarBusy) return
            setCropFile(null)
            setAvatarError(false)
          }}
          onConfirm={savePhoto}
          onClose={() => {
            setCropFile(null)
            setAvatarError(false)
          }}
        />
      )}

      {nameOpen && (
        <NameSheet
          initial={profile?.display_name ?? ''}
          onSave={(display_name) => persist('name', { display_name })}
          onClose={() => setNameOpen(false)}
        />
      )}

      {confirmSignOut && (
        <ConfirmDialog
          title={t('ajustes.signOutTitle')}
          message={
            confirmSignOut.pending > 0
              ? t('ajustes.signOutPending', { count: confirmSignOut.pending })
              : t('ajustes.signOutConfirm')
          }
          confirmLabel={t('ajustes.cerrarSesion')}
          danger={confirmSignOut.pending > 0}
          busy={signingOut}
          onConfirm={handleSignOut}
          onCancel={() => setConfirmSignOut(null)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t('ajustes.deleteTitle')}
          message={t('ajustes.deleteMessage')}
          confirmLabel={t('ajustes.eliminar')}
          danger
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  )
}
