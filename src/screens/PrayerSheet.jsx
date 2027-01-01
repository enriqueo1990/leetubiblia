import { useEffect, useRef, useState } from 'react'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import Avatars from '../components/Avatars.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { createPrayer, updatePrayer, deletePrayer, getPrayerUpdates, getIntercessors, getPrayerCategories, createPrayerCategory } from '../lib/db.js'
import { RowChevron } from '../components/icons.jsx'
import { inputStyle } from '../components/formStyles.js'
import { motionMs } from '../lib/motion.js'
import { shareGroupName } from '../lib/prayerShare.js'

// Pasado esto sin respuesta, la hoja se puede cerrar aunque siga guardando.
const SLOW_MS = 8000
// Un guardado que termina con su hoja ya cerrada avisa igual a la pantalla, para que
// el pedido aparezca. Si justo hay otra hoja abierta no se la toca (perdería lo
// escrito): avisa ella al cerrarse.
let openSheets = 0
let lateSaveAt = null

// Crear / editar pedido de oración (documento maestro §5.5, README pantalla 5).
// Solo el autor edita/borra (garantizado además por RLS).

function FieldLabel({ children, optional, htmlFor }) {
  const { t } = usePreferences()
  const Tag = htmlFor ? 'label' : 'p'
  return (
    <Tag htmlFor={htmlFor} className="mb-1.5 mt-4 block eyebrow text-ink-soft">
      {children}
      {optional && <span className="font-normal lowercase"> ({t('common.optional')})</span>}
    </Tag>
  )
}

// Un renglón con lo elegido y un chevron: la lista se abre al tocarlo.
function PickerRow({ rowRef, label, value, muted, open, onToggle }) {
  return (
    <button
      ref={rowRef}
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={`${label}: ${value}`}
      className="card flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
    >
      <span className={`min-w-0 break-words text-callout ${muted ? 'text-ink-soft' : 'text-ink'}`}>{value}</span>
      <Chevron open={open} />
    </button>
  )
}

function Chevron({ open }) {
  return (
    <span className={`flex shrink-0 transition-transform duration-base ease-standard ${open ? '-rotate-90' : 'rotate-90'}`}>
      <RowChevron />
    </span>
  )
}

export default function PrayerSheet({
  mode,
  prayer,
  groups,
  presetGroupId,
  presetCategoryId = null,
  onClose,
  onSaved,
  onDeleted,
}) {
  const { user } = useAuth()
  const { t } = usePreferences()
  const editing = mode === 'edit'
  // «Solo yo» y cada grupo, en una sola lista. Si el pedido está en un grupo del que ya no
  // soy parte, ese grupo sigue a la vista: es quien lo ve hoy.
  const audience = [{ id: null, name: t('prayerSheet.vis.private') }, ...(groups ?? [])]
  if (prayer?.visibility === 'shared' && prayer.shared_group_id && !audience.some((g) => g.id === prayer.shared_group_id)) {
    audience.push({ id: prayer.shared_group_id, name: prayer.group?.name ?? t('common.grupo') })
  }
  const DURATION = [
    { key: 'day', label: t('prayerSheet.duration.day') },
    { key: 'week', label: t('prayerSheet.duration.week') },
    { key: 'month', label: t('prayerSheet.duration.month') },
    { key: 'forever', label: t('prayerSheet.duration.forever') },
  ]

  const [title, setTitle] = useState(prayer?.title ?? '')
  const [description, setDescription] = useState(prayer?.description ?? '')
  const initialVisibility = prayer?.visibility ?? (presetGroupId ? 'shared' : 'private')
  const [visibility, setVisibility] = useState(
    initialVisibility
  )
  const initialGroupId = prayer?.shared_group_id ?? presetGroupId ?? null
  const [groupId, setGroupId] = useState(initialGroupId)
  // El estado y la respuesta («¿Cómo respondió Dios?») ya no se editan acá: viven
  // en el detalle, en un solo lugar (revisión 2026-12-07, etapa 2).
  const [duration, setDuration] = useState(prayer?.duration_type ?? 'forever')
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false) // sigue sin respuesta después de SLOW_MS
  const running = useRef(false)
  const finished = useRef(null) // qué avisarle a la pantalla, si ya se guardó
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    openSheets += 1
    return () => {
      mounted.current = false
      openSheets -= 1
    }
  }, [])
  const [error, setError] = useState(null)
  const [intercessors, setIntercessors] = useState([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmShare, setConfirmShare] = useState(false)
  // Las novedades escritas antes: al compartir, el grupo también las lee, y hay que
  // decirlo. null = no se sabe (cargando o falló): se avisa igual, sin la lista.
  const [updates, setUpdates] = useState(null)
  useEffect(() => {
    if (!editing || !prayer?.id) return
    let on = true
    getPrayerUpdates(prayer.id)
      .then((list) => on && setUpdates(list))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [editing, prayer?.id])
  // Categorías propias (0045). null = todavía cargando o migración sin aplicar:
  // en ese caso el campo no aparece y no se manda category_id.
  const [categories, setCategories] = useState(null)
  const initialCategoryId = prayer?.category_id ?? presetCategoryId
  const [categoryId, setCategoryId] = useState(initialCategoryId)
  const [catOpen, setCatOpen] = useState(false) // la lista, desplegada
  const catRowRef = useRef(null)
  const [newCat, setNewCat] = useState(null) // { name, parentId } mientras se crea una
  const [catBusy, setCatBusy] = useState(false)
  const [durOpen, setDurOpen] = useState(false)
  const durRowRef = useRef(null)
  // Al crear, a la vista solo qué pedís y quién lo ve; el resto espera detrás de
  // «Más opciones». Al editar arranca abierto si hay algo cargado ahí. Lo elegido
  // no se esconde nunca: cerrado, el renglón lo resume (moreSummary).
  const [moreOpen, setMoreOpen] = useState(
    editing && Boolean(prayer?.description || prayer?.category_id || (prayer?.duration_type ?? 'forever') !== 'forever')
  )
  const moreRef = useRef(null)
  const titleRef = useRef(null)
  // Guardar y borrar cierran la hoja con su salida antes de avisar al dueño.
  const [closeRef, close] = useSheetCloseRef()

  // En creación, esperar a que la animación del sheet termine antes de enfocar
  // el input — evita que el teclado compita con el slide-up en mobile.
  useEffect(() => {
    if (editing) return
    const id = setTimeout(() => titleRef.current?.focus(), motionMs('sheet'))
    return () => clearTimeout(id)
  }, [editing])


  useEffect(() => {
    if (user) getPrayerCategories(user.id).then(setCategories)
  }, [user])

  // Elegir cierra la lista y devuelve el foco al renglón, que ya dice la elegida.
  function pickCategory(id) {
    setCategoryId(id)
    setCatOpen(false)
    setTimeout(() => catRowRef.current?.focus(), 0)
  }

  function pickDuration(key) {
    setDuration(key)
    setDurOpen(false)
    setTimeout(() => durRowRef.current?.focus(), 0)
  }

  // Lo que se abre queda debajo del dedo: si no entra, la hoja se corre lo justo.
  const optionsRef = useRef(null)
  useEffect(() => {
    if (catOpen || durOpen) optionsRef.current?.scrollIntoView({ block: 'nearest' })
  }, [catOpen, durOpen])
  function toggleMore() {
    const next = !moreOpen
    setMoreOpen(next)
    if (next) setTimeout(() => moreRef.current?.scrollIntoView({ block: 'nearest' }), 0)
  }

  async function addCategory() {
    const name = newCat?.name.trim()
    if (!name || catBusy) return
    setCatBusy(true)
    setError(null)
    try {
      const c = await createPrayerCategory({ name, parentId: newCat.parentId })
      setCategories((prev) => [...(prev ?? []), c])
      setNewCat(null)
      pickCategory(c.id)
    } catch {
      setError(t('category.saveError'))
    } finally {
      setCatBusy(false)
    }
  }

  // Lista para elegir: cada categoría de primer nivel seguida de sus hijas.
  const catOptions = []
  for (const top of (categories ?? []).filter((c) => c.parent_id == null)) {
    catOptions.push({ ...top, depth: 0 })
    for (const child of categories.filter((c) => c.parent_id === top.id)) catOptions.push({ ...child, depth: 1 })
  }
  const selectedCat = categories?.find((c) => c.id === categoryId)
  const selectedParent = selectedCat?.parent_id != null ? categories.find((c) => c.id === selectedCat.parent_id) : null
  const selectedPath = selectedCat ? [selectedParent?.name, selectedCat.name].filter(Boolean).join(' › ') : t('category.none')

  // Lo que hay adentro de «Más opciones», para verlo sin abrir.
  const durationLabel = DURATION.find((d) => d.key === duration)?.label
  const moreSummary = [
    description.trim() ? t('prayerSheet.withDetails') : null,
    selectedCat ? selectedPath : null,
    duration !== 'forever' ? `${t('prayerSheet.fieldDuration')} ${durationLabel.toLowerCase()}` : null,
  ].filter(Boolean).join(' · ')

  // ¿Hay cambios sin guardar? Para confirmar el descarte al cerrar por scrim/Escape.
  const dirty =
    title !== (prayer?.title ?? '') ||
    description !== (prayer?.description ?? '') ||
    visibility !== initialVisibility ||
    (visibility === 'shared' && groupId !== initialGroupId) ||
    categoryId !== initialCategoryId ||
    duration !== (prayer?.duration_type ?? 'forever') ||
    Boolean(newCat?.name.trim()) // una categoría a medio escribir

  // El autor ve quiénes oran por su pedido compartido (modelo pull: así "se
  // entera" sin push). Se carga sobre el pedido tal como está guardado.
  useEffect(() => {
    if (editing && prayer?.visibility === 'shared') {
      getIntercessors(prayer.id).then(setIntercessors).catch(() => {})
    }
  }, [editing, prayer])

  const needsGroup = visibility === 'shared'
  const canSave =
    title.trim().length > 0 && (!needsGroup || groupId) && !busy
  const groupName =
    shareGroupName({ groupId, groups, prayer }) ?? t('prayerSheet.yourGroupFallback')

  // Editar un pedido para exponerlo a un grupo (de privado a compartido, o
  // cambiándolo a otro grupo) muestra a gente nueva algo que antes era privado:
  // pedimos confirmación explícita antes de cruzar esa frontera.
  // Al CREAR también se confirma (con varios grupos es fácil equivocarse), salvo
  // que se cree desde la sala de un grupo: ahí el destino ya es explícito.
  const willExpose =
    visibility === 'shared' &&
    (editing
      ? prayer?.visibility !== 'shared' || prayer?.shared_group_id !== groupId
      : presetGroupId == null)

  function requestSave() {
    if (!canSave) return
    if (willExpose) {
      setConfirmShare(true)
      return
    }
    handleSave()
  }

  // Guardar o eliminar: uno por vez (la guarda es un ref: dos toques seguidos llegan
  // antes de que `busy` se pinte). `notify` es lo que se le avisa a la pantalla.
  async function run(work, notify, failMessage) {
    if (running.current) return
    running.current = true
    const place = window.location.pathname
    setConfirmShare(false)
    setBusy(true)
    setError(null)
    const timer = setTimeout(() => {
      setSlow(true)
      setConfirmDelete(false)
    }, SLOW_MS)
    try {
      await work()
    } catch {
      setConfirmDelete(false)
      setError(failMessage)
      setBusy(false)
      setSlow(false)
      running.current = false
      return
    } finally {
      clearTimeout(timer)
    }
    finished.current = notify
    if (mounted.current) close(notify) // si ya se estaba yendo, avisa handleClosed
    else if (window.location.pathname !== place) return
    else if (openSheets > 0) lateSaveAt = place
    else notify()
  }

  // La hoja se fue sin guardar… salvo que el guardado haya terminado mientras se iba,
  // o que haya terminado el de una hoja anterior.
  function handleClosed() {
    const late = lateSaveAt === window.location.pathname
    lateSaveAt = null
    if (finished.current) finished.current()
    else if (late) onSaved()
    else onClose()
  }

  function handleSave() {
    if (!canSave) return
    run(async () => {
      if (editing) {
        const patch = {
          title: title.trim(),
          description: description.trim() || null,
          visibility,
          shared_group_id: needsGroup ? groupId : null,
          // Si deja de ser compartido o cambia de grupo, la respuesta deja de
          // mostrarse: lo que se aprobó para un grupo no pasa a otro sin decidirlo.
          ...(visibility !== 'shared' || groupId !== prayer.shared_group_id
            ? { testimony_shared: false, testimony_shared_at: null }
            : {}),
          ...(categories ? { category_id: categoryId } : {}),
          duration_type: duration,
          // Al cambiar duración en edición, recalcula desde ahora.
          expires_at: duration === 'forever' ? null
            : duration !== prayer.duration_type
              ? new Date(Date.now() + { day: 1, week: 7, month: 30 }[duration] * 86400000).toISOString()
              : prayer.expires_at,
        }
        await updatePrayer(prayer.id, patch)
      } else {
        await createPrayer({ userId: user.id, title, description, visibility, groupId, durationType: duration, categoryId: categories ? categoryId : null })
      }
    }, onSaved, t('prayerSheet.saveError'))
  }

  function handleDelete() {
    run(() => deletePrayer(prayer.id), () => onDeleted?.() ?? onSaved(), t('common.deleteError'))
  }

  return (
    <Sheet
      title={editing ? t('prayerSheet.editTitle') : t('prayerSheet.newTitle')}
      onCancel={handleClosed}
      closeRef={closeRef}
      // Guardando no se ofrece descartar. Si tarda, se puede cerrar y sin pregunta:
      // «no se va a guardar» no sería cierto.
      locked={busy && !slow}
      dirty={dirty && !busy}
      footer={
        <>
          {/* El error va acá y no al final del formulario: el pie está siempre a la
              vista, con «Más opciones» abierto, cerrado o a medio recorrer. */}
          {error && <p className="mb-3 text-label text-danger" role="alert">{error}</p>}
          {slow && <p className="mb-3 text-label text-ink-soft" role="status">{t('prayerSheet.slow')}</p>}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSave}
            aria-busy={busy}
            onClick={requestSave}
          >
            {busy ? t('prayerSheet.saving') : t('prayerSheet.save')}
          </button>
        </>
      }
    >
      {editing && prayer?.visibility === 'shared' && (
        <div className="mb-1 mt-1 flex items-center gap-2.5">
          <Avatars people={intercessors} size={26} surface="var(--bg-app)" />
          <span className="text-label text-ink-soft">
            {intercessors.length > 0
              ? t('prayerSheet.prayingForThis', { count: intercessors.length })
              : t('prayerSheet.noneYet')}
          </span>
        </div>
      )}

      <FieldLabel htmlFor="prayer-title">
        {t('prayerSheet.fieldTitle')}
      </FieldLabel>
      <input
        id="prayer-title"
        ref={titleRef}
        type="text"
        placeholder={t('prayerSheet.titlePlaceholder')}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="w-full rounded-input px-4 py-3 text-callout outline-none"
        style={inputStyle}
      />

      <FieldLabel>{t('prayerSheet.fieldVisibility')}</FieldLabel>
      <div className="divide-y divide-hairline border-y border-hairline" role="radiogroup" aria-label={t('prayerSheet.fieldVisibility')}>
        {audience.map((g) => {
          const on = g.id == null ? visibility === 'private' : visibility === 'shared' && g.id === groupId
          return (
            <button
              key={g.id ?? 'me'}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setVisibility(g.id == null ? 'private' : 'shared')
                if (g.id != null) setGroupId(g.id)
              }}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left"
            >
              <span className={`min-w-0 break-words text-row leading-snug text-ink ${on ? 'font-semibold' : ''}`}>{g.name}</span>
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-accent-action' : 'border-control-border'}`}
              >
                {on && <span className="h-3 w-3 rounded-full bg-accent-action" />}
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-label leading-snug text-ink-soft" role="status" aria-live="polite">
        {visibility === 'shared'
          ? t('prayerSheet.visibilitySharedHelp', { group: groupName })
          : audience.length > 1
            ? t('prayerSheet.visibilityPrivateHelp')
            : t('prayerSheet.visibilityNoGroups')}
      </p>

      <button
        type="button"
        onClick={toggleMore}
        aria-expanded={moreOpen}
        aria-controls={moreOpen ? 'prayer-more' : undefined}
        className="mt-4 flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left"
      >
        <span className="min-w-0">
          <span className="block text-body font-semibold text-accent-ink">{t('prayerSheet.moreOptions')}</span>
          {!moreOpen && moreSummary && (
            <span className="mt-0.5 block break-words text-meta leading-snug text-ink-soft">{moreSummary}</span>
          )}
        </span>
        <Chevron open={moreOpen} />
      </button>

      {moreOpen && (
        <div id="prayer-more" ref={moreRef}>
          <FieldLabel htmlFor="prayer-description" optional>{t('prayerSheet.fieldDescription')}</FieldLabel>
          <textarea
            id="prayer-description"
            rows={3}
            placeholder={t('prayerSheet.descPlaceholder')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
            style={inputStyle}
          />

          {categories && (
            <>
              <FieldLabel optional>{t('prayerSheet.fieldCategory')}</FieldLabel>
              {catOptions.length > 0 && (
                <PickerRow
                  rowRef={catRowRef}
                  label={t('prayerSheet.fieldCategory')}
                  value={selectedPath}
                  muted={!selectedCat}
                  open={catOpen}
                  onToggle={() => {
                    setCatOpen((o) => !o)
                    setDurOpen(false)
                    setNewCat(null)
                  }}
                />
              )}
              {catOpen && catOptions.length > 0 && (
                <div ref={optionsRef} className="card mt-2 divide-y divide-hairline" role="radiogroup" aria-label={t('prayerSheet.fieldCategory')}>
                  {[{ id: null, name: t('category.none'), depth: 0 }, ...catOptions].map((c) => (
                    <button
                      key={c.id ?? 'none'}
                      type="button"
                      role="radio"
                      aria-checked={categoryId === c.id}
                      onClick={() => pickCategory(c.id)}
                      className="flex min-h-11 w-full items-center justify-between py-3 pr-4 text-left"
                      style={{ paddingLeft: c.depth ? 32 : 16 }}
                    >
                      <span className={`text-callout ${c.id == null ? 'text-ink-soft' : 'text-ink'}`}>
                        {c.depth ? <span aria-hidden="true" className="text-ink-soft">↳ </span> : null}
                        {c.name}
                      </span>
                      {categoryId === c.id && <span className="text-accent-ink">✓</span>}
                    </button>
                  ))}
                </div>
              )}
              {(catOpen || catOptions.length === 0) && (newCat ? (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    autoFocus
                    maxLength={60}
                    aria-label={t('category.fieldName')}
                    placeholder={
                      newCat.parentId
                        ? t('category.childPlaceholder', { parent: categories.find((c) => c.id === newCat.parentId)?.name ?? '' })
                        : t('category.namePlaceholder')
                    }
                    value={newCat.name}
                    onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); addCategory() }
                      if (e.key === 'Escape') { e.stopPropagation(); setNewCat(null) }
                    }}
                    className="min-w-0 flex-1 rounded-input px-4 py-3 text-callout outline-none"
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    onClick={addCategory}
                    disabled={!newCat.name.trim() || catBusy}
                    className="btn btn-secondary shrink-0 px-4 disabled:opacity-50"
                  >
                    {catBusy ? '…' : t('category.add')}
                  </button>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap gap-x-5">
                  <button
                    type="button"
                    onClick={() => setNewCat({ name: '', parentId: null })}
                    className="-ml-1 flex min-h-11 items-center px-1 text-body font-semibold text-accent-ink"
                  >
                    + {t('category.new')}
                  </button>
                  {selectedCat && selectedCat.parent_id == null && (
                    <button
                      type="button"
                      onClick={() => setNewCat({ name: '', parentId: selectedCat.id })}
                      className="flex min-h-11 items-center px-1 text-body font-medium text-ink-soft"
                    >
                      + {t('category.newInside', { parent: selectedCat.name })}
                    </button>
                  )}
                </div>
              ))}
            </>
          )}

          {/* Renglón y lista, como la categoría: en un segmentado las cuatro opciones
              no entran en 320 px («Sin plazo» se partía en dos). */}
          <FieldLabel>{t('prayerSheet.fieldDuration')}</FieldLabel>
          <PickerRow
            rowRef={durRowRef}
            label={t('prayerSheet.fieldDuration')}
            value={durationLabel}
            muted={duration === 'forever'}
            open={durOpen}
            onToggle={() => {
              setDurOpen((o) => !o)
              setCatOpen(false)
            }}
          />
          {durOpen && (
            <div ref={optionsRef} className="card mt-2 divide-y divide-hairline" role="radiogroup" aria-label={t('prayerSheet.fieldDuration')}>
              {DURATION.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  role="radio"
                  aria-checked={duration === d.key}
                  onClick={() => pickDuration(d.key)}
                  className="flex min-h-11 w-full items-center justify-between px-4 py-3 text-left"
                >
                  <span className="text-callout text-ink">{d.label}</span>
                  {duration === d.key && <span className="text-accent-ink">✓</span>}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-label leading-snug text-ink-soft">
            {t(duration === 'forever' ? 'prayerSheet.durationHelpForever' : 'prayerSheet.durationHelp')}
          </p>
        </div>
      )}

      {editing && (
        <>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="text-action mt-7 text-danger"
          >
            {t('prayerSheet.deletePrayer')}
          </button>
        </>
      )}

      {confirmShare && (
        <ConfirmDialog
          title={t('prayerSheet.confirmShareTitle', { group: groupName })}
          message={
            <>
            {(editing && prayer?.visibility !== 'shared'
              ? t('prayerSheet.confirmShareMsgPrivate', { group: groupName })
              : t('prayerSheet.confirmShareMsg', { group: groupName })) +
            // Si ya tiene una respuesta escrita, el grupo también va a poder leerla.
            (editing && prayer?.testimony?.trim() ? ` ${t('prayerSheet.confirmShareAnswerNote')}` : '')}
            {editing && updates === null && ` ${t('prayerSheet.confirmShareUpdatesMaybe')}`}
            {editing && updates?.length > 0 && (
              <>
                {` ${t('prayerSheet.confirmShareUpdates', { count: updates.length })}`}
                <span tabIndex={0} className="mt-3 block max-h-40 overflow-y-auto rounded-inner bg-segment-track px-3 py-2 text-left">
                  {updates.map((u) => (
                    <span key={u.id} className="block whitespace-pre-line break-words py-1 text-ink">{u.body}</span>
                  ))}
                </span>
              </>
            )}
            </>
          }
          confirmLabel={t('prayerSheet.share')}
          busy={busy}
          onConfirm={handleSave}
          onCancel={() => setConfirmShare(false)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t('prayerSheet.confirmDeleteTitle')}
          message={t('prayerSheet.confirmDeleteMsg')}
          confirmLabel={t('ajustes.eliminar')}
          danger
          busy={busy}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </Sheet>
  )
}
