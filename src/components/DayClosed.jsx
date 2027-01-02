import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePreferences } from '../lib/preferences.jsx'
import { titleEm } from '../lib/titleWidth.js'
import { addDaysISO, todayLocalISO, weekdayMonFirst } from '../lib/dateMath.js'
import { useAuth } from '../lib/auth.jsx'
import { lastPending } from '../lib/pendingToday.js'
import { CheckIcon, PencilIcon, RowChevron } from './icons.jsx'
import { inputStyle } from './formStyles.js'
import InlineError from './InlineError.jsx'

// El cierre del día en Hoy: la misma tapa, más baja, dice qué leíste y qué te espera
// mañana. Primero una sola pregunta (la nota); después, lo que quede por leer hoy (o
// «Hasta mañana») y tu semana. Lo demás queda guardado en «Quiero seguir un rato». Compartido entre el plan propio y el del grupo.

const Tick = ({ size, draw, style }) => (
  <span
    aria-hidden="true"
    className={`flex shrink-0 items-center justify-center rounded-full bg-accent-action ${draw ? 'pop-in' : ''}`}
    style={{ width: size, height: size, ...style }}
  >
    <CheckIcon size={Math.round(size * 0.58)} stroke="var(--on-accent)" strokeWidth={3} draw={draw} />
  </span>
)

// Cuánto espera el saludo a saber si queda algo por leer.
const SLOW_MS = 2500

// El ancho que manda en «Hasta mañana, Ana»: las dos últimas palabras si entran juntas
// bien grandes; con un nombre largo, la palabra más ancha.
function byeEm(text) {
  const words = text.split(' ')
  const pair = titleEm(words.slice(-2).join(' '))
  return pair <= 7 ? pair : Math.max(...words.map((w) => titleEm(w)))
}

// Lo que va sobre la tapa. `asking`: todavía falta la pregunta de la nota. `pending`:
// cuántas lecturas quedan para hoy; con alguna, todavía no es «Hasta mañana». null: no se
// sabe aún, y el saludo espera en su lugar para no decir una cosa y después otra.
// `headingRef`: recibe el foco al cerrar. `names`: nombra las piezas mientras viajan.
export function ClosedCover({ asking, pending = 0, passage, tomorrow, name, label, onUndo, headingRef, names = false, draw = false }) {
  const { t } = usePreferences()
  const { user } = useAuth()
  // Si tarda demasiado, «¡Listo!», que es cierto siempre; y ya no cambia en esta visita.
  const waiting = pending === null && !asking
  const [waited] = useState(pending === null)
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const id = setTimeout(() => setLate(true), SLOW_MS)
    return () => clearTimeout(id)
  }, [waiting])
  const hold = waiting && !late
  const more = late || (pending ?? lastPending(user?.id)) > 0
  const vt = (n) => (names ? { viewTransitionName: n } : undefined)
  const undo = (
    <button type="button" onClick={onUndo} className="inline-flex min-h-11 shrink-0 items-center text-body font-semibold text-ink underline decoration-1 underline-offset-4">
      {t('common.undo')}
    </button>
  )
  if (asking) {
    return (
      <div className="flex items-start gap-3.5 pt-1">
        <Tick size={36} draw={draw} style={vt('today-check')} />
        <div className="min-w-0 flex-1">
          <h2 ref={headingRef} tabIndex={-1} className="outline-none">
            <span className="block text-callout text-ink-soft">{label}</span>
            <span
              className={`mt-0.5 block w-fit font-bold leading-[1.1] tracking-[-0.02em] text-ink [overflow-wrap:anywhere] ${passage.length > 24 ? 'text-[1.5rem]' : 'text-[clamp(1.75rem,9vw,2.25rem)]'}`}
              style={vt('today-title')}
            >
              {passage}
            </span>
          </h2>
          {tomorrow && <p className="mt-2 text-callout leading-snug text-ink">{t('hoy.close.tomorrow', { passage: tomorrow })}</p>}
          <div>{undo}</div>
        </div>
      </div>
    )
  }
  const key = more ? 'hoy.close.done' : 'hoy.close.bye'
  const bye = name ? t(`${key}Name`, { name }) : t(key)
  return (
    <>
      <div className="flex items-center gap-2.5">
        <Tick size={28} draw={draw} style={vt('today-check')} />
        <p className="min-w-0 flex-1 text-callout font-semibold leading-snug text-ink">
          {label} <span style={vt('today-title')}>{passage}</span>
        </p>
        {undo}
      </div>
      <h2
        key={hold ? 'espera' : 'saludo'}
        ref={headingRef}
        tabIndex={-1}
        className={`text-bye mt-3 text-ink outline-none ${hold ? 'invisible' : waited ? 'content-in' : ''}`}
        style={{ '--hero-em': byeEm(bye) }}
      >
        {bye}
      </h2>
      {tomorrow && (
        <p className={`mt-3.5 text-[1.1875rem] leading-snug text-ink ${hold ? 'invisible' : waited ? 'content-in' : ''}`}>
          {t(more ? 'hoy.close.tomorrow' : 'hoy.close.awaits', { passage: tomorrow })}
        </p>
      )}
    </>
  )
}

// Lo escrito y no guardado, mientras la app esté abierta: cambiar de pestaña no lo pierde.
const drafts = new Map()

// Una sola pregunta, sin hoja: se contesta acá o se deja para otro día.
// `autoFocus`: se llegó tocando «Escribir una nota» (al marcar no se abre el teclado solo).
export function NoteQuestion({ draftKey, offline, autoFocus = false, onSave, onSkip }) {
  const { t } = usePreferences()
  const id = useId()
  const [body, setBody] = useState(() => drafts.get(draftKey) ?? '')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function save() {
    if (!body.trim() || saving) return
    setSaving(true)
    setFailed(false)
    try {
      await onSave(body)
      drafts.delete(draftKey)
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <section>
      <label htmlFor={id} className="day-title leading-tight">{t('hoy.note.question')}</label>
      <textarea
        id={id}
        autoFocus={autoFocus}
        value={body}
        onChange={(e) => {
          setBody(e.target.value)
          drafts.set(draftKey, e.target.value)
        }}
        maxLength={1000}
        rows={4}
        aria-describedby={`${id}-who`}
        placeholder={t('hoy.note.placeholder')}
        className="mt-3 w-full resize-none rounded-input px-4 py-3.5 text-row leading-snug outline-none"
        style={inputStyle}
      />
      <p id={`${id}-who`} className="mt-1 text-meta text-ink-soft">
        {t(offline ? 'hoy.note.offline' : 'hoy.note.private')}
      </p>
      {failed && <InlineError message={t('common.saveError')} className="mt-2" />}
      <button type="button" onClick={save} disabled={!body.trim() || saving} aria-busy={saving} className="btn btn-primary mt-4">
        {saving ? t('common.saving') : t('hoy.note.save')}
      </button>
      <button type="button" onClick={onSkip} className="text-action mt-1 text-accent-ink">
        {t('hoy.note.skip')}
      </button>
    </section>
  )
}

// La nota del día ya cerrado: la que escribiste, o un enlace para escribirla (la pregunta
// ya se hizo una vez: no se repite).
// note: undefined mientras no se sabe (no se ofrece nada todavía).
export function NoteSpot({ note, canWrite, onOpen, onWrite }) {
  const { t } = usePreferences()
  if (note) {
    return (
      <button type="button" onClick={onOpen} className="mb-9 block w-full text-left">
        <span className="flex items-center justify-between gap-3 text-callout font-semibold text-ink-soft">
          {t('hoy.note.mine')}
          <RowChevron />
        </span>
        <span className="mt-1.5 line-clamp-5 whitespace-pre-line text-[1.25rem] font-medium leading-[1.4] text-ink">{note.body}</span>
        {note.pending && <span className="mt-1 block text-meta text-ink-soft">{t('hoy.note.pending')}</span>}
      </button>
    )
  }
  if (!canWrite || note === undefined) return null
  return (
    <button
      type="button"
      onClick={onWrite}
      className="-mt-5 mb-6 flex min-h-11 w-fit items-center gap-2 text-callout font-semibold text-accent-ink"
    >
      <PencilIcon size={18} />
      {t('hoy.note.write')}
    </button>
  )
}

// Lo que el día deja: tu semana y el total. Solo lo que hubo; abre Progreso.
// `fresh`: se acaba de marcar, y el ✓ de hoy se pone a la vista.
export function WeekSoFar({ readDates, total, fresh = false }) {
  const { t } = usePreferences()
  const today = todayLocalISO()
  const monday = addDaysISO(today, -weekdayMonFirst(today))
  const letters = t('progreso.weekdays').split(',')
  const days = letters.map((_, i) => addDaysISO(monday, i))
  const read = days.filter((iso) => readDates.has(iso)).length
  return (
    <Link to="/progreso" className="block">
      <span className="flex flex-wrap items-center justify-between gap-x-3">
        <span className="day-title whitespace-nowrap">{t('progreso.thisWeek')}</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap text-body text-ink-soft">
          {total} {t('progreso.daysWithBible', { count: total })}
          <RowChevron />
        </span>
      </span>
      <span className="sr-only">{t('progreso.weekSummary', { read, count: read })}</span>
      <span aria-hidden="true" className="mt-3 grid max-w-[380px] grid-cols-7 gap-1.5">
        {days.map((iso, i) => {
          const done = readDates.has(iso)
          const now = fresh && iso === today
          return (
            <span
              key={iso}
              className={`flex aspect-square w-full max-w-[44px] items-center justify-center rounded-full text-meta font-semibold ${
                done ? 'bg-accent-action text-on-accent' : 'text-ink-soft'
              } ${now ? 'pop-in pop-later check-draw-now' : ''}`}
            >
              {done ? <CheckIcon size={17} stroke="var(--on-accent)" strokeWidth={3} draw={now} /> : letters[i]}
            </span>
          )
        })}
      </span>
    </Link>
  )
}

// «Quiero seguir un rato»: lo que no hace falta para cerrar el día. Abierto una vez,
// queda abierto por hoy (al volver de una de esas lecturas no hay que buscarlo).
const openKey = (userId) => `ltb.keepGoing.${userId}`
export function KeepGoing({ userId, children }) {
  const { t } = usePreferences()
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(openKey(userId)) === todayLocalISO()
    } catch {
      return false
    }
  })
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          try {
            sessionStorage.setItem(openKey(userId), todayLocalISO())
          } catch {
            /* se vuelve a cerrar al salir de Hoy */
          }
        }}
        className="mt-6 flex min-h-[64px] w-full items-center gap-3 border-y border-hairline py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-row font-semibold leading-[1.3] text-ink">{t('hoy.more.open')}</span>
          <span className="mt-0.5 block text-body leading-snug text-ink-soft">{t('hoy.more.openHelp')}</span>
        </span>
        <span aria-hidden="true" className="rotate-90"><RowChevron /></span>
      </button>
    )
  }
  return (
    <section className="unfold mt-5" aria-labelledby="seguir">
      <h2 id="seguir" className="day-title min-h-11">{t('hoy.more.title')}</h2>
      {children}
    </section>
  )
}
