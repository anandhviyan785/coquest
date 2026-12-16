import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button, PageHeader, Panel, PanelTitle, Stat } from '../components/ui'
import { analyticsDb } from '../lib/analyticsClient'
import { shortDate } from '../lib/dates'

/** The owner-only dashboard for CoQuest's own analytics (supabase/analytics.sql), opened with the owner key. */

interface SiteStats {
  visitors: number
  pageViews: number
  today: { visitors: number; pageViews: number }
  daily: { day: string; visitors: number; pageViews: number }[]
  topPages: { path: string; pageViews: number }[]
}

type Load = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ready'; stats: SiteStats } | { kind: 'error'; message: string }

const DAYS = 30
const NOT_ALLOWED = '42501'
const MIN_KEY = 16
// Keeps the app's original storage prefix, like every other CoQuest key.
const KEY_STORE = 'pyquest:v1:analytics-owner-key'
const TOOLTIP = { contentStyle: { background: 'var(--color-card)', border: '2px solid var(--color-line)', color: 'var(--color-ink)', borderRadius: 10, fontSize: 13 }, labelStyle: { color: 'var(--color-mute)' } }
const AXIS = { tickLine: false, axisLine: false, tick: { fill: 'var(--color-faint)', fontSize: 12 } }

const savedKey = (): string => {
  try {
    return localStorage.getItem(KEY_STORE) ?? ''
  } catch {
    return ''
  }
}

const saveKey = (key: string | null): void => {
  try {
    if (key) localStorage.setItem(KEY_STORE, key)
    else localStorage.removeItem(KEY_STORE)
  } catch (err) {
    console.warn('Could not remember the analytics key in this browser', err)
  }
}

const fetchStats = async (key: string): Promise<Load> => {
  if (!analyticsDb) return { kind: 'error', message: 'Analytics is not set up on this site yet (VITE_ANALYTICS_URL and VITE_ANALYTICS_KEY).' }
  const { data, error } = await analyticsDb.rpc('get_site_stats', { p_key: key, p_days: DAYS })
  if (error) {
    if (error.code === NOT_ALLOWED) return { kind: 'error', message: 'That key is not right. Check it and try again.' }
    console.error('Could not load site analytics', error)
    return { kind: 'error', message: 'Analytics could not be loaded. Try again in a moment.' }
  }
  return { kind: 'ready', stats: data as SiteStats }
}

function KeyForm({ onSubmit, busy }: { onSubmit: (key: string) => void; busy: boolean }) {
  const [key, setKey] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (key.trim().length >= MIN_KEY) onSubmit(key.trim())
  }
  return (
    <Panel className="max-w-md p-6">
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="owner-key" className="block text-sm font-semibold text-ink">Owner key</label>
        <input id="owner-key" type="password" autoComplete="current-password" value={key} onChange={(e) => setKey(e.target.value)}
          className="w-full rounded-xl border-2 border-line bg-card px-3 py-2 text-ink outline-none focus:border-blue" />
        <Button type="submit" disabled={busy || key.trim().length < MIN_KEY}>{busy ? 'Opening…' : 'Open analytics'}</Button>
      </form>
    </Panel>
  )
}

function Dashboard({ stats }: { stats: SiteStats }) {
  const daily = stats.daily.map((d) => ({ ...d, date: shortDate(d.day) }))
  const last30 = stats.daily.reduce((n, d) => n + d.pageViews, 0)
  return (
    <div className="space-y-5">
      <Panel className="grid grid-cols-2 gap-6 p-6 lg:grid-cols-4">
        <Stat label="Visitors, all time" value={stats.visitors.toLocaleString()} />
        <Stat label="Page views, all time" value={stats.pageViews.toLocaleString()} />
        <Stat label="Visitors today" value={stats.today.visitors.toLocaleString()} hint={`${stats.today.pageViews.toLocaleString()} page views`} />
        <Stat label="Page views, last 30 days" value={last30.toLocaleString()} />
      </Panel>

      <Panel className="p-6">
        <PanelTitle>Last 30 days</PanelTitle>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={daily} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
              <defs><linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2470E8" stopOpacity={0.35} /><stop offset="100%" stopColor="#2470E8" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis dataKey="date" {...AXIS} interval={6} />
              <YAxis {...AXIS} allowDecimals={false} />
              <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--color-line)' }} />
              <Area type="monotone" dataKey="pageViews" name="Page views" stroke="#2470E8" strokeWidth={2} fill="url(#viewsFill)" />
              <Area type="monotone" dataKey="visitors" name="Visitors" stroke="#16A34A" strokeWidth={2} fill="none" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel className="p-6">
        <PanelTitle>Top pages, last 30 days</PanelTitle>
        {stats.topPages.length === 0 ? <p className="text-sm text-mute">No page views yet.</p> : (
          <ul className="divide-y divide-line">
            {stats.topPages.map((p) => (
              <li key={p.path} className="flex justify-between py-2 text-sm"><span className="font-mono">{p.path}</span><span className="tnum text-mute">{p.pageViews.toLocaleString()}</span></li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

export function Analytics() {
  const [key, setKey] = useState(savedKey)
  const [load, setLoad] = useState<Load>(() => (key ? { kind: 'loading' } : { kind: 'idle' }))

  useEffect(() => {
    if (!key) return
    let live = true
    void fetchStats(key).then((next) => {
      if (!live) return
      if (next.kind === 'error') { saveKey(null); setKey('') }
      else saveKey(key)
      setLoad(next)
    })
    return () => { live = false }
  }, [key])

  const open = (next: string) => { setLoad({ kind: 'loading' }); setKey(next) }
  const forget = () => { saveKey(null); setKey(''); setLoad({ kind: 'idle' }) }

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <PageHeader title="Analytics" subtitle="Visitors and page views across CoQuest, counted since the site launched."
        action={load.kind === 'ready' ? <Button variant="ghost" size="sm" onClick={forget}>Lock</Button> : undefined} />
      {load.kind === 'error' && <p role="alert" className="mb-4 text-sm text-mute">{load.message}</p>}
      {load.kind === 'ready' ? <Dashboard stats={load.stats} /> : <KeyForm onSubmit={open} busy={load.kind === 'loading'} />}
    </div>
  )
}
