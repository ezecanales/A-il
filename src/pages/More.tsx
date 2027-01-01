import { useState } from 'react'
import { useStore, errText } from '../store'
import { Chart, Empty, Field, Form, Head, Meter, Modal, Money } from '../ui'
import { AccountForm, CategoryForm, DebtForm, GoalForm, RecurringForm, TxForm } from '../forms'
import { accountBalance, bills, byCategory, cashTotal, debtLeft, goalSaved, lastDue, netWorth, nextDue, openAccounts, plan, totals } from '../lib/calc'
import { long, shift, short, today, daysBetween } from '../lib/cycle'
import { parseMoney, round2, sum, usd } from '../lib/money'
import { CatIcon } from '../icon'
import { BillList } from './Home'
import { CyclePick } from './Transactions'
import { exportCsv, exportJson } from '../lib/export'
import { supabase, resetDemo } from '../lib/backend'
import type { Account, Category, Debt, Goal, Recurring, Tx } from '../lib/types'

type Open<T> = T | 'new' | null
const it = <T,>(o: Open<T>) => o === 'new' || !o ? undefined : o as T

export function Accounts() {
  const { data: d, update, toast } = useStore(), old = d.accounts.filter(a => a.archived), [o, set] = useState<Open<Account>>(null), [tr, setTr] = useState(false)
  return <><Head title="Cuentas">{openAccounts(d).length > 1 && <button className="btn ghost" onClick={() => setTr(true)}>Transferir</button>}<button className="btn" onClick={() => set('new')}>Nueva cuenta</button></Head>
    <p className="total-line"><span>Total en cuentas</span><strong>{usd(cashTotal(d))}</strong></p>
    <ul className="list">{openAccounts(d).map(a => { const b = accountBalance(d, a); return <li key={a.id}><button className="main tx" onClick={() => set(a)}><span className="grow"><strong>{a.name}</strong><small>{{ bank: 'Banco', cash: 'Efectivo', credit: 'Tarjeta de crédito' }[a.kind]}</small></span><span className={`amt ${b < 0 ? 'bad' : ''}`}>{usd(b)}</span></button></li> })}</ul>
    {old.length > 0 && <section><h2>Archivadas</h2><ul className="list">{old.map(a => <li key={a.id}><div className="main"><strong>{a.name}</strong></div><button className="btn small ghost" onClick={async () => { try { await update('accounts', a.id, { archived: false }); toast('Cuenta reactivada') } catch (e) { toast(errText(e)) } }}>Reactivar</button></li>)}</ul></section>}
    {o && <AccountForm item={it(o)} onClose={() => set(null)} />}{tr && <TxForm preset={{ kind: 'transfer' }} onClose={() => setTr(false)} />}</>
}
export function Budgets() {
  const { data: d, cycle } = useStore(), [o, set] = useState<Open<Category>>(null), [c, setC] = useState(cycle)
  const spent = byCategory(d, c), cats = d.categories.filter(x => x.kind === 'expense'), withB = cats.filter(x => x.budget > 0), rest = cats.filter(x => !x.budget)
  const of = (id: string) => spent.find(s => s.id === id)?.total ?? 0, tb = sum(withB.map(x => x.budget)), ts = sum(withB.map(x => of(x.id)))
  return <><Head title="Presupuestos"><CyclePick value={c} set={setC} /><button className="btn" onClick={() => set('new')}>Nueva categoría</button></Head>
    {tb > 0 && <p className="total-line"><span>Usado de tu presupuesto</span><strong>{usd(ts)} de {usd(tb)}</strong></p>}
    <section>{withB.length ? withB.map(x => { const s = of(x.id), left = round2(x.budget - s); return <button className="bar tap" key={x.id} onClick={() => set(x)}><span>{x.name}</span><span>{usd(s)} de {usd(x.budget)}</span><Meter value={s} max={x.budget} label={x.name} warn /><small className={left < 0 ? 'bad' : ''}>{left < 0 ? `Te pasaste por ${usd(-left)}` : `Quedan ${usd(left)}`}</small></button> })
      : <Empty>Toca una categoría de abajo y ponle un límite por ciclo.</Empty>}</section>
    {rest.length > 0 && <section><h2>Sin límite</h2><ul className="list">{rest.map(x => <li key={x.id}><button className="main tx" onClick={() => set(x)}><CatIcon names={[x.name]} /><span className="grow"><strong>{x.name}</strong><small>{x.grp === 'needs' ? 'Necesidad' : 'Gusto'}</small></span><span className="amt">{usd(of(x.id))}</span></button></li>)}</ul></section>}
    <section><h2>Categorías de ingreso</h2><ul className="list">{d.categories.filter(x => x.kind === 'income').map(x => <li key={x.id}><button className="main" onClick={() => set(x)}><strong>{x.name}</strong></button></li>)}</ul></section>
    {o && <CategoryForm item={it(o)} onClose={() => set(null)} />}</>
}
export function Goals() {
  const { data: d } = useStore(), [o, set] = useState<Open<Goal>>(null), [tx, setTx] = useState<Partial<Tx> | null>(null)
  return <><Head title="Metas de ahorro"><button className="btn" onClick={() => set('new')}>Nueva meta</button></Head>
    {!d.goals.length && <Empty>Crea tu primera meta. Un fondo de emergencia es un buen comienzo.</Empty>}
    {d.goals.map(g => { const s = goalSaved(d, g), left = Math.max(0, round2(g.target - s)), months = g.due ? Math.max(1, Math.ceil(daysBetween(today(), g.due) / 30.4)) : 0
      return <section className="item" key={g.id}><div className="sh"><h2>{g.name}</h2><button className="link" onClick={() => set(g)}>Editar</button></div>
        <p className="mid">{usd(s)} <span>de {usd(g.target)}</span></p><Meter value={s} max={g.target} label={g.name} />
        <p className="muted">{left === 0 ? 'Meta cumplida.' : g.due ? g.due < today() ? `Faltan ${usd(left)}. La fecha era el ${long(g.due)}.` : `Aparta ${usd(Math.ceil(left / months * 100) / 100)} al mes para llegar el ${long(g.due)}.` : `Faltan ${usd(left)}.`}</p>
        <div className="row"><button className="btn small" onClick={() => setTx({ kind: 'saving', goal_id: g.id })}>Aportar</button>{s > 0 && <button className="btn small ghost" onClick={() => setTx({ kind: 'withdraw', goal_id: g.id })}>Retirar</button>}</div></section> })}
    {o && <GoalForm item={it(o)} onClose={() => set(null)} />}{tx && <TxForm preset={tx} onClose={() => setTx(null)} />}</>
}
export function Debts() {
  const { data: d } = useStore(), [o, set] = useState<Open<Debt>>(null), [tx, setTx] = useState<Partial<Tx> | null>(null)
  const part = (dir: 'owe' | 'owed') => d.debts.filter(x => x.direction === dir)
  return <><Head title="Deudas y préstamos"><button className="btn" onClick={() => set('new')}>Nueva deuda</button></Head>
    {!d.debts.length && <Empty>Anota aquí lo que debes y lo que te deben. Cada abono baja el saldo solo.</Empty>}
    {(['owe', 'owed'] as const).map(dir => part(dir).length > 0 && <div key={dir}><p className="total-line"><span>{dir === 'owe' ? 'Debes en total' : 'Te deben en total'}</span><strong>{usd(sum(part(dir).map(x => debtLeft(d, x))))}</strong></p>
      {part(dir).map(x => { const left = debtLeft(d, x); return <section className="item" key={x.id}><div className="sh"><h2>{x.name}</h2><button className="link" onClick={() => set(x)}>Editar</button></div>
        <p className="mid">{left <= 0 ? 'Saldada' : <>{usd(left)} <span>por {dir === 'owe' ? 'pagar' : 'cobrar'} de {usd(x.initial)}</span></>}</p><Meter value={x.initial - left} max={x.initial} label={x.name} />
        {x.due && left > 0 && <p className={x.due < today() ? 'bad' : 'muted'}>{x.due < today() ? 'Venció' : 'Vence'} el {long(x.due)}.</p>}
        {left > 0 && <div className="row"><button className="btn small" onClick={() => setTx({ kind: dir === 'owe' ? 'debt_pay' : 'debt_collect', debt_id: x.id })}>{dir === 'owe' ? 'Abonar' : 'Registrar cobro'}</button></div>}</section> })}</div>)}
    {o && <DebtForm item={it(o)} onClose={() => set(null)} />}{tx && <TxForm preset={tx} onClose={() => setTx(null)} />}</>
}
export function Bills() {
  const { data: d, cycle, profile } = useStore(), [o, set] = useState<Open<Recurring>>(null)
  const all = d.recurring.map(r => { const p = plan(d, r); return { r, p, next: nextDue(d, r, profile.payday) } })
  const live = all.filter(x => x.p?.left !== 0), parts = live.filter(x => x.p), done = all.filter(x => x.p?.left === 0)
  const now = new Set(bills(d, cycle).map(b => b.id)), later = live.filter(x => !now.has(x.r.id)).sort((a, b) => a.next.localeCompare(b.next))
  return <><Head title="Pagos fijos"><button className="btn" onClick={() => set('new')}>Nuevo pago fijo</button></Head>
    {!all.length && <Empty>Agrega internet, teléfono, la ayuda en casa o algo que sacaste a cuotas. Se apartan de tu dinero libre hasta que los marques como pagados.</Empty>}
    {live.length > 0 && <><p className="total-line"><span>Cada mes se van</span><strong>{usd(sum(live.map(x => x.r.amount)))}</strong></p>
      <section><h2>Este ciclo</h2><BillList onEdit={id => set(d.recurring.find(r => r.id === id)!)} /></section></>}
    {later.length > 0 && <section><h2>Más adelante</h2><ul className="list">{later.map(({ r, p, next }) => <li key={r.id}><button className="main tx" onClick={() => set(r)}><CatIcon names={[r.name, d.categories.find(c => c.id === r.category_id)?.name]} /><span className="grow"><strong>{r.name}</strong><small>{p && `Cuota ${p.paid + 1} de ${p.total}. `}Vence el {long(next)}</small></span><span className="amt">{usd(r.amount)}</span></button></li>)}</ul></section>}
    {parts.length > 0 && <section><div className="sh"><h2>Compras a cuotas</h2><span>Debes {usd(sum(parts.map(x => x.p!.owed)))}</span></div>
      {parts.map(({ r, p }) => <button className="bar tap" key={r.id} onClick={() => set(r)}><span>{r.name}</span><span>{p!.paid} de {p!.total} cuotas</span><Meter value={p!.paid} max={p!.total} label={r.name} /><small>Faltan {usd(p!.owed)}. Terminas el {long(lastDue(d, r, profile.payday, p!.left))}.</small></button>)}</section>}
    {done.length > 0 && <section><h2>Terminadas</h2><ul className="list">{done.map(({ r, p }) => <li key={r.id}><button className="main tx" onClick={() => set(r)}><span className="grow"><strong>{r.name}</strong><small>{p!.total} cuotas pagadas</small></span><span className="amt">{usd(round2(r.amount * p!.total))}</span></button></li>)}</ul></section>}
    {o && <RecurringForm item={it(o)} onClose={() => set(null)} />}</>
}
export function Reports() {
  const { data: d, cycle, profile } = useStore(), [n, setN] = useState(6), [c, setC] = useState(cycle)
  const cs = Array.from({ length: n }, (_, i) => shift(cycle, i - n + 1, profile.payday)), ts = cs.map(x => totals(d, x)), labels = cs.map(x => short(x.start))
  const cats = byCategory(d, c), t = totals(d, c), prev = byCategory(d, shift(c, -1, profile.payday)), used = ts.filter(x => x.income || x.expense)
  const avg = (k: 'income' | 'expense' | 'saved') => used.length ? round2(sum(used.map(x => x[k])) / used.length) : 0
  return <><Head title="Reportes"><select aria-label="Periodo" value={n} onChange={e => setN(Number(e.target.value))}><option value={3}>Últimos 3 ciclos</option><option value={6}>Últimos 6 ciclos</option><option value={12}>Últimos 12 ciclos</option></select></Head>
    <dl className="figures three"><div><dt>Ingreso promedio</dt><dd>{usd(avg('income'))}</dd></div><div><dt>Gasto promedio</dt><dd>{usd(avg('expense'))}</dd></div><div><dt>Ahorro promedio</dt><dd>{usd(avg('saved'))}</dd></div></dl>
    <section><h2>Ingresos y gastos por ciclo</h2><Chart title="Ingresos y gastos por ciclo" labels={labels} series={[{ name: 'Ingresos', color: 'var(--s1)', values: ts.map(x => x.income) }, { name: 'Gastos', color: 'var(--s2)', values: ts.map(x => x.expense) }]} /></section>
    <section><h2>Patrimonio al cierre de cada ciclo</h2><Chart line title="Patrimonio por ciclo" labels={labels} series={[{ name: 'Patrimonio', color: 'var(--s1)', values: cs.map(x => netWorth(d, x.end < today() ? x.end : today())) }]} /></section>
    <section><div className="sh"><h2>Gasto por categoría</h2><CyclePick value={c} set={setC} /></div>
      {cats.length ? <div className="scroll"><table><thead><tr><th>Categoría</th><th>Gastado</th><th>Del total</th><th>Cambio</th></tr></thead><tbody>{cats.map(x => { const df = round2(x.total - (prev.find(p => p.id === x.id)?.total ?? 0)); return <tr key={x.id}><td>{x.name}</td><td>{usd(x.total)}</td><td>{Math.round(x.total / t.expense * 100)} %</td><td>{df === 0 ? 'Igual' : `${usd(Math.abs(df))} ${df > 0 ? 'más' : 'menos'}`}</td></tr> })}</tbody></table></div> : <Empty>Sin gastos en este ciclo.</Empty>}{cats.length > 0 && <p className="muted">El cambio compara con el ciclo anterior.</p>}</section></>
}
export function Settings() {
  const { data: d, profile, saveProfile, toast, email, demo, signOut } = useStore()
  const [name, setName] = useState(profile.full_name), [day, setDay] = useState(String(profile.payday)), [gross, setGross] = useState(profile.gross_salary ? profile.gross_salary.toFixed(2) : '')
  const [pw, setPw] = useState(''), [theme, setT] = useState(getTheme()), [del, setDel] = useState(false), [word, setWord] = useState('')
  return <><Head title="Ajustes"><button className="btn ghost" onClick={signOut}>{demo ? 'Salir de la demo' : 'Cerrar sesión'}</button></Head>
    <section className="narrow"><h2>Perfil y salario</h2><Form submit="Guardar cambios" onSave={async () => { await saveProfile(readProfile(name, day, gross)); toast('Cambios guardados'); throw '' }}>
      <Field label="Nombre"><input value={name} maxLength={80} autoComplete="name" onChange={e => setName(e.target.value)} /></Field>
      <div className="two"><Field label="Día de pago" hint="Tus ciclos empiezan ese día."><input inputMode="numeric" value={day} onChange={e => setDay(e.target.value)} /></Field><Field label="Salario bruto al mes" hint="Antes de ISSS, AFP y renta."><Money value={gross} onChange={setGross} /></Field></div></Form></section>
    <section className="narrow"><h2>Apariencia</h2><div className="seg" role="group" aria-label="Tema">{[['dark', 'Oscuro'], ['light', 'Claro'], ['auto', 'Automático']].map(([k, l]) => <button key={k} aria-pressed={theme === k} onClick={() => { setTheme(k); setT(k) }}>{l}</button>)}</div></section>
    <section className="narrow"><h2>Tus datos</h2><p className="muted">Descarga una copia cuando quieras.</p><div className="row"><button className="btn ghost" onClick={() => exportCsv(d, d.transactions, toast)}>Movimientos en CSV</button><button className="btn ghost" onClick={() => exportJson(d, toast)}>Respaldo completo</button>{demo && <button className="btn ghost" onClick={() => { resetDemo(); location.reload() }}>Reiniciar la demo</button>}</div></section>
    {!demo && <><section className="narrow"><h2>Acceso</h2><p className="muted">Entras como {email}.</p><Form submit="Cambiar contraseña" onSave={async () => { if (pw.length < 8) throw 'Usa al menos 8 caracteres.'; const { error } = await supabase!.auth.updateUser({ password: pw }); if (error) throw error; setPw(''); toast('Contraseña cambiada'); throw '' }}><Field label="Contraseña nueva" hint="Si entras con Google, aquí puedes crear una."><input type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} /></Field></Form></section>
      <section className="narrow"><h2>Eliminar cuenta</h2><p className="muted">Borra tu acceso y todos tus datos para siempre.</p><button className="btn ghost" onClick={() => setDel(true)}>Eliminar mi cuenta</button></section></>}
    {del && <Modal title="Eliminar mi cuenta" onClose={() => setDel(false)}><p>Se borran tus cuentas, movimientos, metas y salarios. No hay forma de recuperarlos.</p><Form submit="Eliminar para siempre" onSave={async () => { if (word.trim().toUpperCase() !== 'ELIMINAR') throw 'Escribe ELIMINAR para confirmar.'; const { error } = await supabase!.rpc('delete_my_account'); if (error) throw errText(error); signOut() }}><Field label="Escribe ELIMINAR"><input value={word} onChange={e => setWord(e.target.value)} /></Field></Form></Modal>}</>
}
export function readProfile(name: string, day: string, gross: string) {
  const n = Number(day), g = gross.trim() ? parseMoney(gross) : 0
  if (!Number.isInteger(n) || n < 1 || n > 31) throw 'Escribe tu día de pago, del 1 al 31.'
  if (!(g >= 0)) throw 'Escribe el salario solo con números.'
  return { full_name: name.trim(), payday: n, gross_salary: g }
}
export const getTheme = () => { try { return localStorage.getItem('anil-theme') ?? 'dark' } catch { return 'dark' } }
export const setTheme = (t: string) => { t === 'auto' ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('anil-theme', t) } catch { /* sin almacenamiento */ } }
