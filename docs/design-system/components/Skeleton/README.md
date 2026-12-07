# Skeleton

Marcadores de carga con pulso suave: barras `surface-alt` con radio `radius-pill`, dentro de la misma forma que van a reemplazar (`SkeletonCards`, `SkeletonRows`, `SkeletonHoy`, `SkeletonDetail`, `SkeletonPassages`).

## Reglas
- El esqueleto mide lo mismo que el contenido real: nada salta al cargar.
- `aria-hidden`; con `prefers-reduced-motion` el pulso se apaga.
