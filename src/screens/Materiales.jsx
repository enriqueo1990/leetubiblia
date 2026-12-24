import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import {
  LIBRARY_SHELVES,
  getMaterial,
  calendarEntryNumber,
  currentEntryLabel,
  entryOfLabel,
  isCalendarMaterial,
  activeMaterials,
  isMaterialActive,
  positionOf,
  loadMaterialContent,
} from '../lib/materials.js'
import { saveShelf } from '../lib/shelfQueue.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { XIcon } from '../components/icons.jsx'
import { materialTheme } from '../lib/materialTheme.js'
import { splitSentences } from '../lib/sentences.js'
import BackLink from '../components/BackLink.jsx'
import BookCover from '../components/BookCover.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import InlineError from '../components/InlineError.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { BRAND_SERIF } from '../lib/brandFont.js'

// Biblioteca (Hoy › Lecturas › Biblioteca): los materiales como una colección de
// libros. "En tu estante" son los que estás leyendo (aparecen en Hoy), con su
// avance; tocarlos abre el lector. "Para agregar" son los demás, ordenados por
// tradición (LIBRARY_SHELVES): tocarlos abre una vista previa con "Agregar a mi
// estante". Quitar uno: «Editar» en el encabezado del estante (y también desde
// el Índice del lector). Sin repisa dibujada: el estante es una sección.
export default function Materiales() {
  const { user, profile, updateProfile } = useAuth()
  const { t, locale } = usePreferences()
  const location = useLocation()
  const [editing, setEditing] = useState(false) // modo «Editar» del estante
  const [removing, setRemoving] = useState(null) // slug a quitar (confirmación abierta)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState(false)
  // El lector vuelve acá con la miga «‹ Biblioteca», y esta pantalla conserva su
  // propio origen (`back`) para que su miga no cambie según por dónde pasaste.
  const from = { to: '/materiales', label: t('nav.materiales'), back: location.state?.from }
  const [preview, setPreview] = useState(null) // slug del libro en vista previa

  // El estante sigue el orden de «También hoy» (el de activación): el libro nuevo
  // entra al final, no se cuela en su lugar del catálogo.
  const shelf = activeMaterials(profile)
    .map((a) => getMaterial(a.slug))
    .filter(Boolean)
  const wide = shelf.length <= 2
  // Los que faltan agregar, por estante de tradición (los vacíos no se muestran).
  const groups = LIBRARY_SHELVES.map((g) => ({
    id: g.id,
    items: g.slugs.map(getMaterial).filter((m) => m && !isMaterialActive(profile, m.slug)),
  })).filter((g) => g.items.length > 0)
  const shelfKey = shelf.map((m) => m.slug).join(',')

  // Sin libros en el estante no hay nada que editar.
  useEffect(() => {
    if (!shelfKey) setEditing(false)
  }, [shelfKey])

  async function removeFromShelf() {
    if (!removing || removeBusy) return
    setRemoveBusy(true)
    setRemoveError(false)
    const { ok } = await saveShelf({
      uid: user?.id,
      profile,
      updateProfile,
      op: { type: 'remove', slug: removing },
    })
    setRemoveBusy(false)
    if (!ok) setRemoveError(true)
    else setRemoving(null)
  }

  return (
    <div className="pt-2">
      <BackLink to="/lecturas" label={t('nav.lecturas')} />

      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('library.title')}</h1>
      <p className="mt-2 text-meta text-ink-soft">{t('library.subtitle')}</p>

      {shelf.length > 0 && (
        <section className="mt-7">
          {/* «Editar» en el encabezado de la sección (la acción va donde está lo que
              cambia): en ese modo cada libro muestra «Quitar», con la misma
              confirmación que el Índice del lector. */}
          <SectionLabel
            action={
              <button
                type="button"
                onClick={() => setEditing((e) => !e)}
                aria-pressed={editing}
                className="-my-3 min-h-11 pl-3 text-body font-semibold text-accent-ink"
              >
                {editing ? t('common.done') : t('common.edit')}
              </button>
            }
            className="mb-3"
          >
            {t('library.shelf')}
          </SectionLabel>
          {/* Con uno o dos libros, tapas grandes; con más, tres por fila para que el
              estante no empuje lo que queda por descubrir dos pantallas más abajo. */}
          <div className={`grid gap-y-6 ${wide ? 'grid-cols-2 gap-x-4 sm:grid-cols-3' : 'grid-cols-3 gap-x-3 sm:grid-cols-4'}`}>
            {shelf.map((m) => {
              const total = m.total
              const position = positionOf(profile, m.slug) ?? 1
              const calendar = isCalendarMaterial(m.slug)
              const done = !calendar && position > total
              const progress = Math.min(1, (position - 1) / total)
              const th = materialTheme(m.slug)
              const body = (
                <>
                  <BookCover slug={m.slug} meta={wide ? coverMeta(t, m.slug, th, total) : null} />
                  {/* Una línea por libro: la tapa ya dice qué es. La barra, solo donde
                      hay un recorrido (un devocional por fecha no lo tiene). */}
                  <p className="mt-2 text-label font-medium leading-snug tabular-nums text-ink">
                    {done
                      ? `✓ ${t('library.finished')}`
                      : calendar
                        ? entryOfLabel(t, m.slug, calendarEntryNumber(), total, locale)
                        : t('library.progress', { n: position, total })}
                  </p>
                  {!calendar && !done && (
                    <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-hairline" aria-hidden="true">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(progress * 100, 3)}%`, backgroundColor: 'var(--accent)' }} />
                    </div>
                  )}
                </>
              )
              // Editando: el estante no cambia; solo aparece una marca chica en la
              // esquina de cada tapa (toda la tapa es el blanco táctil).
              return editing ? (
                <button
                  key={m.slug}
                  type="button"
                  onClick={() => setRemoving(m.slug)}
                  className="relative self-start text-left"
                  aria-label={`${t('library.remove')}: ${m.name}`}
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

      {groups.length > 0 && (
        <section className="mt-9">
          <SectionLabel className="mb-0">{shelf.length ? t('library.toAdd') : t('library.startHere')}</SectionLabel>
          {/* Un estante por tradición, que se desliza de lado: la tapa cortada al
              borde dice que hay más, y se recorren todos sin bajar tres pantallas.
              La tapa ya dice el nombre: debajo, lo que ayuda a elegir. */}
          {groups.map((g) => (
            <section key={g.id} className="mt-5" aria-labelledby={`shelf-${g.id}`}>
              <h3 id={`shelf-${g.id}`} className="text-row font-semibold leading-snug text-ink">
                {t(`library.group.${g.id}.title`)}
              </h3>
              <p className="mt-0.5 text-label leading-snug text-ink-soft">{t(`library.group.${g.id}.note`)}</p>
              {/* pb/-mb: lugar para la sombra de las tapas dentro del recorte. */}
              <div className="scroll-row -mb-4 snap-x gap-3 pb-5 pt-3 lg:gap-y-5">
                {g.items.map((m) => {
                  const year = materialTheme(m.slug).year
                  return (
                    <button
                      key={m.slug}
                      type="button"
                      onClick={() => setPreview(m.slug)}
                      className="w-[116px] shrink-0 snap-start self-start text-left transition-transform active:scale-[0.98]"
                      aria-label={m.name}
                    >
                      <BookCover slug={m.slug} size="sm" />
                      <span className="mt-2 block text-label font-medium leading-snug text-ink">
                        {t(`library.count.${m.unit ?? 'question'}`, { count: m.total })}
                      </span>
                      {year && <span className="block text-label leading-snug tabular-nums text-ink-soft">{year}</span>}
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </section>
      )}

      {preview && <PreviewSheet slug={preview} from={from} onClose={() => setPreview(null)} />}
      {removing && (
        <ConfirmDialog
          title={getMaterial(removing)?.name ?? ''}
          message={t('materiales.confirmOff')}
          confirmLabel={t('library.removeConfirm')}
          danger
          busy={removeBusy}
          error={removeError ? t('common.saveError') : null}
          onConfirm={removeFromShelf}
          onCancel={() => {
            setRemoving(null)
            setRemoveError(false)
          }}
        />
      )}
    </div>
  )
}

// "1563 · 129 preguntas": el año (si se conoce) y la cantidad, en la tapa grande.
function coverMeta(t, slug, th, total) {
  const unit = getMaterial(slug)?.unit ?? 'question'
  const count = total != null ? t(`library.count.${unit}`, { count: total }) : null
  return [th.year, count].filter(Boolean).join(' · ') || null
}

// Vista previa de un libro que no está en el estante: la tapa, los datos, de qué
// trata, una muestra del texto, y "Agregar a mi estante" (que lo suma a Hoy).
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
          <button type="button" onClick={add} disabled={saving} aria-busy={saving} className="btn btn-primary">
            {saving ? t('common.saving') : t('library.addToShelf')}
          </button>
        )
      }
    >
      {added && (
        <p role="status" className="mb-4 text-body font-semibold leading-snug text-ink">
          <span aria-hidden="true" className="text-accent-ink">✓ </span>
          {t('library.momentAdded')}
        </p>
      )}
      {/* La tapa dice el tipo; al lado, lo que la tapa no dice: de qué tradición
          es (el estante) y cuánto tiene. */}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="w-[120px] shrink-0">
          <BookCover slug={slug} />
        </div>
        {/* Con letra grande en un celular angosto, baja a todo el ancho. */}
        <div className="min-w-0 flex-[1_1_6rem] pb-1">
          {group && (
            <>
              <p className="eyebrow text-ink-soft">
                {t(`library.group.${group}.title`)}
              </p>
              <p className="mt-1 text-label leading-snug text-ink-soft">{t(`library.group.${group}.note`)}</p>
            </>
          )}
          <p className="mt-2 text-body font-medium leading-snug text-ink">
            {[th.year, m && t(`library.count.${m.unit ?? 'question'}`, { count: m.total })].filter(Boolean).join(' · ')}
          </p>
          {locale !== 'es' && <p className="mt-0.5 text-label text-ink-soft">{t('materiales.inSpanish')}</p>}
        </div>
      </div>
      <p className="mt-4 text-body leading-relaxed text-ink-soft">{m?.description}</p>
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
        <div className="card mt-4 p-4">
          <p className="eyebrow text-ink-soft">{t('library.sample')}</p>
          <p className="mt-2 text-callout leading-snug text-ink" style={{ fontFamily: BRAND_SERIF }}>
            «{sample}»
          </p>
        </div>
      )}
      {failed && <InlineError message={t('common.saveError')} className="mt-3" />}
    </Sheet>
  )
}
