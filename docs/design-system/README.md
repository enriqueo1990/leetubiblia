Lee Tu Biblia acompaña la lectura diaria en tu **Biblia de papel**: plan de lectura, oración privada y en grupo, discipulado. No es un lector de Escritura — el texto bíblico nunca se muestra dentro de la app. Dirección visual vigente: **«Cielo · Luz de mañana»**: fresca y viva, no sepia ni «biblioteca antigua».

## Principios

- **La app acompaña, no reemplaza.** El pasaje es la puerta: tocar la referencia abre el capítulo. Nada de pestaña «Biblia» ni de texto bíblico adentro (única excepción: el versículo del splash, Juan 17:17, como firma).
- **El acento marca la acción, no la decoración.** Un acento por vista. Un código de invitación va en tinta neutra; el botón de compartir, en acento.
- **Señalar solo la excepción.** Badge para «Administrador» o «Respondido»; nunca «Miembro», «Activo» ni «no comparte su lectura».
- **Secciones etiquetadas.** En pantallas de detalle, cada sección es una `Card` con `SectionLabel` y sus botones adentro. La claridad le gana a la sutileza.
- **Una acción, una representación.** No repetir la misma acción en dos lugares ni decir dónde estás dos veces.
- **El movimiento confirma, no entretiene.** Liturgia, no fiesta.

## Contenido y tono

- Español rioplatense con **voseo**: «Elegí un plan», «Orá junto a otros», «Conectate para ver la de hoy». Inglés y portugués en el mismo registro cercano; el portugués sin marcas de género.
- Cercano, sin culpa, sin regaño: *«Hoy puede empezar una racha»*, nunca «perdiste tu racha». El atraso es un dato, no un reto.
- Cristiano sin jerga densa. Oraciones cortas; verbos en imperativo amable.
- Mayúscula solo al inicio («Marcar como leído», no «Marcar Como Leído»). Los rótulos de sección se escriben en minúscula y el estilo `label` los pasa a mayúsculas.
- Sin emojis en la interfaz. **Única excepción:** las reacciones a testimonios (🙏 Amén, 🙌 Gloria a Dios, ❤️ Me alegra). Fuera de eso, solo los glifos tipográficos ✓ y ✦.
- Donar es una invitación calmada: una sola receta de tarjeta (blanca, ícono en `accent-tint`, botón secundario en `accent-ink`, sin barra ni candado). Nunca en la vista de grupo ni en una app de tienda.

Ejemplos reales:

| Situación | Texto |
| --- | --- |
| Vacío de Hoy | «Tu próxima lectura va a aparecer acá» · «Elegí un plan personal o unite a un grupo para leer al mismo ritmo.» |
| Vacío de Oración | «Todavía no tenés pedidos. Puede quedar privado o compartirse con un grupo.» |
| Error de carga | «No se pudieron cargar los pedidos.» · «Reintentar» |
| Sin conexión | «Sin conexión · esta lectura es de la última vez que entraste. Conectate para ver la de hoy.» |

## Color

Dos temas: **claro** («Papel y luz») y **oscuro** («Noche»). Siguen `prefers-color-scheme`; la persona puede forzar uno.

- Fondo de pantalla `bg-app` (papel `#FAF8F4` / noche `#131517`); tarjetas en `surface`; campos dentro de tarjeta, esqueletos y errores de carga en `surface-alt`.
- Texto principal `text-primary`; secundario (metadata, rótulos, pestaña inactiva) `text-soft`. Ambos pasan AA sobre `bg-app`, `surface` y `surface-alt` en los dos temas.
- `placeholder` solo para texto no esencial (pista de campo, nombre del plan en el header de Hoy): queda bajo 4,5:1.
- Divisores en `hairline`; bordes de controles en `control-border` (≥3:1). `placeholder` llega a 4,5:1 en ambos temas.
- Colores en el código como clases (`text-accent-ink`, `bg-surface-alt`, `bg-scrim`…); `style` solo para valores calculados (ancho de una barra de progreso, estados condicionales).
- Movimiento: fundido corto entre pestañas; entrar a un detalle desliza desde la derecha y volver desde la izquierda (`screen-push` / `screen-pop`). Todo se apaga con «reducir movimiento».
- `danger` solo para errores (`InlineError`) y la acción destructiva de `ConfirmDialog`; encima, `on-danger`.

### El acento

La persona elige uno de **8 acentos**; de fábrica, **Cielo** (`accent-sky`). Seis pasteles (Cielo, Lavanda, Chicle, Menta, Coral, Turquesa) y dos sepia (Sepia, Oliva) que solo existen como elección, nunca como base. Cada uno trae tres valores: `accent-<x>` (relleno), `accent-<x>-action` (botón) y `accent-<x>-ink` (texto). Los tokens genéricos `accent`, `accent-action`, `accent-ink` y `accent-tint` toman los del acento activo (acá, Cielo).

- `accent` — solo rellenos, barras de progreso y tintes. **Nunca como texto** (≈2,6:1).
- `accent-ink` — el acento como texto o ícono: links, `BackLink`, pestaña activa, números de capítulo, anillo de foco. En el código es `color-mix(in srgb, var(--accent) 60%, var(--text-primary))`: oscurece en claro, aclara en oscuro.
- `accent-action` — relleno del botón primario, switch encendido, avatar propio. **Texto blanco** (`on-accent`) encima: decisión tomada, 5,3–6,5:1 con los 8 acentos.
- `accent-tint` — fondo de avatares con iniciales, badges y la tarjeta «momento» (Orar ahora).
- `brand-blue` (`#2B6CB0`) es la marca, no un color de interfaz: no sigue el acento elegido.

### Calidez

La calidez no viene de un tinte sepia en todo: viene del **resplandor del día** detrás de Hoy (`.day-light`: cálido a la mañana, dorado a la tarde, ámbar a la noche, casi imperceptible) y de las **portadas** de los materiales. Sombras siempre en gris neutro, nunca marrón.

## Tipografía

Dos voces:

- **Sans del sistema** (`sans`: -apple-system / SF Pro / Inter) para todo lo funcional: listas, botones, formularios, Ajustes. Sigue Dynamic Type en iOS y la opción «Letra más grande» de la app (112,5 % / 125 %): todo el texto va en rem.
- **Newsreader** (`serif`) es la **voz del libro**: solo en momentos de lectura — la referencia del día (`display` / `display-sm`), títulos de momentos (Mi tiempo, Orar ahora, Novedades), portadas, el lector de la Biblioteca (`book-text`, `book-kicker`) e imágenes compartidas. Nunca para etiquetar cosas funcionales. Se carga solo cuando hace falta y queda en caché para usarse sin conexión; mientras carga, Georgia.

Escala (comparada con YouVersion en un iPhone real): pantalla `screen-title` 30 bold · detalle `detail-title` 24 · sección `section-title` 20 · fila `row-title` 17 medio · dato `meta` 14 · rótulo `label` 13 mayúsculas. En el código son clases de Tailwind: `text-screen`, `text-detail`, `text-section`, `text-row`, `text-callout` (16: campos, filas de Ajustes, subtítulos), `text-body` (15), `text-meta`, `text-label` y `text-caption` (12, solo rótulos de pestaña). No usar `text-[…rem]` sueltos (quedan solo títulos serif de display, cifras del Admin y códigos). Pisos: **13 px** para datos, **15 px** para acciones. La jerarquía se hace con peso y tracking, no con más tamaños. Nombres largos en 2 líneas, no truncados. Cifras con `stat` (dígitos tabulares).

## Espacio y forma

- Columna de lectura de `content-max` (600 px); en pantallas grandes crece el aire, no el contenido. Margen lateral `space-6` (24 px).
- Padding de tarjeta `space-4`; entre tarjetas `space-3`; entre secciones `space-7`.
- **Un solo borde izquierdo**: título, rótulos, notas y tarjetas empiezan en el mismo margen.
- Filas que se deslizan de lado (filtros de Oración, estantes de la Biblioteca): `.scroll-row`, de borde a borde, con el último elemento cortado para que se note que sigue. En escritorio bajan de renglón.
- Todo lo tocable mide al menos `touch-target` (44 px). Filas de lista, 56 px.
- Radios (clases de Tailwind): `rounded-cover` (6) portadas chicas · `rounded-pill` (8) chips · `rounded-inner` (10) dentro de un riel o lista · `rounded-input` (14) campos y segmented · `rounded-card` (20) tarjetas y botones de bloque · `rounded-container` (24) hojas y diálogos · `rounded-full` avatares, HeaderAction y switch. No usar `rounded-[…px]` sueltos. Concéntricos: 14 − 4 = 10.
- Elevación: una sola escala. `shadow-card` en tarjetas; `shadow-overlay` en hojas y diálogos. En oscuro, la separación es un filete claro.
- Cristal: la barra de pestañas y la barra de acción fija usan `tabbar-bg` con blur 20 px, invisible en reposo.

## Movimiento

- **Respuesta al toque** en todo lo tocable: el botón de bloque se hunde a 0,98 (120 ms), una tarjeta que es enlace a 0,99 y el resto (filas, enlaces, íconos, pestañas) baja a opacidad 0,6 mientras se apoya el dedo. Switch y Segmented responden cambiando de estado. Un elemento con su propio `active:` de Tailwind conserva el suyo.
- Transiciones de color 400 ms `cubic-bezier(0.4, 0, 0.2, 1)`; entrada de pantalla 320 ms (fade + 6 px).
- **Marcar leído** es el pico del día: el check se dibuja (450 ms), el botón respira una vez (`btn-settle`, 500 ms) y una línea cálida entra después. Al volver, el estado leído es quieto.
- Íconos de pestaña con un gesto corto al tocarlos (página que pasa, corazón que se llena, persona que llega).
- Siempre respetar `prefers-reduced-motion`: todo se apaga.

## Estados

- Vacío: siempre `EmptyState`. Error de carga: siempre `RetryError`. Error de un campo: `InlineError` junto al campo. Carga: `Skeleton` con la forma de lo que reemplaza.
- Deshabilitado = «todavía no podés» (gris `surface-alt`); trabajando = el mismo botón al 80 %, nunca gris.
- Foco por teclado: anillo de 2 px en `accent-ink`, desplazado 2 px; nunca con mouse o toque.

## Navegación

- Cuatro pestañas fijas: **Hoy · Oración · Grupos · Progreso** (`TabBar`; en escritorio, Sidebar). Lecturas es un hub que cuelga de Hoy; Ajustes es el engranaje del header de Hoy.
- La acción primaria de una pantalla de lista va en el header (`HeaderAction`), no como botón ancho arriba de la lista.
- La única miga es `BackLink` («‹ Sección», `accent-ink`).
- La barra de acción fija (`action-bar`) queda para flujos de tarea principal (Hoy, Orar ahora); en detalles, los botones van dentro de su tarjeta.

## Iconografía

- Sistema propio estilo SF Symbols: grilla 24, trazo **1,7**, puntas y uniones redondeadas, sin relleno, `currentColor` (`src/components/icons.jsx`, grupo **Icons**). En las vistas de este sistema se muestran en `text-primary`.
- Tamaños: 25 en pestañas, 22 en botones de ícono, 20 en `HeaderAction`, 18 para el chevron de fila, 13 inline en metadata (candado de privado).
- No mezclar con otras librerías ni caracteres Unicode sueltos; la flecha de fila es siempre `chevron-right` a 18 px al 50 % en `text-soft`; en texto, el chevrón tipográfico «›».
- La marca es el **librito** (grupo **Logos**): cuadrado `brand-blue` con radio 14/64 y el libro abierto en trazo blanco de 3.
