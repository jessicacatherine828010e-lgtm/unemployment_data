import { useEffect, useState } from 'react'
const qs = (p = {}) => new URLSearchParams(Object.entries(p).filter(([, v]) => v !== '' && v != null)).toString()
export const url = (path, p) => `/api${path}?${qs(p)}`
export async function api(path, p) {
  const r = await fetch(url(path, p))
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText)
  return r.json()
}
export async function upload(files) {
  const f = new FormData(); [...files].forEach(x => f.append('files', x))
  const r = await fetch('/api/upload', { method: 'POST', body: f })
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText)
  return r.json()
}
export function useApi(path, params, enabled = true) {
  const [s, set] = useState({ data: null, err: null, loading: true }); const key = JSON.stringify([path, params, enabled])
  useEffect(() => {
    if (!enabled) return; let live = true; set(x => ({ ...x, loading: true }))
    api(path, params).then(d => live && set({ data: d, err: null, loading: false })).catch(e => live && set({ data: null, err: e.message, loading: false }))
    return () => { live = false }
  }, [key])
  return s
}
