import { useState } from 'react'
import { usePreferences } from '../../lib/preferences.jsx'
import InlineError from '../../components/InlineError.jsx'
import Sheet, { useSheetCloseRef } from '../../components/Sheet.jsx'
import { inputStyleOnCard } from '../../components/formStyles.js'
import { groupTone } from '../../lib/groupTone.js'
import { renameGroup } from '../../lib/db.js'

export default function GroupNameSheet({ group, onClose, onSaved }) {
  const { t } = usePreferences()
  const [name, setName] = useState(group.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [closeRef, close] = useSheetCloseRef()
  const trimmed = name.trim()
  const changed = trimmed !== group.name

  async function save(e) {
    e.preventDefault()
    if (busy || !trimmed) return
    if (!changed) return close(onClose)
    setBusy(true)
    setError(null)
    try {
      await renameGroup(group.id, trimmed)
      close(() => onSaved(trimmed))
    } catch {
      setError(t('common.saveError'))
      setBusy(false)
    }
  }

  return (
    <Sheet
      tone={groupTone(group.id)}
      title={t('groupDetail.editNameAria')}
      onCancel={onClose}
      closeRef={closeRef}
      dirty={changed}
      footer={
        <button type="submit" form="group-name" className="btn btn-primary" disabled={busy || !trimmed} aria-busy={busy}>
          {busy ? '…' : t('common.save')}
        </button>
      }
    >
      <form id="group-name" onSubmit={save}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label={t('grupos.nameLabel')}
          className="w-full rounded-input px-4 py-3 text-callout outline-none"
          style={inputStyleOnCard}
          maxLength={60}
        />
      </form>
      <InlineError message={error} className="mt-3" />
    </Sheet>
  )
}
