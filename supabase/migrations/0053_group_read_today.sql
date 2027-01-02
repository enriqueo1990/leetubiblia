-- ============================================================================
-- Lee Tu Biblia — En el grupo se ve quiénes ya leyeron hoy.
-- Migración 0053. Aplicar ANTES de publicar el front que la usa.
--
-- group_read_today: por cada grupo mío, las OTRAS personas que comparten su lectura
-- (profiles.share_reading) y ya leyeron hoy. Reemplaza al número de group_reading_counts,
-- que pedía cuatro personas compartiendo y casi ningún grupo llegaba a verlo.
--
--   · Grupo con plan en curso: cuenta la lectura de hoy del grupo.
--   · Grupo sin plan (cada persona con su lectura), o con el plan ya terminado o que
--     todavía no empezó: cuenta cualquier lectura de la Biblia marcada hoy. No dice cuál.
--
-- Solo viaja quién SÍ leyó. De quien no aparece no se sabe si no leyó o si no comparte.
-- Recíproco: quien no comparte la suya no recibe nada.
--
-- No toca datos ni funciones anteriores. Idempotente.
-- ============================================================================

create or replace function public.group_read_today(p_group_ids bigint[])
returns table (group_id bigint, user_id uuid)
language sql security definer stable set search_path = public as $$
  with me as (
    select id, (now() at time zone coalesce(timezone, 'UTC'))::date as today
    from public.profiles
    where id = auth.uid() and share_reading = true
  ),
  g as (
    select gr.id, me.id as me, gr.plan_id, gr.plan_start_date,
           me.today - gr.plan_start_date + 1 as day,
           -- null (sin plan) no es true: cae en «cada persona con su lectura».
           (rp.id is not null and me.today - gr.plan_start_date + 1 between 1 and rp.duration_days) is true as together
    from public.groups gr
    cross join me
    left join public.reading_plans rp on rp.id = gr.plan_id
    where gr.id = any (p_group_ids)
      and public.is_group_member(gr.id)
  ),
  other as (
    select g.*, p.id as uid, (now() at time zone coalesce(p.timezone, 'UTC'))::date as their_today
    from g
    join public.group_members gm on gm.group_id = g.id and gm.user_id <> g.me
    join public.profiles p on p.id = gm.user_id and p.share_reading = true
  )
  select o.id, o.uid
  from other o
  where exists (
    select 1 from public.reading_progress r
    where r.user_id = o.uid
      and case when o.together
        then r.plan_id = o.plan_id and r.day_number = o.day and r.completed_on >= o.plan_start_date
        else r.completed_on = o.their_today
      end
  ) or exists (
    select 1 from public.reading_archive a
    where a.user_id = o.uid
      and case when o.together
        then a.plan_id = o.plan_id and a.day_number = o.day and a.completed_on >= o.plan_start_date
        else a.completed_on = o.their_today
      end
  );
$$;
revoke execute on function public.group_read_today(bigint[]) from public, anon;
grant execute on function public.group_read_today(bigint[]) to authenticated;
