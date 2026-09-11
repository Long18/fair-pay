/**
 * Slack request signature verification (Events API / interactions).
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */

const MAX_SKEW_SECONDS = 60 * 5

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let out = 0
  for (let i = 0; i < a.length; i++) {
    out |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return out === 0
}

async function hmacSha256Hex(secret: string, base: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(base))
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export type SlackVerifyResult =
  | { ok: true }
  | { ok: false; reason: 'missing_headers' | 'stale_timestamp' | 'bad_signature' | 'missing_secret' }

export async function verifySlackRequest(opts: {
  signingSecret: string | undefined
  rawBody: string
  timestampHeader: string | null
  signatureHeader: string | null
  nowSeconds?: number
}): Promise<SlackVerifyResult> {
  const { signingSecret, rawBody, timestampHeader, signatureHeader } = opts
  if (!signingSecret) return { ok: false, reason: 'missing_secret' }
  if (!timestampHeader || !signatureHeader) return { ok: false, reason: 'missing_headers' }

  const ts = Number(timestampHeader)
  if (!Number.isFinite(ts)) return { ok: false, reason: 'stale_timestamp' }

  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - ts) > MAX_SKEW_SECONDS) {
    return { ok: false, reason: 'stale_timestamp' }
  }

  const base = `v0:${timestampHeader}:${rawBody}`
  const digest = await hmacSha256Hex(signingSecret, base)
  const expected = `v0=${digest}`

  if (!timingSafeEqual(expected, signatureHeader)) {
    return { ok: false, reason: 'bad_signature' }
  }

  return { ok: true }
}
