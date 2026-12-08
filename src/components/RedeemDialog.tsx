import { useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { redeemCode } from '../lib/redeem'
import type { CodeReward } from '../lib/redeem'
import { useApp } from '../state/AppContext'
import { Confetti } from './Confetti'
import { GemIcon } from './icons'
import { Mascot } from './Mascot'
import { Button, Modal } from './ui'

const MESSAGES = { used: 'You have already used this code on this account.', invalid: 'That code does not exist. Check the spelling and try again.' } as const

const fmt = (n: number) => n.toLocaleString()

/** Enter a redeem code for gems, XP and chests. Each code works once per account. */
export function RedeemDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, patch, notify } = useApp()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [won, setWon] = useState<CodeReward | null>(null)

  const close = () => {
    setCode('')
    setError(null)
    setWon(null)
    onClose()
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await redeemCode(state, code)
      if (result.outcome !== 'redeemed') {
        setError(MESSAGES[result.outcome])
        return
      }
      const { gems, gemLog, xp, chests, redeemed } = result.state
      patch({ gems, gemLog, xp, chests, redeemed })
      setWon(result.reward)
    } catch (err) {
      console.error('Redeem failed', err)
      notify({ kind: 'error', title: 'Could not redeem the code', body: 'Something went wrong. Try again in a moment.' })
    } finally {
      setBusy(false)
    }
  }

  // Rendered at the top of the page: the sidebar it opens from would otherwise clip and cover it.
  if (!open) return null
  return createPortal(
    <Modal open={open} onClose={close}>
      {won ? (
        <div className="relative text-center">
          <Confetti />
          <Mascot expression="victorious" motion="spin" enter size={110} className="mx-auto" />
          <h2 className="mt-2 text-[24px] font-black text-ink">Code redeemed!</h2>
          <ul className="mt-3 space-y-1.5 text-[16px] font-bold text-body">
            <li className="flex items-center justify-center gap-2"><GemIcon size={20} />+{fmt(won.gems)} gems</li>
            <li>+{fmt(won.xp)} XP</li>
            <li>+{won.chests} {won.rarity} chests</li>
          </ul>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={close}>Close</Button>
            <Link to="/rewards" onClick={close} className="label flex h-12 items-center justify-center rounded-2xl border-b-4 border-blue-dark bg-blue text-[14px] font-bold text-white">Open chests</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <h2 className="text-[22px] font-black text-ink">Redeem a code</h2>
          <p className="mt-1 text-[14px] text-mute">Got a code? Enter it for gems, XP and chests.</p>
          <input
            value={code}
            onChange={(e) => { setCode(e.target.value); setError(null) }}
            maxLength={64}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            aria-label="Code"
            aria-invalid={error !== null}
            placeholder="Enter code"
            className="mt-4 h-12 w-full rounded-xl border-2 border-line bg-surface px-4 font-mono text-[16px] outline-none focus:border-sky"
          />
          {error && <p className="mt-2 text-[14px] font-bold text-bad-dark" role="alert">{error}</p>}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={busy || code.trim() === ''}>{busy ? 'Checking…' : 'Redeem'}</Button>
          </div>
        </form>
      )}
    </Modal>,
    document.body,
  )
}
