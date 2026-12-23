-- ============================================================================
-- Lee Tu Biblia — RLS más liviana, índices para borrar cuentas y permisos justos.
-- Migración 0048. Idempotente. No cambia quién puede ver o escribir cada fila.
-- Sale de los avisos (advisors) de Supabase del 2026-12-22.
-- ============================================================================

-- 1) Las políticas llamaban a auth.uid() una vez POR FILA. Envuelta en un select,
--    Postgres la calcula una sola vez por consulta (como ya hacen 0045 y 0046).
--    Se reescribe la expresión vigente de cada política, sin tocar su lógica.
do $$
declare
  p record;
  new_qual text;
  new_check text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and concat_ws(' ', qual, with_check) ~ 'auth\.uid\(\)'
      and concat_ws(' ', qual, with_check) !~* 'select\s+auth\.uid\(\)'
  loop
    new_qual  := replace(p.qual, 'auth.uid()', '(select auth.uid())');
    new_check := replace(p.with_check, 'auth.uid()', '(select auth.uid())');
    execute format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename)
      || coalesce(' using (' || new_qual || ')', '')
      || coalesce(' with check (' || new_check || ')', '');
  end loop;
end $$;

-- 2) Claves foráneas al usuario sin índice: borrar una cuenta recorría la tabla entera.
create index if not exists boot_diag_user_idx           on public.boot_diagnostics(user_id);
create index if not exists prayer_updates_user_idx      on public.prayer_updates(user_id);
create index if not exists testimony_reactions_user_idx on public.testimony_reactions(user_id);
create index if not exists app_feedback_user_idx        on public.app_feedback(user_id);
create index if not exists groups_created_by_idx        on public.groups(created_by);

-- 3) search_path fijo en las dos funciones que no lo tenían.
alter function public.gen_invite_code() set search_path = public;
alter function public.rename_group(bigint, text) set search_path = public;

-- 4) Sin sesión no hace falta llamar a estas funciones (todas validan adentro; esto
--    cierra la puerta antes). Quedan abiertas a propósito peek_group_by_code (la
--    invitación se ve antes de registrarse) y las que usan las políticas
--    (is_admin, is_group_member, is_group_owner, can_see_*, shares_group_with).
do $$
declare
  f record;
begin
  for f in
    select oid::regprocedure as sig
    from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in (
        'admin_overview', 'admin_signups_series', 'admin_onboarding_funnel',
        'admin_landing_funnel', 'admin_store_signals', 'delete_account',
        'follow_group_plan', 'group_prayer_stats', 'group_reading_today',
        'group_reading_week', 'regenerate_invite_code', 'remove_member',
        'rename_group', 'set_group_plan'
      )
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
