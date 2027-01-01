import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { TABLES, type Data, type Profile, type Table } from './types'
import { demoData, demoProfile } from './demo'

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null

export interface Backend {
  demo: boolean
  load(): Promise<{ profile: Profile; data: Data }>
  insert(t: Table, row: any): Promise<any>
  update(t: Table, id: string, patch: any): Promise<void>
  remove(t: Table, id: string): Promise<void>
  saveProfile(p: Partial<Profile>): Promise<void>
}

export function cloud(sb: SupabaseClient, userId: string): Backend {
  const ok = <T,>(r: { data: T; error: any }) => { if (r.error) throw r.error; return r.data }
  // La API devuelve máximo 1000 filas por consulta: se piden por páginas.
  const all = async (t: Table) => {
    const out: any[] = []
    for (let i = 0; ; i += 1000) {
      const rows = ok(await sb.from(t).select('*').order('created_at').order('id').range(i, i + 999)) as any[]
      out.push(...rows)
      if (rows.length < 1000) return out
    }
  }
  return {
    demo: false,
    async load() {
      const [profile, ...rows] = await Promise.all([
        sb.from('profiles').select('*').eq('id', userId).single().then(ok), ...TABLES.map(all)])
      return { profile: profile as Profile, data: Object.fromEntries(TABLES.map((t, i) => [t, rows[i]])) as unknown as Data }
    },
    insert: async (t, row) => ok(await sb.from(t).insert(row).select().single()),
    update: async (t, id, patch) => { ok(await sb.from(t).update(patch).eq('id', id).select('id').single()) },
    remove: async (t, id) => { ok(await sb.from(t).delete().eq('id', id)) },
    saveProfile: async p => { ok(await sb.from('profiles').update(p).eq('id', userId).select('id').single()) },
  }
}

const KEY = 'anil-demo-2'
/** Aplica en memoria las mismas reglas de borrado que tiene la base de datos. */
export function cascade(d: Data, t: Table, id: string): Data {
  const n: any = { ...d, [t]: (d[t] as any[]).filter(r => r.id !== id) }
  const nul = (tb: Table, col: string) => { n[tb] = n[tb].map((r: any) => r[col] === id ? { ...r, [col]: null } : r) }
  if (t === 'accounts') nul('recurring', 'account_id')
  if (t === 'categories') { nul('transactions', 'category_id'); nul('recurring', 'category_id') }
  if (t === 'goals') n.transactions = n.transactions.filter((x: any) => x.goal_id !== id)
  if (t === 'debts') nul('transactions', 'debt_id')
  if (t === 'recurring') nul('transactions', 'recurring_id')
  if (t === 'payslips') n.transactions = n.transactions.filter((x: any) => x.payslip_id !== id)
  return n
}
export function demo(): Backend {
  let s = { profile: demoProfile(), data: demoData() }
  try { const r = localStorage.getItem(KEY); if (r) s = JSON.parse(r) } catch { /* sin almacenamiento */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* sin almacenamiento */ } }
  return {
    demo: true,
    load: async () => structuredClone(s),
    insert: async (t, row) => {
      if (t === 'transactions' && row.recurring_id && row.due_date && s.data.transactions.some(x => x.recurring_id === row.recurring_id && x.due_date === row.due_date)) throw { code: '23505' }
      const r = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() }; (s.data[t] as any[]) = [...s.data[t], r]; save(); return r
    },
    update: async (t, id, patch) => { (s.data[t] as any[]) = (s.data[t] as any[]).map(r => r.id === id ? { ...r, ...patch } : r); save() },
    remove: async (t, id) => {
      if (t === 'accounts' && s.data.transactions.some(x => x.account_id === id || x.to_account_id === id)) throw { code: '23503' }
      s.data = cascade(s.data, t, id); save()
    },
    saveProfile: async p => { s.profile = { ...s.profile, ...p }; save() },
  }
}
export const resetDemo = () => { try { localStorage.removeItem(KEY) } catch { /* sin almacenamiento */ } }
