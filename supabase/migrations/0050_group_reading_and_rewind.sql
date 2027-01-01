-- ============================================================================
-- Lee Tu Biblia — La lectura del grupo, bien contada; volver atrás sin perder días.
-- Migración 0050. Aplicar DESPUÉS de 0049 y ANTES de publicar el front que la usa.
--
-- 1) archive_days_from: volver a un día anterior del plan archiva las marcas de ahí
--    en adelante (reading_archive), en vez de borrarlas: los días con la Biblia no bajan.
-- 2) group_reading_counts: cuántas OTRAS personas leyeron la lectura de hoy DEL GRUPO
--    (antes: cualquier lectura del día). Un número, sin nombres, y solo si comparten su
--    lectura cuatro personas o más: con menos, el número señala a alguien.
-- 3) group_last_read: para quien lidera, hace cuántos días leyó cada persona que
--    comparte (hasta 6). Reemplaza la semana día por día.
-- 4) set_group_plan: cambiar o quitar el plan ya no saca a nadie de la lectura.
--
-- El front anterior sigue andando: group_reading_today y group_reading_week no se
-- tocan acá; se retiran en 0051. Idempotente.
-- ============================================================================

create or replace function public.archive_days_from(p_plan_id bigint, p_from integer)
returns void
language plpgsql security definer
set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sin sesión';
  end if;
  if p_from is null or p_from < 1 then
    raise exception 'Día inválido';
  end if;

  with gone as (
    delete from public.reading_progress
     where user_id = v_uid and plan_id = p_plan_id and day_number >= p_from
    returning day_number, completed_on
  )
  insert into public.reading_archive (user_id, plan_id, day_number, completed_on)
  select v_uid, p_plan_id, day_number, completed_on from gone;
end;
$$;
revoke execute on function public.archive_days_from(bigint, integer) from public, anon;
grant execute on function public.archive_days_from(bigint, integer) to authenticated;

-- El día del grupo se cuenta con la fecha de quien mira: es la lectura que ve en pantalla.
-- Recíproco, como siempre: quien no comparte su lectura no recibe el número.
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

-- days_ago: 0 = hoy. Más de 6 días o nunca: la persona no aparece (no se dice nada).
create or replace function public.group_last_read(p_group_id bigint)
returns table (user_id uuid, days_ago integer)
language sql security definer stable set search_path = public as $$
  select x.id, greatest(0, x.today - x.last)::integer
  from (
    select p.id,
      (now() at time zone coalesce(p.timezone, 'UTC'))::date as today,
      greatest(
        (select max(r.completed_on) from public.reading_progress r where r.user_id = p.id),
        (select max(a.completed_on) from public.reading_archive a where a.user_id = p.id)
      ) as last
    from public.group_members gm
    join public.profiles p on p.id = gm.user_id
    where gm.group_id = p_group_id
      and p.share_reading = true
      and public.is_group_owner(p_group_id)
      and (select share_reading from public.profiles where id = auth.uid()) = true
  ) x
  where x.today - x.last <= 6;
$$;
revoke execute on function public.group_last_read(bigint) from public, anon;
grant execute on function public.group_last_read(bigint) to authenticated;

-- Igual a 0028, sin apagar el seguimiento: quien leía con el grupo sigue leyendo con el
-- grupo; quien no se había sumado, tampoco queda sumado.
create or replace function public.set_group_plan(
  p_group_id bigint,
  p_plan_id bigint,
  p_start_date date default null
)
returns void
language plpgsql security definer
set search_path = public as $$
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'Solo el administrador puede elegir el plan del grupo';
  end if;

  if p_plan_id is null then
    update public.groups
       set plan_id = null, plan_start_date = null
     where id = p_group_id;
  else
    update public.groups
       set plan_id = p_plan_id,
           plan_start_date = coalesce(p_start_date, current_date)
     where id = p_group_id;
  end if;
end;
$$;
