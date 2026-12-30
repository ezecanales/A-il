// Los montos se suman en centavos para evitar errores de punto flotante.
export const round2 = (n: number) => Math.round(Number((n * 100).toPrecision(13))) / 100
export const sum = (xs: number[]) => xs.reduce((a, x) => a + Math.round(Number((x * 100).toPrecision(13))), 0) / 100
const f = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const usd = (n: number) => f.format(Object.is(n, -0) ? 0 : n)
export const usd0 = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)

/** Acepta "1,234.50", "$12", "12,50". Devuelve NaN si no es un monto. */
export function parseMoney(s: string): number {
  let t = s.replace(/[$\s]/g, '')
  if (!t) return NaN
  if (/^-?\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.')
  t = t.replace(/,/g, '')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? round2(Number(t)) : NaN
}

/**
 * Descuentos de ley mensuales en El Salvador, 2026.
 * ISSS 3 % (tope de base $1,000). AFP 7.25 % (tope de base $7,045.06).
 * Renta: tabla de retención mensual del Decreto Ejecutivo N.º 10 de 2025.
 * Si la ley cambia, este es el único lugar que hay que actualizar.
 */
export const LAW = {
  isss: { rate: 0.03, cap: 1000 },
  afp: { rate: 0.0725, cap: 7045.06 },
  renta: [
    { over: 2038.10, rate: 0.30, fixed: 288.57 },
    { over: 895.24, rate: 0.20, fixed: 60 },
    { over: 550, rate: 0.10, fixed: 17.67 },
  ],
}
export function deductions(taxable: number) {
  const isss = round2(Math.min(taxable, LAW.isss.cap) * LAW.isss.rate)
  const afp = round2(Math.min(taxable, LAW.afp.cap) * LAW.afp.rate)
  const base = round2(taxable - isss - afp)
  const b = LAW.renta.find(r => base > r.over)
  const renta = b ? round2(b.fixed + (base - b.over) * b.rate) : 0
  return { isss, afp, base, renta, net: round2(taxable - isss - afp - renta) }
}
