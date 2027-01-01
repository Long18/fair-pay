import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { ALLOWED_TRACKING_EVENT_SET } from '../_shared/allowed-tracking-events.ts'
import { getCorsHeaders } from '../_shared/cors.ts'
import { isInsightsPath, isPrivateTrackingKey } from '../_shared/tracking-privacy.ts'
import { visitContext, type VisitInput } from './visit-context.ts'
import { insertRowsWithFallback } from './insert-with-fallback.ts'
import { isSendingTooFast, RETRY_AFTER_SECONDS } from './rate-limit.ts'

const ALLOWED_EVENT_NAMES = ALLOWED_TRACKING_EVENT_SET

const ALLOWED_QUERY_PARAMS = new Set([
  'ref',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'fbclid',
])

// ─── Share-ref decoding (mirrors src/lib/share-ref.ts) ──────────────────────
// Taxonomy lookup tables — index 0 is always "unknown/fallback"
const SHARE_SOURCES   = ['unknown','facebook','messenger','zalo','whatsapp','telegram','x','email','sms','copy_link','native_share']
const SHARE_MEDIUMS   = ['unknown','social_share','direct_share','copy_link']
const SHARE_CAMPAIGNS = ['unknown','expense_share','debt_share','friend_invite','group_invite','profile_share']
const SHARE_CONTENTS  = ['unknown','expense_detail_share_button','expense_summary_share_button','debt_detail_share_button','friend_detail_share_button','group_detail_invite_button','profile_header_share_button']

// Bit layout: [content:3][campaign:3][medium:2][source:4] = 12 bits, max 4095
const SHARE_SRC_BITS = 4
const SHARE_MED_BITS = 2
const SHARE_CAM_BITS = 3
const SHARE_MAX_N    = 1 << (SHARE_SRC_BITS + SHARE_MED_BITS + SHARE_CAM_BITS + 3) // 4096

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

function fromBase62(s: string): number {
  let n = 0
  for (const c of s) {
    const i = BASE62.indexOf(c)
    if (i === -1) return -1
    n = n * 62 + i
    if (n >= SHARE_MAX_N) return -1 // guard against long/garbage strings
  }
  return n
}

// Legacy fp1_ format constants (kept for backward compat only)
const SHARE_REF_PREFIX    = 'fp1_'
const SHARE_REF_SEPARATOR = '~'
// ─────────────────────────────────────────────────────────────────────────────

const BLOCKED_PROPERTY_KEYS = new Set([
  'access_token',
  'refresh_token',
  'password',
  'email',
  'comment',
  'comment_text',
  'note',
  'message',
  'content',
  'description',
  'token',
  // Who did it is user_id and actor_role. Names, avatars and money stay out of events.
  'actor_role',
  'amount',
  'page_title',
  'user_display_name',
  'user_avatar_url',
  'user_role',
  'user_role_badge',
  'user_role_label',
])

const LONG_STRING_PROPERTY_LIMITS = new Map<string, number>([
  ['destination_url', 2048],
  ['first_landing_url', 2048],
  ['last_landing_url', 2048],
  ['landing_url', 2048],
  ['destination_path', 1024],
  ['generated_path', 1024],
  ['first_landing_path', 1024],
  ['last_landing_path', 1024],
  ['landing_path', 1024],
  ['generated_url_hash', 128],
])

const TRACKED_REFERRERS: Array<[RegExp, string]> = [
  [/(\.|^)facebook\.com$/i, 'facebook'],
  [/(\.|^)fb\.com$/i, 'facebook'],
  [/(\.|^)messenger\.com$/i, 'messenger'],
  [/(\.|^)m\.me$/i, 'messenger'],
  [/(\.|^)tiktok\.com$/i, 'tiktok'],
  [/(\.|^)instagram\.com$/i, 'instagram'],
  [/(\.|^)zalo\.me$/i, 'zalo'],
  [/(\.|^)zalo\.com$/i, 'zalo'],
  [/(\.|^)whatsapp\.com$/i, 'whatsapp'],
  [/(\.|^)wa\.me$/i, 'whatsapp'],
  [/(\.|^)telegram\.org$/i, 'telegram'],
  [/(\.|^)telegram\.me$/i, 'telegram'],
  [/(\.|^)t\.me$/i, 'telegram'],
  [/(\.|^)twitter\.com$/i, 'x'],
  [/(\.|^)x\.com$/i, 'x'],
]

type NullableString = string | null | undefined

interface TrackingSessionPayload extends VisitInput {
  id: string
  anonymous_id: string
  started_at?: string
  landing_path?: string
  landing_referrer?: string | null
  entry_link?: string
  device_type?: string | null
  locale?: string | null
}

interface TrackingEventPayload {
  event_id?: string | null
  event_name: string
  event_category: string
  page_path: string
  target_type?: string | null
  target_key?: string | null
  flow_name?: string | null
  step_name?: string | null
  referrer_path?: string | null
  properties?: Record<string, unknown> | null
  occurred_at?: string
}

interface TrackClientRequestBody {
  session?: TrackingSessionPayload
  events?: TrackingEventPayload[]
  access_token?: string | null
  attribution?: AttributionContextPayload | null
}

interface AttributionTouchPayload {
  utm_source?: string | null
  utm_medium?: string | null
  utm_campaign?: string | null
  utm_content?: string | null
  utm_term?: string | null
  referrer?: string | null
  landing_url?: string | null
  landing_path?: string | null
  first_seen_at?: string | null
  last_seen_at?: string | null
}

interface AttributionContextPayload {
  first_touch?: AttributionTouchPayload | null
  last_touch?: AttributionTouchPayload | null
}

function normalizeString(value: NullableString, maxLength = 255): string | null {
  if (!value) return null
  const normalized = value.trim()
  if (!normalized) return null
  return normalized.slice(0, maxLength)
}

function sanitizePath(input: NullableString): string {
  if (!input) return '/'

  try {
    const url = new URL(input, 'https://journey-tracker.local')
    const params = new URLSearchParams()
    for (const [key, value] of url.searchParams.entries()) {
      if (ALLOWED_QUERY_PARAMS.has(key) && value) {
        params.set(key, value.slice(0, 255))
      }
    }

    const pathname = url.pathname || '/'
    const query = params.toString()
    return query ? `${pathname}?${query}` : pathname
  } catch {
    return '/'
  }
}

function sanitizeReferrer(input: NullableString): string | null {
  if (!input) return null

  try {
    const url = new URL(input)
    return `${url.origin}${url.pathname}`.slice(0, 512)
  } catch {
    return null
  }
}

function extractAttribution(entryLink: string) {
  const parsed = new URL(entryLink, 'https://journey-tracker.local')
  const ref = normalizeString(parsed.searchParams.get('ref'))
  const shareRef = parseShareRef(ref)

  return {
    utm_source: normalizeString(parsed.searchParams.get('utm_source')),
    utm_medium: normalizeString(parsed.searchParams.get('utm_medium')),
    utm_campaign: normalizeString(parsed.searchParams.get('utm_campaign')),
    utm_content: normalizeString(parsed.searchParams.get('utm_content')),
    utm_term: normalizeString(parsed.searchParams.get('utm_term')),
    ref,
    share_ref_source: shareRef?.source ?? null,
    share_ref_medium: shareRef?.medium ?? null,
    share_ref_campaign: shareRef?.campaign ?? null,
    share_ref_content: shareRef?.content ?? null,
  }
}

function sanitizeUtmValue(value: string): string | null {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return normalized ? normalized.slice(0, 255) : null
}

function parseShareRef(ref: string | null): {
  source: string
  medium: string
  campaign: string
  content: string
} | null {
  if (!ref) return null

  // Legacy verbose format: fp1_source~medium~campaign~content
  if (ref.startsWith(SHARE_REF_PREFIX)) {
    const parts = ref.slice(SHARE_REF_PREFIX.length).split(SHARE_REF_SEPARATOR).map((v) => sanitizeUtmValue(v))
    if (parts.length !== 4) return null
    const [source, medium, campaign, content] = parts
    if (!source || !medium || !campaign || !content) return null
    return { source, medium, campaign, content }
  }

  // Compact base62 format: "9Z", "9i", "kL", etc.
  const n = fromBase62(ref)
  if (n < 0) return null

  const si = n & ((1 << SHARE_SRC_BITS) - 1)
  const mi = (n >> SHARE_SRC_BITS) & ((1 << SHARE_MED_BITS) - 1)
  const ci = (n >> (SHARE_SRC_BITS + SHARE_MED_BITS)) & ((1 << SHARE_CAM_BITS) - 1)
  const oi = (n >> (SHARE_SRC_BITS + SHARE_MED_BITS + SHARE_CAM_BITS)) & 0x7

  return {
    source:   SHARE_SOURCES[si]   ?? 'unknown',
    medium:   SHARE_MEDIUMS[mi]   ?? 'unknown',
    campaign: SHARE_CAMPAIGNS[ci] ?? 'unknown',
    content:  SHARE_CONTENTS[oi]  ?? 'unknown',
  }
}

function mapReferrerSource(referrer: string | null): string | null {
  if (!referrer) return null

  try {
    const url = new URL(referrer)
    const hostname = url.hostname.replace(/^www\./i, '')
    const mapped = TRACKED_REFERRERS.find(([pattern]) => pattern.test(hostname))
    return mapped?.[1] ?? sanitizeUtmValue(hostname) ?? 'referral'
  } catch {
    return 'referral'
  }
}

function deriveLandingSource(entryLink: string, referrer: string | null, attribution: ReturnType<typeof extractAttribution>) {
  if (attribution.utm_source) return attribution.utm_source
  if (attribution.share_ref_source) return attribution.share_ref_source
  if (attribution.ref) return attribution.ref
  const referrerSource = mapReferrerSource(referrer)
  if (referrerSource) return referrerSource
  return 'direct'
}

function normalizeAttributionTouch(input?: AttributionTouchPayload | null): Record<string, string | null> | null {
  if (!input) return null

  const firstSeenAt = input.first_seen_at ? parseOccurredAt(input.first_seen_at) : null
  const lastSeenAt = input.last_seen_at ? parseOccurredAt(input.last_seen_at) : firstSeenAt
  const normalized = {
    utm_source: normalizeString(input.utm_source),
    utm_medium: normalizeString(input.utm_medium),
    utm_campaign: normalizeString(input.utm_campaign),
    utm_content: normalizeString(input.utm_content),
    utm_term: normalizeString(input.utm_term),
    referrer: normalizeString(input.referrer, 512),
    landing_url: normalizeString(input.landing_url, 2048),
    landing_path: sanitizePath(input.landing_path),
    first_seen_at: firstSeenAt,
    last_seen_at: lastSeenAt,
  }

  if (!normalized.utm_source && !normalized.referrer && !normalized.landing_url) {
    return null
  }

  return normalized
}

function fallbackAttributionTouch(
  attribution: ReturnType<typeof extractAttribution>,
  landingReferrer: string | null,
  landingPath: string,
  entryLink: string,
  seenAt: string,
) {
  return {
    utm_source: attribution.utm_source ?? attribution.share_ref_source ?? deriveLandingSource(entryLink, landingReferrer, attribution),
    utm_medium: attribution.utm_medium ?? attribution.share_ref_medium ?? (landingReferrer && !attribution.utm_source ? 'referral' : 'none'),
    utm_campaign: attribution.utm_campaign ?? attribution.share_ref_campaign,
    utm_content: attribution.utm_content ?? attribution.share_ref_content,
    utm_term: attribution.utm_term,
    referrer: landingReferrer,
    landing_url: entryLink,
    landing_path: landingPath,
    first_seen_at: seenAt,
    last_seen_at: seenAt,
  }
}

async function sha256(input: NullableString): Promise<string | null> {
  if (!input) return null
  const data = new TextEncoder().encode(input)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const bytes = Array.from(new Uint8Array(hashBuffer))
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
}

function sanitizeProperties(input: Record<string, unknown> | null | undefined, depth = 0): Record<string, unknown> {
  if (!input || depth > 2) return {}

  const sanitized: Record<string, unknown> = {}

  for (const [rawKey, rawValue] of Object.entries(input)) {
    const key = rawKey.trim()
    if (!key || isPrivateTrackingKey(key) || BLOCKED_PROPERTY_KEYS.has(key.toLowerCase())) continue

    if (rawValue === null || rawValue === undefined) continue

    if (typeof rawValue === 'string') {
      sanitized[key] = rawValue.slice(0, LONG_STRING_PROPERTY_LIMITS.get(key) ?? 255)
      continue
    }

    if (typeof rawValue === 'number' || typeof rawValue === 'boolean') {
      sanitized[key] = rawValue
      continue
    }

    if (Array.isArray(rawValue)) {
      sanitized[key] = rawValue
        .filter((value) => ['string', 'number', 'boolean'].includes(typeof value))
        .slice(0, 20)
        .map((value) => typeof value === 'string' ? value.slice(0, 255) : value)
      continue
    }

    if (typeof rawValue === 'object') {
      sanitized[key] = sanitizeProperties(rawValue as Record<string, unknown>, depth + 1)
    }
  }

  return sanitized
}

function parseOccurredAt(value?: string): string {
  if (!value) return new Date().toISOString()
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return new Date().toISOString()
  return date.toISOString()
}

function normalizeSessionId(value: NullableString): string | null {
  const normalized = normalizeString(value, 36)
  if (!normalized) return null
  return /^[0-9a-f-]{36}$/i.test(normalized) ? normalized : null
}

function normalizeAnonymousId(value: NullableString): string | null {
  return normalizeString(value, 128)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: getCorsHeaders() })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: getCorsHeaders(),
    })
  }

  // Requests carry no preflight, so the origin is checked here instead
  const origin = req.headers.get('Origin')
  if (origin && origin !== getCorsHeaders()['Access-Control-Allow-Origin']) {
    return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
      status: 403,
      headers: getCorsHeaders(),
    })
  }

  try {
    const body = await req.json() as TrackClientRequestBody
    const session = body.session
    const events = (body.events ?? []).slice(0, 50)

    if (!session || events.length === 0) {
      return new Response(JSON.stringify({ error: 'Missing session or events' }), {
        status: 400,
        headers: getCorsHeaders(),
      })
    }

    const sessionId = normalizeSessionId(session.id)
    const anonymousId = normalizeAnonymousId(session.anonymous_id)
    if (!sessionId || !anonymousId) {
      return new Response(JSON.stringify({ error: 'Invalid session payload' }), {
        status: 400,
        headers: getCorsHeaders(),
      })
    }

    const allowedEvents = events.filter((event) => ALLOWED_EVENT_NAMES.has(event.event_name) && !isInsightsPath(event.page_path))
    if (allowedEvents.length === 0) {
      return new Response(JSON.stringify({ success: true, accepted: 0 }), {
        headers: getCorsHeaders(),
        status: 200,
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const serviceClient = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    let userId: string | null = null
    const headerToken = req.headers.get('Authorization')?.replace('Bearer ', '').trim() || null
    const bodyToken = normalizeString(body.access_token, 4096)
    const token = headerToken || bodyToken
    if (token) {
      // An expired sign-in must not cost the events: the session below still knows its owner
      const { data: authData } = await serviceClient.auth.getUser(token)
      userId = authData.user?.id ?? null
    }

    if (!userId) {
      const { data: knownSession } = await serviceClient
        .from('user_tracking_sessions')
        .select('user_id')
        .eq('id', sessionId)
        .eq('anonymous_id', anonymousId)
        .maybeSingle()
      userId = knownSession?.user_id ?? null
    }

    let actorRole = 'guest'
    if (userId) {
      const { data: roleRow } = await serviceClient
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle()
      actorRole = roleRow?.role ?? 'user'

      const { data: ignoredUser, error: ignoredUserError } = await serviceClient
        .from('user_tracking_ignored_users')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle()

      if (ignoredUserError) {
        console.error('Failed to check ignored tracking user', ignoredUserError)
        return new Response(JSON.stringify({ error: 'Failed to evaluate tracking preference' }), {
          status: 500,
          headers: getCorsHeaders(),
        })
      }

      if (ignoredUser?.user_id) {
        return new Response(JSON.stringify({
          success: true,
          session_id: sessionId,
          accepted: 0,
          ignored: true,
          user_id: userId,
        }), {
          status: 200,
          headers: getCorsHeaders(),
        })
      }
    }

    const entryLink = sanitizePath(session.entry_link ?? session.landing_path ?? events[0]?.page_path ?? '/')
    const landingPath = sanitizePath(session.landing_path ?? events[0]?.page_path ?? '/')
    const landingReferrer = sanitizeReferrer(session.landing_referrer)
    const attribution = extractAttribution(entryLink)
    const startedAt = parseOccurredAt(session.started_at)
    // The sender can write x-forwarded-for, but not cf-connecting-ip
    const ipAddress = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    const ipHash = await sha256(ipAddress)
    const userAgent = req.headers.get('user-agent')

    const isTooFast = await isSendingTooFast({ userId, ipHash }, (column, value, since) =>
      serviceClient
        .from('user_tracking_events')
        .select('id, user_tracking_sessions!inner(id)', { count: 'exact', head: true })
        .eq(`user_tracking_sessions.${column}`, value)
        .gte('user_tracking_sessions.last_seen_at', since)
        .gte('created_at', since),
    )
    if (isTooFast) {
      return new Response(JSON.stringify({ error: 'Too many events' }), {
        status: 429,
        headers: { ...getCorsHeaders(), 'Retry-After': String(RETRY_AFTER_SECONDS) },
      })
    }

    const sessionRow = {
      id: sessionId,
      anonymous_id: anonymousId,
      ...(userId ? { user_id: userId } : {}),
      started_at: startedAt,
      last_seen_at: new Date().toISOString(),
      landing_path: landingPath,
      landing_referrer: landingReferrer,
      landing_source: deriveLandingSource(entryLink, landingReferrer, attribution),
      utm_source: attribution.utm_source ?? attribution.share_ref_source,
      utm_medium: attribution.utm_medium ?? attribution.share_ref_medium,
      utm_campaign: attribution.utm_campaign ?? attribution.share_ref_campaign,
      utm_content: attribution.utm_content ?? attribution.share_ref_content,
      utm_term: attribution.utm_term,
      entry_link: entryLink,
      device_type: normalizeString(session.device_type),
      locale: normalizeString(session.locale),
      ...await visitContext(req.headers, ipAddress, session, allowedEvents),
      ip_hash: ipHash,
      user_agent_hash: await sha256(userAgent),
    }

    const { error: sessionError } = await serviceClient
      .from('user_tracking_sessions')
      .upsert(sessionRow, { onConflict: 'id' })

    if (sessionError) {
      console.error('Failed to upsert journey session', sessionError)
      return new Response(JSON.stringify({ error: 'Failed to store session' }), {
        status: 500,
        headers: getCorsHeaders(),
      })
    }

    const fallbackTouch = fallbackAttributionTouch(attribution, landingReferrer, landingPath, entryLink, startedAt)
    const firstTouch = normalizeAttributionTouch(body.attribution?.first_touch) ?? fallbackTouch
    const lastTouch = normalizeAttributionTouch(body.attribution?.last_touch) ?? fallbackTouch
    const { error: attributionError } = await serviceClient.rpc('upsert_user_attribution', {
      p_user_id: userId,
      p_anonymous_id: anonymousId,
      p_session_id: sessionId,
      p_first: firstTouch,
      p_last: lastTouch,
    })

    if (attributionError) {
      console.error('Failed to upsert user attribution', attributionError)
    }

    const sanitizedEvents = allowedEvents.map(buildSanitizedEvent)

    function buildSanitizedEvent(event: (typeof events)[number]) {
      return {
        // The browser may send an event twice when a reply gets lost. Its id is stored once.
        id: normalizeSessionId(event.event_id) ?? crypto.randomUUID(),
        session_id: sessionId,
        user_id: userId,
        anonymous_id: anonymousId,
        event_name: event.event_name,
        event_category: normalizeString(event.event_category, 64) ?? 'journey',
        page_path: sanitizePath(event.page_path),
        target_type: normalizeString(event.target_type, 64),
        target_key: normalizeString(event.target_key, 128),
        flow_name: normalizeString(event.flow_name, 64),
        step_name: normalizeString(event.step_name, 64),
        referrer_path: event.referrer_path ? sanitizePath(event.referrer_path) : null,
        properties: { ...sanitizeProperties(event.properties), actor_role: actorRole },
        occurred_at: parseOccurredAt(event.occurred_at),
      }
    }

    const storeEvents = async (rows: typeof sanitizedEvents) =>
      serviceClient.from('user_tracking_events').upsert(rows, { onConflict: 'id', ignoreDuplicates: true })

    const { accepted, rejectedNames } = await insertRowsWithFallback(
      sanitizedEvents,
      (batch) => storeEvents(batch),
      (row) => storeEvents([row]),
    )

    if (rejectedNames.length > 0) {
      console.error('Dropped journey events that failed to persist', rejectedNames)
    }

    if (accepted === 0) {
      return new Response(JSON.stringify({ error: 'Failed to store events' }), {
        status: 500,
        headers: getCorsHeaders(),
      })
    }

    if (userId) {
      await serviceClient
        .from('user_tracking_events')
        .update({ user_id: userId })
        .eq('session_id', sessionId)
        .is('user_id', null)

      await serviceClient
        .from('user_tracking_sessions')
        .update({ user_id: userId, last_seen_at: new Date().toISOString() })
        .eq('id', sessionId)
    }

    return new Response(JSON.stringify({
      success: true,
      session_id: sessionId,
      accepted,
      dropped: rejectedNames,
      user_id: userId,
    }), {
      status: 200,
      headers: getCorsHeaders(),
    })
  } catch (error) {
    console.error('track-client-event error', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: getCorsHeaders(),
    })
  }
})
