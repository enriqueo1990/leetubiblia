-- ============================================================================
-- Lee Tu Biblia — El servidor deja de enviar quién leyó y quién no.
-- Migración 0051.
--
-- ¡NO aplicar junto con 0050! Recién cuando el front que usa group_reading_counts y
-- group_last_read esté en PRODUCCIÓN desde hace unos días: la versión anterior de la
-- app todavía llama a estas dos funciones. Idempotente.
-- ============================================================================

drop function if exists public.group_reading_today(bigint);
drop function if exists public.group_reading_week(bigint);
