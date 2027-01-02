import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import BackLink from '../components/BackLink.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import InlineError from '../components/InlineError.jsx'
import RetryError from '../components/RetryError.jsx'
import RoomRow from '../components/RoomRow.jsx'
import SectionLabel from '../components/SectionLabel.jsx'
import { SkeletonRows } from '../components/Skeleton.jsx'
import Switch from '../components/Switch.jsx'
import { ROWS } from '../components/rowStyles.js'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { deleteGroup, followGroupPlan, getPlan, leaveGroup, regenerateInviteCode, removeMember } from '../lib/db.js'
import { readCache } from '../lib/memCache.js'
import { meetingFromGroup, meetingPhrase } from '../lib/meeting.js'
import { groupTone } from '../lib/groupTone.js'
import { capitalize } from '../i18n/dates.js'
import { planName } from '../lib/planLabels.js'
import { useGroupDetail } from '../hooks/useGroupDetail.js'
import AddGroup from './groupDetail/AddGroup.jsx'
import GroupInviteSheet from './groupDetail/GroupInviteSheet.jsx'
import GroupNameSheet from './groupDetail/GroupNameSheet.jsx'
import GroupPeople from './groupDetail/GroupPeople.jsx'
import GroupPlanPicker from './groupDetail/GroupPlanPicker.jsx'
import MeetingSheet from './groupDetail/MeetingSheet.jsx'
import PartialLoadNotice from './groupDetail/PartialLoadNotice.jsx'
import PersonSheet from './groupDetail/PersonSheet.jsx'
import { useShareReading } from './groupDetail/useShareReading.jsx'

// Ajustes del grupo — lo que no es de todos los días: quiénes somos e invitar, si la lectura
// se ve también en Hoy y salir. Quien lidera tiene además los datos del grupo (nombre, plan,
// reunión, código) y eliminarlo. Leer y orar están en la sala.
export default function GroupSettings() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const { t } = usePreferences()
  const { data, me, isOwner, error, gone, stale, reload, patchGroup } = useGroupDetail(id)
  const [plan, setPlan] = useState(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(null) // 'invite' | 'name' | 'meeting' | 'plan'
  const [adding, setAdding] = useState(null) // sumar otro grupo: 'menu' | 'create' | 'join'
  const [person, setPerson] = useState(null) // a quién se está acompañando (solo quien lidera)
  const [following, setFollowing] = useState(null) // null: lo que dice el grupo
  const [followError, setFollowError] = useState(null)
  const [confirm, setConfirm] = useState(null) // { kind: 'regen' | 'delete' | 'leave' | 'kick', member? }
  const [busy, setBusy] = useState(false)
  const [confirmError, setConfirmError] = useState(null)
  const { ask: askShare, sheet: shareSheet } = useShareReading({ groupId: id, isOwner })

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

  const group = data?.group
  const back = gone ? <BackLink to="/grupos" label={t('nav.grupos')} /> : <BackLink to={`/grupos/${id}`} label={group?.name ?? t('common.grupo')} />
  if (!data) {
    return (
      <div className="pt-2">
        {back}
        {gone ? (
          <p role="alert" className="mt-6 text-row leading-snug text-ink">{t('groupDetail.gone')}</p>
        ) : error ? (
          <RetryError message={t('groupDetail.loadError')} onRetry={reload} />
        ) : (
          <div className="mt-6">
            <SkeletonRows count={4} />
          </div>
        )}
      </div>
    )
  }

  const { members } = data
  const meeting = capitalize(meetingPhrase(t, meetingFromGroup(group)))
  // Con mi plan en el mismo día que el grupo, su lectura ya es la de Hoy: nada que elegir.
  const isMyPlan = profile?.active_plan_id === planId && profile?.plan_start_date === group.plan_start_date
  const inToday = following ?? !!me?.follow_plan
  // Con varios grupos, sumar otro está en la lista.
  const onlyGroup = !(readCache(`grupos:${user?.id}`)?.length > 1)

  // No toca tu plan, tu racha ni tu progreso. Reversible y de un toque: no pide confirmación.
  async function follow(next) {
    setFollowing(next)
    setFollowError(null)
    try {
      await followGroupPlan(group.id, next)
      reload()
    } catch {
      setFollowing(!next)
      setFollowError(t('groupDetail.followError'))
    }
  }

  const dialogs = {
    regen: {
      title: t('groupDetail.regenTitle'),
      message: t('groupDetail.regenMsg'),
      confirmLabel: t('groupDetail.regen'),
      run: () => regenerateInviteCode(group.id).then(reload),
    },
    kick: {
      title: t('groupDetail.kickTitle', { name: confirm?.member?.display_name ?? t('groupDetail.thisPerson') }),
      message: t('groupDetail.kickMsg'),
      confirmLabel: t('groupDetail.kick'),
      danger: true,
      run: () => removeMember(group.id, confirm.member.user_id).then(reload),
    },
    leave: {
      title: t('groupDetail.leaveTitle', { name: group.name }),
      message: t('groupDetail.leaveMsg'),
      confirmLabel: t('groupDetail.leave'),
      danger: true,
      run: () => leaveGroup(group.id, user.id),
      exits: true,
    },
    delete: {
      title: t('groupDetail.deleteGroupTitle', { name: group.name }),
      message: t('groupDetail.deleteGroupConfirm'),
      confirmLabel: t('groupDetail.deleteGroup'),
      danger: true,
      run: () => deleteGroup(group.id),
      exits: true,
    },
  }
  const dialog = confirm && dialogs[confirm.kind]

  async function runConfirm() {
    setBusy(true)
    setConfirmError(null)
    try {
      await dialog.run()
      if (dialog.exits) return navigate('/grupos', { replace: true })
      setConfirm(null)
    } catch {
      // El diálogo queda abierto con el error: nunca dejar a alguien sin saber si el
      // cambio se guardó.
      setConfirmError(t('common.saveError'))
    }
    setBusy(false)
  }

  return (
    <div className={`pt-2 ${groupTone(id)}`}>
      {back}
      {(stale || failed) && (
        <PartialLoadNotice
          onRetry={() => {
            reload()
            loadPlan()
          }}
        />
      )}
      <h1 className="mt-3 text-screen font-bold tracking-tight text-ink">{t('groupDetail.manage')}</h1>

      <div className="mt-7 space-y-9">
        <GroupPeople
          members={members}
          me={user?.id}
          isOwner={isOwner}
          onPerson={setPerson}
          onInvite={() => setOpen('invite')}
        />

        {isOwner && (
          <section>
            <SectionLabel className="mb-0">{t('groupDetail.theGroup')}</SectionLabel>
            <div className={ROWS}>
              <RoomRow title={t('groupDetail.rowName')} sub={group.name} onClick={() => setOpen('name')} />
              <RoomRow
                title={t('groupDetail.howWeRead')}
                sub={plan ? t('groupDetail.samePlanNamed', { plan: planName(t, plan) }) : planId ? '…' : t('groupDetail.wayOwn')}
                onClick={() => setOpen('plan')}
              />
              <RoomRow title={t('groupDetail.rowMeeting')} sub={meeting || t('groupDetail.toChoose')} onClick={() => setOpen('meeting')} />
              <RoomRow
                title={t('groupDetail.rowCode')}
                sub={<span className="font-semibold tracking-wider">{group.invite_code}</span>}
                end={<span className="text-body font-semibold text-accent-ink">{t('groupDetail.changePlan')}</span>}
                onClick={() => setConfirm({ kind: 'regen' })}
              />
            </div>
          </section>
        )}

        {planId && !isMyPlan && (
          <section>
            <SectionLabel className="mb-0">{t('groupDetail.groupReading')}</SectionLabel>
            <div className={ROWS}>
              <div className="flex min-h-[64px] items-center justify-between gap-4 py-2.5">
                <span className="min-w-0">
                  <span className="block text-row font-semibold leading-[1.3] text-ink">{t('groupDetail.inToday')}</span>
                  <span className="mt-0.5 block text-body leading-snug text-ink-soft">
                    {t(inToday ? 'groupDetail.inTodayOn' : 'groupDetail.inTodayOff')}
                  </span>
                </span>
                <Switch on={inToday} onChange={follow} label={t('groupDetail.inToday')} />
              </div>
            </div>
            <InlineError message={followError} className="mt-2" />
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-6">
          {onlyGroup && (
            <button type="button" onClick={() => setAdding('menu')} className="min-h-11 text-body font-semibold text-accent-ink">
              {t('groupDetail.addAnother')}
            </button>
          )}
          {/* Quien lidera no «sale»: si el grupo ya no hace falta, lo elimina. */}
          <button
            type="button"
            onClick={() => setConfirm({ kind: isOwner ? 'delete' : 'leave' })}
            className="min-h-11 text-body font-semibold text-danger"
          >
            {t(isOwner ? 'groupDetail.deleteGroup' : 'groupDetail.leaveGroup')}
          </button>
        </div>
      </div>

      {open === 'invite' && <GroupInviteSheet group={group} onClose={() => setOpen(null)} />}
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
      {open === 'plan' && <GroupPlanPicker ways group={group} onSaved={reload} onClose={() => setOpen(null)} />}
      {person && (
        <PersonSheet
          group={group}
          person={person}
          onShare={() => {
            setPerson(null)
            askShare()
          }}
          onKick={() => {
            setPerson(null)
            setConfirm({ kind: 'kick', member: person })
          }}
          onClose={() => setPerson(null)}
        />
      )}
      {shareSheet}
      <AddGroup view={adding} setView={setAdding} />
      {dialog && (
        <ConfirmDialog
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirmLabel}
          danger={dialog.danger}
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
