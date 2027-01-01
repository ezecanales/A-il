import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { expect, test } from 'vitest'
import { demo } from '../src/lib/backend'

const U = '00000000-0000-0000-0000-00000000000a'
test('la base rechaza pagos repetidos y borrar cuentas con movimientos', async () => {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;`)
  for (const f of ['schema', '002_pagos_a_cuotas']) await db.exec(readFileSync(`supabase/${f}.sql`, 'utf8'))
  await db.exec(`insert into auth.users values ('${U}','{}'); set app.uid='${U}'; set role authenticated`)
  const q = async (s: string) => (await db.query<any>(s)).rows
  const [bank] = await q(`select id from accounts where kind='bank'`), [cash] = await q(`select id from accounts where kind='cash'`)
  const [rec] = await q(`insert into recurring (name,amount,day) values ('Internet',30,15) returning id`)
  // Datos previos a la migración, con un pago duplicado: se conservan.
  const old = `insert into transactions (kind,amount,date,account_id,recurring_id) values ('expense',30,'2027-01-15','${bank.id}','${rec.id}')`
  await db.exec(`${old}; ${old}; reset role`)
  await db.exec(readFileSync('supabase/003_pagos_ciclos_y_cuentas.sql', 'utf8'))
  await db.exec('set role authenticated')
  expect((await q('select * from transactions')).length).toBe(2)

  const pay = (due: string) => db.exec(`insert into transactions (kind,amount,date,account_id,recurring_id,due_date) values ('expense',30,'2027-02-15','${bank.id}','${rec.id}','${due}')`)
  await pay('2027-02-15'); await expect(pay('2027-02-15')).rejects.toThrow(/unique/); await pay('2027-03-15')

  await db.exec(`insert into transactions (kind,amount,date,account_id,to_account_id) values ('transfer',200,'2027-02-15','${bank.id}','${cash.id}')`)
  await expect(db.exec(`delete from accounts where id='${cash.id}'`)).rejects.toThrow(/foreign key/)
  await expect(db.exec(`delete from accounts where id='${bank.id}'`)).rejects.toThrow(/foreign key/)
  await db.exec(`update accounts set archived=true where id='${cash.id}'`)
  const [free] = await q(`insert into accounts (name,kind) values ('Vacía','cash') returning id`)
  await db.exec(`delete from accounts where id='${free.id}'`)

  // Eliminar la cuenta de usuario sigue borrando todo.
  await db.exec('select delete_my_account(); reset role')
  expect(await q('select (select count(*) from accounts)::int a, (select count(*) from transactions)::int t')).toEqual([{ a: 0, t: 0 }])
}, 30000)

test('la demo aplica las mismas reglas', async () => {
  const b = demo(), row = { kind: 'expense', amount: 1, date: '2030-01-01', account_id: 'bank', recurring_id: 'r1', due_date: '2030-01-22' }
  await b.insert('transactions', row)
  await expect(b.insert('transactions', row)).rejects.toMatchObject({ code: '23505' })
  await expect(b.remove('accounts', 'cash')).rejects.toMatchObject({ code: '23503' })
})
