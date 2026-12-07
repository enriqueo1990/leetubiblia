-- ============================================================================
-- Lee Tu Biblia — Respuestas de oración que no se comparten.
-- Migración 0046. Aplicar DESPUÉS de 0007 (testimony) y 0045.
--
-- Problema (revisión de legal-privacidad, 2026-12-07): con RLS por fila, los
-- miembros de un grupo pueden leer TODA la fila de un pedido compartido,
-- incluida la columna `testimony` aunque `testimony_shared` sea false. La app no
-- lo muestra, pero el texto viaja a sus teléfonos.
--
-- Regla nueva: `prayer_requests.testimony` guarda SOLO texto compartido con el
-- grupo. Lo que no se comparte (o la respuesta de un pedido privado) vive en
-- `prayer_answer_private`, que solo lee y escribe el autor.
--
-- La regla la hace cumplir un trigger, no la app: cualquier cliente (también
-- las versiones viejas de la app de tienda) que deje `testimony` sin compartir
-- ve cómo el texto se muda solo a la tabla privada. Además, si el pedido deja
-- de ser compartido, cambia de grupo o vuelve a activo, la respuesta deja de
-- mostrarse: lo aprobado para un grupo no pasa a otro sin decidirlo.
--
-- Compatible hacia atrás: las versiones viejas ven `testimony` en null cuando no
-- está compartido y no se rompen. Idempotente: se puede reaplicar sin daño.
-- ============================================================================

create table if not exists public.prayer_answer_private (
  prayer_id   bigint primary key references public.prayer_requests(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  updated_at  timestamptz not null default now()
);
create index if not exists prayer_answer_private_user_idx on public.prayer_answer_private(user_id);

alter table public.prayer_answer_private enable row level security;
revoke all on public.prayer_answer_private from anon;

-- Solo el autor, y solo sobre sus propios pedidos.
drop policy if exists "prayer answer private own" on public.prayer_answer_private;
create policy "prayer answer private own" on public.prayer_answer_private
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.prayer_requests p
      where p.id = prayer_id and p.user_id = (select auth.uid())
    )
  );

-- Hace cumplir la regla en cada UPDATE de un pedido.
-- security definer: escribe en la tabla privada a nombre del dueño del pedido
-- (new.user_id); solo corre sobre filas que el que actualiza ya puede tocar
-- (la RLS de prayer_requests deja actualizar solo al autor).
create or replace function public.prayer_requests_guard_answer()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  -- 1) Deja de mostrarse si el pedido ya no es compartido, cambia de grupo o
  --    vuelve a activo.
  if new.testimony_shared and (
       new.visibility <> 'shared'
    or new.shared_group_id is distinct from old.shared_group_id
    or new.status <> 'answered'
  ) then
    new.testimony_shared := false;
    new.testimony_shared_at := null;
  end if;

  -- 2) Texto sin compartir → a la tabla privada; la columna queda vacía.
  if new.testimony is not null and not new.testimony_shared then
    if char_length(btrim(new.testimony)) > 0 then
      insert into public.prayer_answer_private (prayer_id, user_id, body, updated_at)
      values (new.id, new.user_id, left(btrim(new.testimony), 2000), now())
      on conflict (prayer_id) do update
        set body = excluded.body, updated_at = excluded.updated_at;
    end if;
    new.testimony := null;
  end if;

  -- 3) Si ahora se comparte, la copia privada sobra.
  if new.testimony_shared and new.testimony is not null then
    delete from public.prayer_answer_private where prayer_id = new.id;
  end if;

  return new;
end $$;

drop trigger if exists prayer_requests_guard_answer on public.prayer_requests;
create trigger prayer_requests_guard_answer
  before update on public.prayer_requests
  for each row execute function public.prayer_requests_guard_answer();

-- Mudar lo que ya existe: toda respuesta guardada sin compartir pasa a la tabla
-- privada (el trigger hace el trabajo). La segunda vez no encuentra nada.
update public.prayer_requests
set testimony = testimony
where testimony is not null and not testimony_shared;
