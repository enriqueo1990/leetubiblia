import { useState } from 'react'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import { useSheetCloseRef } from '../../components/Sheet.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { followGroupPlan, setGroupPlan, todayLocalISO } from '../../lib/db.js'
import GroupPlanSheet from './GroupPlanSheet.jsx'

// Elegir, cambiar o quitar el plan del grupo (solo quien lidera): la hoja y sus
// confirmaciones. Se abre desde la sala (sin plan o plan terminado) y desde
// Administrar. Arranca hoy como día 1. `onSaved` recarga; `onClose` desmonta.
export default function GroupPlanPicker({ group, onSaved, onClose }) {
  const { t } = usePreferences()
  const [closeRef, close, isClosing] = useSheetCloseRef()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  // Cambiar, quitar o empezar de nuevo le cambia la lectura de hoy a quienes lo siguen: se confirma antes.
  const [confirm, setConfirm] = useState(null) // { planId } | null (planId null = quitar)
  const [confirmError, setConfirmError] = useState(null)

  async function save(planId) {
    if (saving || isClosing()) return
    setSaving(true)
    setError(false)
    setConfirmError(null)
    try {
      await setGroupPlan(group.id, planId, planId == null ? null : todayLocalISO())
      // Quien elige el primer plan lo lee: que también le aparezca en Hoy.
      if (planId != null && group.plan_id == null) await followGroupPlan(group.id, true).catch(() => {})
      await onSaved()
      setConfirm(null)
      close(onClose)
    } catch {
      if (confirm) setConfirmError(t('common.saveError'))
      else setError(true)
    } finally {
      setSaving(false)
    }
  }

  const clearing = confirm?.planId == null
  const again = !clearing && confirm.planId === group.plan_id
  return (
    <>
      <GroupPlanSheet
        currentPlanId={group.plan_id ?? null}
        startDate={group.plan_start_date ?? null}
        saving={saving}
        error={error}
        onSet={(planId) => (group.plan_id != null ? setConfirm({ planId }) : save(planId))}
        onClear={group.plan_id ? () => setConfirm({ planId: null }) : null}
        closeRef={closeRef}
        onCancel={onClose}
      />
      {confirm && (
        <ConfirmDialog
          title={t(clearing ? 'groupDetail.clearPlanTitle' : again ? 'groupDetail.againPlanTitle' : 'groupDetail.changePlanTitle')}
          message={t(clearing ? 'groupDetail.clearPlanMsg' : again ? 'groupDetail.againPlanMsg' : 'groupDetail.changePlanConfirm')}
          confirmLabel={t(clearing ? 'groupDetail.clearPlanConfirm' : again ? 'groupDetail.againPlanConfirm' : 'groupDetail.changePlan')}
          danger={clearing}
          busy={saving}
          error={confirmError}
          onConfirm={() => save(confirm.planId)}
          onCancel={() => {
            setConfirm(null)
            setConfirmError(null)
          }}
        />
      )}
    </>
  )
}
