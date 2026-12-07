import { useEffect, useRef, useState } from 'react'
import Sheet from '../components/Sheet.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { createPrayerCategory, updatePrayerCategory, deletePrayerCategory } from '../lib/db.js'
import { inputStyle } from '../components/formStyles.js'

// Crear / editar una categoría de pedidos (migración 0045).
// Dos niveles como mucho: «Dentro de» ofrece solo categorías de primer nivel, y
// una categoría que ya tiene subcategorías no puede meterse dentro de otra.
export default function CategorySheet({ category, categories, presetParentId = null, onClose, onSaved }) {
  const { t } = usePreferences()
  const editing = !!category
  const [name, setName] = useState(category?.name ?? '')
  const [parentId, setParentId] = useState(category?.parent_id ?? presetParentId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const nameRef = useRef(null)

  useEffect(() => {
    const id = setTimeout(() => nameRef.current?.focus(), 350)
    return () => clearTimeout(id)
  }, [])

  const hasChildren = editing && categories.some((c) => c.parent_id === category.id)
  const parents = categories.filter((c) => c.parent_id == null && c.id !== category?.id)
  const canSave = name.trim().length > 0 && !busy
  const dirty = name !== (category?.name ?? '') || parentId !== (category?.parent_id ?? presetParentId)

  async function save() {
    if (!canSave) return
    setBusy(true)
    setError(null)
    try {
      const pid = hasChildren ? null : parentId
      if (editing) await updatePrayerCategory(category.id, { name, parentId: pid })
      else await createPrayerCategory({ name, parentId: pid })
      onSaved()
    } catch {
      setError(t('category.saveError'))
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await deletePrayerCategory(category.id)
      onSaved()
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
      dirty={dirty}
      footer={
        <button type="button" className="btn btn-primary" disabled={!canSave} aria-busy={busy} onClick={save}>
          {busy ? t('prayerSheet.saving') : t('category.save')}
        </button>
      }
    >
      <label htmlFor="category-name" className="mb-1.5 mt-4 block text-[0.8125rem] font-semibold uppercase tracking-wide text-ink-soft">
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
        className="w-full rounded-input px-4 py-3 text-[1rem] outline-none"
        style={inputStyle}
      />

      {parents.length > 0 && (
        <>
          <p className="mb-1.5 mt-4 block text-[0.8125rem] font-semibold uppercase tracking-wide text-ink-soft">
            {t('category.fieldParent')}
          </p>
          {hasChildren ? (
            <p className="text-[0.875rem] leading-snug text-ink-soft">{t('category.hasChildrenHelp')}</p>
          ) : (
            <div className="card divide-y divide-hairline" role="radiogroup" aria-label={t('category.fieldParent')}>
              {[{ id: null, name: t('category.noParent') }, ...parents].map((c) => (
                <button
                  key={c.id ?? 'none'}
                  type="button"
                  role="radio"
                  aria-checked={parentId === c.id}
                  onClick={() => setParentId(c.id)}
                  className="flex min-h-11 w-full items-center justify-between px-4 py-3 text-left"
                >
                  <span className={`text-[1rem] ${c.id == null ? 'text-ink-soft' : 'text-ink'}`}>{c.name}</span>
                  {parentId === c.id && <span style={{ color: 'var(--accent-ink)' }}>✓</span>}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-[0.8125rem] leading-snug text-ink-soft">{t('category.levelsHelp')}</p>
        </>
      )}

      {editing && (
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="mt-7 w-full py-3 text-center text-[1rem]"
          style={{ color: 'var(--danger)' }}
        >
          {t('category.delete')}
        </button>
      )}

      {error && <p className="mt-3 text-[0.8125rem]" role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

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
