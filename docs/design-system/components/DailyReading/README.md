# DailyReading

El corazón de Hoy: header en una línea («Día N · plan ›» + engranaje), la referencia del día en la serif (`display`, 38 px; `display-sm` con 4 o más pasajes) y una sola acción en la barra fija.

Recomposición de `src/screens/Hoy.jsx` (no es un componente exportado).

## Reglas
- El pasaje es la puerta: tocar la referencia abre el capítulo en tu app de Biblia. Los números de capítulo van en `accent-ink` como única señal de tocable; no hay botón aparte «Abrir en mi Biblia».
- El texto bíblico nunca se muestra dentro de la app: se lee en papel.
- Antes de leer, UNA acción. Al marcar, el check se dibuja y el botón respira una vez (`btn-settle`, 0,5 s); después aparece la tarjeta «Tu día».
- Detrás, el resplandor del día (`.day-light`): cálido a la mañana, dorado a la tarde, ámbar a la noche, apenas perceptible.
