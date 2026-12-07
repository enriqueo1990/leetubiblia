import { useEffect, useRef, useState } from 'react'
import Sheet from '../components/Sheet.jsx'
import Segmented from '../components/Segmented.jsx'
import Switch from '../components/Switch.jsx'
import Avatars from '../components/Avatars.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtDate } from '../i18n/dates.js'
import { createPrayer, updatePrayer, deletePrayer, getIntercessors, getPrayerCategories, createPrayerCategory } from '../lib/db.js'
import { inputStyle } from '../components/formStyles.js'

// Crear / editar pedido de oración (documento maestro §5.5, README pantalla 5).
// Solo el autor edita/borra (garantizado además por RLS).

function FieldLabel({ children, optional, htmlFor }) {
  const { t } = usePreferences()
  const Tag = htmlFor ? 'label' : 'p'
  return (
    <Tag htmlFor={htmlFor} className="mb-1.5 mt-4 block text-[0.8125rem] font-semibold uppercase tracking-wide text-ink-soft">
      {children}
      {optional && <span className="font-normal lowercase"> ({t('common.optional')})</span>}
    </Tag>
  )
}

export default function PrayerSheet({
  mode,
  prayer,
  groups,
  presetGroupId,
  presetCategoryId = null,
  focusTestimony = false,
  onClose,
  onSaved,
  onDeleted,
}) {
  const { user } = useAuth()
  const { t, locale } = usePreferences()
  const editing = mode === 'edit'
  const VIS = [
    { key: 'private', label: t('prayerSheet.vis.private') },
    { key: 'shared', label: t('prayerSheet.vis.shared') },
  ]
  const STATUS = [
    { key: 'active', label: t('prayerSheet.status.active') },
    { key: 'answered', label: t('prayerSheet.status.answered') },
  ]
  const DURATION = [
    { key: 'day', label: t('prayerSheet.duration.day') },
    { key: 'week', label: t('prayerSheet.duration.week') },
    { key: 'month', label: t('prayerSheet.duration.month') },
    { key: 'forever', label: t('prayerSheet.duration.forever') },
  ]

  const [title, setTitle] = useState(prayer?.title ?? '')
  const [description, setDescription] = useState(prayer?.description ?? '')
  const [visibility, setVisibility] = useState(
    prayer?.visibility ?? (presetGroupId ? 'shared' : 'private')
  )
  // Con varios grupos NO se preselecciona ninguno al crear: un ✓ ya puesto hace
  // fácil publicar al grupo equivocado. Con uno solo (o desde el grupo mismo) sí.
  const initialGroupId =
    prayer?.shared_group_id ?? presetGroupId ?? (groups?.length === 1 ? groups[0].id : null)
  const [groupId, setGroupId] = useState(initialGroupId)
  const [status, setStatus] = useState(prayer?.status ?? 'active')
  const [duration, setDuration] = useState(prayer?.duration_type ?? 'forever')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [testimony, setTestimony] = useState(prayer?.testimony ?? '')
  const [testimonyShared, setTestimonyShared] = useState(
    focusTestimony || prayer?.testimony_shared || false
  )
  const [intercessors, setIntercessors] = useState([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmShare, setConfirmShare] = useState(false)
  // Categorías propias (0045). null = todavía cargando o migración sin aplicar:
  // en ese caso el campo no aparece y no se manda category_id.
  const [categories, setCategories] = useState(null)
  const initialCategoryId = prayer?.category_id ?? presetCategoryId
  const [categoryId, setCategoryId] = useState(initialCategoryId)
  const [newCat, setNewCat] = useState(null) // { name, parentId } mientras se crea una
  const [catBusy, setCatBusy] = useState(false)
  const titleRef = useRef(null)
  const testimonyRef = useRef(null)

  // En creación, esperar a que la animación del sheet termine antes de enfocar
  // el input — evita que el teclado compita con el slide-up en mobile.
  useEffect(() => {
    if (editing) return
    const id = setTimeout(() => titleRef.current?.focus(), 350)
    return () => clearTimeout(id)
  }, [editing])

  useEffect(() => {
    if (!editing || !focusTestimony) return
    const id = setTimeout(() => {
      testimonyRef.current?.scrollIntoView({ block: 'center' })
      testimonyRef.current?.focus()
    }, 350)
    return () => clearTimeout(id)
  }, [editing, focusTestimony])

  useEffect(() => {
    if (user) getPrayerCategories(user.id).then(setCategories)
  }, [user])

  async function addCategory() {
    const name = newCat?.name.trim()
    if (!name || catBusy) return
    setCatBusy(true)
    try {
      const c = await createPrayerCategory({ name, parentId: newCat.parentId })
      setCategories((prev) => [...(prev ?? []), c])
      setCategoryId(c.id)
      setNewCat(null)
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

  // ¿Hay cambios sin guardar? Para confirmar el descarte al cerrar por scrim/Escape.
  const dirty =
    title !== (prayer?.title ?? '') ||
    description !== (prayer?.description ?? '') ||
    visibility !== (prayer?.visibility ?? (presetGroupId ? 'shared' : 'private')) ||
    status !== (prayer?.status ?? 'active') ||
    groupId !== initialGroupId ||
    categoryId !== initialCategoryId ||
    duration !== (prayer?.duration_type ?? 'forever') ||
    testimony !== (prayer?.testimony ?? '') ||
    testimonyShared !== (focusTestimony || prayer?.testimony_shared || false)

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
    prayer?.group?.name || groups?.find((g) => g.id === groupId)?.name || t('prayerSheet.yourGroupFallback')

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

  async function handleSave() {
    if (!canSave) return
    setConfirmShare(false)
    setBusy(true)
    setError(null)
    try {
      if (editing) {
        // El testimonio solo aplica a una compartida respondida; si vuelve a
        // activa o a privada, se limpia lo compartido.
        const canTestimony = visibility === 'shared' && status === 'answered'
        const patch = {
          title: title.trim(),
          description: description.trim() || null,
          visibility,
          shared_group_id: needsGroup ? groupId : null,
          status,
          // answered_at: sella al pasar a respondido; lo limpia al volver a activo.
          answered_at:
            status === 'answered'
              ? prayer.answered_at ?? new Date().toISOString()
              : null,
          testimony: canTestimony ? testimony.trim() || null : null,
          testimony_shared: canTestimony && testimonyShared,
          testimony_shared_at:
            canTestimony && testimonyShared
              ? prayer.testimony_shared_at ?? new Date().toISOString()
              : null,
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
      onSaved()
    } catch {
      setError(t('prayerSheet.saveError'))
      setBusy(false)
    }
  }

  async function handleDelete() {
    setBusy(true)
    try {
      await deletePrayer(prayer.id)
      onDeleted?.() ?? onSaved()
    } catch {
      setConfirmDelete(false)
      setError(t('common.deleteError'))
      setBusy(false)
    }
  }

  const answeredDate =
    editing && status === 'answered' && prayer?.answered_at
      ? fmtDate(prayer.answered_at, locale, { day: 'numeric', month: 'long' })
      : null

  return (
    <Sheet
      title={editing ? t('prayerSheet.editTitle') : t('prayerSheet.newTitle')}
      onCancel={onClose}
      dirty={dirty}
      footer={
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canSave}
          aria-busy={busy}
          onClick={requestSave}
        >
          {busy ? t('prayerSheet.saving') : t('prayerSheet.save')}
        </button>
      }
    >
      {editing && prayer?.visibility === 'shared' && (
        <div className="mb-1 mt-1 flex items-center gap-2.5">
          <Avatars people={intercessors} size={26} surface="var(--bg-app)" />
          <span className="text-[0.8125rem] text-ink-soft">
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
        className="w-full rounded-input px-4 py-3 text-[1rem] outline-none"
        style={inputStyle}
      />

      <FieldLabel htmlFor="prayer-description" optional>{t('prayerSheet.fieldDescription')}</FieldLabel>
      <textarea
        id="prayer-description"
        rows={3}
        placeholder={t('prayerSheet.descPlaceholder')}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="w-full resize-none rounded-input px-4 py-3 text-[1rem] outline-none"
        style={inputStyle}
      />

      {categories && (
        <>
          <FieldLabel optional>{t('prayerSheet.fieldCategory')}</FieldLabel>
          {catOptions.length > 0 && (
            <div className="card divide-y divide-hairline" role="radiogroup" aria-label={t('prayerSheet.fieldCategory')}>
              {[{ id: null, name: t('category.none'), depth: 0 }, ...catOptions].map((c) => (
                <button
                  key={c.id ?? 'none'}
                  type="button"
                  role="radio"
                  aria-checked={categoryId === c.id}
                  onClick={() => setCategoryId(c.id)}
                  className="flex min-h-11 w-full items-center justify-between py-3 pr-4 text-left"
                  style={{ paddingLeft: c.depth ? 32 : 16 }}
                >
                  <span className={`text-[1rem] ${c.id == null ? 'text-ink-soft' : 'text-ink'}`}>
                    {c.depth ? <span aria-hidden="true" className="text-ink-soft">↳ </span> : null}
                    {c.name}
                  </span>
                  {categoryId === c.id && <span style={{ color: 'var(--accent-ink)' }}>✓</span>}
                </button>
              ))}
            </div>
          )}
          {newCat ? (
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
                className="min-w-0 flex-1 rounded-input px-4 py-3 text-[1rem] outline-none"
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
                className="-ml-1 flex min-h-11 items-center px-1 text-[0.9375rem] font-semibold"
                style={{ color: 'var(--accent-ink)' }}
              >
                + {t('category.new')}
              </button>
              {selectedCat && selectedCat.parent_id == null && (
                <button
                  type="button"
                  onClick={() => setNewCat({ name: '', parentId: selectedCat.id })}
                  className="flex min-h-11 items-center px-1 text-[0.9375rem] font-medium text-ink-soft"
                >
                  + {t('category.newInside', { parent: selectedCat.name })}
                </button>
              )}
            </div>
          )}
        </>
      )}

      <FieldLabel>{t('prayerSheet.fieldDuration')}</FieldLabel>
      <Segmented label={t('prayerSheet.fieldDuration')} options={DURATION} value={duration} onChange={setDuration} />
      <p className="mt-2 text-[0.8125rem] leading-snug text-ink-soft">
        {t(duration === 'forever' ? 'prayerSheet.durationHelpForever' : 'prayerSheet.durationHelp')}
      </p>

      <FieldLabel>{t('prayerSheet.fieldVisibility')}</FieldLabel>
      <Segmented label={t('prayerSheet.fieldVisibility')} options={VIS} value={visibility} onChange={setVisibility} />
      <p className="mt-2 text-[0.8125rem] leading-snug text-ink-soft" role="status" aria-live="polite">
        {visibility === 'private'
          ? t('prayerSheet.visibilityPrivateHelp')
          : groupId
            ? t('prayerSheet.visibilitySharedHelp', { group: groupName })
            : groups?.length
              ? t('prayerSheet.visibilityPickGroup')
              : t('prayerSheet.visibilitySharedNoGroup')}
      </p>

      {needsGroup && (
        <div className="card mt-3 divide-y divide-hairline" role="radiogroup" aria-label={t('prayerSheet.fieldGroup')}>
          {groups?.length ? (
            groups.map((g) => (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={g.id === groupId}
                onClick={() => setGroupId(g.id)}
                className="flex min-h-11 w-full items-center justify-between px-4 py-3 text-left"
              >
                <span className="text-[1rem] text-ink">{g.name}</span>
                {g.id === groupId && (
                  <span style={{ color: 'var(--accent-ink)' }}>✓</span>
                )}
              </button>
            ))
          ) : (
            <p className="px-4 py-3 text-[0.9375rem] text-ink-soft">
              {t('prayerSheet.noGroups')}
            </p>
          )}
        </div>
      )}

      {editing && (
        <>
          <FieldLabel>{t('prayerSheet.fieldStatus')}</FieldLabel>
          <Segmented label={t('prayerSheet.fieldStatus')} options={STATUS} value={status} onChange={setStatus} />
          {answeredDate && (
            <p className="mt-2 text-[0.8125rem]" style={{ color: 'var(--accent-ink)' }}>
              ✓ {t('prayerSheet.answeredOn', { date: answeredDate })}
            </p>
          )}

          {needsGroup && status === 'answered' && (
            <div className="card mt-4 p-4">
              <div className="flex w-full items-center justify-between gap-3">
                <span className="text-[1rem] text-ink">{t('prayerSheet.shareWith', { group: groupName })}</span>
                <Switch
                  on={testimonyShared}
                  onChange={setTestimonyShared}
                  label={t('prayerSheet.shareTestimonyLabel', { group: groupName })}
                />
              </div>
              <div className="mt-3 border-t border-hairline pt-3">
                <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-ink-soft">
                  {t('prayerSheet.fewWords')} <span className="font-normal lowercase">({t('common.optional')})</span>
                </p>
                <textarea
                  ref={testimonyRef}
                  aria-label={t('prayerSheet.fewWords')}
                  rows={3}
                  value={testimony}
                  onChange={(e) => setTestimony(e.target.value)}
                  placeholder={t('prayerSheet.testimonyPlaceholder')}
                  className="mt-2 w-full resize-none rounded-input px-3 py-2.5 text-[0.9375rem] outline-none"
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-7 w-full py-3 text-center text-[1rem]"
            style={{ color: 'var(--danger)' }}
          >
            {t('prayerSheet.deletePrayer')}
          </button>
        </>
      )}

      {error && <p className="mt-3 text-[0.8125rem]" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

      {confirmShare && (
        <ConfirmDialog
          title={t('prayerSheet.confirmShareTitle', { group: groupName })}
          message={
            editing && prayer?.visibility !== 'shared'
              ? t('prayerSheet.confirmShareMsgPrivate', { group: groupName })
              : t('prayerSheet.confirmShareMsg', { group: groupName })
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
