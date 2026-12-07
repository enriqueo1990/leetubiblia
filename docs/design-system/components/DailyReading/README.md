# DailyReading

El corazón de Hoy: saludo + engranaje arriba y, debajo, la tarjeta de la lectura del día — el plan (`row`, 600, con chevron hacia Lecturas), el día (`label`, dígitos tabulares), una barra de avance de 2 px (`accent` sobre `hairline`), la referencia en la serif (`display`, 38 px; `display-sm` con 4 o más pasajes) y la fila de acciones.

Recomposición de `src/screens/Hoy.jsx` (no es un componente exportado).

## Acciones
- Antes de leer: **«Empezar mi tiempo»** (`.btn-primary` a su ancho, 16 px) y, al lado, **«✓ Ya leí»** como acción de texto en `accent-ink` para marcar sin pasar por Mi tiempo. Sin Mi tiempo, un solo `.btn-primary` «Marcar como leído».
- La fila de acciones va dentro de la tarjeta, separada por un `hairline`.
- Después de leer aparece la tarjeta «Tu día» (TodayCard): nota, oración, Mi tiempo, compartir, y el cierre adentro.

## Reglas
- El pasaje es la puerta: tocar la referencia abre el capítulo en tu app de Biblia. Los números de capítulo van en `accent-ink` como única señal de tocable.
- El texto bíblico nunca se muestra dentro de la app: se lee en papel.
- Al marcar, el check se dibuja y el botón respira una vez (`btn-settle`, 0,5 s).
- Detrás, el resplandor del día (`.day-light`), apenas perceptible.
