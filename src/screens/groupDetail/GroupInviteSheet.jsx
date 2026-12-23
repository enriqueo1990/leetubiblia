import { useState } from 'react'
import Sheet from '../../components/Sheet.jsx'
import { CopyIcon, ShareIcon } from '../../components/icons.jsx'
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
    <Sheet title={t('groupDetail.inviteAria')} onCancel={onClose}>
      <div className="pb-1 text-center">
        <p className="text-body text-ink-soft">{t('groupDetail.inviteDesc')}</p>
        {/* El código en tinta neutra: el acento queda para la acción real (compartir). */}
        <p className="mt-6 text-[2.5rem] font-bold text-ink" style={{ letterSpacing: '6px', paddingLeft: '6px' }}>
          {group.invite_code}
        </p>
        <div className="mt-7 space-y-3">
          <button type="button" onClick={share} className="btn btn-primary flex items-center justify-center gap-2">
            <ShareIcon size={18} /> {done === 'link' ? t('groupDetail.srInviteCopied') : t('groupDetail.shareInvite')}
          </button>
          <button type="button" onClick={copyCode} className="btn btn-secondary flex items-center justify-center gap-2">
            <CopyIcon size={18} /> {done === 'code' ? t('groupDetail.srCodeCopied') : t('groupDetail.copyCode')}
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
