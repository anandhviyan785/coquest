/**
 * POST /api/tutor  { accountId, email, question, context: { course, lesson, step, code }, history, wantSolution }
 * (plus Authorization: Bearer <Supabase token> when accounts are on a server)
 * QUEST AI tutor for CoQuest Max: { success: true, data: { answer } }. Free and Pro get 403 plan_required.
 */
import Anthropic from '@anthropic-ai/sdk'
import { handleTutor, readTutorKey } from './_tutor.ts'
import type { TutorModel } from './_tutor.ts'
import { readServerConfig } from './_plans.ts'

const ipHits = new Map<string, number[]>()
const accountHits = new Map<string, number[]>()
let client: Anthropic | null = null

const model: TutorModel = (params) => {
  client ??= new Anthropic({ apiKey: readTutorKey() })
  return client.beta.messages.create(params)
}

export async function POST(request: Request): Promise<Response> {
  return handleTutor(request, { config: readServerConfig(), apiKey: readTutorKey(), model, fetchImpl: fetch, ipHits, accountHits, now: Date.now })
}
