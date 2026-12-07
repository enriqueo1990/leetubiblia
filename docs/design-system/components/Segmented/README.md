# Segmented

Control segmentado estilo iOS: riel `segment-track` con radio `radius-input` y padding 4; la opción elegida en `segment-active` + `shadow-card`, texto `text-primary` 600; las otras en `text-soft` 500.

## Props
- `options` — `[{ key, label }]`, 2 a 4.
- `value`, `onChange`, `label` (aria-label del grupo).

## Reglas
- Radios concéntricos: 14 del riel − 4 de padding = 10 de la opción (`radius-segment`).
- `role="radiogroup"` / `role="radio"`: se anuncia como elección.
