import { useState } from 'react'
import { usePreferences } from '../lib/preferences.jsx'
import { useAuth } from '../lib/auth.jsx'
import { sendFeedback } from '../lib/db.js'
import { DEVELOPER_NAME, MISSION_URL, feedbackContext, feedbackMailto } from '../lib/developer.js'
import { isStoreApp } from '../lib/platform.js'
import { recordFunnel } from '../lib/diag.js'
import { useDonationGoal } from '../hooks/useDonationGoal.js'
import DonateSheet from '../components/DonateSheet.jsx'
import { initials } from '../lib/avatarMath.js'
import Sheet, { useSheetCloseRef } from '../components/Sheet.jsx'
import Segmented from '../components/Segmented.jsx'
import InlineError from '../components/InlineError.jsx'
import { RowChevron, CheckIcon } from '../components/icons.jsx'
import { inputStyle } from '../components/formStyles.js'
import { APP_VERSION_LABEL as APP_VERSION } from '../lib/appVersion.js'

// Ajustes › "Quién hace la app". Una sola tarjeta: quién está detrás (con la
// misión), y debajo las tres puertas en su contexto —apoyar, sugerir, avisar un
// error— cada una abre su propia hoja. Reemplaza al desplegable "Apoyá la misión"
// que escondía la donación y no ofrecía ninguna vía de contacto.

function ActionRow({ title, subtitle, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 w-full items-center justify-between gap-4 px-4 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-callout text-ink">{title}</span>
        <span className="mt-0.5 block text-label leading-snug text-ink-soft">{subtitle}</span>
      </span>
      <RowChevron />
    </button>
  )
}

// Una hoja para las dos puertas: el segmentado permite cambiar de "Sugerencia" a
// "Error" sin cerrar. Al enviar: gracias en la misma hoja (la confirmación
// aparece donde ocurrió el toque). Si falla, error en línea + correo de respaldo.
// El gracias es la MISMA hoja con otro contenido (no una hoja nueva que se
// monta en su lugar: eso volvía a hacer entrar el panel). «Listo» la cierra con
// su salida, como la ✕.
function FeedbackSheet({ initialKind, onClose }) {
  const { t, locale } = usePreferences()
  const { user } = useAuth()
  const [kind, setKind] = useState(initialKind)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState(false)
  const [closeRef, close] = useSheetCloseRef()

  const KINDS = [
    { key: 'suggestion', label: t('dev.kindSuggestion') },
    { key: 'bug', label: t('dev.kindBug') },
  ]
  const canSend = body.trim().length > 0 && !sending
  const ctx = feedbackContext(APP_VERSION, locale)

  async function submit() {
    if (!canSend || sent) return
    setSending(true)
    setError(false)
    try {
      await sendFeedback({ userId: user?.id, kind, body, context: ctx })
      setSent(true)
    } catch {
      setError(true)
    } finally {
      setSending(false)
    }
  }

  // Lo que se ve después de enviar, en la misma hoja.
  const thanks = (
    <div className="flex flex-col items-center px-2 py-6 text-center">
      <span
        className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-accent-tint text-accent-ink"
      >
        <CheckIcon size={32} strokeWidth={2.2} />
      </span>
      <p className="mt-4 text-section font-semibold text-ink">{t('dev.sentTitle')}</p>
      <p className="mt-1.5 max-w-[32ch] text-body leading-snug text-ink-soft">{t('dev.sentBody')}</p>
    </div>
  )

  const form = (
    <>
      <Segmented label={t('dev.kindLabel')} options={KINDS} value={kind} onChange={setKind} />
      <textarea
        aria-label={kind === 'bug' ? t('dev.bug') : t('dev.suggest')}
        rows={5}
        autoFocus
        maxLength={2000}
        placeholder={kind === 'bug' ? t('dev.placeholderBug') : t('dev.placeholderSuggestion')}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="mt-3 w-full resize-none rounded-input px-4 py-3 text-callout outline-none"
        style={inputStyle}
      />
      <p className="mt-2 text-label leading-snug text-ink-soft">
        {kind === 'bug' ? t('dev.attachedBug', { version: APP_VERSION }) : t('dev.attachedSuggestion')}
      </p>
      {error && (
        <div className="mt-3">
          <InlineError message={t('dev.sendError')} className="" />
          <a
            href={feedbackMailto(
              kind === 'bug' ? t('dev.mailSubjectBug') : t('dev.mailSubjectSuggestion'),
              body,
              ctx
            )}
            className="mt-1 inline-block text-label font-medium text-accent-ink"
          >
            {t('dev.emailInstead')}
          </a>
        </div>
      )}
    </>
  )

  return (
    <Sheet
      title={kind === 'bug' ? t('dev.bug') : t('dev.suggest')}
      onCancel={onClose}
      closeRef={closeRef}
      dirty={!sent && body.trim().length > 0}
      footer={
        sent ? (
          // autoFocus: el botón Enviar, que tenía el foco, ya no está.
          <button type="button" className="btn btn-primary" onClick={() => close()} autoFocus>
            {t('dev.done')}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSend}
            aria-busy={sending}
            onClick={submit}
          >
            {sending ? t('dev.sending') : t('dev.send')}
          </button>
        )
      }
    >
      {sent ? thanks : form}
    </Sheet>
  )
}

export default function DeveloperSection() {
  const { t } = usePreferences()
  // null | 'donate' | 'suggestion' | 'bug'
  const [sheet, setSheet] = useState(null)
  const goal = useDonationGoal()
  // En la app de tienda no se piden donaciones (ver isStoreApp).
  const canDonate = !isStoreApp()

  function openDonate() {
    if (goal) recordFunnel('goal_open')
    setSheet('donate')
  }

  return (
    <>
      <div className="card divide-y divide-hairline">
        <div className="px-4 py-4">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-meta font-semibold bg-accent-tint text-accent-ink"
              aria-hidden="true"
            >
              {initials(DEVELOPER_NAME)}
            </span>
            <div className="min-w-0">
              <p className="text-callout font-medium text-ink">{DEVELOPER_NAME}</p>
              <p className="text-label text-ink-soft">{t('dev.role')}</p>
            </div>
          </div>
          <p className="mt-3 text-body leading-snug text-ink">{t('dev.intro')}</p>
          <a
            href={MISSION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-label font-medium text-accent-ink"
          >
            {t('ajustes.misionLink')} ↗
          </a>
        </div>
        {canDonate && <ActionRow title={t('dev.donate')} subtitle={t('dev.donateHelp')} onClick={openDonate} />}
        <ActionRow title={t('dev.suggest')} subtitle={t('dev.suggestHelp')} onClick={() => setSheet('suggestion')} />
        <ActionRow title={t('dev.bug')} subtitle={t('dev.bugHelp')} onClick={() => setSheet('bug')} />
      </div>

      {sheet === 'donate' && <DonateSheet goal={goal} onClose={() => setSheet(null)} />}
      {(sheet === 'suggestion' || sheet === 'bug') && (
        <FeedbackSheet key={sheet} initialKind={sheet} onClose={() => setSheet(null)} />
      )}
    </>
  )
}
