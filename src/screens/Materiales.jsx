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
import { materialTheme } from '../lib/materialTheme.js'
import { splitSentences } from '../lib/sentences.js'
import BackLink from '../components/BackLink.jsx'
import BookCover from '../components/BookCover.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import InlineError from '../components/InlineError.jsx'
import { usePreferences } from '../lib/preferences.jsx'

// Biblioteca (Lecturas › Biblioteca): el catálogo, para elegir. Cada obra en el estante de su
// tradición (LIBRARY_SHELVES); tocarla abre una vista previa con «Empezar a leerlo». Lo que se
// está leyendo se sigue y se deja desde Lecturas; acá solo queda señalado, en su lugar.
export default function Materiales() {
  const { profile } = useAuth()
  const { t } = usePreferences()
  const location = useLocation()
  // El lector vuelve acá con la miga «‹ Biblioteca», y esta pantalla conserva su
  // propio origen (`back`) para que su miga no cambie según por dónde pasaste.
  const from = { to: '/materiales', label: t('nav.materiales'), back: location.state?.from }
  const [preview, setPreview] = useState(location.state?.preview ?? null) // slug del libro en vista previa (desde Lecturas, ya elegido)

  // Todas las obras, por estante de tradición. Las que ya se leen dicen cuánto llevan y
  // abren el lector; las demás, su vista previa.
  const groups = LIBRARY_SHELVES.map((g) => ({ id: g.id, items: g.slugs.map(getMaterial).filter(Boolean) })).filter((g) => g.items.length > 0)
  const fresh = activeMaterials(profile).length === 0 && pausedMaterials(profile).length === 0

  return (
    <div className="pt-2">
      <BackLink to="/lecturas" label={t('nav.lecturas')} />

      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('library.title')}</h1>
      <p className="mt-2 text-row leading-snug text-ink-soft">{t('library.intro')}</p>

      {groups.length > 0 && (
        <div className="mt-10">
          {fresh && <p className="-mb-3 text-row font-semibold text-ink">{t('library.startHere')}</p>}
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
                {g.items.map((m) => (
                  <Book key={m.slug} m={m} profile={profile} from={from} onPreview={() => setPreview(m.slug)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {preview && <PreviewSheet slug={preview} from={from} onClose={() => setPreview(null)} />}
    </div>
  )
}

// Una obra en su estante. Debajo de la tapa: cuánto tiene y de cuándo es; si se está leyendo o
// quedó a medias, eso y por dónde va.
function Book({ m, profile, from, onPreview }) {
  const { t, locale } = usePreferences()
  const position = positionOf(profile, m.slug)
  const calendar = isCalendarMaterial(m.slug)
  const paused = isMaterialPaused(profile, m.slug)
  const reading = position != null && !paused
  const done = reading && !calendar && position > m.total
  const mine = reading || paused
  const first = done ? `✓ ${t('library.finished')}` : reading ? t('library.readingNow') : paused ? t('planes.paused') : t(`library.count.${m.unit ?? 'question'}`, { count: m.total })
  const second = !mine ? materialTheme(m.slug).year : calendar || done ? null : t('library.progress', { n: position, total: m.total })
  const body = (
    <>
      <BookCover slug={m.slug} size="sm" travelId={reading ? m.slug : undefined} />
      <span className={`mt-2.5 block text-body leading-snug ${mine ? 'font-semibold text-accent-ink' : 'font-medium text-ink'}`}>{first}</span>
      {second && <span className="block text-meta leading-snug tabular-nums text-ink-soft">{second}</span>}
    </>
  )
  const cls = 'block w-[128px] shrink-0 snap-start self-start text-left transition-transform active:scale-[0.98]'
  if (reading)
    return (
      <Link to={`/materiales/${m.slug}`} state={{ from }} className={cls} aria-label={`${m.name}. ${done ? t('materiales.completedReview') : currentEntryLabel(t, m.slug, position, locale)}`}>
        {body}
      </Link>
    )
  return (
    <button type="button" onClick={onPreview} className={cls} aria-label={paused ? `${m.name}. ${placeOf(t, profile, m, locale)}` : m.name}>
      {body}
    </button>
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
