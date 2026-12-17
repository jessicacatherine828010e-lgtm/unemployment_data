import React, { useMemo, useState } from 'react'
import { Upload, Download, FileText } from 'lucide-react'
import { useApi, upload, url } from './api.js'
import { Card, Chart, Async, Empty, KPI, L, S3 } from './ui.jsx'

const C = ['#22d3ee', '#a78bfa', '#f472b6', '#34d399']
const d10 = s => String(s).slice(0, 10)
const Dl = ({ href, children }) => <a className="btn btn-ghost inline-flex gap-2 items-center" href={href}><Download size={15} />{children}</a>

export function Overview({ p, sum, onLoaded }) {
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const go = async files => { setBusy(true); setMsg(''); try { const r = await upload(files); onLoaded(Object.keys(r.reports).map(k => k.replace(/\.[^.]+$/, ''))[0]); setMsg('Uploaded and cleaned.') } catch (e) { setMsg(e.message) } setBusy(false) }
  const k = sum?.kpis, rp = sum?.report
  return <div className="space-y-5">
    <div className="glass p-5 border-dashed" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); go(e.dataTransfer.files) }}>
      <label className="flex flex-wrap items-center gap-3 cursor-pointer"><Upload className="text-cyan-300" />
        <span>Drop CSV or Excel files here, or <b className="text-cyan-300">browse</b>. Each file is inspected on its own.</span>
        <input type="file" multiple accept=".csv,.xlsx,.xls" hidden onChange={e => go(e.target.files)} /></label>
      {busy && <p className="text-cyan-300 mt-2">Processing…</p>}{msg && <p className="text-sm mt-2 text-amber-300">{msg}</p>}</div>
    {k ? <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KPI label="Average unemployment" v={k.avg_rate} suffix="%" /><KPI label="Maximum unemployment" v={k.max_rate} suffix="%" />
        <KPI label="Minimum unemployment" v={k.min_rate} suffix="%" /><KPI label="Estimated employed (latest month)" v={k.total_employed} dec={0} />
        <KPI label="Avg labour participation" v={k.avg_lfpr} suffix="%" /><KPI label="Regions analysed" v={k.regions} dec={0} />
        <KPI label="Highest unemployment region" text={k.highest_region} /><KPI label="Lowest unemployment region" text={k.lowest_region} /></div>
      <p className="text-xs text-slate-500">{sum.kpi_note}</p>
      <Card title="Data cleaning summary" note={rp.operations.join('. ') + '.'}>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          {[['Original rows', rp.original_rows], ['Cleaned rows', rp.cleaned_rows], ['Blank rows', rp.blank_rows], ['Duplicates', rp.duplicates], ['Out-of-range rates', rp.invalid_rates], ['Rows with 0% unemployment (kept, review)', rp.zero_rate_rows]]
            .map(([a, b]) => <div key={a} className="flex justify-between border-b border-edge py-1"><span className="text-slate-400">{a}</span><b>{b}</b></div>)}</div>
        <div className="overflow-x-auto mt-3"><table className="w-full text-sm"><thead className="text-left text-slate-400"><tr><th>Detected as</th><th>Original column</th><th>Original type</th><th>Missing</th></tr></thead>
          <tbody>{Object.entries(rp.columns_detected).map(([a, b]) => <tr key={a} className="border-t border-edge"><td>{a}</td><td>{b}</td><td>{rp.dtypes[b]}</td><td>{rp.missing_values[b]}</td></tr>)}</tbody></table></div>
        <p className="text-sm text-slate-400 mt-2">Date range {rp.date_min} to {rp.date_max}.</p></Card></> : <Empty msg="No dataset loaded. Upload a file above." />}</div>
}

export function Explorer({ p }) {
  const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [sort, setSort] = useState(''); const [dir, setDir] = useState('asc'); const [ver, setVer] = useState('clean'); const [hide, setHide] = useState([])
  const s = useApi('/dataset/rows', { ...p, q, page, sort, dir, version: ver, size: 15 })
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2 items-center"><input className="inp" placeholder="Search…" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} />
      <select className="inp" value={ver} onChange={e => { setVer(e.target.value); setPage(1) }}><option value="clean">Cleaned data</option><option value="raw">Original data</option></select>
      <Dl href={url('/dataset/download', { ...p, kind: 'clean' })}>Cleaned CSV</Dl></div>
    <Async s={s}>{d => <Card title={`${d.total} records`}>
      <div className="flex flex-wrap gap-2 mb-2 text-xs">{d.columns.map(c => <label key={c} className="flex gap-1"><input type="checkbox" checked={!hide.includes(c)} onChange={() => setHide(h => h.includes(c) ? h.filter(x => x !== c) : [...h, c])} />{c}</label>)}</div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr>{d.columns.filter(c => !hide.includes(c)).map(c => <th key={c} className="text-left p-1 cursor-pointer text-slate-400 hover:text-cyan-300" onClick={() => { setDir(sort === c && dir === 'asc' ? 'desc' : 'asc'); setSort(c) }}>{c}{sort === c ? (dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>)}</tr></thead>
        <tbody>{d.rows.map((r, i) => <tr key={i} className="border-t border-edge">{d.columns.filter(c => !hide.includes(c)).map(c => <td key={c} className="p-1 whitespace-nowrap">{c === 'date' && r[c] ? d10(r[c]) : String(r[c] ?? '')}</td>)}</tr>)}</tbody></table></div>
      <div className="flex gap-2 items-center mt-3"><button className="btn btn-ghost" disabled={page < 2} onClick={() => setPage(page - 1)}>Previous</button><span className="text-sm">Page {page} of {Math.max(1, Math.ceil(d.total / 15))}</span>
        <button className="btn btn-ghost" disabled={page * 15 >= d.total} onClick={() => setPage(page + 1)}>Next</button></div></Card>}</Async></div>
}

export function Trends({ p }) {
  const s = useApi('/unemployment/trends', p), rg = useApi('/unemployment/regions', p), [mode, setMode] = useState('rate')
  return <div className="space-y-4"><Async s={s}>{d => { const x = d.series.map(r => d10(r.date)); const yrs = Object.keys(d.month_year); return <>
    <Card title="Monthly unemployment trend" note={d.notes.monthly}><Chart data={[{ x, y: d.series.map(r => r.rate), type: 'scatter', mode: 'lines+markers', line: { color: C[0] }, name: 'Unemployment %' }]} layout={L({ yaxis: { title: '%', gridcolor: '#1b2748' } })} /></Card>
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="Employed vs unemployment" note="Area shows estimated employed (summed across regions); the line shows average unemployment. N/A when employment is absent.">
        <Chart data={[{ x, y: d.series.map(r => r.employed), type: 'scatter', fill: 'tozeroy', line: { color: C[1] }, name: 'Employed' }, { x, y: d.series.map(r => r.rate), yaxis: 'y2', type: 'scatter', line: { color: C[0] }, name: 'Unemployment %' }]}
          layout={L({ yaxis2: { overlaying: 'y', side: 'right', title: '%' } })} /></Card>
      <Card title="Labour participation" note="Average labour participation rate by month."><Chart data={[{ x, y: d.series.map(r => r.lfpr), type: 'scatter', line: { color: C[3] } }]} layout={L()} /></Card>
      <Card title="Yearly comparison" note={d.notes.yearly}><Chart data={[{ x: d.by_year.map(r => r.year), y: d.by_year.map(r => r.rate), type: 'bar', marker: { color: C[0] } }]} layout={L({ xaxis: { type: 'category' } })} /></Card>
      <Card title="Month-by-month, per year" note="Each line is a year; compare the same month across years where data exists."><Chart data={yrs.map((y, i) => ({ x: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], y: d.month_year[y], type: 'scatter', name: y, connectgaps: false, line: { color: C[i % 4] } }))} layout={L()} /></Card></div>
    <Card title="Region × month heatmap" note={d.notes.heatmap}><Chart h={520} data={[{ z: d.heatmap.z, x: d.heatmap.dates, y: d.heatmap.regions, type: 'heatmap', colorscale: 'Viridis', colorbar: { title: '%' } }]} layout={L({ margin: { l: 130, r: 20, t: 10, b: 50 } })} /></Card></> }}</Async>
    <Async s={rg}>{d => <Card title="Region-wise unemployment" note={`Highest average: ${d.regions[0].region} (${d.regions[0].mean}%). Lowest: ${d.regions.at(-1).region} (${d.regions.at(-1).mean}%). Switch the measure below.`}>
      <select className="inp mb-2" value={mode} onChange={e => setMode(e.target.value)}><option value="mean">Average</option><option value="max">Maximum</option><option value="change_first_to_last">Change first→last (pp)</option></select>
      <Chart h={420} data={[{ x: d.regions.map(r => r.region), y: d.regions.map(r => r[mode === 'rate' ? 'mean' : mode]), type: 'bar', marker: { color: d.regions.map(r => r[mode === 'rate' ? 'mean' : mode]), colorscale: 'Plasma' } }]} layout={L({ margin: { l: 50, r: 10, t: 10, b: 110 } })} />
      {d.by_area.length > 0 && <p className="text-sm text-slate-400">By area: {d.by_area.map(a => `${a.area} ${a.rate}%`).join(' · ')}</p>}</Card>}</Async></div>
}

export function Covid({ p }) {
  const s = useApi('/covid/impact', p)
  return <Async s={s}>{d => { const cmp = d.pre_avg != null; const rg = d.regional; return <div className="space-y-4">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3"><KPI label="Average before 2020" v={d.pre_avg} suffix="%" /><KPI label="Average during 2020" v={d.during_avg} suffix="%" />
      <KPI label="Percentage-point change" v={d.pp_change} suffix=" pp" /><KPI label="Relative change" v={d.rel_change_pct} suffix="%" /></div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3"><KPI label="2020 peak month" text={d.peak ? `${d.peak.date} (${d.peak.rate}%)` : null} /><KPI label="Post-2020 average" v={d.post_avg} suffix="%" />
      <KPI label="Employed change (pre→2020)" v={d.employment?.rel_change_pct ?? null} suffix="%" /></div>
    {d.notes.map(n => <p key={n} className="text-sm text-amber-200/80">{n}</p>)}
    <p className="text-sm text-slate-400">Percentage points (pp) are the simple difference between two rates. Relative change is that difference as a share of the starting rate.</p>
    <Card title="COVID-19 impact timeline" note="Pandemic-year months are highlighted in purple."><Chart data={[{ x: d.timeline.map(r => d10(r.date)), y: d.timeline.map(r => r.rate), type: 'scatter', mode: 'lines+markers', line: { color: C[0] }, marker: { color: d.timeline.map(r => r.date.startsWith('2020') ? C[1] : C[0]) } }]} layout={L({ yaxis: { title: '%', gridcolor: '#1b2748' } })} /></Card>
    <div className="grid lg:grid-cols-2 gap-4"><Card title="Average unemployment by period" note="Periods available in this selection."><Chart data={[{ x: d.by_period.map(r => r.period), y: d.by_period.map(r => r.rate), type: 'bar', marker: { color: C } }]} layout={L()} /></Card>
      {cmp && <Card title="Before vs during, by region" note="Regions present in both periods."><Chart h={420} data={[{ x: rg.map(r => r.region), y: rg.map(r => r.pre), type: 'bar', name: 'Before 2020', marker: { color: C[0] } }, { x: rg.map(r => r.region), y: rg.map(r => r.during), type: 'bar', name: '2020', marker: { color: C[1] } }]} layout={L({ barmode: 'group', margin: { l: 50, r: 10, t: 10, b: 110 } })} /></Card>}</div>
    {cmp && <><Card title="Regional impact heatmap (pp change)" note="Percentage-point change in average unemployment vs the pre-2020 average."><Chart h={220} data={[{ z: [rg.map(r => r.pp_change)], x: rg.map(r => r.region), type: 'heatmap', colorscale: 'RdBu', reversescale: true, zmid: 0 }]} layout={L({ margin: { l: 20, r: 10, t: 10, b: 110 }, yaxis: { visible: false } })} /></Card>
      <Card title="Relative change (%)" note="Regions with a 0% baseline are left blank because a relative change cannot be computed."><Chart h={380} data={[{ x: rg.map(r => r.region), y: rg.map(r => r.rel_change_pct), type: 'bar', marker: { color: C[2] } }]} layout={L({ margin: { l: 50, r: 10, t: 10, b: 110 } })} /></Card></>}</div> }}</Async>
}

export function Viz3D({ p }) {
  const s = useApi('/visualizations', p)
  return <Async s={s}>{d => {
    const P = d.points, regs = [...new Set(P.map(r => r.region))].sort(), ri = Object.fromEntries(regs.map((r, i) => [r, i])), dates = [...new Set(P.map(r => d10(r.date)))].sort()
    const yax = { y: { tickvals: regs.map((_, i) => i), ticktext: regs } }, txt = r => `${r.region}<br>${d10(r.date)}<br>${r.rate}%`
    const periods = [...new Set(P.map(r => r.period))]
    const grid = regs.map(g => dates.map(t => P.find(r => r.region === g && d10(r.date) === t)?.rate ?? null))
    const ry = {}; P.forEach(r => { const k = r.region + '|' + r.date.slice(0, 4); (ry[k] ??= []).push(r.rate) })
    const bars = Object.entries(ry).map(([k, v]) => ({ i: ri[k.split('|')[0]], y: +k.split('|')[1], m: v.reduce((a, b) => a + b, 0) / v.length, g: k.split('|')[0] }))
    const sx = [], sy = [], sz = []; bars.forEach(b => { sx.push(b.i, b.i, null); sy.push(b.y, b.y, null); sz.push(0, b.m, null) })
    const t3 = P.filter(r => r.employed != null && r.lfpr != null)
    return <div className="space-y-4"><p className="text-sm text-slate-400">Drag to rotate, scroll to zoom, use the toolbar to reset the camera or save an image, and the expand icon for full screen. All points are real rows from the selected dataset.</p>
      <Card title="1. Unemployment over time" note="Each point is one region-month; height and colour show the rate."><Chart h={520} data={[{ type: 'scatter3d', mode: 'markers', x: P.map(r => d10(r.date)), y: P.map(r => ri[r.region]), z: P.map(r => r.rate), text: P.map(txt), hoverinfo: 'text', marker: { size: 3, color: P.map(r => r.rate), colorscale: 'Viridis', colorbar: { title: '%' } } }]} layout={S3('Time', 'Region', 'Unemployment %', yax)} /></Card>
      <Card title="2. COVID-19 impact" note="Colours separate the periods found in the data; 2020 points are the pandemic period."><Chart h={520} data={periods.map((pe, i) => { const q = P.filter(r => r.period === pe); return { type: 'scatter3d', mode: 'markers', name: pe, x: q.map(r => d10(r.date)), y: q.map(r => ri[r.region]), z: q.map(r => r.rate), text: q.map(txt), hoverinfo: 'text', marker: { size: 3.5, color: pe.startsWith('2020') ? C[1] : C[0] } } })} layout={S3('Period', 'Region', 'Unemployment %', yax)} /></Card>
      {t3.length ? <Card title="3. Employment, participation and unemployment" note="Axes: estimated employed, labour participation (%), unemployment (%)."><Chart h={520} data={[{ type: 'scatter3d', mode: 'markers', x: t3.map(r => r.employed), y: t3.map(r => r.lfpr), z: t3.map(r => r.rate), text: t3.map(txt), hoverinfo: 'text', marker: { size: 3, color: t3.map(r => r.rate), colorscale: 'Plasma', colorbar: { title: '%' } } }]} layout={S3('Estimated employed', 'Labour participation %', 'Unemployment %')} /></Card>
        : <Empty msg="Graph 3 needs employment and labour participation columns, which this dataset lacks." />}
      <Card title="4. Regional economic landscape" note="Each stem is a region's average unemployment in a year; colour shows intensity."><Chart h={520} data={[{ type: 'scatter3d', mode: 'lines', x: sx, y: sy, z: sz, line: { color: '#475985', width: 4 }, hoverinfo: 'skip', showlegend: false }, { type: 'scatter3d', mode: 'markers', x: bars.map(b => b.i), y: bars.map(b => b.y), z: bars.map(b => b.m), text: bars.map(b => `${b.g} ${b.y}: ${b.m.toFixed(2)}%`), hoverinfo: 'text', marker: { size: 5, color: bars.map(b => b.m), colorscale: 'Turbo', colorbar: { title: '%' } } }]} layout={{ ...S3('Region', 'Year', 'Avg unemployment %'), scene: { ...S3('', '', '').scene, xaxis: { title: 'Region', tickvals: regs.map((_, i) => i), ticktext: regs, gridcolor: '#22305a' }, yaxis: { title: 'Year', dtick: 1, gridcolor: '#22305a' }, zaxis: { title: 'Avg unemployment %', gridcolor: '#22305a' } } }} /></Card>
      <Card title="5. Economic trend surface" note="Gaps appear where a region has no observation in that month."><Chart h={520} data={[{ type: 'surface', x: dates, y: regs.map((_, i) => i), z: grid, colorscale: 'Viridis', connectgaps: false, colorbar: { title: '%' } }]} layout={S3('Time', 'Region', 'Unemployment %', yax)} /></Card></div> }}</Async>
}

export function Stats({ p }) {
  const s = useApi('/statistics', p)
  return <Async s={s}>{d => <div className="space-y-4"><p className="text-sm text-slate-400">{d.explain}</p>
    <Card title="Descriptive statistics"><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-slate-400"><tr><th>Measure</th>{Object.keys(d.descriptive).map(k => <th key={k}>{k}</th>)}</tr></thead>
      <tbody>{['count', 'mean', 'median', 'mode', 'std', 'variance', 'min', 'q1', 'q3', 'max', 'outliers_iqr'].map(m => <tr key={m} className="border-t border-edge"><td>{m}</td>{Object.values(d.descriptive).map((v, i) => <td key={i}>{v[m]?.toLocaleString()}</td>)}</tr>)}</tbody></table></div></Card>
    <div className="grid lg:grid-cols-2 gap-4"><Card title="Correlation matrix" note="Values near +1 move together, near −1 move oppositely, near 0 show little linear link."><Chart data={[{ z: d.correlation.z, x: d.correlation.labels, y: d.correlation.labels, type: 'heatmap', zmin: -1, zmax: 1, colorscale: 'RdBu', reversescale: true, text: d.correlation.z.map(r => r.map(v => v.toFixed(2))), texttemplate: '%{text}' }]} layout={L()} /></Card>
      <Card title="Trend, spikes and seasonality">{d.trend && <p className="text-sm">National trend is <b>{d.trend.direction}</b> ({d.trend.slope_pp_per_month} pp per month).</p>}
        <ul className="text-sm mt-2 list-disc ml-5">{d.spikes.map(x => <li key={x.date}>{x.date}: {x.change_pp > 0 ? '+' : ''}{x.change_pp} pp month-to-month (z = {x.z})</li>)}</ul>
        <p className="text-sm mt-2 text-slate-400">{d.seasonality.available ? `Seasonal effect by month (pp): ${d.seasonality.seasonal.join(', ')}` : d.seasonality.message}</p></Card></div>
    <Card title="Highest unemployment outliers" note="Region-months above the 1.5×IQR upper fence."><div className="overflow-x-auto"><table className="text-sm w-full"><tbody>{d.outliers.map((o, i) => <tr key={i} className="border-t border-edge"><td>{o.region}</td><td>{d10(o.date)}</td><td>{o.rate}%</td></tr>)}</tbody></table></div></Card></div>}</Async>
}

export function Insights({ p }) {
  const s = useApi('/insights', p)
  return <Async s={s}>{d => <div className="grid lg:grid-cols-2 gap-4">
    <Card title="Observed in the data"><ul className="space-y-2 text-sm list-disc ml-5">{d.observed.map(x => <li key={x}>{x}</li>)}</ul></Card>
    <Card title="Suggested policies (ideas, not findings)" note={d.disclaimer}><ul className="space-y-2 text-sm list-disc ml-5">{d.suggested.map(x => <li key={x}>{x}</li>)}</ul></Card></div>}</Async>
}

export function Reports({ p }) {
  const s = useApi('/report', p)
  return <div className="space-y-4"><div className="flex flex-wrap gap-2"><Dl href={url('/report', { ...p, format: 'pdf' })}>Full report (PDF)</Dl><Dl href={url('/dataset/download', { ...p, kind: 'clean' })}>Cleaned CSV</Dl>
    <Dl href={url('/dataset/download', { ...p, kind: 'stats' })}>Statistical summary CSV</Dl><Dl href={url('/dataset/download', { ...p, kind: 'covid' })}>COVID-19 impact CSV</Dl></div>
    <Async s={s}>{d => <Card title="Report preview">{d.lines.map((l, i) => <p key={i} className={`text-sm ${i === 0 ? 'font-display text-lg' : ''}`}>{l || '\u00a0'}</p>)}</Card>}</Async></div>
}
