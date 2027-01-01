// Lo que le sirve a quien lidera para acercarse a cada persona: un motivo, no un
// puntaje. Nunca dice quién no leyó ni quién no compartió.
const RECENT_MS = 21 * 86400000

// Una fila por persona (menos yo): lo más nuevo que compartió en las últimas semanas o,
// si no hay, desde cuándo está. Primero lo más reciente.
export function accompany(members, me, prayers = [], testimonies = [], now = Date.now()) {
  const shared = [
    ...prayers.map((p) => ({ who: p.user_id, kind: 'prayer', title: p.title, at: p.created_at })),
    ...testimonies.map((p) => ({ who: p.user_id, kind: 'answer', title: p.title, at: p.answered_at })),
  ]
    .filter((x) => x.at && now - new Date(x.at) < RECENT_MS)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
  return members
    .filter((m) => m.user_id !== me)
    .map((member) => ({ member, ...(shared.find((x) => x.who === member.user_id) ?? { kind: 'since', at: member.joined_at }) }))
    .sort((a, b) => (a.kind === 'since') - (b.kind === 'since') || new Date(b.at) - new Date(a.at))
}

// De los últimos 7 días (el último es hoy), hace cuántos fue la última lectura. null: no
// se sabe, y entonces no se dice nada.
export function lastReadAgo(week) {
  const i = (week ?? []).lastIndexOf(true)
  return i < 0 ? null : week.length - 1 - i
}
