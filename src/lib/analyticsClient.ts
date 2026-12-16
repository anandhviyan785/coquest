import { createClient } from '@supabase/supabase-js'

import { publicConfig } from './publicConfig'

const { analyticsUrl: url, analyticsKey: key } = publicConfig

/**
 * The client for CoQuest's own analytics project (supabase/analytics.sql), kept apart from the accounts
 * client in ./supabase so counting visits never turns on cloud accounts. It never signs anyone in.
 * Null when VITE_ANALYTICS_URL / VITE_ANALYTICS_KEY are not set: then nothing is counted.
 */
export const analyticsDb = url && key
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'pyquest:v1:analytics-auth' } })
  : null
