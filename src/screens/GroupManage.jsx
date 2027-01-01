import { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import RetryError from '../components/RetryError.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import { RowChevron } from '../components/icons.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { deleteGroup, getPlan, regenerateInviteCode } from '../lib/db.js'
import { meetingFromGroup, meetingPhrase } from '../lib/meeting.js'
import { groupTone } from '../lib/groupTone.js'
import { planName } from '../lib/planLabels.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import GroupInviteSheet from './groupDetail/GroupInviteSheet.jsx'
import GroupNameSheet from './groupDetail/GroupNameSheet.jsx'
import GroupPlanPicker from './groupDetail/GroupPlanPicker.jsx'
import MeetingSheet from './groupDetail/MeetingSheet.jsx'
import PartialLoadNotice from './groupDetail/PartialLoadNotice.jsx'

function ManageRow({ label, value, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[56px] w-full items-center justify-between gap-4 px-4 py-3 text-left"
    >
      <span className="shrink-0 text-callout text-ink">{label}</span>
      <span className="flex min-w-0 items-center gap-2 text-body text-ink-soft">
        <span className="line-clamp-2 min-w-0 break-words text-right leading-snug">{value}</span>
        <RowChevron />
      </span>
    </button>
  )
}

// Administrar el grupo — solo quien lidera: los datos del grupo, sus personas y
// eliminarlo. A quién acompañar está en la sala, a la vista.
export default function GroupManage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = usePreferences()
  const { data, isOwner, error, stale, reload, patchGroup } = useGroupDetail(id)
  const [plan, setPlan] = useState(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(null) // 'name' | 'meeting' | 'plan'
  const [confirm, setConfirm] = useState(null) // 'regen' | 'delete'
  const [busy, setBusy] = useState(false)
  const [confirmError, setConfirmError] = useState(null)

  const planId = data?.group.plan_id ?? null
  const loadPlan = useCallback(async () => {
    if (!isOwner) return
    setFailed(false)
    try {
      setPlan(planId ? await getPlan(planId) : null)
    } catch {
      setFailed(true)
    }
  }, [isOwner, planId])
  useEffect(() => {
    loadPlan()
  }, [loadPlan])

  async function runConfirm() {
    setBusy(true)
    setConfirmError(null)
    try {
      if (confirm === 'delete') {
        await deleteGroup(Number(id))
        navigate('/grupos', { replace: true })
        return
      }
      await regenerateInviteCode(Number(id))
      await reload()
      setConfirm(null)
    } catch {
      // El diálogo queda abierto con el error: nunca dejar a quien lidera sin
      // saber si el cambio se guardó.
      setConfirmError(t('common.saveError'))
    } finally {
      setBusy(false)
    }
  }

  // Un enlace guardado por alguien que no lidera (o dejó de hacerlo).
  if (data && !isOwner) return <Navigate to={`/grupos/${id}`} replace />

  const group = data?.group
  return (
    <div className={`pt-2 ${groupTone(id)}`}>
      <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />
      {(stale || failed) && (
        <PartialLoadNotice
          onRetry={() => {
            reload()
            loadPlan()
          }}
        />
      )}
      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('groupDetail.manage')}</h1>

      {error && <RetryError message={t('groupDetail.loadError')} onRetry={reload} />}
      {!error && !data && (
        <div className="mt-6">
          <SkeletonRows count={4} />
        </div>
      )}
      {data && (
        <>
          <SectionLabel className="mt-6">{t('groupDetail.theGroup')}</SectionLabel>
          <div className="card divide-y divide-hairline">
            <ManageRow label={t('groupDetail.rowName')} value={group.name} onClick={() => setOpen('name')} />
            <ManageRow
              label={t('groupDetail.rowMeeting')}
              value={meetingPhrase(t, meetingFromGroup(group)) || t('groupDetail.toChoose')}
              onClick={() => setOpen('meeting')}
            />
            <ManageRow
              label={t('common.plan')}
              value={plan ? planName(t, plan) : planId ? '…' : t('groupDetail.toChoose')}
              onClick={() => setOpen('plan')}
            />
            <div className="flex min-h-[56px] items-center justify-between gap-4 px-4 py-1.5">
              <span className="text-callout text-ink">{t('groupDetail.rowCode')}</span>
              <span className="flex items-center gap-3">
                <span className="text-body font-semibold tracking-wider text-ink">{group.invite_code}</span>
                <button
                  type="button"
                  onClick={() => setConfirm('regen')}
                  aria-label={t('groupDetail.regenCode')}
                  className="-mr-2 min-h-11 px-2 text-label font-medium text-accent-ink"
                >
                  {t('groupDetail.changePlan')}
                </button>
              </span>
            </div>
          </div>

          <SectionLabel className="mt-7">{t('groupDetail.people')}</SectionLabel>
          <div className="card divide-y divide-hairline">
            <ManageRow
              label={t('groupDetail.seePeople')}
              value={data.members.length}
              onClick={() => navigate(`/grupos/${id}/personas`, { state: { from: { to: `/grupos/${id}/administrar`, label: t('groupDetail.manage') } } })}
            />
            <ManageRow label={t('groupDetail.inviteSomeone')} value="" onClick={() => setOpen('invite')} />
          </div>

          <button
            type="button"
            onClick={() => setConfirm('delete')}
            className="text-action mt-7 text-danger"
          >
            {t('groupDetail.deleteGroup')}
          </button>
        </>
      )}

      {open === 'name' && (
        <GroupNameSheet
          group={group}
          onClose={() => setOpen(null)}
          onSaved={(name) => {
            patchGroup({ name })
            setOpen(null)
          }}
        />
      )}
      {open === 'meeting' && (
        <MeetingSheet
          group={group}
          onClose={() => setOpen(null)}
          onSaved={(m) => {
            patchGroup({ meet_every: m?.every ?? null, meet_unit: m?.unit ?? null })
            setOpen(null)
          }}
        />
      )}
      {open === 'invite' && <GroupInviteSheet group={group} onClose={() => setOpen(null)} />}
      {open === 'plan' && <GroupPlanPicker group={group} onSaved={reload} onClose={() => setOpen(null)} />}
      {confirm && (
        <ConfirmDialog
          title={
            confirm === 'delete'
              ? t('groupDetail.deleteGroupTitle', { name: group.name })
              : t('groupDetail.regenTitle')
          }
          message={t(confirm === 'delete' ? 'groupDetail.deleteGroupConfirm' : 'groupDetail.regenMsg')}
          confirmLabel={t(confirm === 'delete' ? 'groupDetail.deleteGroup' : 'groupDetail.regen')}
          danger={confirm === 'delete'}
          busy={busy}
          error={confirmError}
          onConfirm={runConfirm}
          onCancel={() => {
            setConfirm(null)
            setConfirmError(null)
          }}
        />
      )}
    </div>
  )
}
