import type { Data, Profile, Tx } from './types'
import { addDays, cycleOf, dueIn, shift, today } from './cycle'
import { deductions } from './money'

// Datos inventados para la demostración. No representan a nadie.
export const demoProfile = (): Profile => ({ id: 'demo', full_name: 'Persona de ejemplo', payday: 20, gross_salary: 750, plan: { needs: 50, wants: 30, save: 20 }, onboarded: true })
export function demoData(): Data {
  const cat = (id: string, name: string, kind: 'income' | 'expense', grp: 'needs' | 'wants' = 'needs', budget = 0) => ({ id, name, kind, grp, budget })
  const d: Data = {
    accounts: [{ id: 'bank', name: 'Banco', kind: 'bank', opening: 180 }, { id: 'cash', name: 'Efectivo', kind: 'cash', opening: 25 }],
    categories: [cat('sal', 'Salario', 'income'), cat('bono', 'Aguinaldo y bonos', 'income'), cat('oi', 'Otros ingresos', 'income'),
      cat('food', 'Comida', 'expense', 'needs', 130), cat('bus', 'Transporte', 'expense', 'needs', 50), cat('home', 'Casa y servicios', 'expense', 'needs', 120),
      cat('tel', 'Teléfono e internet', 'expense', 'needs', 30), cat('stu', 'Estudios', 'expense', 'needs', 80), cat('sub', 'Suscripciones', 'expense', 'wants', 15),
      cat('out', 'Salidas y antojos', 'expense', 'wants', 50), cat('buy', 'Compras', 'expense', 'wants', 40)],
    goals: [{ id: 'g1', name: 'Fondo de emergencia', target: 1200, due: null }, { id: 'g2', name: 'Laptop nueva', target: 800, due: addDays(today(), 240) }],
    debts: [{ id: 'd1', name: 'Teléfono a plazos', direction: 'owe', initial: 240, due: addDays(today(), 150) }],
    recurring: [{ id: 'r1', name: 'Aporte a la casa', amount: 100, day: 22, account_id: 'bank', category_id: 'home' },
      { id: 'r2', name: 'Plan del teléfono', amount: 15, day: 5, account_id: 'bank', category_id: 'tel' },
      { id: 'r3', name: 'Mensualidad de estudios', amount: 65, day: 10, account_id: 'bank', category_id: 'stu' },
      { id: 'r4', name: 'Música', amount: 5.99, day: 14, account_id: 'bank', category_id: 'sub' },
      { id: 'r5', name: 'Computadora', amount: 45, day: 23, account_id: 'bank', category_id: 'buy', installments: 12, paid_before: 1 }],
    payslips: [], transactions: [],
  }
  let i = 0
  const now = today()
  const add = (x: Partial<Tx> & Pick<Tx, 'kind' | 'amount' | 'date'>) => {
    if (x.date <= now) d.transactions.push({ id: `t${i++}`, note: '', account_id: 'bank', to_account_id: null, category_id: null, goal_id: null, debt_id: null, recurring_id: null, payslip_id: null, ...x })
  }
  const cur = cycleOf(now, 20), k = deductions(750)
  for (let n = 5; n >= 0; n--) {
    const c = shift(cur, -n, 20), id = `p${n}`
    d.payslips.push({ id, date: c.start, gross: 750, extra: 0, isss: k.isss, afp: k.afp, renta: k.renta, other: 0, net: k.net, note: '' })
    add({ kind: 'income', amount: k.net, date: c.start, category_id: 'sal', payslip_id: id, note: 'Salario' })
    add({ kind: 'transfer', amount: 120, date: addDays(c.start, 1), to_account_id: 'cash', note: 'Retiro de cajero' })
    add({ kind: 'saving', amount: 70 + (5 - n) * 5, date: addDays(c.start, 1), goal_id: 'g1' })
    add({ kind: 'saving', amount: 30, date: addDays(c.start, 1), goal_id: 'g2' })
    if (n < 3) add({ kind: 'debt_pay', amount: 40, date: addDays(c.start, 2), debt_id: 'd1', note: 'Cuota' })
    for (const r of d.recurring) add({ kind: 'expense', amount: r.amount, date: dueIn(c, r.day), category_id: r.category_id, recurring_id: r.id, due_date: dueIn(c, r.day), note: r.name })
    const day: [number, string, number, string, string][] = [[1, 'food', 28.4, 'Súper', 'bank'], [3, 'bus', 10, 'Pasajes de la semana', 'cash'], [4, 'food', 6.5, 'Almuerzo', 'cash'],
      [6, 'out', 14.75, 'Cine', 'bank'], [8, 'food', 24.1, 'Súper', 'bank'], [10, 'bus', 10, 'Pasajes de la semana', 'cash'], [12, 'food', 5.25, 'Pupusas', 'cash'],
      [15, 'buy', 22 + n * 4, 'Ropa', 'bank'], [17, 'bus', 10, 'Pasajes de la semana', 'cash'], [18, 'food', 31.2, 'Súper', 'bank'], [22, 'out', 11.5, 'Salida', 'cash'], [24, 'bus', 10, 'Pasajes de la semana', 'cash'], [26, 'food', 18.9, 'Súper', 'bank']]
    for (const [o, category_id, amount, note, account_id] of day) add({ kind: 'expense', amount: amount + (n % 3), date: addDays(c.start, o), category_id, note, account_id })
  }
  return d
}
