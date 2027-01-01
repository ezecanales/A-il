import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { errText } from './store'
import { parseMoney, usd, usd0 } from './lib/money'

export function Modal({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }}
    onMouseDown={e => { if (e.target === ref.current) onClose() }}>
    <div className="modal"><header><h2 id={id}>{title}</h2><button type="button" className="icon" aria-label="Cerrar" onClick={onClose}><X size={20} /></button></header>{children}</div>
  </dialog>
}
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
export function Money({ value, onChange, ...p }: { value: string; onChange(v: string): void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return <span className="money"><i aria-hidden>$</i><input inputMode="decimal" autoComplete="off" placeholder="0.00" value={value} onChange={e => onChange(e.target.value)} {...p} /></span>
}
/** Formulario con estado de envío y error visibles. `onSave` puede lanzar un texto para mostrarlo. */
export function Form({ onSave, submit, children, onDelete, deleteText, deleteLabel = 'Eliminar' }: { onSave(): Promise<void>; submit: string; children: ReactNode; onDelete?(): Promise<void>; deleteText?: string; deleteLabel?: string }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ask, setAsk] = useState(false)
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await f() } catch (x: any) { setErr(typeof x === 'string' ? x : errText(x)); setBusy(false) }
  }
  return <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (!busy) run(onSave) }}>
    {children}
    {err && <p className="error" role="alert">{err}</p>}
    {ask ? <div className="ask"><p>{deleteText ?? 'Se eliminará y no se puede deshacer.'}</p>
      <div className="row"><button type="button" className="btn danger" disabled={busy} onClick={() => run(onDelete!)}>{deleteLabel}</button><button type="button" className="btn ghost" onClick={() => setAsk(false)}>Conservar</button></div></div>
      : <div className="row end">{onDelete && <button type="button" className="btn ghost left" onClick={() => setAsk(true)}>{deleteLabel}</button>}
        <button className="btn" disabled={busy}>{busy ? 'Guardando…' : submit}</button></div>}
  </form>
}
export const need = (s: string, what = 'el monto') => { const n = parseMoney(s); if (!(n > 0)) throw `Escribe ${what} con un número mayor que cero.`; return n }
export const text = (s: string, what = 'un nombre') => { if (!s.trim()) throw `Escribe ${what}.`; return s.trim() }

export function Meter({ value, max, label, warn }: { value: number; max: number; label: string; warn?: boolean }) {
  const pc = max > 0 ? value / max * 100 : 0
  return <div className="meter" data-over={warn && pc > 100} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, Math.max(0, pc)))}>
    <i style={{ width: `${Math.min(100, Math.max(0, pc))}%` }} /></div>
}
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><p>{children}</p>{action}</div>
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => <header className="head"><h1>{title}</h1><div className="row">{children}</div></header>

function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [w, set] = useState(600)
  useEffect(() => { const o = new ResizeObserver(e => { const n = e[0].contentRect.width; if (n > 0) set(n) }); o.observe(ref.current!); return () => o.disconnect() }, [])
  return [ref, w] as const
}
function ticks(lo: number, hi: number) {
  const raw = (hi - lo || 1) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw)!
  const out = []; for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(v)
  return out
}
export interface Series { name: string; color: string; values: number[] }
/** Barras agrupadas o línea, con detalle al pasar el cursor o tocar. */
export function Chart({ labels, series, line, title }: { labels: string[]; series: Series[]; line?: boolean; title: string }) {
  const [ref, w] = useWidth(), [on, setOn] = useState<number | null>(null)
  const H = 220, L = 52, B = 26, T = 10, all = series.flatMap(s => s.values)
  const ts = ticks(Math.min(0, ...all), Math.max(1, ...all)), lo = ts[0], hi = ts[ts.length - 1]
  const y = (v: number) => T + (hi - v) / (hi - lo) * (H - T - B), step = (w - L) / labels.length, x = (i: number) => L + step * (i + .5)
  const bw = Math.min(22, step / series.length * .62), every = Math.ceil(labels.length * 52 / (w - L))
  const bar = (cx: number, v: number) => {
    const y0 = y(0), y1 = y(v), h = Math.abs(y0 - y1), r = Math.min(4, h, bw / 2)
    return h < .5 ? '' : v > 0 ? `M${cx} ${y0}V${y1 + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y0}Z` : `M${cx} ${y0}V${y1 - r}q0 ${r} ${r} ${r}h${bw - 2 * r}q${r} 0 ${r} ${-r}V${y0}Z`
  }
  return <figure className="chart">
    {series.length > 1 && <figcaption className="legend">{series.map(s => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</figcaption>}
    <div ref={ref} onPointerLeave={() => setOn(null)}>
      <svg width={w} height={H} role="img" aria-label={title}>
        {ts.map(t => <g key={t}><line x1={L} x2={w} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} /><text x={L - 8} y={y(t) + 4} textAnchor="end">{usd0(t)}</text></g>)}
        {on !== null && <rect x={L + step * on} y={T} width={step} height={H - T - B} className="band" />}
        {labels.map((l, i) => (labels.length - 1 - i) % every === 0 && <text key={i} x={x(i)} y={H - 6} textAnchor="middle">{l}</text>)}
        {line ? series.map(s => <g key={s.name}><path d={s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('')} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
          {s.values.map((v, i) => (i === on || i === s.values.length - 1) && <circle key={i} cx={x(i)} cy={y(v)} r={5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)}</g>)
          : series.map((s, k) => s.values.map((v, i) => <path key={`${k}-${i}`} fill={s.color} d={bar(x(i) + (k - series.length / 2) * (bw + 2) + 1, v)} />))}
        {labels.map((_, i) => <rect key={i} x={L + step * i} y={0} width={step} height={H} fill="transparent" onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} />)}
      </svg>
      {on !== null && <div className="tip" style={{ left: Math.min(Math.max(x(on), 90), w - 90) }}><b>{labels[on]}</b>{series.map(s => <span key={s.name}><i style={{ background: s.color }} />{s.name}<em>{usd(s.values[on])}</em></span>)}</div>}
    </div>
    <details><summary>Ver como tabla</summary><div className="scroll"><table><thead><tr><th>Ciclo</th>{series.map(s => <th key={s.name}>{s.name}</th>)}</tr></thead>
      <tbody>{labels.map((l, i) => <tr key={i}><td>{l}</td>{series.map(s => <td key={s.name}>{usd(s.values[i])}</td>)}</tr>)}</tbody></table></div></details>
  </figure>
}
