// Un ciclo va de un día de pago al día anterior del siguiente. Fechas como 'YYYY-MM-DD' locales.
const p = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
export const today = () => iso(new Date())
export const toDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d) }
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5)
/** Día del mes, recortado al último día si el mes es más corto. */
const clamp = (y: number, m: number, day: number) => {
  const last = new Date(y, m + 1, 0).getDate()
  return iso(new Date(y, m, Math.min(day, last)))
}
export interface Cycle { start: string; end: string; next: string; days: number }
export function cycleOf(date: string, payday: number): Cycle {
  const d = toDate(date), y = d.getFullYear(), m = d.getMonth()
  const off = date >= clamp(y, m, payday) ? 0 : -1
  const s = new Date(y, m + off, 1)
  const start = clamp(s.getFullYear(), s.getMonth(), payday)
  const n = new Date(s.getFullYear(), s.getMonth() + 1, 1)
  const next = clamp(n.getFullYear(), n.getMonth(), payday)
  return { start, next, end: addDays(next, -1), days: daysBetween(start, next) }
}
export const shift = (c: Cycle, n: number, payday: number): Cycle => {
  let r = c
  for (let i = 0; i < Math.abs(n); i++) r = cycleOf(n < 0 ? addDays(r.start, -1) : r.next, payday)
  return r
}
export const inCycle = (d: string, c: Cycle) => d >= c.start && d <= c.end
/** Fecha en que cae un pago mensual dentro del ciclo. */
export function dueIn(c: Cycle, day: number): string {
  const s = toDate(c.start)
  const a = clamp(s.getFullYear(), s.getMonth(), day)
  if (inCycle(a, c)) return a
  const e = toDate(c.end)
  const b = clamp(e.getFullYear(), e.getMonth(), day)
  return b > c.end ? c.end : b < c.start ? c.start : b
}
/** La misma fecha n meses después, recortada si el mes es más corto. */
export const addMonths = (s: string, n: number, day = toDate(s).getDate()) => { const d = toDate(s), m = new Date(d.getFullYear(), d.getMonth() + n, 1); return clamp(m.getFullYear(), m.getMonth(), day) }
/** Vencimientos mensuales de un día, desde una fecha (incluida). */
export function* dues(day: number, from: string) {
  for (let n = 0; n < 1200; n++) { const x = addMonths(`${from.slice(0, 7)}-01`, n, day); if (x >= from) yield x }
}
/** Ciclo que paga un salario: si entra hasta 5 días antes del día de pago (fin de semana o feriado) es el del ciclo siguiente. */
export const payCycle = (date: string, payday: number): Cycle => {
  const c = cycleOf(date, payday)
  return daysBetween(date, c.next) <= 5 ? cycleOf(c.next, payday) : c
}
const M = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const short = (s: string) => { const d = toDate(s); return `${d.getDate()} ${M[d.getMonth()]}` }
export const long = (s: string) => `${short(s)} ${toDate(s).getFullYear()}`
export const cycleName = (c: Cycle) => `${short(c.start)} al ${short(c.end)}`
