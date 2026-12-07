# Sheet

Hoja modal: panel `bg-app` con radio `radius-container` (24) y `shadow-overlay`, sobre el velo `scrim` con blur. Grabber arriba (36×5, `faint-2`), barra (✕ a la izquierda · título · acción opcional), contenido con scroll, pie fijo opcional.

## Props (`src/components/Sheet.jsx`)
- `title`, `onCancel`, `action`, `footer`, `children`.
- `dirty` — cerrar por velo, Escape o deslizando pide confirmación para no perder lo escrito.
- `plain` — sin barra, solo una ✕ flotante (contenido tipo estampita, para capturas).

## Reglas
- Anclada arriba (no centrada en vertical): al crecer el contenido el borde superior no se mueve bajo el dedo.
- Se baja deslizando desde el grabber o la barra (no desde el contenido, para no pelear con el scroll): cierra pasados 90 px o con un tirón rápido; más allá de 120 px ofrece resistencia.
- Cierra con Escape, atrapa el foco y lo devuelve al botón que la abrió.
- Ancho máximo `content-max`.
