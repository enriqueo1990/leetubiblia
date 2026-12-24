import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import HeaderAction from '../components/HeaderAction.jsx'
import RetryError from '../components/RetryError.jsx'
import { ShareIcon } from '../components/icons.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { getGroupReadingToday, leaveGroup, removeMember } from '../lib/db.js'
import { meetingFromGroup, meetingPhrase } from '../lib/meeting.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import { useScrollTopOnEnter } from '../hooks/useScrollTopOnEnter.js'
import GroupInviteSheet from './groupDetail/GroupInviteSheet.jsx'
import GroupMembers from './groupDetail/GroupMembers.jsx'
import PartialLoadNotice from './groupDetail/PartialLoadNotice.jsx'
import { useShareReading } from './groupDetail/useShareReading.jsx'

// Las personas del grupo: quiénes son, quién leyó hoy, invitar y salir.
export default function GroupPeople() {
  const { id } = useParams()
  useScrollTopOnEnter()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const { t } = usePreferences()
  const iShare = !!profile?.share_reading
  const { data, isOwner, error, stale, reload } = useGroupDetail(id)
  const [reading, setReading] = useState([])
  const [readingFailed, setReadingFailed] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [confirm, setConfirm] = useState(null) // { member } para quitar, {} para salir
  const [busy, setBusy] = useState(false)
  const [confirmError, setConfirmError] = useState(null)

  const loadReading = useCallback(async () => {
    setReadingFailed(false)
    try {
      setReading(await getGroupReadingToday(Number(id)))
    } catch {
      setReadingFailed(true)
    }
  }, [id])
  useEffect(() => {
    loadReading()
  }, [loadReading])

  const { ask: askShare, sheet: shareSheet } = useShareReading({ isOwner, onShared: loadReading })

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
    <div className="pt-2">
      <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />
      {(stale || readingFailed) && (
        <PartialLoadNotice
          onRetry={() => {
            reload()
            loadReading()
          }}
        />
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <h1 className="text-screen font-bold tracking-tight text-ink">{t('groupDetail.people')}</h1>
        {data && (
          <HeaderAction
            label={t('groupDetail.inviteSomeone')}
            icon={<ShareIcon size={18} />}
            onClick={() => setInviteOpen(true)}
          />
        )}
      </div>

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
            iShare={iShare}
            readMap={new Map(reading.map((r) => [r.user_id, r.has_read]))}
            onKick={(member) => setConfirm({ member })}
          />
          {!iShare && members.length > 1 && (
            <button
              type="button"
              onClick={askShare}
              className="mt-1 flex min-h-11 w-full items-center text-left text-label font-medium text-accent-ink"
            >
              {t('groupDetail.shareToSee')} ›
            </button>
          )}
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
      {shareSheet}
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
