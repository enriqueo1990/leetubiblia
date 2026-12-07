# SectionLabel

Rótulo de sección en mayúsculas: estilo `label` (13 px, 600, tracking 0.025em) en `text-soft`, siempre un `<h2>` para que el lector de pantalla lo anuncie.

## Props (`src/components/SectionLabel.jsx`)
- `children` — el texto (se escribe en minúsculas; CSS lo pasa a mayúsculas).
- `action` — un enlace o botón a la derecha («Cambiar», «+»), en `accent-ink`.
- `inside` — dentro de una tarjeta: sin sangría lateral.
- `accent` — en `accent-ink` (solo «HOY» del grupo).
- `as` — otra etiqueta (p. ej. `label` en un formulario).

## Reglas
- Margen inferior `space-2`; el superior lo pone cada pantalla (`space-7` entre secciones).
- No decir dónde estás dos veces: sin rótulo que repita el título de la pestaña.
