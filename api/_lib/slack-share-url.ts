/** Canonical production host for Slack unfurl allowlisting (no protocol). */
export const SLACK_UNFURL_HOST = 'long-pay.vercel.app'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type ShareResourceKind = 'expense' | 'group'

export type ParsedShareUrl =
  | { kind: ShareResourceKind; id: string; canonicalShareUrl: string }
  | null

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === SLACK_UNFURL_HOST) return true
  // Local/dev only for unit tests — never register these on the Slack App.
  if (host === 'localhost' || host === '127.0.0.1') return true
  return false
}

/**
 * Allowlist for Slack app unfurls. Only explicit /share/* URLs on the locked host.
 * Deep links (/expenses/show, /groups/show) are intentionally rejected.
 */
export function parseSlackShareUrl(rawUrl: string): ParsedShareUrl {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (!isAllowedHost(url.hostname)) return null

  const path = url.pathname.replace(/\/+$/, '') || '/'
  const expenseMatch = path.match(/^\/share\/expenses\/([^/]+)$/i)
  if (expenseMatch) {
    const id = decodeURIComponent(expenseMatch[1])
    if (!UUID_RE.test(id)) return null
    return {
      kind: 'expense',
      id,
      canonicalShareUrl: `https://${SLACK_UNFURL_HOST}/share/expenses/${id}`,
    }
  }

  const groupMatch = path.match(/^\/share\/groups\/([^/]+)$/i)
  if (groupMatch) {
    const id = decodeURIComponent(groupMatch[1])
    if (!UUID_RE.test(id)) return null
    return {
      kind: 'group',
      id,
      canonicalShareUrl: `https://${SLACK_UNFURL_HOST}/share/groups/${id}`,
    }
  }

  return null
}
