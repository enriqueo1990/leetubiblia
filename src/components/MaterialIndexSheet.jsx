import { useEffect, useRef } from 'react'
import Sheet, { useSheetCloseRef } from './Sheet.jsx'
import { usePreferences } from '../lib/preferences.jsx'
import SectionLabel from './SectionLabel.jsx'

// Índice de un material (catecismo): los bloques temáticos con sus preguntas, en el
// lenguaje de listas agrupadas de la app (mismo patrón que Ajustes: etiqueta de
// sección + card con filas divididas por hairline — el idioma de iOS Settings).
//
// Reglas del marcador secuencial: leídas y la actual son tappables (salto directo);
// las futuras se ven apagadas — se muestra el camino, pero no se saltea. La actual
// se marca solo con color acento (el color dice el estado; sin negritas ni checks).
// Abre centrado en la pregunta actual.
// `numberOf` cambia el número de la columna izquierda (p. ej. el día del mes en
// un devocional agrupado por mes); por defecto, el número propio de la entrada
// dentro de su bloque si lo trae (`label`), o su número corrido.
// `onRemove` (opcional): "Quitar del estante" al pie — sacarlo de la Biblioteca
// vive acá, junto al material, y no en la grilla de portadas.
//
// Elegir una entrada cierra la hoja con su salida y después llama a
// `onPick(n)`. «Quitar del estante» llama a `onRemove` en el mismo toque (el
// dueño abre su confirmación, que aparece mientras la hoja baja: no espera a
// que termine) y la hoja se va sola; onCancel la desmonta.
export default function MaterialIndexSheet({ content, frontier, current, numberOf = (e) => e.label ?? e.number, onPick, onClose, onRemove = null }) {
  const { t } = usePreferences()
  const [closeRef, close, isClosing] = useSheetCloseRef()
  const pick = (n) => close(() => onPick(n))
  function remove() {
    if (isClosing()) return
    onRemove()
    close()
  }
  // Las entradas vienen aplanadas y en orden: re-agrupar por bloque para los títulos.
  const blocks = []
  for (const e of content.entries) {
    const prev = blocks[blocks.length - 1]
    if (!prev || prev.title !== e.blockTitle) blocks.push({ title: e.blockTitle, items: [e] })
    else prev.items.push(e)
  }

  const currentRef = useRef(null)
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <Sheet title={t('materialReader.index')} onCancel={onClose} closeRef={closeRef}>
      {/* Sin esta línea, las entradas futuras apagadas parecen un error. */}
      {frontier < content.total && (
        <p className="mb-4 text-label leading-snug text-ink-soft">{t('materialReader.indexLockedHint')}</p>
      )}
      {Array.isArray(content.intro) && content.intro.length > 0 && (
        <div className="mb-6">
          <div className="card divide-y divide-hairline">
            <button
              ref={current === 0 ? currentRef : undefined}
              type="button"
              onClick={() => pick(0)}
              className="flex min-h-11 w-full items-baseline gap-3 px-4 py-2.5 text-left"
            >
              <span className="w-7 shrink-0" aria-hidden="true" />
              <span
                className="min-w-0 flex-1 truncate text-body text-ink"
                style={current === 0 ? { color: 'var(--accent-ink)' } : undefined}
              >
                {t('materialReader.intro')}
              </span>
            </button>
          </div>
        </div>
      )}
      {blocks.map((b) => (
        <div key={b.title ?? 'bloque'} className="mb-6">
          {b.title && (
            <SectionLabel>{b.title}</SectionLabel>
          )}
          <div className="card divide-y divide-hairline">
            {b.items.map((e) => {
              const locked = e.number > frontier
              const isCurrent = e.number === current
              return (
                <button
                  key={e.number}
                  ref={isCurrent ? currentRef : undefined}
                  type="button"
                  disabled={locked}
                  onClick={() => pick(e.number)}
                  className="flex min-h-11 w-full items-baseline gap-3 px-4 py-2.5 text-left"
                  style={{ opacity: locked ? 0.4 : 1 }}
                >
                  <span className="w-7 shrink-0 text-right text-label tabular-nums text-ink-soft">
                    {numberOf(e)}
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate text-body text-ink"
                    style={isCurrent ? { color: 'var(--accent-ink)' } : undefined}
                  >
                    {e.question}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      {onRemove && (
        <button
          type="button"
          onClick={remove}
          className="mb-2 flex min-h-11 w-full items-center justify-center text-body font-medium text-danger"
        >
          {t('library.removeFromToday')}
        </button>
      )}
    </Sheet>
  )
}
