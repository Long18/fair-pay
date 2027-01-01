import { beforeEach, describe, expect, it, vi } from 'vitest'

import debtShare from '../../share/debt'
import expenseShare from '../../share/expense'
import inviteShare from '../../share/invite'
import { homeCard } from '../og-card-model'
import { loadOgCard } from '../og-data'
import { encodeDebtToken } from '../share-token'

vi.mock('../og-data', () => ({ loadOgCard: vi.fn() }))

const BASE = 'https://long-pay.vercel.app'
const A = '9ac73f98-0000-4000-8000-000000000001'
const B = '18441dda-0000-4000-8000-000000000002'

const open = (handler: (req: Request) => Promise<Response>, path: string, userAgent = 'Twitterbot/1.0') =>
  handler(new Request(`${BASE}${path}`, { headers: { 'user-agent': userAgent } }))

const meta = (html: string, name: string) =>
  html.match(new RegExp(`(?:property|name)="${name}" content="([^"]*)"`))?.[1].replace(/&amp;/g, '&')

beforeEach(() => {
  vi.stubEnv('VITE_APP_URL', BASE)
  vi.mocked(loadOgCard).mockImplementation(async (_target, lang) => homeCard(lang))
})

describe('share pages', () => {
  it('defaults to Vietnamese and versions the picture', async () => {
    const html = await (await open(expenseShare, `/api/share/expense?id=${A}&ref=9i`)).text()
    expect(html).toContain('<html lang="vi">')
    expect(meta(html, 'og:locale')).toBe('vi_VN')
    expect(meta(html, 'og:url')).toBe(`${BASE}/share/expenses/${A}?ref=9i`)
    expect(meta(html, 'og:image')).toMatch(new RegExp(`^${BASE}/api/og/expense\\?id=${A}&lang=vi&v=\\w+$`))
  })

  it('keeps English in the text, the picture and the shared address', async () => {
    const html = await (await open(expenseShare, `/api/share/expense?id=${A}&lang=en`)).text()
    expect(html).toContain('<html lang="en">')
    expect(meta(html, 'og:url')).toBe(`${BASE}/share/expenses/${A}?lang=en`)
    expect(meta(html, 'og:image')).toContain('lang=en')
  })

  it('keeps the version of a newly shared link, so chat apps do not reuse the old preview', async () => {
    const html = await (await open(expenseShare, `/api/share/expense?id=${A}&v=hk2f9`)).text()
    expect(meta(html, 'og:url')).toBe(`${BASE}/share/expenses/${A}?v=hk2f9`)
    const odd = await (await open(expenseShare, `/api/share/expense?id=${A}&v=${encodeURIComponent('"><b>')}`)).text()
    expect(meta(odd, 'og:url')).toBe(`${BASE}/share/expenses/${A}`)
  })

  it('reads a debt token and shortens older links without losing the language', async () => {
    const token = encodeDebtToken(A, B)
    await open(debtShare, `/api/share/debt?t=${token}`)
    expect(loadOgCard).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'debt', id: B, viewerId: A }), 'vi')

    const old = await open(debtShare, `/api/share/debt?viewer_id=${A}&counterparty_id=${B}&lang=en`)
    expect(old.status).toBe(301)
    expect(old.headers.get('location')).toBe(`${BASE}/share/debts/${token}?lang=en`)
  })

  it('sends people on to the app and keeps the invite code', async () => {
    const html = await (await open(inviteShare, '/api/share/invite?code=LAN&ref=9i', 'Mozilla/5.0 Chrome/120')).text()
    expect(html).toContain(`window.location.replace("${BASE}/register?ref=LAN")`)
  })
})
