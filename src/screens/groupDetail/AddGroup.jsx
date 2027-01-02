import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import InlineError from '../../components/InlineError.jsx'
import MyNameField from '../../components/MyNameField.jsx'
import Sheet, { useSheetCloseRef } from '../../components/Sheet.jsx'
import { BookIcon, PeopleIcon } from '../../components/icons.jsx'
import { inputStyle } from '../../components/formStyles.js'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import { useAuth } from '../../lib/auth.jsx'
import { createGroupAndRead, joinGroupAndRead } from '../../lib/db.js'
import { codeFromText } from '../../lib/inviteCode.js'
import { motionMs } from '../../lib/motion.js'
import { usePreferences } from '../../lib/preferences.jsx'
import WayRow from './WayRow.jsx'

// Crear un grupo o entrar con un código. Las abre Grupos y, a quien tiene un solo grupo, el
// final de su sala. El nombre propio se pide acá, que es donde los demás lo van a ver.

// Guarda el nombre si hace falta. Devuelve true si se puede seguir.
function useMyName() {
  const { profile, updateProfile } = useAuth()
  const needsName = !profile?.display_name
  const [myName, setMyName] = useState('')
  const nameOk = !needsName || myName.trim().length >= 2
  async function saveName() {
    if (!needsName) return true
    const { error } = await updateProfile({ display_name: myName.trim() })
    return !error
  }
  return { needsName, myName, setMyName, nameOk, saveName }
}

function CreateGroupSheet({ onClose, onDone, online }) {
  const { t } = usePreferences()
  const { needsName, myName, setMyName, nameOk, saveName } = useMyName()
  const [name, setName] = useState('')
  const [samePlan, setSamePlan] = useState(true) // cómo van a leer; se cambia cuando quieran
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const nameRef = useRef(null)
  const [closeRef, close] = useSheetCloseRef()

  useEffect(() => {
    // Sin nombre, el foco va primero a "Tu nombre".
    const id = setTimeout(
      () => (needsName ? document.getElementById('my-name') : nameRef.current)?.focus(),
      // Cuando la hoja terminó de entrar (0 con movimiento reducido).
      motionMs('sheet')
    )
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit() {
    if (!online || name.trim().length < 2 || !nameOk || busy) return
    setBusy(true)
    setError(null)
    if (!(await saveName())) {
      setError(t('common.saveError'))
      setBusy(false)
      return
    }
    try {
      const g = await createGroupAndRead(name.trim())
      close(() => onDone(g, samePlan))
    } catch {
      setError(t('grupos.createError'))
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={t('grupos.createTitle')}
      onCancel={onClose}
      closeRef={closeRef}
      footer={
        <button
          type="button"
          className="btn btn-primary"
          disabled={!online || name.trim().length < 2 || !nameOk || busy}
          aria-busy={busy}
          onClick={submit}
        >
          {busy ? t('grupos.creating') : t('grupos.createTitle')}
        </button>
      }
    >
      {needsName && <MyNameField value={myName} onChange={setMyName} />}
      <label htmlFor="group-name" className="mb-2 block text-meta font-medium text-ink">
        {t('grupos.nameLabel')}
      </label>
      <input
        id="group-name"
        ref={nameRef}
        type="text"
        placeholder={t('grupos.namePlaceholder')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full rounded-input px-4 py-3 text-callout outline-none"
        style={inputStyle}
      />
      <fieldset className="mt-6">
        <legend className="mb-2 text-meta font-medium text-ink">{t('groupDetail.howQuestion')}</legend>
        <div className="card divide-y divide-hairline overflow-hidden">
          <WayRow icon={BookIcon} title={t('groupDetail.waySame')} text={t('groupDetail.waySameText')} active={samePlan} onSelect={() => setSamePlan(true)} />
          <WayRow icon={PeopleIcon} title={t('groupDetail.wayOwn')} text={t('groupDetail.wayOwnText')} active={!samePlan} onSelect={() => setSamePlan(false)} />
        </div>
      </fieldset>
      <p className="mt-3 text-label text-ink-soft">
        {t('grupos.createHelp')}
      </p>
      {error && <p className="mt-3 text-label text-danger" role="alert">{error}</p>}
    </Sheet>
  )
}

function JoinGroupSheet({ onClose, onDone, online }) {
  const { t } = usePreferences()
  const { needsName, myName, setMyName, nameOk, saveName } = useMyName()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const codeRef = useRef(null)
  const [closeRef, close] = useSheetCloseRef()

  useEffect(() => {
    // Sin nombre, el foco va primero a "Tu nombre".
    const id = setTimeout(
      () => (needsName ? document.getElementById('my-name') : codeRef.current)?.focus(),
      // Cuando la hoja terminó de entrar (0 con movimiento reducido).
      motionMs('sheet')
    )
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit() {
    const c = code.trim()
    if (!online || c.length < 4 || !nameOk || busy) return
    setBusy(true)
    setError(null)
    if (!(await saveName())) {
      setError(t('common.saveError'))
      setBusy(false)
      return
    }
    try {
      const g = await joinGroupAndRead(c)
      if (!g) {
        setError(t('grupos.notFoundHelp'))
        setBusy(false)
        return
      }
      close(() => onDone(g))
    } catch {
      setError(t('grupos.joinError'))
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={t('grupos.joinTitle')}
      onCancel={onClose}
      closeRef={closeRef}
      footer={
        <button
          type="button"
          className="btn btn-primary"
          disabled={!online || code.trim().length < 4 || !nameOk || busy}
          aria-busy={busy}
          onClick={submit}
        >
          {busy ? t('grupos.joining') : t('grupos.joinButton')}
        </button>
      }
    >
      {needsName && <MyNameField value={myName} onChange={setMyName} />}
      <label htmlFor="group-code" className="mb-2 block text-center text-meta font-medium text-ink">
        {t('grupos.codeLabel')}
      </label>
      <input
        id="group-code"
        ref={codeRef}
        type="text"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        placeholder={t('grupos.codePlaceholder')}
        value={code}
        onChange={(e) => {
          setCode(codeFromText(e.target.value)) // también el enlace o el mensaje pegado
          // Corregir el código es la respuesta al error: el aviso no se queda a la vista.
          if (error) setError(null)
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'group-code-error' : undefined}
        className="w-full rounded-input px-4 py-3 text-center text-detail font-bold outline-none"
        style={{ ...inputStyle, letterSpacing: '3px' }}
      />
      <p className="mt-3 text-center text-label text-ink-soft">
        {t('grupos.joinHelp')}
      </p>
      <div id="group-code-error">
        <InlineError message={error} className="mt-3 text-center" />
      </div>
    </Sheet>
  )
}

// `view`: 'menu' (elegir cuál), 'create' o 'join'; null = cerrado.
// `onFirst`: era el primer grupo; la misma pestaña pasa a ser su sala.
export default function AddGroup({ view, setView, onFirst }) {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const props = {
    online,
    onClose: () => setView(null),
    // `pickPlan`: lo creó para leer un mismo plan; la sala abre la hoja para elegirlo.
    onDone: (g, pickPlan = false) => {
      setView(null)
      const next = pickPlan ? { pickPlan: g.id } : {}
      if (onFirst) {
        if (pickPlan) navigate('/grupos', { replace: true, state: next })
        onFirst()
      } else navigate(`/grupos/${g.id}`, { state: { from: { to: '/grupos', label: t('nav.grupos') }, ...next } })
    },
  }
  if (view === 'create') return <CreateGroupSheet {...props} />
  if (view === 'join') return <JoinGroupSheet {...props} />
  if (view !== 'menu') return null
  return (
    <Sheet title={t('grupos.addGroup')} onCancel={() => setView(null)}>
      <div className="space-y-3 pb-2">
        <button type="button" onClick={() => setView('join')} disabled={!online} className="btn btn-primary">
          {t('grupos.joinTitle')}
        </button>
        <button type="button" onClick={() => setView('create')} disabled={!online} className="btn btn-secondary">
          {t('grupos.createTitle')}
        </button>
      </div>
    </Sheet>
  )
}
