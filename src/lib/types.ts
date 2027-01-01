export type AccountKind = 'cash' | 'bank' | 'credit'
export type TxKind = 'income' | 'expense' | 'transfer' | 'saving' | 'withdraw' | 'debt_pay' | 'debt_collect'
export type Group = 'needs' | 'wants'
export interface Profile { id: string; full_name: string; payday: number; gross_salary: number; plan: { needs: number; wants: number; save: number }; onboarded: boolean }
export interface Account { id: string; name: string; kind: AccountKind; opening: number; archived?: boolean }
export interface Category { id: string; name: string; kind: 'income' | 'expense'; grp: Group; budget: number }
export interface Goal { id: string; name: string; target: number; due: string | null }
export interface Debt { id: string; name: string; direction: 'owe' | 'owed'; initial: number; due: string | null }
export interface Recurring { id: string; name: string; amount: number; day: number; account_id: string | null; category_id: string | null; starts?: string | null; installments?: number | null; paid_before?: number; created_at?: string }
export interface Payslip { id: string; date: string; gross: number; extra: number; isss: number; afp: number; renta: number; other: number; net: number; note: string }
export interface Tx {
  id: string; kind: TxKind; amount: number; date: string; note: string; account_id: string
  to_account_id: string | null; category_id: string | null; goal_id: string | null
  debt_id: string | null; recurring_id: string | null; payslip_id: string | null; created_at?: string
  /** Vencimiento que cubre el pago de un pago fijo. Puede ser anterior a `date` si se pagó tarde. */
  due_date?: string | null
  /** Fecha del ciclo al que pertenece, cuando no es el de `date` (salario depositado antes del día de pago). */
  period?: string | null
}
export interface Data {
  accounts: Account[]; categories: Category[]; goals: Goal[]; debts: Debt[]
  recurring: Recurring[]; payslips: Payslip[]; transactions: Tx[]
}
export type Table = keyof Data
export type Row<T extends Table> = Data[T][number]
export const TABLES: Table[] = ['accounts', 'categories', 'goals', 'debts', 'recurring', 'payslips', 'transactions']
export const KIND_LABEL: Record<TxKind, string> = {
  income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia', saving: 'Ahorro',
  withdraw: 'Retiro de ahorro', debt_pay: 'Abono a deuda', debt_collect: 'Cobro de préstamo',
}
