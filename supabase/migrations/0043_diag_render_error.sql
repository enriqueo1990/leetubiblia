-- ============================================================================
-- Lee Tu Biblia — Aceptar 'render_error' en boot_diagnostics.
-- Migración 0043. Aplicar DESPUÉS de 0039 (conserva todos los eventos previos).
-- Idempotente.
--
-- ErrorBoundary.jsx registra 'render_error' cuando un render de React falla.
-- Hasta ahora la constraint y las políticas RLS de boot_diagnostics lo
-- rechazaban y quedaba atascado en la cola local del dispositivo.
-- ============================================================================

alter table public.boot_diagnostics
  drop constraint if exists boot_diagnostics_event_allowed;

alter table public.boot_diagnostics
  add constraint boot_diagnostics_event_allowed
    check (event in (
      'app_open', 'boot_reload', 'profile_retry', 'getsession_slow', 'render_error',
      'ob_welcome', 'ob_install_step', 'ob_install_skip', 'ob_explore',
      'ob_plan_chosen', 'ob_code_sent', 'ob_code_verified', 'ob_name_saved',
      'ob_extras_done', 'ob_first_mark',
      'goal_shown', 'goal_open', 'goal_link',
      'landing_view', 'landing_cta'
    )) not valid;

drop policy if exists "anonymous boot diagnostics" on public.boot_diagnostics;
drop policy if exists "authenticated boot diagnostics" on public.boot_diagnostics;

create policy "anonymous boot diagnostics" on public.boot_diagnostics
  for insert to anon with check (
    user_id is null
    and event in (
      'app_open', 'boot_reload', 'profile_retry', 'getsession_slow', 'render_error',
      'ob_welcome', 'ob_install_step', 'ob_install_skip', 'ob_explore',
      'ob_plan_chosen', 'ob_code_sent', 'ob_code_verified', 'ob_name_saved',
      'ob_extras_done', 'ob_first_mark',
      'goal_shown', 'goal_open', 'goal_link',
      'landing_view', 'landing_cta'
    )
    and (user_agent is null or char_length(user_agent) <= 512)
    and (detail is null or pg_column_size(detail) <= 4096)
  );

create policy "authenticated boot diagnostics" on public.boot_diagnostics
  for insert to authenticated with check (
    (user_id is null or user_id = auth.uid())
    and event in (
      'app_open', 'boot_reload', 'profile_retry', 'getsession_slow', 'render_error',
      'ob_welcome', 'ob_install_step', 'ob_install_skip', 'ob_explore',
      'ob_plan_chosen', 'ob_code_sent', 'ob_code_verified', 'ob_name_saved',
      'ob_extras_done', 'ob_first_mark',
      'goal_shown', 'goal_open', 'goal_link',
      'landing_view', 'landing_cta'
    )
    and (user_agent is null or char_length(user_agent) <= 512)
    and (detail is null or pg_column_size(detail) <= 4096)
  );
