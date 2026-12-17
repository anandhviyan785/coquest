/**
 * Talks to CoQuest's QUEST tutor API (api/tutor.ts). The server checks the account's plan, so every call
 * says which account is asking (its id and email, plus the session token when accounts live on a server).
 * Pure apart from fetch, so scripts/test-tutor.ts can run it in Node.
 */
import type { PlanIdentity } from './planApi.ts'

export type TutorRole = 'learner' | 'quest'
export interface TutorTurn { role: TutorRole; text: string }
export interface TutorContext { course: string; lesson: string; step: string; code: string }
export interface TutorInput { question: string; context: TutorContext; history: TutorTurn[]; wantSolution: boolean }

export type TutorError = 'signed_out' | 'plan_required' | 'not_configured' | 'rate_limited' | 'invalid' | 'network' | 'unavailable'
export type TutorReply = { ok: true; answer: string } | { ok: false; reason: TutorError }

export const TUTOR_ERROR_MESSAGE: Record<TutorError, string> = {
  signed_out: 'Sign in to your coquest account to ask QUEST.',
  plan_required: 'The QUEST AI tutor is part of coquest Max.',
  not_configured: 'QUEST is not available yet. Please try again later.',
  rate_limited: 'That is a lot of questions at once. Take a breath and ask again in a minute.',
  invalid: 'QUEST could not read that question. Try a shorter one.',
  network: 'Could not reach coquest. Check your connection and try again.',
  unavailable: 'QUEST is busy right now. Please try again in a moment.',
}

const KNOWN: readonly TutorError[] = ['plan_required', 'not_configured', 'rate_limited', 'invalid']

interface Envelope { success?: unknown; data?: { answer?: unknown } | null; error?: unknown }

/** Turns /api/tutor's answer into a reply. Anything unexpected is treated as "unavailable". */
export const readTutorResponse = (status: number, body: unknown): TutorReply => {
  const env = (body && typeof body === 'object' ? body : null) as Envelope | null
  const answer = env?.data?.answer
  if (status === 200 && env?.success === true && typeof answer === 'string' && answer) return { ok: true, answer }
  if (status === 401 || env?.error === 'unauthorized') return { ok: false, reason: 'signed_out' }
  const known = KNOWN.find((reason) => reason === env?.error)
  return { ok: false, reason: known ?? 'unavailable' }
}

/** Asks QUEST a question about the current lesson or code. */
export async function askQuest(input: TutorInput, who: PlanIdentity, fetchImpl: typeof fetch = fetch): Promise<TutorReply> {
  if (!who.accountId && !who.token) return { ok: false, reason: 'signed_out' }
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(who.token ? { Authorization: `Bearer ${who.token}` } : {}) }
    const res = await fetchImpl('/api/tutor', { method: 'POST', headers, body: JSON.stringify({ ...input, accountId: who.accountId, email: who.email }) })
    return readTutorResponse(res.status, await res.json().catch(() => null))
  } catch (err) {
    console.warn('Could not reach the QUEST tutor', err)
    return { ok: false, reason: 'network' }
  }
}
