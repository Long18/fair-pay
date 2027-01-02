import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { verifySlackRequest } from '../slack-verify'

const SECRET = 'test_signing_secret_fairpay'
const RAW_BODY = '{"type":"event_callback","event":{"type":"link_shared"}}'

function signSlackRequest(
  secret: string,
  timestamp: string,
  body: string,
): string {
  const base = `v0:${timestamp}:${body}`
  const digest = createHmac('sha256', secret).update(base).digest('hex')
  return `v0=${digest}`
}

describe('verifySlackRequest', () => {
  it('accepts a valid HMAC signature within the skew window', async () => {
    const nowSeconds = 1_700_000_000
    const timestampHeader = String(nowSeconds)
    const signatureHeader = signSlackRequest(SECRET, timestampHeader, RAW_BODY)

    const result = await verifySlackRequest({
      signingSecret: SECRET,
      rawBody: RAW_BODY,
      timestampHeader,
      signatureHeader,
      nowSeconds,
    })

    expect(result).toEqual({ ok: true })
  })

  it('rejects a bad signature', async () => {
    const nowSeconds = 1_700_000_000
    const timestampHeader = String(nowSeconds)

    const result = await verifySlackRequest({
      signingSecret: SECRET,
      rawBody: RAW_BODY,
      timestampHeader,
      signatureHeader: 'v0=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
      nowSeconds,
    })

    expect(result).toEqual({ ok: false, reason: 'bad_signature' })
  })

  it('rejects a stale timestamp older than 5 minutes', async () => {
    const nowSeconds = 1_700_000_000
    const staleTs = String(nowSeconds - 5 * 60 - 1)
    const signatureHeader = signSlackRequest(SECRET, staleTs, RAW_BODY)

    const result = await verifySlackRequest({
      signingSecret: SECRET,
      rawBody: RAW_BODY,
      timestampHeader: staleTs,
      signatureHeader,
      nowSeconds,
    })

    expect(result).toEqual({ ok: false, reason: 'stale_timestamp' })
  })
})
