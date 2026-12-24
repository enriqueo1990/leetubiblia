// «Cargar más» en las listas ordenadas por fecha, de lo último a lo más viejo
// (Mi camino, testimonios del grupo). Puro: la pantalla pide y muestra.

// Qué pedir para la página siguiente. Desde la fecha de lo último cargado, INCLUIDA
// (un milisegundo después): si varios comparten la fecha justo en el corte, ninguno
// se pierde. Lo que por eso vuelve repetido lo descarta mergePage, y se suma al
// límite: así siempre entran `size` nuevos, aunque haya muchos de la misma fecha.
// Lo que no tiene fecha (dato viejo) viene primero en la lista: se sigue con lo que
// sí tiene. Límite conocido: sin fecha se ven como mucho los de la primera página.
export function nextPage(list, field, size) {
  const last = list[list.length - 1][field]
  if (!last) return { before: '9999-12-31T00:00:00Z', limit: size }
  const ms = Date.parse(last)
  const tied = list.filter((x) => x[field] && Date.parse(x[field]) === ms).length
  return { before: new Date(ms + 1).toISOString(), limit: size + tied }
}

// Suma la página sin repetir por id; lo que ya estaba manda (puede tener cambios
// hechos en pantalla). `limit`: el que se pidió; si vino llena, puede haber más.
export function mergePage(prev, rows, limit) {
  const seen = new Set(prev.map((x) => x.id))
  const fresh = rows.filter((x) => !seen.has(x.id))
  return { list: [...prev, ...fresh], hasMore: rows.length === limit && fresh.length > 0 }
}
