import { useEffect, useState, useSyncExternalStore } from 'react'
import { usePreferences } from '../lib/preferences.jsx'
import { motionMs } from '../lib/motion.js'
import { clearNotice, onNotice, readNotice, showNotice } from '../lib/notice.js'

const SHOWN_MS = 9000

// El aviso de notice.js. Con «Deshacer» se queda mientras el foco o el mouse está encima.
export default function Notice() {
  const notice = useSyncExternalStore(onNotice, readNotice)
  useEffect(() => () => clearNotice(), [])
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-8 lg:pl-[266px]"
    >
      {notice && <Pill key={notice.id} notice={notice} />}
    </div>
  )
}

function Pill({ notice }) {
  const { t } = usePreferences()
  const [held, setHeld] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (held || busy || leaving) return
    const id = setTimeout(() => setLeaving(true), SHOWN_MS)
    return () => clearTimeout(id)
  }, [held, busy, leaving])
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => clearNotice(notice.id), motionMs('exit'))
    return () => clearTimeout(id)
  }, [leaving, notice.id])

  async function undo() {
    if (busy) return
    setBusy(true)
    const ok = await notice.undo()
    if (ok) setLeaving(true)
    else if (readNotice()?.id === notice.id) showNotice(t('common.saveError'))
  }

  return (
    <div
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={`pointer-events-auto flex max-w-[460px] items-center gap-1 rounded-[24px] bg-surface pl-5 ${notice.undo ? 'pr-2' : 'pr-5'} ${leaving ? 'fade-out' : 'moment-in-now'}`}
      style={{ boxShadow: 'var(--shadow-overlay)' }}
    >
      <span className="min-w-0 py-2.5 text-body leading-snug text-ink">{notice.text}</span>
      {notice.undo && (
        <button type="button" onClick={undo} aria-busy={busy} className="min-h-12 shrink-0 whitespace-nowrap px-3 text-body font-semibold text-accent-ink">
          {t('common.undo')}
        </button>
      )}
    </div>
  )
}
