import { KIND_LABEL, type Data, type Tx } from './types'
import { today } from './cycle'

function download(name: string, body: string, type: string) {
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([body], { type }))
  a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000)
}
const preview = import.meta.env.VITE_PREVIEW === '1'
// Un texto que empieza con = + - @ se ejecutaría como fórmula al abrirlo en Excel.
const cell = (v: unknown) => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"` }
export function toCsv(d: Data, txs: Tx[]) {
  const n = (xs: { id: string; name: string }[], id: string | null) => xs.find(x => x.id === id)?.name ?? ''
  return '\ufeff' + [['Fecha', 'Tipo', 'Monto', 'Cuenta', 'Cuenta destino', 'Categoría', 'Meta', 'Deuda', 'Nota'],
    ...txs.map(t => [t.date, KIND_LABEL[t.kind], t.amount, n(d.accounts, t.account_id), n(d.accounts, t.to_account_id), n(d.categories, t.category_id), n(d.goals, t.goal_id), n(d.debts, t.debt_id), t.note])]
    .map(r => r.map(cell).join(',')).join('\r\n')
}
export function exportCsv(d: Data, txs: Tx[], toast: (m: string) => void) {
  if (preview) return toast('La descarga funciona en la app publicada, no en esta demo')
  download(`movimientos-${today()}.csv`, toCsv(d, txs), 'text/csv'); toast(`${txs.length} movimientos exportados`)
}
export function exportJson(d: Data, toast: (m: string) => void) {
  if (preview) return toast('La descarga funciona en la app publicada, no en esta demo')
  download(`respaldo-${today()}.json`, JSON.stringify(d, null, 2), 'application/json'); toast('Respaldo descargado')
}
