# HeaderAction

La acción primaria de una pantalla de lista: un círculo de 44 px junto al título, fondo `accent-tint` e ícono `plus` de 20 px en `accent-ink` (en escritorio suma la etiqueta y pasa a pill). Componente: `src/components/HeaderAction.jsx`.

## Qué provee quien lo usa
- El `aria-label` (en móvil no hay texto visible).
- El título de pantalla a la izquierda, en estilo `screen-title` (30 px bold, tracking -0.025em).

## Reglas
- Mismo estilo en todas las pantallas (Oración, Grupos): tiene cuerpo para leerse como la acción de la pantalla sin competir con una acción fuerte de contenido.
- El contenido empieza enseguida bajo el título: nunca un botón ancho permanente arriba de la lista.
- Sin conexión, la acción baja a opacidad 0,45 y queda deshabilitada.
- Un solo HeaderAction por pantalla. Ajustes vive como engranaje solo en el header de Hoy.
