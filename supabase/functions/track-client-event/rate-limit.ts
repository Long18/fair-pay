/** A flood stops here. The busiest minute ever stored for one person was 39 events. */
const WINDOW_MS = 60_000
/** One account, all its tabs together. Leaving a page can send 100 waiting events at once. */
const ACCOUNT_LIMIT = 600
/** Everybody signed out behind one address: an office or a mobile network shares it. */
const NETWORK_LIMIT = 3000

export const RETRY_AFTER_SECONDS = WINDOW_MS / 1000

export interface EventSender {
  userId: string | null
  ipHash: string | null
}

type CountEvents = (
  column: 'user_id' | 'ip_hash',
  value: string,
  since: string,
) => PromiseLike<{ count: number | null; error: { message: string } | null }>

/** Signed-in people are counted by account, so a busy network never holds them back. */
export async function isSendingTooFast({ userId, ipHash }: EventSender, countEvents: CountEvents): Promise<boolean> {
  const value = userId ?? ipHash
  if (!value) return false

  const since = new Date(Date.now() - WINDOW_MS).toISOString()
  const { count, error } = await countEvents(userId ? 'user_id' : 'ip_hash', value, since)
  if (error) {
    // Losing real events is worse than letting a few extra ones in
    console.error('Failed to check the event limit', error)
    return false
  }
  return (count ?? 0) >= (userId ? ACCOUNT_LIMIT : NETWORK_LIMIT)
}
