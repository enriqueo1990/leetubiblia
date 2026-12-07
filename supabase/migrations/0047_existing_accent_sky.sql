-- ============================================================================
-- Lee Tu Biblia — Las cuentas que quedaron en Sepia de fábrica pasan a Cielo.
-- Migración 0047. Aplicar DESPUÉS de 0038. Idempotente.
--
-- 0038 (aplicada 2026-11-06 17:40 UTC) cambió solo el DEFAULT: los perfiles
-- creados antes siguieron con 'sepia_base', el viejo acento de fábrica, y como
-- el perfil manda sobre el navegador (ProfilePrefSync) esas personas nunca
-- vieron la dirección «Cielo». En la base no se distingue a quien eligió Sepia
-- a propósito de quien nunca tocó el color; Enrique decidió (2026-12-07) pasar
-- a Cielo a todas las cuentas de antes de 0038 que están en 'sepia_base'. Quien
-- lo había elegido puede volver a Sepia en Ajustes › Apariencia.
--
-- No se tocan: los perfiles creados después de 0038 (si están en Sepia, lo
-- eligieron), Oliva ('sepia_olive'), el antiguo 'sepia_clay' ni ningún pastel.
-- Datos al aplicar: 276 cuentas en 'sepia_base', todas anteriores a 0038.
-- ============================================================================

update public.profiles
set accent_color = 'pastel_sky'
where accent_color = 'sepia_base'
  and created_at < '2026-11-06 17:40:36+00';
