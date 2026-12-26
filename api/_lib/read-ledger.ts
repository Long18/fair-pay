import { createClient } from '@supabase/supabase-js'

interface LedgerRange {
  from?: string
  to?: string
  limit?: number
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Read one person's own ledger with the read-only key they created in Settings.
 * Uses the public API key only: the database checks the read key itself.
 */
export async function readLedger(
  key: string | undefined,
  { from, to, limit }: LedgerRange,
): Promise<{ status: number; body: unknown }> {
  if (!key) {
    return { status: 401, body: { success: false, error: 'Send your read key as "Authorization: Bearer <key>". Create one in FairPay under Settings, Privacy.' } }
  }
  if ((from && !ISO_DATE.test(from)) || (to && !ISO_DATE.test(to))) {
    return { status: 400, body: { success: false, error: 'from and to must be YYYY-MM-DD' } }
  }

  const url = process.env.VITE_SUPABASE_URL
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    return { status: 500, body: { success: false, error: 'Server misconfiguration' } }
  }

  const { data, error } = await createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).rpc('read_my_ledger', {
    p_key: key,
    p_from: from ?? null,
    p_to: to ?? null,
    p_limit: Number.isInteger(limit) ? limit : 100,
  })

  if (error) {
    console.error('[read-ledger]', error.message)
    return { status: 502, body: { success: false, error: 'Could not read the ledger' } }
  }
  return { status: data?.success ? 200 : 401, body: data }
}
