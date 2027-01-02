import { materialTheme } from '../lib/materialTheme.js'
import { artMarkup } from '../components/coverArt.js'

// Tapa de un libro para las páginas públicas: la de BookCover.jsx dibujada en CSS (el
// componente de la app usa usePreferences, y acá se prerenderiza): color, el título arriba
// y el dibujo de la obra abajo. Decorativa: el nombre completo va en texto al lado.
// `kind`: el tipo de obra, ya escrito; se esconde solo en las tapas angostas.
export default function LandingCover({ slug, kind = null, className = '' }) {
  const th = materialTheme(slug)
  return (
    <span
      className={`bb-cover ${className}`}
      aria-hidden="true"
      style={{ '--c': th.c, '--ink': th.ink, '--soft': th.soft }}
    >
      <svg className="bb-cover-art" viewBox="0 0 90 120" dangerouslySetInnerHTML={{ __html: artMarkup(th) }} />
      <span className="bb-cover-in">
        {kind && <span className="bb-cover-kind">{kind}</span>}
        <span className="bb-cover-title">{th.title}</span>
      </span>
    </span>
  )
}
