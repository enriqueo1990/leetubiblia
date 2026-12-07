# Switch

Interruptor estilo iOS: riel 48 × 29, perilla 23. Encendido = `accent-action` con la perilla en `on-accent`; apagado = `surface-alt` con borde `control-border`.

## Props
- `on`, `onChange`, `label` (aria-label cuando no hay texto visible).
- `disabled` — opacidad 0,5.
- `busy` — guardando: ignora toques con `aria-busy`, SIN bajar la opacidad.

## Reglas
- Único switch de la app; `role="switch"` + `aria-checked`.
- Área tocable de 44 px de alto alrededor del riel.
