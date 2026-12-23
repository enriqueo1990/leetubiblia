import { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import RetryError from '../components/RetryError.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import { LockIcon, RowChevron } from '../components/icons.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { deleteGroup, getGroupReadingWeek, getGroupStats, getPlan, regenerateInviteCode } from '../lib/db.js'
import { meetingFromGroup, meetingPhrase } from '../lib/meeting.js'
import { planName } from '../lib/planLabels.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import { useScrollTopOnEnter } from '../hooks/useScrollTopOnEnter.js'
import GroupNameSheet from './groupDetail/GroupNameSheet.jsx'
import GroupPlanPicker from './groupDetail/GroupPlanPicker.jsx'
import GroupPrivateStats from './groupDetail/GroupPrivateStats.jsx'
import MeetingSheet from './groupDetail/MeetingSheet.jsx'
import PartialLoadNotice from './groupDetail/PartialLoadNotice.jsx'
import { useShareReading } from './groupDetail/useShareReading.jsx'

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

// Administrar el grupo — solo quien lidera: los datos del grupo, lo que le sirve
// para acompañar (privado) y eliminarlo. La sala queda igual para todos.
export default function GroupManage() {
  const { id } = useParams()
  useScrollTopOnEnter()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { t } = usePreferences()
  const { data, isOwner, error, stale, reload, patchGroup } = useGroupDetail(id)
  const [stats, setStats] = useState(null)
  const [weekly, setWeekly] = useState([]) // [{ user_id, week: boolean[7] }]
  const [plan, setPlan] = useState(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(null) // 'name' | 'meeting' | 'plan'
  const [confirm, setConfirm] = useState(null) // 'regen' | 'delete'
  const [busy, setBusy] = useState(false)
  const [confirmError, setConfirmError] = useState(null)

  const planId = data?.group.plan_id ?? null
  const loadExtras = useCallback(async () => {
    if (!isOwner) return
    const [s, w, p] = await Promise.allSettled([
      getGroupStats(Number(id)),
      getGroupReadingWeek(Number(id)),
      planId ? getPlan(planId) : Promise.resolve(null),
    ])
    if (s.status === 'fulfilled') setStats(s.value)
    if (w.status === 'fulfilled') setWeekly(w.value)
    setPlan(p.status === 'fulfilled' ? p.value : null)
    setFailed([s, w, p].some((r) => r.status === 'rejected'))
  }, [id, isOwner, planId])
  useEffect(() => {
    loadExtras()
  }, [loadExtras])

  const { ask: askShare, sheet: shareSheet } = useShareReading({ isOwner, onShared: loadExtras })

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
  const weekMap = new Map(weekly.map((r) => [r.user_id, r.week ?? []]))
  const weekRows = (data?.members ?? [])
    .filter((m) => weekMap.has(m.user_id))
    .map((m) => ({ ...m, week: weekMap.get(m.user_id) }))

  return (
    <div className="pt-2">
      <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />
      {(stale || failed) && (
        <PartialLoadNotice
          onRetry={() => {
            reload()
            loadExtras()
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

          {(stats || weekRows.length > 0 || !profile?.share_reading) && (
            <>
              <SectionLabel className="mt-7 mb-0">
                <span className="inline-flex items-center gap-1.5">
                  <LockIcon size={13} aria-hidden="true" /> {t('groupDetail.toAccompany')}
                </span>
              </SectionLabel>
              <p className="mb-2 text-label text-ink-soft">{t('groupDetail.onlyYouSee')}</p>
              {!profile?.share_reading && (
                <button
                  type="button"
                  onClick={askShare}
                  className="flex min-h-11 w-full items-center text-left text-label font-medium text-accent-ink"
                >
                  {t('groupDetail.shareToSee')} ›
                </button>
              )}
              <GroupPrivateStats stats={stats} weekRows={weekRows} />
            </>
          )}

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
      {open === 'plan' && <GroupPlanPicker group={group} onSaved={reload} onClose={() => setOpen(null)} />}
      {shareSheet}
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
