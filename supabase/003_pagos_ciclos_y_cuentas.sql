-- Ya aplicado en el proyecto. No borra ni cambia movimientos.
begin;
-- Vencimiento que cubre cada pago fijo, y ciclo al que pertenece un salario adelantado.
alter table public.transactions add column due_date date, add column period date;
-- Un mismo vencimiento no se puede pagar dos veces.
create unique index transactions_one_payment_per_due on public.transactions (user_id, recurring_id, due_date)
  where recurring_id is not null and due_date is not null;
-- Las cuentas con movimientos se archivan; la base ya no permite borrarlas.
alter table public.accounts add column archived boolean not null default false;
alter table public.transactions
  drop constraint transactions_user_id_account_id_fkey,
  drop constraint transactions_user_id_to_account_id_fkey,
  add constraint transactions_user_id_account_id_fkey foreign key (user_id, account_id) references public.accounts (user_id, id),
  add constraint transactions_user_id_to_account_id_fkey foreign key (user_id, to_account_id) references public.accounts (user_id, id);
commit;
