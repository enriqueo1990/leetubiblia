import { useState } from 'react'
import Sheet, { useSheetCloseRef } from './Sheet.jsx'
import InlineError from './InlineError.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { passageLine } from '../lib/passageLine.js'

// Un día del plan, tocado en la lista: marcarlo o sacarle la marca. Pregunta cuándo fue,
// porque «hoy» suma al día de hoy y «antes» no.
//   onSave(read, when)   when: 'today' | 'before'. Si lanza, se avisa acá.
export default function PlanDayMarkSheet({ day, refs, read, onSave, onClose }) {
  const { t, locale } = usePreferences()
  const [closeRef, close, isClosing] = useSheetCloseRef()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function save(value, when) {
    if (saving || isClosing()) return
    setSaving(true)
    setFailed(false)
    try {
      await onSave(value, when)
      close(onClose)
    } catch {
      setFailed(true)
    }
    setSaving(false)
  }

  return (
    <Sheet title={t('planes.dayN', { n: day })} onCancel={onClose} closeRef={closeRef}>
      <p className="text-balance text-center text-section font-bold leading-snug tracking-tight text-ink">{passageLine(refs, locale, Infinity)}</p>
      {read ? (
        <button type="button" onClick={() => save(false)} disabled={saving} className="btn btn-secondary mt-5">
          {t('planes.unmark')}
        </button>
      ) : (
        <>
          <button type="button" onClick={() => save(true, 'today')} disabled={saving} className="btn btn-primary mt-5">
            {t('planes.readToday')}
          </button>
          <button type="button" onClick={() => save(true, 'before')} disabled={saving} className="btn btn-secondary mt-2.5">
            {t('planes.readBefore')}
          </button>
        </>
      )}
      {failed && <InlineError message={t('common.saveError')} className="mt-3 text-center" />}
    </Sheet>
  )
}
