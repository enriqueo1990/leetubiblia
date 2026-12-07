# Avatar

Avatar con iniciales (o la foto si hay): círculo, iniciales 600 en `accent-ink` sobre `accent-tint`. `UserAvatar` (uno) y `Avatars` (pila).

## UserAvatar
- `name`, `url`, `size` (40 por defecto en listas).
- `tone` — `tint` para otras personas; `solid` (`accent-action` + `on-accent`) solo para tu propio perfil.

## Avatars (pila)
- Hasta 4 burbujas de 30 px; con más, 3 + «+N». Se superponen 9 px con un borde de 2 px del color de la superficie donde se monta.
- Decorativa (`aria-hidden`): el conteo va siempre en texto («4 personas están orando»).

## Reglas
- Nunca íconos genéricos de persona repetidos por fila.
