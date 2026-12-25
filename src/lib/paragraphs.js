// Párrafos de una entrada (separados por línea en blanco en el JSON).
export function paragraphs(text) {
  return String(text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}
