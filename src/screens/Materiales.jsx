import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import {
  LIBRARY_SHELVES,
  getMaterial,
  calendarEntryNumber,
  currentEntryLabel,
  entryOfLabel,
  isCalendarMaterial,
  activeMaterials,
  isMaterialPaused,
  pausedMaterials,
  positionOf,
  loadMaterialContent,
} from '../lib/materials.js'
import { saveShelf } from '../lib/shelfQueue.js'
import { useLeaveReading } from '../hooks/useLeaveReading.js'
import { XIcon } from '../components/icons.jsx'
import { materialTheme } from '../lib/materialTheme.js'
import { splitSentences } from '../lib/sentences.js'
import BackLink from '../components/BackLink.jsx'
import BookCover from '../components/BookCover.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import InlineError from '../components/InlineError.jsx'
import { usePreferences } from '../lib/preferences.jsx'

// Biblioteca (Hoy › Lecturas › Biblioteca): los materiales como una colección de
// libros. "En tu estante" son los que estás leyendo (aparecen en Hoy), con su
// avance; tocarlos abre el lector. Debajo, los demás, ordenados por
// tradición (LIBRARY_SHELVES): tocarlos abre una vista previa con "Agregar a mi
// estante". Dejar uno: «Dejar un libro» en el encabezado (también en el Índice del lector, y
// deslizando la fila en Hoy y en Lecturas); conserva su lugar y pasa a «Para retomar». Sin
// repisa dibujada: el estante es una sección.
export default function Materiales() {
  const { profile } = useAuth()
  const { t, locale } = usePreferences()
  const location = useLocation()
  const { leaveBook } = useLeaveReading()
  const [leaving, setLeaving] = useState(false) // «Dejar un libro»: tocar una tapa lo deja
  const [busy, setBusy] = useState(null) // slug que se está guardando
  // El lector vuelve acá con la miga «‹ Biblioteca», y esta pantalla conserva su
  // propio origen (`back`) para que su miga no cambie según por dónde pasaste.
  const from = { to: '/materiales', label: t('nav.materiales'), back: location.state?.from }
  const [preview, setPreview] = useState(location.state?.preview ?? null) // slug del libro en vista previa (desde Lecturas, ya elegido)

  // El estante sigue el orden de «También hoy» (el de activación): el libro nuevo
  // entra al final, no se cuela en su lugar del catálogo.
  const shelf = activeMaterials(profile)
    .map((a) => getMaterial(a.slug))
    .filter(Boolean)
  // Los que faltan agregar, por estante de tradición (los vacíos no se muestran).
  const groups = LIBRARY_SHELVES.map((g) => ({
    id: g.id,
    items: g.slugs.map(getMaterial).filter((m) => m && positionOf(profile, m.slug) == null),
  })).filter((g) => g.items.length > 0)
  const paused = pausedMaterials(profile).map((m) => getMaterial(m.slug))

  // Se deja de a uno: el aviso de abajo ofrece deshacerlo.
  async function leave(slug) {
    if (busy) return
    setBusy(slug)
    if (await leaveBook(slug)) setLeaving(false)
    setBusy(null)
  }

  // Con uno o dos libros, tapas grandes; con más, tres por fila para que el estante no
  // empuje lo que queda por descubrir dos pantallas más abajo.
  const grid = (count) => `grid gap-y-6 ${count <= 2 ? 'grid-cols-2 gap-x-4 sm:grid-cols-3 min-[1240px]:grid-cols-5' : 'grid-cols-3 gap-x-3 sm:grid-cols-4 min-[1240px]:grid-cols-6'}`

  return (
    <div className="pt-2">
      <BackLink to="/lecturas" label={t('nav.lecturas')} />

      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('library.title')}</h1>
      <p className="mt-2 text-row leading-snug text-ink-soft">{t('library.intro')}</p>

      {shelf.length > 0 && (
        <section className="mt-7">
          <SectionLabel
            action={
              <button
                type="button"
                onClick={() => setLeaving((e) => !e)}
                aria-pressed={leaving}
                className="-my-3 min-h-11 pl-3 text-callout font-semibold text-accent-ink"
              >
                {t(leaving ? 'common.cancel' : 'library.leaveBook')}
              </button>
            }
            className="mb-3"
          >
            {t('library.readingNow')}
          </SectionLabel>
          {leaving && <p role="status" className="-mt-1 mb-4 text-body leading-snug text-ink-soft">{t('library.leaveHelp')}</p>}
          <div className={grid(shelf.length)}>
            {shelf.map((m) => {
              const total = m.total
              const position = positionOf(profile, m.slug) ?? 1
              const calendar = isCalendarMaterial(m.slug)
              const done = !calendar && position > total
              const progress = Math.min(1, (position - 1) / total)
              const body = (
                <>
                  <BookCover travelId={m.slug} slug={m.slug} />
                  {/* Una línea por libro: la tapa ya dice qué es. La barra, solo donde
                      hay un recorrido (un devocional por fecha no lo tiene). */}
                  <p className="mt-2.5 text-body font-semibold leading-snug tabular-nums text-ink">
                    {done
                      ? `✓ ${t('library.finished')}`
                      : calendar
                        ? entryOfLabel(t, m.slug, calendarEntryNumber(), total, locale)
                        : t('library.progress', { n: position, total })}
                  </p>
                  {!calendar && !done && (
                    <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-hairline" aria-hidden="true">
                      <div className="progress-fill h-full rounded-full" style={{ '--progress': Math.max(progress, 0.03), backgroundColor: 'var(--accent)' }} />
                    </div>
                  )}
                </>
              )
              // Al elegir cuál dejar, el estante no cambia: solo aparece una marca chica en
              // la esquina de cada tapa (toda la tapa es el blanco táctil).
              return leaving ? (
                <button
                  key={m.slug}
                  type="button"
                  onClick={() => leave(m.slug)}
                  aria-busy={busy === m.slug}
                  className={`relative self-start text-left ${busy === m.slug ? 'opacity-50' : ''}`}
                  aria-label={`${t('reading.leave')}: ${m.name}`}
                >
                  {body}
                  <span
                    aria-hidden="true"
                    className="absolute -left-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-surface text-ink-soft"
                    style={{ boxShadow: '0 1px 3px rgba(0,0,0,.22), 0 0 0 1px var(--hairline)' }}
                  >
                    <XIcon size={13} strokeWidth={2.6} />
                  </span>
                </button>
              ) : (
                <Link
                  key={m.slug}
                  to={`/materiales/${m.slug}`}
                  state={{ from }}
                  className="block self-start transition-transform active:scale-[0.98]"
                  aria-label={`${m.name}. ${done ? t('materiales.completedReview') : currentEntryLabel(t, m.slug, position, locale)}`}
                >
                  {body}
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {paused.length > 0 && (
        <section className="mt-10" aria-labelledby="retomar">
          <SectionLabel id="retomar" className="mb-3">{t('planes.paused')}</SectionLabel>
          <div className={grid(paused.length)}>
            {paused.map((m) => (
              <button
                key={m.slug}
                type="button"
                onClick={() => setPreview(m.slug)}
                className="self-start text-left transition-transform active:scale-[0.98]"
                aria-label={`${m.name}. ${placeOf(t, profile, m, locale)}`}
              >
                <BookCover slug={m.slug} />
                <span className="mt-2.5 block text-body font-semibold leading-snug tabular-nums text-ink">{placeOf(t, profile, m, locale)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {groups.length > 0 && (
        <div className="mt-10">
          {!shelf.length && !paused.length && <p className="-mb-3 text-row font-semibold text-ink">{t('library.startHere')}</p>}
          {/* Un estante por tradición, que se desliza de lado: la tapa cortada al
              borde dice que hay más, y se recorren todos sin bajar tres pantallas.
              La tapa ya dice el nombre: debajo, lo que ayuda a elegir. */}
          {groups.map((g) => (
            <section key={g.id} className="mt-9 first:mt-0" aria-labelledby={`shelf-${g.id}`}>
              <SectionLabel id={`shelf-${g.id}`} className="mb-0">
                {t(`library.group.${g.id}.title`)}
              </SectionLabel>
              <p className="mt-0.5 text-body leading-snug text-ink-soft">{t(`library.group.${g.id}.note`)}</p>
              {/* pb/-mb: lugar para la sombra de las tapas dentro del recorte. */}
              <div className="scroll-row -mb-4 snap-x gap-3 pb-5 pt-3 lg:gap-y-5">
                {g.items.map((m) => {
                  const year = materialTheme(m.slug).year
                  return (
                    <button
                      key={m.slug}
                      type="button"
                      onClick={() => setPreview(m.slug)}
                      className="w-[128px] shrink-0 snap-start self-start text-left transition-transform active:scale-[0.98]"
                      aria-label={m.name}
                    >
                      <BookCover slug={m.slug} size="sm" />
                      <span className="mt-2.5 block text-body font-medium leading-snug text-ink">
                        {t(`library.count.${m.unit ?? 'question'}`, { count: m.total })}
                      </span>
                      {year && <span className="block text-meta leading-snug tabular-nums text-ink-soft">{year}</span>}
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {preview && <PreviewSheet slug={preview} from={from} onClose={() => setPreview(null)} />}
    </div>
  )
}

// Dónde quedó un libro: «Pregunta 28 de 129», o la fecha de hoy en uno que va por día.
const placeOf = (t, profile, m, locale) =>
  isCalendarMaterial(m.slug)
    ? entryOfLabel(t, m.slug, calendarEntryNumber(), m.total, locale)
    : entryOfLabel(t, m.slug, positionOf(profile, m.slug) ?? 1, m.total)

// Vista previa de un libro que no se está leyendo: la tapa, los datos, de qué trata, una
// muestra del texto, y «Empezar a leerlo» (que lo suma a Hoy). De uno que se dejó: dónde
// había quedado, seguir desde ahí o quitarlo de la lista.
function PreviewSheet({ slug, from, onClose }) {
  const { user, profile, updateProfile } = useAuth()
  const { t, locale } = usePreferences()
  const m = getMaterial(slug)
  const th = materialTheme(slug)
  const group = LIBRARY_SHELVES.find((g) => g.slugs.includes(slug))?.id
  const [content, setContent] = useState(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [added, setAdded] = useState(false) // ya está en el estante: ofrecer el paso siguiente
  const [closeRef, close] = useSheetCloseRef()
  const navigate = useNavigate()
  const { removeBook } = useLeaveReading()
  // Cómo estaba al abrir: al seguir deja de estar en pausa, y la hoja no cambia mientras se va.
  const [kept] = useState(() => isMaterialPaused(profile, slug) && !isCalendarMaterial(slug) && placeOf(t, profile, m, locale))
  const [resuming] = useState(() => isMaterialPaused(profile, slug))

  useEffect(() => {
    let on = true
    loadMaterialContent(slug)
      .then((c) => on && setContent(c ?? false))
      .catch(() => on && setContent(false)) // false = no cargó: la muestra se omite
    return () => {
      on = false
    }
  }, [slug])

  // La muestra: la primera oración de la primera entrada (sin el "1." de los
  // párrafos numerados de las confesiones). Un material puede fijar la suya con
  // `sample` cuando esa oración no alcanza: un prólogo, una frase que sigue después
  // de los dos puntos, una respuesta de una palabra (tests/material-samples).
  const sample = content?.sample ?? (content?.entries?.[0]
    ? splitSentences(content.entries[0].answer)[0]?.text.replace(/^\d+\.\s*/, '')
    : null)

  async function add() {
    if (saving) return
    setSaving(true)
    setFailed(false)
    const { ok } = await saveShelf({
      uid: user?.id,
      profile,
      updateProfile,
      op: { type: 'add', slug },
    })
    setSaving(false)
    if (!ok) setFailed(true)
    else if (resuming) close(() => navigate(`/materiales/${slug}`, { state: { from } }))
    else setAdded(true)
  }

  return (
    <Sheet
      title={m?.name ?? ''}
      onCancel={onClose}
      closeRef={closeRef}
      footer={
        added ? (
          <div className="space-y-1">
            {/* Es un enlace al lector: el material ya quedó activo en el perfil. */}
            <Link
              to={`/materiales/${slug}`}
              state={{ from }}
              className="btn btn-primary block text-center"
              autoFocus
            >
              {t('materialReader.start')}
            </Link>
            <button
              type="button"
              onClick={() => close(onClose)}
              className="text-action text-ink-soft"
            >
              {t('library.momentOk')}
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            <button type="button" onClick={add} disabled={saving} aria-busy={saving} className="btn btn-primary">
              {saving ? t('common.saving') : t(resuming ? 'library.keepReading' : 'library.addToToday')}
            </button>
            {resuming && (
              <button type="button" onClick={() => close(() => (onClose(), removeBook(slug)))} disabled={saving} className="text-action text-ink-soft">
                {t('library.removeFromList')}
              </button>
            )}
          </div>
        )
      }
    >
      {kept && <p className="mb-4 text-row font-semibold leading-snug text-ink">{t('library.placeKept', { place: kept })}</p>}
      {added && (
        <p role="status" className="mb-4 text-body font-semibold leading-snug text-ink">
          <span aria-hidden="true" className="text-accent-ink">✓ </span>
          {t('library.addedToToday')}
        </p>
      )}
      {/* La tapa dice el tipo; al lado, lo que la tapa no dice: de qué tradición
          es (el estante) y cuánto tiene. */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="w-[148px] shrink-0">
          <BookCover slug={slug} />
        </div>
        {/* Con letra grande en un celular angosto, baja a todo el ancho. */}
        <div className="min-w-0 flex-[1_1_6rem] pb-1">
          {group && (
            <>
              <p className="text-row font-bold leading-snug text-ink">
                {t(`library.group.${group}.title`)}
              </p>
              <p className="mt-1 text-body leading-snug text-ink-soft">{t(`library.group.${group}.note`)}</p>
            </>
          )}
          <p className="mt-2 text-body font-medium leading-snug text-ink">
            {[th.year, m && t(`library.count.${m.unit ?? 'question'}`, { count: m.total })].filter(Boolean).join(' · ')}
          </p>
          {locale !== 'es' && <p className="mt-0.5 text-label text-ink-soft">{t('materiales.inSpanish')}</p>}
        </div>
      </div>
      <p className="mt-5 text-row leading-relaxed text-ink">{m?.description}</p>
      {/* Reserva el lugar de la muestra mientras carga: sin esto la hoja crece
          después de abierta y el botón de abajo salta. */}
      {content === null && (
        <div className="card mt-4 animate-pulse p-4" aria-hidden="true" style={{ minHeight: 96 }}>
          <div className="rounded-pill bg-surface-alt" style={{ width: '25%', height: 11 }} />
          <div className="mt-3 rounded-pill bg-surface-alt" style={{ width: '90%', height: 14 }} />
          <div className="mt-2 rounded-pill bg-surface-alt" style={{ width: '60%', height: 14 }} />
        </div>
      )}
      {sample && (
        <div className="mt-6">
          <h3 className="text-section font-bold tracking-tight text-ink">{t('library.sample')}</h3>
          <p className="mt-2 rounded-card bg-accent-tint p-4 text-row leading-relaxed text-ink">
            «{sample}»
          </p>
        </div>
      )}
      {failed && <InlineError message={t('common.saveError')} className="mt-3" />}
    </Sheet>
  )
}
