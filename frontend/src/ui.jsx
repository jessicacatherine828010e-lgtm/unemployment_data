import React, { useEffect, useRef, useState } from 'react'
import createPlotlyComponent from 'react-plotly.js/factory'
import Plotly from 'plotly.js-dist-min'
import { Maximize2, Loader2, AlertTriangle } from 'lucide-react'
const Plot = createPlotlyComponent(Plotly)
const font = { color: '#cbd5e1', family: 'Manrope' }
export const L = (o = {}) => ({ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font, margin: { l: 55, r: 20, t: 20, b: 50 }, legend: { orientation: 'h' }, xaxis: { gridcolor: '#1b2748' }, yaxis: { gridcolor: '#1b2748' }, ...o })
export const S3 = (x, y, z, extra = {}) => ({ paper_bgcolor: 'rgba(0,0,0,0)', font, margin: { l: 0, r: 0, t: 10, b: 0 }, legend: { orientation: 'h' },
  scene: { xaxis: { title: x, gridcolor: '#22305a' }, yaxis: { title: y, gridcolor: '#22305a', ...(extra.y || {}) }, zaxis: { title: z, gridcolor: '#22305a' }, bgcolor: 'rgba(0,0,0,0)' } })
export const Chart = ({ data, layout, h = 360 }) => <Plot data={data} layout={layout} useResizeHandler style={{ width: '100%', height: h }} config={{ responsive: true, displaylogo: false, toImageButtonOptions: { format: 'png', scale: 2 } }} />
export function Card({ title, note, children, className = '' }) {
  const ref = useRef()
  return <section ref={ref} className={`glass p-4 bg-ink/80 ${className}`}>
    <div className="flex items-center justify-between mb-2"><h3 className="font-display font-semibold text-slate-100">{title}</h3>
      <button aria-label="Full screen" className="text-slate-400 hover:text-cyan-300" onClick={() => ref.current.requestFullscreen?.()}><Maximize2 size={16} /></button></div>
    {children}{note && <p className="text-sm text-slate-400 mt-2">{note}</p>}</section>
}
export const Async = ({ s, children }) => s.loading ? <div className="p-10 flex justify-center text-cyan-300"><Loader2 className="animate-spin" /></div>
  : s.err ? <div className="glass p-6 text-amber-300 flex gap-2"><AlertTriangle size={18} />{s.err}</div> : s.data?.empty ? <Empty msg={s.data.message} /> : children(s.data)
export const Empty = ({ msg }) => <div className="glass p-6 text-slate-400">{msg}</div>
export function Counter({ v, dec = 2, suffix = '' }) {
  const [x, set] = useState(0)
  useEffect(() => { if (v == null) return; let f, t0; const run = t => { t0 ??= t; const p = Math.min((t - t0) / 800, 1); set(v * p); if (p < 1) f = requestAnimationFrame(run) }; f = requestAnimationFrame(run); return () => cancelAnimationFrame(f) }, [v])
  return v == null ? <span className="text-slate-500">N/A</span> : <span>{x.toLocaleString(undefined, { maximumFractionDigits: dec })}{suffix}</span>
}
export const KPI = ({ label, v, suffix, dec, text }) => <div className="glass p-4 hover:border-cyan-400/60 transition"><div className="text-xs text-slate-400">{label}</div>
  <div className="font-display text-2xl text-cyan-300 mt-1">{text !== undefined ? (text ?? <span className="text-slate-500">N/A</span>) : <Counter v={v} suffix={suffix} dec={dec} />}</div></div>
