// Qué pestaña está encendida. Lo que se abre desde una pestaña queda en esa pestaña (un
// libro abierto desde Hoy vuelve a Hoy): manda de dónde se vino, la primera pantalla de la
// miga (`state.from`, y su `back`). Sin origen, la sección de la dirección.
const under = (path, prefix) => path === prefix || (prefix !== '/' && path.startsWith(`${prefix}/`))

function itemOf(items, path, mobile) {
  return items.find((it) => [it.to, ...(it.match ?? []), ...(mobile ? it.matchMobile ?? [] : [])].some((p) => under(path, p)))
}

export function activeTab(items, { pathname, state }, { mobile = false } = {}) {
  const own = items.find((it) => it.to === pathname)
  if (own) return own.to
  // En desktop Ajustes tiene su propio lugar en la barra.
  if (!mobile && under(pathname, '/ajustes')) return null
  let root = state?.from
  while (root?.back) root = root.back
  const origin = root?.to && itemOf(items, root.to.split(/[?#]/)[0], mobile)
  return (origin || itemOf(items, pathname, mobile))?.to ?? null
}
