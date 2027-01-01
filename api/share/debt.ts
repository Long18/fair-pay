import { createShareHandler } from '../_lib/share-page.js'
import { appendTrackingParams } from '../_lib/share-shared.js'
import { decodeDebtToken, encodeDebtToken } from '../_lib/share-token.js'

export const config = { runtime: 'edge' }

function toToken(viewerId: string, counterpartyId: string): string | null {
  try {
    return encodeDebtToken(viewerId, counterpartyId)
  } catch {
    return null
  }
}

export default createShareHandler((url, base) => {
  const { searchParams } = url
  const decoded = decodeDebtToken(searchParams.get('t') ?? '')
  const id = decoded?.counterpartyId || searchParams.get('counterparty_id') || searchParams.get('id')
  if (!id) return null
  const appPath = `/debts/${encodeURIComponent(id)}`

  const viewerId = decoded?.viewerId || searchParams.get('viewer_id') || searchParams.get('user_id')
  const token = viewerId ? toToken(viewerId, id) : null
  if (!viewerId || !token) return { kind: 'debt', id, sharePath: appPath, appPath }

  const sharePath = `/share/debts/${token}`
  if (decoded) return { kind: 'debt', id, viewerId, sharePath, appPath }

  // Older links spell out both ids; send them to the short form.
  const shortUrl = new URL(sharePath, base)
  const lang = searchParams.get('lang')
  if (lang) shortUrl.searchParams.set('lang', lang)
  const shared = searchParams.get('v')
  if (shared) shortUrl.searchParams.set('v', shared)
  return new Response(null, {
    status: 301,
    headers: {
      Location: appendTrackingParams(shortUrl.toString(), url),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
})
