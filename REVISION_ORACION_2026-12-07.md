# Revisión de Oración — 7 de diciembre de 2026

Revisaron: `director-producto` (producto) y `disenador-producto` (UX/UI), por
separado, con el código de la rama `app-2027` y capturas en celular de 375 px.
Esto une los dos reportes; donde no coinciden, se dice.

## En tres líneas

1. **Veredicto de los dos: ajustar a fondo, no rediseñar desde cero.** Las 4
   pestañas, Míos / De mis grupos y el ritual de «Orar ahora» están bien. Lo que
   falla es lo que creció alrededor: bandejas, herramientas y un formulario largo.
2. **La primera pantalla es casi todo controles.** El primer pedido aparece a
   unos 360 de 812 px, hay unas diez cosas en celeste compitiendo y tres
   «píldoras» iguales que significan cosas distintas (filtrar, crear, guardar).
3. **El ciclo del pedido tiene cortes.** Hay dos formas de «seguir orando», dos
   de marcar respondido y tres de escribir cómo respondió Dios. Además, lo
   privado no se ve en el detalle y en el formulario queda al final.

## Dónde coinciden

| Tema | Qué pasa | Evidencia |
|---|---|---|
| Lo privado no se ve | El detalle de un pedido privado no dice «Solo vos lo ves». En el formulario, «¿Quién lo ve?» queda bajo el pliegue, detrás de categoría y duración | `PrayerDetail.jsx:237-240`, `PrayerSheet.jsx:294-414`, capturas 3 y 4 |
| «Duración» promete algo que no hace | No vence ni borra nada: es «cada cuánto te lo vuelvo a preguntar» | `prayerExpiry.js`, `es.json` |
| Respondido en dos lugares | El botón del detalle y el campo «Estado» del formulario de edición. «Deshacer» solo aparece un momento | `PrayerSheet.jsx:416-424`, `PrayerDetail.jsx:247` |
| La fila repite lo normal | Ícono privado/compartido en todas las filas (en «De mis grupos» son todas compartidas) y «Respondido» debajo del rótulo RESPONDIDOS | `Oracion.jsx:36-40`, `:451` |
| Categorías como herramienta arriba | El «+» y el «Editar» están sobre el contenido; con un filtro puesto, dos renglones de filtros para un solo pedido | `Oracion.jsx:282-316`, captura 5 |
| Respondidos crece sin límite | Conviene plegarlo («Respondidos · 12 ›») | `Oracion.jsx:442-457` |

## Lo que encontró producto

- **La revisión compite con «Orar ahora».** «Para volver a orar» y «Orar ahora»
  hacen lo mismo (`markPrayerReviewed`) con dos textos distintos («Seguir orando»
  y «Siguiente pedido»). Al hacer Orar ahora, la bandeja se vacía sin explicación.
- **En «Orar ahora», tus propios pedidos no se pueden cerrar.** Solo está
  «Siguiente pedido»: no hay «Fue respondido», «Contar cómo sigue» ni «Pasar»
  (`OrarAhora.jsx:379-419`). Y es justo el momento en que uno se da cuenta de
  que Dios respondió.
- **El testimonio está roto.**
  - Solo existe en pedidos compartidos: en uno privado se borra al guardar
    (`PrayerSheet.jsx:187`).
  - En uno compartido hay dos cuadros para lo mismo (`PrayerDetail.jsx:123` y
    `:369-411`).
  - «Contar testimonio» abre el formulario completo, con «Eliminar pedido» al pie.
- **El mazo de «Orar ahora» no tiene tope.** Con un grupo de iglesia real
  (30 o 40 pedidos), «40 pedidos, uno por vez» desanima. Mejor un mazo del día,
  acotado.
- **Tono de deuda.** «32 días sin revisar» choca con «sin culpa». Mejor algo
  como «Hace un mes que lo orás. ¿Cómo sigue?».

## Lo que encontró diseño

- **Bugs reales en los chips de filtro** (los introduje hoy): usan `--hairline-strong`
  y `--ink`, que no existen. El borde cae a ~1,3:1 de contraste (el canon pide
  3:1 con `--control-border`) y el color de texto se hereda por accidente.
  Además, `rounded-pill` mide 8 px, así que no es una píldora (`Oracion.jsx:75-76`).
- **El número del chip se lee como parte del nombre.** «Hermanos de la iglesia 1»
  se lee «uno» con lector de pantalla (`Oracion.jsx:290, 301`).
- **Demasiado celeste.** Dos rellenos sólidos (el corazón de Orar ahora y el chip
  «Todos») pelean por ser lo principal. «1 persona orando» es un dato, no una
  acción, y va en acento.
- **La ruta de categoría se come la fecha.** «Hermanos de la iglesia › Familia…»
  queda sin fecha (`Oracion.jsx:211`, `:41`).
- **El lápiz de «Para volver a orar» significa otra cosa.** En el resto de la
  app el lápiz es «editar»; acá es «contar cómo sigue».
- **En el detalle, la jerarquía está invertida.** El botón más grande es
  «Marcar como respondido», que se usa una vez. Lo frecuente, «Contar cómo
  sigue», es un link chico. La sección de intercesores se llama «ORACIÓN»
  dentro de la pestaña Oración (mejor «QUIÉNES ORAN»).
- **La misma fila, distinta en dos lugares.** El mismo pedido de grupo en la sala
  del grupo tiene «Estoy orando» en la fila; en Oración hay que entrar
  (`groupDetail/GroupPrayers.jsx:73-130`).
- **Texto chico.** Hay textos de 12 px («1 persona orando», «Eliminar» en
  novedades). Para el público mayor, el piso debería ser 13 px en datos y 15 px
  en acciones.
- **El formulario.** La lista de categorías crece sin tope, y el pie fijo tapa
  la ayuda de Duración.

## Dónde no coinciden

**¿Qué pasa con «Para volver a orar»?**

- **Producto:** sacarlo de la lista. La revisión vive dentro de «Orar ahora», y
  en la lista queda solo una marca chica («Volver a mirar») en el pedido.
- **Diseño:** dejarlo, pero más simple: un botón de texto («Sigue igual»), sin
  lápiz y con una línea que explique la sección.

**Recomendación:** hacer primero lo de diseño (es rápido y mejora ya) y, en la
etapa 3, pasar al modelo de producto, que resuelve el problema de fondo: hoy
hay dos lugares para lo mismo.

## Propuesta de pantalla (síntesis)

```
Oración                                  [+ Nuevo]
┌ Orar ahora ──────────────────────── (♡) ┐   tarjeta más baja (~64 px),
│ 5 para hoy · 2 te preguntan cómo siguen │   único relleno sólido
└─────────────────────────────────────────┘
[   Míos   |  De mis grupos  ]
(Todos) (Hermanos de la iglesia · 1) (+)       una sola fila; al entrar a una
                                                madre, la misma fila muestra
                                                ‹ Todos · sus hijas · ✎
┌─────────────────────────────────────────┐
│ Por la familia                        › │   título 16 px
│ 🔒 7 dic · Fernández                     │   fecha primero; candado solo
├─────────────────────────────────────────┤   si es privado
│ Salud de mi mamá        Volver a mirar › │   única marca de excepción
│ 13 jul · 1 orando                        │
└─────────────────────────────────────────┘
Respondidos · 12                          ⌄   plegado
```

- **Detalle**, en tarjetas con encabezado:
  1. El pedido, con «🔒 Solo vos lo ves» (o «Compartido con …»), la categoría y
     «Te lo vuelve a preguntar cada mes».
  2. QUIÉNES ORAN.
  3. NOVEDADES, con el botón visible «+ Contar cómo sigue».
  4. ¿YA FUE RESPONDIDO?, con un solo cuadro «¿Cómo respondió Dios?» (también
     en pedidos privados) y «Volver a activo» siempre a mano.
- **Formulario:**
  1. ¿Por qué estás orando?
  2. Detalles.
  3. **¿Quién lo ve?** (Solo yo / Un grupo).
  4. Filas-resumen «Categoría ›» y «Volver a preguntarme ›», que abren su propia
     hoja.

  Entra en una pantalla y ya no tiene «Estado».

## Plan

**Etapa 1. Arreglos sin cambiar la estructura (una tarde)**

> **Hecha el 7 dic** (rama `app-2027`), salvo plegar Respondidos, que queda para
> la etapa 3. Los filtros ya van en una sola fila.

- Chips con tokens que existen, borde visible, número separado, `aria-label` y
  el activo en tinte (no relleno sólido).
- Candado solo en los privados; sin ícono en «De mis grupos»; respondidos solo
  con la fecha; la fecha antes de la categoría; «1 orando» en gris.
- «Para volver a orar»: botón de texto, sin lápiz, y una línea que explique la
  sección. Textos sin tono de deuda.
- Detalle: privacidad visible, «QUIÉNES ORAN» y ocultar la descripción si es
  igual al título.
- Formulario: «¿Quién lo ve?» en tercer lugar, Duración como «Volver a
  preguntarme», sin «Estado» en edición.
- Subir los textos de 12 px a 13 px.
- **Tipografía de las filas (aprobada por Enrique el 7 dic, probada con 32 pedidos):**
  título 17 px en peso medio (no semibold), hasta 2 líneas; metadata 14 px gris
  que baja a una segunda línea en vez de cortarse, con cada dato entero
  («2 orando» no se parte). Respondidos en peso normal y gris. Solo «Volver a
  mirar» va en color y negrita. Fila de unos 60–71 px.
- **Escala de títulos (propuesta en el prototipo, comparada con YouVersion):**
  pantalla 30 bold · título del detalle 24 bold · sección 20 bold
  («Respondidos · 41», sin tarjeta) · fila 17 medium · dato 14 · rótulo 13
  mayúsculas. Hoy el título de pantalla es 26 px en 23 lugares de la app: si se
  adopta, va en todas las pantallas a la vez, no solo en Oración.

**Etapa 2. Un solo cierre del pedido**

> **Hecha el 7 dic** (sin subir todavía). `editor-teologico` ajustó los textos
> para dejar lugar al «no» y al «todavía no». `legal-privacidad` encontró que,
> con RLS por fila, los miembros de un grupo pueden leer `testimony` aunque
> `testimony_shared` sea false. Arreglo provisorio: en pedidos compartidos la
> respuesta siempre se comparte y se avisa antes de escribir; «Volver a activo»
> y el cambio de grupo dejan de mostrarla; al compartir un pedido con respuesta,
> el diálogo lo avisa. **Resuelto el mismo día con la migración 0046**
> (aplicada con el «sí» de Enrique): tabla `prayer_answer_private`, que solo lee
> el autor, y un trigger que muda ahí todo texto no compartido. Con eso vuelve el
> switch «Compartir con el grupo», apagado por defecto. Se sumó una línea a la
> política de privacidad.

- Tarjeta «Respuesta» en el detalle: un único «¿Cómo respondió Dios?», que sirve
  para privados (las columnas ya existen) y se comparte con un switch si el
  pedido es compartido.
- Reordenar el detalle en tarjetas.
- Pasa por `legal-privacidad` y `editor-teologico`.

**Etapa 3. La revisión entra en «Orar ahora»**

- Fichas propias con «Seguir orando · Contar cómo sigue · Fue respondido ·
  Pasar».
- Mazo del día acotado, con «Orar por todos» como opción.
- Quitar el bloque «Para volver a orar» de la lista y plegar Respondidos.
- Medirlo con `analista-datos` y probarlo con un grupo real.

No hace falta ninguna migración nueva.

> **Hecha (2026-12-07).** Mazo de 5 por día (los que piden volver a mirarlos primero, después los menos mirados) con «Orar por todos (N)» en la primera ficha. Fichas propias: «Seguir orando» + «Contar cómo sigue» (hoja sin salir de la ronda) · «Fue respondido» (el cierre invita a contar cómo respondió Dios) · «Pasar». En la lista: sin bloque de revisión, marca «Volver a mirar» y esos arriba; Respondidos plegado (8 y «Ver los N respondidos»); subtítulo «5 para hoy · N te preguntan cómo siguen». Pendiente: medirlo con `analista-datos` y probarlo con un grupo real.

## Correcciones a los reportes

- Producto dijo que la migración 0045 (categorías) no estaba aplicada. **Sí está
  aplicada**: se aplicó hoy con el MCP de Supabase.
- La captura 5 era de antes de unificar las filas. El candado a la derecha que
  muestra ya no existe.
- Diseño trabajó sobre capturas y código, sin abrir el navegador ni ver el
  escritorio.
