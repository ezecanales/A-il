import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart3, Banknote, CalendarClock, Home as HomeI, Landmark, ListOrdered, Menu, PieChart, Plus, Scale, Settings as Gear, Target, type LucideIcon } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { cloud, demo, supabase } from './lib/backend'
import { Provider, useStore } from './store'
import { Auth, NewPassword, authErr } from './Auth'
import { Field, Form, Modal, Money } from './ui'
import { TxForm } from './forms'
import { Home } from './pages/Home'
import { Transactions } from './pages/Transactions'
import { Salary } from './pages/Salary'
import { Accounts, Bills, Budgets, Debts, Goals, readProfile, Reports, Settings } from './pages/More'
import { parseMoney } from './lib/money'
import type { Tx } from './lib/types'

const NAV: [string, string, LucideIcon][] = [['inicio', 'Inicio', HomeI], ['movimientos', 'Movimientos', ListOrdered], ['salario', 'Salario', Banknote], ['cuentas', 'Cuentas', Landmark], ['fijos', 'Pagos fijos', CalendarClock],
  ['presupuestos', 'Presupuestos', PieChart], ['metas', 'Metas', Target], ['deudas', 'Deudas', Scale], ['reportes', 'Reportes', BarChart3], ['ajustes', 'Ajustes', Gear]]
const read = () => { const h = location.hash.slice(1); return NAV.some(n => n[0] === h) ? h : 'inicio' }
const go = (p: string) => { location.hash = p }

export function App() {
  const [session, setSession] = useState<Session | null>(null), [ready, setReady] = useState(!supabase), [isDemo, setDemo] = useState(false), [recover, setRecover] = useState(false)
  const [urlErr] = useState(() => { const q = new URLSearchParams(location.search).get('error_description') ?? new URLSearchParams(location.hash.slice(1)).get('error_description'); return q ? /expired|invalid/i.test(q) ? 'El enlace venció o ya se usó. Pide uno nuevo.' : authErr(q) : '' })
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY') setRecover(true); setSession(s) })
    return () => data.subscription.unsubscribe()
  }, [])
  const uid = session?.user.id
  const backend = useMemo(() => isDemo ? demo() : uid && supabase ? cloud(supabase, uid) : null, [isDemo, uid])
  const signOut = useCallback(async () => { if (isDemo) setDemo(false); else { await supabase?.auth.signOut({ scope: 'local' }); setSession(null) } history.replaceState(null, '', location.pathname) }, [isDemo])
  if (!ready) return <div className="center"><p className="muted" role="status">Abriendo…</p></div>
  if (recover && session) return <NewPassword done={() => setRecover(false)} />
  if (!backend) return <Auth onDemo={() => setDemo(true)} initialError={urlErr} />
  return <Provider key={isDemo ? 'demo' : uid} backend={backend} email={session?.user.email ?? ''} signOut={signOut} go={go}><Shell /></Provider>
}

function Shell() {
  const { profile, demo: isDemo, signOut } = useStore()
  const [page, setPage] = useState(read), [add, setAdd] = useState(false), [tx, setTx] = useState<Tx | null>(null), [more, setMore] = useState(false)
  useEffect(() => { const f = () => { setPage(read()); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const edit = (t: Tx) => t.payslip_id ? go('salario') : setTx(t)
  const link = ([id, label, I]: typeof NAV[number]) => <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined} onClick={() => setMore(false)}><I size={19} aria-hidden /><span>{label}</span></a>
  const bottom = ['inicio', 'movimientos', 'salario'].map(k => NAV.find(n => n[0] === k)!)
  return <div className="app">
    <nav className="side" aria-label="Secciones"><p className="logo">Añil</p><button className="btn wide" onClick={() => setAdd(true)}><Plus size={18} aria-hidden />Agregar</button>{NAV.map(link)}</nav>
    <main>{isDemo && <div className="demobar"><span>Demo con datos de ejemplo. Lo que cambies se queda en este navegador.</span><button className="link" onClick={signOut}>Salir</button></div>}
      {{ inicio: <Home edit={edit} />, movimientos: <Transactions edit={edit} />, salario: <Salary />, cuentas: <Accounts />, fijos: <Bills />, presupuestos: <Budgets />, metas: <Goals />, deudas: <Debts />, reportes: <Reports />, ajustes: <Settings /> }[page]}</main>
    <nav className="tabs" aria-label="Principal">{link(bottom[0])}{link(bottom[1])}<button className="plus" aria-label="Agregar movimiento" onClick={() => setAdd(true)}><Plus size={24} /></button>{link(bottom[2])}<button onClick={() => setMore(true)} aria-current={!bottom.some(b => b[0] === page) ? 'page' : undefined}><Menu size={19} aria-hidden /><span>Más</span></button></nav>
    {more && <Modal title="Más" onClose={() => setMore(false)}><div className="moregrid">{NAV.filter(n => !bottom.includes(n)).map(link)}</div></Modal>}
    {add && <TxForm onClose={() => setAdd(false)} />}{tx && <TxForm key={tx.id} item={tx} onClose={() => setTx(null)} />}
    {!profile.onboarded && <Welcome />}
  </div>
}
function Welcome() {
  const { data: d, profile, saveProfile, update } = useStore()
  const [name, setName] = useState(profile.full_name), [day, setDay] = useState(''), [gross, setGross] = useState(''), [bal, setBal] = useState<Record<string, string>>({})
  return <Modal title="Prepara tu cuenta" onClose={() => { }}><p className="muted">Son tres datos y puedes cambiarlos después en Ajustes.</p><Form submit="Empezar" onSave={async () => {
    const p = readProfile(name, day, gross)
    for (const a of d.accounts) { const n = bal[a.id]?.trim() ? parseMoney(bal[a.id]) : 0; if (Number.isNaN(n)) throw `Escribe el saldo de ${a.name} solo con números.`; if (n !== a.opening) await update('accounts', a.id, { opening: n }) }
    await saveProfile({ ...p, onboarded: true })
  }}><Field label="Tu nombre"><input value={name} autoComplete="name" onChange={e => setName(e.target.value)} /></Field>
    <div className="two"><Field label="Qué día del mes te pagan"><input inputMode="numeric" placeholder="20" value={day} onChange={e => setDay(e.target.value)} /></Field><Field label="Salario bruto al mes" hint="Si aún no lo sabes, déjalo vacío."><Money value={gross} onChange={setGross} /></Field></div>
    <div className="two">{d.accounts.map(a => <Field key={a.id} label={`${a.name}: cuánto tienes hoy`}><Money value={bal[a.id] ?? ''} onChange={v => setBal({ ...bal, [a.id]: v })} /></Field>)}</div></Form></Modal>
}
