import type { Data, Tx, Debt, Goal, Account, Group, Payslip, Recurring } from './types'
import { sum, round2 } from './money'
import { inCycle, dues, iso, today, daysBetween, cycleOf, type Cycle } from './cycle'

const IN = new Set(['income', 'withdraw', 'debt_collect'])
/** Efecto de un movimiento sobre una cuenta. */
export function effect(t: Tx, accountId: string): number {
  if (t.kind === 'transfer') return (t.to_account_id === accountId ? t.amount : 0) - (t.account_id === accountId ? t.amount : 0)
  if (t.account_id !== accountId) return 0
  return IN.has(t.kind) ? t.amount : -t.amount
}
export const accountBalance = (d: Data, a: Account, upTo = today()) =>
  sum([a.opening, ...d.transactions.filter(t => t.date <= upTo).map(t => effect(t, a.id))])
export const cashTotal = (d: Data, upTo?: string) => sum(d.accounts.map(a => accountBalance(d, a, upTo)))
export const goalSaved = (d: Data, g: Goal, upTo = today()) =>
  sum(d.transactions.filter(t => t.goal_id === g.id && t.date <= upTo).map(t => t.kind === 'saving' ? t.amount : t.kind === 'withdraw' ? -t.amount : 0))
export const debtLeft = (d: Data, x: Debt, upTo = today()) =>
  sum([x.initial, ...d.transactions.filter(t => t.debt_id === x.id && t.date <= upTo).map(t => -t.amount)])
/** Saldo inicial que deja la cuenta con `target` hoy, sin contar movimientos futuros. */
export const openingFor = (d: Data, a: Account, target: number) => round2(target - (accountBalance(d, a) - a.opening))
/** Cuentas que se pueden elegir: las activas y, al editar, la que ya estaba puesta. */
export const openAccounts = (d: Data, current?: string | null) => d.accounts.filter(a => !a.archived || a.id === current)
/** Fecha que decide en qué ciclo cuenta un movimiento. */
export const cycleDate = (t: Tx) => t.period ?? t.date
export const slipDate = (d: Data, p: Payslip) => d.transactions.find(t => t.payslip_id === p.id)?.period ?? p.date
export const isSpend = (t: Tx) => t.kind === 'expense' || t.kind === 'debt_pay'

export function totals(d: Data, c: Cycle) {
  const tx = d.transactions.filter(t => inCycle(cycleDate(t), c))
  const income = sum(tx.filter(t => t.kind === 'income').map(t => t.amount))
  const expense = sum(tx.filter(isSpend).map(t => t.amount))
  const saved = sum(tx.map(t => t.kind === 'saving' ? t.amount : t.kind === 'withdraw' ? -t.amount : 0))
  return { income, expense, saved, left: round2(income - expense) }
}
export function byCategory(d: Data, c: Cycle, kind: 'income' | 'expense' = 'expense') {
  const m = new Map<string, number[]>()
  for (const t of d.transactions) {
    if (!inCycle(cycleDate(t), c)) continue
    const key = t.kind === kind ? (t.category_id ?? 'none') : kind === 'expense' && t.kind === 'debt_pay' ? 'debts' : null
    if (key) m.set(key, [...(m.get(key) ?? []), t.amount])
  }
  return [...m].map(([id, xs]) => ({
    id, total: sum(xs),
    name: id === 'debts' ? 'Abonos a deudas' : d.categories.find(x => x.id === id)?.name ?? 'Sin categoría',
  })).sort((a, b) => b.total - a.total)
}
/** Reparto real del ciclo: necesidades, gustos y ahorro. */
export function split(d: Data, c: Cycle) {
  const g = (grp: Group) => sum(d.transactions.filter(t => inCycle(cycleDate(t), c) && (
    t.kind === 'debt_pay' ? grp === 'needs' : t.kind === 'expense' && (d.categories.find(x => x.id === t.category_id)?.grp ?? 'wants') === grp)).map(t => t.amount))
  return { needs: g('needs'), wants: g('wants'), save: totals(d, c).saved }
}
/** Divide un salario según el plan. El ahorro absorbe el centavo del redondeo para que las partes sumen el total. */
export function shares(net: number, plan: { needs: number; wants: number; save: number }) {
  const needs = round2(net * plan.needs / 100), wants = round2(net * plan.wants / 100)
  return { needs, wants, save: round2(net - needs - wants) }
}
/** Presupuesto del ciclo: lo asignado a cada parte, lo usado y lo que queda. Sin salario registrado usa el estimado. */
export function envelopes(d: Data, c: Cycle, plan: { needs: number; wants: number; save: number }, estimate: number) {
  const paid = sum(d.payslips.filter(p => inCycle(slipDate(d, p), c)).map(p => p.net))
  const net = paid || estimate, has = shares(net, plan), used = split(d, c)
  const rows = (['needs', 'wants', 'save'] as const).map(k => ({ k, pct: plan[k], total: has[k], used: used[k], left: round2(has[k] - used[k]) }))
  return { net, estimated: !paid, rows, left: sum(rows.map(r => r.left)) }
}
/** Avance de una compra a cuotas; null si el pago se repite sin fin. */
export function plan(d: Data, r: Recurring, upTo = '9999') {
  if (!r.installments) return null
  const inApp = d.transactions.filter(t => t.recurring_id === r.id && t.date <= upTo).length
  const paid = Math.min(r.installments, (r.paid_before ?? 0) + inApp), left = r.installments - paid
  return { total: r.installments, inApp, paid, left, owed: round2(left * r.amount) }
}
/** Desde cuándo cuentan los vencimientos de un pago fijo. */
const since = (r: Recurring, c: Cycle) => r.starts ?? (r.created_at ? iso(new Date(r.created_at)) : c.start)
/** Vencimientos sin pagar hasta una fecha, incluidos los atrasados de ciclos anteriores. */
export function unpaid(d: Data, r: Recurring, c: Cycle, until: string, max = Infinity): string[] {
  const done = new Set(d.transactions.filter(t => t.recurring_id === r.id).map(t => t.due_date)), out: string[] = []
  for (const x of dues(r.day, since(r, c))) {
    if (x > until || out.length >= max) break
    if (!done.has(x)) out.push(x)
  }
  return out
}
/** Próximo vencimiento sin pagar. Si hay atrasados, es el más antiguo. */
export const nextDue = (d: Data, r: Recurring, payday: number, now = today()): string => unpaid(d, r, cycleOf(now, payday), '9999', 1)[0]
/** Fecha de la última cuota que falta. */
export const lastDue = (d: Data, r: Recurring, payday: number, left: number, now = today()) => unpaid(d, r, cycleOf(now, payday), '9999', left).at(-1)!
export interface Bill extends Recurring { due: string; paid?: Tx; /** Número de cuota. */ no: number }
/** Pagos fijos del ciclo: atrasados, por vencer y los ya pagados. */
export function bills(d: Data, c: Cycle): Bill[] {
  return d.recurring.flatMap(r => {
    const before = r.paid_before ?? 0, due = (t: Tx) => t.due_date ?? t.date
    const txs = d.transactions.filter(t => t.recurring_id === r.id).sort((a, b) => due(a).localeCompare(due(b)))
    const paid = txs.map((t, i) => ({ ...r, due: due(t), paid: t, no: before + i + 1 })).filter(b => inCycle(b.due, c) || inCycle(b.paid.date, c))
    const open = unpaid(d, r, c, c.end, plan(d, r)?.left).map((x, i) => ({ ...r, due: x, no: before + txs.length + i + 1 }))
    return [...paid, ...open] as Bill[]
  }).sort((a, b) => a.due.localeCompare(b.due))
}
/** Pagos guardados antes de existir `due_date`: cubren el vencimiento del ciclo en que se registraron. */
export function withDue(d: Data, payday: number): Data {
  const key = (r: string, x: string) => `${r} ${x}`
  const taken = new Set(d.transactions.filter(t => t.recurring_id && t.due_date).map(t => key(t.recurring_id!, t.due_date!)))
  return { ...d, transactions: d.transactions.map(t => {
    const r = t.recurring_id && !t.due_date && d.recurring.find(x => x.id === t.recurring_id)
    if (!r) return t
    const c = cycleOf(t.date, payday), x = dues(r.day, c.start).next().value
    if (!x || x > c.end || taken.has(key(r.id, x))) return t
    taken.add(key(r.id, x))
    return { ...t, due_date: x }
  }) }
}
/** Dinero en cuentas menos los pagos fijos que faltan (con los atrasados) y el salario que ya entró para el próximo ciclo. */
export function free(d: Data, c: Cycle) {
  const now = today()
  const cash = cashTotal(d, now)
  const pending = sum(bills(d, c).filter(b => !b.paid).map(b => b.amount))
  const reserved = Math.max(0, sum(d.transactions.filter(t => t.date <= now && t.period && t.period > c.end && t.kind !== 'transfer').map(t => IN.has(t.kind) ? t.amount : -t.amount)))
  const daysLeft = Math.max(1, daysBetween(now, c.next))
  const amount = round2(cash - pending - reserved)
  return { cash, pending, reserved, amount, daysLeft, perDay: Math.max(0, Math.floor(amount / daysLeft * 100) / 100) }
}
export function netWorth(d: Data, upTo?: string) {
  return sum([
    cashTotal(d, upTo), ...d.goals.map(g => goalSaved(d, g, upTo)),
    ...d.recurring.map(r => -(plan(d, r, upTo ?? today())?.owed ?? 0)),
    ...d.debts.map(x => debtLeft(d, x, upTo) * (x.direction === 'owe' ? -1 : 1)),
  ])
}
