import { useState } from 'react'
import Sheet, { useSheetCloseRef } from './Sheet.jsx'
import InlineError from './InlineError.jsx'
import RoomRow from './RoomRow.jsx'
import { ROWS } from './rowStyles.js'
import { usePreferences } from '../lib/preferences.jsx'
import { fmtPlanEnd } from '../lib/planEnd.js'

// «¿Cómo querés seguir?»: los dos caminos cuando quedaron días sin marcar, cada uno con la
// fecha en que termina el plan. Correr la fecha dejaba el final más lejos sin decirlo.
//   r          lo que devuelve useReading
//   onCatchUp  ponerse al día: lleva a los días que faltan, en el plan
export default function CatchUpSheet({ r, onCatchUp, onClose }) {
  const { t, locale } = usePreferences()
  const [closeRef, close, isClosing] = useSheetCloseRef()
  const [moving, setMoving] = useState(false)
  const pace = r.catchUp

  async function move() {
    if (moving || isClosing()) return
    setMoving(true)
    // Guardado, el plan se vuelve a cargar: la hoja se va en el acto.
    if (await r.reprogramar()) {
      onClose()
      // La lectura que sigue es otra: a la vista.
      requestAnimationFrame(() => window.scrollTo(0, 0))
      return
    }
    setMoving(false)
  }

  return (
    <Sheet title={t('catchUp.title')} onCancel={onClose} closeRef={closeRef} locked={moving}>
      <p className="text-body leading-snug text-ink-soft">{t('hoy.behind', { count: r.behind })}.</p>
      <div className={`${ROWS} mt-2`}>
        <RoomRow
          title={t('catchUp.catch')}
          sub={
            pace
              ? `${t('planes.ends', { date: fmtPlanEnd(r.calendarEnd, locale) })} ${t('catchUp.pace', {
                  extra: t('catchUp.extra', { count: pace.extra }),
                  days: t('catchUp.days', { count: pace.days }),
                })}`
              : t('catchUp.pick')
          }
          disabled={moving}
          onClick={() => close(onCatchUp)}
        />
        <RoomRow
          title={moving ? t('hoy.reprogramando') : t('catchUp.move')}
          sub={`${t('planes.ends', { date: fmtPlanEnd(r.endsOn, locale) })} ${t('catchUp.moveHelp', { count: r.behind })}`}
          disabled={moving}
          onClick={move}
        />
      </div>
      {r.reprogramarError && <InlineError message={t('hoy.reprogramarError')} className="mt-3" />}
    </Sheet>
  )
}
