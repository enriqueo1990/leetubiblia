// Por quién se ora en esta ronda (puro). Una ronda es corta a propósito: DAILY_PRAYERS
// pedidos y un cierre. Si quedan más, el cierre ofrece seguir con otra tanda.
//   scope: { kind: 'all' | 'mine' | 'group' | 'one', id? }
import { DAILY_PRAYERS } from './prayerExpiry.js'

// De cada tanda mezclada, cuántos son míos si hay de sobra de los dos lados.
const MINE_PER_ROUND = 3

export function inScope(p, scope) {
  if (scope?.kind === 'mine') return !!p.mine
  if (scope?.kind === 'group') return p.visibility === 'shared' && String(p.shared_group_id) === String(scope.id)
  if (scope?.kind === 'one') return String(p.id) === String(scope.id)
  return true
}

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
