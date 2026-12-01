import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { RARITY } from '../lib/rewards'
import type { Loot, Rarity } from '../lib/types'
import { Chest } from './Chest'
import { Confetti } from './Confetti'
import { BoltIcon, FreezeIcon, GemIcon } from './icons'
import { Mascot } from './Mascot'
import { Button, cx } from './ui'

/** charge: the chest drops in and shakes harder and harder. burst: light floods out. open: rewards fly out. */
type Phase = 'charge' | 'burst' | 'open'
const CHARGE_MS = 1500
const BURST_MS = 450
const ITEM_STAGGER_MS = 180
const COUNT_MS = 800
/** Small round motes of light that drift up out of the open chest. */
const MOTES = Array.from({ length: 10 }, (_, i) => ({ left: 22 + ((i * 37) % 56), delay: (i * 230) % 1600, size: 5 + (i % 3) * 3 }))

/** Counts from 0 up to `value`, easing out, starting after `delay` ms. */
function useCount(value: number, delay: number): number {
  const [reduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  const [shown, setShown] = useState(reduced ? value : 0)
  useEffect(() => {
    if (reduced) return
    let frame = 0
    const began = performance.now() + delay
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - began) / COUNT_MS))
      setShown(Math.round(value * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, delay, reduced])
  return reduced ? value : shown
}

interface Item { key: string; icon: ReactNode; amount: number; label: (n: number) => string }

function RewardRow({ item, index, color }: { item: Item; index: number; color: string }) {
  const delay = BURST_MS / 2 + index * ITEM_STAGGER_MS
  const n = useCount(item.amount, delay)
  return (
    <li className="loot-fly flex items-center gap-4 rounded-2xl border-2 bg-white/10 px-4 py-3 text-left backdrop-blur" style={{ animationDelay: `${delay}ms`, borderColor: `${color}66` }}>
      <span className="loot-icon-pop" style={{ animationDelay: `${delay + 260}ms` }}>{item.icon}</span>
      <span className="tnum text-[18px] font-extrabold">{item.label(n)}</span>
    </li>
  )
}

/** The light behind the chest: a slow-turning fan of rays, a flash and a ring when it bursts. */
function Burst({ rarity, phase }: { rarity: Rarity; phase: Phase }) {
  const { glow, color } = RARITY[rarity]
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
      {phase !== 'charge' && (
        <>
          <span className="chest-rays absolute h-[380px] w-[380px] rounded-full" style={{ '--ray': glow } as CSSProperties} />
          <span className="chest-flash absolute h-40 w-40 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${glow} 45%, transparent 70%)` }} />
          <span className="chest-ring absolute h-40 w-40 rounded-full border-4" style={{ borderColor: color }} />
        </>
      )}
      {phase === 'open' && MOTES.map((m, i) => (
        <span key={i} className="chest-mote absolute rounded-full" style={{ left: `${m.left}%`, bottom: '38%', width: m.size, height: m.size, background: glow, animationDelay: `${m.delay}ms` }} />
      ))}
    </span>
  )
}

/**
 * The chest-opening moment: the chest drops in and shakes harder and harder (tap to skip), light
 * bursts out as the lid flies open, then each reward flies out of the chest and counts up.
 */
export function LootReveal({ rarity, loot, onClose }: { rarity: Rarity; loot: Loot; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>('charge')

  useEffect(() => {
    if (phase === 'open') return
    const timer = setTimeout(() => setPhase(phase === 'charge' ? 'burst' : 'open'), phase === 'charge' ? CHARGE_MS : BURST_MS)
    return () => clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && phase === 'open' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [phase, onClose])

  const bonus = loot.bonusChest ?? 'rare'
  const items: Item[] = [
    { key: 'xp', icon: <BoltIcon size={34} />, amount: loot.xp, label: (n: number) => `+${n} XP` },
    { key: 'gems', icon: <GemIcon size={34} />, amount: loot.gems, label: (n: number) => `+${n} gems` },
    { key: 'saver', icon: <FreezeIcon size={34} />, amount: loot.savers, label: (n: number) => `+${n} streak saver` },
    { key: 'bonus', icon: <Chest rarity={bonus} size={40} glow={false} />, amount: loot.bonusChest ? 1 : 0, label: () => `Bonus ${RARITY[bonus].name} chest` },
  ].filter((i) => i.amount > 0)

  const info = RARITY[rarity]
  const opened = phase !== 'charge'
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden p-4" role="dialog" aria-modal="true" aria-label={`${info.name} chest`}>
      <div className="grad-night absolute inset-0 opacity-95" />
      <div className={cx('chest-vignette absolute inset-0', opened && 'on')} style={{ '--ray': info.glow } as CSSProperties} aria-hidden="true" />
      <div className="relative flex w-full max-w-sm flex-col items-center text-center text-white">
        <p className="label animate-pop mb-2 rounded-full px-3 py-1 text-[12px]" style={{ background: info.color }}>{info.name} chest</p>
        <div className="relative my-2 flex h-[230px] w-full items-center justify-center">
          <Burst rarity={rarity} phase={phase} />
          {opened && <Confetti />}
          <button
            type="button"
            onClick={() => phase === 'charge' && setPhase('burst')}
            disabled={opened}
            aria-label={opened ? `${info.name} chest, open` : `Open the ${info.name} chest now`}
            className={cx('chest-drop relative rounded-full outline-none focus-visible:ring-4 focus-visible:ring-white/60', !opened && 'cursor-pointer')}
          >
            <span className={cx('block', phase === 'charge' ? 'chest-charge' : 'chest-pop')}>
              <Chest rarity={rarity} size={190} open={opened} />
            </span>
          </button>
        </div>
        {phase === 'charge' && <p className="mt-2 animate-pulse text-lg font-bold text-white/85" aria-live="polite">Tap to open</p>}
        {phase === 'open' && (
          <>
            <ul className="mt-2 grid w-full gap-2.5" aria-live="polite">
              {items.map((item, i) => <RewardRow key={item.key} item={item} index={i} color={info.glow} />)}
            </ul>
            <div className="loot-fly mt-5 flex items-center gap-3" style={{ animationDelay: `${BURST_MS / 2 + items.length * ITEM_STAGGER_MS}ms` }}>
              <Mascot expression="excited" motion="jump" size={72} />
              <Button variant="gold" size="lg" onClick={onClose} autoFocus>Collect</Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
