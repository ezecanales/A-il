import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, ChevronLeft, ChevronRight, PiggyBank } from 'lucide-react'
import { useStore } from '../store'
import { Empty, Head } from '../ui'
import { cycleName, inCycle, shift, short, today, type Cycle } from '../lib/cycle'
import { sum, usd } from '../lib/money'
import { totals } from '../lib/calc'
import { KIND_LABEL, type Tx } from '../lib/types'
import { exportCsv } from '../lib/export'

const IN = ['income', 'withdraw', 'debt_collect']
export function TxList({ items, edit, group }: { items: Tx[]; edit(t: Tx): void; group?: boolean }) {
  const { data: d } = useStore()
  const name = (id: string | null) => d.accounts.find(a => a.id === id)?.name ?? ''
  const row = (t: Tx) => {
    const cat = d.categories.find(c => c.id === t.category_id)?.name, goal = d.goals.find(g => g.id === t.goal_id)?.name, debt = d.debts.find(x => x.id === t.debt_id)?.name
    const what = cat ?? goal ?? debt ?? (t.kind === 'transfer' ? 'Transferencia' : t.kind === 'income' || t.kind === 'expense' ? 'Sin categoría' : KIND_LABEL[t.kind])
    const inn = IN.includes(t.kind), tr = t.kind === 'transfer'
    const Icon = tr ? ArrowLeftRight : t.kind === 'saving' || t.kind === 'withdraw' ? PiggyBank : inn ? ArrowDownLeft : ArrowUpRight
    return <li key={t.id}><button className="main tx" onClick={() => edit(t)}><span className="ic" data-in={inn && t.kind === 'income'}><Icon size={17} aria-hidden /></span>
      <span className="grow"><strong>{t.note || what}</strong><small>{[t.note ? what : KIND_LABEL[t.kind], tr ? `${name(t.account_id)} a ${name(t.to_account_id)}` : name(t.account_id), !group && short(t.date)].filter(Boolean).join(', ')}</small></span>
      <span className={`amt ${t.kind === 'income' ? 'good' : ''}`}>{tr ? '' : inn ? '+' : '−'}{usd(t.amount)}</span></button></li>
  }
  if (!group) return <ul className="list">{items.map(row)}</ul>
  const dates = [...new Set(items.map(t => t.date))]
  return <>{dates.map(x => { const its = items.filter(t => t.date === x); const out = sum(its.filter(t => t.kind === 'expense' || t.kind === 'debt_pay').map(t => t.amount)); return <section className="daygroup" key={x}><h3><span>{x === today() ? 'Hoy' : short(x)}</span>{out > 0 && <span>Gastado {usd(out)}</span>}</h3><ul className="list">{its.map(row)}</ul></section> })}</>
}
export function CyclePick({ value, set }: { value: Cycle; set(c: Cycle): void }) {
  const { cycle, profile } = useStore()
  return <div className="pick"><button className="icon" aria-label="Ciclo anterior" onClick={() => set(shift(value, -1, profile.payday))}><ChevronLeft size={18} /></button><span>{cycleName(value)}</span>
    <button className="icon" aria-label="Ciclo siguiente" disabled={value.start >= cycle.start} onClick={() => set(shift(value, 1, profile.payday))}><ChevronRight size={18} /></button></div>
}
export function Transactions({ edit }: { edit(t: Tx): void }) {
  const { data: d, cycle, toast } = useStore()
  const [c, setC] = useState(cycle), [q, setQ] = useState(''), [kind, setKind] = useState(''), [acc, setAcc] = useState('')
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const items = useMemo(() => d.transactions.filter(t => {
    const names = [t.note, d.categories.find(x => x.id === t.category_id)?.name, d.goals.find(x => x.id === t.goal_id)?.name, d.debts.find(x => x.id === t.debt_id)?.name, t.amount.toFixed(2)].join(' ')
    return (q ? norm(names).includes(norm(q)) : inCycle(t.date, c)) && (!kind || t.kind === kind) && (!acc || t.account_id === acc || t.to_account_id === acc)
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')), [d, c, q, kind, acc])
  const t = totals(d, c)
  return <><Head title="Movimientos"><button className="btn ghost" onClick={() => exportCsv(d, items, toast)}>Exportar CSV</button></Head>
    <div className="filters"><CyclePick value={c} set={setC} />
      <input type="search" aria-label="Buscar en todos los ciclos" placeholder="Buscar en todo" value={q} onChange={e => setQ(e.target.value)} />
      <select aria-label="Tipo" value={kind} onChange={e => setKind(e.target.value)}><option value="">Todos los tipos</option>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <select aria-label="Cuenta" value={acc} onChange={e => setAcc(e.target.value)}><option value="">Todas las cuentas</option>{d.accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
    {!q && !kind && !acc && <p className="muted">Entraron {usd(t.income)}, salieron {usd(t.expense)} y ahorraste {usd(t.saved)}.</p>}
    {items.length ? <TxList items={items} edit={edit} group /> : <Empty>{q || kind || acc ? 'Ningún movimiento coincide con los filtros.' : 'No hay movimientos en este ciclo. Usa el botón Agregar para registrar el primero.'}</Empty>}</>
}
