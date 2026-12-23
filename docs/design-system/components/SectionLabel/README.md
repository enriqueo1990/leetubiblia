# SectionLabel

Rótulo de sección en mayúsculas: clase `.eyebrow` (13 px, 600, tracking 0.025em) en `text-soft`, siempre un `<h2>` para que el lector de pantalla lo anuncie.

## Props (`src/components/SectionLabel.jsx`)
- `children` — el texto (se escribe en minúsculas; CSS lo pasa a mayúsculas).
- `action` — un enlace o botón a la derecha («Cambiar», «+»), en `accent-ink`.
- `accent` — en `accent-ink` (solo «HOY» del grupo).
- `as` — otra etiqueta (p. ej. `label` en un formulario).

## Reglas
- Sin sangría: el rótulo empieza en el mismo borde que el título de la pantalla y las tarjetas.
- `.eyebrow` es el único estilo de rótulo en mayúsculas (también en momentos y formularios). No armar otro con utilidades sueltas.
- Margen inferior `space-2`; el superior lo pone cada pantalla (`space-7` entre secciones).
- No decir dónde estás dos veces: sin rótulo que repita el título de la pestaña.
