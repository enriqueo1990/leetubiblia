# EmptyState

El único estado vacío de la app: círculo de 72 px en `surface-alt` con el ícono en `accent-ink`, título opcional (`section-title`), texto (`body`, `text-soft`, máx. 300 px) y acciones opcionales.

## Props (`src/components/EmptyState.jsx`)
- `icon` — un ícono del sistema (omitirlo en vacíos menores, p. ej. un filtro sin resultados: queda solo el texto centrado).
- `title`, `text` — en el tono de la app: cercano, sin culpa.
- `children` — botones, apilados con 12 px.

## Reglas
- Siempre este componente; nunca un vacío armado a mano.
- El texto dice qué va a aparecer y cómo, no regaña.
