import { addGems } from './gamification.ts'
import type { ChestItem, Rarity, UserState } from './types.ts'

/** What a redeem code gives. */
export interface CodeReward { gems: number; xp: number; chests: number; rarity: Rarity }

/**
 * Redeem codes, keyed by the SHA-256 of the code (lower case, trimmed). Only the hash is stored, so the
 * code cannot be read from the app's public JavaScript. Add a code by hashing it, e.g.
 *   node -e "crypto.subtle.digest('SHA-256', new TextEncoder().encode('mycode')).then(b => console.log(Buffer.from(b).toString('hex')))"
 */
const CODES: Readonly<Record<string, CodeReward>> = {
  '9b3a3bdda3af7d5d147f4f8a6c3bded8c79735067aea14fa2fdaa9a96db02679': { gems: 10_000_000, xp: 100_000_000, chests: 10, rarity: 'legendary' },
}

/** Codes are short words: anything longer is not a code. */
const MAX_CODE_LENGTH = 64

export type RedeemOutcome = 'redeemed' | 'used' | 'invalid'

export interface RedeemResult { state: UserState; outcome: RedeemOutcome; reward: CodeReward | null }

const hashCode = async (code: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

const rewardChests = (reward: CodeReward, hash: string, at: string): ChestItem[] =>
  Array.from({ length: reward.chests }, (_, i) => ({ id: `code-${hash.slice(0, 8)}-${i}`, rarity: reward.rarity, source: 'Redeem code', at }))

/** Checks a code and, the first time this account uses it, adds its gems, XP and chests. */
export const redeemCode = async (s: UserState, input: string, at: string = new Date().toISOString()): Promise<RedeemResult> => {
  const code = input.trim().toLowerCase()
  if (!code || code.length > MAX_CODE_LENGTH) return { state: s, outcome: 'invalid', reward: null }
  const hash = await hashCode(code)
  const reward = CODES[hash]
  if (!reward) return { state: s, outcome: 'invalid', reward: null }
  if ((s.redeemed ?? []).includes(hash)) return { state: s, outcome: 'used', reward }
  const withGems = addGems(s, reward.gems, 'Redeem code')
  return {
    outcome: 'redeemed',
    reward,
    state: {
      ...withGems,
      xp: withGems.xp + reward.xp,
      chests: [...withGems.chests, ...rewardChests(reward, hash, at)],
      redeemed: [...(s.redeemed ?? []), hash],
    },
  }
}
