import { Fragment } from 'react'
import { passageUrl } from '../lib/bible.js'
import { bookLabel, bookName } from '../i18n/books.js'
import { groupPassages } from '../lib/passageGroups.js'
import { titleEm } from '../lib/titleWidth.js'

// Los pasajes del día como protagonistas, en la sans del sistema.
//  - Un libro: es el título. Un capítulo solo va como cita («Génesis 8») y la cita
//    lo abre en la Biblia; si son varios, cada uno es un botón al lado o debajo.
//  - Varios libros: una lista pareja, el libro a la izquierda y sus capítulos en
//    botones a la derecha, aunque sea uno solo (hay planes con 9 pasajes por día).
// Cada dato aparece una sola vez. Compartido entre Hoy, la lectura de grupo y Mi
// tiempo.
// `hero` (Hoy): sobre la tapa de color, la cita crece todo lo que da el ancho y los
// capítulos son casillas parejas. `titleTransitionName`: nombra la cita para que viaje a su
// renglón al marcar (solo si hay un único libro).
export default function PassageList({ refs, locale, provider, externalHint, hero = false, titleTransitionName }) {
  const groups = groupPassages(refs, locale)
  // Un solo capítulo es una cita: «Salmo 23», no «Salmos 23».
  const nameOf = ({ name, items }) => (items.length === 1 ? bookName(items[0].ref, items[0].numeric, name, locale) : name)
  const hinted = (label) => (externalHint ? `${label}. ${externalHint}` : label)

  // La pastilla se ve de 36–40 pero el toque mide 44 o más.
  const chips = (items, size) => (
    // -ml-1: compensa el aire del toque; así la primera pastilla queda al filo.
    <div className="-ml-1 flex flex-wrap">
      {items.map(({ ref, numeric }, i) => {
        const href = passageUrl(ref, locale, provider)
        const pill = (
          <span
            className={`flex items-center justify-center whitespace-nowrap rounded-full font-semibold tabular-nums ${size.pill} ${
              hero ? 'cover-cell text-ink' : 'bg-accent-tint text-accent-ink'
            }`}
          >
            {numeric}
          </span>
        )
        const cls = `flex items-center justify-center px-1 ${size.hit}`
        return href ? (
          <a
            key={i}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={hinted(bookLabel(ref, locale))}
            className={`${cls} transition-opacity active:opacity-50`}
          >
            {pill}
          </a>
        ) : (
          <span key={i} className={cls}>
            {pill}
          </span>
        )
      })}
    </div>
  )
  const title = (ref, className, style, children) => {
    const url = ref ? passageUrl(ref, locale, provider) : null
    return url ? (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={hinted(bookLabel(ref, locale))}
        style={style}
        className={`${className} min-h-11 text-ink transition-opacity active:opacity-50`}
      >
        {children}
      </a>
    ) : (
      <p style={style} className={`${className} text-ink`}>
        {children}
      </p>
    )
  }

  if (groups.length > 1) {
    // Dos libros van más grandes, salvo que un nombre largo se parta en dos renglones.
    const roomy = groups.length === 2 && groups.every(({ name }) => name.length <= 12)
    const nameClass = roomy ? 'text-display-sm' : 'text-display-row'
    const size = { pill: 'h-9 min-w-9 px-3 text-callout', hit: 'min-h-11 min-w-11' }
    return (
      <div className="passage-list mt-1">
        <div>
          {groups.map((group, g) => {
            const { items } = group
            return (
            <Fragment key={g}>
              {/* Un libro sin capítulos (Judas) se abre desde el nombre. */}
              {title(items[0].numeric ? null : items[0].ref, `${nameClass} flex min-h-11 items-center pt-0.5`, undefined, nameOf(group))}
              {items[0].numeric ? chips(items, size) : <span />}
            </Fragment>
            )
          })}
        </div>
      </div>
    )
  }

  return groups.map((group, g) => {
    const { items } = group
    const name = nameOf(group)
    const many = items.length > 1
    const numeric = many ? '' : items[0].numeric
    const style = {
      ...(titleTransitionName && { viewTransitionName: titleTransitionName }),
      // El ancho del título, para que .text-hero lo agrande hasta donde entre.
      ...(hero && { '--hero-em': titleEm(name, numeric) }),
    }
    return (
      <div key={g} className={hero ? '' : 'flex flex-wrap items-center gap-x-4'}>
        {title(
          many ? null : items[0].ref,
          `${hero ? 'text-hero block w-fit' : 'text-display'} py-0.5`,
          style,
          <>
            {name}
            {numeric && (
              <>
                {' '}
                <span className="whitespace-nowrap">{numeric}</span>
              </>
            )}
          </>
        )}
        {many && hero && (
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(64px,1fr))] gap-2 lg:max-w-[360px]">
            {items.map(({ ref, numeric }, i) => {
              const href = passageUrl(ref, locale, provider)
              const cell = 'cover-cell flex min-h-[54px] items-center justify-center rounded-[14px] px-1 text-[1.375rem] font-semibold tabular-nums text-ink'
              return href ? (
                <a
                  key={i}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={hinted(bookLabel(ref, locale))}
                  className={`${cell} transition-opacity active:opacity-50`}
                >
                  {numeric}
                </a>
              ) : (
                <span key={i} className={cell}>
                  {numeric}
                </span>
              )
            })}
          </div>
        )}
        {many && !hero && chips(items, { pill: 'h-10 min-w-10 px-2.5 text-row', hit: 'min-h-12 min-w-12' })}
      </div>
    )
  })
}
