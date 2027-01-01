import { afterEach, expect, test, vi } from 'vitest'
import { deductions, parseMoney, sum } from '../src/lib/money'
import { cycleOf, dueIn, payCycle, shift } from '../src/lib/cycle'
import { accountBalance, bills, debtLeft, envelopes, free, lastDue, nextDue, openingFor, plan, goalSaved, netWorth, shares, totals, withDue } from '../src/lib/calc'
import type { Data, Recurring, Tx } from '../src/lib/types'

test('descuentos de ley', () => {
  expect(deductions(800)).toEqual({ isss: 24, afp: 58, base: 718, renta: 34.47, net: 683.53 })
  expect(deductions(750).afp).toBe(54.38)
  expect(deductions(600).renta).toBe(0)
  expect(deductions(1500).isss).toBe(30)
  expect(deductions(0).net).toBe(0)
})
test('montos escritos', () => {
  expect(parseMoney('$1,234.50')).toBe(1234.5)
  expect(parseMoney('12,50')).toBe(12.5)
  expect(parseMoney('1,234')).toBe(1234)
  expect(parseMoney('abc')).toBeNaN()
  expect(sum([0.1, 0.2])).toBe(0.3)
})
test('ciclos del día 20 y fin de mes', () => {
  expect(cycleOf('2027-01-19', 20)).toMatchObject({ start: '2026-12-20', end: '2027-01-19' })
  expect(cycleOf('2027-01-20', 20)).toMatchObject({ start: '2027-01-20', next: '2027-02-20' })
  expect(cycleOf('2027-02-28', 31)).toMatchObject({ start: '2027-02-28', next: '2027-03-31' })
  const c = cycleOf('2027-01-25', 20)
  expect(dueIn(c, 5)).toBe('2027-02-05'); expect(dueIn(c, 25)).toBe('2027-01-25')
  expect(shift(c, -2, 20).start).toBe('2026-11-20'); expect(shift(c, 1, 20).start).toBe('2027-02-20')
})
test('saldos, metas, deudas y patrimonio cuadran', () => {
  const t = (x: Partial<Tx>): Tx => ({ id: Math.random() + '', kind: 'expense', amount: 0, date: '2027-01-22', note: '', account_id: 'b', to_account_id: null, category_id: null, goal_id: null, debt_id: null, recurring_id: null, payslip_id: null, ...x })
  const d: Data = {
    accounts: [{ id: 'b', name: 'B', kind: 'bank', opening: 100 }, { id: 'c', name: 'C', kind: 'cash', opening: 0 }],
    categories: [], recurring: [], payslips: [],
    goals: [{ id: 'g', name: 'G', target: 500, due: null }], debts: [{ id: 'x', name: 'X', direction: 'owe', initial: 200, due: null }],
    transactions: [t({ kind: 'income', amount: 700 }), t({ amount: 50.25 }), t({ kind: 'transfer', amount: 60, to_account_id: 'c' }),
      t({ kind: 'saving', amount: 100, goal_id: 'g' }), t({ kind: 'withdraw', amount: 20, goal_id: 'g' }), t({ kind: 'debt_pay', amount: 40, debt_id: 'x' })],
  }
  expect(accountBalance(d, d.accounts[0], '9999')).toBe(569.75)
  expect(accountBalance(d, d.accounts[1], '9999')).toBe(60)
  expect(goalSaved(d, d.goals[0], '9999')).toBe(80)
  expect(debtLeft(d, d.debts[0], '9999')).toBe(160)
  expect(netWorth(d, '9999')).toBe(549.75)
  expect(totals(d, cycleOf('2027-01-22', 20))).toEqual({ income: 700, expense: 90.25, saved: 80, left: 609.75 })
})

test('compra a cuotas: empieza cuando toca, avanza y termina', () => {
  const r: Recurring = { id: 'r', name: 'Compu', amount: 100, day: 23, account_id: 'b', category_id: null, starts: '2027-01-23', installments: 4, paid_before: 1 }
  const pay = (date: string) => ({ id: date, kind: 'expense', amount: 100, date, note: '', account_id: 'b', recurring_id: 'r', due_date: date }) as Tx
  const d = (...p: string[]): Data => ({ accounts: [], categories: [], goals: [], debts: [], payslips: [], recurring: [r], transactions: p.map(pay) })
  const dic = cycleOf('2026-12-30', 20), ene = cycleOf('2027-01-25', 20), abr = cycleOf('2027-04-25', 20)
  expect(bills(d(), dic)).toHaveLength(0)
  expect(nextDue(d(), r, 20, '2026-12-30')).toBe('2027-01-23')
  expect(bills(d(), ene)[0].due).toBe('2027-01-23')
  expect(plan(d(), r)).toMatchObject({ paid: 1, left: 3, owed: 300 })
  expect(lastDue(d(), r, 20, 3, '2026-12-30')).toBe('2027-03-23')
  expect(nextDue(d('2027-01-23'), r, 20, '2027-01-25')).toBe('2027-02-23')
  const all = d('2027-01-23', '2027-02-23', '2027-03-23')
  expect(plan(all, r)).toMatchObject({ paid: 4, left: 0, owed: 0 })
  expect(bills(all, abr)).toHaveLength(0)
  expect(netWorth(d('2027-01-23'), '2027-02-01')).toBe(-200)
})

// --- Fallas corregidas ---
afterEach(() => { vi.useRealTimers() })
const on = (s: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${s}T12:00:00`)) }
const tx = (x: Partial<Tx>): Tx => ({ id: Math.random() + '', kind: 'expense', amount: 0, date: '2027-01-20', note: '', account_id: 'b', to_account_id: null, category_id: null, goal_id: null, debt_id: null, recurring_id: null, payslip_id: null, ...x })
const base = (transactions: Tx[], recurring: Recurring[] = [], opening = 0): Data => ({ accounts: [{ id: 'b', name: 'B', kind: 'bank', opening }], categories: [], goals: [], debts: [], payslips: [], recurring, transactions })
const net15: Recurring = { id: 'i', name: 'Internet', amount: 30, day: 15, account_id: 'b', category_id: null, starts: '2027-01-15' }

test('un pago atrasado sigue pendiente y no salda el mes siguiente', () => {
  on('2027-01-21')
  const c = cycleOf('2027-01-21', 20)
  expect(bills(base([], [net15]), c).map(b => b.due)).toEqual(['2027-01-15', '2027-02-15'])
  expect(free(base([], [net15], 500), c)).toMatchObject({ pending: 60, amount: 440 })
  const late = base([tx({ amount: 30, date: '2027-01-21', recurring_id: 'i', due_date: '2027-01-15' })], [net15], 500)
  expect(bills(late, c).map(b => [b.due, !!b.paid])).toEqual([['2027-01-15', true], ['2027-02-15', false]])
  expect(free(late, c)).toMatchObject({ cash: 470, pending: 30, amount: 440 })
  expect(nextDue(late, net15, 20)).toBe('2027-02-15')
})
test('las cuotas atrasadas se numeran y no pasan del total', () => {
  const r = { ...net15, installments: 3, paid_before: 1 }
  const list = bills(base([], [r]), cycleOf('2027-06-01', 20))
  expect(list.map(b => [b.due, b.no])).toEqual([['2027-01-15', 2], ['2027-02-15', 3]])
  const skip = base([tx({ recurring_id: 'i', date: '2027-02-15', due_date: '2027-02-15' })], [{ ...r, installments: 4 }])
  expect(lastDue(skip, skip.recurring[0], 20, 2, '2027-02-16')).toBe('2027-03-15')
})
test('los pagos guardados antes de esta versión siguen contando donde estaban', () => {
  const old = withDue(base([tx({ recurring_id: 'i', date: '2027-01-12' }), tx({ recurring_id: 'i', date: '2027-01-13' })], [net15]), 20)
  expect(old.transactions.map(t => t.due_date)).toEqual(['2027-01-15', undefined])
  expect(nextDue(old, net15, 20, '2027-01-25')).toBe('2027-02-15')
})
test('salario depositado el viernes 19 cuenta para el ciclo del 20', () => {
  expect(payCycle('2027-02-19', 20).start).toBe('2027-02-20')
  expect(payCycle('2027-02-20', 20).start).toBe('2027-02-20')
  expect(payCycle('2027-02-10', 20).start).toBe('2027-01-20')
  const d = base([tx({ kind: 'income', amount: 600, date: '2027-01-20' }), tx({ kind: 'expense', amount: 500, date: '2027-02-01' }), tx({ kind: 'income', amount: 600, date: '2027-02-19', period: '2027-02-20' })])
  const jan = cycleOf('2027-02-19', 20), feb = cycleOf('2027-02-20', 20)
  expect(totals(d, jan).income).toBe(600); expect(totals(d, feb).income).toBe(600)
  on('2027-02-19'); expect(free(d, jan)).toMatchObject({ cash: 700, reserved: 600, amount: 100 })
  on('2027-02-20'); expect(free(d, feb)).toMatchObject({ cash: 700, reserved: 0, amount: 700 })
})
test('corregir el saldo de hoy no mezcla movimientos futuros', () => {
  on('2027-01-10')
  const d = base([tx({ kind: 'income', amount: 683, date: '2027-01-20' })], [], 500)
  expect(accountBalance(d, d.accounts[0])).toBe(500)
  expect(openingFor(d, d.accounts[0], 500)).toBe(500)
  expect(openingFor(d, d.accounts[0], 450)).toBe(450)
})

test('el reparto descuenta cada gasto de su parte', () => {
  const plan = { needs: 50, wants: 30, save: 20 }, c = cycleOf('2027-01-25', 20)
  const d: Data = { ...base([tx({ amount: 20, category_id: 'n' }), tx({ amount: 5 }), tx({ amount: 99, date: '2027-01-19' })]), categories: [{ id: 'n', name: 'Comida', kind: 'expense', grp: 'needs', budget: 0 }] }
  const e = envelopes(d, c, plan, 590.64)
  expect(e).toMatchObject({ net: 590.64, estimated: true, left: 565.64 })
  expect(e.rows.map(r => [r.total, r.used, r.left])).toEqual([[295.32, 20, 275.32], [177.19, 5, 172.19], [118.13, 0, 118.13]])
  const slip = { id: 'p', date: '2027-01-20', gross: 0, extra: 0, isss: 0, afp: 0, renta: 0, other: 0, net: 600, note: '' }
  expect(envelopes({ ...d, payslips: [slip] }, c, plan, 590.64)).toMatchObject({ net: 600, estimated: false, left: 575 })
  const s = shares(100.01, { needs: 33, wants: 33, save: 34 }); expect(sum([s.needs, s.wants, s.save])).toBe(100.01)
})
