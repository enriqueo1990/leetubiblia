// Por quién se ora en esta ronda (puro). Una ronda es corta a propósito: DAILY_PRAYERS
// pedidos y un cierre. Si quedan más, el cierre ofrece seguir con otra tanda.
//   scope: { kind: 'group', id } o nada (todos)
export const DAILY_PRAYERS = 5

// De cada tanda mezclada, cuántos son míos si hay de sobra de los dos lados.
const MINE_PER_ROUND = 3

export function inScope(p, scope) {
  if (scope?.kind === 'group') return p.visibility === 'shared' && String(p.shared_group_id) === String(scope.id)
  return true
}

// Primero los que nunca se oraron y los que hace más que no: así, de a pocos por día,
// ninguno queda afuera. Entre iguales decide `tie`.
const byLastPrayed = (tie) => (a, b) => {
  const at = (p) => (p.last_prayed_at ? new Date(p.last_prayed_at).getTime() : 0)
  return at(a) - at(b) || tie(a, b)
}
const oldest = (a, b) => new Date(a.created_at) - new Date(b.created_at)

// Míos, a igualdad: los más antiguos.
export const orderMyDeck = (prayers) => [...prayers].sort(byLastPrayed(oldest))

// De otros, a igualdad: los que menos gente acompaña y después los más antiguos.
export const orderOthersDeck = (prayers) =>
  [...prayers].sort(byLastPrayed((a, b) => (a.intercessor_count ?? 0) - (b.intercessor_count ?? 0) || oldest(a, b)))

// La fila completa, en orden. `deck` ya trae cada lado en su orden (getPrayerDeck).
export function prayerQueue(deck, scope, size = DAILY_PRAYERS) {
  const list = deck.filter((p) => inScope(p, scope))
  const mine = list.filter((p) => p.mine)
  const others = list.filter((p) => !p.mine)
  const out = []
  while (mine.length || others.length) {
    const fromMine = Math.min(mine.length, Math.max(MINE_PER_ROUND, size - others.length))
    out.push(...mine.splice(0, fromMine), ...others.splice(0, size - fromMine))
  }
  return out
}

// Los míos juntos por categoría de primer nivel, en el orden de las categorías; al final,
// los que no tienen. Una categoría borrada cuenta como sin categoría.
export function byCategory(prayers, categories) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const topOf = (p) => {
    const c = byId.get(p.category_id)
    return c ? (byId.has(c.parent_id) ? c.parent_id : c.id) : null
  }
  return [...categories.filter((c) => c.parent_id == null), { id: null, name: null }]
    .map((c) => ({ id: c.id, name: c.name, items: prayers.filter((p) => topOf(p) === c.id) }))
    .filter((g) => g.items.length > 0)
}
