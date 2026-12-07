# ListRow

Fila de lista dentro de una tarjeta: título `row-title` (17 px, peso medio) + metadata `meta` (14 px, `text-soft`) + chevron de fila. Filas separadas por `hairline`.

Patrón tomado de `PrayerRow` (Oración) y de las filas de Grupos y Ajustes; no es un componente exportado.

## Qué provee quien lo usa
- Título (hasta 2 líneas, `line-clamp-2`), lista de datos para la metadata unidos con « · », destino del toque.
- Opcional: una **marca** en `accent-ink` semibold al principio de la metadata (la única señal en color: «¿Cómo sigue?»), un avatar de 40 px, un badge.

## Reglas
- Peso medio, no semibold: 15 filas en negrita son una pared.
- La metadata baja a una segunda línea antes que cortarse; cada dato queda entero (`white-space: nowrap` por dato).
- Lo cerrado (respondido) va en peso normal y `text-soft`.
- El chevron de fila es `chevron-right` a 18 px, `text-soft` al 50 %: una sola forma en toda la app.
- Señalar solo la excepción: badge para «Administrador» o «Respondido», nunca «Miembro» o «Activo».
- Alto mínimo 56 px (`min-h-[3.5rem]`).
