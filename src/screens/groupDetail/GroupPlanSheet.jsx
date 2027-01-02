import { useCallback, useEffect, useState } from 'react'
import Sheet from '../../components/Sheet.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { dayNumberFor, getPlans } from '../../lib/db.js'
import PlanCard from '../../components/PlanCard.jsx'
import RetryError from '../../components/RetryError.jsx'
import InlineError from '../../components/InlineError.jsx'
import { PeopleIcon } from '../../components/icons.jsx'
import WayRow from './WayRow.jsx'

// «¿Cómo leemos?»: cada persona con su lectura, o un mismo plan para el grupo (solo quien
// lidera la abre). El plan elegido arranca ese día como día 1 del grupo. El de ahora va
// primero y se puede volver a elegir: el grupo lo empieza de nuevo (salvo que haya arrancado
// hoy mismo). `onSet(null)`: cada persona con su lectura.
// `ways`: con las dos maneras (desde los ajustes). Sin eso ya se decidió leer un mismo plan
// y solo falta cuál.
// Guardar vive en el dueño (puede pedir confirmación antes): `closeRef` (de
// useSheetCloseRef, en el dueño) le deja cerrar la hoja con su salida.
export default function GroupPlanSheet({ ways = false, currentPlanId, startDate = null, saving, error, onSet, onCancel, closeRef, tone = '' }) {
  const { t } = usePreferences()
  const [plans, setPlans] = useState(null) // null = cargando
  const [loadError, setLoadError] = useState(false)
  const [sel, setSel] = useState(currentPlanId) // null: cada persona con su lectura

  const loadPlans = useCallback(() => {
    setLoadError(false)
    setPlans(null)
    getPlans()
      .then((all) => setPlans([...all.filter((p) => p.id === currentPlanId), ...all.filter((p) => p.id !== currentPlanId)]))
      .catch(() => setLoadError(true))
  }, [currentPlanId])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  const day = currentPlanId != null && startDate ? dayNumberFor(startDate) : null
  const again = sel != null && sel === currentPlanId
  const canSet = (sel == null ? currentPlanId != null : !(again && day === 1)) && !saving
  const currentMeta = (p) =>
    day == null ? null : day > p.duration_days ? t('groupDetail.planFinished') : t('groupDetail.planNow', { day: Math.max(1, day), total: p.duration_days })

  return (
    <Sheet
      tone={tone}
      title={t(ways ? 'groupDetail.howQuestion' : 'groupDetail.pickPlan')}
      onCancel={onCancel}
      closeRef={closeRef}
      footer={
        <>
          {again && day === 1 && <p role="status" className="pb-2 text-center text-label text-ink-soft">{t('groupDetail.planStartedToday')}</p>}
          <button type="button" onClick={() => onSet(sel)} disabled={!canSet} className="btn btn-primary">
            {saving ? t('common.saving') : t(ways && sel == null ? 'common.save' : again && day !== 1 ? 'groupDetail.againPlanConfirm' : 'groupDetail.planPickerSet')}
          </button>
        </>
      }
    >
      {ways && (
        <>
          <div className="card mb-7 overflow-hidden">
            <WayRow icon={PeopleIcon} title={t('groupDetail.wayOwn')} text={t('groupDetail.wayOwnText')} active={sel == null} onSelect={() => setSel(null)} />
          </div>
          <h3 className="mb-1 text-row font-semibold text-ink">{t('groupDetail.orSamePlan')}</h3>
        </>
      )}
      <p className="text-body leading-snug text-ink-soft">{t('groupDetail.planPickerHelp')}</p>
      {currentPlanId != null && (
        <p className="mt-2 text-body leading-snug text-ink-soft">{t('groupDetail.planPickerChangeNote')}</p>
      )}

      {loadError ? (
        <RetryError message={t('planes.loadError')} onRetry={loadPlans} />
      ) : plans === null ? (
        <div className="mt-4 space-y-2 animate-pulse" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[88px] rounded-card bg-surface-alt" />
          ))}
        </div>
      ) : (
        <div className="card mt-4 divide-y divide-hairline overflow-hidden">
          {plans.map((p) => (
            <PlanCard key={p.id} plan={p} mode="select" active={p.id === sel} meta={p.id === currentPlanId ? currentMeta(p) : null} onSelect={() => setSel(p.id)} />
          ))}
        </div>
      )}

      {error && (
        <InlineError message={t('groupDetail.planError')} className="mt-3" />
      )}
    </Sheet>
  )
}
