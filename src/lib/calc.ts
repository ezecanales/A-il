import type { Data, Tx, Debt, Goal, Account, Group, Recurring } from './types'
import { sum, round2 } from './money'
import { inCycle, dueIn, today, daysBetween, cycleOf, addMonths, type Cycle } from './cycle'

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
export const isSpend = (t: Tx) => t.kind === 'expense' || t.kind === 'debt_pay'

export function totals(d: Data, c: Cycle) {
  const tx = d.transactions.filter(t => inCycle(t.date, c))
  const income = sum(tx.filter(t => t.kind === 'income').map(t => t.amount))
  const expense = sum(tx.filter(isSpend).map(t => t.amount))
  const saved = sum(tx.map(t => t.kind === 'saving' ? t.amount : t.kind === 'withdraw' ? -t.amount : 0))
  return { income, expense, saved, left: round2(income - expense) }
}
export function byCategory(d: Data, c: Cycle, kind: 'income' | 'expense' = 'expense') {
  const m = new Map<string, number[]>()
  for (const t of d.transactions) {
    if (!inCycle(t.date, c)) continue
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
  const g = (grp: Group) => sum(d.transactions.filter(t => inCycle(t.date, c) && (
    t.kind === 'debt_pay' ? grp === 'needs' : t.kind === 'expense' && (d.categories.find(x => x.id === t.category_id)?.grp ?? 'wants') === grp)).map(t => t.amount))
  return { needs: g('needs'), wants: g('wants'), save: totals(d, c).saved }
}
/** Avance de una compra a cuotas; null si el pago se repite sin fin. */
export function plan(d: Data, r: Recurring, upTo = '9999') {
  if (!r.installments) return null
  const inApp = d.transactions.filter(t => t.recurring_id === r.id && t.date <= upTo).length
  const paid = Math.min(r.installments, (r.paid_before ?? 0) + inApp), left = r.installments - paid
  return { total: r.installments, inApp, paid, left, owed: round2(left * r.amount) }
}
/** Próximo vencimiento sin pagar, a partir del ciclo actual. */
export function nextDue(d: Data, r: Recurring, payday: number, now = today()): string {
  let c = cycleOf(now, payday)
  if (r.starts && r.starts > c.end) return r.starts
  for (let i = 0; i < 3; i++) {
    const due = dueIn(c, r.day)
    if (!d.transactions.some(t => t.recurring_id === r.id && inCycle(t.date, c)) && !(r.starts && due < r.starts)) return due
    c = cycleOf(c.next, payday)
  }
  return dueIn(c, r.day)
}
export const lastDue = (r: Recurring, next: string, left: number) => addMonths(next, left - 1, r.day)
export function bills(d: Data, c: Cycle) {
  return d.recurring.map(r => {
    const paid = d.transactions.find(t => t.recurring_id === r.id && inCycle(t.date, c))
    return { ...r, due: dueIn(c, r.day), paid }
  }).filter(b => b.paid || (!(b.starts && b.due < b.starts) && plan(d, b)?.left !== 0)).sort((a, b) => a.due.localeCompare(b.due))
}
/** Dinero en cuentas menos los pagos fijos que faltan antes del próximo día de pago. */
export function free(d: Data, c: Cycle) {
  const now = today()
  const cash = cashTotal(d, now)
  const pending = sum(bills(d, c).filter(b => !b.paid).map(b => b.amount))
  const daysLeft = Math.max(1, daysBetween(now, c.next))
  const amount = round2(cash - pending)
  return { cash, pending, amount, daysLeft, perDay: Math.max(0, Math.floor(amount / daysLeft * 100) / 100) }
}
export function netWorth(d: Data, upTo?: string) {
  return sum([
    cashTotal(d, upTo), ...d.goals.map(g => goalSaved(d, g, upTo)),
    ...d.recurring.map(r => -(plan(d, r, upTo ?? today())?.owed ?? 0)),
    ...d.debts.map(x => debtLeft(d, x, upTo) * (x.direction === 'owe' ? -1 : 1)),
  ])
}
