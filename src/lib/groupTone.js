// El color de cada grupo, para reconocerlo en la lista, en su sala y al orar. Se
// reparte al verlo por primera vez (el tono menos usado) y queda en este teléfono.
// El valor es una clase de index.css: cambia el acento de todo lo que hay adentro.
export const TONES = ['tone-green', 'tone-plum', 'tone-coral']
const KEY = 'ltb.groupTones'

export function pickTone(map, id) {
  if (TONES.includes(map[id])) return map[id]
  const used = Object.values(map)
  const count = (tone) => used.filter((x) => x === tone).length
  return [...TONES].sort((a, b) => count(a) - count(b))[0]
}

let memory = null
export function groupTone(id) {
  if (id == null) return ''
  if (!memory) {
    try {
      memory = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}
    } catch {
      memory = {}
    }
  }
  if (!TONES.includes(memory[id])) {
    memory[id] = pickTone(memory, id)
    try {
      localStorage.setItem(KEY, JSON.stringify(memory))
    } catch {
      /* sin almacenamiento: dura lo que la sesión */
    }
  }
  return memory[id]
}
