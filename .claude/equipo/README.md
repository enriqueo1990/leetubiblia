# Equipo de agentes de Lee Tu Biblia

Subagentes de Claude Code para el proyecto, armados como el equipo de una
organización real. Cada uno vive en `.claude/agents/<nombre>.md` y lee
`CONTEXTO.md` (en esta carpeta) antes de trabajar.

Para usarlos, pedilo con el nombre: «que `qa` revise el cambio de Oración» o
«pasale a `editor-teologico` el plan de Adviento».

| Área | Agente | Para qué |
|---|---|---|
| Dirección | `director-producto` | Prioridades, encaje con los principios, partir pedidos y repartir el trabajo |
| Producto y diseño | `disenador-producto` | Pantallas, flujos, consistencia con el canon, accesibilidad |
| | `redactor-i18n` | Textos de la app en es/en/pt y tono |
| Ingeniería | `frontend` | React, PWA, rendimiento, sin conexión |
| | `backend-supabase` | Tablas, migraciones, RLS, funciones, push |
| | `qa` | Probar antes de subir; reporta, no arregla |
| Contenido | `editor-teologico` | Fidelidad bíblica y tono pastoral de planes, devocionales e introducciones |
| | `curador-biblioteca` | Obras de dominio público, derechos, traducción propia, estantes |
| Iglesias y comunidad | `alianzas-iglesias` | Mensajes a pastores y líderes, guías para grupos, pedidos de usuarios |
| Comunicación | `contenido-redes` | Reels, videos, carruseles, landings |
| Datos | `analista-datos` | Uso, retención, embudo, meta de tiendas (solo lectura) |
| Legal y seguridad | `legal-privacidad` | Licencias, privacidad de pedidos, riesgos de seguridad |
| Sostenibilidad | `sostenibilidad` | Donaciones, costos, figura legal, fondos |

## Flujos típicos

- **Función nueva**: `director-producto` → `disenador-producto` → `backend-supabase` / `frontend` → `redactor-i18n` → `qa` (y `legal-privacidad` si toca datos de oración).
- **Obra nueva para la Biblioteca**: `curador-biblioteca` → `editor-teologico` (introducción) → `redactor-i18n` → `qa`.
- **Campaña**: `contenido-redes` + `alianzas-iglesias`, con números de `analista-datos`.

Lo que ningún agente hace sin el «sí» de Enrique: aplicar migraciones, subir a
`main`/producción, enviar mensajes o publicar.
