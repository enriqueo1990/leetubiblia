import { useState } from 'react'
import { useAuth } from '../../lib/auth.jsx'
import { usePreferences } from '../../lib/preferences.jsx'
import { recordFunnel } from '../../lib/diag.js'
import { inputStyle } from '../../components/formStyles.js'
import Step from './Step.jsx'

// "¿Cómo te llamás?" — en el onboarding solo para quien llega por invitación a
// un grupo (Gate.jsx). Quien lee solo lo pone al crear o unirse a un grupo
// (Grupos.jsx): el nombre solo se ve ahí y en los pedidos compartidos.
// Set profiles.display_name.
export default function AskName() {
  const { updateProfile } = useAuth()
  const { t } = usePreferences()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)

  const valid = name.trim().length >= 2

  async function handleContinue() {
    if (!valid || saving) return
    setSaving(true)
    setError(false)
    const { error } = await updateProfile({ display_name: name.trim() })
    setSaving(false)
    // Si todo va bien, el Gate re-evalúa solo (profile.display_name ya está).
    if (error) setError(true)
    else recordFunnel('ob_name_saved')
  }

  return (
    <Step title={t('onboarding.askName.title')} sub={t('onboarding.askName.subtitle')}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleContinue()
        }}
        className="mt-8"
      >
        <label htmlFor="display-name" className="mb-2 block text-callout font-semibold text-ink">
          {t('onboarding.askName.label')}
        </label>
        <input
          id="display-name"
          type="text"
          autoFocus
          autoComplete="name"
          placeholder={t('ajustes.tuNombre')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-input px-4 py-4 text-section outline-none"
          style={inputStyle}
        />
        <button
          type="submit"
          disabled={!valid || saving}
          aria-busy={saving}
          className="btn btn-primary mt-4"
        >
          {saving ? t('common.saving') : t('common.continue')}
        </button>
        {error && (
          <p className="mt-3 text-body text-danger" role="alert">
            {t('common.saveError')}
          </p>
        )}
      </form>
    </Step>
  )
}
