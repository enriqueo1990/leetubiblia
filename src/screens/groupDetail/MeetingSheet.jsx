import { useState } from 'react'
import { usePreferences } from '../../lib/preferences.jsx'
import InlineError from '../../components/InlineError.jsx'
import Sheet, { useSheetCloseRef } from '../../components/Sheet.jsx'
import MeetingPicker from '../../components/MeetingPicker.jsx'
import { meetingChoice, meetingFromGroup } from '../../lib/meeting.js'
import { groupTone } from '../../lib/groupTone.js'
import { setGroupMeeting } from '../../lib/db.js'

// Hoja del administrador para cambiar cada cuánto se junta el grupo.
export default function MeetingSheet({ group, onClose, onSaved }) {
  const { t } = usePreferences()
  const initial = meetingFromGroup(group)
  const [meeting, setMeeting] = useState(initial)
  // Si lo guardado no es una opción común, abre directo en «Otra frecuencia».
  const [custom, setCustom] = useState(meetingChoice(initial, false) === 'custom')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const changed = meeting?.every !== initial?.every || meeting?.unit !== initial?.unit
  const [closeRef, close] = useSheetCloseRef()

  async function save() {
    if (busy) return
    if (!changed) return close(onClose)
    setBusy(true)
    setError(null)
    try {
      await setGroupMeeting(group.id, meeting)
      close(() => onSaved(meeting))
    } catch {
      setError(t('common.saveError'))
      setBusy(false)
    }
  }

  return (
    <Sheet
      tone={groupTone(group.id)}
      title={t('meeting.sheetTitle')}
      onCancel={onClose}
      closeRef={closeRef}
      dirty={changed}
      footer={
        <button type="button" className="btn btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
          {busy ? '…' : t('common.save')}
        </button>
      }
    >
      <MeetingPicker value={meeting} onChange={setMeeting} custom={custom} setCustom={setCustom} showLabel={false} />
      <InlineError message={error} className="mt-3" />
    </Sheet>
  )
}
