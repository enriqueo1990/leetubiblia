# RetryError

Error de carga con reintento: tarjeta en `surface-alt`, mensaje en `text-primary` y el botón «Reintentar» en `accent-ink` semibold (44 px de alto).

## Props
- `message` — opcional; por defecto `common.loadError`.
- `onRetry` — vuelve a pedir los datos.

## Reglas
- Toda pantalla que carga datos lo usa; nunca bloques de error inline ni «Cargando…» colgado.
- `role="alert"` para que se anuncie.
