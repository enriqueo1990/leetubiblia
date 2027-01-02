import { useEffect, useRef, useState } from 'react'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { createPrayer, updatePrayer, deletePrayer, getPrayerUpdates, getPrayerCategories } from '../lib/db.js'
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

// Crear o editar un pedido: por qué orás, detalles si querés y quién lo ve. Nada más.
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
  const [title, setTitle] = useState(prayer?.title ?? '')
  const [description, setDescription] = useState(prayer?.description ?? '')
  const initialVisibility = prayer?.visibility ?? (presetGroupId ? 'shared' : 'private')
  const [visibility, setVisibility] = useState(
    initialVisibility
  )
  const initialGroupId = prayer?.shared_group_id ?? presetGroupId ?? null
  const [groupId, setGroupId] = useState(initialGroupId)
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
  // Categorías (0045): solo para quien ya las usaba. null = todavía cargando. Sin ninguna,
  // el campo no aparece y no se manda category_id.
  const [categories, setCategories] = useState(null)
  const initialCategoryId = prayer?.category_id ?? null
  const [categoryId, setCategoryId] = useState(initialCategoryId)
  const [catOpen, setCatOpen] = useState(false) // la lista, desplegada
  const catRowRef = useRef(null)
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

  // Lo que se abre queda debajo del dedo: si no entra, la hoja se corre lo justo.
  const optionsRef = useRef(null)
  useEffect(() => {
    if (catOpen) optionsRef.current?.scrollIntoView({ block: 'nearest' })
  }, [catOpen])

  // Lista para elegir. Las subcategorías de antes siguen debajo de la suya; ya no se crean.
  const catOptions = []
  for (const top of (categories ?? []).filter((c) => c.parent_id == null)) {
    catOptions.push({ ...top, depth: 0 })
    for (const child of categories.filter((c) => c.parent_id === top.id)) catOptions.push({ ...child, depth: 1 })
  }
  const selectedCat = categories?.find((c) => c.id === categoryId)
  const selectedParent = selectedCat?.parent_id != null ? categories.find((c) => c.id === selectedCat.parent_id) : null
  const selectedPath = selectedCat ? [selectedParent?.name, selectedCat.name].filter(Boolean).join(' › ') : t('category.none')

  // ¿Hay cambios sin guardar? Para confirmar el descarte al cerrar por scrim/Escape.
  const dirty =
    title !== (prayer?.title ?? '') ||
    description !== (prayer?.description ?? '') ||
    visibility !== initialVisibility ||
    (visibility === 'shared' && groupId !== initialGroupId) ||
    categoryId !== initialCategoryId

  const needsGroup = visibility === 'shared'
  const canSave =
    title.trim().length > 0 && (!needsGroup || groupId) && !busy
  const groupName =
    shareGroupName({ groupId, groups, prayer }) ?? t('prayerSheet.yourGroupFallback')

  // Editar un pedido para exponerlo a un grupo (de privado a compartido, o
  // cambiándolo a otro grupo) muestra a gente nueva algo que antes era privado:
  // pedimos confirmación explícita antes de cruzar esa frontera.
  // Al CREAR no: el botón ya dice con quién se comparte.
  const willExpose =
    editing && visibility === 'shared' && (prayer?.visibility !== 'shared' || prayer?.shared_group_id !== groupId)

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
          ...(categories?.length ? { category_id: categoryId } : {}),
        }
        await updatePrayer(prayer.id, patch)
      } else {
        await createPrayer({ userId: user.id, title, description, visibility, groupId, categoryId })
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
          {/* El error va acá y no al final del formulario: el pie está siempre a la vista. */}
          {error && <p className="mb-3 text-label text-danger" role="alert">{error}</p>}
          {slow && <p className="mb-3 text-label text-ink-soft" role="status">{t('prayerSheet.slow')}</p>}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSave}
            aria-busy={busy}
            onClick={requestSave}
          >
            {busy ? t('prayerSheet.saving') : !editing && needsGroup && groupId ? t('prayerSheet.shareWith', { group: groupName }) : t('prayerSheet.save')}
          </button>
        </>
      }
    >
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

      <FieldLabel htmlFor="prayer-description" optional>{t('prayerSheet.fieldDescription')}</FieldLabel>
      <textarea
        id="prayer-description"
        rows={2}
        placeholder={t('prayerSheet.descPlaceholder')}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
        style={{ ...inputStyle, fieldSizing: 'content', minHeight: 76, maxHeight: 220 }}
      />

      {/* Sin grupos no hay nada que elegir: solo se dice quién lo ve. */}
      {audience.length > 1 && (
        <>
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
        </>
      )}
      {audience.length === 1 && <p className="mt-3 text-label leading-snug text-ink-soft">{t('prayerDetail.onlyYou')}</p>}

      {catOptions.length > 0 && (
        <>
          <FieldLabel optional>{t('prayerSheet.fieldCategory')}</FieldLabel>
          <PickerRow
            rowRef={catRowRef}
            label={t('prayerSheet.fieldCategory')}
            value={selectedPath}
            muted={!selectedCat}
            open={catOpen}
            onToggle={() => setCatOpen((o) => !o)}
          />
          {catOpen && (
            <div ref={optionsRef} className="unfold card mt-2 divide-y divide-hairline" role="radiogroup" aria-label={t('prayerSheet.fieldCategory')}>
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
        </>
      )}

      {editing && (
        <button type="button" onClick={() => setConfirmDelete(true)} className="text-action mt-7 text-danger">
          {t('prayerSheet.deletePrayer')}
        </button>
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
