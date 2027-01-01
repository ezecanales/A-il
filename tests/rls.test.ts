import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { expect, test } from 'vitest'

// Ejecuta el esquema real en un Postgres embebido y verifica el aislamiento entre personas.
test('cada persona solo ve y toca lo suyo', async () => {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;`)
  await db.exec(readFileSync('supabase/schema.sql', 'utf8'))
  await db.exec(readFileSync('supabase/002_pagos_a_cuotas.sql', 'utf8'))
  await db.exec(readFileSync('supabase/003_pagos_ciclos_y_cuentas.sql', 'utf8'))
  const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b'
  await db.exec(`insert into auth.users values ('${A}','{"full_name":"Ana"}'),('${B}','{"name":"Beto"}')`)
  const as = (u: string) => db.exec(`reset role; set app.uid='${u}'; set role authenticated`)
  const q = async (s: string) => (await db.query<any>(s)).rows

  await as(A)
  expect(await q('select full_name from profiles')).toEqual([{ full_name: 'Ana' }])
  expect((await q('select * from categories')).length).toBe(16)
  const [acc] = await q(`select id from accounts where kind='bank'`)
  await db.exec(`insert into transactions (kind,amount,date,account_id) values ('expense',5,'2027-01-01','${acc.id}')`)

  await as(B)
  expect((await q('select * from accounts')).length).toBe(2)
  expect((await q('select * from transactions')).length).toBe(0)
  expect((await db.query(`update accounts set name='x' where id='${acc.id}'`)).affectedRows).toBe(0)
  expect((await db.query(`delete from accounts where id='${acc.id}'`)).affectedRows).toBe(0)
  await expect(db.exec(`insert into transactions (kind,amount,date,account_id) values ('expense',5,'2027-01-01','${acc.id}')`)).rejects.toThrow()
  await expect(db.exec(`insert into accounts (user_id,name,kind) values ('${A}','x','cash')`)).rejects.toThrow()

  await db.exec(`reset role; set app.uid=''; set role anon`)
  await expect(db.query('select * from transactions')).rejects.toThrow()
  await expect(db.query('select delete_my_account()')).rejects.toThrow()

  await as(A)
  const [cat] = await q(`select id from categories where name='Comida'`)
  await db.exec(`update transactions set category_id='${cat.id}'; delete from categories where id='${cat.id}'`)
  expect(await q('select category_id from transactions')).toEqual([{ category_id: null }])
  await db.exec('select delete_my_account()')
  await db.exec('reset role')
  expect(await q('select count(*)::int n from accounts')).toEqual([{ n: 2 }])
  expect(await q('select count(*)::int n from transactions')).toEqual([{ n: 0 }])
}, 30000)
