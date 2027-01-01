import { useState } from 'react'
import { useStore } from '../store'
import { Empty, Field, Form, Head, Meter, Modal, Money, need } from '../ui'
import { deductions, parseMoney, round2, sum, usd } from '../lib/money'
import { cycleName, cycleOf, inCycle, long, payCycle, shift, today, toDate } from '../lib/cycle'
import { openAccounts, slipDate, split } from '../lib/calc'
import type { Payslip } from '../lib/types'

const val = (s: string) => { const n = parseMoney(s); return n >= 0 ? n : 0 }
function PayForm({ item, onClose, onSaved }: { item?: Payslip; onClose(): void; onSaved(net: number, period: string | null): void }) {
  const { data: d, profile, insert, update, remove, toast } = useStore()
  const tx = d.transactions.find(t => t.payslip_id === item?.id && item)
  const m = (n: number) => n ? n.toFixed(2) : ''
  const [date, setDate] = useState(item?.date ?? today()), [gross, setGross] = useState(m(item?.gross ?? profile.gross_salary)), [extra, setExtra] = useState(m(item?.extra ?? 0)), [other, setOther] = useState(m(item?.other ?? 0))
  const [acc, setAcc] = useState(tx?.account_id ?? openAccounts(d).find(a => a.kind === 'bank')?.id ?? openAccounts(d)[0]?.id ?? ''), [note, setNote] = useState(item?.note ?? '')
  const [man, setMan] = useState<null | { isss: string; afp: string; renta: string }>(item ? { isss: item.isss.toFixed(2), afp: item.afp.toFixed(2), renta: item.renta.toFixed(2) } : null)
  // Ciclo que cubre este pago. Se sugiere según la fecha y se puede cambiar.
  const [per, setPer] = useState<string | null>(item ? cycleOf(slipDate(d, item), profile.payday).start : null)
  const own = date ? cycleOf(date, profile.payday) : null, start = own && (per ?? payCycle(date, profile.payday).start)
  const period = own && start !== own.start ? start : null
  const auto = deductions(round2(val(gross) + val(extra)))
  const k = man ? { isss: val(man.isss), afp: val(man.afp), renta: val(man.renta) } : auto
  const net = round2(val(gross) + val(extra) - k.isss - k.afp - k.renta - val(other))
  return <Modal title={item ? 'Editar pago de salario' : 'Registrar salario'} onClose={onClose}><Form submit="Guardar salario" onSave={async () => {
    need(gross, 'el salario bruto')
    if (!date) throw 'Elige la fecha.'
    if (!acc) throw 'Primero crea una cuenta donde recibir el salario.'
    if (net <= 0) throw 'Los descuentos superan el salario. Revisa los montos.'
    const row = { date, gross: val(gross), extra: val(extra), isss: k.isss, afp: k.afp, renta: k.renta, other: val(other), net, note: note.trim() }
    if (item) { await update('payslips', item.id, row); if (tx) await update('transactions', tx.id, { amount: net, date, account_id: acc, period }) }
    else {
      const p = await insert('payslips', row)
      try {
        await insert('transactions', { kind: 'income', amount: net, date, period, note: 'Salario', account_id: acc, category_id: d.categories.find(c => c.kind === 'income' && c.name === 'Salario')?.id ?? null, payslip_id: p.id, to_account_id: null, goal_id: null, debt_id: null, recurring_id: null })
      } catch (e) { await remove('payslips', p.id); throw e }
    }
    toast('Salario guardado'); item ? onClose() : onSaved(net, period)
  }} onDelete={item ? async () => { await remove('payslips', item.id); toast('Pago de salario eliminado'); onClose() } : undefined} deleteText="Se eliminará este pago y también su ingreso en la cuenta.">
    <div className="two"><Field label="Salario bruto del mes"><Money value={gross} onChange={setGross} /></Field><Field label="Fecha de pago"><input type="date" value={date} onChange={e => { setDate(e.target.value); setPer(null) }} /></Field></div>
    {own && <Field label="Cuenta para el ciclo" hint={period && period > date ? 'Entró antes del día de pago, así que cuenta para el ciclo que viene.' : undefined}><select value={start!} onChange={e => setPer(e.target.value)}>{[-1, 0, 1].map(n => shift(own, n, profile.payday)).map(c => <option key={c.start} value={c.start}>{cycleName(c)}</option>)}</select></Field>}
    <div className="two"><Field label="Horas extra o turnos" hint="Se suman antes de los descuentos."><Money value={extra} onChange={setExtra} /></Field><Field label="Otros descuentos" hint="Préstamos, uniformes, cooperativa."><Money value={other} onChange={setOther} /></Field></div>
    <div className="slip"><dl><div><dt>Bruto</dt><dd>{usd(round2(val(gross) + val(extra)))}</dd></div>
      {(['isss', 'afp', 'renta'] as const).map(x => <div key={x}><dt>{{ isss: 'ISSS', afp: 'AFP', renta: 'Renta' }[x]}</dt><dd>{man ? <Money value={man[x]} aria-label={x} onChange={v => setMan({ ...man, [x]: v })} /> : `−${usd(k[x])}`}</dd></div>)}
      {val(other) > 0 && <div><dt>Otros</dt><dd>−{usd(val(other))}</dd></div>}<div className="total"><dt>Recibes</dt><dd>{usd(net)}</dd></div></dl>
      <button type="button" className="link" onClick={() => setMan(man ? null : { isss: auto.isss.toFixed(2), afp: auto.afp.toFixed(2), renta: auto.renta.toFixed(2) })}>{man ? 'Calcular descuentos de ley' : 'Mi boleta trae otros montos'}</button></div>
    <div className="two"><Field label="Entra a"><select value={acc} onChange={e => setAcc(e.target.value)}>{openAccounts(d, tx?.account_id).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field><Field label="Nota (opcional)"><input value={note} maxLength={200} onChange={e => setNote(e.target.value)} /></Field></div>
  </Form></Modal>
}
/** Después de registrar el salario: pasar el ahorro a una meta de una vez. */
function SaveNow({ net, period, onClose }: { net: number; period: string | null; onClose(): void }) {
  const { data: d, profile, insert, toast, go } = useStore()
  const [goal, setGoal] = useState(d.goals[0]?.id ?? ''), [amt, setAmt] = useState(round2(net * profile.plan.save / 100).toFixed(2))
  const acc = [...d.transactions].reverse().find(t => t.payslip_id)?.account_id ?? d.accounts[0].id
  const part = (k: 'needs' | 'wants' | 'save') => usd(round2(net * profile.plan[k] / 100))
  return <Modal title="Reparte tu salario" onClose={onClose}>
    <p>De {usd(net)}, tu plan aparta {part('needs')} para necesidades, {part('wants')} para gustos y {part('save')} para ahorro.</p>
    {d.goals.length ? <Form submit="Ahorrar ahora" onSave={async () => {
      await insert('transactions', { kind: 'saving', amount: need(amt), date: today(), period: period && period > today() ? period : null, note: '', account_id: acc, goal_id: goal, to_account_id: null, category_id: null, debt_id: null, recurring_id: null, payslip_id: null }); toast('Ahorro guardado'); onClose()
    }}><div className="two"><Field label="Ahorro de este pago"><Money value={amt} onChange={setAmt} /></Field><Field label="Meta"><select value={goal} onChange={e => setGoal(e.target.value)}>{d.goals.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field></div></Form>
      : <><p>Crea una meta para guardar ese ahorro aparte de lo que puedes gastar.</p><div className="row end"><button className="btn" onClick={() => { onClose(); go('metas') }}>Crear una meta</button></div></>}
  </Modal>
}
function PlanForm({ onClose }: { onClose(): void }) {
  const { profile, saveProfile, toast } = useStore(), [p, set] = useState({ needs: String(profile.plan.needs), wants: String(profile.plan.wants), save: String(profile.plan.save) })
  const total = Number(p.needs) + Number(p.wants) + Number(p.save)
  return <Modal title="Cambiar mi reparto" onClose={onClose}><Form submit="Guardar reparto" onSave={async () => {
    const v = { needs: Number(p.needs), wants: Number(p.wants), save: Number(p.save) }
    if (Object.values(v).some(x => !(x >= 0)) || total !== 100) throw `Los tres porcentajes deben sumar 100. Ahora suman ${total || 0}.`
    await saveProfile({ plan: v }); toast('Reparto guardado'); onClose()
  }}>{(['needs', 'wants', 'save'] as const).map(k => <Field key={k} label={{ needs: 'Necesidades (%)', wants: 'Gustos (%)', save: 'Ahorro (%)' }[k]}><input inputMode="numeric" value={p[k]} onChange={e => set({ ...p, [k]: e.target.value })} /></Field>)}</Form></Modal>
}
export function Salary() {
  const { data: d, profile, cycle } = useStore()
  const [open, setOpen] = useState<Payslip | 'new' | 'plan' | null>(null), [saved, setSaved] = useState<{ net: number; period: string | null } | null>(null)
  const slips = [...d.payslips].sort((a, b) => b.date.localeCompare(a.date))
  const inC = slips.filter(p => inCycle(slipDate(d, p), cycle)), base = sum(inC.map(p => p.net)), real = split(d, cycle)
  const est = deductions(profile.gross_salary), year = String(toDate(today()).getFullYear()), ys = slips.filter(p => p.date.startsWith(year))
  return <><Head title="Salario"><button className="btn" onClick={() => setOpen('new')}>Registrar salario</button></Head>
    <div className="cols">
      <section><h2>Tu boleta estimada</h2>{profile.gross_salary > 0 ? <><div className="slip plain"><dl><div><dt>Salario bruto</dt><dd>{usd(profile.gross_salary)}</dd></div><div><dt>ISSS, 3 %</dt><dd>−{usd(est.isss)}</dd></div><div><dt>AFP, 7.25 %</dt><dd>−{usd(est.afp)}</dd></div><div><dt>Renta</dt><dd>−{usd(est.renta)}</dd></div><div className="total"><dt>Recibes</dt><dd>{usd(est.net)}</dd></div></dl></div>
        <p className="muted">Cálculo con las tablas mensuales de 2026. Tu boleta real puede variar.</p></> : <Empty>Escribe tu salario bruto en Ajustes, o regístralo aquí cuando te paguen.</Empty>}</section>
      <section><div className="sh"><h2>Reparto de este ciclo</h2><button className="link" onClick={() => setOpen('plan')}>Cambiar</button></div>
        {base > 0 ? (['needs', 'wants', 'save'] as const).map(k => { const goal = round2(base * profile.plan[k] / 100); return <div className="bar" key={k}><span>{{ needs: 'Necesidades', wants: 'Gustos', save: 'Ahorro' }[k]}, {profile.plan[k]} %</span><span>{usd(real[k])} de {usd(goal)}</span><Meter value={real[k]} max={goal} label={k} warn={k !== 'save'} />{k !== 'save' && real[k] > goal && <small className="bad">Te pasaste por {usd(round2(real[k] - goal))}</small>}</div> })
          : <Empty>Registra tu salario y verás cuánto toca a necesidades ({profile.plan.needs} %), gustos ({profile.plan.wants} %) y ahorro ({profile.plan.save} %).</Empty>}</section>
    </div>
    <section><div className="sh"><h2>Pagos recibidos</h2></div>{slips.length ? <><div className="scroll"><table><thead><tr><th>Fecha</th><th>Bruto</th><th>ISSS</th><th>AFP</th><th>Renta</th><th>Otros</th><th>Recibido</th><th><span className="vh">Editar</span></th></tr></thead>
      <tbody>{slips.map(p => <tr key={p.id}><td>{long(p.date)}</td><td>{usd(sum([p.gross, p.extra]))}</td><td>{usd(p.isss)}</td><td>{usd(p.afp)}</td><td>{usd(p.renta)}</td><td>{usd(p.other)}</td><td><strong>{usd(p.net)}</strong></td><td><button className="link" onClick={() => setOpen(p)}>Editar</button></td></tr>)}</tbody>
      {ys.length > 0 && <tfoot><tr><td>Total {year}</td><td>{usd(sum(ys.flatMap(p => [p.gross, p.extra])))}</td>{(['isss', 'afp', 'renta', 'other', 'net'] as const).map(k => <td key={k}>{usd(sum(ys.map(p => p[k])))}</td>)}<td /></tr></tfoot>}</table></div></> : <Empty>Tu primer pago aparecerá aquí con el detalle de cada descuento.</Empty>}</section>
    {open === 'plan' ? <PlanForm onClose={() => setOpen(null)} /> : open && <PayForm item={open === 'new' ? undefined : open} onClose={() => setOpen(null)} onSaved={(net, period) => { setOpen(null); setSaved({ net, period }) }} />}
    {saved && <SaveNow {...saved} onClose={() => setSaved(null)} />}
  </>
}
