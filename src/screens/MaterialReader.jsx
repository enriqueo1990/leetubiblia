import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import {
  loadMaterialContent,
  peekMaterialContent,
  getMaterial,
  entryOfLabel,
  isMaterialActive,
  positionOf,
  isCalendarMaterial,
  calendarEntryNumber,
  calendarDayOfMonth,
  readOnOf,
  localDateKey,
  nextMaterialToday,
} from '../lib/materials.js'
import { expectedShelf, saveShelf } from '../lib/shelfQueue.js'
import { passageUrl } from '../lib/bible.js'
import { usePreferences } from '../lib/preferences.jsx'
import { bookLabel } from '../i18n/books.js'
import { coverFits, shareCover } from '../lib/coverImage.js'
import { shareCarousel } from '../lib/carouselImage.js'
import { shareOrDownload, shareUrl } from '../lib/canvasKit.js'
import { carouselSections } from '../lib/carousel.js'
import { joinSentences, splitSentences } from '../lib/sentences.js'
import { excerpt } from '../lib/excerpt.js'
import { ListIcon, ShareIcon, ChevronRight, CheckIcon } from '../components/icons.jsx'
import BookCover from '../components/BookCover.jsx'
import { bookAccentVars, materialTheme } from '../lib/materialTheme.js'
import { paragraphs } from '../lib/paragraphs.js'
import { useContentIn } from '../lib/motion.js'
import { useLocalDay } from '../hooks/useLocalDay.js'
import { useReadingPlace } from '../hooks/useReadingPlace.js'
import { isOnline } from '../lib/offline.js'
import { useReaderScale } from '../hooks/useReaderScale.js'
import ReaderTextSheet from '../components/ReaderTextSheet.jsx'
import BackLink from '../components/BackLink.jsx'
import RetryError from '../components/RetryError.jsx'
import { SkeletonDetail } from '../components/Skeleton.jsx'
import MaterialIndexSheet from '../components/MaterialIndexSheet.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ShareImageSheet from '../components/ShareImageSheet.jsx'
import InlineError from '../components/InlineError.jsx'

// Vista de lectura de un material (catecismo, etc.) — un lector tipo libro con
// marcador. Se abre en la pregunta actual (la posición guardada). Navegás libremente
// entre las que ya leíste; en la pregunta del frente, "Marcar como leído" avanza el
// marcador (secuencial, sin saltear — como la lectura del plan). El progreso NO toca
// reading_progress: es tu marcador personal del material, nada más.
//
// Diseño (mismo principio que Hoy): metadata callada, contenido protagonista, UNA
// acción por estado. Se lee como un libro: sin ficha, con la tinta del
// material en la ubicación, los ornamentos y la capitular. La barra es UNA fila
// (‹ · acción · ›): las flechas no se mueven al cambiar de estado y la acción del
// centro dice qué toca — marcar, volver al marcador, volver a empezar. En la
// frontera "Marcar como leído" ocupa el lugar de avanzar (no hay ›).
//
// Materiales por fecha (devocional, cadence 'calendar'): no hay marcador ni
// frontera. Se abre en la lectura de hoy, se navega libremente por todo el año, y
// "Marcar como leído" existe solo en la de hoy (guarda la fecha, readOn). Desde
// otro día, la acción es volver a la de hoy.
//
// Al marcar, la página no se mueve: «Listo por hoy», con «Deshacer», ocupa el lugar del
// botón. Seguir es una opción discreta: la próxima lectura del día para quien llegó desde
// Hoy (quien llegó desde la Biblioteca vino por ese libro), o la siguiente de la obra.
// Una cita como enlace a la Biblia (o texto, si no hay enlace posible).
function RefLink({ refItem, locale, bibleProvider }) {
  const url = passageUrl(refItem, locale, bibleProvider)
  const label = bookLabel(refItem, locale)
  if (!url) return <span className="whitespace-nowrap text-body font-medium text-ink-soft">{label}</span>
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="whitespace-nowrap text-body font-medium transition-opacity active:opacity-50 text-accent-ink"
    >
      {label}
    </a>
  )
}

// Agrupa las citas consecutivas del mismo párrafo (`ref.p`); sin `p`, un solo grupo.
function refGroups(refs) {
  const groups = []
  for (const ref of refs) {
    const p = ref.p ?? null
    const last = groups[groups.length - 1]
    if (last && last.p === p) last.refs.push(ref)
    else groups.push({ p, refs: [ref] })
  }
  return groups
}

// Ornamento de libro entre el encabezado y el texto: dos filetes y un rombo,
// en la tinta del material.
function BookOrnament({ className = '' }) {
  return (
    <svg width="120" height="12" viewBox="0 0 120 12" aria-hidden="true" className={`mx-auto block ${className}`}>
      <path d="M0 6h50M70 6h50" stroke="var(--book-acc)" strokeOpacity="0.45" strokeWidth="1" />
      <path d="M60 1l5 5-5 5-5-5z" fill="var(--book-acc)" />
    </svg>
  )
}

// Texto corrido de libro: un párrafo por bloque. Los párrafos que traen su número ("6. Todo el consejo…", como
// en la Confesión de 1689) lo llevan al margen, como en una edición impresa.
function BookText({ text, size = 'md', className = '' }) {
  const paras = paragraphs(text).map((p) => {
    const m = p.match(/^(\d+)\.\s+([\s\S]*)$/)
    return m ? { num: m[1], text: m[2] } : { num: null, text: p }
  })
  const numbered = paras.some((p) => p.num)
  return (
    <div lang="es" className={`book-text book-text-${size} ${className}`}>
      {paras.map((p, i) =>
        numbered ? (
          <div key={i} className="book-num-row">
            <span className="book-num">{p.num}</span>
            <p>{p.text}</p>
          </div>
        ) : (
          <p key={i}>{p.text}</p>
        )
      )}
    </div>
  )
}

// Una frase para compartir, no un párrafo: hasta ~3 oraciones.
const PHRASE_MAX = 320

// Después de marcar, los toques se ignoran un momento: el segundo de un doble
// toque caería en la ficha nueva y marcaría otra lectura.
const DOUBLE_TAP_MS = 600

// En qué página se abre: la que toca, o la portada si todavía no se leyó nada.
function openingEntry(content, profile, slug, pos, today) {
  const fresh = isCalendarMaterial(slug) ? !readOnOf(profile, slug) : pos === 1
  if (fresh && content.intro?.length > 0) return 0
  return Math.min(isCalendarMaterial(slug) ? today : pos, content.total)
}

// Al seguir con otro material cambia el slug y la ruta es la misma: con la key,
// el lector arranca de cero en vez de arrastrar el marcador del anterior.
export default function MaterialReader() {
  const { slug } = useParams()
  return <Reader key={slug} slug={slug} />
}

function Reader({ slug }) {
  const navigate = useNavigate()
  const from = useLocation().state?.from
  const { user, profile, updateProfile } = useAuth()
  const { t, locale, bibleProvider } = usePreferences()

  const [content, setContent] = useState(() => peekMaterialContent(slug)) // null = cargando
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState(false) // falló el import del material
  const [attempt, setAttempt] = useState(0)
  const [pos, setPos] = useState(() => positionOf(profile, slug) ?? null) // marcador optimista (próxima sin leer, 1-based)
  const [n, setN] = useState(() => (content && pos != null ? openingEntry(content, profile, slug, pos, calendarEntryNumber()) : null)) // pregunta que se está viendo
  // Hacia dónde se pasó la página: la que llega entra desde ese lado.
  const [page, setPage] = useState({ n, dir: 0 })
  if (page.n !== n) setPage({ n, dir: page.n == null ? 0 : n > page.n ? 1 : -1 })
  const turned = page.dir > 0 ? 'page-from-right' : page.dir < 0 ? 'page-from-left' : ''
  const appeared = useContentIn(n != null)
  const [indexOpen, setIndexOpen] = useState(false) // hoja de índice
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false) // "Quitar del estante"
  // Falló guardar: 'top' (la ficha cambió y se mira desde arriba) o 'bottom' (por
  // fecha: el toque fue al pie y la página no se movió).
  const [saveError, setSaveError] = useState(null)
  const [shareSnap, setShareSnap] = useState(null) // hoja de compartir abierta: { data, carousel }
  const [pick, setPick] = useState(null) // "Elegir una frase": { start, end } (índices de oración) o null
  const [sharing, setSharing] = useState(false) // generando la imagen para compartir
  const [shareError, setShareError] = useState(false)
  const [confirmUnmark, setConfirmUnmark] = useState(false) // por fecha: desmarcar la de hoy
  const [textSheet, setTextSheet] = useState(false) // hoja "Aa": tamaño de la letra de lectura
  const readerScale = useReaderScale()
  useEffect(() => setPick(null), [n])
  // La última marca de esta visita: { op: la operación guardada, at: ficha donde se
  // avisa, n: la que se leyó, before: { pos, readOn } }. `before` es lo que «Deshacer»
  // devuelve tal cual: lo que había en el servidor, si iba distinto que la pantalla.
  const [marked, setMarked] = useState(null)
  const markOp = marked?.op ?? null
  const calendar = isCalendarMaterial(slug)
  // Por fecha, el día es el de la página abierta, no el del reloj: quien empieza a
  // las 23:55 y marca a las 00:05 leyó la de ayer. Cambia al volver a la app, y no
  // con algo abierto encima.
  const busy = indexOpen || confirmRemove || !!shareSnap || !!pick || sharing || confirmUnmark || textSheet
  const day = useLocalDay(busy)
  const today = calendarEntryNumber(new Date(`${day}T12:00:00`))
  const [readOn, setReadOn] = useState(() => (pos == null ? null : readOnOf(profile, slug))) // último día marcado (optimista, como pos)
  const readToday = calendar && readOn != null && readOn >= day
  const markedAt = useRef(-Infinity) // cuándo se marcó, para ignorar el doble toque
  const [savedHere, setSavedHere] = useState(false) // el último avance espera señal
  const pageRef = useRef(null)
  // Solo se recuerda el lugar de la lectura en curso: mirar otra no lo pisa.
  const size = content?.total ?? 0
  const current = calendar ? today : Math.min(pos, size)
  const closing = !calendar && pos > size && marked?.at === n
  const place = useReadingPlace({ root: pageRef, uid: user?.id, slug, n, on: n > 0 && n === current && !pick && !closing })
  const [leaving, setLeaving] = useState(false) // esperando el guardado para seguir
  const doneRef = useRef(null) // el cierre: «Listo por hoy», al pie, o la obra terminada
  const markRef = useRef(null) // el botón «Marcar como leído»
  const refocus = useRef(false) // devolverle el foco al deshacer
  const lastSave = useRef(0)
  const saving = useRef(null) // el guardado en curso de este lector, si hay
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // Cargar el contenido (import dinámico, cacheado).
  useEffect(() => {
    let on = true
    setLoadError(false)
    loadMaterialContent(slug)
      .then((c) => {
        if (!on) return
        if (!c) setNotFound(true)
        else setContent(c)
      })
      // Sin red, o un chunk viejo tras un deploy: avisar con reintento en vez de
      // dejar el skeleton para siempre.
      .catch(() => on && setLoadError(true))
    return () => {
      on = false
    }
  }, [slug, attempt])

  // Sembrar el marcador desde el perfil una sola vez (después queda local/optimista).
  useEffect(() => {
    if (pos != null) return
    const saved = positionOf(profile, slug)
    if (saved == null) return
    setPos(saved)
    setReadOn(readOnOf(profile, slug))
  }, [profile, slug, pos])

  // Abrir en la pregunta actual (marcador), acotada al total. Si todavía no leyó
  // nada y el material tiene introducción, abrir en la portada (n=0). Por fecha:
  // en la lectura de hoy (o en la portada, si nunca marcó ninguna).
  useEffect(() => {
    if (n != null || pos == null || !content) return
    setN(openingEntry(content, profile, slug, pos, today))
  }, [n, pos, content, profile, slug, today])

  // Por fecha, al volver otro día: si la de ayer quedó leída, se abre la de hoy. Si
  // no, la página no se cambia (puede estar por la mitad) y la acción pasa a ser «Ir
  // a la lectura de hoy».
  const shownDay = useRef(day)
  useEffect(() => {
    const prev = shownDay.current
    if (prev === day) return
    shownDay.current = day
    if (!calendar) return
    setMarked(null)
    const was = calendarEntryNumber(new Date(`${prev}T12:00:00`))
    if (readOn != null && readOn >= prev) setN((cur) => (cur === was ? today : cur))
  }, [day, today, calendar, readOn])

  // Al cambiar de pregunta, volver arriba: si la anterior era larga y quedaste
  // scrolleado, la ficha nueva se lee desde el título (salto instantáneo, sin
  // animación de scroll — es lectura, no espectáculo).
  // La lectura en curso vuelve al renglón donde se dejó, también después de mirar otra.
  const { restore } = place
  useEffect(() => {
    if (n == null) return
    if (!restore()) window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])

  // Al marcar, la página no se mueve: «Listo por hoy» aparece donde estaba el botón, y
  // solo se corre lo justo si no entra. Terminada la obra, su cierre se ve desde arriba.
  useEffect(() => {
    if (!markOp) {
      // El cierre se fue con el botón que tenía el foco: pasa a la acción.
      if (refocus.current) markRef.current?.focus({ preventScroll: true })
      refocus.current = false
      return
    }
    if (closing) window.scrollTo(0, 0)
    else doneRef.current?.scrollIntoView({ block: 'nearest' })
    if (!calendar) doneRef.current?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markOp, calendar])

  // Slug inexistente, o material que el usuario no activó → volver al catálogo.
  if (notFound) return <Navigate to="/materiales" replace />
  if (profile && !isMaterialActive(profile, slug)) return <Navigate to="/materiales" replace />

  if (loadError && !content) {
    return (
      <div className="pt-2">
        <BackLink to="/materiales" label={t('nav.materiales')} />
        <RetryError message={t(isOnline() ? 'common.loadError' : 'materialReader.needsNetwork')} onRetry={() => setAttempt((x) => x + 1)} />
      </div>
    )
  }

  if (!content || pos == null || n == null) {
    return <SkeletonDetail />
  }

  const total = content.total
  const hasIntro = Array.isArray(content.intro) && content.intro.length > 0
  const isIntro = n === 0 // "ficha 0": portada con contexto histórico, sin marcador
  const entry = isIntro ? null : content.entries[n - 1]
  // Con `headingRef`, la primera cita es la del versículo del encabezado y se
  // muestra junto a él; el pie queda para las demás (si las hay).
  const headingRef = content.headingRef && entry?.refs.length ? entry.refs[0] : null
  const footRefs = entry ? (headingRef ? entry.refs.slice(1) : entry.refs) : []
  const completed = !calendar && pos > total
  const sentences = pick && entry ? splitSentences(entry.answer) : []
  const atFrontier = calendar ? n === today && !readToday : !completed && n === pos // lista para marcar
  const maxN = calendar ? total : Math.min(pos, total) // no se avanza más allá de lo leído (+ la del frente)
  const canPrev = n > (hasIntro ? 0 : 1)
  const canNext = n < maxN
  // «Listo por hoy»: después de marcar, en la misma ficha que se leyó.
  const showDone = !calendar && !pick && marked?.at === n
  // Marcó la última: la obra se cierra, en vez de repetir la lectura.
  const finished = showDone && completed
  // Qué sigue, solo para quien viene de Hoy.
  const fromToday = from?.to === '/'
  const nextUp = fromToday ? nextMaterialToday(expectedShelf(user?.id, profile), slug) : null
  // Todo material se lee como un libro (sin ficha), con tres
  // formas según el género: el devocional (versículo como epígrafe, capitular,
  // firma), el catecismo (pregunta y respuesta; capitular solo si la respuesta
  // es larga) y la confesión (título del capítulo o artículo, capitular, párrafos
  // numerados al margen).
  const unit = getMaterial(slug)?.unit ?? 'question'
  const genre = calendar ? 'devotional' : unit === 'question' ? 'catechism' : 'confession'
  const tomorrow = calendar && n === today && n < total ? content.entries[n] : null
  // Portada: el pie de la tapa ("C. H. Spurgeon · 1865") y la cantidad debajo.
  const th = materialTheme(slug)
  const coverByline = [th.byline, th.year].filter(Boolean).join(' · ') || null
  const coverCount = t(`library.count.${unit}`, { count: total })

  // Avance optimista PERO honesto: la UI avanza ya, y si el guardado falla se
  // revierte y se avisa (canon: nunca mostrar un estado que no quedó guardado).
  // `op` dice qué se quiso hacer (ver shelfQueue.js); `next`, cómo se ve mientras
  // tanto; `back` = { n, marked }, la ficha y el aviso que había antes del toque.
  async function persist(op, next, back) {
    setPos(next.pos)
    setReadOn(next.readOn)
    setSaveError(null)
    const id = ++lastSave.current
    const save = saveShelf({ uid: user?.id, profile, updateProfile, op })
    saving.current = save
    const { ok, pending, list, had } = await save
    if (saving.current === save) saving.current = null
    if (ok && op.type === 'mark' && had) {
      const before = { pos: had.position, readOn: had.readOn ?? null }
      setMarked((m) => (m?.op === op ? { ...m, before } : m))
    }
    // Si después hubo otro toque, manda el resultado de ese.
    if (id !== lastSave.current) return
    setSavedHere(!!pending)
    const saved = { active_materials: list }
    if (ok && !isMaterialActive(saved, slug)) return // se quitó en otro dispositivo
    const pos0 = positionOf(saved, slug) ?? 1
    const readOn0 = readOnOf(saved, slug)
    if (pos0 === next.pos && readOn0 === next.readOn) return // ya estaba así
    // Lo guardado puede no ser lo pedido, aunque haya salido bien: en otro
    // dispositivo ya iba más adelante. Se adopta el marcador sin mover la ficha: lo
    // que se está leyendo queda en pantalla, y la acción pasa a «Volver a la
    // pregunta 60». Si falló, además se vuelve a la ficha de antes.
    setPos(pos0)
    setReadOn(readOn0)
    const clamp = (x) => (calendar ? x : Math.min(x, pos0, total))
    if (ok) return setN(clamp)
    setN(clamp(back.n))
    refocus.current = !calendar && !back.marked
    setMarked(back.marked)
    setSaveError(calendar ? 'bottom' : 'top')
  }

  function markRead() {
    markedAt.current = performance.now()
    place.forget()
    const next = { pos: calendar ? pos : n + 1, readOn: calendar ? day : localDateKey() }
    const op = { type: 'mark', slug, position: next.pos, readOn: next.readOn }
    setMarked({ op, at: n, n, before: { pos, readOn } })
    persist(op, next, { n, marked: null })
  }

  // Devuelve la posición y la marca del día que había: si hoy ya habías leído
  // otra, el día sigue leído. Se vuelve a la ficha que se leyó (o al marcador, si
  // en otro dispositivo se había vuelto a empezar).
  function undoMark() {
    const undone = marked
    refocus.current = true
    setMarked(null)
    setN(Math.min(undone.n, undone.before.pos))
    persist({ type: 'undo', slug, of: undone.op }, undone.before, { n: undone.at, marked: undone })
  }

  // Por fecha: desmarcar la de hoy. La marca anterior se conoce si se marcó en
  // esta visita; si no, o si también era de hoy, queda sin fecha.
  function unmarkToday() {
    const before = marked?.before.readOn ?? null
    const next = { pos, readOn: before != null && before >= day ? null : before }
    setMarked(null)
    persist({ type: 'unmark', slug, readOn: next.readOn }, next, { n, marked })
  }

  // Salir espera al guardado que esté en curso: si falla, hay que verlo acá. Uno
  // que ya falló y se avisó no frena nada. Con replace, «atrás» vuelve a Hoy y no
  // recorre las lecturas del día.
  async function goOn(slugNext) {
    if (leaving) return
    setLeaving(true)
    const pending = await saving.current
    if (!alive.current) return
    setLeaving(false)
    if (pending && !pending.ok) return
    if (slugNext) navigate(`/materiales/${slugNext}`, { replace: true, state: { from } })
    // Hoy es la entrada anterior del historial (`from` lo pone su enlace): se vuelve
    // a esa. Reemplazar dejaba dos Hoy seguidos y un «atrás» que no hacía nada.
    else if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/', { replace: true })
  }

  function restart() {
    place.forget()
    setMarked(null)
    setN(hasIntro ? 0 : 1) // volver a empezar = volver a la portada
    persist({ type: 'restart', slug }, { pos: 1, readOn: null }, { n, marked: null })
  }

  // Cómo seguir después de leer lo de hoy, sin empujar: un renglón, no un botón lleno.
  const goOnLink = fromToday && (
    <button type="button" onClick={() => goOn(nextUp?.slug)} disabled={leaving} aria-busy={leaving} className="text-action text-accent-ink">
      {nextUp ? t('materialReader.nextReading', { name: nextUp.name }) : t('materialReader.backToday')}
    </button>
  )
  // La salida de una obra terminada.
  const goOnButton = fromToday && (
    <button
      type="button"
      onClick={() => goOn(nextUp?.slug)}
      disabled={leaving}
      aria-busy={leaving}
      className="btn btn-primary"
    >
      {nextUp ? t('materialReader.nextReading', { name: nextUp.name }) : t('materialReader.backToday')}
    </button>
  )
  const saveErrorNote = saveError && (
    <p className="pb-1 text-label text-danger" role="alert">
      {t('materialReader.saveError')}
    </p>
  )

  // La portada de esta entrada (la i18n se resuelve acá: el módulo de dibujo
  // recibe textos ya armados). `quote` = la frase elegida; sin ella, la respuesta
  // entera (un devocional por fecha comparte su primer párrafo: la meditación
  // completa va en el carrusel). Los catecismos no se recortan.
  const isDay = getMaterial(slug)?.unit === 'day'
  const stripRange = (q) => q.replace(/\s*\(\d+[–-]\d+\)\s*$/, '') // "(1–5)" sobra en la tapa
  function coverData(quote = null) {
    const read = pos - 1 // entradas ya leídas: el dato personal ("Llevo 42 de 129")
    return {
      slug,
      spine: content.name,
      number: isDay ? entryOfLabel(t, slug, entry.number, total, locale) : String(entry.label ?? entry.number),
      sub: isDay ? (headingRef ? bookLabel(headingRef, locale) : null) : stripRange(entry.question),
      quote: quote ?? (isDay ? excerpt(entry.answer) : entry.answer),
      personal: !calendar && read > 0 ? t('share.personalMaterial', { n: Math.min(read, total), total }) : null,
    }
  }

  // Carrusel: solo cuando la respuesta COMPLETA no entra en una portada (1689,
  // artículos largos de la Belga, la meditación entera de un devocional). Va
  // completa, repartida en láminas; la portada única sigue con su recorte.
  async function carouselData(data) {
    if (await coverFits({ ...data, quote: entry.answer })) return null
    const label = (ref) => bookLabel(ref, locale)
    // Con headingRef (devocional), el título ES el versículo: su cita va en la
    // portada, debajo, y no se repite al final del texto (como en el lector).
    const sections = carouselSections({ ...entry, refs: footRefs }, label)
    const numbered = sections.some((s) => s.label)
    // Pocas citas se nombran ("Romanos 1:20 · Salmo 19:1"); muchas, se cuentan.
    const refsNote = headingRef
      ? label(headingRef)
      : entry.refs.length > 3
        ? t('materialReader.carouselRefs', { count: entry.refs.length })
        : entry.refs.map(label).join(' · ')
    const nextEntry = !calendar ? content.entries[n] : null
    return {
      slug,
      spine: content.name,
      number: data.number,
      title: isDay ? entry.question : stripRange(entry.question),
      coverNote: [numbered && t('materialReader.carouselParagraphs', { count: sections.length }), refsNote]
        .filter(Boolean)
        .join(' · '),
      sections,
      next: nextEntry ? stripRange(nextEntry.question) : null,
      inviteTitle: t('share.inviteTitle', { name: getMaterial(slug)?.shortName ?? content.name }),
      personal: data.personal,
      labels: {
        swipe: t('materialReader.carouselSwipe'),
        more: t('materialReader.carouselMore'),
        cont: t('materialReader.carouselCont'),
        refsLabel: t('share.refsLabel'),
        next: t('share.nextUp'),
        markRead: t('hoy.markRead'),
        free: t('materialReader.carouselInviteFree'),
      },
    }
  }

  // La hoja recibe una foto fija de los datos al abrirse: así la vista previa
  // no se regenera con cada render del lector (el carrusel son varias láminas).
  async function openShare() {
    const data = coverData()
    setShareSnap({ data, carousel: await carouselData(data) })
  }

  // "Elegir una frase": la hoja se cierra y la ficha entra en modo selección;
  // al confirmar, la hoja vuelve con la frase elegida como protagonista.
  function startPicking() {
    setShareSnap(null)
    setPick({ start: null, end: null })
  }
  function sharePhrase() {
    const quote = joinSentences(sentences, pick.start, pick.end)
    setPick(null)
    setShareSnap({ data: coverData(quote), carousel: null })
  }
  // Tocar una oración la elige; tocar otra extiende el rango hasta ella (las
  // frases van seguidas). Tocar dentro de un rango ya armado vuelve a empezar.
  function tapSentence(i) {
    setPick((p) => {
      const lo = Math.min(p.start ?? i, p.end ?? i)
      const hi = Math.max(p.start ?? i, p.end ?? i)
      if (p.start == null || (i >= lo && i <= hi && lo !== hi)) return { start: i, end: i }
      const start = Math.min(lo, i)
      const end = Math.max(hi, i)
      // Una frase, no un párrafo.
      if (joinSentences(sentences, start, end).length > PHRASE_MAX) return p
      return { start, end }
    })
  }

  // La historia animada ya grabada en la hoja: se comparte con el toque nuevo.
  // La hoja se cierra sola, con su salida (onCancel la desmonta al terminar).
  async function shareVideo(blob) {
    setShareError(false)
    try {
      await shareOrDownload(
        [{ blob, filename: `${slug}-${entry.number}-historia.mp4` }],
        t('shareImage.fromApp', { url: shareUrl('material') }),
      )
    } catch {
      setShareError(true)
    }
  }

  // Compartir con el estilo y formato elegidos en la hoja (la hoja misma los
  // recuerda en el dispositivo). La hoja se cierra sola, con su salida.
  async function handleShare(variant, format, { personal }) {
    if (sharing || !shareSnap) return
    const { data, carousel } = shareSnap
    setSharing(true)
    setShareError(false)
    const text = t('shareImage.fromApp', { url: shareUrl('material') })
    try {
      if (format === 'carousel' && carousel) {
        await shareCarousel({
          ...carousel,
          personal: personal ? carousel.personal : null,
          variant,
          text,
          filename: `${slug}-${entry.number}`,
        })
      } else {
        await shareCover({
          ...data,
          personal: personal ? data.personal : null,
          variant,
          format,
          text,
          filename: `${slug}-${entry.number}${format === 'story' ? '-historia' : ''}.png`,
        })
      }
    } catch {
      setShareError(true)
    } finally {
      setSharing(false)
    }
  }

  // Encabezado de la entrada según el género. La confesión con sección propia
  // ("Capítulo 1, párrafos 1–5") la usa como ubicación; el resto, su número.
  const kicker = entry && (genre === 'confession' && entry.section ? entry.section : entryOfLabel(t, slug, entry.number, total, locale))
  const kickerSub = entry && genre !== 'devotional' && !entry.section ? entry.blockTitle : null
  const bodySize = genre === 'catechism' ? 'lg' : 'md'
  // "Volver a la pregunta 12" / "Volver al artículo 12" / "Volver a donde ibas"
  // (los materiales por 'item' no numeran igual que el marcador).
  const backToLabel = calendar ? null : t(`materialReader.backTo.${unit}`, { n: Math.min(pos, total) })

  return (
    <div
      onClickCapture={(e) => {
        if (performance.now() - markedAt.current > DOUBLE_TAP_MS) return
        e.preventDefault()
        e.stopPropagation()
      }}
      ref={pageRef}
      className="book relative isolate flex min-h-[calc(100dvh-120px)] flex-col pt-2"
      style={{ ...bookAccentVars(slug), '--reader-scale': readerScale.scale }}
    >
      {/* Header según el canon (como Hoy: navegación a la izquierda, acción a la
          derecha). La miga es BackLink: honesta con el origen (desde el catálogo
          vuelve a Materiales; desde Hoy, a Hoy). "Índice" abre la hoja de bloques
          y preguntas. */}
      <div className="flex items-center justify-between">
        <BackLink to="/" label={t('nav.hoy')} />
        <div className="flex items-center gap-2">
          {/* Compartir la pregunta como imagen — solo en fichas de pregunta
              (la portada no es contenido compartible). Icono solo: "Índice"
              conserva su etiqueta porque nombra un lugar, no una acción obvia. */}
          {/* "Aa": el tamaño de la letra de lectura, como en Kindle. */}
          <button
            type="button"
            onClick={() => setTextSheet(true)}
            aria-label={t('materialReader.textSize')}
            className="flex h-11 w-11 items-center justify-center text-ink-soft transition-colors hover:text-accent-ink"
          >
            <span aria-hidden="true" className="text-label font-medium">
              A<span className="text-[1.125rem]">a</span>
            </span>
          </button>
          {!isIntro && (
            <button
              type="button"
              onClick={openShare}
              disabled={sharing}
              aria-label={t('materialReader.share')}
              className="flex h-11 w-11 items-center justify-center text-ink-soft transition-colors hover:text-accent-ink disabled:opacity-50"
            >
              <ShareIcon size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIndexOpen(true)}
            className="-mr-2 flex min-h-11 items-center gap-1.5 px-2 text-label font-medium text-ink-soft transition-colors hover:text-accent-ink"
          >
            <ListIcon size={16} />
            {t('materialReader.index')}
          </button>
        </div>
      </div>

      {/* La entrada como página de libro (ubicación, título, texto, citas al pie).
          key={n}: al cambiar de entrada se pasa la página, desde el lado al que se avanza. */}
      {/* Anuncia la ficha nueva al marcar leída (el foco se queda en el botón). Fuera
          de la ficha con key: esa se remonta y un aviso recién montado no se lee. */}
      <p role="status" className="sr-only">
        {!isIntro && entry
          ? `${entryOfLabel(t, slug, entry.number, total, locale)}${entry.question ? ` · ${entry.question}` : ''}`
          : ''}
      </p>

      {saveError === 'top' && <div className="mt-3">{saveErrorNote}</div>}
      {savedHere && !saveError && <p role="status" className="mt-3 text-label text-ink-soft">{t('common.savedHere')}</p>}

      {finished && (
        <section
          ref={doneRef}
          tabIndex={-1}
          aria-labelledby="obra-terminada"
          className="moment-in-now flex flex-1 flex-col items-center justify-center py-8 text-center outline-none lg:flex-none"
        >
          <BookCover slug={slug} size="hero" meta={coverByline} className="w-[172px]" />
          <p className="mt-8 text-row text-ink-soft">{t('materialReader.finished')}</p>
          <h1 id="obra-terminada" className="mt-1 text-balance text-screen font-bold text-ink">
            {content.name}
          </h1>
          <p className="mt-3 max-w-[30ch] text-row leading-relaxed text-ink-soft">{t('materialReader.finishedKeep')}</p>
          <div className="mt-8 w-full lg:max-w-[340px]">
            {goOnButton || (
              <Link to="/materiales" className="btn btn-primary block">
                {t('materialReader.chooseNext')}
              </Link>
            )}
            {goOnButton && (
              <Link to="/materiales" className="text-action mt-2 text-accent-ink">
                {t('materialReader.chooseNext')}
              </Link>
            )}
            <button type="button" onClick={undoMark} disabled={leaving} className="text-action text-ink-soft">
              {t('common.undo')}
            </button>
          </div>
        </section>
      )}

      {finished ? null : isIntro ? (
        /* Ficha 0 — portada: contexto histórico. No es una pregunta: no se marca,
           no mueve el marcador. Acá vive el nombre completo del material. */
        <div key="intro" className={`${turned || appeared} mt-5`} data-cover-open="">
          {/* La tapa grande, como al abrir un libro de la colección. */}
          <BookCover travelId={slug} slug={slug} size="hero" meta={coverByline} className="mx-auto w-[196px]" />
          <div className="mt-7 text-center">
            <h1 className="text-[1.75rem] font-bold leading-[1.1] tracking-[-0.01em] text-ink">
              {content.name}
            </h1>
            {content.author && <p className="mt-1.5 text-body text-ink-soft">{content.author}</p>}
            {coverCount && <p className="mt-1 text-label text-ink-soft">{coverCount}</p>}
            {locale !== 'es' && <p className="mt-1 text-label text-ink-soft">{t('materiales.inSpanish')}</p>}
            <BookOrnament className="mt-5" />
          </div>
          <p className="sr-only">{t('materialReader.intro')}</p>
          <BookText text={content.intro.join('\n\n')} small className="mt-5" />
        </div>
      ) : (
      <div key={n} className={`${turned || appeared} mt-5`}>
        {/* Una línea de ubicación arriba (la fecha, la pregunta, el capítulo) y,
            si hace falta, el bloque debajo. El estado leída/actual NO va acá: ya
            lo comunica la barra de abajo. Cada estado se dice una sola vez. */}
        <div>
          <p className="text-callout font-semibold tabular-nums text-accent-ink">{kicker}</p>
          {kickerSub && <p className="mt-0.5 text-body text-ink-soft">{kickerSub}</p>}
          {genre === 'devotional' ? (
            /* El versículo como epígrafe, la cita debajo. */
            <>
              <h1
                lang="es"
                className="mt-3 text-[1.75rem] leading-[1.2] tracking-[-0.02em] text-ink"
                style={{ fontWeight: 700, textWrap: 'pretty' }}
              >
                {entry.question}
              </h1>
              {headingRef && (
                <p className="mt-1.5 flex min-h-9 items-center">
                  <RefLink refItem={headingRef} locale={locale} bibleProvider={bibleProvider} />
                </p>
              )}
            </>
          ) : genre === 'catechism' ? (
            <h1
              lang="es"
              className="mt-3 text-[1.875rem] leading-[1.15] tracking-[-0.025em] text-ink"
              style={{ fontWeight: 700, textWrap: 'pretty' }}
            >
              {entry.question}
            </h1>
          ) : (
            <h1
              lang="es"
              className="mt-3 text-screen text-ink"
              style={{ fontWeight: 700, textWrap: 'pretty' }}
            >
              {stripRange(entry.question)}
            </h1>
          )}
        </div>

        {pick ? (
          // Modo "Elegir una frase": cada oración se toca; el rango elegido se
          // resalta con el tinte del acento. Los párrafos conservan su aire.
          <div className={`book-text book-text-${bodySize} mt-6`}>
            {[...new Set(sentences.map((x) => x.para))].map((para) => (
              <p key={para}>
                {sentences.map((x, i) => {
                  if (x.para !== para) return null
                  const lo = Math.min(pick.start ?? -1, pick.end ?? -1)
                  const hi = Math.max(pick.start ?? -1, pick.end ?? -1)
                  const on = pick.start != null && i >= lo && i <= hi
                  return (
                    // En línea (no <button>, que corta el renglón): el texto fluye
                    // como al leer; el resaltado sigue los renglones.
                    <span key={i}>
                      <span
                        role="button"
                        tabIndex={0}
                        aria-pressed={on}
                        onClick={() => tapSentence(i)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            tapSentence(i)
                          }
                        }}
                        className="cursor-pointer rounded-[4px] transition-colors"
                        style={{
                          backgroundColor: on ? 'var(--accent-tint)' : 'transparent',
                          boxDecorationBreak: 'clone',
                          WebkitBoxDecorationBreak: 'clone',
                          padding: '2px 0',
                        }}
                      >
                        {x.text}
                      </span>{' '}
                    </span>
                  )
                })}
              </p>
            ))}
          </div>
        ) : (
          <BookText text={entry.answer} size={bodySize} className="mt-6" />
        )}

        {content.author && (
          /* La firma al pie, como en el libro. Provisoria en texto: va a ser la
             firma manuscrita de Spurgeon (dominio público) cuando esté el escaneo. */
          <div className="mt-6 flex flex-col items-end pr-1">
            <p className="text-detail font-semibold leading-none text-ink">
              {content.author}
            </p>
            <p className="mt-2 text-label font-bold uppercase tracking-[0.2em] text-ink-soft">
              {[getMaterial(slug)?.shortName, th.year].filter(Boolean).join(' · ')}
            </p>
          </div>
        )}

        {/* Citas de apoyo, para buscarlas en la Biblia: unas pocas van como botones;
            muchas (una confesión), como notas al pie, en renglones. Si la
            entrada junta varios párrafos (p. ej. un capítulo de la 1689), cada
            cita trae su párrafo (`p`) y van en un renglón por párrafo, con su
            número delante, como las notas de una confesión impresa. */}
        {footRefs.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-2 text-section font-bold tracking-tight text-ink">{t('materialReader.inYourBible')}</h2>
            {footRefs.length <= 10 && footRefs.every((ref) => ref.p == null) ? (
              <ul className="-ml-1 flex flex-wrap">
                {footRefs.map((ref, i) => {
                  const url = passageUrl(ref, locale, bibleProvider)
                  const pill = <span className="flex h-9 items-center rounded-full bg-accent-tint px-3.5 text-body font-semibold text-accent-ink">{bookLabel(ref, locale)}</span>
                  const cls = 'flex min-h-11 items-center px-1'
                  return (
                    <li key={i}>
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className={`${cls} transition-opacity active:opacity-50`}>
                          {pill}
                        </a>
                      ) : (
                        <span className={cls}>{pill}</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : refGroups(footRefs).map((g, gi) => (
              <p key={gi} className="leading-relaxed">
                {g.p != null && (
                  <span className="mr-2 text-label font-medium tabular-nums text-ink-soft">{g.p}</span>
                )}
                {g.refs.map((ref, i) => {
                  const url = passageUrl(ref, locale, bibleProvider)
                  const last = i === g.refs.length - 1
                  return (
                    // nowrap por pasaje con el "·" pegado al final: el separador cierra
                    // renglón, nunca lo abre. El espacio de quiebre va fuera del nowrap.
                    <span key={i}>
                      <span className="whitespace-nowrap">
                        {url ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block py-1 text-body font-medium transition-opacity active:opacity-50 text-accent-ink"
                          >
                            {bookLabel(ref, locale)}
                          </a>
                        ) : (
                          <span className="text-body text-ink">{bookLabel(ref, locale)}</span>
                        )}
                        {!last && (
                          <span aria-hidden="true" className="text-ink-soft" style={{ opacity: 0.5 }}>
                            {' · '}
                          </span>
                        )}
                      </span>
                      {!last && ' '}
                    </span>
                  )
                })}
              </p>
            ))}
          </div>
        )}
        {/* Devocional: cierre con ornamento y lo que viene mañana. */}
        {tomorrow && !pick && (
          <>
            <BookOrnament className="mt-8" />
            <p className="mb-6 mt-3.5 text-center text-label leading-snug text-ink-soft">
              {t('materialReader.tomorrow', { title: tomorrow.question })}
            </p>
          </>
        )}
      </div>
      )}

      {completed && !isIntro && !finished && (
        <p className="mt-6 text-meta text-ink-soft">
          <span aria-hidden="true" className="text-accent-ink">✓ </span>
          {t('materialReader.completed')}
        </p>
      )}

      {/* En móvil crece para que, en una entrada corta, la acción quede al pie de
          la pantalla; en desktop no crece y la acción queda pegada al texto. */}
      {!finished && <div className="flex-1 lg:hidden" />}

      {/* Zona de acción, en una sola fila ‹ · acción · ›:
          — frontera: marcar como leído
          — repaso: volver al marcador
          — completado: volver a empezar
          — por fecha: marcar la de hoy / leída hoy / ir a la de hoy
          Va al FINAL del texto, no fija: se toca al terminar de leer, y mientras
          se lee no ocupa pantalla (la tab bar también se aparta al bajar). En
          una entrada corta el espaciador de arriba la deja al pie igual. Solo
          "Elegir una frase" la fija abajo (la acción se usa mientras se recorre el
          texto) y la portada la primera vez: la biografía es larga y el botón para
          empezar quedaba dos pantallas más abajo. */}
      {!finished && <div className={`${pick || (isIntro && (calendar || pos === 1)) ? 'action-bar' : 'action-inline'} space-y-1`}>
        {saveError === 'bottom' && saveErrorNote}
        {shareError && <InlineError message={t('materialReader.shareError')} className="pb-1" />}
        {pick ? (
          <>
            <p className="pb-1 text-center text-label text-ink-soft">{t('share.pickHint')}</p>
            <button
              type="button"
              onClick={sharePhrase}
              disabled={pick.start == null}
              className="btn btn-primary"
            >
              {t('share.sharePhrase')}
            </button>
            <button
              type="button"
              onClick={() => setPick(null)}
              className="text-action text-ink-soft"
            >
              {t('common.cancel')}
            </button>
          </>
        ) : calendar && isIntro ? (
          /* Por fecha, la portada siempre lleva a la lectura de hoy. */
          <button type="button" onClick={() => setN(today)} className="btn btn-primary">
            {t('materialReader.startToday', { date: entryOfLabel(t, slug, today, total, locale) })}
          </button>
        ) : isIntro && pos === 1 ? (
          /* Primera visita (nada leído): la portada invita a arrancar. */
          <button type="button" onClick={() => setN(1)} className="btn btn-primary">
            {t('materialReader.start')}
          </button>
        ) : showDone ? (
          /* Recién marcada: el cierre ocupa el lugar del botón. */
          <section ref={doneRef} tabIndex={-1} aria-label={t('materialReader.doneToday')} className="check-draw-now scroll-mb-28 outline-none">
            <div className="flex min-h-[52px] items-center gap-3">
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-action text-on-accent">
                <CheckIcon size={19} strokeWidth={2.6} draw />
              </span>
              <p className="min-w-0 flex-1 text-row font-semibold text-ink">{t('materialReader.doneToday')}</p>
              <button type="button" onClick={undoMark} disabled={leaving} className="-mr-2 min-h-11 shrink-0 px-2 text-body font-medium text-ink-soft">
                {t('common.undo')}
              </button>
            </div>
            {goOnLink}
            <button type="button" onClick={() => setN(n + 1)} disabled={leaving} className="text-action text-ink-soft">
              {t('materialReader.readNext')}
            </button>
          </section>
        ) : (
          /* UNA fila — ‹ · acción · › — para que la barra no se coma la lectura.
             La acción del centro cambia con el estado; las flechas guardan su
             lugar aunque no haya adónde ir (en la frontera de un catecismo no hay
             ›: avanzar es marcar). */
          <>
            <div className="-mx-3 flex items-center gap-1 lg:justify-center">
              {canPrev ? (
                <button
                  type="button"
                  onClick={() => setN(n - 1)}
                  aria-label={n === 1 && hasIntro ? t('materialReader.intro') : t('materialReader.previous')}
                  className="flex h-12 w-11 shrink-0 items-center justify-center transition-opacity active:opacity-50 text-accent-ink"
                >
                  <ChevronRight size={22} style={{ transform: 'scaleX(-1)' }} />
                </button>
              ) : (
                <span className="w-11 shrink-0" />
              )}
              {atFrontier ? (
                <button
                  ref={markRef}
                  type="button"
                  onClick={markRead}
                  disabled={leaving}
                  className="btn btn-primary min-w-0 flex-1"
                >
                  {t('hoy.markRead')}
                </button>
              ) : calendar && n === today ? (
                /* Ya leída hoy: el estado ocupa el lugar del botón; tocarlo pregunta
                   si desmarcar (un toque al pasar no la desmarca). */
                <button
                  type="button"
                  onClick={() => setConfirmUnmark(true)}
                  aria-label={t('materialReader.readTodayAria')}
                  className="btn btn-done flex min-w-0 flex-1 items-center justify-center gap-2 text-accent-ink"
                >
                  <CheckIcon size={18} strokeWidth={2.4} />
                  {t('materialReader.readToday')}
                </button>
              ) : calendar ? (
                <button type="button" onClick={() => setN(today)} className="btn btn-secondary min-w-0 flex-1">
                  {t('materialReader.goToday')}
                </button>
              ) : completed ? (
                <button type="button" onClick={() => setConfirmRestart(true)} className="btn btn-secondary min-w-0 flex-1">
                  {t('materialReader.restart')}
                </button>
              ) : (
                /* Repasando una anterior: volver directo al marcador. */
                <button type="button" onClick={() => setN(Math.min(pos, total))} className="btn btn-secondary min-w-0 flex-1">
                  {backToLabel}
                </button>
              )}
              {canNext ? (
                <button
                  type="button"
                  onClick={() => setN(n + 1)}
                  aria-label={t('materialReader.next')}
                  className="flex h-12 w-11 shrink-0 items-center justify-center transition-opacity active:opacity-50 text-accent-ink"
                >
                  <ChevronRight size={22} />
                </button>
              ) : (
                <span className="w-11 shrink-0" />
              )}
            </div>
            {/* Por fecha no hay ficha siguiente: la salida va junto a «Leída hoy». */}
            {calendar && n === today && readToday && goOnLink && <div ref={doneRef} className="scroll-mb-28">{goOnLink}</div>}
          </>
        )}
      </div>}

      {/* Volvió al renglón donde había dejado: se dice, y se puede ir al principio. */}
      {place.resumed && !showDone && (
        <div className="moment-in-now pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:bottom-8">
          <div role="status" className="pointer-events-auto flex items-center gap-1 rounded-full bg-surface pl-5 pr-2" style={{ boxShadow: 'var(--shadow-overlay)' }}>
            <span className="text-body text-ink">{t('materialReader.resumed')}</span>
            <button
              type="button"
              onClick={() => {
                place.forget()
                window.scrollTo(0, 0)
              }}
              className="min-h-11 whitespace-nowrap px-3 text-body font-semibold text-accent-ink"
            >
              {t('materialReader.toStart')}
            </button>
          </div>
        </div>
      )}

      {/* Hoja de compartir: mini-compositor de dos decisiones (estilo y
          formato) con vista previa real — la imagen que ves es la que sale. */}
      {shareSnap && (
        <ShareImageSheet
          data={shareSnap.data}
          carousel={shareSnap.carousel}
          onShare={handleShare}
          onCancel={() => setShareSnap(null)}
          onPickPhrase={entry && splitSentences(entry.answer).length > 1 ? startPicking : null}
          onShareVideo={shareVideo}
        />
      )}

      {textSheet && (
        <ReaderTextSheet
          {...readerScale}
          onSmaller={readerScale.smaller}
          onLarger={readerScale.larger}
          sample={excerpt(isIntro ? content.intro[0] : entry.answer, 160).replace(/^\d+\.\s+/, '')}
          onClose={() => setTextSheet(false)}
        />
      )}

      {indexOpen && (
        <MaterialIndexSheet
          content={content}
          frontier={maxN}
          current={n}
          numberOf={calendar ? (e) => calendarDayOfMonth(e.number) : undefined}
          onPick={(num) => {
            // Con la obra recién terminada, elegir una lectura deja el cierre y la abre.
            if (finished) setMarked(null)
            if (num === n) window.scrollTo(0, 0)
            setN(num)
            setIndexOpen(false)
          }}
          onClose={() => setIndexOpen(false)}
          // La hoja se va sola (onClose); la confirmación aparece ya.
          onRemove={() => setConfirmRemove(true)}
        />
      )}
      {/* Quitar del estante borra el marcador (al volver a agregarlo empieza de
          nuevo): se confirma. Al quitarlo, el lector vuelve solo a la Biblioteca. */}
      {confirmRemove && (
        <ConfirmDialog
          title={content.name}
          message={t('materiales.confirmRemove')}
          confirmLabel={t('library.removeConfirm')}
          danger
          onConfirm={async () => {
            setConfirmRemove(false)
            const { ok } = await saveShelf({
              uid: user?.id,
              profile,
              updateProfile,
              op: { type: 'remove', slug },
            })
            if (!ok) setSaveError('top')
          }}
          onCancel={() => setConfirmRemove(false)}
        />
      )}

      {confirmUnmark && (
        <ConfirmDialog
          title={t('materialReader.unmarkTitle')}
          message={t('materialReader.unmarkMsg')}
          confirmLabel={t('hoy.unmarkConfirm')}
          onConfirm={() => {
            setConfirmUnmark(false)
            unmarkToday()
          }}
          onCancel={() => setConfirmUnmark(false)}
        />
      )}

      {/* Reiniciar es destructivo (el marcador vuelve a 1 y se re-bloquea el
          resto): pide confirmación, como renovar un plan en Hoy. */}
      {confirmRestart && (
        <ConfirmDialog
          title={t('materialReader.restartTitle')}
          message={t('materialReader.restartMsg')}
          confirmLabel={t('materialReader.restart')}
          onConfirm={() => {
            setConfirmRestart(false)
            restart()
          }}
          onCancel={() => setConfirmRestart(false)}
        />
      )}
    </div>
  )
}
