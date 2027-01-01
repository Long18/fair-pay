import { isBot } from './bots.js'
import { cardVersion } from './og-card-model.js'
import { loadOgCard, type OgTarget } from './og-data.js'
import { parseOgLang } from './og-format.js'
import { getBaseUrl, shareLandingPage, simplePage } from './share-html.js'
import { appendTrackingParams } from './share-shared.js'

export interface ShareLink extends OgTarget {
  /** Public address of the shared link. */
  sharePath: string
  /** Where a person lands in the app. */
  appPath: string
}

function imageUrl(base: string, { kind, id, viewerId }: OgTarget, lang: string, version: string): string {
  const url = new URL(`/api/og/${kind}`, base)
  if (id) url.searchParams.set(kind === 'debt' ? 'counterparty_id' : kind === 'invite' ? 'code' : 'id', id)
  if (viewerId) url.searchParams.set('viewer_id', viewerId)
  url.searchParams.set('lang', lang)
  url.searchParams.set('v', version)
  return url.toString()
}

/** One handler for every /share link; `resolve` reads the link, or answers it directly. */
export function createShareHandler(resolve: (url: URL, base: string) => ShareLink | Response | null) {
  return async function handler(req: Request): Promise<Response> {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 })

    const url = new URL(req.url)
    const lang = parseOgLang(url.searchParams.get('lang'))
    const base = getBaseUrl(req)
    const link = resolve(url, base)
    if (link instanceof Response) return link
    if (!link) {
      return simplePage('FairPay', lang === 'vi' ? 'Link chưa đủ thông tin.' : 'This link is incomplete.', lang)
    }

    const card = await loadOgCard(link, lang)
    const version = cardVersion(card)
    const shareUrl = new URL(link.sharePath, base)
    if (lang === 'en') shareUrl.searchParams.set('lang', lang)
    // Chat apps look a link up by this address too, so a newly shared one must not be folded into the old one.
    const shared = url.searchParams.get('v')
    if (shared && /^\w{1,16}$/.test(shared)) shareUrl.searchParams.set('v', shared)
    const appUrl = new URL(link.appPath, base)
    if (link.kind === 'expense' || link.kind === 'debt') appUrl.searchParams.set('v', version)

    return shareLandingPage(
      {
        lang,
        title: card.title,
        description: card.description,
        shareUrl: appendTrackingParams(shareUrl.toString(), url),
        redirectUrl: appendTrackingParams(appUrl.toString(), url),
        ogImageUrl: imageUrl(base, link, lang, version),
        bodyText: lang === 'vi' ? 'Đang mở FairPay…' : 'Opening FairPay…',
        linkText: lang === 'vi' ? 'Mở trong FairPay' : 'Open in FairPay',
      },
      req.headers.get('user-agent'),
      isBot,
    )
  }
}
