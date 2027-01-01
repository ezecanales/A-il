import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cascade, type Backend } from './lib/backend'
import type { Data, Profile, Row, Table } from './lib/types'
import { cycleOf, today, type Cycle } from './lib/cycle'
import { withDue } from './lib/calc'

interface Store {
  data: Data; profile: Profile; cycle: Cycle; demo: boolean; email: string
  insert<T extends Table>(t: T, row: Omit<Row<T>, 'id'>): Promise<Row<T>>
  update<T extends Table>(t: T, id: string, patch: Partial<Row<T>>): Promise<void>
  remove(t: Table, id: string): Promise<void>
  saveProfile(p: Partial<Profile>): Promise<void>
  signOut(): void; toast(m: string): void; go(page: string): void
}
const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)
export const errText = (e: any) => !navigator.onLine ? 'No hay conexión a internet. Revisa tu red e intenta de nuevo.'
  : e?.code === '23505' ? 'Ese pago ya estaba registrado.'
  : e?.code === '23503' ? 'No se puede eliminar porque tiene movimientos.'
  : `No se pudo guardar. ${e?.message ?? 'Intenta de nuevo.'}`

export function Provider({ backend, email, signOut, go, children }: { backend: Backend; email: string; signOut(): void; go(p: string): void; children: ReactNode }) {
  const [s, set] = useState<{ profile: Profile; data: Data } | null>(null)
  const [err, setErr] = useState(''), [msg, setMsg] = useState('')
  const load = useCallback(async () => {
    try { const r = await backend.load(); set({ ...r, data: withDue(r.data, r.profile.payday) }); setErr('') } catch (e: any) { setErr(e?.message ?? 'Error de conexión') }
  }, [backend])
  useEffect(() => { load() }, [load])
  // Al volver a la app se actualizan los datos registrados desde otro dispositivo.
  useEffect(() => {
    if (backend.demo) return
    const f = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [backend, load])
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(''), 3500); return () => clearTimeout(t) } }, [msg])

  const v = useMemo<Store | null>(() => s && {
    ...s, demo: backend.demo, email, signOut, go, toast: setMsg, cycle: cycleOf(today(), s.profile.payday),
    insert: async (t, row) => {
      const r = await backend.insert(t, row)
      set(o => o && { ...o, data: { ...o.data, [t]: [...o.data[t], r] } })
      return r
    },
    update: async (t, id, patch) => {
      await backend.update(t, id, patch)
      set(o => o && { ...o, data: { ...o.data, [t]: (o.data[t] as any[]).map(r => r.id === id ? { ...r, ...patch } : r) } })
    },
    remove: async (t, id) => { await backend.remove(t, id); set(o => o && { ...o, data: cascade(o.data, t, id) }) },
    saveProfile: async p => { await backend.saveProfile(p); set(o => o && { ...o, profile: { ...o.profile, ...p } }) },
  }, [s, backend, email, signOut, go])

  if (!v) return <div className="center">{err
    ? <><p>No se pudieron cargar tus datos.</p><p className="muted">{err}</p><button className="btn" onClick={load}>Reintentar</button> <button className="btn ghost" onClick={signOut}>Salir</button></>
    : <p className="muted" role="status">Cargando tus cuentas…</p>}</div>
  return <Ctx.Provider value={v}>{children}<div className="toast" role="status" data-on={!!msg}>{msg}</div></Ctx.Provider>
}
