# Sheet

Hoja modal: panel `bg-app` con radio `radius-container` (24) y `shadow-overlay`, sobre el velo `scrim` con blur. Barra arriba (✕ a la izquierda · título · acción opcional), contenido con scroll, pie fijo opcional.

## Props (`src/components/Sheet.jsx`)
- `title`, `onCancel`, `action`, `footer`, `children`.
- `dirty` — cerrar por velo o Escape pide confirmación para no perder lo escrito.
- `plain` — sin barra, solo una ✕ flotante (contenido tipo estampita, para capturas).

## Reglas
- Anclada arriba (no centrada en vertical): al crecer el contenido el borde superior no se mueve bajo el dedo.
- Cierra con Escape, atrapa el foco y lo devuelve al botón que la abrió.
- Ancho máximo `content-max`.
