# TextField

Campo de texto único: radio `radius-input` (14 px), borde 1 px `control-border`, fondo `surface` (o `surface-alt` dentro de una tarjeta blanca), texto `text-primary`, pista en `placeholder`.

Viene de `src/components/formStyles.js` (`inputStyle`, `inputStyleOnCard`).

## Reglas
- Un solo borde en toda la app; el foco por teclado es un anillo de 2 px en `accent-ink`.
- La pista (`placeholder`) no lleva información esencial: no alcanza 4,5:1.
- Etiqueta encima en estilo `label`.
