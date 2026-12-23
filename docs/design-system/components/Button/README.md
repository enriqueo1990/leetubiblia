# Button

Botón de bloque a todo el ancho (`.btn` + variante): la acción principal de una tarea, en la barra fija de Hoy u Orar ahora, al pie de una hoja o dentro de la tarjeta de su contexto.

Réplica estática de las clases `.btn`, `.btn-primary`, `.btn-secondary` y `.btn-done` de `src/styles/index.css`.

## Variantes
- **primary** — relleno `accent-action`, texto `on-accent` (blanco), 17 px semibold, padding 17. Una sola por vista.
- **secondary** — transparente, borde 1 px `control-border`, texto `text-primary` 500.
- **done** — estado cumplido: `surface-alt`, borde `hairline`, texto `text-soft`.
- **disabled** (primary) — «todavía no podés»: `surface-alt` + borde `control-border`; nunca opacidad.
- **busy** (`aria-busy="true"` + disabled) — trabajando: sigue en acento al 80 %. El gris queda para lo no disponible.
- **danger** — solo en ConfirmDialog: `danger` / `on-danger`.

## Reglas
- Alto mínimo `touch-target` (44 px); radio `radius-card`.
- El texto del primario es BLANCO sobre `accent-action` (decisión tomada, 5,3–6,5:1 con los 8 acentos): no proponer cambiarlo.
- La confirmación aparece en el botón mismo (el respiro al marcar leído), no en un toast aparte.
- El texto de una acción es un **verbo** («Marcar leído»), sin ✓ y nunca en pasado: «✓ Ya leí» se leía como el resultado. El ✓ aparece recién al confirmar.
- La salida callada debajo de un botón («Ahora no», «Eliminar») es `.text-action`: 15 px, 44 px de alto, todo el ancho; el color dice el tono.
- No poner botones full-width permanentes arriba de una lista: la acción de pantalla va en el header (HeaderAction).
