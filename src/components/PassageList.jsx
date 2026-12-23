import { useEffect } from 'react'
import { passageUrl } from '../lib/bible.js'
import { bookLabel } from '../i18n/books.js'
import { ensureBrandFont } from '../lib/brandFont.js'
import { groupPassages } from '../lib/passageGroups.js'

// Los pasajes del día como protagonistas, en la serif de la marca. Un capítulo
// solo va como cita («Génesis 8») y la cita lo abre en la Biblia. Si son varios,
// el libro es el título y cada capítulo un botón al lado (o debajo, si no entra):
// cada dato aparece una sola vez.
// Compartido entre Hoy, la lectura de grupo y Mi tiempo. Con 3 libros o más la
// display baja un talle.
export default function PassageList({ refs, locale, provider, externalHint }) {
  useEffect(() => {
    ensureBrandFont()
  }, [])
  const groups = groupPassages(refs, locale)
  const displayClass = groups.length >= 3 ? 'text-display-sm' : 'text-display'
  const chip =
    'flex h-10 min-w-10 items-center justify-center rounded-full bg-accent-tint px-2.5 text-row font-semibold tabular-nums text-accent-ink'
  const hinted = (label) => (externalHint ? `${label}. ${externalHint}` : label)

  return groups.map((group, g) => {
    const { items } = group
    const first = items[0].ref
    const many = items.length > 1
    const url = many ? null : passageUrl(first, locale, provider)
    const title = (
      <>
        {group.name}
        {!many && items[0].numeric && <span className="whitespace-nowrap"> {items[0].numeric}</span>}
      </>
    )
    return (
      <div key={g} className="flex flex-wrap items-center gap-x-4">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={hinted(bookLabel(first, locale))}
            className={`${displayClass} min-h-11 py-0.5 text-ink transition-opacity active:opacity-50`}
          >
            {title}
          </a>
        ) : (
          <p className={`${displayClass} py-0.5 text-ink`}>{title}</p>
        )}
        {many && (
          // -ml-1: la pastilla mide 40 y el blanco 48; así la primera queda al filo.
          <div className="-ml-1 flex flex-wrap py-0.5">
            {items.map(({ ref, numeric }, i) => {
              const href = passageUrl(ref, locale, provider)
              return (
                href ? (
                  <a
                    key={i}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={hinted(bookLabel(ref, locale))}
                    className="flex min-h-12 min-w-12 items-center justify-center px-1 transition-opacity active:opacity-50"
                  >
                    <span className={chip}>{numeric}</span>
                  </a>
                ) : (
                  <span key={i} className="flex min-h-12 min-w-12 items-center justify-center px-1">
                    <span className={chip}>{numeric}</span>
                  </span>
                )
              )
            })}
          </div>
        )}
      </div>
    )
  })
}
