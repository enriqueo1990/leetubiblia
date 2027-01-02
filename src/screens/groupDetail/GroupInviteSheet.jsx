import { useState } from 'react'
import Sheet from '../../components/Sheet.jsx'
import { groupTone } from '../../lib/groupTone.js'
import { usePreferences } from '../../lib/preferences.jsx'

// Invitar al grupo: compartir el enlace o copiar el código. La abre cualquiera
// del grupo; cambiar el código vive en Administrar.
export default function GroupInviteSheet({ group, onClose }) {
  const { t } = usePreferences()
  const [done, setDone] = useState(null) // 'code' | 'link' | null

  function flash(what) {
    setDone(what)
    setTimeout(() => setDone(null), 1500)
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(group.invite_code)
      flash('code')
    } catch {
      window.prompt(t('groupDetail.copyCodePrompt'), group.invite_code)
    }
  }

  async function share() {
    const url = `${window.location.origin}/join?code=${group.invite_code}`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Lee Tu Biblia', text: t('groupDetail.inviteText', { name: group.name }), url })
      } catch {
        /* cancelado */
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      flash('link')
    } catch {
      window.prompt(t('groupDetail.copyInvitePrompt'), url)
    }
  }

  return (
    <Sheet tone={groupTone(group.id)} title={t('groupDetail.inviteAria')} onCancel={onClose}>
      <div className="pb-1">
        <p className="text-row leading-snug text-ink">{t('groupDetail.inviteDesc')}</p>
        <button type="button" onClick={share} className="btn btn-primary mt-5">
          {done === 'link' ? t('groupDetail.srInviteCopied') : t('groupDetail.sendLink')}
        </button>
        <div className="mt-5 rounded-card bg-accent-tint px-5 pb-2 pt-5 text-accent-ink">
          <p className="text-body">{t('grupos.codeLabel')}</p>
          <p className="mt-1 break-all text-[2.5rem] font-bold leading-tight tracking-[0.06em]">{group.invite_code}</p>
          <button type="button" onClick={copyCode} className="min-h-11 text-body font-semibold">
            {done === 'code' ? t('groupDetail.srCodeCopied') : t('groupDetail.copyCode')}
          </button>
        </div>
        {/* El botón dice qué se copió; además lo anunciamos para lectores. */}
        <span className="sr-only" role="status" aria-live="polite">
          {done === 'code' ? t('groupDetail.srCodeCopied') : done === 'link' ? t('groupDetail.srInviteCopied') : ''}
        </span>
      </div>
    </Sheet>
  )
}
