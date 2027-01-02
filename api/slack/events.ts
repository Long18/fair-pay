import { waitUntil } from '@vercel/functions'

import { buildShareUnfurl } from '../_lib/slack-blocks'
import { loadExpensePreview, loadGroupPreview } from '../_lib/share-preview'
import { parseSlackShareUrl } from '../_lib/slack-share-url'
import { EnvSlackTokenProvider, type SlackTokenProvider } from '../_lib/slack-token'
import { verifySlackRequest } from '../_lib/slack-verify'

export const config = { runtime: 'edge' }

type LinkSharedEvent = {
  type: 'link_shared'
  channel?: string
  message_ts?: string
  unfurl_id?: string
  source?: 'composer' | 'conversations_history' | string
  links?: Array<{ domain?: string; url: string }>
  user?: string
}

type SlackEnvelope = {
  type?: string
  challenge?: string
  team_id?: string
  event_id?: string
  event?: LinkSharedEvent | { type: string }
}

/** Process-local idempotency for Slack retries (best-effort on Edge isolates). */
const seenEventIds = new Map<string, number>()
const SEEN_TTL_MS = 10 * 60 * 1000

function rememberEventId(eventId: string | undefined): boolean {
  if (!eventId) return false
  const now = Date.now()
  for (const [id, ts] of seenEventIds) {
    if (now - ts > SEEN_TTL_MS) seenEventIds.delete(id)
  }
  if (seenEventIds.has(eventId)) return true
  seenEventIds.set(eventId, now)
  return false
}

async function chatUnfurl(opts: {
  token: string
  channel?: string
  ts?: string
  unfurlId?: string
  source?: string
  unfurls: Record<string, unknown>
}): Promise<void> {
  const body: Record<string, unknown> = {
    unfurls: opts.unfurls,
  }
  if (opts.unfurlId && opts.source) {
    body.unfurl_id = opts.unfurlId
    body.source = opts.source
  } else if (opts.channel && opts.ts) {
    body.channel = opts.channel
    body.ts = opts.ts
  } else {
    console.error('[slack/events] missing unfurl target (unfurl_id/source or channel/ts)')
    return
  }

  const res = await fetch('https://slack.com/api/chat.unfurl', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.token}`,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    console.error('[slack/events] chat.unfurl failed', res.status)
    return
  }

  const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
  if (!json?.ok) {
    console.error('[slack/events] chat.unfurl failed', json?.error || res.status)
  }
}

async function processLinkShared(
  event: LinkSharedEvent,
  teamId: string | undefined,
  tokenProvider: SlackTokenProvider,
): Promise<void> {
  const links = event.links ?? []
  if (links.length === 0) return

  const unfurls: Record<string, unknown> = {}

  const cards = await Promise.all(links.map(async (link) => {
    const parsed = parseSlackShareUrl(link.url)
    if (!parsed) return null

    const dto =
      parsed.kind === 'expense'
        ? await loadExpensePreview(parsed.id)
        : await loadGroupPreview(parsed.id)

    const attachment = buildShareUnfurl(dto)
    return [link.url, { text: attachment.fallback, blocks: attachment.blocks }] as const
  }))

  for (const card of cards) {
    if (card) unfurls[card[0]] = card[1]
  }

  if (Object.keys(unfurls).length === 0) return

  const token = await tokenProvider.getBotToken(teamId || 'default')
  await chatUnfurl({
    token,
    channel: event.channel,
    ts: event.message_ts,
    unfurlId: event.unfurl_id,
    source: event.source,
    unfurls,
  })
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const rawBody = await req.text()
  const verified = await verifySlackRequest({
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    rawBody,
    timestampHeader: req.headers.get('x-slack-request-timestamp'),
    signatureHeader: req.headers.get('x-slack-signature'),
  })

  if (!verified.ok) {
    console.warn('[slack/events] verify failed', 'reason' in verified ? verified.reason : 'bad_signature')
    return new Response('Unauthorized', { status: 401 })
  }

  let payload: SlackEnvelope
  try {
    payload = JSON.parse(rawBody) as SlackEnvelope
  } catch {
    return new Response('Bad Request', { status: 400 })
  }

  if (payload.type === 'url_verification' && 'challenge' in payload) {
    return new Response(JSON.stringify({ challenge: payload.challenge }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  if (payload.type === 'event_callback') {
    const eventId = 'event_id' in payload ? payload.event_id : undefined
    if (rememberEventId(eventId)) {
      return new Response('', { status: 200 })
    }

    const event = 'event' in payload ? payload.event : undefined
    const teamId = 'team_id' in payload ? payload.team_id : undefined
    if (event && event.type === 'link_shared') {
      const tokenProvider = new EnvSlackTokenProvider()
      waitUntil(
        processLinkShared(event as LinkSharedEvent, teamId, tokenProvider).catch(
          (err) => {
            console.error('[slack/events] unfurl error', err)
          },
        ),
      )
    }

    return new Response('', { status: 200 })
  }

  return new Response('', { status: 200 })
}
