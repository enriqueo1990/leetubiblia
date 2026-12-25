import { Fragment } from 'react'
import { CheckIcon, LockIcon, RowChevron } from './icons.jsx'
import CountTick from './CountTick.jsx'
import { usePreferences } from '../lib/preferences.jsx'

// Una sola fila de pedido para toda la app (Oración: activos, respondidos y de mis
// grupos; y la sala del grupo): título y datos a la izquierda; a la derecha, las
// acciones si las hay o la flecha de «abrir».
// Tipografía (revisión 2026-12-07): título 17 px en peso medio (una lista larga
// en negrita es una pared), datos 14 px en gris que bajan de línea antes que
// cortarse, cada dato entero. Solo se marca la excepción: candado si es privado;
// los compartidos no llevan ícono.
//
//   mark       la única marca en color, primera entre los datos («Volver a mirar»)
//   praying    ya estoy orando por este: «✓ Orando», en el mismo lugar que `mark`
//   actions    lo que va a la derecha en lugar de la flecha (el botón «Orar»)
//   children   debajo de la fila (un error de la acción)
export default function PrayerRow({
  p,
  meta = [],
  category = null,
  mark,
  praying = false,
  onClick,
  dimmed,
  actions,
  children,
  vt = false,
  className = '',
}) {
  const { t } = usePreferences()
  const count = p.intercessor_count ?? 0
  const bits = meta.filter(Boolean)
  if (p.visibility === 'shared' && count > 0) {
    bits.push(<CountTick value={count}>{t('oracion.praying', { count })}</CountTick>)
  }
  const flag = praying ? (
    <>
      <CheckIcon size={13} strokeWidth={2.4} className="mr-1 inline-block align-[-2px]" />
      {t('groupDetail.prayingStatus')}
    </>
  ) : (
    mark
  )
  return (
    // Nombre propio solo en la fila que cambia (vt): con View Transitions se
    // desliza de una sección a otra (ver load({ animate }) en Oracion.jsx).
    <li
      className={`row-host py-1 pl-4 pr-1.5 ${className}`}
      style={vt ? { viewTransitionName: `prayer-${p.id}` } : undefined}
    >
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClick} className="row-main flex min-h-[3.5rem] min-w-0 flex-1 items-center gap-2 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span
              // Con un botón al lado la columna es angosta: un renglón más, para que
              // el pedido se pueda leer.
              className={`${actions ? 'line-clamp-3' : 'line-clamp-2'} break-words text-row leading-[1.3] ${dimmed ? 'font-normal text-ink-soft' : 'font-medium text-ink'}`}
            >
              {p.title}
            </span>
            <span className="mt-0.5 block text-meta leading-[1.4] text-ink-soft">
              {flag && (
                <>
                  <span className="whitespace-nowrap">
                    <span className="font-semibold text-accent-ink">{flag}</span>
                    {bits.length > 0 && ' ·'}
                  </span>{' '}
                </>
              )}
              {bits.map((b, i) => (
                <Fragment key={i}>
                  {i > 0 && ' '}
                  {/* Cada dato entero, con su punto pegado: si baja de renglón, ninguno
                      empieza con «·». Uno más largo que la fila se parte adentro. */}
                  <span className="inline-block max-w-full break-words align-top">
                    {/* El candado va pegado al primer dato para que no quede solo en una línea. */}
                    {i === 0 && p.visibility === 'private' && (
                      <LockIcon
                        size={13}
                        className="mr-1 inline-block align-[-2px]"
                        aria-hidden="false"
                        aria-label={t('oracion.visibilityPrivate')}
                      />
                    )}
                    {b}
                    {/* Espacio duro: el punto no se queda solo en un renglón. */}
                    {i < bits.length - 1 && '\u00a0·'}
                  </span>
                </Fragment>
              ))}
              {/* En su renglón: es larga («Iglesia › Familia») y, seguida, dejaba un
                  punto suelto al final de la línea de la fecha. */}
              {category && <span className="block break-words">{category}</span>}
            </span>
          </span>
          {!actions && <RowChevron className="mr-2" />}
        </button>
        {actions}
      </div>
      {children}
    </li>
  )
}
