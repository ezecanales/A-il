-- Añil: esquema completo. Pégalo una sola vez en Supabase > SQL Editor > Run.
-- Cada tabla tiene RLS: una persona solo puede leer y escribir sus propias filas.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  payday int not null default 30 check (payday between 1 and 31),
  gross_salary numeric(14,2) not null default 0 check (gross_salary >= 0),
  plan jsonb not null default '{"needs":50,"wants":30,"save":20}',
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('cash','bank','credit')),
  opening numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('income','expense')),
  grp text not null default 'needs' check (grp in ('needs','wants')),
  budget numeric(14,2) not null default 0 check (budget >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  target numeric(14,2) not null check (target > 0),
  due date,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  direction text not null check (direction in ('owe','owed')),
  initial numeric(14,2) not null check (initial > 0),
  due date,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  amount numeric(14,2) not null check (amount > 0),
  day int not null check (day between 1 and 31),
  account_id uuid,
  category_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, account_id) references public.accounts (user_id, id) on delete set null (account_id),
  foreign key (user_id, category_id) references public.categories (user_id, id) on delete set null (category_id)
);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  gross numeric(14,2) not null check (gross >= 0),
  extra numeric(14,2) not null default 0 check (extra >= 0),
  isss numeric(14,2) not null default 0 check (isss >= 0),
  afp numeric(14,2) not null default 0 check (afp >= 0),
  renta numeric(14,2) not null default 0 check (renta >= 0),
  other numeric(14,2) not null default 0 check (other >= 0),
  net numeric(14,2) not null check (net > 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

-- Las llaves (user_id, x_id) impiden enlazar un movimiento a datos de otra persona.
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','expense','transfer','saving','withdraw','debt_pay','debt_collect')),
  amount numeric(14,2) not null check (amount > 0),
  date date not null,
  note text not null default '' check (char_length(note) <= 200),
  account_id uuid not null,
  to_account_id uuid,
  category_id uuid,
  goal_id uuid,
  debt_id uuid,
  recurring_id uuid,
  payslip_id uuid,
  created_at timestamptz not null default now(),
  check (kind <> 'transfer' or (to_account_id is not null and to_account_id <> account_id)),
  check (kind not in ('saving','withdraw') or goal_id is not null),
  foreign key (user_id, account_id) references public.accounts (user_id, id) on delete cascade,
  foreign key (user_id, to_account_id) references public.accounts (user_id, id) on delete cascade,
  foreign key (user_id, category_id) references public.categories (user_id, id) on delete set null (category_id),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete cascade,
  foreign key (user_id, debt_id) references public.debts (user_id, id) on delete set null (debt_id),
  foreign key (user_id, recurring_id) references public.recurring (user_id, id) on delete set null (recurring_id),
  foreign key (user_id, payslip_id) references public.payslips (user_id, id) on delete cascade
);
create index transactions_user_date on public.transactions (user_id, date desc);

-- Seguridad por fila y permisos
alter table public.profiles enable row level security;
create policy "leer mi perfil" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "editar mi perfil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke all on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated;

do $$
declare t text;
begin
  foreach t in array array['accounts','categories','goals','debts','recurring','payslips','transactions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "solo lo mio" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Al registrarse (correo o Google) se crea el perfil con cuentas y categorías iniciales
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''));
  insert into public.accounts (user_id, name, kind) values
    (new.id, 'Banco', 'bank'), (new.id, 'Efectivo', 'cash');
  insert into public.categories (user_id, name, kind, grp) values
    (new.id, 'Salario', 'income', 'needs'), (new.id, 'Aguinaldo y bonos', 'income', 'needs'),
    (new.id, 'Negocio', 'income', 'needs'), (new.id, 'Otros ingresos', 'income', 'needs'),
    (new.id, 'Comida', 'expense', 'needs'), (new.id, 'Transporte', 'expense', 'needs'),
    (new.id, 'Casa y servicios', 'expense', 'needs'), (new.id, 'Teléfono e internet', 'expense', 'needs'),
    (new.id, 'Salud', 'expense', 'needs'), (new.id, 'Estudios', 'expense', 'needs'),
    (new.id, 'Familia', 'expense', 'needs'), (new.id, 'Ropa y cuidado personal', 'expense', 'wants'),
    (new.id, 'Salidas y antojos', 'expense', 'wants'), (new.id, 'Suscripciones', 'expense', 'wants'),
    (new.id, 'Compras', 'expense', 'wants'), (new.id, 'Otros gastos', 'expense', 'wants');
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Eliminar mi propia cuenta con todos los datos
create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
