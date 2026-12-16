import { Lock } from 'lucide-react'
import { Bar, LinkButton, Panel, PanelTitle, Stat } from '../components/ui'
import { shortDate } from '../lib/dates'
import { FOCUS_BELOW, bestDay, focusUnits, unitStats, xpBySource } from '../lib/detailedStats'
import { perksOf } from '../lib/plans'
import type { HistoryKind } from '../lib/types'
import { useApp } from '../state/AppContext'

const SOURCE_LABEL: Record<HistoryKind, string> = {
  lesson: 'Lessons', boss: 'Boss battles', daily: 'Daily challenges', duel: 'Duels', reward: 'Rewards', puzzle: 'Daily puzzles',
}

export function StatsLocked() {
  return (
    <Panel className="flex flex-wrap items-center gap-4 p-6">
      <Lock size={28} className="text-faint" />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink">Detailed stats come with CoQuest Max</p>
        <p className="text-sm text-mute">Your time and XP charts, accuracy for every unit, the topics to review next and where your XP comes from.</p>
      </div>
      <LinkButton to="/plans">See plans</LinkButton>
    </Panel>
  )
}

/** The CoQuest Max part of the Statistics page. */
export function MaxStats() {
  const { state } = useApp()
  if (!perksOf(state)?.detailedStats) return <StatsLocked />

  const units = unitStats(state)
  const focus = focusUnits(units)
  const sources = xpBySource(state)
  const best = bestDay(state)
  const perfect = units.reduce((n, u) => n + u.perfect, 0)

  return (
    <div className="space-y-5">
      <Panel className="grid grid-cols-2 gap-6 p-6 lg:grid-cols-4">
        <Stat label="Best day" value={best ? `${best.xp} XP` : '—'} hint={best ? shortDate(best.day) : undefined} />
        <Stat label="Perfect lessons" value={perfect} />
        <Stat label="Duels won" value={`${state.duels.won} of ${state.duels.played}`} />
        <Stat label="Units started" value={units.length} hint={`${units.filter((u) => u.done === u.total).length} finished`} />
      </Panel>

      <Panel className="p-6">
        <PanelTitle>Review next</PanelTitle>
        {focus.length === 0 ? (
          <p className="text-sm text-mute">Every unit you've started is at {FOCUS_BELOW}% accuracy or better. Nice work.</p>
        ) : (
          <ul className="space-y-2">
            {focus.map((u) => (
              <li key={`${u.courseId}-${u.unit}`} className="flex justify-between gap-3 text-sm">
                <span><span className="font-semibold">{u.unit}</span> <span className="text-mute">· {u.course}</span></span>
                <span className="tnum font-semibold text-bad">{u.accuracy}%</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel className="p-6">
        <PanelTitle>Accuracy by unit</PanelTitle>
        {units.length === 0 ? <p className="text-sm text-mute">Finish a lesson to see your accuracy here.</p> : (
          <ul className="space-y-4">
            {units.map((u) => (
              <li key={`${u.courseId}-${u.unit}`}>
                <div className="mb-1.5 flex justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate"><span className="font-medium">{u.unit}</span> <span className="text-mute">· {u.course}</span></span>
                  <span className="tnum shrink-0 text-mute">{u.done}/{u.total} · {u.accuracy ?? 0}%</span>
                </div>
                <Bar value={u.accuracy ?? 0} max={100} color={(u.accuracy ?? 0) >= FOCUS_BELOW ? 'var(--color-ok)' : 'var(--color-gold)'} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {sources.length > 0 && (
        <Panel className="p-6">
          <PanelTitle>Where your recent XP comes from</PanelTitle>
          <ul className="space-y-2">
            {sources.map((s) => (
              <li key={s.kind} className="flex justify-between text-sm"><span>{SOURCE_LABEL[s.kind]} <span className="text-mute">· {s.count}</span></span><span className="tnum font-semibold">{s.xp.toLocaleString()} XP</span></li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}
