import { useState } from 'react'
import { useStore } from './store'
import { Field, Form, Modal, Money, need, text } from './ui'
import { addMonths, long, toDate, today } from './lib/cycle'
import { parseMoney, round2, usd } from './lib/money'
import { accountBalance, debtLeft, goalSaved, nextDue, openAccounts, openingFor, plan } from './lib/calc'
import type { Account, Category, Debt, Goal, Recurring, Tx, TxKind } from './lib/types'

const s = (n?: number) => n ? n.toFixed(2) : ''
type P<T> = { item?: T; onClose(): void }

export function TxForm({ item, preset, onClose }: P<Tx> & { preset?: Partial<Tx> }) {
  const { data: d, insert, update, remove, toast } = useStore()
  const b = { ...preset, ...item }
  const [kind, setKind] = useState<TxKind>(b.kind ?? 'expense')
  const [amount, setAmount] = useState(s(b.amount)), [date, setDate] = useState(b.date ?? today())
  const [acc, setAcc] = useState(b.account_id ?? openAccounts(d)[0]?.id ?? ''), [to, setTo] = useState(b.to_account_id ?? openAccounts(d)[1]?.id ?? '')
  const [cat, setCat] = useState(b.category_id ?? ''), [goal, setGoal] = useState(b.goal_id ?? d.goals[0]?.id ?? '')
  const [debt] = useState(b.debt_id ?? ''), [note, setNote] = useState(b.note ?? '')
  const tabs: [TxKind, string][] = [['expense', 'Gasto'], ['income', 'Ingreso'], ['transfer', 'Transferir'], ['saving', 'Ahorrar']]
  const special = !tabs.some(t => t[0] === kind)
  const cats = d.categories.filter(c => c.kind === kind)
  if (!openAccounts(d, item?.account_id).length) return <Modal title="Nuevo movimiento" onClose={onClose}><p>Primero crea una cuenta en Cuentas, por ejemplo tu banco o tu efectivo.</p></Modal>
  const save = async () => {
    const n = need(amount)
    if (!date) throw 'Elige la fecha.'
    if (kind === 'transfer' && (!to || to === acc)) throw 'Elige dos cuentas distintas para transferir.'
    if ((kind === 'saving' || kind === 'withdraw') && !goal) throw 'Primero crea una meta de ahorro.'
    const g = d.goals.find(x => x.id === goal)
    if (kind === 'withdraw' && g) {
      const had = goalSaved(d, g, '9999') + (item ? item.amount : 0)
      if (n > had) throw `En esa meta hay ${usd(had)}. Escribe un monto menor o igual.`
    }
    if (item?.kind === 'saving') {
      const g0 = d.goals.find(x => x.id === item.goal_id)!
      if (goalSaved(d, g0, '9999') - item.amount + (kind === 'saving' && goal === item.goal_id ? n : 0) < 0) throw 'Ya retiraste parte de este ahorro. El monto no puede bajar tanto.'
    }
    const row = { kind, amount: n, date, note: note.trim().slice(0, 200), account_id: acc,
      to_account_id: kind === 'transfer' ? to : null, category_id: kind === 'expense' || kind === 'income' ? cat || null : null,
      goal_id: kind === 'saving' || kind === 'withdraw' ? goal : null, debt_id: kind === 'debt_pay' || kind === 'debt_collect' ? debt || null : null,
      recurring_id: kind === 'expense' ? b.recurring_id ?? null : null, due_date: kind === 'expense' ? b.due_date ?? null : null,
      period: date === b.date && kind === b.kind ? b.period ?? null : null, payslip_id: null }
    item ? await update('transactions', item.id, row) : await insert('transactions', row)
    toast(item ? 'Cambios guardados' : 'Movimiento guardado'); onClose()
  }
  const del = async () => {
    if (item!.kind === 'saving') { const g = d.goals.find(x => x.id === item!.goal_id)!; if (goalSaved(d, g, '9999') < item!.amount) throw 'Ya retiraste parte de este ahorro. Elimina primero el retiro.' }
    await remove('transactions', item!.id); toast('Movimiento eliminado'); onClose()
  }
  const title = kind === 'withdraw' ? 'Retirar de la meta' : kind === 'debt_pay' ? 'Abonar a la deuda' : kind === 'debt_collect' ? 'Registrar cobro' : item ? 'Editar movimiento' : 'Nuevo movimiento'
  return <Modal title={title} onClose={onClose}><Form onSave={save} submit="Guardar" onDelete={item ? del : undefined}>
    {!special && <div className="seg" role="group" aria-label="Tipo">{tabs.map(([k, l]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setCat('') }}>{l}</button>)}</div>}
    <Field label="Monto"><Money value={amount} onChange={setAmount} autoFocus className="big" /></Field>
    {(kind === 'expense' || kind === 'income') && <Field label="Categoría"><select value={cat} onChange={e => setCat(e.target.value)}><option value="">Sin categoría</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
    {(kind === 'saving' || kind === 'withdraw') && <Field label="Meta" hint={!d.goals.length && 'Crea una meta en la sección Metas para poder ahorrar en ella.'}><select value={goal} onChange={e => setGoal(e.target.value)}>{d.goals.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>}
    <div className="two">
      <Field label={kind === 'income' || kind === 'withdraw' || kind === 'debt_collect' ? 'Entra a' : 'Sale de'}><select value={acc} onChange={e => setAcc(e.target.value)}>{openAccounts(d, item?.account_id).map(a => <option key={a.id} value={a.id}>{a.name} ({usd(accountBalance(d, a))})</option>)}</select></Field>
      {kind === 'transfer' && <Field label="Llega a"><select value={to} onChange={e => setTo(e.target.value)}><option value="">Elige</option>{openAccounts(d, item?.to_account_id).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
      <Field label="Fecha"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
    </div>
    <Field label="Nota (opcional)"><input value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="Súper, pasajes, almuerzo" /></Field>
  </Form></Modal>
}

export function AccountForm({ item, onClose }: P<Account>) {
  const { data: d, insert, update, remove, toast } = useStore()
  const [name, setName] = useState(item?.name ?? ''), [kind, setKind] = useState(item?.kind ?? 'bank')
  const now = item ? accountBalance(d, item) : 0
  const [bal, setBal] = useState(item ? (kind === 'credit' ? -now : now).toFixed(2) : '')
  const uses = item ? d.transactions.filter(t => t.account_id === item.id || t.to_account_id === item.id).length : 0
  return <Modal title={item ? 'Editar cuenta' : 'Nueva cuenta'} onClose={onClose}><Form submit="Guardar" onSave={async () => {
    const n = bal.trim() ? parseMoney(bal) : 0
    if (Number.isNaN(n)) throw 'Escribe el saldo solo con números.'
    const target = kind === 'credit' ? -n : n
    const row = { name: text(name), kind, opening: item ? openingFor(d, item, target) : round2(target) }
    item ? await update('accounts', item.id, row) : await insert('accounts', row); toast('Cuenta guardada'); onClose()
  }} onDelete={!item || item.archived ? undefined : uses ? async () => {
    if (now !== 0) throw `Esta cuenta tiene ${usd(now)}. Déjala en $0.00 con una transferencia antes de archivarla.`
    if (accountBalance(d, item, '9999') !== 0) throw 'Esta cuenta tiene movimientos con fecha futura. Cámbialos de cuenta antes de archivarla.'
    await update('accounts', item.id, { archived: true }); toast('Cuenta archivada'); onClose()
  } : async () => { await remove('accounts', item.id); toast('Cuenta eliminada'); onClose() }}
    deleteLabel={uses ? 'Archivar' : 'Eliminar'}
    deleteText={uses ? `La cuenta deja de aparecer al registrar. Sus ${uses} movimientos se conservan y puedes reactivarla.` : 'Se eliminará la cuenta. No se puede deshacer.'}>
    <Field label="Nombre"><input value={name} maxLength={60} onChange={e => setName(e.target.value)} autoFocus /></Field>
    <Field label="Tipo"><select value={kind} onChange={e => setKind(e.target.value as any)}><option value="bank">Banco</option><option value="cash">Efectivo</option><option value="credit">Tarjeta de crédito</option></select></Field>
    <Field label={kind === 'credit' ? 'Cuánto debes hoy' : 'Saldo de hoy'} hint={item ? 'Si no cuadra con la realidad, corrígelo aquí.' : undefined}><Money value={bal} onChange={setBal} /></Field>
  </Form></Modal>
}

export function CategoryForm({ item, onClose }: P<Category>) {
  const { insert, update, remove, toast } = useStore()
  const [name, setName] = useState(item?.name ?? ''), [kind, setKind] = useState(item?.kind ?? 'expense'), [grp, setGrp] = useState(item?.grp ?? 'needs'), [bud, setBud] = useState(s(item?.budget))
  return <Modal title={item ? 'Editar categoría' : 'Nueva categoría'} onClose={onClose}><Form submit="Guardar" onSave={async () => {
    const n = bud.trim() ? parseMoney(bud) : 0
    if (!(n >= 0)) throw 'Escribe el presupuesto solo con números.'
    const row = { name: text(name), kind, grp, budget: kind === 'expense' ? n : 0 }
    item ? await update('categories', item.id, row) : await insert('categories', row); toast('Categoría guardada'); onClose()
  }} onDelete={item ? async () => { await remove('categories', item.id); toast('Categoría eliminada'); onClose() } : undefined} deleteText="Se eliminará la categoría. Sus movimientos quedan guardados sin categoría.">
    <Field label="Nombre"><input value={name} maxLength={60} onChange={e => setName(e.target.value)} autoFocus /></Field>
    {!item && <Field label="Es para"><select value={kind} onChange={e => setKind(e.target.value as any)}><option value="expense">Gastos</option><option value="income">Ingresos</option></select></Field>}
    {kind === 'expense' && <><Field label="Grupo"><select value={grp} onChange={e => setGrp(e.target.value as any)}><option value="needs">Necesidad</option><option value="wants">Gusto</option></select></Field>
      <Field label="Presupuesto por ciclo" hint="Déjalo vacío si no quieres ponerle límite."><Money value={bud} onChange={setBud} /></Field></>}
  </Form></Modal>
}

export function GoalForm({ item, onClose }: P<Goal>) {
  const { insert, update, remove, toast } = useStore()
  const [name, setName] = useState(item?.name ?? ''), [target, setTarget] = useState(s(item?.target)), [due, setDue] = useState(item?.due ?? '')
  return <Modal title={item ? 'Editar meta' : 'Nueva meta'} onClose={onClose}><Form submit="Guardar" onSave={async () => {
    const row = { name: text(name), target: need(target, 'cuánto quieres juntar'), due: due || null }
    item ? await update('goals', item.id, row) : await insert('goals', row); toast('Meta guardada'); onClose()
  }} onDelete={item ? async () => { await remove('goals', item.id); toast('Meta eliminada'); onClose() } : undefined} deleteText="Se eliminará la meta con sus aportes, y ese dinero vuelve a aparecer en tus cuentas.">
    <Field label="Para qué ahorras"><input value={name} maxLength={60} onChange={e => setName(e.target.value)} autoFocus /></Field>
    <Field label="Cuánto quieres juntar"><Money value={target} onChange={setTarget} /></Field>
    <Field label="Fecha límite (opcional)"><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field>
  </Form></Modal>
}

export function DebtForm({ item, onClose }: P<Debt>) {
  const { data: d, insert, update, remove, toast } = useStore()
  const paid = item ? item.initial - debtLeft(d, item, '9999') : 0
  const [name, setName] = useState(item?.name ?? ''), [dir, setDir] = useState(item?.direction ?? 'owe'), [ini, setIni] = useState(s(item?.initial)), [due, setDue] = useState(item?.due ?? '')
  return <Modal title={item ? 'Editar deuda' : 'Nueva deuda o préstamo'} onClose={onClose}><Form submit="Guardar" onSave={async () => {
    const n = need(ini); if (n < paid) throw `Ya hay ${usd(paid)} en abonos. El monto no puede ser menor.`
    const row = { name: text(name), direction: dir, initial: n, due: due || null }
    item ? await update('debts', item.id, row) : await insert('debts', row); toast('Deuda guardada'); onClose()
  }} onDelete={item ? async () => { await remove('debts', item.id); toast('Deuda eliminada'); onClose() } : undefined} deleteText="Se eliminará la deuda. Los abonos quedan en tus movimientos.">
    {!paid && <div className="seg" role="group" aria-label="Tipo"><button type="button" aria-pressed={dir === 'owe'} onClick={() => setDir('owe')}>Yo debo</button><button type="button" aria-pressed={dir === 'owed'} onClick={() => setDir('owed')}>Me deben</button></div>}
    <Field label={dir === 'owe' ? 'A quién o qué' : 'Quién te debe'}><input value={name} maxLength={60} onChange={e => setName(e.target.value)} autoFocus /></Field>
    <Field label="Monto"><Money value={ini} onChange={setIni} /></Field>
    <Field label="Fecha límite (opcional)"><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field>
  </Form></Modal>
}

export function RecurringForm({ item, onClose }: P<Recurring>) {
  const { data: d, profile, insert, update, remove, toast } = useStore()
  const pl = item && plan(d, item), next0 = item ? nextDue(d, item, profile.payday) : ''
  const [name, setName] = useState(item?.name ?? ''), [amount, setAmount] = useState(s(item?.amount)), [next, setNext] = useState(next0)
  const [acc, setAcc] = useState(item?.account_id ?? openAccounts(d)[0]?.id ?? ''), [cat, setCat] = useState(item?.category_id ?? '')
  const [parts, setParts] = useState(!!pl), [total, setTotal] = useState(pl ? String(pl.total) : ''), [paid, setPaid] = useState(pl ? String(pl.paid) : '')
  const n = Number(total), p = Number(paid || 0), a = parseMoney(amount), ok = parts && Number.isInteger(n) && Number.isInteger(p) && p >= 0 && n > p && n <= 600 && a > 0
  const used = item ? d.transactions.filter(t => t.recurring_id === item.id).length : 0
  return <Modal title={item ? 'Editar pago fijo' : 'Nuevo pago fijo'} onClose={onClose}><Form submit="Guardar" onSave={async () => {
    const base = { name: text(name), amount: need(amount) }
    let inst = { installments: null as number | null, paid_before: 0 }
    if (parts) {
      if (!Number.isInteger(n) || n < 1 || n > 600) throw 'Escribe cuántas cuotas son en total.'
      if (!Number.isInteger(p) || p < 0 || p > n) throw `Las cuotas pagadas van de 0 a ${n}.`
      if (p < used) throw `Aquí ya registraste ${used} ${used === 1 ? 'pago' : 'pagos'}. El número no puede ser menor.`
      inst = { installments: n, paid_before: p - used }
    }
    if (!next) throw 'Elige la fecha del próximo pago.'
    // Si la fecha no cambió se conserva el día original (un 31 no se vuelve 28 en febrero).
    const when = item && next === next0 ? { day: item.day, starts: item.starts ?? null } : { day: toDate(next).getDate(), starts: next }
    const row = { ...base, ...when, ...inst, account_id: acc || null, category_id: cat || null }
    item ? await update('recurring', item.id, row) : await insert('recurring', row); toast(parts ? 'Compra a cuotas guardada' : 'Pago fijo guardado'); onClose()
  }} onDelete={item ? async () => { await remove('recurring', item.id); toast('Pago fijo eliminado'); onClose() } : undefined} deleteText="Se eliminará el pago fijo. Lo que ya pagaste queda en tus movimientos.">
    <div className="seg" role="group" aria-label="Tipo de pago"><button type="button" aria-pressed={!parts} onClick={() => setParts(false)}>Cada mes</button><button type="button" aria-pressed={parts} onClick={() => setParts(true)}>A cuotas</button></div>
    <Field label={parts ? 'Qué compraste' : 'Nombre'}><input value={name} maxLength={60} onChange={e => setName(e.target.value)} autoFocus placeholder={parts ? 'Computadora, teléfono, moto' : 'Internet, alquiler, gimnasio'} /></Field>
    <div className="two"><Field label={parts ? 'Monto de cada cuota' : 'Monto al mes'}><Money value={amount} onChange={setAmount} /></Field><Field label={parts ? 'Próxima cuota' : 'Próximo pago'} hint={item && next0 < today() ? 'Está atrasado. Si no lo vas a pagar, pon la fecha del siguiente.' : 'Se repite ese día cada mes.'}><input type="date" value={next} onChange={e => setNext(e.target.value)} /></Field></div>
    {parts && <div className="two"><Field label="Cuotas en total"><input inputMode="numeric" value={total} onChange={e => setTotal(e.target.value)} placeholder="12" /></Field><Field label="Cuotas ya pagadas"><input inputMode="numeric" value={paid} onChange={e => setPaid(e.target.value)} placeholder="0" /></Field></div>}
    {ok && <p className="slip sum">Te faltan {n - p} {n - p === 1 ? 'cuota' : 'cuotas'}, {usd(round2(a * (n - p)))} en total.{next && ` Terminas el ${long(addMonths(next, n - p - 1))}.`}</p>}
    <div className="two"><Field label="Se paga de"><select value={acc} onChange={e => setAcc(e.target.value)}>{openAccounts(d, item?.account_id).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      <Field label="Categoría"><select value={cat} onChange={e => setCat(e.target.value)}><option value="">Sin categoría</option>{d.categories.filter(c => c.kind === 'expense').map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
  </Form></Modal>
}
