import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PageHeader, Panel, PanelTitle, Stat } from '../components/ui'
import { shortDate } from '../lib/dates'
import { supabase } from '../lib/supabase'

/** The owner-only dashboard for CoQuest's own analytics (supabase/analytics.sql). */

interface SiteStats {
  visitors: number
  pageViews: number
  today: { visitors: number; pageViews: number }
  daily: { day: string; visitors: number; pageViews: number }[]
  topPages: { path: string; pageViews: number }[]
}

type Load = { kind: 'loading' } | { kind: 'ready'; stats: SiteStats } | { kind: 'error'; message: string }

const DAYS = 30
const NOT_ALLOWED = '42501'
const TOOLTIP = { contentStyle: { background: 'var(--color-card)', border: '2px solid var(--color-line)', color: 'var(--color-ink)', borderRadius: 10, fontSize: 13 }, labelStyle: { color: 'var(--color-mute)' } }
const AXIS = { tickLine: false, axisLine: false, tick: { fill: 'var(--color-faint)', fontSize: 12 } }

const fetchStats = async (): Promise<Load> => {
  if (!supabase) return { kind: 'error', message: 'Analytics needs cloud mode (Supabase).' }
  const { data, error } = await supabase.rpc('get_site_stats', { p_days: DAYS })
  if (error) {
    console.error('Could not load site analytics', error)
    return { kind: 'error', message: error.code === NOT_ALLOWED ? 'This page is only for CoQuest’s owners.' : 'Analytics could not be loaded. Try again in a moment.' }
  }
  return { kind: 'ready', stats: data as SiteStats }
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
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  useEffect(() => {
    let live = true
    void fetchStats().then((next) => { if (live) setLoad(next) })
    return () => { live = false }
  }, [])

  return (
    <div>
      <PageHeader title="Analytics" subtitle="Visitors and page views across CoQuest, counted since the site launched." />
      {load.kind === 'loading' && <p className="text-sm text-mute">Loading…</p>}
      {load.kind === 'error' && <Panel className="p-6 text-sm text-mute">{load.message}</Panel>}
      {load.kind === 'ready' && <Dashboard stats={load.stats} />}
    </div>
  )
}
