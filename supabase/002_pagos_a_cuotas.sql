-- Ya aplicado en el proyecto. starts: primer vencimiento que cuenta.
-- installments: total de cuotas (null = se repite sin fin). paid_before: cuotas pagadas antes de usar la app.
alter table public.recurring
  add column starts date,
  add column installments int check (installments between 1 and 600),
  add column paid_before int not null default 0,
  add constraint recurring_paid_before check (paid_before >= 0 and (installments is null or paid_before <= installments));
