-- ============================================================================
-- Lee Tu Biblia — La lectura del grupo cuenta desde que el grupo empezó; orar no es revisar.
-- Migración 0052. Aplicar ANTES de publicar el front que la usa. No depende de 0051, que
-- sigue esperando.
--
-- 1) group_reading_counts: un capítulo leído antes de que el grupo empezara el plan ya no
--    figura como la lectura de hoy.
-- 2) mark_day_since / unmark_day_since: volver a leer con el grupo un día que ya se había
--    leído guarda la marca vieja en el archivo; «Deshacer» la devuelve tal cual.
-- 3) prayer_prayed: cuándo oró cada persona por cada pedido. Privado: solo lo ve ella.
--    «Amén» deja de renovar last_reviewed_at, que es lo que pregunta «¿Cómo sigue?», y
--    la ronda puede empezar por los que hace más que no se oran.
--
-- El front anterior sigue andando igual. Idempotente.
-- ============================================================================

-- La marca (reading_progress.id) que reemplazó a esta al volver a leer. Nulo: se archivó
-- por otra cosa (empezar de nuevo, volver atrás) y «Deshacer» no la toca.
alter table public.reading_archive add column if not exists replaced_by bigint;
create index if not exists reading_archive_replaced_idx
  on public.reading_archive(replaced_by) where replaced_by is not null;

-- p_since: el día en que el grupo empezó el plan. p_on: la fecha LOCAL de la persona.
create or replace function public.mark_day_since(p_plan_id bigint, p_day integer, p_since date, p_on date)
returns void
language plpgsql security definer
set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_on  date := least(p_on, current_date + 1);
  v_row public.reading_progress%rowtype;
begin
  if v_uid is null then
    raise exception 'Sin sesión';
  end if;

  insert into public.reading_progress (user_id, plan_id, day_number, completed_on)
  values (v_uid, p_plan_id, p_day, v_on)
  on conflict (user_id, plan_id, day_number) do nothing;
  if found then
    return;
  end if;

  select * into v_row from public.reading_progress
   where user_id = v_uid and plan_id = p_plan_id and day_number = p_day
   for update;
  -- Ya contaba para el grupo: repetir la marca no cambia nada.
  if not found or v_row.completed_on >= p_since or v_on < p_since then
    return;
  end if;

  insert into public.reading_archive (user_id, plan_id, day_number, completed_on, replaced_by)
  values (v_uid, p_plan_id, p_day, v_row.completed_on, v_row.id);
  update public.reading_progress set completed_on = v_on where id = v_row.id;
end;
$$;
revoke execute on function public.mark_day_since(bigint, integer, date, date) from public, anon;
grant execute on function public.mark_day_since(bigint, integer, date, date) to authenticated;

create or replace function public.unmark_day_since(p_plan_id bigint, p_day integer, p_since date)
returns void
language plpgsql security definer
set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.reading_progress%rowtype;
  v_old public.reading_archive%rowtype;
begin
  if v_uid is null then
    raise exception 'Sin sesión';
  end if;

  select * into v_row from public.reading_progress
   where user_id = v_uid and plan_id = p_plan_id and day_number = p_day
   for update;
  -- Una marca anterior al grupo no es la que se está deshaciendo.
  if not found or v_row.completed_on < p_since then
    return;
  end if;

  select * into v_old from public.reading_archive
   where user_id = v_uid and replaced_by = v_row.id
   order by id desc limit 1;
  if found then
    update public.reading_progress set completed_on = v_old.completed_on where id = v_row.id;
    delete from public.reading_archive where id = v_old.id;
  else
    delete from public.reading_progress where id = v_row.id;
  end if;
end;
$$;
revoke execute on function public.unmark_day_since(bigint, integer, date) from public, anon;
grant execute on function public.unmark_day_since(bigint, integer, date) to authenticated;

-- Igual a 0050, con la fecha también en reading_progress.
create or replace function public.group_reading_counts(p_group_ids bigint[])
returns table (group_id bigint, others integer)
language sql security definer stable set search_path = public as $$
  with me as (
    select id, (now() at time zone coalesce(timezone, 'UTC'))::date as today
    from public.profiles
    where id = auth.uid() and share_reading = true
  ),
  g as (
    select gr.id, gr.plan_id, gr.plan_start_date, me.id as me,
           me.today - gr.plan_start_date + 1 as day
    from public.groups gr
    cross join me
    join public.reading_plans rp on rp.id = gr.plan_id
    where gr.id = any (p_group_ids)
      and public.is_group_member(gr.id)
      and me.today - gr.plan_start_date + 1 between 1 and rp.duration_days
  ),
  sharing as (
    select g.id as gid, p.id as uid, p.id = g.me as mine,
      exists (
        select 1 from public.reading_progress r
        where r.user_id = p.id and r.plan_id = g.plan_id and r.day_number = g.day
          and r.completed_on >= g.plan_start_date
      ) or exists (
        select 1 from public.reading_archive a
        where a.user_id = p.id and a.plan_id = g.plan_id and a.day_number = g.day
          and a.completed_on >= g.plan_start_date
      ) as has_read
    from g
    join public.group_members gm on gm.group_id = g.id
    join public.profiles p on p.id = gm.user_id and p.share_reading = true
  )
  select gid, (count(*) filter (where has_read and not mine))::integer
  from sharing
  group by gid
  having count(*) >= 4;
$$;
revoke execute on function public.group_reading_counts(bigint[]) from public, anon;
grant execute on function public.group_reading_counts(bigint[]) to authenticated;

create table if not exists public.prayer_prayed (
  user_id        uuid not null references auth.users(id) on delete cascade,
  prayer_id      bigint not null references public.prayer_requests(id) on delete cascade,
  last_prayed_at timestamptz not null default now(),
  primary key (user_id, prayer_id)
);
create index if not exists prayer_prayed_prayer_idx on public.prayer_prayed(prayer_id);

alter table public.prayer_prayed enable row level security;
revoke all on public.prayer_prayed from anon, authenticated;
grant select, insert, update on public.prayer_prayed to authenticated;

drop policy if exists "own prayed select" on public.prayer_prayed;
create policy "own prayed select" on public.prayer_prayed
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own prayed insert" on public.prayer_prayed;
create policy "own prayed insert" on public.prayer_prayed
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_see_prayer(prayer_id));
drop policy if exists "own prayed update" on public.prayer_prayed;
create policy "own prayed update" on public.prayer_prayed
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_see_prayer(prayer_id));
