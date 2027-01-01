import { useRef, useState } from 'react'
import { useStore, errText } from '../store'
import { Empty, Meter } from '../ui'
import { CatIcon } from '../icon'
import { bills, byCategory, free, goalSaved, isSpend, netWorth, openAccounts, slipDate, totals, type Bill } from '../lib/calc'
import { addDays, cycleName, inCycle, short, today, daysBetween } from '../lib/cycle'
import { sum, usd } from '../lib/money'
import { TxList } from './Transactions'
import type { Tx } from '../lib/types'

/** El ciclo completo, de un día de pago al otro: un día por columna. */
function Ribbon() {
  const { data: d, cycle: c } = useStore()
  const now = today(), pend = bills(d, c).filter(b => !b.paid)
  const days = Array.from({ length: c.days }, (_, i) => {
    const date = addDays(c.start, i)
    return { date, spent: sum(d.transactions.filter(t => t.date === date && isSpend(t)).map(t => t.amount)), due: pend.filter(b => b.due === date) }
  })
  const max = Math.max(1, ...days.map(x => x.spent))
  return <div className="ribbon">
    <div className="days" role="img" aria-label={`Gasto por día del ${cycleName(c)}. Hoy es el día ${daysBetween(c.start, now) + 1} de ${c.days}.`}>
      {days.map((x, i) => <div key={x.date} className="day" style={{ '--i': i } as React.CSSProperties} data-now={x.date === now} data-past={x.date < now} title={`${short(x.date)}: ${usd(x.spent)}${x.due.map(b => `. Falta pagar ${b.name}, ${usd(b.amount)}`).join('')}`}>
        <i style={{ height: x.spent ? `${Math.max(6, x.spent / max * 100)}%` : 0 }} />{x.due.length > 0 && <b />}</div>)}
    </div>
    <div className="ends"><span>{short(c.start)}</span><span>Próximo pago: {short(c.next)}</span></div>
    <div className="key"><span><i className="k1" />Gastado ese día</span>{pend.length > 0 && <span><i className="k2" />Pago fijo pendiente</span>}</div>
  </div>
}
export function BillList({ onEdit }: { onEdit?(id: string): void }) {
  const { data: d, cycle: c, insert, remove, toast } = useStore()
  const now = today(), list = bills(d, c)
  // El candado es una ref porque dos toques seguidos llegan antes de que React vuelva a dibujar.
  const lock = useRef(new Set<string>()), [busy, setBusy] = useState<string[]>([])
  const hold = (k: string, on: boolean) => { on ? lock.current.add(k) : lock.current.delete(k); setBusy([...lock.current]) }
  const pay = async (b: Bill) => {
    const k = key(b)
    if (lock.current.has(k)) return
    const account_id = b.account_id ?? openAccounts(d)[0]?.id
    if (!b.paid && !account_id) return toast('Crea una cuenta para registrar el pago')
    if (!b.paid && d.accounts.find(a => a.id === account_id)?.archived) return toast(`La cuenta de ${b.name} está archivada. Edita el pago fijo y elige otra.`)
    hold(k, true)
    try {
      if (b.paid) { await remove('transactions', b.paid.id); toast(`${b.name} vuelve a estar pendiente`) }
      else {
        await insert('transactions', { kind: 'expense', amount: b.amount, date: now, note: b.name, account_id, category_id: b.category_id, recurring_id: b.id, due_date: b.due, to_account_id: null, goal_id: null, debt_id: null, payslip_id: null })
        toast(`${b.name}: pago registrado`)
      }
    } catch (e) { toast(errText(e)) }
    // Un momento más bloqueado: el segundo toque no debe caer en «Deshacer».
    setTimeout(() => hold(k, false), 700)
  }
  if (!list.length) return <Empty>Nada por pagar en este ciclo.</Empty>
  const part = (b: Bill) => b.installments ? `Cuota ${b.no} de ${b.installments}` : ''
  return <ul className="list bills">{list.map(b => <li key={`${key(b)}${b.paid?.id ?? ''}`}><CatIcon names={[b.name, d.categories.find(c => c.id === b.category_id)?.name]} />
    {onEdit ? <button className="main" onClick={() => onEdit(b.id)}><strong>{b.name}</strong><Due b={b} now={now} part={part(b)} /></button> : <div className="main"><strong>{b.name}</strong><Due b={b} now={now} part={part(b)} /></div>}
    <span className="amt">{usd(b.amount)}</span><button className="btn small ghost" disabled={busy.includes(key(b))} onClick={() => pay(b)}>{b.paid ? 'Deshacer' : 'Pagar'}</button></li>)}</ul>
}
const key = (b: Bill) => `${b.id} ${b.due}`
const Due = ({ b, now, part }: { b: { paid?: Tx; due: string }; now: string; part: string }) => <small className={!b.paid && b.due < now ? 'bad' : ''}>{part && `${part}. `}{b.paid ? `Pagado el ${short(b.paid.date)}` : b.due < now ? `Venció el ${short(b.due)}` : b.due === now ? 'Vence hoy' : `Vence el ${short(b.due)}`}</small>

export function Home({ edit }: { edit(t: Tx): void }) {
  const { data: d, cycle: c, profile, go } = useStore()
  const f = free(d, c), t = totals(d, c), cats = byCategory(d, c).slice(0, 5)
  const recent = [...d.transactions].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 6)
  const paid = d.payslips.some(p => inCycle(slipDate(d, p), c))
  return <>
    <section className="hero">
      <div className="lead"><h1>{profile.full_name ? `Hola, ${profile.full_name.split(' ')[0]}` : 'Hola'}</h1>
        <p>Libre para gastar hasta el {short(c.next)}</p><p className="huge" data-neg={f.amount < 0}>{usd(f.amount)}</p>
        <p>{f.amount < 0 ? `Te faltan ${usd(-f.amount)} para cubrir los pagos fijos que quedan.` : `Son ${usd(f.perDay)} por día durante ${f.daysLeft} ${f.daysLeft === 1 ? 'día' : 'días'}.`}</p>
        <p className="sub">{usd(f.cash)} en tus cuentas{f.pending > 0 && `, menos ${usd(f.pending)} en pagos fijos pendientes`}{f.reserved > 0 && `, menos ${usd(f.reserved)} del salario del próximo ciclo`}</p>
      </div><Ribbon />
    </section>
    {!paid && <div className="notice"><p>Aún no has registrado el salario de este ciclo.</p><button className="btn small" onClick={() => go('salario')}>Registrar salario</button></div>}
    <dl className="figures"><div><dt>Ingresos</dt><dd>{usd(t.income)}</dd></div><div><dt>Gastos</dt><dd>{usd(t.expense)}</dd></div><div><dt>Ahorrado</dt><dd>{usd(t.saved)}</dd></div><div><dt>Patrimonio</dt><dd>{usd(netWorth(d))}</dd></div></dl>
    <div className="cols">
      <section><div className="sh"><h2>Movimientos recientes</h2><button className="link" onClick={() => go('movimientos')}>Ver todos</button></div>
        {recent.length ? <TxList items={recent} edit={edit} /> : <Empty>Cuando registres un gasto o un ingreso aparecerá aquí.</Empty>}</section>
      <div>
        <section><div className="sh"><h2>Pagos fijos</h2><button className="link" onClick={() => go('fijos')}>Administrar</button></div>
          {d.recurring.length ? <BillList /> : <Empty action={<button className="btn small ghost" onClick={() => go('fijos')}>Agregar pago fijo</button>}>Agrega lo que pagas cada mes y se apartará de tu dinero libre.</Empty>}</section>
        <section><div className="sh"><h2>En qué se va</h2><button className="link" onClick={() => go('reportes')}>Ver reportes</button></div>
          {cats.length ? <CatBars rows={cats} /> : <Empty>Sin gastos en este ciclo.</Empty>}</section>
        {d.goals.length > 0 && <section><div className="sh"><h2>Metas</h2><button className="link" onClick={() => go('metas')}>Ver metas</button></div>
          {d.goals.slice(0, 3).map(g => { const s = goalSaved(d, g); return <div className="bar" key={g.id}><span>{g.name}</span><span>{usd(s)} de {usd(g.target)}</span><Meter value={s} max={g.target} label={g.name} /></div> })}</section>}
      </div>
    </div>
  </>
}
export function CatBars({ rows }: { rows: { id: string; name: string; total: number }[] }) {
  const m = rows[0]?.total ?? 1
  return <>{rows.map(r => <div className="bar" key={r.id}><span>{r.name}</span><span>{usd(r.total)}</span><Meter value={r.total} max={m} label={r.name} /></div>)}</>
}
