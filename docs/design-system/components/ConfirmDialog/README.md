# ConfirmDialog

Diálogo de confirmación propio (reemplaza `window.confirm`): tarjeta `surface` de máx. 320 px, radio `radius-container`, título 18 px bold, mensaje en `text-soft`, dos botones iguales (secundario + primario).

## Props
- `title`, `message`, `confirmLabel`, `cancelLabel`, `onConfirm`, `onCancel`.
- `danger` — el primario pasa a `danger` / `on-danger` y el foco inicial va a Cancelar.
- `busy` — deshabilita y muestra «…».
- `error` — InlineError bajo el mensaje; el diálogo queda abierto para reintentar.

## Reglas
- Solo para acciones irreversibles o que pierden trabajo. Lo reversible no pregunta.
