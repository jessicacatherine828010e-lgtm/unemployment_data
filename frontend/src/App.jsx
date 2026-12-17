import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Menu, Activity } from 'lucide-react'
import { api, useApi } from './api.js'
import { Counter } from './ui.jsx'
import { Overview, Explorer, Trends, Covid, Viz3D, Stats, Insights, Reports } from './pages.jsx'

const NAV = [['overview', 'Overview'], ['explorer', 'Dataset Explorer'], ['trends', 'Unemployment Trends'], ['covid', 'COVID-19 Impact'], ['viz', '3D Visualizations'], ['stats', 'Statistical Analysis'], ['insights', 'AI Insights'], ['reports', 'Reports']]

export default function App() {
  const [page, setPage] = useState('landing'), [open, setOpen] = useState(false), [f, setF] = useState({}), [list, setList] = useState([]), [ver, setVer] = useState(0)
  useEffect(() => { api('/datasets').then(d => { setList(d.datasets); setF(x => ({ ...x, ds: x.ds || d.datasets[0] })) }).catch(() => {}) }, [ver])
  const p = { ...f, region: f.region?.join(',') }
  const sum = useApi('/dataset/summary', p, !!f.ds || list.length > 0)
  const o = sum.data?.options, set = (k, v) => setF(x => ({ ...x, [k]: v || '' }))
  const Page = { overview: Overview, explorer: Explorer, trends: Trends, covid: Covid, viz: Viz3D, stats: Stats, insights: Insights, reports: Reports }[page]
  const k = sum.data?.kpis
  return <div className="min-h-screen">
    <header className="sticky top-0 z-20 glass rounded-none border-x-0 border-t-0 px-4 py-3 flex items-center gap-4">
      <button className="font-display font-extrabold text-cyan-300 flex gap-2 items-center" onClick={() => setPage('landing')}><Activity size={18} />UNEMPLOYMENT INTELLIGENCE</button>
      <button className="lg:hidden ml-auto" aria-label="Menu" onClick={() => setOpen(!open)}><Menu /></button>
      <nav className={`${open ? 'flex' : 'hidden'} lg:flex flex-col lg:flex-row gap-1 lg:ml-auto absolute lg:static top-full left-0 right-0 bg-ink lg:bg-transparent p-3 lg:p-0`}>
        {NAV.map(([id, t]) => <button key={id} onClick={() => { setPage(id); setOpen(false) }} className={`px-3 py-1.5 rounded-md text-sm text-left ${page === id ? 'bg-cyan-400/15 text-cyan-300' : 'text-slate-300 hover:text-white'}`}>{t}</button>)}</nav></header>
    {page === 'landing' ? <section className="relative overflow-hidden">
      <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
      <div className="relative max-w-6xl mx-auto px-6 py-24 grid lg:grid-cols-2 gap-10 items-center">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7 }}>
          <h1 className="font-display font-extrabold text-4xl sm:text-6xl leading-tight bg-gradient-to-r from-cyan-300 to-violet-400 bg-clip-text text-transparent">UNEMPLOYMENT INTELLIGENCE</h1>
          <p className="mt-4 text-lg text-slate-300 max-w-xl">Understanding Employment Patterns Through Data Science, Machine Learning and Advanced Visualization.</p>
          <p className="mt-3 text-slate-400 max-w-xl">Upload India's monthly unemployment datasets and get cleaning reports, trends, a COVID-19 comparison, statistics and 3D charts, all computed by a Python backend from your files.</p>
          <div className="mt-6 flex gap-3"><button className="btn btn-primary" onClick={() => setPage('overview')}>Upload Dataset</button><button className="btn btn-ghost" onClick={() => setPage('trends')}>Explore Dashboard</button></div></motion.div>
        <div className="relative h-72 hidden lg:block" aria-hidden>
          {[['Average unemployment', k?.avg_rate, '%', 'top-2 left-4'], ['Peak rate', k?.max_rate, '%', 'top-24 right-0'], ['Regions analysed', k?.regions, '', 'bottom-4 left-16']].map(([t, v, s, pos], i) =>
            <div key={t} className={`glass p-4 absolute bob ${pos}`} style={{ animationDelay: `${i}s` }}><div className="text-xs text-slate-400">{t}</div><div className="font-display text-3xl text-cyan-300"><Counter v={v ?? null} suffix={s} dec={s ? 2 : 0} /></div></div>)}</div></div></section>
    : <main className="max-w-7xl mx-auto p-4 space-y-4">
      <div className="glass p-3 flex flex-wrap gap-2 items-center text-sm">
        <select className="inp" value={f.ds || ''} onChange={e => setF({ ds: e.target.value })}>{list.map(n => <option key={n}>{n}</option>)}</select>
        {o && <><select className="inp" value={f.region?.[0] || ''} onChange={e => setF(x => ({ ...x, region: e.target.value ? [e.target.value] : undefined }))}><option value="">All regions / states</option>{o.regions.map(r => <option key={r}>{r}</option>)}</select>
          {o.zones.length > 0 && <select className="inp" value={f.zone || ''} onChange={e => set('zone', e.target.value)}><option value="">All zones</option>{o.zones.map(r => <option key={r}>{r}</option>)}</select>}
          {o.areas.length > 0 && <select className="inp" value={f.area || ''} onChange={e => set('area', e.target.value)}><option value="">Urban + Rural</option>{o.areas.map(r => <option key={r}>{r}</option>)}</select>}
          <select className="inp" value={f.year || ''} onChange={e => set('year', e.target.value)}><option value="">All years</option>{o.years.map(r => <option key={r}>{r}</option>)}</select>
          <select className="inp" value={f.month || ''} onChange={e => set('month', e.target.value)}><option value="">All months</option>{[...Array(12)].map((_, i) => <option key={i} value={i + 1}>{new Date(2000, i).toLocaleString('en', { month: 'long' })}</option>)}</select>
          <input type="date" className="inp" min={o.date_min} max={o.date_max} value={f.start || ''} onChange={e => set('start', e.target.value)} aria-label="Start date" />
          <input type="date" className="inp" min={o.date_min} max={o.date_max} value={f.end || ''} onChange={e => set('end', e.target.value)} aria-label="End date" />
          <button className="btn btn-ghost" onClick={() => setF({ ds: f.ds })}>Reset</button></>}</div>
      {sum.err && page !== 'overview' ? <div className="glass p-6 text-amber-300">{sum.err}</div> : <Page p={p} sum={sum.data} onLoaded={ds => { setVer(v => v + 1); setF({ ds }) }} />}</main>}</div>
}
