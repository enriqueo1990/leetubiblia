import { useEffect, useRef, useState } from 'react'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { createPrayerCategory, updatePrayerCategory, deletePrayerCategory } from '../lib/db.js'
import { inputStyle } from '../components/formStyles.js'
import { motionMs } from '../lib/motion.js'

// Crear / editar una categoría de pedidos (migración 0045).
// Un solo nivel. Las subcategorías que ya existían siguen donde están y se pueden sacar.
export default function CategorySheet({ category, categories, onClose, onSaved }) {
  const { t } = usePreferences()
  const editing = !!category
  const [name, setName] = useState(category?.name ?? '')
  const [parentId, setParentId] = useState(category?.parent_id ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const nameRef = useRef(null)
  // Guardar y borrar cierran la hoja con su salida antes de avisar al dueño.
  const [closeRef, close] = useSheetCloseRef()

  useEffect(() => {
    const id = setTimeout(() => nameRef.current?.focus(), motionMs('sheet'))
    return () => clearTimeout(id)
  }, [])

  const hasChildren = editing && categories.some((c) => c.parent_id === category.id)
  const parent = category?.parent_id != null ? categories.find((c) => c.id === category.parent_id) : null
  const canSave = name.trim().length > 0 && !busy
  const dirty = name !== (category?.name ?? '') || parentId !== (category?.parent_id ?? null)

  async function save() {
    if (!canSave) return
    setBusy(true)
    setError(null)
    try {
      if (editing) await updatePrayerCategory(category.id, { name, parentId })
      else await createPrayerCategory({ name, parentId: null })
      close(onSaved)
    } catch {
      setError(t('category.saveError'))
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await deletePrayerCategory(category.id)
      close(onSaved)
    } catch {
      setConfirmDelete(false)
      setError(t('common.deleteError'))
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={editing ? t('category.editTitle') : t('category.newTitle')}
      onCancel={onClose}
      closeRef={closeRef}
      dirty={dirty}
      footer={
        <button type="button" className="btn btn-primary" disabled={!canSave} aria-busy={busy} onClick={save}>
          {busy ? t('prayerSheet.saving') : t('category.save')}
        </button>
      }
    >
      <label htmlFor="category-name" className="mb-2 mt-5 block text-meta font-semibold text-ink">
        {t('category.fieldName')}
      </label>
      <input
        id="category-name"
        ref={nameRef}
        type="text"
        maxLength={60}
        placeholder={t('category.namePlaceholder')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
        className="w-full rounded-input px-4 py-3 text-callout outline-none"
        style={inputStyle}
      />

      {parent && (
        <div className="mt-3">
          <p className="text-callout text-ink-soft">{parentId ? t('category.insideOf', { parent: parent.name }) : t('category.willMoveOut')}</p>
          <button
            type="button"
            onClick={() => setParentId(parentId ? null : parent.id)}
            className="min-h-11 text-left text-callout font-semibold text-accent-ink"
          >
            {t(parentId ? 'category.moveOut' : 'common.undo')}
          </button>
        </div>
      )}

      {editing && (
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="text-action mt-7 text-danger"
        >
          {t('category.delete')}
        </button>
      )}

      {error && <p className="mt-3 text-label text-danger" role="alert">{error}</p>}

      {confirmDelete && (
        <ConfirmDialog
          title={t('category.confirmDeleteTitle', { name: category.name })}
          message={t(hasChildren ? 'category.confirmDeleteMsgChildren' : 'category.confirmDeleteMsg')}
          confirmLabel={t('ajustes.eliminar')}
          danger
          busy={busy}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </Sheet>
  )
}
