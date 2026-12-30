import { expect, test } from 'vitest'
import { deductions, parseMoney, sum } from '../src/lib/money'
import { cycleOf, dueIn, shift } from '../src/lib/cycle'
import { accountBalance, bills, debtLeft, lastDue, nextDue, plan, goalSaved, netWorth, totals } from '../src/lib/calc'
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
  const pay = (date: string) => ({ id: date, kind: 'expense', amount: 100, date, note: '', account_id: 'b', recurring_id: 'r' }) as Tx
  const d = (...p: string[]): Data => ({ accounts: [], categories: [], goals: [], debts: [], payslips: [], recurring: [r], transactions: p.map(pay) })
  const dic = cycleOf('2026-12-30', 20), ene = cycleOf('2027-01-25', 20), abr = cycleOf('2027-04-25', 20)
  expect(bills(d(), dic)).toHaveLength(0)
  expect(nextDue(d(), r, 20, '2026-12-30')).toBe('2027-01-23')
  expect(bills(d(), ene)[0].due).toBe('2027-01-23')
  expect(plan(d(), r)).toMatchObject({ paid: 1, left: 3, owed: 300 })
  expect(lastDue(r, '2027-01-23', 3)).toBe('2027-03-23')
  expect(nextDue(d('2027-01-23'), r, 20, '2027-01-25')).toBe('2027-02-23')
  const all = d('2027-01-23', '2027-02-23', '2027-03-23')
  expect(plan(all, r)).toMatchObject({ paid: 4, left: 0, owed: 0 })
  expect(bills(all, abr)).toHaveLength(0)
  expect(netWorth(d('2027-01-23'), '2027-02-01')).toBe(-200)
})
