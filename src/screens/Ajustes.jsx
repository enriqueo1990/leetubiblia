import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { useAuth } from '../lib/auth.jsx'
import { useInstallPrompt } from '../hooks/useInstallPrompt.js'
import {
  deleteAccount,
  dayNumberFor,
  startDateForDay,
  markDaysRead,
  unmarkDaysFrom,
} from '../lib/db.js'
import Segmented from '../components/Segmented.jsx'
import Switch from '../components/Switch.jsx'
import { useMyTime } from '../hooks/useMyTime.js'
import { useReading } from '../hooks/useReading.js'
import { OPEN_WHATS_NEW_EVENT } from '../lib/whatsNew.js'
import BackLink from '../components/BackLink.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import InlineError from '../components/InlineError.jsx'
import RetryError from '../components/RetryError.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import DeveloperSection from './DeveloperSection.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import AvatarCropper from '../components/AvatarCropper.jsx'
import BookCover from '../components/BookCover.jsx'
import ThanksCard from '../components/ThanksCard.jsx'
import { activeMaterials, getMaterial } from '../lib/materials.js'
import { planName } from '../lib/planLabels.js'
import { avatarBlob, removeAvatarFile, uploadAvatar } from '../lib/avatar.js'
import { saveOrRevert } from '../lib/saveWithRevert.js'
import { BellIcon, BookIcon, CheckIcon, InfoIcon, RowChevron, InstallIcon, PencilIcon, ShareIcon, SunIcon } from '../components/icons.jsx'
import { subscribeToPush, unsubscribeFromPush, getTimezone, pushStatus, watchPushStatus, repairSubscription } from '../lib/push.js'
import { exportJournal } from '../lib/exportJournal.js'
import { settlePending } from '../lib/offline.js'
import { APP_VERSION_LABEL } from '../lib/appVersion.js'
import NameSheet from '../components/NameSheet.jsx'
import { inputStyleOnCard } from '../components/formStyles.js'
import SectionLabel from '../components/SectionLabel.jsx'

// Ajustes (documento maestro §5.7, README pantalla 7). Acento y tema persisten en
// profiles (vía updateProfile) además de aplicarse en vivo. Recordatorio: mejor
// esfuerzo (sin prometer hora fija en iOS). Eliminar cuenta: borrado en cascada.

// Fila del índice de Ajustes: ícono en su baldosa, el nombre de la sección y,
// debajo, lo que hoy tenés elegido ahí (para saber sin entrar).
function IndexRow({ to, icon, title, summary }) {
  return (
    <Link to={to} className="flex min-h-[64px] items-center gap-3.5 px-4 py-3">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-inner bg-accent-tint text-accent-ink"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-callout text-ink">{title}</span>
        {summary && <span className="mt-0.5 block line-clamp-2 text-label leading-snug text-ink-soft">{summary}</span>}
      </span>
      <RowChevron />
    </Link>
  )
}

// Las secciones de Ajustes, en el orden del índice.
const SECTIONS = ['lectura', 'manera', 'avisos', 'apariencia', 'app', 'cuenta']

// Fila de lista agrupada (estilo iOS Settings): título + subtítulo explicativo
// dentro de la fila, control a la derecha. Reemplaza al patrón "una card por
// switch + ayuda suelta debajo" que apilaba cajas monótonas.
// `error` vive en la propia fila: el resultado aparece donde ocurrió el toque, no
// al pie de la tarjeta.
function Row({ title, subtitle, control, error }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-callout text-ink">{title}</p>
        {subtitle && <p className="mt-0.5 text-label leading-snug text-ink-soft">{subtitle}</p>}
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
    <section ref={noticeRef} tabIndex={-1} className="card mt-5 p-4 outline-none" aria-labelledby="push-notice-title">
      <div className="flex items-start gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink"
          aria-hidden="true"
        >
          <BellIcon size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="push-notice-title" className="text-row font-semibold text-ink">
            {t('ajustes.push.noticeTitle')}
          </h2>
          <div className="mt-1 text-meta leading-snug text-ink-soft" role="status">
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

  // El plan y su avance vienen de useReading, igual que en Hoy y Lecturas: así
  // mientras carga o sin red no se afirma «no tenés plan», y el día y el porcentaje
  // coinciden con los de las otras pantallas.
  const reading = useReading()
  const reloadReading = useRef(reading.reload)
  useEffect(() => {
    reloadReading.current = reading.reload
  }, [reading.reload])
  const plan = reading.hasPlan ? reading.plan : null
  const [shared, setShared] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteError, setDeleteError] = useState(false)
  // Cerrar sesión: null | { pending } — cuántos marcados sin sincronizar se perderían.
  const [confirmSignOut, setConfirmSignOut] = useState(null)
  const [confirmBack, setConfirmBack] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [askingSignOut, setAskingSignOut] = useState(false) // subiendo lo pendiente antes de preguntar
  const [signOutError, setSignOutError] = useState(false)
  const [dayInput, setDayInput] = useState('')
  const [savingDay, setSavingDay] = useState(false)
  const [savedDay, setSavedDay] = useState(false)
  // Exportar el diario: busy + resultado ('empty' | 'error' | 'downloaded').
  const [exporting, setExporting] = useState(false)
  const [exportNote, setExportNote] = useState(null)
  // Guardado de un ajuste: cuál está guardando y cuál falló (para mostrar el error
  // en su fila y deshabilitar solo ese control).
  const [savingKey, setSavingKey] = useState(null)
  // Valores recién tocados que todavía esperan al servidor: el switch se mueve ya
  // (optimista) y vuelve solo si el guardado falla.
  const [pending, setPending] = useState({})
  const [failedKey, setFailedKey] = useState(null)
  const [dayError, setDayError] = useState(null) // null | 'save' | 'marks'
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

  // Día actual del plan (según plan_start_date) y validación del día a fijar.
  const duration = plan?.duration_days ?? null
  const currentDay =
    plan && profile?.plan_start_date && duration
      ? Math.min(Math.max(dayNumberFor(profile.plan_start_date), 1), duration)
      : null
  const targetDay =
    dayInput && duration ? Math.max(1, Math.min(Number(dayInput), duration)) : null
  const dayChanges = targetDay != null && targetDay !== currentDay
  // Si el día se guardó pero fallaron las marcas, el campo ya coincide con el día
  // actual: «Actualizar» tiene que seguir disponible para poder reintentar.
  const canUpdateDay = dayChanges || (targetDay != null && dayError === 'marks')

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

  // Fijar el día actual del plan: mueve plan_start_date para que hoy sea ese día y
  // SINCRONIZA el progreso en ambos sentidos. "Voy en el día N" = días previos
  // leídos y día N en adelante sin leer. El backfill (markDaysRead) cubre adelantar;
  // la limpieza (unmarkDaysFrom) cubre volver atrás —sin ella, Hoy se quedaba en el
  // día viejo ya marcado (p. ej. ir del día 5 al 3 no movía Hoy).
  async function updatePlanDay() {
    if (!profile?.active_plan_id || targetDay == null || !user) return
    const planId = profile.active_plan_id
    setSavingDay(true)
    setDayError(null)
    const { error } = await updateProfile({ plan_start_date: startDateForDay(targetDay) })
    let marksFailed = false
    if (!error) {
      try {
        if (targetDay > 1) await markDaysRead(user.id, planId, targetDay - 1)
        await unmarkDaysFrom(user.id, planId, targetDay)
      } catch {
        // El día quedó fijado pero las marcas no: se avisa en vez de dejar un
        // atraso falso sin explicación.
        marksFailed = true
      }
    }
    setSavingDay(false)
    if (error || marksFailed) {
      setDayError(error ? 'save' : 'marks')
      return
    }
    setDayInput('')
    setSavedDay(true)
    // Las marcas cambiaron después de que useReading cargó con el nuevo inicio:
    // se vuelve a leer para que el porcentaje de la tarjeta del plan no quede viejo.
    // La recarga de este render todavía usa el inicio anterior: se pide la última.
    reloadReading.current()
  }

  // Exportar "Mi camino" como archivo de texto: las reflexiones son del
  // usuario y tienen que poder llevárselas (especialmente antes de borrar
  // la cuenta, o simplemente para atesorarlas fuera de la app).
  async function handleExportJournal() {
    if (exporting || !user) return
    setExporting(true)
    setExportNote(null)
    try {
      const res = await exportJournal(user.id, { t, locale })
      if (res === 'empty') setExportNote('empty')
      else if (res === 'downloaded') setExportNote('downloaded')
    } catch {
      setExportNote('error')
    } finally {
      setExporting(false)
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
      // La foto no queda huérfana en el almacenamiento.
      if (profile?.avatar_url) await removeAvatarFile(user.id).catch(() => {})
      await deleteAccount()
      await signOut()
      // El Gate vuelve a Bienvenida al quedar sin sesión.
    } catch {
      setDeleting(false)
      setConfirmDelete(false)
      setDeleteError(true)
    }
  }

  const fromAjustes = { to: '/ajustes/lectura', label: t('ajustes.section.lectura') }
  const shelf = activeMaterials(profile)

  // Resúmenes del índice: lo que hoy tenés elegido en cada sección.
  const themeLabel = THEMES.find((x) => x.key === themePref)?.label
  const localeLabel = locales.find((x) => x.key === locale)?.label
  const summaries = {
    lectura: [reading.hasPlan ? (plan ? planName(t, plan) : null) : t('ajustes.elegir'), shelf.length ? t('library.onShelf', { count: shelf.length }) : null].filter(Boolean).join(' · '),
    manera: [myTime.enabled ? t('myTime.title') : null, reflectionsOn ? t('ajustes.section.diario') : null].filter(Boolean).join(' · ') || t('ajustes.idx.mannerPlain'),
    avisos: reminderOn ? `${t('ajustes.section.recordatorio')} · ${reminderTime}` : t('ajustes.idx.reminderOff'),
    apariencia: [t(`accent.${accent}`), themeLabel, localeLabel].filter(Boolean).join(' · '),
    app: t('ajustes.idx.appSummary'),
  }
  const titles = {
    lectura: t('ajustes.section.lectura'),
    manera: t('myTime.section'),
    avisos: t('ajustes.section.avisos'),
    apariencia: t('ajustes.section.apariencia'),
    app: t('ajustes.section.laApp'),
    cuenta: t('ajustes.section.cuenta'),
  }
  const icons = {
    lectura: <BookIcon size={20} />,
    manera: <PencilIcon size={19} />,
    avisos: <BellIcon size={20} />,
    apariencia: <SunIcon size={20} />,
    app: <InfoIcon size={20} />,
  }

  if (section && !SECTIONS.includes(section)) return <Navigate to="/ajustes" replace />

  return (
    <div className="pt-2 lg:mx-auto lg:max-w-content">
      {/* Ajustes cuelga de Hoy (engranaje en su header). Es un índice: cada
          sección abre su propia pantalla, con "‹ Ajustes" para volver. */}
      {section ? (
        <>
          <BackLink to="/ajustes" label={t('nav.ajustes')} />
          <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{titles[section]}</h1>
        </>
      ) : (
        <>
          <BackLink to="/" label={t('nav.hoy')} />
          <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('nav.ajustes')}</h1>
        </>
      )}

      {!section && (
        <>
          {/* Tu perfil, arriba: quién sos y la puerta a tu cuenta. */}
          <Link to="/ajustes/cuenta" className="card mt-5 flex items-center gap-3.5 px-4 py-3.5">
            <UserAvatar name={profile?.display_name || user?.email} url={profile?.avatar_url} size={48} tone="solid" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-row font-semibold text-ink">{profile?.display_name || t('ajustes.tuNombre')}</span>
              <span className="block truncate text-label text-ink-soft">{user?.email}</span>
            </span>
            <RowChevron />
          </Link>

          <div className="card mt-4 divide-y divide-hairline">
            {SECTIONS.filter((k) => k !== 'cuenta').map((k) => (
              <IndexRow key={k} to={`/ajustes/${k}`} icon={icons[k]} title={titles[k]} summary={summaries[k]} />
            ))}
          </div>

          {/* La invitación a donar, a la vista y agradecida (debajo de las secciones). */}
          <ThanksCard className="mt-6" />
        </>
      )}

      {section === 'lectura' && (
        <div>
      {/* Lectura bíblica: tu plan, grande, con su avance; cambiarlo a un toque. */}
      <SectionLabel className="mt-7">{t('ajustes.lectura.bible')}</SectionLabel>
      {reading.hasPlan && !plan ? (
        reading.loading ? (
          <SkeletonRows count={2} twoLine />
        ) : (
          <RetryError message={t('lecturas.planLoadError')} onRetry={reading.reload} />
        )
      ) : (
        <div className="card divide-y divide-hairline">
          {plan ? (
            <Link to={`/planes/${plan.id}`} state={{ from: fromAjustes }} className="block px-4 py-4">
              <span className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-section font-semibold leading-snug text-ink">{planName(t, plan)}</span>
                <RowChevron />
              </span>
              {(reading.planFinished || (duration != null && reading.displayDay != null)) && (
                <>
                  <span className="mt-1 block text-label tabular-nums text-ink-soft">
                    {reading.planFinished
                      ? `✓ ${t('hoy.planCompleted')}`
                      : t('lecturas.planMeta', { day: reading.displayDay, total: duration, percent: reading.percent })}
                  </span>
                  <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-hairline">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${Math.max(2, reading.percent)}%`, backgroundColor: 'var(--accent)' }}
                    />
                  </span>
                </>
              )}
            </Link>
          ) : (
            <p className="px-4 py-4 text-body text-ink-soft">{t('lecturas.noPlan')}</p>
          )}
          <Link
            to="/planes"
            state={{ from: fromAjustes }}
            className="flex min-h-11 items-center justify-between px-4 py-3 text-callout font-medium text-accent-ink"
          >
            {plan ? t('lecturas.changePlan') : t('lecturas.choosePlan')}
            <span aria-hidden="true">›</span>
          </Link>
        </div>
      )}

      {/* Lecturas adicionales: tus materiales como un estante de portadas, y la
          Biblioteca para sumar más. */}
      <SectionLabel className="mt-7">{t('ajustes.lectura.extras')}</SectionLabel>
      <div className="card overflow-hidden">
        {shelf.length > 0 ? (
          <div className="flex gap-3 overflow-x-auto px-4 pb-3 pt-4 lg:flex-wrap lg:overflow-visible" style={{ scrollbarWidth: 'none' }}>
            {shelf.map((m) => (
              <Link
                key={m.slug}
                to={`/materiales/${m.slug}`}
                state={{ from: fromAjustes }}
                className="w-[104px] shrink-0"
                aria-label={getMaterial(m.slug)?.name ?? m.slug}
              >
                <BookCover slug={m.slug} size="sm" style={{ width: 104 }} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="px-4 pb-1 pt-4 text-body leading-snug text-ink-soft">{t('ajustes.lectura.extrasEmpty')}</p>
        )}
        <Link
          to="/materiales"
          state={{ from: fromAjustes }}
          className="flex min-h-11 items-center justify-between gap-3 border-t border-hairline px-4 py-3"
        >
          <span className="min-w-0">
            <span className="block text-callout font-medium text-accent-ink">
              {shelf.length > 0 ? t('ajustes.lectura.library') : t('ajustes.lectura.libraryEmpty')}
            </span>
            {shelf.length > 0 && <span className="block text-label text-ink-soft">{t('library.onShelf', { count: shelf.length })}</span>}
          </span>
          <RowChevron />
        </Link>
      </div>

      <SectionLabel className="mt-7">{t('ajustes.lectura.sharing')}</SectionLabel>
      <div className="card divide-y divide-hairline">
        <Row
          title={t('ajustes.compartirLectura')}
          subtitle={t('ajustes.compartirLecturaHelp')}
          error={errorFor('share')}
          control={
            <Switch
              on={shareReadingOn}
              onChange={toggleShareReading}
              label={t('ajustes.compartirLecturaLabel')}
              busy={savingKey === 'share'}
            />
          }
        />
      </div>

      {/* Fijar en qué día del plan vas (catch-up para quien ya venía leyendo). */}
      {currentDay != null && (
        <>
          <SectionLabel className="mt-7">{t('ajustes.section.queDia')}</SectionLabel>
          <div className="card p-4">
            <p className="text-body text-ink-soft">
              {t('ajustes.currentDay')}: <span className="font-semibold text-ink">{currentDay}</span>{' '}
              {t('ajustes.ofTotal', { total: duration })}
            </p>
            <p className="mt-1 text-label leading-snug text-ink-soft">
              {t('ajustes.dayPositionHelp')}
            </p>
            <label htmlFor="plan-day" className="sr-only">{t('ajustes.section.queDia')}</label>
            <input
              id="plan-day"
              type="text"
              inputMode="numeric"
              value={dayInput}
              onChange={(e) => {
                setDayInput(e.target.value.replace(/[^\d]/g, ''))
                setSavedDay(false)
              }}
              placeholder={t('ajustes.dayPlaceholder', { day: currentDay })}
              className="mt-3 w-full rounded-input px-4 py-3 text-callout outline-none"
              style={inputStyleOnCard}
            />
            {dayChanges && (
              <p className="mt-3 text-label text-ink-soft">
                {targetDay < currentDay
                  ? t('ajustes.dayChangeBack', { day: targetDay })
                  : t('ajustes.dayChangeForward', { day: targetDay })}
              </p>
            )}
            <button
              type="button"
              onClick={() => (targetDay < currentDay ? setConfirmBack(true) : updatePlanDay())}
              disabled={!canUpdateDay || savingDay}
              aria-busy={savingDay}
              className="btn btn-primary mt-3"
            >
              {savingDay ? '…' : t('ajustes.actualizar')}
            </button>
            {dayError && (
              <InlineError
                message={dayError === 'save' ? t('common.saveError') : t('ajustes.dayMarkError')}
                className="mt-2"
              />
            )}
            {savedDay && !dayInput && (
              <p className="mt-2 text-label text-accent-ink">
                ✓ {t('ajustes.daySaved', { day: currentDay })}
              </p>
            )}
          </div>
        </>
      )}
      <SectionLabel className="mt-7">{t('ajustes.proveedorBiblia')}</SectionLabel>
      <Segmented
        label={t('ajustes.proveedorBiblia')}
        options={bibleProviders}
        value={bibleProvider}
        onChange={pickBibleProvider}
      />
      <InlineError message={errorFor('provider')} className="mt-2" />
      <p className="mt-2 text-label leading-snug text-ink-soft">
        {t('ajustes.proveedorBibliaHelp')}
      </p>

        </div>
      )}

      {section === 'manera' && (
        <div>
      <SectionLabel className="mt-7">{t('myTime.title')}</SectionLabel>
      <div className="card divide-y divide-hairline">
        <Row
          title={t('myTime.title')}
          subtitle={t('myTime.settingHelp')}
          control={<Switch on={myTime.enabled} onChange={() => setMyTime({ enabled: !myTime.enabled })} label={t('myTime.title')} />}
        />
        {/* Siempre visibles, atenuadas si Mi tiempo está apagado: así la tarjeta no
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
      <p className="mt-2 text-label leading-snug text-ink-soft">{t('myTime.settingNote')}</p>
      <SectionLabel className="mt-7">{t('ajustes.section.diario')}</SectionLabel>
      <div className="card divide-y divide-hairline">
        <Row
          title={t('ajustes.section.diario')}
          subtitle={t('ajustes.diarioHelp')}
          error={errorFor('diario')}
          control={
            <Switch
              on={reflectionsOn}
              onChange={() => persist('diario', { reflections_enabled: !reflectionsOn })}
              label={t('ajustes.section.diario')}
              busy={savingKey === 'diario'}
            />
          }
        />
        <button
          type="button"
          onClick={handleExportJournal}
          disabled={exporting}
          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-callout text-ink">{t('ajustes.exportDiario')}</span>
            <span className="mt-0.5 block text-label leading-snug text-ink-soft">
              {t('ajustes.exportDiarioHelp')}
            </span>
          </span>
          <span
            className="flex shrink-0 items-center text-body font-medium text-accent-ink"
            style={{ opacity: exporting ? 0.5 : 1 }}
          >
            {exporting ? t('ajustes.exporting') : <ShareIcon size={18} />}
          </span>
        </button>
        {exportNote && (
          <p
            className="px-4 pb-3 text-label"
            role="status"
            style={{ color: exportNote === 'error' ? 'var(--danger)' : 'var(--text-soft)' }}
          >
            {exportNote === 'empty'
              ? t('ajustes.exportEmpty')
              : exportNote === 'error'
                ? t('ajustes.exportError')
                : t('ajustes.exportDownloaded')}
          </p>
        )}
      </div>
        </div>
      )}

      {section === 'avisos' && (
        <div>
      {pushProblem && (
        <PushNotice problem={pushProblem} busy={pushBusy} onActivate={turnOnPushHere} noticeRef={pushNoticeRef} />
      )}
      <SectionLabel className="mt-7">{t('ajustes.section.tuLectura')}</SectionLabel>
      <div className="card divide-y divide-hairline">
        <Row
          title={t('ajustes.section.recordatorio')}
          subtitle={t('ajustes.reminderHelp')}
          error={errorFor('reminder')}
          control={
            <Switch
              on={reminderOn}
              onChange={toggleReminder}
              label={t('ajustes.section.recordatorio')}
              busy={savingKey === 'reminder'}
            />
          }
        />
        {reminderOn && (
          <div className="px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="text-callout text-ink">{t('ajustes.hora')}</span>
              <input
                type="time"
                value={timeDraft ?? reminderTime}
                onChange={(e) => changeTime(e.target.value)}
                onBlur={(e) => commitTime(e.target.value)}
                aria-label={t('ajustes.hora')}
                className="min-h-11 rounded-input px-3 text-callout outline-none"
                style={inputStyleOnCard}
              />
            </div>
            <InlineError message={errorFor('time')} />
          </div>
        )}
      </div>

      <SectionLabel className="mt-7">{t('nav.oracion')}</SectionLabel>
      <div className="card divide-y divide-hairline">
        <Row
          title={t('ajustes.pedidosNuevos')}
          subtitle={t('ajustes.avisosGrupoHelp')}
          error={errorFor('group')}
          control={
            <Switch
              on={groupNotifOn}
              onChange={toggleGroupNotif}
              label={t('ajustes.avisosGrupoLabel')}
              busy={savingKey === 'group'}
            />
          }
        />
        {/* «Recordarme revisar pedidos» (prayer_followup_enabled) no se ofrece: ninguna
            función manda ese aviso todavía. La preferencia guardada queda como está. */}
      </div>

        </div>
      )}

      {section === 'apariencia' && (
        <div>
      <SectionLabel className="mt-7">{t('ajustes.section.acento')}</SectionLabel>
      {/* Swatch chico (28px) centrado en un área táctil de 44px: neto como en
          iOS, no círculos enormes que llenan la celda. */}
      <div className="card">
      <div className="grid grid-cols-4 gap-1 p-3 sm:grid-cols-8">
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
              className="flex h-11 items-center justify-center"
            >
              <span
                className="block h-7 w-7 rounded-full transition-transform duration-base ease-spring"
                style={{
                  backgroundColor: swatch,
                  boxShadow: selected
                    ? '0 0 0 2px var(--surface), 0 0 0 4px var(--accent)'
                    : 'none',
                }}
              />
            </button>
          )
        })}
      </div>
      {/* El nombre del elegido y cómo queda en la app: un capítulo, el avance y lo leído. */}
      <div className="flex min-h-14 items-center justify-between gap-4 border-t border-hairline px-4 py-2.5">
        <span className="text-callout font-medium text-ink" aria-live="polite">{t(`accent.${accent}`)}</span>
        <span className="flex items-center gap-3" aria-hidden="true">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-tint text-body font-semibold text-accent-ink">8</span>
          <span className="block h-1 w-14 overflow-hidden rounded-full bg-hairline">
            <span className="block h-full w-3/5 rounded-full bg-accent" />
          </span>
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-action">
            <CheckIcon size={13} stroke="#fff" strokeWidth={3} />
          </span>
        </span>
      </div>
      </div>

      <InlineError message={errorFor('accent')} className="mt-2" />

      <SectionLabel className="mt-7">{t('ajustes.section.tema')}</SectionLabel>
      <Segmented label={t('ajustes.section.tema')} options={THEMES} value={themePref} onChange={pickTheme} />
      <InlineError message={errorFor('theme')} className="mt-2" />

      <SectionLabel className="mt-7">{t('ajustes.textSize')}</SectionLabel>
      <Segmented label={t('ajustes.textSize')} options={TEXT_SIZES} value={textSize} onChange={setTextSize} />

      <SectionLabel className="mt-7">{t('ajustes.idioma')}</SectionLabel>
      <Segmented label={t('ajustes.idioma')} options={locales} value={locale} onChange={pickLocale} />
      <InlineError message={errorFor('locale')} className="mt-2" />

        </div>
      )}

      {section === 'app' && (
        <div>
      <SectionLabel className="mt-7">{t('ajustes.section.compartirAyuda')}</SectionLabel>
      <div className="card divide-y divide-hairline">
        <button
          type="button"
          onClick={shareApp}
          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-callout text-ink">{t('ajustes.compartirApp')}</span>
            <span className="mt-0.5 block text-label leading-snug text-ink-soft">
              {t('ajustes.compartirHelp')}
            </span>
          </span>
          <span className="flex items-center gap-1.5 text-body font-medium text-accent-ink">
            {shared ? t('ajustes.copiado') : <ShareIcon size={18} />}
          </span>
        </button>
        {canInstall && (
          <button
            type="button"
            onClick={handleInstall}
            disabled={installing}
            aria-busy={installing}
            className="flex min-h-11 w-full items-center justify-between gap-4 px-4 py-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-callout text-ink">{t('ajustes.installApp')}</span>
              <span className="mt-0.5 block text-label leading-snug text-ink-soft">
                {t('ajustes.installHelp')}
              </span>
            </span>
            <span
              className="flex shrink-0 items-center text-body font-medium text-accent-ink"
              style={{ opacity: installing ? 0.5 : 1 }}
            >
              {installing ? t('ajustes.installing') : <InstallIcon size={18} />}
            </span>
          </button>
        )}
        {/* Las novedades de la versión, para volver a verlas cuando quieras. */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_WHATS_NEW_EVENT))}
          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-callout text-ink">{t('whatsNew.settingsRow')}</span>
            <span className="mt-0.5 block text-label leading-snug text-ink-soft">{t('whatsNew.settingsHelp')}</span>
          </span>
          <RowChevron />
        </button>
        {/* /ayuda es pública (vive fuera del Gate) pero antes no tenía ninguna
            puerta desde adentro de la app. */}
        <Link
          to="/ayuda"
          state={{ from: { to: '/ajustes/app', label: t('nav.ajustes') } }}
          className="flex items-center justify-between gap-4 px-4 py-3"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-callout text-ink">
              {t('ajustes.guiaApp')}
              {locale !== 'es' && t('ajustes.guideInSpanish')}
            </span>
            <span className="mt-0.5 block text-label leading-snug text-ink-soft">
              {t('ajustes.ayudaHelp')}
            </span>
          </span>
          <RowChevron />
        </Link>
        {/* /privacidad también es pública: antes había que pasar por la guía (dos toques). */}
        <Link
          to="/privacidad"
          state={{ from: { to: '/ajustes/app', label: t('nav.ajustes') } }}
          className="flex items-center justify-between gap-4 px-4 py-3"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-callout text-ink">
              {t('ajustes.privacidad')}
              {locale !== 'es' && t('ajustes.guideInSpanish')}
            </span>
            <span className="mt-0.5 block text-label leading-snug text-ink-soft">
              {t('ajustes.privacidadHelp')}
            </span>
          </span>
          <RowChevron />
        </Link>
      </div>

      {/* Quién hace la app: donar, sugerir, avisar un error. Vive en su propio
          componente (DeveloperSection) con sus dos hojas. */}
      <SectionLabel className="mt-7">{t('ajustes.section.dev')}</SectionLabel>
      <DeveloperSection />

        </div>
      )}

      {section === 'cuenta' && (
        <div className="mt-5">
      <div className="card divide-y divide-hairline">
        <div className="flex items-center gap-4 px-4 py-4">
          <UserAvatar name={profile?.display_name || user?.email} url={profile?.avatar_url} size={64} tone="solid" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-row font-semibold text-ink">{profile?.display_name || t('ajustes.tuNombre')}</p>
            <p className="truncate text-label text-ink-soft">{user?.email}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4">
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                disabled={avatarBusy}
                className="min-h-11 text-body font-semibold text-accent-ink"
                style={{ opacity: avatarBusy ? 0.5 : 1 }}
              >
                {avatarBusy ? t('ajustes.photo.saving') : profile?.avatar_url ? t('ajustes.photo.change') : t('ajustes.photo.add')}
              </button>
              <button
                type="button"
                onClick={() => setNameOpen(true)}
                className="min-h-11 text-body font-semibold text-accent-ink"
              >
                {t('ajustes.nameChange')}
              </button>
              {profile?.avatar_url && !avatarBusy && (
                <button type="button" onClick={removePhoto} className="min-h-11 text-body font-medium text-ink-soft">
                  {t('ajustes.photo.remove')}
                </button>
              )}
            </div>
            <p className="text-label leading-snug text-ink-soft">{t('ajustes.photo.help')}</p>
            <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={pickPhoto} aria-label={t('ajustes.photo.add')} />
            <InlineError message={avatarError && !cropFile ? t('ajustes.photo.error') : null} />
          </div>
        </div>
        <button
          type="button"
          onClick={askSignOut}
          disabled={askingSignOut}
          className="min-h-11 w-full px-4 py-3 text-left text-callout text-ink"
        >
          {askingSignOut ? t('onboarding.extras.finishing') : t('ajustes.cerrarSesion')}
        </button>
      </div>
      {signOutError && (
        <p className="mt-2 text-label text-danger" role="alert">
          {t('ajustes.signOutError')}
        </p>
      )}
      {/* Eliminar la cuenta va aparte: es irreversible y no debe quedar a un toque
          de distancia de "Cerrar sesión". */}
      <div className="card mt-4">
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          disabled={deleting}
          className="min-h-11 w-full px-4 py-3 text-left text-callout text-danger"
        >
          {deleting ? t('ajustes.eliminando') : t('ajustes.eliminarCuenta')}
        </button>
      </div>
      {deleteError && (
        <p className="mt-2 text-label text-danger" role="alert">
          {t('ajustes.deleteError')}
        </p>
      )}
        </div>
      )}

      {!section && <p className="mt-8 text-center text-label text-ink-soft">{t('ajustes.version', { version: APP_VERSION_LABEL })}</p>}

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

      {confirmBack && (
        <ConfirmDialog
          danger
          title={t('ajustes.dayBackTitle', { day: targetDay })}
          message={`${t('ajustes.dayChangeBack', { day: targetDay })} ${t('ajustes.dayBackNoUndo')}`}
          confirmLabel={t('ajustes.dayBackConfirm', { day: targetDay })}
          onConfirm={() => {
            setConfirmBack(false)
            updatePlanDay()
          }}
          onCancel={() => setConfirmBack(false)}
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
