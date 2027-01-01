-- ============================================================
-- Lee Tu Biblia — MIGRACIONES PENDIENTES (staging incremental).
-- Pendiente: 0049.
--
-- Cuando agregues una migración nueva y todavía no la corriste, pegá acá su
-- contenido y aplicalo en el SQL Editor. Después volvé a vaciar este archivo
-- (o regenerá todo con: node scripts/bundle-migrations.mjs).
-- Para un deploy desde cero usá _apply_all.sql.
-- ============================================================


-- ===== 0049_second_plan_and_restart.sql =====
-- ============================================================================
-- Lee Tu Biblia — Un segundo plan, y volver a empezar un plan a medio camino.
-- Migración 0049. Aplicar DESPUÉS de 0048.
--
-- 1) profiles.second_plan_id: un plan más, al lado del principal. Se lee desde
--    «También hoy» y va al ritmo de la persona (el próximo día sin leer), por eso
--    no lleva fecha de inicio. Marca en reading_progress como cualquier plan.
-- 2) reading_archive: los días leídos de una vuelta anterior. Empezar de nuevo
--    libera reading_progress, pero esas fechas siguen contando para la racha, el
--    calendario, el total de días y la semana del grupo.
-- 3) restart_plan: archiva, borra y mueve la fecha de inicio en una sola
--    transacción: nunca queda a medias.
--
-- El front tolera que falte (no ofrece ninguna de las dos cosas). Idempotente.
-- ============================================================================

alter table public.profiles
  add column if not exists second_plan_id bigint references public.reading_plans(id) on delete set null;

create table if not exists public.reading_archive (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  plan_id      bigint not null references public.reading_plans(id) on delete cascade,
  day_number   integer not null,
  completed_on date not null,
  archived_at  timestamptz not null default now()
);
create index if not exists reading_archive_user_date_idx on public.reading_archive(user_id, completed_on);
create index if not exists reading_archive_plan_idx on public.reading_archive(plan_id);
create index if not exists profiles_second_plan_idx on public.profiles(second_plan_id);

alter table public.reading_archive enable row level security;

-- Solo lectura para la persona: las filas las escribe restart_plan.
drop policy if exists "own reading archive" on public.reading_archive;
create policy "own reading archive" on public.reading_archive
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.reading_archive from anon, authenticated;
grant select on public.reading_archive to authenticated;

-- p_second = true: es el segundo plan (no toca el principal ni su fecha).
-- p_start: la fecha LOCAL de la persona, que es el día 1.
create or replace function public.restart_plan(p_plan_id bigint, p_start date, p_second boolean default false)
returns void
language plpgsql security definer
set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sin sesión';
  end if;
  if p_start is null or p_start not between current_date - 1 and current_date + 1 then
    raise exception 'Fecha de inicio inválida';
  end if;

  if p_second then
    perform 1 from public.profiles where id = v_uid and second_plan_id = p_plan_id for update;
  else
    perform 1 from public.profiles
      where id = v_uid and exists (select 1 from public.reading_plans where id = p_plan_id)
      for update;
  end if;
  if not found then
    raise exception 'Plan inválido';
  end if;

  with gone as (
    delete from public.reading_progress
     where user_id = v_uid and plan_id = p_plan_id
    returning day_number, completed_on
  )
  insert into public.reading_archive (user_id, plan_id, day_number, completed_on)
  select v_uid, p_plan_id, day_number, completed_on from gone;

  if not p_second then
    update public.profiles
       set active_plan_id  = p_plan_id,
           plan_start_date = p_start,
           plan_cycle      = plan_cycle + 1,
           second_plan_id  = nullif(second_plan_id, p_plan_id)
     where id = v_uid;
  end if;
end;
$$;
revoke execute on function public.restart_plan(bigint, date, boolean) from public, anon;
grant execute on function public.restart_plan(bigint, date, boolean) to authenticated;

-- El pulso del grupo cuenta también lo archivado: quien leyó y después volvió a
-- empezar su plan no aparece como si no hubiera leído. Iguales a 0030, salvo eso.
create or replace function public.group_reading_today(p_group_id bigint)
returns table (user_id uuid, has_read boolean)
language sql security definer stable set search_path = public as $$
  select p.id,
    exists (
      select 1 from public.reading_progress rp
      where rp.user_id = p.id
        and rp.completed_on = (now() at time zone coalesce(p.timezone, 'UTC'))::date
    ) or exists (
      select 1 from public.reading_archive ra
      where ra.user_id = p.id
        and ra.completed_on = (now() at time zone coalesce(p.timezone, 'UTC'))::date
    ) as has_read
  from public.group_members gm
  join public.profiles p on p.id = gm.user_id
  where gm.group_id = p_group_id
    and p.share_reading = true
    and public.is_group_member(p_group_id)
    and (select share_reading from public.profiles where id = auth.uid()) = true;
$$;

create or replace function public.group_reading_week(p_group_id bigint)
returns table (user_id uuid, week boolean[])
language sql security definer stable set search_path = public as $$
  select p.id,
    (
      select array_agg(
        exists (
          select 1 from public.reading_progress rp
          where rp.user_id = p.id
            and rp.completed_on
              = (now() at time zone coalesce(p.timezone, 'UTC'))::date - (6 - d.i)
        ) or exists (
          select 1 from public.reading_archive ra
          where ra.user_id = p.id
            and ra.completed_on
              = (now() at time zone coalesce(p.timezone, 'UTC'))::date - (6 - d.i)
        )
        order by d.i
      )
      from generate_series(0, 6) as d(i)
    ) as week
  from public.group_members gm
  join public.profiles p on p.id = gm.user_id
  where gm.group_id = p_group_id
    and p.share_reading = true
    and public.is_group_owner(p_group_id)
    and (select share_reading from public.profiles where id = auth.uid()) = true;
$$;
