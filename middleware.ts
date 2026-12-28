import { next, rewrite } from '@vercel/functions'

import { isBot } from './api/_lib/bots'

const UUID = '([a-f0-9-]{36})'

/** App pages people copy from the address bar, and the share page that describes each one. */
const SHARE_PAGES: Array<[pattern: RegExp, endpoint: string, idParam: string]> = [
  [new RegExp(`^/expenses/show/${UUID}$`, 'i'), '/api/share/expense', 'id'],
  [new RegExp(`^/debts/${UUID}$`, 'i'), '/api/share/debt', 'counterparty_id'],
  [new RegExp(`^/groups/show/${UUID}$`, 'i'), '/api/share/group', 'id'],
  [new RegExp(`^/friends/${UUID}$`, 'i'), '/api/share/friend', 'id'],
  [new RegExp(`^/profile/${UUID}$`, 'i'), '/api/share/profile', 'id'],
]

/** Link-preview bots don't run the app, so they get the page that carries the preview. */
export default function middleware(request: Request): Response {
  if (!isBot(request.headers.get('user-agent') ?? '')) return next()

  const url = new URL(request.url)
  for (const [pattern, endpoint, idParam] of SHARE_PAGES) {
    const id = url.pathname.match(pattern)?.[1]
    if (!id) continue
    url.pathname = endpoint
    url.searchParams.set(idParam, id)
    return rewrite(url)
  }
  return next()
}

export const config = {
  matcher: ['/expenses/show/:path*', '/debts/:path*', '/groups/show/:path*', '/friends/:path*', '/profile/:path*'],
}
