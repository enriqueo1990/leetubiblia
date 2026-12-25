import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useReading } from '../hooks/useReading.js'
import { useInstallPrompt } from '../hooks/useInstallPrompt.js'
import { useAuth } from '../lib/auth.jsx'
import {
  getPlanDay,
  getPrayerDeck,
  getReflection,
  getCachedReflection,
  upsertReflection,
  deleteReflection,
  localDateISO,
  todayLocalISO,
  startDateForDay,
  longestStreak,
  recordPlanCompletion,
  clearPlanProgress,
} from '../lib/db.js'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtISODate } from '../i18n/dates.js'
import { passageLine } from '../lib/passageLine.js'
import { ribbonPlaces } from '../lib/biblePlace.js'
import { passageSummary } from '../lib/passageGroups.js'
import { dayPeriod, firstName } from '../lib/dayLight.js'
import { planName } from '../lib/planLabels.js'
import { shareCompletion } from '../lib/shareImage.js'
import { recordFunnel } from '../lib/diag.js'
import { SkeletonHoy, SkeletonPassages } from '../components/Skeleton.jsx'
import InlineError from '../components/InlineError.jsx'
import RetryError from '../components/RetryError.jsx'
import PassageList from '../components/PassageList.jsx'
import { BookIcon, CameraIcon, CheckIcon, GearIcon, InstallIcon, RowChevron, ShareIcon, XIcon } from '../components/icons.jsx'
import TodayCard from '../components/TodayCard.jsx'
import { PRAYED_EVENT, readPrayedToday } from '../lib/prayedToday.js'
import { BRAND_SERIF } from '../lib/brandFont.js'
import { useClosedDays } from '../hooks/useClosedDays.js'
import { useMyTime } from '../hooks/useMyTime.js'
import { useLocalDay, useModalOpen } from '../hooks/useLocalDay.js'
import { myTimeSteps, shouldInviteMyTime } from '../lib/myTime.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { cycleOf, nextCyclePatch } from '../lib/planCycle.js'
import EmptyState from '../components/EmptyState.jsx'
import TodayExtras from '../components/TodayExtras.jsx'
import { canOfferReminder, wasReminderOfferDismissed } from '../lib/reminderOffer.js'
import { shouldOfferLibraryMoment, suggestedMaterials, wasLibraryMomentSeen } from '../lib/libraryOffer.js'
import { goalMoment, wasGoalMomentSeen } from '../lib/goalOffer.js'
import { useDonationGoal } from '../hooks/useDonationGoal.js'
import { isIOSBrowser } from '../lib/platform.js'
import StatTile from '../components/StatTile.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import { readCache, writeCache, cacheEpoch } from '../lib/memCache.js'
import { useTimedNotice, useContentIn, withViewTransition } from '../lib/motion.js'

// Hojas y ofertas que solo aparecen después de un gesto (marcar, abrir la nota,
// la foto, Mi tiempo) o en un momento puntual: van en chunks aparte para que el
// primer pintado de Hoy no cargue ni evalúe su código (ni el de lo que arrastran:
// lienzo para compartir, portadas, la hoja de donar). El precache del service
// worker las incluye igual (vite.config.js), así andan sin red.
const importReflectionSheet = () => import('../components/ReflectionSheet.jsx')
const ReflectionSheet = lazy(importReflectionSheet)
const BiblePhotoSheet = lazy(() => import('../components/BiblePhotoSheet.jsx'))
const MyTimeFlow = lazy(() => import('../components/MyTimeFlow.jsx'))
const ReminderOffer = lazy(() => import('../components/ReminderOffer.jsx'))
const GoalOffer = lazy(() => import('../components/GoalOffer.jsx'))
const LibraryMoment = lazy(() => import('../components/LibraryMoment.jsx'))

// Pantalla Hoy — la cara de la app (documento maestro §5.1, README pantalla 1).
// Se ancla en el día que dicta useReading (displayDay): si vas atrasado, el día
// del calendario (con banner de reprogramar); si vas al día o adelantado, el
// próximo sin leer. Marcar leído (idempotente), abrir en YouVersion, "seguir
// leyendo" para adelantar en sesión, y estados sin-plan / plan terminado.

const INSTALL_CARD_DISMISSED_KEY = 'ltb.installCardDismissed'

function wasInstallCardDismissed() {
  try {
    return localStorage.getItem(INSTALL_CARD_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

const FIRST_MARK_WINDOW = 14 * 24 * 60 * 60 * 1000
function isRecentAccount(profile) {
  const created = profile?.created_at ? Date.parse(profile.created_at) : NaN
  return Number.isFinite(created) && Date.now() - created < FIRST_MARK_WINDOW
}

export default function Hoy() {
  const r = useReading({ slowCopy: true })
  // Hoy se hidrata del snapshot local: casi siempre monta con datos y no se
  // anima. Solo si hubo esqueleto, la pantalla aparece en su lugar.
  const contentIn = useContentIn(!r.loading)
  const navigate = useNavigate()
  const { user, profile, updateProfile } = useAuth()
  const { t, locale, bibleProvider } = usePreferences()
  const { canInstall, promptInstall } = useInstallPrompt()
  const reflectionsEnabled = !!profile?.reflections_enabled

  // Festejo de plan terminado (Feature 5).
  const [confirmRenew, setConfirmRenew] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [renewError, setRenewError] = useState(false)
  // Confirmación de reprogramar: visible unos segundos aunque el aviso de atraso
  // ya haya desaparecido (con éxito el atraso baja a 0 en el mismo render).
  const [sharing, setSharing] = useState(false)
  const [shareNote, setShareNote] = useState(null) // 'downloaded' | null
  const [photoOpen, setPhotoOpen] = useState(false) // "Tu Biblia, hoy"
  // "Mi tiempo" (opcional): la preferencia, el recorrido abierto y la invitación.
  const [myTime, setMyTime] = useMyTime(user?.id)
  const [myTimeOpen, setMyTimeOpen] = useState(false)
  const [recorded, setRecorded] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [installCardDismissed, setInstallCardDismissed] = useState(wasInstallCardDismissed)
  // Oferta del recordatorio tras marcar. Sticky: al activarlo el perfil cambia
  // (reminder_enabled) y la tarjeta debe quedarse para mostrar la confirmación.
  const [reminderOfferClosed, setReminderOfferClosed] = useState(() => wasReminderOfferDismissed(user?.id))
  const [reminderOfferSticky, setReminderOfferSticky] = useState(false)
  // Meta de donación (tiendas): se pide en un momento de gratitud, una vez por momento.
  const donationGoal = useDonationGoal()
  const [goalOfferClosed, setGoalOfferClosed] = useState(false)
  const [libraryMomentClosed, setLibraryMomentClosed] = useState(false)
  const [libraryMomentSticky, setLibraryMomentSticky] = useState(false) // agregado: queda el "Listo"
  const [libraryMomentSlug, setLibraryMomentSlug] = useState(null)

  // Lectura adelantada ("seguir leyendo"): sin mover el calendario, mostramos el
  // contenido de un día futuro y dejamos marcarlo. aheadDay = null → viendo hoy.
  const [aheadDay, setAheadDay] = useState(null)
  const [aheadRefs, setAheadRefs] = useState(null)
  const [aheadLoading, setAheadLoading] = useState(false)
  const [aheadTry, setAheadTry] = useState(0) // «Reintentar» del día adelantado

  // Momento de marcar: true solo en la sesión justo después de marcar el día
  // mostrado (dispara el check dibujado, el respiro del botón y la línea cálida).
  // breathDone: tras el respiro, la zona de acción cede el paso a la
  // siguiente oferta (nota / seguir). confirmUnmark: "¿Desmarcar este día?".
  const [justMarked, setJustMarked] = useState(false)
  const [breathDone, setBreathDone] = useState(false)
  const [confirmUnmark, setConfirmUnmark] = useState(false)
  const [readOpen, setReadOpen] = useState(false) // la lectura hecha, desplegada
  // Día recién desmarcado: se anuncia y el foco pasa a la acción de marcar (el
  // botón de «Tu día» donde estaba el foco ya no existe).
  const [unmarkedDay, setUnmarkedDay] = useState(null)

  // Reflexión del día ("Mi camino"): hoja abierta + nota cargada del día mostrado.
  // note: undefined = aún no sabemos · null = no hay nota · objeto = hay nota.
  const [reflectOpen, setReflectOpen] = useState(false)
  const [note, setNote] = useState(undefined)
  const [seededKey, setSeededKey] = useState(null)

  // "Tu día": tras leer aparece lo que sigue: la nota y la oración. prayerDeck
  // null = sin cargar; prayed = "oré hoy" de este dispositivo (lib/prayedToday).
  // Arranca con el mazo de esta sesión (memCache) si lo hay: la fila de oración
  // aparece junto con el resto en vez de saltar después.
  const [prayerDeck, setPrayerDeck] = useState(() => (user ? readCache(`deck:${user.id}`) ?? null : null))
  const deckRequested = useRef(false)
  const [prayed, setPrayed] = useState(() => readPrayedToday(user?.id))

  const planId = r.plan?.id
  const duration = r.plan?.duration_days ?? null

  // Traer las refs del día adelantado al cambiarlo.
  useEffect(() => {
    if (aheadDay == null || !planId) return
    let on = true
    setAheadLoading(true)
    getPlanDay(planId, aheadDay)
      .then((pd) => on && setAheadRefs(pd?.refs ?? []))
      .catch(() => on && setAheadRefs([]))
      .finally(() => on && setAheadLoading(false))
    return () => {
      on = false
    }
  }, [aheadDay, planId, aheadTry])

  // Si cambia el plan (o el día ancla, p. ej. al recargar/avanzar), salir del
  // modo "seguir leyendo".
  useEffect(() => {
    setAheadDay(null)
    setAheadRefs(null)
  }, [planId, r.displayDay])

  // El momento de marcar pertenece a un día: al cambiar de día o de plan se apaga.
  const shownDayForMoment = aheadDay != null ? aheadDay : r.displayDay
  useEffect(() => {
    setJustMarked(false)
    setConfirmUnmark(false)
    setReadOpen(false)
    setUnmarkedDay(null)
  }, [planId, shownDayForMoment])

  // Respiro tras marcar: el ✓ se dibuja donde estaban los botones y, al rato, la
  // lectura abierta se vuelve su renglón: el ✓ y el pasaje viajan a su lugar y lo
  // de abajo sube (morphing nombra las piezas solo mientras dura la transición).
  const [morphing, setMorphing] = useState(false)
  useEffect(() => {
    if (!justMarked) {
      setBreathDone(false)
      return
    }
    const root = document.documentElement
    const end = () => {
      setMorphing(false)
      root.classList.remove('vt-today')
    }
    const id = setTimeout(() => {
      withViewTransition(() => setBreathDone(true), {
        before: () => {
          root.classList.add('vt-today')
          setMorphing(true)
        },
        after: end,
      })
    }, 1700)
    return () => clearTimeout(id)
  }, [justMarked])

  // Foco al marcar: va a la barra durante el respiro y, cuando la barra se va, al
  // encabezado «Tu día» (si no, caería al <body>). Ver también liveNote más abajo.
  const actionBarRef = useRef(null)
  useEffect(() => {
    if (justMarked && !breathDone) actionBarRef.current?.focus({ preventScroll: true })
  }, [justMarked, breathDone])
  // Tras desmarcar, la barra de marcar vuelve a aparecer: el foco va a su acción.
  const unmarkedDone = unmarkedDay != null && r.completed.has(unmarkedDay)
  useEffect(() => {
    if (unmarkedDay == null || unmarkedDone) return
    actionBarRef.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [unmarkedDay, unmarkedDone])
  useEffect(() => {
    if (!breathDone) return
    const h = document.getElementById('tu-dia')
    if (h && (document.activeElement === document.body || !document.activeElement)) {
      h.tabIndex = -1
      h.focus({ preventScroll: true })
    }
  }, [breathDone])

  // Mostrar "Listo, seguimos desde hoy" unos segundos al terminar de reprogramar:
  // entra con moment-in y se desvanece antes de irse.
  const reprogramadoNotice = useTimedNotice(r.reprogramado && !r.loading, 4000)

  // Día mostrado (ancla o adelantado) y si está leído — base de la reflexión.
  const shownDay = aheadDay != null ? aheadDay : r.displayDay
  const shownDone = shownDay != null && r.completed.has(shownDay)

  // Clave del día con nota (null cuando no aplica: sin leer o función apagada).
  // La nota pertenece al ciclo vigente del plan (sube al renovar o cambiar de plan):
  // las de un ciclo anterior quedan en el diario y no bloquean las nuevas.
  const cycle = cycleOf(profile)
  const noteKey =
    reflectionsEnabled && user && planId && shownDay != null && shownDone
      ? `${user.id}:${planId}:${shownDay}:${cycle}`
      : null

  // Sembrar la nota desde la caché en el MISMO render en que cambia el día (patrón
  // "ajustar estado al cambiar una clave"): al volver a Hoy el botón ya nace en
  // "Editar tu nota" sin parpadear primero "Anotá…". Si la caché aún no la tiene
  // (arranque en frío), queda undefined → se muestra "Anotá…" y la revalidación de
  // abajo corrige si en realidad había nota. Así nunca se degrada el "marcar leído".
  if (seededKey !== noteKey) {
    setSeededKey(noteKey)
    setNote(noteKey ? getCachedReflection(user.id, planId, shownDay, cycle) : null)
  }

  // Ventana de edición "tipo WhatsApp": editable solo el día en que se escribió.
  const noteEditable = !note || localDateISO(note.created_at) === todayLocalISO()

  // Revalidar contra el servidor por detrás; getReflection refresca la caché y, al
  // resolver, corrige la nota mostrada si cambió. Sin red, se queda lo seedeado.
  useEffect(() => {
    if (!noteKey) return
    let on = true
    getReflection(user.id, planId, shownDay, cycle)
      .then((row) => on && setNote(row ?? null))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [noteKey, user, planId, shownDay, cycle])

  // Oración de "Tu día": el mazo se trae cuando el día mostrado ya está leído
  // (los propios primero, como en Mi tiempo). Sin red, la fila no aparece.
  // Se pide una vez por visita (aunque haya copia: se revalida). Sin bandera de
  // cancelación: en StrictMode el efecto corre dos veces y la segunda ya no pide,
  // así que la respuesta de la primera tiene que llegar igual; si la pantalla se
  // desmontó, el setState no hace nada.
  useEffect(() => {
    if (!user || !shownDone || aheadDay != null || deckRequested.current) return
    deckRequested.current = true
    const since = cacheEpoch() // ver memCache.js: una respuesta vieja no se guarda
    getPrayerDeck(user.id)
      .then((d) => {
        const ordered = [...d.filter((p) => p.mine), ...d.filter((p) => !p.mine)]
        writeCache(`deck:${user.id}`, ordered, since)
        setPrayerDeck(ordered)
      })
      .catch(() => setPrayerDeck((prev) => prev ?? []))
  }, [user, shownDone, aheadDay])

  // Con el día leído aparece «Escribir una nota»: su hoja se baja ya, para que al
  // tocarla abra sin espera.
  useEffect(() => {
    if (shownDone) importReflectionSheet()
  }, [shownDone])
  useEffect(() => {
    const sync = () => setPrayed(readPrayedToday(user?.id))
    sync()
    window.addEventListener(PRAYED_EVENT, sync)
    return () => window.removeEventListener(PRAYED_EVENT, sync)
  }, [user])

  // Días con la Biblia en todos los planes: el mismo número que muestra Progreso.
  const totalDays = r.readDates.size + useClosedDays(user?.id, shownDone)

  // Una marca que no se guardó no tuvo su momento: al reintentar, el ✓ se dibuja.
  useEffect(() => {
    if (r.readWriteError) setJustMarked(false)
  }, [r.readWriteError])

  // Con algo abierto encima, la lectura no cambia debajo (ver `hold` en useReading).
  // useModalOpen cubre las hojas que abren los componentes de adentro.
  const modalOpen = useModalOpen()
  const sheetOpen = modalOpen || myTimeOpen || photoOpen || reflectOpen || confirmUnmark || confirmRenew
  const { hold, reload } = r
  useEffect(() => {
    hold(sheetOpen)
  }, [hold, sheetOpen])

  // La app quedó abierta y cambió el día: al volver, Hoy arranca de nuevo. Espera a
  // que termine lo que la persona estaba haciendo (hoja, marca, respiro).
  const localDay = useLocalDay(
    sheetOpen || r.saving || r.reprogramando || sharing || (justMarked && !breathDone)
  )
  const contentDay = useRef(localDay)
  useEffect(() => {
    if (contentDay.current === localDay) return
    contentDay.current = localDay
    setAheadDay(null)
    setAheadRefs(null)
    setJustMarked(false)
    setReadOpen(false)
    setUnmarkedDay(null)
    setShareNote(null)
    setPrayed(readPrayedToday(user?.id))
    deckRequested.current = false
    reload()
  }, [localDay, reload, user])

  function readNext(target) {
    if (target != null) setAheadDay(target)
  }

  async function handleInstall() {
    if (installing || !canInstall) return
    setInstalling(true)
    await promptInstall()
    setInstalling(false)
  }

  function dismissInstallCard() {
    setInstallCardDismissed(true)
    try {
      localStorage.setItem(INSTALL_CARD_DISMISSED_KEY, '1')
    } catch {
      // El descarte es cosmético; si storage falla podría reaparecer más adelante.
    }
  }

  // Datos del logro (ajustados al plan real, no a 365 fijo).
  const maxStreak = longestStreak(r.readDates)
  const startedOn = profile?.plan_start_date ?? null
  const completedOn = [...r.readDates].sort().at(-1) ?? todayLocalISO()
  const fmtShort = (iso) =>
    fmtISODate(iso, locale, { day: 'numeric', month: 'short', year: 'numeric' })
  const dateRange = startedOn ? `${fmtShort(startedOn)} — ${fmtShort(completedOn)}` : fmtShort(completedOn)

  // Al ver el festejo, guardar el logro una vez (idempotente por día en la DB).
  useEffect(() => {
    if (!r.planFinished || !user || !planId || !duration || recorded) return
    setRecorded(true)
    recordPlanCompletion({
      userId: user.id,
      planId,
      daysRead: r.completedCount,
      totalDays: duration,
      longestStreak: maxStreak,
      startedOn,
    }).catch(() => setRecorded(false)) // si falla, reintenta al próximo render
  }, [r.planFinished, user, planId, duration, recorded, r.completedCount, maxStreak, startedOn])

  // Renovar: guardar el logro (por las dudas), borrar el progreso y arrancar hoy
  // en el día 1. El cambio de plan_start_date + progreso vacío recarga useReading.
  // Orden: primero lo que se puede deshacer (guardar el logro y mover la fecha de
  // inicio) y recién al final borrar el progreso. Todo es idempotente, así que si
  // algo falla el diálogo queda abierto con el error y se puede reintentar sin
  // haber perdido nada.
  async function handleRenew() {
    if (!user || !planId || !duration) return
    setRenewing(true)
    setRenewError(false)
    try {
      await recordPlanCompletion({
        userId: user.id,
        planId,
        daysRead: r.completedCount,
        totalDays: duration,
        longestStreak: maxStreak,
        startedOn,
      })
      const { error } = await updateProfile({
        plan_start_date: startDateForDay(1),
        ...nextCyclePatch(profile),
      })
      if (error) throw error
      await clearPlanProgress(user.id, planId)
      setConfirmRenew(false)
    } catch {
      setRenewError(true)
    } finally {
      setRenewing(false)
    }
  }

  async function handleShare() {
    if (sharing) return
    setSharing(true)
    setShareNote(null)
    try {
      const res = await shareCompletion({
        planName: planName(t, r.plan),
        daysRead: r.completedCount,
        longestStreak: maxStreak,
        startedOn,
        completedOn,
        t,
        locale,
      })
      if (res === 'downloaded') setShareNote('downloaded')
    } catch {
      setShareNote('error')
    } finally {
      setSharing(false)
    }
  }

  if (r.loading) {
    // Tarda y no hay copia que mostrar: se dice y se ofrece reintentar, en vez de
    // dejar el esqueleto. Si la respuesta llega igual, la lectura aparece sola.
    if (r.slow === 'noCopy') {
      return (
        <div className="pt-2">
          <h1 className="sr-only">{t('nav.hoy')}</h1>
          <RetryError message={t('hoy.slow.noCopy')} onRetry={r.reload} />
        </div>
      )
    }
    return <SkeletonHoy />
  }

  // Estado vacío: quien entró para leer con un grupo puede llegar sin plan
  // personal. Desde acá tiene las dos puertas honestas: plan propio o grupos.
  if (!r.hasPlan) {
    return (
      <EmptyState
        icon={<BookIcon size={34} />}
        title={t('hoy.empty.title')}
        text={t('hoy.empty.text')}
      >
        <Link to="/planes" className="btn btn-primary inline-block px-8">
          {t('hoy.empty.cta')}
        </Link>
        <Link to="/grupos" className="btn btn-secondary inline-block px-8">
          {t('hoy.empty.groups')}
        </Link>
      </EmptyState>
    )
  }

  // Qué se está mostrando: el día ancla (Hoy) o uno adelantado en sesión.
  const viewingAhead = aheadDay != null
  const dayShown = viewingAhead ? aheadDay : r.displayDay
  const refsShown = viewingAhead ? aheadRefs : r.todayRefs
  const readingUnavailable = !aheadLoading && (!refsShown || refsShown.length === 0)
  const doneShown = dayShown != null && r.completed.has(dayShown)
  // Recordatorio: aparece con el día mostrado ya marcado, pasado el respiro de
  // la marca (el momento de más ganas). Tiene prioridad sobre instalar.
  const showReminderOffer =
    !reminderOfferClosed &&
    (reminderOfferSticky ||
      (canOfferReminder(profile) &&
        doneShown &&
        !r.planFinished &&
        (!justMarked || breathDone)))
  const showInstallCard =
    canInstall &&
    r.completedCount > 0 &&
    !r.planFinished &&
    !justMarked &&
    !installCardDismissed &&
    !showReminderOffer
  // En iPhone no hay aviso de instalación del navegador: se explica cómo.
  const showIOSInstallCard =
    !canInstall &&
    isIOSBrowser() &&
    r.completedCount > 0 &&
    !r.planFinished &&
    !justMarked &&
    !installCardDismissed &&
    !showReminderOffer
  // Meta de donación: la de menor prioridad. Con el plan terminado, bajo el
  // festejo; si no, tras marcar el día y pasado el respiro, como el recordatorio.
  const moment = goalMoment({ planFinished: r.planFinished, streak: r.streak })
  const showGoalOffer =
    Boolean(donationGoal) &&
    !goalOfferClosed &&
    moment != null &&
    !wasGoalMomentSeen(user?.id, moment) &&
    (r.planFinished || (doneShown && !viewingAhead && (!justMarked || breathDone))) &&
    !showReminderOffer &&
    !showInstallCard &&
    !showIOSInstallCard
  // Biblioteca: al tercer día seguido, a quien todavía no tiene ningún material,
  // una sugerencia con nombre propio (una sola vez). Va después del recordatorio,
  // la instalación y la meta: una sola sugerencia por vez.
  const librarySuggestion = suggestedMaterials(profile, 1)[0] ?? null
  const showLibraryMoment =
    !libraryMomentClosed &&
    (libraryMomentSticky ||
      (librarySuggestion != null &&
    shouldOfferLibraryMoment({
      streak: r.streak,
      activeCount: Array.isArray(profile?.active_materials) ? profile.active_materials.length : 0,
      seen: wasLibraryMomentSeen(user?.id),
    }) &&
    doneShown &&
    !viewingAhead &&
    !r.planFinished &&
    (!justMarked || breathDone) &&
    !showReminderOffer &&
    !showInstallCard &&
    !showIOSInstallCard &&
    !showGoalOffer))
  // ¿El día mostrado va por delante de la fecha de hoy? (ancla adelantada o sesión)
  const aheadOfToday = dayShown != null && r.todayDay != null && dayShown > r.todayDay

  // Próximo día sin leer hacia adelante: "seguir leyendo" salta lo ya marcado.
  let nextDay = null
  if (duration != null && dayShown != null) {
    for (let d = dayShown + 1; d <= duration; d++) {
      if (!r.completed.has(d)) {
        nextDay = d
        break
      }
    }
  }

  // Marcar el día mostrado (el botón de Hoy, y "Solo marcar como leído").
  function markShownDay() {
    if (dayShown == null) return
    setJustMarked(true)
    setUnmarkedDay(null)
    navigator.vibrate?.(12)
    // Embudo: la primera lectura de una cuenta nueva (no la de quien solo
    // empieza otro plan).
    if (r.completedCount === 0 && isRecentAccount(profile)) recordFunnel('ob_first_mark')
    r.toggleDay(dayShown)
    // Lo próximo que se ofrece es la nota del día: su hoja, precargada.
    importReflectionSheet()
  }

  // El respiro de la marca: el ✓ dibujado un momento antes de que la pantalla siga.
  const breathing = doneShown && justMarked && !breathDone

  // Accesibilidad al marcar: la confirmación se anuncia en una región viva fija
  // (existe desde el primer render, para que el lector la oiga al cambiar), y el
  // foco no se pierde: va a la barra durante el respiro y, cuando la barra se va,
  // al encabezado «Tu día».
  const liveNote =
    doneShown && justMarked
      ? !viewingAhead && r.streak >= 2
        ? t('hoy.streakDays', { count: r.streak })
        : t('hoy.markedNote')
      : unmarkedDay != null && !doneShown
        ? t('hoy.unmarked', { day: unmarkedDay })
        : ''

  // Filas de "Tu día". Cada una es una invitación: sin diario no hay nota; sin
  // pedidos no hay oración; una nota de otro día no se reescribe (solo se ve).
  const noteRow =
    !reflectionsEnabled || note === undefined
      ? null
      : note
        ? { key: 'note', done: true, serif: true, title: note.body, a11yLabel: t('hoy.day.noteA11y'), describeTitle: true, onClick: () => setReflectOpen(true) }
        : noteEditable
          ? { key: 'note', done: false, title: t('hoy.day.noteTodo'), onClick: () => setReflectOpen(true) }
          : null
  const prayerNext = prayerDeck?.[0] ?? null
  const prayerRow = viewingAhead
    ? null
    : prayed
      ? { key: 'pray', done: true, title: t('hoy.day.prayDone'), sub: prayed.title || undefined }
      : prayerNext
        ? { key: 'pray', done: false, title: t('hoy.day.prayTodo'), sub: prayerNext.title, onClick: () => navigate('/orar', { state: { from: '/' } }) }
        : null
  // Con la lectura hecha y pasado el respiro, la tarjeta se achica a un renglón: lo
  // que sigue es «Tu día». Al tocarlo se abren los capítulos y «Desmarcar».
  const readCompact = doneShown && !breathing && !(viewingAhead && aheadLoading) && !readingUnavailable
  // La lectura, abierta o hecha, va sobre la tapa: un campo de color entero, con el canto de
  // las hojas abajo y una cinta por libro, cerca de donde cae en la Biblia de papel.
  const onCover = !r.planFinished && !readingUnavailable
  // Lo que le queda a Mi tiempo si la lectura ya está: sin nada, no se ofrece.
  const myTimeLeft =
    myTimeSteps({
      ...myTime,
      prayer: myTime.prayer && prayerNext != null,
      reflectionsEnabled: reflectionsEnabled && noteEditable,
      done: { read: true, note: Boolean(note), prayer: Boolean(prayed) },
    }).length > 1
  const daySteps = [noteRow, prayerRow].filter(Boolean)
  const dayAllDone = daySteps.every((row) => row.done)
  // "Tu Biblia, hoy": una invitación más, como fila, no un botón suelto.
  const photoRow = !viewingAhead && refsShown?.length > 0 ? { key: 'photo', icon: <CameraIcon size={20} />, title: t('photo.cta'), onClick: () => setPhotoOpen(true) } : null
  const dayRows = [...daySteps, photoRow].filter(Boolean)

  // La invitación a probar "Mi tiempo": una sola vez, desde el segundo día.
  const showMyTimeInvite =
    !myTime.inviteDismissed &&
    !viewingAhead &&
    !readingUnavailable &&
    dayShown != null &&
    shouldInviteMyTime({
      enabled: myTime.enabled,
      dismissed: false,
      completedCount: r.completedCount,
      doneToday: doneShown,
    })

  // Saludo según la hora: "Buen día, Enrique".
  const period = dayPeriod()
  const name = firstName(profile?.display_name)
  const greeting = name
    ? t('hoy.greetName', { greet: t(`hoy.greet.${period}`), name })
    : t(`hoy.greet.${period}`)

  // dayTight: el mismo rótulo, sin que «Día» y su número se separen al final del renglón.
  const dayLabel =
    dayShown == null
      ? null
      : viewingAhead && r.displayDay != null
        ? t('hoy.dayOnN', { day: dayShown, done: r.displayDay })
        : t('hoy.dayN', { day: dayShown })
  const dayTight = dayLabel?.replace(/ /g, '\u00a0')

  // Siempre después de la lectura (y de «Tu día» si ya está hecha): nunca es lo
  // primero que hay para decir.
  const behindNote = (
    <>
      {/* Aviso de atraso — sin culpa y sin caja: una línea en el tono del resto
          del texto, con la acción en acento y el descarte apenas presente. Sobre una
          copia vieja no aparece: reprogramar movería el plan con datos de otro día. */}
      {r.showBehind && r.slow !== 'stale' && !r.planFinished && !viewingAhead && (
        <>
          <div className="mt-4 flex items-center gap-x-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
            <p className="text-meta text-ink-soft">
              {t('hoy.behind', { count: r.behind })}
            </p>
            <button
              type="button"
              onClick={r.reprogramar}
              disabled={r.reprogramando}
              className="min-h-11 py-2 text-left text-meta font-semibold text-accent-ink"
              style={{ opacity: r.reprogramando ? 0.5 : 1 }}
            >
              {r.reprogramando ? t('hoy.reprogramando') : t('hoy.reprogramar')}
            </button>
            </div>
            <button
              type="button"
              onClick={r.dismissBehind}
              aria-label={t('hoy.dismissBehind')}
              className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft"
            >
              <XIcon size={18} />
            </button>
          </div>
          {r.reprogramarError && <InlineError message={t('hoy.reprogramarError')} />}
        </>
      )}
      {reprogramadoNotice && (
        <p
          className={`mt-3 text-label text-accent-ink ${reprogramadoNotice === 'out' ? 'fade-out' : 'moment-in-now'}`}
          role="status"
        >
          ✓ {t('hoy.reprogramado')}
        </p>
      )}
    </>
  )

  return (
    <div className={`relative isolate flex min-h-[calc(100dvh-120px)] flex-col pt-2 lg:min-h-0 ${contentIn}`}>
      {/* Título de la pantalla para quien navega por encabezados (rotor de VoiceOver). */}
      <h1 className="sr-only">{t('nav.hoy')}</h1>
      <p role="status" className="sr-only">{liveNote}</p>
      <div className={`flex items-center justify-between gap-3 ${onCover ? 'on-cover-top' : ''}`}>
        <p className="min-w-0 truncate text-meta font-medium text-ink-soft">{greeting}</p>
        {/* En desktop Ajustes ya está visible en el sidebar; evitar duplicarlo. */}
        <Link
          to="/ajustes"
          aria-label={t('nav.ajustes')}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-ink-soft transition-colors hover:text-accent-ink lg:hidden"
        >
          <GearIcon size={19} />
        </Link>
      </div>

      {r.offline && (
        <p className={`mt-2 text-label text-ink-soft ${onCover ? 'on-cover-top' : ''}`}>
          {r.staleReadings ? t('hoy.offline.stale') : t('hoy.offline.fresh')}
        </p>
      )}
      {!r.offline && r.slow === 'stale' && (
        <p role="status" className={`mt-2 text-label text-ink-soft ${onCover ? 'on-cover-top' : ''}`}>
          {t('hoy.slow.stale')}
        </p>
      )}
      {/* Con la tapa abierta va abajo, junto al botón que falló. */}
      {r.readWriteError && !onCover && <InlineError message={t('hoy.readWriteError')} className="mt-2" />}

      {r.planFinished ? (
        <div className="mt-8">
          <div className="card overflow-hidden p-0">
            {/* Cabecera cálida tipo certificado */}
            <div
              className="px-6 pb-6 pt-8 text-center bg-accent-tint"
            >
              <div
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-surface text-accent-ink"
              >
                <CheckIcon size={32} strokeWidth={2.4} />
              </div>
              <p
                className="mt-4 eyebrow text-accent-ink"
              >
                {t('hoy.planCompleted')}
              </p>
              <p className="mt-1.5 text-body text-ink-soft">{t('hoy.finishedReading')}</p>
              <h2 className="mt-1 text-detail font-bold leading-tight text-ink">{planName(t, r.plan)}</h2>
            </div>
            {/* Stats ajustados al plan real */}
            <div className="grid grid-cols-2 divide-x divide-hairline border-t border-hairline">
              <StatTile bare center className="py-5" value={r.completedCount} label={t('hoy.daysRead', { count: r.completedCount })} />
              <StatTile bare center className="py-5" value={maxStreak} label={t('hoy.maxStreak', { count: maxStreak })} />
            </div>
            {dateRange && (
              <p className="border-t border-hairline py-3 text-center text-label text-ink-soft">
                {dateRange}
              </p>
            )}
          </div>

          {/* Acciones */}
          <div className="mt-5 space-y-3">
            <button
              type="button"
              onClick={handleShare}
              disabled={sharing}
              aria-busy={sharing}
              className="btn btn-primary flex items-center justify-center gap-2"
            >
              <ShareIcon size={18} /> {sharing ? t('hoy.generatingImage') : t('hoy.shareAchievement')}
            </button>
            <button type="button" onClick={() => setConfirmRenew(true)} className="btn btn-secondary">
              {t('hoy.readPlanAgain')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/planes')}
              className="text-action text-accent-ink"
            >
              {t('hoy.chooseAnotherPlan')}
            </button>
          </div>
          {shareNote === 'downloaded' && (
            <p className="mt-3 text-center text-label text-ink-soft">
              {t('hoy.imageDownloaded')}
            </p>
          )}
          {shareNote === 'error' && <InlineError message={t('hoy.imageError')} className="mt-3 text-center" />}
        </div>
      ) : (
        // La lectura de hoy va abierta sobre la tapa: el pasaje manda. Hecha, sigue
        // en la misma tapa, más baja y con su ✓ (en una tarjeta blanca parecía otra
        // pantalla). Arriba, en chico, el plan y "Día N"
        // (el señalador: sirve para ponerse al día o ir a la par de un grupo), tocable hacia Lecturas; cuánto falta vive en
        // Progreso. Leído, el día siguiente va en el pie.
        // Sin "volver": leer adelantado mueve tu "hoy", y el ancla (useReading)
        // te espera donde dejaste el marcador.
        <>
        <div
          className={onCover ? `on-cover relative mb-5 mt-3 lg:mt-5 lg:px-7 ${readCompact ? 'pb-6 lg:pb-7 lg:pt-4' : 'pb-11 lg:pb-12 lg:pt-6'}` : 'mt-7'}
          style={morphing ? { viewTransitionName: 'today-reading' } : undefined}
        >
          {onCover && (
            <div
              aria-hidden="true"
              className={`today-cover ${doneShown ? 'marked' : ''}`}
              style={morphing ? { viewTransitionName: 'today-cover' } : undefined}
            >
              <div className="today-pages">
                {(aheadLoading ? [] : ribbonPlaces(refsShown)).map((at, i) => (
                  <span key={i} className="today-ribbon" style={{ left: `calc(20px + (100% - 58px) * ${at})` }} />
                ))}
              </div>
            </div>
          )}
          {readCompact ? (
            <>
              <button
                type="button"
                onClick={() => setReadOpen((o) => !o)}
                aria-expanded={readOpen}
                className="cover-row -mt-1 mb-1.5 flex min-h-12 w-full items-center gap-3.5 text-left"
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-action"
                  style={morphing ? { viewTransitionName: 'today-check' } : undefined}
                >
                  <CheckIcon size={13} stroke="var(--on-accent)" strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1">
                  {/* Abierta, los capítulos dicen el pasaje: acá no se repite. */}
                  {readOpen ? (
                    <span className="block text-row font-medium leading-snug text-ink">{t('hoy.read')}</span>
                  ) : (
                    <span
                      className="block w-fit text-[1.3125rem] font-medium leading-snug text-ink"
                      style={{ fontFamily: BRAND_SERIF, viewTransitionName: morphing ? 'today-title' : undefined }}
                    >
                      <span className="sr-only">{t('hoy.read')}: </span>
                      {passageSummary(refsShown, locale)}
                    </span>
                  )}
                  <span className="mt-0.5 block text-label tabular-nums text-ink-soft">
                    {[r.plan && planName(t, r.plan), dayTight].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className={`flex shrink-0 transition-transform duration-base ease-standard ${readOpen ? '-rotate-90' : 'rotate-90'}`}>
                  <RowChevron />
                </span>
              </button>
              {readOpen && (
                <div className="pb-1 pt-3">
                  <PassageList hero refs={refsShown} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
                  <div className="mt-2 flex items-center justify-between gap-3 text-meta font-medium">
                    <Link to="/lecturas" className="flex min-h-11 items-center gap-1 text-ink-soft">
                      {t('nav.lecturas')}
                      <RowChevron />
                    </Link>
                    <button type="button" onClick={() => setConfirmUnmark(true)} className="min-h-11 text-ink-soft">
                      {t('hoy.unmarkConfirm')}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
          {r.plan ? (
            <Link
              to="/lecturas"
              className="-my-2.5 flex min-h-11 min-w-0 items-center gap-1 py-2.5 text-meta font-medium text-ink-soft"
            >
              <span className="line-clamp-2 leading-snug tabular-nums">
                {planName(t, r.plan)}
                {dayTight && ` · ${dayTight}`}
              </span>
              <RowChevron />
            </Link>
          ) : (
            dayLabel && <p className="text-meta font-medium tabular-nums text-ink-soft">{dayLabel}</p>
          )}
          {/* Los pasajes siempre a la vista, leídos o no: son la Palabra del día
              y abrirlos de nuevo no debería costar un toque. */}
          <div className="mt-2 pb-2">
          {viewingAhead && aheadLoading ? (
            <SkeletonPassages />
          ) : (
            // El pasaje mismo es la puerta a la Biblia: cada referencia abre su
            // capítulo (tinta plena, sin color — el toque lo confirma la opacidad
            // al presionar).
            readingUnavailable ? (
              <div className="card p-4" role="alert">
                <h2 className="text-row font-semibold text-ink">{t('hoy.unavailable.title')}</h2>
                <p className="mt-1 text-meta text-ink-soft">{t('hoy.unavailable.text')}</p>
                <button
                  type="button"
                  onClick={viewingAhead ? () => setAheadTry((n) => n + 1) : r.reload}
                  className="btn btn-secondary mt-4"
                >
                  {t('common.retry')}
                </button>
                {/* Sin red el día adelantado no carga: hay salida a donde dejaste el marcador. */}
                {viewingAhead && r.displayDay != null && (
                  <button
                    type="button"
                    onClick={() => {
                      setAheadDay(null)
                      setAheadRefs(null)
                    }}
                    className="text-action mt-1 text-accent-ink"
                  >
                    {t('hoy.unavailable.back', { day: r.displayDay })}
                  </button>
                )}
              </div>
            ) : (
              refsShown && (
                <PassageList
                  hero
                  titleTransitionName={morphing ? 'today-title' : undefined}
                  refs={refsShown}
                  locale={locale}
                  provider={bibleProvider}
                  externalHint={t('hoy.externalBibleHint')}
                />
              )
            )
          )}
          </div>
            </>
          )}
          {/* Acción del día, pegada al pasaje (no fija abajo): junto a la
              lectura sobre la que actúa y sin ocupar pantalla mientras se mira
              el resto. Solo mientras el día mostrado no está leído (marcar) y
              durante el respiro de la marca: el ✓ dibujado aparece en el mismo
              lugar donde estaban los botones. Después, lo que sigue vive en
              «Tu día» y el pie pasa a ser «Leer el día siguiente». */}
          {(!doneShown ? !readingUnavailable : breathing) && (
            <div
              ref={actionBarRef}
              tabIndex={-1}
              className="mt-5 outline-none lg:flex"
            >
              {!doneShown ? (
                myTime.enabled && !viewingAhead ? (
                  // Con "Mi tiempo" activo: el recorrido es lo primario, y marcar
                  // directo queda a un toque al lado, para los días con prisa.
                  // Verbo y sin ✓: en pasado y con el tilde («✓ Ya leí») parecía el
                  // resultado. Si no entra al lado (letra grande), baja de renglón.
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMyTimeOpen(true)}
                      className="btn btn-primary min-h-[52px] w-auto grow whitespace-nowrap px-3 py-3 text-callout lg:min-h-11 lg:grow-0 lg:px-5"
                    >
                      {t('myTime.start')}
                    </button>
                    <button
                      type="button"
                      onClick={markShownDay}
                      aria-label={t('hoy.markRead')}
                      className="btn btn-secondary min-h-[52px] w-auto grow whitespace-nowrap px-1.5 py-[11px] text-callout font-semibold text-ink lg:min-h-11 lg:grow-0 lg:px-5"
                    >
                      {t('hoy.markShort')}
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={markShownDay} className="btn btn-primary min-h-[52px] py-3 text-callout lg:!mx-0 lg:min-h-11">
                    {t('hoy.markRead')}
                  </button>
                )
              ) : (
                // Solo confirma: no es tocable, así un doble toque en «Marcar leído»
                // no desmarca el día. Desmarcar vive en la lectura ya hecha.
                <div className="btn-just-marked flex min-h-[52px] items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-action"
                    style={morphing ? { viewTransitionName: 'today-check' } : undefined}
                  >
                    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="var(--on-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12l5 5L20 7" pathLength="1" className="check-drawn" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-row font-semibold leading-snug text-ink">
                      {aheadOfToday ? t('hoy.read') : t('hoy.readToday')}
                    </span>
                    <span className="moment-in block text-meta text-ink-soft">
                      {!viewingAhead && r.streak >= 2 ? t('hoy.streakDays', { count: r.streak }) : t('hoy.markedNote')}
                    </span>
                  </span>
                </div>
              )}
            </div>
          )}
          {/* En una etiqueta de papel: el rojo sobre la tapa no se lee con ningún
              acento, y en blanco no parecería un error. */}
          {r.readWriteError && onCover && (
            <InlineError message={t('hoy.readWriteError')} className="mt-3 w-fit rounded-inner bg-surface px-3 py-2 font-medium" />
          )}
          {/* Adelantarse es la excepción: en el pie de la tarjeta del plan, al
              que pertenece. */}
          {/* Durante el respiro su lugar lo ocupa el ✓ de la acción de arriba. */}
          {doneShown && nextDay != null && !breathing && (
            <div className="mt-1 border-t border-hairline">
              <button
                type="button"
                onClick={() => readNext(nextDay)}
                className="ml-auto flex min-h-12 w-fit items-center text-meta font-semibold text-accent-ink"
              >
                {t('hoy.readNextDay')} ›
              </button>
            </div>
          )}
        </div>
        <div style={morphing ? { viewTransitionName: 'today-rest' } : undefined}>
          {/* Primer día: cómo se usa, una sola vez (hasta la primera marca). */}
          {r.completedCount === 0 && !viewingAhead && !readingUnavailable && (
            <p className="mt-4 text-label leading-relaxed text-ink-soft">{t('hoy.firstDayHint')}</p>
          )}

          {/* "Tu día": lo que sigue después de leer, en el recorrido de la pantalla.
              Con todo hecho, un cierre arriba: el número de días y "nos vemos
              mañana". Sin pedir más. */}
          {doneShown && (dayRows.length > 0 || (!viewingAhead && !breathing)) && (
            <section className={`mt-7 ${justMarked ? 'moment-in' : ''}`} aria-labelledby="tu-dia">
              {/* La acción va en el encabezado: con Mi tiempo activo y algo
                  pendiente, el recorrido guiado se abre desde acá (la lectura
                  ya marcada no lo deja sin puerta). */}
              <SectionLabel
                id="tu-dia"
                className="mb-2.5 min-h-7"
                action={
                  myTime.enabled && !viewingAhead && !dayAllDone && myTimeLeft ? (
                    <button
                      type="button"
                      onClick={() => setMyTimeOpen(true)}
                      className="-mr-1 flex min-h-11 items-center gap-1 px-1 text-label font-semibold text-accent-ink"
                    >
                      <span aria-hidden="true">✦</span> {t('myTime.title')}
                    </button>
                  ) : null
                }
              >
                {t('hoy.day.kicker')}
              </SectionLabel>
              <TodayCard
                rows={dayRows}
                footer={
                  // Cierra el día con la lectura hecha: quien solo lee en su Biblia
                  // también se despide (nota y oración siguen como invitaciones).
                  !viewingAhead && !breathing ? (
                    <>
                      <span className="font-medium text-accent-ink" style={{ fontFamily: BRAND_SERIF }}>
                        ✦ {totalDays} {t('myTime.done.days', { count: totalDays })}
                      </span>
                      <span className="text-ink-soft"> · {t('myTime.done.bye')}</span>
                    </>
                  ) : null
                }
              />
            </section>
          )}
          {behindNote}
        </div>
        </>
      )}

      {/* Lo extra va después de la tarjeta del día (donde vive la acción). */}
      <div className="lg:order-last" style={morphing ? { viewTransitionName: 'today-extras' } : undefined}>
      {/* Lecturas secundarias del día. Una sola sección para no competir con la
          lectura principal: si no hay grupos/materiales, no ocupa lugar. Con el
          plan terminado sigue visible: ahí son justo lo que queda por leer. */}
      {/* key: al cambiar el día se arma de nuevo (los ✓ y la lectura de cada grupo
          son de una fecha). */}
      <TodayExtras key={localDay} />

      {/* Sugerencias (recordatorio, instalar, meta, Biblioteca, Mi tiempo): una
          por vez y al final, sin cortar entre la lectura y lo tuyo. */}
      <Suspense fallback={null}>
        {showReminderOffer && (
          <ReminderOffer
            onStart={() => setReminderOfferSticky(true)}
            onClose={() => {
              setReminderOfferSticky(false)
              setReminderOfferClosed(true)
            }}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        {showLibraryMoment && (
          <LibraryMoment
            slug={libraryMomentSlug ?? librarySuggestion}
            streak={r.streak}
            onAdded={(slug) => {
              setLibraryMomentSlug(slug)
              setLibraryMomentSticky(true)
            }}
            onClose={() => setLibraryMomentClosed(true)}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        {showGoalOffer && (
          <GoalOffer
            goal={donationGoal}
            moment={moment}
            streak={r.streak}
            onClose={() => setGoalOfferClosed(true)}
          />
        )}
      </Suspense>

      {showIOSInstallCard && (
        <section className="card mt-6 p-4" aria-labelledby="install-ios-title">
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink"
              aria-hidden="true"
            >
              <InstallIcon size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="install-ios-title" className="text-row font-semibold text-ink">
                {t('hoy.install.title')}
              </h2>
              <p className="mt-1 text-meta leading-snug text-ink-soft">{t('hoy.install.textIOS')}</p>
            </div>
          </div>
          <ol className="mt-4 space-y-2">
            {[t('onboarding.extras.step1'), t('onboarding.extras.step2')].map((label, i) => (
              <li key={i} className="flex items-center gap-3">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-label font-semibold text-on-accent bg-accent-action"
                >
                  {i + 1}
                </span>
                <span className="text-body text-ink">{label}</span>
                {i === 0 && (
                  <span className="ml-auto text-accent-ink">
                    <ShareIcon size={20} />
                  </span>
                )}
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="text-action mt-2 text-ink-soft"
            onClick={dismissInstallCard}
          >
            {t('hoy.install.dismiss')}
          </button>
        </section>
      )}

      {showInstallCard && (
        <section className="card mt-6 p-4" aria-labelledby="install-app-title">
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink"
              aria-hidden="true"
            >
              <InstallIcon size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="install-app-title" className="text-row font-semibold text-ink">
                {t('hoy.install.title')}
              </h2>
              <p className="mt-1 text-meta leading-snug text-ink-soft">
                {t('hoy.install.text')}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary mt-4"
            onClick={handleInstall}
            disabled={installing}
            aria-busy={installing}
          >
            {installing ? t('hoy.install.opening') : t('hoy.install.cta')}
          </button>
          <button
            type="button"
            className="text-action mt-1 text-ink-soft"
            onClick={dismissInstallCard}
          >
            {t('hoy.install.dismiss')}
          </button>
        </section>
      )}

      {showMyTimeInvite && (
        <section className="card moment-in mt-6 flex items-start gap-3.5 p-4" aria-labelledby="mytime-invite">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-section bg-accent-tint text-accent-ink"
          >
            ✦
          </span>
          <div className="min-w-0 flex-1">
            <h3 id="mytime-invite" className="text-body font-semibold text-ink">{t('myTime.inviteTitle')}</h3>
            <p className="mt-0.5 text-label leading-snug text-ink-soft">{t('myTime.inviteText')}</p>
            <div className="mt-1 flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setMyTime({ enabled: true, inviteDismissed: true })
                  setMyTimeOpen(true)
                }}
                className="-ml-1 flex min-h-11 items-center px-1 text-meta font-semibold text-accent-ink"
              >
                {t('myTime.inviteTry')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMyTime({ inviteDismissed: true })
                }}
                className="flex min-h-11 items-center px-1 text-meta font-medium text-ink-soft"
              >
                {t('myTime.inviteNo')}
              </button>
            </div>
          </div>
        </section>
      )}

      </div>

      <Suspense fallback={null}>
        {myTimeOpen && dayShown != null && (
          <MyTimeFlow
            refs={refsShown ?? []}
            doneToday={doneShown}
            onMarkRead={async () => {
              if (r.completedCount === 0 && isRecentAccount(profile)) recordFunnel('ob_first_mark')
              r.toggleDay(dayShown)
            }}
            prayedToday={Boolean(prayed)}
            note={note}
            noteEditable={noteEditable}
            onSaveNote={async (body) => {
              const row = await upsertReflection(user.id, planId, shownDay, body, cycle)
              setNote(row)
            }}
            prefs={myTime}
            reflectionsEnabled={reflectionsEnabled}
            daysRead={totalDays}
            onPhoto={() => {
              setMyTimeOpen(false)
              setPhotoOpen(true)
            }}
            onClose={() => setMyTimeOpen(false)}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        {photoOpen && (
          <BiblePhotoSheet
            data={{
              passage: passageLine(refsShown, locale),
              day: shownDay,
              daysRead: totalDays,
              streak: r.streak,
              note: note?.body ?? null,
            }}
            onClose={() => setPhotoOpen(false)}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        {reflectOpen && shownDay != null && (
          <ReflectionSheet
            planName={r.plan ? planName(t, r.plan) : t('common.plan')}
            dayNumber={shownDay}
            initialBody={note?.body ?? ''}
            editable={noteEditable}
            shareData={
              note
                ? {
                    spine: t('progreso.view.camino'),
                    number: fmtISODate(localDateISO(note.created_at), locale, { day: 'numeric', month: 'long' }),
                    sub: t('share.noteSub', {
                      plan: r.plan ? planName(t, r.plan) : t('common.plan'),
                      day: shownDay,
                    }),
                    quote: note.body,
                    filename: `mi-camino-${localDateISO(note.created_at)}.png`,
                  }
                : null
            }
            // Guardar y borrar no la desmontan: la hoja se va con su salida y
            // después llama a onClose. La nota se actualiza ya, detrás.
            onClose={() => setReflectOpen(false)}
            onSave={async (body) => {
              const row = await upsertReflection(user.id, planId, shownDay, body, cycle)
              setNote(row)
            }}
            onDelete={async () => {
              await deleteReflection(user.id, planId, shownDay, cycle)
              setNote(null)
            }}
          />
        )}
      </Suspense>

      {confirmUnmark && (
        <ConfirmDialog
          title={t('hoy.unmarkTitle')}
          message={t('hoy.unmarkMessage')}
          confirmLabel={t('hoy.unmarkConfirm')}
          onConfirm={() => {
            setConfirmUnmark(false)
            setJustMarked(false)
            if (dayShown != null) {
              setUnmarkedDay(dayShown)
              r.toggleDay(dayShown)
            }
          }}
          onCancel={() => setConfirmUnmark(false)}
        />
      )}

      {confirmRenew && (
        <ConfirmDialog
          title={t('hoy.renewTitle', { name: r.plan ? planName(t, r.plan) : t('common.plan') })}
          message={t('hoy.renewMessage')}
          confirmLabel={t('hoy.renewConfirm')}
          busy={renewing}
          error={renewError ? t('common.saveError') : null}
          onConfirm={handleRenew}
          onCancel={() => {
            setConfirmRenew(false)
            setRenewError(false)
          }}
        />
      )}
    </div>
  )
}
