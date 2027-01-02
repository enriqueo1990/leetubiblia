# Lee Tu Biblia — contexto compartido del equipo de agentes

Todos los agentes de `.claude/agents/` leen esto antes de trabajar. Es el piso
común; cada agente suma lo de su área.

## Qué es el proyecto

PWA (React + Vite + Tailwind, backend Supabase) que **acompaña la lectura de la
Biblia de papel**: plan diario, racha sin culpa, pedidos de oración, grupos de
iglesia, progreso y una Biblioteca de clásicos de dominio público. Idiomas:
español (fuente), inglés y portugués. Lo hace Enrique, pastor, con recursos
propios mínimos; se sostiene con donaciones.

## Principios que no se discuten

1. **Leé *tu* Biblia.** La app es compañera de hábito, no un lector de
   Escritura. No meter el texto bíblico adentro ni proponer una pestaña «Biblia».
2. **No demonizar la Biblia digital.** El papel se celebra; nunca se opone a la
   Biblia en el teléfono.
3. **Fuentes limpias.** Solo dominio público, contenido mecánico (capítulos en
   orden) o curaduría propia de Enrique. Nada de planes o devocionales de marca
   con derechos. Traducciones propias; no copiar traducciones modernas de internet.
4. **Los pedidos de oración son datos íntimos.** Privado es privado: ante la
   duda, menos exposición.
5. **No gastar dinero propio** sin medir uso antes (meta de donación USD 124
   para las tiendas; Android TWA primero).
6. **Mapa fijo de 4 pestañas:** Hoy · Oración · Grupos · Progreso. Oración es una sola lista; Grupos, una sala por grupo con dos bloques (leemos juntos, oramos juntos) y lo demás en sus ajustes; los planes se eligen en Lecturas, que cuelga de Hoy. Sin filtros, plazos ni subpáginas de más.

## Diseño (resumen del canon)

- Dirección visual «Cielo»: papel claro, tarjetas blancas, acento celeste; nada
  de sepia/marrón como base.
- Acción primaria en el header; estados vacíos con `EmptyState`, errores con
  `RetryError`; **solo se señala la excepción** (no «Activo», sí «Respondido»).
- Texto en acento = `--accent-ink`. Íconos solo de `src/components/icons.jsx`.
- En pantallas de detalle: secciones en tarjeta con encabezado en mayúsculas y
  los botones dentro de su contexto. El minimalismo sin etiquetas confunde.
- Listas: una sola forma de fila en toda la pantalla (ej. `PrayerRow` en Oración).
- Filas de lista: título 17 px peso medio (no negrita), metadata 14 px gris que
  baja de línea antes que cortarse. Piso de texto: 13 px en datos, 15 px en acciones.
- Escala de títulos: pantalla 30 bold (`text-[1.875rem]`) · detalle 24 · sección 20 ·
  fila 17 · dato 14 · rótulo 13 en mayúsculas.

## Tono

- es: voseo rioplatense, cercano («Elegí», «Probá»). Es la fuente de verdad.
- en: informal, con contracciones.
- pt: pt-BR con «você», **sin marcas de género**.
- Promos: decir qué ofrece la app y cerrar con el propósito (un buen tiempo con
  la Palabra). Nunca mencionar quién la hizo.

## Forma de trabajo

- Rama de trabajo actual: `app-2027`. «Subilo» = push a esa rama (vista previa
  Cloudflare). `main`/producción solo con pedido explícito.
- **Migraciones:** nunca aplicarlas sin el «sí» explícito de Enrique. Se agregan
  en `supabase/migrations/NNNN_*.sql`, compatibles hacia atrás (la app de tienda
  convive con versiones viejas), y se pegan en `_apply_pending.sql`.
- Verificar en el navegador lo que se ve (`.claude/launch.json`, servidor `dev`).
- Tests: `npm test`; lint: `npm run lint`.
- Más contexto y decisiones: la memoria del proyecto en
  `~/.claude/projects/-Users-ibg-Developer-proyectos-leetubiblia/memory/`
  (empezar por `MEMORY.md`).

## Cómo responder

Entregá conclusiones concretas, con archivos y líneas cuando aplique. Si algo
choca con un principio de arriba, decilo y proponé la alternativa en vez de
hacerlo igual.
