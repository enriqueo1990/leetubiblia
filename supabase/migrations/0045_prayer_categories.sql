-- ============================================================================
-- Lee Tu Biblia — Categorías de pedidos de oración.
-- Migración 0045. Aplicar DESPUÉS de 0001/0002.
--
-- Cada persona arma sus propias categorías para ordenar SUS pedidos
-- (p. ej. «Hermanos de la iglesia» → «Familia Pérez» → pedidos).
-- Dos niveles como mucho: una categoría puede tener madre (parent_id), pero la
-- madre no puede tener madre. Más niveles se vuelve engorroso desde el celular.
-- Son privadas: solo el dueño las ve, aunque el pedido esté compartido.
-- Borrar una madre borra sus subcategorías; los pedidos quedan sin categoría.
-- Idempotente: se puede reaplicar sin daño.
-- ============================================================================

create table if not exists public.prayer_categories (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  parent_id   bigint references public.prayer_categories(id) on delete cascade,
  created_at  timestamptz not null default now(),
  constraint prayer_categories_not_self check (parent_id is null or parent_id <> id)
);
create index if not exists prayer_categories_user_idx on public.prayer_categories(user_id);
create index if not exists prayer_categories_parent_idx on public.prayer_categories(parent_id);

-- Dos niveles: la madre tiene que ser de primer nivel y del mismo dueño; y una
-- categoría que ya tiene hijas no puede pasar a ser hija.
create or replace function public.prayer_categories_check_depth()
returns trigger language plpgsql
set search_path = public as $$
begin
  if new.parent_id is not null then
    if not exists (
      select 1 from public.prayer_categories c
      where c.id = new.parent_id and c.user_id = new.user_id and c.parent_id is null
    ) then
      raise exception 'Las categorías tienen dos niveles como mucho';
    end if;
    if exists (select 1 from public.prayer_categories c where c.parent_id = new.id) then
      raise exception 'Una categoría con subcategorías no puede ir dentro de otra';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists prayer_categories_depth on public.prayer_categories;
create trigger prayer_categories_depth
  before insert or update of parent_id, user_id on public.prayer_categories
  for each row execute function public.prayer_categories_check_depth();

alter table public.prayer_categories enable row level security;

drop policy if exists "prayer categories own" on public.prayer_categories;
create policy "prayer categories own" on public.prayer_categories
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- El pedido apunta a su categoría (opcional). Al borrar la categoría, el pedido
-- queda «Sin categoría»: nunca se pierde un pedido por ordenar.
alter table public.prayer_requests
  add column if not exists category_id bigint
    references public.prayer_categories(id) on delete set null;
create index if not exists prayer_category_idx on public.prayer_requests(category_id);

-- Solo se puede poner una categoría propia (RLS de prayer_requests ya limita
-- el update al autor; esto evita colgar el pedido de la categoría de otro).
create or replace function public.prayer_requests_check_category()
returns trigger language plpgsql
set search_path = public as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.prayer_categories c
    where c.id = new.category_id and c.user_id = new.user_id
  ) then
    raise exception 'Categoría inválida';
  end if;
  return new;
end $$;

drop trigger if exists prayer_requests_category on public.prayer_requests;
create trigger prayer_requests_category
  before insert or update of category_id on public.prayer_requests
  for each row execute function public.prayer_requests_check_category();
