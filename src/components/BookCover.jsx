import { usePreferences } from '../lib/preferences.jsx'
import { materialTheme } from '../lib/materialTheme.js'
import { artMarkup } from './coverArt.js'

// Tapa de un libro o de un plan: un color vivo, el título arriba en grande y el dibujo de
// la obra (coverArt.js) en la mitad de abajo, de borde a borde. Sin lomo ni sello: la
// misma familia que la tapa de Hoy.
// size: 'hero' (la portada al abrir el libro en el lector, con `meta` al pie del título),
// 'lg' y 'sm' (estante y para agregar; el tipo se esconde solo si la tapa es angosta),
// 'mark' (fila: solo el dibujo; el nombre ya está al lado).
// `theme`: la tapa de un plan (planTheme.js) en vez de la de un material.
// `travelId`: la misma tapa en la lista y en su página lleva el mismo; al abrirla viaja de
// un lugar al otro (NavMotion).
export default function BookCover({ slug, theme = null, travelId, size = 'lg', meta = null, className = '', style = null }) {
  const { t } = usePreferences()
  const th = theme ?? materialTheme(slug)
  const mark = size === 'mark'
  const hero = size === 'hero'

  return (
    <div
      className={`relative overflow-hidden ${hero ? '' : 'book-cover'} ${className}`}
      // Las medidas van en % del ancho (container query): la misma tapa sirve en el
      // estante, en una hoja y en el lector, y la palabra más larga nunca se corta.
      style={{
        aspectRatio: '3 / 4',
        containerType: 'inline-size',
        borderRadius: mark ? '3px 7px 7px 3px' : hero ? '5px 14px 14px 5px' : '4px 10px 10px 4px',
        backgroundColor: th.c,
        color: th.ink,
        boxShadow: `0 1px 2px rgba(18,32,47,.12), ${hero ? '0 18px 36px rgba(18,48,80,.2)' : '0 8px 18px rgba(18,48,80,.12)'}, var(--cover-ring)`,
        ...style,
      }}
      aria-hidden={hero || mark ? 'true' : undefined}
      data-cover={travelId}
    >
      <CoverArt th={th} mark={mark} />
      {!mark && (
        <span className="absolute inset-x-[9%] top-[7%] text-left">
          {th.kind && (
            <span className="cover-kind mb-[2.5%] block font-semibold leading-tight" style={{ color: th.soft }}>
              {t(`library.kind.${th.kind}`)}
            </span>
          )}
          <span
            className="block"
            style={{ fontWeight: 700, fontSize: `${titleCqi(th.title)}cqi`, lineHeight: 1, letterSpacing: '-0.035em', textWrap: 'balance' }}
          >
            {th.title}
          </span>
          {hero && meta && (
            <span className="mt-[5%] block leading-tight" style={{ color: th.soft, fontSize: '6cqi' }}>
              {meta}
            </span>
          )}
        </span>
      )}
    </div>
  )
}

// En las filas se recorta el aire de arriba, donde iría el título.
function CoverArt({ th, mark }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={mark ? '0 28 90 92' : '0 0 90 120'}
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 h-full w-full"
      dangerouslySetInnerHTML={{ __html: artMarkup(th) }}
    />
  )
}

// Tamaño del título en % del ancho de la tapa: el de base, salvo que la palabra más larga
// no entre en el ancho útil, o que sean tantas que bajen hasta el dibujo.
function titleCqi(title) {
  const words = String(title).split(/\s+/)
  const longest = Math.max(...words.map((w) => w.length))
  const base = title.length > 28 ? 11 : title.length > 18 ? 13 : words.length > 1 ? 14.5 : 16
  return Math.min(base, 138 / longest)
}
