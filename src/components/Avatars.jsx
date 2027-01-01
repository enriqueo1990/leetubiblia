import { usePreferences } from '../lib/preferences.jsx'
import { initials } from '../lib/avatarMath.js'

// Pila de avatares con iniciales (intercesores de un pedido, miembros de grupo…).
// Muestra hasta 4 burbujas; si hay más, las primeras 3 + "+N". El borde se funde
// con la superficie donde se monta (prop `surface`). `solid`: relleno pleno.
export default function Avatars({ people = [], count, size = 30, surface = 'var(--surface)', solid = false }) {
  const { t } = usePreferences()
  const total = count ?? people.length
  if (total <= 0) return null
  const shown = people.slice(0, total > 4 ? 3 : 4)
  const extra = total - shown.length

  const bubble = (key, content, first, url = null) => (
    <div
      key={key}
      className="flex items-center justify-center overflow-hidden rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.37),
        backgroundColor: solid ? 'var(--accent-action)' : 'var(--accent-tint)',
        color: solid ? 'var(--on-accent)' : 'var(--accent-ink)',
        border: `2px solid ${surface}`,
        marginLeft: first ? 0 : -9,
      }}
    >
      {url ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : content}
    </div>
  )

  // Decorativo: el conteo ("N personas están orando") va siempre en texto adjunto
  // accesible, así que ocultamos las iniciales para no leerlas como ruido.
  return (
    <div className="flex items-center" aria-hidden="true">
      {shown.map((p, i) => bubble(p.user_id ?? i, initials(p.display_name ?? t('common.someone')), i === 0, p.avatar_url))}
      {extra > 0 && bubble('extra', `+${extra}`, false)}
    </div>
  )
}
