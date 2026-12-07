# HeaderAction

La acción primaria de una pantalla de lista: un botón redondo de 44 px junto al título, en `accent-ink`, con ícono `plus` de 20 px (en escritorio suma la etiqueta).

## Qué provee quien lo usa
- El `aria-label` (en móvil no hay texto visible).
- El título de pantalla a la izquierda, en estilo `screen-title` (30 px bold, tracking -0.025em).

## Reglas
- El contenido empieza enseguida bajo el título: nunca un botón ancho permanente arriba de la lista.
- Sin conexión, la acción baja a opacidad 0,45 y queda deshabilitada.
- Un solo HeaderAction por pantalla. Ajustes vive como engranaje solo en el header de Hoy.
