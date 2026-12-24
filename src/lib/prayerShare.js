// Con qué grupo se va a compartir un pedido: SIEMPRE el elegido (`groupId`), que es
// el que se guarda. El nombre que trae el pedido es el del grupo donde está hoy y
// solo sirve si es el mismo. Sin nombre conocido devuelve null: mejor decir «tu
// grupo» que nombrar a otro.
export function shareGroupName({ groupId, groups, prayer }) {
  if (groupId == null) return null
  const chosen = groups?.find((g) => g.id === groupId)?.name
  if (chosen) return chosen
  return (prayer?.shared_group_id === groupId && prayer?.group?.name) || null
}
