import { describe, expect, it } from 'vitest'

import middleware from '../../../middleware'

const ID = '9ac73f98-0000-4000-8000-000000000001'
const visit = (path: string, userAgent = 'TelegramBot (like TwitterBot)') =>
  middleware(new Request(`https://long-pay.vercel.app${path}`, { headers: { 'user-agent': userAgent } })).headers

describe('middleware', () => {
  it.each([
    [`/expenses/show/${ID}`, `/api/share/expense?id=${ID}`],
    [`/debts/${ID}?viewer_id=x&lang=en`, `/api/share/debt?viewer_id=x&lang=en&counterparty_id=${ID}`],
    [`/groups/show/${ID}`, `/api/share/group?id=${ID}`],
    [`/friends/${ID}`, `/api/share/friend?id=${ID}`],
    [`/profile/${ID}`, `/api/share/profile?id=${ID}`],
  ])('gives link-preview bots the share page for %s', (path, target) => {
    expect(visit(path).get('x-middleware-rewrite')).toBe(`https://long-pay.vercel.app${target}`)
  })

  it('leaves people and other pages alone', () => {
    expect(visit(`/debts/${ID}`, 'Mozilla/5.0 Chrome/120').get('x-middleware-rewrite')).toBeNull()
    expect(visit('/friends/create').get('x-middleware-rewrite')).toBeNull()
  })
})
