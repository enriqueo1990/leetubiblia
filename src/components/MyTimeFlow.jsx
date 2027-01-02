import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../lib/auth.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import { addIntercession, getPrayerDeck, recordPrayed } from '../lib/db.js'
import { myTimeSteps } from '../lib/myTime.js'
import { markPrayedToday } from '../lib/prayedToday.js'
import { leaveGhost, motionMs } from '../lib/motion.js'
import { HelpBody } from './ReadingHelp.jsx'
import PassageList from './PassageList.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import { inputStyle } from './formStyles.js'
import useDialogFocus from '../hooks/useDialogFocus.js'
import useBackClose from '../hooks/useBackClose.js'

// "Mi tiempo": el recorrido guiado y opcional del tiempo diario, a pantalla
// completa y sin apuro. Prepararse → leer en tu Biblia (la app muestra los
// pasajes y espera) → una línea → orar por un pedido → cierre. La nota y la
// oración son opcionales (Ajustes) y cada paso se puede saltar. Leer se marca al
// tocar "Marcar como leído": si cerrás después, la lectura igual quedó.
// Se puede volver al paso anterior sin perder nada: volver no desmarca la lectura
// ni borra lo escrito, y cerrar con una nota sin guardar pregunta antes.
export default function MyTimeFlow({
  refs,
  doneToday,
  onMarkRead,
  prayedToday = false,
  note,
  noteEditable,
  help, // la ayuda del día, en los planes que la tienen
  onSaveNote,
  prefs,
  reflectionsEnabled,
  daysRead,
  onPhoto,
  onClose,
}) {
  const { user } = useAuth()
  const { t, locale, bibleProvider } = usePreferences()
  // Una nota de un día pasado no se reescribe: ese paso no aplica.
  // Lo hecho se fija al abrir: marcar o anotar durante el recorrido no quita pasos.
  const [alreadyDone] = useState(() => (doneToday ? { read: true, note: Boolean(note), prayer: prayedToday } : {}))
  const steps = myTimeSteps({ ...prefs, reflectionsEnabled: reflectionsEnabled && (!note || noteEditable), done: alreadyDone })
  const [i, setI] = useState(0)
  const step = steps[i]
  const [dir, setDir] = useState(0) // hacia dónde se fue: el paso nuevo entra desde ese lado
  const next = () => {
    setDir(1)
    setI((n) => Math.min(n + 1, steps.length - 1))
  }
  const back = () => {
    setError(false)
    setDir(-1)
    setI((n) => Math.max(n - 1, 0))
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [body, setBody] = useState(note?.body ?? '')
  const [savedBody, setSavedBody] = useState(note?.body ?? '') // lo último guardado
  const [askDiscard, setAskDiscard] = useState(null) // 'close' | 'skip': qué se quiso hacer
  const [noted, setNoted] = useState(false)
  const [deck, setDeck] = useState(null) // pedidos para orar (los propios primero)
  const [pi, setPi] = useState(0)
  const [prayedFor, setPrayedFor] = useState(null)
  const [time] = useState(() => new Date().toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }))
  const panelRef = useRef(null)
  useDialogFocus(panelRef)
  // Lo cierra su dueño, de golpe: la copia que se desvanece deja ver Hoy sin un salto.
  useLayoutEffect(() => {
    const node = panelRef.current
    return () => leaveGhost(node, { out: 'flow-out', still: ['flow-in', 'page-from-right', 'page-from-left'], ms: motionMs('base') })
  }, [])
  // Cada paso lleva el foco a su título (tabIndex -1), así el lector de pantalla
  // anuncia el paso nuevo, también al volver. Al abrir no: lo anuncia el diálogo.
  // Mientras se buscan los pedidos no hay título: el foco espera en el panel (el
  // botón que lo tenía ya no está) y pasa al título cuando aparece.
  const focusKey = step === 'pray' && !deck?.length ? 'pray:loading' : step
  const focused = useRef(focusKey)
  useEffect(() => {
    if (focused.current === focusKey) return
    focused.current = focusKey
    const panel = panelRef.current
    if (!panel) return
    panel.scrollTop = 0
    const h = panel.querySelector('[data-step-title]')
    if (h) h.tabIndex = -1
    ;(h ?? panel).focus({ preventScroll: true })
  }, [focusKey])

  // Con algo escrito sin guardar se pregunta antes de cerrar o de saltear la nota
  // («Hoy no»): lo escrito nunca se pierde sin querer.
  const dirty = body.trim() !== savedBody.trim()
  const requestClose = () => (dirty ? setAskDiscard('close') : onClose())
  const skipNote = () => (dirty ? setAskDiscard('skip') : next())
  const discard = () => {
    if (askDiscard === 'close') return onClose()
    setAskDiscard(null)
    setBody(savedBody)
    next()
  }

  // La pantalla de abajo no se desliza mientras dura el recorrido.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  // Escape es «Cerrar». Con la pregunta abierta no llega hasta acá: ConfirmDialog
  // lo consume y cierra solo la pregunta.
  const requestCloseRef = useRef(requestClose)
  useEffect(() => {
    requestCloseRef.current = requestClose
  })
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && requestCloseRef.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // El «atrás» de Android vuelve un paso, como «‹ Atrás»; en el primero y en el
  // cierre, donde no hay adónde volver, cierra.
  useBackClose(() => {
    if (i === 0 || step === 'done') requestClose()
    else if (!busy) back()
  })

  // Los pedidos se traen al llegar a orar. Sin pedidos (o sin red), el paso se
  // salta solo: el recorrido nunca se traba.
  useEffect(() => {
    if (step !== 'pray' || deck != null || !user) return
    let on = true
    getPrayerDeck(user.id)
      .then((d) => {
        if (!on) return
        const ordered = [...d.filter((p) => p.mine), ...d.filter((p) => !p.mine)]
        setDeck(ordered)
        if (!ordered.length) next()
      })
      .catch(() => {
        if (on) next()
      })
    return () => {
      on = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, deck, user])

  async function run(fn) {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      await fn()
      next()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  const read = () => run(async () => {
    if (!doneToday) await onMarkRead()
  })
  const saveNote = () => run(async () => {
    // Volver y seguir sin tocar la nota no la guarda de nuevo.
    if (body.trim() !== savedBody.trim()) {
      await onSaveNote(body.trim())
      setSavedBody(body)
      setAskDiscard(null) // ya no hay nada que descartar
    }
    setNoted(true)
  })
  const prayer = deck?.[pi] ?? null
  const amen = () => run(async () => {
    const noted = recordPrayed(user.id, prayer.id)
    await (prayer.mine ? noted : Promise.all([addIntercession(prayer.id, user.id), noted.catch(() => {})]))
    markPrayedToday(user.id, prayer.title)
    setPrayedFor(prayer.title)
  })

  const btn = (label, onClick, disabled = false) => (
    <button type="button" onClick={onClick} disabled={disabled || busy} className="btn btn-primary" style={{ opacity: disabled || busy ? 0.6 : 1 }}>
      {label}
    </button>
  )
  const link = (label, onClick) => (
    <button type="button" onClick={onClick} disabled={busy} className="text-action text-ink-soft">
      {label}
    </button>
  )
  const title = (text, size = 'text-[2.375rem] leading-[1.1] tracking-[-0.028em]') => (
    <h2 data-step-title className={`mt-3.5 break-words font-bold text-ink outline-none ${size}`}>
      {text}
    </h2>
  )
  const kicker = (text) => (
    <p className="text-callout font-semibold text-accent-ink">
      {text}
    </p>
  )

  let content = null
  let foot = null
  if (step === 'prepare') {
    content = (
      <>
        {kicker(t('myTime.kickerTime', { time }))}
        {title(t('myTime.prepare.title'))}
        <p className="mt-3.5 text-row leading-relaxed text-ink-soft">{t('myTime.prepare.text')}</p>
        <div className="breathe mx-auto mt-10" aria-hidden="true" />
      </>
    )
    foot = btn(t('myTime.prepare.cta'), next)
  } else if (step === 'read') {
    content = (
      <>
        {kicker(t('myTime.read.kicker'))}
        {title(t('myTime.read.title'))}
        <div className="mt-5">
          <PassageList refs={refs} locale={locale} provider={bibleProvider} externalHint={t('hoy.externalBibleHint')} />
        </div>
        {help && <HelpBody help={help} className="mt-6" />}
        <p className="mt-5 text-callout leading-relaxed text-ink-soft">{t('myTime.read.text')}</p>
      </>
    )
    foot = btn(doneToday ? t('myTime.read.ctaDone') : t('hoy.markRead'), read)
  } else if (step === 'note') {
    content = (
      <>
        {kicker(t(help ? 'help.think' : 'myTime.note.kicker'))}
        {help ? title(help.think, 'text-[1.625rem] leading-snug tracking-[-0.02em]') : title(t('myTime.note.title'))}
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          autoFocus
          placeholder={t('myTime.note.placeholder')}
          aria-label={help?.think ?? t('myTime.note.title')}
          className="mt-6 w-full resize-none rounded-card p-4 text-[1.125rem] leading-relaxed text-ink outline-none"
          style={inputStyle}
        />
      </>
    )
    foot = (
      <>
        {btn(t('myTime.note.cta'), saveNote, !body.trim())}
        {link(t('myTime.note.skip'), skipNote)}
      </>
    )
  } else if (step === 'pray') {
    content = prayer ? (
      <>
        {kicker(t('myTime.pray.kicker'))}
        {title(prayer.title)}
        <p className="mt-2 text-row text-ink-soft">{prayer.mine ? t('myTime.pray.mine') : prayer.group?.name ?? t('myTime.pray.group')}</p>
        <p className="mt-6 text-row leading-relaxed text-ink-soft">{t('myTime.pray.text')}</p>
      </>
    ) : (
      <p className="text-center text-body text-ink-soft">{t('common.loading')}</p>
    )
    // Orar es opcional como todo el recorrido: "Hoy no" siempre está; "Otro
    // pedido" cuando hay más de uno.
    foot = prayer && (
      <>
        {btn(t('myTime.pray.cta'), amen)}
        <div className="flex">
          {deck.length > 1 && link(t('myTime.pray.other'), () => setPi((n) => (n + 1) % deck.length))}
          {link(t('myTime.pray.skip'), next)}
        </div>
      </>
    )
  } else {
    const summary = [
      t('myTime.done.read'),
      noted && t('myTime.done.noted'),
      prayedFor && t('myTime.done.prayed', { title: prayedFor }),
      t('myTime.done.bye'),
    ]
      .filter(Boolean)
      .join(' ')
    content = (
      <div className="text-center">
        {kicker(t('myTime.done.kicker'))}
        <p className="mt-5 text-[6rem] font-bold tracking-[-0.04em] leading-none tabular-nums text-accent-ink">
          {daysRead}
        </p>
        {title(t('myTime.done.days', { count: daysRead }))}
        <p className="mx-auto mt-3.5 max-w-[30ch] text-callout leading-relaxed text-ink-soft">{summary}</p>
      </div>
    )
    foot = (
      <>
        {btn(t('myTime.done.cta'), onClose)}
        <button
          type="button"
          onClick={onPhoto}
          className="text-action text-accent-ink"
        >
          {t('photo.cta')}
        </button>
      </>
    )
  }

  // Va al body (como Sheet): dentro de Hoy quedaría atrapado en su contexto de
  // apilamiento, debajo de la barra lateral y de las pestañas.
  return createPortal(
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t('myTime.title')}
      className="flow-in fixed inset-0 z-50 isolate flex flex-col overflow-y-auto outline-none bg-app"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex w-full max-w-content flex-1 flex-col px-6 pb-6 pt-4">
        {/* Tres lugares fijos: volver, el avance y cerrar. El que no aplica guarda
            su ancho sin verse, así nada se corre de un paso a otro. */}
        <div className="grid min-h-11 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2">
          {i > 0 && step !== 'done' ? (
            <button
              type="button"
              onClick={back}
              disabled={busy}
              className="-ml-1 min-h-11 justify-self-start whitespace-nowrap px-1 text-body font-medium text-ink-soft"
            >
              <span aria-hidden="true">‹ </span>
              {t('common.previous')}
            </button>
          ) : (
            <span aria-hidden="true" className="invisible -ml-1 whitespace-nowrap px-1 text-body font-medium">
              ‹ {t('common.previous')}
            </span>
          )}
          <span className="flex min-w-0 gap-1.5" role="img" aria-label={t('myTime.progress', { n: i + 1, total: steps.length })}>
            {steps.slice(0, -1).map((s, k) => (
              <i key={s} className="block h-1 w-5 min-w-0 rounded-full" style={{ backgroundColor: k <= i ? 'var(--accent)' : 'var(--hairline)' }} />
            ))}
          </span>
          {step !== 'done' ? (
            <button type="button" onClick={requestClose} className="-mr-1 min-h-11 justify-self-end whitespace-nowrap px-1 text-body font-medium text-ink-soft">
              {t('common.close')}
            </button>
          ) : (
            <span aria-hidden="true" className="invisible -mr-1 justify-self-end whitespace-nowrap px-1 text-body font-medium">
              {t('common.close')}
            </span>
          )}
        </div>
        <div key={step} className={`${dir > 0 ? 'page-from-right' : dir < 0 ? 'page-from-left' : ''} flex flex-1 flex-col justify-center py-8`}>
          {content}
        </div>
        {error && (
          <p className="pb-2 text-center text-label text-danger" role="alert">
            {t('common.saveError')}
          </p>
        )}
        <div className="space-y-1.5">{foot}</div>
      </div>
      {askDiscard && (
        <ConfirmDialog
          title={t('sheet.discardTitle')}
          message={t('sheet.discardMessage')}
          confirmLabel={t('sheet.discard')}
          cancelLabel={t('sheet.keepEditing')}
          danger
          onConfirm={discard}
          onCancel={() => setAskDiscard(null)}
        />
      )}
    </div>,
    document.body,
  )
}
