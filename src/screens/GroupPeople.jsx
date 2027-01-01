import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import RetryError from '../components/RetryError.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { groupTone } from '../lib/groupTone.js'
import { leaveGroup, removeMember } from '../lib/db.js'
import { meetingFromGroup, meetingPhrase } from '../lib/meeting.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import GroupInviteSheet from './groupDetail/GroupInviteSheet.jsx'
import GroupMembers from './groupDetail/GroupMembers.jsx'
import PartialLoadNotice from './groupDetail/PartialLoadNotice.jsx'

// Las personas del grupo: quiénes son, invitar y salir.
export default function GroupPeople() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = usePreferences()
  const { data, isOwner, error, stale, reload } = useGroupDetail(id)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [confirm, setConfirm] = useState(null) // { member } para quitar, {} para salir
  const [busy, setBusy] = useState(false)
  const [confirmError, setConfirmError] = useState(null)

  async function runConfirm() {
    setBusy(true)
    setConfirmError(null)
    try {
      if (confirm.member) {
        await removeMember(Number(id), confirm.member.user_id)
        await reload()
        setConfirm(null)
      } else {
        await leaveGroup(Number(id), user.id)
        navigate('/grupos', { replace: true })
        return
      }
    } catch {
      // El diálogo queda abierto con el error, para reintentar.
      setConfirmError(t('common.saveError'))
    } finally {
      setBusy(false)
    }
  }

  const group = data?.group
  const members = data?.members ?? []
  const phrase = meetingPhrase(t, meetingFromGroup(group))

  return (
    <div className={`pt-2 ${groupTone(id)}`}>
      <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />
      {stale && <PartialLoadNotice onRetry={reload} />}
      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('groupDetail.people')}</h1>

      {error && <RetryError message={t('groupDetail.loadError')} onRetry={reload} />}
      {!error && !data && (
        <div className="mt-5">
          <SkeletonRows count={4} />
        </div>
      )}
      {data && (
        <>
          <p className="mt-1 text-body text-ink-soft">
            {t('groupDetail.peopleCount', { count: members.length })}
            {phrase && ` · ${phrase}`}
          </p>
          <GroupMembers
            members={members}
            isOwner={isOwner}
            groupId={id}
            backHere={{ to: `/grupos/${id}/personas`, label: t('groupDetail.people') }}
            onKick={(member) => setConfirm({ member })}
          />
          <button type="button" onClick={() => setInviteOpen(true)} className="btn btn-primary btn-start mt-6">
            {t('groupDetail.inviteSomeone')}
          </button>
          {/* Quien lidera no "sale": si el grupo ya no hace falta, lo elimina en Administrar. */}
          {!isOwner && (
            <button
              type="button"
              onClick={() => setConfirm({})}
              className="text-action mt-7 text-danger"
            >
              {t('groupDetail.leaveGroup')}
            </button>
          )}
        </>
      )}

      {inviteOpen && <GroupInviteSheet group={group} onClose={() => setInviteOpen(false)} />}
      {confirm && (
        <ConfirmDialog
          title={
            confirm.member
              ? t('groupDetail.kickTitle', { name: confirm.member.display_name ?? t('groupDetail.thisPerson') })
              : t('groupDetail.leaveTitle', { name: group.name })
          }
          message={t(confirm.member ? 'groupDetail.kickMsg' : 'groupDetail.leaveMsg')}
          confirmLabel={t(confirm.member ? 'groupDetail.kick' : 'groupDetail.leave')}
          danger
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
