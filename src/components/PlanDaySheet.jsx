import { useState } from 'react'
import Sheet, { useSheetCloseRef } from './Sheet.jsx'
import InlineError from './InlineError.jsx'
import { inputStyle } from './formStyles.js'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { markDaysRead, startDateForDay, unmarkDaysFrom } from '../lib/db.js'

// «Voy en otro día»: hoy pasa a ser el día N de tu plan. Mueve el inicio del plan y
// acomoda las marcas en los dos sentidos: los días de antes quedan leídos y del día N en
// adelante, sin leer (si no, Hoy seguiría en el lugar viejo). Volver atrás suelta marcas
// y no se deshace: lo dice antes y el botón lo repite.
//   day      el día donde vas hoy          onSaved  ya se guardó: releer el avance
export default function PlanDaySheet({ plan, day, onSaved, onClose }) {
  const { user, updateProfile } = useAuth()
  const { t } = usePreferences()
  const [closeRef, close, isClosing] = useSheetCloseRef()
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null) // null | 'save' | 'marks'
  const total = plan.duration_days
  const target = draft ? Math.max(1, Math.min(Number(draft), total)) : null
  const back = target != null && target < day
  // Si se guardó el día pero fallaron las marcas, se puede reintentar con el mismo número.
  const ready = target != null && (target !== day || error === 'marks')

  async function save(e) {
    e.preventDefault()
    if (!ready || saving || isClosing()) return
    setSaving(true)
    setError(null)
    const { error: failed } = await updateProfile({ plan_start_date: startDateForDay(target) })
    if (failed) {
      setSaving(false)
      setError('save')
      return
    }
    try {
      if (target > 1) await markDaysRead(user.id, plan.id, target - 1)
      await unmarkDaysFrom(user.id, plan.id, target)
    } catch {
      // El día quedó puesto y las marcas no: se avisa, en vez de mostrar un atraso falso.
      setSaving(false)
      setError('marks')
      return
    }
    setSaving(false)
    onSaved?.()
    close(onClose)
  }

  return (
    <Sheet title={t('planes.otherDay')} onCancel={onClose} closeRef={closeRef}>
      <form onSubmit={save}>
        <label htmlFor="plan-day" className="block text-section font-bold tracking-tight text-ink">
          {t('ajustes.section.queDia')}
        </label>
        <p className="mt-1 text-body text-ink-soft">{t('planes.nowAt', { day, total })}</p>
        <input
          id="plan-day"
          type="text"
          inputMode="numeric"
          autoFocus
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
            setError(null)
          }}
          placeholder={String(day)}
          className="mt-4 w-full rounded-input px-4 py-3 text-center text-[1.75rem] font-bold tabular-nums outline-none"
          style={inputStyle}
        />
        {target != null && target !== day && (
          <p role="status" className="mt-3 text-body leading-snug text-ink-soft">
            {back
              ? `${t('ajustes.dayChangeBack', { day: target })} ${t('planes.backDropsTotal')} ${t('ajustes.dayBackNoUndo')}`
              : t('ajustes.dayChangeForward', { day: target })}
          </p>
        )}
        <InlineError message={error && t(error === 'save' ? 'common.saveError' : 'ajustes.dayMarkError')} className="mt-3" />
        <button type="submit" disabled={!ready || saving} aria-busy={saving} className="btn btn-primary mt-5">
          {saving ? t('common.saving') : target == null ? t('common.save') : t(back ? 'ajustes.dayBackConfirm' : 'planes.goOnFrom', { day: target })}
        </button>
      </form>
    </Sheet>
  )
}
