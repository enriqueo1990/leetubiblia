import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BookIcon, HeartIcon, PeopleIcon, RowChevron, PlusIcon } from '../components/icons.jsx'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import RetryError from '../components/RetryError.jsx'
import InlineError from '../components/InlineError.jsx'
import HeaderAction from '../components/HeaderAction.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { initials } from '../lib/avatarMath.js'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { codeFromText } from '../lib/inviteCode.js'
import { getMyGroups, getGroupsNews, createGroup, joinGroupByCode, setGroupMeeting } from '../lib/db.js'
import MeetingPicker from '../components/MeetingPicker.jsx'
import { SkeletonCards } from '../components/Skeleton.jsx'
import { readCache, writeCache, cacheEpoch } from '../lib/memCache.js'
import { inputStyle } from '../components/formStyles.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import MyNameField from '../components/MyNameField.jsx'
import { motionMs, useContentIn } from '../lib/motion.js'

// Grupos (documento maestro §5.6, README pantalla 6).

// El nombre ya no se pide en el onboarding de quien lee solo: se pide acá, al
// crear o unirse a un grupo, que es donde los demás lo van a ver (MyNameField).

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

function CreateGroupSheet({ onClose, onCreated, online = true }) {
  const { t } = usePreferences()
  const { needsName, myName, setMyName, nameOk, saveName } = useMyName()
  const [name, setName] = useState('')
  const [meeting, setMeeting] = useState(null)
  const [customMeeting, setCustomMeeting] = useState(false)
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
      const g = await createGroup(name.trim())
      // La frecuencia va aparte (migración 0042): si falla, el grupo ya está
      // creado y el administrador la puede elegir después desde el grupo.
      if (meeting) await setGroupMeeting(g.id, meeting).catch(() => {})
      close(() => onCreated(g))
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
      <MeetingPicker
        className="mt-5"
        value={meeting}
        onChange={setMeeting}
        custom={customMeeting}
        setCustom={setCustomMeeting}
      />
      <p className="mt-3 text-label text-ink-soft">
        {t('grupos.createHelp')}
      </p>
      {error && <p className="mt-3 text-label text-danger" role="alert">{error}</p>}
    </Sheet>
  )
}

function JoinGroupSheet({ onClose, onJoined, online = true }) {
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
      const g = await joinGroupByCode(c)
      if (!g) {
        setError(t('grupos.notFoundHelp'))
        setBusy(false)
        return
      }
      close(() => onJoined(g))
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

// Lo que pasó en el grupo, en una o dos líneas: la lectura de hoy y lo más nuevo
// de la semana en oración. Sin novedades no ocupa lugar (no se dice «nadie leyó»).
function GroupNews({ news, showReading }) {
  const { t } = usePreferences()
  const lines = []
  if (showReading && news?.othersRead > 0) {
    lines.push({
      key: 'read',
      icon: <BookIcon size={16} />,
      text: news.iRead
        ? t('groupDetail.youAndOthersRead', { count: news.othersRead })
        : `${news.othersRead} ${t('groupDetail.readTodaySuffix', { count: news.othersRead })}`,
    })
  }
  const prayer = [
    news?.prayers > 0 && t('grupos.newPrayers', { count: news.prayers }),
    news?.testimonies > 0 && t('grupos.newTestimonies', { count: news.testimonies }),
  ].filter(Boolean)
  if (prayer.length) {
    // Cada dato entero: si no entran en la línea, baja el segundo completo.
    const text = (
      <span>
        {prayer.map((p, i) => (
          <Fragment key={p}>
            {i > 0 && ' '}
            <span className="inline-block">{p}{i < prayer.length - 1 && ' ·'}</span>
          </Fragment>
        ))}
      </span>
    )
    lines.push({ key: 'prayer', icon: <HeartIcon size={16} />, text })
  }
  if (!lines.length) return null
  return (
    <div className="mt-3 space-y-1.5 border-t border-hairline pt-3">
      {lines.map((l) => (
        <p key={l.key} className="flex items-center gap-2 text-meta text-ink">
          <span className="shrink-0 text-accent-ink" aria-hidden="true">{l.icon}</span>
          {l.text}
        </p>
      ))}
    </div>
  )
}

export default function Grupos() {
  const { user, profile } = useAuth()
  const iShare = !!profile?.share_reading
  const { t } = usePreferences()
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnlineStatus()
  // Copia de esta sesión (memCache): la lista aparece al instante y load() la
  // refresca. Crear, unirse o salir de un grupo la invalida en db.js.
  const [groups, setGroups] = useState(() => (user ? readCache(`grupos:${user.id}`) ?? null : null))
  const [news, setNews] = useState(() => (user ? readCache(`grupos:news:${user.id}`) ?? null : null))
  // La lista aparece en lugar del esqueleto; si venía de la caché, quieta.
  const groupsIn = useContentIn(groups !== null)
  const [error, setError] = useState(false)
  // Quien llegó desde /lideres aterriza con la hoja de crear grupo abierta
  // (components/LeaderIntentRedirect.jsx). La marca se borra del historial para que
  // recargar o volver atrás no la reabra.
  const openCreate = location.state?.createGroup === true
  const [sheet, setSheet] = useState(openCreate ? 'create' : null) // 'menu' | 'create' | 'join' | null
  useEffect(() => {
    if (openCreate) navigate(location.pathname, { replace: true, state: null })
  }, [openCreate, navigate, location.pathname])

  const load = useCallback(async () => {
    if (!user) return
    setError(false)
    const since = cacheEpoch() // ver memCache.js: una respuesta vieja no se guarda
    try {
      const gs = await getMyGroups(user.id)
      writeCache(`grupos:${user.id}`, gs, since)
      const pending = getGroupsNews(user.id, gs.map((g) => g.id), { withReading: iShare })
        .then((n) => {
          setNews(n)
          writeCache(`grupos:news:${user.id}`, n, since)
        })
        .catch(() => {})
      // Un instante de espera para que lista y novedades lleguen juntas y las
      // tarjetas no crezcan bajo el dedo; si tardan, la lista no las espera.
      await Promise.race([pending, new Promise((done) => setTimeout(done, 400))])
      setGroups(gs)
    } catch {
      setError(true)
    }
  }, [user, iShare])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="pt-2">
      {/* Acción primaria en el header, como en Oración: el contenido empieza bajo el título. */}
      <div className="flex items-center justify-between">
        <h1 className="text-screen font-bold tracking-tight text-ink">{t('nav.grupos')}</h1>
        <HeaderAction label={t('grupos.addGroup')} onClick={() => setSheet('menu')} disabled={!online} />
      </div>

      {/* Sin red pero con copia: datos + el aviso sin conexión del Layout. */}
      {error && (online || groups === null) && <RetryError message={t('grupos.loadError')} onRetry={load} />}
      {groups === null && !error && (
        <div className="mt-5"><SkeletonCards count={3} /></div>
      )}

      {groups?.length === 0 && !error && (
        <EmptyState
          icon={<PeopleIcon size={32} />}
          text={t('grupos.empty')}
        >
          <button
            type="button"
            onClick={() => setSheet('create')}
            disabled={!online}
            className="btn btn-primary flex items-center justify-center gap-1.5"
          >
            <PlusIcon size={18} /> {t('grupos.createTitle')}
          </button>
          <button type="button" onClick={() => setSheet('join')} disabled={!online} className="btn btn-secondary">
            {t('grupos.joinTitle')}
          </button>
        </EmptyState>
      )}

      <ul className={`mt-5 space-y-3 ${groupsIn}`}>
        {groups?.map((g) => (
          <li key={g.id}>
            <Link
              to={`/grupos/${g.id}`}
              state={{ from: { to: '/grupos', label: t('nav.grupos') } }}
              className="card block p-4"
            >
              <div className="flex items-center gap-3">
                <div
                  className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full text-body font-semibold bg-accent-tint text-accent-ink"
                  aria-hidden="true"
                >
                  {initials(g.name)}
                </div>
                <div className="min-w-0 flex-1">
                  {/* El nombre distingue un grupo de otro: hasta dos renglones, sin cortarlo. */}
                  <p className="line-clamp-2 break-words text-row font-medium leading-[1.3] text-ink">{g.name}</p>
                  <p className="mt-0.5 text-meta text-ink-soft">
                    {t('grupos.members', { count: g.member_count })}
                    {g.role === 'owner' && ` · ${t('grupos.admin')}`}
                  </p>
                </div>
                <RowChevron />
              </div>
              <GroupNews news={news?.[g.id]} showReading={iShare} />
            </Link>
          </li>
        ))}
      </ul>

      {/* Chooser: el + del header ofrece las dos entradas, igual que el empty state. */}
      {sheet === 'menu' && (
        <Sheet title={t('grupos.addGroup')} onCancel={() => setSheet(null)}>
          <div className="space-y-3 pb-2">
            <button
              type="button"
              onClick={() => setSheet('create')}
              disabled={!online}
              className="btn btn-primary flex items-center justify-center gap-1.5"
            >
              <PlusIcon size={18} /> {t('grupos.createTitle')}
            </button>
            <button type="button" onClick={() => setSheet('join')} disabled={!online} className="btn btn-secondary">
              {t('grupos.joinTitle')}
            </button>
          </div>
        </Sheet>
      )}
      {sheet === 'create' && (
        <CreateGroupSheet
          online={online}
          onClose={() => setSheet(null)}
          onCreated={(g) => {
            setSheet(null)
            navigate(`/grupos/${g.id}`, { state: { from: { to: '/grupos', label: t('nav.grupos') } } })
          }}
        />
      )}
      {sheet === 'join' && (
        <JoinGroupSheet
          online={online}
          onClose={() => setSheet(null)}
          onJoined={(g) => {
            setSheet(null)
            navigate(`/grupos/${g.id}`, { state: { from: { to: '/grupos', label: t('nav.grupos') } } })
          }}
        />
      )}
    </div>
  )
}
