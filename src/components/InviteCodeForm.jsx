import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { peekGroupByCode } from '../lib/db.js'
import { codeCandidates, codeFromText } from '../lib/inviteCode.js'
import InlineError from './InlineError.jsx'
import { inputStyle } from './formStyles.js'

// «Probá con otro código», en el mismo lugar donde el enlace falló: la bienvenida sin
// sesión (AuthFlow) y /join con sesión. Primero mira si el código existe (RPC sin
// sesión); si existe sigue a /join?code=, que es el camino de cualquier invitación.
export default function InviteCodeForm() {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [options, setOptions] = useState([]) // el texto pegado traía más de un código
  const valid = code.trim().length >= 4

  async function submit(e) {
    e.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError(null)
    try {
      const group = await peekGroupByCode(code.trim())
      if (group) {
        navigate(`/join?code=${encodeURIComponent(code.trim())}`, { replace: true })
        return
      }
      setError(t('grupos.notFoundHelp'))
    } catch {
      setError(t('join.checkError'))
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="w-full">
      <label htmlFor="invite-code" className="mb-2 block text-center text-meta font-medium text-ink">
        {t('grupos.codeLabel')}
      </label>
      <input
        id="invite-code"
        type="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={t('grupos.codePlaceholder')}
        value={code}
        onChange={(e) => {
          const found = codeCandidates(e.target.value)
          setOptions(found.length > 1 ? found : [])
          setCode(found.length > 1 ? '' : codeFromText(e.target.value))
          if (error) setError(null)
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'invite-code-error' : undefined}
        className="w-full rounded-input px-4 py-3 text-center text-detail font-bold outline-none"
        style={{ ...inputStyle, letterSpacing: '3px' }}
      />
      <div id="invite-code-error">
        <InlineError message={error} className="mt-2 text-center" />
      </div>
      {options.length > 0 && (
        <div className="mt-3 text-center" role="group" aria-labelledby="invite-code-options">
          <p id="invite-code-options" className="text-body text-ink">{t('join.whichCode')}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {options.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCode(c)
                  setOptions([])
                }}
                className="min-h-11 rounded-full border border-control-border bg-surface px-4 text-callout font-semibold tracking-wider text-ink"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="submit" disabled={!valid || busy} aria-busy={busy} className="btn btn-primary mt-3">
        {busy ? t('join.checking') : t('join.useCode')}
      </button>
    </form>
  )
}
